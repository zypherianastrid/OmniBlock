use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::db::init_db;
use crate::engine::{list_filter_lists, load_custom_rules};
use crate::error::OmniBlockError;
use crate::settings::load_settings;
use crate::stats::{list_exceptions, load_protection_config};

pub const NATIVE_HOST_NAME: &str = "app.omniblock.native";

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct BrowserEntry {
    pub id: String,
    pub name: String,
    pub family: String,
    pub exe_path: String,
    pub extension_installed: bool,
    pub extension_version: Option<String>,
    pub native_host_registered: bool,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct BrowserSettings {
    pub sync_rules: bool,
    pub incognito_bypass: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionInstallResult {
    pub browser: BrowserEntry,
    pub extension_dir: String,
    pub native_manifest_path: String,
    pub store_notice: String,
}

pub fn list_browsers(conn: &Connection) -> Result<Vec<BrowserEntry>, OmniBlockError> {
    let mut stmt = conn.prepare(
        "SELECT id, name, family, exe_path, extension_installed, extension_version, native_host_registered
         FROM browsers
         ORDER BY name ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        let exe_path: String = r.get(3)?;
        let icon_data_url = crate::icons::extract_exe_icon_data_url(&exe_path);
        Ok(BrowserEntry {
            id: r.get(0)?,
            name: r.get(1)?,
            family: r.get(2)?,
            exe_path,
            extension_installed: r.get::<_, i64>(4)? != 0,
            extension_version: r.get(5)?,
            native_host_registered: r.get::<_, i64>(6)? != 0,
            icon_data_url,
        })
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn load_browser_settings(conn: &Connection) -> Result<BrowserSettings, OmniBlockError> {
    let row = conn.query_row(
        "SELECT sync_rules, incognito_bypass FROM browser_settings WHERE id = 1",
        [],
        |r| {
            Ok(BrowserSettings {
                sync_rules: r.get::<_, i64>(0)? != 0,
                incognito_bypass: r.get::<_, i64>(1)? != 0,
            })
        },
    )?;
    Ok(row)
}

pub fn save_browser_settings(
    conn: &Connection,
    settings: &BrowserSettings,
) -> Result<BrowserSettings, OmniBlockError> {
    conn.execute(
        "UPDATE browser_settings SET sync_rules = ?1, incognito_bypass = ?2, updated_at = datetime('now') WHERE id = 1",
        params![i64::from(settings.sync_rules), i64::from(settings.incognito_bypass)],
    )?;
    load_browser_settings(conn)
}

pub fn scan_installed_browsers(conn: &Connection) -> Result<Vec<BrowserEntry>, OmniBlockError> {
    let candidates = detect_windows_browsers();
    for (id, name, family, exe_path) in candidates {
        let native_reg = is_native_host_registered(&id);
        let (ext_installed, ext_version) = detect_extension_installed(&id);
        conn.execute(
            "INSERT INTO browsers (id, name, family, exe_path, extension_installed, extension_version, native_host_registered, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
                exe_path = excluded.exe_path,
                extension_installed = excluded.extension_installed,
                extension_version = excluded.extension_version,
                native_host_registered = excluded.native_host_registered",
            params![
                id,
                name,
                family,
                exe_path,
                i64::from(ext_installed),
                ext_version,
                i64::from(native_reg)
            ],
        )?;
    }
    list_browsers(conn)
}

pub fn add_manual_browser(
    conn: &Connection,
    exe_path: &str,
) -> Result<BrowserEntry, OmniBlockError> {
    let path = Path::new(exe_path.trim());
    let fname = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| OmniBlockError::Validation("Path browser tidak valid".to_string()))?;
    let stem = path.file_stem().and_then(|n| n.to_str()).unwrap_or(fname);
    let lower = fname.to_ascii_lowercase();
    let family = if lower.contains("firefox") || lower.contains("librewolf") {
        "firefox"
    } else {
        "chromium"
    };
    let id = format!("browser-{}", lower.replace('.', "-"));
    let native_reg = is_native_host_registered(&id);

    conn.execute(
        "INSERT INTO browsers (id, name, family, exe_path, extension_installed, extension_version, native_host_registered, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, NULL, ?5, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            family = excluded.family,
            exe_path = excluded.exe_path,
            native_host_registered = excluded.native_host_registered",
        params![id, stem, family, exe_path, i64::from(native_reg)],
    )?;

    let icon_data_url = crate::icons::extract_exe_icon_data_url(exe_path);
    Ok(BrowserEntry {
        id,
        name: stem.to_string(),
        family: family.to_string(),
        exe_path: exe_path.to_string(),
        extension_installed: false,
        extension_version: None,
        native_host_registered: native_reg,
        icon_data_url,
    })
}

/// Pastikan file manifest Native Messaging Host dan entri registry tersedia saat startup
/// tanpa membuka Windows Explorer (agar setelah install bersih ekstensi langsung terhubung).
pub fn ensure_native_host_manifests(data_dir: &Path) {
    let nm_dir = data_dir.join("native-messaging");
    if std::fs::create_dir_all(&nm_dir).is_err() {
        return;
    }
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let exe_path = exe.display().to_string();

    for (browser_id, family, file_name, manifest_json) in [
        (
            "chrome",
            "chromium",
            format!("{NATIVE_HOST_NAME}.chromium.json"),
            serde_json::json!({
                "name": NATIVE_HOST_NAME,
                "description": "OmniBlock Native Messaging Host",
                "path": exe_path,
                "type": "stdio",
                "allowed_origins": ["chrome-extension://lahnonodlhgpopkpneacnodooimaaoll/"]
            }),
        ),
        (
            "firefox",
            "firefox",
            format!("{NATIVE_HOST_NAME}.firefox.json"),
            serde_json::json!({
                "name": NATIVE_HOST_NAME,
                "description": "OmniBlock Native Messaging Host",
                "path": exe_path,
                "type": "stdio",
                "allowed_extensions": ["omniblock@omniblock.app"]
            }),
        ),
    ] {
        let manifest_file = nm_dir.join(file_name);
        if let Ok(serialized) = serde_json::to_string_pretty(&manifest_json) {
            let needs_write = std::fs::read_to_string(&manifest_file)
                .map(|cur| cur != serialized)
                .unwrap_or(true);
            if needs_write {
                let _ = std::fs::write(&manifest_file, &serialized);
            }
            let _ = register_native_host_registry(browser_id, family, &manifest_file);
            if family == "chromium" {
                let _ = register_native_host_registry("edge", family, &manifest_file);
            }
        }
    }
}

pub fn register_native_host_and_prepare_extension(
    conn: &Connection,
    data_dir: &Path,
    browser_id: &str,
) -> Result<ExtensionInstallResult, OmniBlockError> {
    let browser = list_browsers(conn)?
        .into_iter()
        .find(|b| b.id == browser_id)
        .ok_or_else(|| {
            OmniBlockError::Validation(format!("Browser '{browser_id}' tidak ditemukan"))
        })?;

    let nm_dir = data_dir.join("native-messaging");
    std::fs::create_dir_all(&nm_dir)?;

    let exe_path = std::env::current_exe()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|_| "omniblock.exe".to_string());

    let manifest_file = if browser.family == "firefox" {
        nm_dir.join(format!("{NATIVE_HOST_NAME}.firefox.json"))
    } else {
        nm_dir.join(format!("{NATIVE_HOST_NAME}.chromium.json"))
    };

    let manifest_json = if browser.family == "firefox" {
        serde_json::json!({
            "name": NATIVE_HOST_NAME,
            "description": "OmniBlock Native Messaging Host",
            "path": exe_path,
            "type": "stdio",
            "allowed_extensions": ["omniblock@omniblock.app"]
        })
    } else {
        serde_json::json!({
            "name": NATIVE_HOST_NAME,
            "description": "OmniBlock Native Messaging Host",
            "path": exe_path,
            "type": "stdio",
            "allowed_origins": ["chrome-extension://lahnonodlhgpopkpneacnodooimaaoll/"]
        })
    };

    let serialized = serde_json::to_string_pretty(&manifest_json)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;
    std::fs::write(&manifest_file, serialized)?;

    register_native_host_registry(&browser.id, &browser.family, &manifest_file)?;

    let ext_dir = resolve_extension_dir(&browser.family);
    let (ext_installed, ext_version) = detect_extension_installed(&browser.id);

    conn.execute(
        "UPDATE browsers SET extension_installed = ?1, extension_version = ?2, native_host_registered = 1 WHERE id = ?3",
        params![i64::from(ext_installed), ext_version, browser.id],
    )?;

    #[cfg(target_os = "windows")]
    {
        if Path::new(&ext_dir).exists() {
            let _ = std::process::Command::new("explorer.exe")
                .arg(&ext_dir)
                .spawn();
        }
    }

    let updated = list_browsers(conn)?
        .into_iter()
        .find(|b| b.id == browser_id)
        .unwrap_or(browser);

    Ok(ExtensionInstallResult {
        browser: updated,
        extension_dir: ext_dir,
        native_manifest_path: manifest_file.display().to_string(),
        store_notice: "Native Messaging Host terdaftar. Karena ekstensi belum dipublikasikan ke Chrome Web Store / Edge Add-ons / AMO, muat folder ekstensi melalui Mode Pengembang (Load unpacked).".to_string(),
    })
}

fn resolve_extension_dir(family: &str) -> String {
    let sub = if family == "firefox" {
        "firefox"
    } else {
        "chromium"
    };
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            for candidate in [
                dir.join("resources").join("extension").join(sub),
                dir.join("resources")
                    .join("resources")
                    .join("extension")
                    .join(sub),
                dir.join("extension").join(sub),
            ] {
                if candidate.exists() {
                    return candidate.display().to_string();
                }
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        let local = cwd.join("extension").join(sub);
        if local.exists() {
            return local.display().to_string();
        }
        let parent = cwd.parent().map(|p| p.join("extension").join(sub));
        if let Some(p) = parent {
            if p.exists() {
                return p.display().to_string();
            }
        }
    }
    format!("extension\\{sub}")
}

#[cfg(target_os = "windows")]
fn register_native_host_registry(
    browser_id: &str,
    family: &str,
    manifest_path: &Path,
) -> Result<(), OmniBlockError> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let subkey = if family == "firefox" {
        format!(r"Software\Mozilla\NativeMessagingHosts\{NATIVE_HOST_NAME}")
    } else if browser_id.contains("edge") {
        format!(r"Software\Microsoft\Edge\NativeMessagingHosts\{NATIVE_HOST_NAME}")
    } else if browser_id.contains("brave") {
        format!(r"Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\{NATIVE_HOST_NAME}")
    } else {
        format!(r"Software\Google\Chrome\NativeMessagingHosts\{NATIVE_HOST_NAME}")
    };

    let (key, _) = hkcu
        .create_subkey(&subkey)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;
    key.set_value("", &manifest_path.display().to_string())
        .map_err(|e| OmniBlockError::System(e.to_string()))?;
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn register_native_host_registry(
    _browser_id: &str,
    _family: &str,
    _manifest_path: &Path,
) -> Result<(), OmniBlockError> {
    Ok(())
}

fn detect_extension_installed(browser_id: &str) -> (bool, Option<String>) {
    #[cfg(target_os = "windows")]
    {
        const CHROMIUM_EXT_ID: &str = "lahnonodlhgpopkpneacnodooimaaoll";
        let local_app_data = std::env::var("LOCALAPPDATA").unwrap_or_default();
        let lower = browser_id.to_ascii_lowercase();
        let user_data = if lower.contains("edge") {
            PathBuf::from(&local_app_data).join(r"Microsoft\Edge\User Data")
        } else if lower.contains("brave") {
            PathBuf::from(&local_app_data).join(r"BraveSoftware\Brave-Browser\User Data")
        } else if lower.contains("chrome") {
            PathBuf::from(&local_app_data).join(r"Google\Chrome\User Data")
        } else {
            return (false, None);
        };
        for profile in ["Default", "Profile 1", "Profile 2"] {
            for pref_name in ["Secure Preferences", "Preferences"] {
                let pref_path = user_data.join(profile).join(pref_name);
                if let Ok(raw) = std::fs::read_to_string(&pref_path) {
                    if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
                        if let Some(ext) =
                            json.pointer(&format!("/extensions/settings/{CHROMIUM_EXT_ID}"))
                        {
                            let ext_path = ext.get("path").and_then(|v| v.as_str()).unwrap_or("");
                            let valid_path = !ext_path.is_empty() && Path::new(ext_path).exists();
                            if valid_path {
                                let version = std::fs::read_to_string(
                                    Path::new(ext_path).join("manifest.json"),
                                )
                                .ok()
                                .and_then(|m| serde_json::from_str::<serde_json::Value>(&m).ok())
                                .and_then(|m| {
                                    m.get("version").and_then(|v| v.as_str()).map(String::from)
                                })
                                .or_else(|| Some(env!("CARGO_PKG_VERSION").to_string()));
                                return (true, version);
                            }
                        }
                    }
                }
            }
        }
        (false, None)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = browser_id;
        (false, None)
    }
}

fn is_native_host_registered(browser_id: &str) -> bool {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let subkey = if browser_id.contains("firefox") {
            format!(r"Software\Mozilla\NativeMessagingHosts\{NATIVE_HOST_NAME}")
        } else if browser_id.contains("edge") {
            format!(r"Software\Microsoft\Edge\NativeMessagingHosts\{NATIVE_HOST_NAME}")
        } else if browser_id.contains("brave") {
            format!(r"Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\{NATIVE_HOST_NAME}")
        } else {
            format!(r"Software\Google\Chrome\NativeMessagingHosts\{NATIVE_HOST_NAME}")
        };
        hkcu.open_subkey(&subkey).is_ok()
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = browser_id;
        false
    }
}

