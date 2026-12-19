import { create } from 'zustand';
import { ipc, type Profile } from '@/lib/ipc';
import { useSettingsStore } from '@/features/settings/store';

interface ProfilesState {
  profiles: Profile[];
  loading: boolean;
  init: () => Promise<void>;
  create: (name: string, scopeLabel: string, level: string) => Promise<Profile>;
  update: (profile: Profile) => Promise<Profile>;
  remove: (id: string) => Promise<void>;
  switchTo: (id: string) => Promise<Profile>;
}

export const useProfilesStore = create<ProfilesState>((set) => ({
  profiles: [],
  loading: false,

  async init() {
    set({ loading: true });
    try {
      const profiles = await ipc.getProfiles();
      set({ profiles, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  async create(name, scopeLabel, level) {
    const created = await ipc.createProfile(name, scopeLabel, level);
    const profiles = await ipc.getProfiles();
    set({ profiles });
    return created;
  },

  async update(profile) {
    const updated = await ipc.updateProfile(profile);
    const profiles = await ipc.getProfiles();
    set({ profiles });
    await useSettingsStore.getState().init();
    return updated;
  },

  async remove(id) {
    const profiles = await ipc.deleteProfile(id);
    set({ profiles });
    await useSettingsStore.getState().init();
  },

  async switchTo(id) {
    const active = await ipc.switchProfile(id);
    await useSettingsStore.getState().init();
    const profiles = await ipc.getProfiles();
    set({ profiles });
    return active;
  },
}));
