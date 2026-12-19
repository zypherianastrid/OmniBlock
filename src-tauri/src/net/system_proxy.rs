use serde::{Deserialize, Serialize};

use crate::error::OmniBlockError;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct WinInetSnapshot {
    pub proxy_enable: u32,
    pub proxy_server: Option<String>,
    pub proxy_override: Option<String>,
    #[serde(default)]
    pub auto_config_url: Option<String>,
}

#[cfg(target_os = "windows")]
const INTERNET_SETTINGS_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Internet Settings";

#[cfg(target_os = "windows")]
const OMNIBLOCK_PROXY_OVERRIDE: &str = "localhost;127.0.0.1;<local>";

#[cfg(target_os = "windows")]
fn is_loopback_proxy(server: &str) -> bool {
    let trimmed = server.trim().to_ascii_lowercase();
    trimmed.starts_with("127.0.0.1:") || trimmed.starts_with("localhost:")
}

#[cfg(target_os = "windows")]
fn is_omniblock_pac_url(url: &str) -> bool {
    let trimmed = url.trim().to_ascii_lowercase();
    (trimmed.starts_with("http://127.0.0.1:") || trimmed.starts_with("http://localhost:"))
        && trimmed.ends_with("/proxy.pac")
}

#[cfg(target_os = "windows")]
pub fn capture_wininet_snapshot() -> Result<WinInetSnapshot, OmniBlockError> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key = hkcu
        .open_subkey(INTERNET_SETTINGS_KEY)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    let proxy_enable: u32 = key.get_value("ProxyEnable").unwrap_or(0);
    let proxy_server: Option<String> = key.get_value("ProxyServer").ok();
    let proxy_override: Option<String> = key.get_value("ProxyOverride").ok();
    let auto_config_url: Option<String> = key.get_value("AutoConfigURL").ok();

    Ok(WinInetSnapshot {
        proxy_enable,
        proxy_server,
        proxy_override,
        auto_config_url,
    })
}

#[cfg(not(target_os = "windows"))]
pub fn capture_wininet_snapshot() -> Result<WinInetSnapshot, OmniBlockError> {
    Ok(WinInetSnapshot::default())
}

/// Mengaktifkan proxy fail-safe via WinINet `AutoConfigURL` (`PROXY 127.0.0.1:<port>; DIRECT`).
/// Jika proses proxy tidak terjangkau, OS dan browser otomatis fallback ke koneksi DIRECT.
#[cfg(target_os = "windows")]
pub fn set_system_pac(port: u16) -> Result<(), OmniBlockError> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey(INTERNET_SETTINGS_KEY)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    let pac_url = format!("http://127.0.0.1:{port}/proxy.pac");
    key.set_value("ProxyEnable", &0u32)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;
    let existing_server: Option<String> = key.get_value("ProxyServer").ok();
    if existing_server.as_deref().is_some_and(is_loopback_proxy) {
        let _ = key.delete_value("ProxyServer");
    }
    key.set_value("AutoConfigURL", &pac_url)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    notify_wininet_changed();
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn set_system_pac(_port: u16) -> Result<(), OmniBlockError> {
    Ok(())
}

/// Membersihkan konfigurasi proxy/PAC loopback OmniBlock di WinINet agar internet selalu pulih.
#[cfg(target_os = "windows")]
pub fn clear_stale_loopback_proxy() -> Result<bool, OmniBlockError> {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE};
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let Ok(key) = hkcu.open_subkey_with_flags(INTERNET_SETTINGS_KEY, KEY_READ | KEY_WRITE) else {
        return Ok(false);
    };

    let proxy_enable: u32 = key.get_value("ProxyEnable").unwrap_or(0);
    let proxy_server: Option<String> = key.get_value("ProxyServer").ok();
    let proxy_override: Option<String> = key.get_value("ProxyOverride").ok();
    let auto_config_url: Option<String> = key.get_value("AutoConfigURL").ok();

    let is_omniblock_loopback = proxy_server.as_deref().is_some_and(is_loopback_proxy)
        && (proxy_override.as_deref() == Some(OMNIBLOCK_PROXY_OVERRIDE) || proxy_enable == 1);
    let is_omniblock_pac = auto_config_url.as_deref().is_some_and(is_omniblock_pac_url);

    if !is_omniblock_loopback && !is_omniblock_pac {
        return Ok(false);
    }

    if is_omniblock_loopback {
        key.set_value("ProxyEnable", &0u32)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
        let _ = key.delete_value("ProxyServer");
        if proxy_override.as_deref() == Some(OMNIBLOCK_PROXY_OVERRIDE) {
            let _ = key.delete_value("ProxyOverride");
        }
    }
    if is_omniblock_pac {
        let _ = key.delete_value("AutoConfigURL");
    }

    notify_wininet_changed();
    Ok(true)
}

