pub mod apps;
pub mod browsers;
pub mod commands;
pub mod db;
pub mod engine;
pub mod error;
pub mod icons;
pub mod net;
pub mod parental;
pub mod profiles;
pub mod safety;
pub mod settings;
pub mod state;
pub mod stats;
pub mod tray;
pub mod updater;
pub mod validation;

use parking_lot::{Mutex, RwLock};
#[cfg(debug_assertions)]
use specta_typescript::{BigIntExportBehavior, Typescript};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use tauri::{Emitter, Manager, RunEvent, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tauri_specta::{collect_commands, Builder};
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

use crate::commands::{
    add_app_exe, add_browser_exe, add_exception_cmd, apply_protection_runtime, check_update,
    clear_notifications_cmd, clear_stats_cmd, create_profile_cmd, delete_parental_list_cmd,
    delete_profile_cmd, download_and_install_update, export_diagnostics, export_stats_report_cmd,
    get_app_info, get_apps, get_browser_settings, get_browsers, get_ca_status, get_custom_rules,
    get_dashboard_stats, get_exceptions, get_filter_lists, get_notifications, get_parental_state,
    get_profiles, get_protection_config, get_settings, get_system_mode, get_yearly_stats,
    grant_app_permission_cmd, import_filter_list_file, import_filter_list_url,
    import_parental_list_file_cmd, import_parental_list_url_cmd, install_browser_extension,
    install_ca_cert, mark_notifications_read_cmd, pause_protection, remove_ca_cert,
    remove_exception_cmd, remove_parental_pin_cmd, reset_settings, restore_network_cmd,
    resume_protection, save_browser_settings_cmd, save_custom_rules_cmd, save_parental_config_cmd,
    save_protection_config_cmd, save_settings, save_system_mode_cmd, scan_apps, scan_browsers,
    set_parental_pin_cmd, switch_profile_cmd, sync_filter_lists, test_filter_url,
    test_notification, test_parental_url_cmd, toggle_app_cmd, toggle_filter_list,
    toggle_parental_list_cmd, update_all_filter_lists, update_all_parental_lists_cmd,
    update_profile_cmd, validate_rules, verify_parental_pin_cmd,
};
use crate::db::init_db;
use crate::engine::{rebuild_engine, FilterEngine};
use crate::net::ca::{is_ca_installed_in_windows_store, CaManager};
use crate::net::system_proxy::clear_stale_loopback_proxy;
use crate::safety::{recover_if_dirty_shutdown, restore_and_clear_lock};
use crate::settings::load_settings;
use crate::state::AppState;
use crate::stats::{load_protection_config, start_new_session};
use crate::tray::{setup_tray, show_main_window};

fn resolve_data_dir<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> PathBuf {
    app.path()
        .app_local_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("OmniBlock"))
}

