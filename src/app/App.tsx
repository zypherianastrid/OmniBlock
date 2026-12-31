import * as React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { MotionConfig } from 'motion/react';
import { Toaster, toast } from 'sonner';
import { listen } from '@tauri-apps/api/event';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { Shell } from '@/app/Shell';
import { SettingsPage } from '@/pages/SettingsPage';
import { HelpPage } from '@/pages/HelpPage';
import { FilterListsPage } from '@/pages/FilterListsPage';
import { ProtectionPage } from '@/pages/ProtectionPage';
import { ParentalPage } from '@/pages/ParentalPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { AppsPage } from '@/pages/AppsPage';
import { BrowserPage } from '@/pages/BrowserPage';
import { StatsPage } from '@/pages/StatsPage';
import { ProfilesPage } from '@/pages/ProfilesPage';
import { applyTheme, useSettingsStore } from '@/features/settings/store';
import { useProtectionStore } from '@/features/protection/store';
import { useAppsStore } from '@/features/apps/store';
import { useStatsStore } from '@/features/stats/store';
import { useFiltersStore } from '@/features/filters/store';
import { useParentalStore } from '@/features/parental/store';
import { isTauriRuntime, type UpdateCheckResult } from '@/lib/ipc';

function useGlobalRealtimeSync() {
  React.useEffect(() => {
    let debounceTimer: number | null = null;
    let disposed = false;

    const syncLive = (includeConfig = false) => {
      if (disposed || document.visibilityState === 'hidden') return;
      if (includeConfig) {
        void useProtectionStore.getState().refreshAll();
      } else {
        void useProtectionStore.getState().refreshStats();
      }
      void useAppsStore.getState().refresh();
      void useStatsStore.getState().refresh();
    };

    const scheduleSync = () => {
      if (debounceTimer !== null) return;
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        syncLive(false);
      }, 250);
    };

    // Polling ringan tiap 2 detik agar seluruh tab (Dashboard, Statistik, Aplikasi, Protection) selalu realtime
    const fastPoll = window.setInterval(() => {
      syncLive(false);
    }, 2000);
    const configPoll = window.setInterval(() => {
      syncLive(true);
    }, 6000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncLive(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    const unlisteners: Array<() => void> = [];
    if (isTauriRuntime()) {
      void listen('stats-updated', scheduleSync).then((fn) => {
        if (disposed) fn();
        else unlisteners.push(fn);
      });
      void listen('filters-updated', () => {
        if (!disposed) {
          void useFiltersStore.getState().refreshLists();
          scheduleSync();
        }
      }).then((fn) => {
        if (disposed) fn();
        else unlisteners.push(fn);
      });
      void listen('parental-updated', () => {
        if (!disposed) {
          void useParentalStore.getState().refresh();
          scheduleSync();
        }
      }).then((fn) => {
        if (disposed) fn();
        else unlisteners.push(fn);
      });
      void listen<UpdateCheckResult>('omniblock://update-available', (event) => {
        if (!disposed && event.payload) {
          useSettingsStore.getState().setUpdateResult(event.payload);
          if (event.payload.latestVersion) {
            toast.info(`OmniBlock v${event.payload.latestVersion} tersedia`);
          }
        }
      }).then((fn) => {
        if (disposed) fn();
        else unlisteners.push(fn);
      });
    }

    return () => {
      disposed = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      window.clearInterval(fastPoll);
      window.clearInterval(configPoll);
      document.removeEventListener('visibilitychange', onVisible);
      for (const fn of unlisteners) fn();
    };
  }, []);
}

export function App() {
  const init = useSettingsStore((s) => s.init);
  const theme = useSettingsStore((s) => s.draft.theme);
  useGlobalRealtimeSync();

  React.useEffect(() => {
    void init();
  }, [init]);

  React.useEffect(() => {
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <HashRouter>
          <Shell>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/protection" element={<ProtectionPage />} />
              <Route path="/parental" element={<ParentalPage />} />
              <Route path="/apps" element={<AppsPage />} />
              <Route path="/browser" element={<BrowserPage />} />
              <Route path="/filter-lists" element={<FilterListsPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/profiles" element={<ProfilesPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Shell>
          <Toaster position="bottom-right" richColors />
        </HashRouter>
      </ErrorBoundary>
    </MotionConfig>
  );
}
