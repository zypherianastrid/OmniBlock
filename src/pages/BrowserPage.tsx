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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Heading,
  Icon,
  Input,
  Row,
  Skeleton,
  Stack,
  Switch,
  Text,
} from '@/ui';
import { cn } from '@/lib/cn';
import { isTauriRuntime, type ExtensionInstallResult } from '@/lib/ipc';
import { useBrowsersStore } from '@/features/browsers/store';

export function BrowserPage() {
  const { t } = useTranslation();
  const {
    browsers,
    settings,
    loading,
    scanning,
    init,
    rescan,
    installExtension,
    addBrowserExe,
    updateSettings,
  } = useBrowsersStore();

  const [installInfo, setInstallInfo] = React.useState<ExtensionInstallResult | null>(null);
  const [copiedPath, setCopiedPath] = React.useState(false);
  const [copiedBrowserId, setCopiedBrowserId] = React.useState<string | null>(null);
  const [copyingBrowserId, setCopyingBrowserId] = React.useState<string | null>(null);

  React.useEffect(() => {
    void init();
  }, [init]);

  const copyText = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback ke execCommand di bawah
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyBrowserPath = async (id: string) => {
    setCopyingBrowserId(id);
    try {
      const res = await installExtension(id);
      const copied = await copyText(res.extensionDir);
      if (copied) {
        setCopiedBrowserId(id);
        toast.success(`${t('browserPage.copyPathToast')} (${res.extensionDir})`);
        window.setTimeout(() => {
          setCopiedBrowserId((cur) => (cur === id ? null : cur));
        }, 2200);
      } else {
        setInstallInfo(res);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setCopyingBrowserId(null);
    }
  };

  const handleCopyPath = async () => {
    if (!installInfo) return;
    const ok = await copyText(installInfo.extensionDir);
    if (ok) {
      setCopiedPath(true);
      toast.success(t('browserPage.copyPathToast'));
      window.setTimeout(() => setCopiedPath(false), 2000);
    } else {
      toast.error('Gagal menyalin path ke clipboard.');
    }
  };

  const handleAddBrowser = async () => {
    if (!isTauriRuntime()) {
      toast.info('Pilih berkas .exe browser tersedia pada aplikasi desktop Windows.');
      return;
    }
    try {
      const selected = await openFileDialog({
        multiple: false,
        filters: [{ name: 'Browser Executable', extensions: ['exe'] }],
      });
      if (typeof selected === 'string') {
        await addBrowserExe(selected);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading && browsers.length === 0) {
    return (
      <Stack className="flex-1 gap-[24px]">
        <Skeleton className="h-[56px] w-full" />
        <Skeleton className="h-[340px] w-full rounded-[20px]" />
      </Stack>
    );
  }

  return (
    <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="flex-wrap items-start justify-between gap-[12px] sm:gap-[16px]">
        <Box>
          <Heading level={2} className="tracking-normal">
            {t('browserPage.title')}
          </Heading>
          <Text as="p" className="mt-[6px] mb-0 text-[13px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('browserPage.subtitle')}
          </Text>
        </Box>
        <Button variant="outline" onClick={() => void rescan()} disabled={scanning}>
          <Icon name="refresh" size={15} className={scanning ? 'animate-spin' : undefined} />
          <Text>{scanning ? t('browserPage.rescanning') : t('browserPage.rescan')}</Text>
        </Button>
      </Row>

      {/* Detected Browsers Card */}
      <Card>
        <Row className="mb-[8px] gap-[10px]">
          <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
            <Icon name="globe" size={16} />
          </Box>
          <Box className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
            {t('browserPage.detectedTitle')}
          </Box>
        </Row>
        {browsers.length === 0 ? (
          <EmptyState
            title={t('browserPage.emptyTitle')}
            description={t('browserPage.emptyDesc')}
          />
        ) : (
          browsers.map((browser, idx) => (
            <Row
              key={browser.id}
              className={cn(
                'flex-wrap justify-between gap-[12px] py-[14px] sm:flex-nowrap',
                idx > 0 && 'border-t border-[#ECECF1] dark:border-[#2A2D40]',
              )}
            >
              <Row className="gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                <AppBrandIcon
                  exeName={browser.id}
                  name={browser.name}
                  category="Browser"
                  iconDataUrl={browser.iconDataUrl}
                  size={34}
                />
                <Box>
                  <Text>{browser.name}</Text>
                  <Text
                    as="small"
                    className="mt-[2px] block text-[10px] font-normal text-[#6B6B78] dark:text-[#9698AE]"
                  >
                    {browser.extensionInstalled
                      ? t('browserPage.extInstalled', { version: browser.extensionVersion ?? '1.0.0' })
                      : t('browserPage.extNotInstalled')}
                  </Text>
                </Box>
              </Row>

              <Row className="gap-[8px]">
                {browser.extensionInstalled ? (
                  <>
                    <Chip className="inline-flex items-center gap-[5px] border-[#2F7D4B] bg-transparent text-[#2F7D4B] dark:border-[#4CD9B0] dark:text-[#4CD9B0]">
                      <Icon name="shield-check" size={12} />
                      <Text>{t('browserPage.statusProtected')}</Text>
                    </Chip>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={copyingBrowserId === browser.id}
                      onClick={() => void handleCopyBrowserPath(browser.id)}
                    >
                      <Icon name={copiedBrowserId === browser.id ? 'check' : 'copy'} size={14} />
                      <Text>
                        {copiedBrowserId === browser.id
                          ? t('browserPage.copiedPath')
                          : t('browserPage.copyPath')}
                      </Text>
                    </Button>
                  </>
                ) : (
                  <>
                    <Chip className="inline-flex items-center gap-[5px] border-[#D4D4DC] bg-transparent text-[#6B6B78] dark:border-[#343850] dark:text-[#9698AE]">
                      <Icon name="alert" size={12} />
                      <Text>{t('browserPage.statusInactive')}</Text>
                    </Chip>
                    <Button
                      variant="primary"
                      disabled={copyingBrowserId === browser.id}
                      onClick={() => void handleCopyBrowserPath(browser.id)}
                    >
                      <Icon name={copiedBrowserId === browser.id ? 'check' : 'copy'} size={15} />
                      <Text>
                        {copiedBrowserId === browser.id
                          ? t('browserPage.copiedPath')
                          : t('browserPage.copyPath')}
                      </Text>
                    </Button>
                  </>
                )}
              </Row>
            </Row>
          ))
        )}
      </Card>

      {/* Bottom 2 Cards */}
      <Row className="flex-col items-stretch gap-[16px] md:flex-row">
        <Card className="flex-1 gap-[16px]">
          <Row className="justify-between gap-[16px]">
            <Row className="min-w-0 gap-[12px]">
              <Box className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                <Icon name="refresh" size={16} />
              </Box>
              <Box className="min-w-0 text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                <Text>{t('browserPage.syncRules')}</Text>
                <Text
                  as="small"
                  className="mt-[2px] block text-[11px] font-normal text-[#6B6B78] dark:text-[#9698AE]"
                >
                  {t('browserPage.syncRulesDesc')}
                </Text>
              </Box>
            </Row>
            <Switch
              aria-label={t('browserPage.syncRules')}
              checked={settings.syncRules}
              onCheckedChange={(checked) => void updateSettings({ syncRules: checked })}
            />
          </Row>

          <Row className="justify-between gap-[16px]">
            <Row className="min-w-0 gap-[12px]">
              <Box className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-[#DFF5EE] text-[#0B7A5C] dark:bg-[#133329] dark:text-[#4CD9B0]">
                <Icon name="lock" size={16} />
              </Box>
              <Box className="min-w-0 text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                <Text>{t('browserPage.incognito')}</Text>
                <Text
                  as="small"
                  className="mt-[2px] block text-[11px] font-normal text-[#6B6B78] dark:text-[#9698AE]"
                >
                  {t('browserPage.incognitoDesc')}
                </Text>
              </Box>
            </Row>
            <Switch
              aria-label={t('browserPage.incognito')}
              checked={settings.incognitoBypass}
              onCheckedChange={(checked) => void updateSettings({ incognitoBypass: checked })}
            />
          </Row>
        </Card>

        <Card className="flex-1 justify-between gap-[12px]">
          <Stack className="gap-[10px]">
            <Row className="gap-[10px]">
              <Box className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
                <Icon name="compass" size={16} />
              </Box>
              <Box className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                {t('browserPage.otherBrowserTitle')}
              </Box>
            </Row>
            <Box className="text-[12px] leading-[1.5] text-[#6B6B78] dark:text-[#9698AE]">
              {t('browserPage.otherBrowserDesc')}
            </Box>
          </Stack>
          <Box>
            <Button variant="outline" onClick={() => void handleAddBrowser()}>
              <Icon name="plus" size={15} />
              <Text>{t('browserPage.addBrowser')}</Text>
            </Button>
          </Box>
        </Card>
      </Row>

      {/* Extension Guided Installation Dialog */}
      <Dialog open={installInfo !== null} onOpenChange={(open) => !open && setInstallInfo(null)}>
        <DialogContent>
          {installInfo && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t('browserPage.installDialogTitle', { name: installInfo.browser.name })}
                </DialogTitle>
                <DialogDescription>{installInfo.storeNotice}</DialogDescription>
              </DialogHeader>
              <Stack className="mt-[14px] gap-[10px] rounded-[12px] bg-[#F7F6FB] p-[12px] text-[11px] dark:bg-[#25283B]">
                <Text className="font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  {t('browserPage.installDialogExtDir')}
                </Text>
                <Row className="gap-[8px]">
                  <Input
                    readOnly
                    value={installInfo.extensionDir}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-[34px] flex-1 bg-white font-mono text-[11px] dark:bg-[#1E2030]"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void handleCopyPath()}
                    className="h-[34px] px-[12px]"
                  >
                    <Icon name={copiedPath ? 'check' : 'copy'} size={14} />
                    <Text>{copiedPath ? t('browserPage.copiedPath') : t('browserPage.copyPath')}</Text>
                  </Button>
                </Row>
                <Text className="leading-[1.45] text-[#3A3848] dark:text-[#C5C7D8]">
                  {t('browserPage.copyStep')}
                </Text>
                <Text className="break-all text-[#6B6B78] dark:text-[#9698AE]">
                  {t('browserPage.installDialogManifest', { path: installInfo.nativeManifestPath })}
                </Text>
              </Stack>
              <DialogFooter>
                <Button variant="primary" onClick={() => setInstallInfo(null)}>
                  {t('help.close')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
