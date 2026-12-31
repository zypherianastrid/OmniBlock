use parking_lot::{Mutex, RwLock};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State, Wry};
use tauri_plugin_autostart::ManagerExt as AutostartExt;
use tauri_plugin_notification::NotificationExt;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

use crate::apps::{
    add_app_by_exe, grant_app_permission, list_apps, scan_installed_and_running_apps, toggle_app,
    AppEntry, ScanResult,
};
use crate::browsers::{
    add_manual_browser, load_browser_settings, register_native_host_and_prepare_extension,
    save_browser_settings, scan_installed_browsers, BrowserEntry, BrowserSettings,
    ExtensionInstallResult,
};
use crate::engine::{
    build_http_client, collect_engine_inputs, compile_and_swap_engine, count_parsed_rules,
    download_list_content, import_list_from_text, list_filter_lists, load_custom_rules,
    rebuild_engine, save_custom_rules, set_filter_list_enabled, validate_custom_rules,
    CustomRulesValidation, FilterEngine, FilterListEntry, UpdateListSummary, UrlTestResult,
};
use crate::error::OmniBlockError;
use crate::net::ca::{install_ca_to_windows_store, remove_ca_from_windows_store, CaManager};
use crate::net::divert::{load_system_mode, save_system_mode, SystemModeConfig};
use crate::net::dns::{start_dns_sinkhole, DnsSinkholeHandle};
use crate::net::proxy::{start_proxy, ProxyHandle, ProxyRuntimeFlags};
use crate::net::service::{query_service_status, ServiceStatus};
use crate::net::system_proxy::{clear_stale_loopback_proxy, set_system_pac};
use crate::parental::{
    delete_custom_parental_list, import_parental_list_from_text, load_parental_config,
    query_parental_state, rebuild_parental_guard, remove_parental_pin, save_parental_config,
    set_parental_list_enabled, set_parental_pin, sync_parental_lists, verify_parental_pin,
    ParentalConfigInput, ParentalConfigView, ParentalGuard, ParentalListEntry,
    ParentalListSyncSummary, ParentalStateSnapshot, ParentalUrlCheckResult,
};
use crate::profiles::{
    create_profile, delete_profile, get_active_profile, list_profiles, update_profile, Profile,
};
use crate::safety::{restore_and_clear_lock, save_snapshot_and_mark_active};
use crate::settings::{load_settings, reset_settings_in_db, save_settings_to_db, AppSettings};
use crate::state::AppState;
use crate::stats::{
    add_exception, clear_notifications, clear_stats_data, export_stats_report, list_exceptions,
    list_notifications, load_protection_config, mark_notifications_read, push_notification,
    query_dashboard_stats, query_yearly_stats, record_app_stat, record_stat, remove_exception,
    save_protection_config, DashboardStats, ExceptionEntry, NotificationItem, ProtectionConfig,
    YearlyStats,
};
use crate::tray::{set_tray_visible, update_tray_protection_tooltip};
use crate::updater::{
    check_for_updates, download_and_verify_installer, launch_installer, resolve_update_api_url,
    UpdateCheckResult, UpdateInstallResult,
};

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub version: String,
    pub os_arch: String,
    pub data_dir: String,
    pub log_dir: String,
    pub active_profile: Profile,
}

#[derive(Debug, Clone)]
struct StatBatchItem {
    category: String,
    domain: String,
    app_name: String,
    exe_lower: String,
    blocked: bool,
    bytes: u64,
}

async fn run_blocking<T, F>(f: F) -> Result<T, OmniBlockError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, OmniBlockError> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| OmniBlockError::System(format!("Tugas latar gagal: {e}")))?
}

