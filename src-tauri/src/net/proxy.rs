use std::collections::HashSet;
use std::convert::Infallible;
use std::error::Error as StdError;
use std::io::Read;
use std::net::{IpAddr, SocketAddr, TcpStream as StdTcpStream};
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering as AtomicOrdering};
use std::sync::{Arc, OnceLock};
use std::task::{Context, Poll};
use std::time::{Duration, Instant};

use bytes::Bytes;
use dashmap::{DashMap, DashSet};
use http_body_util::combinators::BoxBody;
use http_body_util::{BodyExt, Full};
use hyper::body::{Body, Frame, Incoming};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Method, Request, Response, StatusCode};
use hyper_util::rt::{TokioExecutor, TokioIo, TokioTimer};
use hyper_util::server::conn::auto;
use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use tokio::io::copy_bidirectional;
use tokio::net::{lookup_host, TcpListener, TcpStream};
use tokio::sync::{mpsc, watch, Notify};
use tokio_rustls::TlsAcceptor;

const POPUP_SHIELD_JS: &str = include_str!("../../../extension/chromium/popup_shield.js");
const ADGUARD_POPUP_BLOCKER_JS: &str = include_str!("../../../extension/chromium/popup_blocker.js");
const ADBLOCK_BYPASS_JS: &str = include_str!("../../../extension/chromium/adblock_bypass.js");
const YT_ADBLOCK_JS: &str = include_str!("../../../extension/chromium/yt_adblock.js");
const META_ADBLOCK_JS: &str = include_str!("../../../extension/chromium/meta_adblock.js");
const PINTEREST_ADBLOCK_JS: &str = include_str!("../../../extension/chromium/pinterest_adblock.js");
static GUARD_SCRIPT_BUNDLE: OnceLock<Bytes> = OnceLock::new();
static YT_STEALTH_BUNDLE: OnceLock<String> = OnceLock::new();
static META_STEALTH_BUNDLE: OnceLock<String> = OnceLock::new();
static PINTEREST_STEALTH_BUNDLE: OnceLock<String> = OnceLock::new();
static NONCE_COUNTER: AtomicU64 = AtomicU64::new(1);

fn guard_script_bundle() -> Bytes {
    GUARD_SCRIPT_BUNDLE
        .get_or_init(|| {
            let mut combined = Vec::with_capacity(
                POPUP_SHIELD_JS.len()
                    + ADGUARD_POPUP_BLOCKER_JS.len()
                    + ADBLOCK_BYPASS_JS.len()
                    + YT_ADBLOCK_JS.len()
                    + 12,
            );
            combined.extend_from_slice(POPUP_SHIELD_JS.as_bytes());
            combined.push(b'\n');
            combined.extend_from_slice(ADGUARD_POPUP_BLOCKER_JS.as_bytes());
            combined.push(b'\n');
            combined.extend_from_slice(ADBLOCK_BYPASS_JS.as_bytes());
            combined.push(b'\n');
            combined.extend_from_slice(YT_ADBLOCK_JS.as_bytes());
            Bytes::from(combined)
        })
        .clone()
}

fn yt_stealth_inline() -> &'static str {
    YT_STEALTH_BUNDLE
        .get_or_init(|| YT_ADBLOCK_JS.to_string())
        .as_str()
}

fn meta_stealth_inline() -> &'static str {
    META_STEALTH_BUNDLE
        .get_or_init(|| META_ADBLOCK_JS.to_string())
        .as_str()
}

fn pinterest_stealth_inline() -> &'static str {
    PINTEREST_STEALTH_BUNDLE
        .get_or_init(|| PINTEREST_ADBLOCK_JS.to_string())
        .as_str()
}

fn next_csp_nonce() -> String {
    let seq = NONCE_COUNTER.fetch_add(1, AtomicOrdering::Relaxed);
    format!("ob{seq:x}")
}

fn rewrite_csp_with_nonce(csp: &str, nonce: &str) -> String {
    let mut has_script = false;
    let mut has_script_elem = false;
    let mut has_style = false;
    let mut has_style_elem = false;
    let mut default_tokens = String::new();
    let nonce_token = format!("'nonce-{nonce}'");

    // PENTING: Menurut spesifikasi CSP Level 3, `script-src-elem` jatuh ke `script-src` (dan `style-src-elem`
    // jatuh ke `style-src`) bila `*-elem` tidak dideklarasikan. Hanya warisi dari `default-src` jika
    // KEDUA `script-src` & `script-src-elem` (atau `style-src` & `style-src-elem`) sama-sama tidak ada.
    // Menambahkan 'nonce-...' ke direktif yang memakai 'unsafe-inline' tanpa nonce juga akan menonaktifkan
    // 'unsafe-inline', sehingga kita hanya menambahkan nonce bila tidak merusak 'unsafe-inline'.
    let append_tokens = |name: &str, rest: &str, allow_self: bool| -> String {
        let lower_rest = rest.to_ascii_lowercase();
        let has_unsafe_inline = lower_rest.contains("'unsafe-inline'");
        let has_strict_dynamic = lower_rest.contains("'strict-dynamic'");
        let has_existing_nonce_or_hash = lower_rest.contains("'nonce-")
            || lower_rest.contains("'sha256-")
            || lower_rest.contains("'sha384-")
            || lower_rest.contains("'sha512-");
        let is_none_only = rest.trim().eq_ignore_ascii_case("'none'");
        let base = if is_none_only { "" } else { rest };
        let mut updated = if base.is_empty() {
            name.to_string()
        } else {
            format!("{name} {base}")
        };
        if !has_unsafe_inline || has_existing_nonce_or_hash || has_strict_dynamic || is_none_only {
            updated.push(' ');
            updated.push_str(&nonce_token);
        }
        if allow_self && !has_strict_dynamic && !lower_rest.contains("'self'") {
            updated.push_str(" 'self'");
        }
        updated
    };

    let mut out_parts: Vec<String> = Vec::new();
    for raw_dir in csp.split(';') {
        let dir = raw_dir.trim();
        if dir.is_empty() {
            continue;
        }
        let mut split = dir.splitn(2, char::is_whitespace);
        let name = split.next().unwrap_or("").trim().to_ascii_lowercase();
        let rest = split.next().unwrap_or("").trim();
        match name.as_str() {
            "default-src" => {
                default_tokens = rest.to_string();
                out_parts.push(dir.to_string());
            }
            "script-src" => {
                has_script = true;
                out_parts.push(append_tokens(&name, rest, true));
            }
            "script-src-elem" => {
                has_script_elem = true;
                out_parts.push(append_tokens(&name, rest, true));
            }
            "style-src" => {
                has_style = true;
                out_parts.push(append_tokens(&name, rest, false));
            }
            "style-src-elem" => {
                has_style_elem = true;
                out_parts.push(append_tokens(&name, rest, false));
            }
            _ => out_parts.push(dir.to_string()),
        }
    }

    if !default_tokens.is_empty() {
        let inherited = if default_tokens.trim().eq_ignore_ascii_case("'none'") {
            "'self'".to_string()
        } else {
            default_tokens
        };
        if !has_script && !has_script_elem {
            out_parts.push(append_tokens("script-src", &inherited, true));
        }
        if !has_style && !has_style_elem {
            out_parts.push(append_tokens("style-src", &inherited, false));
        }
    }
    out_parts.join("; ")
}

async fn wait_for_shutdown(rx: &mut watch::Receiver<bool>) {
    if *rx.borrow() {
        return;
    }
    while rx.changed().await.is_ok() {
        if *rx.borrow() {
            return;
        }
    }
}

fn maybe_serve_internal_guard(
    req: &Request<Incoming>,
    flags: &parking_lot::RwLock<ProxyRuntimeFlags>,
) -> Option<Response<ProxyBody>> {
    if req.method() == Method::GET && req.uri().path() == "/__omniblock__/adguard-popupblocker.js" {
        let active = flags.read().cosmetic_filter;
        let (body, cache_hdr) = if active {
            (guard_script_bundle(), "private, max-age=3600")
        } else {
            (
                Bytes::from_static(b"/* OmniBlock paused */"),
                "no-store, no-cache, must-revalidate",
            )
        };
        return Some(
            Response::builder()
                .status(StatusCode::OK)
                .header("content-type", "application/javascript; charset=utf-8")
                .header("cache-control", cache_hdr)
                .header("cross-origin-resource-policy", "same-origin")
                .body(full_body(body))
                .unwrap_or_else(|_| empty_response()),
        );
    }
    None
}

fn build_cors_stub_response(
    status: StatusCode,
    content_type: &str,
    origin: Option<&str>,
    body: Bytes,
) -> Response<ProxyBody> {
    let allow_origin = origin
        .map(str::trim)
        .filter(|o| !o.is_empty())
        .unwrap_or("*");
    let mut b = Response::builder()
        .status(status)
        .header("cache-control", "no-store")
        .header("access-control-allow-origin", allow_origin)
        .header("access-control-allow-methods", "GET, POST, OPTIONS")
        .header("access-control-allow-headers", "*")
        .header("timing-allow-origin", "*")
        .header("cross-origin-resource-policy", "cross-origin")
        .header("vary", "Origin");
    if origin.is_some() {
        b = b.header("access-control-allow-credentials", "true");
    }
    if !content_type.is_empty() {
        b = b.header("content-type", content_type);
    }
    b.body(full_body(body)).unwrap_or_else(|_| empty_response())
}

fn build_blocked_script_stub_response(req_path: &str, origin: Option<&str>) -> Response<ProxyBody> {
    let clean_path = req_path.replace("%2e", ".").replace("%2E", ".");
    let path_only = clean_path.split('?').next().unwrap_or(&clean_path);
    let mut hex_flag = String::new();
    if let Some(stem) = path_only
        .rsplit('/')
        .next()
        .and_then(|f| f.strip_suffix(".js"))
    {
        if (6..=16).contains(&stem.len()) && stem.bytes().all(|b| b.is_ascii_hexdigit()) {
            let lower_hex = stem.to_ascii_lowercase();
            hex_flag = format!("try{{window.__ab_{lower_hex}=true;}}catch(_){{}}");
        }
    }
    let body = format!(
        "(function(){{'use strict';if(typeof window!=='undefined'){{if(typeof window.canRunAds==='undefined')try{{window.canRunAds=true;}}catch(_){{}}{hex_flag}}}/* omniblock-compat-stub-padding: ensuring non-tiny payload length and safe execution context for legacy resource checks across strict websites */}})();"
    );
    build_cors_stub_response(
        StatusCode::OK,
        "application/javascript; charset=utf-8",
        origin,
        Bytes::from(body),
    )
}

fn build_blocked_style_stub_response(origin: Option<&str>) -> Response<ProxyBody> {
    build_cors_stub_response(
        StatusCode::OK,
        "text/css; charset=utf-8",
        origin,
        Bytes::from_static(
            b"/* omniblock-compat-css-stub: safe empty stylesheet ensuring link onload verification passes universally across anti-adblock checks */                                                                                                                                      ",
        ),
    )
}

fn build_blocked_image_stub_response(origin: Option<&str>) -> Response<ProxyBody> {
    // GIF89a 1x1 transparan valid (110 byte) dengan Comment Extension agar naturalWidth=1 dan transferSize>0
    static TRANSPARENT_1X1_GIF: &[u8] = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00!\xfe\x40omniblock-compat-transparent-1x1-img-stub-for-antiadblock-checks\x00;";
    build_cors_stub_response(
        StatusCode::OK,
        "image/gif",
        origin,
        Bytes::from_static(TRANSPARENT_1X1_GIF),
    )
}

fn build_blocked_resource_response(
    req_type: &str,
    host: &str,
    req_path: &str,
    origin: Option<&str>,
) -> Response<ProxyBody> {
    let is_cloudflare_sri_beacon = host.eq_ignore_ascii_case("static.cloudflareinsights.com")
        && req_path.contains("beacon.min.js");
    if req_type == "script" && !is_cloudflare_sri_beacon {
        return build_blocked_script_stub_response(req_path, origin);
    }
    if req_type == "stylesheet" {
        return build_blocked_style_stub_response(origin);
    }
    if req_type == "image" {
        return build_blocked_image_stub_response(origin);
    }
    build_cors_stub_response(
        StatusCode::FORBIDDEN,
        "text/plain; charset=utf-8",
        origin,
        Bytes::from_static(b"Blocked by OmniBlock"),
    )
}

