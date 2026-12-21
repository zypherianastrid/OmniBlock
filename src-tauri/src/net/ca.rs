use std::path::{Path, PathBuf};
use std::sync::Arc;

use chrono::{Datelike, Duration, Utc};
use dashmap::DashMap;
use rcgen::{
    date_time_ymd, BasicConstraints, Certificate, CertificateParams, DnType,
    ExtendedKeyUsagePurpose, IsCa, KeyPair, KeyUsagePurpose,
};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use rustls::ServerConfig;

use crate::error::OmniBlockError;

pub const CA_COMMON_NAME: &str = "OmniBlock Local Root CA";

const BUILTIN_BYPASS_SUFFIXES: &[&str] = &[
    ".bca.co.id",
    ".bankmandiri.co.id",
    ".bri.co.id",
    ".bni.co.id",
    ".btn.co.id",
    ".go.id",
    ".gov",
    ".mil",
    ".microsoft.com",
    ".windowsupdate.com",
    ".live.com",
    ".apple.com",
    ".icloud.com",
    ".mozilla.org",
    ".mozilla.com",
    "github.com",
    "api.github.com",
    ".spotify.com",
    ".scdn.co",
    ".discord.com",
    ".discordapp.com",
    ".discord.gg",
    ".steampowered.com",
    ".steamstatic.com",
    ".telegram.org",
    ".t.me",
    ".whatsapp.net",
    ".googlevideo.com",
    ".nflxvideo.net",
    ".ttvnw.net",
    ".steamcontent.com",
    ".ytimg.com",
    ".fbcdn.net",
    ".cdninstagram.com",
    ".tiktokcdn.com",
    ".chatgpt.com",
    ".openai.com",
    ".oaistatic.com",
    ".oaiusercontent.com",
    ".claude.ai",
    ".claude.com",
    ".claude.site",
    ".claudeusercontent.com",
    ".anthropic.com",
    "gemini.google.com",
    "google.com",
    "www.google.com",
    "google.co.id",
    "www.google.co.id",
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "tv.youtube.com",
    "kids.youtube.com",
    ".c.youtube.com",
    "accounts.google.com",
    "accounts.youtube.com",
    "myaccount.google.com",
    "ogs.google.com",
    "consent.google.com",
    "consent.youtube.com",
    "mail.google.com",
    "drive.google.com",
    "docs.google.com",
    "sheets.google.com",
    "slides.google.com",
    "forms.google.com",
    "calendar.google.com",
    "contacts.google.com",
    "photos.google.com",
    "meet.google.com",
    "chat.google.com",
    "keep.google.com",
    "classroom.google.com",
    "translate.google.com",
    "maps.google.com",
    "cloud.google.com",
    "console.cloud.google.com",
    "aistudio.google.com",
    "notebooklm.google.com",
    "colab.research.google.com",
    "play.google.com",
    "pay.google.com",
    "payments.google.com",
    "wallet.google.com",
    "passwords.google.com",
    "families.google.com",
    "admin.google.com",
    "workspace.google.com",
    "chrome.google.com",
    "chromewebstore.google.com",
    "policies.google.com",
    "support.google.com",
    "myactivity.google.com",
    "takeout.google.com",
    "one.google.com",
    "voice.google.com",
    "fi.google.com",
    "store.google.com",
    "idx.google.com",
    "firebase.google.com",
    "console.firebase.google.com",
    "studio.youtube.com",
    "apis.google.com",
    "clients1.google.com",
    "clients2.google.com",
    "clients3.google.com",
    "clients4.google.com",
    "clients5.google.com",
    "clients6.google.com",
    ".clients6.google.com",
    "mtalk.google.com",
    "oauth2.googleapis.com",
    "oauthaccountmanager.googleapis.com",
    "chromesyncpreview.pa.googleapis.com",
    "clientservices.googleapis.com",
    "www.googleapis.com",
    "accounts.googleapis.com",
    "identitytoolkit.googleapis.com",
    "securetoken.googleapis.com",
    "reauth.googleapis.com",
    "jnn-pa.googleapis.com",
    "people-pa.googleapis.com",
    "notifications-pa.googleapis.com",
    "content.googleapis.com",
    "storage.googleapis.com",
    "fcm.googleapis.com",
    ".gstatic.com",
    ".googleusercontent.com",
    ".gvt1.com",
    ".gvt2.com",
    "antigravity.google",
    ".microsoftonline.com",
    "login.live.com",
    "appleid.apple.com",
    "idmsa.apple.com",
    "accounts.firefox.com",
    "signin.aws.amazon.com",
    ".challenges.cloudflare.com",
    ".hcaptcha.com",
    ".arkoselabs.com",
    ".funcaptcha.com",
    "recaptcha.net",
    "www.recaptcha.net",
    ".msftconnecttest.com",
    ".msftncsi.com",
    "connectivitycheck.gstatic.com",
    "captive.apple.com",
    "tauri.localhost",
    "ipc.localhost",
    "localhost",
    "127.0.0.1",
];