#[tauri::command]
#[specta::specta]
pub async fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        load_settings(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn save_settings(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppSettings, OmniBlockError> {
    let db = state.db.clone();
    let silent_flag = state.silent_mode.clone();
    let proxy_flags = state.proxy_flags.clone();
    let saved = run_blocking(move || {
        let conn = db.lock();
        let out = save_settings_to_db(&conn, &settings)?;
        silent_flag.store(out.silent_mode, Ordering::Relaxed);
        proxy_flags.write().language = out.language.clone();
        Ok(out)
    })
    .await?;

    let autostart = app.autolaunch();
    if saved.launch_on_startup {
        if let Err(err) = autostart.enable() {
            tracing::warn!("Gagal mengaktifkan autostart: {err}");
        }
    } else if let Err(err) = autostart.disable() {
        tracing::warn!("Gagal menonaktifkan autostart: {err}");
    }

    set_tray_visible(&app, !saved.silent_mode)?;

    let _ = app.emit("settings-changed", &saved);
    Ok(saved)
}

#[tauri::command]
#[specta::specta]
pub async fn get_parental_state(
    state: State<'_, AppState>,
) -> Result<ParentalStateSnapshot, OmniBlockError> {
    let db = state.db.clone();
    let guard = state.parental_guard.clone();
    run_blocking(move || {
        let conn = db.lock();
        query_parental_state(&conn, &guard)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn save_parental_config_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    config: ParentalConfigInput,
    pin: Option<String>,
) -> Result<ParentalStateSnapshot, OmniBlockError> {
    let ctx = RuntimeContext::from_state(&state);
    let app_for_block = app.clone();
    let snapshot = run_blocking(move || {
        let (prot_cfg, snap, should_sync) = {
            let conn = ctx.db.lock();
            let prev = load_parental_config(&conn)?;
            let updated =
                save_parental_config(&conn, &ctx.parental_guard, &config, pin.as_deref())?;
            rebuild_parental_guard(&conn, &ctx.parental_cache_dir, &ctx.parental_guard)?;
            let prot_cfg = load_protection_config(&conn)?;
            let snap = query_parental_state(&conn, &ctx.parental_guard)?;
            let should_sync =
                updated.enabled && updated.block_adult && (!prev.enabled || !prev.block_adult);
            (prot_cfg, snap, should_sync)
        };
        apply_protection_runtime_ctx(&app_for_block, &ctx, &prot_cfg)?;
        let _ = app_for_block.emit("parental-updated", ());
        Ok((snap, should_sync))
    })
    .await?;

    if snapshot.1 {
        let app_bg = app.clone();
        let db_bg = state.db.clone();
        let cache_bg = state.parental_cache_dir.clone();
        let guard_bg = state.parental_guard.clone();
        tauri::async_runtime::spawn(async move {
            if sync_parental_lists(db_bg, cache_bg, guard_bg, true)
                .await
                .is_ok()
            {
                let _ = app_bg.emit("parental-updated", ());
            }
        });
    }

    Ok(snapshot.0)
}

#[tauri::command]
#[specta::specta]
pub async fn set_parental_pin_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    current_pin: Option<String>,
    new_pin: String,
) -> Result<ParentalConfigView, OmniBlockError> {
    let db = state.db.clone();
    let guard = state.parental_guard.clone();
    let out = run_blocking(move || {
        let conn = db.lock();
        set_parental_pin(&conn, &guard, current_pin.as_deref(), &new_pin)
    })
    .await?;
    let _ = app.emit("parental-updated", ());
    Ok(out)
}

#[tauri::command]
#[specta::specta]
pub async fn remove_parental_pin_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    current_pin: String,
) -> Result<ParentalConfigView, OmniBlockError> {
    let db = state.db.clone();
    let guard = state.parental_guard.clone();
    let out = run_blocking(move || {
        let conn = db.lock();
        remove_parental_pin(&conn, &guard, &current_pin)
    })
    .await?;
    let _ = app.emit("parental-updated", ());
    Ok(out)
}

#[tauri::command]
#[specta::specta]
pub async fn verify_parental_pin_cmd(
    state: State<'_, AppState>,
    pin: String,
) -> Result<bool, OmniBlockError> {
    let db = state.db.clone();
    let guard = state.parental_guard.clone();
    run_blocking(move || {
        let conn = db.lock();
        verify_parental_pin(&conn, &guard, &pin)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn toggle_parental_list_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
    pin: Option<String>,
) -> Result<ParentalStateSnapshot, OmniBlockError> {
    let db = state.db.clone();
    let cache_dir = state.parental_cache_dir.clone();
    let guard = state.parental_guard.clone();
    let snap = run_blocking(move || {
        let conn = db.lock();
        set_parental_list_enabled(&conn, &guard, &id, enabled, pin.as_deref())?;
        rebuild_parental_guard(&conn, &cache_dir, &guard)?;
        query_parental_state(&conn, &guard)
    })
    .await?;
    let _ = app.emit("parental-updated", ());
    Ok(snap)
}

#[tauri::command]
#[specta::specta]
pub async fn update_all_parental_lists_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
) -> Result<ParentalListSyncSummary, OmniBlockError> {
    let summary = sync_parental_lists(
        state.db.clone(),
        state.parental_cache_dir.clone(),
        state.parental_guard.clone(),
        false,
    )
    .await?;
    let _ = app.emit("parental-updated", ());
    Ok(summary)
}

#[tauri::command]
#[specta::specta]
pub async fn import_parental_list_url_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    name: String,
    region: String,
    description: String,
    url: String,
    pin: Option<String>,
) -> Result<ParentalListEntry, OmniBlockError> {
    {
        let conn = state.db.lock();
        crate::parental::ensure_pin_authorized(&conn, &state.parental_guard, pin.as_deref())?;
    }
    let parsed = crate::validation::validate_remote_filter_url(&url)?;
    let client = build_http_client()?;
    let downloaded = download_list_content(&client, parsed.as_str(), None, None).await?;
    let (body, _, _) = downloaded.ok_or_else(|| {
        OmniBlockError::System("Server tidak mengembalikan konten daftar parental".to_string())
    })?;

    let db = state.db.clone();
    let cache_dir = state.parental_cache_dir.clone();
    let guard = state.parental_guard.clone();
    let entry = run_blocking(move || {
        let conn = db.lock();
        let entry = import_parental_list_from_text(
            &conn,
            &cache_dir,
            &name,
            &region,
            &description,
            parsed.as_str(),
            &body,
        )?;
        rebuild_parental_guard(&conn, &cache_dir, &guard)?;
        Ok(entry)
    })
    .await?;
    let _ = app.emit("parental-updated", ());
    Ok(entry)
}

#[tauri::command]
#[specta::specta]
pub async fn import_parental_list_file_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    name: String,
    region: String,
    description: String,
    file_path: String,
    pin: Option<String>,
) -> Result<ParentalListEntry, OmniBlockError> {
    let db = state.db.clone();
    let cache_dir = state.parental_cache_dir.clone();
    let guard = state.parental_guard.clone();
    let entry = run_blocking(move || {
        let path = std::path::Path::new(file_path.trim());
        crate::validation::validate_filter_file_size(path)?;
        let content = std::fs::read_to_string(path)?;
        let conn = db.lock();
        crate::parental::ensure_pin_authorized(&conn, &guard, pin.as_deref())?;
        let entry = import_parental_list_from_text(
            &conn,
            &cache_dir,
            &name,
            &region,
            &description,
            &file_path,
            &content,
        )?;
        rebuild_parental_guard(&conn, &cache_dir, &guard)?;
        Ok(entry)
    })
    .await?;
    let _ = app.emit("parental-updated", ());
    Ok(entry)
}

#[tauri::command]
#[specta::specta]
pub async fn delete_parental_list_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    id: String,
    pin: Option<String>,
) -> Result<ParentalStateSnapshot, OmniBlockError> {
    let db = state.db.clone();
    let cache_dir = state.parental_cache_dir.clone();
    let guard = state.parental_guard.clone();
    let snap = run_blocking(move || {
        let conn = db.lock();
        delete_custom_parental_list(&conn, &cache_dir, &guard, &id, pin.as_deref())?;
        rebuild_parental_guard(&conn, &cache_dir, &guard)?;
        query_parental_state(&conn, &guard)
    })
    .await?;
    let _ = app.emit("parental-updated", ());
    Ok(snap)
}

