import { invoke } from '@tauri-apps/api/core';

export interface AppSettings {
  launchOnStartup: boolean;
  notificationsEnabled: boolean;
  silentMode: boolean;
  autoUpdate: boolean;
  language: 'id' | 'en';
  theme: 'light' | 'dark' | 'system';
  activeProfileId: string;
}

export interface Profile {
  id: string;
  name: string;
  scopeLabel: string;
  level: 'standard' | 'balanced' | 'strict' | string;
  isDefault: boolean;
  adBlock: boolean;
  antiTracker: boolean;
  malwareBlock: boolean;
  avatar?: string;
}

export interface AppInfo {
  version: string;
  osArch: string;
  dataDir: string;
  logDir: string;
  activeProfile: Profile;
}

export interface UpdateCheckResult {
  status: string;
  currentVersion: string;
  latestVersion: string | null;
  releaseUrl?: string | null;
  releaseNotes?: string | null;
  downloadUrl?: string | null;
  assetName?: string | null;
  sha256Url?: string | null;
  expectedSha256?: string | null;
  publishedAt?: string | null;
  message: string;
}

export interface UpdateInstallResult {
  assetName: string;
  filePath: string;
  sha256: string;
  launched: boolean;
  message: string;
}

export interface FilterListEntry {
  id: string;
  name: string;
  description: string;
  url: string;
  enabled: boolean;
  ruleCount: number;
  updatedAt: string | null;
  isCustom: boolean;
}

export interface RuleSyntaxError {
  line: number;
  text: string;
  reason: string;
}

export interface CustomRulesValidation {
  ruleCount: number;
  exceptionCount: number;
  commentCount: number;
  valid: boolean;
  errors: RuleSyntaxError[];
}

export interface UrlTestResult {
  matched: boolean;
  exception: string | null;
  filter: string | null;
  important: boolean;
}

export interface UpdateListSummary {
  updatedCount: number;
  unchangedCount: number;
  failedCount: number;
  totalActiveRules: number;
}

export interface ProtectionConfig {
  enabled: boolean;
  pausedUntil: string | null;
  level: 'standard' | 'balanced' | 'strict';
  adBlock: boolean;
  antiTracker: boolean;
  malwareBlock: boolean;
  antiFingerprint: boolean;
  httpsFilter: boolean;
  cosmeticFilter: boolean;
  dnsBlocker: boolean;
}

export interface ExceptionEntry {
  id: number;
  module: string;
  domain: string;
}

export interface DomainStat {
  domain: string;
  category: string;
  count: number;
}

export interface DailyStat {
  dayLabel: string;
  blockedCount: number;
}

export interface MetricSeriesPoint {
  label: string;
  value: number;
}

export interface HourlyActivitySlot {
  slotLabel: string;
  blockedCount: number;
  allowedCount: number;
  bytesSaved: number;
  pct: number;
}

export interface RatioBreakdown {
  adsPct: number;
  trackersPct: number;
  malwarePct: number;
  allowedPct: number;
  totalBlockedPct: number;
  blockedCount?: number;
  allowedCount?: number;
  totalCount?: number;
}

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  kind: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardStats {
  adsBlocked: number;
  trackersBlocked: number;
  bytesSaved: number;
  protectedApps: number;
  adsDeltaPct: number;
  trackersDeltaPct: number;
  bytesDeltaPct: number;
  adsSeries: MetricSeriesPoint[];
  trackersSeries: MetricSeriesPoint[];
  bytesSeries: MetricSeriesPoint[];
  appsSeries: MetricSeriesPoint[];
  weekly: DailyStat[];
  topDomains: DomainStat[];
  ratio: RatioBreakdown;
  sessionNumber: number;
  sessionStartedAt: string;
  sessionElapsedSeconds: number;
  hourlyActivity: number[];
  hourlySlots: HourlyActivitySlot[];
}

export interface ServiceStatus {
  installed: boolean;
  running: boolean;
  pipeAvailable: boolean;
}

export interface CaStatus {
  installed: boolean;
  proxyPort: number | null;
  dnsPort: number | null;
  serviceStatus: ServiceStatus;
}

export interface AppEntry {
  id: string;
  name: string;
  category: string;
  exePath: string;
  exeName: string;
  status: 'protected' | 'needs_permission' | 'partial' | 'disabled' | string;
  enabled: boolean;
  blockedCount: number;
  pinnedFallback: boolean;
  detectedNew: boolean;
  iconDataUrl?: string | null;
}

export interface ScanResult {
  newlyDetected: number;
  totalApps: number;
  apps: AppEntry[];
}

export interface SystemModeConfig {
  enabled: boolean;
  scopeDesktop: boolean;
  scopeGames: boolean;
  scopeBrowsers: boolean;
  scopeSystem: boolean;
  driverAvailable: boolean;
  activeBackend: string;
}

export interface BrowserEntry {
  id: string;
  name: string;
  family: string;
  exePath: string;
  extensionInstalled: boolean;
  extensionVersion: string | null;
  nativeHostRegistered: boolean;
  iconDataUrl?: string | null;
}

export interface BrowserSettings {
  syncRules: boolean;
  incognitoBypass: boolean;
}

export interface ExtensionInstallResult {
  browser: BrowserEntry;
  extensionDir: string;
  nativeManifestPath: string;
  storeNotice: string;
}

export interface MonthlyStat {
  monthLabel: string;
  blockedCount: number;
}

export interface AppStat {
  name: string;
  blockedCount: number;
}

export interface YearlyStats {
  year: number;
  adsBlocked: number;
  trackersBlocked: number;
  bytesSaved: number;
  malwareBlocked: number;
  adsDeltaPct: number;
  trackersDeltaPct: number;
  bytesDeltaPct: number;
  malwareDeltaPct: number;
  monthly: MonthlyStat[];
  ratio: RatioBreakdown;
  topApps: AppStat[];
  topDomains: DomainStat[];
}

export interface ParentalConfigView {
  enabled: boolean;
  blockFacebook: boolean;
  blockTwitterX: boolean;
  blockAdult: boolean;
  pinEnabled: boolean;
  customBlockDomains: string;
  allowDomains: string;
  updatedAt: string;
}

export interface ParentalConfigInput {
  enabled: boolean;
  blockFacebook: boolean;
  blockTwitterX: boolean;
  blockAdult: boolean;
  customBlockDomains: string;
  allowDomains: string;
}

export interface ParentalListEntry {
  id: string;
  name: string;
  region: 'id' | 'global' | string;
  description: string;
  url: string;
  enabled: boolean;
  domainCount: number;
  updatedAt: string | null;
  isCustom: boolean;
}

export interface ParentalStateSnapshot {
  config: ParentalConfigView;
  lists: ParentalListEntry[];
  activeAdultDomains: number;
  activeSocialDomains: number;
  seedCount: number;
  blockedToday: number;
  blockedTotal: number;
  pinLockedSeconds: number;
}

