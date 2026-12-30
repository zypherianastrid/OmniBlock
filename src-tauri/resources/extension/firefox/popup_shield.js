// OmniBlock Intent-Aware Anti-Popunder, Click-Jacking & Redirect Shield (runs before popup_blocker.js in MAIN world)
(function initOmniBlockPopupShield() {
  var _obHost = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
  var _obExcludedRe =
    /(?:^|\.)(?:google\.(?:com|co\.[a-z]{2}|[a-z]{2})|youtube\.com|googleapis\.com|gstatic\.com|googleusercontent\.com|microsoft\.com|microsoftonline\.com|live\.com|apple\.com|icloud\.com|github\.com|openai\.com|chatgpt\.com|claude\.ai|claude\.com|claude\.site|claudeusercontent\.com|anthropic\.com|figma\.com|canva\.com|notion\.so|accounts\.firefox\.com|challenges\.cloudflare\.com|hcaptcha\.com|arkoselabs\.com|funcaptcha\.com|recaptcha\.net)$/i;
  function _obIsExcludedContext() {
    if (_obHost && _obExcludedRe.test(_obHost)) return true;
    var p = (window.location && window.location.pathname ? window.location.pathname : '').toLowerCase();
    if (p.indexOf('/cdn-cgi/challenge-platform') === 0) return true;
    if (!_obHost) {
      try {
        var ao = window.location && window.location.ancestorOrigins;
        if (ao && ao.length) {
          for (var i = 0; i < ao.length; i++) {
            var ah = new URL(ao[i]).hostname.toLowerCase();
            if (_obExcludedRe.test(ah)) return true;
          }
        }
      } catch (_) {}
      try {
        if (document.referrer) {
          var rh = new URL(document.referrer).hostname.toLowerCase();
          if (_obExcludedRe.test(rh)) return true;
        }
      } catch (_) {}
    }
    return false;
  }
  if (_obIsExcludedContext()) {
    return;
  }
  if (window.__omniblockPopupShield) return;
  window.__omniblockPopupShield = true;

  // Pola URL iklan, popunder, judol, dan jaringan redirect agresif (selalu diblokir)
  var AD_OR_POP_RE =
    /(?:\/0ads\/|\/img\/ads\/|\/banner\/get|\/banner-ads\/|popunder|popads|popcash|popmyads|popundertotal|propellerads|propu\.sh|monetag|acscdn|adsterra|highperformanceformat|topcreativeformat|effectivegatecpm|highrevenuegate|profitabledisplaynetwork|profitablegate|profitablecpmrate|revenuecpmgate|hilltopads|clickadu|galaksion|clickadilla|exoclick|exosrv|exdynsrv|pemsrv|juicyads|magsrv|realsrv|tsyndicate|trafficjunky|trafficstars|trafficfactory|adspyglass|plugrush|eroadvertising|adnium|onclickalgo|onclickperformance|admaven|adcash|adskeeper|kadam\.net|adxadserv|bidvertiser|adxcore|adxpansion|adsrvmedia|al5sm\.com|otieu\.com|groleegni\.net|gizokraijaw\.net|libtl\.com|onmarshtompor\.com|tzegilo\.com|outoctillerytor\.com|alwingulla\.com|dolohen\.com|gleamingsprings\.com|thaudray\.com|paupsobor\.com|wpadmngr\.com|go\.xlirdr\.com|go\.xlivrdr\.com|go\.mnaspm\.com|creative\.mnaspm\.com|bngpt\.com|bngpromo\.com|mgid|sbobet|pragmatic|pgsoft|habanero|spadegaming|joker123|dominoqq|mixparlay|gacor|maxwin|jackpot|togel|judol|casino|kasino|rungkad|keluaran|\bjudi\d*\b|\bslot\d*\b|\btoto\d*\b|\bscatter\b|\bbandar\b|\bwithdraw\b|\bdepo(?:sit)?\b|[a-z]{3,}(?:77|777|88|888|89|99|138|168|188|288|303|365|4d)\b|klik\.fun|goratu\.site|akseskaiko\.cam|kegz\.site|menujupenta\.site|injd\.site|orangarab\.fun|edmondgroovy\.com|goid\.space|terbangrusia\.site|bergurukecina\.fun|loanbixby\.com|leotardbossage\.com|shrinkearn\.com)/i;

  // Pola path/query smartlink rotating (Adsterra, Monetag, PropellerAds, 1xBet/1xLite mirrors, dll.)
  var SMARTLINK_RE =
    /(?:\/4\/[0-9a-f]{24,40}(?:\/|$|\?)|\/[a-z]\/\d{2,5}\/[A-Za-z0-9_-]{50,}|\b1x(?:bet|lite|win|slot)\b|\bnewpb\[\]|\/(?:afu|popunder|smartlink)\.php\b)/i;

  var CLOAKED_REDIRECT_RE =
    /(?:\/(?:go|out|away|visit|redirect|redir|track|click|ads?|sponsor|promo|ref|aff)\b|[?&](?:u|url|dest|target|to|out|go|redir|redirect|adurl|link)=https?(?:%3A|:))/i;

  var SAFE_AUTH_PAY_HOST_RE =
    /(?:^|\.)(?:accounts\.google\.com|google\.(?:com|co\.[a-z]{2})|drive\.google\.com|docs\.google\.com|youtube\.com|youtu\.be|github\.com|gitlab\.com|bitbucket\.org|discord\.(?:com|gg)|t\.me|telegram\.(?:org|me)|wa\.me|whatsapp\.com|twitter\.com|x\.com|microsoftonline\.com|login\.live\.com|appleid\.apple\.com|facebook\.com|paypal\.com|stripe\.com|checkout\.stripe\.com|midtrans\.com|xendit\.co|doku\.com|claude\.ai|claude\.com|claude\.site|claudeusercontent\.com|anthropic\.com|challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net)$/i;

  var SAFE_DOWNLOAD_HOST_RE =
    /(?:^|\.)(?:drive\.google\.com|docs\.google\.com|mediafire\.com|mega\.(?:nz|co\.nz|io)|gofile\.io|pixeldrain\.com|terabox\.com|1024terabox\.com|teraboxapp\.com|dropbox\.com|onedrive\.live\.com|1drv\.ms|box\.com|sourceforge\.net|archive\.org|1fichier\.com|buzzheavier\.com|workupload\.com|krakenfiles\.com|send\.cm|catbox\.moe|github\.com|gitlab\.com|bitbucket\.org|huggingface\.co|raw\.githubusercontent\.com|release-assets\.githubusercontent\.com|objects\.githubusercontent\.com)$/i;

  var PLAY_CONTROL_RE =
    /\b(?:play|putar|vjs-big-play|jw-icon-display|jw-display-icon|plyr__control|ytp-play|play-btn|btn-play|play-button|playbutton)\b/i;

  var ACTION_BUTTON_RE =
    /\b(?:download|unduh|save|simpan|export|ekspor|login|log in|sign\s*in|masuk|register|daftar|sign\s*up|auth|oauth|verify|verifikasi|pay|bayar|checkout|purchase|beli|subscribe|get\s*link|lanjut|continue|server|mirror|drive|mediafire|mega|gofile|pixeldrain|terabox|dropbox|share|bagikan|copy|salin|submit|kirim|send|install|pasang|update|perbarui|print|cetak|preview|pratinjau|open|buka|view|lihat|magnet|torrent|zip|rar|7z|pdf|apk|exe|mp4|mkv)\b/i;

  var nativeOpen = typeof window.open === 'function' ? window.open.bind(window) : null;
  var nativeAnchorClick = HTMLAnchorElement && HTMLAnchorElement.prototype ? HTMLAnchorElement.prototype.click : null;
  var nativeFormSubmit = HTMLFormElement && HTMLFormElement.prototype ? HTMLFormElement.prototype.submit : null;

  var GESTURE_TTL_MS = 1800;
  var LINK_TTL_MS = 1200;
  var REVERSE_POP_TTL_MS = 2500;

  // Melacak pembukaan tab baru yang sah agar redirect balik tab utama (reverse popunder) dapat diblokir
  var lastAllowedOpen = {
    ts: 0,
    href: '',
    origin: '',
  };

  function recordAllowedOpen(rawUrl) {
    var p = parseUrl(rawUrl);
    if (!p) return;
    lastAllowedOpen = {
      ts: Date.now(),
      href: p.href,
      origin: p.origin,
    };
  }

  function isReversePopunderWindow() {
    return lastAllowedOpen.ts > 0 && Date.now() - lastAllowedOpen.ts <= REVERSE_POP_TTL_MS;
  }

  // Deteksi redirect tab utama (same-tab) yang membajak klik atau mengeksekusi reverse popunder
  function shouldBlockSameTabRedirect(rawUrl, options) {
    options = options || {};
    var trimmed = String(rawUrl || '').trim();
    if (!trimmed) return false;
    var parsed = parseUrl(trimmed);
    if (!parsed) return false;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    // Jangan ganggu navigasi same-origin (hindari false positive pada rute lokal seperti /deposit atau /slots)
    if (isSameOrigin(parsed)) return false;
    if (AD_OR_POP_RE.test(parsed.href) || SMARTLINK_RE.test(parsed.href)) return true;
    if (isSafeAuthPay(parsed) || isSafeDownloadHost(parsed)) return false;

    // 1. Reverse popunder: tab baru sah baru saja dibuka (< 2,5 detik), lalu tab utama
    //    dialihkan ke domain pihak ketiga lain yang tidak berhubungan.
    if (
      !options.isDirectAnchorMatch &&
      isReversePopunderWindow() &&
      parsed.origin !== lastAllowedOpen.origin &&
      parsed.href !== lastAllowedOpen.href
    ) {
      return true;
    }

    // 2. Bait-and-switch click hijack: user mengklik link <a href="X">, tetapi skrip mengalihkan
    //    tab utama ke domain pihak ketiga lain Y (bukan origin X dan bukan same-origin).
    if (
      !options.isDirectAnchorMatch &&
      isGestureFresh(GESTURE_TTL_MS) &&
      currentGesture.intent === 'DOWNLOAD_OR_ACTION' &&
      currentGesture.href
    ) {
      var clickedParsed = parseUrl(currentGesture.href);
      if (clickedParsed && clickedParsed.origin !== parsed.origin && parsed.href !== currentGesture.href) {
        return true;
      }
    }

    // 3. Redirect lintas origin langsung dari skrip saat user mengklik ruang kosong, tombol Play, atau overlay trap
    if (
      options.fromScript &&
      isGestureFresh(GESTURE_TTL_MS) &&
      (currentGesture.intent === 'PLAY_MEDIA' ||
        currentGesture.intent === 'TEXT_OR_EMPTY' ||
        currentGesture.blockedOverlay)
    ) {
      return true;
    }

    return false;
  }

  // Intent state for the most recent trusted user gesture
  // intent: 'NONE' | 'TEXT_OR_EMPTY' | 'PLAY_MEDIA' | 'DOWNLOAD_OR_ACTION'
  var currentGesture = {
    intent: 'NONE',
    ts: 0,
    href: '',
    isDownload: false,
    consumed: false,
    blockedOverlay: false,
    form: null,
  };
  var isForwardingClick = false;
  var lastForwardTs = 0;
  var pendingOverlayForward = null;

  function reportBlocked(category, detail) {
    try {
      window.postMessage(
        {
          __omniblockEvent: 'blocked',
          category: category || 'popup',
          detail: String(detail || 'about:blank').slice(0, 120),
        },
        '*',
      );
    } catch (_) {}
  }

  function isPaused() {
    var ds = document.documentElement && document.documentElement.dataset;
    return Boolean(ds && (ds.omniblockPaused === '1' || ds.obBlockPopups === '0'));
  }

  function parseUrl(u) {
    try {
      return new URL(String(u || ''), window.location.href);
    } catch (_) {
      return null;
    }
  }

  function isSameOrigin(parsed) {
    return Boolean(parsed && parsed.origin === window.location.origin);
  }

  function isSafeAuthPay(parsed) {
    return Boolean(parsed && SAFE_AUTH_PAY_HOST_RE.test(parsed.hostname.toLowerCase()));
  }

  function isSafeDownloadHost(parsed) {
    return Boolean(parsed && SAFE_DOWNLOAD_HOST_RE.test(parsed.hostname.toLowerCase()));
  }

  function isGestureFresh(ttl) {
    return currentGesture.ts > 0 && Date.now() - currentGesture.ts <= (ttl || GESTURE_TTL_MS);
  }

  function getElSignature(el) {
    if (!el || !(el instanceof Element)) return '';
    return [
      el.getAttribute('aria-label') || '',
      el.getAttribute('title') || '',
      el.getAttribute('data-action') || '',
      el.getAttribute('data-testid') || '',
      el.id || '',
      typeof el.className === 'string' ? el.className : '',
      el instanceof HTMLInputElement ? el.value || '' : (el.textContent || '').trim().slice(0, 80),
    ].join(' ');
  }

  function isPlayerOrPlayControl(el) {
    if (!el || !(el instanceof Element)) return false;
    var tag = el.tagName;
    if (tag === 'VIDEO' || tag === 'AUDIO') return true;
    var sig = getElSignature(el);
    if (PLAY_CONTROL_RE.test(sig)) return true;
    // Check ancestors for typical play buttons (avoid matching giant wrapper divs with action buttons inside)
    var playAncestor = el.closest(
      '.vjs-big-play-button, .jw-icon-display, .jw-display-icon-container, .plyr__control--overlaid, .ytp-large-play-button, .ytp-play-button, [data-action="play"], [class*="play-btn" i], [class*="btn-play" i], [class*="play-button" i], [class*="playbutton" i], [aria-label*="play" i], [aria-label*="putar" i]',
    );
    if (playAncestor) return true;
    var playerWrap = el.closest('#player, .player, .video-player, .video-js, .jwplayer, .plyr, [class*="player-wrap" i], [class*="video-container" i]');
    if (playerWrap) {
      // Only classify as PLAY_MEDIA if it's NOT an explicit download/login/action button inside the player chrome
      if (!ACTION_BUTTON_RE.test(sig)) return true;
    }
    return false;
  }

  function isDialogBackdrop(el) {
    try {
      if (
        el.hasAttribute('role') ||
        el.hasAttribute('aria-modal') ||
        el.hasAttribute('data-radix-portal') ||
        el.closest('[role="dialog"], [aria-modal="true"], dialog')
      ) {
        return true;
      }
      var cls = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '');
      if (/\b(?:modal-backdrop|radix|dialog-overlay|drawer-backdrop|lightbox-backdrop)\b/i.test(cls)) {
        // Only respect it if an actual visible dialog/modal exists nearby
        return Boolean(document.querySelector('[role="dialog"], [aria-modal="true"], .modal.show, dialog[open]'));
      }
    } catch (_) {}
    return false;
  }

  function isTransparentCover(el) {
    if (!(el instanceof Element) || el === document.body || el === document.documentElement) return false;
    if (el.id === 'omniblock-element-picker-host' || el.hasAttribute('data-omniblock-ui')) return false;
    if (isDialogBackdrop(el)) return false;
    var tag = el.tagName;
    if (tag === 'VIDEO' || tag === 'AUDIO' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
      return false;
    }
    try {
      var cs = getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
      if (cs.pointerEvents === 'none' || cs.visibility === 'hidden' || cs.display === 'none') return false;
      var opacity = parseFloat(cs.opacity || '1');
      var bg = cs.backgroundColor || '';
      var isClearBg = bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)' || /rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.\d+)?\s*\)/i.test(bg);
      var hasBgImg = cs.backgroundImage && cs.backgroundImage !== 'none';
      if (opacity >= 0.15 && (!isClearBg || hasBgImg)) return false;
      // Ignore elements that hold real controls/media/iframes or meaningful visible text
      if (el.querySelector('video, audio, input, textarea, select, button, img, svg, canvas, iframe')) return false;
      var txtLen = (el.innerText || '').trim().length;
      if (txtLen > 0) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function isOverlayTrap(el, x, y) {
    if (!isTransparentCover(el)) return false;
    try {
      var rect = el.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return false;
      var isAnchorBlank = el.tagName === 'A' && String(el.target || '').toLowerCase() === '_blank';
      // Case A: Full-screen or large-area invisible click-jacking shield
      if (rect.width > window.innerWidth * 0.35 && rect.height > window.innerHeight * 0.35) {
        return true;
      }
      // Case B: Empty invisible anchor target="_blank" covering anything sizeable
      if (isAnchorBlank && rect.width >= 60 && rect.height >= 40) {
        return true;
      }
      // Case C: Transparent overlay sitting directly on top of a video/play/iframe/button control
      if (typeof document.elementsFromPoint === 'function' && typeof x === 'number' && typeof y === 'number') {
        var stack = document.elementsFromPoint(x, y);
        var sawEl = false;
        for (var i = 0; i < stack.length; i++) {
          var node = stack[i];
          if (node === el) {
            sawEl = true;
            continue;
          }
          if (!sawEl) continue;
          if (
            node.tagName === 'VIDEO' ||
            node.tagName === 'IFRAME' ||
            node.tagName === 'BUTTON' ||
            isPlayerOrPlayControl(node)
          ) {
            var ur = node.getBoundingClientRect();
            if (ur.width >= 20 && ur.height >= 20 && rect.width >= ur.width * 0.5 && rect.height >= ur.height * 0.5) {
              return true;
            }
          }
        }
      }
    } catch (_) {}
    return false;
  }

  function isUnderPlayerTrapLink(a, x, y) {
    if (!a || String(a.target || '').toLowerCase() !== '_blank') return false;
    if (a.hasAttribute('download')) return false;
    try {
      var parsed = parseUrl(a.href || a.getAttribute('href') || '');
      if (!parsed || isSameOrigin(parsed) || isSafeAuthPay(parsed) || isSafeDownloadHost(parsed)) return false;
      var rect = a.getBoundingClientRect();
      var txt = (a.innerText || '').trim();
      var cs = getComputedStyle(a);
      var positioned = cs.position === 'fixed' || cs.position === 'absolute';
      if (positioned && (parseFloat(cs.opacity || '1') < 0.2 || !txt) && rect.width >= 40 && rect.height >= 30) {
        if (typeof document.elementsFromPoint === 'function' && typeof x === 'number' && typeof y === 'number') {
          var stack = document.elementsFromPoint(x, y);
          for (var i = 0; i < stack.length; i++) {
            var n = stack[i];
            if (n === a || a.contains(n)) continue;
            if (n.tagName === 'VIDEO' || n.tagName === 'IFRAME' || isPlayerOrPlayControl(n)) {
              return true;
            }
          }
        }
      }
    } catch (_) {}
    return false;
  }

  function findUnderControl(x, y, skipEl) {
    if (typeof document.elementsFromPoint !== 'function' || typeof x !== 'number' || typeof y !== 'number') return null;
    try {
      var stack = document.elementsFromPoint(x, y);
      for (var i = 0; i < stack.length; i++) {
        var n = stack[i];
        if (!n || n === skipEl || (skipEl && skipEl.contains(n))) continue;
        if (isTransparentCover(n)) continue;
        if (
          n.tagName === 'BUTTON' ||
          n.tagName === 'VIDEO' ||
          n.tagName === 'AUDIO' ||
          n.tagName === 'A' ||
          n.getAttribute('role') === 'button' ||
          isPlayerOrPlayControl(n)
        ) {
          return n;
        }
      }
    } catch (_) {}
    return null;
  }

  function defuseOverlay(el, ev, shouldForwardClick) {
    ev.stopImmediatePropagation();
    if (shouldForwardClick) {
      ev.preventDefault();
    }
    try {
      el.style.setProperty('pointer-events', 'none', 'important');
      if (shouldForwardClick) {
        el.style.setProperty('display', 'none', 'important');
        el.remove();
      } else {
        pendingOverlayForward = { el: el, x: ev.clientX, y: ev.clientY, ts: Date.now() };
      }
    } catch (_) {}
    reportBlocked('popup', 'overlay-trap');
    currentGesture = {
      intent: 'PLAY_MEDIA',
      ts: Date.now(),
      href: '',
      isDownload: false,
      consumed: true,
      blockedOverlay: true,
      form: null,
    };
    if (shouldForwardClick && !isForwardingClick && Date.now() - lastForwardTs > 120) {
      var under = findUnderControl(ev.clientX, ev.clientY, el);
      if (under && typeof under.click === 'function') {
        isForwardingClick = true;
        lastForwardTs = Date.now();
        pendingOverlayForward = null;
        try {
          if (typeof under.focus === 'function') under.focus({ preventScroll: true });
          under.click();
        } catch (_) {}
        isForwardingClick = false;
      }
    }
  }

  function classifyAnchor(a, ev) {
    var rawHref = String(a.getAttribute('href') || '').trim();
    if (!rawHref || rawHref === '#' || /^javascript:/i.test(rawHref)) {
      if (isPlayerOrPlayControl(a)) return { intent: 'PLAY_MEDIA', href: '', isDownload: false };
      if (ACTION_BUTTON_RE.test(getElSignature(a))) return { intent: 'DOWNLOAD_OR_ACTION', href: '', isDownload: false };
      return { intent: 'TEXT_OR_EMPTY', href: '', isDownload: false };
    }
    var parsed = parseUrl(a.href || rawHref);
    if (!parsed) return { intent: 'TEXT_OR_EMPTY', href: '', isDownload: false };
    if (!isSameOrigin(parsed) && (AD_OR_POP_RE.test(parsed.href) || SMARTLINK_RE.test(parsed.href))) {
      return { intent: 'BLOCK_AD', href: parsed.href, isDownload: false };
    }
    if (a.hasAttribute('download') || /^(?:blob:|data:)/i.test(parsed.href)) {
      return { intent: 'DOWNLOAD_OR_ACTION', href: parsed.href, isDownload: true };
    }
    if (isUnderPlayerTrapLink(a, ev.clientX, ev.clientY)) {
      return { intent: 'BLOCK_OVERLAY_LINK', href: parsed.href, isDownload: false };
    }
    var isCrossOriginCloaked = Boolean(
      !isSameOrigin(parsed) &&
        !isSafeAuthPay(parsed) &&
        !isSafeDownloadHost(parsed) &&
        CLOAKED_REDIRECT_RE.test(parsed.pathname + parsed.search) &&
        String(a.target || '').toLowerCase() === '_blank' &&
        Boolean(a.querySelector('img')),
    );
    if (isCrossOriginCloaked) {
      return { intent: 'BLOCK_AD', href: parsed.href, isDownload: false };
    }
    var rect = a.getBoundingClientRect();
    var acs = getComputedStyle(a);
    var hasText = (a.innerText || '').trim().length > 0;
    var hasMedia = Boolean(a.querySelector('img, svg, canvas, i, span'));
    var notFullscreenTrap = !(rect.width > window.innerWidth * 0.55 && rect.height > window.innerHeight * 0.55 && !hasText);
    var visible =
      rect.width >= 6 &&
      rect.height >= 6 &&
      parseFloat(acs.opacity || '1') >= 0.15 &&
      (hasText || hasMedia) &&
      notFullscreenTrap;
    if (!visible && String(a.target || '').toLowerCase() === '_blank' && !isSameOrigin(parsed)) {
      return { intent: 'BLOCK_OVERLAY_LINK', href: parsed.href, isDownload: false };
    }
    if (visible) {
      var insideVideoPlayer = Boolean(
        a.querySelector('video, audio') ||
          a.closest(
            '#player, .player, .video-player, .video-js, .jwplayer, .plyr, [class*="player-wrap" i], [class*="video-container" i]',
          ),
      );
      if (insideVideoPlayer && isPlayerOrPlayControl(a) && !isSafeDownloadHost(parsed) && !isSafeAuthPay(parsed)) {
        // Link yang membungkus kontrol video player: anggap PLAY_MEDIA kecuali jelas tombol download/action
        if (ACTION_BUTTON_RE.test(getElSignature(a))) {
          return { intent: 'DOWNLOAD_OR_ACTION', href: parsed.href, isDownload: false };
        }
        return { intent: 'PLAY_MEDIA', href: parsed.href, isDownload: false };
      }
      return { intent: 'DOWNLOAD_OR_ACTION', href: parsed.href, isDownload: false };
    }
    return { intent: 'TEXT_OR_EMPTY', href: '', isDownload: false };
  }

  function classifyTarget(target, ev) {
    if (!target || !(target instanceof Element)) return { intent: 'TEXT_OR_EMPTY', href: '', isDownload: false };
    var a = target.closest('a[href]');
    if (a) return classifyAnchor(a, ev);

    var btn = target.closest('button, [role="button"], input[type="submit"], input[type="button"], input[type="image"]');
    if (btn) {
      var sig = getElSignature(btn);
      if (isPlayerOrPlayControl(btn) && !ACTION_BUTTON_RE.test(sig)) {
        return { intent: 'PLAY_MEDIA', href: '', isDownload: false, form: btn.form || null };
      }
      // Button with explicit action/download/login/submit wording, or normal button with text/icon outside video player
      if (ACTION_BUTTON_RE.test(sig) || btn.form || (!isPlayerOrPlayControl(btn) && (sig.trim().length > 0 || btn.querySelector('svg, img, i')))) {
        return { intent: 'DOWNLOAD_OR_ACTION', href: '', isDownload: /\b(?:download|unduh|save|simpan|export|ekspor)\b/i.test(sig), form: btn.form || null };
      }
      return { intent: 'PLAY_MEDIA', href: '', isDownload: false, form: btn.form || null };
    }

    if (isPlayerOrPlayControl(target)) {
      return { intent: 'PLAY_MEDIA', href: '', isDownload: false };
    }

    return { intent: 'TEXT_OR_EMPTY', href: '', isDownload: false };
  }

  function isNewWindowFormTarget(form) {
    if (!form) return false;
    var tgt = String(form.target || '').trim();
    if (!tgt || tgt === '_self' || tgt === '_top' || tgt === '_parent') return false;
    if (tgt.toLowerCase() === '_blank') return true;
    try {
      return !document.querySelector('iframe[name="' + tgt.replace(/"/g, '') + '"]');
    } catch (_) {
      return true;
    }
  }

  // Inti keputusan: bolehkah popup / tab baru dibuka untuk rawUrl?
  function shouldAllowPopup(rawUrl, options) {
    options = options || {};
    var trimmed = String(rawUrl || '').trim();
    if (!trimmed || /^about:(?:blank|srcdoc)/i.test(trimmed)) return false;
    if (/^(?:javascript|vbscript):/i.test(trimmed)) return false;

    var parsed = parseUrl(trimmed);
    if (!parsed) return false;
    if (!isSameOrigin(parsed) && (AD_OR_POP_RE.test(parsed.href) || SMARTLINK_RE.test(parsed.href))) return false;

    // download/blob/data selalu diizinkan jika tidak diblokir AD_OR_POP_RE
    if (options.isDownloadAttr || /^(?:blob:|data:)/i.test(parsed.href)) return true;

    // Tidak ada interaksi manusia segar -> BLOKIR semua popup otomatis
    if (!isGestureFresh(GESTURE_TTL_MS)) return false;

    // Klik teks kosong / overlay trap -> BLOKIR popup agar interaksi tidak dibajak!
    if (currentGesture.blockedOverlay || currentGesture.consumed) {
      return false;
    }

    // Khusus tombol Play pada host media/file resmi same-origin (mis. MEGA /embed/ -> /file/):
    // izinkan 1x pembukaan halaman viewer miliknya sendiri jika bukan redirect/iklan.
    if (currentGesture.intent === 'PLAY_MEDIA') {
      if (
        isSameOrigin(parsed) &&
        (isSafeDownloadHost(parsed) || isSafeAuthPay(parsed)) &&
        !CLOAKED_REDIRECT_RE.test(parsed.pathname + parsed.search)
      ) {
        currentGesture.consumed = true;
        return true;
      }
      return false;
    }

    if (currentGesture.intent !== 'DOWNLOAD_OR_ACTION') {
      return false;
    }

    // Jika user mengklik <a href="..."> yang terlihat, URL harus cocok (kecuali download/auth/pay sah)
    if (currentGesture.href) {
      if (isGestureFresh(LINK_TTL_MS) && currentGesture.href === parsed.href) {
        currentGesture.consumed = true;
        return true;
      }
      if (isSafeAuthPay(parsed) || isSafeDownloadHost(parsed)) {
        currentGesture.consumed = true;
        return true;
      }
      // Same-origin download/action redirect dari link terlihat yang memang bukan iklan
      if (isSameOrigin(parsed) && !CLOAKED_REDIRECT_RE.test(parsed.pathname + parsed.search)) {
        currentGesture.consumed = true;
        return true;
      }
      return false;
    }

    // User mengklik <button> Download / Login / Action (tanpa <a href>)
    // Izinkan 1x popup (consumed = true) untuk domain same-origin bersih, auth/pay, atau download host sah!
    if (isSafeAuthPay(parsed) || isSafeDownloadHost(parsed)) {
      currentGesture.consumed = true;
      return true;
    }
    if (isSameOrigin(parsed) && !CLOAKED_REDIRECT_RE.test(parsed.pathname + parsed.search)) {
      currentGesture.consumed = true;
      return true;
    }
    // Jika tombol eksplisit berlabel Download/Unduh/Save/Open dan bukan cloaked ad redirect -> izinkan 1x
    if (currentGesture.isDownload && !CLOAKED_REDIRECT_RE.test(parsed.pathname + parsed.search)) {
      currentGesture.consumed = true;
      return true;
    }
    return false;
  }

  function makeMockWindow(url) {
    reportBlocked('popup', url);
    var closedFlag = false;
    var locObj = {
      href: String(url || 'about:blank'),
      assign: function () {},
      replace: function () {},
      reload: function () {},
      toString: function () { return String(url || 'about:blank'); },
    };
    var docObj = {
      open: function () { return docObj; },
      write: function () {},
      writeln: function () {},
      close: function () {},
      createElement: function (t) { return document.createElement(t); },
      location: locObj,
    };
    var fake = {
      closed: closedFlag,
      opener: window,
      location: locObj,
      document: docObj,
      focus: function () {},
      blur: function () {},
      close: function () { closedFlag = true; fake.closed = true; },
      moveTo: function () {},
      resizeTo: function () {},
      postMessage: function () {},
    };
    if (typeof Proxy === 'function') {
      try {
        return new Proxy(fake, {
          get: function (target, prop) {
            if (prop in target) return target[prop];
            if (
              prop === 'then' ||
              prop === 'catch' ||
              prop === 'finally' ||
              prop === 'toJSON' ||
              typeof prop === 'symbol'
            ) {
              return undefined;
            }
            if (prop === 'window' || prop === 'self' || prop === 'top' || prop === 'parent') return fake;
            return function () {};
          },
          set: function (target, prop, value) {
            target[prop] = value;
            return true;
          },
        });
      } catch (_) {}
    }
    return fake;
  }

  function onUserEvent(ev) {
    if (isPaused()) return;
    if (!ev || !(ev.target instanceof Element)) return;
    if (isForwardingClick) return;

    // Abaikan event sintetik dari script iklan pada link _blank
    if (!ev.isTrusted) {
      var synthA = ev.target.closest('a[href]');
      if (synthA && String(synthA.target || '').toLowerCase() === '_blank' && !synthA.hasAttribute('download')) {
        if (!shouldAllowPopup(synthA.href || synthA.getAttribute('href') || '', {})) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
        }
      }
      return;
    }

    // 1. Cek overlay click-jacking transparan (seluruh layar maupun di atas tombol Play video!)
    if (isOverlayTrap(ev.target, ev.clientX, ev.clientY)) {
      if (ev.type === 'pointerdown' || ev.type === 'mousedown' || ev.type === 'touchstart') {
        defuseOverlay(ev.target, ev, false);
      } else if (ev.type === 'click' || ev.type === 'auxclick') {
        defuseOverlay(ev.target, ev, true);
      }
      return;
    }

    // Jika overlay baru saja di-defuse pada pointerdown, dan click jatuh ke wrapper (bukan tombol Play di bawahnya), teruskan klik ke kontrol Play!
    if ((ev.type === 'click' || ev.type === 'auxclick') && pendingOverlayForward && Date.now() - pendingOverlayForward.ts <= 600) {
      var pf = pendingOverlayForward;
      pendingOverlayForward = null;
      try { pf.el.remove(); } catch (_) {}
      var directPlayHit = ev.target.tagName === 'BUTTON' || ev.target.tagName === 'VIDEO' || ev.target.tagName === 'A';
      if (!directPlayHit && !isForwardingClick && Date.now() - lastForwardTs > 120) {
        var underCtrl = findUnderControl(pf.x, pf.y, pf.el);
        if (underCtrl && typeof underCtrl.click === 'function') {
          ev.stopImmediatePropagation();
          isForwardingClick = true;
          lastForwardTs = Date.now();
          try {
            if (typeof underCtrl.focus === 'function') underCtrl.focus({ preventScroll: true });
            underCtrl.click();
          } catch (_) {}
          isForwardingClick = false;
          return;
        }
      }
    }

    // 2. Klasifikasikan intent interaksi manusia
    var info = classifyTarget(ev.target, ev);

    if (info.intent === 'BLOCK_AD' || info.intent === 'BLOCK_OVERLAY_LINK') {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      var badA = ev.target.closest('a[href]');
      if (badA) {
        try {
          if (info.intent === 'BLOCK_AD') {
            badA.style.setProperty('display', 'none', 'important');
          } else {
            badA.style.setProperty('pointer-events', 'none', 'important');
          }
        } catch (_) {}
      }
      reportBlocked('popup', info.href || 'ad-link');
      currentGesture = {
        intent: 'PLAY_MEDIA',
        ts: Date.now(),
        href: '',
        isDownload: false,
        consumed: true,
        blockedOverlay: true,
        form: null,
      };
      if (info.intent === 'BLOCK_OVERLAY_LINK' && (ev.type === 'click' || ev.type === 'auxclick')) {
        var under = findUnderControl(ev.clientX, ev.clientY, badA || ev.target);
        if (under && typeof under.click === 'function' && !isForwardingClick) {
          isForwardingClick = true;
          lastForwardTs = Date.now();
          try {
            if (typeof under.focus === 'function') under.focus({ preventScroll: true });
            under.click();
          } catch (_) {}
          isForwardingClick = false;
        }
      }
      return;
    }

    // Perbarui state gesture saat pointerdown/mousedown/click/auxclick/keydown (jangan reset token yang sudah consumed pada click yang sama!)
    if (ev.type === 'pointerdown' || ev.type === 'mousedown' || ev.type === 'touchstart' || ev.type === 'keydown') {
      currentGesture = {
        intent: info.intent,
        ts: Date.now(),
        href: info.href || '',
        isDownload: Boolean(info.isDownload),
        consumed: false,
        blockedOverlay: false,
        form: info.form || null,
      };
    } else if (ev.type === 'click' || ev.type === 'auxclick') {
      // Kalau sudah consumed di pointerdown pada klik yang sama (mis. 1 popup download sudah dibuka), jangan reset consumed!
      var keepConsumed = currentGesture.consumed && Date.now() - currentGesture.ts <= 450 && currentGesture.intent === info.intent;
      currentGesture = {
        intent: info.intent,
        ts: Date.now(),
        href: info.href || '',
        isDownload: Boolean(info.isDownload),
        consumed: keepConsumed,
        blockedOverlay: false,
        form: info.form || currentGesture.form || null,
      };
      // Catat jika user mengklik <a target="_blank"> sah secara native agar redirect balik tab utama ikut tertahan
      if (info.intent === 'DOWNLOAD_OR_ACTION' && info.href) {
        var clickedAnchor = ev.target.closest('a[href]');
        if (clickedAnchor && String(clickedAnchor.target || '').toLowerCase() === '_blank') {
          recordAllowedOpen(info.href);
        }
      }
    }
  }

  // Dengarkan di window capture agar mendahului listener popunder di document maupun bubble phase!
  ['pointerdown', 'mousedown', 'touchstart', 'click', 'auxclick', 'keydown'].forEach(function (evtName) {
    window.addEventListener(evtName, onUserEvent, true);
  });

  document.addEventListener(
    'submit',
    function (ev) {
      if (isPaused()) return;
      var form = ev.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (!isNewWindowFormTarget(form)) return;
      var directSubmit = Boolean(
        currentGesture.intent === 'DOWNLOAD_OR_ACTION' &&
          !currentGesture.consumed &&
          currentGesture.form === form &&
          isGestureFresh(LINK_TTL_MS),
      );
      var parsedAct = parseUrl(form.action || '');
      if (
        !directSubmit ||
        !parsedAct ||
        AD_OR_POP_RE.test(parsedAct.href) ||
        (!isSameOrigin(parsedAct) && !isSafeAuthPay(parsedAct) && !isSafeDownloadHost(parsedAct))
      ) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        reportBlocked('popup', form.action || 'form-popup');
        return;
      }
      currentGesture.consumed = true;
    },
    true,
  );

  // Intersep window.open & Window.prototype.open
  if (nativeOpen) {
    var guardedOpen = function (url, name, specs) {
      if (isPaused()) return nativeOpen(url, name, specs);
      if (!shouldAllowPopup(url, {})) {
        return makeMockWindow(url);
      }
      var opened = nativeOpen(url, name, specs);
      if (opened) {
        recordAllowedOpen(url);
      }
      return opened;
    };
    try {
      Object.defineProperty(window, 'open', {
        configurable: true,
        writable: true,
        value: guardedOpen,
      });
    } catch (_) {
      window.open = guardedOpen;
    }
    try {
      if (Window && Window.prototype) {
        Window.prototype.open = guardedOpen;
      }
    } catch (_) {}
  }

  // Intersep synthetic HTMLAnchorElement.prototype.click (termasuk <a target="_blank"> yang dibuat lewat JS)
  if (nativeAnchorClick) {
    HTMLAnchorElement.prototype.click = function () {
      if (isPaused()) return nativeAnchorClick.apply(this, arguments);
      try {
        var href = String(this.href || this.getAttribute('href') || '');
        var isDownloadAttr = this.hasAttribute('download');
        if (isDownloadAttr || /^(?:blob:|data:)/i.test(href)) {
          if (href && AD_OR_POP_RE.test(href)) {
            reportBlocked('popup', href);
            return;
          }
          return nativeAnchorClick.apply(this, arguments);
        }
        var isDetachedOrHidden = !this.isConnected;
        if (!isDetachedOrHidden) {
          var rect = this.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) isDetachedOrHidden = true;
        }
        var targetBlank = String(this.target || '').toLowerCase() === '_blank';
        if (targetBlank || isDetachedOrHidden) {
          if (!shouldAllowPopup(href, { isDownloadAttr: isDownloadAttr })) {
            reportBlocked('popup', href || 'synthetic-anchor');
            return;
          }
          recordAllowedOpen(href);
        } else if (href && shouldBlockSameTabRedirect(href, { fromScript: true })) {
          reportBlocked('popup', href);
          return;
        }
        if (href && AD_OR_POP_RE.test(href)) {
          reportBlocked('popup', href);
          return;
        }
      } catch (_) {}
      return nativeAnchorClick.apply(this, arguments);
    };
  }

  // Intersep HTMLFormElement.prototype.submit untuk form target popup
  if (nativeFormSubmit) {
    HTMLFormElement.prototype.submit = function () {
      if (isPaused()) return nativeFormSubmit.apply(this, arguments);
      try {
        if (isNewWindowFormTarget(this)) {
          var action = String(this.action || '');
          var directSubmit = Boolean(
            currentGesture.intent === 'DOWNLOAD_OR_ACTION' &&
              !currentGesture.consumed &&
              currentGesture.form === this &&
              isGestureFresh(LINK_TTL_MS),
          );
          if (!directSubmit || !shouldAllowPopup(action, {})) {
            reportBlocked('popup', action || 'form-submit-popup');
            return;
          }
        } else if (shouldBlockSameTabRedirect(String(this.action || ''), { fromScript: true })) {
          reportBlocked('popup', this.action || 'form-hijack-redirect');
          return;
        }
      } catch (_) {}
      return nativeFormSubmit.apply(this, arguments);
    };
  }

  // Blokir redirect halaman utama (reverse popunder, smartlink, click hijack) via Location.prototype
  try {
    var origAssign = Location.prototype.assign;
    var origReplace = Location.prototype.replace;
    if (typeof origAssign === 'function') {
      Location.prototype.assign = function (u) {
        if (!isPaused() && shouldBlockSameTabRedirect(u, { fromScript: true })) {
          reportBlocked('popup', u);
          return;
        }
        return origAssign.call(this, u);
      };
    }
    if (typeof origReplace === 'function') {
      Location.prototype.replace = function (u) {
        if (!isPaused() && shouldBlockSameTabRedirect(u, { fromScript: true })) {
          reportBlocked('popup', u);
          return;
        }
        return origReplace.call(this, u);
      };
    }
  } catch (_) {}

  // Blokir juga assignment langsung `window.location.href = smartlink` & `window.location = smartlink`
  // menggunakan Navigation API (Chromium 102+), karena Location.prototype.href tidak bisa di-override.
  try {
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', function (ev) {
        if (isPaused() || !ev || !ev.cancelable) return;
        if (ev.hashChange || ev.downloadRequest !== null) return;
        if (ev.navigationType === 'reload' || ev.navigationType === 'traverse') return;
        var destUrl = ev.destination && ev.destination.url ? String(ev.destination.url) : '';
        if (!destUrl) return;
        var srcEl = ev.sourceElement || null;
        var directAnchorMatch = false;
        if (srcEl && srcEl.tagName === 'A' && srcEl.href) {
          var destParsed = parseUrl(destUrl);
          var srcParsed = parseUrl(srcEl.href);
          if (
            destParsed &&
            srcParsed &&
            destParsed.href === srcParsed.href &&
            currentGesture.href &&
            currentGesture.href === srcParsed.href
          ) {
            directAnchorMatch = true;
          }
        }
        var fromScript = !srcEl;
        if (
          shouldBlockSameTabRedirect(destUrl, {
            fromScript: fromScript,
            isDirectAnchorMatch: directAnchorMatch,
          })
        ) {
          ev.preventDefault();
          reportBlocked('popup', destUrl);
        }
      });
    }
  } catch (_) {}

  try {
    window.blur = function () {};
  } catch (_) {}
})();