fn detect_windows_browsers() -> Vec<(String, String, String, String)> {
    let mut found = Vec::new();
    let local_app_data = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let specs: Vec<(&str, &str, &str, Vec<String>)> = vec![
        (
            "chrome",
            "Chrome",
            "chromium",
            vec![
                r"C:\Program Files\Google\Chrome\Application\chrome.exe".to_string(),
                r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe".to_string(),
                format!(r"{local_app_data}\Google\Chrome\Application\chrome.exe"),
            ],
        ),
        (
            "firefox",
            "Firefox",
            "firefox",
            vec![
                r"C:\Program Files\Mozilla Firefox\firefox.exe".to_string(),
                r"C:\Program Files (x86)\Mozilla Firefox\firefox.exe".to_string(),
                format!(r"{local_app_data}\Mozilla Firefox\firefox.exe"),
            ],
        ),
        (
            "edge",
            "Edge",
            "chromium",
            vec![
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe".to_string(),
                r"C:\Program Files\Microsoft\Edge\Application\msedge.exe".to_string(),
                format!(r"{local_app_data}\Microsoft\Edge\Application\msedge.exe"),
            ],
        ),
        (
            "brave",
            "Brave",
            "chromium",
            vec![
                r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe".to_string(),
                r"C:\Program Files (x86)\BraveSoftware\Brave-Browser\Application\brave.exe"
                    .to_string(),
                format!(r"{local_app_data}\BraveSoftware\Brave-Browser\Application\brave.exe"),
            ],
        ),
        (
            "opera",
            "Opera",
            "chromium",
            vec![
                r"C:\Program Files\Opera\opera.exe".to_string(),
                format!(r"{local_app_data}\Programs\Opera\opera.exe"),
                format!(r"{local_app_data}\Programs\Opera GX\opera.exe"),
            ],
        ),
        (
            "vivaldi",
            "Vivaldi",
            "chromium",
            vec![
                r"C:\Program Files\Vivaldi\Application\vivaldi.exe".to_string(),
                format!(r"{local_app_data}\Vivaldi\Application\vivaldi.exe"),
            ],
        ),
        (
            "librewolf",
            "LibreWolf",
            "firefox",
            vec![
                r"C:\Program Files\LibreWolf\librewolf.exe".to_string(),
                format!(r"{local_app_data}\LibreWolf\librewolf.exe"),
            ],
        ),
    ];

    for (id, name, family, paths) in specs {
        if let Some(p) = paths
            .into_iter()
            .find(|p| !p.starts_with('\\') && Path::new(p).exists())
        {
            found.push((id.to_string(), name.to_string(), family.to_string(), p));
        }
    }
    found
}

/// [OPTIMASI-5] Menjalankan protokol Native Messaging stdio (4-byte little-endian + JSON)
/// untuk menyinkronkan aturan DNR dan selektor kosmetik dengan ekstensi browser Chromium/Firefox.
pub fn run_native_messaging_host() -> Result<(), OmniBlockError> {
    let data_dir = resolve_native_data_dir();
    let mut stdin = std::io::stdin().lock();
    let mut stdout = std::io::stdout().lock();

    let mut len_buf = [0u8; 4];
    if stdin.read_exact(&mut len_buf).is_err() {
        return Ok(());
    }
    let msg_len = u32::from_le_bytes(len_buf) as usize;
    if msg_len == 0 || msg_len > 1_048_576 {
        return Err(OmniBlockError::Validation(
            "Ukuran pesan Native Messaging tidak valid".to_string(),
        ));
    }

    let mut req_buf = vec![0u8; msg_len];
    stdin.read_exact(&mut req_buf)?;

    let response = build_native_sync_response(&data_dir, &req_buf)?;
    let out_bytes =
        serde_json::to_vec(&response).map_err(|e| OmniBlockError::System(e.to_string()))?;
    let out_len = (out_bytes.len() as u32).to_le_bytes();
    stdout.write_all(&out_len)?;
    stdout.write_all(&out_bytes)?;
    stdout.flush()?;
    Ok(())
}

