use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;
use std::time::{Duration, Instant};

use parking_lot::{Mutex, RwLock};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::engine::build_http_client;
use crate::error::OmniBlockError;
use crate::updater::sha256_hex;
use crate::validation::MAX_FILTER_LIST_FILE_BYTES;

const ADULT_SEED_RAW: &str = include_str!("adult_seed.txt");
const PIN_HASH_ROUNDS: usize = 10_000;
const PIN_MAX_FAILED_ATTEMPTS: u32 = 5;
const PIN_LOCKOUT_SECS: u64 = 30;
const MAX_CUSTOM_DOMAIN_TEXT_BYTES: usize = 512 * 1024;

/// Daftar domain inti Facebook (tanpa Instagram/WhatsApp agar hanya memblokir FB sesuai permintaan).
pub const FACEBOOK_CORE_DOMAINS: &[&str] = &[
    "facebook.com",
    "fb.com",
    "fb.me",
    "fb.gg",
    "fb.watch",
    "fb.work",
    "fb.co.id",
    "facebook.co.id",
    "facebook.id",
    "facebook.net",
    "fbcdn.net",
    "fbsbx.com",
    "fbpigeon.com",
    "fburl.com",
    "fblitho.com",
    "tfbnw.net",
    "messenger.com",
    "m.me",
    "workplace.com",
    "accountkit.com",
    "facebookcorewwwi.onion",
];

/// Daftar domain inti Twitter / X.
pub const TWITTER_X_CORE_DOMAINS: &[&str] = &[
    "twitter.com",
    "x.com",
    "t.co",
    "twimg.com",
    "twttr.com",
    "twttr.net",
    "tweetdeck.com",
    "periscope.tv",
    "pscp.tv",
    "twitpic.com",
    "vine.co",
    "x.co",
    "twitter.co",
    "twitter.co.id",
    "twitter.jp",
    "twitter.co.uk",
    "twitter.de",
    "twitter.fr",
    "twitteroauth.com",
    "twitterstat.us",
    "twitterinc.com",
    "ads-twitter.com",
    "cms-twdigitalassets.com",
];

/// TLD resmi khusus konten dewasa yang ditetapkan IANA (minim false-positive).
const ADULT_DEDICATED_TLDS: &[&str] = &["porn", "xxx", "adult", "sex"];

/// Token kata dewasa Indonesia & internasional yang sangat tidak ambigu jika muncul sebagai
/// label atau token terpisah oleh tanda hubung (`-`), tanpa memblokir substring kata normal
/// (mis. `essex.ac.uk`, `sussex.edu`, `seksama.id`, `javascript.info`, `arsenal.com`).
const ADULT_UNAMBIGUOUS_TOKENS: &[&str] = &[
    "bokep",
    "bokepindo",
    "bokepbarat",
    "bokepjepang",
    "bokepasia",
    "bokephub",
    "bokepsin",
    "simontok",
    "ngentot",
    "colmek",
    "memek",
    "pepek",
    "kontol",
    "ceritadewasa",
    "ceritasex",
    "komikdewasa",
    "komikhentai",
    "doujindesu",
    "nekopoi",
    "pornhub",
    "xvideos",
    "xhamster",
    "xnxx",
    "redtube",
    "youporn",
    "spankbang",
    "chaturbate",
    "stripchat",
    "bongacams",
    "hentai",
    "onlyfans",
    "brazzers",
    "javsubindo",
    "nontonbokep",
    "videobokep",
    "situsbokep",
    "duniabokep",
    "gudangbokep",
    "pusatbokep",
    "filmdewasa",
    "nontondewasa",
    "pemersatubangsa",
];

