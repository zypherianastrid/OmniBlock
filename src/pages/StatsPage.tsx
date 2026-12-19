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
  Icon,
  PillBarChartCard,
  RatioBreakdownCard,
  Row,
  ScrollableAppsListCard,
  ScrollableDomainsListCard,
  Skeleton,
  Stack,
  Text,
  TooltipProvider,
} from '@/ui';
import { useStatsStore } from '@/features/stats/store';
import { useAppsStore } from '@/features/apps/store';

function formatBytesStats(bytes: number, locale: string): string {
  if (bytes <= 0) return '0 MB';
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.max(1, Math.round(kb)))} KB`;
  }
  const mb = kb / 1024;
  if (mb >= 1024) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mb / 1024)} GB`;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mb)} MB`;
}

export function StatsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { year, stats, loading, init, refresh, setYear, exportReport, clearAll } = useStatsStore();
  const { apps, init: initApps } = useAppsStore();
  const [clearDialogOpen, setClearDialogOpen] = React.useState(false);

  const availableYears = React.useMemo(() => {
    const current = new Date().getFullYear();
    return [current, current - 1, current - 2];
  }, []);

  React.useEffect(() => {
    void init();
    void initApps();
  }, [init, initApps]);

  React.useEffect(() => {
    const poll = window.setInterval(() => {
      void refresh();
    }, 2500);
    return () => window.clearInterval(poll);
  }, [refresh]);

  const locale = i18n.language === 'en' ? 'en-US' : 'id-ID';
  const nf = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const mergedTopApps = React.useMemo(() => {
    const rawTopApps = stats?.topApps ?? [];
    const byName = new Map(apps.map((a) => [a.name.toLowerCase(), a]));
    return rawTopApps.map((item) => {
      const matched = byName.get(item.name.toLowerCase());
      return {
        id: matched?.id ?? item.name,
        name: item.name,
        exeName: matched?.exeName ?? '',
        category: matched?.category ?? 'Desktop',
        blockedCount: item.blockedCount,
        status: matched?.status ?? 'protected',
        enabled: matched?.enabled ?? true,
        iconDataUrl: matched?.iconDataUrl ?? null,
      };
    });
  }, [stats?.topApps, apps]);

  const handleExport = async (fmt: 'csv' | 'json') => {
    try {
      const path = await exportReport(fmt);
      toast.success(t('statsPage.exportedToast', { path }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConfirmClear = async () => {
    try {
      await clearAll();
      setClearDialogOpen(false);
      toast.success(t('statsPage.clearedToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading && !stats) {
    return (
      <Stack className="flex-1 gap-[24px]">
        <Skeleton className="h-[56px] w-full" />
        <Skeleton className="h-[140px] w-full rounded-[20px]" />
        <Skeleton className="h-[316px] w-full rounded-[20px]" />
      </Stack>
    );
  }

  const monthly = stats?.monthly ?? [];
  const topDomains = stats?.topDomains ?? [];
  const ratio = stats?.ratio ?? {
    adsPct: 0,
    trackersPct: 0,
    malwarePct: 0,
    allowedPct: 0,
    totalBlockedPct: 0,
  };

  return (
    <TooltipProvider delayDuration={250}>
      <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="min-h-[56px] flex-none flex-wrap items-start justify-between gap-[12px] xl:h-[56px] xl:flex-nowrap xl:gap-0">
        <Box>
          <Heading level={1}>{t('statsPage.title')}</Heading>
          <Box className="mt-[4px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('statsPage.subtitle')}
          </Box>
        </Box>
        <Row className="flex-wrap">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Icon name="calendar" size={15} />
                <Text>{t('statsPage.yearLabel', { year })}</Text>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {availableYears.map((y) => (
                <DropdownMenuItem key={y} onClick={() => void setYear(y)}>
                  {t('statsPage.yearLabel', { year: y })}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="primary">
                <Icon name="download" size={15} />
                <Text>{t('statsPage.exportReport')}</Text>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => void handleExport('csv')}>
                {t('statsPage.exportCsv')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void handleExport('json')}>
                {t('statsPage.exportJson')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setClearDialogOpen(true)}>
                {t('statsPage.clearStats')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </Row>
      </Row>

      {/* Row 1: 4 Stat Cards */}
      <Grid className="grid-cols-1 gap-[16px] sm:grid-cols-2 xl:grid-cols-4 xl:gap-[24px]">
        {(
          [
            {
              icon: 'ad-block',
              title: t('dashboard.adsBlocked'),
              value: nf.format(stats?.adsBlocked ?? 0),
              pct: `${stats?.adsDeltaPct ?? 0}%`,
            },
            {
              icon: 'tracker-block',
              title: t('dashboard.trackersBlocked'),
              value: nf.format(stats?.trackersBlocked ?? 0),
              pct: `${stats?.trackersDeltaPct ?? 0}%`,
            },
            {
              icon: 'database',
              title: t('dashboard.dataSaved'),
              value: formatBytesStats(stats?.bytesSaved ?? 0, locale),
              pct: `${stats?.bytesDeltaPct ?? 0}%`,
            },
            {
              icon: 'shield',
              title: t('statsPage.malwarePrevented'),
              value: nf.format(stats?.malwareBlocked ?? 0),
              pct: `${stats?.malwareDeltaPct ?? 0}%`,
            },
          ] as const
        ).map((card) => (
          <Card key={card.title} className="gap-[10px]">
            <Row className="gap-[10px]">
              <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                <Icon name={card.icon} size={17} />
              </Box>
              <Text className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                {card.title}
              </Text>
            </Row>
            <Box className="text-[30px] leading-none font-bold tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
              {card.value}
            </Box>
            <Row className="gap-[4px] text-[11px] font-medium text-[#5B3FD9] dark:text-[#A896FF]">
              <Icon name="trend-up" size={12} />
              <Text>{t('statsPage.vsLastMonth', { pct: card.pct })}</Text>
            </Row>
          </Card>
        ))}
      </Grid>

      {/* Row 2: Monthly Trend + By Category (disamakan dengan Dashboard) */}
      <Grid className="flex-none grid-cols-1 gap-[16px] lg:grid-cols-[minmax(0,2.6fr)_minmax(0,1.4fr)] xl:h-[312px] xl:gap-[24px]">
        <PillBarChartCard
          title={t('statsPage.trendTitle')}
          icon="ad-block"
          barMaxWidthClass="max-w-[56px]"
          headerRight={<Chip variant="brand">{t('statsPage.yearLabel', { year })}</Chip>}
          items={monthly.map((m, idx) => ({
            label: m.monthLabel,
            value: m.blockedCount,
            highlight: idx === monthly.length - 1,
            tooltip: `${m.monthLabel} ${year}: ${nf.format(m.blockedCount)} ${t('appsPage.blockedLabel')}`,
          }))}
        />

        <RatioBreakdownCard
          title={t('statsPage.byCategory')}
          icon="pie-chart"
          ratio={ratio}
          blockedLabel={t('dashboard.ratioBlockedLabel')}
          donutSize={122}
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
      </Grid>

      {/* Row 3: Top Apps + Top Domains (disamakan dengan Dashboard: scrollable & realtime) */}
      <Grid className="min-h-[290px] flex-none grid-cols-1 gap-[16px] md:grid-cols-2 xl:flex-1 xl:grid-rows-[minmax(290px,1fr)] xl:gap-[24px]">
        <ScrollableAppsListCard
          title={t('statsPage.topApps')}
          icon="app-shield"
          apps={mergedTopApps}
          emptyText={t('statsPage.noData')}
          blockedLabel={t('appsPage.blockedLabel')}
          numberFormat={nf}
          showStatus={false}
          onItemClick={() => navigate('/apps')}
          className="h-[300px] xl:h-auto xl:min-h-0"
          listClassName="max-h-none"
        />

        <ScrollableDomainsListCard
          title={t('statsPage.topDomains')}
          icon="domain-block"
          domains={topDomains}
          emptyText={t('statsPage.noData')}
          formatCount={(count) => nf.format(count)}
          className="h-[300px] xl:h-auto xl:min-h-0"
          listClassName="max-h-none"
        />
      </Grid>

      <Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('statsPage.clearDialogTitle')}</DialogTitle>
            <DialogDescription>{t('statsPage.clearDialogDesc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearDialogOpen(false)}>
              {t('settings.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void handleConfirmClear()}>
              {t('statsPage.confirmClear')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </Stack>
    </TooltipProvider>
  );
}