/// Kembalikan stub 200 OK resmi `uBlock0.chromium/web_accessible_resources` untuk aturan `$redirect=`
/// serta umpan pengecekan anti-adblock (DoubleClick, AdSense, IMA, GPT) agar situs & YouTube tidak mendeteksi blocker.
fn resolve_uasset_redirect_response(
    net_filter_active: bool,
    method: &Method,
    host: &str,
    req_path: &str,
    source: &str,
    origin: Option<&str>,
    redirect_name: Option<&str>,
) -> Option<Response<ProxyBody>> {
    if !net_filter_active {
        return None;
    }
    let lower_path = req_path
        .replace("%2e", ".")
        .replace("%2E", ".")
        .to_ascii_lowercase();
    let stub = if let Some(name) = redirect_name {
        crate::engine::redirects::resolve_redirect_payload(name)
    } else if host.eq_ignore_ascii_case("static.doubleclick.net")
        && lower_path.starts_with("/instream/ad_status.js")
    {
        crate::engine::redirects::lookup_redirect_resource("doubleclick_instream_ad_status.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if (source.contains("youtube.com") || source.contains("youtu.be"))
        && host.eq_ignore_ascii_case("googleads.g.doubleclick.net")
        && lower_path.starts_with("/pagead/id")
    {
        crate::engine::redirects::lookup_redirect_resource("noop.json")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if host.eq_ignore_ascii_case("pagead2.googlesyndication.com")
        && (lower_path.starts_with("/pagead/js/adsbygoogle.js")
            || lower_path.starts_with("/pagead/show_ads.js"))
    {
        crate::engine::redirects::lookup_redirect_resource("googlesyndication_adsbygoogle.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if host.eq_ignore_ascii_case("adservice.google.com")
        && lower_path.starts_with("/adsid/integrator.js")
    {
        crate::engine::redirects::lookup_redirect_resource("noop.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if host.eq_ignore_ascii_case("www.googleadservices.com")
        && lower_path.starts_with("/pagead/conversion_async.js")
    {
        crate::engine::redirects::lookup_redirect_resource("noop.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if host.to_ascii_lowercase().ends_with("amazon-adsystem.com")
        && lower_path.starts_with("/aax2/apstag.js")
    {
        crate::engine::redirects::lookup_redirect_resource("amazon_apstag.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if host.eq_ignore_ascii_case("www.googletagmanager.com")
        && lower_path.starts_with("/gtag/js")
    {
        crate::engine::redirects::lookup_redirect_resource("googletagmanager_gtm.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if host.eq_ignore_ascii_case("fundingchoicesmessages.google.com")
        || (host.eq_ignore_ascii_case("connect.facebook.net") && lower_path.contains("fbevents.js"))
    {
        crate::engine::redirects::lookup_redirect_resource("noop.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if host.eq_ignore_ascii_case("imasdk.googleapis.com")
        && lower_path.starts_with("/js/sdkloader/ima3.js")
    {
        crate::engine::redirects::lookup_redirect_resource("google-ima.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else if (host.eq_ignore_ascii_case("securepubads.g.doubleclick.net")
        || host.eq_ignore_ascii_case("www.googletagservices.com"))
        && lower_path.starts_with("/tag/js/gpt.js")
    {
        crate::engine::redirects::lookup_redirect_resource("googletagservices_gpt.js")
            .map(|(ct, b)| (ct.to_string(), b.to_vec()))
    } else {
        None
    };

    stub.map(|(ct, body)| {
        if *method == Method::OPTIONS {
            build_cors_stub_response(StatusCode::NO_CONTENT, "", origin, Bytes::new())
        } else {
            build_cors_stub_response(StatusCode::OK, &ct, origin, Bytes::from(body))
        }
    })
}

fn maybe_youtube_silent_block_response(
    host: &str,
    req_path: &str,
    origin: Option<&str>,
) -> Option<Response<ProxyBody>> {
    let lower_host = host.to_ascii_lowercase();
    let is_yt_or_google = is_youtube_host(&lower_host)
        || lower_host.ends_with(".google.com")
        || lower_host.starts_with("www.google.")
        || lower_host.contains(".google.co.");
    if !is_yt_or_google {
        return None;
    }
    if req_path.starts_with("/generate_204")
        || req_path.starts_with("/gen_204")
        || req_path.starts_with("/pcs/activeview")
        || req_path.starts_with("/log")
    {
        return Some(build_cors_stub_response(
            StatusCode::NO_CONTENT,
            "",
            origin,
            Bytes::new(),
        ));
    }
    if req_path.starts_with("/youtubei/v1/log_event")
        || req_path.starts_with("/api/stats/")
        || req_path.starts_with("/pagead/lvz")
        || req_path.starts_with("/ptracking")
    {
        return Some(build_cors_stub_response(
            StatusCode::OK,
            "application/json; charset=utf-8",
            origin,
            Bytes::from_static(b"{}"),
        ));
    }
    None
}

type ProxyBody = BoxBody<Bytes, std::io::Error>;

fn full_body(bytes: impl Into<Bytes>) -> ProxyBody {
    Full::new(bytes.into())
        .map_err(|never: Infallible| match never {})
        .boxed()
}

fn empty_response() -> Response<ProxyBody> {
    Response::new(full_body(Bytes::new()))
}

struct StreamChannelBody {
    rx: mpsc::Receiver<Result<Frame<Bytes>, std::io::Error>>,
}

impl Body for StreamChannelBody {
    type Data = Bytes;
    type Error = std::io::Error;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Self::Data>, Self::Error>>> {
        self.rx.poll_recv(cx)
    }
}

use crate::apps::classify_exe;
use crate::engine::FilterEngine;
use crate::error::OmniBlockError;
use crate::net::ca::{
    is_connectivity_or_local_host, is_protected_auth_host, should_bypass_mitm, CaManager,
};
use crate::net::process_map::{lookup_exe_name_by_pid, lookup_pid_by_local_port};
use crate::net::system_proxy::clear_stale_loopback_proxy;
use crate::parental::{render_parental_block_page, ParentalGuard};

#[derive(Debug, Clone, Default)]
pub struct ProxyRuntimeFlags {
    pub https_filter: bool,
    pub ca_trusted: bool,
    pub cosmetic_filter: bool,
    pub ad_block: bool,
    pub anti_tracker: bool,
    pub malware_block: bool,
    pub anti_fingerprint: bool,
    pub system_mode_enabled: bool,
    pub scope_desktop: bool,
    pub scope_games: bool,
    pub scope_browsers: bool,
    pub scope_system: bool,
    pub disabled_exes: HashSet<String>,
    pub language: String,
}

impl ProxyRuntimeFlags {
    pub fn has_active_filters(&self) -> bool {
        self.ad_block || self.anti_tracker || self.malware_block
    }
}

/// Callback statistik: (category, domain, app_name, exe_lower, blocked, bytes_saved)
pub type StatEventCallback = Arc<dyn Fn(&str, &str, &str, &str, bool, u64) + Send + Sync>;

pub struct ProxyHandle {
    pub port: u16,
    shutdown_tx: watch::Sender<bool>,
}

impl ProxyHandle {
    pub fn stop(&self) {
        let _ = self.shutdown_tx.send(true);
    }
}

impl Drop for ProxyHandle {
    fn drop(&mut self) {
        self.stop();
        let _ = clear_stale_loopback_proxy();
    }
}

#[derive(Debug, Clone)]
struct ClientIdentity {
    app_name: String,
    exe_lower: String,
    should_filter: bool,
}

impl Default for ClientIdentity {
    fn default() -> Self {
        Self {
            app_name: "Sistem".to_string(),
            exe_lower: String::new(),
            should_filter: true,
        }
    }
}

fn resolve_client_identity(
    peer: SocketAddr,
    flags: &parking_lot::RwLock<ProxyRuntimeFlags>,
) -> ClientIdentity {
    let fl = flags.read().clone();
    let Some(pid) = lookup_pid_by_local_port(peer.port()) else {
        return ClientIdentity {
            should_filter: fl.system_mode_enabled && fl.scope_system,
            ..Default::default()
        };
    };

    let Some(exe_name) = lookup_exe_name_by_pid(pid) else {
        return ClientIdentity {
            should_filter: fl.system_mode_enabled && fl.scope_system,
            ..Default::default()
        };
    };

    let exe_lower = exe_name.to_ascii_lowercase();
    let stem = std::path::Path::new(&exe_name)
        .file_stem()
        .and_then(|n| n.to_str())
        .unwrap_or(&exe_name);
    let (friendly, category, _) = classify_exe(&exe_lower, stem);

    if fl.disabled_exes.contains(&exe_lower) {
        return ClientIdentity {
            app_name: friendly,
            exe_lower,
            should_filter: false,
        };
    }

    let scope_allowed = if !fl.system_mode_enabled {
        true
    } else {
        match category.as_str() {
            "Browser" => fl.scope_browsers,
            "Game" => fl.scope_games,
            _ => fl.scope_desktop,
        }
    };

    ClientIdentity {
        app_name: friendly,
        exe_lower,
        should_filter: scope_allowed,
    }
}

/// Memulai proxy HTTP/HTTPS fail-safe pada 127.0.0.1 dengan verifikasi koneksi awal,
/// PAC endpoint `/proxy.pac`, `.no_gzip()`, serta cache bypass MITM otomatis.
fn is_valid_public_hostname(host: &str) -> bool {
    !host.is_empty()
        && host.len() <= 253
        && host.contains('.')
        && host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-' || b == b'_')
}

async fn query_doh_json_endpoint(client: &reqwest::Client, url: &str) -> Option<Vec<IpAddr>> {
    let resp = client
        .get(url)
        .header("accept", "application/dns-json")
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let bytes = resp.bytes().await.ok()?;
    let json: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    let answers = json.get("Answer")?.as_array()?;
    let mut ips = Vec::new();
    for ans in answers {
        if ans.get("type").and_then(|v| v.as_u64()) == Some(1) {
            if let Some(ip_str) = ans.get("data").and_then(|v| v.as_str()) {
                if let Ok(ip) = ip_str.parse::<IpAddr>() {
                    ips.push(ip);
                }
            }
        }
    }
    if ips.is_empty() {
        None
    } else {
        Some(ips)
    }
}

pub(crate) async fn doh_lookup_ipv4_with_client(
    client: &reqwest::Client,
    host: &str,
) -> Option<Vec<IpAddr>> {
    if !is_valid_public_hostname(host) {
        return None;
    }
    let u1 = format!("https://1.1.1.1/dns-query?name={host}&type=A");
    let u2 = format!("https://8.8.8.8/resolve?name={host}&type=A");
    let u3 = format!("https://1.0.0.1/dns-query?name={host}&type=A");

    let mut set = tokio::task::JoinSet::new();
    for url in [u1, u2, u3] {
        let cli = client.clone();
        set.spawn(async move { query_doh_json_endpoint(&cli, &url).await });
    }
    while let Some(res) = set.join_next().await {
        if let Ok(Some(ips)) = res {
            return Some(ips);
        }
    }
    None
}

struct InflightGuard<'a> {
    key: &'a str,
    map: &'a DashMap<String, Arc<Notify>>,
    notify: Arc<Notify>,
}

impl Drop for InflightGuard<'_> {
    fn drop(&mut self) {
        self.map.remove(self.key);
        self.notify.notify_waiters();
    }
}

fn format_error_chain(err: &dyn StdError) -> String {
    let mut parts = vec![err.to_string()];
    let mut cur = err.source();
    let mut depth = 0;
    while let Some(src) = cur {
        let msg = src.to_string();
        if !parts.iter().any(|p| p == &msg) {
            parts.push(msg);
        }
        cur = src.source();
        depth += 1;
        if depth >= 6 {
            break;
        }
    }
    parts.join(": ")
}

fn split_authority_host_port(authority: &str, default_port: u16) -> (String, u16) {
    let trimmed = authority.trim();
    if let Some(rest) = trimmed.strip_prefix('[') {
        if let Some((h, p_str)) = rest.split_once("]:") {
            let port = p_str.parse::<u16>().unwrap_or(default_port);
            return (format!("[{h}]"), port);
        }
        return (trimmed.to_string(), default_port);
    }
    if let Some((h, p_str)) = trimmed.rsplit_once(':') {
        if !h.contains(':') {
            if let Ok(port) = p_str.parse::<u16>() {
                return (h.to_string(), port);
            }
        }
    }
    (trimmed.to_string(), default_port)
}

async fn connect_happy_eyeballs(
    addrs: &[SocketAddr],
    total_timeout: Duration,
) -> Result<TcpStream, std::io::Error> {
    if addrs.is_empty() {
        return Err(std::io::Error::new(
            std::io::ErrorKind::AddrNotAvailable,
            "Tidak ada alamat IP tujuan",
        ));
    }
    if addrs.len() == 1 {
        return match tokio::time::timeout(total_timeout, TcpStream::connect(addrs[0])).await {
            Ok(res) => res,
            Err(_) => Err(std::io::Error::new(
                std::io::ErrorKind::TimedOut,
                format!("TCP connect timeout ke {}", addrs[0]),
            )),
        };
    }

    let deadline = tokio::time::Instant::now() + total_timeout;
    let mut set = tokio::task::JoinSet::new();
    for (idx, addr) in addrs.iter().copied().take(6).enumerate() {
        let stagger = Duration::from_millis((idx as u64) * 110);
        set.spawn(async move {
            if idx > 0 {
                tokio::time::sleep(stagger).await;
            }
            TcpStream::connect(addr).await.map(|stream| (addr, stream))
        });
    }

    let mut last_err: Option<std::io::Error> = None;
    loop {
        let rem = deadline.saturating_duration_since(tokio::time::Instant::now());
        if rem.is_zero() {
            break;
        }
        match tokio::time::timeout(rem, set.join_next()).await {
            Ok(Some(Ok(Ok((_addr, stream))))) => {
                set.abort_all();
                return Ok(stream);
            }
            Ok(Some(Ok(Err(e)))) => {
                last_err = Some(e);
            }
            Ok(Some(Err(_join_err))) => {}
            Ok(None) | Err(_) => break,
        }
    }
    set.abort_all();
    Err(last_err.unwrap_or_else(|| {
        std::io::Error::new(
            std::io::ErrorKind::TimedOut,
            "Semua IP tujuan gagal dihubungi (Happy Eyeballs timeout)",
        )
    }))
}

/// Resolver DNS berbasis HTTPS JSON paralel (Cloudflare 1.1.1.1 / 1.0.0.1 / Google 8.8.8.8)
/// dengan penggabungan fallback OS DNS, koalescing in-flight, cache bounded 300 detik,
/// serta Happy Eyeballs TCP reachability ordering agar IP mati/diblokir ISP tidak menggantung koneksi.
#[derive(Clone)]
struct DohDnsResolver {
    doh_client: reqwest::Client,
    cache: Arc<DashMap<String, (Instant, Vec<SocketAddr>)>>,
    probed_ports: Arc<DashMap<(String, u16), Instant>>,
    inflight: Arc<DashMap<String, Arc<Notify>>>,
}

impl DohDnsResolver {
    fn new() -> Self {
        let doh_client = reqwest::Client::builder()
            .no_proxy()
            .use_rustls_tls()
            .connect_timeout(Duration::from_millis(1500))
            .timeout(Duration::from_millis(2000))
            .pool_max_idle_per_host(8)
            .pool_idle_timeout(Duration::from_secs(60))
            .tcp_nodelay(true)
            .build()
            .unwrap_or_default();
        Self {
            doh_client,
            cache: Arc::new(DashMap::new()),
            probed_ports: Arc::new(DashMap::new()),
            inflight: Arc::new(DashMap::new()),
        }
    }

    fn map_cached(&self, lower: &str, port: u16) -> Option<Vec<SocketAddr>> {
        let entry = self.cache.get(lower)?;
        let (ts, addrs) = entry.value();
        if ts.elapsed() < Duration::from_secs(300) && !addrs.is_empty() {
            Some(
                addrs
                    .iter()
                    .map(|a| SocketAddr::new(a.ip(), port))
                    .collect(),
            )
        } else {
            None
        }
    }

    async fn resolve_host_addrs(
        &self,
        host: &str,
        port: u16,
    ) -> Result<Vec<SocketAddr>, std::io::Error> {
        let clean = host.trim().trim_matches(|c| c == '[' || c == ']');
        if let Ok(ip) = clean.parse::<IpAddr>() {
            return Ok(vec![SocketAddr::new(ip, port)]);
        }

        let lower = clean.to_ascii_lowercase();
        let is_local = lower == "localhost"
            || lower.ends_with(".localhost")
            || lower.ends_with(".local")
            || !lower.contains('.');

        if !is_local {
            if let Some(mapped) = self.map_cached(&lower, port) {
                return Ok(mapped);
            }

            if let Some(existing_notify) = self.inflight.get(&lower).map(|e| e.value().clone()) {
                let _ =
                    tokio::time::timeout(Duration::from_millis(2200), existing_notify.notified())
                        .await;
                if let Some(mapped) = self.map_cached(&lower, port) {
                    return Ok(mapped);
                }
            }

            let notify = Arc::new(Notify::new());
            self.inflight.insert(lower.clone(), notify.clone());
            let _guard = InflightGuard {
                key: &lower,
                map: &self.inflight,
                notify,
            };

            let host_owned = clean.to_string();
            let (doh_res, os_res) = tokio::join!(
                doh_lookup_ipv4_with_client(&self.doh_client, clean),
                tokio::time::timeout(
                    Duration::from_millis(1600),
                    lookup_host((host_owned.as_str(), 0))
                )
            );

            let mut merged: Vec<IpAddr> = Vec::new();
            let mut push_unique_public = |ip: IpAddr| {
                if ip.is_unspecified() || ip.is_loopback() {
                    return;
                }
                if !merged.contains(&ip) {
                    merged.push(ip);
                }
            };

            if let Some(ips) = doh_res {
                for ip in ips {
                    push_unique_public(ip);
                }
            }
            if let Ok(Ok(os_iter)) = os_res {
                let mut os_ips: Vec<IpAddr> = os_iter.map(|a| a.ip()).collect();
                os_ips.sort_by_key(|ip| if ip.is_ipv4() { 0 } else { 1 });
                for ip in os_ips {
                    push_unique_public(ip);
                }
            }

            if !merged.is_empty() {
                let stored: Vec<SocketAddr> =
                    merged.iter().map(|ip| SocketAddr::new(*ip, 0)).collect();
                if self.cache.len() >= 1024 {
                    self.cache
                        .retain(|_, (ts, _)| ts.elapsed() < Duration::from_secs(300));
                    if self.cache.len() >= 1024 {
                        self.cache.clear();
                    }
                }
                self.cache.insert(lower.clone(), (Instant::now(), stored));
                return Ok(merged
                    .into_iter()
                    .map(|ip| SocketAddr::new(ip, port))
                    .collect());
            }
        }

        let mut os_addrs: Vec<SocketAddr> = lookup_host((clean, port)).await?.collect();
        os_addrs.sort_by_key(|a| if a.is_ipv4() { 0 } else { 1 });
        if os_addrs.is_empty() {
            return Err(std::io::Error::new(
                std::io::ErrorKind::NotFound,
                format!("DNS gagal resolve host: {clean}"),
            ));
        }
        Ok(os_addrs)
    }

    /// Pastikan IP tercepat yang merespons TCP pada (host, port) berada di posisi pertama cache.
    /// Mengembalikan `false` hanya jika resolusi DNS berhasil mengembalikan IP publik namun seluruh IP
    /// gagal tersambung dalam batas waktu probe cepat (Happy Eyeballs), atau `true` jika ada IP hidup
    /// / host lokal / uji unit loopback.
    async fn ensure_healthy_ip_order(&self, host: &str, port: u16) -> bool {
        let clean = host.trim().trim_matches(|c| c == '[' || c == ']');
        if clean.is_empty()
            || port == 0
            || clean.parse::<IpAddr>().is_ok()
            || is_connectivity_or_local_host(clean)
            || !clean.contains('.')
        {
            return true;
        }
        let lower = clean.to_ascii_lowercase();
        if let Some(ts) = self.probed_ports.get(&(lower.clone(), port)) {
            if ts.elapsed() < Duration::from_secs(120) {
                return true;
            }
        }

        let Ok(addrs) = self.resolve_host_addrs(clean, port).await else {
            return false;
        };
        if addrs.is_empty() {
            return false;
        }

        let deadline = tokio::time::Instant::now() + Duration::from_millis(2400);
        let mut set = tokio::task::JoinSet::new();
        for (idx, addr) in addrs.iter().copied().take(6).enumerate() {
            set.spawn(async move {
                if idx > 0 {
                    tokio::time::sleep(Duration::from_millis((idx as u64) * 90)).await;
                }
                TcpStream::connect(addr).await.map(|s| {
                    drop(s);
                    addr.ip()
                })
            });
        }

        let mut winning_ip: Option<IpAddr> = None;
        loop {
            let rem = deadline.saturating_duration_since(tokio::time::Instant::now());
            if rem.is_zero() {
                break;
            }
            match tokio::time::timeout(rem, set.join_next()).await {
                Ok(Some(Ok(Ok(ip)))) => {
                    winning_ip = Some(ip);
                    break;
                }
                Ok(Some(Ok(Err(_)))) | Ok(Some(Err(_))) => continue,
                Ok(None) | Err(_) => break,
            }
        }
        set.abort_all();

        let Some(best_ip) = winning_ip else {
            self.probed_ports.remove(&(lower, port));
            return false;
        };

        if let Some(mut entry) = self.cache.get_mut(&lower) {
            let (_, ref mut list) = *entry.value_mut();
            if let Some(pos) = list.iter().position(|a| a.ip() == best_ip) {
                if pos > 0 {
                    let item = list.remove(pos);
                    list.insert(0, item);
                }
            }
        }
        if self.probed_ports.len() >= 1024 {
            self.probed_ports
                .retain(|_, ts| ts.elapsed() < Duration::from_secs(120));
        }
        self.probed_ports.insert((lower, port), Instant::now());
        true
    }

    fn rotate_failed_ip(&self, host: &str, port: u16) {
        let lower = host
            .trim()
            .trim_matches(|c| c == '[' || c == ']')
            .to_ascii_lowercase();
        self.probed_ports.remove(&(lower.clone(), port));
        if let Some(mut entry) = self.cache.get_mut(&lower) {
            let (_, ref mut list) = *entry.value_mut();
            if list.len() > 1 {
                let first = list.remove(0);
                list.push(first);
            }
        }
    }

    async fn resolve_target(&self, target: &str) -> Result<Vec<SocketAddr>, std::io::Error> {
        if let Ok(addr) = target.parse::<SocketAddr>() {
            return Ok(vec![addr]);
        }
        let (host, port) = split_authority_host_port(target, 443);
        self.resolve_host_addrs(&host, port).await
    }
}

impl Resolve for DohDnsResolver {
    fn resolve(&self, name: Name) -> Resolving {
        let resolver = self.clone();
        let host = name.as_str().to_string();
        Box::pin(async move {
            let addrs = resolver.resolve_host_addrs(&host, 0).await?;
            let iter: Addrs = Box::new(addrs.into_iter());
            Ok(iter)
        })
    }
}

pub fn start_proxy(
    filter_engine: Arc<FilterEngine>,
    parental_guard: Arc<ParentalGuard>,
    ca_manager: Arc<CaManager>,
    flags: Arc<parking_lot::RwLock<ProxyRuntimeFlags>>,
    on_stat: StatEventCallback,
) -> Result<ProxyHandle, OmniBlockError> {
    let std_listener = std::net::TcpListener::bind("127.0.0.1:0")?;
    std_listener.set_nonblocking(true)?;
    let port = std_listener.local_addr()?.port();
    let (shutdown_tx, mut shutdown_rx) = watch::channel(false);
    let mitm_bypass_cache: Arc<DashSet<String>> = Arc::new(DashSet::new());
    let bypass_redirected: Arc<DashSet<String>> = Arc::new(DashSet::new());
    let doh_resolver = Arc::new(DohDnsResolver::new());

    tauri::async_runtime::spawn(async move {
        let Ok(listener) = TcpListener::from_std(std_listener) else {
            return;
        };
        // Gunakan native-tls (Windows Schannel) sebagai klien utama, ditambah fallback HTTP/1.1 & Rustls
        // agar situs dengan TLS 1.3 / ALPN / rantai sertifikat / HTTP/2 ketat tetap terbuka secara universal.
        let http_client = reqwest::Client::builder()
            .no_proxy()
            .no_gzip()
            .use_native_tls()
            .dns_resolver(doh_resolver.clone())
            .redirect(reqwest::redirect::Policy::none())
            .tcp_nodelay(true)
            .tcp_keepalive(Duration::from_secs(20))
            .http2_keep_alive_interval(Duration::from_secs(15))
            .http2_keep_alive_timeout(Duration::from_secs(5))
            .pool_max_idle_per_host(16)
            .pool_idle_timeout(Duration::from_secs(15))
            .connect_timeout(Duration::from_secs(4))
            .read_timeout(Duration::from_secs(90))
            .build()
            .unwrap_or_default();
        let retry_client = reqwest::Client::builder()
            .no_proxy()
            .no_gzip()
            .use_native_tls()
            .http1_only()
            .dns_resolver(doh_resolver.clone())
            .redirect(reqwest::redirect::Policy::none())
            .tcp_nodelay(true)
            .pool_max_idle_per_host(0)
            .connect_timeout(Duration::from_secs(4))
            .read_timeout(Duration::from_secs(90))
            .build()
            .unwrap_or_default();
        let rustls_client = reqwest::Client::builder()
            .no_proxy()
            .no_gzip()
            .use_rustls_tls()
            .http1_only()
            .dns_resolver(doh_resolver.clone())
            .redirect(reqwest::redirect::Policy::none())
            .tcp_nodelay(true)
            .pool_max_idle_per_host(0)
            .connect_timeout(Duration::from_secs(4))
            .read_timeout(Duration::from_secs(90))
            .build()
            .unwrap_or_default();

        loop {
            tokio::select! {
                _ = shutdown_rx.changed() => {
                    if *shutdown_rx.borrow() {
                        break;
                    }
                }
                accepted = listener.accept() => {
                    let Ok((stream, peer)) = accepted else { continue };
                    let _ = stream.set_nodelay(true);
                    let eng = filter_engine.clone();
                    let par = parental_guard.clone();
                    let ca = ca_manager.clone();
                    let fl = flags.clone();
                    let cb = on_stat.clone();
                    let cli = http_client.clone();
                    let r_cli = retry_client.clone();
                    let tls_cli = rustls_client.clone();
                    let bypass = mitm_bypass_cache.clone();
                    let redir = bypass_redirected.clone();
                    let doh = doh_resolver.clone();
                    let mut conn_shutdown = shutdown_rx.clone();
                    let tunnel_shutdown = shutdown_rx.clone();
                    tokio::spawn(async move {
                        let client_id = resolve_client_identity(peer, &fl);
                        let io = TokioIo::new(stream);
                        let svc = service_fn(move |req| {
                            handle_proxy_request(
                                req,
                                port,
                                client_id.clone(),
                                eng.clone(),
                                par.clone(),
                                ca.clone(),
                                fl.clone(),
                                cb.clone(),
                                cli.clone(),
                                r_cli.clone(),
                                tls_cli.clone(),
                                bypass.clone(),
                                redir.clone(),
                                doh.clone(),
                                tunnel_shutdown.clone(),
                            )
                        });
                        let conn_fut = http1::Builder::new()
                            .timer(TokioTimer::new())
                            .header_read_timeout(Duration::from_secs(10))
                            .preserve_header_case(true)
                            .title_case_headers(true)
                            .serve_connection(io, svc)
                            .with_upgrades();
                        tokio::select! {
                            _ = wait_for_shutdown(&mut conn_shutdown) => {}
                            _ = conn_fut => {}
                        }
                    });
                }
            }
        }
    });

    // Verifikasi self-check TCP sebelum caller menerapkan WinINet AutoConfigURL
    StdTcpStream::connect_timeout(
        &SocketAddr::from(([127, 0, 0, 1], port)),
        Duration::from_secs(2),
    )
    .map_err(|e| OmniBlockError::System(format!("Proxy lokal gagal merespons self-check: {e}")))?;

    Ok(ProxyHandle { port, shutdown_tx })
}

#[allow(clippy::too_many_arguments)]
async fn handle_proxy_request(
    req: Request<Incoming>,
    proxy_port: u16,
    client_id: ClientIdentity,
    filter_engine: Arc<FilterEngine>,
    parental_guard: Arc<ParentalGuard>,
    ca_manager: Arc<CaManager>,
    flags: Arc<parking_lot::RwLock<ProxyRuntimeFlags>>,
    on_stat: StatEventCallback,
    http_client: reqwest::Client,
    retry_client: reqwest::Client,
    rustls_client: reqwest::Client,
    mitm_bypass_cache: Arc<DashSet<String>>,
    bypass_redirected: Arc<DashSet<String>>,
    doh_resolver: Arc<DohDnsResolver>,
    mut shutdown_rx: watch::Receiver<bool>,
) -> Result<Response<ProxyBody>, Infallible> {
    if req.method() == Method::GET && req.uri().path() == "/proxy.pac" {
        // Tanpa isInNet(host, ...) agar WinINet/Chrome tidak melakukan DNS lookup sinkron di setiap URL.
        // Host inti Google, YouTube & SSO dilewatkan DIRECT agar Chrome memakai DNS ISP (GGC lokal),
        // HTTP/3/QUIC, TLS 1.3, dan DBSC/rotasi cookie asli tanpa gangguan proxy/DoH.
        let pac_body = format!(
            "function FindProxyForURL(url, host) {{\n\
             \tvar h = (host || \"\").toLowerCase();\n\
             \tif (isPlainHostName(h) || h === \"localhost\" || h === \"127.0.0.1\" || h === \"::1\" ||\n\
             \t    /^(127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.)/.test(h) ||\n\
             \t    shExpMatch(h, \"*.localhost\") || shExpMatch(h, \"*.local\") ||\n\
             \t    h === \"youtube.com\" || h === \"www.youtube.com\" || h === \"m.youtube.com\" ||\n\
             \t    h === \"music.youtube.com\" || h === \"studio.youtube.com\" || h === \"tv.youtube.com\" ||\n\
             \t    h === \"kids.youtube.com\" || h === \"accounts.youtube.com\" || h === \"consent.youtube.com\" ||\n\
             \t    shExpMatch(h, \"*.c.youtube.com\") || shExpMatch(h, \"*.googlevideo.com\") ||\n\
             \t    shExpMatch(h, \"*.ytimg.com\") || shExpMatch(h, \"*.ggpht.com\") ||\n\
             \t    h === \"google.com\" || h === \"www.google.com\" || h === \"google.co.id\" || h === \"www.google.co.id\" ||\n\
             \t    h === \"accounts.google.com\" || h === \"myaccount.google.com\" || h === \"ogs.google.com\" ||\n\
             \t    h === \"consent.google.com\" || h === \"passwords.google.com\" || h === \"mail.google.com\" ||\n\
             \t    h === \"drive.google.com\" || h === \"docs.google.com\" || h === \"sheets.google.com\" ||\n\
             \t    h === \"slides.google.com\" || h === \"calendar.google.com\" || h === \"photos.google.com\" ||\n\
             \t    h === \"meet.google.com\" || h === \"chat.google.com\" || h === \"keep.google.com\" ||\n\
             \t    h === \"gemini.google.com\" || h === \"play.google.com\" || h === \"pay.google.com\" ||\n\
             \t    h === \"apis.google.com\" || h === \"mtalk.google.com\" || h === \"aistudio.google.com\" ||\n\
             \t    /^clients\\d+\\.google\\.com$/.test(h) || shExpMatch(h, \"*.clients6.google.com\") ||\n\
             \t    h === \"oauth2.googleapis.com\" || h === \"oauthaccountmanager.googleapis.com\" ||\n\
             \t    h === \"identitytoolkit.googleapis.com\" || h === \"securetoken.googleapis.com\" ||\n\
             \t    h === \"reauth.googleapis.com\" || h === \"jnn-pa.googleapis.com\" ||\n\
             \t    h === \"chromesyncpreview.pa.googleapis.com\" || h === \"clientservices.googleapis.com\" ||\n\
             \t    h === \"www.googleapis.com\" || shExpMatch(h, \"*.gstatic.com\") ||\n\
             \t    shExpMatch(h, \"*.googleusercontent.com\") || h === \"login.live.com\" ||\n\
             \t    shExpMatch(h, \"*.microsoftonline.com\") || h === \"appleid.apple.com\" ||\n\
             \t    h === \"idmsa.apple.com\" || h === \"accounts.firefox.com\" ||\n\
             \t    h === \"challenges.cloudflare.com\" || shExpMatch(h, \"*.challenges.cloudflare.com\") ||\n\
             \t    h === \"hcaptcha.com\" || shExpMatch(h, \"*.hcaptcha.com\") ||\n\
             \t    h === \"arkoselabs.com\" || shExpMatch(h, \"*.arkoselabs.com\") ||\n\
             \t    h === \"funcaptcha.com\" || shExpMatch(h, \"*.funcaptcha.com\") ||\n\
             \t    h === \"claude.ai\" || shExpMatch(h, \"*.claude.ai\") ||\n\
             \t    h === \"claude.com\" || shExpMatch(h, \"*.claude.com\") ||\n\
             \t    h === \"claude.site\" || shExpMatch(h, \"*.claude.site\") ||\n\
             \t    h === \"claudeusercontent.com\" || shExpMatch(h, \"*.claudeusercontent.com\") ||\n\
             \t    h === \"anthropic.com\" || shExpMatch(h, \"*.anthropic.com\")) {{\n\
             \t\treturn \"DIRECT\";\n\
             \t}}\n\
             \treturn \"PROXY 127.0.0.1:{proxy_port}; DIRECT\";\n\
             }}\n"
        );
        return Ok(Response::builder()
            .status(StatusCode::OK)
            .header(
                "content-type",
                "application/x-ns-proxy-autoconfig; charset=utf-8",
            )
            .header("cache-control", "no-store")
            .body(full_body(pac_body))
            .unwrap_or_else(|_| empty_response()));
    }

    if req.method() == Method::GET && req.uri().path() == "/health" {
        return Ok(Response::builder()
            .status(StatusCode::OK)
            .body(full_body(Bytes::from_static(b"OK")))
            .unwrap_or_else(|_| empty_response()));
    }

    if req.method() == Method::CONNECT {
        let target = req
            .uri()
            .authority()
            .map(|a| a.to_string())
            .unwrap_or_default();
        let (host, target_port) = split_authority_host_port(&target, 443);
        let authority = if target_port == 443 {
            host.clone()
        } else {
            format!("{host}:{target_port}")
        };

        if target.is_empty() || host.is_empty() {
            return Ok(Response::builder()
                .status(StatusCode::BAD_REQUEST)
                .body(full_body(Bytes::from_static(b"Bad CONNECT target")))
                .unwrap_or_else(|_| empty_response()));
        }

        let is_parental_exempt =
            is_connectivity_or_local_host(&host) || is_protected_auth_host(&host);
        if !is_parental_exempt {
            if let Some(hit) = parental_guard.check_host(&host) {
                on_stat(
                    "parental",
                    &host,
                    &client_id.app_name,
                    &client_id.exe_lower,
                    true,
                    18_432,
                );
                return Ok(Response::builder()
                    .status(StatusCode::FORBIDDEN)
                    .header("content-type", "text/plain; charset=utf-8")
                    .header("cache-control", "no-store")
                    .body(full_body(Bytes::from(format!(
                        "Blocked by OmniBlock Parental Control ({})",
                        hit.reason
                    ))))
                    .unwrap_or_else(|_| empty_response()));
            }
        }

        let net_filter_active = flags.read().has_active_filters();
        let is_safe_host = is_connectivity_or_local_host(&host)
            || is_protected_auth_host(&host)
            || is_challenge_host(&host)
            || is_claude_platform_host(&host);
        let (https_enabled, ca_trusted) = {
            let fl = flags.read();
            (fl.https_filter, fl.ca_trusted)
        };
        let is_yt_probe_host = host.eq_ignore_ascii_case("static.doubleclick.net")
            || host.eq_ignore_ascii_case("googleads.g.doubleclick.net")
            || ((https_enabled && ca_trusted)
                && (host.eq_ignore_ascii_case("pagead2.googlesyndication.com")
                    || host.eq_ignore_ascii_case("imasdk.googleapis.com")
                    || host.eq_ignore_ascii_case("securepubads.g.doubleclick.net")
                    || host.eq_ignore_ascii_case("www.googletagservices.com")
                    || host.eq_ignore_ascii_case("adservice.google.com")
                    || host.eq_ignore_ascii_case("www.googleadservices.com")
                    || host.eq_ignore_ascii_case("c.amazon-adsystem.com")
                    || host.eq_ignore_ascii_case("s.amazon-adsystem.com")
                    || host.eq_ignore_ascii_case("fundingchoicesmessages.google.com")
                    || host.eq_ignore_ascii_case("connect.facebook.net")
                    || host.eq_ignore_ascii_case("www.googletagmanager.com")
                    || host.eq_ignore_ascii_case("www.google-analytics.com")));
        if net_filter_active
            && client_id.should_filter
            && !is_safe_host
            && !is_yt_probe_host
            && (!(https_enabled && ca_trusted) || classify_block_category(&host) == "malware")
        {
            let url = format!("https://{host}/");
            // Hanya blokir penuh tunnel CONNECT jika domain diblokir di semua tipe dasar (document + stylesheet + image)
            // agar CDN atau situs normal yang punya aturan $script-only tidak kehilangan CSS/gambarnya.
            let full_domain_block = filter_engine
                .check_url(&url, &url, "document")
                .map(|r| r.matched)
                .unwrap_or(false)
                && filter_engine
                    .check_url(&url, &url, "stylesheet")
                    .map(|r| r.matched)
                    .unwrap_or(false)
                && filter_engine
                    .check_url(&url, &url, "image")
                    .map(|r| r.matched)
                    .unwrap_or(false);
            if full_domain_block {
                let category = classify_block_category(&host);
                on_stat(
                    category,
                    &host,
                    &client_id.app_name,
                    &client_id.exe_lower,
                    true,
                    18_432,
                );
                return Ok(Response::builder()
                    .status(StatusCode::FORBIDDEN)
                    .body(full_body(Bytes::from_static(b"Blocked by OmniBlock")))
                    .unwrap_or_else(|_| empty_response()));
            }
        }
        let is_bare_ip = host
            .trim_matches(|c| c == '[' || c == ']')
            .parse::<IpAddr>()
            .is_ok();
        let use_mitm = client_id.should_filter
            && https_enabled
            && ca_trusted
            && !is_safe_host
            && !is_bare_ip
            && !should_bypass_mitm(&host)
            && !mitm_bypass_cache.contains(&host);

        if use_mitm {
            if let Ok(cfg) = ca_manager.server_config_for_host(&host) {
                let host_for_task = host.clone();
                let auth_for_task = authority.clone();
                let target_for_task = target.clone();
                tokio::spawn(async move {
                    if let Ok(upgraded) = hyper::upgrade::on(req).await {
                        let acceptor = TlsAcceptor::from(cfg);
                        match acceptor.accept(TokioIo::new(upgraded)).await {
                            Ok(tls_stream) => {
                                let io = TokioIo::new(tls_stream);
                                let eng = filter_engine.clone();
                                let par = parental_guard.clone();
                                let fl = flags.clone();
                                let cb = on_stat.clone();
                                let cli = http_client.clone();
                                let r_cli = retry_client.clone();
                                let tls_cli = rustls_client.clone();
                                let h = host_for_task.clone();
                                let auth = auth_for_task.clone();
                                let cid = client_id.clone();
                                let bypass_for_mitm = mitm_bypass_cache.clone();
                                let redir_for_mitm = bypass_redirected.clone();
                                let doh_for_mitm = doh_resolver.clone();
                                let conn_close_notify = Arc::new(Notify::new());
                                let close_for_handler = conn_close_notify.clone();
                                let mitm_builder = auto::Builder::new(TokioExecutor::new());
                                let mitm_fut = mitm_builder.serve_connection(
                                    io,
                                    service_fn(move |inner_req| {
                                        handle_mitm_http(
                                            inner_req,
                                            h.clone(),
                                            auth.clone(),
                                            cid.clone(),
                                            eng.clone(),
                                            par.clone(),
                                            fl.clone(),
                                            cb.clone(),
                                            cli.clone(),
                                            r_cli.clone(),
                                            tls_cli.clone(),
                                            doh_for_mitm.clone(),
                                            bypass_for_mitm.clone(),
                                            redir_for_mitm.clone(),
                                            close_for_handler.clone(),
                                        )
                                    }),
                                );
                                tokio::pin!(mitm_fut);
                                tokio::select! {
                                    _ = wait_for_shutdown(&mut shutdown_rx) => {
                                        mitm_fut.as_mut().graceful_shutdown();
                                        let _ = tokio::time::timeout(Duration::from_millis(300), &mut mitm_fut).await;
                                    }
                                    _ = conn_close_notify.notified() => {
                                        mitm_fut.as_mut().graceful_shutdown();
                                        let _ = tokio::time::timeout(Duration::from_millis(800), &mut mitm_fut).await;
                                    }
                                    _ = &mut mitm_fut => {}
                                }
                            }
                            Err(_) => {
                                // Self-healing: jika aplikasi memakai cert pinning / handshake gagal,
                                // lewati MITM otomatis pada koneksi berikutnya.
                                mitm_bypass_cache.insert(host_for_task);
                                let _ = target_for_task;
                            }
                        }
                    }
                });
                return Ok(empty_response());
            }
        }

        // Jalur tunnel TCP murni: gunakan DoH + OS DNS dengan Happy Eyeballs paralel
        // agar jika 1 IP CDN/ISP mati/diblokir, IP lain langsung terhubung dalam milidetik.
        let connect_res = match doh_resolver.resolve_target(&target).await {
            Ok(addrs) => connect_happy_eyeballs(&addrs, Duration::from_secs(9)).await,
            Err(_) => {
                match tokio::time::timeout(Duration::from_secs(9), TcpStream::connect(&target))
                    .await
                {
                    Ok(res) => res,
                    Err(_) => Err(std::io::Error::new(
                        std::io::ErrorKind::TimedOut,
                        "TCP tunnel timeout",
                    )),
                }
            }
        };
        let Ok(mut server) = connect_res else {
            return Ok(Response::builder()
                .status(StatusCode::BAD_GATEWAY)
                .body(full_body(Bytes::from_static(b"Upstream connect failed")))
                .unwrap_or_else(|_| empty_response()));
        };
        let _ = server.set_nodelay(true);

        tokio::spawn(async move {
            if let Ok(upgraded) = hyper::upgrade::on(req).await {
                let mut client_io = TokioIo::new(upgraded);
                tokio::select! {
                    _ = wait_for_shutdown(&mut shutdown_rx) => {}
                    _ = copy_bidirectional(&mut client_io, &mut server) => {}
                }
                on_stat(
                    "allowed",
                    &host,
                    &client_id.app_name,
                    &client_id.exe_lower,
                    false,
                    0,
                );
            }
        });

        return Ok(empty_response());
    }

    if let Some(resp) = maybe_serve_internal_guard(&req, &flags) {
        return Ok(resp);
    }

    let uri_str = req.uri().to_string();
    let host = req.uri().host().unwrap_or("unknown").to_string();
    let is_safe_host = is_connectivity_or_local_host(&host)
        || is_protected_auth_host(&host)
        || is_challenge_host(&host)
        || is_claude_platform_host(&host)
        || req.uri().path().starts_with("/cdn-cgi/")
        || is_google_or_yt_session_path(&host, req.uri().path());
    let req_type = infer_request_type(req.headers(), req.uri().path());
    let source = resolve_filter_source(req_type, req.headers(), &uri_str).to_string();

    let is_parental_exempt = is_connectivity_or_local_host(&host) || is_protected_auth_host(&host);
    if !is_parental_exempt {
        if let Some(hit) = parental_guard.check_host(&host) {
            on_stat(
                "parental",
                &host,
                &client_id.app_name,
                &client_id.exe_lower,
                true,
                16_384,
            );
            if req_type == "document" {
                let lang = flags.read().language.clone();
                let html = render_parental_block_page(&host, &hit, &lang);
                return Ok(Response::builder()
                    .status(StatusCode::FORBIDDEN)
                    .header("content-type", "text/html; charset=utf-8")
                    .header("cache-control", "no-store")
                    .body(full_body(Bytes::from(html)))
                    .unwrap_or_else(|_| empty_response()));
            }
            return Ok(Response::builder()
                .status(StatusCode::FORBIDDEN)
                .header("content-type", "text/plain; charset=utf-8")
                .header("cache-control", "no-store")
                .body(full_body(Bytes::from(format!(
                    "Blocked by OmniBlock Parental Control ({})",
                    hit.reason
                ))))
                .unwrap_or_else(|_| empty_response()));
        }
    }

    let origin_hdr = req
        .headers()
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    let net_filter_active = flags.read().has_active_filters();
    let check_res = if net_filter_active && client_id.should_filter && !is_safe_host {
        filter_engine.check_url(&uri_str, &source, req_type).ok()
    } else {
        None
    };
    if let Some(stub_resp) = resolve_uasset_redirect_response(
        net_filter_active && client_id.should_filter,
        req.method(),
        &host,
        req.uri().path(),
        &source,
        origin_hdr.as_deref(),
        check_res.as_ref().and_then(|c| c.redirect.as_deref()),
    ) {
        return Ok(stub_resp);
    }
    if let Some(check) = check_res {
        if check.matched {
            let category = classify_block_category(&host);
            on_stat(
                category,
                &host,
                &client_id.app_name,
                &client_id.exe_lower,
                true,
                16_384,
            );
            if let Some(silent) =
                maybe_youtube_silent_block_response(&host, req.uri().path(), origin_hdr.as_deref())
            {
                return Ok(silent);
            }
            return Ok(build_blocked_resource_response(
                req_type,
                &host,
                req.uri().path(),
                origin_hdr.as_deref(),
            ));
        }
    }

    let resp = forward_http(
        req,
        &uri_str,
        &host,
        &filter_engine,
        &flags,
        &http_client,
        &retry_client,
        &rustls_client,
        Some(&doh_resolver),
        Some(&mitm_bypass_cache),
        Some(&bypass_redirected),
        None,
    )
    .await;
    on_stat(
        "allowed",
        &host,
        &client_id.app_name,
        &client_id.exe_lower,
        false,
        0,
    );
    Ok(resp)
}

#[allow(clippy::too_many_arguments)]
async fn handle_mitm_http(
    req: Request<Incoming>,
    host: String,
    authority: String,
    client_id: ClientIdentity,
    filter_engine: Arc<FilterEngine>,
    parental_guard: Arc<ParentalGuard>,
    flags: Arc<parking_lot::RwLock<ProxyRuntimeFlags>>,
    on_stat: StatEventCallback,
    http_client: reqwest::Client,
    retry_client: reqwest::Client,
    rustls_client: reqwest::Client,
    doh_resolver: Arc<DohDnsResolver>,
    mitm_bypass_cache: Arc<DashSet<String>>,
    bypass_redirected: Arc<DashSet<String>>,
    conn_close: Arc<Notify>,
) -> Result<Response<ProxyBody>, Infallible> {
    if let Some(resp) = maybe_serve_internal_guard(&req, &flags) {
        return Ok(resp);
    }

    // Jika request melakukan Upgrade (WebSocket / SSE streaming khusus), lewati MITM untuk host ini
    // agar koneksi ulang langsung menuju tunnel TCP murni tanpa error.
    let is_ws_upgrade = req
        .headers()
        .get("upgrade")
        .and_then(|v| v.to_str().ok())
        .is_some_and(|u| u.eq_ignore_ascii_case("websocket"));
    if is_ws_upgrade {
        mitm_bypass_cache.insert(host.clone());
        conn_close.notify_one();
        return Ok(Response::builder()
            .status(StatusCode::SERVICE_UNAVAILABLE)
            .header("connection", "close")
            .header("cache-control", "no-store")
            .body(full_body(Bytes::from_static(
                b"Bypassing MITM for WebSocket",
            )))
            .unwrap_or_else(|_| empty_response()));
    }

    let path_and_query = req
        .uri()
        .path_and_query()
        .map(|p| p.as_str())
        .unwrap_or("/");
    let full_url = format!("https://{authority}{path_and_query}");

    // Jika host sudah masuk daftar bypass MITM (misal dari tab lain yang lebih dulu gagal),
    // tutup koneksi HTTP/2/HTTP/1.1 MITM ini lewat graceful_shutdown + redirect agar browser segera
    // membuka CONNECT tunnel murni tanpa terjebak "Upstream error".
    if mitm_bypass_cache.contains(&host) {
        conn_close.notify_one();
        let is_doc_get = req.method() == Method::GET
            && match req
                .headers()
                .get("sec-fetch-dest")
                .and_then(|v| v.to_str().ok())
            {
                Some("document") | Some("iframe") | Some("frame") => true,
                Some(_) => false,
                None => req
                    .headers()
                    .get("accept")
                    .and_then(|v| v.to_str().ok())
                    .map_or(true, |a| a.contains("text/html") || a.contains("*/*")),
            };
        if is_doc_get {
            return Ok(Response::builder()
                .status(StatusCode::TEMPORARY_REDIRECT)
                .header("location", &full_url)
                .header("connection", "close")
                .header("cache-control", "no-store")
                .body(empty_response().into_body())
                .unwrap_or_else(|_| empty_response()));
        }
        return Ok(Response::builder()
            .status(StatusCode::SERVICE_UNAVAILABLE)
            .header("connection", "close")
            .header("cache-control", "no-store")
            .body(full_body(Bytes::from_static(
                b"Switching connection to direct tunnel",
            )))
            .unwrap_or_else(|_| empty_response()));
    }
    let req_type = infer_request_type(req.headers(), req.uri().path());
    let source = resolve_filter_source(req_type, req.headers(), &full_url).to_string();

    let is_parental_exempt = is_connectivity_or_local_host(&host) || is_protected_auth_host(&host);
    if !is_parental_exempt {
        if let Some(hit) = parental_guard.check_host(&host) {
            on_stat(
                "parental",
                &host,
                &client_id.app_name,
                &client_id.exe_lower,
                true,
                24_576,
            );
            if req_type == "document" {
                let lang = flags.read().language.clone();
                let html = render_parental_block_page(&host, &hit, &lang);
                return Ok(Response::builder()
                    .status(StatusCode::FORBIDDEN)
                    .header("content-type", "text/html; charset=utf-8")
                    .header("cache-control", "no-store")
                    .body(full_body(Bytes::from(html)))
                    .unwrap_or_else(|_| empty_response()));
            }
            return Ok(Response::builder()
                .status(StatusCode::FORBIDDEN)
                .header("content-type", "text/plain; charset=utf-8")
                .header("cache-control", "no-store")
                .body(full_body(Bytes::from(format!(
                    "Blocked by OmniBlock Parental Control ({})",
                    hit.reason
                ))))
                .unwrap_or_else(|_| empty_response()));
        }
    }

    let origin_hdr = req
        .headers()
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    let net_filter_active = flags.read().has_active_filters();
    let is_safe_mitm_req = is_connectivity_or_local_host(&host)
        || is_protected_auth_host(&host)
        || is_challenge_host(&host)
        || is_claude_platform_host(&host)
        || req.uri().path().starts_with("/cdn-cgi/")
        || is_google_or_yt_session_path(&host, req.uri().path());
    let check_res = if net_filter_active && client_id.should_filter && !is_safe_mitm_req {
        filter_engine.check_url(&full_url, &source, req_type).ok()
    } else {
        None
    };
    if let Some(stub_resp) = resolve_uasset_redirect_response(
        net_filter_active && client_id.should_filter,
        req.method(),
        &host,
        req.uri().path(),
        &source,
        origin_hdr.as_deref(),
        check_res.as_ref().and_then(|c| c.redirect.as_deref()),
    ) {
        return Ok(stub_resp);
    }

    if let Some(check) = check_res {
        if check.matched {
            let category = classify_block_category(&host);
            on_stat(
                category,
                &host,
                &client_id.app_name,
                &client_id.exe_lower,
                true,
                24_576,
            );
            if let Some(silent) =
                maybe_youtube_silent_block_response(&host, req.uri().path(), origin_hdr.as_deref())
            {
                return Ok(silent);
            }
            return Ok(build_blocked_resource_response(
                req_type,
                &host,
                req.uri().path(),
                origin_hdr.as_deref(),
            ));
        }
    }

    let resp = forward_http(
        req,
        &full_url,
        &host,
        &filter_engine,
        &flags,
        &http_client,
        &retry_client,
        &rustls_client,
        Some(&doh_resolver),
        Some(&mitm_bypass_cache),
        Some(&bypass_redirected),
        Some(&conn_close),
    )
    .await;
    on_stat(
        "allowed",
        &host,
        &client_id.app_name,
        &client_id.exe_lower,
        false,
        0,
    );
    Ok(resp)
}

fn is_google_search_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    lower == "google.com"
        || lower.starts_with("www.google.")
        || lower.starts_with("google.co.")
        || lower.ends_with(".google.co.id")
}

fn is_youtube_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    lower == "youtube.com" || lower.ends_with(".youtube.com")
}

fn is_facebook_social_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "facebook.com"
            | "www.facebook.com"
            | "web.facebook.com"
            | "m.facebook.com"
            | "mobile.facebook.com"
            | "touch.facebook.com"
            | "mbasic.facebook.com"
    )
}

fn is_challenge_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "challenges.cloudflare.com"
            | "hcaptcha.com"
            | "arkoselabs.com"
            | "funcaptcha.com"
            | "recaptcha.net"
            | "www.recaptcha.net"
    ) || lower.ends_with(".challenges.cloudflare.com")
        || lower.ends_with(".hcaptcha.com")
        || lower.ends_with(".arkoselabs.com")
        || lower.ends_with(".funcaptcha.com")
}

fn is_claude_platform_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "claude.ai" | "claude.com" | "claude.site" | "claudeusercontent.com" | "anthropic.com"
    ) || lower.ends_with(".claude.ai")
        || lower.ends_with(".claude.com")
        || lower.ends_with(".claude.site")
        || lower.ends_with(".claudeusercontent.com")
        || lower.ends_with(".anthropic.com")
}

fn is_instagram_social_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "instagram.com" | "www.instagram.com" | "m.instagram.com"
    )
}

fn is_pinterest_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    if [
        "ads.",
        "business.",
        "developers.",
        "analytics.",
        "help.",
        "policy.",
        "about.",
    ]
    .iter()
    .any(|p| lower.starts_with(p))
    {
        return false;
    }
    lower.starts_with("pinterest.") || lower.contains(".pinterest.")
}

fn is_google_ecosystem_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    is_youtube_host(&lower)
        || is_google_search_host(&lower)
        || lower == "youtu.be"
        || lower.ends_with(".google.com")
        || lower.contains(".google.co.")
        || lower == "googleapis.com"
        || lower.ends_with(".googleapis.com")
        || lower == "gstatic.com"
        || lower.ends_with(".gstatic.com")
        || lower == "googleusercontent.com"
        || lower.ends_with(".googleusercontent.com")
}

fn is_google_or_yt_session_path(host: &str, req_path: &str) -> bool {
    if !is_google_ecosystem_host(host) {
        return false;
    }
    let lower = req_path.to_ascii_lowercase();
    [
        "/setsid",
        "/checkcookie",
        "/checkconnection",
        "/rotatecookies",
        "/servicelogin",
        "/accountchooser",
        "/signin",
        "/logout",
        "/signout",
        "/o/oauth2",
        "/accounts/",
        "/s/v/",
        "/api/stats/watchtime",
        "/youtubei/v1/att/",
        "/youtubei/v1/account/",
        "/youtubei/v1/visitor_id",
        "/youtubei/v1/config",
        "/youtubei/v1/guide",
        "/youtubei/v1/notification/",
        "/youtubei/v1/heartbeat",
        "/youtubei/v1/player",
        "/youtubei/v1/next",
        "/youtubei/v1/browse",
        "/youtubei/v1/search",
        "/youtubei/v1/get_watch",
        "/youtubei/v1/updated_metadata",
        "/youtubei/v1/like/",
        "/youtubei/v1/subscription/",
        "/youtubei/v1/comment/",
        "/youtubei/v1/history/",
    ]
    .iter()
    .any(|prefix| lower.starts_with(prefix))
}

fn is_youtube_ad_json_path(host: &str, url: &str) -> bool {
    is_youtube_host(host)
        && (url.contains("/youtubei/v1/player")
            || url.contains("/youtubei/v1/get_watch")
            || url.contains("/youtubei/v1/next"))
}

fn is_shopping_panel_entry(val: &serde_json::Value) -> bool {
    val.get("engagementPanelSectionListRenderer")
        .and_then(|r| {
            r.get("panelIdentifier")
                .or_else(|| r.get("targetId"))
                .and_then(|v| v.as_str())
        })
        .is_some_and(|s| s.contains("shopping_panel"))
}

fn prune_youtube_ad_json(val: &mut serde_json::Value, depth: u8) {
    if depth > 14 {
        return;
    }
    match val {
        serde_json::Value::Array(arr) => {
            arr.retain(|item| {
                !(is_shopping_panel_entry(item)
                    || item.get("adSlotRenderer").is_some()
                    || item.get("displayAdRenderer").is_some()
                    || item.get("promotedSparklesWebRenderer").is_some()
                    || item.get("promotedVideoRenderer").is_some()
                    || item.get("merchShelfRenderer").is_some()
                    || item.get("shoppingTimelyShelfRenderer").is_some())
            });
            for item in arr.iter_mut() {
                prune_youtube_ad_json(item, depth + 1);
            }
        }
        serde_json::Value::Object(map) => {
            for key in [
                "adPlacements",
                "playerAds",
                "adSlots",
                "adBreakHeartbeatParams",
                "productsInVideoOverlayRenderer",
                "merchShelfRenderer",
            ] {
                map.remove(key);
            }
            for (k, v) in map.iter_mut() {
                if depth < 6
                    || matches!(
                        k.as_str(),
                        "contents"
                            | "engagementPanels"
                            | "panels"
                            | "items"
                            | "overlays"
                            | "playerResponse"
                            | "response"
                            | "onResponseReceivedActions"
                    )
                {
                    prune_youtube_ad_json(v, depth + 1);
                }
            }
        }
        _ => {}
    }
}

#[allow(clippy::too_many_arguments)]
async fn forward_http(
    req: Request<Incoming>,
    full_url: &str,
    host: &str,
    filter_engine: &FilterEngine,
    flags: &Arc<parking_lot::RwLock<ProxyRuntimeFlags>>,
    http_client: &reqwest::Client,
    retry_client: &reqwest::Client,
    rustls_client: &reqwest::Client,
    doh_resolver: Option<&DohDnsResolver>,
    mitm_bypass_cache: Option<&DashSet<String>>,
    bypass_redirected: Option<&DashSet<String>>,
    conn_close: Option<&Arc<Notify>>,
) -> Response<ProxyBody> {
    let method = reqwest::Method::from_bytes(req.method().as_str().as_bytes())
        .unwrap_or(reqwest::Method::GET);
    let is_idempotent = matches!(
        method,
        reqwest::Method::GET | reqwest::Method::HEAD | reqwest::Method::OPTIONS
    );
    let (cosmetic, ad_block, anti_fp) = {
        let fl = flags.read();
        (fl.cosmetic_filter, fl.ad_block, fl.anti_fingerprint)
    };
    let sec_dest = req
        .headers()
        .get("sec-fetch-dest")
        .and_then(|v| v.to_str().ok())
        .map(str::to_ascii_lowercase);
    let is_document_req = match sec_dest.as_deref() {
        Some("document") | Some("iframe") | Some("frame") => true,
        Some(_) => false,
        None => req
            .headers()
            .get("accept")
            .and_then(|v| v.to_str().ok())
            .map_or(true, |a| a.contains("text/html") || a.contains("*/*")),
    };
    let req_path = req.uri().path();
    let is_iframe_dest = matches!(sec_dest.as_deref(), Some("iframe") | Some("frame"));
    let skip_html_mutation = is_protected_auth_host(host)
        || is_challenge_host(host)
        || is_claude_platform_host(host)
        || req_path.starts_with("/cdn-cgi/")
        || is_google_or_yt_session_path(host, req_path)
        || (is_iframe_dest && is_google_ecosystem_host(host));
    let wants_html_cosmetic =
        cosmetic && req.method() == Method::GET && is_document_req && !skip_html_mutation;
    let wants_yt_json_prune = ad_block && is_youtube_ad_json_path(host, full_url);

    let mut forward_headers: Vec<(String, String)> = Vec::new();
    let mut cookies: Vec<String> = Vec::new();
    for (name, val) in req.headers() {
        let lower = name.as_str().to_ascii_lowercase();
        if matches!(
            lower.as_str(),
            "host"
                | "content-length"
                | "proxy-connection"
                | "connection"
                | "keep-alive"
                | "proxy-authenticate"
                | "proxy-authorization"
                | "te"
                | "trailers"
                | "upgrade"
                | "http2-settings"
                | "expect"
        ) {
            continue;
        }
        if (wants_html_cosmetic || wants_yt_json_prune)
            && (lower == "accept-encoding"
                || lower == "if-none-match"
                || lower == "if-modified-since")
        {
            continue;
        }
        if anti_fp
            && (lower == "x-client-data" || lower == "dnt")
            && !is_google_ecosystem_host(host)
        {
            continue;
        }
        if let Ok(v) = val.to_str() {
            if lower == "cookie" {
                cookies.push(v.to_string());
            } else {
                forward_headers.push((name.as_str().to_string(), v.to_string()));
            }
        }
    }
    if !cookies.is_empty() {
        forward_headers.push(("cookie".to_string(), cookies.join("; ")));
    }
    if wants_html_cosmetic || wants_yt_json_prune {
        // Izinkan gzip atau plain agar injeksi kosmetik & pembersihan iklan JSON YouTube selalu berjalan (non-br/zstd).
        forward_headers.push(("accept-encoding".to_string(), "gzip, identity".to_string()));
    }

    let has_req_content_length = req.headers().contains_key("content-length");
    let body_bytes = if is_idempotent {
        Bytes::new()
    } else {
        req.into_body()
            .collect()
            .await
            .map(|c| c.to_bytes())
            .unwrap_or_default()
    };

    let target_port: u16 = full_url
        .parse::<reqwest::Url>()
        .ok()
        .and_then(|u| u.port_or_known_default())
        .unwrap_or(if full_url.starts_with("https://") {
            443
        } else {
            80
        });

    let tcp_probe_ok = if let Some(resolver) = doh_resolver {
        resolver.ensure_healthy_ip_order(host, target_port).await
    } else {
        true
    };

    let build_req = |cli: &reqwest::Client| {
        let mut b = cli.request(method.clone(), full_url);
        for (k, v) in &forward_headers {
            b = b.header(k.as_str(), v.as_str());
        }
        if !body_bytes.is_empty()
            || has_req_content_length
            || matches!(
                method,
                reqwest::Method::POST | reqwest::Method::PUT | reqwest::Method::PATCH
            )
        {
            b = b
                .header("content-length", body_bytes.len().to_string())
                .body(body_bytes.clone());
        }
        b
    };

    let send_res = if !tcp_probe_ok {
        // Seluruh IP tujuan gagal dihubungi dalam probe cepat Happy Eyeballs:
        // hindari menunggu retry berlapis dan segera lepaskan ke handler bypass/error.
        Err("Semua IP tujuan gagal tersambung (TCP timeout / diblokir jaringan)".to_string())
    } else {
        match build_req(http_client).send().await {
            Ok(resp) => Ok(resp),
            Err(first_err) if is_idempotent || first_err.is_connect() => {
                if first_err.is_connect() {
                    if let Some(resolver) = doh_resolver {
                        resolver.rotate_failed_ip(host, target_port);
                    }
                }
                match build_req(retry_client).send().await {
                    Ok(resp) => Ok(resp),
                    Err(second_err) if full_url.starts_with("https://") => {
                        if second_err.is_connect() {
                            if let Some(resolver) = doh_resolver {
                                resolver.rotate_failed_ip(host, target_port);
                            }
                        }
                        build_req(rustls_client)
                            .send()
                            .await
                            .map_err(|e| format_error_chain(&e))
                    }
                    Err(second_err) => Err(format_error_chain(&second_err)),
                }
            }
            Err(err) => Err(format_error_chain(&err)),
        }
    };

    match send_res {
        Ok(mut upstream) => {
            let status =
                StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
            if status == StatusCode::REQUEST_HEADER_FIELDS_TOO_LARGE && !host.is_empty() {
                if let Some(cache) = mitm_bypass_cache {
                    cache.insert(host.to_string());
                }
            }
            let content_type = upstream
                .headers()
                .get("content-type")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_ascii_lowercase())
                .unwrap_or_default();
            let is_html = content_type.contains("text/html");
            let is_json = content_type.contains("application/json");
            let content_encoding = upstream
                .headers()
                .get("content-encoding")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.trim().to_ascii_lowercase())
                .unwrap_or_default();
            let is_gzip = content_encoding == "gzip";
            let can_decode_encoding =
                content_encoding.is_empty() || content_encoding == "identity" || is_gzip;
            let content_len = upstream.content_length();
            let has_challenge_or_sandbox = upstream.headers().contains_key("cf-mitigated")
                || upstream
                    .headers()
                    .get_all("content-security-policy")
                    .iter()
                    .filter_map(|v| v.to_str().ok())
                    .any(|v| v.to_ascii_lowercase().contains("sandbox"));
            let should_inject_cosmetic = is_html
                && cosmetic
                && !skip_html_mutation
                && status == StatusCode::OK
                && !has_challenge_or_sandbox
                && is_document_req
                && can_decode_encoding
                && content_len.map(|n| n <= 6_291_456).unwrap_or(true);
            let should_prune_yt_json = wants_yt_json_prune
                && is_json
                && can_decode_encoding
                && content_len.map(|n| n <= 6_291_456).unwrap_or(true);
            let mutates_body = should_inject_cosmetic || should_prune_yt_json;

            let upstream_headers = upstream.headers().clone();
            let build_response_headers = |mutate: bool, nonce: Option<&str>| {
                let mut builder = Response::builder().status(status);
                for (name, val) in &upstream_headers {
                    let lower = name.as_str().to_ascii_lowercase();
                    if matches!(
                        lower.as_str(),
                        "transfer-encoding"
                            | "connection"
                            | "keep-alive"
                            | "proxy-connection"
                            | "alt-svc"
                    ) {
                        continue;
                    }
                    if status == StatusCode::REQUEST_HEADER_FIELDS_TOO_LARGE {
                        builder = builder.header(name.as_str(), val.as_bytes());
                        continue;
                    }
                    if mutate
                        && matches!(
                            lower.as_str(),
                            "content-length"
                                | "cache-control"
                                | "etag"
                                | "last-modified"
                                | "expires"
                                | "pragma"
                        )
                    {
                        continue;
                    }
                    if mutate && is_gzip && lower == "content-encoding" {
                        continue;
                    }
                    if let (Some(n), Ok(csp_val)) = (nonce, val.to_str()) {
                        if lower == "content-security-policy"
                            || lower == "content-security-policy-report-only"
                        {
                            let rewritten = rewrite_csp_with_nonce(csp_val, n);
                            builder = builder.header(name.as_str(), rewritten);
                            continue;
                        }
                    }
                    builder = builder.header(name.as_str(), val.as_bytes());
                }
                if status == StatusCode::REQUEST_HEADER_FIELDS_TOO_LARGE {
                    builder = builder.header("connection", "close");
                }
                if mutate {
                    builder = builder
                        .header("cache-control", "no-store, no-cache, must-revalidate")
                        .header("pragma", "no-cache");
                }
                builder
            };

            if mutates_body {
                match upstream.bytes().await {
                    Ok(bytes) => {
                        let decoded_bytes = if is_gzip {
                            let mut gz = flate2::read::GzDecoder::new(&bytes[..]);
                            let mut plain = Vec::new();
                            if gz.read_to_end(&mut plain).is_ok() {
                                plain
                            } else {
                                return build_response_headers(false, None)
                                    .body(full_body(bytes))
                                    .unwrap_or_else(|_| empty_response());
                            }
                        } else {
                            bytes.to_vec()
                        };
                        if should_prune_yt_json {
                            if let Ok(mut json_val) =
                                serde_json::from_slice::<serde_json::Value>(&decoded_bytes)
                            {
                                prune_youtube_ad_json(&mut json_val, 0);
                                if let Ok(serialized) = serde_json::to_vec(&json_val) {
                                    return build_response_headers(true, None)
                                        .body(full_body(serialized))
                                        .unwrap_or_else(|_| empty_response());
                                }
                            }
                            return build_response_headers(false, None)
                                .body(full_body(bytes))
                                .unwrap_or_else(|_| empty_response());
                        }
                        match String::from_utf8(decoded_bytes) {
                            Ok(html) => {
                                // PENTING: Jangan ubah CSP, cache-control, atau injeksi skrip apa pun
                                // bila HTML memuat Cloudflare Turnstile / challenge platform!
                                if is_challenge_or_interstitial_html(&html) {
                                    return build_response_headers(false, None)
                                        .body(full_body(bytes))
                                        .unwrap_or_else(|_| empty_response());
                                }
                                let csp_nonce = next_csp_nonce();
                                let injected = inject_cosmetic_style(
                                    &html,
                                    full_url,
                                    host,
                                    filter_engine,
                                    &csp_nonce,
                                );
                                return build_response_headers(true, Some(&csp_nonce))
                                    .body(full_body(injected))
                                    .unwrap_or_else(|_| empty_response());
                            }
                            Err(_) => {
                                return build_response_headers(false, None)
                                    .body(full_body(bytes))
                                    .unwrap_or_else(|_| empty_response());
                            }
                        }
                    }
                    Err(_) => {
                        return Response::builder()
                            .status(StatusCode::BAD_GATEWAY)
                            .body(full_body(Bytes::from_static(b"Upstream read error")))
                            .unwrap_or_else(|_| empty_response());
                    }
                }
            }

            let out = build_response_headers(false, None);

            // Zero-copy chunked streaming untuk CSS, JS, gambar, font, video & download
            let (tx, rx) = mpsc::channel::<Result<Frame<Bytes>, std::io::Error>>(16);
            tokio::spawn(async move {
                loop {
                    match upstream.chunk().await {
                        Ok(Some(chunk)) => {
                            if tx.send(Ok(Frame::data(chunk))).await.is_err() {
                                break;
                            }
                        }
                        Ok(None) => break,
                        Err(e) => {
                            let _ = tx.send(Err(std::io::Error::other(e.to_string()))).await;
                            break;
                        }
                    }
                }
            });
            let stream_body: ProxyBody = BodyExt::boxed(StreamChannelBody { rx });
            out.body(stream_body).unwrap_or_else(|_| empty_response())
        }
        Err(err_msg) => {
            if !host.starts_with("ipv6.") && !is_connectivity_or_local_host(host) {
                tracing::warn!(host = %host, url = %full_url, error = %err_msg, "Upstream HTTP request failed");
            }
            if !host.is_empty() {
                if let Some(cache) = mitm_bypass_cache {
                    cache.insert(host.to_string());
                }
            }
            // Self-healing otomatis pada koneksi MITM (termasuk HTTP/2):
            // 1. Panggil graceful_shutdown (mengirim GOAWAY HTTP/2 / menutup keep-alive) agar browser tidak
            //    menggunakan ulang socket MITM yang sama saat mengikuti redirect atau refresh.
            // 2. Untuk dokumen HTML GET, kembalikan 307 ke URL yang sama agar browser langsung membuka
            //    CONNECT tunnel TCP murni (TLS/HTTP3/QUIC bawaan browser).
            if let Some(notify) = conn_close {
                notify.notify_one();
                if method == reqwest::Method::GET && is_document_req {
                    return Response::builder()
                        .status(StatusCode::TEMPORARY_REDIRECT)
                        .header("location", full_url)
                        .header("connection", "close")
                        .header("cache-control", "no-store")
                        .body(empty_response().into_body())
                        .unwrap_or_else(|_| empty_response());
                }
                return Response::builder()
                    .status(StatusCode::SERVICE_UNAVAILABLE)
                    .header("connection", "close")
                    .header("cache-control", "no-store")
                    .body(full_body(Bytes::from(format!(
                        "Upstream error ({host}): {err_msg}"
                    ))))
                    .unwrap_or_else(|_| empty_response());
            }
            if method == reqwest::Method::GET
                && is_document_req
                && bypass_redirected
                    .map(|set| {
                        if set.len() > 512 {
                            set.clear();
                        }
                        set.insert(full_url.to_string())
                    })
                    .unwrap_or(false)
            {
                return Response::builder()
                    .status(StatusCode::TEMPORARY_REDIRECT)
                    .header("location", full_url)
                    .header("connection", "close")
                    .header("cache-control", "no-store")
                    .body(empty_response().into_body())
                    .unwrap_or_else(|_| empty_response());
            }
            Response::builder()
                .status(StatusCode::BAD_GATEWAY)
                .header("connection", "close")
                .body(full_body(Bytes::from(format!(
                    "Upstream error ({host}): {err_msg}"
                ))))
                .unwrap_or_else(|_| empty_response())
        }
    }
}

