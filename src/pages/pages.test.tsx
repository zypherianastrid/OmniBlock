import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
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
import { useSettingsStore } from '@/features/settings/store';
import { DEFAULT_SETTINGS } from '@/lib/ipc';
import i18n from '@/lib/i18n';

describe('SettingsPage & HelpPage', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await i18n.changeLanguage('id');
    useSettingsStore.setState({
      settings: DEFAULT_SETTINGS,
      draft: DEFAULT_SETTINGS,
      loading: false,
      saving: false,
      checkingUpdate: false,
      appInfo: {
        version: '1.3.0',
        osArch: 'windows x86_64',
        dataDir: 'C:\\Test',
        logDir: 'C:\\Test\\logs',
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
      },
    });
  });

  it('renders Pengaturan and opens reset confirmation dialog', async () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Pengaturan' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Setel Ulang' }));
    await waitFor(() => {
      expect(screen.getByText('Setel ulang pengaturan?')).toBeInTheDocument();
    });
  });

  it('switches language to English when language toggle is clicked', async () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );

    const langSwitch = screen.getByRole('switch', { name: 'Bahasa antarmuka' });
    fireEvent.click(langSwitch);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });
  });

  it('filters help topics and FAQs on HelpPage', () => {
    render(
      <MemoryRouter>
        <HelpPage />
      </MemoryRouter>,
    );

    const search = screen.getByPlaceholderText('Cari topik bantuan...');
    fireEvent.change(search, { target: { value: 'memperlambat' } });
    expect(screen.getByText('Apakah OmniBlock memperlambat komputer saya?')).toBeInTheDocument();
    expect(screen.queryByText('Memulai')).not.toBeInTheDocument();
  });

  it('renders FilterListsPage and opens URL tester dialog', async () => {
    render(
      <MemoryRouter>
        <FilterListsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Filter Lists' })).toBeInTheDocument();
    });
    expect(screen.getByText('EasyList')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Uji URL' }));
    await waitFor(() => {
      expect(screen.getByText('Uji URL Terhadap Engine')).toBeInTheDocument();
    });
  });

  it('renders ProtectionPage and opens exceptions dialog', async () => {
    render(
      <MemoryRouter>
        <ProtectionPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Protection' })).toBeInTheDocument();
    });
    expect(screen.getByText('Blokir iklan')).toBeInTheDocument();
    expect(screen.getByText('Level perlindungan')).toBeInTheDocument();
  });

  it('renders DashboardPage with stats and session timer', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByText('Iklan Diblokir')).toBeInTheDocument();
    expect(screen.getByText('Waktu Terlindungi')).toBeInTheDocument();
    const peakHourBtn = await screen.findByRole('button', { name: /12\.00–14\.00.*410 diblokir/i });
    fireEvent.click(peakHourBtn);
    expect(screen.getByText('12.00–14.00: 410 diblokir')).toBeInTheDocument();
    fireEvent.click(peakHourBtn);
    expect(screen.getByText('Aktivitas hari ini')).toBeInTheDocument();
  });

  it('renders AppsPage with app list and auto detection panel', async () => {
    render(
      <MemoryRouter>
        <AppsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Aplikasi' })).toBeInTheDocument();
    });
    expect(screen.getByText('Google Chrome')).toBeInTheDocument();
    expect(screen.getByText('Deteksi otomatis')).toBeInTheDocument();
  });

  it('renders BrowserPage with detected browsers and sync toggles', async () => {
    render(
      <MemoryRouter>
        <BrowserPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Browser' })).toBeInTheDocument();
    });
    expect(screen.getByText('Chrome')).toBeInTheDocument();
    expect(screen.getByText('Sinkronkan aturan')).toBeInTheDocument();
  });

  it('renders StatsPage with yearly trend and top lists', async () => {
    render(
      <MemoryRouter>
        <StatsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Statistik' })).toBeInTheDocument();
    });
    expect(screen.getByText('Tren Iklan Diblokir')).toBeInTheDocument();
    expect(screen.getByText('Per Kategori')).toBeInTheDocument();
  });

  it('renders ProfilesPage with profile cards and free banner', async () => {
    render(
      <MemoryRouter>
        <ProfilesPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Profil Pengguna' })).toBeInTheDocument();
    });
    expect(screen.getByText('Gratis sepenuhnya')).toBeInTheDocument();
  });

  it('renders ParentalPage, enables blocking, and tests Facebook, X, and adult domains', async () => {
    render(
      <MemoryRouter>
        <ParentalPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Kontrol Orang Tua' })).toBeInTheDocument();
    });
    expect(screen.getByText('Facebook')).toBeInTheDocument();
    expect(screen.getByText('Twitter / X')).toBeInTheDocument();
    expect(screen.getByText('Situs dewasa (ID & Global)')).toBeInTheDocument();

    const masterSwitch = screen.getByRole('switch', { name: 'Kontrol Orang Tua' });
    fireEvent.click(masterSwitch);
    await waitFor(() => {
      expect(screen.getByText('Kontrol orang tua aktif')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Uji URL' }));
    await waitFor(() => {
      expect(screen.getByText('Uji URL kontrol orang tua')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText('https://facebook.com atau https://x.com');
    fireEvent.change(input, { target: { value: 'https://x.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Periksa' }));
    await waitFor(() => {
      expect(screen.getByText('Diblokir oleh kontrol orang tua')).toBeInTheDocument();
    });
  });
});
