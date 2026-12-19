use std::collections::HashSet;
use std::path::Path;

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;
use sysinfo::System;

use crate::error::OmniBlockError;

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AppEntry {
    pub id: String,
    pub name: String,
    pub category: String,
    pub exe_path: String,
    pub exe_name: String,
    pub status: String,
    pub enabled: bool,
    pub blocked_count: u64,
    pub pinned_fallback: bool,
    pub detected_new: bool,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub newly_detected: u32,
    pub total_apps: u32,
    pub apps: Vec<AppEntry>,
}

pub fn list_apps(conn: &Connection) -> Result<Vec<AppEntry>, OmniBlockError> {
    let mut stmt = conn.prepare(
        "SELECT id, name, category, exe_path, exe_name, status, enabled, blocked_count, pinned_fallback, detected_new
         FROM apps
         ORDER BY blocked_count DESC, name ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        let exe_path: String = r.get(3)?;
        let icon_data_url = crate::icons::extract_exe_icon_data_url(&exe_path);
        Ok(AppEntry {
            id: r.get(0)?,
            name: r.get(1)?,
            category: r.get(2)?,
            exe_path,
            exe_name: r.get(4)?,
            status: r.get(5)?,
            enabled: r.get::<_, i64>(6)? != 0,
            blocked_count: r.get::<_, i64>(7)?.max(0) as u64,
            pinned_fallback: r.get::<_, i64>(8)? != 0,
            detected_new: r.get::<_, i64>(9)? != 0,
            icon_data_url,
        })
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn toggle_app(
    conn: &Connection,
    id: &str,
    enabled: bool,
) -> Result<Vec<AppEntry>, OmniBlockError> {
    let new_status = if enabled { "protected" } else { "disabled" };
    let changed = conn.execute(
        "UPDATE apps SET enabled = ?1, status = CASE WHEN pinned_fallback = 1 AND ?1 = 1 THEN 'partial' ELSE ?2 END, detected_new = 0 WHERE id = ?3",
        params![i64::from(enabled), new_status, id],
    )?;
    if changed == 0 {
        return Err(OmniBlockError::Validation(format!(
            "Aplikasi '{id}' tidak ditemukan"
        )));
    }
    list_apps(conn)
}

pub fn grant_app_permission(conn: &Connection, id: &str) -> Result<Vec<AppEntry>, OmniBlockError> {
    let changed = conn.execute(
        "UPDATE apps SET enabled = 1, status = CASE WHEN pinned_fallback = 1 THEN 'partial' ELSE 'protected' END, detected_new = 0 WHERE id = ?1",
        params![id],
    )?;
    if changed == 0 {
        return Err(OmniBlockError::Validation(format!(
            "Aplikasi '{id}' tidak ditemukan"
        )));
    }
    list_apps(conn)
}

pub fn add_app_by_exe(conn: &Connection, exe_path: &str) -> Result<AppEntry, OmniBlockError> {
    let path = Path::new(exe_path.trim());
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| OmniBlockError::Validation("Path executable tidak valid".to_string()))?;
    let exe_lower = file_name.to_ascii_lowercase();
    let stem = path
        .file_stem()
        .and_then(|n| n.to_str())
        .unwrap_or(file_name);

    let (friendly, category, pinned) = classify_exe(&exe_lower, stem);
    let id = format!("app-{}", exe_lower.replace('.', "-"));
    let status = if pinned { "partial" } else { "protected" };

    conn.execute(
        "INSERT OR REPLACE INTO apps (id, name, category, exe_path, exe_name, status, enabled, blocked_count, pinned_fallback, detected_new, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, 0, ?7, 0, datetime('now'))",
        params![id, friendly, category, exe_path, exe_lower, status, i64::from(pinned)],
    )?;

    let icon_data_url = crate::icons::extract_exe_icon_data_url(exe_path);
    Ok(AppEntry {
        id,
        name: friendly,
        category,
        exe_path: exe_path.to_string(),
        exe_name: exe_lower,
        status: status.to_string(),
        enabled: true,
        blocked_count: 0,
        pinned_fallback: pinned,
        detected_new: false,
        icon_data_url,
    })
}

pub fn scan_installed_and_running_apps(conn: &Connection) -> Result<ScanResult, OmniBlockError> {
    let existing: HashSet<String> = {
        let mut stmt = conn.prepare("SELECT exe_name FROM apps")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        let mut set = HashSet::new();
        for r in rows {
            set.insert(r?.to_ascii_lowercase());
        }
        set
    };

    let mut discovered: Vec<(String, String, String, String, bool)> = Vec::new();
    let mut seen_exe = existing.clone();

    // 1. Pindai proses yang sedang berjalan via sysinfo (termasuk komponen sistem Windows)
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    for proc_info in sys.processes().values() {
        let exe_path_opt = proc_info.exe();
        let raw_name = exe_path_opt
            .and_then(|p| p.file_name().and_then(|n| n.to_str()))
            .or_else(|| proc_info.name().to_str());
        let Some(fname) = raw_name else { continue };
        let lower = fname.to_ascii_lowercase();
        if !lower.ends_with(".exe") {
            continue;
        }
        if seen_exe.contains(&lower) || !is_trackable_exe(&lower, exe_path_opt) {
            continue;
        }
        seen_exe.insert(lower.clone());
        let resolved_path = exe_path_opt
            .map(|p| p.display().to_string())
            .unwrap_or_else(|| default_system_exe_path(&lower));
        let stem = Path::new(&lower)
            .file_stem()
            .and_then(|n| n.to_str())
            .unwrap_or(fname);
        let (friendly, cat, pinned) = classify_exe(&lower, stem);
        discovered.push((lower, friendly, cat, resolved_path, pinned));
    }

    // 2. Pastikan layanan jaringan inti Windows yang aktif pada sesi ini ikut terdaftar
    #[cfg(target_os = "windows")]
    for sys_exe in [
        "svchost.exe",
        "msedgewebview2.exe",
        "windowspackagemanagerserver.exe",
    ] {
        let lower = sys_exe.to_string();
        if !seen_exe.contains(&lower) {
            let candidate = default_system_exe_path(&lower);
            if sys_exe == "svchost.exe" || Path::new(&candidate).exists() {
                seen_exe.insert(lower.clone());
                let (friendly, cat, pinned) = classify_exe(&lower, sys_exe);
                discovered.push((lower, friendly, cat, candidate, pinned));
            }
        }
    }

    // 3. Pindai Windows Registry Uninstall & App Paths entries
    #[cfg(target_os = "windows")]
    {
        scan_registry_uninstall(&mut seen_exe, &mut discovered);
        scan_registry_app_paths(&mut seen_exe, &mut discovered);
    }

    let mut newly_detected: u32 = 0;
    for (exe_name, name, category, exe_path, pinned) in discovered.into_iter().take(250) {
        let id = format!("app-{}", exe_name.replace('.', "-"));
        let status = if pinned {
            "needs_permission"
        } else {
            "protected"
        };
        let inserted = conn.execute(
            "INSERT OR IGNORE INTO apps (id, name, category, exe_path, exe_name, status, enabled, blocked_count, pinned_fallback, detected_new, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, 1, datetime('now'))",
            params![
                id,
                name,
                category,
                exe_path,
                exe_name,
                status,
                i64::from(!pinned),
                i64::from(pinned),
            ],
        )?;
        if inserted > 0 {
            newly_detected += 1;
        }
    }

    let apps = list_apps(conn)?;
    let total_apps = apps.len() as u32;
    Ok(ScanResult {
        newly_detected,
        total_apps,
        apps,
    })
}

#[cfg(target_os = "windows")]
fn find_exe_from_registry_entry(entry: &winreg::RegKey) -> Option<String> {
    let icon = entry
        .get_value::<String, _>("DisplayIcon")
        .unwrap_or_default();
    let clean_icon = icon
        .split(',')
        .next()
        .unwrap_or("")
        .trim()
        .trim_matches('"');
    if clean_icon.to_ascii_lowercase().ends_with(".exe") && !is_installer_or_helper_name(clean_icon)
    {
        return Some(clean_icon.to_string());
    }

    let loc = entry
        .get_value::<String, _>("InstallLocation")
        .unwrap_or_default();
    let clean_loc = loc.trim().trim_matches('"');
    if clean_loc.is_empty() {
        return None;
    }
    let dir = Path::new(clean_loc);
    let entries = std::fs::read_dir(dir).ok()?;
    for item in entries.flatten().take(24) {
        let path = item.path();
        if path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("exe"))
        {
            let p_str = path.display().to_string();
            if !is_installer_or_helper_name(&p_str) {
                return Some(p_str);
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn scan_registry_uninstall(
    seen_exe: &mut HashSet<String>,
    out: &mut Vec<(String, String, String, String, bool)>,
) {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let roots = [
        (
            RegKey::predef(HKEY_LOCAL_MACHINE),
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
        (
            RegKey::predef(HKEY_LOCAL_MACHINE),
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
        (
            RegKey::predef(HKEY_CURRENT_USER),
            r"Software\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
    ];

    for (root, subkey_path) in roots {
        let Ok(uninstall) = root.open_subkey(subkey_path) else {
            continue;
        };
        for name in uninstall.enum_keys().flatten() {
            let Ok(entry) = uninstall.open_subkey(&name) else {
                continue;
            };
            let Ok(display_name) = entry.get_value::<String, _>("DisplayName") else {
                continue;
            };
            let dn_lower = display_name.to_ascii_lowercase();
            if [
                "redistributable",
                "runtime",
                "visual c++",
                ".net ",
                "sdk",
                "hotfix",
                "security update",
                "driver package",
            ]
            .iter()
            .any(|k| dn_lower.contains(k))
            {
                continue;
            }
            let Some(clean_path) = find_exe_from_registry_entry(&entry) else {
                continue;
            };
            let p = Path::new(&clean_path);
            let Some(fname) = p.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            let lower = fname.to_ascii_lowercase();
            if seen_exe.contains(&lower) || !is_trackable_exe(&lower, Some(p)) {
                continue;
            }
            seen_exe.insert(lower.clone());
            let (classified_name, cat, pinned) = classify_exe(&lower, display_name.trim());
            let final_name = if classified_name == lower {
                display_name.trim().to_string()
            } else {
                classified_name
            };
            out.push((lower, final_name, cat, clean_path, pinned));
        }
    }
}

#[cfg(target_os = "windows")]
fn scan_registry_app_paths(
    seen_exe: &mut HashSet<String>,
    out: &mut Vec<(String, String, String, String, bool)>,
) {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let subkey = r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths";
    for root in [
        RegKey::predef(HKEY_LOCAL_MACHINE),
        RegKey::predef(HKEY_CURRENT_USER),
    ] {
        let Ok(app_paths) = root.open_subkey(subkey) else {
            continue;
        };
        for key_name in app_paths.enum_keys().flatten() {
            let Ok(entry) = app_paths.open_subkey(&key_name) else {
                continue;
            };
            let Ok(raw_path) = entry.get_value::<String, _>("") else {
                continue;
            };
            let clean_path = raw_path.trim().trim_matches('"');
            if !clean_path.to_ascii_lowercase().ends_with(".exe") {
                continue;
            }
            let p = Path::new(clean_path);
            let Some(fname) = p.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            let lower = fname.to_ascii_lowercase();
            if seen_exe.contains(&lower) || !is_trackable_exe(&lower, Some(p)) {
                continue;
            }
            seen_exe.insert(lower.clone());
            let stem = p.file_stem().and_then(|n| n.to_str()).unwrap_or(fname);
            let (friendly, cat, pinned) = classify_exe(&lower, stem);
            out.push((lower, friendly, cat, clean_path.to_string(), pinned));
        }
    }
}

fn default_system_exe_path(exe_lower: &str) -> String {
    let win_dir = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".to_string());
    match exe_lower {
        "msedgewebview2.exe" => {
            r"C:\Program Files (x86)\Microsoft\EdgeWebView\Application\msedgewebview2.exe"
                .to_string()
        }
        "windowspackagemanagerserver.exe" => {
            r"WindowsApps\Microsoft.DesktopAppInstaller\WindowsPackageManagerServer.exe".to_string()
        }
        _ => format!(r"{win_dir}\System32\{exe_lower}"),
    }
}

fn is_system_network_exe(exe_lower: &str) -> bool {
    matches!(
        exe_lower,
        "svchost.exe"
            | "msedgewebview2.exe"
            | "windowspackagemanagerserver.exe"
            | "onedrive.exe"
            | "searchhost.exe"
            | "widgets.exe"
            | "backgroundtaskhost.exe"
            | "smartscreen.exe"
            | "winstore.app.exe"
            | "phoneexperiencehost.exe"
            | "explorer.exe"
    )
}

fn is_installer_or_helper_name(path_or_name: &str) -> bool {
    let fname = Path::new(path_or_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(path_or_name)
        .to_ascii_lowercase();
    fname.starts_with("unins")
        || fname.contains("uninstall")
        || fname.contains("setup")
        || fname.contains("install")
        || fname.contains("updater")
        || fname.contains("crashpad")
        || fname.contains("crashreporter")
        || fname.contains("helper")
        || fname.contains("elevat")
}

fn is_trackable_exe(exe_lower: &str, exe_path: Option<&Path>) -> bool {
    const IGNORED_NOISE: &[&str] = &[
        "omniblock.exe",
        "conhost.exe",
        "cmd.exe",
        "powershell.exe",
        "pwsh.exe",
        "windowsterminal.exe",
        "wt.exe",
        "openconsole.exe",
        "taskkill.exe",
        "taskmgr.exe",
        "reg.exe",
        "certutil.exe",
        "sc.exe",
        "audiodg.exe",
        "dwm.exe",
        "csrss.exe",
        "smss.exe",
        "wininit.exe",
        "winlogon.exe",
        "lsass.exe",
        "services.exe",
        "fontdrvhost.exe",
        "sihost.exe",
        "ctfmon.exe",
        "dllhost.exe",
        "rundll32.exe",
        "wmiprvse.exe",
        "werfault.exe",
        "runtimebroker.exe",
        "applicationframehost.exe",
        "startmenuexperiencehost.exe",
        "shellexperiencehost.exe",
        "lockapp.exe",
        "node.exe",
        "python.exe",
        "pythonw.exe",
        "cargo.exe",
        "rustc.exe",
    ];
    if IGNORED_NOISE.contains(&exe_lower)
        || exe_lower.starts_with("omniblock")
        || is_installer_or_helper_name(exe_lower)
    {
        return false;
    }
    if is_system_network_exe(exe_lower) {
        return true;
    }
    if let Some(path) = exe_path {
        let lower_path = path.to_string_lossy().to_ascii_lowercase();
        if lower_path.contains(r"\temp\") || lower_path.contains(r"\windows\servicing") {
            return false;
        }
        return true;
    }
    false
}

pub fn classify_exe(exe_lower: &str, fallback_name: &str) -> (String, String, bool) {
    match exe_lower {
        "chrome.exe" => ("Google Chrome".to_string(), "Browser".to_string(), false),
        "firefox.exe" => ("Mozilla Firefox".to_string(), "Browser".to_string(), false),
        "msedge.exe" => ("Microsoft Edge".to_string(), "Browser".to_string(), false),
        "brave.exe" => ("Brave Browser".to_string(), "Browser".to_string(), false),
        "opera.exe" => ("Opera Browser".to_string(), "Browser".to_string(), false),
        "vivaldi.exe" => ("Vivaldi Browser".to_string(), "Browser".to_string(), false),
        "arc.exe" => ("Arc Browser".to_string(), "Browser".to_string(), false),
        "spotify.exe" => ("Spotify".to_string(), "Pemutar musik".to_string(), true),
        "discord.exe" => ("Discord".to_string(), "Obrolan".to_string(), true),
        "telegram.exe" => ("Telegram".to_string(), "Obrolan".to_string(), true),
        "whatsapp.exe" | "whatsapp.root.exe" => {
            ("WhatsApp".to_string(), "Obrolan".to_string(), false)
        }
        "slack.exe" => ("Slack".to_string(), "Obrolan".to_string(), false),
        "teams.exe" | "ms-teams.exe" => (
            "Microsoft Teams".to_string(),
            "Rapat video".to_string(),
            false,
        ),
        "zoom.exe" => ("Zoom".to_string(), "Rapat video".to_string(), false),
        "utorrent.exe" => ("uTorrent".to_string(), "Unduhan".to_string(), true),
        "qbittorrent.exe" => ("qBittorrent".to_string(), "Unduhan".to_string(), false),
        "idman.exe" => (
            "Internet Download Manager".to_string(),
            "Unduhan".to_string(),
            false,
        ),
        "steam.exe" => ("Steam".to_string(), "Game".to_string(), false),
        "epicgameslauncher.exe" => ("Epic Games Launcher".to_string(), "Game".to_string(), false),
        "riotclientservices.exe" => ("Riot Client".to_string(), "Game".to_string(), false),
        "vlc.exe" => (
            "VLC Media Player".to_string(),
            "Pemutar video".to_string(),
            false,
        ),
        "obs64.exe" => ("OBS Studio".to_string(), "Perekam layar".to_string(), false),
        "notion.exe" => ("Notion".to_string(), "Produktivitas".to_string(), false),
        "code.exe" => (
            "Visual Studio Code".to_string(),
            "Developer".to_string(),
            false,
        ),
        "cursor.exe" => ("Cursor".to_string(), "Developer".to_string(), false),
        "svchost.exe" => (
            "Layanan Sistem Windows".to_string(),
            "Sistem".to_string(),
            false,
        ),
        "msedgewebview2.exe" => (
            "Microsoft Edge WebView2".to_string(),
            "Sistem".to_string(),
            false,
        ),
        "windowspackagemanagerserver.exe" => (
            "Windows Package Manager".to_string(),
            "Sistem".to_string(),
            false,
        ),
        "onedrive.exe" => (
            "Microsoft OneDrive".to_string(),
            "Sistem".to_string(),
            false,
        ),
        "searchhost.exe" => ("Windows Search".to_string(), "Sistem".to_string(), false),
        "widgets.exe" => ("Windows Widgets".to_string(), "Sistem".to_string(), false),
        "backgroundtaskhost.exe" => (
            "Windows Background Host".to_string(),
            "Sistem".to_string(),
            false,
        ),
        "smartscreen.exe" => (
            "Windows SmartScreen".to_string(),
            "Sistem".to_string(),
            false,
        ),
        "winstore.app.exe" => ("Microsoft Store".to_string(), "Sistem".to_string(), false),
        "phoneexperiencehost.exe" => ("Phone Link".to_string(), "Sistem".to_string(), false),
        "explorer.exe" => ("Windows Explorer".to_string(), "Sistem".to_string(), false),
        "systemsettings.exe" => ("Windows Settings".to_string(), "Sistem".to_string(), false),
        "taskhostw.exe" => ("Windows Task Host".to_string(), "Sistem".to_string(), false),
        "searchindexer.exe" | "searchprotocolhost.exe" | "searchfilterhost.exe" => (
            "Windows Search Indexer".to_string(),
            "Sistem".to_string(),
            false,
        ),
        "notepad.exe" => ("Notepad".to_string(), "Produktivitas".to_string(), false),
        "snippingtool.exe" => (
            "Snipping Tool".to_string(),
            "Produktivitas".to_string(),
            false,
        ),
        "wmplayer.exe" => (
            "Windows Media Player".to_string(),
            "Pemutar video".to_string(),
            false,
        ),
        _ => (fallback_name.to_string(), "Desktop".to_string(), false),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db;

    #[test]
    fn add_toggle_and_grant_app_work() {
        let temp = std::env::temp_dir().join(format!(
            "omniblock_apps_{}.db",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let conn = init_db(&temp).expect("db init");
        let added =
            add_app_by_exe(&conn, r"C:\Program Files\Spotify\spotify.exe").expect("add spotify");
        assert_eq!(added.name, "Spotify");
        assert!(added.pinned_fallback);
        assert_eq!(added.status, "partial");

        let list = toggle_app(&conn, &added.id, false).expect("disable");
        assert!(!list[0].enabled);
        assert_eq!(list[0].status, "disabled");

        let granted = grant_app_permission(&conn, &added.id).expect("grant");
        assert!(granted[0].enabled);

        // Pastikan sistem & aplikasi desktop umum terdeteksi sedangkan uninstaller diabaikan
        assert!(is_trackable_exe(
            "svchost.exe",
            Some(Path::new(r"C:\Windows\System32\svchost.exe"))
        ));
        assert!(is_trackable_exe(
            "code.exe",
            Some(Path::new(r"C:\Program Files\Microsoft VS Code\Code.exe"))
        ));
        assert!(!is_trackable_exe(
            "unins000.exe",
            Some(Path::new(r"C:\Program Files\App\unins000.exe"))
        ));

        let scan = scan_installed_and_running_apps(&conn).expect("scan apps");
        assert!(
            scan.total_apps >= 4,
            "scan must detect browsers, system services, and desktop apps, got {}",
            scan.total_apps
        );

        drop(conn);
        let _ = std::fs::remove_file(temp);
    }
}