fn resolve_native_data_dir() -> PathBuf {
    if let Ok(custom) = std::env::var("OMNIBLOCK_DATA_DIR") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        return PathBuf::from(local_app_data).join("app.omniblock.desktop");
    }
    std::env::temp_dir().join("OmniBlock")
}

pub fn build_native_sync_response(
    data_dir: &Path,
    request_bytes: &[u8],
) -> Result<serde_json::Value, OmniBlockError> {
    let db_path = data_dir.join("omniblock.db");
    let conn = init_db(&db_path)?;

    if let Ok(req_json) = serde_json::from_slice::<serde_json::Value>(request_bytes) {
        if let Some(domains) = req_json.get("blockedDomains").and_then(|v| v.as_array()) {
            let browser = req_json
                .get("browser")
                .and_then(|v| v.as_str())
                .unwrap_or("Browser");
            let (app_name, exe_lower) = match browser {
                "firefox" => ("Mozilla Firefox", "firefox.exe"),
                "edge" => ("Microsoft Edge", "msedge.exe"),
                _ => ("Google Chrome", "chrome.exe"),
            };
            for dom in domains.iter().filter_map(|v| v.as_str()).take(200) {
                let _ = crate::stats::record_app_stat(
                    &conn, "ads", dom, app_name, exe_lower, true, 16_384,
                );
            }
        }
    }
    let settings = load_settings(&conn)?;
    let browser_cfg = load_browser_settings(&conn)?;
    let prot = load_protection_config(&conn)?;
    let parental_active = crate::parental::load_parental_config(&conn)
        .map(|p| p.enabled)
        .unwrap_or(false);
    let is_active = prot.enabled && prot.paused_until.is_none();

    if (!is_active && !parental_active) || !browser_cfg.sync_rules {
        return Ok(serde_json::json!({
            "enabled": false,
            "syncRules": browser_cfg.sync_rules,
            "incognitoBypass": browser_cfg.incognito_bypass,
            "exceptionDomains": [],
            "generichideDomains": [],
            "cosmeticSelectors": [],
            "domainCosmeticMap": {},
            "domainCosmeticExceptions": {},
            "dnrRules": [],
        }));
    }

    const MAX_DNR_RULES: usize = 20_000;
    const MAX_GLOBAL_COSMETIC: usize = 800;
    const MAX_PER_DOMAIN_COSMETIC: usize = 80;

    let mut cosmetic_selectors: Vec<String> = Vec::new();
    let mut domain_cosmetics: std::collections::BTreeMap<String, Vec<String>> =
        std::collections::BTreeMap::new();
    let mut domain_cosmetic_exceptions: std::collections::BTreeMap<String, Vec<String>> =
        std::collections::BTreeMap::new();
    let mut generichide_domains: Vec<String> = Vec::new();
    let mut dnr_rules: Vec<serde_json::Value> = Vec::new();
    let mut exception_domains: Vec<String> = Vec::new();
    let mut next_id: u32 = 1;

    // Selalu sertakan aturan kosmetik Google Search saat ad_block & cosmetic_filter aktif
    if prot.ad_block && prot.cosmetic_filter {
        let google_ads_selectors = [
            "#taw:has([data-text-ad])",
            "#taw:has(a[href*=\"/aclk?\"])",
            "#tads",
            "#tadsb",
            "#tvcap",
            "#bottomads",
            "#rhs [data-text-ad]",
            "#rhs .commercial-unit-desktop-rhs",
            "#rhs .cu-container",
            ".uEierd",
            "[data-text-ad]",
            "[aria-label=\"Ads\"]",
            "[aria-label=\"Iklan\"]",
        ];
        for ghost in ["google.com", "google.co.id"] {
            let entry = domain_cosmetics.entry(ghost.to_string()).or_default();
            for sel in google_ads_selectors {
                if !entry.iter().any(|s| s == sel) {
                    entry.push(sel.to_string());
                }
            }
        }
        let youtube_selectors = [
            "ytd-engagement-panel-section-list-renderer[target-id^=\"shopping_panel\"]",
            "ytd-engagement-panel-section-list-renderer[target-id*=\"shopping\"]",
            "ytd-merch-shelf-renderer",
            "ytm-merch-shelf-renderer",
            "ytd-product-details-card-renderer",
            "ytd-shopping-timely-shelf-renderer",
            "#shopping-timely-shelf",
            ".ytShoppingTimelyShelfContentViewModelHost",
            ".ytp-suggested-action",
            ".ytp-suggested-action-badge",
            "ytd-ad-slot-renderer",
            "ytd-in-feed-ad-layout-renderer",
            "ytd-display-ad-renderer",
            "ytd-promoted-sparkles-web-renderer",
            "ytd-promoted-video-renderer",
            "ytd-companion-slot-renderer",
            "ytd-action-companion-ad-renderer",
            "ytd-banner-promo-renderer",
            "#masthead-ad",
            "ytd-rich-item-renderer:has(ytd-ad-slot-renderer)",
            "ytd-rich-item-renderer:has(ytd-display-ad-renderer)",
        ];
        for yhost in ["youtube.com", "m.youtube.com"] {
            let entry = domain_cosmetics.entry(yhost.to_string()).or_default();
            for sel in youtube_selectors {
                if !entry.iter().any(|s| s == sel) {
                    entry.push(sel.to_string());
                }
            }
        }
    }

    let mut badfiltered_rules: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut global_cosmetic_exceptions: std::collections::HashSet<String> =
        std::collections::HashSet::new();

    // Pastikan domain autentikasi / rotasi cookie Google, YouTube & SSO tidak pernah diblokir oleh DNR
    let critical_auth_filters = [
        "||accounts.google.com^",
        "||accounts.youtube.com^",
        "||myaccount.google.com^",
        "||ogs.google.com^",
        "||consent.google.com^",
        "||consent.youtube.com^",
        "||passwords.google.com^",
        "||oauth2.googleapis.com^",
        "||oauthaccountmanager.googleapis.com^",
        "||identitytoolkit.googleapis.com^",
        "||securetoken.googleapis.com^",
        "||reauth.googleapis.com^",
        "||jnn-pa.googleapis.com^",
        "||www.youtube.com/youtubei/v1/account/",
        "||www.youtube.com/youtubei/v1/att/",
        "||www.youtube.com/youtubei/v1/visitor_id",
        "||www.youtube.com/api/stats/watchtime",
        "||login.live.com^",
        "||login.microsoftonline.com^",
        "||appleid.apple.com^",
        "||idmsa.apple.com^",
    ];
    for url_filter in critical_auth_filters {
        dnr_rules.push(serde_json::json!({
            "id": next_id,
            "priority": 4,
            "action": { "type": "allow" },
            "condition": {
                "urlFilter": url_filter,
                "resourceTypes": ["main_frame", "sub_frame", "script", "xmlhttprequest", "image", "ping", "other"]
            }
        }));
        next_id += 1;
    }

    // Aturan Parental Control prioritas 3 (mengatasi unbreak/allow umum) + allowlist orang tua prioritas 4
    if parental_active {
        let (p_block, p_allow) = crate::parental::collect_parental_dnr_domains(&conn);
        if !p_allow.is_empty() {
            for chunk in p_allow.chunks(200) {
                dnr_rules.push(serde_json::json!({
                    "id": next_id,
                    "priority": 4,
                    "action": { "type": "allow" },
                    "condition": {
                        "requestDomains": chunk,
                        "resourceTypes": ["main_frame", "sub_frame", "script", "xmlhttprequest", "image", "media", "websocket", "other"]
                    }
                }));
                next_id += 1;
            }
        }
        if !p_block.is_empty() {
            for chunk in p_block.chunks(200) {
                dnr_rules.push(serde_json::json!({
                    "id": next_id,
                    "priority": 3,
                    "action": { "type": "block" },
                    "condition": {
                        "requestDomains": chunk,
                        "resourceTypes": ["main_frame", "sub_frame", "script", "xmlhttprequest", "image", "media", "websocket", "other"]
                    }
                }));
                next_id += 1;
            }
        }
    }

    if let Ok(exceptions) = list_exceptions(&conn, &settings.active_profile_id) {
        for exc in exceptions {
            exception_domains.push(exc.domain.clone());
            push_dnr_or_cosmetic_line(
                &format!("@@||{}^", exc.domain),
                prot.cosmetic_filter,
                MAX_DNR_RULES,
                MAX_GLOBAL_COSMETIC,
                MAX_PER_DOMAIN_COSMETIC,
                &mut cosmetic_selectors,
                &mut domain_cosmetics,
                &mut domain_cosmetic_exceptions,
                &mut global_cosmetic_exceptions,
                &mut generichide_domains,
                &mut dnr_rules,
                &mut next_id,
                Some(&badfiltered_rules),
            );
        }
    }

    let custom_rules = load_custom_rules(&conn, &settings.active_profile_id)?;
    for line in custom_rules.lines() {
        collect_badfilter_rule(line, &mut badfiltered_rules);
    }

    let cache_dir = data_dir.join("filter_cache");
    let mut loaded_lists: Vec<(String, String)> = Vec::new();
    if let Ok(lists) = list_filter_lists(&conn) {
        let mut enabled_lists: Vec<_> = lists.into_iter().filter(|l| l.enabled).collect();
        // Prioritaskan daftar resmi uBlock Origin unbreak & quick-fixes terlebih dahulu
        // agar seluruh pengecualian situs & anti-deteksi YouTube masuk ke Chrome DNR lebih awal.
        enabled_lists.sort_by_key(|l| match l.id.as_str() {
            "ublock-unbreak" => 0,
            "ublock-quick-fixes" => 1,
            "ublock-filters" => 2,
            "ublock-privacy" => 3,
            "ublock-badware" => 4,
            "easylist" => 5,
            "easyprivacy" => 6,
            "plowe-0" => 7,
            "urlhaus-1" => 8,
            _ => 9,
        });

        for list in enabled_lists {
            let cache_path = cache_dir.join(format!("{}.txt", list.id));
            if let Ok(content) = std::fs::read_to_string(cache_path) {
                for line in content.lines() {
                    collect_badfilter_rule(line, &mut badfiltered_rules);
                }
                loaded_lists.push((list.id, content));
            }
        }
    }

    // Pass 1: muat seluruh aturan pengecualian (@@, #@#, $generichide) terlebih dahulu agar tidak terpotong per_list_cap.
    let mut allow_dnr_rules: Vec<serde_json::Value> = Vec::new();
    let mut block_dnr_rules: Vec<serde_json::Value> = Vec::new();
    let exception_dnr_cap = (MAX_DNR_RULES / 2).min(6000);
    for line in custom_rules.lines() {
        let t = line.trim();
        if t.starts_with("@@") || t.contains("#@#") {
            push_dnr_or_cosmetic_line(
                t,
                prot.cosmetic_filter,
                exception_dnr_cap,
                MAX_GLOBAL_COSMETIC,
                MAX_PER_DOMAIN_COSMETIC,
                &mut cosmetic_selectors,
                &mut domain_cosmetics,
                &mut domain_cosmetic_exceptions,
                &mut global_cosmetic_exceptions,
                &mut generichide_domains,
                &mut allow_dnr_rules,
                &mut next_id,
                Some(&badfiltered_rules),
            );
        }
    }
    for (_id, content) in &loaded_lists {
        for line in content.lines() {
            let t = line.trim();
            if t.starts_with("@@") || t.contains("#@#") {
                push_dnr_or_cosmetic_line(
                    t,
                    prot.cosmetic_filter,
                    exception_dnr_cap,
                    MAX_GLOBAL_COSMETIC,
                    MAX_PER_DOMAIN_COSMETIC,
                    &mut cosmetic_selectors,
                    &mut domain_cosmetics,
                    &mut domain_cosmetic_exceptions,
                    &mut global_cosmetic_exceptions,
                    &mut generichide_domains,
                    &mut allow_dnr_rules,
                    &mut next_id,
                    Some(&badfiltered_rules),
                );
            }
        }
    }

    // Pass 2: muat aturan pemblokiran & kosmetik dengan menghormati $badfilter serta kuota per daftar.
    // Disimpan di vec terpisah agar saat dipadatkan dengan `requestDomains` dan dibatasi ke
    // SAFE_NATIVE_MSG_BYTES (1 MiB), aturan `allow` tidak pernah menghapus 100% aturan `block`!
    for line in custom_rules.lines() {
        let t = line.trim();
        if t.starts_with("@@") || t.contains("#@#") {
            continue;
        }
        push_dnr_or_cosmetic_line(
            t,
            prot.cosmetic_filter,
            MAX_DNR_RULES,
            MAX_GLOBAL_COSMETIC,
            MAX_PER_DOMAIN_COSMETIC,
            &mut cosmetic_selectors,
            &mut domain_cosmetics,
            &mut domain_cosmetic_exceptions,
            &mut global_cosmetic_exceptions,
            &mut generichide_domains,
            &mut block_dnr_rules,
            &mut next_id,
            Some(&badfiltered_rules),
        );
    }

    for (id, content) in loaded_lists {
        if block_dnr_rules.len() >= MAX_DNR_RULES {
            break;
        }
        let per_list_cap = match id.as_str() {
            "urlhaus-1" | "plowe-0" => 4000,
            "ublock-filters" | "easylist" | "easyprivacy" => 6000,
            _ => 3500,
        };
        let list_cap = (block_dnr_rules.len() + per_list_cap).min(MAX_DNR_RULES);
        for line in content.lines() {
            let t = line.trim();
            if t.starts_with("@@") || t.contains("#@#") {
                continue;
            }
            push_dnr_or_cosmetic_line(
                t,
                prot.cosmetic_filter,
                list_cap,
                MAX_GLOBAL_COSMETIC,
                MAX_PER_DOMAIN_COSMETIC,
                &mut cosmetic_selectors,
                &mut domain_cosmetics,
                &mut domain_cosmetic_exceptions,
                &mut global_cosmetic_exceptions,
                &mut generichide_domains,
                &mut block_dnr_rules,
                &mut next_id,
                Some(&badfiltered_rules),
            );
        }
    }

    // Padatkan rule domain sederhana `||domain.com^` ke batch `requestDomains` (maks 200 domain/rule)
    // agar ribuan aturan iklan/tracker/malware muat jauh di bawah batas 1 MiB Native Messaging Chrome.
    let critical_len = dnr_rules.len();
    let mut compacted_allow = compact_dnr_rules_with_request_domains(allow_dnr_rules, &mut next_id);
    let mut compacted_block = compact_dnr_rules_with_request_domains(block_dnr_rules, &mut next_id);
    // Pastikan aturan block berbasis batch/domain tidak melebihi batas total DNR Chrome
    let max_allow_rules = 2500usize;
    if compacted_allow.len() > max_allow_rules {
        compacted_allow.truncate(max_allow_rules);
    }
    let remaining_slots = MAX_DNR_RULES.saturating_sub(critical_len + compacted_allow.len());
    if compacted_block.len() > remaining_slots {
        compacted_block.truncate(remaining_slots);
    }
    // Gabungkan: critical auth (allow, prio 4) -> block rules -> allow rules
    // sehingga pemangkasan ukuran tidak pernah mengorbankan 100% aturan pemblokiran iklan!
    dnr_rules.extend(compacted_block);
    dnr_rules.extend(compacted_allow);
    // Beri ID berurutan 1..N yang unik untuk seluruh rule
    for (idx, rule) in dnr_rules.iter_mut().enumerate() {
        if let Some(obj) = rule.as_object_mut() {
            obj.insert("id".to_string(), serde_json::json!((idx + 1) as u32));
        }
    }

    // Batasi ukuran respons Native Messaging agar selalu berada di bawah batas keras
    // 1 MiB (1.048.576 byte) milik Chrome/Edge untuk pesan host -> ekstensi.
    const SAFE_NATIVE_MSG_BYTES: usize = 920_000;
    let mut payload = serde_json::json!({
        "enabled": true,
        "syncRules": browser_cfg.sync_rules,
        "incognitoBypass": browser_cfg.incognito_bypass,
        "exceptionDomains": exception_domains,
        "generichideDomains": generichide_domains,
        "cosmeticSelectors": cosmetic_selectors,
        "domainCosmeticMap": domain_cosmetics,
        "domainCosmeticExceptions": domain_cosmetic_exceptions,
        "dnrRules": dnr_rules,
    });

    if let Ok(mut encoded_len) = serde_json::to_vec(&payload).map(|v| v.len()) {
        if encoded_len > SAFE_NATIVE_MSG_BYTES {
            let mut rules = payload["dnrRules"].as_array().cloned().unwrap_or_default();
            // Pangkas secara bertahap dengan tetap memprioritaskan critical auth & aturan block di awal
            while encoded_len > SAFE_NATIVE_MSG_BYTES && rules.len() > critical_len {
                let target_len = if rules.len() > 512 {
                    let excess_ratio = (encoded_len.saturating_sub(SAFE_NATIVE_MSG_BYTES)) as f64
                        / encoded_len.max(1) as f64;
                    let drop_count = ((rules.len() as f64 * excess_ratio).ceil() as usize)
                        .clamp(64, rules.len().saturating_sub(critical_len + 1));
                    rules.len().saturating_sub(drop_count)
                } else {
                    rules
                        .len()
                        .saturating_sub((rules.len() / 5).max(1))
                        .max(critical_len)
                };
                rules.truncate(target_len);
                payload["dnrRules"] = serde_json::Value::Array(rules.clone());
                encoded_len = serde_json::to_vec(&payload).map(|v| v.len()).unwrap_or(0);
                if target_len <= critical_len {
                    break;
                }
            }
            if encoded_len > SAFE_NATIVE_MSG_BYTES {
                payload["domainCosmeticMap"] = serde_json::json!({});
                encoded_len = serde_json::to_vec(&payload).map(|v| v.len()).unwrap_or(0);
            }
            if encoded_len > SAFE_NATIVE_MSG_BYTES {
                payload["domainCosmeticExceptions"] = serde_json::json!({});
                payload["cosmeticSelectors"] = serde_json::json!([]);
            }
        }
    }

    Ok(payload)
}

