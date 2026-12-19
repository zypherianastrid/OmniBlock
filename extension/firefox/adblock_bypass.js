// OmniBlock Adblock Detector Bypass (MAIN world — disintesis dari Adblock Detector Bypass tanpa selektor destruktif .ad/.adblock & tanpa toast)
(function initOmniBlockDetectorBypass() {
  var _obHost = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
  if (
    /(?:^|\.)(?:google\.(?:com|co\.[a-z]{2}|[a-z]{2})|youtube\.com|googleapis\.com|gstatic\.com|googleusercontent\.com|microsoft\.com|microsoftonline\.com|live\.com|apple\.com|icloud\.com|github\.com|openai\.com|chatgpt\.com|claude\.ai|anthropic\.com|accounts\.firefox\.com|challenges\.cloudflare\.com)$/i.test(
      _obHost,
    )
  ) {
    return;
  }
  if (window.__omniblockBypass) return;
  window.__omniblockBypass = true;

  function isPaused() {
    var ds = document.documentElement && document.documentElement.dataset;
    return Boolean(ds && (ds.omniblockPaused === '1' || ds.obAntiAdblock === '0'));
  }

  var WALL_SELECTORS = [
    '#abDetectorModal',
    '#adDetectorElm',
    '.ab-detector-wrap',
    '.fc-ab-root',
    'body > div.fc-ab-root',
    '.fbs-auth__container.fbs-auth__adblock',
    '#arlinablock',
    '#uBO-wall',
    '#anti-adblock',
    '.anti-adblock',
    '#adblock-wall',
    '.ad-blocker-popup-modal',
    '#adblock-bg',
    '#adblock-popup',
    '.ab-overlay',
    '.ab-modal',
    '#blockblockA',
    '.blockblockA',
    '#mj-adblock-widget-2',
    '#zdn-adblock-overlay',
    '.zdn-adblock-message',
    '.afu-overlay',
    '.afu-modal',
    '.afu-zb',
    '.afu-zp.afu-open',
    '#adblock_tooltip',
    '.adblock-killme-overlay',
    '.bfddebf37-wrapper',
    '.bfddebf37-blackout',
    '.tie-popup',
    '#tie-popup-adblock',
    '#nindo-popup-portal',
    '#nindo-drawer-portal',
    '[data-afuhost]',
    'img[src*="chp-ads-block-detector"]'
  ];

  var SCROLL_LOCK_CLASSES = [
    'mol-fe-ab-dialog',
    'body--no-scroll',
    'nytc---modal-window---noScroll',
    'tp-modal-open',
    'with-gate',
    'bfddebf37-blur',
    'tie-popup-is-opend',
    'yt-no-scroll',
    'swal2-shown'
  ];

  var DETECTOR_PHRASES = [
    'pemblokir iklan tidak diizinkan',
    'sepertinya anda sedang menggunakan pemblokir iklan',
    'pemblokiran iklan terdeteksi',
    'sepertinya iklan di website ini tidak dapat ditampilkan',
    'sudah menonaktifkan pemblokir iklan',
    'nonaktifkan pemblokir',
    'matikan pemblokir iklan',
    'izinkan iklan youtube',
    'izinkan iklan',
    'iklan diblokir',
    'perlindungan iklan',
    'adblock detected',
    'ad blocker detected',
    'adblocker detected',
    'adblocking detected',
    'ad blocking was detected',
    'ad blocking is still detected',
    'ads blocked',
    'ad protection',
    'disabled your ad blocker',
    'we detected an ad blocker',
    'we noticed you are using an ad blocker',
    'please disable your adblocker',
    'please disable your ad blocker',
    'disable your adblocker for this domain',
    'we rely on ads to keep this site free',
    'we rely on ads',
    'please turn off your ad blocker',
    'please disable adblock',
    'disable your ad blocker',
    'disable your adblocker',
    'disable adblock',
    'turn off your ad blocker',
    'turn off your adblocker',
    'turn off adblock',
    'whitelist this site',
    'allow ads on this website',
    'allow ads on youtube',
    'ads allow youtube to stay free',
    'bloqueador de anuncios detectado',
    'desactiva tu bloqueador',
    'werbeblocker erkannt',
    'bitte deaktiviere deinen werbeblocker',
    'bloqueur de publicité détecté',
    'обнаружен блокировщик рекламы'
  ];

  // 0. Lacak ShadowRoot (termasuk mode 'closed' & lintas-iframe) serta umpan global standar universal
  var knownShadowRoots = typeof WeakMap === 'function' ? new WeakMap() : null;
  var observedRoots = typeof WeakSet === 'function' ? new WeakSet() : null;
  var pendingShadowMo = null;
  var origFnToStrShadow = Function.prototype.toString;

  function patchAttachShadowOnWindow(win) {
    try {
      if (!win || !knownShadowRoots || win.__obShadowPatched) return;
      var El = win.Element;
      if (!El || !El.prototype || typeof El.prototype.attachShadow !== 'function') return;
      win.__obShadowPatched = true;
      var origAttach = El.prototype.attachShadow;
      var wrappedAttach = new win.Proxy(origAttach, {
        apply: function (target, thisArg, args) {
          var sr = Reflect.apply(target, thisArg, args);
          try {
            if (thisArg && sr) {
              knownShadowRoots.set(thisArg, sr);
              if (observedRoots && !observedRoots.has(sr) && typeof MutationObserver === 'function') {
                observedRoots.add(sr);
                var srMo = new MutationObserver(function () {
                  if (pendingShadowMo) pendingShadowMo();
                });
                srMo.observe(sr, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'class'] });
              }
              if (pendingShadowMo) pendingShadowMo();
            }
          } catch (_) {}
          return sr;
        }
      });
      try {
        var origStr = origFnToStrShadow.call(origAttach);
        if (origFnToStrShadow.call(wrappedAttach) !== origStr) {
          Object.defineProperty(wrappedAttach, 'toString', {
            value: function () { return origStr; },
            configurable: true
          });
        }
      } catch (_) {}
      El.prototype.attachShadow = wrappedAttach;
    } catch (_) {}
  }

  patchAttachShadowOnWindow(window);

  try {
    if (typeof HTMLIFrameElement === 'function' && HTMLIFrameElement.prototype) {
      var cwDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
      if (cwDesc && typeof cwDesc.get === 'function' && cwDesc.configurable) {
        var origCwGet = cwDesc.get;
        Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
          configurable: true,
          enumerable: cwDesc.enumerable,
          get: function () {
            var cw = origCwGet.call(this);
            try { if (cw) patchAttachShadowOnWindow(cw); } catch (_) {}
            return cw;
          }
        });
      }
      var cdDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument');
      if (cdDesc && typeof cdDesc.get === 'function' && cdDesc.configurable) {
        var origCdGet = cdDesc.get;
        Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', {
          configurable: true,
          enumerable: cdDesc.enumerable,
          get: function () {
            var cd = origCdGet.call(this);
            try { if (cd && cd.defaultView) patchAttachShadowOnWindow(cd.defaultView); } catch (_) {}
            return cd;
          }
        });
      }
    }
  } catch (_) {}

  try {
    if (typeof window.canRunAds === 'undefined') {
      Object.defineProperty(window, 'canRunAds', { value: true, writable: true, configurable: true });
    }
    if (typeof window.isAdBlockActive === 'undefined') {
      Object.defineProperty(window, 'isAdBlockActive', { value: false, writable: true, configurable: true });
    }
    if (typeof window.adblock === 'undefined') {
      Object.defineProperty(window, 'adblock', { value: false, writable: true, configurable: true });
    }
    if (typeof window.adBlockDetected === 'undefined') {
      Object.defineProperty(window, 'adBlockDetected', { value: false, writable: true, configurable: true });
    }
    var makeFabStub = function () {
      var fab = {
        onDetected: function () { return fab; },
        onNotDetected: function (fn) {
          if (typeof fn === 'function') {
            try { window.setTimeout(fn, 1); } catch (_) {}
          }
          return fab;
        },
        on: function (detected, fn) {
          if (!detected && typeof fn === 'function') {
            try { window.setTimeout(fn, 1); } catch (_) {}
          }
          return fab;
        },
        check: function () { return false; },
        clearEvent: function () { return fab; },
        setOption: function () { return fab; }
      };
      return fab;
    };
    ['fuckAdBlock', 'blockAdBlock', 'sniffAdBlock'].forEach(function (name) {
      if (typeof window[name] === 'undefined') {
        try {
          Object.defineProperty(window, name, { value: makeFabStub(), writable: true, configurable: true });
        } catch (_) {}
      }
    });
  } catch (_) {}

  // 1. Netralkan jebakan variabel umpan & setInterval detector (pola blob.js / nobab)
  try {
    if (typeof window.aipAPItag === 'undefined') {
      try {
        Object.defineProperty(window, 'aipAPItag', {
          get: function () { return true; },
          set: function () {},
          configurable: true
        });
      } catch (_) {}
    }
    var origSetInterval = window.setInterval;
    if (typeof origSetInterval === 'function') {
      var wrappedSetInterval = new Proxy(origSetInterval, {
        apply: function (target, thisArg, args) {
          if (!isPaused() && args && typeof args[0] === 'function' && args[1] >= 4000) {
            try {
              var src = Function.prototype.toString.call(args[0]).toLowerCase();
              if (
                src.indexOf('aipapitag') !== -1 ||
                src.indexOf('adblockdetected') !== -1 ||
                src.indexOf('babasbmsgx') !== -1 ||
                src.indexOf('adblock-detector') !== -1
              ) {
                args[0] = function () {};
              }
            } catch (_) {}
          }
          return Reflect.apply(target, thisArg, args);
        }
      });
      try {
        var origToStr = origSetInterval.toString();
        var origFnToStr = Function.prototype.toString;
        if (origFnToStr.call(wrappedSetInterval) !== origToStr) {
          Object.defineProperty(wrappedSetInterval, 'toString', {
            value: function () { return origToStr; },
            configurable: true
          });
        }
      } catch (_) {}
      window.setInterval = wrappedSetInterval;
    }
  } catch (_) {}

  function unlockScrolling() {
    try {
      var targets = [document.documentElement, document.body];
      var ytdApp = document.querySelector('ytd-app');
      if (ytdApp) targets.push(ytdApp);
      for (var i = 0; i < targets.length; i++) {
        var el = targets[i];
        if (!el) continue;
        var cs = window.getComputedStyle(el);
        if (cs.overflow === 'hidden' || cs.overflowY === 'hidden') {
          el.style.setProperty('overflow', 'auto', 'important');
          el.style.setProperty('overflow-y', 'auto', 'important');
        }
        if (cs.position === 'fixed' && (el === document.body || el === document.documentElement)) {
          el.style.setProperty('position', 'static', 'important');
        }
        el.removeAttribute('inert');
        el.removeAttribute('aria-hidden');
        for (var c = 0; c < SCROLL_LOCK_CLASSES.length; c++) {
          if (el.classList && el.classList.contains(SCROLL_LOCK_CLASSES[c])) {
            el.classList.remove(SCROLL_LOCK_CLASSES[c]);
          }
        }
      }
      var tie = document.getElementById('tie-body');
      if (tie && tie.classList) tie.classList.remove('tie-popup-is-opend');
    } catch (_) {}
  }

  function applyShadowBypassSheet(root) {
    if (!root) return false;
    try {
      var Ctor = (root.ownerDocument && root.ownerDocument.defaultView && root.ownerDocument.defaultView.CSSStyleSheet) || CSSStyleSheet;
      if (typeof Ctor === 'function' && 'adoptedStyleSheets' in root) {
        if (!root.__obBypassStyled) {
          root.__obBypassStyled = true;
          var sheet = new Ctor();
          sheet.replaceSync(':host, *, dialog, [role="dialog"], [aria-modal="true"], [id*="backdrop" i] { display: none !important; visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }');
          root.adoptedStyleSheets = Array.prototype.slice.call(root.adoptedStyleSheets || []).concat([sheet]);
        }
        return true;
      }
    } catch (_) {}
    return false;
  }

  function hideNodeNonDestructive(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    var root = typeof el.getRootNode === 'function' ? el.getRootNode() : null;
    var isShadow = Boolean(
      root &&
        ((typeof ShadowRoot === 'function' && root instanceof ShadowRoot) ||
          (root.nodeType === 11 && root.host && typeof root.mode === 'string'))
    );
    var alreadyHidden =
      el.style &&
      el.style.display === 'none' &&
      el.getAttribute('aria-hidden') === 'true';
    var appliedAdopted = isShadow ? applyShadowBypassSheet(root) : false;
    if (isShadow && !appliedAdopted) {
      try {
        if (root.host && root.host.style && root.host.style.display !== 'none') {
          root.host.style.setProperty('display', 'none', 'important');
          root.host.style.setProperty('visibility', 'hidden', 'important');
          root.host.style.setProperty('pointer-events', 'none', 'important');
        }
      } catch (_) {}
    }
    if (!appliedAdopted && !alreadyHidden && el.style) {
      el.style.setProperty('display', 'none', 'important');
      el.style.setProperty('visibility', 'hidden', 'important');
      el.style.setProperty('opacity', '0', 'important');
      el.style.setProperty('pointer-events', 'none', 'important');
      if (!isShadow) {
        el.setAttribute('aria-hidden', 'true');
        el.setAttribute('data-ob-hidden', '1');
      }
    }
    return appliedAdopted ? true : !alreadyHidden;
  }

  function isIgnoredLayoutTag(tag) {
    return /^(STYLE|SCRIPT|LINK|META|TEMPLATE|NOSCRIPT)$/i.test(String(tag || ''));
  }

  function collapseEmptyAncestors(startEl) {
    var changed = false;
    var parent = startEl && startEl.parentElement;
    for (var depth = 0; depth < 6 && parent && parent !== document.body && parent !== document.documentElement; depth++) {
      if (parent.id === 'omniblock-element-picker-host' || parent.id === 'link-view') break;
      if (/^(MAIN|ARTICLE|HEADER|NAV|FOOTER|FORM|HTML|BODY)$/i.test(parent.tagName)) break;
      try {
        if (
          parent.querySelector(
            'article, main, nav, header, footer, video, canvas, input[type="submit"], iframe[src*="challenges.cloudflare.com"], iframe[src*="google.com/recaptcha"], iframe[src*="recaptcha.net"], iframe[src*="hcaptcha.com"]'
          )
        ) {
          break;
        }
        var hasText = (parent.innerText || '').trim().length > 0;
        if (hasText) break;
        var hasVisibleChild = false;
        var kids = parent.children;
        for (var i = 0; i < kids.length; i++) {
          var k = kids[i];
          if (isIgnoredLayoutTag(k.tagName)) continue;
          if (k.getAttribute && k.getAttribute('data-ob-hidden') === '1') continue;
          var kcs = window.getComputedStyle(k);
          if (kcs.display !== 'none' && kcs.visibility !== 'hidden' && parseFloat(kcs.opacity || '1') > 0) {
            hasVisibleChild = true;
            break;
          }
        }
        if (hasVisibleChild) break;
        var pcs = window.getComputedStyle(parent);
        if (pcs.display !== 'none') {
          if (hideNodeNonDestructive(parent)) changed = true;
        }
      } catch (_) {
        break;
      }
      parent = parent.parentElement;
    }
    return changed;
  }

  function hideNode(el) {
    return hideNodeNonDestructive(el);
  }

  function collectSearchRoots() {
    var roots = [document];
    var seen = typeof Set === 'function' ? new Set(roots) : null;
    for (var i = 0; i < roots.length && roots.length < 40; i++) {
      var r = roots[i];
      if (!r || typeof r.querySelectorAll !== 'function') continue;
      var all = r.querySelectorAll('*');
      for (var k = 0; k < all.length; k++) {
        if (all[k].id === 'omniblock-element-picker-host') continue;
        var sr = all[k].shadowRoot || (knownShadowRoots && knownShadowRoots.get(all[k]));
        if (sr && (!seen || !seen.has(sr))) {
          if (seen) seen.add(sr);
          roots.push(sr);
        }
      }
    }
    return roots;
  }

  function getVisibleNodeText(el) {
    if (!el) return '';
    try {
      // Ambil teks tanpa isi <style>/<script> agar CSS inline panjang tidak melampaui batas panjang
      if (typeof el.innerText === 'string') {
        var it = el.innerText.trim();
        if (it.length > 0) return it;
      }
      var raw = String(el.textContent || '');
      if (el.querySelectorAll && el.querySelectorAll('style, script').length > 0) {
        var clone = el.cloneNode(true);
        var junk = clone.querySelectorAll('style, script');
        for (var j = 0; j < junk.length; j++) junk[j].remove();
        raw = String(clone.textContent || '');
      }
      return raw.trim();
    } catch (_) {
      return String(el.textContent || '').trim();
    }
  }

  function matchesDetectorText(txt) {
    if (!txt || txt.length < 15 || txt.length > 3500) return false;
    var low = txt.toLowerCase();
    for (var i = 0; i < DETECTOR_PHRASES.length; i++) {
      if (low.indexOf(DETECTOR_PHRASES[i]) !== -1) return true;
    }
    return false;
  }

  function hasAuthenticChallengeIframe(el) {
    if (!el || !el.querySelector) return false;
    try {
      return Boolean(
        el.querySelector(
          'iframe[src*="google.com/recaptcha"], iframe[src*="recaptcha.net"], iframe[src*="hcaptcha.com"], iframe[src*="challenges.cloudflare.com"]'
        )
      );
    } catch (_) {
      return false;
    }
  }

  function getEmbeddedSrcdocText(el) {
    if (!el) return '';
    try {
      var frames = el.tagName === 'IFRAME'
        ? [el]
        : (el.querySelectorAll ? Array.prototype.slice.call(el.querySelectorAll('iframe[srcdoc]')) : []);
      if (!frames || frames.length === 0) return '';
      var parts = [];
      for (var i = 0; i < frames.length; i++) {
        var f = frames[i];
        if (!f) continue;
        try {
          if (f.contentDocument && f.contentDocument.body) {
            var bodyTxt = String(f.contentDocument.body.innerText || '').trim();
            if (bodyTxt) parts.push(bodyTxt);
          }
        } catch (_) {}
        try {
          var rawDoc = f.getAttribute && f.getAttribute('srcdoc');
          if (rawDoc) {
            var stripped = String(rawDoc)
              .replace(/<style[\s\S]*?<\/style>/gi, ' ')
              .replace(/<script[\s\S]*?<\/script>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            if (stripped) parts.push(stripped);
          }
        } catch (_) {}
      }
      return parts.join(' ').trim();
    } catch (_) {
      return '';
    }
  }

  function isFakeCaptchaAdOverlay(el) {
    if (!el || (el.nodeType !== 1 && el.nodeType !== 11)) return false;
    var h = (window.location.hostname || '').toLowerCase();
    if (/(?:^|\.)(?:google\.|recaptcha\.net|hcaptcha\.com|cloudflare\.com)$/i.test(h)) return false;
    if (hasAuthenticChallengeIframe(el)) return false;
    var txt = getVisibleNodeText(el);
    var srcdocTxt = getEmbeddedSrcdocText(el);
    var combined = (txt + ' ' + srcdocTxt).trim().toLowerCase();
    if (combined.length < 15 || combined.length > 3500) return false;
    var hasCaptchaAsk =
      (combined.indexOf('satu langkah lagi') !== -1 && (combined.indexOf('captcha') !== -1 || combined.indexOf('manusia') !== -1)) ||
      (combined.indexOf('masuk ke captcha') !== -1) ||
      (combined.indexOf('verifikasi bahwa anda adalah manusia') !== -1 && (combined.indexOf('satu langkah lagi') !== -1 || combined.indexOf('captcha') !== -1)) ||
      (combined.indexOf('tampilkan konten') !== -1 && (combined.indexOf('bukan robot') !== -1 || combined.indexOf('not a robot') !== -1)) ||
      (combined.indexOf('aku bukan robot') !== -1) ||
      (combined.indexOf('one more step') !== -1 && (combined.indexOf('captcha') !== -1 || combined.indexOf('verify you are human') !== -1 || combined.indexOf('click allow') !== -1)) ||
      (combined.indexOf('please go to captcha') !== -1 && combined.indexOf('verify you are human') !== -1);
    return hasCaptchaAsk;
  }

  function matchesInlineDetectorCard(txt) {
    if (!txt || txt.length < 25 || txt.length > 3500) return false;
    var low = txt.toLowerCase();
    var strongPhrases = [
      'adblocker detected',
      'adblock detected',
      'ad blocker detected',
      'ads blocker detected',
      'ads block detected',
      'ad-blocker detected',
      'extensions to block ads',
      'disabling these ads blocker',
      'something is blocking ads',
      'how to disable your adblocker',
      'we rely on ads to keep this site free',
      'disable your adblocker for this domain',
      'please disable your adblocker',
      'please disable your ad blocker',
      'pemblokiran iklan terdeteksi',
      'pemblokir iklan tidak diizinkan',
      'sepertinya anda sedang menggunakan pemblokir iklan'
    ];
    for (var i = 0; i < strongPhrases.length; i++) {
      if (low.indexOf(strongPhrases[i]) !== -1) return true;
    }
    return false;
  }

  function hideYouTubeEnforcement() {
    var blocked = false;
    try {
      var dismissBtns = document.querySelectorAll(
        'ytd-enforcement-message-view-model button[aria-label*="dismiss" i], ytd-enforcement-message-view-model button[aria-label*="close" i], ytd-enforcement-message-view-model button[aria-label*="tutup" i]'
      );
      for (var b = 0; b < dismissBtns.length; b++) {
        try {
          dismissBtns[b].click();
          blocked = true;
        } catch (_) {}
      }
      var modals = document.querySelectorAll('ytd-enforcement-message-view-model');
      for (var m = 0; m < modals.length; m++) {
        var mod = modals[m];
        if (hideNode(mod)) blocked = true;
        var dlg = mod.closest('tp-yt-paper-dialog, ytd-popup-container, [role="dialog"]');
        if (dlg && hideNode(dlg)) blocked = true;
      }
      var dialogs = document.querySelectorAll('tp-yt-paper-dialog[role="dialog"], ytd-popup-container tp-yt-paper-dialog');
      for (var d = 0; d < dialogs.length; d++) {
        var dialog = dialogs[d];
        if (dialog.offsetParent === null) continue;
        if (matchesDetectorText(dialog.textContent || '')) {
          if (hideNode(dialog)) blocked = true;
        }
      }
      if (blocked) {
        var backdrops = document.querySelectorAll('tp-yt-iron-overlay-backdrop, .tp-yt-iron-overlay-backdrop');
        for (var k = 0; k < backdrops.length; k++) {
          hideNode(backdrops[k]);
        }
        unlockScrolling();
      }
    } catch (_) {}
    return blocked;
  }

  function runBypassSweep() {
    if (isPaused()) return;
    var blocked = false;
    var host = (window.location.hostname || '').toLowerCase();

    if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
      if (hideYouTubeEnforcement()) blocked = true;
    }

    // 2 & 3. Telusuri document DAN seluruh ShadowRoot untuk dinding/dialog anti-adblock
    var roots = collectSearchRoots();
    for (var rIdx = 0; rIdx < roots.length; rIdx++) {
      var root = roots[rIdx];
      var inShadow = root !== document;

      if (inShadow && !root.__obBypassStyled) {
        try {
          var srTxt = getVisibleNodeText(root);
          if (matchesDetectorText(srTxt) || matchesInlineDetectorCard(srTxt) || isFakeCaptchaAdOverlay(root)) {
            if (applyShadowBypassSheet(root)) blocked = true;
          }
        } catch (_) {}
      }

      for (var s = 0; s < WALL_SELECTORS.length; s++) {
        try {
          var nodes = root.querySelectorAll(WALL_SELECTORS[s]);
          for (var n = 0; n < nodes.length; n++) {
            var target = nodes[n];
            if (target.tagName === 'IMG') {
              target = target.closest('div[id], [role="dialog"]') || target;
            }
            if (hideNode(target)) blocked = true;
            if (collapseEmptyAncestors(target)) blocked = true;
          }
        } catch (_) {}
      }

      try {
        var overlays = root.querySelectorAll(
          '[role="dialog"], [aria-modal="true"], dialog[open], [class*="overlay" i], [class*="modal" i], [id*="adblock" i], [class*="adblock" i], div[data-shb], iframe[srcdoc]'
        );
        for (var o = 0; o < overlays.length; o++) {
          var el = overlays[o];
          if (el === document.body || el === document.documentElement || el.id === 'omniblock-element-picker-host' || (el.style && el.style.display === 'none')) continue;
          if (!inShadow && el.tagName !== 'DIALOG' && el.closest && el.closest('article, .post-body, .entry-content')) continue;
          var cs = window.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          var rect = el.getBoundingClientRect();
          var isSrcdocWrapper = el.hasAttribute('data-shb') || el.tagName === 'IFRAME';
          var isOverlayLike =
            inShadow ||
            isSrcdocWrapper ||
            cs.position === 'fixed' ||
            cs.position === 'absolute' ||
            el.getAttribute('role') === 'dialog' ||
            el.tagName === 'DIALOG' ||
            parseInt(cs.zIndex || '0', 10) >= 100;
          if (!isOverlayLike && rect.width < window.innerWidth * 0.45) continue;
          var combinedTxt = getVisibleNodeText(el);
          if (matchesDetectorText(combinedTxt) || isFakeCaptchaAdOverlay(el)) {
            if (hideNode(el)) blocked = true;
            if (collapseEmptyAncestors(el)) blocked = true;
            var parent = el.parentElement;
            for (var depth = 0; depth < 4 && parent && parent !== document.body && parent !== document.documentElement; depth++) {
              var pcs = window.getComputedStyle(parent);
              var pr = parent.getBoundingClientRect();
              if (
                ((pcs.position === 'fixed' || pcs.position === 'absolute') &&
                  ((pr.width >= window.innerWidth * 0.8 && pr.height >= window.innerHeight * 0.8) ||
                    parent.hasAttribute('data-shb') ||
                    parent.parentElement === document.documentElement)) &&
                (matchesDetectorText(getVisibleNodeText(parent)) || isFakeCaptchaAdOverlay(parent))
              ) {
                if (hideNode(parent)) blocked = true;
                parent = parent.parentElement;
              } else {
                break;
              }
            }
          }
        }
      } catch (_) {}

      // 4. Kartu peringatan anti-adblock inline (aliran normal DOM, misalnya Alert/Card < 45% lebar layar)
      try {
        var inlineCards = root.querySelectorAll('div, section, aside');
        for (var cIdx = 0; cIdx < inlineCards.length; cIdx++) {
          var card = inlineCards[cIdx];
          if (card === document.body || card === document.documentElement || card.id === 'omniblock-element-picker-host' || (card.style && card.style.display === 'none')) continue;
          if (!inShadow && card.closest && card.closest('article, nav, header, footer')) continue;
          var cardTxt = getVisibleNodeText(card);
          var rawCs = window.getComputedStyle(card);
          var isFixedCard = rawCs.position === 'fixed' || rawCs.position === 'absolute' || (parseInt(rawCs.zIndex || '0', 10) || 0) >= 100;
          var isMatchedCard = matchesInlineDetectorCard(cardTxt) || (isFixedCard && isFakeCaptchaAdOverlay(card));
          if (!isMatchedCard) continue;
          // Pilih wadah kartu terdalam yang utuh (abaikan wrapper besar yang juga membungkus konten utama situs)
          var hasArticleInside = Boolean(card.querySelector('article, main, nav, footer'));
          if (hasArticleInside) continue;
          var hasSmallerChildMatch = false;
          var childDivs = card.querySelectorAll('div, section');
          for (var ch = 0; ch < childDivs.length; ch++) {
            var sub = childDivs[ch];
            if (sub.style && sub.style.display === 'none') continue;
            var subTxt = getVisibleNodeText(sub);
            if (matchesInlineDetectorCard(subTxt) || (isFixedCard && isFakeCaptchaAdOverlay(sub))) {
              var subCs = window.getComputedStyle(sub);
              var subR = sub.getBoundingClientRect();
              if (subCs.display !== 'none' && subR.width > 120 && subR.height > 40) {
                hasSmallerChildMatch = true;
                break;
              }
            }
          }
          if (hasSmallerChildMatch) continue;
          var cardCs = window.getComputedStyle(card);
          if (cardCs.display === 'none' || cardCs.visibility === 'hidden') continue;
          var cardRect = card.getBoundingClientRect();
          var widthOk = isFixedCard || inShadow || cardRect.width <= window.innerWidth * 0.92;
          if (cardRect.width > 120 && cardRect.height > 40 && widthOk) {
            if (hideNode(card)) blocked = true;
            if (collapseEmptyAncestors(card)) blocked = true;
          }
        }
      } catch (_) {}

      // 5. Bersihkan ulang wrapper/backdrop kosong jika situs memunculkan kembali container modal yang isinya sudah disembunyikan
      try {
        var prevHidden = root.querySelectorAll('[data-ob-hidden="1"]');
        for (var hIdx = 0; hIdx < prevHidden.length; hIdx++) {
          if (collapseEmptyAncestors(prevHidden[hIdx])) blocked = true;
        }
      } catch (_) {}
    }

    if (blocked) {
      unlockScrolling();
    }
  }

  var sweepTimer = 0;
  function scheduleSweep() {
    if (sweepTimer) return;
    sweepTimer = window.setTimeout(function () {
      sweepTimer = 0;
      runBypassSweep();
    }, 150);
  }
  pendingShadowMo = scheduleSweep;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runBypassSweep, { once: true });
  } else {
    runBypassSweep();
  }
  window.addEventListener('load', runBypassSweep);

  if (typeof MutationObserver === 'function') {
    var mo = new MutationObserver(scheduleSweep);
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
