const NATIVE_HOST = 'app.omniblock.native';

const EXT_RULE_ID_START = 25000;
const TRACKING_RULE_ID = 25000;
const WHITELIST_RULE_START = 26000;
const WHITELIST_RULE_MAX = 900;
const GLOBAL_PAUSE_RULE_ID = 27000;
const RESUME_ALARM = 'omniblock-resume-pause';
const MAX_TAB_LOGS = 60;

const MENU_BLOCK_ELEMENT = 'omniblock-block-element';
const MENU_ZAP_ELEMENT = 'omniblock-zap-element';
const MENU_TOGGLE_SITE = 'omniblock-toggle-site';
const MENU_COPY_CLEAN_URL = 'omniblock-copy-clean-url';

const DEFAULT_FEATURES = {
  blockPopups: true,
  antiAdblockBypass: true,
  blockCookieBanners: true,
  stripTrackingParams: true,
  ytAdblock: true,
  ytHideShorts: false,
  ytHideEndCards: false,
  showBadge: true,
  enableRightClick: true,
};

const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'si',
  '_ga',
  '_gl',
  'yclid',
  'ref_src',
  'ref_url',
  'spm',
  'ttclid',
  'twclid',
];

const AUTH_EXCLUDED_DOMAINS = [
  'accounts.google.com',
  'accounts.youtube.com',
  'myaccount.google.com',
  'ogs.google.com',
  'consent.google.com',
  'consent.youtube.com',
  'oauth2.googleapis.com',
  'oauthaccountmanager.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'google.com',
  'www.google.com',
  'google.co.id',
  'www.google.co.id',
  'login.live.com',
  'login.microsoftonline.com',
  'appleid.apple.com',
  'idmsa.apple.com',
  'accounts.firefox.com',
  'challenges.cloudflare.com',
  'claude.ai',
  'claude.com',
  'claude.site',
  'claudeusercontent.com',
  'anthropic.com',
];

const TRACKER_HOST_RE =
  /(?:analytics|telemetry|metrics|pixel|googletagmanager|googletagservices|scorecardresearch|quantserve|hotjar|mixpanel|amplitude|segment\.|clarity\.ms|bat\.bing|connect\.facebook|mc\.yandex|omtrdc|demdex|bluekai|krxd|crwdcntrl|adjust\.|appsflyer|branch\.io|newrelic|nr-data|chartbeat|cloudflareinsights)/i;

const TAB_STATS_STORAGE_KEY = 'tabStatsMap';
const MAX_SEEN_REQUEST_IDS = 500;

let tabStats = new Map();
let tabStatsHydrated = false;
let tabStatsHydratePromise = null;
let tabStatsPersistTimer = null;
let dailyUpdateChain = Promise.resolve();
const seenRequestIds = new Set();
const seenRequestQueue = [];
const ruleActionCache = new Map();
let baselineCacheLoaded = false;
let baselineRuleCount = 0;
let dynamicCacheLoaded = false;
let lastSyncError = '';

function getSessionStore() {
  return chrome.storage?.session || null;
}

async function ensureTabStatsHydrated() {
  if (tabStatsHydrated) return;
  if (tabStatsHydratePromise) {
    await tabStatsHydratePromise;
    return;
  }
  tabStatsHydratePromise = (async () => {
    try {
      const store = getSessionStore();
      if (store) {
        const data = await store.get([TAB_STATS_STORAGE_KEY]);
        const raw = data?.[TAB_STATS_STORAGE_KEY];
        if (raw && typeof raw === 'object') {
          const next = new Map();
          for (const [k, v] of Object.entries(raw)) {
            const id = Number(k);
            if (Number.isFinite(id) && v && typeof v === 'object') {
              next.set(id, {
                count: typeof v.count === 'number' ? v.count : 0,
                host: typeof v.host === 'string' ? v.host : '',
                logs: Array.isArray(v.logs) ? v.logs.slice(0, MAX_TAB_LOGS) : [],
              });
            }
          }
          // Gabungkan dengan entri in-memory yang mungkin masuk saat hidrasi berjalan
          for (const [id, mem] of tabStats.entries()) {
            const prev = next.get(id);
            if (!prev || mem.count >= prev.count) next.set(id, mem);
          }
          tabStats = next;
        }
      }
    } catch {
      // Abaikan jika storage.session tidak tersedia
    } finally {
      tabStatsHydrated = true;
    }
  })();
  await tabStatsHydratePromise;
}

