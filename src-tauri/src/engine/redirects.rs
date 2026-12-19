//! Pemetaan resource `$redirect=` resmi dari `uBlock0.chromium/web_accessible_resources/`
//! agar permintaan iklan yang diblokir atau memiliki opsi `$redirect=` dapat dibalas
//! dengan stub 200 OK kompatibel alih-alih HTTP 403 error yang memicu detektor anti-adblock.

use adblock::resources::{MimeType, Resource, ResourceType};
use base64::{engine::Engine as _, prelude::BASE64_STANDARD};

/// Mengonversi seluruh redirect stub `uBlock0.chromium/web_accessible_resources/` ke `Resource`
/// milik `adblock-rust` sehingga aturan `$redirect=` dan `$redirect-rule=` diselesaikan otomatis oleh engine.
pub fn build_uasset_resources() -> Vec<Resource> {
    let entries: &[(&str, &[&str], MimeType, &[u8])] = &[
        (
            "noop.js",
            &["noopjs", "empty.js", "empty"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/noop.js"),
        ),
        (
            "noop.json",
            &["noopjson"],
            MimeType::ApplicationJson,
            include_bytes!("../../resources/uassets/war/noop.json"),
        ),
        (
            "noop.css",
            &["noopcss"],
            MimeType::TextCss,
            include_bytes!("../../resources/uassets/war/noop.css"),
        ),
        (
            "noop.html",
            &["noophtml", "noopframe", "empty.html"],
            MimeType::TextHtml,
            include_bytes!("../../resources/uassets/war/noop.html"),
        ),
        (
            "noop.txt",
            &["nooptext"],
            MimeType::TextPlain,
            include_bytes!("../../resources/uassets/war/noop.txt"),
        ),
        (
            "1x1.gif",
            &["1x1-transparent.gif"],
            MimeType::ImageGif,
            include_bytes!("../../resources/uassets/war/1x1.gif"),
        ),
        (
            "2x2.png",
            &["2x2-transparent.png"],
            MimeType::ImagePng,
            include_bytes!("../../resources/uassets/war/2x2.png"),
        ),
        (
            "3x2.png",
            &["3x2-transparent.png"],
            MimeType::ImagePng,
            include_bytes!("../../resources/uassets/war/3x2.png"),
        ),
        (
            "32x32.png",
            &["32x32-transparent.png"],
            MimeType::ImagePng,
            include_bytes!("../../resources/uassets/war/32x32.png"),
        ),
        (
            "noop-0.1s.mp3",
            &["noopmp3-0.1s"],
            MimeType::AudioMp3,
            include_bytes!("../../resources/uassets/war/noop-0.1s.mp3"),
        ),
        (
            "noop-0.5s.mp3",
            &["noopmp3-0.5s"],
            MimeType::AudioMp3,
            include_bytes!("../../resources/uassets/war/noop-0.5s.mp3"),
        ),
        (
            "noop-1s.mp4",
            &["noopmp4-1s"],
            MimeType::VideoMp4,
            include_bytes!("../../resources/uassets/war/noop-1s.mp4"),
        ),
        (
            "noop-vast2.xml",
            &["noopvast2"],
            MimeType::TextXml,
            include_bytes!("../../resources/uassets/war/noop-vast2.xml"),
        ),
        (
            "noop-vast3.xml",
            &["noopvast3"],
            MimeType::TextXml,
            include_bytes!("../../resources/uassets/war/noop-vast3.xml"),
        ),
        (
            "noop-vast4.xml",
            &["noopvast4"],
            MimeType::TextXml,
            include_bytes!("../../resources/uassets/war/noop-vast4.xml"),
        ),
        (
            "noop-vmap1.xml",
            &["noopvmap1"],
            MimeType::TextXml,
            include_bytes!("../../resources/uassets/war/noop-vmap1.xml"),
        ),
        (
            "doubleclick_instream_ad_status.js",
            &["doubleclick.net/instream/ad_status.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/doubleclick_instream_ad_status.js"),
        ),
        (
            "googlesyndication_adsbygoogle.js",
            &["googlesyndication.com/pagead/js/adsbygoogle.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/googlesyndication_adsbygoogle.js"),
        ),
        (
            "google-ima.js",
            &["ima3.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/google-ima.js"),
        ),
        (
            "google-ima-dai.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/google-ima-dai.js"),
        ),
        (
            "googletagservices_gpt.js",
            &["googletagservices.com/tag/js/gpt.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/googletagservices_gpt.js"),
        ),
        (
            "googletagmanager_gtm.js",
            &["googletagmanager.com/gtm.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/googletagmanager_gtm.js"),
        ),
        (
            "google-analytics_analytics.js",
            &["google-analytics.com/analytics.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/google-analytics_analytics.js"),
        ),
        (
            "google-analytics_ga.js",
            &["google-analytics.com/ga.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/google-analytics_ga.js"),
        ),
        (
            "google-analytics_cx_api.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/google-analytics_cx_api.js"),
        ),
        (
            "google-analytics_inpage_linkid.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/google-analytics_inpage_linkid.js"),
        ),
        (
            "amazon_ads.js",
            &["amazon-adsystem.com/aax2/amzn_ads.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/amazon_ads.js"),
        ),
        (
            "amazon_apstag.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/amazon_apstag.js"),
        ),
        (
            "ampproject_v0.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/ampproject_v0.js"),
        ),
        (
            "adthrive_abd.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/adthrive_abd.js"),
        ),
        (
            "chartbeat.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/chartbeat.js"),
        ),
        (
            "fingerprint2.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/fingerprint2.js"),
        ),
        (
            "fingerprint3.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/fingerprint3.js"),
        ),
        (
            "freestar_pubfig.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/freestar_pubfig.js"),
        ),
        (
            "hd-main.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/hd-main.js"),
        ),
        (
            "nitropay_ads.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/nitropay_ads.js"),
        ),
        (
            "nobab2.js",
            &["nobab.js", "bab-defuser.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/nobab2.js"),
        ),
        (
            "noeval.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/noeval.js"),
        ),
        (
            "noeval-silent.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/noeval-silent.js"),
        ),
        (
            "nofab.js",
            &["fuckadblock.js-3.2.0"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/nofab.js"),
        ),
        (
            "optimizely.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/optimizely.js"),
        ),
        (
            "outbrain-widget.js",
            &["widgets.outbrain.com/outbrain.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/outbrain-widget.js"),
        ),
        (
            "piano-analytics.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/piano-analytics.js"),
        ),
        (
            "popads.js",
            &["popads.net/popads.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/popads.js"),
        ),
        (
            "popads-dummy.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/popads-dummy.js"),
        ),
        (
            "prebid-ads.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/prebid-ads.js"),
        ),
        (
            "scorecardresearch_beacon.js",
            &["scorecardresearch.com/beacon.js"],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/scorecardresearch_beacon.js"),
        ),
        (
            "sensors-analytics.js",
            &[],
            MimeType::ApplicationJavascript,
            include_bytes!("../../resources/uassets/war/sensors-analytics.js"),
        ),
    ];

    entries
        .iter()
        .map(|(name, aliases, mime, bytes)| Resource {
            name: (*name).to_string(),
            aliases: aliases.iter().map(|a| (*a).to_string()).collect(),
            kind: ResourceType::Mime(mime.clone()),
            content: BASE64_STANDARD.encode(bytes),
            dependencies: Vec::new(),
            permission: Default::default(),
        })
        .collect()
}

