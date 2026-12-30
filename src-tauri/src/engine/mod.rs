pub mod redirects;

use std::io::Read;
use std::path::Path;
use std::time::Duration;

use adblock::lists::{parse_filter, parse_filters, FilterFormat, ParseOptions};
use adblock::request::Request;
use adblock::{Engine, FilterSet};
use parking_lot::RwLock;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::OmniBlockError;
use crate::stats::{list_exceptions, load_protection_config};
use crate::validation::MAX_FILTER_LIST_FILE_BYTES;

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FilterListEntry {
    pub id: String,
    pub name: String,
    pub description: String,
    pub url: String,
    pub enabled: bool,
    pub rule_count: u32,
    pub updated_at: Option<String>,
    pub is_custom: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct RuleSyntaxError {
    pub line: u32,
    pub text: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CustomRulesValidation {
    pub rule_count: u32,
    pub exception_count: u32,
    pub comment_count: u32,
    pub valid: bool,
    pub errors: Vec<RuleSyntaxError>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UrlTestResult {
    pub matched: bool,
    pub exception: Option<String>,
    pub filter: Option<String>,
    pub important: bool,
    pub redirect: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdateListSummary {
    pub updated_count: u32,
    pub unchanged_count: u32,
    pub failed_count: u32,
    pub total_active_rules: u32,
}

pub struct FilterEngine {
    engine: RwLock<Engine>,
}

impl Default for FilterEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl FilterEngine {
    pub fn new() -> Self {
        let mut engine = Engine::new_with_filter_set(FilterSet::new(false));
        engine.use_resources(redirects::build_uasset_resources());
        Self {
            engine: RwLock::new(engine),
        }
    }

    pub fn swap(&self, mut new_engine: Engine) {
        new_engine.use_resources(redirects::build_uasset_resources());
        let mut guard = self.engine.write();
        *guard = new_engine;
    }

    pub fn check_url(
        &self,
        url: &str,
        source_url: &str,
        request_type: &str,
    ) -> Result<UrlTestResult, OmniBlockError> {
        let req = Request::new(url, source_url, request_type, "GET")
            .map_err(|e| OmniBlockError::Validation(format!("URL tidak valid: {e:?}")))?;
        let guard = self.engine.read();
        let res = guard.check_network_request(&req);
        let matched = res.should_block();
        Ok(UrlTestResult {
            matched,
            exception: res.exception.map(|f| {
                f.raw_line
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Aturan pengecualian aktif".to_string())
            }),
            filter: res.filter.map(|f| {
                f.raw_line
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Aturan filter aktif cocok".to_string())
            }),
            important: res.important,
            redirect: res.redirect,
        })
    }

    /// Mendeteksi selektor umpan klasik anti-adblock global agar tidak memicu false-positive
    /// detektor kosmetik (seperti `.adsbox`, `.adsbygoogle`, `.ad-banner`, `#ad-banner`, `.pub_300x250`).
    pub fn is_anti_adblock_bait_selector(sel: &str) -> bool {
        sel.split(',').any(|part| {
            let lower = part.trim().to_ascii_lowercase();
            matches!(
                lower.as_str(),
                "ins.adsbygoogle"
                    | ".adsbygoogle"
                    | ".adsbox"
                    | "#adsbox"
                    | ".ad-banner"
                    | "#ad-banner"
                    | ".ad_banner"
                    | "#ad_banner"
                    | ".banner-ad"
                    | "#banner-ad"
                    | ".banner_ad"
                    | ".ad-unit"
                    | ".text-ad"
                    | ".textad"
                    | ".text_ad"
                    | ".text_ads"
                    | ".text-ads"
                    | ".text-ad-links"
                    | ".pub_300x250"
                    | ".pub_300x250m"
                    | ".pub_728x90"
                    | "#ad-container"
                    | "#google_ads"
                    | ".google-ad"
                    | ".ads-box"
                    | ".adbox"
                    | ".banner-ads"
                    | ".afs_ads"
                    | ".ad-placement"
                    | ".ad-zone"
                    | ".ad-wrapper"
                    | "#ad-wrapper"
                    | ".adspace"
                    | "#adheader"
                    | ".banner-inner"
                    | "div.banner-inner"
                    | ".banner-captcha"
                    | "div.banner-captcha"
                    | "a[href][target=\"_blank\"]"
                    | "a[target=\"_blank\"]"
            )
        })
    }

    /// Mengembalikan daftar selector CSS kosmetik standar (EasyList, uBlock, ABPindo) untuk URL tertentu.
    pub fn cosmetic_selectors_for_url(&self, url: &str) -> Vec<String> {
        let lower_url = url.to_ascii_lowercase();
        let is_pinterest = lower_url.contains("pinterest.");
        let guard = self.engine.read();
        let res = guard.url_cosmetic_resources(url);
        let mut out = Vec::new();
        for sel in res.hide_selectors {
            let trimmed = sel.trim();
            if trimmed.is_empty()
                || trimmed.len() > 240
                || Self::is_anti_adblock_bait_selector(trimmed)
            {
                continue;
            }
            // Pada Pinterest, rule EasyList `a[href*="&epik="]` hanya menyembunyikan tag <a> di dalam pin
            // dan meninggalkan kotak putih kosong dengan tombol "..." di grid masonry. Ditangani penuh
            // oleh `pinterest_adblock.js` (JSON pruning + hide seluruh [data-grid-item] + masonry reflow).
            if is_pinterest && (trimmed.contains("epik=") || trimmed == "a[href*=\"&epik=\"]") {
                continue;
            }
            if trimmed.contains("+js(")
                || trimmed.contains(":style(")
                || trimmed.contains(":has-text(")
                || trimmed.contains(":-abp-")
                || trimmed.contains(":xpath(")
                || trimmed.contains(":upward(")
                || trimmed.contains(":remove(")
                || trimmed.contains(":matches-css(")
            {
                continue;
            }
            out.push(trimmed.to_string());
            if out.len() >= 400 {
                break;
            }
        }
        out
    }
}

pub fn validate_custom_rules(rules_text: &str) -> CustomRulesValidation {
    let mut rule_count: u32 = 0;
    let mut exception_count: u32 = 0;
    let mut comment_count: u32 = 0;
    let mut errors = Vec::new();
    let opts = ParseOptions::default();

    for (idx, raw_line) in rules_text.lines().enumerate() {
        let line_no = (idx + 1) as u32;
        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with('!') || trimmed.starts_with("[Adblock") {
            if trimmed.starts_with('!') {
                comment_count += 1;
            }
            continue;
        }

        match parse_filter(trimmed, true, opts) {
            Ok(_) => {
                if trimmed.starts_with("@@") {
                    exception_count += 1;
                } else {
                    rule_count += 1;
                }
            }
            Err(err) => {
                // Dukungan opsi $popup sesuai sintaks ABP/uBlock di UI
                if trimmed.contains("$popup")
                    && parse_filter(&trimmed.replace("$popup", "$document"), true, opts).is_ok()
                {
                    if trimmed.starts_with("@@") {
                        exception_count += 1;
                    } else {
                        rule_count += 1;
                    }
                    continue;
                }
                errors.push(RuleSyntaxError {
                    line: line_no,
                    text: trimmed.to_string(),
                    reason: format!("{err:?}"),
                });
            }
        }
    }

    CustomRulesValidation {
        rule_count,
        exception_count,
        comment_count,
        valid: errors.is_empty(),
        errors,
    }
}

pub fn list_filter_lists(conn: &Connection) -> Result<Vec<FilterListEntry>, OmniBlockError> {
    let mut stmt = conn.prepare(
        "SELECT id, name, description, url, enabled, rule_count, updated_at, is_custom
         FROM filter_lists
         ORDER BY sort_order ASC, name ASC",
    )?;

    let rows = stmt.query_map([], |r| {
        Ok(FilterListEntry {
            id: r.get(0)?,
            name: r.get(1)?,
            description: r.get(2)?,
            url: r.get(3)?,
            enabled: r.get::<_, i64>(4)? != 0,
            rule_count: r.get::<_, i64>(5)?.max(0) as u32,
            updated_at: r.get(6)?,
            is_custom: r.get::<_, i64>(7)? != 0,
        })
    })?;

    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn set_filter_list_enabled(
    conn: &Connection,
    id: &str,
    enabled: bool,
) -> Result<(), OmniBlockError> {
    let changed = conn.execute(
        "UPDATE filter_lists SET enabled = ?1 WHERE id = ?2",
        params![i64::from(enabled), id],
    )?;
    if changed == 0 {
        return Err(OmniBlockError::Validation(format!(
            "Daftar filter '{id}' tidak ditemukan"
        )));
    }
    Ok(())
}

pub fn load_custom_rules(conn: &Connection, profile_id: &str) -> Result<String, OmniBlockError> {
    let res: Result<String, rusqlite::Error> = conn.query_row(
        "SELECT rules_text FROM profile_rules WHERE profile_id = ?1",
        [profile_id],
        |r| r.get(0),
    );
    match res {
        Ok(text) => Ok(text),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(String::new()),
        Err(err) => Err(OmniBlockError::from(err)),
    }
}

pub fn save_custom_rules(
    conn: &Connection,
    profile_id: &str,
    rules_text: &str,
) -> Result<CustomRulesValidation, OmniBlockError> {
    let validation = validate_custom_rules(rules_text);
    conn.execute(
        "INSERT INTO profile_rules (profile_id, rules_text, updated_at)
         VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(profile_id) DO UPDATE SET
            rules_text = excluded.rules_text,
            updated_at = excluded.updated_at",
        params![profile_id, rules_text],
    )?;
    Ok(validation)
}

fn list_allowed_by_protection(
    list_id: &str,
    ad_block: bool,
    anti_tracker: bool,
    malware_block: bool,
    _level: &str,
) -> bool {
    match list_id {
        "easyprivacy" | "ublock-privacy" => anti_tracker,
        "ublock-badware" | "urlhaus-1" => malware_block,
        "plowe-0" => ad_block || anti_tracker,
        // Aturan unbreak & quick-fixes selalu aktif bila ada modul proteksi aktif agar situs & YouTube tidak rusak.
        "ublock-unbreak" | "ublock-quick-fixes" => ad_block || anti_tracker || malware_block,
        _ => ad_block,
    }
}

/// Menyalin daftar filter resmi `uBlock0.chromium` dari bundle aplikasi ke `filter_cache`
/// agar langsung aktif secara offline/awal serta membersihkan cache daftar lawas non-uBO.
pub fn seed_bundled_uassets(
    conn: &Connection,
    resource_dir: Option<&Path>,
    cache_dir: &Path,
) -> Result<(), OmniBlockError> {
    std::fs::create_dir_all(cache_dir)?;

    let marker_path = cache_dir.join(".uassets_v11_seeded");
    let needs_clean_seed = !marker_path.exists();
    if needs_clean_seed {
        for legacy in [
            "adguard-base",
            "hagezi-multi-pro-plus",
            "abpindo",
            "fanboy-annoyance",
            "nocoin",
            "peter-lowe",
            "malware-domains",
            "adguard-tif",
        ] {
            let legacy_file = cache_dir.join(format!("{legacy}.txt"));
            if legacy_file.exists() {
                let _ = std::fs::remove_file(legacy_file);
            }
        }
    }

    let mut uassets_dirs: Vec<std::path::PathBuf> = Vec::new();
    if let Some(rd) = resource_dir {
        uassets_dirs.push(rd.join("resources").join("uassets"));
        uassets_dirs.push(rd.join("uassets"));
    }
    uassets_dirs.push(
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("uassets"),
    );

    let Some(src_dir) = uassets_dirs
        .into_iter()
        .find(|d| d.join("ublock-filters.txt").exists())
    else {
        return Ok(());
    };

    const BUNDLED_LISTS: [(&str, &str, bool); 9] = [
        ("ublock-unbreak", "ublock-unbreak.txt", false),
        ("ublock-quick-fixes", "ublock-quick-fixes.txt", false),
        ("ublock-filters", "ublock-filters.txt", false),
        ("ublock-badware", "ublock-badware.txt", false),
        ("ublock-privacy", "ublock-privacy.txt", false),
        ("easylist", "easylist.txt", false),
        ("easyprivacy", "easyprivacy.txt", false),
        ("plowe-0", "plowe-0.txt", false),
        ("urlhaus-1", "urlhaus-1.txt.gz", true),
    ];

    let now = chrono::Utc::now().to_rfc3339();
    for (id, file_name, is_gz) in BUNDLED_LISTS {
        let dest = cache_dir.join(format!("{id}.txt"));
        if !needs_clean_seed && dest.exists() {
            continue;
        }
        let src = src_dir.join(file_name);
        if !src.exists() {
            continue;
        }
        let content = if is_gz {
            let f = std::fs::File::open(&src)?;
            let mut decoder = flate2::read::GzDecoder::new(f);
            let mut out = String::new();
            decoder.read_to_string(&mut out)?;
            out
        } else {
            std::fs::read_to_string(&src)?
        };
        let count = count_parsed_rules(&content);
        if count > 0 {
            std::fs::write(&dest, content)?;
            conn.execute(
                "UPDATE filter_lists SET rule_count = ?1, updated_at = COALESCE(updated_at, ?2) WHERE id = ?3",
                params![i64::from(count), now, id],
            )?;
        }
    }

    if needs_clean_seed {
        let _ = std::fs::write(&marker_path, b"v11");
    }
    Ok(())
}

const BASELINE_RULES_RAW: &str = include_str!("baseline_rules.txt");

#[derive(Debug, Clone)]
pub struct EngineBuildInputs {
    pub is_active: bool,
    pub ad_block: bool,
    pub anti_tracker: bool,
    pub malware_block: bool,
    pub cached_lists: Vec<(std::path::PathBuf, u32)>,
    pub custom_text: String,
    pub custom_rule_count: u32,
    pub exception_domains: Vec<String>,
}

fn add_list_content_with_hosts_fallback(filter_set: &mut FilterSet, content: &str) {
    let (net_std, cos_std) = parse_filters(content.lines(), true, ParseOptions::default());
    if !net_std.is_empty() || !cos_std.is_empty() {
        filter_set.add_filter_list(content.to_string(), ParseOptions::default());
        return;
    }
    let (net_hosts, _) = parse_filters(
        content.lines(),
        true,
        ParseOptions {
            format: FilterFormat::Hosts,
            ..ParseOptions::default()
        },
    );
    if !net_hosts.is_empty() {
        filter_set.add_filter_list(
            content.to_string(),
            ParseOptions {
                format: FilterFormat::Hosts,
                ..ParseOptions::default()
            },
        );
    }
}

fn select_baseline_rules(ad_block: bool, anti_tracker: bool, malware_block: bool) -> (String, u32) {
    #[derive(Clone, Copy)]
    enum Section {
        None,
        Ads,
        Trackers,
        Malware,
    }
    let mut section = Section::None;
    let mut out = String::new();
    let mut count: u32 = 0;

    for raw in BASELINE_RULES_RAW.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('!') {
            continue;
        }
        match line {
            "[ads]" => {
                section = Section::Ads;
                continue;
            }
            "[trackers]" => {
                section = Section::Trackers;
                continue;
            }
            "[malware]" => {
                section = Section::Malware;
                continue;
            }
            _ => {}
        }
        let include = match section {
            Section::Ads => ad_block,
            Section::Trackers => anti_tracker,
            Section::Malware => malware_block || anti_tracker,
            Section::None => true,
        };
        if include {
            out.push_str(line);
            out.push('\n');
            count = count.saturating_add(1);
        }
    }
    (out, count)
}

/// Mengumpulkan metadata daftar filter & aturan dari SQLite dengan cepat agar lock DB bisa segera dilepas.
pub fn collect_engine_inputs(
    conn: &Connection,
    cache_dir: &Path,
    profile_id: &str,
) -> Result<EngineBuildInputs, OmniBlockError> {
    let prot = load_protection_config(conn).ok();
    let is_active = prot
        .as_ref()
        .map(|p| p.enabled && p.paused_until.is_none())
        .unwrap_or(true);
    if !is_active {
        return Ok(EngineBuildInputs {
            is_active: false,
            ad_block: false,
            anti_tracker: false,
            malware_block: false,
            cached_lists: Vec::new(),
            custom_text: String::new(),
            custom_rule_count: 0,
            exception_domains: Vec::new(),
        });
    }

    let (ad_block, anti_tracker, malware_block, level) = prot
        .as_ref()
        .map(|p| (p.ad_block, p.anti_tracker, p.malware_block, p.level.clone()))
        .unwrap_or_else(|| (true, true, true, "balanced".to_string()));

    let lists = list_filter_lists(conn)?;
    let mut cached_lists = Vec::new();
    for list in lists.into_iter().filter(|l| {
        l.enabled
            && list_allowed_by_protection(&l.id, ad_block, anti_tracker, malware_block, &level)
    }) {
        let cache_path = cache_dir.join(format!("{}.txt", list.id));
        if cache_path.exists() {
            cached_lists.push((cache_path, list.rule_count));
        }
    }

    let custom_text = load_custom_rules(conn, profile_id)?;
    let custom_validation = validate_custom_rules(&custom_text);

    let mut exception_domains = Vec::new();
    if let Ok(exceptions) = list_exceptions(conn, profile_id) {
        for exc in exceptions {
            let enabled_for_mod = match exc.module.as_str() {
                "adBlock" => ad_block,
                "antiTracker" => anti_tracker,
                "malwareBlock" => malware_block,
                _ => true,
            };
            if enabled_for_mod {
                exception_domains.push(exc.domain);
            }
        }
    }

    Ok(EngineBuildInputs {
        is_active: true,
        ad_block,
        anti_tracker,
        malware_block,
        cached_lists,
        custom_text,
        custom_rule_count: custom_validation.rule_count,
        exception_domains,
    })
}

/// Mengompilasi FilterEngine di luar lock SQLite agar query DB & UI tidak tertahan.
pub fn compile_and_swap_engine(inputs: EngineBuildInputs, filter_engine: &FilterEngine) -> u32 {
    if !inputs.is_active {
        filter_engine.swap(Engine::new_with_filter_set(FilterSet::new(false)));
        return 0;
    }

    // Gunakan FilterSet::new(false) agar ratusan ribu raw_line string tidak disimpan ganda di heap RAM.
    let mut filter_set = FilterSet::new(false);
    let mut total_rules: u32 = 0;

    for (cache_path, rule_count) in inputs.cached_lists {
        if let Ok(content) = std::fs::read_to_string(&cache_path) {
            add_list_content_with_hosts_fallback(&mut filter_set, &content);
            total_rules = total_rules.saturating_add(rule_count);
        }
    }

    // Sertakan baseline rules hanya sebagai cadangan offline saat belum ada daftar cache uBlock Origin.
    // Bila daftar resmi uBlock Origin sudah termuat, jangan menimpanya agar aturan $3p / $redirect / unbreak tetap presisi.
    if total_rules == 0 {
        let (baseline_text, baseline_count) =
            select_baseline_rules(inputs.ad_block, inputs.anti_tracker, inputs.malware_block);
        if baseline_count > 0 {
            filter_set.add_filter_list(baseline_text, ParseOptions::default());
            total_rules = total_rules.saturating_add(baseline_count);
        }
    }

    if !inputs.custom_text.trim().is_empty() {
        add_list_content_with_hosts_fallback(&mut filter_set, &inputs.custom_text);
        total_rules = total_rules.saturating_add(inputs.custom_rule_count);
    }

    if !inputs.exception_domains.is_empty() {
        let mut exc_rules = String::new();
        for domain in inputs.exception_domains {
            exc_rules.push_str("@@||");
            exc_rules.push_str(&domain);
            exc_rules.push_str("^\n@@||");
            exc_rules.push_str(&domain);
            exc_rules.push_str("^$document\n");
        }
        filter_set.add_filter_list(exc_rules, ParseOptions::default());
    }

    let new_engine = Engine::new_with_filter_set(filter_set);
    filter_engine.swap(new_engine);
    total_rules
}

/// [OPTIMASI-3] Membangun ulang engine filter dengan menghormati status perlindungan,
/// level, toggle modul (iklan/pelacak/malware), serta daftar pengecualian profil aktif.
pub fn rebuild_engine(
    conn: &Connection,
    cache_dir: &Path,
    profile_id: &str,
    filter_engine: &FilterEngine,
) -> Result<u32, OmniBlockError> {
    let inputs = collect_engine_inputs(conn, cache_dir, profile_id)?;
    Ok(compile_and_swap_engine(inputs, filter_engine))
}

pub async fn download_list_content(
    client: &reqwest::Client,
    url: &str,
    etag: Option<&str>,
    last_modified: Option<&str>,
) -> Result<Option<(String, Option<String>, Option<String>)>, OmniBlockError> {
    let mut req = client.get(url);
    if let Some(tag) = etag {
        req = req.header(reqwest::header::IF_NONE_MATCH, tag);
    }
    if let Some(lm) = last_modified {
        req = req.header(reqwest::header::IF_MODIFIED_SINCE, lm);
    }

    let resp = req
        .send()
        .await
        .map_err(|e| OmniBlockError::System(format!("Gagal mengunduh {url}: {e}")))?;

    if resp.status() == reqwest::StatusCode::NOT_MODIFIED {
        return Ok(None);
    }

    if !resp.status().is_success() {
        return Err(OmniBlockError::System(format!(
            "HTTP {} saat mengunduh {url}",
            resp.status()
        )));
    }

    let new_etag = resp
        .headers()
        .get(reqwest::header::ETAG)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    let new_lm = resp
        .headers()
        .get(reqwest::header::LAST_MODIFIED)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);

    if let Some(len) = resp.content_length() {
        if len > MAX_FILTER_LIST_FILE_BYTES {
            return Err(OmniBlockError::Validation(
                "Ukuran daftar filter melebihi batas 32 MiB".to_string(),
            ));
        }
    }

    // [OPTIMASI-4] Batasi pembacaan respons ke memori maks 32 MiB untuk mencegah OOM.
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| OmniBlockError::System(format!("Gagal membaca isi {url}: {e}")))?;
    if bytes.len() as u64 > MAX_FILTER_LIST_FILE_BYTES {
        return Err(OmniBlockError::Validation(
            "Ukuran daftar filter melebihi batas 32 MiB".to_string(),
        ));
    }
    let body = String::from_utf8_lossy(&bytes).into_owned();

    Ok(Some((body, new_etag, new_lm)))
}

pub fn count_parsed_rules(content: &str) -> u32 {
    let (net_filters, cos_filters) = parse_filters(content.lines(), true, ParseOptions::default());
    let total = net_filters.len() + cos_filters.len();
    if total > 0 {
        return total as u32;
    }
    // Fallback untuk daftar format hosts (127.0.0.1 / 0.0.0.0)
    let (net_hosts, _) = parse_filters(
        content.lines(),
        true,
        ParseOptions {
            format: FilterFormat::Hosts,
            ..ParseOptions::default()
        },
    );
    net_hosts.len() as u32
}

pub fn build_http_client() -> Result<reqwest::Client, OmniBlockError> {
    reqwest::Client::builder()
        .no_proxy()
        .user_agent(concat!("OmniBlock/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| OmniBlockError::System(e.to_string()))
}

pub fn import_list_from_text(
    conn: &Connection,
    cache_dir: &Path,
    name: &str,
    description: &str,
    url: &str,
    content: &str,
) -> Result<FilterListEntry, OmniBlockError> {
    let count = count_parsed_rules(content);
    if count == 0 {
        return Err(OmniBlockError::Validation(
            "Daftar tidak mengandung aturan filter yang valid".to_string(),
        ));
    }

    std::fs::create_dir_all(cache_dir)?;
    let id = format!("custom-{}", chrono::Utc::now().timestamp_millis());
    let cache_path = cache_dir.join(format!("{id}.txt"));
    std::fs::write(&cache_path, content)?;

    let now = chrono::Utc::now().to_rfc3339();
    let next_order: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM filter_lists",
            [],
            |r| r.get(0),
        )
        .unwrap_or(100);

    conn.execute(
        "INSERT INTO filter_lists (id, name, description, url, enabled, rule_count, updated_at, is_custom, sort_order)
         VALUES (?1, ?2, ?3, ?4, 1, ?5, ?6, 1, ?7)",
        params![id, name, description, url, i64::from(count), now, next_order],
    )?;

    Ok(FilterListEntry {
        id,
        name: name.to_string(),
        description: description.to_string(),
        url: url.to_string(),
        enabled: true,
        rule_count: count,
        updated_at: Some(now),
        is_custom: true,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn engine_blocks_ads_and_respects_exceptions() {
        let mut filter_set = FilterSet::new(true);
        filter_set.add_filter_list(
            "||ads.contoh.com^\n||tracker.contoh.net^$third-party\n@@||aman.ads.contoh.com^"
                .to_string(),
            ParseOptions::default(),
        );
        let engine = FilterEngine::new();
        engine.swap(Engine::new_with_filter_set(filter_set));

        let blocked = engine
            .check_url(
                "https://ads.contoh.com/banner.js",
                "https://berita.id/",
                "script",
            )
            .expect("check url");
        assert!(blocked.matched);
        assert!(blocked.exception.is_none());

        let allowed = engine
            .check_url(
                "https://aman.ads.contoh.com/ok.js",
                "https://berita.id/",
                "script",
            )
            .expect("check url");
        assert!(!allowed.matched);
        assert!(allowed.exception.is_some());

        let third_party = engine
            .check_url(
                "https://tracker.contoh.net/pixel.png",
                "https://berita.id/",
                "image",
            )
            .expect("check url");
        assert!(third_party.matched);
    }

    #[test]
    fn custom_rules_validator_counts_rules_exceptions_and_comments() {
        let sample = "! Komentar\n||ads.contoh.com^\n||popup.id^$popup\n@@||situs-saya.id^\n";
        let res = validate_custom_rules(sample);
        assert!(res.valid, "errors: {:?}", res.errors);
        assert_eq!(res.comment_count, 1);
        assert_eq!(res.rule_count, 2);
        assert_eq!(res.exception_count, 1);
        assert!(res.errors.is_empty());
    }

    #[test]
    fn rebuild_engine_applies_exceptions_and_pause_state() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_engine_exc_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let cache_dir = dir.join("cache");
        std::fs::create_dir_all(&cache_dir).expect("create cache dir");
        let conn = crate::db::init_db(&dir.join("test.db")).expect("init db");
        save_custom_rules(&conn, "personal", "||iklan-uji.com^\n").expect("save rules");

        let engine = FilterEngine::new();
        rebuild_engine(&conn, &cache_dir, "personal", &engine).expect("rebuild");
        assert!(
            engine
                .check_url("https://iklan-uji.com/ad.js", "https://web.id/", "script")
                .expect("check")
                .matched
        );

        crate::stats::add_exception(&conn, "personal", "adBlock", "iklan-uji.com")
            .expect("add exception");
        rebuild_engine(&conn, &cache_dir, "personal", &engine).expect("rebuild with exc");
        assert!(
            !engine
                .check_url("https://iklan-uji.com/ad.js", "https://web.id/", "script")
                .expect("check allowed")
                .matched
        );

        let mut prot = load_protection_config(&conn).expect("load prot");
        prot.enabled = false;
        crate::stats::save_protection_config(&conn, &prot).expect("disable prot");
        let count = rebuild_engine(&conn, &cache_dir, "personal", &engine).expect("rebuild paused");
        assert_eq!(count, 0);

        drop(conn);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn baseline_rules_and_hosts_format_work_without_remote_cache() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_baseline_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let cache_dir = dir.join("cache");
        std::fs::create_dir_all(&cache_dir).expect("create cache dir");
        let conn = crate::db::init_db(&dir.join("test.db")).expect("init db");

        let engine = FilterEngine::new();
        let count = rebuild_engine(&conn, &cache_dir, "personal", &engine).expect("rebuild");
        assert!(count > 50, "baseline rules must load when cache empty");
        assert!(
            engine
                .check_url(
                    "https://pagead2.googlesyndication.com/",
                    "https://pagead2.googlesyndication.com/",
                    "document"
                )
                .expect("check ad")
                .matched
        );
        assert!(
            engine
                .check_url(
                    "https://www.google-analytics.com/",
                    "https://www.google-analytics.com/",
                    "document"
                )
                .expect("check tracker")
                .matched
        );
        assert!(
            !engine
                .check_url("https://example.com/", "https://example.com/", "document")
                .expect("check allowed")
                .matched
        );

        drop(conn);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn bundled_uassets_seed_and_support_youtube_unbreak_and_redirect_stubs() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_uassets_seed_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let cache_dir = dir.join("cache");
        let conn = crate::db::init_db(&dir.join("test.db")).expect("init db");
        seed_bundled_uassets(&conn, None, &cache_dir).expect("seed uassets");

        let engine = FilterEngine::new();
        let total =
            rebuild_engine(&conn, &cache_dir, "personal", &engine).expect("rebuild uassets");
        assert!(
            total > 50_000,
            "Expected full uBlock Origin ruleset, got {total}"
        );

        // YouTube honeypot #player-ads must NOT appear in cosmetic CSS due to youtube.com#@##player-ads
        let yt_cosmetics =
            engine.cosmetic_selectors_for_url("https://www.youtube.com/watch?v=woO7QuHnBF8");
        assert!(
            !yt_cosmetics.iter().any(|s| s == "#player-ads"),
            "youtube.com#@##player-ads unbreak exception must remove #player-ads"
        );

        // Redirect lookup must serve uBlock web_accessible_resources stubs
        let (ct_ad, body_ad) =
            redirects::lookup_redirect_resource("doubleclick_instream_ad_status.js")
                .expect("ad_status stub present");
        assert!(ct_ad.contains("javascript"));
        assert!(std::str::from_utf8(body_ad)
            .unwrap_or("")
            .contains("google_ad_status = 1"));
        assert!(redirects::lookup_redirect_resource("googlesyndication_adsbygoogle.js").is_some());

        drop(conn);
        let _ = std::fs::remove_dir_all(dir);
    }
}