function schedulePersistTabStats() {
  const store = getSessionStore();
  if (!store || tabStatsPersistTimer) return;
  tabStatsPersistTimer = setTimeout(() => {
    tabStatsPersistTimer = null;
    try {
      const obj = {};
      for (const [id, entry] of tabStats.entries()) {
        obj[String(id)] = {
          count: entry.count,
          host: entry.host,
          logs: entry.logs.slice(0, MAX_TAB_LOGS),
        };
      }
      const p = store.set({ [TAB_STATS_STORAGE_KEY]: obj });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Abaikan
    }
  }, 250);
}

function rememberRequestId(reqId) {
  if (!reqId) return false;
  const key = String(reqId);
  if (seenRequestIds.has(key)) return true;
  seenRequestIds.add(key);
  seenRequestQueue.push(key);
  if (seenRequestQueue.length > MAX_SEEN_REQUEST_IDS) {
    const oldest = seenRequestQueue.shift();
    if (oldest) seenRequestIds.delete(oldest);
  }
  return false;
}

async function loadBaselineRuleActions() {
  if (baselineCacheLoaded) return;
  baselineCacheLoaded = true;
  try {
    const url = chrome.runtime.getURL('rules/baseline.json');
    const resp = await fetch(url);
    if (!resp.ok) return;
    const list = await resp.json();
    if (!Array.isArray(list)) return;
    baselineRuleCount = list.length;
    for (const r of list) {
      if (typeof r?.id === 'number' && r?.action?.type) {
        ruleActionCache.set(`omniblock_baseline:${r.id}`, r.action.type);
      }
    }
  } catch {
    // Firefox / lingkungan tanpa baseline.json
  }
}

async function refreshDynamicRuleActionCache() {
  try {
    const dynamic = await chrome.declarativeNetRequest.getDynamicRules();
    for (const k of Array.from(ruleActionCache.keys())) {
      if (k.startsWith('_dynamic:')) ruleActionCache.delete(k);
    }
    for (const r of dynamic) {
      if (typeof r?.id === 'number' && r?.action?.type) {
        ruleActionCache.set(`_dynamic:${r.id}`, r.action.type);
      }
    }
    dynamicCacheLoaded = true;
  } catch {
    // Abaikan
  }
}

async function ensureRuleActionCache() {
  await Promise.all([
    baselineCacheLoaded ? Promise.resolve() : loadBaselineRuleActions(),
    dynamicCacheLoaded ? Promise.resolve() : refreshDynamicRuleActionCache(),
  ]);
}

function configureNativeBadgeOption(showBadge) {
  try {
    if (!chrome.declarativeNetRequest?.setExtensionActionOptions) return;
    const hasDebugFeedback = Boolean(chrome.declarativeNetRequest.onRuleMatchedDebug);
    const p = chrome.declarativeNetRequest.setExtensionActionOptions({
      displayActionCountAsBadgeText: !hasDebugFeedback && Boolean(showBadge),
    });
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // Abaikan jika browser tidak mendukung opsi ini
  }
}

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeHost(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('://')) {
    try {
      s = new URL(s).hostname.toLowerCase();
    } catch {
      return '';
    }
  }
  s = s.replace(/^www\./, '').replace(/\/.*$/, '').trim();
  if (!s || !/^[a-z0-9.-]+$/.test(s) || !s.includes('.')) return '';
  return s;
}

function hostMatchesList(host, list) {
  const norm = normalizeHost(host);
  if (!norm || !Array.isArray(list)) return false;
  return list.some((entry) => {
    const d = normalizeHost(entry);
    return Boolean(d && (norm === d || norm.endsWith(`.${d}`)));
  });
}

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

function cleanUrlString(rawUrl) {
  try {
    const u = new URL(rawUrl);
    let changed = false;
    for (const p of TRACKING_PARAMS) {
      if (u.searchParams.has(p)) {
        u.searchParams.delete(p);
        changed = true;
      }
    }
    return changed ? u.toString() : rawUrl;
  } catch {
    return rawUrl;
  }
}

function getOrCreateTabStat(tabId) {
  let entry = tabStats.get(tabId);
  if (!entry) {
    entry = { count: 0, host: '', logs: [] };
    tabStats.set(tabId, entry);
  }
  return entry;
}

