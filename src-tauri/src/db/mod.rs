use rusqlite::Connection;
use std::path::Path;

use crate::error::OmniBlockError;

mod embedded {
    use refinery::embed_migrations;
    embed_migrations!("migrations");
}

pub fn init_db(db_path: &Path) -> Result<Connection, OmniBlockError> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let mut conn = Connection::open(db_path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.pragma_update(None, "busy_timeout", 3000i64)?;
    conn.pragma_update(None, "foreign_keys", "ON")?;

    embedded::migrations::runner()
        .run(&mut conn)
        .map_err(|e| OmniBlockError::Database(e.to_string()))?;

    Ok(conn)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_and_defaults_succeed() {
        let temp = std::env::temp_dir().join(format!(
            "omniblock_test_{}.db",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let conn = init_db(&temp).expect("db init should succeed");
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM settings WHERE id = 1", [], |r| {
                r.get(0)
            })
            .expect("settings row should exist");
        assert_eq!(count, 1);

        let builtin_enabled: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM filter_lists
                 WHERE id IN (
                    'ublock-unbreak', 'ublock-quick-fixes', 'ublock-filters',
                    'ublock-badware', 'ublock-privacy', 'easylist',
                    'easyprivacy', 'plowe-0', 'urlhaus-1'
                 )
                   AND enabled = 1",
                [],
                |r| r.get(0),
            )
            .expect("built-in uBlock Origin filter lists query should succeed");
        assert_eq!(builtin_enabled, 9);
        drop(conn);
        let _ = std::fs::remove_file(temp);
    }
}