export interface ParentalListSyncSummary {
  updatedCount: number;
  unchangedCount: number;
  failedCount: number;
  totalActiveDomains: number;
}

export interface ParentalUrlCheckResult {
  blocked: boolean;
  category: string | null;
  reason: string | null;
  matchedRule: string | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  launchOnStartup: true,
  notificationsEnabled: true,
  silentMode: false,
  autoUpdate: true,
  language: 'id',
  theme: 'light',
  activeProfileId: 'personal',
};

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const BROWSER_STORAGE_KEY = 'omniblock.settings.v1';

const VISUAL_FIXTURE_LISTS: FilterListEntry[] = [
  { id: 'ublock-unbreak', name: 'uBlock filters – Unbreak', description: 'Aturan perbaikan situs resmi uBlock Origin agar tata letak web tidak rusak', url: '', enabled: true, ruleCount: 4120, updatedAt: 'baru saja', isCustom: false },
  { id: 'ublock-quick-fixes', name: 'uBlock filters – Quick fixes', description: 'Perbaikan cepat anti-deteksi YouTube & situs modern resmi uBlock Origin', url: '', enabled: true, ruleCount: 980, updatedAt: 'baru saja', isCustom: false },
  { id: 'ublock-filters', name: 'uBlock filters – Ads', description: 'Daftar inti pemblokiran iklan resmi uBlock Origin', url: '', enabled: true, ruleCount: 38450, updatedAt: 'baru saja', isCustom: false },
  { id: 'ublock-badware', name: 'uBlock filters – Badware risks', description: 'Perlindungan risiko badware & penipuan resmi uBlock Origin', url: '', enabled: true, ruleCount: 4210, updatedAt: 'baru saja', isCustom: false },
  { id: 'ublock-privacy', name: 'uBlock filters – Privacy', description: 'Filter pelacak & telemetri resmi uBlock Origin', url: '', enabled: true, ruleCount: 2890, updatedAt: 'baru saja', isCustom: false },
  { id: 'easylist', name: 'EasyList', description: 'Daftar utama pemblokir iklan bawaan uBlock Origin', url: '', enabled: true, ruleCount: 72410, updatedAt: 'baru saja', isCustom: false },
  { id: 'easyprivacy', name: 'EasyPrivacy', description: 'Filter pelacak & analitik bawaan uBlock Origin', url: '', enabled: true, ruleCount: 28905, updatedAt: 'baru saja', isCustom: false },
  { id: 'plowe-0', name: 'Peter Lowe’s Ad and tracking server list', description: 'Daftar domain server iklan & pelacak bawaan uBlock Origin', url: '', enabled: true, ruleCount: 3540, updatedAt: 'baru saja', isCustom: false },
  { id: 'urlhaus-1', name: 'Online Malicious URL Blocklist', description: 'Daftar URL berbahaya & malware bawaan uBlock Origin (URLHaus)', url: '', enabled: true, ruleCount: 185400, updatedAt: 'baru saja', isCustom: false },
];

const VISUAL_FIXTURE_RULES = [
  '! Profil Pribadi · aturan kustom',
  '||ads.contoh.com^',
  '||tracker.contoh.net^',
  '||popup.contoh.id^$popup',
  '||cdn-iklan.net^$third-party',
  '||metrik.contoh.co^',
  '||banner.situs-berita.id^',
  '##.banner-iklan',
  '##.sponsor-box',
  '##div[id^="ad-"]',
  '##.promo-melayang',
  'example.com##.newsletter-popup',
  '@@||situs-saya.id^',
  '@@||bank-saya.co.id^$document',
  '@@||kampus.ac.id^',
  '! Pengecualian video',
  '@@||video.contoh.tv^$media',
  '||iklan-video.contoh.tv^',
  '! Pelacak analitik',
  '||stat.contoh-iklan.com^',
  '||pixel.contoh.net^$image',
  '||ping.contoh.org^$ping',
].join('\n');

let browserListsState: FilterListEntry[] = VISUAL_FIXTURE_LISTS.map((l) => ({ ...l }));
let browserCustomRules = VISUAL_FIXTURE_RULES;
let browserProtection: ProtectionConfig = {
  enabled: true,
  pausedUntil: null,
  level: 'balanced',
  adBlock: true,
  antiTracker: true,
  malwareBlock: true,
  antiFingerprint: false,
  httpsFilter: true,
  cosmeticFilter: true,
  dnsBlocker: false,
};
let browserExceptions: ExceptionEntry[] = [];
let browserCaInstalled = false;

const VISUAL_FIXTURE_APPS: AppEntry[] = [
  { id: 'chrome', name: 'Google Chrome', category: 'Browser', exePath: '', exeName: 'chrome.exe', status: 'protected', enabled: true, blockedCount: 5902, pinnedFallback: false, detectedNew: false },
  { id: 'firefox', name: 'Mozilla Firefox', category: 'Browser', exePath: '', exeName: 'firefox.exe', status: 'protected', enabled: true, blockedCount: 3118, pinnedFallback: false, detectedNew: false },
  { id: 'spotify', name: 'Spotify', category: 'Pemutar musik', exePath: '', exeName: 'spotify.exe', status: 'protected', enabled: true, blockedCount: 1204, pinnedFallback: false, detectedNew: false },
  { id: 'discord', name: 'Discord', category: 'Obrolan', exePath: '', exeName: 'discord.exe', status: 'protected', enabled: true, blockedCount: 486, pinnedFallback: false, detectedNew: false },
  { id: 'utorrent', name: 'uTorrent', category: 'Unduhan', exePath: '', exeName: 'utorrent.exe', status: 'needs_permission', enabled: true, blockedCount: 640, pinnedFallback: true, detectedNew: false },
  { id: 'steam', name: 'Steam', category: 'Game', exePath: '', exeName: 'steam.exe', status: 'protected', enabled: true, blockedCount: 932, pinnedFallback: false, detectedNew: false },
  { id: 'msedge', name: 'Microsoft Edge', category: 'Browser', exePath: '', exeName: 'msedge.exe', status: 'protected', enabled: true, blockedCount: 2240, pinnedFallback: false, detectedNew: false },
  { id: 'telegram', name: 'Telegram', category: 'Obrolan', exePath: '', exeName: 'telegram.exe', status: 'protected', enabled: true, blockedCount: 318, pinnedFallback: false, detectedNew: false },
  { id: 'vlc', name: 'VLC Media Player', category: 'Pemutar video', exePath: '', exeName: 'vlc.exe', status: 'disabled', enabled: false, blockedCount: 0, pinnedFallback: false, detectedNew: false },
  { id: 'zoom', name: 'Zoom', category: 'Konferensi video', exePath: '', exeName: 'Zoom.exe', status: 'disabled', enabled: false, blockedCount: 0, pinnedFallback: false, detectedNew: true },
  { id: 'obs', name: 'OBS Studio', category: 'Streaming', exePath: '', exeName: 'obs64.exe', status: 'disabled', enabled: false, blockedCount: 0, pinnedFallback: false, detectedNew: true },
  { id: 'notion', name: 'Notion', category: 'Produktivitas', exePath: '', exeName: 'Notion.exe', status: 'disabled', enabled: false, blockedCount: 0, pinnedFallback: false, detectedNew: true },
];

