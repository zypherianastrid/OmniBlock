use std::cmp::Ordering;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::OmniBlockError;

pub const DEFAULT_UPDATE_API_URL: &str =
    "https://api.github.com/repos/zypherianastrid/OmniBlock/releases/latest";

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    /// "available" | "up_to_date" | "error"
    pub status: String,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub release_url: Option<String>,
    pub release_notes: Option<String>,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub sha256_url: Option<String>,
    pub expected_sha256: Option<String>,
    pub published_at: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInstallResult {
    pub asset_name: String,
    pub file_path: String,
    pub sha256: String,
    pub launched: bool,
    pub message: String,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    #[serde(default)]
    html_url: String,
    #[serde(default)]
    body: String,
    #[serde(default)]
    published_at: String,
    #[serde(default)]
    assets: Vec<GithubAsset>,
}

pub fn resolve_update_api_url() -> String {
    std::env::var("OMNIBLOCK_UPDATE_URL")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_UPDATE_API_URL.to_string())
}

/// Normalisasi string versi (hapus awalan `v`/`V` dan spasi).
pub fn normalize_version(raw: &str) -> String {
    raw.trim()
        .trim_start_matches(['v', 'V'])
        .split(['-', '+'])
        .next()
        .unwrap_or("")
        .trim()
        .to_string()
}

/// Bandingkan dua versi SemVer (numeric major.minor.patch).
pub fn compare_versions(a: &str, b: &str) -> Ordering {
    let parse = |s: &str| -> Vec<u64> {
        normalize_version(s)
            .split('.')
            .filter(|part| !part.is_empty())
            .map(|part| part.parse::<u64>().unwrap_or(0))
            .collect()
    };
    let va = parse(a);
    let vb = parse(b);
    let max_len = va.len().max(vb.len()).max(3);
    for i in 0..max_len {
        let pa = *va.get(i).unwrap_or(&0);
        let pb = *vb.get(i).unwrap_or(&0);
        match pa.cmp(&pb) {
            Ordering::Equal => continue,
            ord => return ord,
        }
    }
    Ordering::Equal
}

/// Validasi URL unduhan update: hanya `https://` (atau `http://127.0.0.1` / `localhost` untuk pengujian lokal).
pub fn validate_update_url(raw_url: &str) -> Result<url::Url, OmniBlockError> {
    let parsed = url::Url::parse(raw_url.trim())
        .map_err(|e| OmniBlockError::Validation(format!("URL pembaruan tidak valid: {e}")))?;
    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    let is_loopback = host == "127.0.0.1" || host == "localhost";
    match parsed.scheme() {
        "https" => Ok(parsed),
        "http" if is_loopback => Ok(parsed),
        _ => Err(OmniBlockError::Validation(
            "URL pembaruan harus menggunakan HTTPS.".to_string(),
        )),
    }
}

/// Ekstrak hex SHA-256 pertama (64 karakter) dari isi berkas `.sha256`.
pub fn parse_sha256_text(text: &str) -> Option<String> {
    for token in text.split(|c: char| c.is_whitespace() || c == '*' || c == ':') {
        let t = token.trim();
        if t.len() == 64 && t.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Some(t.to_ascii_lowercase());
        }
    }
    None
}

/// Bersihkan nama berkas asset agar aman dari path traversal.
pub fn sanitize_asset_filename(name: &str) -> Result<String, OmniBlockError> {
    let base = Path::new(name)
        .file_name()
        .and_then(|s| s.to_str())
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    if base.is_empty()
        || !base.to_ascii_lowercase().ends_with(".exe")
        || base.contains('/')
        || base.contains('\\')
        || base.contains("..")
    {
        return Err(OmniBlockError::Validation(format!(
            "Nama file installer pembaruan tidak valid: {name}"
        )));
    }
    Ok(base)
}