async function getExtState() {
  const data = await chrome.storage.local.get([
    'enabled',
    'syncRules',
    'desktopConnected',
    'incognitoBypass',
    'exceptionDomains',
    'sitePausedHosts',
    'globalPausedUntil',
    'extFeatures',
    'dailyBlocked',
    'userBlockedElements',
  ]);
  const features = { ...DEFAULT_FEATURES, ...(data.extFeatures && typeof data.extFeatures === 'object' ? data.extFeatures : {}) };
  const sitePausedHosts = Array.isArray(data.sitePausedHosts) ? data.sitePausedHosts : [];
  let globalPausedUntil = typeof data.globalPausedUntil === 'number' ? data.globalPausedUntil : 0;
  if (globalPausedUntil > 0 && globalPausedUntil <= Date.now()) {
    globalPausedUntil = 0;
    await chrome.storage.local.set({ globalPausedUntil: 0 });
  }
  const today = todayKey();
  const dailyBlocked =
    data.dailyBlocked && data.dailyBlocked.date === today && typeof data.dailyBlocked.count === 'number'
      ? data.dailyBlocked
      : { date: today, count: 0 };
  return {
    enabled: data.enabled !== false,
    syncRules: data.syncRules !== false,
    desktopConnected: Boolean(data.desktopConnected),
    incognitoBypass: Boolean(data.incognitoBypass),
    exceptionDomains: Array.isArray(data.exceptionDomains) ? data.exceptionDomains : [],
    sitePausedHosts,
    globalPausedUntil,
    features,
    dailyBlocked,
    userBlockedElements:
      data.userBlockedElements && typeof data.userBlockedElements === 'object'
        ? data.userBlockedElements
        : {},
  };
}

function incrementDailyBlocked(delta) {
  if (!delta || delta <= 0) return dailyUpdateChain;
  dailyUpdateChain = dailyUpdateChain
    .then(async () => {
      const today = todayKey();
      const data = await chrome.storage.local.get(['dailyBlocked']);
      const current =
        data.dailyBlocked && data.dailyBlocked.date === today && typeof data.dailyBlocked.count === 'number'
          ? data.dailyBlocked.count
          : 0;
      await chrome.storage.local.set({ dailyBlocked: { date: today, count: current + delta } });
    })
    .catch(() => {});
  return dailyUpdateChain;
}

async function updateBadgeForTab(tabId, explicitUrl) {
  if (typeof tabId !== 'number' || tabId < 0 || !chrome.action?.setBadgeText) return;
  try {
    await ensureTabStatsHydrated();
    const state = await getExtState();
    configureNativeBadgeOption(state.features.showBadge);
    let host = tabStats.get(tabId)?.host || '';
    if (explicitUrl) host = getHttpHost(explicitUrl);
    if (!host) {
      try {
        const tab = await chrome.tabs.get(tabId);
        host = getHttpHost(tab?.url || '');
      } catch {
        return;
      }
    }
    const isGlobalPaused = !state.enabled || state.globalPausedUntil > Date.now();
    const isSitePaused =
      host && (hostMatchesList(host, state.sitePausedHosts) || hostMatchesList(host, state.exceptionDomains));

    if (isGlobalPaused || isSitePaused) {
      await chrome.action.setBadgeText({ tabId, text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#737373' });
      return;
    }
    if (!state.features.showBadge) {
      await chrome.action.setBadgeText({ tabId, text: '' });
      return;
    }
    const count = tabStats.get(tabId)?.count || 0;
    const text = count <= 0 ? '' : count > 999 ? '999+' : String(count);
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#5B3FD9' });
    if (chrome.action.setBadgeTextColor) {
      await chrome.action.setBadgeTextColor({ tabId, color: '#FFFFFF' });
    }
  } catch {
    // Abaikan jika tab sudah ditutup
  }
}

async function refreshAllTabBadges() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        void updateBadgeForTab(tab.id, tab.url);
      }
    }
  } catch {
    // Abaikan
  }
}

async function applyExtensionManagedDnrRules() {
  try {
    const state = await getExtState();
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.filter((r) => r.id >= EXT_RULE_ID_START).map((r) => r.id);
    const addRules = [];

    const isGlobalPaused = !state.enabled || state.globalPausedUntil > Date.now();
    if (isGlobalPaused) {
      addRules.push({
        id: GLOBAL_PAUSE_RULE_ID,
        priority: 200,
        action: { type: 'allowAllRequests' },
        condition: {
          urlFilter: '|http',
          resourceTypes: ['main_frame', 'sub_frame'],
        },
      });
    } else {
      if (state.features.stripTrackingParams) {
        addRules.push({
          id: TRACKING_RULE_ID,
          priority: 2,
          action: {
            type: 'redirect',
            redirect: {
              transform: {
                queryTransform: { removeParams: TRACKING_PARAMS },
              },
            },
          },
          condition: {
            urlFilter: '|http',
            resourceTypes: ['main_frame'],
            excludedRequestDomains: AUTH_EXCLUDED_DOMAINS,
          },
        });
      }

      const uniquePaused = Array.from(new Set(state.sitePausedHosts.map(normalizeHost).filter(Boolean))).slice(
        0,
        WHITELIST_RULE_MAX,
      );
      uniquePaused.forEach((domain, idx) => {
        addRules.push({
          id: WHITELIST_RULE_START + idx,
          priority: 100,
          action: { type: 'allowAllRequests' },
          condition: {
            requestDomains: [domain],
            resourceTypes: ['main_frame', 'sub_frame'],
          },
        });
      });
    }

    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
    await refreshDynamicRuleActionCache();
    configureNativeBadgeOption(!isGlobalPaused && state.features.showBadge);

    if (chrome.declarativeNetRequest.updateEnabledRulesets) {
      const baselineOn = !isGlobalPaused;
      await chrome.declarativeNetRequest.updateEnabledRulesets(
        baselineOn ? { enableRulesetIds: ['omniblock_baseline'] } : { disableRulesetIds: ['omniblock_baseline'] },
      );
    }
  } catch {
    // Abaikan kegagalan sementara API DNR
  }
}