fn classify_block_category(host: &str) -> &'static str {
    let h = host.to_ascii_lowercase();
    if [
        "coinhive",
        "coin-hive",
        "authedmine",
        "crypto-loot",
        "cryptoloot",
        "jsecoin",
        "minero",
        "webmine",
        "ppoi.org",
        "minr.pw",
        "malware",
        "phish",
    ]
    .iter()
    .any(|k| h.contains(k))
    {
        return "malware";
    }
    if [
        "analytics",
        "tracker",
        "telemetry",
        "metrics",
        "pixel",
        "googletagmanager",
        "googletagservices",
        "scorecardresearch",
        "quantserve",
        "hotjar",
        "mixpanel",
        "amplitude",
        "segment.",
        "clarity.ms",
        "bat.bing",
        "connect.facebook",
        "mc.yandex",
        "omtrdc",
        "demdex",
        "2o7.net",
        "bluekai",
        "krxd",
        "crwdcntrl",
        "rlcdn",
        "liadm",
        "id5-sync",
        "adjust.",
        "appsflyer",
        "branch.io",
        "kochava",
        "singular.net",
        "flurry",
        "bugsnag",
        "fullstory",
        "logrocket",
        "mouseflow",
        "crazyegg",
        "luckyorange",
        "heapanalytics",
        "kissmetrics",
        "chartbeat",
        "newrelic",
        "nr-data",
        "optimizely",
    ]
    .iter()
    .any(|k| h.contains(k))
    {
        return "trackers";
    }
    "ads"
}