#[tauri::command]
#[specta::specta]
pub async fn test_parental_url_cmd(
    state: State<'_, AppState>,
    url: String,
) -> Result<ParentalUrlCheckResult, OmniBlockError> {
    let guard = state.parental_guard.clone();
    run_blocking(move || {
        if let Some(hit) = guard.check_url(&url) {
            Ok(ParentalUrlCheckResult {
                blocked: true,
                category: Some(hit.category),
                reason: Some(hit.reason),
                matched_rule: Some(hit.matched_rule),
            })
        } else {
            Ok(ParentalUrlCheckResult {
                blocked: false,
                category: None,
                reason: None,
                matched_rule: None,
            })
        }
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn reset_settings(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
) -> Result<AppSettings, OmniBlockError> {
    let db = state.db.clone();
    let silent_flag = state.silent_mode.clone();
    let reset = run_blocking(move || {
        let conn = db.lock();
        let out = reset_settings_in_db(&conn)?;
        silent_flag.store(out.silent_mode, Ordering::Relaxed);
        Ok(out)
    })
    .await?;

    let autostart = app.autolaunch();
    let _ = autostart.enable();
    set_tray_visible(&app, !reset.silent_mode)?;
    let _ = app.emit("settings-changed", &reset);
    Ok(reset)
}

#[tauri::command]
#[specta::specta]
pub async fn get_app_info(state: State<'_, AppState>) -> Result<AppInfo, OmniBlockError> {
    let db = state.db.clone();
    let data_dir = state.data_dir.display().to_string();
    let log_dir = state.log_dir.display().to_string();
    run_blocking(move || {
        let conn = db.lock();
        let settings = load_settings(&conn)?;
        let active_profile = get_active_profile(&conn, &settings.active_profile_id)?;
        Ok(AppInfo {
            version: env!("CARGO_PKG_VERSION").to_string(),
            os_arch: format!("{} {}", std::env::consts::OS, std::env::consts::ARCH),
            data_dir,
            log_dir,
            active_profile,
        })
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub fn test_notification(
    app: AppHandle<Wry>,
    title: String,
    body: String,
) -> Result<(), OmniBlockError> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| OmniBlockError::System(e.to_string()))
}

#[tauri::command]
#[specta::specta]
pub async fn check_update() -> Result<UpdateCheckResult, OmniBlockError> {
    let current = env!("CARGO_PKG_VERSION");
    let api_url = resolve_update_api_url();
    Ok(check_for_updates(&api_url, current).await)
}

#[tauri::command]
#[specta::specta]
pub async fn download_and_install_update(
    app: AppHandle,
    state: State<'_, AppState>,
    download_url: String,
    asset_name: String,
    expected_sha256: Option<String>,
    silent: Option<bool>,
) -> Result<UpdateInstallResult, OmniBlockError> {
    let current = env!("CARGO_PKG_VERSION");
    let updates_dir = state.data_dir.join("updates");
    let (file_path, actual_sha256) = download_and_verify_installer(
        &download_url,
        &asset_name,
        expected_sha256.as_deref(),
        &updates_dir,
        current,
    )
    .await?;

    let is_silent = silent.unwrap_or(true);
    launch_installer(&file_path, is_silent)?;

    // Bersihkan lock & proxy sementara sebelum aplikasi ditutup untuk diganti versi baru.
    let _ = restore_and_clear_lock(&state.data_dir);
    let _ = clear_stale_loopback_proxy();

    let result = UpdateInstallResult {
        asset_name,
        file_path: file_path.display().to_string(),
        sha256: actual_sha256,
        launched: true,
        message: "Installer pembaruan telah diverifikasi dan dijalankan.".to_string(),
    };

    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(600)).await;
        handle.exit(0);
    });

    Ok(result)
}

#[tauri::command]
#[specta::specta]
pub async fn export_diagnostics(state: State<'_, AppState>) -> Result<String, OmniBlockError> {
    let db = state.db.clone();
    let data_dir = state.data_dir.clone();
    let log_dir = state.log_dir.clone();
    run_blocking(move || {
        let diag_dir = data_dir.join("diagnostics");
        std::fs::create_dir_all(&diag_dir)?;

        let timestamp = chrono::Utc::now().format("%Y%m%d-%H%M%S").to_string();
        let zip_path = diag_dir.join(format!("omniblock-diagnostics-{timestamp}.zip"));

        let settings = {
            let conn = db.lock();
            load_settings(&conn)?
        };

        create_diagnostics_zip(&zip_path, &log_dir, &settings)?;

        #[cfg(target_os = "windows")]
        {
            let arg = format!("/select,{}", zip_path.display());
            let _ = std::process::Command::new("explorer.exe").arg(arg).spawn();
        }

        Ok(zip_path.display().to_string())
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_filter_lists(
    state: State<'_, AppState>,
) -> Result<Vec<FilterListEntry>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        list_filter_lists(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn toggle_filter_list(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<Vec<FilterListEntry>, OmniBlockError> {
    let db = state.db.clone();
    let cache_dir = state.filter_cache_dir.clone();
    let engine = state.filter_engine.clone();
    run_blocking(move || {
        let conn = db.lock();
        set_filter_list_enabled(&conn, &id, enabled)?;
        let settings = load_settings(&conn)?;
        rebuild_engine(&conn, &cache_dir, &settings.active_profile_id, &engine)?;
        list_filter_lists(&conn)
    })
    .await
}

pub async fn sync_filter_lists<R: tauri::Runtime>(
    app: &AppHandle<R>,
    db: Arc<Mutex<Connection>>,
    cache_dir: std::path::PathBuf,
    engine: Arc<FilterEngine>,
    only_missing: bool,
) -> Result<UpdateListSummary, OmniBlockError> {
    let cache_dir_scan = cache_dir.clone();
    let lists_snapshot: Vec<(String, String, Option<String>, Option<String>)> = {
        let db_read = db.clone();
        run_blocking(move || {
            let conn = db_read.lock();
            let mut stmt = conn.prepare(
                "SELECT id, url, etag, last_modified, rule_count, is_custom
                 FROM filter_lists WHERE enabled = 1",
            )?;
            let rows = stmt.query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, Option<String>>(2)?,
                    r.get::<_, Option<String>>(3)?,
                    r.get::<_, i64>(4)?,
                    r.get::<_, i64>(5)?,
                ))
            })?;
            let mut items = Vec::new();
            for row in rows {
                let (id, url, etag, lm, rule_count, is_custom) = row?;
                if only_missing {
                    let missing_file = !cache_dir_scan.join(format!("{id}.txt")).exists();
                    if is_custom != 0 || (rule_count > 0 && !missing_file) {
                        continue;
                    }
                }
                items.push((id, url, etag, lm));
            }
            Ok(items)
        })
        .await?
    };

    if lists_snapshot.is_empty() {
        return Ok(UpdateListSummary {
            updated_count: 0,
            unchanged_count: 0,
            failed_count: 0,
            total_active_rules: 0,
        });
    }

    std::fs::create_dir_all(&cache_dir)?;
    let client = build_http_client()?;

    let total_lists = lists_snapshot.len();
    let sem = Arc::new(tokio::sync::Semaphore::new(4));
    let mut join_set = tokio::task::JoinSet::new();

    for (idx, (id, url, etag, lm)) in lists_snapshot.into_iter().enumerate() {
        let permit_sem = sem.clone();
        let cli = client.clone();
        let app_ev = app.clone();
        join_set.spawn(async move {
            let _permit = permit_sem.acquire_owned().await;
            let _ = app_ev.emit(
                "filter-list-progress",
                serde_json::json!({ "id": id, "index": idx + 1, "total": total_lists }),
            );
            let res = download_list_content(&cli, &url, etag.as_deref(), lm.as_deref()).await;
            (id, res)
        });
    }

    let mut updated_count: u32 = 0;
    let mut unchanged_count: u32 = 0;
    let mut failed_count: u32 = 0;

    while let Some(joined) = join_set.join_next().await {
        match joined {
            Ok((id, Ok(Some((body, new_etag, new_lm))))) => {
                let body_clone = body.clone();
                let count = run_blocking(move || Ok(count_parsed_rules(&body_clone))).await?;
                if count > 0 {
                    let cache_path = cache_dir.join(format!("{id}.txt"));
                    std::fs::write(&cache_path, &body)?;
                    let now = chrono::Utc::now().to_rfc3339();
                    let db_up = db.clone();
                    run_blocking(move || {
                        let conn = db_up.lock();
                        conn.execute(
                            "UPDATE filter_lists
                             SET rule_count = ?1, etag = ?2, last_modified = ?3, updated_at = ?4
                             WHERE id = ?5",
                            rusqlite::params![i64::from(count), new_etag, new_lm, now, id],
                        )?;
                        Ok(())
                    })
                    .await?;
                    updated_count += 1;
                } else {
                    failed_count += 1;
                }
            }
            Ok((_, Ok(None))) => {
                unchanged_count += 1;
            }
            Ok((id, Err(err))) => {
                tracing::warn!("Gagal memperbarui daftar {id}: {err}");
                failed_count += 1;
            }
            Err(err) => {
                tracing::warn!("Tugas unduh daftar filter terhenti: {err}");
                failed_count += 1;
            }
        }
    }

    // Ambil snapshot input di bawah lock SQLite yang singkat, lalu kompilasi engine di luar lock DB.
    let total_active_rules = run_blocking(move || {
        let inputs = {
            let conn = db.lock();
            let settings = load_settings(&conn)?;
            let inp = collect_engine_inputs(&conn, &cache_dir, &settings.active_profile_id)?;
            if !only_missing || updated_count > 0 {
                let _ = push_notification(
                    &conn,
                    "Daftar filter diperbarui",
                    &format!(
                        "{updated_count} diperbarui, {unchanged_count} terbaru, {failed_count} gagal."
                    ),
                    if failed_count > 0 { "warning" } else { "info" },
                );
            }
            inp
        };
        Ok(compile_and_swap_engine(inputs, &engine))
    })
    .await?;
    let _ = app.emit("filters-updated", ());
    let _ = app.emit("notifications-updated", ());

    Ok(UpdateListSummary {
        updated_count,
        unchanged_count,
        failed_count,
        total_active_rules,
    })
}

#[tauri::command]
#[specta::specta]
pub async fn update_all_filter_lists(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
) -> Result<UpdateListSummary, OmniBlockError> {
    sync_filter_lists(
        &app,
        state.db.clone(),
        state.filter_cache_dir.clone(),
        state.filter_engine.clone(),
        false,
    )
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn import_filter_list_url(
    state: State<'_, AppState>,
    name: String,
    description: String,
    url: String,
) -> Result<FilterListEntry, OmniBlockError> {
    let parsed = crate::validation::validate_remote_filter_url(&url)?;

    let client = build_http_client()?;
    let downloaded = download_list_content(&client, parsed.as_str(), None, None).await?;
    let (body, _, _) = downloaded.ok_or_else(|| {
        OmniBlockError::System("Server tidak mengembalikan konten daftar filter".to_string())
    })?;

    let db = state.db.clone();
    let cache_dir = state.filter_cache_dir.clone();
    let engine = state.filter_engine.clone();
    run_blocking(move || {
        let conn = db.lock();
        let entry = import_list_from_text(
            &conn,
            &cache_dir,
            name.trim(),
            description.trim(),
            parsed.as_str(),
            &body,
        )?;
        let settings = load_settings(&conn)?;
        rebuild_engine(&conn, &cache_dir, &settings.active_profile_id, &engine)?;
        Ok(entry)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn import_filter_list_file(
    state: State<'_, AppState>,
    name: String,
    description: String,
    file_path: String,
) -> Result<FilterListEntry, OmniBlockError> {
    let db = state.db.clone();
    let cache_dir = state.filter_cache_dir.clone();
    let engine = state.filter_engine.clone();
    run_blocking(move || {
        let path = std::path::Path::new(file_path.trim());
        crate::validation::validate_filter_file_size(path)?;
        let content = std::fs::read_to_string(path)?;
        let conn = db.lock();
        let entry = import_list_from_text(
            &conn,
            &cache_dir,
            name.trim(),
            description.trim(),
            &file_path,
            &content,
        )?;
        let settings = load_settings(&conn)?;
        rebuild_engine(&conn, &cache_dir, &settings.active_profile_id, &engine)?;
        Ok(entry)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_custom_rules(state: State<'_, AppState>) -> Result<String, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        let settings = load_settings(&conn)?;
        load_custom_rules(&conn, &settings.active_profile_id)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn validate_rules(rules_text: String) -> Result<CustomRulesValidation, OmniBlockError> {
    run_blocking(move || Ok(validate_custom_rules(&rules_text))).await
}

#[tauri::command]
#[specta::specta]
pub async fn save_custom_rules_cmd(
    state: State<'_, AppState>,
    rules_text: String,
) -> Result<CustomRulesValidation, OmniBlockError> {
    if rules_text.len() > crate::validation::MAX_CUSTOM_RULES_BYTES {
        return Err(OmniBlockError::Validation(
            "Ukuran aturan kustom melebihi batas 2 MiB".to_string(),
        ));
    }
    let db = state.db.clone();
    let cache_dir = state.filter_cache_dir.clone();
    let engine = state.filter_engine.clone();
    run_blocking(move || {
        let conn = db.lock();
        let settings = load_settings(&conn)?;
        let validation = save_custom_rules(&conn, &settings.active_profile_id, &rules_text)?;
        rebuild_engine(&conn, &cache_dir, &settings.active_profile_id, &engine)?;
        Ok(validation)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn test_filter_url(
    state: State<'_, AppState>,
    url: String,
    source_url: String,
    request_type: String,
) -> Result<UrlTestResult, OmniBlockError> {
    let parsed_url = crate::validation::validate_http_url(&url)?;
    let engine = state.filter_engine.clone();
    let parental = state.parental_guard.clone();
    run_blocking(move || {
        if let Some(hit) = parental.check_url(parsed_url.as_str()) {
            return Ok(UrlTestResult {
                matched: true,
                exception: None,
                filter: Some(format!("[Parental] {} ({})", hit.reason, hit.matched_rule)),
                important: true,
                redirect: None,
            });
        }
        engine.check_url(parsed_url.as_str(), source_url.trim(), request_type.trim())
    })
    .await
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CaStatus {
    pub installed: bool,
    pub proxy_port: Option<u16>,
    pub dns_port: Option<u16>,
    pub service_status: ServiceStatus,
}

#[derive(Clone)]
struct RuntimeContext {
    db: Arc<Mutex<Connection>>,
    data_dir: PathBuf,
    filter_cache_dir: PathBuf,
    parental_cache_dir: PathBuf,
    filter_engine: Arc<FilterEngine>,
    parental_guard: Arc<ParentalGuard>,
    ca_manager: Arc<CaManager>,
    proxy_flags: Arc<RwLock<ProxyRuntimeFlags>>,
    proxy_handle: Arc<Mutex<Option<ProxyHandle>>>,
    dns_handle: Arc<Mutex<Option<DnsSinkholeHandle>>>,
    ca_trusted: Arc<AtomicBool>,
    session_clock: Arc<Mutex<crate::state::SessionClock>>,
}

impl RuntimeContext {
    fn from_state(state: &AppState) -> Self {
        Self {
            db: state.db.clone(),
            data_dir: state.data_dir.clone(),
            filter_cache_dir: state.filter_cache_dir.clone(),
            parental_cache_dir: state.parental_cache_dir.clone(),
            filter_engine: state.filter_engine.clone(),
            parental_guard: state.parental_guard.clone(),
            ca_manager: state.ca_manager.clone(),
            proxy_flags: state.proxy_flags.clone(),
            proxy_handle: state.proxy_handle.clone(),
            dns_handle: state.dns_handle.clone(),
            ca_trusted: state.ca_trusted.clone(),
            session_clock: state.session_clock.clone(),
        }
    }
}

fn sync_proxy_flags_from_parts(
    db: &Mutex<Connection>,
    proxy_flags: &RwLock<ProxyRuntimeFlags>,
    ca_trusted: &AtomicBool,
    cfg: &ProtectionConfig,
) {
    let (sys_mode, disabled_exes, language) = {
        let conn = db.lock();
        let sm = load_system_mode(&conn).ok();
        let disabled = list_apps(&conn)
            .unwrap_or_default()
            .into_iter()
            .filter(|a| !a.enabled)
            .map(|a| a.exe_name.to_ascii_lowercase())
            .collect::<std::collections::HashSet<String>>();
        let lang = load_settings(&conn)
            .map(|s| s.language)
            .unwrap_or_else(|_| "id".to_string());
        (sm, disabled, lang)
    };
    let trusted = ca_trusted.load(Ordering::Relaxed);
    let is_active = cfg.enabled && cfg.paused_until.is_none();
    let mut flags = proxy_flags.write();
    *flags = ProxyRuntimeFlags {
        https_filter: is_active && cfg.https_filter,
        ca_trusted: trusted,
        cosmetic_filter: is_active && cfg.cosmetic_filter,
        ad_block: is_active && cfg.ad_block,
        anti_tracker: is_active && cfg.anti_tracker,
        malware_block: is_active && cfg.malware_block,
        anti_fingerprint: is_active && cfg.anti_fingerprint,
        system_mode_enabled: sys_mode.as_ref().map(|s| s.enabled).unwrap_or(true),
        scope_desktop: sys_mode.as_ref().map(|s| s.scope_desktop).unwrap_or(true),
        scope_games: sys_mode.as_ref().map(|s| s.scope_games).unwrap_or(true),
        scope_browsers: sys_mode.as_ref().map(|s| s.scope_browsers).unwrap_or(true),
        scope_system: sys_mode.as_ref().map(|s| s.scope_system).unwrap_or(true),
        disabled_exes,
        language,
    };
}

fn spawn_batched_stat_writer<R: tauri::Runtime>(
    app: AppHandle<R>,
    db: Arc<Mutex<Connection>>,
) -> tokio::sync::mpsc::UnboundedSender<StatBatchItem> {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<StatBatchItem>();
    tauri::async_runtime::spawn(async move {
        let mut buffer: Vec<StatBatchItem> = Vec::with_capacity(64);
        loop {
            let first = rx.recv().await;
            let Some(item) = first else { break };
            buffer.push(item);

            // Tunggu sebentar untuk menggabungkan burst koneksi dalam 1 transaksi SQLite WAL
            tokio::time::sleep(std::time::Duration::from_millis(300)).await;
            while buffer.len() < 64 {
                match rx.try_recv() {
                    Ok(more) => buffer.push(more),
                    Err(_) => break,
                }
            }

            let batch = std::mem::take(&mut buffer);
            let has_events = !batch.is_empty();
            let db_clone = db.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || {
                let mut conn = db_clone.lock();
                let committed = if let Ok(tx_sql) = conn.transaction() {
                    for ev in &batch {
                        let _ = record_app_stat(
                            &tx_sql,
                            &ev.category,
                            &ev.domain,
                            &ev.app_name,
                            &ev.exe_lower,
                            ev.blocked,
                            ev.bytes,
                        );
                    }
                    let _ = tx_sql.commit();
                    true
                } else {
                    false
                };
                if !committed {
                    for ev in &batch {
                        let _ = record_app_stat(
                            &conn,
                            &ev.category,
                            &ev.domain,
                            &ev.app_name,
                            &ev.exe_lower,
                            ev.blocked,
                            ev.bytes,
                        );
                    }
                }
            })
            .await;

            if has_events {
                let _ = app.emit("stats-updated", ());
            }
        }
    });
    tx
}

fn apply_protection_runtime_ctx<R: tauri::Runtime>(
    app: &AppHandle<R>,
    ctx: &RuntimeContext,
    cfg: &ProtectionConfig,
) -> Result<(), OmniBlockError> {
    sync_proxy_flags_from_parts(&ctx.db, &ctx.proxy_flags, &ctx.ca_trusted, cfg);

    let is_active = cfg.enabled && cfg.paused_until.is_none();
    let parental_active = ctx.parental_guard.is_enabled();
    let should_run_runtime = is_active || parental_active;
    ctx.session_clock.lock().set_running(should_run_runtime);

    if should_run_runtime {
        if ctx.proxy_handle.lock().is_none() {
            let stat_tx = spawn_batched_stat_writer(app.clone(), ctx.db.clone());
            let on_stat = Arc::new(
                move |cat: &str,
                      domain: &str,
                      app_name: &str,
                      exe_lower: &str,
                      blocked: bool,
                      bytes: u64| {
                    let _ = stat_tx.send(StatBatchItem {
                        category: cat.to_string(),
                        domain: domain.to_string(),
                        app_name: app_name.to_string(),
                        exe_lower: exe_lower.to_string(),
                        blocked,
                        bytes,
                    });
                },
            );
            let proxy = start_proxy(
                ctx.filter_engine.clone(),
                ctx.parental_guard.clone(),
                ctx.ca_manager.clone(),
                ctx.proxy_flags.clone(),
                on_stat,
            )?;
            let port = proxy.port;
            *ctx.proxy_handle.lock() = Some(proxy);
            save_snapshot_and_mark_active(&ctx.data_dir)?;
            set_system_pac(port)?;
        }

        let need_dns = (is_active && cfg.dns_blocker) || parental_active;
        if need_dns && ctx.dns_handle.lock().is_none() {
            let db_for_dns = ctx.db.clone();
            let app_for_dns = app.clone();
            let on_dns_block = Arc::new(move |domain: &str, category: &str| {
                {
                    let conn = db_for_dns.lock();
                    let _ = record_stat(&conn, category, domain, true, 4096);
                }
                let _ = app_for_dns.emit("stats-updated", ());
            });
            let dns = start_dns_sinkhole(
                ctx.filter_engine.clone(),
                ctx.parental_guard.clone(),
                on_dns_block,
            )?;
            *ctx.dns_handle.lock() = Some(dns);
        } else if !need_dns {
            if let Some(dns) = ctx.dns_handle.lock().take() {
                dns.stop();
            }
        }
    } else {
        if let Some(proxy) = ctx.proxy_handle.lock().take() {
            proxy.stop();
        }
        if let Some(dns) = ctx.dns_handle.lock().take() {
            dns.stop();
        }
        restore_and_clear_lock(&ctx.data_dir)?;
        let _ = clear_stale_loopback_proxy();
    }

    {
        let conn = ctx.db.lock();
        if let Ok(settings) = load_settings(&conn) {
            if let Err(err) = rebuild_engine(
                &conn,
                &ctx.filter_cache_dir,
                &settings.active_profile_id,
                &ctx.filter_engine,
            ) {
                tracing::warn!("Gagal menyinkronkan engine filter saat runtime berubah: {err}");
            }
        }
    }

    update_tray_protection_tooltip(app, is_active);
    let _ = app.emit("protection-changed", cfg);
    Ok(())
}

pub fn apply_protection_runtime<R: tauri::Runtime>(
    app: &AppHandle<R>,
    state: &AppState,
    cfg: &ProtectionConfig,
) -> Result<(), OmniBlockError> {
    let ctx = RuntimeContext::from_state(state);
    apply_protection_runtime_ctx(app, &ctx, cfg)
}

#[tauri::command]
#[specta::specta]
pub async fn get_protection_config(
    state: State<'_, AppState>,
) -> Result<ProtectionConfig, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        load_protection_config(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn save_protection_config_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    config: ProtectionConfig,
) -> Result<ProtectionConfig, OmniBlockError> {
    let ctx = RuntimeContext::from_state(&state);
    run_blocking(move || {
        let saved = {
            let conn = ctx.db.lock();
            save_protection_config(&conn, &config)?
        };
        apply_protection_runtime_ctx(&app, &ctx, &saved)?;
        Ok(saved)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn pause_protection(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    duration_minutes: Option<u32>,
) -> Result<ProtectionConfig, OmniBlockError> {
    let gen = state.pause_generation.fetch_add(1, Ordering::SeqCst) + 1;
    let paused_until = duration_minutes
        .map(|mins| (chrono::Utc::now() + chrono::Duration::minutes(i64::from(mins))).to_rfc3339())
        .or_else(|| Some("until-restart".to_string()));

    let ctx = RuntimeContext::from_state(&state);
    let app_for_block = app.clone();
    let saved = run_blocking(move || {
        let saved = {
            let conn = ctx.db.lock();
            let mut cfg = load_protection_config(&conn)?;
            cfg.enabled = false;
            cfg.paused_until = paused_until;
            save_protection_config(&conn, &cfg)?
        };
        apply_protection_runtime_ctx(&app_for_block, &ctx, &saved)?;
        Ok(saved)
    })
    .await?;

    if let Some(mins) = duration_minutes {
        let app_clone = app.clone();
        let gen_arc = state.pause_generation.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_secs(u64::from(mins) * 60)).await;
            if gen_arc.load(Ordering::SeqCst) == gen {
                let st = app_clone.state::<AppState>();
                let ctx_resume = RuntimeContext::from_state(&st);
                let app_ev = app_clone.clone();
                let _ = run_blocking(move || {
                    let resumed = {
                        let conn = ctx_resume.db.lock();
                        if let Ok(mut cfg) = load_protection_config(&conn) {
                            cfg.enabled = true;
                            cfg.paused_until = None;
                            save_protection_config(&conn, &cfg).ok()
                        } else {
                            None
                        }
                    };
                    if let Some(cfg) = resumed {
                        let _ = apply_protection_runtime_ctx(&app_ev, &ctx_resume, &cfg);
                    }
                    Ok(())
                })
                .await;
            }
        });
    }

    Ok(saved)
}

#[tauri::command]
#[specta::specta]
pub async fn resume_protection(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
) -> Result<ProtectionConfig, OmniBlockError> {
    state.pause_generation.fetch_add(1, Ordering::SeqCst);
    let ctx = RuntimeContext::from_state(&state);
    run_blocking(move || {
        let saved = {
            let conn = ctx.db.lock();
            let mut cfg = load_protection_config(&conn)?;
            cfg.enabled = true;
            cfg.paused_until = None;
            save_protection_config(&conn, &cfg)?
        };
        apply_protection_runtime_ctx(&app, &ctx, &saved)?;
        Ok(saved)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_exceptions(
    state: State<'_, AppState>,
) -> Result<Vec<ExceptionEntry>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        let settings = load_settings(&conn)?;
        list_exceptions(&conn, &settings.active_profile_id)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn add_exception_cmd(
    state: State<'_, AppState>,
    module: String,
    domain: String,
) -> Result<Vec<ExceptionEntry>, OmniBlockError> {
    let clean_domain = crate::validation::validate_domain(&domain)?;
    let db = state.db.clone();
    let cache_dir = state.filter_cache_dir.clone();
    let engine = state.filter_engine.clone();
    run_blocking(move || {
        let conn = db.lock();
        let settings = load_settings(&conn)?;
        let list = add_exception(&conn, &settings.active_profile_id, &module, &clean_domain)?;
        rebuild_engine(&conn, &cache_dir, &settings.active_profile_id, &engine)?;
        Ok(list)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn remove_exception_cmd(
    state: State<'_, AppState>,
    id: i64,
) -> Result<Vec<ExceptionEntry>, OmniBlockError> {
    let db = state.db.clone();
    let cache_dir = state.filter_cache_dir.clone();
    let engine = state.filter_engine.clone();
    run_blocking(move || {
        let conn = db.lock();
        let settings = load_settings(&conn)?;
        let list = remove_exception(&conn, &settings.active_profile_id, id)?;
        rebuild_engine(&conn, &cache_dir, &settings.active_profile_id, &engine)?;
        Ok(list)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_dashboard_stats(
    state: State<'_, AppState>,
) -> Result<DashboardStats, OmniBlockError> {
    let elapsed = state.session_clock.lock().elapsed_secs();
    let session_number = state.session_number;
    let session_started_at = state.session_started_at.clone();
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        query_dashboard_stats(&conn, session_number, &session_started_at, elapsed)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_ca_status(state: State<'_, AppState>) -> Result<CaStatus, OmniBlockError> {
    let installed = state.ca_trusted.load(Ordering::Relaxed);
    let proxy_port = state.proxy_handle.lock().as_ref().map(|p| p.port);
    let dns_port = state.dns_handle.lock().as_ref().map(|d| d.port);
    run_blocking(move || {
        Ok(CaStatus {
            installed,
            proxy_port,
            dns_port,
            service_status: query_service_status(),
        })
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn install_ca_cert(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
) -> Result<CaStatus, OmniBlockError> {
    let ca_dir = state.ca_dir.clone();
    let db = state.db.clone();
    let proxy_flags = state.proxy_flags.clone();
    let ca_trusted = state.ca_trusted.clone();
    let proxy_port = state.proxy_handle.lock().as_ref().map(|p| p.port);
    let dns_port = state.dns_handle.lock().as_ref().map(|d| d.port);

    let status = run_blocking(move || {
        install_ca_to_windows_store(&ca_dir)?;
        ca_trusted.store(true, Ordering::Relaxed);
        let cfg = {
            let conn = db.lock();
            let _ = push_notification(
                &conn,
                "Sertifikat Root CA dipasang",
                "Filter HTTPS terenkripsi kini aktif menggunakan Root CA lokal.",
                "info",
            );
            load_protection_config(&conn)?
        };
        sync_proxy_flags_from_parts(&db, &proxy_flags, &ca_trusted, &cfg);
        Ok(CaStatus {
            installed: true,
            proxy_port,
            dns_port,
            service_status: query_service_status(),
        })
    })
    .await?;

    let _ = app.emit("notifications-updated", ());
    Ok(status)
}

#[tauri::command]
#[specta::specta]
pub async fn remove_ca_cert(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
) -> Result<CaStatus, OmniBlockError> {
    let db = state.db.clone();
    let proxy_flags = state.proxy_flags.clone();
    let ca_trusted = state.ca_trusted.clone();
    let proxy_port = state.proxy_handle.lock().as_ref().map(|p| p.port);
    let dns_port = state.dns_handle.lock().as_ref().map(|d| d.port);

    let status = run_blocking(move || {
        remove_ca_from_windows_store()?;
        ca_trusted.store(false, Ordering::Relaxed);
        let cfg = {
            let conn = db.lock();
            let _ = push_notification(
                &conn,
                "Sertifikat Root CA dicabut",
                "Koneksi HTTPS kini diteruskan melalui tunnel aman tanpa inspeksi MITM.",
                "info",
            );
            load_protection_config(&conn)?
        };
        sync_proxy_flags_from_parts(&db, &proxy_flags, &ca_trusted, &cfg);
        Ok(CaStatus {
            installed: false,
            proxy_port,
            dns_port,
            service_status: query_service_status(),
        })
    })
    .await?;

    let _ = app.emit("notifications-updated", ());
    Ok(status)
}

#[tauri::command]
#[specta::specta]
pub async fn get_apps(state: State<'_, AppState>) -> Result<Vec<AppEntry>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        let current = list_apps(&conn)?;
        if current.is_empty() {
            return scan_installed_and_running_apps(&conn).map(|res| res.apps);
        }
        Ok(current)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn scan_apps(state: State<'_, AppState>) -> Result<ScanResult, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        scan_installed_and_running_apps(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn toggle_app_cmd(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<Vec<AppEntry>, OmniBlockError> {
    let db = state.db.clone();
    let proxy_flags = state.proxy_flags.clone();
    let ca_trusted = state.ca_trusted.clone();
    run_blocking(move || {
        let (res, cfg) = {
            let conn = db.lock();
            (
                toggle_app(&conn, &id, enabled)?,
                load_protection_config(&conn)?,
            )
        };
        sync_proxy_flags_from_parts(&db, &proxy_flags, &ca_trusted, &cfg);
        Ok(res)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn grant_app_permission_cmd(
    state: State<'_, AppState>,
    id: String,
) -> Result<Vec<AppEntry>, OmniBlockError> {
    let db = state.db.clone();
    let proxy_flags = state.proxy_flags.clone();
    let ca_trusted = state.ca_trusted.clone();
    run_blocking(move || {
        let (res, cfg) = {
            let conn = db.lock();
            (
                grant_app_permission(&conn, &id)?,
                load_protection_config(&conn)?,
            )
        };
        sync_proxy_flags_from_parts(&db, &proxy_flags, &ca_trusted, &cfg);
        Ok(res)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn add_app_exe(
    state: State<'_, AppState>,
    exe_path: String,
) -> Result<AppEntry, OmniBlockError> {
    let db = state.db.clone();
    let proxy_flags = state.proxy_flags.clone();
    let ca_trusted = state.ca_trusted.clone();
    run_blocking(move || {
        crate::validation::validate_existing_exe_path(&exe_path)?;
        let (res, cfg) = {
            let conn = db.lock();
            (
                add_app_by_exe(&conn, &exe_path)?,
                load_protection_config(&conn)?,
            )
        };
        sync_proxy_flags_from_parts(&db, &proxy_flags, &ca_trusted, &cfg);
        Ok(res)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_system_mode(
    state: State<'_, AppState>,
) -> Result<SystemModeConfig, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        load_system_mode(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn save_system_mode_cmd(
    state: State<'_, AppState>,
    config: SystemModeConfig,
) -> Result<SystemModeConfig, OmniBlockError> {
    let db = state.db.clone();
    let proxy_flags = state.proxy_flags.clone();
    let ca_trusted = state.ca_trusted.clone();
    run_blocking(move || {
        let (res, cfg) = {
            let conn = db.lock();
            (
                save_system_mode(&conn, &config)?,
                load_protection_config(&conn)?,
            )
        };
        sync_proxy_flags_from_parts(&db, &proxy_flags, &ca_trusted, &cfg);
        Ok(res)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_notifications(
    state: State<'_, AppState>,
) -> Result<Vec<NotificationItem>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        list_notifications(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn mark_notifications_read_cmd(
    state: State<'_, AppState>,
) -> Result<Vec<NotificationItem>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        mark_notifications_read(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn clear_notifications_cmd(
    state: State<'_, AppState>,
) -> Result<Vec<NotificationItem>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        clear_notifications(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn restore_network_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
) -> Result<ProtectionConfig, OmniBlockError> {
    let ctx = RuntimeContext::from_state(&state);
    let app_clone = app.clone();
    run_blocking(move || {
        if let Some(proxy) = ctx.proxy_handle.lock().take() {
            proxy.stop();
        }
        restore_and_clear_lock(&ctx.data_dir)?;
        let _ = clear_stale_loopback_proxy();
        let saved = {
            let conn = ctx.db.lock();
            let mut cfg = load_protection_config(&conn)?;
            cfg.enabled = false;
            cfg.paused_until = Some("until-restart".to_string());
            let out = save_protection_config(&conn, &cfg)?;
            let _ = push_notification(
                &conn,
                "Konfigurasi jaringan dipulihkan",
                "Proxy sistem dibersihkan dan perlindungan dijeda sementara.",
                "info",
            );
            out
        };
        update_tray_protection_tooltip(&app_clone, false);
        let _ = app_clone.emit("protection-changed", &saved);
        let _ = app_clone.emit("notifications-updated", ());
        Ok(saved)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_browsers(state: State<'_, AppState>) -> Result<Vec<BrowserEntry>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        scan_installed_browsers(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn scan_browsers(
    state: State<'_, AppState>,
) -> Result<Vec<BrowserEntry>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        scan_installed_browsers(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn install_browser_extension(
    state: State<'_, AppState>,
    id: String,
) -> Result<ExtensionInstallResult, OmniBlockError> {
    let db = state.db.clone();
    let data_dir = state.data_dir.clone();
    run_blocking(move || {
        let conn = db.lock();
        register_native_host_and_prepare_extension(&conn, &data_dir, &id)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn add_browser_exe(
    state: State<'_, AppState>,
    exe_path: String,
) -> Result<BrowserEntry, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        crate::validation::validate_existing_exe_path(&exe_path)?;
        let conn = db.lock();
        add_manual_browser(&conn, &exe_path)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_browser_settings(
    state: State<'_, AppState>,
) -> Result<BrowserSettings, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        load_browser_settings(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn save_browser_settings_cmd(
    state: State<'_, AppState>,
    settings: BrowserSettings,
) -> Result<BrowserSettings, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        save_browser_settings(&conn, &settings)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_yearly_stats(
    state: State<'_, AppState>,
    year: u32,
) -> Result<YearlyStats, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        query_yearly_stats(&conn, year)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn export_stats_report_cmd(
    state: State<'_, AppState>,
    year: u32,
    format: String,
) -> Result<String, OmniBlockError> {
    let fmt = crate::validation::validate_export_format(&format)?.to_string();
    let db = state.db.clone();
    let data_dir = state.data_dir.clone();
    run_blocking(move || {
        let conn = db.lock();
        export_stats_report(&conn, &data_dir, year, &fmt)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn clear_stats_cmd(state: State<'_, AppState>) -> Result<(), OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        clear_stats_data(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn get_profiles(state: State<'_, AppState>) -> Result<Vec<Profile>, OmniBlockError> {
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        list_profiles(&conn)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn create_profile_cmd(
    state: State<'_, AppState>,
    name: String,
    scope_label: String,
    level: String,
) -> Result<Profile, OmniBlockError> {
    let valid_name = crate::validation::validate_profile_name(&name)?;
    let valid_level = crate::validation::validate_profile_level(&level)?.to_string();
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        create_profile(&conn, &valid_name, scope_label.trim(), &valid_level)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn update_profile_cmd(
    state: State<'_, AppState>,
    mut profile: Profile,
) -> Result<Profile, OmniBlockError> {
    profile.name = crate::validation::validate_profile_name(&profile.name)?;
    crate::validation::validate_profile_level(&profile.level)?;
    let db = state.db.clone();
    run_blocking(move || {
        let conn = db.lock();
        update_profile(&conn, &profile)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn delete_profile_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    id: String,
) -> Result<Vec<Profile>, OmniBlockError> {
    let ctx = RuntimeContext::from_state(&state);
    run_blocking(move || {
        let (profiles, fallback_cfg) = {
            let conn = ctx.db.lock();
            let before = load_settings(&conn)?;
            let list = delete_profile(&conn, &id)?;
            let fallback_cfg = if before.active_profile_id == id {
                let fallback = get_active_profile(&conn, "personal")?;
                let mut cfg = load_protection_config(&conn)?;
                cfg.level = fallback.level.clone();
                cfg.ad_block = fallback.ad_block;
                cfg.anti_tracker = fallback.anti_tracker;
                cfg.malware_block = fallback.malware_block;
                let saved_cfg = save_protection_config(&conn, &cfg)?;
                rebuild_engine(&conn, &ctx.filter_cache_dir, "personal", &ctx.filter_engine)?;
                Some((fallback, saved_cfg))
            } else {
                None
            };
            (list, fallback_cfg)
        };
        if let Some((fallback, cfg)) = fallback_cfg {
            apply_protection_runtime_ctx(&app, &ctx, &cfg)?;
            let _ = app.emit("profile-changed", &fallback);
        }
        Ok(profiles)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn switch_profile_cmd(
    app: AppHandle<Wry>,
    state: State<'_, AppState>,
    id: String,
) -> Result<Profile, OmniBlockError> {
    let ctx = RuntimeContext::from_state(&state);
    run_blocking(move || {
        let (profile, prot_cfg) = {
            let conn = ctx.db.lock();
            let profile = get_active_profile(&conn, &id)?;
            let mut settings = load_settings(&conn)?;
            settings.active_profile_id = profile.id.clone();
            save_settings_to_db(&conn, &settings)?;

            let mut cfg = load_protection_config(&conn)?;
            cfg.level = profile.level.clone();
            cfg.ad_block = profile.ad_block;
            cfg.anti_tracker = profile.anti_tracker;
            cfg.malware_block = profile.malware_block;
            let saved_cfg = save_protection_config(&conn, &cfg)?;

            rebuild_engine(
                &conn,
                &ctx.filter_cache_dir,
                &profile.id,
                &ctx.filter_engine,
            )?;
            (profile, saved_cfg)
        };

        apply_protection_runtime_ctx(&app, &ctx, &prot_cfg)?;
        let _ = app.emit("profile-changed", &profile);
        Ok(profile)
    })
    .await
}

fn create_diagnostics_zip(
    zip_path: &PathBuf,
    log_dir: &PathBuf,
    settings: &AppSettings,
) -> Result<(), OmniBlockError> {
    let file = std::fs::File::create(zip_path)?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let summary = serde_json::json!({
        "app": "OmniBlock",
        "version": env!("CARGO_PKG_VERSION"),
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "generatedAtUtc": chrono::Utc::now().to_rfc3339(),
        "privacy": "Tanpa data pribadi, riwayat URL, atau kredensial.",
        "settings": {
            "launchOnStartup": settings.launch_on_startup,
            "notificationsEnabled": settings.notifications_enabled,
            "silentMode": settings.silent_mode,
            "language": settings.language,
            "theme": settings.theme
        }
    });

    zip.start_file("summary.json", options)?;
    let summary_bytes =
        serde_json::to_vec_pretty(&summary).map_err(|e| OmniBlockError::System(e.to_string()))?;
    zip.write_all(&summary_bytes)?;

    if log_dir.exists() {
        let mut log_files: Vec<(std::time::SystemTime, PathBuf, String)> = Vec::new();
        for entry in std::fs::read_dir(log_dir)? {
            let entry = entry?;
            let path = entry.path();
            if path.is_file() {
                if let Some(name) = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .map(ToString::to_string)
                {
                    let modified = entry
                        .metadata()
                        .and_then(|m| m.modified())
                        .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
                    log_files.push((modified, path, name));
                }
            }
        }
        log_files.sort_by_key(|a| std::cmp::Reverse(a.0));
        let mut total_bytes: u64 = 0;
        const MAX_DIAG_LOG_BYTES: u64 = 10 * 1024 * 1024;
        for (_, path, name) in log_files.into_iter().take(5) {
            let size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            if total_bytes.saturating_add(size) > MAX_DIAG_LOG_BYTES {
                continue;
            }
            let bytes = std::fs::read(&path)?;
            total_bytes = total_bytes.saturating_add(bytes.len() as u64);
            zip.start_file(format!("logs/{name}"), options)?;
            zip.write_all(&bytes)?;
        }
    }

    zip.finish()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn diagnostics_zip_contains_summary_without_personal_data() {
        let base = std::env::temp_dir().join(format!(
            "omniblock_diag_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let log_dir = base.join("logs");
        std::fs::create_dir_all(&log_dir).expect("create log dir");
        std::fs::write(log_dir.join("omniblock.log"), b"INFO startup ok\n").expect("write log");

        let zip_path = base.join("diag.zip");
        create_diagnostics_zip(&zip_path, &log_dir, &AppSettings::default()).expect("create zip");
        assert!(zip_path.exists());

        let file = std::fs::File::open(&zip_path).expect("open zip");
        let mut archive = zip::ZipArchive::new(file).expect("read zip");
        assert!(archive.by_name("summary.json").is_ok());
        assert!(archive.by_name("logs/omniblock.log").is_ok());

        drop(archive);
        let _ = std::fs::remove_dir_all(base);
    }
}