/// Ekstrak domain murni dari pola urlFilter sederhana `||domain.com^` (tanpa path/wildcard/query)
/// agar bisa digabung ke array `condition.requestDomains` (hemat ~8x ukuran JSON Native Messaging).
fn extract_simple_anchor_domain(url_filter: &str) -> Option<String> {
    let rest = url_filter.strip_prefix("||")?;
    let dom = rest.strip_suffix('^').unwrap_or(rest);
    if dom.is_empty()
        || dom.len() > 120
        || !dom.contains('.')
        || dom.starts_with('.')
        || dom.ends_with('.')
        || dom.contains('/')
        || dom.contains('*')
        || dom.contains('?')
        || dom.contains('^')
        || dom.contains(':')
        || dom.contains('#')
        || !dom
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    {
        return None;
    }
    Some(dom.to_ascii_lowercase())
}

fn compact_dnr_rules_with_request_domains(
    rules: Vec<serde_json::Value>,
    next_id: &mut u32,
) -> Vec<serde_json::Value> {
    const MAX_DOMAINS_PER_BATCH: usize = 200;
    let mut passthrough: Vec<serde_json::Value> = Vec::new();
    type GroupedDnrValue = (
        serde_json::Value,
        u64,
        serde_json::Map<String, serde_json::Value>,
        Vec<String>,
    );
    let mut grouped: std::collections::BTreeMap<String, GroupedDnrValue> =
        std::collections::BTreeMap::new();
    let mut seen_domains_per_group: std::collections::HashMap<
        String,
        std::collections::HashSet<String>,
    > = std::collections::HashMap::new();

    for rule in rules {
        let can_group = rule
            .get("condition")
            .and_then(|c| c.as_object())
            .and_then(|cond| {
                if cond.contains_key("initiatorDomains")
                    || cond.contains_key("excludedInitiatorDomains")
                    || cond.contains_key("requestDomains")
                    || cond.contains_key("regexFilter")
                {
                    return None;
                }
                let uf = cond.get("urlFilter")?.as_str()?;
                let dom = extract_simple_anchor_domain(uf)?;
                let action = rule.get("action")?.clone();
                let priority = rule.get("priority").and_then(|p| p.as_u64()).unwrap_or(1);
                let mut template_cond = cond.clone();
                template_cond.remove("urlFilter");
                let key = format!(
                    "{}|{}|{}",
                    priority,
                    serde_json::to_string(&action).unwrap_or_default(),
                    serde_json::to_string(&template_cond).unwrap_or_default()
                );
                Some((key, dom, action, priority, template_cond))
            });

        if let Some((key, dom, action, priority, template_cond)) = can_group {
            let seen = seen_domains_per_group.entry(key.clone()).or_default();
            if !seen.insert(dom.clone()) {
                continue;
            }
            let entry = grouped
                .entry(key)
                .or_insert_with(|| (action, priority, template_cond, Vec::new()));
            entry.3.push(dom);
        } else {
            passthrough.push(rule);
        }
    }

    let mut out = Vec::new();
    for (_key, (action, priority, template_cond, domains)) in grouped {
        for chunk in domains.chunks(MAX_DOMAINS_PER_BATCH) {
            let mut cond = template_cond.clone();
            cond.insert("requestDomains".to_string(), serde_json::json!(chunk));
            out.push(serde_json::json!({
                "id": *next_id,
                "priority": priority,
                "action": action,
                "condition": serde_json::Value::Object(cond),
            }));
            *next_id += 1;
        }
    }
    out.extend(passthrough);
    out
}