fn resolve_filter_source<'a>(
    req_type: &str,
    headers: &'a hyper::HeaderMap,
    request_url: &'a str,
) -> &'a str {
    // Sesuai semantik uBlock Origin / Chrome DNR, navigasi dokumen tingkat atas (`main_frame`)
    // dievaluasi sebagai first-party terhadap URL tujuannya sendiri, bukan sebagai subresource
    // pihak ketiga dari header HTTP `Referer` halaman sebelumnya.
    if req_type == "document" {
        return request_url;
    }
    headers
        .get("referer")
        .and_then(|v| v.to_str().ok())
        .unwrap_or(request_url)
}

fn infer_request_type(headers: &hyper::HeaderMap, path: &str) -> &'static str {
    let fetch_dest = headers.get("sec-fetch-dest").and_then(|v| v.to_str().ok());
    if let Some(dest) = fetch_dest {
        match dest {
            "script" => return "script",
            "image" => return "image",
            "style" => return "stylesheet",
            "iframe" | "frame" => return "subdocument",
            "document" => return "document",
            "font" => return "font",
            "empty" => {}
            _ => return "other",
        }
    }
    let fetch_mode = headers.get("sec-fetch-mode").and_then(|v| v.to_str().ok());
    if matches!(fetch_mode, Some("navigate")) {
        return "document";
    }
    let clean = path
        .split('?')
        .next()
        .unwrap_or(path)
        .replace("%2e", ".")
        .replace("%2E", ".")
        .to_ascii_lowercase();
    if clean.ends_with(".js") || clean.ends_with(".mjs") {
        "script"
    } else if clean.ends_with(".css") {
        "stylesheet"
    } else if clean.ends_with(".png")
        || clean.ends_with(".jpg")
        || clean.ends_with(".jpeg")
        || clean.ends_with(".gif")
        || clean.ends_with(".webp")
        || clean.ends_with(".svg")
    {
        "image"
    } else if fetch_dest.is_none()
        && fetch_mode.is_none()
        && headers
            .get("accept")
            .and_then(|v| v.to_str().ok())
            .is_some_and(|a| a.contains("text/html"))
    {
        "document"
    } else {
        "other"
    }
}