/// Daftar domain infrastruktur kritis agar kesalahan daftar komunitas tidak pernah memutus OS,
/// pembaruan browser, mesin pencari utama, atau layanan autentikasi inti.
const COMMUNITY_LIST_SANITY_ALLOW: &[&str] = &[
    "localhost",
    "google.com",
    "google.co.id",
    "googleapis.com",
    "gstatic.com",
    "googleusercontent.com",
    "youtube.com",
    "youtu.be",
    "microsoft.com",
    "microsoftonline.com",
    "windowsupdate.com",
    "live.com",
    "apple.com",
    "icloud.com",
    "mozilla.org",
    "github.com",
    "githubusercontent.com",
    "cloudflare.com",
    "wikipedia.org",
    "openai.com",
    "chatgpt.com",
    "claude.ai",
    "anthropic.com",
];

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ParentalConfigView {
    pub enabled: bool,
    pub block_facebook: bool,
    pub block_twitter_x: bool,
    pub block_adult: bool,
    pub pin_enabled: bool,
    pub custom_block_domains: String,
    pub allow_domains: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ParentalConfigInput {
    pub enabled: bool,
    pub block_facebook: bool,
    pub block_twitter_x: bool,
    pub block_adult: bool,
    pub custom_block_domains: String,
    pub allow_domains: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ParentalListEntry {
    pub id: String,
    pub name: String,
    pub region: String,
    pub description: String,
    pub url: String,
    pub enabled: bool,
    pub domain_count: u32,
    pub updated_at: Option<String>,
    pub is_custom: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ParentalStateSnapshot {
    pub config: ParentalConfigView,
    pub lists: Vec<ParentalListEntry>,
    pub active_adult_domains: u32,
    pub active_social_domains: u32,
    pub seed_count: u32,
    pub blocked_today: u64,
    pub blocked_total: u64,
    pub pin_locked_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ParentalListSyncSummary {
    pub updated_count: u32,
    pub unchanged_count: u32,
    pub failed_count: u32,
    pub total_active_domains: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ParentalUrlCheckResult {
    pub blocked: bool,
    pub category: Option<String>,
    pub reason: Option<String>,
    pub matched_rule: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParentalBlockHit {
    pub category: String,
    pub reason: String,
    pub matched_rule: String,
}

#[derive(Debug, Default)]
struct PinAttemptState {
    failed_attempts: u32,
    locked_until: Option<Instant>,
}

#[derive(Debug, Default)]
struct ParentalCompiledState {
    enabled: bool,
    block_facebook: bool,
    block_twitter_x: bool,
    block_adult: bool,
    allow_domains: HashSet<Box<str>>,
    custom_block_domains: HashSet<Box<str>>,
    adult_seed_domains: HashSet<Box<str>>,
    adult_list_domains: HashSet<Box<str>>,
}

impl ParentalCompiledState {
    fn is_domain_in_set(host: &str, set: &HashSet<Box<str>>) -> Option<String> {
        if set.is_empty() {
            return None;
        }
        if set.contains(host) {
            return Some(host.to_string());
        }
        let mut rest = host;
        while let Some(dot_idx) = rest.find('.') {
            rest = &rest[dot_idx + 1..];
            if rest.contains('.') && set.contains(rest) {
                return Some(rest.to_string());
            }
        }
        None
    }

    fn matches_brand_apex(host: &str, brand: &str) -> bool {
        // Cocokkan pola `<brand>.<tld>` atau `<brand>.<co|com|org|net|id>.<cc>` termasuk subdomainnya
        // agar facebook.co.uk, facebook.de, twitter.co.jp, dll ikut terblokir tanpa false-positive.
        let labels: Vec<&str> = host.split('.').collect();
        if labels.len() < 2 {
            return false;
        }
        // Cek dua label terakhir atau tiga label terakhir untuk multi-part ccTLD
        let len = labels.len();
        if labels[len - 2] == brand {
            return true;
        }
        if len >= 3
            && labels[len - 3] == brand
            && matches!(
                labels[len - 2],
                "co" | "com" | "net" | "org" | "id" | "ac" | "or"
            )
        {
            return true;
        }
        false
    }

    fn is_adult_tld(host: &str) -> Option<&'static str> {
        let tld = host.rsplit('.').next()?;
        ADULT_DEDICATED_TLDS.iter().copied().find(|t| *t == tld)
    }

    fn has_unambiguous_adult_token(host: &str) -> Option<&'static str> {
        for label in host.split('.') {
            for part in label.split('-') {
                let lower = part.trim();
                if lower.is_empty() {
                    continue;
                }
                if let Some(tok) = ADULT_UNAMBIGUOUS_TOKENS
                    .iter()
                    .copied()
                    .find(|t| *t == lower)
                {
                    return Some(tok);
                }
                // Tangkap pola angka di akhir kata tidak ambigu seperti `bokep18`, `bokep69`, `pornhub2`, `simontok18`
                let stripped_digits = lower.trim_end_matches(|c: char| c.is_ascii_digit());
                if stripped_digits.len() >= 5 && stripped_digits.len() < lower.len() {
                    if let Some(tok) = ADULT_UNAMBIGUOUS_TOKENS
                        .iter()
                        .copied()
                        .find(|t| *t == stripped_digits)
                    {
                        return Some(tok);
                    }
                }
            }
        }
        None
    }

    fn check_host(&self, raw_host: &str) -> Option<ParentalBlockHit> {
        if !self.enabled {
            return None;
        }
        let host = normalize_host(raw_host)?;

        // Pengecualian (allowlist) dari orang tua selalu diprioritaskan.
        if Self::is_domain_in_set(&host, &self.allow_domains).is_some() {
            return None;
        }

        // 1. Daftar blokir kustom orang tua (mengoverride sanity allowlist komunitas).
        if let Some(matched) = Self::is_domain_in_set(&host, &self.custom_block_domains) {
            return Some(ParentalBlockHit {
                category: "custom".to_string(),
                reason: "Daftar blokir kustom orang tua".to_string(),
                matched_rule: matched,
            });
        }

        // 2. Facebook ecosystem.
        if self.block_facebook {
            for dom in FACEBOOK_CORE_DOMAINS {
                if host == *dom || host.ends_with(&format!(".{dom}")) {
                    return Some(ParentalBlockHit {
                        category: "facebook".to_string(),
                        reason: "Media sosial Facebook diblokir".to_string(),
                        matched_rule: (*dom).to_string(),
                    });
                }
            }
            if Self::matches_brand_apex(&host, "facebook") {
                return Some(ParentalBlockHit {
                    category: "facebook".to_string(),
                    reason: "Media sosial Facebook diblokir".to_string(),
                    matched_rule: "facebook.*".to_string(),
                });
            }
        }

        // 3. Twitter / X ecosystem.
        if self.block_twitter_x {
            for dom in TWITTER_X_CORE_DOMAINS {
                if host == *dom || host.ends_with(&format!(".{dom}")) {
                    return Some(ParentalBlockHit {
                        category: "twitter_x".to_string(),
                        reason: "Media sosial Twitter / X diblokir".to_string(),
                        matched_rule: (*dom).to_string(),
                    });
                }
            }
            if Self::matches_brand_apex(&host, "twitter") {
                return Some(ParentalBlockHit {
                    category: "twitter_x".to_string(),
                    reason: "Media sosial Twitter / X diblokir".to_string(),
                    matched_rule: "twitter.*".to_string(),
                });
            }
        }

        // 4. Konten dewasa (Indonesia & Internasional).
        if self.block_adult {
            if let Some(matched) = Self::is_domain_in_set(&host, &self.adult_seed_domains) {
                return Some(ParentalBlockHit {
                    category: "adult".to_string(),
                    reason: "Situs dewasa (ID & Internasional) diblokir".to_string(),
                    matched_rule: matched,
                });
            }

            if let Some(tld) = Self::is_adult_tld(&host) {
                return Some(ParentalBlockHit {
                    category: "adult".to_string(),
                    reason: format!("TLD khusus dewasa (.{tld}) diblokir"),
                    matched_rule: format!("*.{tld}"),
                });
            }

            if !is_community_sanity_allowed(&host) {
                if let Some(matched) = Self::is_domain_in_set(&host, &self.adult_list_domains) {
                    return Some(ParentalBlockHit {
                        category: "adult".to_string(),
                        reason: "Situs dewasa dari daftar TrustPositif / Global".to_string(),
                        matched_rule: matched,
                    });
                }

                if let Some(tok) = Self::has_unambiguous_adult_token(&host) {
                    return Some(ParentalBlockHit {
                        category: "adult".to_string(),
                        reason: "Pola domain dewasa Indonesia / Internasional terdeteksi"
                            .to_string(),
                        matched_rule: format!("*{tok}*"),
                    });
                }
            }
        }

        None
    }
}

pub struct ParentalGuard {
    state: RwLock<ParentalCompiledState>,
    pin_attempts: Mutex<PinAttemptState>,
}

impl Default for ParentalGuard {
    fn default() -> Self {
        Self::new()
    }
}

impl ParentalGuard {
    pub fn new() -> Self {
        Self {
            state: RwLock::new(ParentalCompiledState::default()),
            pin_attempts: Mutex::new(PinAttemptState::default()),
        }
    }

    pub fn is_enabled(&self) -> bool {
        self.state.read().enabled
    }

    pub fn check_host(&self, host: &str) -> Option<ParentalBlockHit> {
        self.state.read().check_host(host)
    }

    pub fn check_url(&self, raw_url: &str) -> Option<ParentalBlockHit> {
        let host = extract_host_from_url_or_domain(raw_url)?;
        self.check_host(&host)
    }

    pub fn active_adult_domain_count(&self) -> u32 {
        let st = self.state.read();
        if !st.enabled || !st.block_adult {
            return 0;
        }
        let mut count = st.adult_seed_domains.len() + st.adult_list_domains.len();
        // Hindari penghitungan ganda kasar untuk seed yang mungkin sudah ada di remote list
        for s in &st.adult_seed_domains {
            if st.adult_list_domains.contains(s) {
                count = count.saturating_sub(1);
            }
        }
        count as u32
    }

    pub fn active_social_domain_count(&self) -> u32 {
        let st = self.state.read();
        if !st.enabled {
            return 0;
        }
        let mut n = 0usize;
        if st.block_facebook {
            n += FACEBOOK_CORE_DOMAINS.len();
        }
        if st.block_twitter_x {
            n += TWITTER_X_CORE_DOMAINS.len();
        }
        n as u32
    }

    pub fn pin_locked_seconds(&self) -> u64 {
        let mut guard = self.pin_attempts.lock();
        if let Some(until) = guard.locked_until {
            let now = Instant::now();
            if until > now {
                return until.duration_since(now).as_secs().max(1);
            }
            guard.locked_until = None;
            guard.failed_attempts = 0;
        }
        0
    }

    pub fn verify_pin_rate_limited(
        &self,
        candidate: &str,
        salt: &str,
        expected_hash: &str,
    ) -> Result<bool, OmniBlockError> {
        {
            let mut guard = self.pin_attempts.lock();
            if let Some(until) = guard.locked_until {
                let now = Instant::now();
                if until > now {
                    let wait = until.duration_since(now).as_secs().max(1);
                    return Err(OmniBlockError::Validation(format!(
                        "Terlalu banyak percobaan PIN. Coba lagi dalam {wait} detik."
                    )));
                }
                guard.locked_until = None;
                guard.failed_attempts = 0;
            }
        }

        let computed = hash_pin(candidate.trim(), salt);
        let ok = constant_time_eq(computed.as_bytes(), expected_hash.as_bytes());
        let mut guard = self.pin_attempts.lock();
        if ok {
            guard.failed_attempts = 0;
            guard.locked_until = None;
        } else {
            guard.failed_attempts = guard.failed_attempts.saturating_add(1);
            if guard.failed_attempts >= PIN_MAX_FAILED_ATTEMPTS {
                guard.locked_until = Some(Instant::now() + Duration::from_secs(PIN_LOCKOUT_SECS));
            }
        }
        Ok(ok)
    }

    fn swap(&self, next: ParentalCompiledState) {
        *self.state.write() = next;
    }
}

pub fn seed_domain_count() -> u32 {
    parse_domain_set_from_text(ADULT_SEED_RAW).len() as u32
}

pub fn normalize_host(raw: &str) -> Option<String> {
    let mut s = raw
        .trim()
        .trim_end_matches('.')
        .trim_start_matches("*.")
        .to_ascii_lowercase();
    if s.is_empty() {
        return None;
    }
    if let Some(rest) = s.split(':').next() {
        if !s.starts_with('[') {
            s = rest.to_string();
        }
    }
    if s.len() > 253
        || !s.contains('.')
        || s.starts_with('.')
        || s.ends_with('.')
        || s.contains("..")
        || s.contains(' ')
    {
        return None;
    }
    if !s
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    {
        return None;
    }
    // Abaikan IPv4 murni
    if s.parse::<std::net::Ipv4Addr>().is_ok() {
        return None;
    }
    Some(s)
}

pub fn extract_host_from_url_or_domain(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.contains("://") {
        let parsed = url::Url::parse(trimmed).ok()?;
        let host = parsed.host_str()?;
        return normalize_host(host);
    }
    if let Some((before_slash, _)) = trimmed.split_once('/') {
        return normalize_host(before_slash);
    }
    normalize_host(trimmed)
}

fn is_community_sanity_allowed(host: &str) -> bool {
    COMMUNITY_LIST_SANITY_ALLOW
        .iter()
        .any(|d| host == *d || host.ends_with(&format!(".{d}")))
}

/// Mengekstrak domain bersih dari baris format:
/// 1. Plain domain (`example.com`, `*.example.com`)
/// 2. Hosts (`0.0.0.0 example.com`, `127.0.0.1 example.com`)
/// 3. Adblock Plus / uBlock (`||example.com^`, mengabaikan aturan pengecualian `@@` & selector kosmetik `##`)
/// 4. dnsmasq/BIND/Unbound (`local=/example.com/`, `address=/example.com/0.0.0.0`, `zone "example.com"`)
pub fn extract_domain_from_rule_line(raw_line: &str) -> Option<String> {
    let line = raw_line.trim();
    if line.is_empty()
        || line.starts_with('#')
        || line.starts_with('!')
        || line.starts_with('[')
        || line.starts_with("@@")
        || line.contains("##")
        || line.contains("#@#")
        || line.contains("#?#")
    {
        return None;
    }

    // Format ABP/uBlock `||domain.tld^` (tolak jika punya path spesifik `/path` atau modifier kompleks selain `$doc`/`$all`)
    if let Some(rest) = line.strip_prefix("||") {
        let (core, opts_opt) = match rest.split_once('$') {
            Some((c, o)) => (c, Some(o.to_ascii_lowercase())),
            None => (rest, None),
        };
        if let Some(opts) = opts_opt {
            if !opts.is_empty()
                && !opts.contains("document")
                && !opts.contains("doc")
                && !opts.contains("all")
            {
                return None;
            }
        }
        let dom_part = core.trim_end_matches('^').trim_end_matches('/');
        if dom_part.contains('/') || dom_part.contains('*') {
            return None;
        }
        return normalize_host(dom_part);
    }

    // Format dnsmasq / AdGuard `local=/domain/` atau `address=/domain/0.0.0.0`
    if let Some(rest) = line
        .strip_prefix("address=/")
        .or_else(|| line.strip_prefix("local=/"))
        .or_else(|| line.strip_prefix("server=/"))
    {
        let dom_part = rest.split('/').next()?;
        return normalize_host(dom_part);
    }

    // Format hosts `0.0.0.0 domain.tld` atau `127.0.0.1 domain.tld`
    let first_tok = line.split_whitespace().next()?;
    if matches!(first_tok, "0.0.0.0" | "127.0.0.1" | "::1" | "::") {
        let candidate = line.split_whitespace().nth(1)?;
        let candidate = candidate.split('#').next()?.trim();
        if matches!(
            candidate.to_ascii_lowercase().as_str(),
            "localhost"
                | "localhost.localdomain"
                | "local"
                | "broadcasthost"
                | "ip6-localhost"
                | "ip6-loopback"
                | "ip6-localnet"
                | "ip6-mcastprefix"
                | "ip6-allnodes"
                | "ip6-allrouters"
                | "ip6-allhosts"
                | "0.0.0.0"
        ) {
            return None;
        }
        return normalize_host(candidate);
    }

    // Format plain domain (mungkin diikuti komentar inline `# ...`)
    let no_comment = line.split('#').next()?.trim();
    if no_comment.contains(' ') || no_comment.contains('\t') {
        return None;
    }
    normalize_host(no_comment)
}

pub fn parse_domain_set_from_text(content: &str) -> HashSet<Box<str>> {
    let mut set = HashSet::new();
    for line in content.lines() {
        if let Some(dom) = extract_domain_from_rule_line(line) {
            set.insert(dom.into_boxed_str());
        }
    }
    set
}

pub fn parse_user_domain_list(text: &str) -> HashSet<Box<str>> {
    let mut set = HashSet::new();
    for raw in text.lines() {
        for part in raw.split(',') {
            let trimmed = part.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with('!') {
                continue;
            }
            if let Some(dom) = extract_host_from_url_or_domain(trimmed) {
                set.insert(dom.into_boxed_str());
            } else if let Some(dom) = extract_domain_from_rule_line(trimmed) {
                set.insert(dom.into_boxed_str());
            }
        }
    }
    set
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn generate_pin_salt() -> String {
    use std::collections::hash_map::RandomState;
    use std::hash::{BuildHasher, Hasher};

    let mut entropy = String::with_capacity(128);
    for i in 0..4u32 {
        let state = RandomState::new();
        let mut hasher = state.build_hasher();
        hasher.write_u32(i);
        hasher.write_u32(std::process::id());
        hasher.write_i64(chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0));
        entropy.push_str(&format!("{:016x}", hasher.finish()));
    }
    sha256_hex(entropy.as_bytes())
}

pub fn hash_pin(pin: &str, salt: &str) -> String {
    let mut buf = format!("{salt}:{pin}");
    let mut digest = sha256_hex(buf.as_bytes());
    for _ in 1..PIN_HASH_ROUNDS {
        buf.clear();
        buf.push_str(salt);
        buf.push(':');
        buf.push_str(&digest);
        digest = sha256_hex(buf.as_bytes());
    }
    digest
}

pub fn validate_pin_format(pin: &str) -> Result<String, OmniBlockError> {
    let trimmed = pin.trim();
    if !(4..=8).contains(&trimmed.len()) || !trimmed.bytes().all(|b| b.is_ascii_digit()) {
        return Err(OmniBlockError::Validation(
            "PIN harus berupa 4 hingga 8 digit angka".to_string(),
        ));
    }
    Ok(trimmed.to_string())
}

struct StoredParentalConfig {
    view: ParentalConfigView,
    pin_salt: String,
    pin_hash: String,
}

fn load_stored_config(conn: &Connection) -> Result<StoredParentalConfig, OmniBlockError> {
    conn.query_row(
        "SELECT enabled, block_facebook, block_twitter_x, block_adult,
                pin_enabled, pin_salt, pin_hash,
                custom_block_domains, allow_domains, updated_at
         FROM parental_config WHERE id = 1",
        [],
        |r| {
            Ok(StoredParentalConfig {
                view: ParentalConfigView {
                    enabled: r.get::<_, i64>(0)? != 0,
                    block_facebook: r.get::<_, i64>(1)? != 0,
                    block_twitter_x: r.get::<_, i64>(2)? != 0,
                    block_adult: r.get::<_, i64>(3)? != 0,
                    pin_enabled: r.get::<_, i64>(4)? != 0,
                    custom_block_domains: r.get(7)?,
                    allow_domains: r.get(8)?,
                    updated_at: r.get(9)?,
                },
                pin_salt: r.get(5)?,
                pin_hash: r.get(6)?,
            })
        },
    )
    .map_err(OmniBlockError::from)
}

pub fn load_parental_config(conn: &Connection) -> Result<ParentalConfigView, OmniBlockError> {
    Ok(load_stored_config(conn)?.view)
}

pub fn ensure_pin_authorized(
    conn: &Connection,
    guard: &ParentalGuard,
    supplied_pin: Option<&str>,
) -> Result<(), OmniBlockError> {
    let stored = load_stored_config(conn)?;
    if !stored.view.pin_enabled {
        return Ok(());
    }
    let pin = supplied_pin.unwrap_or("").trim();
    if pin.is_empty() {
        return Err(OmniBlockError::Validation(
            "Masukkan PIN orang tua untuk mengubah pengaturan ini".to_string(),
        ));
    }
    let ok = guard.verify_pin_rate_limited(pin, &stored.pin_salt, &stored.pin_hash)?;
    if !ok {
        return Err(OmniBlockError::Validation(
            "PIN orang tua tidak sesuai".to_string(),
        ));
    }
    Ok(())
}

pub fn verify_parental_pin(
    conn: &Connection,
    guard: &ParentalGuard,
    pin: &str,
) -> Result<bool, OmniBlockError> {
    let stored = load_stored_config(conn)?;
    if !stored.view.pin_enabled {
        return Ok(true);
    }
    guard.verify_pin_rate_limited(pin, &stored.pin_salt, &stored.pin_hash)
}

pub fn save_parental_config(
    conn: &Connection,
    guard: &ParentalGuard,
    input: &ParentalConfigInput,
    supplied_pin: Option<&str>,
) -> Result<ParentalConfigView, OmniBlockError> {
    if input.custom_block_domains.len() > MAX_CUSTOM_DOMAIN_TEXT_BYTES
        || input.allow_domains.len() > MAX_CUSTOM_DOMAIN_TEXT_BYTES
    {
        return Err(OmniBlockError::Validation(
            "Daftar domain kustom terlalu panjang (maks. 512 KB)".to_string(),
        ));
    }
    ensure_pin_authorized(conn, guard, supplied_pin)?;

    conn.execute(
        "UPDATE parental_config
         SET enabled = ?1,
             block_facebook = ?2,
             block_twitter_x = ?3,
             block_adult = ?4,
             custom_block_domains = ?5,
             allow_domains = ?6,
             updated_at = datetime('now')
         WHERE id = 1",
        params![
            i64::from(input.enabled),
            i64::from(input.block_facebook),
            i64::from(input.block_twitter_x),
            i64::from(input.block_adult),
            input.custom_block_domains.trim(),
            input.allow_domains.trim(),
        ],
    )?;
    load_parental_config(conn)
}

pub fn set_parental_pin(
    conn: &Connection,
    guard: &ParentalGuard,
    current_pin: Option<&str>,
    new_pin: &str,
) -> Result<ParentalConfigView, OmniBlockError> {
    ensure_pin_authorized(conn, guard, current_pin)?;
    let clean_pin = validate_pin_format(new_pin)?;
    let salt = generate_pin_salt();
    let hash = hash_pin(&clean_pin, &salt);
    conn.execute(
        "UPDATE parental_config
         SET pin_enabled = 1, pin_salt = ?1, pin_hash = ?2, updated_at = datetime('now')
         WHERE id = 1",
        params![salt, hash],
    )?;
    load_parental_config(conn)
}

pub fn remove_parental_pin(
    conn: &Connection,
    guard: &ParentalGuard,
    current_pin: &str,
) -> Result<ParentalConfigView, OmniBlockError> {
    ensure_pin_authorized(conn, guard, Some(current_pin))?;
    conn.execute(
        "UPDATE parental_config
         SET pin_enabled = 0, pin_salt = '', pin_hash = '', updated_at = datetime('now')
         WHERE id = 1",
        [],
    )?;
    load_parental_config(conn)
}

pub fn list_parental_lists(conn: &Connection) -> Result<Vec<ParentalListEntry>, OmniBlockError> {
    let mut stmt = conn.prepare(
        "SELECT id, name, region, description, url, enabled, domain_count, updated_at, is_custom
         FROM parental_lists
         ORDER BY sort_order ASC, name ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(ParentalListEntry {
            id: r.get(0)?,
            name: r.get(1)?,
            region: r.get(2)?,
            description: r.get(3)?,
            url: r.get(4)?,
            enabled: r.get::<_, i64>(5)? != 0,
            domain_count: r.get::<_, i64>(6)?.max(0) as u32,
            updated_at: r.get(7)?,
            is_custom: r.get::<_, i64>(8)? != 0,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn set_parental_list_enabled(
    conn: &Connection,
    guard: &ParentalGuard,
    id: &str,
    enabled: bool,
    supplied_pin: Option<&str>,
) -> Result<Vec<ParentalListEntry>, OmniBlockError> {
    ensure_pin_authorized(conn, guard, supplied_pin)?;
    let changed = conn.execute(
        "UPDATE parental_lists SET enabled = ?1 WHERE id = ?2",
        params![i64::from(enabled), id],
    )?;
    if changed == 0 {
        return Err(OmniBlockError::Validation(format!(
            "Daftar parental '{id}' tidak ditemukan"
        )));
    }
    list_parental_lists(conn)
}

pub fn import_parental_list_from_text(
    conn: &Connection,
    cache_dir: &Path,
    name: &str,
    region: &str,
    description: &str,
    url: &str,
    content: &str,
) -> Result<ParentalListEntry, OmniBlockError> {
    let clean_name = name.trim();
    if clean_name.is_empty() {
        return Err(OmniBlockError::Validation(
            "Nama daftar tidak boleh kosong".to_string(),
        ));
    }
    let clean_region = if region == "id" { "id" } else { "global" };
    let domains = parse_domain_set_from_text(content);
    if domains.is_empty() {
        return Err(OmniBlockError::Validation(
            "Daftar tidak mengandung domain yang valid".to_string(),
        ));
    }

    std::fs::create_dir_all(cache_dir)?;
    let id = format!("parental-custom-{}", chrono::Utc::now().timestamp_millis());
    let cache_path = cache_dir.join(format!("{id}.txt"));
    let mut normalized = String::with_capacity(domains.len() * 18);
    for d in &domains {
        normalized.push_str(d);
        normalized.push('\n');
    }
    std::fs::write(&cache_path, normalized)?;

    let count = domains.len() as u32;
    let now = chrono::Utc::now().to_rfc3339();
    let next_order: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM parental_lists",
            [],
            |r| r.get(0),
        )
        .unwrap_or(100);

    conn.execute(
        "INSERT INTO parental_lists (id, name, region, description, url, enabled, domain_count, updated_at, is_custom, sort_order)
         VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, 1, ?8)",
        params![
            id,
            clean_name,
            clean_region,
            description.trim(),
            url,
            i64::from(count),
            now,
            next_order
        ],
    )?;

    Ok(ParentalListEntry {
        id,
        name: clean_name.to_string(),
        region: clean_region.to_string(),
        description: description.trim().to_string(),
        url: url.to_string(),
        enabled: true,
        domain_count: count,
        updated_at: Some(now),
        is_custom: true,
    })
}

pub fn delete_custom_parental_list(
    conn: &Connection,
    cache_dir: &Path,
    guard: &ParentalGuard,
    id: &str,
    supplied_pin: Option<&str>,
) -> Result<Vec<ParentalListEntry>, OmniBlockError> {
    ensure_pin_authorized(conn, guard, supplied_pin)?;
    let is_custom: i64 = conn
        .query_row(
            "SELECT is_custom FROM parental_lists WHERE id = ?1",
            [id],
            |r| r.get(0),
        )
        .map_err(|_| OmniBlockError::Validation("Daftar parental tidak ditemukan".to_string()))?;
    if is_custom == 0 {
        return Err(OmniBlockError::Validation(
            "Daftar bawaan tidak dapat dihapus, cukup nonaktifkan".to_string(),
        ));
    }
    conn.execute("DELETE FROM parental_lists WHERE id = ?1", [id])?;
    let path = cache_dir.join(format!("{id}.txt"));
    if path.exists() {
        let _ = std::fs::remove_file(path);
    }
    list_parental_lists(conn)
}

pub fn rebuild_parental_guard(
    conn: &Connection,
    cache_dir: &Path,
    guard: &ParentalGuard,
) -> Result<u32, OmniBlockError> {
    let cfg = load_parental_config(conn)?;
    if !cfg.enabled {
        guard.swap(ParentalCompiledState::default());
        return Ok(0);
    }

    let allow_domains = parse_user_domain_list(&cfg.allow_domains);
    let custom_block_domains = parse_user_domain_list(&cfg.custom_block_domains);
    let adult_seed_domains = if cfg.block_adult {
        parse_domain_set_from_text(ADULT_SEED_RAW)
    } else {
        HashSet::new()
    };

    let mut adult_list_domains = HashSet::new();
    if cfg.block_adult {
        let lists = list_parental_lists(conn)?;
        for list in lists.into_iter().filter(|l| l.enabled) {
            let p = cache_dir.join(format!("{}.txt", list.id));
            if let Ok(content) = std::fs::read_to_string(&p) {
                for line in content.lines() {
                    if let Some(dom) = extract_domain_from_rule_line(line) {
                        adult_list_domains.insert(dom.into_boxed_str());
                    }
                }
            }
        }
    }

    let total = (adult_seed_domains.len()
        + adult_list_domains.len()
        + custom_block_domains.len()
        + if cfg.block_facebook {
            FACEBOOK_CORE_DOMAINS.len()
        } else {
            0
        }
        + if cfg.block_twitter_x {
            TWITTER_X_CORE_DOMAINS.len()
        } else {
            0
        }) as u32;

    guard.swap(ParentalCompiledState {
        enabled: true,
        block_facebook: cfg.block_facebook,
        block_twitter_x: cfg.block_twitter_x,
        block_adult: cfg.block_adult,
        allow_domains,
        custom_block_domains,
        adult_seed_domains,
        adult_list_domains,
    });

    Ok(total)
}

pub fn query_parental_state(
    conn: &Connection,
    guard: &ParentalGuard,
) -> Result<ParentalStateSnapshot, OmniBlockError> {
    let config = load_parental_config(conn)?;
    let lists = list_parental_lists(conn)?;
    let today_local = chrono::Local::now()
        .date_naive()
        .format("%Y-%m-%d")
        .to_string();

    let blocked_today: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0)
             FROM stats_hourly
             WHERE category = 'parental'
               AND substr(datetime(bucket_hour, 'localtime'), 1, 10) = ?1",
            [&today_local],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let blocked_total: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0)
             FROM stats_hourly
             WHERE category = 'parental'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    Ok(ParentalStateSnapshot {
        config,
        lists,
        active_adult_domains: guard.active_adult_domain_count(),
        active_social_domains: guard.active_social_domain_count(),
        seed_count: seed_domain_count(),
        blocked_today: blocked_today.max(0) as u64,
        blocked_total: blocked_total.max(0) as u64,
        pin_locked_seconds: guard.pin_locked_seconds(),
    })
}

/// Mengumpulkan domain yang perlu disinkronkan ke ekstensi browser Chrome/Firefox DNR
/// (Facebook, Twitter/X, custom block, dan seed dewasa agar jauh di bawah batas 1 MiB).
pub fn collect_parental_dnr_domains(conn: &Connection) -> (Vec<String>, Vec<String>) {
    let Ok(cfg) = load_parental_config(conn) else {
        return (Vec::new(), Vec::new());
    };
    if !cfg.enabled {
        return (Vec::new(), Vec::new());
    }

    let allow_set = parse_user_domain_list(&cfg.allow_domains);
    let mut block_set: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    let mut push_dom = |d: &str| {
        if let Some(norm) = normalize_host(d) {
            if !allow_set.contains(norm.as_str()) && seen.insert(norm.clone()) {
                block_set.push(norm);
            }
        }
    };

    for d in parse_user_domain_list(&cfg.custom_block_domains) {
        push_dom(&d);
    }
    if cfg.block_facebook {
        for d in FACEBOOK_CORE_DOMAINS {
            push_dom(d);
        }
    }
    if cfg.block_twitter_x {
        for d in TWITTER_X_CORE_DOMAINS {
            push_dom(d);
        }
    }
    if cfg.block_adult {
        for line in ADULT_SEED_RAW.lines() {
            if let Some(d) = extract_domain_from_rule_line(line) {
                push_dom(&d);
            }
        }
    }

    let allow_vec = allow_set.into_iter().map(|b| b.into_string()).collect();
    (block_set, allow_vec)
}

pub async fn sync_parental_lists(
    db: Arc<Mutex<Connection>>,
    cache_dir: std::path::PathBuf,
    guard: Arc<ParentalGuard>,
    only_missing: bool,
) -> Result<ParentalListSyncSummary, OmniBlockError> {
    let snapshot: Vec<(String, String, Option<String>, Option<String>)> = {
        let conn = db.lock();
        let mut stmt = conn.prepare(
            "SELECT id, url, etag, last_modified, domain_count, is_custom
             FROM parental_lists WHERE enabled = 1",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, Option<String>>(2)?,
                r.get::<_, Option<String>>(3)?,
                r.get::<_, i64>(4)?,
                r.get::<_, i64>(5)?,
            ))
        })?;
        let mut items = Vec::new();
        for row in rows {
            let (id, url, etag, lm, domain_count, is_custom) = row?;
            if only_missing {
                let missing = !cache_dir.join(format!("{id}.txt")).exists();
                if is_custom != 0 || (domain_count > 0 && !missing) {
                    continue;
                }
            }
            items.push((id, url, etag, lm));
        }
        items
    };

    if snapshot.is_empty() {
        let total = {
            let conn = db.lock();
            rebuild_parental_guard(&conn, &cache_dir, &guard)?
        };
        return Ok(ParentalListSyncSummary {
            updated_count: 0,
            unchanged_count: 0,
            failed_count: 0,
            total_active_domains: total,
        });
    }

    std::fs::create_dir_all(&cache_dir)?;
    let client = build_http_client()?;
    let sem = Arc::new(tokio::sync::Semaphore::new(2));
    let mut join_set = tokio::task::JoinSet::new();

    for (id, url, etag, lm) in snapshot {
        let perm_sem = sem.clone();
        let cli = client.clone();
        join_set.spawn(async move {
            let _permit = perm_sem.acquire_owned().await;
            let res =
                crate::engine::download_list_content(&cli, &url, etag.as_deref(), lm.as_deref())
                    .await;
            (id, res)
        });
    }

    let mut updated_count: u32 = 0;
    let mut unchanged_count: u32 = 0;
    let mut failed_count: u32 = 0;

    while let Some(joined) = join_set.join_next().await {
        match joined {
            Ok((id, Ok(Some((body, new_etag, new_lm))))) => {
                if body.len() as u64 > MAX_FILTER_LIST_FILE_BYTES {
                    failed_count += 1;
                    continue;
                }
                let cache_path = cache_dir.join(format!("{id}.txt"));
                let parsed = tokio::task::spawn_blocking(move || {
                    let set = parse_domain_set_from_text(&body);
                    let mut normalized = String::with_capacity(set.len() * 18);
                    for dom in &set {
                        normalized.push_str(dom);
                        normalized.push('\n');
                    }
                    (set.len() as u32, normalized)
                })
                .await
                .unwrap_or((0, String::new()));

                let (count, normalized) = parsed;
                if count > 0 && std::fs::write(&cache_path, normalized).is_ok() {
                    let now = chrono::Utc::now().to_rfc3339();
                    let conn = db.lock();
                    let _ = conn.execute(
                        "UPDATE parental_lists
                         SET domain_count = ?1, etag = ?2, last_modified = ?3, updated_at = ?4
                         WHERE id = ?5",
                        params![i64::from(count), new_etag, new_lm, now, id],
                    );
                    updated_count += 1;
                } else {
                    failed_count += 1;
                }
            }
            Ok((_, Ok(None))) => {
                unchanged_count += 1;
            }
            Ok((id, Err(err))) => {
                tracing::warn!("Gagal memperbarui daftar parental {id}: {err}");
                failed_count += 1;
            }
            Err(err) => {
                tracing::warn!("Tugas unduh daftar parental terhenti: {err}");
                failed_count += 1;
            }
        }
    }

    let total_active_domains = {
        let conn = db.lock();
        rebuild_parental_guard(&conn, &cache_dir, &guard)?
    };

    Ok(ParentalListSyncSummary {
        updated_count,
        unchanged_count,
        failed_count,
        total_active_domains,
    })
}

fn escape_html(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

/// Merender halaman HTML blokir parental mandiri (tanpa aset eksternal, mendukung tema gelap/terang).
pub fn render_parental_block_page(host: &str, hit: &ParentalBlockHit, lang: &str) -> String {
    let safe_host = escape_html(host);
    let is_en = lang == "en";
    let (title, heading, subtitle, rule_label, hint) = if is_en {
        (
            "Site blocked · OmniBlock Parental Control",
            "This site is blocked",
            "Access was stopped by OmniBlock Parental Control on this device.",
            "Matched rule",
            "A parent or device administrator can adjust this restriction in OmniBlock under Parental Control.",
        )
    } else {
        (
            "Situs diblokir · Kontrol Orang Tua OmniBlock",
            "Situs ini diblokir",
            "Akses dihentikan oleh fitur Kontrol Orang Tua OmniBlock di perangkat ini.",
            "Aturan cocok",
            "Orang tua atau administrator perangkat dapat mengatur pembatasan ini melalui menu Kontrol Orang Tua di OmniBlock.",
        )
    };
    let category_label = match (hit.category.as_str(), is_en) {
        ("facebook", true) => "Social media (Facebook)",
        ("facebook", false) => "Media sosial (Facebook)",
        ("twitter_x", true) => "Social media (Twitter / X)",
        ("twitter_x", false) => "Media sosial (Twitter / X)",
        ("adult", true) => "Adult content (Indonesia & Global)",
        ("adult", false) => "Konten dewasa (Indonesia & Internasional)",
        (_, true) => "Parent custom blocklist",
        (_, false) => "Daftar blokir kustom orang tua",
    };
    let safe_rule = escape_html(&hit.matched_rule);
    format!(
        r#"<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title><style>:root{{color-scheme:light dark;--bg:#fafafa;--card:#fff;--border:rgba(20,18,31,.08);--ink:#14121f;--muted:#6b6b78;--accent:#5b3fd9;--accent-soft:#f1eeff}}@media(prefers-color-scheme:dark){{:root{{--bg:#0e1018;--card:#1e2030;--border:rgba(242,242,248,.08);--ink:#f2f2f8;--muted:#9698ae;--accent:#8f79ff;--accent-soft:#2a234e}}}}*{{box-sizing:border-box}}body{{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.5}}.card{{width:min(460px,100%);padding:32px;border-radius:16px;background:var(--card);border:1px solid var(--border)}}.mark{{width:44px;height:44px;border-radius:12px;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;margin-bottom:20px}}h1{{margin:0 0 8px;font-size:22px;font-weight:600;letter-spacing:-0.01em}}p{{margin:0;color:var(--muted);font-size:14px}}.meta{{margin-top:20px;padding:16px;border-radius:12px;background:var(--bg);border:1px solid var(--border);display:grid;gap:8px;font-size:13px}}.row{{display:flex;justify-content:space-between;gap:12px}}.k{{color:var(--muted)}}.v{{font-weight:500;text-align:right;word-break:break-word;font-variant-numeric:tabular-nums}}.hint{{margin-top:20px;font-size:12px;color:var(--muted)}}</style></head><body><main class="card"><div class="mark" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z"/><rect x="9.5" y="11" width="5" height="4" rx="1"/><path d="M10.5 11v-1a1.5 1.5 0 0 1 3 0v1"/></svg></div><h1>{heading}</h1><p>{subtitle}</p><div class="meta"><div class="row"><span class="k">Domain</span><span class="v">{safe_host}</span></div><div class="row"><span class="k">Kategori</span><span class="v">{category_label}</span></div><div class="row"><span class="k">{rule_label}</span><span class="v">{safe_rule}</span></div></div><p class="hint">{hint}</p></main></body></html>"#
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db;

    #[test]
    fn parses_plain_hosts_abp_and_dnsmasq_formats() {
        assert_eq!(
            extract_domain_from_rule_line("example.org").as_deref(),
            Some("example.org")
        );
        assert_eq!(
            extract_domain_from_rule_line("0.0.0.0 badsite.example # comment").as_deref(),
            Some("badsite.example")
        );
        assert_eq!(extract_domain_from_rule_line("127.0.0.1 localhost"), None);
        assert_eq!(
            extract_domain_from_rule_line("||badsite.example^").as_deref(),
            Some("badsite.example")
        );
        assert_eq!(
            extract_domain_from_rule_line("||badsite.example^$document").as_deref(),
            Some("badsite.example")
        );
        assert_eq!(extract_domain_from_rule_line("@@||allowed.example^"), None);
        assert_eq!(
            extract_domain_from_rule_line("address=/blocked.id/0.0.0.0").as_deref(),
            Some("blocked.id")
        );
        assert_eq!(
            extract_domain_from_rule_line("*.wild.example").as_deref(),
            Some("wild.example")
        );
    }

    #[test]
    fn blocks_facebook_twitter_x_and_adult_without_false_positives() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_parental_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let cache = dir.join("parental_cache");
        std::fs::create_dir_all(&cache).expect("cache dir");
        std::fs::write(
            cache.join("trustpositif-id-porn.txt"),
            "konten-uji-id.example\nwww.example.com\n",
        )
        .expect("write list");
        let conn = init_db(&dir.join("test.db")).expect("init db");
        let guard = ParentalGuard::new();

        // Off by default
        rebuild_parental_guard(&conn, &cache, &guard).expect("rebuild off");
        assert!(guard.check_host("facebook.com").is_none());

        // Enable parental blocking
        save_parental_config(
            &conn,
            &guard,
            &ParentalConfigInput {
                enabled: true,
                block_facebook: true,
                block_twitter_x: true,
                block_adult: true,
                custom_block_domains: "situs-custom.id".to_string(),
                allow_domains: "allowed.pornhub.com".to_string(),
            },
            None,
        )
        .expect("enable");
        rebuild_parental_guard(&conn, &cache, &guard).expect("rebuild on");

        // Facebook
        assert_eq!(
            guard.check_host("www.facebook.com").unwrap().category,
            "facebook"
        );
        assert_eq!(
            guard.check_host("static.xx.fbcdn.net").unwrap().category,
            "facebook"
        );
        assert_eq!(
            guard.check_host("id-id.facebook.co.uk").unwrap().category,
            "facebook"
        );
        assert_eq!(
            guard.check_host("messenger.com").unwrap().category,
            "facebook"
        );
        // Should NOT block Instagram or WhatsApp under Facebook toggle
        assert!(guard.check_host("instagram.com").is_none());
        assert!(guard.check_host("web.whatsapp.com").is_none());

        // Twitter / X
        assert_eq!(guard.check_host("x.com").unwrap().category, "twitter_x");
        assert_eq!(
            guard.check_host("mobile.twitter.com").unwrap().category,
            "twitter_x"
        );
        assert_eq!(
            guard.check_host("pbs.twimg.com").unwrap().category,
            "twitter_x"
        );
        assert_eq!(guard.check_host("t.co").unwrap().category, "twitter_x");
        // Must NOT false-positive on domains merely ending with "x.com"
        assert!(guard.check_host("netflix.com").is_none());
        assert!(guard.check_host("dropbox.com").is_none());
        assert!(guard.check_host("roblox.com").is_none());

        // Adult (seed + TrustPositif list + TLD + unambiguous token)
        assert_eq!(guard.check_host("pornhub.com").unwrap().category, "adult");
        assert_eq!(
            guard.check_host("konten-uji-id.example").unwrap().category,
            "adult"
        );
        assert_eq!(guard.check_host("demo.xxx").unwrap().category, "adult");
        assert_eq!(
            guard.check_host("video-bokep18.net").unwrap().category,
            "adult"
        );
        // Allowlist overrides block
        assert!(guard.check_host("allowed.pornhub.com").is_none());
        // Custom blocklist works
        assert_eq!(
            guard.check_host("situs-custom.id").unwrap().category,
            "custom"
        );

        // No Scunthorpe false positives on normal words/domains
        assert!(guard.check_host("essex.ac.uk").is_none());
        assert!(guard.check_host("sussex.edu").is_none());
        assert!(guard.check_host("middlesex.gov.uk").is_none());
        assert!(guard.check_host("javascript.info").is_none());
        assert!(guard.check_host("arsenal.com").is_none());
        assert!(guard.check_host("seksama.id").is_none());
        assert!(guard.check_host("google.co.id").is_none());

        drop(conn);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn pin_hash_verification_and_rate_limit_work() {
        let dir = std::env::temp_dir().join(format!(
            "omniblock_parental_pin_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let conn = init_db(&dir.join("test.db")).expect("init db");
        let guard = ParentalGuard::new();

        set_parental_pin(&conn, &guard, None, "1234").expect("set pin");
        // Reject modification without PIN
        assert!(save_parental_config(
            &conn,
            &guard,
            &ParentalConfigInput {
                enabled: true,
                block_facebook: true,
                block_twitter_x: true,
                block_adult: true,
                custom_block_domains: String::new(),
                allow_domains: String::new(),
            },
            None,
        )
        .is_err());

        // Succeeds with correct PIN
        assert!(save_parental_config(
            &conn,
            &guard,
            &ParentalConfigInput {
                enabled: true,
                block_facebook: true,
                block_twitter_x: true,
                block_adult: true,
                custom_block_domains: String::new(),
                allow_domains: String::new(),
            },
            Some("1234"),
        )
        .is_ok());

        // Wrong attempts trigger rate limit after 5 tries
        for _ in 0..5 {
            assert_eq!(verify_parental_pin(&conn, &guard, "9999").unwrap(), false);
        }
        assert!(guard.pin_locked_seconds() > 0);
        assert!(verify_parental_pin(&conn, &guard, "1234").is_err());

        drop(conn);
        let _ = std::fs::remove_dir_all(dir);
    }
}
