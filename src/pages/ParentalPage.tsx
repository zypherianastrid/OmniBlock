import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { open as openFileDialog } from '@tauri-apps/plugin-dialog';
import { listen } from '@tauri-apps/api/event';
import {
  Box,
  Button,
  Card,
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
  Row,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Stack,
  Switch,
  Text,
  type OmniBlockIconName,
} from '@/ui';
import { cn } from '@/lib/cn';
import { isTauriRuntime, type ParentalUrlCheckResult } from '@/lib/ipc';
import { useParentalStore } from '@/features/parental/store';

function formatRelativeTime(
  updatedAt: string | null,
  t: (key: string, opts?: Record<string, unknown>) => string,
  lang: string,
): string {
  if (!updatedAt) return t('parentalPage.notDownloaded');
  const d = new Date(updatedAt);
  if (Number.isNaN(d.getTime())) return t('parentalPage.updatedRelative', { time: updatedAt });
  const isEn = lang === 'en';
  const diffMin = Math.max(1, Math.floor((Date.now() - d.getTime()) / 60000));
  if (diffMin < 60) {
    return t('parentalPage.updatedRelative', {
      time: isEn ? `${diffMin}m ago` : `${diffMin} menit lalu`,
    });
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return t('parentalPage.updatedRelative', {
      time: isEn ? `${diffHours}h ago` : `${diffHours} jam lalu`,
    });
  }
  const diffDays = Math.floor(diffHours / 24);
  return t('parentalPage.updatedRelative', {
    time: isEn ? `${diffDays}d ago` : `${diffDays} hari lalu`,
  });
}

type CategoryKey = 'blockFacebook' | 'blockTwitterX' | 'blockAdult';
type PinModalMode = 'unlock' | 'set' | 'manage' | null;