/// Mendekode hasil `BlockerResult.redirect` (format `data:<mime>;base64,...`) maupun nama resource langsung.
pub fn resolve_redirect_payload(val: &str) -> Option<(String, Vec<u8>)> {
    if let Some(rest) = val.strip_prefix("data:") {
        if let Some((meta, b64)) = rest.split_once(";base64,") {
            if let Ok(decoded) = BASE64_STANDARD.decode(b64.trim()) {
                let ct = if meta.is_empty() {
                    "application/octet-stream".to_string()
                } else if meta.starts_with("text/")
                    || meta.contains("javascript")
                    || meta.contains("json")
                    || meta.contains("xml")
                {
                    format!("{meta}; charset=utf-8")
                } else {
                    meta.to_string()
                };
                return Some((ct, decoded));
            }
        }
    }
    lookup_redirect_resource(val).map(|(ct, bytes)| (ct.to_string(), bytes.to_vec()))
}

pub fn lookup_redirect_resource(name: &str) -> Option<(&'static str, &'static [u8])> {
    let key = name.trim().to_ascii_lowercase();
    match key.as_str() {
        "noop.js" | "noopjs" | "empty.js" | "empty" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop.js"),
        )),
        "noop.json" | "noopjson" => Some((
            "application/json; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop.json"),
        )),
        "noop.css" | "noopcss" => Some((
            "text/css; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop.css"),
        )),
        "noop.html" | "noophtml" | "noopframe" | "empty.html" => Some((
            "text/html; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop.html"),
        )),
        "noop.txt" | "nooptext" => Some((
            "text/plain; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop.txt"),
        )),
        "1x1.gif" | "1x1-transparent.gif" => Some((
            "image/gif",
            include_bytes!("../../resources/uassets/war/1x1.gif"),
        )),
        "2x2.png" | "2x2-transparent.png" => Some((
            "image/png",
            include_bytes!("../../resources/uassets/war/2x2.png"),
        )),
        "3x2.png" | "3x2-transparent.png" => Some((
            "image/png",
            include_bytes!("../../resources/uassets/war/3x2.png"),
        )),
        "32x32.png" | "32x32-transparent.png" => Some((
            "image/png",
            include_bytes!("../../resources/uassets/war/32x32.png"),
        )),
        "noop-0.1s.mp3" | "noopmp3-0.1s" => Some((
            "audio/mpeg",
            include_bytes!("../../resources/uassets/war/noop-0.1s.mp3"),
        )),
        "noop-0.5s.mp3" | "noopmp3-0.5s" => Some((
            "audio/mpeg",
            include_bytes!("../../resources/uassets/war/noop-0.5s.mp3"),
        )),
        "noop-1s.mp4" | "noopmp4-1s" => Some((
            "video/mp4",
            include_bytes!("../../resources/uassets/war/noop-1s.mp4"),
        )),
        "noop-vast2.xml" | "noopvast2" => Some((
            "application/xml; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop-vast2.xml"),
        )),
        "noop-vast3.xml" | "noopvast3" => Some((
            "application/xml; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop-vast3.xml"),
        )),
        "noop-vast4.xml" | "noopvast4" => Some((
            "application/xml; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop-vast4.xml"),
        )),
        "noop-vmap1.xml" | "noopvmap1" => Some((
            "application/xml; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noop-vmap1.xml"),
        )),
        "doubleclick_instream_ad_status.js" | "doubleclick.net/instream/ad_status.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/doubleclick_instream_ad_status.js"),
        )),
        "googlesyndication_adsbygoogle.js" | "googlesyndication.com/pagead/js/adsbygoogle.js" => {
            Some((
                "application/javascript; charset=utf-8",
                include_bytes!("../../resources/uassets/war/googlesyndication_adsbygoogle.js"),
            ))
        }
        "google-ima.js" | "ima3.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/google-ima.js"),
        )),
        "google-ima-dai.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/google-ima-dai.js"),
        )),
        "googletagservices_gpt.js" | "googletagservices.com/tag/js/gpt.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/googletagservices_gpt.js"),
        )),
        "googletagmanager_gtm.js" | "googletagmanager.com/gtm.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/googletagmanager_gtm.js"),
        )),
        "google-analytics_analytics.js" | "google-analytics.com/analytics.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/google-analytics_analytics.js"),
        )),
        "google-analytics_ga.js" | "google-analytics.com/ga.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/google-analytics_ga.js"),
        )),
        "google-analytics_cx_api.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/google-analytics_cx_api.js"),
        )),
        "google-analytics_inpage_linkid.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/google-analytics_inpage_linkid.js"),
        )),
        "amazon_ads.js" | "amazon-adsystem.com/aax2/amzn_ads.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/amazon_ads.js"),
        )),
        "amazon_apstag.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/amazon_apstag.js"),
        )),
        "ampproject_v0.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/ampproject_v0.js"),
        )),
        "adthrive_abd.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/adthrive_abd.js"),
        )),
        "chartbeat.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/chartbeat.js"),
        )),
        "fingerprint2.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/fingerprint2.js"),
        )),
        "fingerprint3.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/fingerprint3.js"),
        )),
        "freestar_pubfig.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/freestar_pubfig.js"),
        )),
        "hd-main.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/hd-main.js"),
        )),
        "nitropay_ads.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/nitropay_ads.js"),
        )),
        "nobab2.js" | "nobab.js" | "bab-defuser.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/nobab2.js"),
        )),
        "noeval.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noeval.js"),
        )),
        "noeval-silent.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/noeval-silent.js"),
        )),
        "nofab.js" | "fuckadblock.js-3.2.0" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/nofab.js"),
        )),
        "optimizely.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/optimizely.js"),
        )),
        "outbrain-widget.js" | "widgets.outbrain.com/outbrain.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/outbrain-widget.js"),
        )),
        "piano-analytics.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/piano-analytics.js"),
        )),
        "popads.js" | "popads.net/popads.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/popads.js"),
        )),
        "popads-dummy.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/popads-dummy.js"),
        )),
        "prebid-ads.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/prebid-ads.js"),
        )),
        "scorecardresearch_beacon.js" | "scorecardresearch.com/beacon.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/scorecardresearch_beacon.js"),
        )),
        "sensors-analytics.js" => Some((
            "application/javascript; charset=utf-8",
            include_bytes!("../../resources/uassets/war/sensors-analytics.js"),
        )),
        _ => None,
    }
}
