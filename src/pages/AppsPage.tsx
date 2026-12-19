import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { open as openFileDialog } from '@tauri-apps/plugin-dialog';
import {
  AppBrandIcon,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  Grid,
  Heading,
  Icon,
  Input,
  Row,
  Skeleton,
  Small,
  Stack,
  Switch,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/ui';
import { cn } from '@/lib/cn';
import { isTauriRuntime } from '@/lib/ipc';
import { useAppsStore } from '@/features/apps/store';

export function AppsPage() {
  const { t, i18n } = useTranslation();
  const { apps, loading, scanning, init, scan, toggle, grantPermission, addExe } = useAppsStore();

  const [query, setQuery] = React.useState('');
  const [tab, setTab] = React.useState<'all' | 'protected' | 'needs_permission'>('all');

  React.useEffect(() => {
    void init();
  }, [init]);

  const locale = i18n.language === 'en' ? 'en-US' : 'id-ID';
  const nf = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const protectedCount = apps.filter(
    (a) => a.status === 'protected' || a.status === 'partial',
  ).length;
  const needsPermCount = apps.filter((a) => a.status === 'needs_permission').length;
  const totalBlocked = apps.reduce((sum, a) => sum + a.blockedCount, 0);
  const maxBlocked = Math.max(1, ...apps.map((a) => a.blockedCount));

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (tab === 'protected' && a.status !== 'protected' && a.status !== 'partial') return false;
      if (tab === 'needs_permission' && a.status !== 'needs_permission') return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.exeName.toLowerCase().includes(q)
      );
    });
  }, [apps, tab, query]);

  const attentionApps = apps.filter(
    (a) => a.status === 'needs_permission' || a.status === 'disabled',
  );
  const newlyDetectedApps = apps.filter((a) => a.detectedNew);

  const handleAddApp = async () => {
    if (!isTauriRuntime()) {
      toast.info('Pilih berkas .exe tersedia pada aplikasi desktop Windows.');
      return;
    }
    try {
      const selected = await openFileDialog({
        multiple: false,
        filters: [{ name: 'Executable', extensions: ['exe'] }],
      });
      if (typeof selected === 'string') {
        const added = await addExe(selected);
        toast.success(t('appsPage.addedToast', { name: added.name }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleScan = async () => {
    try {
      const res = await scan();
      toast.success(t('appsPage.scanDone', { count: res.newlyDetected }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading && apps.length === 0) {
    return (
      <Stack className="flex-1 gap-[24px]">
        <Skeleton className="h-[56px] w-full" />
        <Grid className="flex-1 grid-cols-4 gap-[24px]">
          <Skeleton className="col-span-3 h-full rounded-[20px]" />
          <Skeleton className="col-span-1 h-full rounded-[20px]" />
        </Grid>
      </Stack>
    );
  }

  return (
    <TooltipProvider delayDuration={250}>
      <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="min-h-[56px] flex-none flex-wrap items-start justify-between gap-[12px] xl:h-[56px] xl:flex-nowrap xl:gap-0">
        <Box>
          <Heading level={1}>{t('appsPage.title')}</Heading>
          <Box className="mt-[4px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('appsPage.subtitle')}
          </Box>
        </Box>
        <Row className="w-full flex-wrap sm:w-auto sm:flex-nowrap">
          <Row className="h-[40px] min-w-0 flex-1 gap-[8px] rounded-[12px] bg-white px-[14px] text-[12px] text-[#6B6B78] sm:w-[230px] sm:flex-none dark:bg-[#1E2030] dark:text-[#9698AE]">
            <Icon name="search" size={15} />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('appsPage.searchPlaceholder')}
              className="h-full border-0 bg-transparent px-0 text-[12px]"
            />
          </Row>
          <Button variant="primary" onClick={() => void handleAddApp()}>
            <Icon name="plus" size={15} />
            <Text>{t('appsPage.addApp')}</Text>
          </Button>
        </Row>
      </Row>

      {/* Main Content Grid */}
      <Grid className="min-h-0 flex-1 grid-cols-1 gap-[16px] xl:grid-cols-4 xl:grid-rows-[minmax(0,1fr)] xl:gap-[24px]">
        {/* Left 3 columns: App list */}
        <Card className="min-w-0 gap-[14px] xl:col-span-3">
          <Row className="flex-wrap justify-between gap-[8px]">
            <Row className="flex-wrap gap-[8px]">
              {(
                [
                  { id: 'all', label: t('appsPage.tabAll', { count: apps.length }) },
                  { id: 'protected', label: t('appsPage.tabProtected', { count: protectedCount }) },
                  {
                    id: 'needs_permission',
                    label: t('appsPage.tabNeedsPermission', { count: needsPermCount }),
                  },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <Button
                    key={item.id}
                    variant="ghost"
                    size="sm"
                    noMotion
                    onClick={() => setTab(item.id)}
                    className={cn(
                      'h-auto rounded-[6px] border px-[14px] py-[6px] text-[11px] font-semibold',
                      active
                        ? 'border-[#5B3FD9] bg-[#5B3FD9] text-white hover:bg-[#5B3FD9]'
                        : 'border-[#D4CCF7] bg-white text-[#4A32C8] hover:bg-[#F1EEFF] dark:border-[#3A3566] dark:bg-[#1E2030] dark:text-[#C5B8FF]',
                    )}
                  >
                    {item.label}
                  </Button>
                );
              })}
            </Row>
            <Text className="text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
              {t('appsPage.totalBlocked', { count: nf.format(totalBlocked) })}
            </Text>
          </Row>

          <Stack className="min-h-0 flex-1 justify-start gap-[10px] overflow-y-auto pr-[4px]">
            {filtered.length === 0 ? (
              <EmptyState
                title={t('appsPage.emptyTitle')}
                description={t('appsPage.emptyDesc')}
                className="flex-1"
              />
            ) : (
              filtered.map((app) => {
                const pct =
                  app.blockedCount === 0
                    ? 0
                    : Math.max(4, Math.min(100, Math.round((app.blockedCount / maxBlocked) * 100)));

                return (
                  <Tooltip key={app.id}>
                    <TooltipTrigger asChild>
                      <Row className="min-h-[60px] flex-none gap-[10px] rounded-[14px] bg-[#F7F6FB] px-[12px] py-[10px] transition-colors duration-150 hover:bg-[#EFEFFB] sm:h-[60px] sm:gap-[14px] sm:px-[14px] sm:py-0 dark:bg-[#25283B] dark:hover:bg-[#2E324B]">
                        <AppBrandIcon
                          exeName={app.exeName}
                          name={app.name}
                          category={app.category}
                          iconDataUrl={app.iconDataUrl}
                          size={38}
                        />
                        <Box className="flex flex-1 min-w-0 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                          <Box className="min-w-0">
                            <Row className="gap-[6px]">
                              <Text className="block truncate">{app.name}</Text>
                              {app.detectedNew && (
                                <Chip variant="brand" className="h-[18px] px-[6px] text-[9px]">
                                  {t('appsPage.badgeNew')}
                                </Chip>
                              )}
                            </Row>
                            <Small className="mt-[2px] text-[10px]">
                              {`${app.category} · ${app.exeName}`}
                            </Small>
                          </Box>
                        </Box>
                        <Box className="hidden w-[110px] flex-none md:block xl:w-[130px]">
                          <Row className="mb-[5px] justify-between text-[10px] text-[#6B6B78] dark:text-[#9698AE]">
                            <Text className="text-[12px] font-bold tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
                              {nf.format(app.blockedCount)}
                            </Text>
                            <Text>{t('appsPage.blockedLabel')}</Text>
                          </Row>
                          <Box className="h-[6px] overflow-hidden rounded-full bg-[#E4E1F2] dark:bg-[#343850]">
                            <Box
                              style={{ width: `${pct}%` }}
                              className={cn(
                                'h-full rounded-full transition-all duration-300',
                                app.status === 'needs_permission' ? 'bg-[#E3A21A]' : 'bg-[#5B3FD9]',
                              )}
                            />
                          </Box>
                        </Box>
                        <Box className="hidden w-[92px] flex-none justify-center sm:flex">
                          {app.status === 'protected' && (
                            <Chip variant="brand">{t('appsPage.statusProtected')}</Chip>
                          )}
                          {app.status === 'partial' && (
                            <Chip className="border-[#E3A21A] bg-[#FFF6E0] text-[#8A5A00]">
                              {t('appsPage.statusPartial')}
                            </Chip>
                          )}
                          {app.status === 'needs_permission' && (
                            <Chip className="border-[#E3A21A] bg-[#FFF6E0] text-[#8A5A00]">
                              {t('appsPage.statusNeedsPermission')}
                            </Chip>
                          )}
                          {app.status === 'disabled' && (
                            <Chip variant="neutral">{t('appsPage.statusDisabled')}</Chip>
                          )}
                        </Box>
                        <Switch
                          aria-label={app.name}
                          checked={app.enabled}
                          onCheckedChange={(checked) => void toggle(app.id, checked)}
                        />
                      </Row>
                    </TooltipTrigger>
                    <TooltipContent side="top" align="start">
                      {app.exePath || app.exeName}
                    </TooltipContent>
                  </Tooltip>
                );
              })
            )}
          </Stack>
        </Card>

        {/* Right column: Perlu Perhatian + Deteksi otomatis */}
        <Box className="grid min-h-0 grid-cols-1 gap-[16px] md:grid-cols-2 xl:flex xl:flex-col xl:gap-[24px]">
          <Card className="flex-none gap-[14px]">
            <Row className="gap-[10px]">
              <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#FFF1DC] text-[#B86E00]">
                <Icon name="alert" size={16} />
              </Box>
              <Text className="text-[13px] font-semibold">{t('appsPage.attentionTitle')}</Text>
            </Row>

            {attentionApps.length === 0 ? (
              <Text className="text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
                {t('appsPage.attentionAllGood')}
              </Text>
            ) : (
              attentionApps.slice(0, 2).map((app, idx) => (
                <React.Fragment key={app.id}>
                  {idx > 0 && <Divider />}
                  <Text className="text-[12px] leading-[1.45] font-medium text-[#3A3848] dark:text-[#C5C7D8]">
                    {app.status === 'needs_permission'
                      ? t('appsPage.attentionPermDesc', { name: app.name })
                      : t('appsPage.attentionDisabledDesc', { name: app.name })}
                  </Text>
                  <Button
                    variant="outline"
                    onClick={() => void grantPermission(app.id)}
                    className="h-[40px] w-full"
                  >
                    {app.status === 'needs_permission'
                      ? t('appsPage.grantPermission')
                      : t('appsPage.activate')}
                  </Button>
                </React.Fragment>
              ))
            )}
          </Card>

          <Stack className="min-h-0 flex-1 gap-[8px] overflow-hidden rounded-[20px] bg-[#0A0A12] bg-[radial-gradient(circle_at_20%_0%,#2A1B8F_0,transparent_55%)] p-[20px] text-white">
            <Box className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-white/14">
              <Icon name="apps-add" size={18} />
            </Box>
            <Box className="text-[15px] font-bold">{t('appsPage.autoDetectTitle')}</Box>
            <Box className="text-[11px] leading-[1.45] text-[#C9C4F0]">
              {t('appsPage.autoDetectDesc')}
            </Box>
            <Box className="mt-[6px] text-[11px] font-semibold">
              {t('appsPage.newDetectedCount', { count: newlyDetectedApps.length })}
            </Box>
            <Stack className="min-h-0 flex-1 justify-start gap-[8px] overflow-y-auto pr-[2px]">
              {newlyDetectedApps.slice(0, 6).map((app) => (
                <Row
                  key={app.id}
                  onClick={() => setQuery(app.name)}
                  className="h-[36px] flex-none cursor-pointer gap-[10px] rounded-[10px] bg-white/8 px-[10px] text-[11px] font-semibold transition-colors duration-150 hover:bg-white/14"
                >
                  <AppBrandIcon
                    exeName={app.exeName}
                    name={app.name}
                    category={app.category}
                    iconDataUrl={app.iconDataUrl}
                    size={22}
                    className="rounded-[6px] p-[2px]"
                  />
                  <Text className="truncate">{app.name}</Text>
                  <Text className="ml-auto text-[10px] text-[#C9C4F0]">
                    {t('appsPage.badgeNew')}
                  </Text>
                </Row>
              ))}
            </Stack>
            <Button
              variant="primary"
              onClick={() => void handleScan()}
              disabled={scanning}
              className="mt-auto h-[40px]"
            >
              {scanning ? t('appsPage.scanning') : t('appsPage.scanNow')}
            </Button>
          </Stack>
        </Box>
      </Grid>
    </Stack>
    </TooltipProvider>
  );
}