pub fn run() {
    let prev_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let _ = clear_stale_loopback_proxy();
        prev_hook(info);
    }));

    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();

    let builder = Builder::<tauri::Wry>::new().commands(collect_commands![
        get_settings,
        save_settings,
        reset_settings,
        get_app_info,
        test_notification,
        check_update,
        download_and_install_update,
        export_diagnostics,
        get_filter_lists,
        toggle_filter_list,
        update_all_filter_lists,
        import_filter_list_url,
        import_filter_list_file,
        get_custom_rules,
        validate_rules,
        save_custom_rules_cmd,
        test_filter_url,
        get_protection_config,
        save_protection_config_cmd,
        pause_protection,
        resume_protection,
        get_exceptions,
        add_exception_cmd,
        remove_exception_cmd,
        get_dashboard_stats,
        get_ca_status,
        install_ca_cert,
        remove_ca_cert,
        get_apps,
        scan_apps,
        toggle_app_cmd,
        grant_app_permission_cmd,
        add_app_exe,
        get_system_mode,
        save_system_mode_cmd,
        get_browsers,
        scan_browsers,
        install_browser_extension,
        add_browser_exe,
        get_browser_settings,
        save_browser_settings_cmd,
        get_yearly_stats,
        export_stats_report_cmd,
        clear_stats_cmd,
        get_profiles,
        create_profile_cmd,
        update_profile_cmd,
        delete_profile_cmd,
        switch_profile_cmd,
        get_notifications,
        mark_notifications_read_cmd,
        clear_notifications_cmd,
        restore_network_cmd,
        get_parental_state,
        save_parental_config_cmd,
        set_parental_pin_cmd,
        remove_parental_pin_cmd,
        verify_parental_pin_cmd,
        toggle_parental_list_cmd,
        update_all_parental_lists_cmd,
        import_parental_list_url_cmd,
        import_parental_list_file_cmd,
        delete_parental_list_cmd,
        test_parental_url_cmd,
    ]);

    #[cfg(debug_assertions)]
    {
        if let Err(err) = builder.export(
            Typescript::default().bigint(BigIntExportBehavior::Number),
            "../src/lib/bindings.ts",
        ) {
            eprintln!("Gagal mengekspor bindings TypeScript: {err}");
        }
    }

    let app_result = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::all()
                        & !tauri_plugin_window_state::StateFlags::VISIBLE,
                )
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);

            let data_dir = resolve_data_dir(app.handle());
            let log_dir = data_dir.join("logs");
            let ca_dir = data_dir.join("ca");
            let _ = std::fs::create_dir_all(&log_dir);

            let file_appender = tracing_appender::rolling::daily(&log_dir, "omniblock.log");
            let filter =
                EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
            let _ = tracing_subscriber::registry()
                .with(filter)
                .with(fmt::layer().with_writer(file_appender).with_ansi(false))
                .try_init();

            let recovered_dirty = recover_if_dirty_shutdown(&data_dir).unwrap_or(false);
            let _ = clear_stale_loopback_proxy();

            let db_path = data_dir.join("omniblock.db");
            let conn = init_db(&db_path)?;
            if recovered_dirty {
                let _ = crate::stats::push_notification(
                    &conn,
                    "Pemulihan crash selesai",
                    "Konfigurasi jaringan WinINet dipulihkan otomatis setelah penutupan tidak bersih.",
                    "warning",
                );
            }
            let initial_settings = load_settings(&conn)?;
            let mut initial_protection = load_protection_config(&conn)?;
            if initial_protection.paused_until.as_deref() == Some("until-restart") {
                initial_protection.enabled = true;
                initial_protection.paused_until = None;
                if let Ok(resumed) =
                    crate::stats::save_protection_config(&conn, &initial_protection)
                {
                    initial_protection = resumed;
                }
            }
            let (session_number, session_started_at) = start_new_session(&conn)?;
            let filter_cache_dir = data_dir.join("filter_cache");
            let parental_cache_dir = data_dir.join("parental_cache");
            let _ = std::fs::create_dir_all(&filter_cache_dir);
            let _ = std::fs::create_dir_all(&parental_cache_dir);
            crate::browsers::ensure_native_host_manifests(&data_dir);
            let resource_dir = app.path().resource_dir().ok();
            if let Err(err) = crate::engine::seed_bundled_uassets(
                &conn,
                resource_dir.as_deref(),
                &filter_cache_dir,
            ) {
                tracing::warn!("Gagal menyalin daftar filter uBlock bawaan: {err}");
            }
            let filter_engine = Arc::new(FilterEngine::new());
            if let Err(err) = rebuild_engine(
                &conn,
                &filter_cache_dir,
                &initial_settings.active_profile_id,
                &filter_engine,
            ) {
                tracing::warn!("Gagal membangun engine filter awal: {err}");
            }

            let parental_guard = Arc::new(crate::parental::ParentalGuard::new());
            if let Err(err) = crate::parental::rebuild_parental_guard(
                &conn,
                &parental_cache_dir,
                &parental_guard,
            ) {
                tracing::warn!("Gagal membangun engine parental awal: {err}");
            }
            let initial_parental = crate::parental::load_parental_config(&conn).ok();

            let ca_manager = Arc::new(CaManager::load_or_create(&ca_dir)?);
            let proxy_flags = Arc::new(RwLock::new(crate::net::proxy::ProxyRuntimeFlags::default()));

            let ca_trusted = Arc::new(AtomicBool::new(false));
            let silent_mode = Arc::new(AtomicBool::new(initial_settings.silent_mode));

            setup_tray(app.handle(), !initial_settings.silent_mode)?;

            let state = AppState {
                db: Arc::new(Mutex::new(conn)),
                log_dir,
                data_dir,
                ca_dir,
                filter_cache_dir,
                parental_cache_dir,
                filter_engine,
                parental_guard,
                ca_manager,
                proxy_flags,
                proxy_handle: Arc::new(Mutex::new(None)),
                dns_handle: Arc::new(Mutex::new(None)),
                ca_trusted: ca_trusted.clone(),
                silent_mode: silent_mode.clone(),
                session_number,
                session_started_at,
                session_clock: Arc::new(Mutex::new(crate::state::SessionClock::new(
                    (initial_protection.enabled && initial_protection.paused_until.is_none())
                        || initial_parental.as_ref().is_some_and(|p| p.enabled),
                ))),
                pause_generation: Arc::new(AtomicU64::new(0)),
            };

            app.manage(state);

            if !initial_settings.silent_mode {
                show_main_window(app.handle());
            }

            // [OPTIMASI-5] Jalankan pemeriksaan CA store, aktivasi runtime, serta sinkronisasi awal
            // daftar filter di background agar event loop UI tetap responsif saat startup.
            let startup_handle = app.handle().clone();
            let startup_protection = initial_protection.clone();
            tauri::async_runtime::spawn(async move {
                let handle_for_rt = startup_handle.clone();
                let _ = tauri::async_runtime::spawn_blocking(move || {
                    let trusted = is_ca_installed_in_windows_store();
                    ca_trusted.store(trusted, Ordering::Relaxed);
                    let managed_state = handle_for_rt.state::<AppState>();
                    {
                        let conn = managed_state.db.lock();
                        if let Err(err) = crate::apps::scan_installed_and_running_apps(&conn) {
                            tracing::warn!("Gagal memindai aplikasi awal: {err}");
                        }
                        if let Err(err) = crate::browsers::scan_installed_browsers(&conn) {
                            tracing::warn!("Gagal memindai browser awal: {err}");
                        }
                    }
                    if (startup_protection.enabled && startup_protection.paused_until.is_none())
                        || managed_state.parental_guard.is_enabled()
                    {
                        if let Err(err) = apply_protection_runtime(
                            &handle_for_rt,
                            &managed_state,
                            &startup_protection,
                        ) {
                            tracing::warn!("Gagal memulai runtime perlindungan awal: {err}");
                        }
                    }
                })
                .await;

                // Unduh daftar filter bawaan yang cache-nya belum ada agar blokir penuh aktif otomatis.
                let managed = startup_handle.state::<AppState>();
                let _ = sync_filter_lists(
                    &startup_handle,
                    managed.db.clone(),
                    managed.filter_cache_dir.clone(),
                    managed.filter_engine.clone(),
                    true,
                )
                .await;

                // Bila Kontrol Orang Tua aktif dan blokir dewasa dihidupkan, sinkronkan daftar yang belum terunduh.
                let need_parental_sync = {
                    let conn = managed.db.lock();
                    crate::parental::load_parental_config(&conn)
                        .map(|p| p.enabled && p.block_adult)
                        .unwrap_or(false)
                };
                if need_parental_sync
                    && crate::parental::sync_parental_lists(
                        managed.db.clone(),
                        managed.parental_cache_dir.clone(),
                        managed.parental_guard.clone(),
                        true,
                    )
                    .await
                    .is_ok()
                {
                    let _ = startup_handle.emit("parental-updated", ());
                }

                // Cek pembaruan otomatis di latar belakang bila diaktifkan di Pengaturan.
                let auto_update_enabled = {
                    let conn = managed.db.lock();
                    load_settings(&conn).map(|s| s.auto_update).unwrap_or(true)
                };
                if auto_update_enabled {
                    let api_url = crate::updater::resolve_update_api_url();
                    let update_res =
                        crate::updater::check_for_updates(&api_url, env!("CARGO_PKG_VERSION"))
                            .await;
                    if update_res.status == "available" {
                        if let Some(latest) = update_res.latest_version.as_deref() {
                            let conn = managed.db.lock();
                            let _ = crate::stats::push_notification(
                                &conn,
                                &format!("Pembaruan tersedia: v{latest}"),
                                &format!(
                                    "OmniBlock v{latest} siap diunduh dari tab Pengaturan."
                                ),
                                "info",
                            );
                        }
                        let _ = startup_handle.emit("omniblock://update-available", &update_res);
                    }
                }
            });

            tracing::info!("OmniBlock {} dimulai", env!("CARGO_PKG_VERSION"));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let silent_mode = window
                    .try_state::<AppState>()
                    .map(|state| state.silent_mode.load(Ordering::Relaxed))
                    .unwrap_or(false);
                if !silent_mode {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!());

    match app_result {
        Ok(app) => {
            app.run(|app_handle, event| {
                if let RunEvent::Exit = event {
                    if let Some(state) = app_handle.try_state::<AppState>() {
                        if let Some(proxy) = state.proxy_handle.lock().take() {
                            proxy.stop();
                        }
                        if let Some(dns) = state.dns_handle.lock().take() {
                            dns.stop();
                        }
                        let _ = restore_and_clear_lock(&state.data_dir);
                    }
                    let _ = clear_stale_loopback_proxy();
                }
            });
        }
        Err(err) => {
            eprintln!("Kesalahan fatal saat menjalankan OmniBlock: {err}");
        }
    }
}