fn is_safe_standard_css_selector(sel: &str) -> bool {
    if sel.is_empty() || sel.len() > 240 {
        return false;
    }
    // Tolak sintaks kosmetik/scriptlet non-CSS milik Adblock/uBO agar satu aturan rusak
    // tidak membatalkan seluruh stylesheet di browser.
    let bad_markers = [
        "+js(",
        ":style(",
        ":has-text(",
        ":-abp-",
        ":xpath(",
        ":upward(",
        ":remove(",
        ":matches-css(",
        ":matches-attr(",
        ":watch-attr(",
        ":others(",
    ];
    !bad_markers.iter().any(|m| sel.contains(m))
}

fn map_war_extension_path(token: &str) -> Option<&'static str> {
    match token.trim().to_ascii_lowercase().as_str() {
        "noop.js" | "noopjs" | "empty.js" | "empty" => Some("/war/noop.js"),
        "noop.json" | "noopjson" => Some("/war/noop.json"),
        "noop.css" | "noopcss" => Some("/war/noop.css"),
        "noop.html" | "noophtml" | "noopframe" | "empty.html" => Some("/war/noop.html"),
        "noop.txt" | "nooptext" => Some("/war/noop.txt"),
        "1x1.gif" | "1x1-transparent.gif" => Some("/war/1x1.gif"),
        "2x2.png" | "2x2-transparent.png" => Some("/war/2x2.png"),
        "3x2.png" | "3x2-transparent.png" => Some("/war/3x2.png"),
        "32x32.png" | "32x32-transparent.png" => Some("/war/32x32.png"),
        "noop-0.1s.mp3" | "noopmp3-0.1s" => Some("/war/noop-0.1s.mp3"),
        "noop-0.5s.mp3" | "noopmp3-0.5s" => Some("/war/noop-0.5s.mp3"),
        "noop-1s.mp4" | "noopmp4-1s" => Some("/war/noop-1s.mp4"),
        "noop-vast2.xml" | "noopvast2" => Some("/war/noop-vast2.xml"),
        "noop-vast3.xml" | "noopvast3" => Some("/war/noop-vast3.xml"),
        "noop-vast4.xml" | "noopvast4" => Some("/war/noop-vast4.xml"),
        "noop-vmap1.xml" | "noopvmap1" => Some("/war/noop-vmap1.xml"),
        "doubleclick_instream_ad_status.js" | "doubleclick.net/instream/ad_status.js" => {
            Some("/war/doubleclick_instream_ad_status.js")
        }
        "googlesyndication_adsbygoogle.js" | "googlesyndication.com/pagead/js/adsbygoogle.js" => {
            Some("/war/googlesyndication_adsbygoogle.js")
        }
        "google-ima.js" | "ima3.js" => Some("/war/google-ima.js"),
        "google-ima-dai.js" => Some("/war/google-ima-dai.js"),
        "googletagservices_gpt.js" | "googletagservices.com/tag/js/gpt.js" => {
            Some("/war/googletagservices_gpt.js")
        }
        "googletagmanager_gtm.js" | "googletagmanager.com/gtm.js" => {
            Some("/war/googletagmanager_gtm.js")
        }
        "google-analytics_analytics.js" | "google-analytics.com/analytics.js" => {
            Some("/war/google-analytics_analytics.js")
        }
        "google-analytics_ga.js" | "google-analytics.com/ga.js" => {
            Some("/war/google-analytics_ga.js")
        }
        "amazon_ads.js" | "amazon-adsystem.com/aax2/amzn_ads.js" => Some("/war/amazon_ads.js"),
        "amazon_apstag.js" => Some("/war/amazon_apstag.js"),
        "nobab2.js" | "nobab.js" | "bab-defuser.js" => Some("/war/nobab2.js"),
        "nofab.js" | "fuckadblock.js-3.2.0" => Some("/war/nofab.js"),
        "popads.js" | "popads.net/popads.js" => Some("/war/popads.js"),
        "popads-dummy.js" => Some("/war/popads-dummy.js"),
        "prebid-ads.js" => Some("/war/prebid-ads.js"),
        "outbrain-widget.js" | "widgets.outbrain.com/outbrain.js" => {
            Some("/war/outbrain-widget.js")
        }
        _ => None,
    }
}

