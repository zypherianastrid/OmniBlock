import { create } from 'zustand';
import { ipc, type YearlyStats } from '@/lib/ipc';

interface StatsState {
  year: number;
  stats: YearlyStats | null;
  loading: boolean;
  setYear: (year: number) => Promise<void>;
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  exportReport: (format: 'csv' | 'json') => Promise<string>;
  clearAll: () => Promise<void>;
}

export const useStatsStore = create<StatsState>((set, get) => ({
  year: new Date().getFullYear(),
  stats: null,
  loading: false,

  async init() {
    set({ loading: true });
    try {
      const stats = await ipc.getYearlyStats(get().year);
      set({ stats, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async refresh() {
    try {
      const stats = await ipc.getYearlyStats(get().year);
      set({ stats });
    } catch {
      // Abaikan kesalahan sementara saat polling realtime
    }
  },

  async setYear(year) {
    set({ year, loading: true });
    try {
      const stats = await ipc.getYearlyStats(year);
      set({ stats, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async exportReport(format) {
    return ipc.exportStatsReport(get().year, format);
  },

  async clearAll() {
    await ipc.clearStats();
    const stats = await ipc.getYearlyStats(get().year);
    set({ stats });
  },
}));
