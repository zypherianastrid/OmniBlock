import { create } from 'zustand';
import {
  ipc,
  type CaStatus,
  type DashboardStats,
  type ExceptionEntry,
  type ProtectionConfig,
} from '@/lib/ipc';

interface ProtectionState {
  config: ProtectionConfig;
  exceptions: ExceptionEntry[];
  stats: DashboardStats | null;
  caStatus: CaStatus | null;
  loading: boolean;
  init: () => Promise<void>;
  refreshStats: () => Promise<void>;
  refreshAll: () => Promise<void>;
  updateConfig: (patch: Partial<ProtectionConfig>) => Promise<ProtectionConfig>;
  pause: (minutes: number | null) => Promise<void>;
  resume: () => Promise<void>;
  addException: (module: string, domain: string) => Promise<void>;
  removeException: (id: number) => Promise<void>;
  installCa: () => Promise<void>;
  removeCa: () => Promise<void>;
}

const DEFAULT_CONFIG: ProtectionConfig = {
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

export const useProtectionStore = create<ProtectionState>((set, get) => ({
  config: DEFAULT_CONFIG,
  exceptions: [],
  stats: null,
  caStatus: null,
  loading: false,

  async init() {
    set({ loading: true });
    try {
      const [config, exceptions, stats, caStatus] = await Promise.all([
        ipc.getProtectionConfig(),
        ipc.getExceptions(),
        ipc.getDashboardStats(),
        ipc.getCaStatus(),
      ]);
      set({ config, exceptions, stats, caStatus, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async refreshStats() {
    try {
      const stats = await ipc.getDashboardStats();
      set({ stats });
    } catch {
      // Abaikan kesalahan jaringan/IPC sementara saat polling realtime
    }
  },

  async refreshAll() {
    try {
      const [config, exceptions, stats, caStatus] = await Promise.all([
        ipc.getProtectionConfig(),
        ipc.getExceptions(),
        ipc.getDashboardStats(),
        ipc.getCaStatus(),
      ]);
      set({ config, exceptions, stats, caStatus });
    } catch {
      // Abaikan kesalahan sementara saat polling realtime
    }
  },

  async updateConfig(patch) {
    const next = { ...get().config, ...patch };
    const saved = await ipc.saveProtectionConfig(next);
    const caStatus = await ipc.getCaStatus();
    set({ config: saved, caStatus });
    return saved;
  },

  async pause(minutes) {
    const saved = await ipc.pauseProtection(minutes);
    const caStatus = await ipc.getCaStatus();
    set({ config: saved, caStatus });
  },

  async resume() {
    const saved = await ipc.resumeProtection();
    const caStatus = await ipc.getCaStatus();
    set({ config: saved, caStatus });
  },

  async addException(module, domain) {
    const exceptions = await ipc.addException(module, domain);
    set({ exceptions });
  },

  async removeException(id) {
    const exceptions = await ipc.removeException(id);
    set({ exceptions });
  },

  async installCa() {
    const caStatus = await ipc.installCaCert();
    set({ caStatus });
  },

  async removeCa() {
    const caStatus = await ipc.removeCaCert();
    set({ caStatus });
  },
}));