fn badfilter_canonical_key(line: &str) -> Option<String> {
    let trimmed = line.trim();
    let (pattern, opts) = trimmed.split_once('$')?;
    let mut kept_opts: Vec<String> = Vec::new();
    let mut has_badfilter = false;
    for raw in opts.split(',') {
        let opt = raw.trim().to_ascii_lowercase();
        if opt == "badfilter" {
            has_badfilter = true;
        } else if !opt.is_empty() {
            kept_opts.push(opt);
        }
    }
    if !has_badfilter {
        return None;
    }
    if kept_opts.is_empty() {
        Some(pattern.trim().to_string())
    } else {
        Some(format!("{}${}", pattern.trim(), kept_opts.join(",")))
    }
}

fn collect_badfilter_rule(raw_line: &str, badfiltered: &mut std::collections::HashSet<String>) {
    let line = raw_line.trim();
    if line.is_empty()
        || line.starts_with('!')
        || line.starts_with('[')
        || !line.contains("badfilter")
    {
        return;
    }
    if let Some(key) = badfilter_canonical_key(line) {
        badfiltered.insert(key);
    }
}

#[allow(clippy::too_many_arguments)]
fn push_dnr_or_cosmetic_line(
    raw_line: &str,
    cosmetic_enabled: bool,
    dnr_limit: usize,
    global_cosmetic_limit: usize,
    per_domain_cosmetic_limit: usize,
    cosmetic_selectors: &mut Vec<String>,
    domain_cosmetics: &mut std::collections::BTreeMap<String, Vec<String>>,
    domain_cosmetic_exceptions: &mut std::collections::BTreeMap<String, Vec<String>>,
    global_cosmetic_exceptions: &mut std::collections::HashSet<String>,
    generichide_domains: &mut Vec<String>,
    dnr_rules: &mut Vec<serde_json::Value>,
    next_id: &mut u32,
    badfiltered: Option<&std::collections::HashSet<String>>,
) {
    let line = raw_line.trim();
    if line.is_empty() || line.starts_with('!') || line.starts_with('[') {
        return;
    }

    // Tolak extended scriptlet/HTML filtering markers yang bukan CSS standar
    if line.contains("#?#") || line.contains("#$#") || line.contains("#%#") || line.contains("#@$#")
    {
        return;
    }

    // Tangani pengecualian kosmetik resmi (#@#) agar aturan unbreak uBlock Origin tidak ditimpa CSS global
    if let Some((domains_part, sel_part)) = line.split_once("#@#") {
        let sel = sel_part.trim();
        if !cosmetic_enabled || !is_safe_standard_css_selector(sel) {
            return;
        }
        let doms = domains_part.trim();
        if doms.is_empty() {
            global_cosmetic_exceptions.insert(sel.to_string());
            cosmetic_selectors.retain(|s| s != sel);
            return;
        }
        for raw_dom in doms.split(',') {
            let d = raw_dom.trim().to_ascii_lowercase();
            if d.is_empty() || d.starts_with('~') || d.contains('*') || d.starts_with('/') {
                continue;
            }
            let normalized = d.strip_prefix("www.").unwrap_or(&d).to_string();
            if let Some(entry) = domain_cosmetics.get_mut(&normalized) {
                entry.retain(|s| s != sel);
            }
            let exc_entry = domain_cosmetic_exceptions.entry(normalized).or_default();
            if exc_entry.len() < per_domain_cosmetic_limit && !exc_entry.iter().any(|s| s == sel) {
                exc_entry.push(sel.to_string());
            }
        }
        return;
    }

    // Aturan kosmetik global (##selector) atau berbasis domain (dom1,dom2##selector)
    if let Some((domains_part, sel_part)) = line.split_once("##") {
        if !cosmetic_enabled {
            return;
        }
        let sel = sel_part.trim();
        if !is_safe_standard_css_selector(sel) {
            return;
        }
        let doms = domains_part.trim();
        if doms.is_empty() {
            if !global_cosmetic_exceptions.contains(sel)
                && !crate::engine::FilterEngine::is_anti_adblock_bait_selector(sel)
                && cosmetic_selectors.len() < global_cosmetic_limit
                && !cosmetic_selectors.iter().any(|s| s == sel)
            {
                cosmetic_selectors.push(sel.to_string());
            }
            return;
        }

        let is_priority_domain = |dom: &str| {
            matches!(
                dom,
                "youtube.com"
                    | "m.youtube.com"
                    | "music.youtube.com"
                    | "google.com"
                    | "google.co.id"
                    | "facebook.com"
                    | "instagram.com"
                    | "pinterest.com"
                    | "id.pinterest.com"
            )
        };
        for raw_dom in doms.split(',') {
            let d = raw_dom.trim().to_ascii_lowercase();
            if let Some(excl) = d.strip_prefix('~') {
                if !excl.is_empty() && !excl.contains('*') && !excl.starts_with('/') {
                    let normalized = excl.strip_prefix("www.").unwrap_or(excl).to_string();
                    let exc_entry = domain_cosmetic_exceptions.entry(normalized).or_default();
                    if exc_entry.len() < per_domain_cosmetic_limit
                        && !exc_entry.iter().any(|s| s == sel)
                    {
                        exc_entry.push(sel.to_string());
                    }
                }
            }
        }
        for raw_dom in doms.split(',') {
            let d = raw_dom.trim().to_ascii_lowercase();
            if d.is_empty() || d.starts_with('~') || d.starts_with('/') {
                continue;
            }
            if let Some(prefix) = d.strip_suffix(".*") {
                // Jangan sisipkan selektor raw `a[href*="&epik="]` pada Pinterest karena meninggalkan kotak putih kosong
                if prefix.contains("pinterest") && sel.contains("epik=") {
                    continue;
                }
                for tld in [
                    "com", "co.id", "id", "my", "how", "ing", "org", "net", "info", "site", "top",
                    "watch", "tv", "cc",
                ] {
                    let expanded = prefix.strip_prefix("www.").unwrap_or(prefix);
                    let key = format!("{expanded}.{tld}");
                    if domain_cosmetics.len() >= 4000
                        && !domain_cosmetics.contains_key(&key)
                        && !is_priority_domain(&key)
                    {
                        continue;
                    }
                    if domain_cosmetic_exceptions
                        .get(&key)
                        .is_some_and(|excs| excs.iter().any(|s| s == sel))
                    {
                        continue;
                    }
                    let entry = domain_cosmetics.entry(key).or_default();
                    if entry.len() < per_domain_cosmetic_limit && !entry.iter().any(|s| s == sel) {
                        entry.push(sel.to_string());
                    }
                }
            } else if !d.contains('*') {
                let normalized = d.strip_prefix("www.").unwrap_or(&d).to_string();
                if normalized.contains("pinterest.") && sel.contains("epik=") {
                    continue;
                }
                if domain_cosmetics.len() >= 4000
                    && !domain_cosmetics.contains_key(&normalized)
                    && !is_priority_domain(&normalized)
                {
                    continue;
                }
                if domain_cosmetic_exceptions
                    .get(&normalized)
                    .is_some_and(|excs| excs.iter().any(|s| s == sel))
                {
                    continue;
                }
                let entry = domain_cosmetics.entry(normalized).or_default();
                if entry.len() < per_domain_cosmetic_limit && !entry.iter().any(|s| s == sel) {
                    entry.push(sel.to_string());
                }
            }
        }
        return;
    }

    if dnr_rules.len() >= dnr_limit {
        return;
    }

    // Normalisasi format hosts (0.0.0.0 domain.com / 127.0.0.1 domain.com)
    let normalized_hosts;
    let effective_line = if let Some(rest) = line
        .strip_prefix("0.0.0.0 ")
        .or_else(|| line.strip_prefix("127.0.0.1 "))
    {
        let host = rest.split_whitespace().next().unwrap_or("").trim();
        if host.is_empty()
            || !host.contains('.')
            || matches!(host, "localhost" | "0.0.0.0" | "127.0.0.1")
        {
            return;
        }
        normalized_hosts = format!("||{host}^");
        normalized_hosts.as_str()
    } else {
        line
    };

    let is_allow = effective_line.starts_with("@@");
    if !is_allow {
        if let Some(bf) = badfiltered {
            let norm_full = match effective_line.split_once('$') {
                Some((p, o)) => {
                    let opts_norm: Vec<String> = o
                        .split(',')
                        .map(|x| x.trim().to_ascii_lowercase())
                        .filter(|x| !x.is_empty())
                        .collect();
                    if opts_norm.is_empty() {
                        p.trim().to_string()
                    } else {
                        format!("{}${}", p.trim(), opts_norm.join(","))
                    }
                }
                None => effective_line.trim().to_string(),
            };
            let base_pat = effective_line
                .split_once('$')
                .map(|(p, _)| p.trim())
                .unwrap_or(effective_line.trim());
            if bf.contains(&norm_full) || bf.contains(base_pat) {
                return;
            }
        }
    }
    let pattern = if is_allow {
        effective_line.trim_start_matches("@@")
    } else {
        effective_line
    };

    let (raw_filter, raw_opts) = match pattern.split_once('$') {
        Some((f, o)) => (f.trim(), Some(o.trim())),
        None => (pattern.trim(), None),
    };

    // Chrome DNR urlFilter tidak mendukung regex `/.../` atau pola sangat pendek/kosong
    if raw_filter.len() < 4
        || raw_filter.starts_with('/') && raw_filter.ends_with('/')
        || raw_filter.chars().any(char::is_whitespace)
        || !raw_filter.is_ascii()
    {
        return;
    }

    // Untuk mencegah kerusakan situs akibat pola terlalu umum (mis. "-assets/" atau ".com/script/"),
    // aturan tanpa jangkar domain ("||" / "|http") dan tanpa opsi pembatas hanya diizinkan oleh engine Rust,
    // tidak dipaksa menjadi rule global DNR Chrome.
    let is_domain_anchored = raw_filter.starts_with("||") || raw_filter.starts_with("|http");

    let default_types: [&str; 6] = [
        "script",
        "image",
        "sub_frame",
        "xmlhttprequest",
        "ping",
        "other",
    ];
    let mut include_types: Vec<&str> = Vec::new();
    let mut exclude_types: Vec<&str> = Vec::new();
    let mut domain_type: Option<&str> = None;
    let mut initiator_domains: Vec<String> = Vec::new();
    let mut excluded_initiator_domains: Vec<String> = Vec::new();

    let mut redirect_ext_path: Option<&'static str> = None;

    if let Some(opts) = raw_opts {
        for raw_opt in opts.split(',') {
            let opt = raw_opt.trim();
            if opt.is_empty() {
                continue;
            }
            let lower = opt.to_ascii_lowercase();
            if is_allow
                && matches!(
                    lower.as_str(),
                    "generichide" | "elemhide" | "ghide" | "ehide"
                )
            {
                let dom = raw_filter
                    .trim_start_matches("||")
                    .trim_start_matches("|https://")
                    .trim_start_matches("|http://")
                    .split(['^', '/', '*', '$'])
                    .next()
                    .unwrap_or("")
                    .trim()
                    .trim_start_matches("www.")
                    .to_ascii_lowercase();
                if dom.contains('.') && !generichide_domains.iter().any(|d| d == &dom) {
                    generichide_domains.push(dom);
                }
                return;
            }
            if let Some(redir_tok) = lower
                .strip_prefix("redirect=")
                .or_else(|| lower.strip_prefix("redirect-rule="))
            {
                if !is_allow {
                    if let Some(ext_path) = map_war_extension_path(redir_tok) {
                        redirect_ext_path = Some(ext_path);
                        continue;
                    }
                }
                return;
            }
            if matches!(
                lower.as_str(),
                "badfilter"
                    | "generichide"
                    | "elemhide"
                    | "genericblock"
                    | "webrtc"
                    | "cname"
                    | "inline-script"
                    | "inline-font"
            ) || lower.starts_with("csp=")
                || lower.starts_with("replace=")
                || lower.starts_with("removeparam=")
                || lower.starts_with("denyallow=")
                || lower.starts_with("urlskip=")
                || lower.starts_with("header=")
                || lower.starts_with("method=")
            {
                return;
            }
            if lower == "all" {
                if !is_domain_anchored {
                    return;
                }
                for t in [
                    "main_frame",
                    "sub_frame",
                    "script",
                    "image",
                    "stylesheet",
                    "xmlhttprequest",
                    "media",
                    "font",
                    "ping",
                    "websocket",
                    "other",
                ] {
                    if !include_types.contains(&t) {
                        include_types.push(t);
                    }
                }
                continue;
            }
            if lower == "popup" || lower == "popunder" {
                if !is_domain_anchored {
                    return;
                }
                include_types.push("main_frame");
                include_types.push("sub_frame");
                continue;
            }

            if let Some(dom_val) = opt.strip_prefix("domain=") {
                for d in dom_val.split('|') {
                    let item = d.trim().to_ascii_lowercase();
                    if item.is_empty() {
                        continue;
                    }
                    if let Some(excl) = item.strip_prefix('~') {
                        if excl.contains('*') || excl.starts_with('/') {
                            return;
                        }
                        excluded_initiator_domains.push(excl.to_string());
                    } else {
                        if item.contains('*') || item.starts_with('/') {
                            return;
                        }
                        initiator_domains.push(item);
                    }
                }
                continue;
            }

            match lower.as_str() {
                "third-party" | "3p" => domain_type = Some("thirdParty"),
                "first-party" | "1p" | "~third-party" | "~3p" => domain_type = Some("firstParty"),
                "important" | "match-case" => {}
                "script" => include_types.push("script"),
                "image" => include_types.push("image"),
                "stylesheet" | "css" => include_types.push("stylesheet"),
                "xmlhttprequest" | "xhr" => include_types.push("xmlhttprequest"),
                "subdocument" | "sub_frame" => include_types.push("sub_frame"),
                "font" => include_types.push("font"),
                "media" => include_types.push("media"),
                "ping" => include_types.push("ping"),
                "websocket" => include_types.push("websocket"),
                "other" => include_types.push("other"),
                "~script" => exclude_types.push("script"),
                "~image" => exclude_types.push("image"),
                "~stylesheet" | "~css" => exclude_types.push("stylesheet"),
                "~xmlhttprequest" | "~xhr" => exclude_types.push("xmlhttprequest"),
                "~subdocument" | "~sub_frame" => exclude_types.push("sub_frame"),
                "~font" => exclude_types.push("font"),
                "~media" => exclude_types.push("media"),
                "~ping" => exclude_types.push("ping"),
                "~websocket" => exclude_types.push("websocket"),
                "~other" => exclude_types.push("other"),
                // Skip aturan berisiko seperti document/object yang tidak ditangani aman di DNR umum
                _ => return,
            }
        }
    }

    if !is_domain_anchored
        && !is_allow
        && initiator_domains.is_empty()
        && domain_type.is_none()
        && include_types.is_empty()
    {
        return;
    }

    let mut resource_types: Vec<&str> = if include_types.is_empty() {
        default_types
            .iter()
            .copied()
            .filter(|t| !exclude_types.contains(t))
            .collect()
    } else {
        include_types
            .into_iter()
            .filter(|t| !exclude_types.contains(t))
            .collect()
    };

    if exclude_types.contains(&"stylesheet") {
        resource_types.retain(|&t| t != "stylesheet");
    }
    if resource_types.is_empty() {
        return;
    }

    let mut condition = serde_json::Map::new();
    condition.insert(
        "urlFilter".to_string(),
        serde_json::Value::String(raw_filter.to_string()),
    );
    condition.insert(
        "resourceTypes".to_string(),
        serde_json::Value::Array(
            resource_types
                .into_iter()
                .map(|t| serde_json::Value::String(t.to_string()))
                .collect(),
        ),
    );
    if let Some(dt) = domain_type {
        condition.insert(
            "domainType".to_string(),
            serde_json::Value::String(dt.to_string()),
        );
    }
    if !initiator_domains.is_empty() {
        condition.insert(
            "initiatorDomains".to_string(),
            serde_json::Value::Array(
                initiator_domains
                    .into_iter()
                    .map(serde_json::Value::String)
                    .collect(),
            ),
        );
    }
    if !excluded_initiator_domains.is_empty() {
        condition.insert(
            "excludedInitiatorDomains".to_string(),
            serde_json::Value::Array(
                excluded_initiator_domains
                    .into_iter()
                    .map(serde_json::Value::String)
                    .collect(),
            ),
        );
    }

    let action_obj = if is_allow {
        serde_json::json!({ "type": "allow" })
    } else if let Some(ext_path) = redirect_ext_path {
        serde_json::json!({
            "type": "redirect",
            "redirect": { "extensionPath": ext_path }
        })
    } else {
        serde_json::json!({ "type": "block" })
    };

    dnr_rules.push(serde_json::json!({
        "id": *next_id,
        "priority": if redirect_ext_path.is_some() { 3 } else if is_allow { 2 } else { 1 },
        "action": action_obj,
        "condition": serde_json::Value::Object(condition)
    }));
    *next_id += 1;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db;

    #[test]
    fn dnr_compaction_keeps_block_rules_and_skips_pinterest_epik_raw_selector() {
        let mut next_id = 1u32;
        let sample = vec![
            serde_json::json!({
                "id": 1, "priority": 1, "action": { "type": "block" },
                "condition": { "urlFilter": "||ads.example.com^", "resourceTypes": ["script", "image"] }
            }),
            serde_json::json!({
                "id": 2, "priority": 1, "action": { "type": "block" },
                "condition": { "urlFilter": "||track.example.net^", "resourceTypes": ["script", "image"] }
            }),
            serde_json::json!({
                "id": 3, "priority": 1, "action": { "type": "block" },
                "condition": { "urlFilter": "||ads.example.com^", "resourceTypes": ["script", "image"] }
            }),
        ];
        let compacted = compact_dnr_rules_with_request_domains(sample, &mut next_id);
        assert_eq!(compacted.len(), 1);
        let doms = compacted[0]["condition"]["requestDomains"]
            .as_array()
            .expect("requestDomains");
        assert_eq!(doms.len(), 2);

        let mut cos = Vec::new();
        let mut dom_map = std::collections::BTreeMap::new();
        let mut dom_exc = std::collections::BTreeMap::new();
        let mut glob_exc = std::collections::HashSet::new();
        let mut ghide = Vec::new();
        let mut dnr = Vec::new();
        push_dnr_or_cosmetic_line(
            "pinterest.com##a[href*=\"&epik=\"]",
            true,
            100,
            100,
            80,
            &mut cos,
            &mut dom_map,
            &mut dom_exc,
            &mut glob_exc,
            &mut ghide,
            &mut dnr,
            &mut next_id,
            None,
        );
        assert!(
            dom_map.get("pinterest.com").is_none(),
            "raw epik selector must be skipped on Pinterest"
        );
        push_dnr_or_cosmetic_line(
            "||evil-pop.example^$all",
            true,
            100,
            100,
            80,
            &mut cos,
            &mut dom_map,
            &mut dom_exc,
            &mut glob_exc,
            &mut ghide,
            &mut dnr,
            &mut next_id,
            None,
        );
        assert_eq!(
            dnr.len(),
            1,
            "$all rule must be converted to DNR block rule"
        );
        let rtypes = dnr[0]["condition"]["resourceTypes"].as_array().unwrap();
        assert!(rtypes.iter().any(|v| v == "main_frame"));
    }

    #[test]
    fn browser_sync_payload_includes_thousands_of_blocked_domains_under_1mib() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_dnr_sync_test_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let cache_dir = dir.join("filter_cache");
        let conn = init_db(&dir.join("omniblock.db")).expect("db");
        crate::engine::seed_bundled_uassets(&conn, None, &cache_dir).expect("seed");
        drop(conn);

        let payload = build_native_sync_response(&dir, b"{}").expect("payload");
        let encoded = serde_json::to_vec(&payload).expect("json");
        assert!(
            encoded.len() < 1_048_576,
            "Native sync payload exceeded 1 MiB: {} bytes",
            encoded.len()
        );
        let rules = payload["dnrRules"].as_array().expect("dnrRules");
        let block_domains: usize = rules
            .iter()
            .filter(|r| r["action"]["type"] == "block")
            .map(|r| {
                r["condition"]["requestDomains"]
                    .as_array()
                    .map(|a| a.len())
                    .unwrap_or(1)
            })
            .sum();
        println!(
            "[SYNC STATS] total_rules={} block_domains={} bytes={}",
            rules.len(),
            block_domains,
            encoded.len()
        );
        assert!(
            block_domains >= 1000,
            "Expected >= 1000 blocked domains in Chrome DNR sync, got {block_domains} (total rules: {}, bytes: {})",
            rules.len(),
            encoded.len()
        );
        if let Some(pin) = payload["domainCosmeticMap"]
            .get("pinterest.com")
            .and_then(|v| v.as_array())
        {
            assert!(
                !pin.iter()
                    .any(|s| s.as_str().unwrap_or("").contains("epik=")),
                "Pinterest domainCosmeticMap must NOT contain raw epik selector"
            );
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn browser_settings_and_manual_add_work() {
        let temp = std::env::temp_dir().join(format!(
            "omniblock_browsers_{}.db",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let conn = init_db(&temp).expect("db init");
        let defaults = load_browser_settings(&conn).expect("load browser settings");
        assert!(defaults.sync_rules);
        assert!(!defaults.incognito_bypass);

        let updated = save_browser_settings(
            &conn,
            &BrowserSettings {
                sync_rules: false,
                incognito_bypass: true,
            },
        )
        .expect("save");
        assert!(!updated.sync_rules);
        assert!(updated.incognito_bypass);

        let added = add_manual_browser(&conn, r"C:\Program Files\Opera\opera.exe").expect("add");
        assert_eq!(added.family, "chromium");

        drop(conn);
        let _ = std::fs::remove_file(temp);
    }

    #[test]
    fn native_messaging_sync_builds_dnr_and_cosmetic_rules() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_nm_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).expect("create dir");
        let conn = init_db(&dir.join("omniblock.db")).expect("init db");
        crate::engine::save_custom_rules(
            &conn,
            "personal",
            "||ads.test.id^\n||popup.example.com^$popup\n||cdn.example.com^$script,third-party,domain=news.id|~safe.news.id\n||broken.example.com^\n||broken.example.com^$badfilter\n||bait.example.com/ad.js$script,redirect=noopjs\n@@||safe-portal.example.com^$generichide\nyoutube.com##.test-yt-ad\nyoutube.com#@#.test-yt-ad\nexample.org,~app.example.org##.neg-banner\n-assets/\n##.ad-box\nkompas.com##.kompas-ad\n",
        )
        .expect("save custom rules");
        drop(conn);

        let resp = build_native_sync_response(&dir, br#"{"action":"sync"}"#).expect("sync resp");
        let serialized_len = serde_json::to_vec(&resp)
            .expect("serialize sync resp")
            .len();
        assert!(
            serialized_len < 1_048_576,
            "Native messaging sync response must fit inside Chrome 1 MiB limit, got {serialized_len}"
        );
        assert_eq!(resp["syncRules"], true);
        let dnr = resp["dnrRules"].as_array().expect("dnr array");
        assert!(dnr.iter().any(|r| {
            r["condition"]["urlFilter"] == "||ads.test.id^"
                || r["condition"]["requestDomains"]
                    .as_array()
                    .is_some_and(|arr| arr.iter().any(|v| v == "ads.test.id"))
        }));
        let bait_rule = dnr
            .iter()
            .find(|r| r["condition"]["urlFilter"] == "||bait.example.com/ad.js")
            .expect("redirect rule");
        assert_eq!(bait_rule["action"]["type"], "redirect");
        assert_eq!(
            bait_rule["action"]["redirect"]["extensionPath"],
            "/war/noop.js"
        );
        assert!(resp["generichideDomains"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v == "safe-portal.example.com")));
        assert!(resp["domainCosmeticExceptions"]["youtube.com"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v == ".test-yt-ad")));
        assert!(resp["domainCosmeticMap"]["youtube.com"]
            .as_array()
            .is_none_or(|arr| !arr.iter().any(|v| v == ".test-yt-ad")));
        let popup_rule = dnr
            .iter()
            .find(|r| r["condition"]["urlFilter"] == "||popup.example.com^");
        if let Some(pr) = popup_rule {
            assert_eq!(
                pr["condition"]["resourceTypes"],
                serde_json::json!(["main_frame", "sub_frame"])
            );
        }
        let scoped = dnr
            .iter()
            .find(|r| r["condition"]["urlFilter"] == "||cdn.example.com^")
            .expect("scoped rule");
        assert_eq!(scoped["condition"]["domainType"], "thirdParty");
        assert_eq!(
            scoped["condition"]["resourceTypes"],
            serde_json::json!(["script"])
        );
        assert_eq!(
            scoped["condition"]["initiatorDomains"],
            serde_json::json!(["news.id"])
        );
        assert_eq!(
            scoped["condition"]["excludedInitiatorDomains"],
            serde_json::json!(["safe.news.id"])
        );
        // badfilter & unanchored bare -assets/ rules must NOT leak into Chrome DNR
        assert!(!dnr
            .iter()
            .any(|r| r["condition"]["urlFilter"] == "||broken.example.com^"));
        assert!(!dnr
            .iter()
            .any(|r| r["condition"]["urlFilter"] == "-assets/"));
        assert!(resp["cosmeticSelectors"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v == ".ad-box")));
        assert!(resp["domainCosmeticMap"]["kompas.com"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v == ".kompas-ad")));
        assert!(resp["domainCosmeticMap"]["example.org"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v == ".neg-banner")));
        assert!(resp["domainCosmeticExceptions"]["app.example.org"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v == ".neg-banner")));
        assert!(resp["domainCosmeticMap"]["google.com"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v == "#tads")));

        let _ = std::fs::remove_dir_all(dir);
    }
}
