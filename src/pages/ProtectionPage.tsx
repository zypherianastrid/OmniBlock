import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Box,
  Button,
  Card,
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
  Input,
  Row,
  Stack,
  Switch,
  Text,
  type OmniBlockIconName,
} from '@/ui';
import { cn } from '@/lib/cn';
import { useProtectionStore } from '@/features/protection/store';

type ModuleKey = 'adBlock' | 'antiTracker' | 'malwareBlock' | 'antiFingerprint';

export function ProtectionPage() {
  const { t } = useTranslation();
  const { config, exceptions, init, updateConfig, pause, resume, addException, removeException } =
    useProtectionStore();

  const [excModule, setExcModule] = React.useState<{ key: ModuleKey; label: string } | null>(null);
  const [newDomain, setNewDomain] = React.useState('');

  React.useEffect(() => {
    void init();
  }, [init]);

  const isActive = config.enabled && config.pausedUntil === null;

  const modules: Array<{
    key: ModuleKey;
    icon: OmniBlockIconName;
    iconTone: string;
    title: string;
    desc: string;
    checked: boolean;
  }> = [
    {
      key: 'adBlock',
      icon: 'ad-block',
      iconTone: 'bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]',
      title: t('protectionPage.modules.adBlock'),
      desc: t('protectionPage.modules.adBlockDesc'),
      checked: config.adBlock,
    },
    {
      key: 'antiTracker',
      icon: 'tracker-block',
      iconTone: 'bg-[#DFF5EE] text-[#0B7A5C] dark:bg-[#133329] dark:text-[#4CD9B0]',
      title: t('protectionPage.modules.antiTracker'),
      desc: t('protectionPage.modules.antiTrackerDesc'),
      checked: config.antiTracker,
    },
    {
      key: 'malwareBlock',
      icon: 'shield-alert',
      iconTone: 'bg-[#FDE8E6] text-[#B4472F] dark:bg-[#3B1E1C] dark:text-[#F29B89]',
      title: t('protectionPage.modules.malware'),
      desc: t('protectionPage.modules.malwareDesc'),
      checked: config.malwareBlock,
    },
    {
      key: 'antiFingerprint',
      icon: 'fingerprint',
      iconTone: 'bg-[#FFF4D6] text-[#8A5A00] dark:bg-[#332712] dark:text-[#F6C453]',
      title: t('protectionPage.modules.antiFingerprint'),
      desc: t('protectionPage.modules.antiFingerprintDesc'),
      checked: config.antiFingerprint,
    },
  ];

  const handleToggleBanner = async (checked: boolean) => {
    try {
      if (checked) {
        await resume();
      } else {
        await pause(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleModuleToggle = async (key: ModuleKey, checked: boolean) => {
    try {
      await updateConfig({ [key]: checked });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleLevelChange = async (level: 'standard' | 'balanced' | 'strict') => {
    try {
      await updateConfig({ level });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAddException = async () => {
    if (!excModule || !newDomain.trim()) return;
    try {
      await addException(excModule.key, newDomain);
      setNewDomain('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const moduleExceptions = excModule
    ? exceptions.filter((e) => e.module === excModule.key)
    : [];

  return (
    <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="flex-wrap items-start justify-between gap-[12px] sm:gap-[16px]">
        <Box>
          <Heading level={2} className="tracking-normal">
            {t('protectionPage.title')}
          </Heading>
          <Text as="p" className="mt-[6px] mb-0 text-[13px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('protectionPage.subtitle')}
          </Text>
        </Box>
        {isActive ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Icon name="timer" size={15} />
                <Text>{t('protectionPage.pause1h')}</Text>
              </Button>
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
            <Icon name="play" size={14} />
            <Text>{t('protectionPage.resume')}</Text>
          </Button>
        )}
      </Row>

      {/* Gradient Status Banner */}
      <Row className="flex-wrap gap-[14px] rounded-[20px] bg-[linear-gradient(180deg,#7B61F0,#4A32C8)] p-[16px] text-white sm:flex-nowrap sm:gap-[20px] sm:p-[24px]">
        <Icon name="shield-white" size={44} />
        <Box className="flex-1">
          <Box className="text-[20px] font-bold">
            {isActive ? t('protectionPage.bannerActiveTitle') : t('protectionPage.bannerPausedTitle')}
          </Box>
          <Box className="mt-[4px] text-[13px] opacity-90">
            {isActive ? t('protectionPage.bannerActiveDesc') : t('protectionPage.bannerPausedDesc')}
          </Box>
        </Box>
        <Switch
          aria-label={t('protectionPage.bannerActiveTitle')}
          checked={isActive}
          variant="onBrand"
          onCheckedChange={handleToggleBanner}
        />
      </Row>

      {/* 4 Module Cards */}
      <Grid className="grid-cols-1 gap-[16px] md:grid-cols-2">
        {modules.map((mod) => {
          const count = exceptions.filter((e) => e.module === mod.key).length;
          return (
            <Card key={mod.key} className="gap-[14px]">
              <Row className="justify-between gap-[16px]">
                <Row className="gap-[12px] text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  <Box
                    className={cn(
                      'grid h-[38px] w-[38px] flex-none place-items-center rounded-[11px]',
                      mod.iconTone,
                    )}
                  >
                    <Icon name={mod.icon} size={19} />
                  </Box>
                  <Box>
                    <Text>{mod.title}</Text>
                    <Text
                      as="small"
                      className="mt-[2px] block text-[11px] font-normal text-[#6B6B78] dark:text-[#9698AE]"
                    >
                      {mod.desc}
                    </Text>
                  </Box>
                </Row>
                <Switch
                  aria-label={mod.title}
                  checked={mod.checked}
                  onCheckedChange={(checked) => void handleModuleToggle(mod.key, checked)}
                />
              </Row>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExcModule({ key: mod.key, label: mod.title })}
                className="h-auto justify-start p-0 text-[11px] font-normal text-[#6B6B78] hover:bg-transparent hover:text-[#5B3FD9] dark:text-[#9698AE] dark:hover:text-[#A896FF]"
              >
                {`${mod.checked ? t('protectionPage.statusActive') : t('protectionPage.statusInactive')} · ${t('protectionPage.exceptionsCount', { count })}`}
              </Button>
            </Card>
          );
        })}
      </Grid>

      {/* Protection Level Card */}
      <Card className="gap-[14px]">
        <Row className="gap-[10px]">
          <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
            <Icon name="layers" size={16} />
          </Box>
          <Box className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
            {t('protectionPage.levelTitle')}
          </Box>
        </Row>
        <Grid className="grid-cols-1 gap-[12px] md:grid-cols-3 md:gap-[16px]">
          {(
            [
              {
                id: 'standard',
                icon: 'shield' as const,
                title: t('protectionPage.levels.standard'),
                desc: t('protectionPage.levels.standardDesc'),
              },
              {
                id: 'balanced',
                icon: 'scale' as const,
                title: t('protectionPage.levels.balanced'),
                desc: t('protectionPage.levels.balancedDesc'),
              },
              {
                id: 'strict',
                icon: 'lock' as const,
                title: t('protectionPage.levels.strict'),
                desc: t('protectionPage.levels.strictDesc'),
              },
            ] as const
          ).map((lvl) => {
            const active = config.level === lvl.id;
            return (
              <Box
                key={lvl.id}
                role="button"
                aria-pressed={active}
                tabIndex={0}
                onClick={() => void handleLevelChange(lvl.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleLevelChange(lvl.id);
                  }
                }}
                className={cn(
                  'cursor-pointer rounded-[16px] p-[16px] transition-colors',
                  active
                    ? 'border-2 border-[#5B3FD9] bg-[#F1EEFF] dark:bg-[#2A234E]'
                    : 'border-[1.5px] border-[#D4D4DC] bg-white hover:bg-[#F7F6FB] dark:border-[#343850] dark:bg-[#1E2030] dark:hover:bg-[#25283B]',
                )}
              >
                <Row className="justify-between gap-[10px]">
                  <Row className="gap-[10px]">
                    <Box
                      className={cn(
                        'grid h-[32px] w-[32px] flex-none place-items-center rounded-[9px]',
                        active
                          ? 'bg-[#5B3FD9] text-white'
                          : 'bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#25283B] dark:text-[#A896FF]',
                      )}
                    >
                      <Icon name={lvl.icon} size={16} />
                    </Box>
                    <Box className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                      {lvl.title}
                    </Box>
                  </Row>
                  {active && (
                    <Box className="grid h-[20px] w-[20px] flex-none place-items-center rounded-full bg-[#5B3FD9] text-white">
                      <Icon name="check" size={12} />
                    </Box>
                  )}
                </Row>
                <Box className="mt-[10px] text-[12px] leading-[1.5] text-[#6B6B78] dark:text-[#9698AE]">
                  {lvl.desc}
                </Box>
              </Box>
            );
          })}
        </Grid>
      </Card>

      {/* Exceptions Dialog */}
      <Dialog open={excModule !== null} onOpenChange={(open) => !open && setExcModule(null)}>
        <DialogContent>
          {excModule && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t('protectionPage.exceptionsTitle', { module: excModule.label })}
                </DialogTitle>
                <DialogDescription>{t('protectionPage.exceptionsDesc')}</DialogDescription>
              </DialogHeader>
              <Stack className="mt-[14px] gap-[12px]">
                <Row className="gap-[8px]">
                  <Input
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    placeholder={t('protectionPage.exceptionPlaceholder')}
                  />
                  <Button variant="primary" size="sm" onClick={() => void handleAddException()}>
                    {t('protectionPage.addException')}
                  </Button>
                </Row>
                {moduleExceptions.length === 0 ? (
                  <Text className="text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
                    {t('protectionPage.noExceptions')}
                  </Text>
                ) : (
                  <Stack className="max-h-[200px] gap-[6px] overflow-y-auto">
                    {moduleExceptions.map((exc) => (
                      <Row
                        key={exc.id}
                        className="justify-between rounded-[10px] bg-[#F7F6FB] px-[12px] py-[8px] dark:bg-[#25283B]"
                      >
                        <Text className="text-[12px] font-medium">{exc.domain}</Text>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void removeException(exc.id)}
                          className="h-[24px] px-[8px] text-[11px] text-[#B4472F]"
                        >
                          ×
                        </Button>
                      </Row>
                    ))}
                  </Stack>
                )}
              </Stack>
              <DialogFooter>
                <Button variant="primary" onClick={() => setExcModule(null)}>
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
