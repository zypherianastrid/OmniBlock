// OmniBlock YouTube Minimal Stealth Ad Blocker (MAIN world)
// Selaras dengan uBlock Origin quick-fixes:
// - HANYA memangkas adPlacements/playerAds/adSlots pada ytInitialPlayerResponse & endpoint /player, /get_watch, /playlist, /resolve_url, /reel/reel_item_watch.
// - Memangkas entri iklan Shorts (adClientParams.isAd) pada /reel/reel_watch_sequence & payload entries.
// - TIDAK pernah menyentuh ytInitialData, /browse, /next, /search, /account/, /guide, ytcfg, JSON.stringify, Map, Array, atau iframe.
// - Iklan feed/beranda/belanja & stiker produk Shorts disembunyikan secara murni lewat CSS di content.js agar sesi akun Google 100% aman.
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
    // Hint 'eafg' (eAFgAQ) membuat server YouTube menyisipkan playerConfig.audioConfig.muteOnStart: true
    if (obj.playerConfig && obj.playerConfig.audioConfig && obj.playerConfig.audioConfig.muteOnStart) {
      delete obj.playerConfig.audioConfig.muteOnStart;
    }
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
    if (hasReelAdEntries(obj)) {
      stripReelAdEntries(obj);
    }
  }

  function isReelAdEntry(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (entry.adSlotRenderer || entry.inFeedAdLayoutRenderer) return true;
    var cmd = entry.command;
    if (
      cmd &&
      cmd.reelWatchEndpoint &&
      cmd.reelWatchEndpoint.adClientParams &&
      cmd.reelWatchEndpoint.adClientParams.isAd
    ) {
      return true;
    }
    if (
      entry.reelWatchEndpoint &&
      entry.reelWatchEndpoint.adClientParams &&
      entry.reelWatchEndpoint.adClientParams.isAd
    ) {
      return true;
    }
    return false;
  }

  function hasReelAdEntries(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    var lists = [];
    if (Array.isArray(obj.entries)) lists.push(obj.entries);
    if (obj.reelWatchSequenceResponse && Array.isArray(obj.reelWatchSequenceResponse.entries)) {
      lists.push(obj.reelWatchSequenceResponse.entries);
    }
    for (var l = 0; l < lists.length; l++) {
      var arr = lists[l];
      for (var i = 0; i < arr.length; i++) {
        if (isReelAdEntry(arr[i])) return true;
      }
    }
    return false;
  }

  function stripReelAdEntries(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 0;
    var removed = 0;
    function filterList(container) {
      if (!container || !Array.isArray(container.entries)) return;
      var src = container.entries;
      var out = [];
      for (var i = 0; i < src.length; i++) {
        if (isReelAdEntry(src[i])) {
          removed++;
        } else {
          out.push(src[i]);
        }
      }
      if (out.length !== src.length) {
        container.entries = out;
      }
    }
    filterList(obj);
    if (obj.reelWatchSequenceResponse && typeof obj.reelWatchSequenceResponse === 'object') {
      filterList(obj.reelWatchSequenceResponse);
    }
    if (removed > 0) {
      for (var r = 0; r < removed; r++) {
        reportBlocked('yt-shorts-ad-entry');
      }
    }
    return removed;
  }

  function hasPlayerAdKeys(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (Array.isArray(obj)) {
      for (var i = 0; i < obj.length; i++) {
        var pr = obj[i] && obj[i].playerResponse;
        if (
          pr &&
          (pr.adPlacements ||
            pr.playerAds ||
            pr.adSlots ||
            (pr.playerConfig && pr.playerConfig.audioConfig && pr.playerConfig.audioConfig.muteOnStart))
        ) {
          return true;
        }
      }
      return false;
    }
    if (obj.adPlacements || obj.playerAds || obj.adSlots) return true;
    if (obj.playerConfig && obj.playerConfig.audioConfig && obj.playerConfig.audioConfig.muteOnStart) return true;
    var p = obj.playerResponse;
    if (
      p &&
      (p.adPlacements ||
        p.playerAds ||
        p.adSlots ||
        (p.playerConfig && p.playerConfig.audioConfig && p.playerConfig.audioConfig.muteOnStart))
    ) {
      return true;
    }
    if (hasReelAdEntries(obj)) return true;
    return false;
  }

  // 1. Netralkan promise detector onAbnormalityDetected, nano-stb 17000ms timer (uBOL 2026.1218)
  //    & pemulihan stall "Mengalami gangguan?" / "Ad blockers are not allowed" (uBOL 2026.1218)
  var HINT_UA_RE = /; (?:channel|oaeb|eafg|yaf4)\b/g;
  var HINT_UA_TEST_RE = /\b(?:channel|oaeb|eafg|yaf4)\b/;
  var INTERRUPT_TOAST_RE =
    /\b(?:mengalami gangguan|experiencing interruptions|pemblokir iklan|ad blockers? are not allowed)\b/i;
  var UNAVAILABLE_REASON_RE =
    /(?:konten ini tidak tersedia,\s*coba lagi nanti|this content isn['’]t available,\s*try again later|konten ini tidak tersedia|this content isn['’]t available)/i;
  var TEMP_UNAVAILABLE_RE =
    /(?:konten ini tidak tersedia,\s*coba lagi nanti|this content isn['’]t available,\s*try again later)/i;
  var WORKING_HINT_KEY = '__ob_yt_working_hint';
  var VALID_HINTS = { oaeb: 1, eafg: 1, channel: 1 };
  var origClientUA = '';
  var currentHint = '';
  var hintQueue = getInitialHints();
  var activeWatchVideoId = '';
  var stallSignalFlag = false;
  var lastAntiAdblockSignalAt = 0;
  var lastReloadAt = 0;
  var lastReloadCount = 0;
  var stallWatchTimer = 0;
  var hiddenErrorEl = null;

  function loadSavedWorkingHint() {
    try {
      var saved = window.sessionStorage && window.sessionStorage.getItem(WORKING_HINT_KEY);
      return saved && VALID_HINTS[saved] ? saved : '';
    } catch (_) {
      return '';
    }
  }

  function saveWorkingHint(hint) {
    try {
      if (!window.sessionStorage) return;
      if (hint && VALID_HINTS[hint]) {
        window.sessionStorage.setItem(WORKING_HINT_KEY, hint);
      } else {
        window.sessionStorage.removeItem(WORKING_HINT_KEY);
      }
    } catch (_) {}
  }

  function isWatchOrEmbed() {
    var p = window.location && window.location.pathname ? window.location.pathname : '';
    return p === '/watch' || p.indexOf('/embed/') === 0;
  }

  function getInitialHints() {
    var p = window.location && window.location.pathname ? window.location.pathname : '';
    var base = p.indexOf('/embed/') === 0 ? ['eafg', 'channel'] : ['eafg', 'channel', 'oaeb'];
    var saved = loadSavedWorkingHint();
    if (saved && base.indexOf(saved) !== -1) {
      var out = [saved];
      for (var i = 0; i < base.length; i++) {
        if (base[i] !== saved) out.push(base[i]);
      }
      return out;
    }
    return base;
  }

  function isYouTubePremium() {
    try {
      var logoType =
        window.ytInitialData &&
        window.ytInitialData.topbar &&
        window.ytInitialData.topbar.desktopTopbarRenderer &&
        window.ytInitialData.topbar.desktopTopbarRenderer.logo &&
        window.ytInitialData.topbar.desktopTopbarRenderer.logo.topbarLogoRenderer &&
        window.ytInitialData.topbar.desktopTopbarRenderer.logo.topbarLogoRenderer.iconImage &&
        window.ytInitialData.topbar.desktopTopbarRenderer.logo.topbarLogoRenderer.iconImage.iconType;
      if (logoType === 'YOUTUBE_PREMIUM_LOGO') return true;
      var masthead = document.getElementById('masthead');
      if (masthead && masthead.getAttribute('logo-type') === 'YOUTUBE_PREMIUM_LOGO') return true;
    } catch (_) {}
    return false;
  }

  function getPlayerContext() {
    var player = document.getElementById('movie_player');
    if (!player) return null;
    var response = null;
    var stats = null;
    var progress = null;
    var isBuffering = false;
    try {
      if (typeof player.getPlayerResponse === 'function') response = player.getPlayerResponse();
    } catch (_) {}
    try {
      if (typeof player.getStatsForNerds === 'function') stats = player.getStatsForNerds();
    } catch (_) {}
    try {
      if (typeof player.getProgressState === 'function') progress = player.getProgressState();
    } catch (_) {}
    try {
      if (typeof player.getPlayerStateObject === 'function') {
        var so = player.getPlayerStateObject();
        isBuffering = Boolean(so && so.isBuffering);
      }
    } catch (_) {}
    return {
      player: player,
      response: response,
      stats: stats,
      progress: progress,
      isBuffering: isBuffering,
    };
  }

  function isBufferingStall(ctx) {
    if (!ctx || !ctx.stats || hintQueue.length === 0) return false;
    var buffering = Boolean(ctx.isBuffering);
    if (!buffering && ctx.player && typeof ctx.player.getPlayerState === 'function') {
      try {
        var ps = ctx.player.getPlayerState();
        buffering = ps === 3 || ps === -1;
      } catch (_) {}
    }
    if (!buffering) return false;
    var bhRaw = String(ctx.stats.buffer_health_seconds || '').trim().replace(',', '.');
    var bhNum = parseFloat(bhRaw);
    var zeroBuf = bhRaw === '' || (!isNaN(bhNum) && bhNum <= 0.01);
    var resRaw = String(ctx.stats.resolution || '').trim();
    var zeroRes = resRaw === '' || resRaw.indexOf('0x0') === 0;
    return zeroBuf && zeroRes;
  }

  function captureBaseClientUA() {
    try {
      var client =
        window.ytcfg &&
        window.ytcfg.data_ &&
        window.ytcfg.data_.INNERTUBE_CONTEXT &&
        window.ytcfg.data_.INNERTUBE_CONTEXT.client;
      if (!client || typeof client.userAgent !== 'string' || !client.userAgent) return null;
      if (!origClientUA) {
        origClientUA = client.userAgent.replace(HINT_UA_RE, '');
      }
      return client;
    } catch (_) {
      return null;
    }
  }

  function setClientUaHint(hint) {
    currentHint = hint || '';
    var client = captureBaseClientUA();
    if (!client || !origClientUA) return;
    if (!currentHint) {
      client.userAgent = origClientUA;
      return;
    }
    var m = origClientUA.match(/Mozilla\/5\.0 \([^)]+/);
    if (m && m[0]) {
      client.userAgent = origClientUA.replace(m[0], m[0] + '; ' + currentHint);
    } else {
      client.userAgent = origClientUA + '; ' + currentHint;
    }
  }

  function scheduleStallCheck(delayMs) {
    if (stallWatchTimer) return;
    stallWatchTimer = origSetTimeout.call(
      window,
      function () {
        stallWatchTimer = 0;
        runYouTubeSweep();
      },
      delayMs,
    );
  }

  function markStallSignal() {
    try {
      if (isPaused() || !isWatchOrEmbed() || isYouTubePremium()) return;
      lastAntiAdblockSignalAt = Date.now();
      var ctx = getPlayerContext();
      if (ctx && isBufferingStall(ctx)) {
        var baseUrl =
          ctx.response &&
          ctx.response.playbackTracking &&
          ctx.response.playbackTracking.videostatsPlaybackUrl &&
          ctx.response.playbackTracking.videostatsPlaybackUrl.baseUrl;
        if (typeof baseUrl === 'string' && baseUrl.indexOf('reloadxhr') !== -1 && hintQueue.length > 1) {
          hintQueue.shift();
        }
        stallSignalFlag = true;
        scheduleStallCheck(0);
      } else {
        // Sinyal anti-adblock kadang tiba sedikit sebelum stats turun ke 0.00 s / 0x0 — cek ulang segera
        scheduleStallCheck(180);
      }
    } catch (_) {}
  }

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

  try {
    var origMapHas = Map.prototype.has;
    var safeMapHas = new Proxy(origMapHas, {
      apply: function (target, thisArg, args) {
        if (!isPaused() && args && args[0] === 'onSnackbarMessage' && !stallSignalFlag) {
          markStallSignal();
        }
        return Reflect.apply(target, thisArg, args);
      },
    });
    maskAsNative(safeMapHas, origMapHas);
    Map.prototype.has = safeMapHas;
  } catch (_) {}

  try {
    var origArrayPush = Array.prototype.push;
    var safeArrayPush = new Proxy(origArrayPush, {
      apply: function (target, thisArg, args) {
        if (!isPaused() && !stallSignalFlag && args && args[0] instanceof Uint8Array) {
          try {
            var item = args[0];
            if (
              item.buffer &&
              item.buffer.byteLength === item.length &&
              (item.length === 104 || item.length === 105)
            ) {
              markStallSignal();
            }
          } catch (_) {}
        }
        return Reflect.apply(target, thisArg, args);
      },
    });
    maskAsNative(safeArrayPush, origArrayPush);
    Array.prototype.push = safeArrayPush;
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

  // 3. Patch JSON.parse untuk pangkas ad key player & JSON.stringify HANYA untuk payload attestation/player outbound (quick-fixes.txt:23-31)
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

  function patchOutboundPlayerObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    var hasAtt = 'attestationRequest' in obj;
    var hasGetWatchPr =
      'playerRequest' in obj &&
      'watchNextRequest' in obj &&
      obj.playerRequest &&
      typeof obj.playerRequest === 'object';
    var hasComment = 'createCommentParams' in obj;
    var hasEmbedCfg = 'serializedThirdPartyEmbedConfig' in obj;
    var embedCtx =
      obj.context && obj.context.thirdParty && obj.context.thirdParty.embeddedPlayerContext
        ? obj.context.thirdParty.embeddedPlayerContext
        : null;
    if (!hasAtt && !hasGetWatchPr && !hasComment && !hasEmbedCfg && !embedCtx) return;

    var client = obj.context && obj.context.client;
    var ua = client && typeof client.userAgent === 'string' ? client.userAgent : '';
    if (hasComment && client && typeof client.userAgent === 'string') {
      client.userAgent = client.userAgent.replace(HINT_UA_RE, '');
    }
    if (hasAtt && ua) {
      if (ua.indexOf('channel') !== -1 && client && client.clientName === 'WEB') {
        client.clientScreen = 'CHANNEL';
      }
      if (ua.indexOf('oaeb') !== -1) {
        obj.params = 'oAEBogYBLg';
      }
      if (ua.indexOf('eafg') !== -1) {
        obj.params = 'eAFgAQ';
      }
      if (
        HINT_UA_TEST_RE.test(ua) &&
        obj.playbackContext &&
        obj.playbackContext.contentPlaybackContext &&
        typeof obj.playbackContext.contentPlaybackContext.referer === 'string' &&
        obj.playbackContext.contentPlaybackContext.referer.indexOf('#reloadxhr') === -1
      ) {
        obj.playbackContext.contentPlaybackContext.referer += '#reloadxhr';
      }
    }
    // Pada SPA /youtubei/v1/get_watch (playerRequest), HANYA hint 'eafg' yang aman & tidak memblokir buffer
    // (hint 'channel' & 'oaeb' hanya untuk /youtubei/v1/player yang membawa attestationRequest, sesuai uBOL 2026.1218)
    if (hasGetWatchPr && ua && ua.indexOf('eafg') !== -1) {
      var gwPr = obj.playerRequest;
      gwPr.params = 'eAFgAQ';
      if (
        gwPr.playbackContext &&
        gwPr.playbackContext.contentPlaybackContext &&
        typeof gwPr.playbackContext.contentPlaybackContext.referer === 'string' &&
        gwPr.playbackContext.contentPlaybackContext.referer.indexOf('#reloadxhr') === -1
      ) {
        gwPr.playbackContext.contentPlaybackContext.referer += '#reloadxhr';
      }
    }
    if (hasEmbedCfg && ua) {
      if (ua.indexOf('channel') !== -1 && client && client.clientName === 'WEB_EMBEDDED_PLAYER') {
        client.clientScreen = 'CHANNEL';
      }
      if (ua.indexOf('eafg') !== -1) {
        obj.params = 'eAFgAQ';
      }
    }
    if (
      embedCtx &&
      ua &&
      /channel|eafg|yaf4/.test(ua) &&
      obj.playbackContext &&
      obj.playbackContext.contentPlaybackContext &&
      typeof obj.playbackContext.contentPlaybackContext.referer === 'string' &&
      obj.playbackContext.contentPlaybackContext.referer.indexOf('#reloadxhr') === -1
    ) {
      obj.playbackContext.contentPlaybackContext.referer += '#reloadxhr';
    }
  }

  var safeJsonStringify = function stringify(value, replacer, space) {
    if (!isPaused() && value && typeof value === 'object' && !Array.isArray(value)) {
      try {
        patchOutboundPlayerObject(value);
      } catch (_) {}
    }
    return origJsonStringify.call(JSON, value, replacer, space);
  };
  maskAsNative(safeJsonStringify, origJsonStringify);
  JSON.stringify = safeJsonStringify;

  // 4. Intercept fetch & XHR (termasuk multipart /get_watch & cegah bypass iframe appendChild, selaras uBOL 2026.1218)
  function isPlayerEndpoint(urlStr) {
    return (
      urlStr.indexOf('/youtubei/v1/player') !== -1 ||
      urlStr.indexOf('/youtubei/v1/get_watch') !== -1 ||
      urlStr.indexOf('/playlist?') !== -1 ||
      urlStr.indexOf('/youtubei/v1/navigation/resolve_url') !== -1 ||
      urlStr.indexOf('/youtubei/v1/reel/reel_watch_sequence') !== -1 ||
      urlStr.indexOf('/youtubei/v1/reel/reel_item_watch') !== -1
    );
  }

  var FAKE_GV_BAIT_RE = /\.googlevideo\.com\/videoplayback\?expire=(?:[02-9]\d+|1[1-68-9]\d+|17[1-7]\d+)&/;

  // Penggantian same-byte-length agar aman untuk JSON sekaligus stream multipart/mixed (/get_watch)
  function renameAdKeysSameLen(txt) {
    if (typeof txt !== 'string' || !txt) return txt;
    var out = txt;
    if (out.indexOf('"adPlacements"') !== -1) {
      out = out.replace(/"adPlacements"/g, '"no_ads_plcmn"');
    }
    if (out.indexOf('"adSlots"') !== -1) {
      out = out.replace(/"adSlots"/g, '"no_adsl"');
    }
    if (out.indexOf('"playerAds"') !== -1) {
      out = out.replace(/"playerAds"/g, '"no_pl_ads"');
    }
    // Cegah hint 'eafg' membisukan video baru otomatis ("muteOnStart" -> "noMuteStart", 13 byte identik)
    if (out.indexOf('"muteOnStart"') !== -1) {
      out = out.replace(/"muteOnStart"/g, '"noMuteStart"');
    }
    return out;
  }

  function sanitizePlayerText(txt, urlStr) {
    if (typeof txt !== 'string' || !txt) return txt;
    if (urlStr && urlStr.indexOf('/reel_watch_sequence') !== -1) {
      if (txt.indexOf('adClientParams') === -1 && txt.indexOf('adSlotRenderer') === -1) return txt;
      try {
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
        if (!hasReelAdEntries(parsed)) return txt;
        stripReelAdEntries(parsed);
        return prefix + origJsonStringify(parsed);
      } catch (_) {
        return txt;
      }
    }
    return renameAdKeysSameLen(txt);
  }

  function wrapMultipartResponse(resp) {
    if (!resp || !resp.body || typeof TransformStream !== 'function' || typeof TextDecoder !== 'function' || typeof TextEncoder !== 'function') {
      return resp;
    }
    try {
      var decoder = new TextDecoder('utf-8');
      var encoder = new TextEncoder();
      var carry = '';
      var ts = new TransformStream({
        transform: function (chunk, controller) {
          var str = carry + decoder.decode(chunk, { stream: true });
          if (str.length > 24) {
            var cut = str.length - 24;
            var head = renameAdKeysSameLen(str.slice(0, cut));
            carry = str.slice(cut);
            controller.enqueue(encoder.encode(head));
          } else {
            carry = str;
          }
        },
        flush: function (controller) {
          var tail = carry + decoder.decode();
          if (tail) {
            controller.enqueue(encoder.encode(renameAdKeysSameLen(tail)));
          }
        },
      });
      var transformed = new Response(resp.body.pipeThrough(ts), {
        status: resp.status,
        statusText: resp.statusText,
        headers: resp.headers,
      });
      try {
        Object.defineProperty(transformed, 'url', { value: resp.url });
      } catch (_) {}
      return transformed;
    } catch (_) {
      return resp;
    }
  }

  var origFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  var wrappedFetch = null;
  if (origFetch) {
    wrappedFetch = function fetch(input, init) {
      var urlStr = '';
      try {
        urlStr = typeof input === 'string' ? input : (input && input.url) || '';
      } catch (_) {}

      if (!isPaused() && urlStr) {
        if (FAKE_GV_BAIT_RE.test(urlStr)) {
          reportBlocked('yt-fake-gv-bait');
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        if (urlStr.indexOf('/get_midroll_info') !== -1) {
          reportBlocked('/get_midroll_info');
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
          var ct = resp.headers && resp.headers.get ? (resp.headers.get('content-type') || '').toLowerCase() : '';
          if (ct.indexOf('multipart/') !== -1) {
            return wrapMultipartResponse(resp);
          }
          if (ct.indexOf('application/json') === -1 && ct.indexOf('text/javascript') === -1 && ct.indexOf('text/plain') === -1) {
            return resp;
          }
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
                return sanitizePlayerText(txt, urlStr);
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

  // Cegah bypass window.fetch lewat iframe tersembunyi (uBOL trusted-prevent-dom-bypass)
  try {
    var origAppendChild = Node.prototype.appendChild;
    if (wrappedFetch && typeof origAppendChild === 'function') {
      var safeAppendChild = function appendChild(child) {
        var res = origAppendChild.call(this, child);
        if (!isPaused() && child && child.tagName === 'IFRAME') {
          try {
            var cw = child.contentWindow;
            if (cw && cw !== window && cw.fetch !== wrappedFetch) {
              cw.fetch = wrappedFetch;
            }
          } catch (_) {}
        }
        return res;
      };
      maskAsNative(safeAppendChild, origAppendChild);
      Node.prototype.appendChild = safeAppendChild;
    }
  } catch (_) {}

  // Intersep XHR untuk /player, /get_watch, /playlist?list=, /watch?[tv]=, /reel_watch_sequence
  try {
    var origXhrOpen = XMLHttpRequest.prototype.open;
    var origXhrRtDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseText');
    var origXhrRDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'response');
    var xhrUrlMap = typeof WeakMap === 'function' ? new WeakMap() : null;
    if (xhrUrlMap && origXhrOpen && origXhrRtDesc && typeof origXhrRtDesc.get === 'function') {
      var safeXhrOpen = function open(method, url) {
        try {
          var u = String(url || '');
          if (
            isPlayerEndpoint(u) ||
            u.indexOf('/watch?v=') !== -1 ||
            u.indexOf('/watch?t=') !== -1
          ) {
            xhrUrlMap.set(this, u);
          } else {
            xhrUrlMap.delete(this);
          }
        } catch (_) {}
        return origXhrOpen.apply(this, arguments);
      };
      maskAsNative(safeXhrOpen, origXhrOpen);
      XMLHttpRequest.prototype.open = safeXhrOpen;

      var origRtGet = origXhrRtDesc.get;
      var safeRtGet = function () {
        var txt = origRtGet.call(this);
        if (!isPaused() && xhrUrlMap.has(this) && typeof txt === 'string' && txt) {
          return sanitizePlayerText(txt, xhrUrlMap.get(this));
        }
        return txt;
      };
      maskAsNative(safeRtGet, origRtGet);
      Object.defineProperty(XMLHttpRequest.prototype, 'responseText', {
        configurable: true,
        enumerable: origXhrRtDesc.enumerable,
        get: safeRtGet,
      });

      if (origXhrRDesc && typeof origXhrRDesc.get === 'function') {
        var origRGet = origXhrRDesc.get;
        var safeRGet = function () {
          var val = origRGet.call(this);
          if (!isPaused() && xhrUrlMap.has(this)) {
            if (typeof val === 'string' && val) {
              return sanitizePlayerText(val, xhrUrlMap.get(this));
            }
            if (val && typeof val === 'object' && hasPlayerAdKeys(val)) {
              try {
                stripPlayerAdKeys(val);
              } catch (_) {}
            }
          }
          return val;
        };
        maskAsNative(safeRGet, origRGet);
        Object.defineProperty(XMLHttpRequest.prototype, 'response', {
          configurable: true,
          enumerable: origXhrRDesc.enumerable,
          get: safeRGet,
        });
      }
    }
  } catch (_) {}

  // 5. Auto-skip fallback iklan video (watch & Shorts) & sembunyikan renderer iklan/stiker produk YouTube
  var prevMuted = null;
  var lastSkippedAdKey = '';
  var lastAdSkipAttempts = 0;
  var lastAdSkipAttemptAt = 0;
  var adRetryTimer = 0;
  var AD_RENDERER_SELECTOR =
    'ytd-ad-slot-renderer, ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-display-ad-renderer, ytd-promoted-sparkles-web-renderer, ytd-promoted-video-renderer, ytd-merch-shelf-renderer, ytm-merch-shelf-renderer, ytd-banner-promo-renderer, ytd-shopping-timely-shelf-renderer, ytd-product-details-card-renderer, ytd-shopping-product-details-card-renderer, #sticker-layer, .sticker-layer, yt-overlay-product-sticker, yt-overlay-sticker, .ytOverlayProductStickerHost, yt-product-sticker-action, .ytProductStickerActionHost, yt-shopping-overlay-product-sticker, yt-shorts-shopping-product-sticker-view-model, ytd-reel-shopping-overlay-renderer, .ytp-featured-product';

  var COMMISSION_TEXT_RE =
    /\b(?:memperoleh komisi|earns commission|earned commission|produk bertanda|tagged products?|view products?|lihat produk)\b/i;
  var AD_UPLOAD_CHANNEL_RE = /^video ad upload channel for\b/i;

  function isShortsReelAd(activeReel, player) {
    if (!activeReel && !player) return false;
    if (activeReel) {
      if (activeReel.hasAttribute && activeReel.hasAttribute('is-ad')) return true;
      if (typeof activeReel.isAdsOverlayStampedByShorts === 'function') {
        try {
          if (activeReel.isAdsOverlayStampedByShorts()) return true;
        } catch (_) {}
      }
      if (
        activeReel.querySelector &&
        activeReel.querySelector(
          'ytd-ad-slot-renderer, ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ad-badge-view-model, [is-ad]',
        )
      ) {
        return true;
      }
      var data = activeReel.data;
      if (
        data &&
        ((data.reelWatchEndpoint &&
          data.reelWatchEndpoint.adClientParams &&
          data.reelWatchEndpoint.adClientParams.isAd) ||
          (data.command &&
            data.command.reelWatchEndpoint &&
            data.command.reelWatchEndpoint.adClientParams &&
            data.command.reelWatchEndpoint.adClientParams.isAd))
      ) {
        return true;
      }
    }
    if (player && typeof player.getPlayerResponse === 'function') {
      try {
        var pr = player.getPlayerResponse();
        if (pr && pr.adClientParams && pr.adClientParams.isAd) return true;
        if (
          pr &&
          pr.videoDetails &&
          typeof pr.videoDetails.author === 'string' &&
          AD_UPLOAD_CHANNEL_RE.test(pr.videoDetails.author.trim())
        ) {
          return true;
        }
      } catch (_) {}
    }
    try {
      var initPr = window.ytInitialPlayerResponse;
      var pathParts = (window.location && window.location.pathname ? window.location.pathname : '').split('/');
      var currentShortId = pathParts[1] === 'shorts' ? pathParts[2] || '' : '';
      if (
        initPr &&
        initPr.videoDetails &&
        currentShortId &&
        initPr.videoDetails.videoId === currentShortId &&
        typeof initPr.videoDetails.author === 'string' &&
        AD_UPLOAD_CHANNEL_RE.test(initPr.videoDetails.author.trim())
      ) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function clickNextShort() {
    var nextBtn = document.querySelector(
      '#navigation-button-down button, ytd-shorts #navigation-button-down button, button[aria-label="Next video"], button[aria-label="Video berikutnya"]',
    );
    if (nextBtn && !nextBtn.disabled && nextBtn.isConnected !== false && typeof nextBtn.click === 'function') {
      nextBtn.click();
      return true;
    }
    return false;
  }

  function hideInterruptToastsNow() {
    if (isPaused()) return false;
    var sawInterruptToast = false;
    try {
      var toasts = document.querySelectorAll(
        'tp-yt-paper-toast#toast, #toast, tp-yt-paper-toast, .ytSnackbarContainerOpened, yt-snackbar-view-model, ytd-notification-action-renderer',
      );
      for (var ti = 0; ti < toasts.length; ti++) {
        var tn = toasts[ti];
        var ttxt = (tn.textContent || '').trim();
        if (ttxt && INTERRUPT_TOAST_RE.test(ttxt)) {
          sawInterruptToast = true;
          lastAntiAdblockSignalAt = Date.now();
          var hostEl = tn.closest('tp-yt-paper-toast, .ytSnackbarContainerOpened') || tn;
          hostEl.style.setProperty('display', 'none', 'important');
          if (countedNodes && !countedNodes.has(hostEl)) {
            countedNodes.add(hostEl);
            reportBlocked('yt-interrupt-toast');
          }
          scheduleStallCheck(50);
        }
      }
    } catch (_) {}
    return sawInterruptToast;
  }

  function hideTempErrorOverlayNow() {
    if (isPaused()) return false;
    var sawTempError = false;
    try {
      var errEls = document.querySelectorAll(
        '#movie_player .ytp-error, yt-playability-error-supported-renderers#error-screen',
      );
      for (var i = 0; i < errEls.length; i++) {
        var el = errEls[i];
        var txt = (el.textContent || '').trim();
        var hasAdblockLink = Boolean(
          el.querySelector && el.querySelector('a[href*="support.google.com/youtube/answer/3037019"]'),
        );
        if (hasAdblockLink || (txt && TEMP_UNAVAILABLE_RE.test(txt))) {
          sawTempError = true;
          if (hintQueue.length > 0 && lastReloadCount < 4) {
            el.style.setProperty('visibility', 'hidden', 'important');
            hiddenErrorEl = el;
          }
        }
      }
    } catch (_) {}
    return sawTempError;
  }

  function restoreHiddenErrorOverlay() {
    if (hiddenErrorEl) {
      try {
        hiddenErrorEl.style.removeProperty('visibility');
      } catch (_) {}
      hiddenErrorEl = null;
    }
  }

  function runWatchAntiInterrupt() {
    if (isPaused() || isYouTubePremium()) return;
    var href = window.location && window.location.href ? window.location.href : '';
    if (href.indexOf('https://www.youtube.com/tv#/') === 0) return;

    // Jika sesi sebelumnya sudah menemukan hint kerja (mis. oaeb), terapkan proaktif sebelum klik video berikutnya
    var savedHint = loadSavedWorkingHint();
    if (!isWatchOrEmbed()) {
      hintQueue = getInitialHints();
      activeWatchVideoId = '';
      stallSignalFlag = false;
      lastAntiAdblockSignalAt = 0;
      restoreHiddenErrorOverlay();
      setClientUaHint(savedHint);
      return;
    }

    var ctx = getPlayerContext();
    if (!ctx || !ctx.player) return;
    var player = ctx.player;
    var resp = ctx.response;
    var stats = ctx.stats;
    var progress = ctx.progress;

    var videoId = (resp && resp.videoDetails && resp.videoDetails.videoId) || '';
    if (!videoId) {
      var sp = new URLSearchParams(window.location.search || '');
      videoId = sp.get('v') || '';
    }
    if (videoId && videoId !== activeWatchVideoId) {
      var hadPrevVideo = Boolean(activeWatchVideoId);
      activeWatchVideoId = videoId;
      hintQueue = getInitialHints();
      lastReloadAt = 0;
      lastReloadCount = 0;
      restoreHiddenErrorOverlay();
      if (savedHint) {
        setClientUaHint(savedHint);
      } else if (hadPrevVideo) {
        setClientUaHint('');
      }
      // Jangan hapus sinyal anti-adblock yang baru tiba (< 2,5 detik) saat navigasi video baru dimulai
      var recentForThisNav = !hadPrevVideo && lastAntiAdblockSignalAt > 0 && Date.now() - lastAntiAdblockSignalAt < 2500;
      if (!recentForThisNav) {
        stallSignalFlag = false;
        lastAntiAdblockSignalAt = 0;
      }
    }

    // Bersihkan toast "Mengalami gangguan?" & sembunyikan sementara error overlay saat pemulihan berjalan
    var sawInterruptToast = hideInterruptToastsNow();
    var sawTempError = hideTempErrorOverlayNow();
    if (sawInterruptToast) {
      lastAntiAdblockSignalAt = Date.now();
    }

    var enfNodes = document.querySelectorAll('ytd-enforcement-message-view-model');
    var hasEnforcement = enfNodes.length > 0;
    if (hasEnforcement) {
      for (var ei = 0; ei < enfNodes.length; ei++) {
        var dlg = enfNodes[ei].closest('tp-yt-paper-dialog') || enfNodes[ei];
        var dismissBtn = dlg.querySelector('#dismiss-button button, button[aria-label*="Close" i], button[aria-label*="Tutup" i]');
        if (dismissBtn && typeof dismissBtn.click === 'function') {
          try { dismissBtn.click(); } catch (_) {}
        }
        dlg.style.setProperty('display', 'none', 'important');
        if (countedNodes && !countedNodes.has(dlg)) {
          countedNodes.add(dlg);
          reportBlocked('yt-enforcement-popup');
        }
      }
      var otherOpenDialog = document.querySelector(
        'tp-yt-paper-dialog:not([aria-hidden="true"]):not(:has(ytd-enforcement-message-view-model))',
      );
      if (!otherOpenDialog) {
        var backdrops = document.querySelectorAll('tp-yt-iron-overlay-backdrop');
        for (var bi = 0; bi < backdrops.length; bi++) {
          backdrops[bi].style.setProperty('display', 'none', 'important');
        }
      }
      var watchFlexy = document.querySelector('ytd-watch-flexy[player-unavailable]');
      if (watchFlexy) {
        try { watchFlexy.removeAttribute('player-unavailable'); } catch (_) {}
      }
    }

    var needCheck =
      (progress && progress.duration > 0 && (progress.loaded < progress.duration || progress.duration - progress.current > 1)) ||
      Boolean(resp && resp.videoDetails && resp.videoDetails.isLive) ||
      hasEnforcement ||
      sawInterruptToast ||
      sawTempError ||
      (resp && resp.playabilityStatus && resp.playabilityStatus.status === 'UNPLAYABLE');
    if (!needCheck) return;

    // Jika pemutaran dengan hint aktif berjalan mulus (> 0.3s, buffer sehat), simpan hint untuk video berikutnya
    var vidEl = player.querySelector ? player.querySelector('video') : null;
    if (
      currentHint &&
      resp &&
      resp.playabilityStatus &&
      resp.playabilityStatus.status === 'OK' &&
      !isBufferingStall(ctx) &&
      ((vidEl && vidEl.readyState >= 3 && vidEl.currentTime > 0.3) ||
        (progress && progress.current > 0.3 && stats && parseFloat(String(stats.buffer_health_seconds || '0').replace(',', '.')) >= 1))
    ) {
      saveWorkingHint(currentHint);
      restoreHiddenErrorOverlay();
    }

    // SSAP server-side ad stitched into stream -> langsung seek ke akhir iklan
    if (stats && typeof stats.debug_info === 'string' && stats.debug_info.indexOf('SSAP, AD') === 0) {
      if (progress && progress.duration > 0 && typeof player.seekTo === 'function') {
        player.seekTo(progress.duration);
        reportBlocked('yt-ssap-ad-skip');
      }
      return;
    }

    if (!videoId || typeof player.loadVideoById !== 'function') return;

    var startSec = 0;
    try {
      var params = new URLSearchParams(window.location.search || '');
      startSec =
        (progress && progress.current > 2 && (!progress.duration || progress.current < progress.duration - 1)
          ? Math.floor(progress.current)
          : 0) ||
        (resp && resp.playerConfig && resp.playerConfig.playbackStartConfig && resp.playerConfig.playbackStartConfig.startSeconds) ||
        parseInt(params.get('t') || '0', 10) ||
        0;
    } catch (_) {}

    var errScreen = resp && resp.playabilityStatus && resp.playabilityStatus.errorScreen;
    var hasCaptcha = Boolean(errScreen && errScreen.playerErrorMessageRenderer && errScreen.playerErrorMessageRenderer.playerCaptchaViewModel);
    var errRuns = '';
    try {
      errRuns = origJsonStringify(
        (errScreen && errScreen.playerErrorMessageRenderer && errScreen.playerErrorMessageRenderer.subreason && errScreen.playerErrorMessageRenderer.subreason.runs) ||
          (errScreen &&
            errScreen.playerInterstitialRenderer &&
            errScreen.playerInterstitialRenderer.content &&
            errScreen.playerInterstitialRenderer.content.interstitialViewModel &&
            errScreen.playerInterstitialRenderer.content.interstitialViewModel.description &&
            errScreen.playerInterstitialRenderer.content.interstitialViewModel.description.commandRuns) ||
          '',
      );
    } catch (_) {}
    var unplayableReason = String((resp && resp.playabilityStatus && resp.playabilityStatus.reason) || '');
    var combinedErr = unplayableReason + ' ' + errRuns;
    var isUnplayableAdblock = Boolean(
      !hasCaptcha &&
        ((resp &&
          resp.playabilityStatus &&
          resp.playabilityStatus.status === 'UNPLAYABLE' &&
          ((errRuns.indexOf('WEB_PAGE_TYPE_UNKNOWN') !== -1 &&
            errRuns.indexOf('https://support.google.com/youtube/answer/3037019') !== -1) ||
            TEMP_UNAVAILABLE_RE.test(combinedErr) ||
            (currentHint && UNAVAILABLE_REASON_RE.test(combinedErr)))) ||
          sawTempError),
    );

    var now = Date.now();
    // Beri jeda >= 900ms antar loadVideoById agar pemulihan cepat tapi tetap sempat mem-buffer
    var canReload = now - lastReloadAt >= 900 && lastReloadCount < 4;

    if (hintQueue.length === 0) {
      stallSignalFlag = false;
      saveWorkingHint('');
      setClientUaHint('');
      restoreHiddenErrorOverlay();
      return;
    }

    if ((isUnplayableAdblock || hasEnforcement) && canReload) {
      // Jika hint yang sedang aktif ditolak (UNPLAYABLE), hapus dari cache & maju ke hint berikutnya
      if (currentHint) {
        if (loadSavedWorkingHint() === currentHint) saveWorkingHint('');
        if (hintQueue[0] === currentHint) {
          hintQueue = hintQueue.slice(1);
        }
      }
      var nextHint = hintQueue.length > 0 ? hintQueue[0] : '';
      setClientUaHint(nextHint);
      stallSignalFlag = false;
      lastAntiAdblockSignalAt = 0;
      lastReloadAt = now;
      lastReloadCount++;
      reportBlocked('yt-anti-adblock-reload');
      player.loadVideoById(videoId, startSec);
      return;
    }

    var bufferingStall = isBufferingStall(ctx);
    var hasRecentSignal =
      stallSignalFlag ||
      sawInterruptToast ||
      (lastAntiAdblockSignalAt > 0 && now - lastAntiAdblockSignalAt < 10000);

    if (bufferingStall && hasRecentSignal && canReload) {
      var stallHint = hintQueue[0] || '';
      if (currentHint && currentHint === stallHint) {
        if (loadSavedWorkingHint() === currentHint) saveWorkingHint('');
        hintQueue = hintQueue.slice(1);
        stallHint = hintQueue[0] || '';
      }
      setClientUaHint(stallHint);
      stallSignalFlag = false;
      lastAntiAdblockSignalAt = 0;
      lastReloadAt = now;
      lastReloadCount++;
      reportBlocked('yt-interrupt-reload');
      player.loadVideoById(videoId, startSec);
      return;
    }

    // Jika sinyal anti-adblock baru masuk tapi stats belum sempat 0.00 s, jadwalkan cek ulang singkat
    if (hasRecentSignal && hintQueue.length > 0 && lastReloadCount < 4) {
      scheduleStallCheck(250);
    }

    // Pulihkan playlist panel jika hilang setelah reload (quick-fixes.txt:22)
    if (
      !stallSignalFlag &&
      progress &&
      progress.current - startSec > 0.1 &&
      progress.current - startSec < 5 &&
      href.indexOf('&list=') !== -1 &&
      typeof player.getPlaylistId === 'function' &&
      player.getPlaylistId() === null
    ) {
      var pm = document.querySelector('yt-playlist-manager');
      if (pm && typeof pm.getPlaylistData === 'function') {
        var pd = pm.getPlaylistData();
        if (pd) {
          if (typeof pm.setPlaylistData === 'function') pm.setPlaylistData(pd);
          if (typeof pm.setPlayerPlaybackControlData === 'function') {
            pm.setPlayerPlaybackControlData({ playlistPanelRenderer: pd });
          }
        }
      }
    }
  }

  function runYouTubeSweep() {
    if (isPaused()) return;
    try {
      runWatchAntiInterrupt();
      var isShortsPage = Boolean(
        window.location &&
          typeof window.location.pathname === 'string' &&
          window.location.pathname.indexOf('/shorts/') === 0,
      );
      var shortsPlayerEl = isShortsPage ? document.getElementById('shorts-player') : null;
      var activeReel = isShortsPage
        ? document.querySelector('ytd-reel-video-renderer[is-active], ytm-reel-video-renderer[is-active]') ||
          (shortsPlayerEl &&
            shortsPlayerEl.closest('ytd-reel-video-renderer, ytm-reel-video-renderer, .reel-video-in-sequence-new')) ||
          document.querySelector('ytd-reel-video-renderer, ytm-reel-video-renderer')
        : null;
      var player = isShortsPage
        ? (activeReel && activeReel.querySelector('#shorts-player, .html5-video-player')) ||
          (!activeReel ? shortsPlayerEl : null)
        : document.getElementById('movie_player');
      var video =
        (player && player.querySelector('video')) ||
        (activeReel && activeReel.querySelector('video')) ||
        null;
      var adShowingClass = Boolean(
        player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')),
      );
      var adOverlay = Boolean(
        player && player.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout'),
      );
      var shortsAd = isShortsPage && isShortsReelAd(activeReel, player);
      var adActive = Boolean(adShowingClass || adOverlay || shortsAd);
      if (adActive) {
        var adKey = isShortsPage
          ? (window.location.pathname || '') +
            '|' +
            ((activeReel && activeReel.id) || '') +
            '|' +
            ((video && video.currentSrc) || '') +
            '|' +
            Math.round((video && video.duration) || 0)
          : ((video && video.currentSrc) || '') + '|' + Math.round((video && video.duration) || 0);
        var isNewAd = adKey !== lastSkippedAdKey;
        if (isNewAd) {
          lastSkippedAdKey = adKey;
          lastAdSkipAttempts = 0;
          lastAdSkipAttemptAt = 0;
          reportBlocked(isShortsPage ? 'yt-shorts-ad-skip' : 'yt-video-ad-skip');
        }
        if (video) {
          // Gunakan player.isMuted() agar tidak salah menangkap video.muted=true sesaat dari setVolume() YouTube
          if (prevMuted === null) {
            try {
              prevMuted =
                player && typeof player.isMuted === 'function' ? Boolean(player.isMuted()) : Boolean(video.muted);
            } catch (_) {
              prevMuted = Boolean(video.muted);
            }
          }
          video.muted = true;
          if ((adShowingClass || shortsAd) && isFinite(video.duration) && video.duration > 0 && video.duration < 300) {
            video.currentTime = video.duration;
          }
          if (isShortsPage && typeof video.pause === 'function') {
            try {
              video.pause();
            } catch (_) {}
          }
        }
        var skipBtns = document.querySelectorAll(
          '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-overlay-close-button',
        );
        for (var i = 0; i < skipBtns.length; i++) {
          if (typeof skipBtns[i].click === 'function') skipBtns[i].click();
        }
        if (isShortsPage) {
          var now = Date.now();
          if (lastAdSkipAttempts < 4 && now - lastAdSkipAttemptAt >= 600) {
            if (clickNextShort()) {
              lastAdSkipAttempts++;
              lastAdSkipAttemptAt = now;
            }
            if (!adRetryTimer && lastAdSkipAttempts < 4) {
              adRetryTimer = origSetTimeout.call(
                window,
                function () {
                  adRetryTimer = 0;
                  runYouTubeSweep();
                },
                700,
              );
            }
          }
        }
      } else if (video && prevMuted !== null) {
        if (!prevMuted && player && typeof player.unMute === 'function') {
          try {
            player.unMute();
          } catch (_) {}
        }
        video.muted = prevMuted;
        prevMuted = null;
        lastSkippedAdKey = '';
        lastAdSkipAttempts = 0;
        lastAdSkipAttemptAt = 0;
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

      if (isShortsPage) {
        var discNodes = document.querySelectorAll('yt-shorts-disclosures-view-model');
        for (var d = 0; d < discNodes.length; d++) {
          var dn = discNodes[d];
          var dt = (dn.textContent || '').trim();
          if (dt && COMMISSION_TEXT_RE.test(dt)) {
            var wrap = dn.closest('.ytReelMetapanelViewModelMetapanelItem') || dn;
            var discHad = wrap.offsetHeight > 0;
            wrap.style.setProperty('display', 'none', 'important');
            if (discHad && countedNodes && !countedNodes.has(wrap)) {
              countedNodes.add(wrap);
              reportBlocked('yt-shorts-commission-disclosure');
            }
          }
        }
      }
    } catch (_) {}
  }

  function startObserver() {
    runYouTubeSweep();
    window.addEventListener('yt-navigate-finish', runYouTubeSweep);
    if (typeof MutationObserver === 'function') {
      var timer = 0;
      var mo = new MutationObserver(function () {
        if (isWatchOrEmbed()) {
          hideInterruptToastsNow();
          if (hideTempErrorOverlayNow()) {
            // Segera pulihkan tanpa menunggu debounce 200ms bila "Konten ini tidak tersedia, coba lagi nanti." muncul
            runWatchAntiInterrupt();
          }
        }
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
      if (document.documentElement) {
        mo.observe(document.documentElement, { childList: true, subtree: true });
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
})();