/// Host lokal atau probe konektivitas sistem yang wajib selalu dilewatkan tanpa blokir
/// agar OS dan WebView tidak pernah menganggap internet terputus.
pub fn is_connectivity_or_local_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "localhost"
            | "127.0.0.1"
            | "::1"
            | "tauri.localhost"
            | "ipc.localhost"
            | "www.msftconnecttest.com"
            | "msftconnecttest.com"
            | "www.msftncsi.com"
            | "dns.msftncsi.com"
            | "connectivitycheck.gstatic.com"
            | "clients3.google.com"
            | "captive.apple.com"
    ) || lower.ends_with(".localhost")
        || lower.ends_with(".local")
}

pub fn should_bypass_mitm(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    BUILTIN_BYPASS_SUFFIXES.iter().any(|suffix| {
        if let Some(bare) = suffix.strip_prefix('.') {
            lower == bare || lower.ends_with(suffix)
        } else {
            lower == *suffix
        }
    })
}

/// Host autentikasi / sesi inti yang tidak boleh diblokir atau di-sinkhole oleh filter jaringan/DNS
/// agar login Google, YouTube, Microsoft, Apple, dan layanan SSO tidak pernah terlogout.
pub fn is_protected_auth_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "accounts.google.com"
            | "accounts.youtube.com"
            | "myaccount.google.com"
            | "ogs.google.com"
            | "consent.google.com"
            | "consent.youtube.com"
            | "passwords.google.com"
            | "apis.google.com"
            | "oauth2.googleapis.com"
            | "oauthaccountmanager.googleapis.com"
            | "accounts.googleapis.com"
            | "identitytoolkit.googleapis.com"
            | "securetoken.googleapis.com"
            | "reauth.googleapis.com"
            | "jnn-pa.googleapis.com"
            | "login.live.com"
            | "login.microsoftonline.com"
            | "appleid.apple.com"
            | "idmsa.apple.com"
            | "accounts.firefox.com"
            | "signin.aws.amazon.com"
    ) || lower.ends_with(".accounts.google.com")
        || lower.ends_with(".microsoftonline.com")
}

pub struct CaManager {
    ca_cert_pem: String,
    ca_cert: Certificate,
    ca_key: KeyPair,
    leaf_key: KeyPair,
    leaf_key_der: Vec<u8>,
    leaf_cache: DashMap<String, Arc<ServerConfig>>,
}