/// Parse respons JSON GitHub Releases API menjadi `UpdateCheckResult`.
pub fn parse_release_info(
    json_body: &str,
    current_version: &str,
) -> Result<UpdateCheckResult, OmniBlockError> {
    let rel: GithubRelease = serde_json::from_str(json_body)
        .map_err(|e| OmniBlockError::System(format!("Respons rilis tidak valid: {e}")))?;
    let latest_clean = normalize_version(&rel.tag_name);
    if latest_clean.is_empty() {
        return Err(OmniBlockError::System(
            "Tag versi pada rilis terbaru kosong.".to_string(),
        ));
    }

    let installer_asset = rel.assets.iter().find(|a| {
        let lower = a.name.to_ascii_lowercase();
        lower.ends_with("_x64-setup.exe") || lower.ends_with("-setup.exe")
    });
    let sha_asset = installer_asset.and_then(|inst| {
        let target = format!("{}.sha256", inst.name).to_ascii_lowercase();
        rel.assets
            .iter()
            .find(|a| a.name.to_ascii_lowercase() == target)
    });

    let current_clean = normalize_version(current_version);
    let is_newer = compare_versions(&latest_clean, &current_clean) == Ordering::Greater;
    let status = if is_newer { "available" } else { "up_to_date" };
    let message = if is_newer {
        format!("Pembaruan OmniBlock v{latest_clean} tersedia.")
    } else {
        format!("Anda memakai versi terbaru (v{current_clean}).")
    };

    Ok(UpdateCheckResult {
        status: status.to_string(),
        current_version: current_clean,
        latest_version: Some(latest_clean),
        release_url: if rel.html_url.is_empty() {
            None
        } else {
            Some(rel.html_url)
        },
        release_notes: if rel.body.trim().is_empty() {
            None
        } else {
            Some(rel.body.trim().to_string())
        },
        download_url: installer_asset.map(|a| a.browser_download_url.clone()),
        asset_name: installer_asset.map(|a| a.name.clone()),
        sha256_url: sha_asset.map(|a| a.browser_download_url.clone()),
        expected_sha256: None,
        published_at: if rel.published_at.is_empty() {
            None
        } else {
            Some(rel.published_at)
        },
        message,
    })
}

fn build_http_client(
    current_version: &str,
    timeout_secs: u64,
) -> Result<reqwest::Client, OmniBlockError> {
    reqwest::Client::builder()
        .user_agent(format!("OmniBlock/{current_version}"))
        .timeout(Duration::from_secs(timeout_secs))
        .build()
        .map_err(|e| OmniBlockError::System(format!("Gagal membuat klien HTTP updater: {e}")))
}

