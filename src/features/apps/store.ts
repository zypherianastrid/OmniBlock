import { create } from 'zustand';
import { ipc, type AppEntry, type ScanResult, type SystemModeConfig } from '@/lib/ipc';

interface AppsState {
  apps: AppEntry[];
  systemMode: SystemModeConfig;
  loading: boolean;
  scanning: boolean;
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  scan: () => Promise<ScanResult>;
  toggle: (id: string, enabled: boolean) => Promise<void>;
  grantPermission: (id: string) => Promise<void>;
  addExe: (exePath: string) => Promise<AppEntry>;
  updateSystemMode: (patch: Partial<SystemModeConfig>) => Promise<SystemModeConfig>;
}

const DEFAULT_SYSTEM_MODE: SystemModeConfig = {
  enabled: true,
  scopeDesktop: true,
  scopeGames: true,
  scopeBrowsers: true,
  scopeSystem: true,
  driverAvailable: false,
  activeBackend: 'pac_proxy_dns',
};

export const useAppsStore = create<AppsState>((set, get) => ({
  apps: [],
  systemMode: DEFAULT_SYSTEM_MODE,
  loading: false,
  scanning: false,

  async init() {
    set({ loading: true });
    try {
      const [apps, systemMode] = await Promise.all([ipc.getApps(), ipc.getSystemMode()]);
      set({ apps, systemMode, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async refresh() {
    try {
      const [apps, systemMode] = await Promise.all([ipc.getApps(), ipc.getSystemMode()]);
      set({ apps, systemMode });
    } catch {
      // Abaikan kesalahan sementara saat polling realtime
    }
  },

  async scan() {
    set({ scanning: true });
    try {
      const res = await ipc.scanApps();
      set({ apps: res.apps, scanning: false });
      return res;
    } catch (err) {
      set({ scanning: false });
      throw err;
    }
  },

  async toggle(id, enabled) {
    const apps = await ipc.toggleApp(id, enabled);
    set({ apps });
  },

  async grantPermission(id) {
    const apps = await ipc.grantAppPermission(id);
    set({ apps });
  },

  async addExe(exePath) {
    const added = await ipc.addAppExe(exePath);
    const apps = await ipc.getApps();
    set({ apps });
    return added;
  },

  async updateSystemMode(patch) {
    const next = { ...get().systemMode, ...patch };
    const saved = await ipc.saveSystemMode(next);
    set({ systemMode: saved });
    return saved;
  },
}));
