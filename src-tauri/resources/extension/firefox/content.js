(function initOmniBlockCosmetic() {
  const _initHost = (window.location.hostname || '').toLowerCase();
  const AUTH_HOST_RE =
    /^(?:accounts\.google\.com|accounts\.youtube\.com|myaccount\.google\.com|ogs\.google\.com|consent\.google\.com|consent\.youtube\.com|passwords\.google\.com|login\.live\.com|login\.microsoftonline\.com|appleid\.apple\.com|idmsa\.apple\.com|accounts\.firefox\.com|challenges\.cloudflare\.com|hcaptcha\.com|arkoselabs\.com|funcaptcha\.com|recaptcha\.net)$/i;
  const AUTH_SUFFIX_RE =
    /(?:\.microsoftonline\.com|\.challenges\.cloudflare\.com|\.hcaptcha\.com|\.arkoselabs\.com|\.funcaptcha\.com)$/i;
  const TRUSTED_PLATFORM_RE =
    /(?:^|\.)(?:google\.(?:com|co\.[a-z]{2}|[a-z]{2})|youtube\.com|googleapis\.com|gstatic\.com|googleusercontent\.com|microsoft\.com|live\.com|apple\.com|icloud\.com|github\.com|openai\.com|chatgpt\.com|claude\.ai|claude\.com|claude\.site|claudeusercontent\.com|anthropic\.com|figma\.com|canva\.com|notion\.so)$/i;
  const _initPath = (window.location.pathname || '').toLowerCase();
  if (
    AUTH_HOST_RE.test(_initHost) ||
    AUTH_SUFFIX_RE.test(_initHost) ||
    _initPath.startsWith('/cdn-cgi/challenge-platform')
  ) {
    return;
  }
  let _isExcludedParentFrame = false;
  if (!_initHost) {
    try {
      const ao = window.location.ancestorOrigins;
      if (ao && ao.length) {
        for (let i = 0; i < ao.length; i += 1) {
          const ah = new URL(ao[i]).hostname.toLowerCase();
          if (AUTH_HOST_RE.test(ah) || AUTH_SUFFIX_RE.test(ah)) return;
          if (TRUSTED_PLATFORM_RE.test(ah)) _isExcludedParentFrame = true;
        }
      }
    } catch {}
    if (!_isExcludedParentFrame && document.referrer) {
      try {
        const rh = new URL(document.referrer).hostname.toLowerCase();
        if (AUTH_HOST_RE.test(rh) || AUTH_SUFFIX_RE.test(rh)) return;
        if (TRUSTED_PLATFORM_RE.test(rh)) _isExcludedParentFrame = true;
      } catch {}
    }
  }
  const isTrustedPlatform = TRUSTED_PLATFORM_RE.test(_initHost) || _isExcludedParentFrame;

  (function injectPopupProtection() {
    try {
      if (document.documentElement.dataset.obAgpbInjected) return;
      document.documentElement.dataset.obAgpbInjected = '1';
      const files = [];
      const isMetaSocial =
        _initHost === 'facebook.com' ||
        _initHost === 'www.facebook.com' ||
        _initHost === 'web.facebook.com' ||
        _initHost === 'm.facebook.com' ||
        _initHost === 'mobile.facebook.com' ||
        _initHost === 'touch.facebook.com' ||
        _initHost === 'mbasic.facebook.com' ||
        _initHost === 'instagram.com' ||
        _initHost === 'www.instagram.com' ||
        _initHost === 'm.instagram.com';
      const isPinterest =
        /(?:^|\.)pinterest\.(?:com|co\.[a-z]{2}|[a-z]{2,3})$/i.test(_initHost) &&
        !/^(?:ads|business|developers|analytics|help|policy|about)\./i.test(_initHost);
      if (isMetaSocial) {
        files.push('meta_adblock.js');
      } else if (isPinterest) {
        files.push('pinterest_adblock.js');
      } else if (!isTrustedPlatform) {
        files.push('popup_shield.js', 'popup_blocker.js', 'adblock_bypass.js');
      } else if (_initHost === 'youtube.com' || _initHost === 'www.youtube.com' || _initHost === 'm.youtube.com' || _initHost === 'music.youtube.com') {
        files.push('yt_adblock.js');
      }
      for (const file of files) {
        const s = document.createElement('script');
        s.src = (typeof browser !== 'undefined' ? browser : chrome).runtime.getURL(file);
        s.async = false;
        s.onload = () => s.remove();
        (document.head || document.documentElement).prepend(s);
      }
    } catch {
      // Ignore pages blocking extension scripts
    }
  })();

  const COOKIE_BANNER_CSS = [
    '#onetrust-consent-sdk',
    '#onetrust-banner-sdk',
    '#onetrust-pc-sdk',
    '.onetrust-pc-dark-filter',
    '#CybotCookiebotDialog',
    '#CybotCookiebotDialogBodyUnderlay',
    '.qc-cmp2-container',
    '.fc-consent-root',
    '#didomi-host',
    '.didomi-popup-backdrop',
    '#truste-consent-track',
    '.truste_overlay',
    '.truste_box_overlay',
    '#cookie-law-info-bar',
    '.cli-modal-backdrop',
    '.cc-window',
    '.cc-banner',
    '#cookie-notice',
    '#cookieNotice',
    '.cookie-consent-banner',
    '.cookie-banner',
    '#usercentrics-root',
    '.cmplz-cookiebanner-container',
    '#klaro',
    '#sp_message_container_',
    '[id^="sp_message_container_"]',
    '.osano-cm-window',
  ];

  const YT_SHORTS_CSS = [
    'ytd-reel-shelf-renderer',
    'ytd-rich-shelf-renderer[is-shorts]',
    'ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])',
    'ytd-rich-section-renderer:has(ytd-reel-shelf-renderer)',
    'ytd-guide-entry-renderer a[title="Shorts"]',
    'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
    'yt-tab-shape[tab-title="Shorts"]',
    'grid-shelf-view-model:has(a[href^="/shorts/"])',
  ];

  const YT_NORMAL_FONT_CSS = [
    'h1.ytd-watch-metadata, h1.ytd-watch-metadata yt-formatted-string, #title h1.ytd-watch-metadata, ytd-rich-grid-media #video-title, ytd-video-renderer #video-title, ytd-compact-video-renderer #video-title {',
    '  font-family: "Roboto", "YouTube Sans", Arial, sans-serif !important;',
    '  font-variation-settings: normal !important;',
    '}',
  ].join('\n');

  const YT_ENDCARDS_CSS = [
    '.ytp-ce-element',
    '.ytp-endscreen-content',
    '.ytp-cards-teaser',
    '.ytp-cards-button',
  ];

  let pendingBlockedEvents = [];
  let reportTimer = null;
  function queueBlockedEvent(category, detail) {
    if (!detail) return;
    pendingBlockedEvents.push({ category, detail: String(detail).slice(0, 140) });
    if (pendingBlockedEvents.length >= 20) {
      flushBlockedEvents();
      return;
    }
    if (!reportTimer) {
      reportTimer = window.setTimeout(flushBlockedEvents, 400);
    }
  }
  function flushBlockedEvents() {
    if (reportTimer) {
      window.clearTimeout(reportTimer);
      reportTimer = null;
    }
    if (pendingBlockedEvents.length === 0) return;
    const batch = pendingBlockedEvents.splice(0, 40);
    try {
      const res = chrome.runtime.sendMessage({ type: 'reportBlocked', events: batch, url: window.location.href });
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // Abaikan jika ekstensi sedang reload
    }
  }
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.__omniblockEvent !== 'blocked') return;
    queueBlockedEvent(ev.data.category || 'popup', ev.data.detail || 'blocked');
  });

  function showMiniToast(text) {
    if (!text || !document.documentElement) return;
    const old = document.getElementById('omniblock-mini-toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'omniblock-mini-toast';
    el.setAttribute('data-omniblock-ui', '1');
    el.textContent = text;
    Object.assign(el.style, {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      zIndex: '2147483647',
      background: '#14121F',
      color: '#FFFFFF',
      padding: '10px 14px',
      borderRadius: '10px',
      font: '500 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
      boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
      border: '1px solid rgba(123,97,240,0.45)',
    });
    document.documentElement.appendChild(el);
    window.setTimeout(() => {
      if (el.isConnected) el.remove();
    }, 2200);
  }

  // Element Zapper (sembunyikan elemen sementara tanpa menyimpan ke storage)
  let zapperActive = false;
  let zapperOverlay = null;
  let zapperBar = null;
  let zapperHistory = [];
  let zapperHovered = null;

  function stopZapper() {
    if (!zapperActive) return;
    zapperActive = false;
    zapperHovered = null;
    document.removeEventListener('pointermove', onZapMove, true);
    document.removeEventListener('click', onZapClick, true);
    document.removeEventListener('keydown', onZapKey, true);
    if (zapperOverlay) zapperOverlay.remove();
    if (zapperBar) zapperBar.remove();
    zapperOverlay = null;
    zapperBar = null;
  }

  function onZapMove(ev) {
    const t = ev.target;
    if (!(t instanceof Element) || t.hasAttribute('data-omniblock-ui') || t.closest('[data-omniblock-ui]')) return;
    if (t === document.body || t === document.documentElement) return;
    zapperHovered = t;
    if (!zapperOverlay) return;
    const r = t.getBoundingClientRect();
    Object.assign(zapperOverlay.style, {
      display: 'block',
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    });
  }

  function onZapClick(ev) {
    const t = ev.target;
    if (t instanceof Element && (t.hasAttribute('data-omniblock-ui') || t.closest('[data-omniblock-ui]'))) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const target = zapperHovered || (t instanceof Element ? t : null);
    if (!target || target === document.body || target === document.documentElement) return;
    zapperHistory.push({ el: target, prev: target.style.getPropertyValue('display') });
    target.style.setProperty('display', 'none', 'important');
    queueBlockedEvent('zapper', target.tagName.toLowerCase() + (target.id ? `#${target.id}` : ''));
    if (zapperOverlay) zapperOverlay.style.display = 'none';
  }

  function onZapKey(ev) {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      stopZapper();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && zapperHistory.length > 0) {
      ev.preventDefault();
      const last = zapperHistory.pop();
      if (last?.el) {
        if (last.prev) last.el.style.setProperty('display', last.prev);
        else last.el.style.removeProperty('display');
      }
    }
  }

  function startZapper() {
    if (zapperActive) {
      stopZapper();
      return;
    }
    zapperActive = true;
    zapperOverlay = document.createElement('div');
    zapperOverlay.setAttribute('data-omniblock-ui', '1');
    Object.assign(zapperOverlay.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483646',
      border: '2px solid #7B61F0',
      background: 'rgba(91, 63, 217, 0.16)',
      borderRadius: '4px',
      display: 'none',
      boxSizing: 'border-box',
    });
    zapperBar = document.createElement('div');
    zapperBar.setAttribute('data-omniblock-ui', '1');
    Object.assign(zapperBar.style, {
      position: 'fixed',
      top: '16px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2147483647',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      padding: '8px 14px',
      borderRadius: '999px',
      background: '#14121F',
      color: '#FFFFFF',
      font: '500 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
      boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
      border: '1px solid rgba(123,97,240,0.55)',
    });
    const label = document.createElement('span');
    label.textContent = 'Zapper: klik elemen untuk sembunyikan';
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.textContent = 'Urungkan';
    Object.assign(undoBtn.style, {
      background: 'rgba(255,255,255,0.14)',
      color: '#fff',
      border: '0',
      borderRadius: '999px',
      padding: '5px 10px',
      cursor: 'pointer',
      font: 'inherit',
    });
    undoBtn.addEventListener('click', () => {
      const last = zapperHistory.pop();
      if (last?.el) {
        if (last.prev) last.el.style.setProperty('display', last.prev);
        else last.el.style.removeProperty('display');
      }
    });
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.textContent = 'Selesai';
    Object.assign(doneBtn.style, {
      background: '#5B3FD9',
      color: '#fff',
      border: '0',
      borderRadius: '999px',
      padding: '5px 10px',
      cursor: 'pointer',
      font: 'inherit',
    });
    doneBtn.addEventListener('click', stopZapper);
    zapperBar.append(label, undoBtn, doneBtn);
    document.documentElement.append(zapperOverlay, zapperBar);
    document.addEventListener('pointermove', onZapMove, true);
    document.addEventListener('click', onZapClick, true);
    document.addEventListener('keydown', onZapKey, true);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'startElementZapper') {
      startZapper();
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === 'showToast') {
      showMiniToast(message.text);
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === 'copyText') {
      const txt = String(message.text || '');
      if (txt) {
        navigator.clipboard?.writeText(txt).then(
          () => showMiniToast('URL bersih disalin ke clipboard'),
          () => showMiniToast('Gagal menyalin URL'),
        );
      }
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
  const GOOGLE_SEARCH_CSS = [
    '#taw:has([data-text-ad])',
    '#taw:has(a[href*="/aclk?"])',
    '#tads',
    '#tadsb',
    '#tvcap',
    '#bottomads',
    '#rhs [data-text-ad]',
    '#rhs .commercial-unit-desktop-rhs',
    '#rhs .cu-container',
    '.uEierd',
    '[data-text-ad]',
    '[aria-label="Ads"]',
    '[aria-label="Iklan"]',
  ];

  const YOUTUBE_AD_CSS = [
    'ytd-engagement-panel-section-list-renderer[target-id^="shopping_panel"]',
    'ytd-engagement-panel-section-list-renderer[target-id*="shopping"]',
    'ytd-merch-shelf-renderer',
    'ytm-merch-shelf-renderer',
    'ytd-product-details-card-renderer',
    'ytd-shopping-product-details-card-renderer',
    'ytd-shopping-timely-shelf-renderer',
    '#shopping-timely-shelf',
    '.ytShoppingTimelyShelfContentViewModelHost',
    '#sticker-layer',
    '.sticker-layer',
    'yt-overlay-product-sticker',
    'yt-overlay-sticker',
    '.ytOverlayProductStickerHost',
    'yt-product-sticker-action',
    '.ytProductStickerActionHost',
    '.ytReelMetapanelViewModelMetapanelItem:has(yt-overlay-product-sticker)',
    'yt-shopping-overlay-product-sticker',
    'yt-shorts-shopping-product-sticker-view-model',
    'ytd-reel-shopping-overlay-renderer',
    '[class*="product-sticker" i]',
    '[class*="ProductSticker"]',
    '.ytp-featured-product',
    '.ytp-suggested-action',
    '.ytp-suggested-action-badge',
    'ytd-ad-slot-renderer',
    'ad-slot-renderer',
    'ytd-in-feed-ad-layout-renderer',
    'ytd-display-ad-renderer',
    'ytd-promoted-sparkles-web-renderer',
    'ytd-promoted-video-renderer',
    'ytd-companion-slot-renderer',
    'ytd-action-companion-ad-renderer',
    'ytd-banner-promo-renderer',
    'ytd-enforcement-message-view-model',
    'tp-yt-paper-dialog:has(ytd-enforcement-message-view-model)',
    '#page-manager:has(#player-error-message-container #subreason a.yt-simple-endpoint[href="https://support.google.com/youtube/answer/3037019"]) yt-playability-error-supported-renderers#error-screen',
    '#masthead-ad',
    '#shorts-inner-container > .ytd-shorts:has(> .ytd-reel-video-renderer > ytd-ad-slot-renderer)',
    'ytd-reel-video-renderer:has(ytd-ad-slot-renderer)',
    'ytd-reel-video-renderer:has(ad-slot-renderer)',
    'ytd-reel-video-renderer[is-ad]',
    'ytm-reel-video-renderer:has(ad-slot-renderer)',
    'ytm-reel-video-renderer[is-ad]',
    'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
    'ytd-rich-item-renderer:has(ad-slot-renderer)',
    'ytd-rich-item-renderer:has(ytd-display-ad-renderer)',
  ];

  const FACEBOOK_AD_CSS = [
    '[data-ob-meta-ad="1"]',
    '[data-pagelet^="FeedUnit_"]:has(a[href*="/ads/about"])',
    '[data-pagelet^="FeedUnit_"]:has(a[href*="/ads/preferences"])',
    'div[role="feed"] > div:has(a[href*="/ads/about"])',
    'div[role="feed"] > div:has(a[href*="/ads/preferences"])',
    'div[role="feed"] > div:has([aria-label="Bersponsor"])',
    'div[role="feed"] > div:has([aria-label="Sponsored"])',
    'div[role="complementary"] [data-pagelet*="Sponsored" i]',
  ];

  const INSTAGRAM_AD_CSS = [
    'article[data-ob-meta-ad="1"]',
    'article:has(a[href*="facebook.com/ads/"])',
    'article:has(a[href*="/ads/about"])',
    'article:has([aria-label="Bersponsor"])',
    'article:has([aria-label="Sponsored"])',
  ];

  const PINTEREST_AD_CSS = [
    '[data-ob-pin-ad="1"]',
  ];

  const ADSENSE_COLLAPSE_RULE =
    'ins.adsbygoogle[data-ad-client],ins.adsbygoogle[data-ad-slot]{height:0!important;min-height:0!important;max-height:0!important;overflow:hidden!important;border:0!important;padding:0!important;margin:0!important}';

  const FALLBACK_GLOBAL = [
    '[id^="div-gpt-ad"]',
    '[id^="google_ads_iframe"]',
    '[data-google-query-id]',
    '[id^="yandex_rtb"]',
    '[id^="ScriptRootC"]',
    '[data-revcontent-widget]',
    '.OUTBRAIN',
    'iframe[src*="doubleclick"]',
    'iframe[src*="googlesyndication"]',
    'iframe[src*="adnxs.com"]',
    'iframe[src*="adsterra"]',
    'iframe[src*="highperformanceformat"]',
    'iframe[src*="topcreativeformat"]',
    'iframe[src*="effectivegatecpm"]',
    'iframe[src*="highrevenuegate"]',
    'iframe[src*="exoclick"]',
    'iframe[src*="exosrv"]',
    'iframe[src*="exdynsrv"]',
    'iframe[src*="pemsrv"]',
    'iframe[src*="juicyads"]',
    'iframe[src*="magsrv"]',
    'iframe[src*="realsrv"]',
    'iframe[src*="tsyndicate"]',
    'iframe[src*="trafficjunky"]',
    'iframe[src*="trafficstars"]',
    'iframe[src*="trafficfactory"]',
    'iframe[src*="adspyglass"]',
    'iframe[src*="plugrush"]',
    'iframe[src*="eroadvertising"]',
    'iframe[src*="mgid.com"]',
    'iframe[src*="adskeeper"]',
    'iframe[src*="revcontent"]',
    'iframe[src*="taboola"]',
    'iframe[src*="outbrain"]',
    'iframe[src*="criteo"]',
    'iframe[src*="pubmatic"]',
    'iframe[src*="rubiconproject"]',
    'iframe[src*="hilltopads"]',
    'iframe[src*="clickadu"]',
    'iframe[src*="clickadilla"]',
    'iframe[src*="galaksion"]',
    'iframe[src*="monetag"]',
    'iframe[src*="propu.sh"]',
    'iframe[src*="acscdn"]',
    'iframe[src*="adcash"]',
    'iframe[src*="admaven"]',
    'iframe[src*="popads"]',
    'iframe[src*="popcash"]',
    'iframe[src*="bngpt"]',
    'iframe[src*="mnaspm"]',
    'iframe[src*="xlirdr"]',
    'iframe[src*="xlivrdr"]',
    'a[href*="goratu.site"]',
    'a[href*="akseskaiko"]',
    'a[href*="kegz.site"]',
    'a[href*="menujupenta"]',
    'a[href*="injd.site"]',
    'a[href*="orangarab"]',
    'a[href*="edmondgroovy"]',
    'a[href*="klik.fun"]',
    'a[href*="goid.space"]',
    'a[href*="terbangrusia"]',
    'a[href*="bergurukecina"]',
    'a[href*="effectivegatecpm"]',
    'a[href*="highrevenuegate"]',
    'a[href*="profitablegate"]',
    'a[href*="profitablecpmrate"]',
    'a[href*="revenuecpmgate"]',
    'a[href*="al5sm.com"]',
    'a[href*="otieu.com"]',
    'a[href*="go.mnaspm.com"]',
    'a[href*="go.xlirdr.com"]',
    'a[href*="go.xlivrdr.com"]',
    'a[target="_blank"][rel~="sponsored"]:has(> img:only-child)',
    'a[target="_blank"]:has(> img[src*="/s16000/test." i]:only-child)',
    'a:has(> img[src*="/0ads/"])',
    'a:has(> img[src*="/img/ads/"])',
    'a:has(> img[src*="/banner-ads/"])',
    'img[src*="/0ads/"]',
    'img[src*="/img/ads/"]',
    'img[src*="/banner-ads/"]',
  ];

  const JUDOL_RE =
    /(?:\/0ads\/|\/img\/ads\/|\/banner\/get|\/banner-ads\/|\/s16000\/test\.|popunder|popads|popcash|popmyads|popundertotal|propellerads|propu\.sh|monetag|acscdn|adsterra|highperformanceformat|topcreativeformat|effectivegatecpm|highrevenuegate|profitabledisplaynetwork|profitablegate|profitablecpmrate|revenuecpmgate|hilltopads|clickadu|galaksion|clickadilla|exoclick|exosrv|exdynsrv|pemsrv|juicyads|magsrv|realsrv|tsyndicate|trafficjunky|trafficstars|trafficfactory|adspyglass|plugrush|eroadvertising|adnium|onclickalgo|onclickperformance|admaven|adcash|adskeeper|kadam\.net|adxadserv|bidvertiser|adxcore|adxpansion|adsrvmedia|al5sm\.com|otieu\.com|groleegni\.net|gizokraijaw\.net|libtl\.com|onmarshtompor\.com|tzegilo\.com|outoctillerytor\.com|alwingulla\.com|dolohen\.com|gleamingsprings\.com|thaudray\.com|paupsobor\.com|wpadmngr\.com|go\.xlirdr\.com|go\.xlivrdr\.com|go\.mnaspm\.com|creative\.mnaspm\.com|bngpt\.com|bngpromo\.com|mgid|sbobet|pragmatic|pgsoft|habanero|spadegaming|joker123|dominoqq|mixparlay|gacor|maxwin|togel|judol|rungkad|\bjudi\d*\b|\bslot\d*\b|[a-z]{4,}(?:77|777|88|888|89|138|168|188|288|303|4d)\b|klik\.fun|goratu\.site|akseskaiko|kegz\.site|menujupenta|injd\.site|orangarab|edmondgroovy|goid\.space|terbangrusia|bergurukecina)/i;
  const REDIR_RE = /[?&](?:u|url|dest|target|to|out|go|redir|redirect|adurl|link)=https?(?:%3A|:)/i;
  const SAFE_HOST_RE =
    /(?:^|\.)(?:google\.|googleapis\.com|gstatic\.com|youtube\.com|youtu\.be|github\.com|githubusercontent\.com|gitlab\.com|instagram\.com|facebook\.com|fb\.com|tiktok\.com|twitter\.com|x\.com|discord\.(?:com|gg)|t\.me|telegram\.(?:org|me)|wa\.me|whatsapp\.com|linkedin\.com|reddit\.com|wikipedia\.org|saweria\.co|trakteer\.id|ko-fi\.com|patreon\.com|paypal\.com|stripe\.com|cloudflare\.com|mozilla\.org|microsoft\.com|apple\.com|openai\.com|chatgpt\.com|claude\.ai|anthropic\.com)$/i;

  function getHost(u) {
    try {
      return new URL(String(u || ''), window.location.href).hostname.toLowerCase();
    } catch {
      return '';
    }
  }

  function sameRootDomain(h) {
    if (!h) return false;
    const c = (window.location.hostname || '').toLowerCase();
    if (h === c) return true;
    const hp = h.split('.').slice(-2).join('.');
    const cp = c.split('.').slice(-2).join('.');
    return hp === cp && hp.indexOf('.') > 0;
  }

  function isSafeHost(u) {
    const h = getHost(u);
    if (!h) return true;
    try {
      const parsed = new URL(String(u || ''), window.location.href);
      if (REDIR_RE.test(parsed.pathname + parsed.search)) return false;
    } catch {}
    return sameRootDomain(h) || SAFE_HOST_RE.test(h);
  }

  function getHostInfo() {
    const loc = window.location;
    const host = (loc.hostname || '').toLowerCase();
    const isGoogle =
      host === 'google.com' ||
      /^(?:www\.)?google\.(?:com|co\.[a-z]{2}|[a-z]{2})$/.test(host);
    const isGoogleSearch =
      isGoogle && (loc.pathname.startsWith('/search') || loc.search.includes('q='));
    const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com');
    const isFacebook =
      host === 'facebook.com' ||
      host === 'www.facebook.com' ||
      host === 'web.facebook.com' ||
      host === 'm.facebook.com' ||
      host === 'mobile.facebook.com' ||
      host === 'touch.facebook.com' ||
      host === 'mbasic.facebook.com';
    const isInstagram =
      host === 'instagram.com' ||
      host === 'www.instagram.com' ||
      host === 'm.instagram.com';
    const isPinterest =
      /(?:^|\.)pinterest\.(?:com|co\.[a-z]{2}|[a-z]{2,3})$/i.test(host) &&
      !/^(?:ads|business|developers|analytics|help|policy|about)\./i.test(host);
    return { host, isGoogleSearch, isYouTube, isFacebook, isInstagram, isPinterest };
  }

  function filterValidSelectors(list) {
    const out = [];
    const probe = document.createElement('div');
    const cssApi = globalThis.CSS;
    for (const sel of list) {
      if (typeof sel !== 'string' || !sel.trim()) continue;
      try {
        if (cssApi && typeof cssApi.supports === 'function') {
          if (!cssApi.supports(`selector(${sel})`)) continue;
        } else {
          probe.matches(sel);
        }
        out.push(sel);
      } catch {
        // Lewati selektor tidak valid
      }
    }
    return out;
  }

  function injectRawStyle(id, cssText) {
    if (!cssText) return;
    const target = document.head || document.documentElement;
    if (!target) {
      document.addEventListener('DOMContentLoaded', () => injectRawStyle(id, cssText), { once: true });
      return;
    }
    let style = document.querySelector(`style[data-omniblock-ext="${id}"]`);
    if (!style) {
      style = document.createElement('style');
      style.setAttribute('data-omniblock-ext', id);
      target.appendChild(style);
    }
    style.textContent = cssText;
  }

  function injectStyle(id, selectors) {
    const valid = filterValidSelectors(selectors);
    if (valid.length === 0) return;
    injectRawStyle(id, `${valid.join(',')} { display: none !important; }`);
  }

  function removeAllOmniBlockStyles() {
    document.querySelectorAll('style[data-omniblock-ext]').forEach((el) => el.remove());
  }

  const countedCosmeticNodes = typeof WeakSet === 'function' ? new WeakSet() : null;
  function reportNodeOnce(el, category, detail) {
    if (!el || !countedCosmeticNodes) return;
    if (countedCosmeticNodes.has(el)) return;
    countedCosmeticNodes.add(el);
    queueBlockedEvent(category, detail);
  }

  function isCloseControl(el) {
    if (!el || el.nodeType !== 1) return false;
    const sig = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''} ${el.getAttribute('onclick') || ''}`;
    if (/\b(?:close|tutup|dismiss|hide-ad)\b|display\s*=\s*['"]none['"]/i.test(sig)) return true;
    const img = el.tagName === 'IMG' ? el : el.querySelector && el.querySelector('img');
    if (img) {
      const src = `${img.getAttribute('src') || ''} ${img.getAttribute('alt') || ''}`;
      if (/(?:close|tutup|dismiss|silang)[^/]*\.(?:png|gif|jpe?g|svg|webp)|\b(?:close|tutup)\b/i.test(src)) {
        return true;
      }
    }
    return false;
  }

  function hideBannerAnchor(a) {
    a.style.removeProperty('visibility');
    delete a.dataset.obPending;
    reportNodeOnce(a, 'cosmetic', a.hostname || a.getAttribute('href') || 'banner');
    a.style.setProperty('display', 'none', 'important');
    let cur = a.parentElement;
    for (let depth = 0; depth < 8 && cur && isAdOnlyWrapper(cur); depth++) {
      const cs = getComputedStyle(cur);
      const allHiddenAnchors = cur.querySelectorAll('a[href][style*="none"]').length > 0;
      const nonCloseAnchors = Array.from(cur.querySelectorAll('a')).filter(
        (x) => x.style.display !== 'none' && !isCloseControl(x),
      ).length;
      if (
        cs.position === 'fixed' ||
        cs.position === 'sticky' ||
        /banner|floating|iklan|ads|flfoot|blox/i.test(`${cur.id} ${cur.className}`) ||
        (allHiddenAnchors && nonCloseAnchors === 0) ||
        (cur.querySelectorAll('a').length <= 2 && (cur.innerText || '').trim().length <= 25)
      ) {
        cur.style.setProperty('display', 'none', 'important');
        cur = cur.parentElement;
      } else {
        break;
      }
    }
  }

  function releaseAnchorHold(a) {
    if (a && a.dataset && a.dataset.obPending) {
      delete a.dataset.obPending;
      if (a.style.display !== 'none') {
        a.style.removeProperty('visibility');
      }
    }
  }

  function classifyBannerImg(a, im, safe) {
    const src = String(im.getAttribute('src') || im.getAttribute('data-src') || im.currentSrc || '');
    const alt = String(im.getAttribute('alt') || im.getAttribute('title') || '');
    if (JUDOL_RE.test(src) || JUDOL_RE.test(alt)) return 1;
    if (safe) return 0;
    if (a.closest('header, nav, footer, article, .post-content, .entry-content, .banner-captcha')) return 0;
    if (!/\.gif(?:$|\?)/i.test(src) && sameRootDomain(getHost(src))) return 0;
    const meta = `${a.className} ${im.className} ${src}`.toLowerCase();
    if (/(?:logo|avatar|icon|badge|thumb|poster)/.test(meta)) return 0;
    const rect = im.getBoundingClientRect();
    const w = im.naturalWidth || rect.width || 0;
    const h = im.naturalHeight || rect.height || 0;
    if (w === 0 || h === 0) return im.complete ? 0 : -1;
    const ratio = w / Math.max(1, h);
    const wideGif = /\.gif(?:$|\?)/i.test(src) && w >= 180 && h >= 30 && ratio >= 2.0;
    const wideStrip = w >= 240 && h >= 32 && ratio >= 2.7;
    const inAdBox = Boolean(
      a.closest(
        '[id*="banner" i],[class*="banner" i],[class*="floating" i],[id*="floating" i],[class*="iklan" i],[id*="iklan" i],[class*="sponsor" i],[class*="ads" i],[id*="ads" i]',
      ),
    );
    if (wideGif || wideStrip || (inAdBox && a.target === '_blank' && w >= 160 && h >= 32)) {
      return 1;
    }
    return 0;
  }

  function inspectAnchorNode(a) {
    if (!a || a.style.display === 'none') return;
    const href = String(a.getAttribute('href') || '');
    if (!href || href.startsWith('#')) return;
    const rel = String(a.getAttribute('rel') || '');
    const imgs = a.querySelectorAll('img');
    if (!imgs.length && !/sponsored/i.test(rel)) return;
    const safe = isSafeHost(href);
    const hit =
      JUDOL_RE.test(href) ||
      JUDOL_RE.test(String(a.getAttribute('title') || '')) ||
      (/sponsored/i.test(rel) && !sameRootDomain(getHost(href))) ||
      (!safe && REDIR_RE.test(href));
    if (hit) {
      hideBannerAnchor(a);
      return;
    }
    let pending = false;
    for (const im of imgs) {
      const verdict = classifyBannerImg(a, im, safe);
      if (verdict === 1) {
        hideBannerAnchor(a);
        return;
      }
      if (verdict === -1) {
        pending = true;
        if (!im.dataset.obHook) {
          im.dataset.obHook = '1';
          im.addEventListener('load', () => inspectAnchorNode(a), { once: true });
          im.addEventListener('error', () => releaseAnchorHold(a), { once: true });
        }
      }
    }
    if (pending && a.target === '_blank' && (a.textContent || '').trim().length <= 3) {
      a.dataset.obPending = '1';
      a.style.setProperty('visibility', 'hidden', 'important');
      window.setTimeout(() => releaseAnchorHold(a), 2500);
    } else {
      releaseAnchorHold(a);
    }
  }

  function isAdOnlyWrapper(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (
      el.querySelector(
        'h1,h2,h3,h4,h5,h6,nav,header,main,article,section,aside,form,input,textarea,select,table,video,audio',
      )
    ) {
      return false;
    }
    const anchors = el.querySelectorAll('a[href]');
    for (const x of anchors) {
      if (x.style.display !== 'none' && !isCloseControl(x)) return false;
    }
    const imgs = el.querySelectorAll('img');
    for (const im of imgs) {
      const hidden = im.style.display === 'none' || Boolean(im.closest('[style*="display: none"]'));
      if (!hidden && !isCloseControl(im) && !isCloseControl(im.parentElement)) return false;
    }
    const text = (el.innerText || '')
      .replace(/\b(?:close|tutup|lewati|skip)\b|[×x✕]/gi, '')
      .trim();
    return text.length <= 25;
  }

  function cleanElementTree(root) {
    try {
      if (!root || root.nodeType !== 1) return;
      if (root.tagName === 'A' && root.hasAttribute('href')) inspectAnchorNode(root);
      if (root.tagName === 'IMG') {
        const ssrc = String(root.getAttribute('src') || root.getAttribute('data-src') || root.currentSrc || '');
        const salt = String(root.getAttribute('alt') || '');
        if (/\/0ads\/|\/img\/ads\/|\/s16000\/test\./i.test(ssrc) || JUDOL_RE.test(salt)) {
          const tgt = root.closest('a') || root;
          reportNodeOnce(tgt, 'cosmetic', getHost(ssrc) || 'ad-image');
          tgt.style.setProperty('display', 'none', 'important');
        }
        const pa = root.closest('a[href]');
        if (pa) inspectAnchorNode(pa);
      }
      if (root.tagName === 'IFRAME' && root.hasAttribute('src')) {
        if (JUDOL_RE.test(String(root.getAttribute('src') || ''))) {
          reportNodeOnce(root, 'cosmetic', getHost(root.getAttribute('src')) || 'ad-frame');
          root.style.setProperty('display', 'none', 'important');
        }
      }
      const anchors = root.querySelectorAll('a[href]');
      for (const a of anchors) inspectAnchorNode(a);

      const soloImgs = root.querySelectorAll('img');
      for (const img of soloImgs) {
        const src = String(img.getAttribute('src') || img.getAttribute('data-src') || img.currentSrc || '');
        const alt = String(img.getAttribute('alt') || '');
        if (/\/0ads\/|\/img\/ads\/|\/s16000\/test\./i.test(src) || JUDOL_RE.test(alt)) {
          const target = img.closest('a') || img;
          reportNodeOnce(target, 'cosmetic', getHost(src) || 'ad-image');
          target.style.setProperty('display', 'none', 'important');
        }
      }
      const adFrames = root.querySelectorAll('iframe[src]');
      for (const fr of adFrames) {
        const fsrc = String(fr.getAttribute('src') || '');
        if (JUDOL_RE.test(fsrc)) {
          reportNodeOnce(fr, 'cosmetic', getHost(fsrc) || 'ad-frame');
          fr.style.setProperty('display', 'none', 'important');
        }
      }
    } catch {
      // Abaikan error DOM sementara saat page masih loading
    }
  }

  function cleanJudolDom() {
    cleanElementTree(document.body || document.documentElement);
  }

  function hideGoogleSponsoredInDom() {
    const sponsoredTexts = new Set([
      'sponsored',
      'sponsored results',
      'bersponsor',
      'hasil bersponsor',
      'iklan',
      'hide sponsored results',
      'sembunyikan hasil bersponsor',
    ]);
    document
      .querySelectorAll('#taw, #tads, #tadsb, #tvcap, #bottomads, #rhs [data-text-ad], .uEierd, [data-text-ad]')
      .forEach((el) => {
        if (el.id === 'taw') {
          const hasAd =
            el.querySelector('[data-text-ad], a[href*="/aclk?"], .uEierd') !== null ||
            Array.from(el.querySelectorAll('span, div, h1, h2')).some((n) =>
              sponsoredTexts.has((n.textContent || '').trim().toLowerCase()),
            );
          if (hasAd) {
            reportNodeOnce(el, 'cosmetic', 'google-sponsored');
            el.style.setProperty('display', 'none', 'important');
          }
        } else {
          reportNodeOnce(el, 'cosmetic', 'google-ad');
          el.style.setProperty('display', 'none', 'important');
        }
      });
  }

  const { host, isGoogleSearch, isYouTube, isFacebook, isInstagram, isPinterest } = getHostInfo();
  let googleObserver = null;

  if (isGoogleSearch) {
    injectStyle('google-fast', GOOGLE_SEARCH_CSS);
    hideGoogleSponsoredInDom();
    const ObserverCtor = globalThis.MutationObserver;
    if (ObserverCtor && document.documentElement) {
      googleObserver = new ObserverCtor(() => hideGoogleSponsoredInDom());
      googleObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
  }
  if (isYouTube) {
    injectStyle('youtube-fast', YOUTUBE_AD_CSS);
    injectRawStyle('yt-normal-font', YT_NORMAL_FONT_CSS);
  } else if (isFacebook) {
    injectStyle('meta-fb-fast', FACEBOOK_AD_CSS);
  } else if (isInstagram) {
    injectRawStyle(
      'meta-ig-fast',
      `${INSTAGRAM_AD_CSS.join(',')}{height:0!important;min-height:0!important;max-height:0!important;overflow:hidden!important;margin:0!important;padding:0!important;border:0!important;opacity:0!important;pointer-events:none!important}`,
    );
  } else if (isPinterest) {
    injectRawStyle(
      'pinterest-fast',
      `${PINTEREST_AD_CSS.join(',')}{display:none!important;visibility:hidden!important;opacity:0!important;height:0!important;min-height:0!important;max-height:0!important;pointer-events:none!important}`,
    );
  } else if (!isTrustedPlatform) {
    injectRawStyle('adsense-collapse', ADSENSE_COLLAPSE_RULE);
    injectStyle('judol-fallback', FALLBACK_GLOBAL);
  }

  let judolObserver = null;
  function attachJudolObserver() {
    if (judolObserver || !document.documentElement || typeof globalThis.MutationObserver !== 'function') return;
    judolObserver = new globalThis.MutationObserver((mutations) => {
      if (document.documentElement.dataset.omniblockPaused === '1') return;
      let processed = 0;
      for (const mut of mutations) {
        for (const node of mut.addedNodes) {
          if (node && node.nodeType === 1) {
            cleanElementTree(node);
            processed += 1;
            if (processed >= 40) return;
          }
        }
      }
    });
    judolObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
  if (!isYouTube && !isFacebook && !isInstagram && !isPinterest && !isTrustedPlatform && typeof globalThis.MutationObserver === 'function') {
    if (document.documentElement) {
      attachJudolObserver();
    } else {
      document.addEventListener('DOMContentLoaded', attachJudolObserver, { once: true });
    }
  }

  function applyUserBlockedElements(userMap) {
    const existing = document.querySelector('style[data-omniblock-ext="user-blocked"]');
    if (!userMap || typeof userMap !== 'object' || document.documentElement.dataset.omniblockPaused === '1') {
      if (existing) existing.remove();
      return;
    }
    const matched = [];
    for (const [dom, sels] of Object.entries(userMap)) {
      if ((host === dom || host.endsWith(`.${dom}`)) && Array.isArray(sels)) {
        for (const s of sels) {
          if (typeof s === 'string' && s.trim()) {
            const parts = s.split(',').map((p) => p.trim()).filter(Boolean);
            for (const part of parts) {
              if (!matched.includes(part)) matched.push(part);
            }
          }
        }
      }
    }
    const valid = filterValidSelectors(matched);
    if (valid.length === 0) {
      if (existing) existing.remove();
      return;
    }
    const scoped = valid.map((s) => `${s}:not(#omniblock-element-picker-host)`).join(',');
    injectRawStyle('user-blocked', `${scoped} { display: none !important; }`);
  }

  function applyFeatureFlags(features, paused) {
    const f = {
      blockPopups: true,
      antiAdblockBypass: true,
      blockCookieBanners: true,
      ytAdblock: true,
      ytHideShorts: false,
      ytHideEndCards: false,
      ...(features && typeof features === 'object' ? features : {}),
    };
    document.documentElement.dataset.obBlockPopups = f.blockPopups ? '1' : '0';
    document.documentElement.dataset.obAntiAdblock = f.antiAdblockBypass ? '1' : '0';
    document.documentElement.dataset.obYtAdblock = f.ytAdblock ? '1' : '0';

    const rm = (id) => {
      const el = document.querySelector(`style[data-omniblock-ext="${id}"]`);
      if (el) el.remove();
    };
    if (paused) {
      rm('cookie-banners');
      rm('yt-shorts');
      rm('yt-endcards');
      rm('yt-normal-font');
      rm('youtube-fast');
      return;
    }
    if (!isTrustedPlatform && f.blockCookieBanners) {
      injectStyle('cookie-banners', COOKIE_BANNER_CSS);
    } else {
      rm('cookie-banners');
    }
    if (isYouTube) {
      injectRawStyle('yt-normal-font', YT_NORMAL_FONT_CSS);
      if (f.ytAdblock) injectStyle('youtube-fast', YOUTUBE_AD_CSS);
      else rm('youtube-fast');
      if (f.ytHideShorts) injectStyle('yt-shorts', YT_SHORTS_CSS);
      else rm('yt-shorts');
      if (f.ytHideEndCards) injectStyle('yt-endcards', YT_ENDCARDS_CSS);
      else rm('yt-endcards');
    }
  }

  let clickGuardAttached = false;

  async function hydrateFromStorage() {
    try {
      const data = await chrome.storage.local.get([
        'enabled',
        'incognitoBypass',
        'exceptionDomains',
        'sitePausedHosts',
        'globalPausedUntil',
        'extFeatures',
        'generichideDomains',
        'cosmeticSelectors',
        'domainCosmeticMap',
        'domainCosmeticExceptions',
        'userBlockedElements',
      ]);

      const globalPaused = typeof data.globalPausedUntil === 'number' && data.globalPausedUntil > Date.now();
      const disabled =
        data.enabled === false ||
        globalPaused ||
        (data.incognitoBypass && chrome.extension?.inIncognitoContext);
      const normHost = host.replace(/^www\./, '');
      const exceptions = [
        ...(Array.isArray(data.exceptionDomains) ? data.exceptionDomains : []),
        ...(Array.isArray(data.sitePausedHosts) ? data.sitePausedHosts : []),
      ];
      const isWhitelisted = exceptions.some((d) => {
        if (typeof d !== 'string') return false;
        const clean = d.trim().toLowerCase().replace(/^www\./, '');
        return Boolean(clean && (normHost === clean || normHost.endsWith(`.${clean}`)));
      });

      if (disabled || isWhitelisted) {
        document.documentElement.dataset.omniblockPaused = '1';
        if (googleObserver) {
          googleObserver.disconnect();
          googleObserver = null;
        }
        if (judolObserver) {
          judolObserver.disconnect();
          judolObserver = null;
        }
        removeAllOmniBlockStyles();
        applyFeatureFlags(data.extFeatures, true);
        return;
      }
      delete document.documentElement.dataset.omniblockPaused;
      applyFeatureFlags(data.extFeatures, false);

      const genericHidden = Array.isArray(data.generichideDomains)
        ? data.generichideDomains.some(
            (d) => typeof d === 'string' && (host === d || host.endsWith(`.${d}`)),
          )
        : false;

      const excMap =
        data.domainCosmeticExceptions && typeof data.domainCosmeticExceptions === 'object'
          ? data.domainCosmeticExceptions
          : {};
      const blockedForDomain = new Set();
      for (const [dom, sels] of Object.entries(excMap)) {
        if ((host === dom || host.endsWith(`.${dom}`)) && Array.isArray(sels)) {
          for (const s of sels) blockedForDomain.add(s);
        }
      }

      if (genericHidden || isTrustedPlatform) {
        const jStyle = document.querySelector('style[data-omniblock-ext="judol-fallback"]');
        if (jStyle) jStyle.remove();
      } else if (!isYouTube) {
        const filteredFallback = FALLBACK_GLOBAL.filter((s) => !blockedForDomain.has(s));
        injectStyle('judol-fallback', filteredFallback);
        if (Array.isArray(data.cosmeticSelectors) && data.cosmeticSelectors.length > 0) {
          const filteredGlobal = data.cosmeticSelectors.filter((s) => !blockedForDomain.has(s));
          injectStyle('global', filteredGlobal);
        }
      }

      if (!isTrustedPlatform || isYouTube || isGoogleSearch) {
        const domainMap =
          data.domainCosmeticMap && typeof data.domainCosmeticMap === 'object'
            ? data.domainCosmeticMap
            : {};
        const matchedDomainSelectors = [];
        for (const [dom, sels] of Object.entries(domainMap)) {
          if ((host === dom || host.endsWith(`.${dom}`)) && Array.isArray(sels)) {
            for (const s of sels) {
              // Pada Pinterest, jangan pernah inject rule raw `a[href*="&epik="]` karena membuat kartu pin kosong putih
              if (isPinterest && String(s).includes('epik=')) continue;
              if (!blockedForDomain.has(s)) matchedDomainSelectors.push(s);
            }
          }
        }
        if (matchedDomainSelectors.length > 0) {
          injectStyle('domain', matchedDomainSelectors);
        }
      }

      applyUserBlockedElements(data.userBlockedElements);

      if (!isTrustedPlatform && !clickGuardAttached) {
        clickGuardAttached = true;
        document.addEventListener(
          'click',
          (ev) => {
            if (document.documentElement.dataset.omniblockPaused === '1') return;
            const target = ev.target;
            if (!(target instanceof Element)) return;
            if (target.id === 'omniblock-element-picker-host' || target.hasAttribute('data-omniblock-ui') || target.closest('[data-omniblock-ui]')) return;
            const anchor = target.closest('a');
            if (anchor) {
              const href = String(anchor.href || '');
              if (href && !isSafeHost(href) && (JUDOL_RE.test(href) || (anchor.target === '_blank' && JUDOL_RE.test(anchor.innerHTML || '')))) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
                hideBannerAnchor(anchor);
                return;
              }
            }
            const cs = getComputedStyle(target);
            const isUiModalOrBackdrop =
              target.hasAttribute('role') ||
              target.hasAttribute('aria-modal') ||
              target.hasAttribute('data-radix-portal') ||
              /modal|backdrop|dialog|drawer|popover|overlay/i.test(`${target.id} ${target.className}`) ||
              Boolean(target.closest('[role="dialog"], [aria-modal="true"], dialog'));
            if (
              !isUiModalOrBackdrop &&
              cs.position === 'fixed' &&
              parseInt(cs.zIndex || '0', 10) >= 999 &&
              (parseFloat(cs.opacity || '1') < 0.1 || cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent') &&
              target.clientWidth > window.innerWidth * 0.5 &&
              target.clientHeight > window.innerHeight * 0.5 &&
              (target.innerText || '').trim().length === 0 &&
              !target.querySelector('video, img, input, button')
            ) {
              ev.preventDefault();
              ev.stopImmediatePropagation();
              queueBlockedEvent('popup', 'invisible-overlay');
              target.remove();
            }
          },
          true,
        );
      }

      if (!isTrustedPlatform) {
        cleanJudolDom();
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', cleanJudolDom, { once: true });
        }
        window.addEventListener('load', cleanJudolDom);
      }
    } catch {
      // Abaikan halaman terbatas (chrome://, about:, dll.)
    }
  }

  if (chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (
        changes.enabled ||
        changes.sitePausedHosts ||
        changes.exceptionDomains ||
        changes.globalPausedUntil ||
        changes.extFeatures
      ) {
        void hydrateFromStorage();
      } else if (changes.userBlockedElements) {
        applyUserBlockedElements(changes.userBlockedElements.newValue);
      }
    });
  }

  void hydrateFromStorage();
})();