impl CaManager {
    pub fn load_or_create(ca_dir: &Path) -> Result<Self, OmniBlockError> {
        std::fs::create_dir_all(ca_dir)?;
        let cert_path = ca_dir.join("omniblock-root-ca.crt");
        let key_path = ca_dir.join("omniblock-root-ca.key.dpapi");

        if cert_path.exists() && key_path.exists() {
            if let Ok(cert_pem) = std::fs::read_to_string(&cert_path) {
                if let Ok(enc_bytes) = std::fs::read(&key_path) {
                    if let Ok(key_pem_bytes) = dpapi_unprotect(&enc_bytes) {
                        if let Ok(key_pem) = String::from_utf8(key_pem_bytes) {
                            if let Ok(key_pair) = KeyPair::from_pem(&key_pem) {
                                let params = ca_params();
                                if let Ok(ca_cert) = params.self_signed(&key_pair) {
                                    let expected_pem = ca_cert.pem();
                                    let synced_pem = if cert_pem.trim() != expected_pem.trim()
                                        && !is_ca_installed_in_windows_store()
                                    {
                                        let _ = std::fs::write(&cert_path, &expected_pem);
                                        expected_pem
                                    } else {
                                        cert_pem
                                    };
                                    let leaf_key = KeyPair::generate()
                                        .map_err(|e| OmniBlockError::System(e.to_string()))?;
                                    let leaf_key_der = leaf_key.serialize_der();
                                    return Ok(Self {
                                        ca_cert_pem: synced_pem,
                                        ca_cert,
                                        ca_key: key_pair,
                                        leaf_key,
                                        leaf_key_der,
                                        leaf_cache: DashMap::new(),
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }

        let key_pair = KeyPair::generate().map_err(|e| OmniBlockError::System(e.to_string()))?;
        let params = ca_params();
        let ca_cert = params
            .self_signed(&key_pair)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
        let cert_pem = ca_cert.pem();
        let key_pem = key_pair.serialize_pem();
        let protected = dpapi_protect(key_pem.as_bytes())?;

        std::fs::write(&cert_path, &cert_pem)?;
        std::fs::write(&key_path, protected)?;

        let leaf_key = KeyPair::generate().map_err(|e| OmniBlockError::System(e.to_string()))?;
        let leaf_key_der = leaf_key.serialize_der();

        Ok(Self {
            ca_cert_pem: cert_pem,
            ca_cert,
            ca_key: key_pair,
            leaf_key,
            leaf_key_der,
            leaf_cache: DashMap::new(),
        })
    }

    pub fn cert_pem(&self) -> &str {
        &self.ca_cert_pem
    }

    pub fn server_config_for_host(&self, host: &str) -> Result<Arc<ServerConfig>, OmniBlockError> {
        if let Some(cached) = self.leaf_cache.get(host) {
            return Ok(cached.clone());
        }

        let mut params = CertificateParams::new(vec![host.to_string()])
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
        params.distinguished_name.push(DnType::CommonName, host);
        params.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];
        let now = Utc::now();
        let nb = now - Duration::days(1);
        let na = now + Duration::days(180);
        params.not_before = date_time_ymd(nb.year(), nb.month() as u8, nb.day() as u8);
        params.not_after = date_time_ymd(na.year(), na.month() as u8, na.day() as u8);

        let leaf_cert = params
            .signed_by(&self.leaf_key, &self.ca_cert, &self.ca_key)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;

        let cert_chain = vec![
            CertificateDer::from(leaf_cert.der().to_vec()),
            CertificateDer::from(self.ca_cert.der().to_vec()),
        ];
        let key_der = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(self.leaf_key_der.clone()));

        #[allow(deprecated)]
        let mut cfg = ServerConfig::builder()
            .with_no_client_auth()
            .with_single_cert(cert_chain, key_der)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
        cfg.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];

        let arc = Arc::new(cfg);
        if self.leaf_cache.len() >= 512 {
            self.leaf_cache.clear();
        }
        self.leaf_cache.insert(host.to_string(), arc.clone());
        Ok(arc)
    }
}

fn ca_params() -> CertificateParams {
    let mut params = CertificateParams::default();
    params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    // Gunakan jendela tanggal tetap 10 tahun agar CA deterministik saat dimuat ulang dari disk
    params.not_before = date_time_ymd(2025, 1, 1);
    params.not_after = date_time_ymd(2035, 12, 31);
    params
        .distinguished_name
        .push(DnType::CommonName, CA_COMMON_NAME);
    params
        .distinguished_name
        .push(DnType::OrganizationName, "OmniBlock");
    params.key_usages = vec![
        KeyUsagePurpose::KeyCertSign,
        KeyUsagePurpose::CrlSign,
        KeyUsagePurpose::DigitalSignature,
    ];
    params
}

/// Dekode sertifikat PEM (`-----BEGIN CERTIFICATE-----`) menjadi byte DER mentah.
fn decode_pem_certificate_der(pem: &str) -> Result<Vec<u8>, OmniBlockError> {
    let mut b64 = String::with_capacity(pem.len());
    let mut inside = false;
    for line in pem.lines() {
        let trimmed = line.trim();
        if trimmed == "-----BEGIN CERTIFICATE-----" {
            inside = true;
            continue;
        }
        if trimmed == "-----END CERTIFICATE-----" {
            break;
        }
        if inside && !trimmed.is_empty() {
            b64.push_str(trimmed);
        }
    }
    if b64.is_empty() {
        return Err(OmniBlockError::Validation(
            "Berkas sertifikat CA tidak valid (header PEM tidak ditemukan)".to_string(),
        ));
    }

    let mut out = Vec::with_capacity((b64.len() * 3) / 4);
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;
    for byte in b64.bytes() {
        if byte == b'=' {
            break;
        }
        let val = match byte {
            b'A'..=b'Z' => byte - b'A',
            b'a'..=b'z' => byte - b'a' + 26,
            b'0'..=b'9' => byte - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b' ' | b'\t' | b'\r' | b'\n' => continue,
            _ => {
                return Err(OmniBlockError::Validation(
                    "Karakter base64 sertifikat CA tidak valid".to_string(),
                ));
            }
        };
        buf = (buf << 6) | u32::from(val);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
            buf &= (1 << bits) - 1;
        }
    }
    if out.is_empty() {
        return Err(OmniBlockError::Validation(
            "Sertifikat CA DER kosong".to_string(),
        ));
    }
    Ok(out)
}

#[cfg(target_os = "windows")]
fn open_user_root_store(
    readonly: bool,
) -> Result<windows::Win32::Security::Cryptography::HCERTSTORE, OmniBlockError> {
    use windows::core::w;
    use windows::Win32::Security::Cryptography::{
        CertOpenStore, CERT_OPEN_STORE_FLAGS, CERT_QUERY_ENCODING_TYPE,
        CERT_STORE_OPEN_EXISTING_FLAG, CERT_STORE_PROV_SYSTEM_W, CERT_STORE_READONLY_FLAG,
        CERT_SYSTEM_STORE_CURRENT_USER,
    };

    let mut flags =
        CERT_OPEN_STORE_FLAGS(CERT_SYSTEM_STORE_CURRENT_USER) | CERT_STORE_OPEN_EXISTING_FLAG;
    if readonly {
        flags |= CERT_STORE_READONLY_FLAG;
    }
    unsafe {
        CertOpenStore(
            CERT_STORE_PROV_SYSTEM_W,
            CERT_QUERY_ENCODING_TYPE::default(),
            None,
            flags,
            Some(w!("ROOT").as_ptr() as *const core::ffi::c_void),
        )
        .map_err(|e| {
            OmniBlockError::System(format!("Gagal membuka Windows Root Certificate Store: {e}"))
        })
    }
}

#[cfg(target_os = "windows")]
fn find_ca_in_store(store: windows::Win32::Security::Cryptography::HCERTSTORE) -> bool {
    use windows::core::w;
    use windows::Win32::Security::Cryptography::{
        CertFindCertificateInStore, CertFreeCertificateContext, CERT_FIND_SUBJECT_STR,
        PKCS_7_ASN_ENCODING, X509_ASN_ENCODING,
    };

    unsafe {
        let cert = CertFindCertificateInStore(
            store,
            X509_ASN_ENCODING | PKCS_7_ASN_ENCODING,
            0,
            CERT_FIND_SUBJECT_STR,
            Some(w!("OmniBlock Local Root CA").as_ptr() as *const core::ffi::c_void),
            None,
        );
        if !cert.is_null() {
            let _ = CertFreeCertificateContext(Some(cert));
            true
        } else {
            false
        }
    }
}

#[cfg(target_os = "windows")]
fn is_exact_ca_installed_in_store(
    store: windows::Win32::Security::Cryptography::HCERTSTORE,
    der: &[u8],
) -> bool {
    use windows::Win32::Security::Cryptography::{
        CertCreateCertificateContext, CertFindCertificateInStore, CertFreeCertificateContext,
        CERT_FIND_EXISTING, PKCS_7_ASN_ENCODING, X509_ASN_ENCODING,
    };

    unsafe {
        let target = CertCreateCertificateContext(X509_ASN_ENCODING | PKCS_7_ASN_ENCODING, der);
        if target.is_null() {
            return false;
        }
        let existing = CertFindCertificateInStore(
            store,
            X509_ASN_ENCODING | PKCS_7_ASN_ENCODING,
            0,
            CERT_FIND_EXISTING,
            Some(target as *const core::ffi::c_void),
            None,
        );
        let found = !existing.is_null();
        if found {
            let _ = CertFreeCertificateContext(Some(existing));
        }
        let _ = CertFreeCertificateContext(Some(target));
        found
    }
}

/// Lokasi default direktori sertifikat CA per-pengguna (selaras dengan app_local_data_dir Tauri).
pub fn default_ca_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    #[cfg(not(target_os = "windows"))]
    let base = std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    base.join("app.omniblock.desktop").join("ca")
}

/// Membuat (jika belum ada) dan memasang Root CA unik per-perangkat ke Windows User Root Store.
pub fn install_ca_headless() -> Result<(), OmniBlockError> {
    let dir = default_ca_dir();
    let _ = CaManager::load_or_create(&dir)?;
    install_ca_to_windows_store(&dir)
}

/// Mencabut Root CA OmniBlock dari Windows User Root Store secara headless.
pub fn uninstall_ca_headless() -> Result<(), OmniBlockError> {
    remove_ca_from_windows_store()
}

/// Memeriksa status Root CA langsung melalui Win32 CryptoAPI (tanpa subprocess `certutil.exe`).
pub fn is_ca_installed_in_windows_store() -> bool {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Security::Cryptography::CertCloseStore;
        let Ok(store) = open_user_root_store(true) else {
            return false;
        };
        let found = find_ca_in_store(store);
        unsafe {
            let _ = CertCloseStore(store, 0);
        }
        found
    }
    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

/// Memasang sertifikat Root CA ke store pengguna Windows via Win32 CryptoAPI
/// (bebas subprocess `certutil.exe` maupun popup terminal `0x800700e8`).
pub fn install_ca_to_windows_store(ca_dir: &Path) -> Result<(), OmniBlockError> {
    let cert_path = ca_dir.join("omniblock-root-ca.crt");
    if !cert_path.exists() {
        return Err(OmniBlockError::Io(
            "Berkas sertifikat CA belum dibuat".to_string(),
        ));
    }
    let cert_pem = std::fs::read_to_string(&cert_path)?;
    let der = decode_pem_certificate_der(&cert_pem)?;

    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Security::Cryptography::{
            CertAddEncodedCertificateToStore, CertCloseStore, CERT_STORE_ADD_REPLACE_EXISTING,
            PKCS_7_ASN_ENCODING, X509_ASN_ENCODING,
        };
        let store = open_user_root_store(false)?;
        // Jika sertifikat CA dengan thumbprint persis yang sama sudah ada di Root Store,
        // langsung kembalikan Ok tanpa memunculkan dialog konfirmasi Windows berulang.
        if is_exact_ca_installed_in_store(store, &der) {
            unsafe {
                let _ = CertCloseStore(store, 0);
            }
            return Ok(());
        }
        let res = unsafe {
            CertAddEncodedCertificateToStore(
                store,
                X509_ASN_ENCODING | PKCS_7_ASN_ENCODING,
                &der,
                CERT_STORE_ADD_REPLACE_EXISTING,
                None,
            )
        };
        unsafe {
            let _ = CertCloseStore(store, 0);
        }
        if let Err(err) = res {
            let code = err.code().0 as u32;
            // HRESULT_FROM_WIN32(ERROR_CANCELLED) == 0x800704C7
            if code == 0x8007_04C7 {
                return Err(OmniBlockError::System(
                    "Pemasangan Root CA dibatalkan pada dialog konfirmasi Windows.".to_string(),
                ));
            }
            return Err(OmniBlockError::System(format!(
                "Gagal memasang sertifikat CA ke Windows Store: {err}"
            )));
        }
    }
    Ok(())
}

/// Mencabut seluruh sertifikat OmniBlock Root CA dari store pengguna via Win32 CryptoAPI.
pub fn remove_ca_from_windows_store() -> Result<(), OmniBlockError> {
    #[cfg(target_os = "windows")]
    {
        use windows::core::w;
        use windows::Win32::Security::Cryptography::{
            CertCloseStore, CertDeleteCertificateFromStore, CertFindCertificateInStore,
            CERT_FIND_SUBJECT_STR, PKCS_7_ASN_ENCODING, X509_ASN_ENCODING,
        };
        let store = open_user_root_store(false)?;
        let mut delete_err: Option<OmniBlockError> = None;
        unsafe {
            loop {
                let cert = CertFindCertificateInStore(
                    store,
                    X509_ASN_ENCODING | PKCS_7_ASN_ENCODING,
                    0,
                    CERT_FIND_SUBJECT_STR,
                    Some(w!("OmniBlock Local Root CA").as_ptr() as *const core::ffi::c_void),
                    None,
                );
                if cert.is_null() {
                    break;
                }
                if let Err(err) = CertDeleteCertificateFromStore(cert) {
                    delete_err = Some(OmniBlockError::System(format!(
                        "Gagal mencabut sertifikat CA: {err}"
                    )));
                    break;
                }
            }
            let _ = CertCloseStore(store, 0);
        }
        if let Some(err) = delete_err {
            return Err(err);
        }
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn dpapi_protect(plain: &[u8]) -> Result<Vec<u8>, OmniBlockError> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptProtectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    let input = CRYPT_INTEGER_BLOB {
        cbData: plain.len() as u32,
        pbData: plain.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB::default();

    unsafe {
        CryptProtectData(
            &input,
            None,
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
        .map_err(|e| OmniBlockError::System(format!("DPAPI protect gagal: {e}")))?;

        let slice = std::slice::from_raw_parts(output.pbData, output.cbData as usize);
        let result = slice.to_vec();
        let _ = LocalFree(HLOCAL(output.pbData as *mut core::ffi::c_void));
        Ok(result)
    }
}

#[cfg(not(target_os = "windows"))]
fn dpapi_protect(plain: &[u8]) -> Result<Vec<u8>, OmniBlockError> {
    Ok(plain.to_vec())
}

#[cfg(target_os = "windows")]
fn dpapi_unprotect(cipher: &[u8]) -> Result<Vec<u8>, OmniBlockError> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    let input = CRYPT_INTEGER_BLOB {
        cbData: cipher.len() as u32,
        pbData: cipher.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB::default();

    unsafe {
        CryptUnprotectData(
            &input,
            None,
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
        .map_err(|e| OmniBlockError::System(format!("DPAPI unprotect gagal: {e}")))?;

        let slice = std::slice::from_raw_parts(output.pbData, output.cbData as usize);
        let result = slice.to_vec();
        let _ = LocalFree(HLOCAL(output.pbData as *mut core::ffi::c_void));
        Ok(result)
    }
}

#[cfg(not(target_os = "windows"))]
fn dpapi_unprotect(cipher: &[u8]) -> Result<Vec<u8>, OmniBlockError> {
    Ok(cipher.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bypass_list_skips_banking_and_gov() {
        assert!(should_bypass_mitm("klikbca.bca.co.id"));
        assert!(should_bypass_mitm("pajak.go.id"));
        assert!(!should_bypass_mitm("ads.contoh.com"));
    }

    #[test]
    fn ca_creation_and_leaf_signing_work() {
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
        let dir = std::env::temp_dir().join(format!(
            "omniblock_ca_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let mgr = CaManager::load_or_create(&dir).expect("load_or_create ca");
        assert!(mgr.cert_pem().contains("BEGIN CERTIFICATE"));
        let der = decode_pem_certificate_der(mgr.cert_pem()).expect("pem decode");
        assert_eq!(der, mgr.ca_cert.der().as_ref());

        // Uji Win32 CryptoAPI store add/find/delete memakai in-memory store (tanpa prompt UAC/dialog)
        #[cfg(target_os = "windows")]
        unsafe {
            use windows::core::w;
            use windows::Win32::Security::Cryptography::{
                CertAddEncodedCertificateToStore, CertCloseStore, CertDeleteCertificateFromStore,
                CertFindCertificateInStore, CertOpenStore, CERT_FIND_SUBJECT_STR,
                CERT_OPEN_STORE_FLAGS, CERT_QUERY_ENCODING_TYPE, CERT_STORE_ADD_REPLACE_EXISTING,
                CERT_STORE_PROV_MEMORY, PKCS_7_ASN_ENCODING, X509_ASN_ENCODING,
            };

            let mem_store = CertOpenStore(
                CERT_STORE_PROV_MEMORY,
                CERT_QUERY_ENCODING_TYPE::default(),
                None,
                CERT_OPEN_STORE_FLAGS(0),
                None,
            )
            .expect("open memory cert store");
            CertAddEncodedCertificateToStore(
                mem_store,
                X509_ASN_ENCODING | PKCS_7_ASN_ENCODING,
                &der,
                CERT_STORE_ADD_REPLACE_EXISTING,
                None,
            )
            .expect("add cert to memory store");
            assert!(find_ca_in_store(mem_store));
            assert!(is_exact_ca_installed_in_store(mem_store, &der));
            let found = CertFindCertificateInStore(
                mem_store,
                X509_ASN_ENCODING | PKCS_7_ASN_ENCODING,
                0,
                CERT_FIND_SUBJECT_STR,
                Some(w!("OmniBlock Local Root CA").as_ptr() as *const core::ffi::c_void),
                None,
            );
            assert!(!found.is_null());
            CertDeleteCertificateFromStore(found).expect("delete cert from memory store");
            assert!(!find_ca_in_store(mem_store));
            let _ = CertCloseStore(mem_store, 0);
        }

        // Pastikan pemeriksaan store pengguna berjalan in-process tanpa error/subprocess
        let _ = is_ca_installed_in_windows_store();

        let leaf = mgr
            .server_config_for_host("example.com")
            .expect("leaf cert");
        assert!(!leaf.alpn_protocols.is_empty());
        let _ = std::fs::remove_dir_all(dir);
    }
}