async function syncWithDesktop(extraPayload = {}) {
  try {
    const response = await chrome.runtime.sendNativeMessage(NATIVE_HOST, {
      action: 'sync',
      browser: 'chromium',
      ...extraPayload,
    });
    if (!response) return false;

    const enabled = response.enabled !== false && response.syncRules !== false;
    await chrome.storage.local.set({
      enabled,
      syncRules: Boolean(response.syncRules),
      incognitoBypass: Boolean(response.incognitoBypass),
      exceptionDomains: Array.isArray(response.exceptionDomains) ? response.exceptionDomains : [],
      generichideDomains: Array.isArray(response.generichideDomains) ? response.generichideDomains : [],
      cosmeticSelectors: Array.isArray(response.cosmeticSelectors) ? response.cosmeticSelectors : [],
      domainCosmeticMap:
        response.domainCosmeticMap && typeof response.domainCosmeticMap === 'object'
          ? response.domainCosmeticMap
          : {},
      domainCosmeticExceptions:
        response.domainCosmeticExceptions && typeof response.domainCosmeticExceptions === 'object'
          ? response.domainCosmeticExceptions
          : {},
      desktopConnected: true,
    });

    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.filter((r) => r.id < EXT_RULE_ID_START).map((r) => r.id);
    const addRules =
      enabled && Array.isArray(response.dnrRules)
        ? response.dnrRules.filter((r) => typeof r.id === 'number' && r.id < EXT_RULE_ID_START).slice(0, 20000)
        : [];

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules,
    });
    await applyExtensionManagedDnrRules();
    await refreshAllTabBadges();
    lastSyncError = '';
    return true;
  } catch (err) {
    lastSyncError = err instanceof Error ? err.message : String(err || 'unknown');
    await chrome.storage.local.set({ desktopConnected: false });
    await applyExtensionManagedDnrRules();
    return false;
  }
}

function registerContextMenus() {
  try {
    chrome.contextMenus.removeAll(() => {
      void chrome.runtime.lastError;
      const items = [
        { id: MENU_BLOCK_ELEMENT, title: 'Blokir elemen ini dengan OmniBlock', contexts: ['all'] },
        { id: MENU_ZAP_ELEMENT, title: 'Hapus sementara (Zapper)', contexts: ['all'] },
        { id: MENU_TOGGLE_SITE, title: 'Jeda / aktifkan di situs ini', contexts: ['page'] },
        { id: MENU_COPY_CLEAN_URL, title: 'Salin URL bersih (tanpa pelacak)', contexts: ['link', 'page'] },
      ];
      for (const item of items) {
        chrome.contextMenus.create(item, () => {
          void chrome.runtime.lastError;
        });
      }
    });
  } catch {
    // Abaikan jika API contextMenus belum tersedia
  }
}

async function getUserBlockedMap() {
  const data = await chrome.storage.local.get(['userBlockedElements']);
  return data.userBlockedElements && typeof data.userBlockedElements === 'object'
    ? { ...data.userBlockedElements }
    : {};
}

async function toggleSitePauseHost(rawHost) {
  const host = normalizeHost(rawHost);
  if (!host) return { ok: false, paused: false, sitePausedHosts: [] };
  const state = await getExtState();
  const list = state.sitePausedHosts.map(normalizeHost).filter(Boolean);
  const exists = list.includes(host);
  const next = exists ? list.filter((d) => d !== host) : [...list, host];
  await chrome.storage.local.set({ sitePausedHosts: next });
  await applyExtensionManagedDnrRules();
  await refreshAllTabBadges();
  return { ok: true, paused: !exists, sitePausedHosts: next };
}

