use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::OmniBlockError;

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub scope_label: String,
    pub level: String,
    pub is_default: bool,
    pub ad_block: bool,
    pub anti_tracker: bool,
    pub malware_block: bool,
    #[serde(default)]
    pub avatar: String,
}

pub fn get_active_profile(conn: &Connection, profile_id: &str) -> Result<Profile, OmniBlockError> {
    let profile = conn.query_row(
        "SELECT id, name, scope_label, level, is_default, ad_block, anti_tracker, malware_block, COALESCE(avatar, '')
         FROM profiles WHERE id = ?1",
        [profile_id],
        |r| {
            Ok(Profile {
                id: r.get(0)?,
                name: r.get(1)?,
                scope_label: r.get(2)?,
                level: r.get(3)?,
                is_default: r.get::<_, i64>(4)? != 0,
                ad_block: r.get::<_, i64>(5)? != 0,
                anti_tracker: r.get::<_, i64>(6)? != 0,
                malware_block: r.get::<_, i64>(7)? != 0,
                avatar: r.get(8)?,
            })
        },
    )?;
    Ok(profile)
}

pub fn list_profiles(conn: &Connection) -> Result<Vec<Profile>, OmniBlockError> {
    let mut stmt = conn.prepare(
        "SELECT id, name, scope_label, level, is_default, ad_block, anti_tracker, malware_block, COALESCE(avatar, '')
         FROM profiles
         ORDER BY is_default DESC, created_at ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Profile {
            id: r.get(0)?,
            name: r.get(1)?,
            scope_label: r.get(2)?,
            level: r.get(3)?,
            is_default: r.get::<_, i64>(4)? != 0,
            ad_block: r.get::<_, i64>(5)? != 0,
            anti_tracker: r.get::<_, i64>(6)? != 0,
            malware_block: r.get::<_, i64>(7)? != 0,
            avatar: r.get(8)?,
        })
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn create_profile(
    conn: &Connection,
    name: &str,
    scope_label: &str,
    level: &str,
) -> Result<Profile, OmniBlockError> {
    let clean_name = name.trim();
    if clean_name.is_empty() {
        return Err(OmniBlockError::Validation(
            "Nama profil tidak boleh kosong".to_string(),
        ));
    }
    if !matches!(level, "standard" | "balanced" | "strict") {
        return Err(OmniBlockError::Validation(format!(
            "Level profil tidak valid: {level}"
        )));
    }
    let id = format!(
        "profile-{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
    );
    conn.execute(
        "INSERT INTO profiles (id, name, scope_label, level, is_default, ad_block, anti_tracker, malware_block, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, 1, 1, 1, datetime('now'))",
        params![id, clean_name, scope_label.trim(), level],
    )?;
    conn.execute(
        "INSERT OR IGNORE INTO profile_rules (profile_id, rules_text, updated_at)
         VALUES (?1, '', datetime('now'))",
        params![id],
    )?;
    get_active_profile(conn, &id)
}

pub fn update_profile(conn: &Connection, profile: &Profile) -> Result<Profile, OmniBlockError> {
    if profile.name.trim().is_empty() {
        return Err(OmniBlockError::Validation(
            "Nama profil tidak boleh kosong".to_string(),
        ));
    }
    if !matches!(profile.level.as_str(), "standard" | "balanced" | "strict") {
        return Err(OmniBlockError::Validation(format!(
            "Level profil tidak valid: {}",
            profile.level
        )));
    }
    let avatar_clean = profile.avatar.trim();
    if avatar_clean.len() > 400_000 {
        return Err(OmniBlockError::Validation(
            "Ukuran avatar terlalu besar (maks. ~300 KB setelah kompresi)".to_string(),
        ));
    }
    if !avatar_clean.is_empty()
        && !avatar_clean.starts_with("data:image/")
        && !avatar_clean.starts_with("https://")
        && !avatar_clean.starts_with("http://")
    {
        return Err(OmniBlockError::Validation(
            "Format URL avatar tidak valid (gunakan https://, http://, atau gambar lokal)"
                .to_string(),
        ));
    }
    let changed = conn.execute(
        "UPDATE profiles
         SET name = ?1, scope_label = ?2, level = ?3,
             ad_block = ?4, anti_tracker = ?5, malware_block = ?6, avatar = ?7
         WHERE id = ?8",
        params![
            profile.name.trim(),
            profile.scope_label.trim(),
            profile.level,
            i64::from(profile.ad_block),
            i64::from(profile.anti_tracker),
            i64::from(profile.malware_block),
            avatar_clean,
            profile.id,
        ],
    )?;
    if changed == 0 {
        return Err(OmniBlockError::Validation(format!(
            "Profil '{}' tidak ditemukan",
            profile.id
        )));
    }
    get_active_profile(conn, &profile.id)
}

pub fn delete_profile(conn: &Connection, id: &str) -> Result<Vec<Profile>, OmniBlockError> {
    let target = get_active_profile(conn, id)?;
    if target.is_default {
        return Err(OmniBlockError::Validation(
            "Profil bawaan tidak dapat dihapus".to_string(),
        ));
    }
    conn.execute(
        "UPDATE settings SET active_profile_id = 'personal' WHERE active_profile_id = ?1",
        [id],
    )?;
    conn.execute("DELETE FROM profiles WHERE id = ?1", [id])?;
    list_profiles(conn)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db;

    #[test]
    fn multi_profile_crud_works() {
        let temp = std::env::temp_dir().join(format!(
            "omniblock_profiles_{}.db",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let conn = init_db(&temp).expect("db init");
        let all = list_profiles(&conn).expect("list");
        assert!(all.len() >= 3);

        let created = create_profile(&conn, "Gaming", "Hanya game", "standard").expect("create");
        assert_eq!(created.name, "Gaming");

        let updated = update_profile(
            &conn,
            &Profile {
                name: "Gaming Pro".to_string(),
                ..created.clone()
            },
        )
        .expect("update");
        assert_eq!(updated.name, "Gaming Pro");

        let after_del = delete_profile(&conn, &created.id).expect("delete");
        assert!(!after_del.iter().any(|p| p.id == created.id));

        drop(conn);
        let _ = std::fs::remove_file(temp);
    }
}
