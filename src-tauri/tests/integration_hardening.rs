use std::time::Instant;

use omniblock_lib::db::init_db;
use omniblock_lib::engine::{rebuild_engine, save_custom_rules, FilterEngine};
use omniblock_lib::profiles::{create_profile, delete_profile, list_profiles};
use omniblock_lib::safety::{
    recover_if_dirty_shutdown, restore_and_clear_lock, save_snapshot_and_mark_active,
};
use omniblock_lib::stats::{clear_stats_data, query_yearly_stats};
use omniblock_lib::validation::{
    validate_domain, validate_exe_path, validate_export_format, validate_http_url,
    validate_profile_level, validate_profile_name, validate_remote_filter_url,
};

#[test]
fn input_validation_rejects_malformed_inputs() {
    assert!(validate_http_url("https://example.com/list.txt").is_ok());
    assert!(validate_http_url("javascript:alert(1)").is_err());
    assert!(validate_http_url("file:///C:/Windows/System32").is_err());
    assert!(validate_http_url("").is_err());

    assert!(validate_remote_filter_url("https://easylist.to/easylist/easylist.txt").is_ok());
    assert!(validate_remote_filter_url("http://127.0.0.1/secret").is_err());
    assert!(validate_remote_filter_url("http://localhost:8080/list.txt").is_err());
    assert!(validate_remote_filter_url("http://169.254.169.254/latest/meta-data").is_err());
    assert!(validate_remote_filter_url("http://192.168.1.1/admin").is_err());

    assert_eq!(
        validate_domain("  Example.COM ").expect("valid domain"),
        "example.com"
    );
    assert!(validate_domain("invalid/path").is_err());
    assert!(validate_domain(".leadingdot.com").is_err());
    assert!(validate_domain("no-tld").is_err());

    assert!(validate_profile_name("Kerja").is_ok());
    assert!(validate_profile_name("   ").is_err());
    assert!(validate_profile_name(&"a".repeat(65)).is_err());

    assert!(validate_profile_level("balanced").is_ok());
    assert!(validate_profile_level("extreme").is_err());

    assert_eq!(validate_export_format("CSV").expect("csv"), "csv");
    assert_eq!(validate_export_format("json").expect("json"), "json");
    assert!(validate_export_format("exe").is_err());

    assert!(validate_exe_path("C:\\Program Files\\App\\app.exe").is_ok());
    assert!(validate_exe_path("C:\\temp\\script.bat").is_err());
}

#[test]
fn filter_engine_latency_and_profile_integration() {
    let dir = std::env::temp_dir().join(format!(
        "omniblock_integ_{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
    ));
    let cache_dir = dir.join("cache");
    std::fs::create_dir_all(&cache_dir).expect("create cache dir");

    let conn = init_db(&dir.join("omniblock.db")).expect("migrate db");
    let created = create_profile(&conn, "Streaming", "Browser saja", "strict")
        .expect("create streaming profile");
    save_custom_rules(
        &conn,
        &created.id,
        "||ads.example.net^\n||tracker.example.org^\n@@||safe.ads.example.net^\n",
    )
    .expect("save rules");

    let engine = FilterEngine::new();
    rebuild_engine(&conn, &cache_dir, &created.id, &engine).expect("rebuild engine");

    let blocked = engine
        .check_url(
            "https://ads.example.net/banner.js",
            "https://news.example.com",
            "script",
        )
        .expect("check blocked");
    assert!(blocked.matched);
    assert!(blocked.exception.is_none());

    let excepted = engine
        .check_url(
            "https://safe.ads.example.net/ok.js",
            "https://news.example.com",
            "script",
        )
        .expect("check exception");
    assert!(excepted.exception.is_some());

    // Performance check: 1,000 URL evaluations must complete well under 500ms
    let started = Instant::now();
    for i in 0..1000 {
        let target = if i % 2 == 0 {
            "https://ads.example.net/pixel.gif"
        } else {
            "https://cdn.example.com/app.js"
        };
        let _ = engine
            .check_url(target, "https://example.com", "image")
            .expect("bench check");
    }
    let elapsed = started.elapsed();
    assert!(
        elapsed.as_millis() < 500,
        "1000 URL checks took {} ms (expected < 500 ms)",
        elapsed.as_millis()
    );

    let after_delete = delete_profile(&conn, &created.id).expect("delete profile");
    assert!(!after_delete.iter().any(|p| p.id == created.id));
    assert!(list_profiles(&conn).expect("list").len() >= 3);

    let yearly = query_yearly_stats(&conn, 2026).expect("query stats");
    assert_eq!(yearly.monthly.len(), 12);
    clear_stats_data(&conn).expect("clear stats");

    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn safety_snapshot_crash_recovery_integration() {
    let dir = std::env::temp_dir().join(format!(
        "omniblock_safety_integ_{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
    ));
    std::fs::create_dir_all(&dir).expect("create dir");

    save_snapshot_and_mark_active(&dir).expect("save snapshot");
    assert!(dir.join("active.lock").exists());
    assert!(dir.join("safety-snapshot.json").exists());

    // Simulate process crash / kill -> startup calls recover_if_dirty_shutdown
    let recovered = recover_if_dirty_shutdown(&dir).expect("recover");
    assert!(recovered);
    assert!(!dir.join("active.lock").exists());
    assert!(!dir.join("safety-snapshot.json").exists());

    // Clean exit path
    save_snapshot_and_mark_active(&dir).expect("save snapshot 2");
    restore_and_clear_lock(&dir).expect("clean restore");
    assert!(!recover_if_dirty_shutdown(&dir).expect("no dirty lock"));

    let _ = std::fs::remove_dir_all(dir);
}