async function setGlobalPauseMinutes(minutes) {
  const mins = Number(minutes) || 0;
  if (mins <= 0) {
    await chrome.storage.local.set({ globalPausedUntil: 0 });
    try {
      await chrome.alarms.clear(RESUME_ALARM);
    } catch {}
  } else {
    const until = Date.now() + mins * 60 * 1000;
    await chrome.storage.local.set({ globalPausedUntil: until });
    try {
      await chrome.alarms.create(RESUME_ALARM, { when: until });
    } catch {}
  }
  await applyExtensionManagedDnrRules();
  await refreshAllTabBadges();
  const state = await getExtState();
  return { ok: true, globalPausedUntil: state.globalPausedUntil };
}

const recentEventTimestamps = new Map();
const DEDUP_WINDOW_MS = 2000;

function isDuplicateRecentEvent(tabId, category, detail) {
  if (category === 'network' || category === 'tracker') return false;
  const key = `${tabId}|${category}|${detail}`;
  const now = Date.now();
  const prev = recentEventTimestamps.get(key);
  if (typeof prev === 'number' && now - prev < DEDUP_WINDOW_MS) {
    return true;
  }
  recentEventTimestamps.set(key, now);
  if (recentEventTimestamps.size > 400) {
    for (const [k, ts] of recentEventTimestamps.entries()) {
      if (now - ts >= DEDUP_WINDOW_MS) recentEventTimestamps.delete(k);
    }
  }
  return false;
}

async function recordTabBlockedEvents(tabId, host, events) {
  if (typeof tabId !== 'number' || tabId < 0 || !Array.isArray(events) || events.length === 0) return;
  await ensureTabStatsHydrated();
  const entry = getOrCreateTabStat(tabId);
  if (host) entry.host = host;
  const nowStr = new Date().toLocaleTimeString('id-ID', { hour12: false });
  let added = 0;
  for (const ev of events) {
    const category = String(ev?.category || 'ads').slice(0, 24);
    const detail = String(ev?.detail || '').trim().slice(0, 140);
    if (!detail) continue;
    if (isDuplicateRecentEvent(tabId, category, detail)) continue;
    entry.count += 1;
    added += 1;
    entry.logs.unshift({ category, detail, time: nowStr });
  }
  if (entry.logs.length > MAX_TAB_LOGS) {
    entry.logs.length = MAX_TAB_LOGS;
  }
  if (added > 0) {
    schedulePersistTabStats();
    void incrementDailyBlocked(added);
    void updateBadgeForTab(tabId);
  }
}

if (chrome.declarativeNetRequest?.onRuleMatchedDebug) {
  chrome.declarativeNetRequest.onRuleMatchedDebug.addListener(async (info) => {
    const ruleId = info?.rule?.ruleId;
    const rulesetId = info?.rule?.rulesetId || '_dynamic';
    if (typeof ruleId !== 'number') return;
    if (ruleId >= EXT_RULE_ID_START && ruleId !== TRACKING_RULE_ID) return;
    const tabId = info?.request?.tabId;
    if (typeof tabId !== 'number' || tabId < 0) return;
    if (rememberRequestId(info?.request?.requestId)) return;

    await ensureRuleActionCache();
    const actionType = ruleActionCache.get(`${rulesetId}:${ruleId}`);
    if (actionType === 'allow' || actionType === 'allowAllRequests' || actionType === 'modifyHeaders') {
      return;
    }

    const reqUrl = info?.request?.url || '';
    const reqHost = getHttpHost(reqUrl);
    const detail = reqHost || reqUrl.slice(0, 100);
    let category = 'network';
    if (ruleId === TRACKING_RULE_ID || (reqHost && TRACKER_HOST_RE.test(reqHost))) {
      category = 'tracker';
    }
    await recordTabBlockedEvents(tabId, '', [{ category, detail }]);
  });
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await ensureTabStatsHydrated();
  tabStats.delete(tabId);
  schedulePersistTabStats();
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading' && changeInfo.url) {
    await ensureTabStatsHydrated();
    tabStats.set(tabId, { count: 0, host: getHttpHost(changeInfo.url), logs: [] });
    schedulePersistTabStats();
    void updateBadgeForTab(tabId, changeInfo.url);
  } else if (changeInfo.status === 'complete' && tab?.url) {
    void updateBadgeForTab(tabId, tab.url);
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void updateBadgeForTab(tabId);
});

