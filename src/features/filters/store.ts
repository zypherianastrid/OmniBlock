import { create } from 'zustand';
import {
  ipc,
  type CustomRulesValidation,
  type FilterListEntry,
  type UpdateListSummary,
  type UrlTestResult,
} from '@/lib/ipc';

interface FiltersState {
  lists: FilterListEntry[];
  customRules: string;
  validation: CustomRulesValidation;
  loading: boolean;
  updating: boolean;
  savingRules: boolean;
  init: () => Promise<void>;
  refreshLists: () => Promise<void>;
  toggleList: (id: string, enabled: boolean) => Promise<void>;
  updateAll: () => Promise<UpdateListSummary>;
  importFromUrl: (name: string, description: string, url: string) => Promise<FilterListEntry>;
  importFromFile: (name: string, description: string, filePath: string) => Promise<FilterListEntry>;
  setCustomRulesText: (text: string) => Promise<void>;
  saveCustomRules: () => Promise<CustomRulesValidation>;
  testUrl: (url: string, sourceUrl: string, requestType: string) => Promise<UrlTestResult>;
}

const EMPTY_VALIDATION: CustomRulesValidation = {
  ruleCount: 0,
  exceptionCount: 0,
  commentCount: 0,
  valid: true,
  errors: [],
};

let validateDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export const useFiltersStore = create<FiltersState>((set, get) => ({
  lists: [],
  customRules: '',
  validation: EMPTY_VALIDATION,
  loading: false,
  updating: false,
  savingRules: false,

  async init() {
    set({ loading: true });
    try {
      const [lists, customRules] = await Promise.all([
        ipc.getFilterLists(),
        ipc.getCustomRules(),
      ]);
      const validation = await ipc.validateRules(customRules);
      set({ lists, customRules, validation, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async refreshLists() {
    try {
      const lists = await ipc.getFilterLists();
      set({ lists });
    } catch {
      // Abaikan kesalahan sementara saat polling realtime
    }
  },

  async toggleList(id, enabled) {
    const updated = await ipc.toggleFilterList(id, enabled);
    set({ lists: updated });
  },

  async updateAll() {
    set({ updating: true });
    try {
      const summary = await ipc.updateAllFilterLists();
      const lists = await ipc.getFilterLists();
      set({ lists, updating: false });
      return summary;
    } catch (err) {
      set({ updating: false });
      throw err;
    }
  },

  async importFromUrl(name, description, url) {
    const entry = await ipc.importFilterListUrl(name, description, url);
    const lists = await ipc.getFilterLists();
    set({ lists });
    return entry;
  },

  async importFromFile(name, description, filePath) {
    const entry = await ipc.importFilterListFile(name, description, filePath);
    const lists = await ipc.getFilterLists();
    set({ lists });
    return entry;
  },

  async setCustomRulesText(text) {
    // [OPTIMASI-8] Debounce validasi aturan kustom 180ms agar pengetikan tidak membanjiri IPC.
    set({ customRules: text });
    if (validateDebounceTimer) {
      clearTimeout(validateDebounceTimer);
    }
    validateDebounceTimer = setTimeout(() => {
      void ipc.validateRules(text).then((validation) => {
        if (get().customRules === text) {
          set({ validation });
        }
      });
    }, 180);
  },

  async saveCustomRules() {
    set({ savingRules: true });
    try {
      const validation = await ipc.saveCustomRules(get().customRules);
      set({ validation, savingRules: false });
      return validation;
    } catch (err) {
      set({ savingRules: false });
      throw err;
    }
  },

  async testUrl(url, sourceUrl, requestType) {
    return ipc.testFilterUrl(url, sourceUrl, requestType);
  },
}));
