const extApi = typeof browser !== 'undefined' && browser.runtime ? browser : chrome;

let activeTabId = null;
let activeHost = '';
let globalPausedUntil = 0;
let countdownTimer = null;
let feedbackTimer = null;
let lastWhitelistKey = null;

const nf = new Intl.NumberFormat('id-ID');

function getHttpHost(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.toLowerCase();
  } catch {
    return '';
  }
}

function setNote(text) {
  const el = document.getElementById('feedback-note');
  if (!el || !text) return;
  el.textContent = text;
  if (feedbackTimer) window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    feedbackTimer = null;
    if (el.textContent === text) el.textContent = '';
  }, 4000);
}

function showReloadBanner() {
  const el = document.getElementById('reload-banner');
  if (el && activeTabId) el.hidden = false;
}

function formatRemaining(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updatePauseCountdown() {
  const cdEl = document.getElementById('pause-countdown');
  if (!cdEl) return;
  if (globalPausedUntil > Date.now()) {
    cdEl.hidden = false;
    cdEl.textContent = `Aktif kembali dalam ${formatRemaining(globalPausedUntil - Date.now())}`;
  } else {
    cdEl.hidden = true;
    cdEl.textContent = '';
    if (countdownTimer) {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
      void loadStatus();
    }
  }
}

function makeDeleteButton(ariaLabel, onClick) {
  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'icon-del';
  del.setAttribute('aria-label', ariaLabel);
  del.title = 'Hapus';
  del.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  del.addEventListener('click', onClick);
  return del;
}

function renderBlockedRules(selectors) {
  const listEl = document.getElementById('rules-list');
  const emptyEl = document.getElementById('rules-empty');
  const countEl = document.getElementById('site-count');
  const clearBtn = document.getElementById('clear-btn');
  if (!listEl || !emptyEl || !countEl || !clearBtn) return;

  listEl.textContent = '';
  const items = Array.isArray(selectors) ? selectors : [];
  countEl.textContent = String(items.length);
  emptyEl.hidden = items.length > 0;
  clearBtn.hidden = items.length === 0;

  for (const sel of items) {
    const li = document.createElement('li');
    li.className = 'rule-item';
    const code = document.createElement('span');
    code.className = 'rule-code';
    code.textContent = sel;
    code.title = sel;
    li.append(
      code,
      makeDeleteButton(`Hapus aturan ${sel}`, async () => {
        if (!activeHost) return;
        const resp = await extApi.runtime.sendMessage({
          type: 'removeBlockedElement',
          host: activeHost,
          selector: sel,
        });
        renderBlockedRules(resp?.selectors || []);
      }),
    );
    listEl.appendChild(li);
  }
}

function renderWhitelist(hosts, force = false) {
  const listEl = document.getElementById('wl-list');
  const emptyEl = document.getElementById('wl-empty');
  const countEl = document.getElementById('wl-count');
  if (!listEl || !emptyEl || !countEl) return;

  const items = Array.isArray(hosts) ? hosts : [];
  const nextKey = JSON.stringify(items);
  if (!force && lastWhitelistKey === nextKey) return;
  lastWhitelistKey = nextKey;

  listEl.textContent = '';
  countEl.textContent = String(items.length);
  emptyEl.hidden = items.length > 0;

  for (const dom of items) {
    const li = document.createElement('li');
    li.className = 'rule-item';
    const code = document.createElement('span');
    code.className = 'rule-code';
    code.textContent = dom;
    code.title = dom;
    li.append(
      code,
      makeDeleteButton(`Hapus ${dom} dari whitelist`, async () => {
        const resp = await extApi.runtime.sendMessage({ type: 'removeWhitelistDomain', host: dom });
        if (resp?.ok) {
          renderWhitelist(resp.sitePausedHosts || [], true);
          showReloadBanner();
          setNote('Domain dihapus dari whitelist');
          await loadStatus();
        }
      }),
    );
    listEl.appendChild(li);
  }
}

function renderTabLog(logs) {
  const listEl = document.getElementById('log-list');
  const emptyEl = document.getElementById('log-empty');
  const clearBtn = document.getElementById('clear-log-btn');
  if (!listEl || !emptyEl || !clearBtn) return;

  listEl.textContent = '';
  const items = Array.isArray(logs) ? logs : [];
  emptyEl.hidden = items.length > 0;
  clearBtn.hidden = items.length === 0;

  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'rule-item';
    const badge = document.createElement('span');
    badge.className = 'badge-cat';
    badge.dataset.cat = item.category || 'ads';
    badge.textContent = item.category || 'ads';
    const detail = document.createElement('span');
    detail.className = 'rule-code';
    detail.textContent = item.detail || '';
    detail.title = item.detail || '';
    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = item.time || '';
    li.append(badge, detail, time);
    listEl.appendChild(li);
  }
}

async function loadTabLog() {
  if (!activeTabId) {
    renderTabLog([]);
    return;
  }
  try {
    const resp = await extApi.runtime.sendMessage({ type: 'getTabLog', tabId: activeTabId });
    renderTabLog(resp?.logs || []);
  } catch {
    renderTabLog([]);
  }
}