fn is_challenge_or_interstitial_html(html: &str) -> bool {
    let lower = html.to_ascii_lowercase();
    lower.contains("/cdn-cgi/challenge-platform/")
        || lower.contains("cf-turnstile")
        || lower.contains("challenges.cloudflare.com/turnstile")
        || lower.contains("challenges.cloudflare.com/cdn-cgi")
        || lower.contains("__cf_chl_")
        || lower.contains("<title>just a moment...</title>")
        || (lower.contains("http-equiv=\"refresh\"") && html.len() < 4096)
}

fn inject_cosmetic_style(
    html: &str,
    full_url: &str,
    host: &str,
    filter_engine: &FilterEngine,
    nonce: &str,
) -> String {
    const ADSENSE_COLLAPSE_CSS: &str = "ins.adsbygoogle[data-ad-client],ins.adsbygoogle[data-ad-slot]{height:0!important;min-height:0!important;max-height:0!important;overflow:hidden!important;border:0!important;padding:0!important;margin:0!important}";
    const BASE_COSMETIC_CSS: &str = "[id^=\"div-gpt-ad\"],[id^=\"google_ads_iframe\"],[data-google-query-id],[id^=\"yandex_rtb\"],[id^=\"ScriptRootC\"],[data-revcontent-widget],.OUTBRAIN,iframe[src*=\"doubleclick\"],iframe[src*=\"googlesyndication\"],iframe[src*=\"adnxs.com\"],iframe[src*=\"adsterra\"],iframe[src*=\"highperformanceformat\"],iframe[src*=\"topcreativeformat\"],iframe[src*=\"effectivegatecpm\"],iframe[src*=\"highrevenuegate\"],iframe[src*=\"exoclick\"],iframe[src*=\"exosrv\"],iframe[src*=\"exdynsrv\"],iframe[src*=\"pemsrv\"],iframe[src*=\"juicyads\"],iframe[src*=\"magsrv\"],iframe[src*=\"realsrv\"],iframe[src*=\"tsyndicate\"],iframe[src*=\"trafficjunky\"],iframe[src*=\"trafficstars\"],iframe[src*=\"trafficfactory\"],iframe[src*=\"adspyglass\"],iframe[src*=\"plugrush\"],iframe[src*=\"eroadvertising\"],iframe[src*=\"mgid.com\"],iframe[src*=\"adskeeper\"],iframe[src*=\"revcontent\"],iframe[src*=\"taboola\"],iframe[src*=\"outbrain\"],iframe[src*=\"criteo\"],iframe[src*=\"pubmatic\"],iframe[src*=\"rubiconproject\"],iframe[src*=\"hilltopads\"],iframe[src*=\"clickadu\"],iframe[src*=\"clickadilla\"],iframe[src*=\"galaksion\"],iframe[src*=\"monetag\"],iframe[src*=\"propu.sh\"],iframe[src*=\"acscdn\"],iframe[src*=\"adcash\"],iframe[src*=\"admaven\"],iframe[src*=\"popads\"],iframe[src*=\"popcash\"],iframe[src*=\"bngpt\"],iframe[src*=\"mnaspm\"],iframe[src*=\"xlirdr\"],iframe[src*=\"xlivrdr\"],a[href*=\"goratu.site\"],a[href*=\"akseskaiko\"],a[href*=\"kegz.site\"],a[href*=\"menujupenta\"],a[href*=\"injd.site\"],a[href*=\"orangarab\"],a[href*=\"edmondgroovy\"],a[href*=\"klik.fun\"],a[href*=\"goid.space\"],a[href*=\"terbangrusia\"],a[href*=\"bergurukecina\"],a[href*=\"effectivegatecpm\"],a[href*=\"highrevenuegate\"],a[href*=\"profitablegate\"],a[href*=\"profitablecpmrate\"],a[href*=\"revenuecpmgate\"],a[href*=\"al5sm.com\"],a[href*=\"otieu.com\"],a[href*=\"go.mnaspm.com\"],a[href*=\"go.xlirdr.com\"],a[href*=\"go.xlivrdr.com\"],a[target=\"_blank\"][rel~=\"sponsored\"]:has(>img:only-child),a[target=\"_blank\"]:has(>img[src*=\"/s16000/test.\" i]:only-child),a:has(>img[src*=\"/0ads/\"]),a:has(>img[src*=\"/img/ads/\"]),a:has(>img[src*=\"/banner-ads/\"]),img[src*=\"/0ads/\"],img[src*=\"/img/ads/\"],img[src*=\"/banner-ads/\"]{display:none!important}";
    const PINTEREST_COSMETIC_CSS: &str = "[data-ob-pin-ad=\"1\"]{display:none!important;visibility:hidden!important;opacity:0!important;height:0!important;min-height:0!important;max-height:0!important;pointer-events:none!important}";
    const GOOGLE_ADS_CSS: &str = "#taw:has([data-text-ad]),#taw:has(a[href*=\"/aclk?\"]),#tads,#tadsb,#tvcap,#bottomads,#rhs [data-text-ad],#rhs .commercial-unit-desktop-rhs,#rhs .cu-container,.uEierd,[data-text-ad],[aria-label=\"Ads\"],[aria-label=\"Iklan\"]{display:none!important}";
    const YOUTUBE_COSMETIC_CSS: &str = "ytd-engagement-panel-section-list-renderer[target-id^=\"shopping_panel\"],ytd-engagement-panel-section-list-renderer[target-id*=\"shopping\"],ytd-merch-shelf-renderer,ytm-merch-shelf-renderer,ytd-product-details-card-renderer,ytd-shopping-timely-shelf-renderer,#shopping-timely-shelf,.ytShoppingTimelyShelfContentViewModelHost,.ytp-suggested-action,.ytp-featured-product,ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-display-ad-renderer,ytd-promoted-sparkles-web-renderer,ytd-promoted-video-renderer,ytd-companion-slot-renderer,ytd-action-companion-ad-renderer,ytd-banner-promo-renderer,#masthead-ad,ytd-rich-item-renderer:has(ytd-ad-slot-renderer),ytd-rich-item-renderer:has(ytd-display-ad-renderer){display:none!important}";
    const FACEBOOK_COSMETIC_CSS: &str = "[data-ob-meta-ad=\"1\"],[data-pagelet^=\"FeedUnit_\"]:has(a[href*=\"/ads/about\"]),[data-pagelet^=\"FeedUnit_\"]:has(a[href*=\"/ads/preferences\"]),div[role=\"feed\"]>div:has(a[href*=\"/ads/about\"]),div[role=\"feed\"]>div:has(a[href*=\"/ads/preferences\"]),div[role=\"feed\"]>div:has([aria-label=\"Bersponsor\"]),div[role=\"feed\"]>div:has([aria-label=\"Sponsored\"]),div[role=\"complementary\"] [data-pagelet*=\"Sponsored\" i]{display:none!important}";
    const INSTAGRAM_COSMETIC_CSS: &str = "article[data-ob-meta-ad=\"1\"],article:has(a[href*=\"facebook.com/ads/\"]),article:has(a[href*=\"/ads/about\"]),article:has([aria-label=\"Bersponsor\"]),article:has([aria-label=\"Sponsored\"]){height:0!important;min-height:0!important;max-height:0!important;overflow:hidden!important;margin:0!important;padding:0!important;border:0!important;opacity:0!important;pointer-events:none!important}";
    const GUARD_SCRIPT_BODY: &str = r#"(function(){if(window.__omniblockGuard)return;var _h=(location.hostname||'').toLowerCase();if(/(?:^|\.)(?:claude\.ai|claude\.com|claude\.site|claudeusercontent\.com|anthropic\.com|figma\.com|canva\.com|notion\.so|challenges\.cloudflare\.com|hcaptcha\.com|arkoselabs\.com|funcaptcha\.com|recaptcha\.net)$/i.test(_h)||String(location.pathname||'').toLowerCase().indexOf('/cdn-cgi/challenge-platform')===0)return;window.__omniblockGuard=1;function hasTurnstile(){try{return Boolean(document.querySelector('.cf-turnstile,[data-cf-turnstile],iframe[src*="challenges.cloudflare.com"],script[src*="challenges.cloudflare.com/turnstile"],script[src*="/cdn-cgi/challenge-platform/"],#challenge-form,#cf-please-wait'));}catch(_){return false;}}var AD_RE=/(?:\/0ads\/|\/img\/ads\/|\/banner\/get|\/banner-ads\/|\/s16000\/test\.|popunder|popads|popcash|popmyads|popundertotal|propellerads|propu\.sh|monetag|acscdn|adsterra|highperformanceformat|topcreativeformat|effectivegatecpm|highrevenuegate|profitabledisplaynetwork|profitablegate|profitablecpmrate|revenuecpmgate|hilltopads|clickadu|galaksion|clickadilla|exoclick|exosrv|exdynsrv|pemsrv|juicyads|magsrv|realsrv|tsyndicate|trafficjunky|trafficstars|trafficfactory|adspyglass|plugrush|eroadvertising|adnium|onclickalgo|onclickperformance|admaven|adcash|adskeeper|kadam\.net|adxadserv|bidvertiser|adxcore|adxpansion|adsrvmedia|al5sm\.com|otieu\.com|groleegni\.net|gizokraijaw\.net|libtl\.com|onmarshtompor\.com|tzegilo\.com|outoctillerytor\.com|alwingulla\.com|dolohen\.com|gleamingsprings\.com|thaudray\.com|paupsobor\.com|wpadmngr\.com|go\.xlirdr\.com|go\.xlivrdr\.com|go\.mnaspm\.com|creative\.mnaspm\.com|bngpt\.com|bngpromo\.com|mgid|sbobet|pragmatic|pgsoft|habanero|spadegaming|joker123|dominoqq|mixparlay|gacor|maxwin|togel|judol|rungkad|\bjudi\d*\b|\bslot\d*\b|[a-z]{4,}(?:77|777|88|888|89|138|168|188|288|303|4d)\b|klik\.fun|goratu\.site|akseskaiko|kegz\.site|menujupenta|injd\.site|orangarab|edmondgroovy|goid\.space|terbangrusia|bergurukecina)/i;var REDIR_RE=/[?&](?:u|url|dest|target|to|out|go|redir|redirect|adurl|link)=https?(?:%3A|:)/i;var SAFE_HOST_RE=/(?:^|\.)(?:google\.|googleapis\.com|gstatic\.com|youtube\.com|youtu\.be|github\.com|githubusercontent\.com|gitlab\.com|instagram\.com|facebook\.com|fb\.com|tiktok\.com|twitter\.com|x\.com|discord\.(?:com|gg)|t\.me|telegram\.(?:org|me)|wa\.me|whatsapp\.com|linkedin\.com|reddit\.com|wikipedia\.org|saweria\.co|trakteer\.id|ko-fi\.com|patreon\.com|paypal\.com|stripe\.com|cloudflare\.com|mozilla\.org|microsoft\.com|apple\.com|openai\.com|chatgpt\.com|claude\.ai|claude\.com|claude\.site|claudeusercontent\.com|anthropic\.com)$/i;function getHost(u){try{return new URL(String(u||''),location.href).hostname.toLowerCase();}catch(_){return '';}}function sameRoot(h){if(!h)return false;var c=location.hostname.toLowerCase();if(h===c)return true;var hp=h.split('.').slice(-2).join('.');var cp=c.split('.').slice(-2).join('.');return hp===cp&&hp.indexOf('.')>0;}function isTrustedHost(u){var h=getHost(u);if(!h)return true;try{var parsed=new URL(String(u||''),location.href);if(REDIR_RE.test(parsed.pathname+parsed.search))return false;}catch(_){}return sameRoot(h)||SAFE_HOST_RE.test(h);}function hideNode(el){if(el){el.style.removeProperty('visibility');el.style.setProperty('display','none','important');}}function releaseHold(a){if(a&&a.dataset&&a.dataset.obPending){delete a.dataset.obPending;if(a.style.display!=='none')a.style.removeProperty('visibility');}}function isAdOnlyWrapper(el){if(!el||el===document.body||el===document.documentElement)return false;if(el.querySelector('h1,h2,h3,h4,h5,h6,nav,header,main,article,section,aside,form,input,textarea,select,table,video,audio'))return false;var links=el.querySelectorAll('a[href]');for(var i=0;i<links.length;i++){if(links[i].style.display!=='none')return false;}var txt=(el.innerText||'').replace(/\b(?:close|tutup|lewati|skip)\b|[×x✕]/gi,'').trim();return txt.length<=25;}function collapseWrappers(a){var cur=a.parentElement;for(var d=0;d<3&&cur&&isAdOnlyWrapper(cur);d++){var cs=getComputedStyle(cur);if(cs.position==='fixed'||cs.position==='sticky'||/banner|floating|iklan|ads/i.test(cur.id+' '+cur.className)||(cur.querySelectorAll('a').length<=2&&(cur.innerText||'').trim().length<=25)){hideNode(cur);cur=cur.parentElement;}else{break;}}}function isSuspectBannerImg(a,im,trusted){var src=String(im.getAttribute('src')||im.getAttribute('data-src')||im.currentSrc||'');var alt=String(im.getAttribute('alt')||im.getAttribute('title')||'');if(AD_RE.test(src)||AD_RE.test(alt))return 1;if(trusted)return 0;if(a.closest('header,nav,footer,article,.post-content,.entry-content,.banner-captcha'))return 0;if(!/\.gif(?:$|\?)/i.test(src)&&sameRoot(getHost(src)))return 0;var meta=(a.className+' '+im.className+' '+src).toLowerCase();if(/(?:logo|avatar|icon|badge|thumb|poster)/.test(meta))return 0;var w=im.naturalWidth||im.getBoundingClientRect().width||0;var h=im.naturalHeight||im.getBoundingClientRect().height||0;if(w===0||h===0){return im.complete?0:-1;}var ratio=w/Math.max(1,h);var wideGif=/\.gif(?:$|\?)/i.test(src)&&w>=180&&h>=30&&ratio>=2.0;var wideStrip=w>=240&&h>=32&&ratio>=2.7;var inAdBox=Boolean(a.closest('[id*="banner" i],[class*="banner" i],[class*="floating" i],[id*="floating" i],[class*="iklan" i],[id*="iklan" i],[class*="sponsor" i],[class*="ads" i],[id*="ads" i]'));if(wideGif||wideStrip||(inAdBox&&a.target==='_blank'&&w>=160&&h>=32))return 1;return 0;}function inspectAnchor(a){if(!a||a.style.display==='none')return;var href=String(a.getAttribute('href')||'');if(!href||href.charAt(0)==='#')return;var rel=String(a.getAttribute('rel')||'');var imgs=a.querySelectorAll('img');if(!imgs.length&&!/sponsored/i.test(rel))return;var trusted=isTrustedHost(href);if(AD_RE.test(href)||AD_RE.test(String(a.getAttribute('title')||''))||(/sponsored/i.test(rel)&&!sameRoot(getHost(href)))||(!trusted&&REDIR_RE.test(href))){hideNode(a);collapseWrappers(a);return;}var pending=false;for(var j=0;j<imgs.length;j++){var res=isSuspectBannerImg(a,imgs[j],trusted);if(res===1){hideNode(a);collapseWrappers(a);return;}if(res===-1){pending=true;if(!imgs[j].dataset.obHook){imgs[j].dataset.obHook='1';(function(anch,imgEl){var done=function(){inspectAnchor(anch);};imgEl.addEventListener('load',done,{once:true});imgEl.addEventListener('error',function(){releaseHold(anch);},{once:true});})(a,imgs[j]);}}}if(pending&&a.target==='_blank'&&(a.textContent||'').trim().length<=3){a.dataset.obPending='1';a.style.setProperty('visibility','hidden','important');setTimeout(function(){releaseHold(a);},2500);}else{releaseHold(a);}}function cleanElementTree(root){if(!root||root.nodeType!==1)return;if(root.tagName==='A'&&root.hasAttribute('href'))inspectAnchor(root);if(root.tagName==='IMG'){var ssrc=String(root.getAttribute('src')||root.getAttribute('data-src')||root.currentSrc||'');var salt=String(root.getAttribute('alt')||'');if(/\/0ads\/|\/img\/ads\/|\/s16000\/test\./i.test(ssrc)||AD_RE.test(salt))hideNode(root.closest('a')||root);var pa=root.closest('a[href]');if(pa)inspectAnchor(pa);}if(root.tagName==='IFRAME'&&root.hasAttribute('src')){if(AD_RE.test(String(root.getAttribute('src')||'')))hideNode(root);}if(!root.querySelectorAll)return;var anchors=root.querySelectorAll('a[href]');for(var i=0;i<anchors.length;i++)inspectAnchor(anchors[i]);var soloImgs=root.querySelectorAll('img');for(var k=0;k<soloImgs.length;k++){var sim=soloImgs[k];var si=String(sim.getAttribute('src')||sim.getAttribute('data-src')||sim.currentSrc||'');var sa=String(sim.getAttribute('alt')||'');if(/\/0ads\/|\/img\/ads\/|\/s16000\/test\./i.test(si)||AD_RE.test(sa))hideNode(sim.closest('a')||sim);}var frames=root.querySelectorAll('iframe[src]');for(var f=0;f<frames.length;f++){if(AD_RE.test(String(frames[f].getAttribute('src')||'')))hideNode(frames[f]);}}function cleanAds(){try{if(hasTurnstile()){if(mo){mo.disconnect();mo=null;}return;}cleanElementTree(document.body||document.documentElement);}catch(_){}}var mo=null;if(typeof MutationObserver!=='undefined'&&document.documentElement){mo=new MutationObserver(function(recs){if(hasTurnstile()){mo.disconnect();mo=null;return;}var cnt=0;for(var r=0;r<recs.length;r++){var nodes=recs[r].addedNodes;for(var n=0;n<nodes.length;n++){if(nodes[n]&&nodes[n].nodeType===1){cleanElementTree(nodes[n]);if(++cnt>=40)return;}}}});mo.observe(document.documentElement,{childList:true,subtree:true});}if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',cleanAds,{once:true});}else{cleanAds();}window.addEventListener('load',cleanAds);})();</script>"#;

    let site_selectors = filter_engine.cosmetic_selectors_for_url(full_url);
    let site_css = if site_selectors.is_empty() {
        String::new()
    } else {
        format!("{}{{display:none!important}}", site_selectors.join(","))
    };
    let google_css = if is_google_search_host(host) {
        GOOGLE_ADS_CSS
    } else {
        ""
    };
    let nonce_attr = if nonce.is_empty() {
        String::new()
    } else {
        format!(" nonce=\"{nonce}\"")
    };
    let tag = if is_youtube_host(host) {
        let yt_inline = yt_stealth_inline();
        format!(
            "<style{nonce_attr}>{YOUTUBE_COSMETIC_CSS}{site_css}</style><script{nonce_attr}>{yt_inline}\ntry{{document.currentScript&&document.currentScript.remove();}}catch(_){{}}</script>"
        )
    } else if is_facebook_social_host(host) || is_instagram_social_host(host) {
        let meta_css = if is_facebook_social_host(host) {
            FACEBOOK_COSMETIC_CSS
        } else {
            INSTAGRAM_COSMETIC_CSS
        };
        let meta_inline = meta_stealth_inline();
        format!(
            "<style data-omniblock-cosmetic{nonce_attr}>{meta_css}{site_css}</style><script data-omniblock-meta{nonce_attr}>{meta_inline}\ntry{{document.currentScript&&document.currentScript.remove();}}catch(_){{}}</script>"
        )
    } else if is_pinterest_host(host) {
        let pin_inline = pinterest_stealth_inline();
        format!(
            "<style data-omniblock-cosmetic{nonce_attr}>{PINTEREST_COSMETIC_CSS}{site_css}</style><script data-omniblock-pinterest{nonce_attr}>{pin_inline}\ntry{{document.currentScript&&document.currentScript.remove();}}catch(_){{}}</script>"
        )
    } else if is_google_search_host(host) {
        format!("<style data-omniblock-cosmetic{nonce_attr}>{GOOGLE_ADS_CSS}{site_css}</style>")
    } else if is_google_ecosystem_host(host)
        || is_claude_platform_host(host)
        || is_challenge_host(host)
    {
        if site_css.is_empty() {
            return html.to_string();
        }
        format!("<style data-omniblock-cosmetic{nonce_attr}>{site_css}</style>")
    } else {
        format!(
            "<style data-omniblock-cosmetic{nonce_attr}>{ADSENSE_COLLAPSE_CSS}{BASE_COSMETIC_CSS}{google_css}{site_css}</style><script src=\"/__omniblock__/adguard-popupblocker.js\"{nonce_attr}></script><script data-omniblock-guard{nonce_attr}>{GUARD_SCRIPT_BODY}"
        )
    };

    if let Some(head_pos) = html.find("<head").or_else(|| html.find("<HEAD")) {
        if let Some(close_rel) = html[head_pos..].find('>') {
            let insert_at = head_pos + close_rel + 1;
            let mut out = String::with_capacity(html.len() + tag.len());
            out.push_str(&html[..insert_at]);
            out.push_str(&tag);
            out.push_str(&html[insert_at..]);
            return out;
        }
    }

    let lower_head_idx = html.find("</head>").or_else(|| html.find("</HEAD>"));
    if let Some(idx) = lower_head_idx {
        let mut out = String::with_capacity(html.len() + tag.len());
        out.push_str(&html[..idx]);
        out.push_str(&tag);
        out.push_str(&html[idx..]);
        out
    } else {
        format!("{tag}{html}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use adblock::lists::ParseOptions;
    use adblock::{Engine, FilterSet};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[tokio::test]
    async fn proxy_serves_pac_forwards_http_tunnels_connect_and_blocks_ads() {
        let mut fs = FilterSet::new(true);
        fs.add_filter_list(
            "||ads.blocked-test.com^\n".to_string(),
            ParseOptions::default(),
        );
        let engine = Arc::new(FilterEngine::new());
        engine.swap(Engine::new_with_filter_set(fs));

        let ca_dir = std::env::temp_dir().join(format!(
            "omniblock_proxy_test_ca_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let ca_mgr = Arc::new(CaManager::load_or_create(&ca_dir).expect("ca"));
        let flags = Arc::new(parking_lot::RwLock::new(ProxyRuntimeFlags {
            ad_block: true,
            anti_tracker: true,
            malware_block: true,
            system_mode_enabled: true,
            scope_desktop: true,
            scope_games: true,
            scope_browsers: true,
            scope_system: true,
            ..Default::default()
        }));

        let blocked_hits = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let hits_clone = blocked_hits.clone();
        let on_stat: StatEventCallback =
            Arc::new(move |_cat, _dom, _app, _exe, blocked, _bytes| {
                if blocked {
                    hits_clone.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                }
            });

        let handle = start_proxy(
            engine,
            Arc::new(ParentalGuard::new()),
            ca_mgr,
            flags,
            on_stat,
        )
        .expect("start_proxy");
        let proxy_addr = format!("127.0.0.1:{}", handle.port);

        // 1. Verifikasi endpoint /proxy.pac
        let pac_resp = reqwest::Client::builder()
            .no_proxy()
            .build()
            .expect("client")
            .get(format!("http://{proxy_addr}/proxy.pac"))
            .send()
            .await
            .expect("pac req");
        assert_eq!(pac_resp.status(), reqwest::StatusCode::OK);
        let pac_text = pac_resp.text().await.expect("pac text");
        assert!(pac_text.contains(&format!("PROXY 127.0.0.1:{}; DIRECT", handle.port)));

        // 2. Verifikasi pemblokiran domain iklan via CONNECT
        let mut stream = TcpStream::connect(&proxy_addr)
            .await
            .expect("connect proxy");
        stream
            .write_all(
                b"CONNECT ads.blocked-test.com:443 HTTP/1.1\r\nHost: ads.blocked-test.com:443\r\n\r\n",
            )
            .await
            .expect("write connect");
        let mut buf = [0u8; 512];
        let n = stream.read(&mut buf).await.expect("read resp");
        let text = String::from_utf8_lossy(&buf[..n]);
        assert!(text.contains("403 Forbidden"), "Expected 403, got: {text}");
        assert_eq!(blocked_hits.load(std::sync::atomic::Ordering::SeqCst), 1);

        // 3. Verifikasi CONNECT ke target lokal yang aktif berhasil melakukan tunnel
        let upstream = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind upstream");
        let up_port = upstream.local_addr().expect("up addr").port();
        tokio::spawn(async move {
            if let Ok((mut s, _)) = upstream.accept().await {
                let mut b = [0u8; 64];
                if let Ok(rn) = s.read(&mut b).await {
                    let _ = s.write_all(&b[..rn]).await;
                }
            }
        });

        let mut tunnel = TcpStream::connect(&proxy_addr)
            .await
            .expect("connect proxy 2");
        let req_str =
            format!("CONNECT 127.0.0.1:{up_port} HTTP/1.1\r\nHost: 127.0.0.1:{up_port}\r\n\r\n");
        tunnel
            .write_all(req_str.as_bytes())
            .await
            .expect("write connect 2");
        let mut tbuf = [0u8; 512];
        let tn = tunnel.read(&mut tbuf).await.expect("read tunnel ok");
        let tresp = String::from_utf8_lossy(&tbuf[..tn]);
        assert!(tresp.contains("200 OK"), "Expected 200 OK, got: {tresp}");
        tunnel
            .write_all(b"PING_OMNIBLOCK")
            .await
            .expect("write ping");
        let en = tunnel.read(&mut tbuf).await.expect("read echo");
        assert_eq!(&tbuf[..en], b"PING_OMNIBLOCK");

        // 4. Verifikasi proxy HTTP tidak mengikuti redirect 302 secara internal (Location tetap utuh)
        // dan men-stream body CSS dengan benar.
        let redir_srv = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind redirect server");
        let redir_port = redir_srv.local_addr().expect("redir addr").port();
        tokio::spawn(async move {
            if let Ok((mut sock, _)) = redir_srv.accept().await {
                let mut req_buf = [0u8; 1024];
                let _ = sock.read(&mut req_buf).await;
                let resp = "HTTP/1.1 302 Found\r\nLocation: https://www.rumahweb.com/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                let _ = sock.write_all(resp.as_bytes()).await;
            }
        });

        let mut redir_client = TcpStream::connect(&proxy_addr)
            .await
            .expect("connect proxy for 302");
        let get_req = format!(
            "GET http://127.0.0.1:{redir_port}/aclk?sa=L HTTP/1.1\r\nHost: 127.0.0.1:{redir_port}\r\nConnection: close\r\n\r\n"
        );
        redir_client
            .write_all(get_req.as_bytes())
            .await
            .expect("write get 302");
        let mut rbuf = Vec::new();
        redir_client
            .read_to_end(&mut rbuf)
            .await
            .expect("read 302 resp");
        let rtext = String::from_utf8_lossy(&rbuf);
        assert!(
            rtext.contains("302 Found") && rtext.contains("https://www.rumahweb.com/"),
            "Proxy must preserve 302 redirect instead of following internally: {rtext}"
        );

        drop(handle);
        let _ = std::fs::remove_dir_all(ca_dir);
    }

    #[tokio::test]
    async fn doh_resolver_handles_literals_localhost_and_caches() {
        let resolver = DohDnsResolver::new();
        let ip_addrs = resolver
            .resolve_target("104.21.66.92:443")
            .await
            .expect("ip literal resolves");
        assert_eq!(ip_addrs, vec![SocketAddr::from(([104, 21, 66, 92], 443))]);

        let local_addrs = resolver
            .resolve_target("localhost:8080")
            .await
            .expect("localhost resolves");
        assert!(local_addrs.iter().all(|a| a.port() == 8080));
    }

    #[tokio::test]
    async fn proxy_injects_cosmetic_and_popup_guard_on_gzip_html() {
        use flate2::write::GzEncoder;
        use flate2::Compression;
        use std::io::Write;

        let mut fs = FilterSet::new(true);
        fs.add_filter_list(
            "127.0.0.1##.custom-site-banner\n".to_string(),
            ParseOptions::default(),
        );
        let engine = Arc::new(FilterEngine::new());
        engine.swap(Engine::new_with_filter_set(fs));

        let ca_dir = std::env::temp_dir().join(format!(
            "omniblock_gzip_test_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let ca_mgr = Arc::new(CaManager::load_or_create(&ca_dir).expect("ca"));
        let flags = Arc::new(parking_lot::RwLock::new(ProxyRuntimeFlags {
            cosmetic_filter: true,
            ..Default::default()
        }));
        let cb: StatEventCallback = Arc::new(|_, _, _, _, _, _| {});
        let handle = start_proxy(engine, Arc::new(ParentalGuard::new()), ca_mgr, flags, cb)
            .expect("start_proxy");

        let upstream = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let up_port = upstream.local_addr().expect("addr").port();
        tokio::spawn(async move {
            if let Ok((mut s, _)) = upstream.accept().await {
                let mut req_buf = [0u8; 1024];
                let _ = s.read(&mut req_buf).await;
                let mut enc = GzEncoder::new(Vec::new(), Compression::default());
                enc.write_all(b"<html><head><title>Site</title></head><body>Hi</body></html>")
                    .expect("gz write");
                let gz_body = enc.finish().expect("gz finish");
                let hdr = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Encoding: gzip\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    gz_body.len()
                );
                let _ = s.write_all(hdr.as_bytes()).await;
                let _ = s.write_all(&gz_body).await;
            }
        });

        let mut client = TcpStream::connect(format!("127.0.0.1:{}", handle.port))
            .await
            .expect("connect proxy");
        let req = format!(
            "GET http://127.0.0.1:{up_port}/ HTTP/1.1\r\nHost: 127.0.0.1:{up_port}\r\nAccept: text/html\r\nConnection: close\r\n\r\n"
        );
        client.write_all(req.as_bytes()).await.expect("write req");
        let mut resp_buf = Vec::new();
        client.read_to_end(&mut resp_buf).await.expect("read resp");
        let resp_str = String::from_utf8_lossy(&resp_buf);
        assert!(
            resp_str.contains("data-omniblock-cosmetic"),
            "Missing cosmetic CSS: {resp_str}"
        );
        assert!(
            resp_str.contains("/__omniblock__/adguard-popupblocker.js"),
            "Missing AdGuard PopupBlocker script: {resp_str}"
        );
        assert!(
            resp_str.contains("data-omniblock-guard"),
            "Missing judol guard JS: {resp_str}"
        );
        assert!(
            resp_str.contains(".custom-site-banner"),
            "Missing FilterEngine domain selector: {resp_str}"
        );

        // Verifikasi endpoint internal /__omniblock__/adguard-popupblocker.js disajikan proxy
        let mut js_client = TcpStream::connect(format!("127.0.0.1:{}", handle.port))
            .await
            .expect("connect proxy for js");
        let js_req = format!(
            "GET http://127.0.0.1:{up_port}/__omniblock__/adguard-popupblocker.js HTTP/1.1\r\nHost: 127.0.0.1:{up_port}\r\nConnection: close\r\n\r\n"
        );
        js_client
            .write_all(js_req.as_bytes())
            .await
            .expect("write js req");
        let mut js_buf = Vec::new();
        js_client
            .read_to_end(&mut js_buf)
            .await
            .expect("read js resp");
        let js_str = String::from_utf8_lossy(&js_buf);
        assert!(
            js_str.contains("200 OK")
                && js_str.contains("AdGuard Popup Blocker")
                && js_str.contains("__omniblockPopupShield")
                && js_str.contains("__omniblockYtShield"),
            "Internal PopupShield + AdGuard + YT JS endpoint failed"
        );

        drop(handle);
        let _ = std::fs::remove_dir_all(ca_dir);
    }

    #[test]
    fn youtube_ad_json_pruner_removes_ads_and_shopping_panel() {
        let mut payload = serde_json::json!({
            "videoDetails": { "videoId": "woO7QuHnBF8", "title": "Podcast" },
            "adPlacements": [{ "adPlacementRenderer": {} }],
            "playerAds": [{ "playerLegacyDesktopWatchAdsRenderer": {} }],
            "adSlots": [{ "adSlotRenderer": {} }],
            "engagementPanels": [
                { "engagementPanelSectionListRenderer": { "panelIdentifier": "shopping_panel_for_entry_point_4" } },
                { "engagementPanelSectionListRenderer": { "panelIdentifier": "engagement-panel-comments-section" } }
            ],
            "contents": [
                { "adSlotRenderer": {} },
                { "videoRenderer": { "videoId": "real123" } }
            ]
        });
        prune_youtube_ad_json(&mut payload, 0);
        assert!(payload.get("adPlacements").is_none());
        assert!(payload.get("playerAds").is_none());
        assert!(payload.get("adSlots").is_none());
        assert_eq!(payload["videoDetails"]["videoId"], "woO7QuHnBF8");
        let panels = payload["engagementPanels"].as_array().expect("panels");
        assert_eq!(panels.len(), 1);
        assert_eq!(
            panels[0]["engagementPanelSectionListRenderer"]["panelIdentifier"],
            "engagement-panel-comments-section"
        );
        let contents = payload["contents"].as_array().expect("contents");
        assert_eq!(contents.len(), 1);
        assert_eq!(contents[0]["videoRenderer"]["videoId"], "real123");
    }

    #[test]
    fn csp_nonce_rewrite_allows_injected_guard() {
        let original = "default-src 'self'; script-src 'self' https://cdn.example.com; img-src *";
        let updated = rewrite_csp_with_nonce(original, "obtest1");
        assert!(updated.contains("script-src 'self' https://cdn.example.com 'nonce-obtest1'"));
        assert!(updated.contains("style-src 'self' 'nonce-obtest1'"));
        assert!(!updated.contains("script-src-elem"));
        assert!(!updated.contains("style-src-elem"));
        assert!(updated.contains("img-src *"));

        // Cloudflare / strict CSP: default-src 'none' + script-src with nonce + style-src 'unsafe-inline'
        // must NOT synthesize script-src-elem or style-src-elem overriding script-src / style-src.
        let cf_csp = "default-src 'none'; script-src 'nonce-cf123' 'unsafe-eval' https://challenges.cloudflare.com; style-src 'unsafe-inline'";
        let cf_updated = rewrite_csp_with_nonce(cf_csp, "obtest1");
        assert!(cf_updated.contains("script-src 'nonce-cf123' 'unsafe-eval' https://challenges.cloudflare.com 'nonce-obtest1' 'self'"));
        assert!(cf_updated.contains("style-src 'unsafe-inline'"));
        assert!(!cf_updated.contains("script-src-elem"));
        assert!(!cf_updated.contains("style-src-elem"));

        // Default-src 'none' without script-src or style-src synthesizes script-src / style-src safely.
        let bare_csp = "default-src 'none'; img-src 'self'";
        let bare_updated = rewrite_csp_with_nonce(bare_csp, "obtest1");
        assert!(bare_updated.contains("script-src 'self' 'nonce-obtest1'"));
        assert!(bare_updated.contains("style-src 'self' 'nonce-obtest1'"));
        assert!(!bare_updated.contains("script-src-elem"));

        assert!(is_challenge_or_interstitial_html(
            "<html><head><title>Just a moment...</title></head></html>"
        ));
        assert!(is_challenge_or_interstitial_html(
            "<html><script src='/cdn-cgi/challenge-platform/h/b/orchestrate'></script></html>"
        ));
        assert!(!is_challenge_or_interstitial_html(
            "<html><head><title>Blog</title></head><body>Article</body></html>"
        ));
        let large_turnstile_html = format!(
            "<html><head><title>Login</title></head><body>{}<div class=\"cf-turnstile\" data-sitekey=\"abc\"></div></body></html>",
            "x".repeat(12_000)
        );
        assert!(is_challenge_or_interstitial_html(&large_turnstile_html));
        assert!(is_challenge_or_interstitial_html(
            "<html><body><script src=\"https://challenges.cloudflare.com/turnstile/v0/api.js\"></script></body></html>"
        ));
        assert!(is_claude_platform_host("claude.ai"));
        assert!(is_claude_platform_host("abc123.claudeusercontent.com"));
        assert!(is_claude_platform_host("preview.claude.site"));
        assert!(is_claude_platform_host("claude.com"));
        assert!(is_challenge_host("challenges.cloudflare.com"));
        assert!(is_challenge_host("eu.challenges.cloudflare.com"));
        assert!(is_challenge_host("hcaptcha.com"));

        let yt_allowlist =
            "script-src 'unsafe-eval' 'self' 'unsafe-inline' https://www.youtube.com";
        let yt_updated = rewrite_csp_with_nonce(yt_allowlist, "obtest1");
        assert!(
            !yt_updated.contains("'nonce-obtest1'"),
            "Must NOT add nonce when 'unsafe-inline' is present without existing nonce: {yt_updated}"
        );
        assert!(yt_updated.contains("'unsafe-inline'"));

        let yt_strict = "script-src 'nonce-YtAbc' 'unsafe-inline' 'strict-dynamic' https: http:";
        let yt_strict_updated = rewrite_csp_with_nonce(yt_strict, "obtest1");
        assert!(yt_strict_updated.contains("'nonce-obtest1'"));
    }

    #[tokio::test]
    async fn proxy_stop_closes_keepalive_and_paused_flags_disable_filtering() {
        let mut fs = FilterSet::new(true);
        fs.add_filter_list(
            "||blocked.example.com^\n".to_string(),
            ParseOptions::default(),
        );
        let engine = Arc::new(FilterEngine::new());
        engine.swap(Engine::new_with_filter_set(fs));

        let ca_dir = std::env::temp_dir().join(format!(
            "omniblock_pause_test_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let ca_manager = Arc::new(CaManager::load_or_create(&ca_dir).expect("init ca"));
        let flags = Arc::new(parking_lot::RwLock::new(ProxyRuntimeFlags {
            https_filter: false,
            ca_trusted: false,
            cosmetic_filter: true,
            ad_block: true,
            anti_tracker: true,
            malware_block: true,
            anti_fingerprint: true,
            system_mode_enabled: true,
            scope_desktop: true,
            scope_games: true,
            scope_browsers: true,
            scope_system: true,
            ..Default::default()
        }));

        // Upstream server keeping HTTP/1.1 connection open
        let up_listener = TcpListener::bind("127.0.0.1:0").await.expect("bind up");
        let up_port = up_listener.local_addr().expect("up addr").port();
        tokio::spawn(async move {
            while let Ok((mut sock, _)) = up_listener.accept().await {
                tokio::spawn(async move {
                    let mut buf = [0u8; 2048];
                    let _ = sock.read(&mut buf).await;
                    let body = "<html><head></head><body><h1>Hello</h1></body></html>";
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nCache-Control: public, max-age=3600\r\nETag: \"abc\"\r\nContent-Length: {}\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    let _ = sock.write_all(resp.as_bytes()).await;
                });
            }
        });

        let handle = start_proxy(
            engine,
            Arc::new(ParentalGuard::new()),
            ca_manager,
            flags.clone(),
            Arc::new(|_, _, _, _, _, _| {}),
        )
        .expect("start proxy");

        // Keep-alive request while active -> modified HTML MUST include cache-control: no-store
        let mut client = TcpStream::connect(("127.0.0.1", handle.port))
            .await
            .expect("connect proxy");
        let req1 = format!(
            "GET http://127.0.0.1:{up_port}/index.html HTTP/1.1\r\nHost: 127.0.0.1:{up_port}\r\nConnection: keep-alive\r\n\r\n"
        );
        client.write_all(req1.as_bytes()).await.expect("write req1");
        let mut buf = vec![0u8; 65536];
        tokio::time::sleep(Duration::from_millis(100)).await;
        let n = client.read(&mut buf).await.expect("read resp1");
        let s1 = String::from_utf8_lossy(&buf[..n]).to_ascii_lowercase();
        assert!(
            s1.contains("cache-control: no-store"),
            "Injected HTML must disable cache: {s1}"
        );
        assert!(!s1.contains("etag:"), "Injected HTML must strip ETag: {s1}");
        assert!(
            s1.contains("isadonlywrapper"),
            "Guard script should be injected"
        );
        assert!(
            !s1.contains("div:has(>a>img[src*=\"/0ads/\"])"),
            "Unsafe parent div :has() selector must not be emitted"
        );

        // Pausing flags on existing keep-alive socket must skip both cosmetic injection and internal guard JS
        {
            let mut fl = flags.write();
            fl.cosmetic_filter = false;
            fl.ad_block = false;
            fl.anti_tracker = false;
            fl.malware_block = false;
        }
        client.write_all(req1.as_bytes()).await.expect("write req2");
        tokio::time::sleep(Duration::from_millis(100)).await;
        let n2 = client.read(&mut buf).await.expect("read resp2");
        let s2 = String::from_utf8_lossy(&buf[..n2]).to_ascii_lowercase();
        assert!(
            !s2.contains("isadonlywrapper") && !s2.contains("data-omniblock-cosmetic"),
            "Cosmetic filter must NOT inject when flags are paused: {s2}"
        );

        // Now pause protection via stop() -> existing keep-alive TCP socket MUST close immediately!
        handle.stop();
        let mut eof_buf = [0u8; 64];
        let closed = tokio::time::timeout(Duration::from_secs(2), client.read(&mut eof_buf))
            .await
            .expect("proxy.stop() must close existing keep-alive socket within 2s")
            .unwrap_or(0);
        assert_eq!(
            closed, 0,
            "Keep-alive socket should see EOF immediately after stop()"
        );

        let _ = std::fs::remove_dir_all(ca_dir);
    }

    #[tokio::test]
    #[ignore]
    async fn doh_resolver_live_diag() {
        let resolver = Arc::new(DohDnsResolver::new());
        let addrs = resolver
            .resolve_host_addrs("v20.kuramanime.ing", 443)
            .await
            .expect("DoH resolved");
        println!("DoH resolved addrs: {addrs:?}");

        let cli = reqwest::Client::builder()
            .no_proxy()
            .no_gzip()
            .use_rustls_tls()
            .dns_resolver(resolver)
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(10))
            .build()
            .expect("site client");
        let site_resp = cli
            .get("https://v20.kuramanime.ing/")
            .send()
            .await
            .expect("site fetch");
        println!(
            "v20.kuramanime.ing LIVE RESULT: status={} version={:?} location={:?}",
            site_resp.status(),
            site_resp.version(),
            site_resp.headers().get("location")
        );
    }

    #[test]
    fn youtube_cosmetic_css_preserves_honeypot_elements() {
        let engine = FilterEngine::new();
        let out = inject_cosmetic_style(
            "<html><head></head><body><div id=\"player-ads\"></div></body></html>",
            "https://www.youtube.com/watch?v=bPej-dYlDDs",
            "www.youtube.com",
            &engine,
            "obtest2",
        );
        let lower = out.to_ascii_lowercase();
        assert!(
            !lower.contains("#player-ads")
                && !lower.contains(".video-ads")
                && !lower.contains(".ytp-ad-module")
                && !lower.contains("/__omniblock__/adguard-popupblocker.js")
                && !lower.contains("data-omniblock-cosmetic"),
            "YouTube honeypot containers and synthetic DOM script URLs must NOT appear: {lower}"
        );
        assert!(
            lower.contains("ytd-ad-slot-renderer")
                && lower.contains("shopping_panel")
                && lower.contains("__omniblockytshield")
                && !lower.contains("__omniblockbypass")
                && lower.contains("currentscript.remove"),
            "YouTube ad/shopping CSS, dedicated yt_adblock shield (without generic adblock_bypass double-patching), and self-cleaning inline script should be present"
        );
    }

    #[tokio::test]
    async fn youtube_bait_stubs_return_200_ok_even_when_doubleclick_blocked() {
        let mut fs = FilterSet::new(false);
        fs.add_filter_list(
            "||doubleclick.net^\n||googlesyndication.com^\n||redirect-test.example.com/ad.js$script,redirect=noopjs\n".to_string(),
            ParseOptions::default(),
        );
        let engine = Arc::new(FilterEngine::new());
        engine.swap(Engine::new_with_filter_set(fs));

        let ca_dir = std::env::temp_dir().join(format!(
            "omniblock_yt_bait_test_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let ca_manager = Arc::new(CaManager::load_or_create(&ca_dir).expect("init ca"));
        let flags = Arc::new(parking_lot::RwLock::new(ProxyRuntimeFlags {
            https_filter: false,
            ca_trusted: false,
            cosmetic_filter: true,
            ad_block: true,
            anti_tracker: true,
            malware_block: true,
            anti_fingerprint: true,
            system_mode_enabled: true,
            scope_desktop: true,
            scope_games: true,
            scope_browsers: true,
            scope_system: true,
            ..Default::default()
        }));

        let handle = start_proxy(
            engine,
            Arc::new(ParentalGuard::new()),
            ca_manager,
            flags,
            Arc::new(|_, _, _, _, _, _| {}),
        )
        .expect("start proxy");

        // 1. static.doubleclick.net/instream/ad_status.js -> 200 OK with google_ad_status = 1
        let mut cli1 = TcpStream::connect(("127.0.0.1", handle.port))
            .await
            .expect("connect 1");
        cli1.write_all(
            b"GET http://static.doubleclick.net/instream/ad_status.js HTTP/1.1\r\nHost: static.doubleclick.net\r\nReferer: https://www.youtube.com/watch?v=bPej-dYlDDs\r\nConnection: close\r\n\r\n",
        )
        .await
        .expect("write 1");
        let mut buf1 = Vec::new();
        cli1.read_to_end(&mut buf1).await.expect("read 1");
        let s1 = String::from_utf8_lossy(&buf1);
        assert!(
            s1.contains("200 OK") && s1.contains("window.google_ad_status = 1"),
            "Expected 200 OK ad_status stub, got: {s1}"
        );

        // 2. googleads.g.doubleclick.net/pagead/id from youtube -> 200 OK with {}
        let mut cli2 = TcpStream::connect(("127.0.0.1", handle.port))
            .await
            .expect("connect 2");
        cli2.write_all(
            b"GET http://googleads.g.doubleclick.net/pagead/id HTTP/1.1\r\nHost: googleads.g.doubleclick.net\r\nReferer: https://www.youtube.com/watch?v=bPej-dYlDDs\r\nConnection: close\r\n\r\n",
        )
        .await
        .expect("write 2");
        let mut buf2 = Vec::new();
        cli2.read_to_end(&mut buf2).await.expect("read 2");
        let s2 = String::from_utf8_lossy(&buf2);
        assert!(
            s2.contains("200 OK") && s2.contains("{}"),
            "Expected 200 OK pagead/id JSON stub, got: {s2}"
        );

        // 3. pagead2.googlesyndication.com/pagead/js/adsbygoogle.js -> 200 OK uBO adsbygoogle stub
        let mut cli3 = TcpStream::connect(("127.0.0.1", handle.port))
            .await
            .expect("connect 3");
        cli3.write_all(
            b"GET http://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js HTTP/1.1\r\nHost: pagead2.googlesyndication.com\r\nReferer: https://news.example.com/\r\nConnection: close\r\n\r\n",
        )
        .await
        .expect("write 3");
        let mut buf3 = Vec::new();
        cli3.read_to_end(&mut buf3).await.expect("read 3");
        let s3 = String::from_utf8_lossy(&buf3);
        assert!(
            s3.contains("200 OK") && s3.contains("adsbygoogle"),
            "Expected 200 OK uBO adsbygoogle.js stub, got: {s3}"
        );

        // 4. $redirect=noopjs rule -> 200 OK uBO noop.js stub instead of 403 + CORS header
        let mut cli4 = TcpStream::connect(("127.0.0.1", handle.port))
            .await
            .expect("connect 4");
        cli4.write_all(
            b"GET http://redirect-test.example.com/ad.js HTTP/1.1\r\nHost: redirect-test.example.com\r\nOrigin: https://www.youtube.com\r\nAccept: */*\r\nConnection: close\r\n\r\n",
        )
        .await
        .expect("write 4");
        let mut buf4 = Vec::new();
        cli4.read_to_end(&mut buf4).await.expect("read 4");
        let s4 = String::from_utf8_lossy(&buf4);
        let s4_low = s4.to_ascii_lowercase();
        assert!(
            s4.contains("200 OK")
                && s4_low.contains("access-control-allow-origin: https://www.youtube.com")
                && !s4.contains("403 Forbidden"),
            "Expected 200 OK $redirect=noopjs stub with CORS, got: {s4}"
        );

        // 5. Empty POST must preserve Content-Length: 0 (no upstream 411 Length Required)
        let up_post = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind post up");
        let up_post_port = up_post.local_addr().expect("up post addr").port();
        tokio::spawn(async move {
            if let Ok((mut s, _)) = up_post.accept().await {
                let mut rbuf = [0u8; 2048];
                let n = s.read(&mut rbuf).await.unwrap_or(0);
                let req_str = String::from_utf8_lossy(&rbuf[..n]).to_ascii_lowercase();
                let resp = if req_str.contains("content-length: 0") {
                    "HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n"
                } else {
                    "HTTP/1.1 411 Length Required\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                };
                let _ = s.write_all(resp.as_bytes()).await;
            }
        });
        let mut cli5 = TcpStream::connect(("127.0.0.1", handle.port))
            .await
            .expect("connect 5");
        let post_req = format!(
            "POST http://127.0.0.1:{up_post_port}/api/stats/atr HTTP/1.1\r\nHost: 127.0.0.1:{up_post_port}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        );
        cli5.write_all(post_req.as_bytes()).await.expect("write 5");
        let mut buf5 = Vec::new();
        cli5.read_to_end(&mut buf5).await.expect("read 5");
        let s5 = String::from_utf8_lossy(&buf5);
        assert!(
            s5.contains("204 No Content") && !s5.contains("411"),
            "Empty POST must forward Content-Length: 0 instead of triggering 411, got: {s5}"
        );

        handle.stop();
        let _ = std::fs::remove_dir_all(ca_dir);
    }

    #[tokio::test]
    async fn happy_eyeballs_and_authority_parser_handle_dead_first_ip() {
        assert_eq!(
            split_authority_host_port("example.com:8443", 443),
            ("example.com".to_string(), 8443)
        );
        assert_eq!(
            split_authority_host_port("[::1]:8443", 443),
            ("[::1]".to_string(), 8443)
        );

        let live = TcpListener::bind("127.0.0.1:0").await.expect("bind live");
        let live_addr = live.local_addr().expect("live addr");
        tokio::spawn(async move {
            let _ = live.accept().await;
        });

        let addrs = vec![
            // 192.0.2.1 (TEST-NET-1, non-routable / silent drop) -> must not stall 2nd live IP
            SocketAddr::from(([192, 0, 2, 1], 443)),
            live_addr,
        ];
        let start = Instant::now();
        let stream = connect_happy_eyeballs(&addrs, Duration::from_secs(3))
            .await
            .expect("Happy Eyeballs must succeed on live 2nd IP");
        drop(stream);
        assert!(
            start.elapsed() < Duration::from_secs(2),
            "Happy Eyeballs took too long: {:?}",
            start.elapsed()
        );
    }

    #[tokio::test]
    async fn mitm_http2_self_heals_via_graceful_shutdown_to_direct_tunnel() {
        use base64::Engine as _;
        use hyper_util::rt::TokioExecutor;
        use rcgen::{CertificateParams, KeyPair};
        use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
        use std::sync::atomic::AtomicBool;

        #[allow(deprecated)]
        let provider = Arc::new(rustls::crypto::ring::default_provider());

        // 1. Upstream HTTPS server dengan sertifikat self-signed yang tidak dipercaya client MITM proxy
        //    (mensimulasikan error TLS/untrusted/cert-pinning pada website nyata).
        let up_key = KeyPair::generate().expect("up key");
        let mut up_params =
            CertificateParams::new(vec!["selfsigned.omniblock.test".to_string()]).expect("params");
        up_params.distinguished_name = rcgen::DistinguishedName::new();
        let up_cert = up_params.self_signed(&up_key).expect("self sign");
        let up_cfg = rustls::ServerConfig::builder_with_provider(provider.clone())
            .with_safe_default_protocol_versions()
            .expect("versions")
            .with_no_client_auth()
            .with_single_cert(
                vec![CertificateDer::from(up_cert.der().to_vec())],
                PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(up_key.serialize_der())),
            )
            .expect("up server cfg");
        let up_acceptor = TlsAcceptor::from(Arc::new(up_cfg));
        let upstream = TcpListener::bind("127.0.0.1:0").await.expect("bind up");
        let up_port = upstream.local_addr().expect("up addr").port();

        tokio::spawn(async move {
            loop {
                let Ok((sock, _)) = upstream.accept().await else {
                    break;
                };
                let acc = up_acceptor.clone();
                tokio::spawn(async move {
                    if let Ok(mut tls) = acc.accept(sock).await {
                        let mut buf = [0u8; 2048];
                        let _ = tls.read(&mut buf).await;
                        let _ = tls
                            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 9\r\nConnection: close\r\n\r\nDIRECT_OK")
                            .await;
                    }
                });
            }
        });

        let ca_dir = std::env::temp_dir().join(format!(
            "omniblock_mitm_heal_test_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let ca_mgr = Arc::new(CaManager::load_or_create(&ca_dir).expect("init ca"));

        let mitm_bypass_cache = Arc::new(DashSet::new());
        let bypass_redirected = Arc::new(DashSet::new());
        let doh_resolver = Arc::new(DohDnsResolver::new());
        let http_client = reqwest::Client::builder().no_proxy().build().unwrap();
        let retry_client = reqwest::Client::builder()
            .no_proxy()
            .http1_only()
            .build()
            .unwrap();
        let rustls_client = reqwest::Client::builder()
            .no_proxy()
            .use_rustls_tls()
            .http1_only()
            .build()
            .unwrap();

        let (c_io, s_io) = tokio::io::duplex(65536);
        let cfg = ca_mgr
            .server_config_for_host("127.0.0.1")
            .expect("leaf cfg");
        let acceptor = TlsAcceptor::from(cfg);
        let bypass_clone = mitm_bypass_cache.clone();
        let eng2 = Arc::new(FilterEngine::new());
        let fl2 = Arc::new(parking_lot::RwLock::new(ProxyRuntimeFlags::default()));
        let auth = format!("127.0.0.1:{up_port}");

        tokio::spawn(async move {
            if let Ok(tls) = acceptor.accept(s_io).await {
                let notify = Arc::new(Notify::new());
                let notify_h = notify.clone();
                let builder = auto::Builder::new(TokioExecutor::new());
                let fut = builder.serve_connection(
                    TokioIo::new(tls),
                    service_fn(move |inner_req| {
                        handle_mitm_http(
                            inner_req,
                            "127.0.0.1".to_string(),
                            auth.clone(),
                            ClientIdentity::default(),
                            eng2.clone(),
                            Arc::new(ParentalGuard::new()),
                            fl2.clone(),
                            Arc::new(|_, _, _, _, _, _| {}),
                            http_client.clone(),
                            retry_client.clone(),
                            rustls_client.clone(),
                            doh_resolver.clone(),
                            bypass_clone.clone(),
                            bypass_redirected.clone(),
                            notify_h.clone(),
                        )
                    }),
                );
                tokio::pin!(fut);
                tokio::select! {
                    _ = notify.notified() => {
                        fut.as_mut().graceful_shutdown();
                        let _ = tokio::time::timeout(Duration::from_millis(500), &mut fut).await;
                    }
                    _ = &mut fut => {}
                }
            }
        });

        let b64: String = ca_mgr
            .cert_pem()
            .lines()
            .filter(|l| !l.starts_with("-----"))
            .map(str::trim)
            .collect();
        let ca_der = base64::engine::general_purpose::STANDARD
            .decode(b64)
            .expect("decode ca pem");
        let mut root_store = rustls::RootCertStore::empty();
        root_store
            .add(CertificateDer::from(ca_der))
            .expect("add ca root");

        let mut cli_tls_cfg = rustls::ClientConfig::builder_with_provider(provider)
            .with_safe_default_protocol_versions()
            .expect("cli versions")
            .with_root_certificates(root_store)
            .with_no_client_auth();
        cli_tls_cfg.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
        let connector = tokio_rustls::TlsConnector::from(Arc::new(cli_tls_cfg));
        let server_name = rustls::pki_types::ServerName::try_from("127.0.0.1").unwrap();
        let cli_tls = connector
            .connect(server_name, c_io)
            .await
            .expect("client TLS to MITM");

        let (mut sender, conn) = hyper::client::conn::http2::Builder::new(TokioExecutor::new())
            .handshake(TokioIo::new(cli_tls))
            .await
            .expect("h2 handshake");
        let conn_closed = Arc::new(AtomicBool::new(false));
        let conn_closed_flag = conn_closed.clone();
        tokio::spawn(async move {
            let _ = conn.await;
            conn_closed_flag.store(true, AtomicOrdering::SeqCst);
        });

        let req = Request::builder()
            .method(Method::GET)
            .uri("/hello")
            .header("accept", "text/html")
            .body(full_body(Bytes::new()))
            .unwrap();
        let resp = sender.send_request(req).await.expect("send h2 req");
        assert_eq!(resp.status(), StatusCode::TEMPORARY_REDIRECT);
        assert!(mitm_bypass_cache.contains("127.0.0.1"));
        tokio::time::sleep(Duration::from_millis(120)).await;
        assert!(
            conn_closed.load(AtomicOrdering::SeqCst),
            "HTTP/2 MITM connection MUST be shut down via GOAWAY after failure"
        );

        let _ = std::fs::remove_dir_all(ca_dir);
    }

    #[test]
    fn top_level_navigation_uses_self_source_so_third_party_rules_do_not_block_links() {
        let mut fs = FilterSet::new(false);
        fs.add_filter_list(
            "||shrinkearn.com^$third-party\n||malware.example^$all\n||strict-doc.example^$document\n"
                .to_string(),
            ParseOptions::default(),
        );
        let engine = FilterEngine::new();
        engine.swap(Engine::new_with_filter_set(fs));

        // 1. Klik link lintas situs (Sec-Fetch-Dest: document + Referer) -> diizinkan
        let mut doc_hdrs = hyper::HeaderMap::new();
        doc_hdrs.insert("sec-fetch-dest", "document".parse().unwrap());
        doc_hdrs.insert("sec-fetch-mode", "navigate".parse().unwrap());
        doc_hdrs.insert("referer", "https://www.ovagames.com/".parse().unwrap());
        let doc_type = infer_request_type(&doc_hdrs, "/full");
        assert_eq!(doc_type, "document");
        let doc_url = "https://shrinkearn.com/full?api=x&type=2";
        let doc_src = resolve_filter_source(doc_type, &doc_hdrs, doc_url);
        assert_eq!(doc_src, doc_url);
        assert!(
            !engine
                .check_url(doc_url, doc_src, doc_type)
                .unwrap()
                .matched
        );

        // 2. Navigasi tanpa Sec-Fetch-Dest tetapi Sec-Fetch-Mode: navigate -> tetap document & diizinkan
        let mut nav_hdrs = hyper::HeaderMap::new();
        nav_hdrs.insert("sec-fetch-mode", "navigate".parse().unwrap());
        nav_hdrs.insert("referer", "https://www.ovagames.com/".parse().unwrap());
        let nav_type = infer_request_type(&nav_hdrs, "/full");
        assert_eq!(nav_type, "document");
        let nav_src = resolve_filter_source(nav_type, &nav_hdrs, doc_url);
        assert!(
            !engine
                .check_url(doc_url, nav_src, nav_type)
                .unwrap()
                .matched
        );

        // 3. Fallback klien lama tanpa Fetch Metadata tetapi Accept: text/html -> document & diizinkan
        let mut legacy_hdrs = hyper::HeaderMap::new();
        legacy_hdrs.insert("accept", "text/html,application/xhtml+xml".parse().unwrap());
        legacy_hdrs.insert("referer", "https://www.ovagames.com/".parse().unwrap());
        let legacy_type = infer_request_type(&legacy_hdrs, "/full");
        assert_eq!(legacy_type, "document");
        let legacy_src = resolve_filter_source(legacy_type, &legacy_hdrs, doc_url);
        assert!(
            !engine
                .check_url(doc_url, legacy_src, legacy_type)
                .unwrap()
                .matched
        );

        // 4. Subresource pihak ketiga (iframe/script/image/fetch) tetap diblokir
        for (dest, path, expected_type) in [
            ("iframe", "/embed", "subdocument"),
            ("script", "/ad.js", "script"),
            ("image", "/banner.png", "image"),
            ("empty", "/api/track", "other"),
        ] {
            let mut h = hyper::HeaderMap::new();
            h.insert("sec-fetch-dest", dest.parse().unwrap());
            h.insert("sec-fetch-mode", "no-cors".parse().unwrap());
            h.insert("referer", "https://www.ovagames.com/".parse().unwrap());
            let rt = infer_request_type(&h, path);
            assert_eq!(rt, expected_type);
            let url = format!("https://shrinkearn.com{path}");
            let src = resolve_filter_source(rt, &h, &url);
            assert_eq!(src, "https://www.ovagames.com/");
            assert!(
                engine.check_url(&url, src, rt).unwrap().matched,
                "3p {rt} must stay blocked"
            );
        }

        // 5. Aturan $all dan $document eksplisit (malware/phishing) tetap memblokir navigasi dokumen
        for blocked_url in ["https://malware.example/", "https://strict-doc.example/"] {
            assert!(
                engine
                    .check_url(blocked_url, blocked_url, "document")
                    .unwrap()
                    .matched,
                "{blocked_url} must remain blocked on top-level navigation"
            );
        }
    }

    #[test]
    fn meta_social_injection_uses_dedicated_shield_for_facebook_and_instagram() {
        let engine = FilterEngine::new();
        let html = "<!doctype html><html><head><title>Meta</title></head><body></body></html>";

        let fb = inject_cosmetic_style(
            html,
            "https://www.facebook.com/",
            "www.facebook.com",
            &engine,
            "fbnonce",
        );
        assert!(
            fb.contains("__omniblockMetaShield")
                && fb.contains("data-ob-meta-ad")
                && fb.contains("nonce=\"fbnonce\"")
                && !fb.contains("__omniblockBypass")
                && fb.contains("currentScript.remove"),
            "Facebook HTML must inject dedicated meta_adblock.js + CSS without generic adblock_bypass"
        );

        let ig = inject_cosmetic_style(
            html,
            "https://www.instagram.com/",
            "www.instagram.com",
            &engine,
            "ignonce",
        );
        assert!(
            ig.contains("__omniblockMetaShield")
                && ig.contains("article[data-ob-meta-ad")
                && ig.contains("nonce=\"ignonce\"")
                && !ig.contains("__omniblockBypass")
                && ig.contains("currentScript.remove"),
            "Instagram HTML must inject dedicated meta_adblock.js + CSS without generic adblock_bypass"
        );
    }

    #[tokio::test]
    async fn proxy_enforces_parental_blocks_even_when_adblock_flags_are_off() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};

        let dir = std::env::temp_dir().join(format!(
            "omniblock_proxy_parental_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let ca_dir = dir.join("ca");
        let p_cache = dir.join("parental_cache");
        std::fs::create_dir_all(&p_cache).expect("parental cache");
        let conn = crate::db::init_db(&dir.join("test.db")).expect("db init");
        let guard = Arc::new(ParentalGuard::new());
        crate::parental::save_parental_config(
            &conn,
            &guard,
            &crate::parental::ParentalConfigInput {
                enabled: true,
                block_facebook: true,
                block_twitter_x: true,
                block_adult: true,
                custom_block_domains: String::new(),
                allow_domains: String::new(),
            },
            None,
        )
        .expect("enable parental");
        crate::parental::rebuild_parental_guard(&conn, &p_cache, &guard).expect("rebuild");

        let engine = Arc::new(FilterEngine::new());
        let ca_manager = Arc::new(CaManager::load_or_create(&ca_dir).expect("ca"));
        let flags = Arc::new(parking_lot::RwLock::new(ProxyRuntimeFlags {
            language: "id".to_string(),
            ..Default::default()
        }));
        let recorded = Arc::new(parking_lot::Mutex::new(Vec::<(String, String)>::new()));
        let rec_cb = recorded.clone();
        let handle = start_proxy(
            engine,
            guard,
            ca_manager,
            flags,
            Arc::new(move |cat, dom, _, _, blocked, _| {
                if blocked {
                    rec_cb.lock().push((cat.to_string(), dom.to_string()));
                }
            }),
        )
        .expect("start_proxy");

        for target in [
            "www.facebook.com:443",
            "static.xx.fbcdn.net:443",
            "x.com:443",
            "mobile.twitter.com:443",
            "pornhub.com:443",
        ] {
            let mut s = TcpStream::connect(("127.0.0.1", handle.port))
                .await
                .expect("connect");
            let req = format!("CONNECT {target} HTTP/1.1\r\nHost: {target}\r\n\r\n");
            s.write_all(req.as_bytes()).await.expect("write");
            let mut buf = vec![0u8; 1024];
            let n = s.read(&mut buf).await.expect("read");
            let txt = String::from_utf8_lossy(&buf[..n]);
            assert!(
                txt.contains("403 Forbidden") && txt.contains("Parental Control"),
                "Expected parental 403 for {target}, got: {txt}"
            );
        }

        // Plain HTTP document visit returns styled HTML parental block page
        let mut s = TcpStream::connect(("127.0.0.1", handle.port))
            .await
            .expect("connect http");
        let http_req = "GET http://bokep.id/ HTTP/1.1\r\nHost: bokep.id\r\nAccept: text/html\r\nConnection: close\r\n\r\n";
        s.write_all(http_req.as_bytes()).await.expect("write http");
        let mut buf = Vec::new();
        s.read_to_end(&mut buf).await.expect("read http");
        let txt = String::from_utf8_lossy(&buf);
        assert!(
            txt.contains("403 Forbidden")
                && txt.contains("text/html")
                && txt.contains("Situs ini diblokir")
                && txt.contains("bokep.id"),
            "Expected parental HTML block page for bokep.id, got: {txt}"
        );

        let hits = recorded.lock();
        assert_eq!(hits.len(), 6);
        assert!(hits.iter().all(|(cat, _)| cat == "parental"));
        drop(hits);

        handle.stop();
        drop(conn);
        let _ = std::fs::remove_dir_all(dir);
    }
}
