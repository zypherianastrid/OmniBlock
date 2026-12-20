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
  Grid,
  Heading,
  Icon,
  Row,
  SegmentedControl,
  Skeleton,
  Small,
  Stack,
  Switch,
  Text,
} from '@/ui';
import { openUrl } from '@tauri-apps/plugin-opener';
import { ipc, isTauriRuntime, type AppSettings } from '@/lib/ipc';
import { useSettingsStore } from '@/features/settings/store';
import { useProtectionStore } from '@/features/protection/store';
import { useProfilesStore } from '@/features/profiles/store';

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const {
    draft,
    appInfo,
    loading,
    saving,
    checkingUpdate,
    installingUpdate,
    updateResult,
    updateDraft,
    saveDraft,
    resetAll,
    checkUpdate,
    installUpdate,
  } = useSettingsStore();

  const [resetDialogOpen, setResetDialogOpen] = React.useState(false);
  const [caDialogOpen, setCaDialogOpen] = React.useState(false);

  const {
    config: protConfig,
    caStatus,
    init: initProtection,
    updateConfig: updateProtection,
    installCa,
    removeCa,
  } = useProtectionStore();

  const { profiles, init: initProfiles, switchTo } = useProfilesStore();

  React.useEffect(() => {
    void initProtection();
    void initProfiles();
  }, [initProtection, initProfiles]);

  const version = appInfo?.version ?? '1.2.0';

  const handleSave = async () => {
    try {
      await saveDraft();
      toast.success(t('settings.savedToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConfirmReset = async () => {
    try {
      await resetAll();
      setResetDialogOpen(false);
      toast.success(t('settings.resetToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleTestNotification = async () => {
    try {
      await ipc.testNotification(
        t('settings.general.testNotificationTitle'),
        t('settings.general.testNotificationBody'),
      );
      toast.success(t('settings.general.testNotificationSent'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCheckUpdate = async () => {
    try {
      const res = await checkUpdate();
      if (res.status === 'available') {
        toast.info(
          t('settings.updates.updateAvailable', { version: res.latestVersion ?? '' }),
        );
      } else if (res.status === 'up_to_date') {
        toast.success(t('settings.updates.upToDate'));
      } else if (res.status === 'error') {
        toast.error(res.message || t('settings.updates.updateError'));
      } else {
        toast.info(t('settings.updates.updateDisabled'));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleInstallUpdate = async () => {
    if (!updateResult) return;
    try {
      await installUpdate(updateResult, true);
      toast.success(t('settings.updates.updateInstalledToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenReleaseNotes = (url: string) => {
    if (isTauriRuntime()) {
      void openUrl(url).catch((err) =>
        toast.error(err instanceof Error ? err.message : String(err)),
      );
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const updateAvailable =
    updateResult?.status === 'available' && Boolean(updateResult.latestVersion);
  const updateHasError = updateResult?.status === 'error';

  if (loading) {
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
          <Heading level={1}>{t('settings.title')}</Heading>
          <Box className="mt-[4px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('settings.subtitle')}
          </Box>
        </Box>
        <Row className="flex-wrap">
          <Button variant="outline" onClick={() => setResetDialogOpen(true)} disabled={saving}>
            <Icon name="refresh" size={14} />
            <Text>{t('settings.reset')}</Text>
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            <Icon name="check" size={15} />
            <Text>{saving ? t('settings.saving') : t('settings.save')}</Text>
          </Button>
        </Row>
      </Row>

      {/* Main Content Grid */}
      <Grid className="min-h-0 flex-1 grid-cols-1 gap-[16px] xl:grid-cols-[minmax(0,2.75fr)_minmax(290px,1.25fr)] xl:grid-rows-[minmax(0,1fr)] xl:gap-[24px]">
        {/* Left column: Umum + Perlindungan */}
        <Stack className="gap-[16px] xl:gap-[24px]">
          <Card className="flex-[4] gap-[14px]">
            <Row className="gap-[10px]">
              <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                <Icon name="settings" size={16} />
              </Box>
              <Text className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                {t('settings.general.title')}
              </Text>
            </Row>

            <Stack className="flex-1 gap-[8px] xl:gap-[4px]">
              {/* 1. Startup */}
              <Row className="min-h-[44px] flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="power" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.general.startup')}
                    <Small>{t('settings.general.startupDesc')}</Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.general.startup')}
                  checked={draft.launchOnStartup}
                  onCheckedChange={(checked) => updateDraft('launchOnStartup', checked)}
                />
              </Row>

              {/* 2. Notifications */}
              <Row className="flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="bell" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.general.notifications')}
                    <Small>{t('settings.general.notificationsDesc')}</Small>
                  </Box>
                </Box>
                {draft.notificationsEnabled && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleTestNotification}
                    className="h-[28px] rounded-[8px] px-[10px] text-[11px] font-semibold text-[#5B3FD9] hover:bg-[#F1EEFF] dark:text-[#A896FF] dark:hover:bg-[#2A234E]"
                  >
                    {t('settings.general.testNotification')}
                  </Button>
                )}
                <Switch
                  aria-label={t('settings.general.notifications')}
                  checked={draft.notificationsEnabled}
                  onCheckedChange={(checked) => updateDraft('notificationsEnabled', checked)}
                />
              </Row>

              {/* 3. Silent Mode */}
              <Row className="flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="moon" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.general.silentMode')}
                    <Small>{t('settings.general.silentModeDesc')}</Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.general.silentMode')}
                  checked={draft.silentMode}
                  onCheckedChange={(checked) => updateDraft('silentMode', checked)}
                />
              </Row>

              {/* 4. Language */}
              <Row className="flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="globe" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.general.language')}
                    <Small>
                      {draft.language === 'id'
                        ? t('settings.general.languageDescId')
                        : t('settings.general.languageDescEn')}
                    </Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.general.language')}
                  checked={draft.language === 'id'}
                  onCheckedChange={(checked) => updateDraft('language', checked ? 'id' : 'en')}
                />
              </Row>
            </Stack>
          </Card>

          {/* Perlindungan Card */}
          <Card className="flex-[5] gap-[14px]">
            <Row className="flex-wrap gap-[10px]">
              <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                <Icon name="shield" size={16} />
              </Box>
              <Text className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                {t('settings.protection.title')}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  void ipc
                    .restoreNetwork()
                    .then(() => {
                      toast.success(t('settings.protection.restoreNetworkToast'));
                      return initProtection();
                    })
                    .catch((err) => toast.error(err instanceof Error ? err.message : String(err)));
                }}
                className="ml-auto h-[24px] px-[8px] text-[10px] font-semibold text-[#6B6B78] hover:text-[#14121F] dark:text-[#9698AE] dark:hover:text-[#F2F2F8]"
              >
                {t('settings.protection.restoreNetwork')}
              </Button>
              {caStatus?.installed ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void removeCa().then(() => toast.success(t('protectionPage.caRemovedToast')))
                  }
                  className="h-[24px] px-[8px] text-[10px] font-semibold text-[#B4472F]"
                >
                  {t('settings.protection.caRemove')}
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCaDialogOpen(true)}
                  className="h-[24px] px-[8px] text-[10px] font-semibold text-[#5B3FD9] dark:text-[#A896FF]"
                >
                  {t('settings.protection.caInstall')}
                </Button>
              )}
            </Row>

            <Stack className="flex-1 gap-[8px] xl:gap-[4px]">
              <Row className="min-h-[44px] flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="lock" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.protection.httpsFilter')}
                    <Small>{t('settings.protection.httpsFilterDesc')}</Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.protection.httpsFilter')}
                  checked={protConfig.httpsFilter}
                  onCheckedChange={(checked) => {
                    if (checked && !caStatus?.installed) {
                      setCaDialogOpen(true);
                      return;
                    }
                    void updateProtection({ httpsFilter: checked });
                  }}
                />
              </Row>

              <Row className="flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="tracker-block" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.protection.trackers')}
                    <Small>{t('settings.protection.trackersDesc')}</Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.protection.trackers')}
                  checked={protConfig.antiTracker}
                  onCheckedChange={(checked) => void updateProtection({ antiTracker: checked })}
                />
              </Row>

              <Row className="flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="shield" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.protection.malware')}
                    <Small>{t('settings.protection.malwareDesc')}</Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.protection.malware')}
                  checked={protConfig.malwareBlock}
                  onCheckedChange={(checked) => void updateProtection({ malwareBlock: checked })}
                />
              </Row>

              <Row className="flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="ad-block" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.protection.cosmetic')}
                    <Small>{t('settings.protection.cosmeticDesc')}</Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.protection.cosmetic')}
                  checked={protConfig.cosmeticFilter}
                  onCheckedChange={(checked) => void updateProtection({ cosmeticFilter: checked })}
                />
              </Row>

              <Row className="flex-1 gap-[14px]">
                <Box className="grid text-[#5B3FD9] dark:text-[#8F79FF]">
                  <Icon name="database" size={20} />
                </Box>
                <Box className="flex flex-1 items-center gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box>
                    {t('settings.protection.dns')}
                    <Small>{t('settings.protection.dnsDesc')}</Small>
                  </Box>
                </Box>
                <Switch
                  aria-label={t('settings.protection.dns')}
                  checked={protConfig.dnsBlocker}
                  onCheckedChange={(checked) => void updateProtection({ dnsBlocker: checked })}
                />
              </Row>
            </Stack>
          </Card>
        </Stack>

        {/* Right column: Profil Pengguna + Pembaruan & Tampilan + Bantuan */}
        <Box className="grid grid-cols-1 gap-[16px] md:grid-cols-2 xl:flex xl:flex-col xl:gap-[24px]">
          <Box className="flex flex-col gap-[8px] rounded-[20px] bg-[linear-gradient(160deg,#7B61F0,#4A32C8)] p-[20px] text-white">
            <Row className="gap-[8px]">
              <Box className="grid h-[28px] w-[28px] flex-none place-items-center rounded-[8px] bg-white/18">
                <Icon name="users" size={15} />
              </Box>
              <Box className="text-[13px] font-semibold">{t('settingsProfiles.title')}</Box>
            </Row>
            <Box className="mb-[4px] text-[11px] text-[#E4DEFF]">
              {t('settingsProfiles.subtitle')}
            </Box>
            {profiles.slice(0, 3).map((prof) => {
              const activeId = appInfo?.activeProfile.id ?? draft.activeProfileId;
              const active = prof.id === activeId;
              return (
                <Row
                  key={prof.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => void switchTo(prof.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void switchTo(prof.id);
                    }
                  }}
                  className={
                    active
                      ? 'h-[44px] cursor-pointer gap-[10px] rounded-[12px] bg-white/20 px-[10px]'
                      : 'h-[44px] cursor-pointer gap-[10px] rounded-[12px] bg-white/8 px-[10px] hover:bg-white/15'
                  }
                >
                  <Box className="grid h-[28px] w-[28px] flex-none place-items-center rounded-[9px] bg-white/22 text-[12px] font-bold">
                    {prof.name.slice(0, 1).toUpperCase()}
                  </Box>
                  <Box className="min-w-0 flex-1 leading-[1.25]">
                    <Box className="text-[12px] font-bold">{prof.name}</Box>
                    <Box className="text-[10px] text-[#E4DEFF]">{prof.scopeLabel}</Box>
                  </Box>
                  {active ? (
                    <Box className="grid h-[18px] w-[18px] flex-none place-items-center rounded-full bg-white text-[#4A32C8]">
                      <Icon name="check" size={11} />
                    </Box>
                  ) : (
                    <Box className="h-[18px] w-[18px] flex-none rounded-full border-[1.5px] border-white/50" />
                  )}
                </Row>
              );
            })}
            <Button
              variant="surface"
              onClick={() => navigate('/profiles')}
              className="mt-[6px] h-[40px] border-0 bg-white text-[#4A32C8] hover:bg-white/95"
            >
              {t('settingsProfiles.addProfile')}
            </Button>
          </Box>

          <Card className="justify-between gap-[16px] p-[20px]">
            <Stack className="gap-[14px]">
              <Row className="gap-[10px]">
                <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                  <Icon name="sun" size={16} />
                </Box>
                <Box className="min-w-0">
                  <Text className="block text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                    {t('settings.updates.title')}
                  </Text>
                  <Small className="text-[10px]">
                    {i18n.language === 'en' ? 'App version & theme' : 'Versi aplikasi & tema'}
                  </Small>
                </Box>
              </Row>

              <Row className="justify-between gap-[10px] rounded-[14px] border border-[#ECECF1] bg-[#F7F6FB] p-[12px] text-[12px] font-semibold text-[#14121F] dark:border-[#2C3045] dark:bg-[#25283B] dark:text-[#F2F2F8]">
                <Row className="min-w-0 gap-[10px]">
                  <Box
                    className={
                      updateAvailable
                        ? 'grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]'
                        : updateHasError
                          ? 'grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#FDECEC] text-[#B42318] dark:bg-[#3A1E20] dark:text-[#F97066]'
                          : 'grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#DFF5EE] text-[#0B7A5C] dark:bg-[#133329] dark:text-[#4CD9B0]'
                    }
                  >
                    <Icon
                      name={
                        updateAvailable
                          ? 'download'
                          : updateHasError
                            ? 'alert'
                            : 'check-circle'
                      }
                      size={16}
                    />
                  </Box>
                  <Box className="min-w-0">
                    <Text className="block truncate tabular-nums">
                      {t('settings.updates.version', { version })}
                    </Text>
                    <Small className="mt-[2px] block truncate text-[10px]">
                      {updateAvailable
                        ? t('settings.updates.updateAvailable', {
                            version: updateResult?.latestVersion ?? '',
                          })
                        : updateHasError
                          ? t('settings.updates.updateError')
                          : appInfo?.osArch
                            ? `${t('settings.updates.upToDate')} · ${appInfo.osArch}`
                            : t('settings.updates.upToDate')}
                    </Small>
                  </Box>
                </Row>
                <Chip
                  variant={updateAvailable ? 'brand' : updateHasError ? 'danger' : 'brand'}
                  className="flex-none tabular-nums"
                >
                  {updateAvailable
                    ? t('settings.updates.badgeAvailable', {
                        version: updateResult?.latestVersion ?? '',
                      })
                    : updateHasError
                      ? t('settings.updates.badgeError')
                      : t('settings.updates.badgeLatest')}
                </Chip>
              </Row>

              <Row className="min-h-[40px] gap-[12px] rounded-[12px] border border-[#ECECF1] bg-[#F7F6FB] px-[12px] py-[8px] dark:border-[#2C3045] dark:bg-[#25283B]">
                <Box className="min-w-0 flex-1 text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Text className="block truncate">{t('settings.updates.autoUpdate')}</Text>
                  <Small className="block truncate text-[10px]">
                    {t('settings.updates.autoUpdateDesc')}
                  </Small>
                </Box>
                <Switch
                  aria-label={t('settings.updates.autoUpdate')}
                  checked={draft.autoUpdate}
                  onCheckedChange={(checked) => updateDraft('autoUpdate', checked)}
                />
              </Row>

              <Stack className="gap-[8px]">
                <Row className="gap-[6px] text-[11px] font-semibold text-[#6B6B78] dark:text-[#9698AE]">
                  <Icon name="monitor" size={13} />
                  <Text>{i18n.language === 'en' ? 'Color mode' : 'Mode tampilan'}</Text>
                </Row>
                <SegmentedControl<AppSettings['theme']>
                  value={draft.theme}
                  onValueChange={(theme) => updateDraft('theme', theme)}
                  layoutId="settings-theme-segment"
                  options={[
                    {
                      value: 'light',
                      label: t('settings.updates.themeLight'),
                      icon: <Icon name="sun" size={13} />,
                    },
                    {
                      value: 'dark',
                      label: t('settings.updates.themeDark'),
                      icon: <Icon name="moon" size={13} />,
                    },
                    {
                      value: 'system',
                      label: t('settings.updates.themeSystem'),
                      icon: <Icon name="monitor" size={13} />,
                    },
                  ]}
                />
              </Stack>
            </Stack>

            <Stack className="gap-[8px]">
              {updateAvailable && updateResult?.downloadUrl && updateResult?.assetName && (
                <Button
                  variant="primary"
                  onClick={handleInstallUpdate}
                  disabled={installingUpdate || checkingUpdate}
                  className="h-[38px] w-full text-[12px]"
                >
                  <Icon
                    name={installingUpdate ? 'refresh' : 'download'}
                    size={14}
                    className={installingUpdate ? 'animate-spin' : undefined}
                  />
                  <Text>
                    {installingUpdate
                      ? t('settings.updates.installing')
                      : t('settings.updates.installNow', {
                          version: updateResult.latestVersion ?? '',
                        })}
                  </Text>
                </Button>
              )}
              <Row className="gap-[8px]">
                <Button
                  variant="outline"
                  onClick={handleCheckUpdate}
                  disabled={checkingUpdate || installingUpdate}
                  className="h-[38px] flex-1 text-[12px]"
                >
                  <Icon
                    name="refresh"
                    size={14}
                    className={checkingUpdate ? 'animate-spin' : undefined}
                  />
                  <Text>
                    {checkingUpdate
                      ? t('settings.updates.checking')
                      : t('settings.updates.checkNow')}
                  </Text>
                </Button>
                {updateResult?.releaseUrl && (
                  <Button
                    variant="ghost"
                    onClick={() => handleOpenReleaseNotes(updateResult.releaseUrl!)}
                    className="h-[38px] px-[10px] text-[11px] font-semibold text-[#5B3FD9] hover:bg-[#F1EEFF] dark:text-[#A896FF] dark:hover:bg-[#2A234E]"
                  >
                    <Text>{t('settings.updates.releaseNotes')}</Text>
                    <Icon name="arrow-up-right" size={13} />
                  </Button>
                )}
              </Row>
            </Stack>
          </Card>

          <Card className="flex-1 gap-[14px] p-[20px] md:col-span-2 xl:col-span-1">
            <Row className="gap-[10px]">
              <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                <Icon name="life-buoy" size={16} />
              </Box>
              <Box className="min-w-0">
                <Text className="block text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  {t('settings.helpCard.title')}
                </Text>
                <Small className="text-[10px]">
                  {i18n.language === 'en' ? 'Guides & quick support' : 'Panduan & dukungan cepat'}
                </Small>
              </Box>
            </Row>

            <Grid className="grid-cols-1 gap-[10px] sm:grid-cols-3 xl:grid-cols-1">
              {(
                [
                  {
                    to: '/help',
                    icon: 'life-buoy' as const,
                    tone: 'bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]',
                    title: t('settings.helpCard.helpCenter'),
                    desc: i18n.language === 'en' ? 'FAQs & answers' : 'FAQ & solusi umum',
                  },
                  {
                    to: '/help?topic=contact',
                    icon: 'message' as const,
                    tone: 'bg-[#DFF5EE] text-[#0B7A5C] dark:bg-[#133329] dark:text-[#4CD9B0]',
                    title: t('settings.helpCard.contactSupport'),
                    desc: i18n.language === 'en' ? 'Get direct help' : 'Bantuan & laporan bug',
                  },
                  {
                    to: '/help?topic=gettingStarted',
                    icon: 'book-open' as const,
                    tone: 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#163042] dark:text-[#7DD3FC]',
                    title: t('settings.helpCard.documentation'),
                    desc: i18n.language === 'en' ? 'Setup & usage tips' : 'Panduan & tips pakai',
                  },
                ] as const
              ).map((item) => (
                <Button
                  key={item.to}
                  variant="ghost"
                  noMotion
                  onClick={() => navigate(item.to)}
                  className="group h-auto min-h-[60px] w-full justify-start gap-[12px] rounded-[14px] border border-[#ECECF1] bg-[#F7F6FB] p-[12px] text-left font-normal transition-colors duration-150 hover:border-[#D4CCF7] hover:bg-[#F1EEFF]/70 dark:border-[#2C3045] dark:bg-[#25283B] dark:hover:border-[#493D82] dark:hover:bg-[#2A234E]/70"
                >
                  <Box
                    className={`grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] ${item.tone}`}
                  >
                    <Icon name={item.icon} size={17} />
                  </Box>
                  <Box className="min-w-0 flex-1">
                    <Text className="block truncate text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                      {item.title}
                    </Text>
                    <Small className="mt-[2px] block truncate text-[10px]">{item.desc}</Small>
                  </Box>
                  <Box className="flex-none text-[#6B6B78] transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[#5B3FD9] dark:text-[#9698AE] dark:group-hover:text-[#A896FF]">
                    <Icon name="chevron-right" size={15} />
                  </Box>
                </Button>
              ))}
            </Grid>
          </Card>
        </Box>
      </Grid>

      {/* Reset Confirmation Dialog */}
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings.resetDialogTitle')}</DialogTitle>
            <DialogDescription>{t('settings.resetDialogDesc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetDialogOpen(false)}>
              {t('settings.cancel')}
            </Button>
            <Button variant="primary" onClick={handleConfirmReset} disabled={saving}>
              {t('settings.confirmReset')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Root CA Consent Dialog */}
      <Dialog open={caDialogOpen} onOpenChange={setCaDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('protectionPage.caDialogTitle')}</DialogTitle>
            <DialogDescription>{t('protectionPage.caDialogDesc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCaDialogOpen(false)}>
              {t('settings.cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                void installCa()
                  .then(() => updateProtection({ httpsFilter: true }))
                  .then(() => {
                    toast.success(t('protectionPage.caInstalledToast'));
                    setCaDialogOpen(false);
                  })
                  .catch((err) => toast.error(err instanceof Error ? err.message : String(err)));
              }}
            >
              {t('protectionPage.caInstallConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
