import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { open as openFileDialog } from '@tauri-apps/plugin-dialog';
import { listen } from '@tauri-apps/api/event';
import {
  Box,
  Button,
  Chip,
  CodeEditor,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Grid,
  Heading,
  Icon,
  IconButton,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Row,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Small,
  Stack,
  Switch,
  Text,
  type OmniBlockIconName,
} from '@/ui';
import { Card } from '@/ui';
import { cn } from '@/lib/cn';
import { isTauriRuntime, type FilterListEntry, type UrlTestResult } from '@/lib/ipc';
import { useFiltersStore } from '@/features/filters/store';

const FILTER_ICONS_STORAGE_KEY = 'omniblock.filterIcons.v1';

interface FilterIconPreset {
  id: OmniBlockIconName;
  label: string;
  tone: string;
}

const FILTER_ICON_PRESETS: FilterIconPreset[] = [
  { id: 'shield', label: 'Iklan / Umum', tone: 'bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]' },
  { id: 'ad-block', label: 'Blokir iklan', tone: 'bg-[#EDEAFB] text-[#4A32C8] dark:bg-[#2A234E] dark:text-[#A896FF]' },
  { id: 'tracker-block', label: 'Privasi', tone: 'bg-[#DFF5EE] text-[#0B7A5C] dark:bg-[#133329] dark:text-[#4CD9B0]' },
  { id: 'lock', label: 'Keamanan', tone: 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#163042] dark:text-[#7DD3FC]' },
  { id: 'shield-alert', label: 'Malware', tone: 'bg-[#FDE8E6] text-[#B4472F] dark:bg-[#3B1E1C] dark:text-[#F29B89]' },
  { id: 'bug', label: 'Badware', tone: 'bg-[#FDE8E6] text-[#C9372C] dark:bg-[#3B1E1C] dark:text-[#F29B89]' },
  { id: 'wrench', label: 'Unbreak', tone: 'bg-[#FFF4D6] text-[#8A5A00] dark:bg-[#332712] dark:text-[#F6C453]' },
  { id: 'zap', label: 'Quick fixes', tone: 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#332712] dark:text-[#FCD34D]' },
  { id: 'ban', label: 'Domain blokir', tone: 'bg-[#F3E8FF] text-[#6B21A8] dark:bg-[#2F1E42] dark:text-[#D8B4FE]' },
  { id: 'bell-off', label: 'Popup / Annoy', tone: 'bg-[#FCE7F3] text-[#BE185D] dark:bg-[#3B1A2D] dark:text-[#F9A8D4]' },
  { id: 'users', label: 'Media sosial', tone: 'bg-[#E0E7FF] text-[#3730A3] dark:bg-[#23264D] dark:text-[#A5B4FC]' },
  { id: 'globe', label: 'Regional', tone: 'bg-[#ECFDF5] text-[#047857] dark:bg-[#123328] dark:text-[#6EE7B7]' },
  { id: 'code', label: 'Kustom', tone: 'bg-[#F1F5F9] text-[#334155] dark:bg-[#252B3B] dark:text-[#CBD5E1]' },
  { id: 'filter-lines', label: 'Filter standar', tone: 'bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]' },
];

function getDefaultFilterIcon(entry: FilterListEntry): OmniBlockIconName {
  if (entry.isCustom) return 'code';
  const hay = `${entry.id} ${entry.name} ${entry.description}`.toLowerCase();
  if (hay.includes('unbreak') || hay.includes('perbaikan situs')) return 'wrench';
  if (hay.includes('quick') || hay.includes('cepat')) return 'zap';
  if (hay.includes('badware')) return 'bug';
  if (hay.includes('malicious') || hay.includes('malware') || hay.includes('urlhaus') || hay.includes('phish')) {
    return 'shield-alert';
  }
  if (hay.includes('privacy') || hay.includes('pelacak') || hay.includes('track')) return 'tracker-block';
  if (hay.includes('annoy') || hay.includes('popup')) return 'bell-off';
  if (hay.includes('social')) return 'users';
  if (hay.includes('easylist')) return 'shield';
  if (hay.includes('ads') || hay.includes('iklan')) return 'ad-block';
  return 'filter-lines';
}

function loadCustomFilterIcons(): Record<string, OmniBlockIconName> {
  try {
    const raw = window.localStorage.getItem(FILTER_ICONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const validIds = new Set(FILTER_ICON_PRESETS.map((p) => p.id));
    const out: Record<string, OmniBlockIconName> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && validIds.has(v as OmniBlockIconName)) {
        out[k] = v as OmniBlockIconName;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function formatUpdatedLabel(
  updatedAt: string | null,
  t: (key: string, opts?: Record<string, unknown>) => string,
  lang: string,
): string {
  if (!updatedAt) return t('filters.notDownloaded');
  // Jika sudah berbentuk teks relatif (dari fixture), tampilkan langsung
  if (!updatedAt.includes('T') && !updatedAt.includes('-')) {
    return t('filters.updatedRelative', { time: updatedAt });
  }
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return t('filters.updatedRelative', { time: updatedAt });
  const isEn = lang === 'en';
  const diffMin = Math.max(1, Math.floor((Date.now() - date.getTime()) / 60000));
  if (diffMin < 60) {
    return t('filters.updatedRelative', {
      time: isEn ? `${diffMin}m ago` : `${diffMin} menit lalu`,
    });
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return t('filters.updatedRelative', {
      time: isEn ? `${diffHours}h ago` : `${diffHours} jam lalu`,
    });
  }
  const diffDays = Math.floor(diffHours / 24);
  return t('filters.updatedRelative', {
    time: isEn ? `${diffDays}d ago` : `${diffDays} hari lalu`,
  });
}

export function FilterListsPage() {
  const { t, i18n } = useTranslation();
  const {
    lists,
    customRules,
    validation,
    loading,
    updating,
    savingRules,
    init,
    refreshLists,
    toggleList,
    updateAll,
    importFromUrl,
    importFromFile,
    setCustomRulesText,
    saveCustomRules,
    testUrl,
  } = useFiltersStore();

  const [importOpen, setImportOpen] = React.useState(false);
  const [importMode, setImportMode] = React.useState<'url' | 'file'>('url');
  const [importName, setImportName] = React.useState('');
  const [importDesc, setImportDesc] = React.useState('');
  const [importUrl, setImportUrl] = React.useState('');
  const [importFilePath, setImportFilePath] = React.useState('');
  const [importing, setImporting] = React.useState(false);

  const [testerOpen, setTesterOpen] = React.useState(false);
  const [testTarget, setTestTarget] = React.useState('https://ads.contoh.com/banner.js');
  const [testSource, setTestSource] = React.useState('https://contoh.id/');
  const [testType, setTestType] = React.useState('script');
  const [testResult, setTestResult] = React.useState<UrlTestResult | null>(null);
  const [customIcons, setCustomIcons] = React.useState<Record<string, OmniBlockIconName>>(() =>
    loadCustomFilterIcons(),
  );
  const [iconPickerOpenId, setIconPickerOpenId] = React.useState<string | null>(null);

  const handleSelectFilterIcon = (listId: string, iconId: OmniBlockIconName | null) => {
    setCustomIcons((prev) => {
      const next = { ...prev };
      if (iconId === null) {
        delete next[listId];
      } else {
        next[listId] = iconId;
      }
      try {
        window.localStorage.setItem(FILTER_ICONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Abaikan error kuota localStorage
      }
      return next;
    });
    setIconPickerOpenId(null);
  };

  React.useEffect(() => {
    void init();
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;
    void listen('filters-updated', () => {
      void refreshLists();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [init, refreshLists]);

  const locale = i18n.language === 'en' ? 'en-US' : 'id-ID';
  const nf = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const activeLists = lists.filter((l) => l.enabled);
  const totalActiveRules = activeLists.reduce((sum, l) => sum + l.ruleCount, 0);

  const handleToggleList = async (id: string, enabled: boolean) => {
    try {
      await toggleList(id, enabled);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUpdateAll = async () => {
    try {
      const summary = await updateAll();
      toast.success(
        t('filters.updateSummary', {
          updated: summary.updatedCount,
          unchanged: summary.unchangedCount,
          failed: summary.failedCount,
        }),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveRules = async () => {
    try {
      await saveCustomRules();
      toast.success(t('filters.rulesSaved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePickFile = async () => {
    if (!isTauriRuntime()) return;
    const selected = await openFileDialog({
      multiple: false,
      filters: [{ name: 'Filter List', extensions: ['txt', 'list'] }],
    });
    if (typeof selected === 'string') {
      setImportFilePath(selected);
    }
  };

  const handleImportSubmit = async () => {
    if (!importName.trim()) return;
    setImporting(true);
    try {
      const entry =
        importMode === 'url'
          ? await importFromUrl(importName, importDesc, importUrl)
          : await importFromFile(importName, importDesc, importFilePath);
      toast.success(t('filters.importSuccess', { name: entry.name, count: nf.format(entry.ruleCount) }));
      setImportOpen(false);
      setImportName('');
      setImportDesc('');
      setImportUrl('');
      setImportFilePath('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  };

  const handleRunTest = async () => {
    try {
      const res = await testUrl(testTarget, testSource, testType);
      setTestResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading && lists.length === 0) {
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
    <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="min-h-[56px] flex-none flex-wrap items-start justify-between gap-[12px] xl:h-[56px] xl:flex-nowrap xl:gap-0">
        <Box>
          <Heading level={1}>{t('filters.title')}</Heading>
          <Box className="mt-[4px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('filters.subtitle')}
          </Box>
        </Box>
        <Row className="flex-wrap">
          <Button variant="outline" onClick={handleUpdateAll} disabled={updating}>
            <Icon name="refresh" size={15} />
            <Text>{updating ? t('filters.updating') : t('filters.updateAll')}</Text>
          </Button>
          <Button variant="primary" onClick={() => setImportOpen(true)}>
            <Icon name="plus" size={15} />
            <Text>{t('filters.importList')}</Text>
          </Button>
        </Row>
      </Row>

      {/* Main Content Grid */}
      <Grid className="min-h-[480px] flex-1 grid-cols-1 gap-[16px] xl:grid-cols-[repeat(4,1fr)] xl:grid-rows-[minmax(0,1fr)] xl:gap-[24px] xl:overflow-hidden">
        {/* Left 3 columns: Filter Lists (scrollable agar tidak meluber saat daftar banyak) */}
        <Card className="max-h-[540px] min-h-0 min-w-0 gap-[12px] overflow-hidden xl:col-span-3 xl:max-h-none">
          <Row className="flex-none justify-between gap-[10px]">
            <Row className="gap-[8px]">
              <Text className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                {t('filters.title')}
              </Text>
              <Chip variant="neutral" className="px-[8px] py-[2px] text-[10px] tabular-nums">
                {`${activeLists.length}/${lists.length}`}
              </Chip>
            </Row>
            <Small className="hidden text-[11px] sm:block">
              {i18n.language === 'en' ? 'Click any icon to customize' : 'Klik ikon filter untuk mengganti'}
            </Small>
          </Row>

          <Stack className="ob-scroll min-h-0 flex-1 gap-[10px] overflow-y-auto pr-[4px]">
            {lists.map((list) => {
              const activeIconId = customIcons[list.id] ?? getDefaultFilterIcon(list);
              const preset =
                FILTER_ICON_PRESETS.find((p) => p.id === activeIconId) ?? FILTER_ICON_PRESETS[0]!;
              const isCustomized = Boolean(customIcons[list.id]);

              return (
                <Row
                  key={list.id}
                  className="min-h-[64px] flex-none flex-wrap gap-[10px] rounded-[14px] bg-[#F7F6FB] px-[12px] py-[10px] sm:flex-nowrap sm:gap-[14px] sm:px-[14px] sm:py-[10px] dark:bg-[#25283B]"
                >
                  <Popover
                    open={iconPickerOpenId === list.id}
                    onOpenChange={(open) => setIconPickerOpenId(open ? list.id : null)}
                  >
                    <PopoverTrigger asChild>
                      <IconButton
                        aria-label={`Ubah ikon ${list.name}`}
                        title={
                          i18n.language === 'en'
                            ? `Change icon (${preset.label})`
                            : `Ubah ikon (${preset.label})`
                        }
                        className={cn(
                          'grid h-[38px] w-[38px] flex-none cursor-pointer place-items-center rounded-[11px] border border-transparent p-0 transition-[transform,border-color] duration-150 hover:scale-[1.04] hover:border-[#5B3FD9]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FD9]',
                          preset.tone,
                        )}
                      >
                        <Icon name={preset.id} size={19} />
                      </IconButton>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-[308px] p-[12px]">
                      <Row className="mb-[10px] justify-between gap-[8px]">
                        <Text className="text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                          {i18n.language === 'en' ? 'Choose filter icon' : 'Pilih ikon filter'}
                        </Text>
                        {isCustomized && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSelectFilterIcon(list.id, null)}
                            className="h-auto p-0 text-[11px] font-medium text-[#5B3FD9] hover:bg-transparent hover:underline dark:text-[#A896FF]"
                          >
                            {i18n.language === 'en' ? 'Reset' : 'Bawaan'}
                          </Button>
                        )}
                      </Row>
                      <Grid className="grid-cols-2 gap-[6px]">
                        {FILTER_ICON_PRESETS.map((opt) => {
                          const selected = opt.id === activeIconId;
                          return (
                            <Button
                              key={opt.id}
                              variant="ghost"
                              size="sm"
                              noMotion
                              onClick={() => handleSelectFilterIcon(list.id, opt.id)}
                              className={cn(
                                'h-auto justify-start gap-[8px] rounded-[10px] border px-[8px] py-[6px] text-left text-[11px] font-medium transition-colors',
                                selected
                                  ? 'border-[#5B3FD9] bg-[#F1EEFF] text-[#4A32C8] hover:bg-[#F1EEFF] dark:border-[#8F79FF] dark:bg-[#2A234E] dark:text-[#E4DEFF]'
                                  : 'border-transparent bg-[#F7F6FB] text-[#14121F] hover:bg-[#EFEFFB] dark:bg-[#25283B] dark:text-[#F2F2F8] dark:hover:bg-[#2E324B]',
                              )}
                            >
                              <Box
                                className={cn(
                                  'grid h-[24px] w-[24px] flex-none place-items-center rounded-[7px]',
                                  opt.tone,
                                )}
                              >
                                <Icon name={opt.id} size={14} />
                              </Box>
                              <Text className="min-w-0 truncate">{opt.label}</Text>
                            </Button>
                          );
                        })}
                      </Grid>
                    </PopoverContent>
                  </Popover>

                  <Box className="flex min-w-0 flex-1 basis-[calc(100%-108px)] items-center gap-[10px] text-[12px] font-semibold text-[#14121F] sm:basis-auto dark:text-[#F2F2F8]">
                    <Box className="min-w-0">
                      <Text className="block truncate">{list.name}</Text>
                      <Small className="mt-[2px] block truncate text-[10px]">{list.description}</Small>
                    </Box>
                  </Box>
                  <Box className="order-last flex w-full items-center justify-between pl-[48px] text-[11px] text-[#6B6B78] sm:order-none sm:block sm:w-[132px] sm:flex-none sm:pl-0 dark:text-[#9698AE]">
                    <Text className="block text-[12px] font-bold tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
                      {t('filters.rulesCount', { count: nf.format(list.ruleCount) })}
                    </Text>
                    <Text className="block truncate text-[10px]">
                      {formatUpdatedLabel(list.updatedAt, t, i18n.language)}
                    </Text>
                  </Box>
                  <Switch
                    aria-label={list.name}
                    checked={list.enabled}
                    onCheckedChange={(checked) => handleToggleList(list.id, checked)}
                  />
                </Row>
              );
            })}
          </Stack>
        </Card>

        {/* Right column: Total + Aturan Kustom */}
        <Stack className="min-h-0 gap-[16px] xl:min-w-[235px] xl:gap-[24px]">
          <Box className="flex flex-col gap-[6px] rounded-[20px] bg-[linear-gradient(160deg,#7B61F0,#4A32C8)] p-[20px] text-white">
            <Box className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-white/20">
              <Icon name="shield-check" size={18} />
            </Box>
            <Box className="mt-[6px] text-[12px] font-semibold">{t('filters.totalActiveTitle')}</Box>
            <Box className="text-[30px] leading-none font-bold tabular-nums">
              {nf.format(totalActiveRules)}
            </Box>
            <Box className="text-[11px] text-[#E4DEFF]">
              {t('filters.activeListsCount', { active: activeLists.length, total: lists.length })}
            </Box>
          </Box>

          <Stack className="min-h-[280px] min-w-0 flex-1 xl:min-h-0">
            <Card className="min-h-0 min-w-0 flex-1 gap-[12px]">
              <Row className="gap-[8px]">
                <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                  <Icon name="code" size={16} />
                </Box>
                <Text className="min-w-0 truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  {t('filters.customRulesTitle')}
                </Text>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setTesterOpen(true)}
                  className="ml-auto h-[22px] rounded-[6px] px-[4px] text-[10px] font-semibold text-[#5B3FD9] hover:bg-[#F1EEFF] dark:text-[#A896FF] dark:hover:bg-[#2A234E]"
                >
                  {t('filters.testUrlBtn')}
                </Button>
              </Row>

              <CodeEditor
                value={customRules}
                onChange={(val) => void setCustomRulesText(val)}
                ariaLabel={t('filters.customRulesTitle')}
                className="min-h-[140px] xl:min-h-0"
              />

              <Row className="flex-none flex-wrap gap-[8px] text-[11px] font-semibold">
                <Chip className="border-[#D4CCF7] bg-[#F7F5FF] text-[#4A32C8] dark:border-[#493D82] dark:bg-[#252042] dark:text-[#C5B8FF]">
                  {t('filters.customRuleBadge', { count: validation.ruleCount })}
                </Chip>
                <Chip className="border-[#BFE6D8] bg-[#EAF8F2] text-[#0B6B50] dark:border-[#1E5947] dark:bg-[#133329] dark:text-[#5BE0B8]">
                  {t('filters.customExceptionBadge', { count: validation.exceptionCount })}
                </Chip>
                <Text
                  className={
                    validation.valid
                      ? 'ml-auto text-[11px] font-medium text-[#0B6B50] dark:text-[#5BE0B8]'
                      : 'ml-auto text-[11px] font-medium text-[#B4472F] dark:text-[#F29B89]'
                  }
                >
                  {validation.valid
                    ? t('filters.syntaxValid')
                    : t('filters.syntaxErrors', { count: validation.errors.length })}
                </Text>
              </Row>

              <Button
                variant="primary"
                onClick={handleSaveRules}
                disabled={savingRules}
                className="h-[40px]"
              >
                <Icon name="plus" size={15} />
                <Text>{t('filters.addRule')}</Text>
              </Button>
            </Card>
          </Stack>
        </Stack>
      </Grid>

      {/* Import Filter List Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('filters.importTitle')}</DialogTitle>
            <DialogDescription>{t('filters.importDesc')}</DialogDescription>
          </DialogHeader>
          <Stack className="mt-[14px] gap-[12px]">
            <Row className="gap-[8px]">
              <Button
                variant={importMode === 'url' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setImportMode('url')}
              >
                {t('filters.importModeUrl')}
              </Button>
              <Button
                variant={importMode === 'file' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setImportMode('file')}
              >
                {t('filters.importModeFile')}
              </Button>
            </Row>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('filters.importName')}</Text>
              <Input
                value={importName}
                onChange={(e) => setImportName(e.target.value)}
                placeholder={t('filters.importNamePlaceholder')}
              />
            </Stack>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('filters.importDescription')}</Text>
              <Input
                value={importDesc}
                onChange={(e) => setImportDesc(e.target.value)}
                placeholder={t('filters.importDescPlaceholder')}
              />
            </Stack>
            {importMode === 'url' ? (
              <Stack className="gap-[6px]">
                <Text className="text-[12px] font-semibold">{t('filters.importUrl')}</Text>
                <Input
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="https://example.com/filters.txt"
                />
              </Stack>
            ) : (
              <Stack className="gap-[8px]">
                <Button variant="outline" size="sm" onClick={handlePickFile}>
                  {t('filters.importFileChoose')}
                </Button>
                {importFilePath && (
                  <Text className="truncate text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
                    {t('filters.importFileSelected', { path: importFilePath })}
                  </Text>
                )}
              </Stack>
            )}
          </Stack>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              {t('filters.cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={handleImportSubmit}
              disabled={
                importing ||
                !importName.trim() ||
                (importMode === 'url' ? !importUrl.trim() : !importFilePath.trim())
              }
            >
              {t('filters.importSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* URL Rule Tester Dialog */}
      <Dialog open={testerOpen} onOpenChange={setTesterOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('filters.testUrlTitle')}</DialogTitle>
            <DialogDescription>{t('filters.testUrlDesc')}</DialogDescription>
          </DialogHeader>
          <Stack className="mt-[14px] gap-[12px]">
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('filters.testTargetUrl')}</Text>
              <Input value={testTarget} onChange={(e) => setTestTarget(e.target.value)} />
            </Stack>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('filters.testSourceUrl')}</Text>
              <Input value={testSource} onChange={(e) => setTestSource(e.target.value)} />
            </Stack>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('filters.testRequestType')}</Text>
              <Select value={testType} onValueChange={setTestType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="script">script</SelectItem>
                  <SelectItem value="image">image</SelectItem>
                  <SelectItem value="xmlhttprequest">xmlhttprequest</SelectItem>
                  <SelectItem value="subdocument">subdocument</SelectItem>
                  <SelectItem value="document">document</SelectItem>
                </SelectContent>
              </Select>
            </Stack>
            {testResult && (
              <Box className="rounded-[12px] bg-[#F7F6FB] p-[12px] text-[12px] dark:bg-[#25283B]">
                <Text
                  className={
                    testResult.matched
                      ? 'block font-bold text-[#B4472F] dark:text-[#F29B89]'
                      : 'block font-bold text-[#0B7A5C] dark:text-[#4CD9B0]'
                  }
                >
                  {testResult.matched ? t('filters.testBlocked') : t('filters.testAllowed')}
                </Text>
                {testResult.filter && (
                  <Text className="mt-[4px] block text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
                    {t('filters.testMatchedRule', { rule: testResult.filter })}
                  </Text>
                )}
                {testResult.exception && (
                  <Text className="mt-[4px] block text-[11px] text-[#0B7A5C] dark:text-[#4CD9B0]">
                    {t('filters.testMatchedException', { rule: testResult.exception })}
                  </Text>
                )}
              </Box>
            )}
          </Stack>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTesterOpen(false)}>
              {t('filters.cancel')}
            </Button>
            <Button variant="primary" onClick={handleRunTest}>
              {t('filters.testRun')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
