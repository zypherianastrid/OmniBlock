import * as React from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Grid,
  Heading,
  HourlyActivityBars,
  Icon,
  IconButton,
  PillBarChartCard,
  RatioBreakdownCard,
  Row,
  ScrollableAppsListCard,
  ScrollableDomainsListCard,
  SparkBars,
  Stack,
  Switch,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/ui';
import { cn } from '@/lib/cn';
import { useProtectionStore } from '@/features/protection/store';
import { useAppsStore } from '@/features/apps/store';

function formatBytes(bytes: number, locale: string): string {
  if (bytes <= 0) return '0 MB';
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.max(1, Math.round(kb)))} KB`;
  }
  const mb = kb / 1024;
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(1)} GB`;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mb)} MB`;
}

function formatHms(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { config, stats, init, pause, resume } = useProtectionStore();
  const { apps, systemMode, init: initApps, updateSystemMode } = useAppsStore();

  const [elapsed, setElapsed] = React.useState(0);
  const [scopeOpen, setScopeOpen] = React.useState(false);
  const [selectedHourIdx, setSelectedHourIdx] = React.useState<number | null>(null);
  const timerAnchorRef = React.useRef<{
    baseSec: number;
    capturedAtMs: number;
    sessionNumber: number;
    active: boolean;
  } | null>(null);

  React.useEffect(() => {
    void init();
    void initApps();
  }, [init, initApps]);

  const isActive = config.enabled && config.pausedUntil === null;

  React.useEffect(() => {
    if (!stats) return;
    const now = performance.now();
    const serverSec = Math.max(0, Math.floor(stats.sessionElapsedSeconds));
    const prev = timerAnchorRef.current;

    if (!isActive) {
      timerAnchorRef.current = {
        baseSec: serverSec,
        capturedAtMs: now,
        sessionNumber: stats.sessionNumber,
        active: false,
      };
      setElapsed(serverSec);
      return;
    }

    if (!prev || prev.sessionNumber !== stats.sessionNumber || !prev.active) {
      timerAnchorRef.current = {
        baseSec: serverSec,
        capturedAtMs: now,
        sessionNumber: stats.sessionNumber,
        active: true,
      };
      setElapsed(serverSec);
      return;
    }

    const expected = prev.baseSec + Math.floor((now - prev.capturedAtMs) / 1000);
    // Hanya kalibrasi ulang jika selisih >= 2 detik agar latency IPC / pemotongan detik
    // dari polling realtime tidak membuat angka detik meloncat maju atau mundur.
    if (Math.abs(serverSec - expected) >= 2) {
      timerAnchorRef.current = {
        baseSec: serverSec,
        capturedAtMs: now,
        sessionNumber: stats.sessionNumber,
        active: true,
      };
      setElapsed(serverSec);
    }
  }, [stats, isActive]);

  React.useEffect(() => {
    if (!isActive) return;
    const timer = window.setInterval(() => {
      const anchor = timerAnchorRef.current;
      if (!anchor || !anchor.active) return;
      const next = anchor.baseSec + Math.floor((performance.now() - anchor.capturedAtMs) / 1000);
      setElapsed((prev) => (prev === next ? prev : next));
    }, 250);
    return () => {
      window.clearInterval(timer);
    };
  }, [isActive]);

  const locale = i18n.language === 'en' ? 'en-US' : 'id-ID';
  const nf = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const weekly = stats?.weekly ?? [
    { dayLabel: 'Sen', blockedCount: 0 },
    { dayLabel: 'Sel', blockedCount: 0 },
    { dayLabel: 'Rab', blockedCount: 0 },
    { dayLabel: 'Kam', blockedCount: 0 },
    { dayLabel: 'Jum', blockedCount: 0 },
    { dayLabel: 'Sab', blockedCount: 0 },
    { dayLabel: 'Min', blockedCount: 0 },
  ];
  const topDomains = stats?.topDomains ?? [];
  const protectedAppsList = React.useMemo(
    () =>
      apps
        .slice()
        .sort((a, b) => Number(b.enabled) - Number(a.enabled) || b.blockedCount - a.blockedCount),
    [apps],
  );

  const ratio = stats?.ratio ?? {
    adsPct: 0,
    trackersPct: 0,
    malwarePct: 0,
    allowedPct: 0,
    totalBlockedPct: 0,
  };

  const currentHourSlotIdx = Math.floor(new Date().getHours() / 2);
  const hourlyBarItems = React.useMemo(() => {
    const rawSlots =
      stats?.hourlySlots && stats.hourlySlots.length === 12
        ? stats.hourlySlots
        : (stats?.hourlyActivity ?? Array.from({ length: 12 }, () => 0)).map((pct, idx) => {
            const startHr = idx * 2;
            const endHr = startHr + 2;
            const label = `${String(startHr).padStart(2, '0')}.00–${String(endHr).padStart(2, '0')}.00`;
            return {
              slotLabel: label,
              blockedCount: pct > 0 ? pct : 0,
              allowedCount: 0,
              bytesSaved: 0,
              pct,
            };
          });

    return rawSlots.map((slot, idx) => {
      const slotWithTag =
        idx === currentHourSlotIdx
          ? `${slot.slotLabel} (${t('dashboard.hourlyCurrentBadge')})`
          : slot.slotLabel;
      const tooltip =
        slot.blockedCount > 0
          ? t('dashboard.hourlySlotBlocked', {
              slot: slotWithTag,
              blocked: nf.format(slot.blockedCount),
              allowed: nf.format(slot.allowedCount),
              saved: formatBytes(slot.bytesSaved, locale),
            })
          : slot.allowedCount > 0
            ? t('dashboard.hourlySlotAllowedOnly', {
                slot: slotWithTag,
                allowed: nf.format(slot.allowedCount),
              })
            : t('dashboard.hourlySlotIdle', { slot: slotWithTag });
      return { ...slot, tooltip };
    });
  }, [stats?.hourlySlots, stats?.hourlyActivity, currentHourSlotIdx, t, nf, locale]);

  const selectedHourSlot =
    selectedHourIdx !== null && selectedHourIdx >= 0 && selectedHourIdx < hourlyBarItems.length
      ? hourlyBarItems[selectedHourIdx]
      : null;

  const handleToggleMain = async () => {
    try {
      if (isActive) {
        await pause(null);
      } else {
        await resume();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <TooltipProvider delayDuration={250}>
      <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="min-h-[56px] flex-none flex-wrap items-start justify-between gap-[12px] xl:h-[56px] xl:flex-nowrap xl:gap-0">
        <Box>
          <Heading level={1}>{t('dashboard.title')}</Heading>
          <Box className="mt-[4px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('dashboard.subtitle')}
          </Box>
        </Box>
        <Row className="flex-wrap">
          <Button variant={isActive ? 'primary' : 'outline'} onClick={() => void handleToggleMain()}>
            {isActive ? t('dashboard.protectionActive') : t('dashboard.protectionPaused')}
          </Button>
          {isActive ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">{t('protectionPage.pause1h')}</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => void pause(15)}>
                  {t('protectionPage.pause15m')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void pause(60)}>
                  {t('protectionPage.pause1h')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void pause(null)}>
                  {t('protectionPage.pauseRestart')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button variant="primary" onClick={() => void resume()}>
              {t('protectionPage.resume')}
            </Button>
          )}
        </Row>
      </Row>

      {/* Row 1: 4 Stat Cards */}
      <Grid className="flex-none grid-cols-1 gap-[16px] sm:grid-cols-2 xl:h-[140px] xl:grid-cols-4 xl:gap-[24px]">
        {/* Card 1: Iklan Diblokir (Gradient) */}
        <Card
          onClick={() => navigate('/stats')}
          className="group cursor-pointer gap-[10px] rounded-[22px] bg-[linear-gradient(160deg,#7B61F0,#4A32C8)] text-white transition-all duration-150 hover:-translate-y-[2px] hover:shadow-[0_12px_24px_rgba(74,50,200,0.28)]"
        >
          <Row className="gap-[10px]">
            <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[10px] bg-white/20 text-white">
              <Icon name="ad-block" size={17} />
            </Box>
            <Text className="min-w-0 flex-1 truncate text-[13px] font-semibold text-white">
              {t('dashboard.adsBlocked')}
            </Text>
            <Tooltip>
              <TooltipTrigger asChild>
                <Box className="grid h-[28px] w-[28px] place-items-center rounded-full bg-white text-[#14121F] transition-transform duration-150 group-hover:translate-x-[1px] group-hover:-translate-y-[1px]">
                  <Icon name="arrow-up-right" size={13} />
                </Box>
              </TooltipTrigger>
              <TooltipContent side="top">{t('dashboard.adsBlocked')}</TooltipContent>
            </Tooltip>
          </Row>
          <Row className="items-end justify-between gap-[6px]">
            <Box className="min-w-0">
              <Box className="text-[28px] leading-none font-bold whitespace-nowrap tabular-nums text-white">
                {nf.format(stats?.adsBlocked ?? 0)}
              </Box>
              <Row className="mt-[5px] gap-[4px] text-[11px] font-medium whitespace-nowrap text-[#E4DEFF]">
                <Icon name="trend-up" size={12} />
                <Text>{t('dashboard.liveToday', { pct: stats?.adsDeltaPct ?? 0 })}</Text>
              </Row>
            </Box>
            <SparkBars
              variant="onGradient"
              items={(
                stats?.adsSeries ?? weekly.map((w) => ({ label: w.dayLabel, value: 0 }))
              ).map((pt) => ({
                label: pt.label,
                value: pt.value,
                tooltip: `${pt.label}: ${nf.format(pt.value)} iklan`,
              }))}
            />
          </Row>
        </Card>

        {/* Card 2: Pelacak Diblokir */}
        <Card
          onClick={() => navigate('/stats')}
          className="group cursor-pointer gap-[10px] transition-all duration-150 hover:-translate-y-[2px] hover:shadow-[0_10px_24px_rgba(20,18,31,0.08)] dark:hover:shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
        >
          <Row className="gap-[10px]">
            <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
              <Icon name="tracker-block" size={17} />
            </Box>
            <Text className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
              {t('dashboard.trackersBlocked')}
            </Text>
            <Tooltip>
              <TooltipTrigger asChild>
                <Box className="grid h-[28px] w-[28px] place-items-center rounded-full border border-[#D4D4DC] text-[#6B6B78] transition-all duration-150 group-hover:translate-x-[1px] group-hover:-translate-y-[1px] group-hover:border-[#5B3FD9] group-hover:text-[#5B3FD9] dark:border-[#343850]">
                  <Icon name="arrow-up-right" size={13} />
                </Box>
              </TooltipTrigger>
              <TooltipContent side="top">{t('dashboard.trackersBlocked')}</TooltipContent>
            </Tooltip>
          </Row>
          <Row className="items-end justify-between gap-[6px]">
            <Box className="min-w-0">
              <Box className="text-[28px] leading-none font-bold whitespace-nowrap tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
                {nf.format(stats?.trackersBlocked ?? 0)}
              </Box>
              <Row className="mt-[5px] gap-[4px] text-[11px] font-medium whitespace-nowrap text-[#4A32C8] dark:text-[#A896FF]">
                <Icon name="trend-up" size={12} />
                <Text>{t('dashboard.liveToday', { pct: stats?.trackersDeltaPct ?? 0 })}</Text>
              </Row>
            </Box>
            <SparkBars
              items={(
                stats?.trackersSeries ?? weekly.map((w) => ({ label: w.dayLabel, value: 0 }))
              ).map((pt) => ({
                label: pt.label,
                value: pt.value,
                tooltip: `${pt.label}: ${nf.format(pt.value)} pelacak`,
              }))}
            />
          </Row>
        </Card>

        {/* Card 3: Data Dihemat */}
        <Card
          onClick={() => navigate('/stats')}
          className="group cursor-pointer gap-[10px] transition-all duration-150 hover:-translate-y-[2px] hover:shadow-[0_10px_24px_rgba(20,18,31,0.08)] dark:hover:shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
        >
          <Row className="gap-[10px]">
            <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
              <Icon name="database" size={17} />
            </Box>
            <Text className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
              {t('dashboard.dataSaved')}
            </Text>
            <Tooltip>
              <TooltipTrigger asChild>
                <Box className="grid h-[28px] w-[28px] place-items-center rounded-full border border-[#D4D4DC] text-[#6B6B78] transition-all duration-150 group-hover:translate-x-[1px] group-hover:-translate-y-[1px] group-hover:border-[#5B3FD9] group-hover:text-[#5B3FD9] dark:border-[#343850]">
                  <Icon name="arrow-up-right" size={13} />
                </Box>
              </TooltipTrigger>
              <TooltipContent side="top">{t('dashboard.dataSaved')}</TooltipContent>
            </Tooltip>
          </Row>
          <Row className="items-end justify-between gap-[6px]">
            <Box className="min-w-0">
              <Box className="text-[28px] leading-none font-bold whitespace-nowrap tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
                {formatBytes(stats?.bytesSaved ?? 0, locale)}
              </Box>
              <Row className="mt-[5px] gap-[4px] text-[11px] font-medium whitespace-nowrap text-[#4A32C8] dark:text-[#A896FF]">
                <Icon name="trend-up" size={12} />
                <Text>{t('dashboard.liveToday', { pct: stats?.bytesDeltaPct ?? 0 })}</Text>
              </Row>
            </Box>
            <SparkBars
              items={(
                stats?.bytesSeries ?? weekly.map((w) => ({ label: w.dayLabel, value: 0 }))
              ).map((pt) => ({
                label: pt.label,
                value: pt.value,
                tooltip: `${pt.label}: ${formatBytes(pt.value, locale)}`,
              }))}
            />
          </Row>
        </Card>

        {/* Card 4: Aplikasi Terlindungi */}
        <Card
          onClick={() => navigate('/apps')}
          className="group cursor-pointer gap-[10px] transition-all duration-150 hover:-translate-y-[2px] hover:shadow-[0_10px_24px_rgba(20,18,31,0.08)] dark:hover:shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
        >
          <Row className="gap-[10px]">
            <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
              <Icon name="app-shield" size={17} />
            </Box>
            <Text className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
              {t('dashboard.protectedApps')}
            </Text>
            <Tooltip>
              <TooltipTrigger asChild>
                <Box className="grid h-[28px] w-[28px] place-items-center rounded-full border border-[#D4D4DC] text-[#6B6B78] transition-all duration-150 group-hover:translate-x-[1px] group-hover:-translate-y-[1px] group-hover:border-[#5B3FD9] group-hover:text-[#5B3FD9] dark:border-[#343850]">
                  <Icon name="arrow-up-right" size={13} />
                </Box>
              </TooltipTrigger>
              <TooltipContent side="top">{t('dashboard.protectedApps')}</TooltipContent>
            </Tooltip>
          </Row>
          <Row className="items-end justify-between gap-[6px]">
            <Box className="min-w-0">
              <Box className="text-[28px] leading-none font-bold whitespace-nowrap tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
                {nf.format(stats?.protectedApps ?? 0)}
              </Box>
              <Row className="mt-[5px] gap-[4px] text-[11px] font-medium whitespace-nowrap text-[#8A5A00] dark:text-[#E3A21A]">
                <Icon name="alert" size={12} />
                <Text>
                  {t('dashboard.appsPendingCount', {
                    count: apps.filter((a) => a.status === 'needs_permission' || !a.enabled).length,
                  })}
                </Text>
              </Row>
            </Box>
            <SparkBars
              items={(
                stats?.appsSeries ??
                Array.from({ length: 7 }, (_, i) => ({ label: `#${i + 1}`, value: 0 }))
              ).map((pt) => ({
                label: pt.label,
                value: pt.value,
                tooltip: `${pt.label}: ${nf.format(pt.value)} ${t('appsPage.blockedLabel')}`,
              }))}
            />
          </Row>
        </Card>
      </Grid>

      {/* Row 2: Weekly Chart + Mode Sistem + Top Domain */}
      <Grid className="flex-none grid-cols-1 gap-[16px] md:grid-cols-2 xl:h-[276px] xl:grid-cols-4 xl:gap-[24px]">
        {/* Weekly Chart (2 cols) */}
        <PillBarChartCard
          title={t('dashboard.weeklyTitle')}
          icon="ad-block"
          className="md:col-span-2"
          barMaxWidthClass="max-w-[74px]"
          headerRight={
            <Chip className="inline-flex flex-none items-center gap-[6px] border-[#D4CCF7] bg-[#F7F5FF] px-[10px] py-[5px] text-[11px] text-[#4A32C8] dark:border-[#493D82] dark:bg-[#252042] dark:text-[#C5B8FF]">
              <Icon name="calendar" size={12} />
              <Text>{t('dashboard.last7Days')}</Text>
            </Chip>
          }
          items={weekly.map((day) => ({
            label: day.dayLabel,
            value: day.blockedCount,
            tooltip: `${day.dayLabel}: ${nf.format(day.blockedCount)} ${t('appsPage.blockedLabel')}`,
          }))}
        />

        {/* Mode Sistem (1 col) */}
        <Card className="gap-[10px]">
          <Row className="justify-between">
            <Row className="gap-[10px]">
              <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                <Icon name="shield-check" size={16} />
              </Box>
              <Text className="text-[13px] font-semibold">{t('dashboard.systemModeTitle')}</Text>
            </Row>
            <Chip variant={isActive ? 'brand' : 'neutral'}>
              {isActive ? t('protectionPage.statusActive') : t('protectionPage.statusInactive')}
            </Chip>
          </Row>
          <Box className="text-[11px] leading-[1.4] text-[#6B6B78] dark:text-[#9698AE]">
            {t('dashboard.systemModeDesc')}
          </Box>
          <Stack className="flex-1 justify-between">
            {(
              [
                { icon: 'app-shield', label: t('dashboard.scopeDesktop'), on: systemMode.scopeDesktop },
                { icon: 'gamepad', label: t('dashboard.scopeGames'), on: systemMode.scopeGames },
                { icon: 'globe', label: t('dashboard.scopeBrowsers'), on: systemMode.scopeBrowsers },
                { icon: 'cpu', label: t('dashboard.scopeSystem'), on: systemMode.scopeSystem },
              ] as const
            ).map((scope) => (
              <Row key={scope.label} className="h-[24px] justify-between">
                <Row className="gap-[8px] text-[12px] font-medium text-[#14121F] dark:text-[#F2F2F8]">
                  <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                    <Icon name={scope.icon} size={16} />
                  </Box>
                  <Text>{scope.label}</Text>
                </Row>
                <Box
                  className={cn(
                    'grid h-[18px] w-[18px] place-items-center rounded-full text-white',
                    scope.on ? 'bg-[#5B3FD9]' : 'bg-[#D4D4DC] dark:bg-[#3A3E58]',
                  )}
                >
                  <Icon name="check" size={11} />
                </Box>
              </Row>
            ))}
          </Stack>
          <Button
            variant="primary"
            onClick={() => setScopeOpen(true)}
            className="h-[40px] w-full"
          >
            <Icon name="settings" size={15} />
            <Text>{t('dashboard.manageScope')}</Text>
          </Button>
        </Card>

        {/* Top Domain (1 col, scrollable semua domain terblokir) */}
        <ScrollableDomainsListCard
          title={t('dashboard.topDomainsTitle')}
          domains={topDomains}
          emptyText={t('dashboard.noDomainsYet')}
          formatCount={(count) => nf.format(count)}
          className="h-[300px] xl:h-auto xl:min-h-0"
          headerRight={
            <IconButton
              aria-label={t('filters.addRule')}
              onClick={() => navigate('/filter-lists')}
              className="grid h-[28px] w-[28px] flex-none place-items-center rounded-[9px] border-[1.5px] border-[#5B3FD9] bg-white p-0 text-[#4A32C8] dark:bg-[#1E2030] dark:text-[#A896FF]"
            >
              <Icon name="plus" size={14} />
            </IconButton>
          }
          footer={
            <Button
              variant="outline"
              onClick={() => navigate('/stats')}
              className="h-[36px] w-full px-[12px] text-[12px]"
            >
              <Icon name="list" size={14} />
              <Text>{t('dashboard.seeAllDomains')}</Text>
            </Button>
          }
        />
      </Grid>

      {/* Row 3: Aplikasi Terlindungi + Rasio Blokir + Waktu Terlindungi */}
      <Grid className="min-h-[300px] flex-none grid-cols-1 gap-[16px] md:grid-cols-2 xl:flex-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1.3fr)_minmax(0,1fr)] xl:grid-rows-[minmax(300px,1fr)] xl:gap-[24px]">
        {/* Aplikasi Terlindungi (scrollable & realtime semua aplikasi) */}
        <ScrollableAppsListCard
          title={t('dashboard.appsCardTitle')}
          apps={protectedAppsList}
          emptyText={t('dashboard.noAppsYet')}
          blockedLabel={t('appsPage.blockedLabel')}
          numberFormat={nf}
          statusLabels={{
            active: t('protectionPage.statusActive'),
            partial: t('appsPage.statusPartial'),
            disabled: t('appsPage.statusDisabled'),
          }}
          onItemClick={() => navigate('/apps')}
          headerRight={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/apps')}
              className="h-auto flex-none p-0 hover:bg-transparent"
            >
              <Chip className="border-[#5B3FD9] px-[12px] py-[5px] text-[11px] text-[#4A32C8]">
                {t('dashboard.addApp')}
              </Chip>
            </Button>
          }
          className="h-[300px] md:col-span-2 xl:col-span-1 xl:h-auto xl:min-h-0"
        />

        {/* Rasio Blokir (horizontal: chart kiri, legend kanan + ringkasan atas/bawah) */}
        <RatioBreakdownCard
          title={t('dashboard.ratioTitle')}
          icon="shield-check"
          ratio={ratio}
          blockedLabel={t('dashboard.ratioBlockedLabel')}
          donutSize={120}
          numberFormat={nf}
          className="overflow-hidden"
          labels={{
            ads: t('dashboard.catAds'),
            trackers: t('dashboard.catTrackers'),
            malware: t('dashboard.catMalware'),
            allowed: t('dashboard.catAllowed'),
          }}
          summaryLabels={{
            distribution: t('dashboard.ratioDistribution'),
            blocked: t('dashboard.ratioBlockedCount'),
            allowed: t('dashboard.ratioAllowedCount'),
            total: t('dashboard.ratioTotalCount'),
          }}
        />

        {/* Waktu Terlindungi (1 col) */}
        <Box className="flex flex-col rounded-[20px] bg-[#0A0A12] bg-[radial-gradient(circle_at_20%_0%,#2A1B8F_0,transparent_55%)] p-[20px] text-white">
          <Row className="justify-between">
            <Row className="gap-[10px]">
              <Box className="grid h-[28px] w-[28px] place-items-center rounded-[9px] bg-white/14">
                <Icon name="timer" size={15} />
              </Box>
              <Text className="text-[13px] font-semibold">{t('dashboard.timeTitle')}</Text>
            </Row>
            <Tooltip>
              <TooltipTrigger asChild>
                <Box
                  className={cn(
                    'h-[8px] w-[8px] rounded-full',
                    isActive ? 'bg-[#4CD9B0]' : 'bg-[#E3A21A]',
                  )}
                />
              </TooltipTrigger>
              <TooltipContent side="top">
                {isActive ? t('protectionPage.statusActive') : t('dashboard.protectionPaused')}
              </TooltipContent>
            </Tooltip>
          </Row>

          <Box className="my-auto py-[16px]">
            <Row className="mb-[8px] justify-between text-[10px] text-[#C9C4F0]">
              {selectedHourSlot ? (
                <Text
                  onClick={() => navigate('/stats')}
                  className="cursor-pointer font-semibold text-[#4CD9B0] hover:underline"
                >
                  {t('dashboard.hourlySelectedSummary', {
                    slot: selectedHourSlot.slotLabel,
                    blocked: nf.format(selectedHourSlot.blockedCount),
                  })}
                </Text>
              ) : (
                <Text>{t('dashboard.todayActivity')}</Text>
              )}
              <Text>{t('dashboard.sessionNum', { num: stats?.sessionNumber ?? 1 })}</Text>
            </Row>
            <HourlyActivityBars
              items={hourlyBarItems}
              currentSlotIndex={currentHourSlotIdx}
              selectedIndex={selectedHourIdx}
              isProtectionActive={isActive}
              onSelectSlot={(idx) =>
                setSelectedHourIdx((prev) => (prev === idx ? null : idx))
              }
            />
          </Box>

          <Box className="text-center">
            <Box className="text-[36px] leading-none font-bold tabular-nums tracking-[0.02em]">
              {formatHms(elapsed)}
            </Box>
            <Box className="mt-[6px] text-[10px] text-[#C9C4F0]">
              {t('dashboard.sessionStartedAt', { time: stats?.sessionStartedAt ?? '00.00' })}
            </Box>
          </Box>

          <Row className="mt-[14px] justify-center gap-[14px]">
            <Tooltip>
              <TooltipTrigger asChild>
                <IconButton
                  aria-label={isActive ? t('protectionPage.pause1h') : t('protectionPage.resume')}
                  onClick={() => void handleToggleMain()}
                  className="grid h-[44px] w-[44px] place-items-center rounded-full bg-white text-[#4A32C8] transition-transform duration-150 hover:scale-105"
                >
                  <Icon name={isActive ? 'pause-bars' : 'play'} size={16} />
                </IconButton>
              </TooltipTrigger>
              <TooltipContent side="top">
                {isActive ? t('protectionPage.pause1h') : t('protectionPage.resume')}
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <IconButton
                  aria-label={t('protectionPage.pauseRestart')}
                  onClick={() => void pause(null)}
                  className="grid h-[44px] w-[44px] place-items-center rounded-full bg-[#E8453C] text-white transition-transform duration-150 hover:scale-105 hover:bg-[#d63830]"
                >
                  <Icon name="stop-square" size={16} />
                </IconButton>
              </TooltipTrigger>
              <TooltipContent side="top">{t('protectionPage.pauseRestart')}</TooltipContent>
            </Tooltip>
          </Row>
        </Box>
      </Grid>

      {/* System Mode Scope Dialog */}
      <Dialog open={scopeOpen} onOpenChange={setScopeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('dashboard.scopeDialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('dashboard.scopeDialogDesc', { backend: systemMode.activeBackend })}
            </DialogDescription>
          </DialogHeader>
          <Stack className="mt-[14px] gap-[10px]">
            {(
              [
                { key: 'scopeDesktop', label: t('dashboard.scopeDesktop') },
                { key: 'scopeGames', label: t('dashboard.scopeGames') },
                { key: 'scopeBrowsers', label: t('dashboard.scopeBrowsers') },
                { key: 'scopeSystem', label: t('dashboard.scopeSystem') },
              ] as const
            ).map((item) => (
              <Row
                key={item.key}
                className="justify-between rounded-[12px] bg-[#F7F6FB] px-[14px] py-[10px] dark:bg-[#25283B]"
              >
                <Text className="text-[13px] font-semibold">{item.label}</Text>
                <Switch
                  aria-label={item.label}
                  checked={systemMode[item.key]}
                  onCheckedChange={(checked) => void updateSystemMode({ [item.key]: checked })}
                />
              </Row>
            ))}
          </Stack>
          <DialogFooter>
            <Button variant="primary" onClick={() => setScopeOpen(false)}>
              {t('help.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Stack>
    </TooltipProvider>
  );
}
