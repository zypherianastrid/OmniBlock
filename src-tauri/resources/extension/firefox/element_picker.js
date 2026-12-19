(function initOmniBlockElementPicker() {
  if (window.__omniblockElementPickerLoaded) return;
  window.__omniblockElementPickerLoaded = true;

  const extApi = typeof browser !== 'undefined' && browser.runtime ? browser : chrome;
  const HOST_ID = 'omniblock-element-picker-host';
  const PREVIEW_STYLE_ID = 'picker-preview';
  const IGNORED_TAGS = new Set(['HTML', 'BODY', 'HEAD', 'SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT']);

  let active = false;
  let lockedEl = null;
  let hoveredEl = null;
  let childHistory = [];
  let candidates = [];
  let previewOn = false;
  let lastContextTarget = null;
  let rafId = 0;
  let lastPointer = { x: 0, y: 0 };

  let hostEl = null;
  let shadow = null;
  let reticleEl = null;
  let tagChipEl = null;
  let statusDotEl = null;
  let matchMetaEl = null;
  let selectorInputEl = null;
  let rangeWrapEl = null;
  let rangeInputEl = null;
  let rangeValEl = null;
  let expandBtnEl = null;
  let shrinkBtnEl = null;
  let previewBtnEl = null;
  let blockBtnEl = null;
  let cancelBtnEl = null;
  let closeBtnEl = null;
  let toolbarEl = null;
  let liveStatusEl = null;

  function isOwnNode(node) {
    if (!node) return false;
    if (node === hostEl || (node.id && node.id === HOST_ID)) return true;
    try {
      if (hostEl && hostEl.contains(node)) return true;
      const root = typeof node.getRootNode === 'function' ? node.getRootNode() : null;
      return Boolean(root && shadow && root === shadow);
    } catch {
      return false;
    }
  }

  document.addEventListener(
    'contextmenu',
    (ev) => {
      const t = ev.target;
      if (t instanceof Element && !IGNORED_TAGS.has(t.tagName) && !isOwnNode(t)) {
        lastContextTarget = t;
      } else {
        lastContextTarget = null;
      }
    },
    true,
  );

  function cssEscape(str) {
    if (globalThis.CSS && typeof globalThis.CSS.escape === 'function') {
      return globalThis.CSS.escape(str);
    }
    return String(str).replace(/([^\w-])/g, '\\$1');
  }

  function isLikelyRandomToken(tok) {
    if (!tok || tok.length < 2) return true;
    if (tok.length >= 20 && !tok.includes('-')) return true;
    if (/^[a-f0-9]{10,}$/i.test(tok)) return true;
    if (/[a-z]{8,}_[a-z]{8,}/i.test(tok)) return true;
    if (/\d{5,}/.test(tok)) return true;
    return false;
  }

  function safeQueryCount(sel) {
    if (!sel || typeof sel !== 'string') return { ok: false, count: 0 };
    const trimmed = sel.trim();
    if (!trimmed) return { ok: false, count: 0 };
    const low = trimmed.toLowerCase();
    if (low === '*' || low === 'html' || low === 'body' || low === 'head' || low === 'div') {
      return { ok: false, count: 0 };
    }
    try {
      const list = document.querySelectorAll(trimmed);
      let count = 0;
      for (let i = 0; i < list.length; i++) {
        if (!isOwnNode(list[i])) count++;
      }
      return { ok: true, count };
    } catch {
      return { ok: false, count: 0 };
    }
  }

  function nthSegment(el) {
    const tag = el.tagName.toLowerCase();
    if (el.id && !isLikelyRandomToken(el.id)) {
      return `#${cssEscape(el.id)}`;
    }
    const classes = Array.from(el.classList || []).filter((c) => !isLikelyRandomToken(c)).slice(0, 2);
    if (classes.length > 0) {
      return `${tag}.${classes.map(cssEscape).join('.')}`;
    }
    const parent = el.parentElement;
    if (!parent) return tag;
    let idx = 1;
    let sib = el.previousElementSibling;
    while (sib) {
      if (sib.tagName === el.tagName) idx++;
      sib = sib.previousElementSibling;
    }
    return `${tag}:nth-of-type(${idx})`;
  }

  function buildPathSelector(el, maxDepth) {
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && !IGNORED_TAGS.has(cur.tagName) && depth < maxDepth) {
      const seg = nthSegment(cur);
      parts.unshift(seg);
      if (seg.startsWith('#')) break;
      const joined = parts.join(' > ');
      const check = safeQueryCount(joined);
      if (check.ok && check.count === 1 && depth >= 1) return joined;
      cur = cur.parentElement;
      depth++;
    }
    return parts.join(' > ');
  }

  function buildCandidateSelectors(el) {
    if (!(el instanceof Element) || IGNORED_TAGS.has(el.tagName)) return [];
    const seen = new Set();
    const out = [];
    const add = (sel) => {
      if (!sel || seen.has(sel)) return;
      const res = safeQueryCount(sel);
      if (res.ok && res.count > 0) {
        seen.add(sel);
        out.push(sel);
      }
    };

    const tag = el.tagName.toLowerCase();

    if (el.id && !isLikelyRandomToken(el.id)) {
      add(`#${cssEscape(el.id)}`);
    }

    // Specific DOM path
    add(buildPathSelector(el, 6));
    add(buildPathSelector(el, 3));

    // Attribute-based selector for images, iframes, and links
    const srcAttr = el.getAttribute('src');
    if (srcAttr && (tag === 'img' || tag === 'iframe')) {
      try {
        const u = new URL(srcAttr, window.location.href);
        if (u.pathname && u.pathname.length > 4) {
          add(`${tag}[src*="${cssEscape(u.pathname.split('/').slice(-2).join('/'))}"]`);
        }
        if (u.hostname && u.hostname !== window.location.hostname) {
          add(`${tag}[src*="${cssEscape(u.hostname)}"]`);
        }
      } catch {}
    }

    const hrefAttr = el.getAttribute('href');
    if (hrefAttr && tag === 'a' && !hrefAttr.startsWith('#')) {
      try {
        const u = new URL(hrefAttr, window.location.href);
        if (u.hostname && u.hostname !== window.location.hostname) {
          add(`a[href*="${cssEscape(u.hostname)}"]`);
        }
      } catch {}
    }

    // Class-based selectors (specific to broader)
    const stableClasses = Array.from(el.classList || []).filter((c) => !isLikelyRandomToken(c));
    if (stableClasses.length >= 2) {
      add(`${tag}.${stableClasses.slice(0, 3).map(cssEscape).join('.')}`);
    }
    if (stableClasses.length >= 1) {
      add(`.${cssEscape(stableClasses[0])}`);
    }

    // Fallback for randomized-ID elements (exact parent chain)
    if (out.length === 0) {
      const fullPath = buildPathSelector(el, 10);
      if (fullPath) add(fullPath);
    }

    // Sort from narrowest (fewest matches) to broadest (most matches)
    out.sort((a, b) => safeQueryCount(a).count - safeQueryCount(b).count);
    return out.slice(0, 6);
  }

  function clearPreviewStyle() {
    const existing = document.querySelector(`style[data-omniblock-ext="${PREVIEW_STYLE_ID}"]`);
    if (existing) existing.remove();
  }

  function applyPreviewStyle(sel) {
    clearPreviewStyle();
    if (!previewOn) return;
    const res = safeQueryCount(sel);
    if (!res.ok) return;
    const style = document.createElement('style');
    style.setAttribute('data-omniblock-ext', PREVIEW_STYLE_ID);
    const scoped = sel
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => `${part}:not(#${HOST_ID})`)
      .join(',');
    if (!scoped) return;
    style.textContent = `${scoped} { display: none !important; }`;
    (document.head || document.documentElement).appendChild(style);
  }

  function setAriaDisabled(btn, isDisabled) {
    if (!btn) return;
    if (isDisabled) {
      btn.setAttribute('aria-disabled', 'true');
    } else {
      btn.removeAttribute('aria-disabled');
    }
  }

  function announce(msg) {
    if (!liveStatusEl) return;
    liveStatusEl.textContent = '';
    window.setTimeout(() => {
      if (liveStatusEl) liveStatusEl.textContent = msg;
    }, 20);
  }

  function describeElement(el) {
    if (!el) return '';
    const tag = el.tagName.toLowerCase();
    const idPart = el.id && !isLikelyRandomToken(el.id) ? `#${el.id.slice(0, 18)}` : '';
    const clsPart = !idPart && el.classList && el.classList.length > 0 ? `.${String(el.classList[0]).slice(0, 18)}` : '';
    const r = el.getBoundingClientRect();
    return `${tag}${idPart}${clsPart} · ${Math.round(r.width)}×${Math.round(r.height)}`;
  }

  function updateReticle(el, isLocked) {
    if (!reticleEl || !tagChipEl) return;
    if (!el || !el.isConnected || (previewOn && isLocked)) {
      reticleEl.hidden = true;
      tagChipEl.hidden = true;
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      reticleEl.hidden = true;
      tagChipEl.hidden = true;
      return;
    }
    reticleEl.hidden = false;
    reticleEl.dataset.state = isLocked ? 'locked' : 'hover';
    reticleEl.style.transform = `translate3d(${Math.round(r.left)}px, ${Math.round(r.top)}px, 0)`;
    reticleEl.style.width = `${Math.round(r.width)}px`;
    reticleEl.style.height = `${Math.round(r.height)}px`;

    tagChipEl.hidden = false;
    tagChipEl.textContent = describeElement(el);
    const chipTop = r.top >= 28 ? r.top - 26 : Math.min(window.innerHeight - 28, r.bottom + 4);
    const chipLeft = Math.max(8, Math.min(window.innerWidth - 220, r.left));
    tagChipEl.style.transform = `translate3d(${Math.round(chipLeft)}px, ${Math.round(chipTop)}px, 0)`;
  }

  function syncMatchMeta() {
    if (!matchMetaEl || !selectorInputEl) return;
    const sel = selectorInputEl.value.trim();
    if (!sel) {
      matchMetaEl.textContent = 'Arahkan ke elemen';
      matchMetaEl.dataset.tone = 'muted';
      setAriaDisabled(blockBtnEl, true);
      setAriaDisabled(previewBtnEl, true);
      return;
    }
    const res = safeQueryCount(sel);
    if (!res.ok) {
      matchMetaEl.textContent = 'Selektor tidak valid';
      matchMetaEl.dataset.tone = 'error';
      setAriaDisabled(blockBtnEl, true);
      setAriaDisabled(previewBtnEl, true);
      clearPreviewStyle();
      return;
    }
    matchMetaEl.textContent = res.count === 1 ? '1 elemen cocok' : `${res.count} elemen cocok`;
    matchMetaEl.dataset.tone = res.count > 0 ? 'active' : 'muted';
    setAriaDisabled(blockBtnEl, res.count === 0);
    setAriaDisabled(previewBtnEl, res.count === 0);
    if (previewOn) {
      applyPreviewStyle(sel);
    }
  }

  function syncTreeButtons() {
    const canExpand = Boolean(lockedEl && lockedEl.parentElement && !IGNORED_TAGS.has(lockedEl.parentElement.tagName));
    const canShrink = childHistory.length > 0;
    setAriaDisabled(expandBtnEl, !canExpand);
    setAriaDisabled(shrinkBtnEl, !canShrink);
  }

  function lockElement(el, resetHistory = true) {
    if (!(el instanceof Element) || IGNORED_TAGS.has(el.tagName) || isOwnNode(el)) return;
    if (resetHistory) childHistory = [];
    lockedEl = el;
    hoveredEl = el;
    candidates = buildCandidateSelectors(el);
    if (statusDotEl) statusDotEl.dataset.state = 'locked';
    if (selectorInputEl) {
      selectorInputEl.value = candidates[0] || '';
    }
    if (rangeWrapEl && rangeInputEl && rangeValEl) {
      if (candidates.length > 1) {
        rangeWrapEl.hidden = false;
        rangeInputEl.min = '0';
        rangeInputEl.max = String(candidates.length - 1);
        rangeInputEl.value = '0';
        rangeValEl.textContent = `1/${candidates.length}`;
      } else {
        rangeWrapEl.hidden = true;
      }
    }
    syncTreeButtons();
    syncMatchMeta();
    updateReticle(lockedEl, true);
    announce(`Elemen dipilih: ${describeElement(el)}`);
  }

  function unlockElement() {
    lockedEl = null;
    childHistory = [];
    candidates = [];
    previewOn = false;
    clearPreviewStyle();
    if (previewBtnEl) previewBtnEl.setAttribute('aria-pressed', 'false');
    if (statusDotEl) statusDotEl.dataset.state = 'pick';
    if (selectorInputEl) selectorInputEl.value = '';
    if (rangeWrapEl) rangeWrapEl.hidden = true;
    syncTreeButtons();
    syncMatchMeta();
    updateReticle(null, false);
  }

  function handleExpand() {
    if (!lockedEl || !lockedEl.parentElement || IGNORED_TAGS.has(lockedEl.parentElement.tagName)) return;
    childHistory.push(lockedEl);
    lockElement(lockedEl.parentElement, false);
  }

  function handleShrink() {
    if (childHistory.length === 0) return;
    const prev = childHistory.pop();
    if (prev && prev.isConnected) {
      lockElement(prev, false);
    }
  }

  function handleTogglePreview() {
    if (!previewBtnEl || previewBtnEl.getAttribute('aria-disabled') === 'true') return;
    previewOn = !previewOn;
    previewBtnEl.setAttribute('aria-pressed', previewOn ? 'true' : 'false');
    if (previewOn) {
      applyPreviewStyle(selectorInputEl.value.trim());
      updateReticle(null, true);
      announce('Pratinjau disembunyikan aktif');
    } else {
      clearPreviewStyle();
      updateReticle(lockedEl, true);
      announce('Pratinjau dimatikan');
    }
  }

  async function handleConfirmBlock() {
    if (!blockBtnEl || blockBtnEl.getAttribute('aria-disabled') === 'true') return;
    const sel = selectorInputEl ? selectorInputEl.value.trim() : '';
    const res = safeQueryCount(sel);
    if (!res.ok || res.count === 0) return;
    const host = (window.location.hostname || '').toLowerCase();
    if (!host) return;
    try {
      await extApi.runtime.sendMessage({ type: 'addBlockedElement', host, selector: sel });
      announce('Elemen berhasil diblokir');
    } catch {
      // Fallback: write directly to storage if service worker is waking
      try {
        const data = await extApi.storage.local.get(['userBlockedElements']);
        const map = data.userBlockedElements && typeof data.userBlockedElements === 'object' ? { ...data.userBlockedElements } : {};
        const list = Array.isArray(map[host]) ? map[host].slice() : [];
        if (!list.includes(sel)) list.push(sel);
        map[host] = list;
        await extApi.storage.local.set({ userBlockedElements: map });
      } catch {}
    }
    stopPicker();
  }

  function installRovingTabindexFallback(bar) {
    if (!bar || 'focusGroup' in HTMLElement.prototype) return;
    const getItems = () => Array.from(bar.querySelectorAll('button[type="button"]'));
    const items = getItems();
    items.forEach((b, i) => {
      b.tabIndex = i === 0 ? 0 : -1;
    });
    bar.addEventListener('focusin', (ev) => {
      const list = getItems();
      if (list.includes(ev.target)) {
        list.forEach((b) => {
          b.tabIndex = b === ev.target ? 0 : -1;
        });
      }
    });
    bar.addEventListener('keydown', (ev) => {
      const list = getItems();
      const idx = list.indexOf(shadow.activeElement);
      if (idx === -1) return;
      const rtl = getComputedStyle(bar).direction === 'rtl';
      let next = -1;
      if (ev.key === 'ArrowRight') next = (idx + (rtl ? -1 : 1) + list.length) % list.length;
      else if (ev.key === 'ArrowLeft') next = (idx + (rtl ? 1 : -1) + list.length) % list.length;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = list.length - 1;
      if (next !== -1) {
        ev.preventDefault();
        list[next].focus();
      }
    });
  }

  function mountUi() {
    if (hostEl && hostEl.isConnected) return;
    hostEl = document.createElement('div');
    hostEl.id = HOST_ID;
    hostEl.setAttribute('data-omniblock-ui', '1');
    hostEl.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
    shadow = hostEl.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      *, *::before, *::after { box-sizing: border-box; }
      [hidden] { display: none !important; }
      .ob-reticle {
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: none;
        border: 1.5px solid #3b82f6;
        background: rgba(59, 130, 246, 0.14);
        border-radius: 2px;
        will-change: transform, width, height;
      }
      .ob-reticle[data-state="locked"] {
        border-color: #e5484d;
        background: rgba(229, 72, 77, 0.16);
      }
      .ob-chip {
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: none;
        padding: 4px 8px;
        border-radius: 6px;
        background: #141415;
        color: #ededed;
        border: 1px solid rgba(237, 237, 237, 0.14);
        font: 400 11px/1.2 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        max-width: 260px;
        overflow: hidden;
        text-overflow: ellipsis;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
      }
      .ob-dock {
        position: fixed;
        left: 50%;
        bottom: 20px;
        transform: translateX(-50%);
        width: min(460px, calc(100vw - 24px));
        pointer-events: auto;
        background: #141415;
        color: #ededed;
        border: 1px solid rgba(237, 237, 237, 0.12);
        border-radius: 14px;
        padding: 12px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42);
      }
      .ob-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }
      .ob-head-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .ob-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #3b82f6;
        flex: 0 0 auto;
      }
      .ob-dot[data-state="locked"] {
        background: #e5484d;
      }
      .ob-title {
        font-size: 13px;
        line-height: 18px;
        font-weight: 500;
        color: #ededed;
      }
      .ob-meta {
        font-size: 12px;
        line-height: 16px;
        color: #a1a1a6;
        font-variant-numeric: tabular-nums;
        margin-left: auto;
        margin-right: 4px;
      }
      .ob-meta[data-tone="error"] {
        color: #e5484d;
      }
      .ob-meta[data-tone="active"] {
        color: #ededed;
      }
      .ob-icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-inline-size: 28px;
        min-block-size: 28px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: #a1a1a6;
        cursor: pointer;
      }
      .ob-field {
        margin-bottom: 10px;
      }
      .ob-input {
        width: 100%;
        height: 36px;
        padding: 0 10px;
        border-radius: 8px;
        border: 1px solid rgba(237, 237, 237, 0.12);
        background: #19191b;
        color: #ededed;
        font: 400 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        outline: none;
      }
      .ob-input:focus {
        border-color: #3b82f6;
      }
      .ob-input::placeholder {
        color: #85858b;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      }
      .ob-range-row {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 8px;
      }
      .ob-range-label {
        font-size: 12px;
        color: #a1a1a6;
        white-space: nowrap;
      }
      .ob-range {
        flex: 1;
        accent-color: #3b82f6;
        margin: 0;
      }
      .ob-range-val {
        font: 400 11px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #a1a1a6;
        font-variant-numeric: tabular-nums;
        min-width: 28px;
        text-align: right;
      }
      .ob-toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }
      .ob-group {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .ob-group-end {
        margin-left: auto;
      }
      .ob-sep {
        display: inline-block;
        inline-size: 1px;
        block-size: 18px;
        border-inline-start: 1px solid rgba(237, 237, 237, 0.14);
        margin: 0 2px;
      }
      .ob-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-inline-size: 28px;
        min-block-size: 32px;
        padding: 0 12px;
        border-radius: 8px;
        border: 1px solid rgba(237, 237, 237, 0.12);
        background: #232325;
        color: #ededed;
        font: 500 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        cursor: pointer;
        white-space: nowrap;
      }
      .ob-btn[aria-pressed="true"] {
        background: #3b82f6;
        border-color: #3b82f6;
        color: #ffffff;
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2);
      }
      .ob-btn-primary {
        background: #ededed;
        border-color: #ededed;
        color: #141415;
      }
      .ob-btn-quiet {
        background: transparent;
        border-color: transparent;
        color: #a1a1a6;
      }
      .ob-btn[aria-disabled="true"] {
        opacity: 0.42;
        cursor: not-allowed;
      }
      .ob-btn:focus-visible, .ob-icon-btn:focus-visible {
        outline: 2px solid #3b82f6;
        outline-offset: 2px;
      }
      .ob-sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
      @media (hover: hover) {
        .ob-icon-btn:hover { color: #ededed; background: #232325; }
        .ob-btn:not([aria-disabled="true"]):hover { background: #2c2c30; }
        .ob-btn-primary:not([aria-disabled="true"]):hover { background: #ffffff; }
        .ob-btn-quiet:not([aria-disabled="true"]):hover { background: #232325; color: #ededed; }
        .ob-btn[aria-pressed="true"]:not([aria-disabled="true"]):hover { background: #2563eb; }
      }
      @media (prefers-reduced-motion: no-preference) {
        .ob-btn, .ob-icon-btn, .ob-input {
          transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
        }
      }
      @media (pointer: coarse) {
        .ob-btn, .ob-icon-btn { min-inline-size: 36px; min-block-size: 36px; }
      }
      @media (forced-colors: active) {
        .ob-dock, .ob-chip, .ob-btn { border-color: ButtonText; }
        .ob-btn[aria-pressed="true"], .ob-btn-primary { background: Highlight; color: HighlightText; }
      }
    `;

    reticleEl = document.createElement('div');
    reticleEl.className = 'ob-reticle';
    reticleEl.hidden = true;

    tagChipEl = document.createElement('div');
    tagChipEl.className = 'ob-chip';
    tagChipEl.hidden = true;

    const dock = document.createElement('div');
    dock.className = 'ob-dock';
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', 'Pemblokir elemen OmniBlock');
    dock.innerHTML = `
      <div class="ob-head">
        <div class="ob-head-left">
          <span class="ob-dot" data-state="pick"></span>
          <span class="ob-title">Pemblokir elemen</span>
        </div>
        <span class="ob-meta" data-tone="muted">Arahkan ke elemen</span>
        <button type="button" class="ob-icon-btn" id="ob-close" aria-label="Tutup pemblokir elemen" title="Tutup (Esc)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="ob-field">
        <input type="text" class="ob-input" id="ob-selector" aria-label="Selektor CSS" placeholder="Klik elemen pada halaman untuk memilih" spellcheck="false" autocomplete="off" />
        <div class="ob-range-row" id="ob-range-wrap" hidden>
          <span class="ob-range-label">Cakupan</span>
          <input type="range" class="ob-range" id="ob-range" min="0" max="0" value="0" aria-label="Cakupan selektor" />
          <span class="ob-range-val" id="ob-range-val">1/1</span>
        </div>
      </div>
      <div class="ob-toolbar" id="ob-toolbar" role="toolbar" focusgroup="toolbar wrap" aria-label="Aksi pemblokir elemen">
        <div class="ob-group" role="group" aria-label="Rentang elemen">
          <button type="button" class="ob-btn" id="ob-expand" aria-disabled="true" title="Pilih elemen induk">Perluas</button>
          <button type="button" class="ob-btn" id="ob-shrink" aria-disabled="true" title="Kembali ke elemen anak">Persempit</button>
        </div>
        <span class="ob-sep" role="separator" aria-orientation="vertical"></span>
        <div class="ob-group ob-group-end" role="group" aria-label="Tindakan">
          <button type="button" class="ob-btn" id="ob-preview" aria-pressed="false" aria-disabled="true">Pratinjau</button>
          <button type="button" class="ob-btn ob-btn-quiet" id="ob-cancel">Batal</button>
          <button type="button" class="ob-btn ob-btn-primary" id="ob-block" aria-disabled="true">Blokir</button>
        </div>
      </div>
    `;

    liveStatusEl = document.createElement('p');
    liveStatusEl.className = 'ob-sr-only';
    liveStatusEl.setAttribute('role', 'status');
    liveStatusEl.setAttribute('aria-live', 'polite');

    shadow.append(style, reticleEl, tagChipEl, dock, liveStatusEl);
    (document.documentElement || document.body).appendChild(hostEl);

    statusDotEl = shadow.querySelector('.ob-dot');
    matchMetaEl = shadow.querySelector('.ob-meta');
    selectorInputEl = shadow.getElementById('ob-selector');
    rangeWrapEl = shadow.getElementById('ob-range-wrap');
    rangeInputEl = shadow.getElementById('ob-range');
    rangeValEl = shadow.getElementById('ob-range-val');
    expandBtnEl = shadow.getElementById('ob-expand');
    shrinkBtnEl = shadow.getElementById('ob-shrink');
    previewBtnEl = shadow.getElementById('ob-preview');
    blockBtnEl = shadow.getElementById('ob-block');
    cancelBtnEl = shadow.getElementById('ob-cancel');
    closeBtnEl = shadow.getElementById('ob-close');
    toolbarEl = shadow.getElementById('ob-toolbar');

    selectorInputEl.addEventListener('input', () => {
      if (selectorInputEl.value.trim() && statusDotEl) {
        statusDotEl.dataset.state = 'locked';
      }
      syncMatchMeta();
    });
    rangeInputEl.addEventListener('input', () => {
      const idx = parseInt(rangeInputEl.value, 10) || 0;
      if (candidates[idx]) {
        selectorInputEl.value = candidates[idx];
        rangeValEl.textContent = `${idx + 1}/${candidates.length}`;
        syncMatchMeta();
      }
    });
    expandBtnEl.addEventListener('click', handleExpand);
    shrinkBtnEl.addEventListener('click', handleShrink);
    previewBtnEl.addEventListener('click', handleTogglePreview);
    blockBtnEl.addEventListener('click', () => {
      void handleConfirmBlock();
    });
    cancelBtnEl.addEventListener('click', () => {
      if (lockedEl && !previewOn) {
        unlockElement();
      } else {
        stopPicker();
      }
    });
    closeBtnEl.addEventListener('click', stopPicker);

    installRovingTabindexFallback(toolbarEl);
  }

  function isEventInsideHost(ev) {
    if (!hostEl || !ev) return false;
    if (typeof ev.composedPath === 'function') {
      const path = ev.composedPath();
      if (path.includes(hostEl)) return true;
    }
    return isOwnNode(ev.target);
  }

  function pickAtPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!(el instanceof Element) || IGNORED_TAGS.has(el.tagName) || isOwnNode(el)) return null;
    return el;
  }

  function onPointerMove(ev) {
    if (!active || lockedEl) return;
    if (isEventInsideHost(ev)) {
      updateReticle(null, false);
      return;
    }
    lastPointer.x = ev.clientX;
    lastPointer.y = ev.clientY;
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      if (!active || lockedEl) return;
      const el = pickAtPoint(lastPointer.x, lastPointer.y);
      hoveredEl = el;
      updateReticle(el, false);
    });
  }

  function onPointerBlock(ev) {
    if (!active) return;
    if (isEventInsideHost(ev)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }

  function onClick(ev) {
    if (!active) return;
    if (isEventInsideHost(ev)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const target = pickAtPoint(ev.clientX, ev.clientY) || (ev.target instanceof Element ? ev.target : null);
    if (target && !IGNORED_TAGS.has(target.tagName) && !isOwnNode(target)) {
      previewOn = false;
      clearPreviewStyle();
      if (previewBtnEl) previewBtnEl.setAttribute('aria-pressed', 'false');
      lockElement(target, true);
    }
  }

  function onKeyDown(ev) {
    if (!active) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      stopPicker();
      return;
    }
    const inInput = shadow && shadow.activeElement === selectorInputEl;
    if (inInput) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        void handleConfirmBlock();
      }
      return;
    }
    if (lockedEl && ev.key === 'ArrowUp') {
      ev.preventDefault();
      handleExpand();
    } else if (lockedEl && ev.key === 'ArrowDown') {
      ev.preventDefault();
      handleShrink();
    }
  }

  function onViewportChange() {
    if (!active) return;
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      if (lockedEl) updateReticle(lockedEl, true);
      else if (hoveredEl) updateReticle(hoveredEl, false);
    });
  }

  function startPicker(useContextTarget = false) {
    if (active) {
      if (useContextTarget && lastContextTarget && lastContextTarget.isConnected) {
        lockElement(lastContextTarget, true);
      }
      return;
    }
    active = true;
    mountUi();
    unlockElement();
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerdown', onPointerBlock, true);
    document.addEventListener('mousedown', onPointerBlock, true);
    document.addEventListener('mouseup', onPointerBlock, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange, true);

    if (useContextTarget && lastContextTarget && lastContextTarget.isConnected) {
      lockElement(lastContextTarget, true);
    } else {
      announce('Mode pemblokir elemen aktif. Klik elemen yang ingin disembunyikan.');
    }
  }

  function stopPicker() {
    if (!active) return;
    active = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lockedEl = null;
    hoveredEl = null;
    childHistory = [];
    candidates = [];
    previewOn = false;
    clearPreviewStyle();
    document.removeEventListener('pointermove', onPointerMove, true);
    document.removeEventListener('pointerdown', onPointerBlock, true);
    document.removeEventListener('mousedown', onPointerBlock, true);
    document.removeEventListener('mouseup', onPointerBlock, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('scroll', onViewportChange, true);
    window.removeEventListener('resize', onViewportChange, true);
    if (hostEl && hostEl.isConnected) {
      hostEl.remove();
    }
    hostEl = null;
    shadow = null;
  }

  extApi.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'startElementPicker') {
      startPicker(Boolean(message.useContextTarget));
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === 'stopElementPicker') {
      stopPicker();
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
})();
