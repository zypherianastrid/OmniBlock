use serde::{Deserialize, Serialize};
use std::path::Path;

use crate::error::OmniBlockError;
use crate::net::system_proxy::{
    capture_wininet_snapshot, restore_wininet_snapshot, WinInetSnapshot,
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SafetySnapshot {
    pub wininet: WinInetSnapshot,
    pub captured_at: String,
}

fn snapshot_path(data_dir: &Path) -> std::path::PathBuf {
    data_dir.join("safety-snapshot.json")
}

fn lock_path(data_dir: &Path) -> std::path::PathBuf {
    data_dir.join("active.lock")
}

pub fn save_snapshot_and_mark_active(data_dir: &Path) -> Result<(), OmniBlockError> {
    std::fs::create_dir_all(data_dir)?;
    let snap_file = snapshot_path(data_dir);
    if !snap_file.exists() {
        let wininet = capture_wininet_snapshot()?;
        let snap = SafetySnapshot {
            wininet,
            captured_at: chrono::Utc::now().to_rfc3339(),
        };
        let json = serde_json::to_string_pretty(&snap)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
        std::fs::write(&snap_file, json)?;
    }
    std::fs::write(lock_path(data_dir), chrono::Utc::now().to_rfc3339())?;
    Ok(())
}

pub fn restore_and_clear_lock(data_dir: &Path) -> Result<(), OmniBlockError> {
    let snap_file = snapshot_path(data_dir);
    if snap_file.exists() {
        let content = std::fs::read_to_string(&snap_file)?;
        if let Ok(snap) = serde_json::from_str::<SafetySnapshot>(&content) {
            restore_wininet_snapshot(&snap.wininet)?;
        }
        let _ = std::fs::remove_file(&snap_file);
    }
    let lock = lock_path(data_dir);
    if lock.exists() {
        let _ = std::fs::remove_file(&lock);
    }
    Ok(())
}

pub fn recover_if_dirty_shutdown(data_dir: &Path) -> Result<bool, OmniBlockError> {
    let lock = lock_path(data_dir);
    if lock.exists() {
        tracing::warn!(
            "Terdeteksi penutupan tidak bersih sebelumnya; memulihkan konfigurasi jaringan..."
        );
        restore_and_clear_lock(data_dir)?;
        return Ok(true);
    }
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dirty_shutdown_marker_triggers_recovery() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_safety_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).expect("create dir");
        std::fs::write(lock_path(&dir), "2026-12-15T00:00:00Z").expect("write lock");

        let recovered = recover_if_dirty_shutdown(&dir).expect("recover");
        assert!(recovered);
        assert!(!lock_path(&dir).exists());

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn clean_shutdown_does_not_trigger_recovery() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_safety_clean_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).expect("create dir");
        let recovered = recover_if_dirty_shutdown(&dir).expect("recover");
        assert!(!recovered);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn corrupt_snapshot_during_dirty_shutdown_still_clears_lock() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_safety_corrupt_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).expect("create dir");
        std::fs::write(snapshot_path(&dir), "{not valid json").expect("write corrupt snap");
        std::fs::write(lock_path(&dir), "2026-12-16T00:00:00Z").expect("write lock");

        let recovered = recover_if_dirty_shutdown(&dir).expect("recover");
        assert!(recovered);
        assert!(!lock_path(&dir).exists());
        assert!(!snapshot_path(&dir).exists());

        let _ = std::fs::remove_dir_all(dir);
    }
}
