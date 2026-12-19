// OmniBlock YouTube Minimal Stealth Ad Blocker (MAIN world)
// Selaras dengan uBlock Origin quick-fixes:
// - HANYA memangkas adPlacements/playerAds/adSlots pada ytInitialPlayerResponse & endpoint /player, /get_watch, /playlist, /resolve_url.
// - TIDAK pernah menyentuh ytInitialData, /browse, /next, /search, /account/, /guide, ytcfg, JSON.stringify, Map, Array, atau iframe.
// - Iklan feed/beranda/belanja disembunyikan secara murni lewat CSS di content.js agar sesi akun Google 100% aman.
(function initOmniBlockYouTube() {
  var host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
  if (host !== 'youtube.com' && !host.endsWith('.youtube.com')) return;
  if (host === 'accounts.youtube.com' || host === 'consent.youtube.com' || host === 'studio.youtube.com') return;
  if (window.__omniblockYtShield) return;
  window.__omniblockYtShield = true;

  var nativeMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var countedNodes = typeof WeakSet === 'function' ? new WeakSet() : null;
  var origFnToString = Function.prototype.toString;

  function reportBlocked(detail) {
    try {
      window.postMessage(
        {
          __omniblockEvent: 'blocked',
          category: 'youtube',
          detail: String(detail || 'youtube-ad').slice(0, 120),
        },
        '*',
      );
    } catch (_) {}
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
    return Boolean(ds && (ds.omniblockPaused === '1' || ds.obYtAdblock === '0'));
  }

  try {
    if (typeof window.google_ad_status === 'undefined') {
      window.google_ad_status = 1;
    }
  } catch (_) {}

  // Pangkas properti iklan player secara terarah (shallow/targeted, tidak menyentuh topbar/responseContext)
  function stripPlayerAdKeys(obj) {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (var i = 0; i < obj.length; i++) {
        if (obj[i] && typeof obj[i] === 'object' && obj[i].playerResponse) {
          stripPlayerAdKeys(obj[i].playerResponse);
        }
      }
      return;
    }
    if ('adPlacements' in obj) delete obj.adPlacements;
    if ('playerAds' in obj) delete obj.playerAds;
    if ('adSlots' in obj) delete obj.adSlots;
    if ('adBreakHeartbeatParams' in obj) delete obj.adBreakHeartbeatParams;
    if (obj.playerResponse && typeof obj.playerResponse === 'object') {
      stripPlayerAdKeys(obj.playerResponse);
    }
    if (
      obj.endpoint &&
      obj.endpoint.watchEndpoint &&
      obj.endpoint.watchEndpoint.unserializedPrefetchData &&
      obj.endpoint.watchEndpoint.unserializedPrefetchData.playerResponse
    ) {
      stripPlayerAdKeys(obj.endpoint.watchEndpoint.unserializedPrefetchData.playerResponse);
    }
  }

  function hasPlayerAdKeys(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (Array.isArray(obj)) {
      for (var i = 0; i < obj.length; i++) {
        var pr = obj[i] && obj[i].playerResponse;
        if (pr && (pr.adPlacements || pr.playerAds || pr.adSlots)) return true;
      }
      return false;
    }
    if (obj.adPlacements || obj.playerAds || obj.adSlots || obj.adBreakHeartbeatParams) return true;
    var p = obj.playerResponse;
    if (p && (p.adPlacements || p.playerAds || p.adSlots || p.adBreakHeartbeatParams)) return true;
    return false;
  }

  // 1. Netralkan promise detector onAbnormalityDetected & nano-stb 17000ms timer (quick-fixes.min.txt:50)
  try {
    var origPromiseThen = Promise.prototype.then;
    var safePromiseThen = new Proxy(origPromiseThen, {
      apply: function (target, thisArg, args) {
        if (!isPaused() && args && typeof args[0] === 'function') {
          try {
            if (origFnToString.call(args[0]).indexOf('onAbnormalityDetected') !== -1) {
              args[0] = function () {};
            }
          } catch (_) {}
        }
        return Reflect.apply(target, thisArg, args);
      },
    });
    maskAsNative(safePromiseThen, origPromiseThen);
    Promise.prototype.then = safePromiseThen;
  } catch (_) {}

  var origSetTimeout = window.setTimeout;
  try {
    var safeSetTimeout = new Proxy(origSetTimeout, {
      apply: function (target, thisArg, args) {
        if (!isPaused() && args && typeof args[0] === 'function' && args[1] === 17000) {
          try {
            if (origFnToString.call(args[0]).indexOf('[native code]') !== -1) {
              args[1] = 17;
            }
          } catch (_) {}
        }
        return Reflect.apply(target, thisArg, args);
      },
    });
    maskAsNative(safeSetTimeout, origSetTimeout);
    window.setTimeout = safeSetTimeout;
  } catch (_) {}

  // 2. Trap HANYA ytInitialPlayerResponse (jangan pernah menyentuh ytInitialData)
  try {
    var storedPlayer = window.ytInitialPlayerResponse;
    if (storedPlayer && typeof storedPlayer === 'object' && !isPaused()) {
      stripPlayerAdKeys(storedPlayer);
    }
    Object.defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true,
      enumerable: true,
      get: function () {
        return storedPlayer;
      },
      set: function (val) {
        if (val && typeof val === 'object' && !isPaused()) {
          try {
            stripPlayerAdKeys(val);
          } catch (_) {}
        }
        storedPlayer = val;
      },
    });
  } catch (_) {}

  // 3. Patch JSON.parse hanya jika objek langsung mengandung key iklan player (tanpa melapor ulang ke statistik)
  var origJsonParse = JSON.parse;
  var origJsonStringify = JSON.stringify;
  var safeJsonParse = function parse(text, reviver) {
    var val = origJsonParse.call(JSON, text, reviver);
    if (!isPaused() && hasPlayerAdKeys(val)) {
      try {
        stripPlayerAdKeys(val);
      } catch (_) {}
    }
    return val;
  };
  maskAsNative(safeJsonParse, origJsonParse);
  JSON.parse = safeJsonParse;

  // 4. Intercept fetch HANYA untuk endpoint iklan & respons player/playlist/resolve_url
  function isPlayerEndpoint(urlStr) {
    return (
      urlStr.indexOf('/youtubei/v1/player') !== -1 ||
      urlStr.indexOf('/youtubei/v1/get_watch') !== -1 ||
      urlStr.indexOf('/playlist?') !== -1 ||
      urlStr.indexOf('/youtubei/v1/navigation/resolve_url') !== -1
    );
  }

  var origFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  if (origFetch) {
    var wrappedFetch = function fetch(input, init) {
      var urlStr = '';
      try {
        urlStr = typeof input === 'string' ? input : (input && input.url) || '';
      } catch (_) {}

      if (!isPaused() && urlStr) {
        if (
          urlStr.indexOf('/pagead/') !== -1 ||
          urlStr.indexOf('/api/stats/ads') !== -1 ||
          urlStr.indexOf('/ptracking') !== -1 ||
          urlStr.indexOf('/get_midroll_info') !== -1
        ) {
          var shortPath = urlStr.split('?')[0].replace(/^https?:\/\/[^/]+/i, '');
          reportBlocked(shortPath || 'youtube-ad-req');
          return Promise.resolve(
            new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
          );
        }
      }

      if (isPaused() || !urlStr || !isPlayerEndpoint(urlStr)) {
        return origFetch(input, init);
      }

      return origFetch(input, init).then(function (resp) {
        if (isPaused() || !resp) return resp;
        try {
          var ct = resp.headers && resp.headers.get ? resp.headers.get('content-type') || '' : '';
          if (!ct.includes('application/json') && !ct.includes('text/javascript')) return resp;
          var origJson = resp.json.bind(resp);
          resp.json = maskAsNative(function () {
            return origJson().then(function (data) {
              if (hasPlayerAdKeys(data)) {
                try {
                  stripPlayerAdKeys(data);
                } catch (_) {}
              }
              return data;
            });
          }, origJson);
          var origText = resp.text.bind(resp);
          resp.text = maskAsNative(function () {
            return origText().then(function (txt) {
              try {
                if (typeof txt !== 'string' || !txt) return txt;
                if (
                  txt.indexOf('adPlacements') === -1 &&
                  txt.indexOf('playerAds') === -1 &&
                  txt.indexOf('adSlots') === -1
                ) {
                  return txt;
                }
                var prefix = '';
                var body = txt;
                if (body.indexOf(")]}'") === 0) {
                  var nl = body.indexOf('\n');
                  if (nl !== -1) {
                    prefix = body.slice(0, nl + 1);
                    body = body.slice(nl + 1);
                  }
                }
                var parsed = origJsonParse(body);
                if (!hasPlayerAdKeys(parsed)) return txt;
                stripPlayerAdKeys(parsed);
                return prefix + origJsonStringify(parsed);
              } catch (_) {
                return txt;
              }
            });
          }, origText);
        } catch (_) {}
        return resp;
      });
    };
    window.fetch = maskAsNative(wrappedFetch, origFetch);
  }

  // 5. Auto-skip fallback iklan video & hitung hanya elemen renderer iklan YouTube yang benar-benar ada isinya
  var prevMuted = null;
  var lastSkippedAdKey = '';
  var AD_RENDERER_SELECTOR =
    'ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-display-ad-renderer, ytd-promoted-sparkles-web-renderer, ytd-promoted-video-renderer, ytd-merch-shelf-renderer, ytd-banner-promo-renderer';

  function runYouTubeSweep() {
    if (isPaused()) return;
    try {
      var player = document.getElementById('movie_player');
      var video = player && player.querySelector('video');
      var adShowingClass = Boolean(
        player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')),
      );
      var adActive = Boolean(
        adShowingClass || (player && document.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout')),
      );
      if (adActive && video) {
        var adKey = (video.currentSrc || '') + '|' + Math.round(video.duration || 0);
        if (adKey !== lastSkippedAdKey) {
          lastSkippedAdKey = adKey;
          reportBlocked('yt-video-ad-skip');
        }
        if (prevMuted === null) prevMuted = video.muted;
        video.muted = true;
        if (adShowingClass && isFinite(video.duration) && video.duration > 0 && video.duration < 300) {
          video.currentTime = video.duration;
        }
        var skipBtns = document.querySelectorAll(
          '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-overlay-close-button',
        );
        for (var i = 0; i < skipBtns.length; i++) {
          if (typeof skipBtns[i].click === 'function') skipBtns[i].click();
        }
      } else if (video && prevMuted !== null) {
        video.muted = prevMuted;
        prevMuted = null;
        lastSkippedAdKey = '';
      }

      var adNodes = document.querySelectorAll(AD_RENDERER_SELECTOR);
      for (var s = 0; s < adNodes.length; s++) {
        var node = adNodes[s];
        var hadContent = node.childElementCount > 0 || node.offsetHeight > 0;
        node.style.setProperty('display', 'none', 'important');
        if (hadContent && countedNodes && !countedNodes.has(node)) {
          countedNodes.add(node);
          reportBlocked(node.tagName.toLowerCase());
        }
      }
    } catch (_) {}
  }

  function startObserver() {
    runYouTubeSweep();
    if (typeof MutationObserver === 'function') {
      var timer = 0;
      var mo = new MutationObserver(function () {
        if (timer) return;
        timer = origSetTimeout.call(
          window,
          function () {
            timer = 0;
            runYouTubeSweep();
          },
          200,
        );
      });
      mo.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
})();
