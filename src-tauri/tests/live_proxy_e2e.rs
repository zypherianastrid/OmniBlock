use std::io::{BufRead, Write};
use std::sync::Arc;

use omniblock_lib::db::init_db;
use omniblock_lib::engine::{rebuild_engine, seed_bundled_uassets, FilterEngine};
use omniblock_lib::net::ca::CaManager;
use omniblock_lib::net::proxy::{start_proxy, ProxyRuntimeFlags};
use omniblock_lib::parental::ParentalGuard;

#[tokio::test]
#[ignore]
async fn run_live_proxy_for_playwright_e2e() {
    let dir = std::env::temp_dir().join(format!(
        "omniblock_e2e_{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
    ));
    let cache_dir = dir.join("filter_cache");
    let ca_dir = dir.join("ca");
    std::fs::create_dir_all(&cache_dir).expect("create cache dir");

    let conn = init_db(&dir.join("omniblock.db")).expect("init db");
    seed_bundled_uassets(&conn, None, &cache_dir).expect("seed bundled uBlock assets");

    let engine = Arc::new(FilterEngine::new());
    let total_rules =
        rebuild_engine(&conn, &cache_dir, "personal", &engine).expect("rebuild uBlock engine");

    let ca_manager = Arc::new(CaManager::load_or_create(&ca_dir).expect("load CA"));
    let flags = Arc::new(parking_lot::RwLock::new(ProxyRuntimeFlags {
        https_filter: true,
        ca_trusted: true,
        cosmetic_filter: true,
        ad_block: true,
        anti_tracker: true,
        malware_block: true,
        anti_fingerprint: true,
        system_mode_enabled: true,
        scope_desktop: true,
        scope_games: true,
        scope_browsers: true,
        scope_system: true,
        ..Default::default()
    }));

    let handle = start_proxy(
        engine,
        Arc::new(ParentalGuard::new()),
        ca_manager,
        flags,
        Arc::new(|_cat, _dom, _app, _exe, _blocked, _bytes| {}),
    )
    .expect("start proxy");

    println!(
        "OMNIBLOCK_E2E_READY port={} rules={}",
        handle.port, total_rules
    );
    let _ = std::io::stdout().flush();

    // Tunggu sinyal selesai dari stdin (atau maks 300 detik untuk suite multi-video)
    let _ = tokio::time::timeout(
        std::time::Duration::from_secs(300),
        tokio::task::spawn_blocking(|| {
            let stdin = std::io::stdin();
            let mut line = String::new();
            let _ = stdin.lock().read_line(&mut line);
        }),
    )
    .await;

    handle.stop();
    drop(conn);
    let _ = std::fs::remove_dir_all(dir);
}
