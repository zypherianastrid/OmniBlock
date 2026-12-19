import { create } from 'zustand';
import {
  ipc,
  type BrowserEntry,
  type BrowserSettings,
  type ExtensionInstallResult,
} from '@/lib/ipc';

interface BrowsersState {
  browsers: BrowserEntry[];
  settings: BrowserSettings;
  loading: boolean;
  scanning: boolean;
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  rescan: () => Promise<void>;
  installExtension: (id: string) => Promise<ExtensionInstallResult>;
  addBrowserExe: (exePath: string) => Promise<BrowserEntry>;
  updateSettings: (patch: Partial<BrowserSettings>) => Promise<void>;
}

export const useBrowsersStore = create<BrowsersState>((set, get) => ({
  browsers: [],
  settings: { syncRules: true, incognitoBypass: false },
  loading: false,
  scanning: false,

  async init() {
    set({ loading: true });
    try {
      const [browsers, settings] = await Promise.all([
        ipc.getBrowsers(),
        ipc.getBrowserSettings(),
      ]);
      set({ browsers, settings, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async refresh() {
    try {
      const [browsers, settings] = await Promise.all([
        ipc.getBrowsers(),
        ipc.getBrowserSettings(),
      ]);
      set({ browsers, settings });
    } catch {
      // Abaikan kesalahan sementara saat polling realtime
    }
  },

  async rescan() {
    set({ scanning: true });
    try {
      const browsers = await ipc.scanBrowsers();
      set({ browsers, scanning: false });
    } catch (err) {
      set({ scanning: false });
      throw err;
    }
  },

  async installExtension(id) {
    const res = await ipc.installBrowserExtension(id);
    const browsers = await ipc.getBrowsers();
    set({ browsers });
    return res;
  },

  async addBrowserExe(exePath) {
    const added = await ipc.addBrowserExe(exePath);
    const browsers = await ipc.getBrowsers();
    set({ browsers });
    return added;
  },

  async updateSettings(patch) {
    const next = { ...get().settings, ...patch };
    const saved = await ipc.saveBrowserSettings(next);
    set({ settings: saved });
  },
}));
