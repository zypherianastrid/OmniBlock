use std::net::IpAddr;
use std::path::Path;

use crate::error::OmniBlockError;

pub const MAX_PROFILE_NAME_LEN: usize = 64;
pub const MAX_DOMAIN_LEN: usize = 253;
pub const MAX_CUSTOM_RULES_BYTES: usize = 2 * 1024 * 1024; // 2 MiB
pub const MAX_FILTER_LIST_FILE_BYTES: u64 = 32 * 1024 * 1024; // 32 MiB

pub fn validate_http_url(raw: &str) -> Result<url::Url, OmniBlockError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return Err(OmniBlockError::Validation(
            "URL tidak boleh kosong atau melebihi 2048 karakter".to_string(),
        ));
    }
    let parsed = url::Url::parse(trimmed)
        .map_err(|e| OmniBlockError::Validation(format!("URL tidak valid: {e}")))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err(OmniBlockError::Validation(
            "URL harus menggunakan protokol http atau https".to_string(),
        ));
    }
    Ok(parsed)
}

/// [OPTIMASI-1] Validasi URL jarak jauh untuk impor filter list dengan proteksi SSRF
/// (menolak host loopback, link-local, dan alamat IP privat lokal).
pub fn validate_remote_filter_url(raw: &str) -> Result<url::Url, OmniBlockError> {
    let parsed = validate_http_url(raw)?;
    let host = parsed.host_str().unwrap_or("").trim().to_ascii_lowercase();
    if host.is_empty()
        || host == "localhost"
        || host.ends_with(".localhost")
        || host.ends_with(".local")
    {
        return Err(OmniBlockError::Validation(
            "URL lokal atau loopback tidak diizinkan untuk impor daftar filter".to_string(),
        ));
    }
    let bare_host = host.trim_start_matches('[').trim_end_matches(']');
    if let Ok(ip) = bare_host.parse::<IpAddr>() {
        let disallowed = match ip {
            IpAddr::V4(v4) => {
                v4.is_loopback()
                    || v4.is_private()
                    || v4.is_link_local()
                    || v4.is_unspecified()
                    || v4.is_multicast()
            }
            IpAddr::V6(v6) => {
                v6.is_loopback()
                    || v6.is_unspecified()
                    || v6.is_multicast()
                    || (v6.segments()[0] & 0xfe00) == 0xfc00
                    || (v6.segments()[0] & 0xffc0) == 0xfe80
            }
        };
        if disallowed {
            return Err(OmniBlockError::Validation(
                "Alamat IP privat atau internal tidak diizinkan untuk impor daftar filter"
                    .to_string(),
            ));
        }
    }
    Ok(parsed)
}

pub fn validate_domain(raw: &str) -> Result<String, OmniBlockError> {
    let domain = raw.trim().to_ascii_lowercase();
    if domain.is_empty() || domain.len() > MAX_DOMAIN_LEN {
        return Err(OmniBlockError::Validation(
            "Domain tidak valid atau terlalu panjang".to_string(),
        ));
    }
    if domain.contains('/')
        || domain.contains('\\')
        || domain.contains(' ')
        || !domain.contains('.')
        || domain.starts_with('.')
        || domain.ends_with('.')
    {
        return Err(OmniBlockError::Validation(
            "Format domain harus seperti contoh.com".to_string(),
        ));
    }
    if !domain
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
    {
        return Err(OmniBlockError::Validation(
            "Domain hanya boleh berisi huruf, angka, titik, dan tanda hubung".to_string(),
        ));
    }
    Ok(domain)
}

pub fn validate_profile_level(level: &str) -> Result<&str, OmniBlockError> {
    let trimmed = level.trim();
    match trimmed {
        "standard" | "balanced" | "strict" => Ok(trimmed),
        _ => Err(OmniBlockError::Validation(
            "Level perlindungan harus standard, balanced, atau strict".to_string(),
        )),
    }
}

pub fn validate_profile_name(name: &str) -> Result<String, OmniBlockError> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed.chars().count() > MAX_PROFILE_NAME_LEN {
        return Err(OmniBlockError::Validation(
            "Nama profil harus 1–64 karakter".to_string(),
        ));
    }
    if trimmed.chars().any(|c| c.is_control()) {
        return Err(OmniBlockError::Validation(
            "Nama profil tidak boleh mengandung karakter kontrol".to_string(),
        ));
    }
    Ok(trimmed.to_string())
}

pub fn validate_export_format(format: &str) -> Result<&str, OmniBlockError> {
    match format.trim().to_ascii_lowercase().as_str() {
        "csv" => Ok("csv"),
        "json" => Ok("json"),
        _ => Err(OmniBlockError::Validation(
            "Format ekspor harus csv atau json".to_string(),
        )),
    }
}

pub fn validate_exe_path(path: &str) -> Result<&Path, OmniBlockError> {
    let trimmed = path.trim();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_control()) {
        return Err(OmniBlockError::Validation(
            "Jalur file .exe tidak boleh kosong".to_string(),
        ));
    }
    let p = Path::new(trimmed);
    let is_exe = p
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("exe"));
    if !is_exe {
        return Err(OmniBlockError::Validation(
            "File aplikasi harus berekstensi .exe".to_string(),
        ));
    }
    Ok(p)
}

/// [OPTIMASI-2] Validasi keberadaan file .exe nyata pada sistem saat mendaftarkan aplikasi/browser.
pub fn validate_existing_exe_path(path: &str) -> Result<&Path, OmniBlockError> {
    let p = validate_exe_path(path)?;
    if !p.is_file() {
        return Err(OmniBlockError::Validation(
            "File .exe tidak ditemukan di jalur yang dipilih".to_string(),
        ));
    }
    Ok(p)
}

/// [OPTIMASI-2] Validasi ekstensi dan ukuran file filter list lokal (.txt / .list, maks 32 MiB).
pub fn validate_filter_file_size(path: &Path) -> Result<(), OmniBlockError> {
    let ext_ok = path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("txt") || e.eq_ignore_ascii_case("list"));
    if !ext_ok {
        return Err(OmniBlockError::Validation(
            "Berkas filter list harus berekstensi .txt atau .list".to_string(),
        ));
    }
    let meta = std::fs::metadata(path)?;
    if !meta.is_file() {
        return Err(OmniBlockError::Validation(
            "Jalur filter list harus berupa file".to_string(),
        ));
    }
    if meta.len() > MAX_FILTER_LIST_FILE_BYTES {
        return Err(OmniBlockError::Validation(
            "Ukuran file filter list melebihi batas 32 MiB".to_string(),
        ));
    }
    Ok(())
}
