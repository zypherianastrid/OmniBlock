import { create } from 'zustand';
import {
  ipc,
  type ParentalConfigInput,
  type ParentalListSyncSummary,
  type ParentalStateSnapshot,
  type ParentalUrlCheckResult,
} from '@/lib/ipc';

interface ParentalStoreState {
  snapshot: ParentalStateSnapshot | null;
  loading: boolean;
  syncing: boolean;
  saving: boolean;
  unlockedPin: string | null;
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  saveConfig: (patch: Partial<ParentalConfigInput>) => Promise<ParentalStateSnapshot>;
  toggleList: (id: string, enabled: boolean) => Promise<ParentalStateSnapshot>;
  updateAllLists: () => Promise<ParentalListSyncSummary>;
  importFromUrl: (payload: {
    name: string;
    region: 'id' | 'global';
    description: string;
    url: string;
  }) => Promise<void>;
  importFromFile: (payload: {
    name: string;
    region: 'id' | 'global';
    description: string;
    filePath: string;
  }) => Promise<void>;
  deleteList: (id: string) => Promise<void>;
  verifyAndUnlock: (pin: string) => Promise<boolean>;
  lockSession: () => void;
  setPin: (currentPin: string | null, newPin: string) => Promise<void>;
  removePin: (currentPin: string) => Promise<void>;
  testUrl: (url: string) => Promise<ParentalUrlCheckResult>;
}

export const useParentalStore = create<ParentalStoreState>((set, get) => ({
  snapshot: null,
  loading: false,
  syncing: false,
  saving: false,
  unlockedPin: null,

  async init() {
    set({ loading: true });
    try {
      const snapshot = await ipc.getParentalState();
      set({ snapshot, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async refresh() {
    try {
      const snapshot = await ipc.getParentalState();
      set({ snapshot });
    } catch {
      // Abaikan kegagalan polling sementara
    }
  },

  async saveConfig(patch) {
    const cur = get().snapshot?.config;
    if (!cur) {
      throw new Error('Konfigurasi parental belum dimuat');
    }
    set({ saving: true });
    try {
      const next: ParentalConfigInput = {
        enabled: patch.enabled ?? cur.enabled,
        blockFacebook: patch.blockFacebook ?? cur.blockFacebook,
        blockTwitterX: patch.blockTwitterX ?? cur.blockTwitterX,
        blockAdult: patch.blockAdult ?? cur.blockAdult,
        customBlockDomains: patch.customBlockDomains ?? cur.customBlockDomains,
        allowDomains: patch.allowDomains ?? cur.allowDomains,
      };
      const snapshot = await ipc.saveParentalConfig(next, get().unlockedPin);
      set({ snapshot, saving: false });
      return snapshot;
    } catch (err) {
      set({ saving: false });
      throw err;
    }
  },

  async toggleList(id, enabled) {
    const snapshot = await ipc.toggleParentalList(id, enabled, get().unlockedPin);
    set({ snapshot });
    return snapshot;
  },

  async updateAllLists() {
    set({ syncing: true });
    try {
      const summary = await ipc.updateAllParentalLists();
      const snapshot = await ipc.getParentalState();
      set({ snapshot, syncing: false });
      return summary;
    } catch (err) {
      set({ syncing: false });
      throw err;
    }
  },

  async importFromUrl(payload) {
    await ipc.importParentalListUrl({ ...payload, pin: get().unlockedPin });
    const snapshot = await ipc.getParentalState();
    set({ snapshot });
  },

  async importFromFile(payload) {
    await ipc.importParentalListFile({ ...payload, pin: get().unlockedPin });
    const snapshot = await ipc.getParentalState();
    set({ snapshot });
  },

  async deleteList(id) {
    const snapshot = await ipc.deleteParentalList(id, get().unlockedPin);
    set({ snapshot });
  },

  async verifyAndUnlock(pin) {
    const ok = await ipc.verifyParentalPin(pin);
    if (ok) {
      set({ unlockedPin: pin.trim() });
    }
    return ok;
  },

  lockSession() {
    set({ unlockedPin: null });
  },

  async setPin(currentPin, newPin) {
    await ipc.setParentalPin(currentPin, newPin);
    const snapshot = await ipc.getParentalState();
    set({ snapshot, unlockedPin: newPin.trim() });
  },

  async removePin(currentPin) {
    await ipc.removeParentalPin(currentPin);
    const snapshot = await ipc.getParentalState();
    set({ snapshot, unlockedPin: null });
  },

  async testUrl(url) {
    return ipc.testParentalUrl(url);
  },
}));