/// Cek pembaruan terbaru dari GitHub Releases API (atau URL override `OMNIBLOCK_UPDATE_URL`).
pub async fn check_for_updates(api_url: &str, current_version: &str) -> UpdateCheckResult {
    let current_clean = normalize_version(current_version);
    let url = match validate_update_url(api_url) {
        Ok(u) => u,
        Err(err) => {
            return UpdateCheckResult {
                status: "error".to_string(),
                current_version: current_clean,
                latest_version: None,
                release_url: None,
                release_notes: None,
                download_url: None,
                asset_name: None,
                sha256_url: None,
                expected_sha256: None,
                published_at: None,
                message: err.to_string(),
            };
        }
    };

    let client = match build_http_client(&current_clean, 15) {
        Ok(c) => c,
        Err(err) => {
            return UpdateCheckResult {
                status: "error".to_string(),
                current_version: current_clean,
                latest_version: None,
                release_url: None,
                release_notes: None,
                download_url: None,
                asset_name: None,
                sha256_url: None,
                expected_sha256: None,
                published_at: None,
                message: err.to_string(),
            };
        }
    };

    let resp = match client
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    {
        Ok(r) => r,
        Err(err) => {
            return UpdateCheckResult {
                status: "error".to_string(),
                current_version: current_clean,
                latest_version: None,
                release_url: None,
                release_notes: None,
                download_url: None,
                asset_name: None,
                sha256_url: None,
                expected_sha256: None,
                published_at: None,
                message: format!("Gagal menghubungi server pembaruan: {err}"),
            };
        }
    };

    if !resp.status().is_success() {
        let code = resp.status();
        return UpdateCheckResult {
            status: "error".to_string(),
            current_version: current_clean,
            latest_version: None,
            release_url: None,
            release_notes: None,
            download_url: None,
            asset_name: None,
            sha256_url: None,
            expected_sha256: None,
            published_at: None,
            message: format!("Server pembaruan mengembalikan status HTTP {code}."),
        };
    }

    let body = match resp.text().await {
        Ok(b) => b,
        Err(err) => {
            return UpdateCheckResult {
                status: "error".to_string(),
                current_version: current_clean,
                latest_version: None,
                release_url: None,
                release_notes: None,
                download_url: None,
                asset_name: None,
                sha256_url: None,
                expected_sha256: None,
                published_at: None,
                message: format!("Gagal membaca respons pembaruan: {err}"),
            };
        }
    };

    let mut result = match parse_release_info(&body, &current_clean) {
        Ok(r) => r,
        Err(err) => {
            return UpdateCheckResult {
                status: "error".to_string(),
                current_version: current_clean,
                latest_version: None,
                release_url: None,
                release_notes: None,
                download_url: None,
                asset_name: None,
                sha256_url: None,
                expected_sha256: None,
                published_at: None,
                message: err.to_string(),
            };
        }
    };

    // Ambil nilai hash SHA-256 dari aset `.sha256` bila tersedia
    if let Some(sha_url) = result.sha256_url.as_deref() {
        if let Ok(valid_sha_url) = validate_update_url(sha_url) {
            if let Ok(sha_resp) = client.get(valid_sha_url).send().await {
                if sha_resp.status().is_success() {
                    if let Ok(sha_txt) = sha_resp.text().await {
                        result.expected_sha256 = parse_sha256_text(&sha_txt);
                    }
                }
            }
        }
    }

    result
}

/// Unduh installer ke `dest_dir` dan verifikasi checksum SHA-256 (jika diberikan).
pub async fn download_and_verify_installer(
    download_url: &str,
    asset_name: &str,
    expected_sha256: Option<&str>,
    dest_dir: &Path,
    current_version: &str,
) -> Result<(PathBuf, String), OmniBlockError> {
    let url = validate_update_url(download_url)?;
    let safe_name = sanitize_asset_filename(asset_name)?;
    std::fs::create_dir_all(dest_dir)?;

    let client = build_http_client(current_version, 180)?;
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| OmniBlockError::System(format!("Gagal mengunduh pembaruan: {e}")))?;

    if !resp.status().is_success() {
        return Err(OmniBlockError::System(format!(
            "Unduhan pembaruan gagal dengan status HTTP {}.",
            resp.status()
        )));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| OmniBlockError::System(format!("Gagal membaca file pembaruan: {e}")))?;

    if bytes.is_empty() {
        return Err(OmniBlockError::System(
            "File installer yang diunduh kosong.".to_string(),
        ));
    }

    let actual_sha256 = sha256_hex(&bytes);
    if let Some(expected_raw) = expected_sha256 {
        let expected = expected_raw.trim().to_ascii_lowercase();
        if !expected.is_empty() && actual_sha256 != expected {
            return Err(OmniBlockError::Validation(format!(
                "Checksum SHA-256 tidak cocok! Diharapkan {expected}, didapat {actual_sha256}."
            )));
        }
    }

    let dest_path = dest_dir.join(&safe_name);
    let tmp_path = dest_dir.join(format!("{safe_name}.part"));
    std::fs::write(&tmp_path, &bytes)?;
    if dest_path.exists() {
        let _ = std::fs::remove_file(&dest_path);
    }
    std::fs::rename(&tmp_path, &dest_path)?;

    Ok((dest_path, actual_sha256))
}