export function ParentalPage() {
  const { t, i18n } = useTranslation();
  const {
    snapshot,
    loading,
    syncing,
    saving,
    unlockedPin,
    init,
    refresh,
    saveConfig,
    toggleList,
    updateAllLists,
    importFromUrl,
    importFromFile,
    deleteList,
    verifyAndUnlock,
    lockSession,
    setPin,
    removePin,
    testUrl,
  } = useParentalStore();

  const [customTab, setCustomTab] = React.useState<'block' | 'allow'>('block');
  const [draftBlock, setDraftBlock] = React.useState('');
  const [draftAllow, setDraftAllow] = React.useState('');
  const [draftDirty, setDraftDirty] = React.useState(false);

  const [pinModal, setPinModal] = React.useState<PinModalMode>(null);
  const [pinCurrentInput, setPinCurrentInput] = React.useState('');
  const [pinNewInput, setPinNewInput] = React.useState('');
  const [pinConfirmInput, setPinConfirmInput] = React.useState('');
  const [pinError, setPinError] = React.useState('');
  const [pinBusy, setPinBusy] = React.useState(false);

  const [testerOpen, setTesterOpen] = React.useState(false);
  const [testInput, setTestInput] = React.useState('https://www.facebook.com');
  const [testResult, setTestResult] = React.useState<ParentalUrlCheckResult | null>(null);

  const [importOpen, setImportOpen] = React.useState(false);
  const [importMode, setImportMode] = React.useState<'url' | 'file'>('url');
  const [importName, setImportName] = React.useState('');
  const [importRegion, setImportRegion] = React.useState<'id' | 'global'>('id');
  const [importDesc, setImportDesc] = React.useState('');
  const [importUrl, setImportUrl] = React.useState('');
  const [importFilePath, setImportFilePath] = React.useState('');
  const [importing, setImporting] = React.useState(false);

  React.useEffect(() => {
    void init();
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;
    void listen('parental-updated', () => {
      void refresh();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [init, refresh]);

  React.useEffect(() => {
    if (!snapshot || draftDirty) return;
    setDraftBlock(snapshot.config.customBlockDomains);
    setDraftAllow(snapshot.config.allowDomains);
  }, [snapshot, draftDirty]);

  const locale = i18n.language === 'en' ? 'en-US' : 'id-ID';
  const nf = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const config = snapshot?.config;
  const isLocked = Boolean(config?.pinEnabled && !unlockedPin);

  const requireUnlocked = (): boolean => {
    if (!isLocked) return true;
    setPinError('');
    setPinCurrentInput('');
    setPinModal('unlock');
    return false;
  };

  const handleToggleMaster = async (enabled: boolean) => {
    if (!requireUnlocked()) return;
    try {
      await saveConfig({ enabled });
      toast.success(enabled ? t('parentalPage.enabledToast') : t('parentalPage.disabledToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleCategory = async (key: CategoryKey, checked: boolean) => {
    if (!requireUnlocked()) return;
    try {
      await saveConfig({ [key]: checked });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleList = async (id: string, enabled: boolean) => {
    if (!requireUnlocked()) return;
    try {
      await toggleList(id, enabled);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteList = async (id: string) => {
    if (!requireUnlocked()) return;
    try {
      await deleteList(id);
      toast.success(t('parentalPage.listDeletedToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUpdateAll = async () => {
    try {
      const summary = await updateAllLists();
      toast.success(
        t('parentalPage.updateSummary', {
          updated: summary.updatedCount,
          unchanged: summary.unchangedCount,
          failed: summary.failedCount,
        }),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveCustom = async () => {
    if (!requireUnlocked()) return;
    try {
      await saveConfig({
        customBlockDomains: draftBlock,
        allowDomains: draftAllow,
      });
      setDraftDirty(false);
      toast.success(t('parentalPage.rulesSavedToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenPinAction = () => {
    setPinError('');
    setPinCurrentInput('');
    setPinNewInput('');
    setPinConfirmInput('');
    if (!config?.pinEnabled) {
      setPinModal('set');
    } else if (isLocked) {
      setPinModal('unlock');
    } else {
      setPinModal('manage');
    }
  };

  const handlePinUnlockSubmit = async () => {
    if (!/^\d{4,8}$/.test(pinCurrentInput.trim())) {
      setPinError(t('parentalPage.pinFormatError'));
      return;
    }
    setPinBusy(true);
    setPinError('');
    try {
      const ok = await verifyAndUnlock(pinCurrentInput.trim());
      if (!ok) {
        setPinError(t('parentalPage.pinWrongError'));
      } else {
        setPinModal(null);
        setPinCurrentInput('');
        toast.success(t('parentalPage.pinUnlockedToast'));
      }
    } catch (err) {
      setPinError(err instanceof Error ? err.message : String(err));
    } finally {
      setPinBusy(false);
    }
  };

  const handlePinSetSubmit = async () => {
    const cleanNew = pinNewInput.trim();
    if (!/^\d{4,8}$/.test(cleanNew)) {
      setPinError(t('parentalPage.pinFormatError'));
      return;
    }
    if (cleanNew !== pinConfirmInput.trim()) {
      setPinError(t('parentalPage.pinMismatchError'));
      return;
    }
    const current = config?.pinEnabled ? (pinCurrentInput.trim() || unlockedPin) : null;
    if (config?.pinEnabled && !current) {
      setPinError(t('parentalPage.pinWrongError'));
      return;
    }
    setPinBusy(true);
    setPinError('');
    try {
      await setPin(current, cleanNew);
      setPinModal(null);
      setPinCurrentInput('');
      setPinNewInput('');
      setPinConfirmInput('');
      toast.success(t('parentalPage.pinSavedToast'));
    } catch (err) {
      setPinError(err instanceof Error ? err.message : String(err));
    } finally {
      setPinBusy(false);
    }
  };

  const handlePinRemove = async () => {
    const current = pinCurrentInput.trim() || unlockedPin || '';
    if (!current) {
      setPinError(t('parentalPage.pinWrongError'));
      return;
    }
    setPinBusy(true);
    setPinError('');
    try {
      await removePin(current);
      setPinModal(null);
      setPinCurrentInput('');
      setPinNewInput('');
      setPinConfirmInput('');
      toast.success(t('parentalPage.pinRemovedToast'));
    } catch (err) {
      setPinError(err instanceof Error ? err.message : String(err));
    } finally {
      setPinBusy(false);
    }
  };

  const handlePickFile = async () => {
    if (!isTauriRuntime()) return;
    const selected = await openFileDialog({
      multiple: false,
      filters: [{ name: 'Domain / Filter List', extensions: ['txt', 'list'] }],
    });
    if (typeof selected === 'string') {
      setImportFilePath(selected);
    }
  };

  const handleImportSubmit = async () => {
    if (!requireUnlocked() || !importName.trim()) return;
    setImporting(true);
    try {
      if (importMode === 'url') {
        await importFromUrl({
          name: importName.trim(),
          region: importRegion,
          description: importDesc.trim(),
          url: importUrl.trim(),
        });
      } else {
        await importFromFile({
          name: importName.trim(),
          region: importRegion,
          description: importDesc.trim(),
          filePath: importFilePath.trim(),
        });
      }
      toast.success(t('parentalPage.listImportedToast', { name: importName.trim() }));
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
      const res = await testUrl(testInput);
      setTestResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading && !snapshot) {
    return (
      <Stack className="flex-1 gap-[16px]">
        <Skeleton className="h-[56px] w-full" />
        <Skeleton className="h-[140px] w-full rounded-[20px]" />
        <Grid className="grid-cols-1 gap-[16px] md:grid-cols-3">
          <Skeleton className="h-[132px] rounded-[20px]" />
          <Skeleton className="h-[132px] rounded-[20px]" />
          <Skeleton className="h-[132px] rounded-[20px]" />
        </Grid>
      </Stack>
    );
  }

  const enabled = config?.enabled ?? false;
  const lists = snapshot?.lists ?? [];

  const categories: Array<{
    key: CategoryKey;
    icon: OmniBlockIconName;
    title: string;
    desc: string;
    checked: boolean;
    meta: string;
  }> = [
    {
      key: 'blockFacebook',
      icon: 'users',
      title: t('parentalPage.catFacebookTitle'),
      desc: t('parentalPage.catFacebookDesc'),
      checked: config?.blockFacebook ?? true,
      meta: t('parentalPage.catDomainCount', { count: nf.format(21) }),
    },
    {
      key: 'blockTwitterX',
      icon: 'message',
      title: t('parentalPage.catTwitterTitle'),
      desc: t('parentalPage.catTwitterDesc'),
      checked: config?.blockTwitterX ?? true,
      meta: t('parentalPage.catDomainCount', { count: nf.format(23) }),
    },
    {
      key: 'blockAdult',
      icon: 'ban',
      title: t('parentalPage.catAdultTitle'),
      desc: t('parentalPage.catAdultDesc'),
      checked: config?.blockAdult ?? true,
      meta: t('parentalPage.catAdultCount', {
        count: nf.format(snapshot?.activeAdultDomains ?? snapshot?.seedCount ?? 0),
      }),
    },
  ];

  return (
    <Stack className="ob-scroll min-h-0 flex-1 gap-[16px] overflow-y-auto pr-[4px] xl:gap-[20px]">
      {/* Page Header */}
      <Row className="flex-wrap items-start justify-between gap-[12px] xl:flex-nowrap xl:items-center">
        <Box className="min-w-0">
          <Heading level={2} className="text-[24px] font-semibold tracking-[-0.01em]">
            {t('parentalPage.title')}
          </Heading>
          <Text as="p" className="mt-[4px] mb-0 text-[13px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('parentalPage.subtitle')}
          </Text>
        </Box>
        <Row className="flex-wrap gap-[8px] xl:flex-none xl:flex-nowrap">
          {config?.pinEnabled && !isLocked && (
            <Button
              variant="outline"
              size="sm"
              className="h-[36px] whitespace-nowrap px-[12px]"
              onClick={() => {
                lockSession();
                toast.success(t('parentalPage.pinLockedToast'));
              }}
            >
              <Icon name="lock" size={16} />
              <Text>{t('parentalPage.pinLockBtn')}</Text>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-[36px] whitespace-nowrap px-[12px]"
            onClick={handleOpenPinAction}
          >
            <Icon name={isLocked ? 'unlock' : 'key'} size={16} />
            <Text>
              {!config?.pinEnabled
                ? t('parentalPage.pinSetupBtn')
                : isLocked
                  ? t('parentalPage.pinUnlockBtn')
                  : t('parentalPage.pinSetupBtn')}
            </Text>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-[36px] whitespace-nowrap px-[12px]"
            onClick={() => setTesterOpen(true)}
          >
            <Icon name="search" size={16} />
            <Text>{t('parentalPage.testUrlBtn')}</Text>
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="h-[36px] whitespace-nowrap px-[14px]"
            onClick={() => void handleUpdateAll()}
            disabled={syncing}
          >
            <Icon name="refresh" size={16} />
            <Text>
              {syncing ? t('parentalPage.updatingListsBtn') : t('parentalPage.updateListsBtn')}
            </Text>
          </Button>
        </Row>
      </Row>

      {/* Master Status Card + 3 Compact Tabular Metrics */}
      <Card className="gap-[20px] border border-[#14121F]/8 p-[20px] sm:p-[24px] dark:border-[#F2F2F8]/8">
        <Row className="flex-wrap items-center justify-between gap-[16px]">
          <Row className="min-w-0 flex-1 gap-[14px]">
            <Box
              className={cn(
                'grid h-[40px] w-[40px] flex-none place-items-center rounded-[12px] transition-colors duration-150',
                enabled
                  ? 'bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]'
                  : 'bg-[#F4F4F6] text-[#6B6B78] dark:bg-[#25283B] dark:text-[#9698AE]',
              )}
            >
              <Icon name="shield-check" size={18} />
            </Box>
            <Box className="min-w-0">
              <Row className="items-start gap-[8px]">
                <Box
                  aria-hidden="true"
                  className={cn(
                    'mt-[7px] h-[8px] w-[8px] flex-none rounded-full',
                    enabled ? 'bg-[#0B7A5C]' : 'bg-[#6B6B78]',
                  )}
                />
                <Text className="text-[16px] leading-[1.35] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  {enabled
                    ? t('parentalPage.statusActiveTitle')
                    : t('parentalPage.statusInactiveTitle')}
                </Text>
              </Row>
              <Text
                as="p"
                className="mt-[4px] mb-0 text-[13px] text-[#6B6B78] dark:text-[#9698AE]"
              >
                {enabled
                  ? t('parentalPage.statusActiveDesc')
                  : t('parentalPage.statusInactiveDesc')}
              </Text>
            </Box>
          </Row>
          <Switch
            aria-label={t('parentalPage.title')}
            checked={enabled}
            disabled={saving}
            onCheckedChange={(checked) => void handleToggleMaster(checked)}
          />
        </Row>

        <Grid className="grid-cols-1 gap-[12px] border-t border-[#14121F]/8 pt-[16px] sm:grid-cols-3 dark:border-[#F2F2F8]/8">
          <Box className="rounded-[12px] bg-[#F7F6FB] p-[16px] dark:bg-[#25283B]">
            <Text className="block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {t('parentalPage.metricAdult')}
            </Text>
            <Text className="mt-[8px] block text-[28px] leading-none font-medium tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
              {nf.format(snapshot?.activeAdultDomains ?? 0)}
            </Text>
            <Text className="mt-[8px] block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {t('parentalPage.metricSeedNote', { count: nf.format(snapshot?.seedCount ?? 0) })}
            </Text>
          </Box>
          <Box className="rounded-[12px] bg-[#F7F6FB] p-[16px] dark:bg-[#25283B]">
            <Text className="block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {t('parentalPage.metricSocial')}
            </Text>
            <Text className="mt-[8px] block text-[28px] leading-none font-medium tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
              {nf.format(snapshot?.activeSocialDomains ?? 0)}
            </Text>
            <Text className="mt-[8px] block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              Facebook & Twitter / X
            </Text>
          </Box>
          <Box className="rounded-[12px] bg-[#F7F6FB] p-[16px] dark:bg-[#25283B]">
            <Text className="block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {t('parentalPage.metricBlockedToday')}
            </Text>
            <Text className="mt-[8px] block text-[28px] leading-none font-medium tabular-nums text-[#5B3FD9] dark:text-[#A896FF]">
              {nf.format(snapshot?.blockedToday ?? 0)}
            </Text>
            <Text className="mt-[8px] block text-[12px] tabular-nums text-[#6B6B78] dark:text-[#9698AE]">
              {t('parentalPage.metricBlockedTotal', {
                count: nf.format(snapshot?.blockedTotal ?? 0),
              })}
            </Text>
          </Box>
        </Grid>
      </Card>

      {/* Quiet PIN Lock Hint */}
      {config?.pinEnabled && (
        <Row className="flex-wrap items-center justify-between gap-[12px] rounded-[12px] border border-[#14121F]/8 bg-[#F7F6FB] px-[16px] py-[12px] dark:border-[#F2F2F8]/8 dark:bg-[#1E2030]">
          <Row className="gap-[10px]">
            <Icon
              name={isLocked ? 'lock' : 'unlock'}
              size={16}
              className="text-[#6B6B78] dark:text-[#9698AE]"
            />
            <Text className="text-[13px] text-[#6B6B78] dark:text-[#9698AE]">
              {isLocked ? t('parentalPage.pinActiveHint') : t('parentalPage.pinUnlockedHint')}
            </Text>
          </Row>
          {isLocked && (
            <Button variant="outline" size="sm" onClick={handleOpenPinAction}>
              {t('parentalPage.pinUnlockBtn')}
            </Button>
          )}
        </Row>
      )}

      {/* 3 Category Controls */}
      <Stack className="gap-[12px]">
        <Text className="text-[14px] font-medium text-[#14121F] dark:text-[#F2F2F8]">
          {t('parentalPage.categoriesTitle')}
        </Text>
        <Grid className="grid-cols-1 gap-[16px] md:grid-cols-3">
          {categories.map((cat) => {
            const effectiveOn = enabled && cat.checked;
            return (
              <Card
                key={cat.key}
                className="justify-between gap-[16px] border border-[#14121F]/8 p-[20px] dark:border-[#F2F2F8]/8"
              >
                <Row className="items-start justify-between gap-[12px]">
                  <Box className="grid h-[36px] w-[36px] flex-none place-items-center rounded-[10px] bg-[#F4F4F6] text-[#14121F] dark:bg-[#25283B] dark:text-[#F2F2F8]">
                    <Icon name={cat.icon} size={18} />
                  </Box>
                  <Switch
                    aria-label={cat.title}
                    checked={cat.checked}
                    disabled={saving}
                    onCheckedChange={(checked) => void handleToggleCategory(cat.key, checked)}
                  />
                </Row>
                <Box>
                  <Text className="block text-[15px] font-medium text-[#14121F] dark:text-[#F2F2F8]">
                    {cat.title}
                  </Text>
                  <Text
                    as="p"
                    className="mt-[4px] mb-0 text-[13px] leading-[1.45] text-[#6B6B78] dark:text-[#9698AE]"
                  >
                    {cat.desc}
                  </Text>
                </Box>
                <Row className="justify-between border-t border-[#14121F]/8 pt-[12px] text-[12px] text-[#6B6B78] dark:border-[#F2F2F8]/8 dark:text-[#9698AE]">
                  <Row className="gap-[6px]">
                    <Box
                      aria-hidden="true"
                      className={cn(
                        'h-[6px] w-[6px] rounded-full',
                        effectiveOn ? 'bg-[#0B7A5C]' : 'bg-[#6B6B78]',
                      )}
                    />
                    <Text>
                      {effectiveOn ? t('parentalPage.catActive') : t('parentalPage.catInactive')}
                    </Text>
                  </Row>
                  <Text className="tabular-nums">{cat.meta}</Text>
                </Row>
              </Card>
            );
          })}
        </Grid>
      </Stack>

      {/* Detail Grid: Lists (wider) + Custom Domains (narrower) */}
      <Grid className="grid-cols-1 gap-[16px] pb-[8px] xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Adult Blocklist Sources */}
        <Card className="gap-[16px] border border-[#14121F]/8 p-[20px] dark:border-[#F2F2F8]/8">
          <Row className="flex-wrap items-center justify-between gap-[12px] sm:flex-nowrap">
            <Box className="min-w-0">
              <Text className="block text-[15px] font-medium text-[#14121F] dark:text-[#F2F2F8]">
                {t('parentalPage.listsTitle')}
              </Text>
              <Text className="mt-[4px] block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
                {t('parentalPage.listsSubtitle')}
              </Text>
            </Box>
            <Button
              variant="outline"
              size="sm"
              className="h-[34px] flex-none whitespace-nowrap px-[12px]"
              onClick={() => {
                if (requireUnlocked()) setImportOpen(true);
              }}
            >
              <Icon name="plus" size={16} />
              <Text>{t('parentalPage.importBtn')}</Text>
            </Button>
          </Row>

          <Stack className="gap-[8px]">
            {lists.map((list) => {
              const isIndonesia = list.region === 'id';
              return (
                <Row
                  key={list.id}
                  className="min-h-[68px] flex-wrap items-center gap-[12px] rounded-[12px] bg-[#F7F6FB] px-[16px] py-[12px] sm:flex-nowrap dark:bg-[#25283B]"
                >
                  <Box className="grid h-[36px] w-[36px] flex-none place-items-center rounded-[10px] bg-white text-[#6B6B78] dark:bg-[#1E2030] dark:text-[#9698AE]">
                    <Icon name={isIndonesia ? 'shield' : 'globe'} size={18} />
                  </Box>
                  <Box className="min-w-0 flex-1">
                    <Row className="flex-wrap items-center gap-[8px]">
                      <Text className="text-[13px] font-medium text-[#14121F] dark:text-[#F2F2F8]">
                        {list.name}
                      </Text>
                      <Chip
                        variant={isIndonesia ? 'brand' : 'neutral'}
                        className="flex-none rounded-[6px] px-[8px] py-[2px] text-[11px] font-normal"
                      >
                        {isIndonesia ? t('parentalPage.regionId') : t('parentalPage.regionGlobal')}
                      </Chip>
                    </Row>
                    <Text className="mt-[2px] block truncate text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
                      {list.description}
                    </Text>
                  </Box>
                  <Box className="w-full text-left sm:w-[124px] sm:flex-none sm:text-right">
                    <Text className="block text-[12px] font-medium tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
                      {t('parentalPage.domainsCount', { count: nf.format(list.domainCount) })}
                    </Text>
                    <Text className="block truncate text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
                      {formatRelativeTime(list.updatedAt, t, i18n.language)}
                    </Text>
                  </Box>
                  <Row className="gap-[8px]">
                    {list.isCustom && (
                      <IconButton
                        size="sm"
                        variant="ghost"
                        aria-label={t('parentalPage.deleteList')}
                        onClick={() => void handleDeleteList(list.id)}
                        className="h-[32px] w-[32px] text-[#B4472F] hover:bg-[#FDF0ED] dark:text-[#F29B89]"
                      >
                        <Icon name="trash" size={16} />
                      </IconButton>
                    )}
                    <Switch
                      aria-label={list.name}
                      checked={list.enabled}
                      onCheckedChange={(checked) => void handleToggleList(list.id, checked)}
                    />
                  </Row>
                </Row>
              );
            })}
          </Stack>
        </Card>

        {/* Custom Block / Allow Domains */}
        <Card className="gap-[16px] border border-[#14121F]/8 p-[20px] dark:border-[#F2F2F8]/8">
          <Box>
            <Text className="block text-[15px] font-medium text-[#14121F] dark:text-[#F2F2F8]">
              {t('parentalPage.customTitle')}
            </Text>
            <Text className="mt-[4px] block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {customTab === 'block'
                ? t('parentalPage.customBlockDesc')
                : t('parentalPage.customAllowDesc')}
            </Text>
          </Box>

          <Row className="gap-[4px] rounded-[10px] bg-[#F4F4F6] p-[4px] dark:bg-[#25283B]">
            <Button
              variant="ghost"
              size="sm"
              noMotion
              onClick={() => setCustomTab('block')}
              className={cn(
                'h-[32px] flex-1 rounded-[6px] text-[13px] font-medium transition-colors duration-150',
                customTab === 'block'
                  ? 'bg-white text-[#14121F] hover:bg-white dark:bg-[#1E2030] dark:text-[#F2F2F8]'
                  : 'text-[#6B6B78] hover:text-[#14121F] dark:text-[#9698AE] dark:hover:text-[#F2F2F8]',
              )}
            >
              {t('parentalPage.customTabBlock')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              noMotion
              onClick={() => setCustomTab('allow')}
              className={cn(
                'h-[32px] flex-1 rounded-[6px] text-[13px] font-medium transition-colors duration-150',
                customTab === 'allow'
                  ? 'bg-white text-[#14121F] hover:bg-white dark:bg-[#1E2030] dark:text-[#F2F2F8]'
                  : 'text-[#6B6B78] hover:text-[#14121F] dark:text-[#9698AE] dark:hover:text-[#F2F2F8]',
              )}
            >
              {t('parentalPage.customTabAllow')}
            </Button>
          </Row>

          <CodeEditor
            value={customTab === 'block' ? draftBlock : draftAllow}
            onChange={(val) => {
              setDraftDirty(true);
              if (customTab === 'block') setDraftBlock(val);
              else setDraftAllow(val);
            }}
            ariaLabel={
              customTab === 'block'
                ? t('parentalPage.customTabBlock')
                : t('parentalPage.customTabAllow')
            }
            className="min-h-[240px]"
          />

          <Button
            variant="primary"
            onClick={() => void handleSaveCustom()}
            disabled={saving}
            className="h-[40px]"
          >
            {saving ? t('parentalPage.savingRulesBtn') : t('parentalPage.saveRulesBtn')}
          </Button>
        </Card>
      </Grid>

      {/* PIN Dialog */}
      <Dialog open={pinModal !== null} onOpenChange={(open) => !open && setPinModal(null)}>
        <DialogContent>
          {pinModal === 'unlock' && (
            <>
              <DialogHeader>
                <DialogTitle>{t('parentalPage.pinDialogUnlockTitle')}</DialogTitle>
                <DialogDescription>{t('parentalPage.pinDialogUnlockDesc')}</DialogDescription>
              </DialogHeader>
              <Stack className="mt-[16px] gap-[12px]">
                <Stack className="gap-[6px]">
                  <Text className="text-[12px] font-medium">{t('parentalPage.pinCurrentLabel')}</Text>
                  <Input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    autoComplete="off"
                    value={pinCurrentInput}
                    onChange={(e) => setPinCurrentInput(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handlePinUnlockSubmit();
                    }}
                  />
                </Stack>
                {pinError && (
                  <Text className="text-[12px] text-[#B4472F] dark:text-[#F29B89]">{pinError}</Text>
                )}
              </Stack>
              <DialogFooter>
                <Button variant="outline" onClick={() => setPinModal(null)}>
                  {t('parentalPage.cancel')}
                </Button>
                <Button variant="primary" disabled={pinBusy} onClick={() => void handlePinUnlockSubmit()}>
                  {t('parentalPage.pinUnlockSubmitBtn')}
                </Button>
              </DialogFooter>
            </>
          )}

          {(pinModal === 'set' || pinModal === 'manage') && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {pinModal === 'set'
                    ? t('parentalPage.pinDialogSetTitle')
                    : t('parentalPage.pinDialogManageTitle')}
                </DialogTitle>
                <DialogDescription>
                  {pinModal === 'set'
                    ? t('parentalPage.pinDialogSetDesc')
                    : t('parentalPage.pinDialogManageDesc')}
                </DialogDescription>
              </DialogHeader>
              <Stack className="mt-[16px] gap-[12px]">
                {pinModal === 'manage' && (
                  <Stack className="gap-[6px]">
                    <Text className="text-[12px] font-medium">{t('parentalPage.pinCurrentLabel')}</Text>
                    <Input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      autoComplete="off"
                      value={pinCurrentInput}
                      placeholder={unlockedPin ? '••••' : ''}
                      onChange={(e) => setPinCurrentInput(e.target.value.replace(/\D/g, ''))}
                    />
                  </Stack>
                )}
                <Stack className="gap-[6px]">
                  <Text className="text-[12px] font-medium">{t('parentalPage.pinNewLabel')}</Text>
                  <Input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    autoComplete="off"
                    value={pinNewInput}
                    onChange={(e) => setPinNewInput(e.target.value.replace(/\D/g, ''))}
                  />
                </Stack>
                <Stack className="gap-[6px]">
                  <Text className="text-[12px] font-medium">{t('parentalPage.pinConfirmLabel')}</Text>
                  <Input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    autoComplete="off"
                    value={pinConfirmInput}
                    onChange={(e) => setPinConfirmInput(e.target.value.replace(/\D/g, ''))}
                  />
                </Stack>
                {pinError && (
                  <Text className="text-[12px] text-[#B4472F] dark:text-[#F29B89]">{pinError}</Text>
                )}
              </Stack>
              <DialogFooter className="flex-wrap gap-[8px]">
                {pinModal === 'manage' && (
                  <Button
                    variant="outline"
                    disabled={pinBusy}
                    onClick={() => void handlePinRemove()}
                    className="mr-auto border-[#B4472F] text-[#B4472F] hover:bg-[#FDF0ED]"
                  >
                    {t('parentalPage.pinRemoveBtn')}
                  </Button>
                )}
                <Button variant="outline" onClick={() => setPinModal(null)}>
                  {t('parentalPage.cancel')}
                </Button>
                <Button variant="primary" disabled={pinBusy} onClick={() => void handlePinSetSubmit()}>
                  {t('parentalPage.pinSaveBtn')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* URL Tester Dialog */}
      <Dialog open={testerOpen} onOpenChange={setTesterOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('parentalPage.testDialogTitle')}</DialogTitle>
            <DialogDescription>{t('parentalPage.testDialogDesc')}</DialogDescription>
          </DialogHeader>
          <Stack className="mt-[16px] gap-[12px]">
            <Input
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              placeholder={t('parentalPage.testInputPlaceholder')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleRunTest();
              }}
            />
            {testResult && (
              <Box className="rounded-[12px] border border-[#14121F]/8 bg-[#F7F6FB] p-[12px] dark:border-[#F2F2F8]/8 dark:bg-[#25283B]">
                <Text
                  className={cn(
                    'block text-[13px] font-medium',
                    testResult.blocked
                      ? 'text-[#B4472F] dark:text-[#F29B89]'
                      : 'text-[#0B7A5C] dark:text-[#4CD9B0]',
                  )}
                >
                  {testResult.blocked
                    ? t('parentalPage.testBlockedLabel')
                    : t('parentalPage.testAllowedLabel')}
                </Text>
                {testResult.reason && (
                  <Text className="mt-[4px] block text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
                    {testResult.reason}
                  </Text>
                )}
                {testResult.matchedRule && (
                  <Text className="mt-[2px] block font-mono text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
                    {t('parentalPage.testRuleLabel', { rule: testResult.matchedRule })}
                  </Text>
                )}
              </Box>
            )}
          </Stack>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTesterOpen(false)}>
              {t('parentalPage.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void handleRunTest()}>
              {t('parentalPage.testRunBtn')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import List Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('parentalPage.importDialogTitle')}</DialogTitle>
            <DialogDescription>{t('parentalPage.importDialogDesc')}</DialogDescription>
          </DialogHeader>
          <Stack className="mt-[16px] gap-[12px]">
            <Row className="gap-[8px]">
              <Button
                variant={importMode === 'url' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setImportMode('url')}
              >
                {t('parentalPage.importModeUrl')}
              </Button>
              <Button
                variant={importMode === 'file' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setImportMode('file')}
              >
                {t('parentalPage.importModeFile')}
              </Button>
            </Row>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-medium">{t('parentalPage.importNameLabel')}</Text>
              <Input
                value={importName}
                onChange={(e) => setImportName(e.target.value)}
                placeholder={t('parentalPage.importNamePlaceholder')}
              />
            </Stack>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-medium">{t('parentalPage.importRegionLabel')}</Text>
              <Select
                value={importRegion}
                onValueChange={(v) => setImportRegion(v === 'id' ? 'id' : 'global')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="id">{t('parentalPage.regionId')}</SelectItem>
                  <SelectItem value="global">{t('parentalPage.regionGlobal')}</SelectItem>
                </SelectContent>
              </Select>
            </Stack>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-medium">{t('parentalPage.importDescLabel')}</Text>
              <Input
                value={importDesc}
                onChange={(e) => setImportDesc(e.target.value)}
                placeholder={t('parentalPage.importDescPlaceholder')}
              />
            </Stack>
            {importMode === 'url' ? (
              <Stack className="gap-[6px]">
                <Text className="text-[12px] font-medium">{t('parentalPage.importUrlLabel')}</Text>
                <Input
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="https://example.com/domains.txt"
                />
              </Stack>
            ) : (
              <Stack className="gap-[8px]">
                <Button variant="outline" size="sm" onClick={() => void handlePickFile()}>
                  {t('parentalPage.importChooseFile')}
                </Button>
                {importFilePath && (
                  <Text className="truncate text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
                    {t('parentalPage.importFileSelected', { path: importFilePath })}
                  </Text>
                )}
              </Stack>
            )}
          </Stack>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              {t('parentalPage.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={
                importing ||
                !importName.trim() ||
                (importMode === 'url' ? !importUrl.trim() : !importFilePath.trim())
              }
              onClick={() => void handleImportSubmit()}
            >
              {t('parentalPage.importSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