if (chrome.alarms?.onAlarm) {
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm?.name === RESUME_ALARM) {
      await setGlobalPauseMinutes(0);
    }
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  registerContextMenus();
  await Promise.all([loadBaselineRuleActions(), refreshDynamicRuleActionCache()]);
  await applyExtensionManagedDnrRules();
  void syncWithDesktop();
});

chrome.runtime.onStartup.addListener(async () => {
  registerContextMenus();
  await Promise.all([loadBaselineRuleActions(), refreshDynamicRuleActionCache()]);
  const state = await getExtState();
  if (state.globalPausedUntil > Date.now()) {
    try {
      await chrome.alarms.create(RESUME_ALARM, { when: state.globalPausedUntil });
    } catch {}
  }
  await applyExtensionManagedDnrRules();
  void syncWithDesktop();
});

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab?.id) return;
    try {
      if (info.menuItemId === MENU_BLOCK_ELEMENT) {
        await chrome.tabs.sendMessage(tab.id, { type: 'startElementPicker', useContextTarget: true });
      } else if (info.menuItemId === MENU_ZAP_ELEMENT) {
        await chrome.tabs.sendMessage(tab.id, { type: 'startElementZapper' });
      } else if (info.menuItemId === MENU_TOGGLE_SITE) {
        const host = getHttpHost(tab.url || '');
        if (host) {
          const res = await toggleSitePauseHost(host);
          await chrome.tabs.sendMessage(tab.id, {
            type: 'showToast',
            text: res.paused ? `OmniBlock dijeda di ${normalizeHost(host)}` : `OmniBlock aktif di ${normalizeHost(host)}`,
          });
        }
      } else if (info.menuItemId === MENU_COPY_CLEAN_URL) {
        const raw = info.linkUrl || info.pageUrl || tab.url || '';
        const cleaned = cleanUrlString(raw);
        await chrome.tabs.sendMessage(tab.id, { type: 'copyText', text: cleaned });
      }
    } catch {
      // Abaikan halaman terbatas (chrome://, Web Store, dll.)
    }
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    const type = message?.type;
    if (type === 'sync') {
      const ok = await syncWithDesktop();
      sendResponse({ ok });
      return;
    }
    if (type === 'reportBlocked') {
      const tabId = sender?.tab?.id;
      const host = getHttpHost(sender?.tab?.url || message.url || '');
      await recordTabBlockedEvents(tabId, host, message.events);
      sendResponse({ ok: true });
      return;
    }
    if (type === 'getTabLog') {
      await ensureTabStatsHydrated();
      const tabId = Number(message.tabId);
      const entry = tabStats.get(tabId);
      sendResponse({
        count: entry?.count || 0,
        logs: Array.isArray(entry?.logs) ? entry.logs : [],
      });
      return;
    }
    if (type === 'clearTabLog') {
      await ensureTabStatsHydrated();
      const tabId = Number(message.tabId);
      const entry = tabStats.get(tabId);
      if (entry) {
        entry.count = 0;
        entry.logs = [];
        schedulePersistTabStats();
      }
      await updateBadgeForTab(tabId);
      sendResponse({ ok: true });
      return;
    }
    if (type === 'toggleSitePause') {
      const res = await toggleSitePauseHost(message.host);
      sendResponse(res);
      return;
    }
    if (type === 'addWhitelistDomain') {
      const host = normalizeHost(message.host);
      if (!host) {
        sendResponse({ ok: false });
        return;
      }
      const state = await getExtState();
      const list = Array.from(new Set([...state.sitePausedHosts.map(normalizeHost).filter(Boolean), host]));
      await chrome.storage.local.set({ sitePausedHosts: list });
      await applyExtensionManagedDnrRules();
      await refreshAllTabBadges();
      sendResponse({ ok: true, sitePausedHosts: list });
      return;
    }
    if (type === 'removeWhitelistDomain') {
      const host = normalizeHost(message.host);
      const state = await getExtState();
      const list = state.sitePausedHosts.map(normalizeHost).filter((d) => d && d !== host);
      await chrome.storage.local.set({ sitePausedHosts: list });
      await applyExtensionManagedDnrRules();
      await refreshAllTabBadges();
      sendResponse({ ok: true, sitePausedHosts: list });
      return;
    }
    if (type === 'setGlobalPause') {
      const res = await setGlobalPauseMinutes(message.minutes);
      sendResponse(res);
      return;
    }
    if (type === 'updateFeatures') {
      const state = await getExtState();
      const patch = message.patch && typeof message.patch === 'object' ? message.patch : {};
      const next = { ...state.features };
      for (const key of Object.keys(DEFAULT_FEATURES)) {
        if (typeof patch[key] === 'boolean') next[key] = patch[key];
      }
      await chrome.storage.local.set({ extFeatures: next });
      await applyExtensionManagedDnrRules();
      await refreshAllTabBadges();
      sendResponse({ ok: true, features: next });
      return;
    }
    if (type === 'getBlockedElements') {
      const host = String(message.host || '').toLowerCase().trim();
      const map = await getUserBlockedMap();
      sendResponse({ selectors: Array.isArray(map[host]) ? map[host] : [] });
      return;
    }
    if (type === 'addBlockedElement') {
      const host = String(message.host || '').toLowerCase().trim();
      const selector = String(message.selector || '').trim();
      if (!host || !selector) {
        sendResponse({ ok: false, selectors: [] });
        return;
      }
      const map = await getUserBlockedMap();
      const list = Array.isArray(map[host]) ? map[host].slice() : [];
      if (!list.includes(selector)) list.push(selector);
      map[host] = list;
      await chrome.storage.local.set({ userBlockedElements: map });
      sendResponse({ ok: true, selectors: list });
      return;
    }
    if (type === 'removeBlockedElement') {
      const host = String(message.host || '').toLowerCase().trim();
      const selector = String(message.selector || '').trim();
      const map = await getUserBlockedMap();
      const list = Array.isArray(map[host]) ? map[host].filter((s) => s !== selector) : [];
      if (list.length > 0) map[host] = list;
      else delete map[host];
      await chrome.storage.local.set({ userBlockedElements: map });
      sendResponse({ ok: true, selectors: list });
      return;
    }
    if (type === 'clearBlockedElements') {
      const host = String(message.host || '').toLowerCase().trim();
      const map = await getUserBlockedMap();
      delete map[host];
      await chrome.storage.local.set({ userBlockedElements: map });
      sendResponse({ ok: true, selectors: [] });
      return;
    }
    if (type === 'exportSettings') {
      const state = await getExtState();
      sendResponse({
        ok: true,
        payload: {
          version: '1.2.0',
          exportedAt: new Date().toISOString(),
          features: state.features,
          sitePausedHosts: state.sitePausedHosts,
          userBlockedElements: state.userBlockedElements,
        },
      });
      return;
    }
    if (type === 'importSettings') {
      try {
        const raw = typeof message.json === 'string' ? JSON.parse(message.json) : message.payload;
        if (!raw || typeof raw !== 'object') {
          sendResponse({ ok: false, error: 'Format JSON tidak valid' });
          return;
        }
        const state = await getExtState();
        const nextFeatures = { ...state.features };
        if (raw.features && typeof raw.features === 'object') {
          for (const key of Object.keys(DEFAULT_FEATURES)) {
            if (typeof raw.features[key] === 'boolean') nextFeatures[key] = raw.features[key];
          }
        }
        const nextWhitelist = Array.isArray(raw.sitePausedHosts)
          ? Array.from(new Set(raw.sitePausedHosts.map(normalizeHost).filter(Boolean)))
          : state.sitePausedHosts;
        const nextBlocked =
          raw.userBlockedElements && typeof raw.userBlockedElements === 'object'
            ? raw.userBlockedElements
            : state.userBlockedElements;
        await chrome.storage.local.set({
          extFeatures: nextFeatures,
          sitePausedHosts: nextWhitelist,
          userBlockedElements: nextBlocked,
        });
        await applyExtensionManagedDnrRules();
        await refreshAllTabBadges();
        sendResponse({ ok: true });
      } catch {
        sendResponse({ ok: false, error: 'Gagal membaca file JSON' });
      }
      return;
    }

    await ensureTabStatsHydrated();
    await ensureRuleActionCache();
    const [rules, state, enabledRulesets] = await Promise.all([
      chrome.declarativeNetRequest.getDynamicRules(),
      getExtState(),
      chrome.declarativeNetRequest.getEnabledRulesets
        ? chrome.declarativeNetRequest.getEnabledRulesets().catch(() => [])
        : Promise.resolve([]),
    ]);
    const dynamicRuleCount = rules.filter((r) => r.id < EXT_RULE_ID_START).length;
    const isGlobalPaused = state.enabled === false || state.globalPausedUntil > Date.now();
    const baselineActive =
      !isGlobalPaused &&
      Array.isArray(enabledRulesets) &&
      enabledRulesets.includes('omniblock_baseline');
    const staticRuleCount = baselineActive ? baselineRuleCount : 0;
    const activeRuleCount = dynamicRuleCount + staticRuleCount;
    const reqHost = String(message?.host || '');
    const tabId = typeof message?.tabId === 'number' ? message.tabId : -1;
    const tabEntry = tabStats.get(tabId);
    sendResponse({
      dynamicRuleCount,
      staticRuleCount,
      activeRuleCount,
      syncRules: state.syncRules && state.enabled,
      enabled: state.enabled,
      connected: state.desktopConnected,
      lastSyncError,
      globalPausedUntil: state.globalPausedUntil,
      sitePaused: Boolean(reqHost && hostMatchesList(reqHost, state.sitePausedHosts)),
      desktopWhitelisted: Boolean(reqHost && hostMatchesList(reqHost, state.exceptionDomains)),
      sitePausedHosts: state.sitePausedHosts,
      features: state.features,
      tabBlockedCount: tabEntry?.count || 0,
      todayBlockedCount: state.dailyBlocked.count || 0,
    });
  })();
  return true;
});