let browserAppsState: AppEntry[] = VISUAL_FIXTURE_APPS.map((a) => ({ ...a }));
let browserSystemMode: SystemModeConfig = {
  enabled: true,
  scopeDesktop: true,
  scopeGames: true,
  scopeBrowsers: true,
  scopeSystem: true,
  driverAvailable: false,
  activeBackend: 'pac_proxy_dns',
};

const VISUAL_FIXTURE_BROWSERS: BrowserEntry[] = [
  { id: 'chrome', name: 'Chrome', family: 'chromium', exePath: '', extensionInstalled: true, extensionVersion: '1.3.0', nativeHostRegistered: true },
  { id: 'firefox', name: 'Firefox', family: 'firefox', exePath: '', extensionInstalled: true, extensionVersion: '1.3.0', nativeHostRegistered: true },
  { id: 'edge', name: 'Edge', family: 'chromium', exePath: '', extensionInstalled: false, extensionVersion: null, nativeHostRegistered: false },
  { id: 'brave', name: 'Brave', family: 'chromium', exePath: '', extensionInstalled: false, extensionVersion: null, nativeHostRegistered: false },
];

let browserListState: BrowserEntry[] = VISUAL_FIXTURE_BROWSERS.map((b) => ({ ...b }));
let browserSettingsState: BrowserSettings = { syncRules: true, incognitoBypass: false };

const VISUAL_FIXTURE_PROFILES: Profile[] = [
  { id: 'personal', name: 'Pribadi', scopeLabel: 'Semua aplikasi', level: 'balanced', isDefault: true, adBlock: true, antiTracker: true, malwareBlock: true },
  { id: 'work', name: 'Kerja', scopeLabel: 'Hanya browser', level: 'strict', isDefault: false, adBlock: true, antiTracker: true, malwareBlock: true },
  { id: 'kids', name: 'Anak', scopeLabel: 'Filter ketat', level: 'strict', isDefault: false, adBlock: true, antiTracker: true, malwareBlock: true },
];
let browserProfilesState: Profile[] = VISUAL_FIXTURE_PROFILES.map((p) => ({ ...p }));
let browserActiveProfileId = 'personal';

const PREVIEW_PARENTAL_SEED_COUNT = 342;
let browserParentalPin = '';
let browserParentalConfig: ParentalConfigView = {
  enabled: false,
  blockFacebook: true,
  blockTwitterX: true,
  blockAdult: true,
  pinEnabled: false,
  customBlockDomains: '',
  allowDomains: '',
  updatedAt: new Date().toISOString(),
};
let browserParentalLists: ParentalListEntry[] = [
  {
    id: 'trustpositif-id-porn',
    name: 'TrustPositif Indonesia (Dewasa)',
    region: 'id',
    description: 'Kompilasi database TrustPositif Komdigi untuk domain dewasa Indonesia dan lokal',
    url: 'https://raw.githubusercontent.com/alsyundawy/TrustPositif/main/alsyundawy_porn_v2.txt',
    enabled: true,
    domainCount: 0,
    updatedAt: null,
    isCustom: false,
  },
  {
    id: 'oisd-nsfw',
    name: 'OISD NSFW (Internasional)',
    region: 'global',
    description: 'Daftar global situs dewasa terkurasi minim salah blokir (format ABP)',
    url: 'https://nsfw.oisd.nl/',
    enabled: true,
    domainCount: 0,
    updatedAt: null,
    isCustom: false,
  },
  {
    id: 'hagezi-nsfw',
    name: 'HaGeZi NSFW (Internasional)',
    region: 'global',
    description: 'Daftar pemblokiran konten dewasa internasional oleh HaGeZi melalui jsDelivr CDN',
    url: 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/nsfw.txt',
    enabled: true,
    domainCount: 0,
    updatedAt: null,
    isCustom: false,
  },
  {
    id: 'stevenblack-porn',
    name: 'StevenBlack Porn-Only',
    region: 'global',
    description: 'Daftar hosts domain dewasa internasional oleh StevenBlack',
    url: 'https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/porn-only/hosts',
    enabled: true,
    domainCount: 0,
    updatedAt: null,
    isCustom: false,
  },
  {
    id: 'blocklistproject-porn',
    name: 'Block List Project – Porn',
    region: 'global',
    description: 'Daftar tambahan skala besar situs dewasa internasional (±26 MB)',
    url: 'https://raw.githubusercontent.com/blocklistproject/Lists/master/porn.txt',
    enabled: false,
    domainCount: 0,
    updatedAt: null,
    isCustom: false,
  },
];

function computePreviewParentalSnapshot(): ParentalStateSnapshot {
  const listSum = browserParentalConfig.enabled && browserParentalConfig.blockAdult
    ? browserParentalLists.filter((l) => l.enabled).reduce((acc, l) => acc + l.domainCount, 0)
    : 0;
  const activeAdult = browserParentalConfig.enabled && browserParentalConfig.blockAdult
    ? PREVIEW_PARENTAL_SEED_COUNT + listSum
    : 0;
  const activeSocial = browserParentalConfig.enabled
    ? (browserParentalConfig.blockFacebook ? 21 : 0) + (browserParentalConfig.blockTwitterX ? 23 : 0)
    : 0;
  return {
    config: { ...browserParentalConfig },
    lists: browserParentalLists.map((l) => ({ ...l })),
    activeAdultDomains: activeAdult,
    activeSocialDomains: activeSocial,
    seedCount: PREVIEW_PARENTAL_SEED_COUNT,
    blockedToday: 0,
    blockedTotal: 0,
    pinLockedSeconds: 0,
  };
}

function previewCheckParentalPin(suppliedPin?: string | null) {
  if (!browserParentalConfig.pinEnabled) return;
  if (!suppliedPin || suppliedPin.trim() !== browserParentalPin) {
    throw new Error('PIN orang tua tidak sesuai');
  }
}

