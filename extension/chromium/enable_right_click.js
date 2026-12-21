/**
 * OmniBlock — Absolute Enable Right Click & Copy
 * Diadaptasi dari ekstensi Absolute Enable Right Click & Copy (MV3),
 * terintegrasi langsung di MAIN world agar otomatis aktif bersama adblock OmniBlock
 * tanpa melanggar CSP (tanpa inline <script>) dan tanpa mutation event usang.
 */
(function initOmniBlockEnableRightClick() {
  'use strict';

  const HOST = (window.location.hostname || '').toLowerCase();
  const EXCLUDED_RE =
    /(?:^|\.)(?:google\.(?:com|co\.[a-z]{2}|[a-z]{2})|youtube\.com|googleapis\.com|gstatic\.com|googleusercontent\.com|microsoft\.com|microsoftonline\.com|live\.com|apple\.com|icloud\.com|github\.com|openai\.com|chatgpt\.com|claude\.ai|claude\.com|claude\.site|claudeusercontent\.com|anthropic\.com|facebook\.com|instagram\.com|figma\.com|canva\.com|notion\.so|docs\.google\.com|cloudflare\.com|hcaptcha\.com|arkoselabs\.com|funcaptcha\.com|recaptcha\.net)$/i;
  if (!HOST || EXCLUDED_RE.test(HOST)) return;

  if (window.__omniBlockRightClickInitialized) return;
  window.__omniBlockRightClickInitialized = true;

  function isActive() {
    const root = document.documentElement;
    if (!root) return true;
    if (root.dataset.omniblockPaused === '1') return false;
    if (root.dataset.obEnableRightClick === '0') return false;
    return true;
  }

  function clearInlineHandlers(target) {
    if (!target) return;
    try {
      if (target.oncontextmenu) target.oncontextmenu = null;
      if (target.onselectstart) target.onselectstart = null;
      if (target.ondragstart) target.ondragstart = null;
      if (target.oncopy) target.oncopy = null;
      if (target.oncut) target.oncut = null;
      if (target.onpaste) target.onpaste = null;
      if (target.onmousedown) target.onmousedown = null;
    } catch {
      // Abaikan jika properti read-only
    }
  }

  function unlockUserSelectStyles() {
    if (!isActive()) return;
    try {
      if (document.body && document.body.style) {
        if (document.body.style.userSelect === 'none') document.body.style.userSelect = 'auto';
        if (document.body.style.webkitUserSelect === 'none') {
          document.body.style.webkitUserSelect = 'auto';
        }
      }
      const locked = document.querySelectorAll(
        '[style*="user-select: none"],[style*="user-select:none"],[oncontextmenu],[oncopy],[onselectstart],[ondragstart]',
      );
      for (let i = 0; i < locked.length; i += 1) {
        const el = locked[i];
        if (el.style && el.style.userSelect === 'none') el.style.userSelect = 'auto';
        if (el.style && el.style.webkitUserSelect === 'none') el.style.webkitUserSelect = 'auto';
        clearInlineHandlers(el);
      }
    } catch {
      // Abaikan error DOM sementara
    }
  }

  function applyUnlockPass() {
    if (!isActive()) return;
    clearInlineHandlers(document);
    clearInlineHandlers(document.body);
    unlockUserSelectStyles();
  }

  const CAPTURED_EVENTS = [
    'contextmenu',
    'copy',
    'cut',
    'paste',
    'select',
    'selectstart',
    'dragstart',
  ];

  // Abaikan event di dalam elemen input / editor teks kaya / UI OmniBlock
  function shouldPreserveSiteHandler(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(
      target.closest(
        'input, textarea, [contenteditable="true"], [contenteditable=""], .monaco-editor, .CodeMirror, .cm-editor, #omniblock-element-picker-host',
      ),
    );
  }

  for (let i = 0; i < CAPTURED_EVENTS.length; i += 1) {
    const evName = CAPTURED_EVENTS[i];
    window.addEventListener(
      evName,
      (ev) => {
        if (!isActive()) return;
        if (shouldPreserveSiteHandler(ev.target)) return;
        ev.stopPropagation();
        if (evName === 'contextmenu') {
          ev.stopImmediatePropagation();
        }
      },
      true,
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyUnlockPass, { once: true });
  } else {
    applyUnlockPass();
  }
  window.addEventListener('load', applyUnlockPass, { once: true });
  window.setTimeout(applyUnlockPass, 1500);
})();
