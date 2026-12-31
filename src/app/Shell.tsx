import * as React from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  Aside,
  Avatar,
  Box,
  Button,
  CommandPalette,
  Dialog,
  DialogContent,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Header,
  Icon,
  IconButton,
  Main,
  Nav,
  Row,
  Section,
  OmniBlockLogo,
  Stack,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type CommandPaletteItem,
} from '@/ui';
import { cn } from '@/lib/cn';
import { isTauriRuntime } from '@/lib/ipc';
import { useSettingsStore } from '@/features/settings/store';
import { useAppsStore } from '@/features/apps/store';
import { useProtectionStore } from '@/features/protection/store';
import { useFiltersStore } from '@/features/filters/store';
import { useProfilesStore } from '@/features/profiles/store';
import { FAQ_ITEMS, HELP_TOPICS } from '@/features/help/helpData';

const EMPTY_DOMAINS: never[] = [];

export function Shell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const appInfo = useSettingsStore((s) => s.appInfo);
  const version = appInfo?.version ?? '1.3.0';
  const activeProfileId = appInfo?.activeProfile.id ?? '';
  const profileName = appInfo?.activeProfile.name ?? t('shell.profileName');
  const profileAvatar = appInfo?.activeProfile.avatar ?? '';
  const apps = useAppsStore((s) => s.apps);
  const topDomains = useProtectionStore((s) => s.stats?.topDomains) ?? EMPTY_DOMAINS;
  const filterLists = useFiltersStore((s) => s.lists);
  const { profiles, init: initProfiles, switchTo: switchProfile } = useProfilesStore();

  React.useEffect(() => {
    void initProfiles();
  }, [initProfiles]);

  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleMinimize = () => {
    if (isTauriRuntime()) {
      void getCurrentWindow().minimize();
    }
  };

  const handleMaximize = () => {
    if (isTauriRuntime()) {
      void getCurrentWindow().toggleMaximize();
    }
  };

  const handleClose = () => {
    if (isTauriRuntime()) {
      void getCurrentWindow().close();
    }
  };

  const menuNavItems = [
    {
      id: 'dashboard',
      path: '/dashboard',
      label: t('shell.nav.dashboard'),
      icon: 'dashboard' as const,
    },
    {
      id: 'protection',
      path: '/protection',
      label: t('shell.nav.protection'),
      icon: 'shield' as const,
    },
    {
      id: 'parental',
      path: '/parental',
      label: t('shell.nav.parental'),
      icon: 'lock' as const,
    },
    {
      id: 'apps',
      path: '/apps',
      label: t('shell.nav.apps'),
      icon: 'apps' as const,
    },
    {
      id: 'browser',
      path: '/browser',
      label: t('shell.nav.browser'),
      icon: 'globe' as const,
    },
    {
      id: 'filter-lists',
      path: '/filter-lists',
      label: t('shell.nav.filterLists'),
      icon: 'filter-lines' as const,
    },
    {
      id: 'stats',
      path: '/stats',
      label: t('shell.nav.stats'),
      icon: 'stats' as const,
    },
  ];

  const generalNavItems = [
    { id: 'settings', path: '/settings', label: t('shell.nav.settings'), icon: 'settings' as const },
    { id: 'help', path: '/help', label: t('shell.nav.help'), icon: 'help' as const },
    { id: 'profiles', path: '/profiles', label: t('shell.nav.profiles'), icon: 'users' as const },
  ];

  const lang = i18n.language === 'en' ? 'en' : 'id';

  const commandItems = React.useMemo<CommandPaletteItem[]>(() => {
    const pages: CommandPaletteItem[] = [
      {
        id: 'page-dashboard',
        label: t('shell.nav.dashboard'),
        group: t('shell.searchGroupPages'),
        description: t('dashboard.subtitle'),
        onSelect: () => navigate('/dashboard'),
      },
      {
        id: 'page-protection',
        label: t('shell.nav.protection'),
        group: t('shell.searchGroupPages'),
        description: t('protectionPage.subtitle'),
        onSelect: () => navigate('/protection'),
      },
      {
        id: 'page-parental',
        label: t('shell.nav.parental'),
        group: t('shell.searchGroupPages'),
        description: t('parentalPage.subtitle'),
        onSelect: () => navigate('/parental'),
      },
      {
        id: 'page-apps',
        label: t('shell.nav.apps'),
        group: t('shell.searchGroupPages'),
        description: t('appsPage.subtitle'),
        onSelect: () => navigate('/apps'),
      },
      {
        id: 'page-browser',
        label: t('shell.nav.browser'),
        group: t('shell.searchGroupPages'),
        description: t('browserPage.subtitle'),
        onSelect: () => navigate('/browser'),
      },
      {
        id: 'page-filter-lists',
        label: t('shell.nav.filterLists'),
        group: t('shell.searchGroupPages'),
        description: t('filters.subtitle'),
        onSelect: () => navigate('/filter-lists'),
      },
      {
        id: 'page-stats',
        label: t('shell.nav.stats'),
        group: t('shell.searchGroupPages'),
        description: t('statsPage.subtitle'),
        onSelect: () => navigate('/stats'),
      },
      {
        id: 'page-settings',
        label: t('shell.nav.settings'),
        group: t('shell.searchGroupPages'),
        description: t('settings.subtitle'),
        onSelect: () => navigate('/settings'),
      },
      {
        id: 'page-help',
        label: t('shell.nav.help'),
        group: t('shell.searchGroupPages'),
        description: t('help.subtitle'),
        onSelect: () => navigate('/help'),
      },
      {
        id: 'page-profiles',
        label: t('shell.nav.profiles'),
        group: t('shell.searchGroupPages'),
        description: t('profilesPage.subtitle'),
        onSelect: () => navigate('/profiles'),
      },
    ];

    const filterItems: CommandPaletteItem[] = [
      {
        id: 'filter-custom-rules',
        label: t('filters.customRulesTitle'),
        group: t('shell.nav.filterLists'),
        description: t('filters.subtitle'),
        onSelect: () => navigate('/filter-lists'),
      },
      {
        id: 'filter-import',
        label: t('filters.importList'),
        group: t('shell.nav.filterLists'),
        onSelect: () => navigate('/filter-lists'),
      },
    ];

    const settingsItems: CommandPaletteItem[] = [
      {
        id: 'set-startup',
        label: t('settings.general.startup'),
        group: t('shell.searchGroupSettings'),
        onSelect: () => navigate('/settings'),
      },
      {
        id: 'set-notifications',
        label: t('settings.general.notifications'),
        group: t('shell.searchGroupSettings'),
        onSelect: () => navigate('/settings'),
      },
      {
        id: 'set-silent',
        label: t('settings.general.silentMode'),
        group: t('shell.searchGroupSettings'),
        onSelect: () => navigate('/settings'),
      },
      {
        id: 'set-language',
        label: t('settings.general.language'),
        group: t('shell.searchGroupSettings'),
        onSelect: () => navigate('/settings'),
      },
      {
        id: 'set-theme',
        label: t('settings.updates.title'),
        group: t('shell.searchGroupSettings'),
        onSelect: () => navigate('/settings'),
      },
    ];

    const helpItems: CommandPaletteItem[] = [
      ...HELP_TOPICS.map((topic) => ({
        id: `topic-${topic.id}`,
        label: t(topic.titleKey),
        group: t('shell.searchGroupHelp'),
        description: t(topic.descKey),
        onSelect: () => navigate(`/help?topic=${topic.id}`),
      })),
      ...FAQ_ITEMS.map((faq) => ({
        id: faq.id,
        label: faq.question[lang],
        group: t('shell.searchGroupHelp'),
        onSelect: () => navigate(`/help?q=${encodeURIComponent(faq.question[lang])}`),
      })),
    ];

    const dynamicItems: CommandPaletteItem[] = [
      ...apps.slice(0, 60).map((app) => ({
        id: `app-${app.id}`,
        label: app.name,
        group: t('shell.nav.apps'),
        description: app.exeName,
        onSelect: () => navigate('/apps'),
      })),
      ...topDomains.slice(0, 30).map((dom) => ({
        id: `dom-${dom.domain}`,
        label: dom.domain,
        group: t('dashboard.topDomainsTitle'),
        description: `${dom.count}`,
        onSelect: () => navigate('/stats'),
      })),
      ...filterLists.map((fl) => ({
        id: `fl-${fl.id}`,
        label: fl.name,
        group: t('shell.nav.filterLists'),
        description: fl.description,
        onSelect: () => navigate('/filter-lists'),
      })),
    ];

    return [...pages, ...dynamicItems, ...filterItems, ...settingsItems, ...helpItems];
  }, [t, navigate, lang, apps, topDomains, filterLists]);

  const renderSidebarBody = (onNavigateItem?: () => void) => (
    <Aside>
      <Box className="mt-0 mb-[6px] px-[14px] text-[11px] font-semibold tracking-[0.08em] text-[#6B6B78] dark:text-[#9698AE]">
        {t('shell.menu')}
      </Box>
      <Nav className="flex flex-col gap-[2px]">
        {menuNavItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Button
              key={item.id}
              variant="ghost"
              noMotion
              onClick={() => {
                navigate(item.path);
                onNavigateItem?.();
              }}
              className={cn(
                'relative h-[40px] w-full justify-start gap-[12px] rounded-[12px] px-[14px] text-[14px] font-medium text-[#6B6B78] transition-colors duration-150 hover:bg-white/65 hover:text-[#14121F] dark:text-[#9698AE] dark:hover:bg-[#1E2030]/75 dark:hover:text-[#F2F2F8]',
                active &&
                  'font-semibold text-white hover:bg-transparent hover:text-white dark:text-white dark:hover:bg-transparent dark:hover:text-white',
              )}
            >
              {active && (
                <motion.span
                  layoutId={onNavigateItem ? 'drawer-active-pill' : 'sidebar-active-pill'}
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-[12px] bg-[#5B3FD9]"
                />
              )}
              <Icon
                name={item.icon}
                size={18}
                className={cn(
                  'relative z-10',
                  active ? 'text-white' : 'text-current',
                )}
              />
              <Text className={cn('relative z-10', active && 'text-white')}>{item.label}</Text>
            </Button>
          );
        })}
      </Nav>

      <Box className="mt-[14px] mb-[6px] px-[14px] text-[11px] font-semibold tracking-[0.08em] text-[#6B6B78] dark:text-[#9698AE]">
        {t('shell.general')}
      </Box>
      <Nav className="flex flex-col gap-[2px]">
        {generalNavItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Button
              key={item.id}
              variant="ghost"
              noMotion
              onClick={() => {
                navigate(item.path);
                onNavigateItem?.();
              }}
              className={cn(
                'relative h-[40px] w-full justify-start gap-[12px] rounded-[12px] px-[14px] text-[14px] font-medium text-[#6B6B78] transition-colors duration-150 hover:bg-white/65 hover:text-[#14121F] dark:text-[#9698AE] dark:hover:bg-[#1E2030]/75 dark:hover:text-[#F2F2F8]',
                active &&
                  'font-semibold text-white hover:bg-transparent hover:text-white dark:text-white dark:hover:bg-transparent dark:hover:text-white',
              )}
            >
              {active && (
                <motion.span
                  layoutId={onNavigateItem ? 'drawer-active-pill' : 'sidebar-active-pill'}
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-[12px] bg-[#5B3FD9]"
                />
              )}
              <Icon
                name={item.icon}
                size={18}
                className={cn(
                  'relative z-10',
                  active ? 'text-white' : 'text-current',
                )}
              />
              <Text className={cn('relative z-10', active && 'text-white')}>{item.label}</Text>
            </Button>
          );
        })}
      </Nav>

      <Box className="mt-auto flex items-center gap-[10px] rounded-[14px] bg-white p-[12px_14px] leading-[1.35] dark:bg-[#1E2030]">
        <OmniBlockLogo size={28} />
        <Box>
          <Box className="text-[12px] font-bold text-[#14121F] dark:text-[#F2F2F8]">
            OmniBlock
          </Box>
          <Box className="text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('shell.versionLabel', { version })}
          </Box>
        </Box>
      </Box>
    </Aside>
  );

  return (
    <TooltipProvider delayDuration={250}>
      <Box className="relative flex h-full w-full gap-[12px] bg-white p-[40px_12px_12px] text-[#14121F] sm:gap-[16px] sm:p-[40px_16px_16px] lg:p-[40px_24px_24px] dark:bg-[#0E1018] dark:text-[#F2F2F8]">
        {/* Custom 32px Titlebar */}
        <Box className="absolute top-0 right-0 left-0 z-50 flex h-[32px] items-center bg-white select-none dark:bg-[#0E1018]">
          <Box
            tauriDragRegion
            onDoubleClick={handleMaximize}
            className="h-full flex-1"
          />
          <Row className="relative z-10 h-[32px] gap-0">
            <Button
              size="titlebar"
              variant="ghost"
              aria-label={t('shell.titlebar.minimize')}
              onClick={handleMinimize}
              className="text-[#14121F] hover:bg-[#F4F4F6] dark:text-[#F2F2F8] dark:hover:bg-[#1E2030]"
            >
              <Icon name="minimize" size={10} />
            </Button>
            <Button
              size="titlebar"
              variant="ghost"
              aria-label={t('shell.titlebar.maximize')}
              onClick={handleMaximize}
              className="text-[#14121F] hover:bg-[#F4F4F6] dark:text-[#F2F2F8] dark:hover:bg-[#1E2030]"
            >
              <Icon name="maximize" size={10} />
            </Button>
            <Button
              size="titlebar"
              variant="ghost"
              aria-label={t('shell.titlebar.close')}
              onClick={handleClose}
              className="text-[#14121F] hover:bg-[#E81123] hover:text-white dark:text-[#F2F2F8] dark:hover:bg-[#E81123]"
            >
              <Icon name="close" size={10} />
            </Button>
          </Row>
        </Box>

        {/* Desktop Sidebar 220px */}
        <Stack className="hidden w-[220px] flex-none gap-[16px] lg:flex">
          <Box className="flex h-[60px] flex-none items-center gap-[8px] rounded-[20px] bg-[#F4F4F6] px-[20px] text-[22px] font-extrabold tracking-[-0.03em] text-[#1B0F66] dark:bg-[#161824] dark:text-[#EDE9FF]">
            <OmniBlockLogo size={28} />
            <Text className="whitespace-nowrap">OmniBlock</Text>
          </Box>

          {renderSidebarBody()}
        </Stack>

        {/* Main column */}
        <Main>
          <Header>
            <IconButton
              aria-label={t('shell.menu')}
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
              className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[12px] bg-white text-[#14121F] lg:hidden dark:bg-[#1E2030] dark:text-[#F2F2F8]"
            >
              <Icon name="menu" size={18} />
            </IconButton>

            <Button
              variant="surface"
              noMotion
              onClick={() => setPaletteOpen(true)}
              className="h-[38px] min-w-0 flex-1 justify-start gap-[10px] rounded-[12px] px-[12px] text-[12px] font-normal text-[#6B6B78] hover:bg-white sm:h-[40px] sm:max-w-[340px] sm:px-[14px] dark:text-[#9698AE]"
            >
              <Icon
                name="search"
                size={16}
                className="text-[#14121F] dark:text-[#F2F2F8]"
              />
              <Text className="truncate">{t('shell.searchPlaceholder')}</Text>
            </Button>

            <Box className="hidden flex-1 sm:block" />

            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      noMotion
                      aria-label={profileName}
                      className="h-[40px] w-[40px] flex-none rounded-full p-0 hover:bg-transparent focus-visible:ring-2 focus-visible:ring-[#5B3FD9] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#161824]"
                    >
                      <Avatar
                        initials={profileName.slice(0, 1).toUpperCase()}
                        src={profileAvatar}
                        alt={profileName}
                        className="h-[40px] w-[40px] rounded-full text-[14px]"
                      />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="end">
                  {profileName}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="min-w-[200px]">
                {profiles.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onClick={() => void switchProfile(p.id)}
                    className="justify-between gap-[10px]"
                  >
                    <Row className="min-w-0 gap-[8px]">
                      <Avatar
                        initials={p.name.slice(0, 1).toUpperCase()}
                        src={p.avatar}
                        alt={p.name}
                        className="h-[24px] w-[24px] rounded-full text-[10px]"
                      />
                      <Text
                        className={cn(
                          'truncate',
                          p.id === activeProfileId && 'font-semibold text-[#5B3FD9] dark:text-[#A896FF]',
                        )}
                      >
                        {p.name}
                      </Text>
                    </Row>
                    {p.id === activeProfileId && (
                      <Icon name="check" size={13} className="text-[#5B3FD9] dark:text-[#A896FF]" />
                    )}
                  </DropdownMenuItem>
                ))}
                {profiles.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem onClick={() => navigate('/profiles')}>
                  <Icon name="users" size={14} />
                  <Text>{t('shell.nav.profiles')}</Text>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </Header>

          <Section>
            <Box className="flex min-h-0 flex-1 flex-col gap-[16px] lg:gap-[24px]">
              {children}
            </Box>
          </Section>
        </Main>

        {/* Mobile / Tablet Slide-over Navigation Drawer */}
        <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <DialogContent className="top-0 left-0 flex h-[100dvh] max-h-[100dvh] w-[min(280px,82dvw)] max-w-none translate-x-0 translate-y-0 flex-col gap-[12px] rounded-none rounded-r-[20px] bg-white p-[16px] dark:bg-[#0E1018]">
            <DialogTitle className="sr-only">{t('shell.menu')}</DialogTitle>
            <Row className="h-[52px] flex-none justify-between rounded-[16px] bg-[#F4F4F6] px-[16px] dark:bg-[#161824]">
              <Row className="gap-[8px] text-[21px] font-extrabold tracking-[-0.03em] text-[#1B0F66] dark:text-[#EDE9FF]">
                <OmniBlockLogo size={26} />
                <Text className="whitespace-nowrap">OmniBlock</Text>
              </Row>
              <IconButton
                size="sm"
                variant="ghost"
                aria-label={t('help.close')}
                onClick={() => setMobileNavOpen(false)}
                className="h-[32px] w-[32px] p-0"
              >
                <Icon name="close" size={12} />
              </IconButton>
            </Row>
            <Box className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {renderSidebarBody(() => setMobileNavOpen(false))}
            </Box>
          </DialogContent>
        </Dialog>

        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          placeholder={t('shell.searchPlaceholder')}
          emptyLabel={t('shell.searchEmpty')}
          items={commandItems}
        />
      </Box>
    </TooltipProvider>
  );
}