function previewCheckParentalUrl(raw: string): ParentalUrlCheckResult {
  if (!browserParentalConfig.enabled) {
    return { blocked: false, category: null, reason: null, matchedRule: null };
  }
  let host = raw.trim().toLowerCase();
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname.toLowerCase();
    } catch {
      return { blocked: false, category: null, reason: null, matchedRule: null };
    }
  } else {
    host = host.split('/')[0] ?? host;
  }
  host = host.replace(/\.$/, '');
  const splitDomains = (txt: string) =>
    txt
      .split(/[\r\n,]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  const matches = (d: string) => host === d || host.endsWith(`.${d}`);

  if (splitDomains(browserParentalConfig.allowDomains).some(matches)) {
    return { blocked: false, category: null, reason: null, matchedRule: null };
  }
  const customHit = splitDomains(browserParentalConfig.customBlockDomains).find(matches);
  if (customHit) {
    return {
      blocked: true,
      category: 'custom',
      reason: 'Daftar blokir kustom orang tua',
      matchedRule: customHit,
    };
  }
  if (
    browserParentalConfig.blockFacebook &&
    ['facebook.com', 'fb.com', 'fb.watch', 'fbcdn.net', 'messenger.com', 'facebook.co.id'].some(matches)
  ) {
    return {
      blocked: true,
      category: 'facebook',
      reason: 'Media sosial Facebook diblokir',
      matchedRule: 'facebook.com',
    };
  }
  if (
    browserParentalConfig.blockTwitterX &&
    ['x.com', 'twitter.com', 't.co', 'twimg.com', 'tweetdeck.com'].some(matches)
  ) {
    return {
      blocked: true,
      category: 'twitter_x',
      reason: 'Media sosial Twitter / X diblokir',
      matchedRule: 'x.com / twitter.com',
    };
  }
  if (
    browserParentalConfig.blockAdult &&
    (['.porn', '.xxx', '.adult', '.sex'].some((tld) => host.endsWith(tld)) ||
      ['pornhub.com', 'xvideos.com', 'xnxx.com', 'xhamster.com', 'bokep.id', 'nekopoi.care'].some(matches))
  ) {
    return {
      blocked: true,
      category: 'adult',
      reason: 'Situs dewasa (ID & Internasional) diblokir',
      matchedRule: host,
    };
  }
  return { blocked: false, category: null, reason: null, matchedRule: null };
}

const VISUAL_FIXTURE_YEARLY: YearlyStats = {
  year: 2026,
  adsBlocked: 84920,
  trackersBlocked: 21406,
  bytesSaved: Math.round(1.8 * 1024 * 1024 * 1024),
  malwareBlocked: 137,
  adsDeltaPct: 18,
  trackersDeltaPct: 6,
  bytesDeltaPct: 12,
  malwareDeltaPct: 9,
  monthly: [
    { monthLabel: 'Jan', blockedCount: 48 },
    { monthLabel: 'Feb', blockedCount: 52 },
    { monthLabel: 'Mar', blockedCount: 59 },
    { monthLabel: 'Apr', blockedCount: 64 },
    { monthLabel: 'Mei', blockedCount: 61 },
    { monthLabel: 'Jun', blockedCount: 70 },
    { monthLabel: 'Jul', blockedCount: 76 },
    { monthLabel: 'Agu', blockedCount: 81 },
    { monthLabel: 'Sep', blockedCount: 84 },
    { monthLabel: 'Okt', blockedCount: 89 },
    { monthLabel: 'Nov', blockedCount: 93 },
    { monthLabel: 'Des', blockedCount: 72 },
  ],
  ratio: {
    adsPct: 58,
    trackersPct: 24,
    malwarePct: 12,
    allowedPct: 6,
    totalBlockedPct: 94,
    blockedCount: 68420,
    allowedCount: 4367,
    totalCount: 72787,
  },
  topApps: [
    { name: 'Google Chrome', blockedCount: 32410 },
    { name: 'Mozilla Firefox', blockedCount: 18236 },
    { name: 'Microsoft Edge', blockedCount: 11420 },
    { name: 'Spotify', blockedCount: 9870 },
    { name: 'Steam', blockedCount: 6512 },
    { name: 'Discord', blockedCount: 3120 },
    { name: 'uTorrent', blockedCount: 2480 },
    { name: 'Telegram', blockedCount: 1290 },
  ],
  topDomains: [
    { domain: 'ads.doubleclick.net', category: 'ads', count: 24190 },
    { domain: 'tracker.analytics.io', category: 'trackers', count: 13442 },
    { domain: 'popads.example.com', category: 'ads', count: 8017 },
    { domain: 'metrics.adnet.co', category: 'trackers', count: 5301 },
    { domain: 'zmfcxr.srnky.com', category: 'ads', count: 4120 },
    { domain: 'play.google.com', category: 'trackers', count: 2840 },
    { domain: 'bento.agoda.com', category: 'ads', count: 1930 },
    { domain: 'malware-test.bad.example', category: 'malware', count: 137 },
  ],
};

