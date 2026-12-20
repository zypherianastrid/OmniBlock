import { create } from 'zustand';
import i18n from '@/lib/i18n';
import {
  DEFAULT_SETTINGS,
  ipc,
  type AppInfo,
  type AppSettings,
  type UpdateCheckResult,
  type UpdateInstallResult,
} from '@/lib/ipc';

interface SettingsState {
  settings: AppSettings;
  draft: AppSettings;
  appInfo: AppInfo | null;
  loading: boolean;
  saving: boolean;
  checkingUpdate: boolean;
  installingUpdate: boolean;
  updateResult: UpdateCheckResult | null;
  error: string | null;
  init: () => Promise<void>;
  updateDraft: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  saveDraft: () => Promise<AppSettings>;
  resetAll: () => Promise<AppSettings>;
  checkUpdate: () => Promise<UpdateCheckResult>;
  installUpdate: (res: UpdateCheckResult, silent?: boolean) => Promise<UpdateInstallResult>;
  setUpdateResult: (res: UpdateCheckResult | null) => void;
}

export function applyTheme(theme: AppSettings['theme']) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  draft: DEFAULT_SETTINGS,
  appInfo: null,
  loading: true,
  saving: false,
  checkingUpdate: false,
  installingUpdate: false,
  updateResult: null,
  error: null,

  async init() {
    set({ loading: true, error: null });
    try {
      const [settings, appInfo] = await Promise.all([ipc.getSettings(), ipc.getAppInfo()]);
      await i18n.changeLanguage(settings.language);
      applyTheme(settings.theme);
      set({ settings, draft: settings, appInfo, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  updateDraft(key, value) {
    const next = { ...get().draft, [key]: value };
    set({ draft: next });
    if (key === 'theme') {
      applyTheme(value as AppSettings['theme']);
    }
    if (key === 'language') {
      void i18n.changeLanguage(value as AppSettings['language']);
    }
  },

  async saveDraft() {
    set({ saving: true, error: null });
    try {
      const saved = await ipc.saveSettings(get().draft);
      await i18n.changeLanguage(saved.language);
      applyTheme(saved.theme);
      set({ settings: saved, draft: saved, saving: false });
      return saved;
    } catch (err) {
      set({ saving: false, error: err instanceof Error ? err.message : String(err) });
      throw err;
    }
  },

  async resetAll() {
    set({ saving: true, error: null });
    try {
      const reset = await ipc.resetSettings();
      await i18n.changeLanguage(reset.language);
      applyTheme(reset.theme);
      set({ settings: reset, draft: reset, saving: false });
      return reset;
    } catch (err) {
      set({ saving: false, error: err instanceof Error ? err.message : String(err) });
      throw err;
    }
  },

  async checkUpdate() {
    set({ checkingUpdate: true });
    try {
      const res = await ipc.checkUpdate();
      set({ updateResult: res, checkingUpdate: false });
      return res;
    } catch (err) {
      set({ checkingUpdate: false });
      throw err;
    }
  },

  async installUpdate(res, silent = true) {
    if (!res.downloadUrl || !res.assetName) {
      throw new Error('URL installer pembaruan tidak tersedia.');
    }
    set({ installingUpdate: true });
    try {
      const installed = await ipc.downloadAndInstallUpdate({
        downloadUrl: res.downloadUrl,
        assetName: res.assetName,
        expectedSha256: res.expectedSha256 ?? null,
        silent,
      });
      set({ installingUpdate: false });
      return installed;
    } catch (err) {
      set({ installingUpdate: false });
      throw err;
    }
  },

  setUpdateResult(res) {
    set({ updateResult: res });
  },
}));
