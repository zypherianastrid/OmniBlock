// OmniBlock Facebook & Instagram Stealth Ad Blocker (MAIN world)
// Blokir iklan bersponsor Facebook (Feed, Sidebar/RightRail, Reels, Marketplace, Video, Search)
// dan Instagram (Feed, Reels, Stories, Explore) baik di level GraphQL/REST JSON maupun DOM anti-obfuscation.
(function initOmniBlockMeta() {
  var loc = window.location || {};
  var host = String(loc.hostname || '').toLowerCase();
  var isFacebook =
    host === 'facebook.com' ||
    host === 'www.facebook.com' ||
    host === 'web.facebook.com' ||
    host === 'm.facebook.com' ||
    host === 'mobile.facebook.com' ||
    host === 'touch.facebook.com' ||
    host === 'mbasic.facebook.com';
  var isInstagram =
    host === 'instagram.com' ||
    host === 'www.instagram.com' ||
    host === 'm.instagram.com';

  if (!isFacebook && !isInstagram) return;

  var path = String(loc.pathname || '').toLowerCase();
  // Jangan pernah menyentuh halaman autentikasi, keamanan, oauth, atau pemulihan akun
  if (
    /^\/(?:login|checkpoint|two_step_verification|recover|oauth|r\.php|accounts\/login|accounts\/emailsignup|accounts\/password|challenge)/.test(
      path,
    )
  ) {
    return;
  }

  if (window.__omniblockMetaShield) return;
  window.__omniblockMetaShield = true;

  var nativeMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var countedNodes = typeof WeakSet === 'function' ? new WeakSet() : null;
  var origFnToString = Function.prototype.toString;

  function reportBlocked(detail) {
    try {
      window.postMessage(
        {
          __omniblockEvent: 'blocked',
          category: 'ads',
          detail: String(detail || (isFacebook ? 'facebook-ad' : 'instagram-ad')).slice(0, 120),
        },
        '*',
      );
    } catch (_) {}
  }

  function reportNodeOnce(el, detail) {
    if (!el) return;
    if (countedNodes) {
      if (countedNodes.has(el)) return;
      countedNodes.add(el);
    }
    reportBlocked(detail);
  }

  function maskAsNative(wrapped, original) {
    if (!nativeMap || typeof wrapped !== 'function') return wrapped;
    try {
      var label = typeof original === 'function' ? origFnToString.call(original) : '';
      if (!label) label = 'function ' + (wrapped.name || '') + '() { [native code] }';
      nativeMap.set(wrapped, label);
    } catch (_) {}
    return wrapped;
  }

  try {
    var patchedToString = function toString() {
      if (nativeMap && nativeMap.has(this)) return nativeMap.get(this);
      return origFnToString.call(this);
    };
    maskAsNative(patchedToString, origFnToString);
    Function.prototype.toString = patchedToString;
  } catch (_) {}

  function isPaused() {
    var ds = document.documentElement && document.documentElement.dataset;
    return Boolean(ds && ds.omniblockPaused === '1');
  }

  // Label "Sponsored" lintas bahasa (ID, EN, MY, dll.) — dinormalisasi huruf kecil & tanpa karakter tak terlihat
  var SPONSORED_SET = {
    bersponsor: true,
    sponsored: true,
    iklan: true,
    ditaja: true,
    ad: true,
    anzeige: true,
    gesponsert: true,
    sponsorise: true,
    'sponsorisé': true,
    sponsorizzato: true,
    patrocinado: true,
    publicidad: true,
    'reklama': true,
    'реклама': true,
    'спонсорирано': true,
    'спонзорисано': true,
    'được tài trợ': true,
    '広告': true,
    '광고': true,
    '赞助内容': true,
    '贊助': true,
    sponsorlu: true,
    sponset: true,
    gesponsord: true,
    sponsrad: true,
    sponsorowane: true,
    sponsoreret: true,
    'sponzorováno': true,
    'sponzorované': true,
    sponzorirano: true,
    sponsorizat: true,
    'commandité': true,
    'χορηγούμενη': true,
    geborg: true,
    sponsoroitu: true,
    'maksettu kumppanuus': true,
    'may sponsor': true,
    'tautan pengiklan': true,
    'advertiser link': true,
  };

  var ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F]/g;

  // Subset kuat (tanpa kata pendek ambigu "ad"/"iklan") untuk fallback non-<article>
  var SPONSORED_STRONG_SET = Object.assign({}, SPONSORED_SET);
  delete SPONSORED_STRONG_SET.ad;
  delete SPONSORED_STRONG_SET.iklan;

  function normalizeLabel(raw) {
    return String(raw || '')
      .replace(ZERO_WIDTH_RE, '')
      .replace(/\s+/g, ' ')
      .replace(/[·•.,:]+$/g, '')
      .replace(/^[·•.,:]+/g, '')
      .trim()
      .toLowerCase();
  }

  function isSponsoredExact(text, strongOnly, allowCollapsedSpaces) {
    var set = strongOnly ? SPONSORED_STRONG_SET : SPONSORED_SET;
    var norm = normalizeLabel(text);
    if (!norm || norm.length > 64) return false;
    if (set[norm]) return true;
    // Facebook sering menggabungkan "Bersponsor ·" atau "Bersponsor · Publik"
    var first = norm.split(/\s*[·•\u00b7]\s*/)[0].trim();
    if (first && first.length <= 28 && set[first]) return true;
    if (allowCollapsedSpaces) {
      var compact = first.replace(/\s+/g, '');
      if (compact && compact.length <= 24 && set[compact]) return true;
    }
    return false;
  }

  function isMetaApiUrl(url) {
    var u = String(url || '').toLowerCase();
    return (
      u.indexOf('/api/graphql') !== -1 ||
      u.indexOf('/graphql') !== -1 ||
      u.indexOf('/api/v1/feed/') !== -1 ||
      u.indexOf('/api/v1/clips/') !== -1
    );
  }

  // ===== Layer 1: GraphQL / REST / JSONL Ad Pruning (sebelum iklan sempat dirender) =====
  function hasFbSponsoredData(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 5) return false;
    if (obj.sponsored_data && typeof obj.sponsored_data === 'object') {
      if (obj.sponsored_data.ad_id || obj.sponsored_data.client_token || obj.sponsored_data.hide_flow_data) {
        return true;
      }
    }
    var tn = obj.__typename;
    if (
      tn === 'SponsoredData' ||
      tn === 'MarketplaceFeedAdStory' ||
      tn === 'AdStory' ||
      tn === 'CometRightRailAdUnit' ||
      tn === 'RightRailSponsoredUnit' ||
      tn === 'VideoHomeFeedAdUnit'
    ) {
      return true;
    }
    if (obj.role === 'SEARCH_ADS' || obj.category === 'SPONSORED') return true;
    if (obj.story && hasFbSponsoredData(obj.story, depth + 1)) return true;
    if (obj.node && hasFbSponsoredData(obj.node, depth + 1)) return true;
    if (obj.relay_rendering_strategy && hasFbSponsoredData(obj.relay_rendering_strategy.view_model, depth + 1)) {
      return true;
    }
    return false;
  }

  function isIgAdItem(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.ad && typeof obj.ad === 'object') return true;
    if (obj.is_ad === true || obj.product_type === 'ad') return true;
    if (obj.ad_id || obj.dr_ad_type || obj.ad_metadata || obj.sponsored_label) return true;
    if (obj.injected && typeof obj.injected === 'object') {
      if (obj.injected.ad_id || obj.injected.tracking_token || obj.injected.label) return true;
    }
    if (obj.media_or_ad && isIgAdItem(obj.media_or_ad)) return true;
    if (obj.media && isIgAdItem(obj.media)) return true;
    if (obj.node && isIgAdItem(obj.node)) return true;
    return false;
  }

  function pruneMetaPayload(val, depth, stats) {
    if (!val || typeof val !== 'object' || depth > 14) return val;

    if (Array.isArray(val)) {
      for (var i = val.length - 1; i >= 0; i--) {
        var el = val[i];
        if (el && typeof el === 'object') {
          var isAd = isFacebook ? hasFbSponsoredData(el, 0) : isIgAdItem(el);
          if (isAd) {
            val.splice(i, 1);
            stats.removed += 1;
            continue;
          }
          pruneMetaPayload(el, depth + 1, stats);
        }
      }
      return val;
    }

    if (isFacebook) {
      if (val.viewer && typeof val.viewer === 'object' && val.viewer.instream_video_ads) {
        val.viewer.instream_video_ads = null;
        stats.removed += 1;
      }
      if (Array.isArray(val.side_feed_ads) && val.side_feed_ads.length > 0) {
        val.side_feed_ads = [];
        stats.removed += 1;
      }
      var isIncrementalChunk = Boolean(val.label || Array.isArray(val.path));
      if (!isIncrementalChunk && val.data && val.data.node && hasFbSponsoredData(val.data.node, 0)) {
        val.data.node = null;
        stats.removed += 1;
        return val;
      }
      if (!isIncrementalChunk && val.node && hasFbSponsoredData(val.node, 0)) {
        val.node = null;
        stats.removed += 1;
        return val;
      }
    }

    if (isInstagram) {
      if (
        val.xdt_injected_story_units &&
        Array.isArray(val.xdt_injected_story_units.ad_media_items) &&
        val.xdt_injected_story_units.ad_media_items.length > 0
      ) {
        stats.removed += val.xdt_injected_story_units.ad_media_items.length;
        val.xdt_injected_story_units.ad_media_items = [];
      }
      if (Array.isArray(val.feed_items)) {
        for (var fi = val.feed_items.length - 1; fi >= 0; fi--) {
          if (isIgAdItem(val.feed_items[fi])) {
            val.feed_items.splice(fi, 1);
            stats.removed += 1;
          }
        }
      }
      if (Array.isArray(val.items)) {
        for (var ii = val.items.length - 1; ii >= 0; ii--) {
          if (isIgAdItem(val.items[ii])) {
            val.items.splice(ii, 1);
            stats.removed += 1;
          }
        }
      }
    }

    var keys = Object.keys(val);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      if (
        key === 'extensions' ||
        key === 'page_info' ||
        key === 'me' ||
        key === 'viewer_profile' ||
        key === 'csrf_token'
      ) {
        continue;
      }
      var child = val[key];
      if (child && typeof child === 'object') {
        if (key === 'edges' && Array.isArray(child)) {
          for (var ei = child.length - 1; ei >= 0; ei--) {
            var edge = child[ei];
            var edgeIsAd = isFacebook ? hasFbSponsoredData(edge, 0) : isIgAdItem(edge);
            if (edgeIsAd) {
              child.splice(ei, 1);
              stats.removed += 1;
            } else {
              pruneMetaPayload(edge, depth + 1, stats);
            }
          }
        } else {
          pruneMetaPayload(child, depth + 1, stats);
        }
      }
    }
    return val;
  }

  function pruneMetaResponseText(text) {
    if (!text || typeof text !== 'string' || text.length < 24) return text;
    var quickCheck = isFacebook
      ? text.indexOf('sponsored_data') !== -1 ||
        text.indexOf('SponsoredData') !== -1 ||
        text.indexOf('MarketplaceFeedAdStory') !== -1 ||
        text.indexOf('SEARCH_ADS') !== -1 ||
        text.indexOf('instream_video_ads') !== -1 ||
        text.indexOf('CometRightRailAdUnit') !== -1 ||
        text.indexOf('RightRailSponsoredUnit') !== -1
      : text.indexOf('ad_media_items') !== -1 ||
        text.indexOf('"ad_id"') !== -1 ||
        text.indexOf('"injected"') !== -1 ||
        text.indexOf('"is_ad":true') !== -1 ||
        text.indexOf('"product_type":"ad"') !== -1 ||
        text.indexOf('"media_or_ad"') !== -1 ||
        text.indexOf('"ad_metadata"') !== -1 ||
        text.indexOf('"dr_ad_type"') !== -1;
    if (!quickCheck) return text;

    var prefix = '';
    var body = text;
    if (body.slice(0, 9) === 'for (;;);') {
      prefix = 'for (;;);';
      body = body.slice(9);
    }

    var stats = { removed: 0 };
    // Coba parse JSON tunggal terlebih dahulu
    try {
      var parsed = JSON.parse(body);
      pruneMetaPayload(parsed, 0, stats);
      if (stats.removed > 0) {
        reportBlocked((isFacebook ? 'facebook-graphql-ad:' : 'instagram-graphql-ad:') + stats.removed);
        return prefix + JSON.stringify(parsed);
      }
      return text;
    } catch (_) {
      // Lanjut ke parser JSONL (Facebook Comet streaming GraphQL)
    }

    var lines = body.split('\n');
    if (lines.length < 2) return text;
    var changed = false;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line || line.charAt(0) !== '{') continue;
      var lineHasMarker = isFacebook
        ? line.indexOf('sponsored_data') !== -1 ||
          line.indexOf('SponsoredData') !== -1 ||
          line.indexOf('MarketplaceFeedAdStory') !== -1 ||
          line.indexOf('SEARCH_ADS') !== -1 ||
          line.indexOf('instream_video_ads') !== -1
        : line.indexOf('ad_media_items') !== -1 ||
          line.indexOf('"ad_id"') !== -1 ||
          line.indexOf('"injected"') !== -1 ||
          line.indexOf('"product_type":"ad"') !== -1;
      if (!lineHasMarker) continue;
      try {
        var obj = JSON.parse(line);
        // Jangan modifikasi chunk incremental @defer/@stream Comet agar boundary Feed tidak macet di skeleton
        if (isFacebook && (obj.label || Array.isArray(obj.path))) continue;
        var lineStats = { removed: 0 };
        pruneMetaPayload(obj, 0, lineStats);
        if (lineStats.removed > 0) {
          lines[i] = JSON.stringify(obj);
          stats.removed += lineStats.removed;
          changed = true;
        }
      } catch (_) {}
    }
    if (changed) {
      reportBlocked((isFacebook ? 'facebook-jsonl-ad:' : 'instagram-jsonl-ad:') + stats.removed);
      return prefix + lines.join('\n');
    }
    return text;
  }

  // Hook window.fetch
  try {
    var origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      var wrappedFetch = function fetch(input, init) {
        var url = '';
        try {
          url = typeof input === 'string' ? input : (input && input.url) || '';
        } catch (_) {}
        var p = origFetch.apply(this, arguments);
        if (isPaused() || !isMetaApiUrl(url)) return p;
        return p.then(function (resp) {
          try {
            if (!resp || !resp.ok || resp.status === 204) return resp;
            var ct = (resp.headers && resp.headers.get('content-type')) || '';
            if (
              ct.indexOf('json') === -1 &&
              ct.indexOf('javascript') === -1 &&
              ct.indexOf('text/plain') === -1
            ) {
              return resp;
            }
            var cloned = resp.clone();
            return cloned
              .text()
              .then(function (txt) {
                var pruned = pruneMetaResponseText(txt);
                if (pruned === txt) return resp;
                var newHeaders = new Headers(resp.headers);
                newHeaders.delete('content-length');
                newHeaders.delete('content-encoding');
                var newResp = new Response(pruned, {
                  status: resp.status,
                  statusText: resp.statusText,
                  headers: newHeaders,
                });
                try {
                  if (resp.url) {
                    Object.defineProperty(newResp, 'url', { value: resp.url, configurable: true });
                  }
                } catch (_) {}
                return newResp;
              })
              .catch(function () {
                return resp;
              });
          } catch (_) {
            return resp;
          }
        });
      };
      maskAsNative(wrappedFetch, origFetch);
      window.fetch = wrappedFetch;
    }
  } catch (_) {}

  // Hook XMLHttpRequest
  try {
    var xhrMeta = new WeakMap();
    var origXhrOpen = XMLHttpRequest.prototype.open;
    var wrappedXhrOpen = function open(method, url) {
      try {
        xhrMeta.set(this, { url: String(url || ''), pruned: null, lastRaw: null, sawStreaming: false });
      } catch (_) {}
      return origXhrOpen.apply(this, arguments);
    };
    maskAsNative(wrappedXhrOpen, origXhrOpen);
    XMLHttpRequest.prototype.open = wrappedXhrOpen;

    var rtDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseText');
    if (rtDesc && typeof rtDesc.get === 'function') {
      var origRtGet = rtDesc.get;
      var wrappedRtGet = function () {
        var raw = origRtGet.call(this);
        if (isPaused() || typeof raw !== 'string') return raw;
        var meta = xhrMeta.get(this);
        if (!meta || !isMetaApiUrl(meta.url)) return raw;
        if (this.readyState === 3) {
          meta.sawStreaming = true;
          return raw;
        }
        if (this.readyState === 4) {
          // Jaga konsistensi offset cursor saat FB Comet membaca XHR secara progresif/streaming
          if (meta.sawStreaming) return raw;
          if (meta.lastRaw !== raw) {
            meta.lastRaw = raw;
            meta.pruned = pruneMetaResponseText(raw);
          }
          return meta.pruned;
        }
        return raw;
      };
      maskAsNative(wrappedRtGet, origRtGet);
      Object.defineProperty(XMLHttpRequest.prototype, 'responseText', {
        get: wrappedRtGet,
        configurable: true,
        enumerable: rtDesc.enumerable,
      });
    }

    var rDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'response');
    if (rDesc && typeof rDesc.get === 'function') {
      var origRGet = rDesc.get;
      var wrappedRGet = function () {
        var raw = origRGet.call(this);
        if (isPaused()) return raw;
        var meta = xhrMeta.get(this);
        if (!meta || !isMetaApiUrl(meta.url)) return raw;
        if (this.readyState === 3) {
          meta.sawStreaming = true;
          return raw;
        }
        if (this.readyState === 4 && typeof raw === 'string') {
          if (meta.sawStreaming) return raw;
          if (meta.lastRaw !== raw) {
            meta.lastRaw = raw;
            meta.pruned = pruneMetaResponseText(raw);
          }
          return meta.pruned;
        }
        return raw;
      };
      maskAsNative(wrappedRGet, origRGet);
      Object.defineProperty(XMLHttpRequest.prototype, 'response', {
        get: wrappedRGet,
        configurable: true,
        enumerable: rDesc.enumerable,
      });
    }
  } catch (_) {}

  // ===== Layer 2: DOM Anti-Obfuscation & Zero-Flash Hiding =====
  function readPseudoContent(el, pseudo) {
    try {
      var c = window.getComputedStyle(el, pseudo).content;
      if (!c || c === 'none' || c === 'normal' || c === '""' || c === "''") return '';
      if ((c.charAt(0) === '"' && c.charAt(c.length - 1) === '"') || (c.charAt(0) === "'" && c.charAt(c.length - 1) === "'")) {
        return c.slice(1, -1);
      }
      return '';
    } catch (_) {
      return '';
    }
  }

  function isHiddenDecoy(el) {
    try {
      var cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return true;
      if (parseFloat(cs.opacity || '1') === 0) return true;
      if (parseFloat(cs.fontSize || '12') === 0) return true;
      if (cs.position === 'absolute' || cs.position === 'fixed') {
        var top = parseFloat(cs.top);
        var left = parseFloat(cs.left);
        if (
          (!isNaN(top) && (top > 40 || top < -40)) ||
          (!isNaN(left) && (left > 400 || left < -40))
        ) {
          return true;
        }
      }
      if (el.getBoundingClientRect) {
        var rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0 && el.children.length === 0) {
          var hasPseudo = readPseudoContent(el, '::before') || readPseudoContent(el, '::after');
          if (!hasPseudo) return true;
        }
      }
    } catch (_) {}
    return false;
  }

  // Rekonstruksi teks asli dari elemen yang diacak per-huruf (split spans / decoy / CSS ::after / SVG <use>)
  function extractDeobfuscatedText(el, depth) {
    if (!el || depth > 5) return '';
    if (el.nodeType === 3) return el.nodeValue || '';
    if (el.nodeType !== 1) return '';
    var tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return '';
    if (depth > 0 && isHiddenDecoy(el)) return '';

    if (tag === 'SVG' || tag === 'svg') {
      var uses = el.querySelectorAll('use');
      if (uses.length > 0) {
        var useTxt = '';
        for (var u = 0; u < uses.length; u++) {
          var href = uses[u].getAttribute('href') || uses[u].getAttribute('xlink:href') || '';
          if (href && href.charAt(0) === '#') {
            var ref = document.getElementById(href.slice(1));
            if (ref) useTxt += ref.textContent || '';
          }
        }
        if (useTxt) return useTxt;
      }
      var texts = el.querySelectorAll('text');
      if (texts.length > 0) {
        var svgTxt = '';
        for (var t = 0; t < texts.length; t++) svgTxt += texts[t].textContent || '';
        if (svgTxt) return svgTxt;
      }
    }

    var out = readPseudoContent(el, '::before');
    var children = el.childNodes;
    // Jika elemen berisi banyak span berurutan yang diacak lewat flex `order`, urutkan sesuai CSS order
    if (children.length >= 4 && children.length <= 45) {
      var canSort = false;
      var items = [];
      for (var c = 0; c < children.length; c++) {
        var ch = children[c];
        if (ch.nodeType === 1) {
          var ord = 0;
          try {
            var csOrd = parseInt(window.getComputedStyle(ch).order || '0', 10);
            if (!isNaN(csOrd) && csOrd !== 0) {
              ord = csOrd;
              canSort = true;
            }
          } catch (_) {}
          items.push({ node: ch, order: ord, idx: c });
        } else if (ch.nodeType === 3) {
          items.push({ node: ch, order: 0, idx: c });
        }
      }
      if (canSort) {
        items.sort(function (a, b) {
          return a.order !== b.order ? a.order - b.order : a.idx - b.idx;
        });
        for (var si = 0; si < items.length; si++) {
          out += extractDeobfuscatedText(items[si].node, depth + 1);
        }
        out += readPseudoContent(el, '::after');
        return out;
      }
    }

    for (var i = 0; i < children.length; i++) {
      out += extractDeobfuscatedText(children[i], depth + 1);
    }
    out += readPseudoContent(el, '::after');
    return out;
  }

  function resolveAriaLabelledBy(el) {
    var ids = el.getAttribute && el.getAttribute('aria-labelledby');
    if (!ids) return '';
    var parts = ids.trim().split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var ref = document.getElementById(parts[i]);
      if (ref) out.push(extractDeobfuscatedText(ref, 0) || ref.textContent || '');
    }
    return out.join(' ');
  }

  function isElementSponsoredLabel(el, strongOnly) {
    if (!el || el.nodeType !== 1) return false;
    var aria = el.getAttribute('aria-label');
    if (aria && isSponsoredExact(aria, strongOnly)) return true;
    var labelled = resolveAriaLabelledBy(el);
    if (labelled && isSponsoredExact(labelled, strongOnly)) return true;

    var rawText = el.textContent || '';
    if (rawText.length <= 160 && isSponsoredExact(rawText, strongOnly)) return true;

    // Untuk label yang di-obfuscate (split span / CSS order / SVG <use> / ::after)
    if (
      (el.tagName === 'A' || el.tagName === 'SPAN' || el.tagName === 'DIV' || el.tagName === 'H3' || el.tagName === 'H4') &&
      rawText.length <= 160 &&
      (el.children.length >= 1 || el.querySelector('svg') !== null)
    ) {
      var deobf = extractDeobfuscatedText(el, 0);
      if (isSponsoredExact(deobf, strongOnly, true)) return true;
    }
    return false;
  }

  function collapseAdNode(el, detail, hardHide) {
    if (!el || el === document.body || el === document.documentElement) return;
    if (el.getAttribute('role') === 'feed' || el.tagName === 'MAIN') return;
    if (el.getAttribute('data-ob-meta-ad') === '1') return;
    el.setAttribute('data-ob-meta-ad', '1');
    if (hardHide) {
      el.style.setProperty('display', 'none', 'important');
    } else {
      // Collapse ke 0px agar infinite scroll / IntersectionObserver Instagram tetap lancar
      el.style.setProperty('height', '0', 'important');
      el.style.setProperty('min-height', '0', 'important');
      el.style.setProperty('max-height', '0', 'important');
      el.style.setProperty('overflow', 'hidden', 'important');
      el.style.setProperty('margin', '0', 'important');
      el.style.setProperty('padding', '0', 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('opacity', '0', 'important');
      el.style.setProperty('pointer-events', 'none', 'important');
    }
    reportNodeOnce(el, detail);
  }

  function findFacebookFeedUnit(el) {
    if (!el) return null;
    var pagelet = el.closest('[data-pagelet^="FeedUnit_"]');
    if (pagelet) return pagelet;
    var posinset = el.closest('div[role="feed"] > div, div[aria-posinset]');
    if (posinset) {
      if (posinset.getAttribute('role') === 'feed') return null;
      return posinset;
    }
    var cur = el;
    for (var d = 0; d < 18 && cur && cur.parentElement; d++) {
      var parent = cur.parentElement;
      if (parent.getAttribute('role') === 'feed') return cur;
      if (cur.getAttribute('role') === 'article' && cur.querySelectorAll('[role="article"]').length <= 2) {
        return cur;
      }
      cur = parent;
    }
    return el.closest('[role="article"]');
  }

  function scanFacebookAds() {
    // 1. Structural ad links khusus iklan (jangan cocokkan [data-ad-rendering-role] atau [data-ad-preview]
    //    karena Facebook memasang atribut itu di SEMUA postingan organik juga!)
    var structural = document.querySelectorAll(
      'a[href*="/ads/about"], a[href*="/ads/preferences"], a[href*="facebook.com/ads/about"], a[href*="facebook.com/ads/preferences"]',
    );
    for (var i = 0; i < structural.length; i++) {
      var node = structural[i];
      if (node.closest('[data-ob-meta-ad="1"]')) continue;
      if (node.closest('[role="complementary"], [data-pagelet="RightRail"]')) {
        var railCard = findFacebookRightRailCard(node);
        if (railCard) collapseAdNode(railCard, 'facebook-rail-ad', true);
        continue;
      }
      var unit = findFacebookFeedUnit(node);
      if (unit && unit.querySelectorAll('div[aria-posinset], [data-pagelet^="FeedUnit_"]').length <= 1) {
        collapseAdNode(unit, 'facebook-feed-ad', true);
      }
    }

    // 1b. RightRail / sidebar kanan: link atribusi privacy_sandbox aman diblokir hanya di complementary
    var railAttribution = document.querySelectorAll(
      '[role="complementary"] a[attributionsrc*="/privacy_sandbox/comet/register/source"], [data-pagelet="RightRail"] a[attributionsrc*="/privacy_sandbox/comet/register/source"]',
    );
    for (var r = 0; r < railAttribution.length; r++) {
      var rNode = railAttribution[r];
      if (rNode.closest('[data-ob-meta-ad="1"]')) continue;
      var rc = findFacebookRightRailCard(rNode);
      if (rc) collapseAdNode(rc, 'facebook-rail-ad', true);
    }

    // 2. Feed units: cek header/subheader untuk label "Bersponsor" / "Sponsored" (termasuk split-span & SVG)
    var units = document.querySelectorAll(
      '[data-pagelet^="FeedUnit_"], div[role="feed"] > div, div[aria-posinset], div[role="main"] div[role="article"]',
    );
    for (var u = 0; u < units.length; u++) {
      var fu = units[u];
      if (fu.getAttribute('data-ob-meta-ad') === '1' || fu.closest('[data-ob-meta-ad="1"]')) continue;
      var candidates = fu.querySelectorAll(
        'a[aria-label], span[aria-label], a[href="#"], a[role="link"], span[id], span[id] > span, span[dir="auto"], span > b, svg',
      );
      var matched = false;
      for (var c = 0; c < candidates.length && c < 120; c++) {
        var cand = candidates[c];
        // Skip area komentar / caption postingan agar tidak false-positive
        if (cand.closest('[data-ad-preview="message"], [data-ad-comet-preview="message"], [data-ad-rendering-role="story_message"], form, [contenteditable="true"]')) continue;
        var closestArt = cand.closest('[role="article"]');
        if (closestArt && closestArt.parentElement && closestArt.parentElement.closest('[role="article"]')) continue;
        if (cand.tagName === 'SVG' || cand.tagName === 'svg') {
          var svgTxt = extractDeobfuscatedText(cand, 0);
          if (isSponsoredExact(svgTxt, true)) {
            matched = true;
            break;
          }
          continue;
        }
        if (cand.children.length > 40) continue;
        if (isElementSponsoredLabel(cand, true)) {
          matched = true;
          break;
        }
      }
      if (matched) {
        collapseAdNode(fu, 'facebook-feed-ad', true);
      }
    }

    // 3. Sidebar kanan ("Bersponsor" / "Sponsored" section)
    var sidebars = document.querySelectorAll('div[role="complementary"], div[data-pagelet="RightRail"]');
    for (var s = 0; s < sidebars.length; s++) {
      var sb = sidebars[s];
      var headings = sb.querySelectorAll('h2, h3, h4, span[dir="auto"]');
      for (var h = 0; h < headings.length; h++) {
        var hd = headings[h];
        if (hd.closest('[data-ob-meta-ad="1"]')) continue;
        if (isElementSponsoredLabel(hd)) {
          var sec = findFacebookRightRailCard(hd);
          if (sec) collapseAdNode(sec, 'facebook-rail-ad', true);
        }
      }
    }
  }

  function findFacebookRightRailCard(el) {
    var cur = el;
    for (var d = 0; d < 10 && cur && cur.parentElement; d++) {
      var parent = cur.parentElement;
      var role = cur.getAttribute('role');
      if (role === 'complementary' || cur.getAttribute('data-pagelet') === 'RightRail') return null;
      if (
        parent.getAttribute('role') === 'complementary' ||
        parent.getAttribute('data-pagelet') === 'RightRail'
      ) {
        var cardTxt = (cur.innerText || '').toLowerCase();
        if (
          cardTxt.indexOf('ulang tahun') !== -1 ||
          cardTxt.indexOf('birthday') !== -1 ||
          cardTxt.indexOf('kontak') !== -1 ||
          cardTxt.indexOf('contacts') !== -1 ||
          cardTxt.indexOf('percakapan grup') !== -1 ||
          cardTxt.indexOf('group conversations') !== -1
        ) {
          return d > 0 ? el.parentElement : null;
        }
        return cur;
      }
      // Jangan pernah naik ke wadah yang sudah memuat Kontak / Ulang tahun / Percakapan grup
      var parentTxt = (parent.innerText || '').toLowerCase();
      if (
        parentTxt.indexOf('ulang tahun') !== -1 ||
        parentTxt.indexOf('birthday') !== -1 ||
        parentTxt.indexOf('kontak') !== -1 ||
        parentTxt.indexOf('contacts') !== -1 ||
        parentTxt.indexOf('percakapan grup') !== -1 ||
        parentTxt.indexOf('group conversations') !== -1
      ) {
        return cur;
      }
      cur = parent;
    }
    return null;
  }

  function findInstagramPostContainer(el) {
    var article = el.closest('article');
    if (article) return article;
    // Fallback untuk layout feed virtualized Instagram yang tidak memakai <article>
    var cur = el;
    for (var d = 0; d < 14 && cur && cur.parentElement; d++) {
      var p = cur.parentElement;
      if (cur.tagName === 'MAIN' || p.tagName === 'BODY') return null;
      var hasMedia = cur.querySelector('img, video') !== null;
      var hasActions =
        cur.querySelector('svg[aria-label="Suka"], svg[aria-label="Like"], svg[aria-label="Bagikan"], svg[aria-label="Share"], svg[aria-label="Simpan"], svg[aria-label="Save"]') !== null;
      if (hasMedia && hasActions) {
        return cur;
      }
      cur = p;
    }
    return null;
  }

  function scanInstagramAds() {
    // 1. Structural ad links (sesuai aturan resmi uBlock Origin: instagram.com##article:has(a[href^="https://www.facebook.com/ads/"]))
    var links = document.querySelectorAll(
      'a[href*="facebook.com/ads/"], a[href*="/ads/about"], a[href*="/ads/preferences"], [aria-label="Bersponsor"], [aria-label="Sponsored"]',
    );
    for (var i = 0; i < links.length; i++) {
      var lk = links[i];
      if (lk.closest('[data-ob-meta-ad="1"]')) continue;
      var art = findInstagramPostContainer(lk);
      if (art) collapseAdNode(art, 'instagram-feed-ad', false);
    }

    // 2. Scan semua <article> (feed & explore) untuk label "Bersponsor" / "Sponsored" di header postingan
    var articles = document.querySelectorAll('article');
    for (var a = 0; a < articles.length; a++) {
      var post = articles[a];
      if (post.getAttribute('data-ob-meta-ad') === '1') continue;
      var header = post.querySelector('header') || post.firstElementChild;
      if (!header) continue;
      var spans = header.querySelectorAll('span, a, div');
      var isAd = false;
      for (var s = 0; s < spans.length && s < 60; s++) {
        var sp = spans[s];
        // Pastikan hanya memeriksa node daun / label kecil di header (bukan seluruh container)
        if (sp.children.length > 4) continue;
        if (isElementSponsoredLabel(sp)) {
          isAd = true;
          break;
        }
      }
      if (!isAd) {
        // Fallback: cek <div> teratas postingan (jika header tidak pakai <header> tag, seperti layout Reels/Feed baru)
        var topSpans = post.querySelectorAll(':scope > div > div:first-child span, :scope > div > div:first-child a');
        for (var ts = 0; ts < topSpans.length && ts < 40; ts++) {
          if (topSpans[ts].children.length <= 4 && isElementSponsoredLabel(topSpans[ts])) {
            isAd = true;
            break;
          }
        }
      }
      if (isAd) {
        collapseAdNode(post, 'instagram-feed-ad', false);
      }
    }

    // 3. Fallback untuk postingan non-<article> (Stories / Reels / Feed baru Instagram)
    var candidateLabels = document.querySelectorAll('main span, main a, div[role="dialog"] span');
    for (var cl = 0; cl < candidateLabels.length && cl < 400; cl++) {
      var el = candidateLabels[cl];
      if (el.children.length > 3 || el.closest('[data-ob-meta-ad="1"], form, [contenteditable="true"]')) continue;
      var txt = el.textContent || '';
      if (txt.length > 36 || !isSponsoredExact(txt, true)) continue;
      // Hindari menyembunyikan teks caption/judul panjang yang kebetulan memuat label
      if (el.tagName === 'SPAN' && el.closest('h1')) continue;
      var postBox = findInstagramPostContainer(el);
      if (postBox && postBox.querySelectorAll('article').length <= 1) {
        collapseAdNode(postBox, 'instagram-feed-ad', false);
      }
    }
  }

  function scanMetaAds() {
    if (isPaused()) return;
    try {
      if (isFacebook) scanFacebookAds();
      if (isInstagram) scanInstagramAds();
    } catch (_) {}
  }

  var scheduled = false;
  function scheduleScan() {
    if (scheduled || isPaused()) return;
    scheduled = true;
    var runner = function () {
      scheduled = false;
      scanMetaAds();
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(runner);
    } else {
      window.setTimeout(runner, 16);
    }
  }

  if (typeof MutationObserver !== 'undefined') {
    var mo = new MutationObserver(scheduleScan);
    var root = document.documentElement;
    if (root) {
      mo.observe(root, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanMetaAds, { once: true });
  } else {
    scanMetaAds();
  }
  window.addEventListener('load', scanMetaAds);
  window.addEventListener('scroll', scheduleScan, { passive: true });
})();
