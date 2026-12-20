use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::OmniBlockError;

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub launch_on_startup: bool,
    pub notifications_enabled: bool,
    pub silent_mode: bool,
    pub auto_update: bool,
    pub language: String,
    pub theme: String,
    pub active_profile_id: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            launch_on_startup: true,
            notifications_enabled: true,
            silent_mode: false,
            auto_update: true,
            language: "id".to_string(),
            theme: "light".to_string(),
            active_profile_id: "personal".to_string(),
        }
    }
}

impl AppSettings {
    pub fn validate(&self) -> Result<(), OmniBlockError> {
        if !matches!(self.language.as_str(), "id" | "en") {
            return Err(OmniBlockError::Validation(format!(
                "Bahasa tidak didukung: {}",
                self.language
            )));
        }
        if !matches!(self.theme.as_str(), "light" | "dark" | "system") {
            return Err(OmniBlockError::Validation(format!(
                "Tema tidak didukung: {}",
                self.theme
            )));
        }
        if self.active_profile_id.trim().is_empty() {
            return Err(OmniBlockError::Validation(
                "ID profil aktif tidak boleh kosong".to_string(),
            ));
        }
        Ok(())
    }
}

pub fn load_settings(conn: &Connection) -> Result<AppSettings, OmniBlockError> {
    let row = conn.query_row(
        "SELECT launch_on_startup, notifications_enabled, silent_mode, auto_update, language, theme, active_profile_id
         FROM settings WHERE id = 1",
        [],
        |r| {
            Ok(AppSettings {
                launch_on_startup: r.get::<_, i64>(0)? != 0,
                notifications_enabled: r.get::<_, i64>(1)? != 0,
                silent_mode: r.get::<_, i64>(2)? != 0,
                auto_update: r.get::<_, i64>(3)? != 0,
                language: r.get(4)?,
                theme: r.get(5)?,
                active_profile_id: r.get(6)?,
            })
        },
    )?;
    Ok(row)
}

pub fn save_settings_to_db(
    conn: &Connection,
    settings: &AppSettings,
) -> Result<AppSettings, OmniBlockError> {
    settings.validate()?;
    conn.execute(
        "UPDATE settings
         SET launch_on_startup = ?1,
             notifications_enabled = ?2,
             silent_mode = ?3,
             auto_update = ?4,
             language = ?5,
             theme = ?6,
             active_profile_id = ?7,
             updated_at = datetime('now')
         WHERE id = 1",
        params![
            i64::from(settings.launch_on_startup),
            i64::from(settings.notifications_enabled),
            i64::from(settings.silent_mode),
            i64::from(settings.auto_update),
            settings.language,
            settings.theme,
            settings.active_profile_id,
        ],
    )?;
    load_settings(conn)
}

pub fn reset_settings_in_db(conn: &Connection) -> Result<AppSettings, OmniBlockError> {
    let defaults = AppSettings::default();
    save_settings_to_db(conn, &defaults)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db;

    #[test]
    fn settings_roundtrip_and_reset() {
        let temp = std::env::temp_dir().join(format!(
            "omniblock_settings_{}.db",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let conn = init_db(&temp).expect("db init");
        let loaded = load_settings(&conn).expect("load default");
        assert_eq!(loaded, AppSettings::default());

        let updated = AppSettings {
            launch_on_startup: false,
            notifications_enabled: false,
            silent_mode: true,
            auto_update: false,
            language: "en".to_string(),
            theme: "dark".to_string(),
            active_profile_id: "personal".to_string(),
        };
        let saved = save_settings_to_db(&conn, &updated).expect("save updated");
        assert_eq!(saved, updated);

        let reset = reset_settings_in_db(&conn).expect("reset");
        assert_eq!(reset, AppSettings::default());

        drop(conn);
        let _ = std::fs::remove_file(temp);
    }
}