#[cfg(not(target_os = "windows"))]
pub fn clear_stale_loopback_proxy() -> Result<bool, OmniBlockError> {
    Ok(false)
}

#[cfg(target_os = "windows")]
pub fn restore_wininet_snapshot(snapshot: &WinInetSnapshot) -> Result<(), OmniBlockError> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey(INTERNET_SETTINGS_KEY)
        .map_err(|e| OmniBlockError::System(e.to_string()))?;

    let snapshot_is_loopback = snapshot
        .proxy_server
        .as_deref()
        .is_some_and(is_loopback_proxy);

    if snapshot_is_loopback {
        key.set_value("ProxyEnable", &0u32)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
        let _ = key.delete_value("ProxyServer");
        if snapshot.proxy_override.as_deref() == Some(OMNIBLOCK_PROXY_OVERRIDE) {
            let _ = key.delete_value("ProxyOverride");
        } else if let Some(ov) = &snapshot.proxy_override {
            key.set_value("ProxyOverride", ov)
                .map_err(|e| OmniBlockError::System(e.to_string()))?;
        }
    } else {
        key.set_value("ProxyEnable", &snapshot.proxy_enable)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;

        match &snapshot.proxy_server {
            Some(server) => {
                key.set_value("ProxyServer", server)
                    .map_err(|e| OmniBlockError::System(e.to_string()))?;
            }
            None => {
                let _ = key.delete_value("ProxyServer");
            }
        }

        match &snapshot.proxy_override {
            Some(ov) => {
                key.set_value("ProxyOverride", ov)
                    .map_err(|e| OmniBlockError::System(e.to_string()))?;
            }
            None => {
                let _ = key.delete_value("ProxyOverride");
            }
        }
    }

    match &snapshot.auto_config_url {
        Some(url) if !is_omniblock_pac_url(url) => {
            key.set_value("AutoConfigURL", url)
                .map_err(|e| OmniBlockError::System(e.to_string()))?;
        }
        _ => {
            let _ = key.delete_value("AutoConfigURL");
        }
    }

    notify_wininet_changed();
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn restore_wininet_snapshot(_snapshot: &WinInetSnapshot) -> Result<(), OmniBlockError> {
    Ok(())
}

#[cfg(target_os = "windows")]
fn notify_wininet_changed() {
    use windows::Win32::Networking::WinInet::{
        InternetSetOptionW, INTERNET_OPTION_REFRESH, INTERNET_OPTION_SETTINGS_CHANGED,
    };
    unsafe {
        let _ = InternetSetOptionW(None, INTERNET_OPTION_SETTINGS_CHANGED, None, 0);
        let _ = InternetSetOptionW(None, INTERNET_OPTION_REFRESH, None, 0);
    }
}

#[cfg(test)]
mod tests {
    #[cfg(target_os = "windows")]
    use super::{is_loopback_proxy, is_omniblock_pac_url};

    #[cfg(target_os = "windows")]
    #[test]
    fn loopback_and_pac_detectors_match_only_local_omniblock_entries() {
        assert!(is_loopback_proxy("127.0.0.1:55008"));
        assert!(is_loopback_proxy("localhost:8888"));
        assert!(!is_loopback_proxy("10.0.0.5:3128"));
        assert!(!is_loopback_proxy(""));

        assert!(is_omniblock_pac_url("http://127.0.0.1:55123/proxy.pac"));
        assert!(is_omniblock_pac_url("http://localhost:8888/proxy.pac"));
        assert!(!is_omniblock_pac_url("https://corp.example.com/proxy.pac"));
    }
}
