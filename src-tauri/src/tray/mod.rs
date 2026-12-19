use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Runtime,
};

use crate::error::OmniBlockError;
use crate::safety::restore_and_clear_lock;
use crate::state::AppState;

pub const TRAY_ID: &str = "omniblock-tray";

pub fn setup_tray<R: Runtime>(app: &AppHandle<R>, visible: bool) -> Result<(), OmniBlockError> {
    let status_item = MenuItem::with_id(app, "status", "Perlindungan: Aktif", false, None::<&str>)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;
    let open_item = MenuItem::with_id(app, "open", "Buka OmniBlock", true, None::<&str>)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;
    let quit_item = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    let menu = Menu::with_items(app, &[&status_item, &open_item, &quit_item])
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip("OmniBlock · Perlindungan Aktif")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => {
                show_main_window(app);
            }
            "quit" => {
                if let Some(state) = app.try_state::<AppState>() {
                    let _ = restore_and_clear_lock(&state.data_dir);
                }
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let tray = builder
        .build(app)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    tray.set_visible(visible)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    Ok(())
}

pub fn set_tray_visible<R: Runtime>(
    app: &AppHandle<R>,
    visible: bool,
) -> Result<(), OmniBlockError> {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_visible(visible)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
    }
    Ok(())
}

pub fn update_tray_protection_tooltip<R: Runtime>(app: &AppHandle<R>, active: bool) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let tip = if active {
            "OmniBlock · Perlindungan Aktif"
        } else {
            "OmniBlock · Perlindungan Dijeda"
        };
        let _ = tray.set_tooltip(Some(tip));
    }
}

pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn toggle_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = win.hide();
        } else {
            let _ = win.show();
            let _ = win.unminimize();
            let _ = win.set_focus();
        }
    }
}