async function loadStatus() {
  const countEl = document.getElementById('rules-count');
  const tabEl = document.getElementById('tab-blocked');
  const todayEl = document.getElementById('today-blocked');
  const hostEl = document.getElementById('host-status');
  const connDot = document.getElementById('conn-dot');
  const statusEl = document.getElementById('status-text');
  const heroEl = document.getElementById('hero-card');
  const globalLabel = document.getElementById('global-state-label');
  const pauseControls = document.getElementById('pause-controls');
  const resumeBtn = document.getElementById('resume-global-btn');

  try {
    const resp = await extApi.runtime.sendMessage({
      type: 'getStatus',
      host: activeHost,
      tabId: activeTabId,
    });
    if (!resp) return;

    const shownRuleCount =
      typeof resp.activeRuleCount === 'number'
        ? resp.activeRuleCount
        : resp.dynamicRuleCount || 0;
    if (countEl) countEl.textContent = nf.format(shownRuleCount);
    if (tabEl) tabEl.textContent = nf.format(resp.tabBlockedCount || 0);
    if (todayEl) todayEl.textContent = nf.format(resp.todayBlockedCount || 0);

    if (hostEl) hostEl.textContent = resp.connected ? 'Terhubung' : 'Mandiri';
    if (connDot) connDot.dataset.state = resp.connected ? 'active' : 'offline';

    globalPausedUntil = typeof resp.globalPausedUntil === 'number' ? resp.globalPausedUntil : 0;
    const isGlobalPaused = resp.enabled === false || globalPausedUntil > Date.now();
    const isSitePaused = Boolean(resp.sitePaused || resp.desktopWhitelisted);
    const anyPaused = isGlobalPaused || isSitePaused;

    if (heroEl) heroEl.dataset.paused = anyPaused ? 'true' : 'false';
    const powerBtn = document.getElementById('power-btn');
    if (powerBtn) powerBtn.setAttribute('aria-pressed', anyPaused ? 'false' : 'true');
    if (statusEl) {
      if (isGlobalPaused) statusEl.textContent = 'Perlindungan dijeda';
      else if (isSitePaused) statusEl.textContent = 'Dijeda di situs ini';
      else if (activeHost) statusEl.textContent = 'Aktif di situs ini';
      else statusEl.textContent = 'Perlindungan aktif';
    }
    if (globalLabel) globalLabel.textContent = isGlobalPaused ? 'Dijeda' : 'Aktif';
    if (pauseControls) pauseControls.hidden = isGlobalPaused;
    if (resumeBtn) resumeBtn.hidden = !isGlobalPaused;

    if (globalPausedUntil > Date.now() && !countdownTimer) {
      countdownTimer = window.setInterval(updatePauseCountdown, 1000);
    }
    updatePauseCountdown();

    if (resp.features && typeof resp.features === 'object') {
      document.querySelectorAll('input[data-feat]').forEach((input) => {
        const key = input.getAttribute('data-feat');
        if (key && key in resp.features) {
          input.checked = Boolean(resp.features[key]);
        }
      });
    }

    renderWhitelist(resp.sitePausedHosts || []);
  } catch {
    if (hostEl) hostEl.textContent = 'Mandiri';
  }
}

async function initActiveTab() {
  const pickBtn = document.getElementById('pick-btn');
  const zapBtn = document.getElementById('zap-btn');
  const powerBtn = document.getElementById('power-btn');
  const hostLabelEl = document.getElementById('site-host');

  try {
    const [tab] = await extApi.tabs.query({ active: true, currentWindow: true });
    activeTabId = tab?.id ?? null;
    activeHost = getHttpHost(tab?.url || '');
  } catch {
    activeTabId = null;
    activeHost = '';
  }

  const isWeb = Boolean(activeTabId && activeHost);
  if (pickBtn) pickBtn.disabled = !isWeb;
  if (zapBtn) zapBtn.disabled = !isWeb;
  if (powerBtn) powerBtn.disabled = !isWeb;
  if (hostLabelEl) hostLabelEl.textContent = isWeb ? activeHost.replace(/^www\./, '') : 'Halaman sistem browser';

  await Promise.all([
    loadStatus(),
    loadTabLog(),
    isWeb
      ? extApi.runtime
          .sendMessage({ type: 'getBlockedElements', host: activeHost })
          .then((r) => renderBlockedRules(r?.selectors || []))
          .catch(() => renderBlockedRules([]))
      : Promise.resolve(renderBlockedRules([])),
  ]);
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-tab');
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
    });
    document.querySelectorAll('[role="tabpanel"]').forEach((panel) => {
      panel.hidden = panel.id !== `panel-${target}`;
    });
    if (target === 'log') void loadTabLog();
  });
});