/// Jalankan installer NSIS yang sudah diverifikasi (`/S` untuk instalasi senyap otomatis).
pub fn launch_installer(installer_path: &Path, silent: bool) -> Result<(), OmniBlockError> {
    if !installer_path.exists() {
        return Err(OmniBlockError::Validation(
            "File installer pembaruan tidak ditemukan.".to_string(),
        ));
    }
    let ext = installer_path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("");
    if !ext.eq_ignore_ascii_case("exe") {
        return Err(OmniBlockError::Validation(
            "File pembaruan harus berupa installer .exe.".to_string(),
        ));
    }

    let mut cmd = std::process::Command::new(installer_path);
    if silent {
        cmd.arg("/S");
    }
    cmd.spawn()
        .map_err(|e| OmniBlockError::Io(format!("Gagal menjalankan installer pembaruan: {e}")))?;
    Ok(())
}

/// Implementasi ringkas SHA-256 (FIPS 180-4) tanpa dependensi eksternal tambahan.
pub fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];

    let bit_len = (data.len() as u64) * 8;
    let mut padded = Vec::with_capacity(data.len() + 72);
    padded.extend_from_slice(data);
    padded.push(0x80);
    while (padded.len() % 64) != 56 {
        padded.push(0);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    let mut w = [0u32; 64];
    for chunk in padded.chunks_exact(64) {
        for (i, word) in chunk.chunks_exact(4).enumerate() {
            w[i] = u32::from_be_bytes([word[0], word[1], word[2], word[3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut out = String::with_capacity(64);
    for word in h {
        out.push_str(&format!("{word:08x}"));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[test]
    fn sha256_matches_nist_vectors() {
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn version_comparison_handles_v_prefix_and_multidigit() {
        assert_eq!(compare_versions("v1.2.0", "1.1.2"), Ordering::Greater);
        assert_eq!(compare_versions("1.10.0", "1.2.9"), Ordering::Greater);
        assert_eq!(compare_versions("v1.2.0", "1.2.0"), Ordering::Equal);
        assert_eq!(compare_versions("1.1.1", "v1.1.2"), Ordering::Less);
    }

    #[test]
    fn sanitize_and_sha_parsing_work() {
        assert_eq!(
            sanitize_asset_filename("OmniBlock_1.2.0_x64-setup.exe").unwrap(),
            "OmniBlock_1.2.0_x64-setup.exe"
        );
        assert!(sanitize_asset_filename("../evil.exe").is_ok()); // file_name strips traversal
        assert!(sanitize_asset_filename("notes.txt").is_err());

        let sha = sha256_hex(b"payload");
        assert_eq!(
            parse_sha256_text(&format!("{sha} *OmniBlock_1.2.0_x64-setup.exe\n")),
            Some(sha.clone())
        );
        assert_eq!(parse_sha256_text("no hash here"), None);
    }

    #[test]
    fn parse_release_info_detects_available_and_assets() {
        let json = r#"{
            "tag_name": "v1.3.0",
            "html_url": "https://github.com/zypherianastrid/OmniBlock/releases/tag/v1.3.0",
            "body": "Auto-update & playback fixes",
            "published_at": "2026-12-20T13:00:00Z",
            "assets": [
                {
                    "name": "OmniBlock_1.3.0_x64-setup.exe",
                    "browser_download_url": "https://github.com/zypherianastrid/OmniBlock/releases/download/v1.3.0/OmniBlock_1.3.0_x64-setup.exe"
                },
                {
                    "name": "OmniBlock_1.3.0_x64-setup.exe.sha256",
                    "browser_download_url": "https://github.com/zypherianastrid/OmniBlock/releases/download/v1.3.0/OmniBlock_1.3.0_x64-setup.exe.sha256"
                }
            ]
        }"#;
        let info = parse_release_info(json, "1.2.0").expect("should parse");
        assert_eq!(info.status, "available");
        assert_eq!(info.latest_version.as_deref(), Some("1.3.0"));
        assert_eq!(
            info.asset_name.as_deref(),
            Some("OmniBlock_1.3.0_x64-setup.exe")
        );
        assert!(info.sha256_url.is_some());

        let up_to_date = parse_release_info(json, "1.3.0").expect("should parse");
        assert_eq!(up_to_date.status, "up_to_date");
    }

    #[tokio::test]
    async fn end_to_end_mock_updater_check_download_verify_and_reject_tamper() {
        let fake_exe = b"MZ-OMNIBLOCK-FAKE-INSTALLER-PAYLOAD-9.9.9".to_vec();
        let valid_hash = sha256_hex(&fake_exe);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let base = format!("http://{addr}");

        let release_json = format!(
            r#"{{
                "tag_name": "v9.9.9",
                "html_url": "{base}/releases/v9.9.9",
                "body": "Mock release notes",
                "published_at": "2026-12-20T13:30:00Z",
                "assets": [
                    {{"name": "OmniBlock_9.9.9_x64-setup.exe", "browser_download_url": "{base}/OmniBlock_9.9.9_x64-setup.exe"}},
                    {{"name": "OmniBlock_9.9.9_x64-setup.exe.sha256", "browser_download_url": "{base}/OmniBlock_9.9.9_x64-setup.exe.sha256"}}
                ]
            }}"#
        );
        let sha_body = format!("{valid_hash} *OmniBlock_9.9.9_x64-setup.exe\n");
        let exe_body = fake_exe.clone();

        let server = tokio::spawn(async move {
            for _ in 0..5 {
                let Ok((mut socket, _)) = listener.accept().await else {
                    break;
                };
                let mut buf = [0u8; 2048];
                let n = socket.read(&mut buf).await.unwrap_or(0);
                let req = String::from_utf8_lossy(&buf[..n]);
                let first_line = req.lines().next().unwrap_or("");
                let (ct, body): (&str, Vec<u8>) = if first_line.contains("/releases/latest") {
                    ("application/json", release_json.as_bytes().to_vec())
                } else if first_line.contains(".sha256") {
                    ("text/plain", sha_body.as_bytes().to_vec())
                } else if first_line.contains(".exe") {
                    ("application/octet-stream", exe_body.clone())
                } else {
                    ("text/plain", b"not found".to_vec())
                };
                let header = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: {ct}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                let _ = socket.write_all(header.as_bytes()).await;
                let _ = socket.write_all(&body).await;
            }
        });

        // 1. Check detects newer version + fetches SHA-256
        let res = check_for_updates(&format!("{base}/releases/latest"), "1.2.0").await;
        assert_eq!(res.status, "available");
        assert_eq!(res.latest_version.as_deref(), Some("9.9.9"));
        assert_eq!(res.expected_sha256.as_deref(), Some(valid_hash.as_str()));

        // 2. Download & verify succeeds when hash matches
        let temp_dir = std::env::temp_dir().join(format!(
            "omniblock_updater_test_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let (downloaded, actual_hash) = download_and_verify_installer(
            res.download_url.as_deref().unwrap(),
            res.asset_name.as_deref().unwrap(),
            res.expected_sha256.as_deref(),
            &temp_dir,
            "1.2.0",
        )
        .await
        .expect("valid download should succeed");
        assert_eq!(actual_hash, valid_hash);
        assert!(downloaded.exists());

        // 3. Download rejects mismatched checksum
        let bad_hash = "0".repeat(64);
        let tampered_res = download_and_verify_installer(
            res.download_url.as_deref().unwrap(),
            "OmniBlock_9.9.9_bad_x64-setup.exe",
            Some(&bad_hash),
            &temp_dir,
            "1.2.0",
        )
        .await;
        assert!(tampered_res.is_err());
        assert!(!temp_dir.join("OmniBlock_9.9.9_bad_x64-setup.exe").exists());

        // 4. Up-to-date when current matches latest
        let up_to_date = check_for_updates(&format!("{base}/releases/latest"), "9.9.9").await;
        assert_eq!(up_to_date.status, "up_to_date");

        server.abort();
        let _ = std::fs::remove_dir_all(&temp_dir);
    }
}
