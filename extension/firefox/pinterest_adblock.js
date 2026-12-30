// OmniBlock Pinterest Stealth Ad Blocker (MAIN world)
// Menghapus pin promosi (is_promoted / isPromoted) langsung dari respons JSON/GraphQL/stream
// SEBELUM React Gestalt Masonry menghitung koordinat (x, y), sehingga tidak menyisakan ruang kosong putih.
// Fallback DOM juga menyembunyikan seluruh [data-grid-item] (bukan hanya tag <a> di dalamnya) dan
// memicu reflow masonry agar celah langsung tertutup rapi.
(function initOmniBlockPinterest() {
  var loc = window.location || {};
  var host = String(loc.hostname || '').toLowerCase();
  if (!/(?:^|\.)pinterest\.(?:com|co\.[a-z]{2}|[a-z]{2,3})$/i.test(host)) return;
  if (/^(?:ads|business|developers|analytics|help|policy|about)\./i.test(host)) return;

  var path = String(loc.pathname || '').toLowerCase();
  if (/^\/(?:login|password|business|ads|oauth|logout|settings|edit)/.test(path)) return;

  if (window.__omniblockPinterestShield) return;
  window.__omniblockPinterestShield = true;

  var nativeMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var countedNodes = typeof WeakSet === 'function' ? new WeakSet() : null;
  var origFnToString = Function.prototype.toString;

  function reportBlocked(detail) {
    try {
      window.postMessage(
        {
          __omniblockEvent: 'blocked',
          category: 'ads',
          detail: String(detail || 'pinterest-ad').slice(0, 120),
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

  function isPinterestApiUrl(url) {
    var u = String(url || '').toLowerCase();
    if (!u) return false;
    return (
      u.indexOf('/resource/') !== -1 ||
      u.indexOf('/_/graphql') !== -1 ||
      u.indexOf('/graphql') !== -1 ||
      u.indexOf('/v3/') !== -1 ||
      u.indexOf('/stream') !== -1 ||
      u.indexOf('/feed/') !== -1
    );
  }

  function isPinterestAdObject(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 3) return false;
    if (obj.is_promoted === true || obj.isPromoted === true) return true;
    if (obj.promoted_is_lead_ad === true || obj.promotedIsLeadAd === true) return true;
    if (obj.is_promoted_pin === true || obj.isPromotedPin === true) return true;
    if (obj.promoted_is_removable === true && obj.is_promoted !== false) return true;
    if (obj.ad_creative_id || obj.adCreativeId) return true;
    if (obj.promoted_by_user && typeof obj.promoted_by_user === 'object') return true;
    if (obj.promotedByUser && typeof obj.promotedByUser === 'object') return true;
    if (obj.type === 'story' && obj.story_type === 'promoted') return true;
    if (obj.ad_match_reason && Number(obj.ad_match_reason) > 0) return true;
    if (obj.node && typeof obj.node === 'object' && isPinterestAdObject(obj.node, depth + 1)) return true;
    return false;
  }

  function prunePinterestPayload(val, depth, stats) {
    if (!val || typeof val !== 'object' || depth > 14) return val;

    if (Array.isArray(val)) {
      for (var i = val.length - 1; i >= 0; i--) {
        var el = val[i];
        if (el && typeof el === 'object') {
          if (isPinterestAdObject(el, 0)) {
            val.splice(i, 1);
            stats.removed += 1;
            continue;
          }
          prunePinterestPayload(el, depth + 1, stats);
        }
      }
      return val;
    }

    var keys = Object.keys(val);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      if (
        key === 'client_context' ||
        key === 'resource' ||
        key === 'bookmark' ||
        key === 'bookmarks' ||
        key === 'page_info' ||
        key === 'user' ||
        key === 'viewer'
      ) {
        continue;
      }
      var child = val[key];
      if (child && typeof child === 'object') {
        prunePinterestPayload(child, depth + 1, stats);
      }
    }
    return val;
  }

  function prunePinterestResponseText(text) {
    if (!text || typeof text !== 'string' || text.length < 24) return text;
    if (
      text.indexOf('"is_promoted":true') === -1 &&
      text.indexOf('"is_promoted": true') === -1 &&
      text.indexOf('"isPromoted":true') === -1 &&
      text.indexOf('"isPromoted": true') === -1 &&
      text.indexOf('"promoted_is_lead_ad":true') === -1 &&
      text.indexOf('"ad_creative_id"') === -1 &&
      text.indexOf('"promoted_by_user"') === -1
    ) {
      return text;
    }

    var prefix = '';
    var body = text;
    if (body.slice(0, 9) === 'for (;;);') {
      prefix = 'for (;;);';
      body = body.slice(9);
    }

    var stats = { removed: 0 };
    try {
      var parsed = JSON.parse(body);
      prunePinterestPayload(parsed, 0, stats);
      if (stats.removed > 0) {
        reportBlocked('pinterest-json-ad:' + stats.removed);
        return prefix + JSON.stringify(parsed);
      }
      return text;
    } catch (_) {
      // Lanjut ke parser streaming JSONL
    }

    var lines = body.split('\n');
    if (lines.length < 2) return text;
    var changed = false;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line || line.charAt(0) !== '{') continue;
      if (
        line.indexOf('is_promoted') === -1 &&
        line.indexOf('isPromoted') === -1 &&
        line.indexOf('ad_creative_id') === -1 &&
        line.indexOf('promoted_by_user') === -1
      ) {
        continue;
      }
      try {
        var obj = JSON.parse(line);
        if (obj.label || Array.isArray(obj.path)) continue;
        var lineStats = { removed: 0 };
        prunePinterestPayload(obj, 0, lineStats);
        if (lineStats.removed > 0) {
          lines[i] = JSON.stringify(obj);
          stats.removed += lineStats.removed;
          changed = true;
        }
      } catch (_) {}
    }
    if (changed) {
      reportBlocked('pinterest-stream-ad:' + stats.removed);
      return prefix + lines.join('\n');
    }
    return text;
  }

  // Layer 1a: Hook window.fetch
  try {
    var origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      var wrappedFetch = function fetch(input, init) {
        var url = '';
        try {
          url = typeof input === 'string' ? input : (input && input.url) || '';
        } catch (_) {}
        var p = origFetch.apply(this, arguments);
        if (isPaused() || !isPinterestApiUrl(url)) return p;
        return p.then(function (resp) {
          try {
            if (!resp || !resp.ok || resp.status === 204) return resp;
            var ct = (resp.headers && resp.headers.get('content-type')) || '';
            if (ct.indexOf('json') === -1 && ct.indexOf('javascript') === -1 && ct.indexOf('text/plain') === -1) {
              return resp;
            }
            return resp
              .clone()
              .text()
              .then(function (txt) {
                var pruned = prunePinterestResponseText(txt);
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

  // Layer 1b: Hook XMLHttpRequest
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
        if (!meta || !isPinterestApiUrl(meta.url)) return raw;
        if (this.readyState === 3) {
          meta.sawStreaming = true;
          return raw;
        }
        if (this.readyState === 4) {
          if (meta.sawStreaming) return raw;
          if (meta.lastRaw !== raw) {
            meta.lastRaw = raw;
            meta.pruned = prunePinterestResponseText(raw);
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
        if (!meta || !isPinterestApiUrl(meta.url)) return raw;
        if (this.readyState === 3) {
          meta.sawStreaming = true;
          return raw;
        }
        if (this.readyState === 4 && typeof raw === 'string') {
          if (meta.sawStreaming) return raw;
          if (meta.lastRaw !== raw) {
            meta.lastRaw = raw;
            meta.pruned = prunePinterestResponseText(raw);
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

  // Layer 2: DOM Zero-Hole Fallback + Masonry Reflow
  var PROMOTED_LABEL_RE =
    /^(?:promoted(?:\s+by\b.*)?|dipromosikan(?:\s+oleh\b.*)?|sponsored|bersponsor|sponsoris[ée]|gesponsert|gesponsord|promocionado|patrocinado|sponsorizzato|sponsorowane|広告|贊助內容|赞助的\s*pin\s*图|후원\s*핀|được\s*tài\s*trợ|ad|iklan)$/i;

  var resizeTimer = 0;
  function scheduleMasonryReflow() {
    if (resizeTimer) return;
    resizeTimer = window.setTimeout(function () {
      resizeTimer = 0;
      try {
        window.dispatchEvent(new Event('resize'));
      } catch (_) {}
    }, 120);
  }

  function findPinCard(el) {
    if (!el || typeof el.closest !== 'function') return null;
    return el.closest('[data-grid-item="true"], [data-grid-item], div[role="listitem"]');
  }

  function hidePinCard(card, reason) {
    if (!card || card === document.body || card === document.documentElement) return false;
    if (card.getAttribute('data-ob-pin-ad') === '1') return false;
    card.setAttribute('data-ob-pin-ad', '1');
    card.style.setProperty('display', 'none', 'important');
    card.style.setProperty('visibility', 'hidden', 'important');
    card.style.setProperty('opacity', '0', 'important');
    card.style.setProperty('height', '0', 'important');
    card.style.setProperty('min-height', '0', 'important');
    card.style.setProperty('max-height', '0', 'important');
    card.style.setProperty('pointer-events', 'none', 'important');
    reportNodeOnce(card, reason || 'pinterest-dom-ad');
    return true;
  }

  function scanPinterestDom() {
    if (isPaused()) return;
    var hidAny = false;

    try {
      // 1. Structural ad markers -> sembunyikan SELURUH kartu [data-grid-item], bukan hanya tag <a> di dalamnya!
      var structural = document.querySelectorAll(
        'a[href*="&epik="], [data-test-pin-id] [data-test-id^="one-tap-desktop"] > a[href^="http"][rel~="nofollow"], [data-test-pin-id] a[href^="http"][rel] [data-test-id="pincard-oneTap-with-link"], [data-test-id="pinrep-footer"] a[rel~="nofollow"]',
      );
      for (var i = 0; i < structural.length; i++) {
        var card = findPinCard(structural[i]);
        if (card && hidePinCard(card, 'pinterest-feed-ad')) {
          hidAny = true;
        }
      }

      // 2. Promoted label inside pin metadata/footer
      var labels = document.querySelectorAll(
        '[data-grid-item] [data-test-id="pinrep-footer"] span, [data-grid-item] [data-test-id="pinrep-footer"] a, [data-grid-item] [data-test-id="related-pins-name"] div, [role="listitem"] [data-test-id="pinrep-footer"] span, [role="listitem"] [data-test-id="pinrep-footer"] a',
      );
      for (var j = 0; j < labels.length && j < 400; j++) {
        var lbl = labels[j];
        if (lbl.children.length > 2) continue;
        var txt = (lbl.textContent || '').replace(/[\u200B-\u200F\uFEFF]/g, '').trim();
        if (!txt || txt.length > 48) continue;
        if (PROMOTED_LABEL_RE.test(txt)) {
          var pCard = findPinCard(lbl);
          if (pCard && hidePinCard(pCard, 'pinterest-promoted-label')) {
            hidAny = true;
          }
        }
      }

      // 3. Recovery: jika rule eksternal (mis. EasyList/uBO Lite) menyembunyikan <a> di dalam pin
      //    dan meninggalkan kotak kosong dengan hanya tombol "..." (pinrep-footer), sembunyikan kartunya & reflow!
      var cards = document.querySelectorAll('[data-grid-item="true"], [data-grid-item]');
      for (var c = 0; c < cards.length && c < 300; c++) {
        var item = cards[c];
        if (item.getAttribute('data-ob-pin-ad') === '1') continue;
        var hiddenAnchor = item.querySelector('a[href*="&epik="]');
        if (hiddenAnchor) {
          var cs = window.getComputedStyle(hiddenAnchor);
          if (cs.display === 'none' || cs.visibility === 'hidden') {
            if (hidePinCard(item, 'pinterest-blank-ad-slot')) {
              hidAny = true;
            }
          }
        }
      }
    } catch (_) {}

    if (hidAny) {
      scheduleMasonryReflow();
    }
  }

  var scanScheduled = false;
  function scheduleScan() {
    if (scanScheduled || isPaused()) return;
    scanScheduled = true;
    var runner = function () {
      scanScheduled = false;
      scanPinterestDom();
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(runner);
    } else {
      window.setTimeout(runner, 16);
    }
  }

  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    var mo = new MutationObserver(scheduleScan);
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanPinterestDom, { once: true });
  } else {
    scanPinterestDom();
  }
  window.addEventListener('load', scanPinterestDom);
  window.addEventListener('scroll', scheduleScan, { passive: true });
})();