// Per-site power toggle
document.getElementById('power-btn')?.addEventListener('click', async () => {
  if (!activeHost) return;
  const resp = await extApi.runtime.sendMessage({ type: 'toggleSitePause', host: activeHost });
  if (resp?.ok) {
    showReloadBanner();
    setNote(resp.paused ? `Dijeda di ${activeHost.replace(/^www\./, '')}` : `Aktif kembali di ${activeHost.replace(/^www\./, '')}`);
    await loadStatus();
  }
});

// Reload tab button
document.getElementById('reload-btn')?.addEventListener('click', async () => {
  if (!activeTabId) return;
  await extApi.tabs.reload(activeTabId);
  window.close();
});

// Element picker
document.getElementById('pick-btn')?.addEventListener('click', async () => {
  if (!activeTabId) return;
  try {
    await extApi.tabs.sendMessage(activeTabId, { type: 'startElementPicker', useContextTarget: false });
    window.close();
  } catch {
    setNote('Muat ulang tab ini sebelum memilih elemen');
  }
});

// Element zapper
document.getElementById('zap-btn')?.addEventListener('click', async () => {
  if (!activeTabId) return;
  try {
    await extApi.tabs.sendMessage(activeTabId, { type: 'startElementZapper' });
    window.close();
  } catch {
    setNote('Muat ulang tab ini sebelum menjalankan Zapper');
  }
});

// Global pause buttons
document.querySelectorAll('button[data-pause]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const mins = Number(btn.getAttribute('data-pause')) || 15;
    await extApi.runtime.sendMessage({ type: 'setGlobalPause', minutes: mins });
    showReloadBanner();
    setNote(`OmniBlock dijeda selama ${mins} menit`);
    await loadStatus();
  });
});

document.getElementById('resume-global-btn')?.addEventListener('click', async () => {
  await extApi.runtime.sendMessage({ type: 'setGlobalPause', minutes: 0 });
  showReloadBanner();
  setNote('Perlindungan OmniBlock dilanjutkan');
  await loadStatus();
});

// Sync desktop
document.getElementById('sync-btn')?.addEventListener('click', async () => {
  const btn = document.getElementById('sync-btn');
  if (btn) btn.disabled = true;
  try {
    const res = await extApi.runtime.sendMessage({ type: 'sync' });
    setNote(res?.ok ? 'Aturan berhasil disinkronkan' : 'Desktop tidak aktif — berjalan dalam mode mandiri');
    await loadStatus();
  } finally {
    if (btn) btn.disabled = false;
  }
});

// Feature toggles
document.querySelectorAll('input[data-feat]').forEach((input) => {
  input.addEventListener('change', async () => {
    const key = input.getAttribute('data-feat');
    if (!key) return;
    await extApi.runtime.sendMessage({ type: 'updateFeatures', patch: { [key]: input.checked } });
    setNote('Pengaturan fitur disimpan');
  });
});

// Clear blocked selectors
document.getElementById('clear-btn')?.addEventListener('click', async () => {
  if (!activeHost) return;
  const resp = await extApi.runtime.sendMessage({ type: 'clearBlockedElements', host: activeHost });
  renderBlockedRules(resp?.selectors || []);
  setNote('Semua aturan elemen di situs ini dihapus');
});

// Add whitelist domain
document.getElementById('wl-form')?.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const input = document.getElementById('wl-input');
  const val = input?.value?.trim() || '';
  if (!val) return;
  const resp = await extApi.runtime.sendMessage({ type: 'addWhitelistDomain', host: val });
  if (resp?.ok) {
    if (input) input.value = '';
    renderWhitelist(resp.sitePausedHosts || []);
    showReloadBanner();
    setNote(`Domain ditambahkan ke whitelist`);
    await loadStatus();
  } else {
    setNote('Masukkan nama domain yang valid (mis. contoh.com)');
  }
});

// Export / Import settings
document.getElementById('export-btn')?.addEventListener('click', async () => {
  const resp = await extApi.runtime.sendMessage({ type: 'exportSettings' });
  if (!resp?.ok || !resp.payload) return;
  const blob = new Blob([JSON.stringify(resp.payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `omniblock-extension-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  setNote('Cadangan pengaturan berhasil diunduh');
});

const importFile = document.getElementById('import-file');
document.getElementById('import-btn')?.addEventListener('click', () => importFile?.click());
importFile?.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  if (!file) return;
  const text = await file.text();
  const resp = await extApi.runtime.sendMessage({ type: 'importSettings', json: text });
  importFile.value = '';
  if (resp?.ok) {
    showReloadBanner();
    setNote('Pengaturan berhasil diimpor');
    await initActiveTab();
  } else {
    setNote(resp?.error || 'Gagal mengimpor file JSON');
  }
});

// Clear tab log
document.getElementById('clear-log-btn')?.addEventListener('click', async () => {
  if (!activeTabId) return;
  await extApi.runtime.sendMessage({ type: 'clearTabLog', tabId: activeTabId });
  renderTabLog([]);
  await loadStatus();
});

void initActiveTab();
window.setInterval(() => {
  void loadStatus();
  const logPanel = document.getElementById('panel-log');
  if (logPanel && !logPanel.hidden) {
    void loadTabLog();
  }
}, 1500);