// Fallback pengaman lintas-tab: tutup tab popunder iklan eksplisit yang lolos dari sandboxed iframe
const POPUNDER_TAB_AD_RE =
  /(?:popads\.net|popcash\.net|popmyads\.com|popundertotal\.com|popunder\.net|propellerads\.com|propu\.sh|monetag\.com|adsterra\.(?:com|net)|highperformanceformat\.com|topcreativeformat\.com|effectivegatecpm\.com|highrevenuegate\.com|profitabledisplaynetwork\.com|profitablegatecpm\.com|profitablecpmrate\.com|revenuecpmgate\.com|hilltopads\.(?:net|com)|clickadu\.com|galaksion\.com|clickadilla\.com|exoclick\.com|exosrv\.com|exdynsrv\.com|pemsrv\.com|juicyads\.com|magsrv\.com|realsrv\.com|tsyndicate\.com|trafficjunky\.(?:net|com)|trafficstars\.com|trafficfactory\.biz|adspyglass\.com|plugrush\.com|eroadvertising\.com|adnium\.com|kadam\.net|adxadserv\.com|bidvertiser\.com|adxcore\.com|adxpansion\.com|adsrvmedia\.net|onclickalgo\.com|onclickperformance\.com|admaven\.com|adcash\.com|adskeeper\.(?:com|co\.uk)|al5sm\.com|otieu\.com|groleegni\.net|gizokraijaw\.net|libtl\.com|onmarshtompor\.com|tzegilo\.com|outoctillerytor\.com|alwingulla\.com|dolohen\.com|gleamingsprings\.com|thaudray\.com|paupsobor\.com|wpadmngr\.com|go\.xlirdr\.com|go\.xlivrdr\.com|go\.mnaspm\.com|creative\.mnaspm\.com|bngpt\.com|bngpromo\.com|loanbixby\.com|leotardbossage\.com|shrinkearn\.com|klik\.fun|goratu\.site|akseskaiko\.cam|kegz\.site|menujupenta\.site|injd\.site|orangarab\.fun|edmondgroovy\.com|goid\.space|terbangrusia\.site|bergurukecina\.fun)/i;
