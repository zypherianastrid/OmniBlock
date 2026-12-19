// OmniBlock Strict Anti-Popunder & Redirect Shield (runs before AdGuard PopupBlocker in MAIN world)
(function initOmniBlockPopupShield() {
  var _obHost = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
  if (
    /(?:^|\.)(?:google\.(?:com|co\.[a-z]{2}|[a-z]{2})|youtube\.com|googleapis\.com|gstatic\.com|googleusercontent\.com|microsoft\.com|microsoftonline\.com|live\.com|apple\.com|icloud\.com|github\.com|openai\.com|chatgpt\.com|claude\.ai|anthropic\.com|accounts\.firefox\.com|challenges\.cloudflare\.com)$/i.test(
      _obHost,
    )
  ) {
    return;
  }
  if (window.__omniblockPopupShield) return;
  window.__omniblockPopupShield = true;

  var AD_OR_POP_RE =
    /(?:\/0ads\/|\/img\/ads\/|\/banner\/get|popunder|popads|popcash|propellerads|propu\.sh|monetag|acscdn|adsterra|highperformanceformat|topcreativeformat|profitablegate|profitablecpmrate|revenuecpmgate|hilltopads|clickadu|galaksion|clickadilla|exoclick|juicyads|magsrv|realsrv|tsyndicate|onclickalgo|onclickperformance|admaven|adcash|adskeeper|mgid|sbobet|pragmatic|pgsoft|habanero|spadegaming|joker123|dominoqq|mixparlay|gacor|maxwin|jackpot|togel|judol|casino|kasino|rungkad|keluaran|\bjudi\d*\b|\bslot\d*\b|\btoto\d*\b|\bscatter\b|\bbandar\b|\bwithdraw\b|\bdepo(?:sit)?\b|[a-z]{3,}(?:77|777|88|888|89|99|138|168|188|288|303|365|4d)\b|klik\.fun|goratu\.site|akseskaiko\.cam|kegz\.site|menujupenta\.site|injd\.site|orangarab\.fun|edmondgroovy\.com|goid\.space|terbangrusia\.site|bergurukecina\.fun)/i;
  var CLOAKED_REDIRECT_RE =
    /(?:\/(?:go|out|away|visit|redirect|redir|track|click|ads?|sponsor|promo|ref|aff)\b|[?&](?:u|url|dest|target|to|out|go|redir|redirect|adurl|link)=https?(?:%3A|:))/i;
  var SAFE_AUTH_PAY_HOST_RE =
    /(?:^|\.)(?:accounts\.google\.com|google\.(?:com|co\.[a-z]{2})|drive\.google\.com|docs\.google\.com|youtube\.com|youtu\.be|github\.com|gitlab\.com|discord\.(?:com|gg)|t\.me|telegram\.(?:org|me)|wa\.me|whatsapp\.com|twitter\.com|x\.com|microsoftonline\.com|login\.live\.com|appleid\.apple\.com|facebook\.com|paypal\.com|stripe\.com|checkout\.stripe\.com|midtrans\.com|xendit\.co|doku\.com|challenges\.cloudflare\.com)$/i;

  var nativeOpen = typeof window.open === 'function' ? window.open.bind(window) : null;
  var nativeAnchorClick = HTMLAnchorElement && HTMLAnchorElement.prototype ? HTMLAnchorElement.prototype.click : null;
  var nativeFormSubmit = HTMLFormElement && HTMLFormElement.prototype ? HTMLFormElement.prototype.submit : null;

  var lastTrustedLink = null;
  var lastTrustedForm = null;
  var lastTrustedGestureTs = 0;
  var lastGestureBlocked = false;

  function hasActiveUserGesture() {
    if (lastGestureBlocked) return false;
    if (Date.now() - lastTrustedGestureTs <= 800) return true;
    try {
      return Boolean(navigator.userActivation && navigator.userActivation.isActive);
    } catch (_) {
      return false;
    }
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

  function isSafeAuthOrPay(parsed) {
    return Boolean(parsed && SAFE_AUTH_PAY_HOST_RE.test(parsed.hostname.toLowerCase()));
  }

  function isPopupBlockedUrl(rawUrl) {
    var trimmed = String(rawUrl || '').trim();
    // Selalu blokir popup kosong / about:blank (pola utama popunder & AdLinkFly Popup_Window)
    if (!trimmed || /^about:(?:blank|srcdoc)/i.test(trimmed)) {
      return true;
    }
    if (/^(?:javascript|vbscript):/i.test(trimmed)) return false;
    var parsed = parseUrl(trimmed);
    if (!parsed) return true;
    if (AD_OR_POP_RE.test(parsed.href)) return true;
    if (lastGestureBlocked) return true;
    if (isSafeAuthOrPay(parsed)) return false;
    if (isSameOrigin(parsed)) {
      return !hasActiveUserGesture();
    }
    // Lintas-origin hanya diizinkan jika pengguna benar-benar mengklik tautan <a href> terlihat yang URL-nya persis sama
    if (
      lastTrustedLink &&
      Date.now() - lastTrustedLink.ts <= 400 &&
      lastTrustedLink.href === parsed.href
    ) {
      return false;
    }
    return true;
  }

  function makeMockWindow(url) {
    try {
      window.postMessage(
        { __omniblockEvent: 'blocked', category: 'popup', detail: String(url || 'about:blank').slice(0, 120) },
        '*',
      );
    } catch (_) {}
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

  function isPaused() {
    var ds = document.documentElement && document.documentElement.dataset;
    return Boolean(ds && (ds.omniblockPaused === '1' || ds.obBlockPopups === '0'));
  }

  function isOverlayTrap(el) {
    if (!(el instanceof Element) || el === document.body || el === document.documentElement) return false;
    if (el.id === 'omniblock-element-picker-host' || el.hasAttribute('data-omniblock-ui')) return false;
    try {
      if (
        el.hasAttribute('role') ||
        el.hasAttribute('aria-modal') ||
        el.hasAttribute('data-radix-portal') ||
        /modal|backdrop|dialog|drawer|popover|overlay/i.test((el.id || '') + ' ' + (el.className || '')) ||
        Boolean(el.closest('[role="dialog"], [aria-modal="true"], dialog'))
      ) {
        return false;
      }
      var cs = getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
      if ((parseInt(cs.zIndex || '0', 10) || 0) < 500) return false;
      var w = el.clientWidth || el.getBoundingClientRect().width;
      var h = el.clientHeight || el.getBoundingClientRect().height;
      var transparent = parseFloat(cs.opacity || '1') < 0.1 || cs.backgroundColor === 'transparent' || cs.backgroundColor === 'rgba(0, 0, 0, 0)';
      var big = (w > window.innerWidth * 0.45 && h > window.innerHeight * 0.45);
      var noControls = !el.querySelector('video,audio,input,textarea,select,button');
      var txtLen = (el.innerText || '').trim().length;
      return transparent && big && noControls && txtLen === 0;
    } catch (_) {
      return false;
    }
  }

  function isNewWindowFormTarget(form) {
    if (!form) return false;
    var tgt = String(form.target || '').trim();
    if (!tgt || tgt === '_self' || tgt === '_top' || tgt === '_parent') return false;
    if (tgt.toLowerCase() === '_blank') return true;
    // Target jendela bernamanya (seperti "Popup_Window" di AdLinkFly) tidak punya iframe di DOM
    try {
      return !document.querySelector('iframe[name="' + tgt.replace(/"/g, '') + '"]');
    } catch (_) {
      return true;
    }
  }

  function recordOrDefuseGesture(ev) {
    if (isPaused()) return;
    if (!ev || !(ev.target instanceof Element)) return;
    if (isOverlayTrap(ev.target)) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      try { ev.target.remove(); } catch (_) {}
      lastGestureBlocked = true;
      lastTrustedLink = null;
      return;
    }
    var a = ev.target.closest('a[href]');
    if (a) {
      var rawHref = String(a.getAttribute('href') || '');
      if (rawHref && !rawHref.startsWith('#')) {
        var parsed = parseUrl(a.href || rawHref);
        if (!ev.isTrusted && String(a.target || '').toLowerCase() === '_blank' && isPopupBlockedUrl(a.href || rawHref)) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          return;
        }
        var isExplicitAd = Boolean(parsed && AD_OR_POP_RE.test(parsed.href));
        var isCrossOriginCloaked = Boolean(
          parsed &&
            !isSameOrigin(parsed) &&
            !isSafeAuthOrPay(parsed) &&
            CLOAKED_REDIRECT_RE.test(parsed.pathname + parsed.search) &&
            a.target === '_blank' &&
            Boolean(a.querySelector('img'))
        );
        if (isExplicitAd || isCrossOriginCloaked) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          a.style.setProperty('display', 'none', 'important');
          lastGestureBlocked = true;
          lastTrustedLink = null;
          lastTrustedGestureTs = 0;
          return;
        }
        if (ev.isTrusted && parsed) {
          var rect = a.getBoundingClientRect();
          var acs = getComputedStyle(a);
          var hasLinkText = (a.innerText || '').trim().length > 0;
          var hasLinkMedia = Boolean(a.querySelector('img, svg, canvas, video, i, span'));
          var isPositionedEmptyOverlay =
            (acs.position === 'fixed' || acs.position === 'absolute') &&
            !hasLinkText &&
            !hasLinkMedia &&
            String(a.target || '').toLowerCase() === '_blank' &&
            !isSameOrigin(parsed) &&
            !isSafeAuthOrPay(parsed);
          var notFullscreenTrap = !(rect.width > window.innerWidth * 0.65 && rect.height > window.innerHeight * 0.65 && !hasLinkText);
          var visible = rect.width >= 2 && rect.height >= 2 && parseFloat(acs.opacity || '1') >= 0.15 && notFullscreenTrap && !isPositionedEmptyOverlay;
          if (!visible && String(a.target || '').toLowerCase() === '_blank' && !isSameOrigin(parsed)) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            lastGestureBlocked = true;
            return;
          }
          if (visible && (ev.type === 'click' || ev.type === 'auxclick')) {
            lastTrustedLink = { href: parsed.href, ts: Date.now() };
            lastTrustedGestureTs = Date.now();
            lastGestureBlocked = false;
            return;
          }
        }
      }
    }
    var submitBtn = ev.target.closest('button, input[type="submit"], input[type="image"]');
    if (ev.isTrusted && submitBtn && submitBtn.form && (ev.type === 'click' || ev.type === 'pointerdown' || ev.type === 'mousedown')) {
      lastTrustedForm = { form: submitBtn.form, ts: Date.now() };
    }
    if (ev.isTrusted && (ev.type === 'click' || ev.type === 'auxclick' || ev.type === 'pointerdown' || ev.type === 'mousedown' || ev.type === 'keydown')) {
      lastTrustedGestureTs = Date.now();
      lastGestureBlocked = false;
    }
    if (ev.type === 'click' || ev.type === 'auxclick') {
      lastTrustedLink = null;
    }
  }

  ['pointerdown', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'auxclick', 'keydown'].forEach(function (evtName) {
    document.addEventListener(evtName, recordOrDefuseGesture, true);
  });

  document.addEventListener(
    'submit',
    function (ev) {
      if (isPaused()) return;
      var form = ev.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (!isNewWindowFormTarget(form)) return;
      var directSubmit = Boolean(lastTrustedForm && lastTrustedForm.form === form && Date.now() - lastTrustedForm.ts <= 500);
      var parsedAct = parseUrl(form.action || '');
      if (!directSubmit || !parsedAct || (!isSameOrigin(parsedAct) && !isSafeAuthOrPay(parsedAct)) || AD_OR_POP_RE.test(String(form.action || ''))) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    },
    true,
  );

  if (nativeOpen) {
    var guardedOpen = function (url, name, specs) {
      if (isPaused()) return nativeOpen(url, name, specs);
      if (lastGestureBlocked || isPopupBlockedUrl(url)) {
        return makeMockWindow(url);
      }
      return nativeOpen(url, name, specs);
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

  if (nativeAnchorClick) {
    HTMLAnchorElement.prototype.click = function () {
      if (isPaused()) return nativeAnchorClick.apply(this, arguments);
      try {
        var href = String(this.href || this.getAttribute('href') || '');
        if (/^(?:blob:|data:)/i.test(href) || this.hasAttribute('download')) {
          return nativeAnchorClick.apply(this, arguments);
        }
        var isDetachedOrHidden = !this.isConnected;
        if (!isDetachedOrHidden) {
          var rect = this.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) isDetachedOrHidden = true;
        }
        var targetBlank = String(this.target || '').toLowerCase() === '_blank';
        if ((targetBlank || isDetachedOrHidden) && isPopupBlockedUrl(href)) {
          return;
        }
      } catch (_) {}
      return nativeAnchorClick.apply(this, arguments);
    };
  }

  if (nativeFormSubmit) {
    HTMLFormElement.prototype.submit = function () {
      if (isPaused()) return nativeFormSubmit.apply(this, arguments);
      try {
        if (isNewWindowFormTarget(this)) {
          var action = String(this.action || '');
          var directSubmit = Boolean(lastTrustedForm && lastTrustedForm.form === this && Date.now() - lastTrustedForm.ts <= 500);
          if (!directSubmit || isPopupBlockedUrl(action)) {
            return;
          }
        }
      } catch (_) {}
      return nativeFormSubmit.apply(this, arguments);
    };
  }

  try {
    window.blur = function () {};
  } catch (_) {}
})();