const VISUAL_FIXTURE_STATS: DashboardStats = {
  adsBlocked: 12483,
  trackersBlocked: 3206,
  bytesSaved: 248 * 1024 * 1024,
  protectedApps: 18,
  adsDeltaPct: 18,
  trackersDeltaPct: 6,
  bytesDeltaPct: 12,
  adsSeries: [
    { label: 'Sen', value: 1420 },
    { label: 'Sel', value: 1890 },
    { label: 'Rab', value: 1510 },
    { label: 'Kam', value: 2140 },
    { label: 'Jum', value: 1680 },
    { label: 'Sab', value: 1940 },
    { label: 'Min', value: 1903 },
  ],
  trackersSeries: [
    { label: 'Sen', value: 410 },
    { label: 'Sel', value: 380 },
    { label: 'Rab', value: 495 },
    { label: 'Kam', value: 430 },
    { label: 'Jum', value: 520 },
    { label: 'Sab', value: 460 },
    { label: 'Min', value: 511 },
  ],
  bytesSeries: [
    { label: 'Sen', value: 28 * 1024 * 1024 },
    { label: 'Sel', value: 36 * 1024 * 1024 },
    { label: 'Rab', value: 31 * 1024 * 1024 },
    { label: 'Kam', value: 42 * 1024 * 1024 },
    { label: 'Jum', value: 29 * 1024 * 1024 },
    { label: 'Sab', value: 44 * 1024 * 1024 },
    { label: 'Min', value: 38 * 1024 * 1024 },
  ],
  appsSeries: [
    { label: 'Google Chrome', value: 5902 },
    { label: 'Mozilla Firefox', value: 3118 },
    { label: 'Microsoft Edge', value: 2240 },
    { label: 'Spotify', value: 1204 },
    { label: 'Steam', value: 932 },
    { label: 'uTorrent', value: 640 },
    { label: 'Discord', value: 486 },
  ],
  weekly: [
    { dayLabel: 'Sen', blockedCount: 78 },
    { dayLabel: 'Sel', blockedCount: 92 },
    { dayLabel: 'Rab', blockedCount: 70 },
    { dayLabel: 'Kam', blockedCount: 96 },
    { dayLabel: 'Jum', blockedCount: 62 },
    { dayLabel: 'Sab', blockedCount: 88 },
    { dayLabel: 'Min', blockedCount: 74 },
  ],
  topDomains: [
    { domain: 'ads.doubleclick.net', category: 'ads', count: 4210 },
    { domain: 'tracker.analytics.io', category: 'trackers', count: 2981 },
    { domain: 'popads.example.com', category: 'ads', count: 1744 },
    { domain: 'zmfcxr.srnky.com', category: 'ads', count: 1320 },
    { domain: 'play.google.com', category: 'trackers', count: 892 },
    { domain: 'bento.agoda.com', category: 'ads', count: 641 },
    { domain: 'pixel.adservice.net', category: 'trackers', count: 412 },
    { domain: 'malware-drop.example', category: 'malware', count: 28 },
  ],
  ratio: {
    adsPct: 58,
    trackersPct: 24,
    malwarePct: 12,
    allowedPct: 6,
    totalBlockedPct: 94,
    blockedCount: 1428,
    allowedCount: 91,
    totalCount: 1519,
  },
  sessionNumber: 3,
  sessionStartedAt: '08.21',
  sessionElapsedSeconds: 5048,
  hourlyActivity: [30, 44, 38, 60, 72, 66, 80, 58, 12, 12, 12, 12],
  hourlySlots: [
    { slotLabel: '00.00–02.00', blockedCount: 148, allowedCount: 310, bytesSaved: 1840000, pct: 30 },
    { slotLabel: '02.00–04.00', blockedCount: 224, allowedCount: 410, bytesSaved: 2680000, pct: 44 },
    { slotLabel: '04.00–06.00', blockedCount: 192, allowedCount: 365, bytesSaved: 2210000, pct: 38 },
    { slotLabel: '06.00–08.00', blockedCount: 305, allowedCount: 520, bytesSaved: 3620000, pct: 60 },
    { slotLabel: '08.00–10.00', blockedCount: 368, allowedCount: 640, bytesSaved: 4380000, pct: 72 },
    { slotLabel: '10.00–12.00', blockedCount: 334, allowedCount: 590, bytesSaved: 3920000, pct: 66 },
    { slotLabel: '12.00–14.00', blockedCount: 410, allowedCount: 705, bytesSaved: 4950000, pct: 80 },
    { slotLabel: '14.00–16.00', blockedCount: 296, allowedCount: 515, bytesSaved: 3480000, pct: 58 },
    { slotLabel: '16.00–18.00', blockedCount: 0, allowedCount: 42, bytesSaved: 0, pct: 12 },
    { slotLabel: '18.00–20.00', blockedCount: 0, allowedCount: 0, bytesSaved: 0, pct: 0 },
    { slotLabel: '20.00–22.00', blockedCount: 0, allowedCount: 0, bytesSaved: 0, pct: 0 },
    { slotLabel: '22.00–24.00', blockedCount: 0, allowedCount: 0, bytesSaved: 0, pct: 0 },
  ],
};

function validateRulesLocal(rulesText: string): CustomRulesValidation {
  let ruleCount = 0;
  let exceptionCount = 0;
  let commentCount = 0;
  for (const raw of rulesText.split(/\r?\n/)) {
    const t = raw.trim();
    if (!t || t.startsWith('[Adblock')) continue;
    if (t.startsWith('!')) {
      commentCount++;
    } else if (t.startsWith('@@')) {
      exceptionCount++;
    } else {
      ruleCount++;
    }
  }
  return { ruleCount, exceptionCount, commentCount, valid: true, errors: [] };
}

function loadBrowserSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(BROWSER_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveBrowserSettings(settings: AppSettings): AppSettings {
  try {
    window.localStorage.setItem(BROWSER_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in preview mode
  }
  return settings;
}

export const ipc = {
  async getSettings(): Promise<AppSettings> {
    if (!isTauriRuntime()) {
      return loadBrowserSettings();
    }
    return invoke<AppSettings>('get_settings');
  },

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    if (!isTauriRuntime()) {
      return saveBrowserSettings(settings);
    }
    return invoke<AppSettings>('save_settings', { settings });
  },

  async resetSettings(): Promise<AppSettings> {
    if (!isTauriRuntime()) {
      return saveBrowserSettings(DEFAULT_SETTINGS);
    }
    return invoke<AppSettings>('reset_settings');
  },

  async getAppInfo(): Promise<AppInfo> {
    if (!isTauriRuntime()) {
      return {
        version: '1.3.0',
        osArch: 'windows x86_64',
        dataDir: '%LOCALAPPDATA%\\OmniBlock',
        logDir: '%LOCALAPPDATA%\\OmniBlock\\logs',
        activeProfile: {
          id: 'personal',
          name: 'Pribadi',
          scopeLabel: 'Semua aplikasi',
          level: 'balanced',
          isDefault: true,
          adBlock: true,
          antiTracker: true,
          malwareBlock: true,
        },
      };
    }
    return invoke<AppInfo>('get_app_info');
  },

  async testNotification(title: string, body: string): Promise<void> {
    if (!isTauriRuntime()) {
      return;
    }
    await invoke<void>('test_notification', { title, body });
  },

  async checkUpdate(): Promise<UpdateCheckResult> {
    if (!isTauriRuntime()) {
      return {
        status: 'up_to_date',
        currentVersion: '1.3.0',
        latestVersion: '1.3.0',
        releaseUrl: 'https://github.com/zypherianastrid/OmniBlock/releases/tag/v1.3.0',
        message: 'Anda memakai versi terbaru (v1.3.0).',
      };
    }
    return invoke<UpdateCheckResult>('check_update');
  },

  async downloadAndInstallUpdate(payload: {
    downloadUrl: string;
    assetName: string;
    expectedSha256?: string | null;
    silent?: boolean;
  }): Promise<UpdateInstallResult> {
    if (!isTauriRuntime()) {
      return {
        assetName: payload.assetName,
        filePath: `%LOCALAPPDATA%\\OmniBlock\\updates\\${payload.assetName}`,
        sha256: payload.expectedSha256 ?? 'preview',
        launched: true,
        message: 'Simulasi pembaruan berhasil pada mode pratinjau.',
      };
    }
    return invoke<UpdateInstallResult>('download_and_install_update', {
      downloadUrl: payload.downloadUrl,
      assetName: payload.assetName,
      expectedSha256: payload.expectedSha256 ?? null,
      silent: payload.silent ?? true,
    });
  },

  async exportDiagnostics(): Promise<string> {
    if (!isTauriRuntime()) {
      return '%LOCALAPPDATA%\\OmniBlock\\diagnostics\\omniblock-diagnostics.zip';
    }
    return invoke<string>('export_diagnostics');
  },

  async getFilterLists(): Promise<FilterListEntry[]> {
    if (!isTauriRuntime()) {
      return browserListsState;
    }
    return invoke<FilterListEntry[]>('get_filter_lists');
  },

  async toggleFilterList(id: string, enabled: boolean): Promise<FilterListEntry[]> {
    if (!isTauriRuntime()) {
      browserListsState = browserListsState.map((l) => (l.id === id ? { ...l, enabled } : l));
      return browserListsState;
    }
    return invoke<FilterListEntry[]>('toggle_filter_list', { id, enabled });
  },

  async updateAllFilterLists(): Promise<UpdateListSummary> {
    if (!isTauriRuntime()) {
      return {
        updatedCount: 0,
        unchangedCount: browserListsState.filter((l) => l.enabled).length,
        failedCount: 0,
        totalActiveRules: browserListsState
          .filter((l) => l.enabled)
          .reduce((acc, l) => acc + l.ruleCount, 0),
      };
    }
    return invoke<UpdateListSummary>('update_all_filter_lists');
  },

  async importFilterListUrl(
    name: string,
    description: string,
    url: string,
  ): Promise<FilterListEntry> {
    if (!isTauriRuntime()) {
      const entry: FilterListEntry = {
        id: `custom-${Date.now()}`,
        name,
        description,
        url,
        enabled: true,
        ruleCount: 0,
        updatedAt: new Date().toISOString(),
        isCustom: true,
      };
      browserListsState = [...browserListsState, entry];
      return entry;
    }
    return invoke<FilterListEntry>('import_filter_list_url', { name, description, url });
  },

  async importFilterListFile(
    name: string,
    description: string,
    filePath: string,
  ): Promise<FilterListEntry> {
    if (!isTauriRuntime()) {
      const entry: FilterListEntry = {
        id: `custom-${Date.now()}`,
        name,
        description,
        url: filePath,
        enabled: true,
        ruleCount: 0,
        updatedAt: new Date().toISOString(),
        isCustom: true,
      };
      browserListsState = [...browserListsState, entry];
      return entry;
    }
    return invoke<FilterListEntry>('import_filter_list_file', { name, description, filePath });
  },

  async getCustomRules(): Promise<string> {
    if (!isTauriRuntime()) {
      return browserCustomRules;
    }
    return invoke<string>('get_custom_rules');
  },

  async validateRules(rulesText: string): Promise<CustomRulesValidation> {
    if (!isTauriRuntime()) {
      return validateRulesLocal(rulesText);
    }
    return invoke<CustomRulesValidation>('validate_rules', { rulesText });
  },

  async saveCustomRules(rulesText: string): Promise<CustomRulesValidation> {
    if (!isTauriRuntime()) {
      browserCustomRules = rulesText;
      return validateRulesLocal(rulesText);
    }
    return invoke<CustomRulesValidation>('save_custom_rules_cmd', { rulesText });
  },

  async testFilterUrl(
    url: string,
    sourceUrl: string,
    requestType: string,
  ): Promise<UrlTestResult> {
    if (!isTauriRuntime()) {
      const matched = browserCustomRules
        .split(/\r?\n/)
        .some((l) => l.startsWith('||') && url.includes(l.slice(2).replace('^', '')));
      return {
        matched,
        exception: null,
        filter: matched ? url : null,
        important: false,
      };
    }
    return invoke<UrlTestResult>('test_filter_url', { url, sourceUrl, requestType });
  },

  async getProtectionConfig(): Promise<ProtectionConfig> {
    if (!isTauriRuntime()) return browserProtection;
    return invoke<ProtectionConfig>('get_protection_config');
  },

  async saveProtectionConfig(config: ProtectionConfig): Promise<ProtectionConfig> {
    if (!isTauriRuntime()) {
      browserProtection = config;
      return browserProtection;
    }
    return invoke<ProtectionConfig>('save_protection_config_cmd', { config });
  },

  async pauseProtection(durationMinutes: number | null): Promise<ProtectionConfig> {
    if (!isTauriRuntime()) {
      browserProtection = {
        ...browserProtection,
        enabled: false,
        pausedUntil: durationMinutes
          ? new Date(Date.now() + durationMinutes * 60_000).toISOString()
          : 'until-restart',
      };
      return browserProtection;
    }
    return invoke<ProtectionConfig>('pause_protection', { durationMinutes });
  },

  async resumeProtection(): Promise<ProtectionConfig> {
    if (!isTauriRuntime()) {
      browserProtection = { ...browserProtection, enabled: true, pausedUntil: null };
      return browserProtection;
    }
    return invoke<ProtectionConfig>('resume_protection');
  },

  async getExceptions(): Promise<ExceptionEntry[]> {
    if (!isTauriRuntime()) return browserExceptions;
    return invoke<ExceptionEntry[]>('get_exceptions');
  },

  async addException(module: string, domain: string): Promise<ExceptionEntry[]> {
    if (!isTauriRuntime()) {
      const next: ExceptionEntry = { id: Date.now(), module, domain };
      browserExceptions = [next, ...browserExceptions];
      return browserExceptions;
    }
    return invoke<ExceptionEntry[]>('add_exception_cmd', { module, domain });
  },

  async removeException(id: number): Promise<ExceptionEntry[]> {
    if (!isTauriRuntime()) {
      browserExceptions = browserExceptions.filter((e) => e.id !== id);
      return browserExceptions;
    }
    return invoke<ExceptionEntry[]>('remove_exception_cmd', { id });
  },

  async getDashboardStats(): Promise<DashboardStats> {
    if (!isTauriRuntime()) return VISUAL_FIXTURE_STATS;
    return invoke<DashboardStats>('get_dashboard_stats');
  },

  async getCaStatus(): Promise<CaStatus> {
    if (!isTauriRuntime()) {
      return {
        installed: browserCaInstalled,
        proxyPort: null,
        dnsPort: null,
        serviceStatus: { installed: false, running: false, pipeAvailable: false },
      };
    }
    return invoke<CaStatus>('get_ca_status');
  },

  async installCaCert(): Promise<CaStatus> {
    if (!isTauriRuntime()) {
      browserCaInstalled = true;
      return {
        installed: true,
        proxyPort: null,
        dnsPort: null,
        serviceStatus: { installed: false, running: false, pipeAvailable: false },
      };
    }
    return invoke<CaStatus>('install_ca_cert');
  },

  async removeCaCert(): Promise<CaStatus> {
    if (!isTauriRuntime()) {
      browserCaInstalled = false;
      return {
        installed: false,
        proxyPort: null,
        dnsPort: null,
        serviceStatus: { installed: false, running: false, pipeAvailable: false },
      };
    }
    return invoke<CaStatus>('remove_ca_cert');
  },

  async getApps(): Promise<AppEntry[]> {
    if (!isTauriRuntime()) return browserAppsState;
    return invoke<AppEntry[]>('get_apps');
  },

  async scanApps(): Promise<ScanResult> {
    if (!isTauriRuntime()) {
      return {
        newlyDetected: 0,
        totalApps: browserAppsState.length,
        apps: browserAppsState,
      };
    }
    return invoke<ScanResult>('scan_apps');
  },

  async toggleApp(id: string, enabled: boolean): Promise<AppEntry[]> {
    if (!isTauriRuntime()) {
      browserAppsState = browserAppsState.map((a) =>
        a.id === id ? { ...a, enabled, status: enabled ? 'protected' : 'disabled' } : a,
      );
      return browserAppsState;
    }
    return invoke<AppEntry[]>('toggle_app_cmd', { id, enabled });
  },

  async grantAppPermission(id: string): Promise<AppEntry[]> {
    if (!isTauriRuntime()) {
      browserAppsState = browserAppsState.map((a) =>
        a.id === id ? { ...a, enabled: true, status: 'protected' } : a,
      );
      return browserAppsState;
    }
    return invoke<AppEntry[]>('grant_app_permission_cmd', { id });
  },

  async addAppExe(exePath: string): Promise<AppEntry> {
    if (!isTauriRuntime()) {
      const entry: AppEntry = {
        id: `app-${Date.now()}`,
        name: exePath.split(/[/\\]/).pop() ?? exePath,
        category: 'Desktop',
        exePath,
        exeName: exePath,
        status: 'protected',
        enabled: true,
        blockedCount: 0,
        pinnedFallback: false,
        detectedNew: false,
      };
      browserAppsState = [...browserAppsState, entry];
      return entry;
    }
    return invoke<AppEntry>('add_app_exe', { exePath });
  },

  async getSystemMode(): Promise<SystemModeConfig> {
    if (!isTauriRuntime()) return browserSystemMode;
    return invoke<SystemModeConfig>('get_system_mode');
  },

  async saveSystemMode(config: SystemModeConfig): Promise<SystemModeConfig> {
    if (!isTauriRuntime()) {
      browserSystemMode = config;
      return browserSystemMode;
    }
    return invoke<SystemModeConfig>('save_system_mode_cmd', { config });
  },

  async getBrowsers(): Promise<BrowserEntry[]> {
    if (!isTauriRuntime()) return browserListState;
    return invoke<BrowserEntry[]>('get_browsers');
  },

  async scanBrowsers(): Promise<BrowserEntry[]> {
    if (!isTauriRuntime()) return browserListState;
    return invoke<BrowserEntry[]>('scan_browsers');
  },

  async installBrowserExtension(id: string): Promise<ExtensionInstallResult> {
    if (!isTauriRuntime()) {
      browserListState = browserListState.map((b) =>
        b.id === id
          ? { ...b, extensionInstalled: true, extensionVersion: '1.3.0', nativeHostRegistered: true }
          : b,
      );
      const browser = browserListState.find((b) => b.id === id) ?? browserListState[0]!;
      return {
        browser,
        extensionDir: 'extension\\chromium',
        nativeManifestPath: '%LOCALAPPDATA%\\OmniBlock\\native-messaging\\app.omniblock.native.json',
        storeNotice:
          'Native Messaging Host terdaftar. Karena ekstensi belum dipublikasikan ke Chrome Web Store / Edge Add-ons / AMO, muat folder ekstensi melalui Mode Pengembang (Load unpacked).',
      };
    }
    return invoke<ExtensionInstallResult>('install_browser_extension', { id });
  },

  async addBrowserExe(exePath: string): Promise<BrowserEntry> {
    if (!isTauriRuntime()) {
      const entry: BrowserEntry = {
        id: `browser-${Date.now()}`,
        name: exePath.split(/[/\\]/).pop() ?? exePath,
        family: 'chromium',
        exePath,
        extensionInstalled: false,
        extensionVersion: null,
        nativeHostRegistered: false,
      };
      browserListState = [...browserListState, entry];
      return entry;
    }
    return invoke<BrowserEntry>('add_browser_exe', { exePath });
  },

  async getBrowserSettings(): Promise<BrowserSettings> {
    if (!isTauriRuntime()) return browserSettingsState;
    return invoke<BrowserSettings>('get_browser_settings');
  },

  async saveBrowserSettings(settings: BrowserSettings): Promise<BrowserSettings> {
    if (!isTauriRuntime()) {
      browserSettingsState = settings;
      return browserSettingsState;
    }
    return invoke<BrowserSettings>('save_browser_settings_cmd', { settings });
  },

  async getYearlyStats(year: number): Promise<YearlyStats> {
    if (!isTauriRuntime()) return { ...VISUAL_FIXTURE_YEARLY, year };
    return invoke<YearlyStats>('get_yearly_stats', { year });
  },

  async exportStatsReport(year: number, format: 'csv' | 'json'): Promise<string> {
    if (!isTauriRuntime()) return `%LOCALAPPDATA%\\OmniBlock\\reports\\omniblock-stats-${year}.${format}`;
    return invoke<string>('export_stats_report_cmd', { year, format });
  },

  async clearStats(): Promise<void> {
    if (!isTauriRuntime()) return;
    await invoke<void>('clear_stats_cmd');
  },

  async getProfiles(): Promise<Profile[]> {
    if (!isTauriRuntime()) return browserProfilesState;
    return invoke<Profile[]>('get_profiles');
  },

  async createProfile(name: string, scopeLabel: string, level: string): Promise<Profile> {
    if (!isTauriRuntime()) {
      const p: Profile = {
        id: `profile-${Date.now()}`,
        name,
        scopeLabel,
        level,
        isDefault: false,
        adBlock: true,
        antiTracker: true,
        malwareBlock: true,
      };
      browserProfilesState = [...browserProfilesState, p];
      return p;
    }
    return invoke<Profile>('create_profile_cmd', { name, scopeLabel, level });
  },

  async updateProfile(profile: Profile): Promise<Profile> {
    if (!isTauriRuntime()) {
      browserProfilesState = browserProfilesState.map((p) => (p.id === profile.id ? profile : p));
      return profile;
    }
    return invoke<Profile>('update_profile_cmd', { profile });
  },

  async deleteProfile(id: string): Promise<Profile[]> {
    if (!isTauriRuntime()) {
      browserProfilesState = browserProfilesState.filter((p) => p.id !== id);
      return browserProfilesState;
    }
    return invoke<Profile[]>('delete_profile_cmd', { id });
  },

  async switchProfile(id: string): Promise<Profile> {
    if (!isTauriRuntime()) {
      browserActiveProfileId = id;
      return (
        browserProfilesState.find((p) => p.id === browserActiveProfileId) ??
        browserProfilesState[0]!
      );
    }
    return invoke<Profile>('switch_profile_cmd', { id });
  },

  async getNotifications(): Promise<NotificationItem[]> {
    if (!isTauriRuntime()) return [];
    return invoke<NotificationItem[]>('get_notifications');
  },

  async markNotificationsRead(): Promise<NotificationItem[]> {
    if (!isTauriRuntime()) return [];
    return invoke<NotificationItem[]>('mark_notifications_read_cmd');
  },

  async clearNotifications(): Promise<NotificationItem[]> {
    if (!isTauriRuntime()) return [];
    return invoke<NotificationItem[]>('clear_notifications_cmd');
  },

  async restoreNetwork(): Promise<ProtectionConfig> {
    if (!isTauriRuntime()) {
      browserProtection = { ...browserProtection, enabled: false, pausedUntil: 'until-restart' };
      return browserProtection;
    }
    return invoke<ProtectionConfig>('restore_network_cmd');
  },

  async getParentalState(): Promise<ParentalStateSnapshot> {
    if (!isTauriRuntime()) {
      return computePreviewParentalSnapshot();
    }
    return invoke<ParentalStateSnapshot>('get_parental_state');
  },

  async saveParentalConfig(
    config: ParentalConfigInput,
    pin?: string | null,
  ): Promise<ParentalStateSnapshot> {
    if (!isTauriRuntime()) {
      previewCheckParentalPin(pin);
      browserParentalConfig = {
        ...browserParentalConfig,
        ...config,
        updatedAt: new Date().toISOString(),
      };
      return computePreviewParentalSnapshot();
    }
    return invoke<ParentalStateSnapshot>('save_parental_config_cmd', {
      config,
      pin: pin ?? null,
    });
  },

  async setParentalPin(
    currentPin: string | null,
    newPin: string,
  ): Promise<ParentalConfigView> {
    if (!isTauriRuntime()) {
      if (browserParentalConfig.pinEnabled) {
        previewCheckParentalPin(currentPin);
      }
      if (!/^\d{4,8}$/.test(newPin.trim())) {
        throw new Error('PIN harus berupa 4 hingga 8 digit angka');
      }
      browserParentalPin = newPin.trim();
      browserParentalConfig = {
        ...browserParentalConfig,
        pinEnabled: true,
        updatedAt: new Date().toISOString(),
      };
      return { ...browserParentalConfig };
    }
    return invoke<ParentalConfigView>('set_parental_pin_cmd', {
      currentPin: currentPin ?? null,
      newPin,
    });
  },

  async removeParentalPin(currentPin: string): Promise<ParentalConfigView> {
    if (!isTauriRuntime()) {
      previewCheckParentalPin(currentPin);
      browserParentalPin = '';
      browserParentalConfig = {
        ...browserParentalConfig,
        pinEnabled: false,
        updatedAt: new Date().toISOString(),
      };
      return { ...browserParentalConfig };
    }
    return invoke<ParentalConfigView>('remove_parental_pin_cmd', { currentPin });
  },

  async verifyParentalPin(pin: string): Promise<boolean> {
    if (!isTauriRuntime()) {
      if (!browserParentalConfig.pinEnabled) return true;
      return pin.trim() === browserParentalPin;
    }
    return invoke<boolean>('verify_parental_pin_cmd', { pin });
  },

  async toggleParentalList(
    id: string,
    enabled: boolean,
    pin?: string | null,
  ): Promise<ParentalStateSnapshot> {
    if (!isTauriRuntime()) {
      previewCheckParentalPin(pin);
      browserParentalLists = browserParentalLists.map((l) =>
        l.id === id ? { ...l, enabled } : l,
      );
      return computePreviewParentalSnapshot();
    }
    return invoke<ParentalStateSnapshot>('toggle_parental_list_cmd', {
      id,
      enabled,
      pin: pin ?? null,
    });
  },

  async updateAllParentalLists(): Promise<ParentalListSyncSummary> {
    if (!isTauriRuntime()) {
      const now = new Date().toISOString();
      const fakeCounts: Record<string, number> = {
        'trustpositif-id-porn': 284510,
        'oisd-nsfw': 511211,
        'hagezi-nsfw': 309931,
        'stevenblack-porn': 89420,
        'blocklistproject-porn': 620180,
      };
      let updated = 0;
      browserParentalLists = browserParentalLists.map((l) => {
        if (!l.enabled) return l;
        updated += 1;
        return { ...l, domainCount: fakeCounts[l.id] ?? l.domainCount, updatedAt: now };
      });
      const snap = computePreviewParentalSnapshot();
      return {
        updatedCount: updated,
        unchangedCount: 0,
        failedCount: 0,
        totalActiveDomains: snap.activeAdultDomains + snap.activeSocialDomains,
      };
    }
    return invoke<ParentalListSyncSummary>('update_all_parental_lists_cmd');
  },

  async importParentalListUrl(payload: {
    name: string;
    region: string;
    description: string;
    url: string;
    pin?: string | null;
  }): Promise<ParentalListEntry> {
    if (!isTauriRuntime()) {
      previewCheckParentalPin(payload.pin);
      const entry: ParentalListEntry = {
        id: `parental-custom-${Date.now()}`,
        name: payload.name,
        region: payload.region === 'id' ? 'id' : 'global',
        description: payload.description,
        url: payload.url,
        enabled: true,
        domainCount: 120,
        updatedAt: new Date().toISOString(),
        isCustom: true,
      };
      browserParentalLists = [...browserParentalLists, entry];
      return entry;
    }
    return invoke<ParentalListEntry>('import_parental_list_url_cmd', {
      name: payload.name,
      region: payload.region,
      description: payload.description,
      url: payload.url,
      pin: payload.pin ?? null,
    });
  },

  async importParentalListFile(payload: {
    name: string;
    region: string;
    description: string;
    filePath: string;
    pin?: string | null;
  }): Promise<ParentalListEntry> {
    if (!isTauriRuntime()) {
      previewCheckParentalPin(payload.pin);
      const entry: ParentalListEntry = {
        id: `parental-custom-${Date.now()}`,
        name: payload.name,
        region: payload.region === 'id' ? 'id' : 'global',
        description: payload.description,
        url: payload.filePath,
        enabled: true,
        domainCount: 45,
        updatedAt: new Date().toISOString(),
        isCustom: true,
      };
      browserParentalLists = [...browserParentalLists, entry];
      return entry;
    }
    return invoke<ParentalListEntry>('import_parental_list_file_cmd', {
      name: payload.name,
      region: payload.region,
      description: payload.description,
      filePath: payload.filePath,
      pin: payload.pin ?? null,
    });
  },

  async deleteParentalList(
    id: string,
    pin?: string | null,
  ): Promise<ParentalStateSnapshot> {
    if (!isTauriRuntime()) {
      previewCheckParentalPin(pin);
      browserParentalLists = browserParentalLists.filter((l) => l.id !== id);
      return computePreviewParentalSnapshot();
    }
    return invoke<ParentalStateSnapshot>('delete_parental_list_cmd', {
      id,
      pin: pin ?? null,
    });
  },

  async testParentalUrl(url: string): Promise<ParentalUrlCheckResult> {
    if (!isTauriRuntime()) {
      return previewCheckParentalUrl(url);
    }
    return invoke<ParentalUrlCheckResult>('test_parental_url_cmd', { url });
  },
};