const recentOpenerTabs = new Map();

function pruneRecentOpenerTabs() {
  const cutoff = Date.now() - 8000;
  for (const [id, ts] of recentOpenerTabs.entries()) {
    if (ts < cutoff) recentOpenerTabs.delete(id);
  }
}

chrome.tabs.onCreated.addListener((tab) => {
  if (!tab || typeof tab.id !== 'number' || typeof tab.openerTabId !== 'number') return;
  pruneRecentOpenerTabs();
  recentOpenerTabs.set(tab.id, Date.now());
  const url = String(tab.pendingUrl || tab.url || '');
  if (url && POPUNDER_TAB_AD_RE.test(url)) {
    void maybeClosePopunderTab(tab.id, url, tab.openerTabId);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo?.url) return;
  pruneRecentOpenerTabs();
  if (!recentOpenerTabs.has(tabId)) return;
  if (POPUNDER_TAB_AD_RE.test(changeInfo.url)) {
    void maybeClosePopunderTab(tabId, changeInfo.url, tab?.openerTabId);
  }
});

async function maybeClosePopunderTab(tabId, url, openerTabId) {
  try {
    const state = await getExtState();
    const isGlobalPaused = state.enabled === false || state.globalPausedUntil > Date.now();
    if (isGlobalPaused || !state.features?.blockPopups) return;
    recentOpenerTabs.delete(tabId);
    await chrome.tabs.remove(tabId).catch(() => {});
    if (typeof openerTabId === 'number') {
      await recordTabBlockedEvents(openerTabId, '', [{ category: 'popup', detail: url.slice(0, 120) }]).catch(() => {});
    }
  } catch {}
}
