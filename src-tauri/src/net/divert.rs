use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::OmniBlockError;

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SystemModeConfig {
    pub enabled: bool,
    pub scope_desktop: bool,
    pub scope_games: bool,
    pub scope_browsers: bool,
    pub scope_system: bool,
    pub driver_available: bool,
    pub active_backend: String,
}

pub fn is_windivert_driver_present() -> bool {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            return dir.join("WinDivert.dll").exists() && dir.join("WinDivert64.sys").exists();
        }
    }
    false
}

pub fn load_system_mode(conn: &Connection) -> Result<SystemModeConfig, OmniBlockError> {
    let driver_available = is_windivert_driver_present();
    let active_backend = if driver_available {
        "windivert".to_string()
    } else {
        "pac_proxy_dns".to_string()
    };

    let row = conn.query_row(
        "SELECT enabled, scope_desktop, scope_games, scope_browsers, scope_system
         FROM system_mode_state WHERE id = 1",
        [],
        |r| {
            Ok(SystemModeConfig {
                enabled: r.get::<_, i64>(0)? != 0,
                scope_desktop: r.get::<_, i64>(1)? != 0,
                scope_games: r.get::<_, i64>(2)? != 0,
                scope_browsers: r.get::<_, i64>(3)? != 0,
                scope_system: r.get::<_, i64>(4)? != 0,
                driver_available,
                active_backend: active_backend.clone(),
            })
        },
    )?;
    Ok(row)
}

pub fn save_system_mode(
    conn: &Connection,
    cfg: &SystemModeConfig,
) -> Result<SystemModeConfig, OmniBlockError> {
    conn.execute(
        "UPDATE system_mode_state
         SET enabled = ?1, scope_desktop = ?2, scope_games = ?3,
             scope_browsers = ?4, scope_system = ?5, updated_at = datetime('now')
         WHERE id = 1",
        params![
            i64::from(cfg.enabled),
            i64::from(cfg.scope_desktop),
            i64::from(cfg.scope_games),
            i64::from(cfg.scope_browsers),
            i64::from(cfg.scope_system),
        ],
    )?;
    load_system_mode(conn)
}
