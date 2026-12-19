import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Avatar,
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
  Input,
  Row,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  OmniBlockLogo,
  Skeleton,
  Stack,
  Switch,
  Text,
} from '@/ui';
import { cn } from '@/lib/cn';
import { type Profile } from '@/lib/ipc';
import { useSettingsStore } from '@/features/settings/store';

function getProfileIcon(profile: Profile): Parameters<typeof Icon>[0]['name'] {
  const name = profile.name.toLowerCase();
  if (profile.id === 'personal' || name.includes('pribadi') || name.includes('personal')) {
    return 'user';
  }
  if (profile.id === 'work' || name.includes('kerja') || name.includes('work')) {
    return 'briefcase';
  }
  if (profile.id === 'kids' || name.includes('anak') || name.includes('kid')) {
    return 'shield-check';
  }
  return 'users';
}
import { useProfilesStore } from '@/features/profiles/store';
import { AvatarPickerDialog } from '@/features/profiles/AvatarPickerDialog';

function avatarBg(idx: number): string {
  if (idx === 0) return 'bg-[#5B3FD9]';
  if (idx === 1) return 'bg-[#2F7D6B]';
  return 'bg-[#B4472F]';
}

function levelDisplay(
  level: string,
  t: (k: string) => string,
): string {
  if (level === 'standard') return t('protectionPage.levels.standard');
  if (level === 'strict') return t('protectionPage.levels.strict');
  return t('protectionPage.levels.balanced');
}

export function ProfilesPage() {
  const { t } = useTranslation();
  const activeProfileId = useSettingsStore((s) => s.appInfo?.activeProfile.id ?? s.settings.activeProfileId);
  const { profiles, loading, init, create, update, remove, switchTo } = useProfilesStore();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [avatarOpen, setAvatarOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newScope, setNewScope] = React.useState('Semua aplikasi');
  const [newLevel, setNewLevel] = React.useState<'standard' | 'balanced' | 'strict'>('balanced');

  React.useEffect(() => {
    void init();
  }, [init]);

  const activeProfile: Profile | undefined =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0];

  const [draftName, setDraftName] = React.useState('');

  React.useEffect(() => {
    if (activeProfile) {
      setDraftName(activeProfile.name);
    }
  }, [activeProfile]);

  const handleSwitch = async (profile: Profile) => {
    try {
      await switchTo(profile.id);
      toast.success(t('profilesPage.switchedToast', { name: profile.name }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUpdateActive = async (patch: Partial<Profile>) => {
    if (!activeProfile) return;
    try {
      await update({ ...activeProfile, ...patch });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteActive = async () => {
    if (!activeProfile) return;
    try {
      await remove(activeProfile.id);
      toast.success(t('profilesPage.deletedToast'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCreateSubmit = async () => {
    if (!newName.trim()) return;
    try {
      await create(newName, newScope, newLevel);
      setCreateOpen(false);
      setNewName('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading && profiles.length === 0) {
    return (
      <Stack className="flex-1 gap-[24px]">
        <Skeleton className="h-[56px] w-full" />
        <Skeleton className="h-[140px] w-full rounded-[20px]" />
      </Stack>
    );
  }

  return (
    <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="flex-wrap items-start justify-between gap-[12px] sm:gap-[16px]">
        <Box>
          <Heading level={2} className="tracking-normal">
            {t('profilesPage.title')}
          </Heading>
          <Text as="p" className="mt-[6px] mb-0 text-[13px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('profilesPage.subtitle')}
          </Text>
        </Box>
        <Button variant="primary" onClick={() => setCreateOpen(true)} className="gap-[8px]">
          <Icon name="plus" size={14} />
          {t('profilesPage.addProfile')}
        </Button>
      </Row>

      {/* 3-Column Profile Cards */}
      <Grid className="grid-cols-1 gap-[16px] md:grid-cols-3">
        {profiles.map((profile, idx) => {
          const isCurrent = profile.id === activeProfile?.id;
          return (
            <Card
              key={profile.id}
              className={cn(
                'gap-[16px] border-2',
                isCurrent ? 'border-[#5B3FD9]' : 'border-transparent',
              )}
            >
              <Row className="justify-between">
                {profile.avatar ? (
                  <Avatar
                    initials={profile.name.slice(0, 1).toUpperCase()}
                    src={profile.avatar}
                    alt={profile.name}
                    className="h-[44px] w-[44px] rounded-full text-[16px]"
                  />
                ) : (
                  <Box
                    className={cn(
                      'grid h-[44px] w-[44px] flex-none place-items-center rounded-full text-white',
                      avatarBg(idx),
                    )}
                  >
                    <Icon name={getProfileIcon(profile)} size={20} />
                  </Box>
                )}
                {isCurrent ? (
                  <Chip className="border-[#5B3FD9] bg-transparent text-[#5B3FD9]">
                    {t('profilesPage.activeChip')}
                  </Chip>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => void handleSwitch(profile)}
                    className="h-[32px] px-[14px] text-[12px]"
                  >
                    {t('profilesPage.useBtn')}
                  </Button>
                )}
              </Row>
              <Box>
                <Box className="text-[16px] font-bold text-[#14121F] dark:text-[#F2F2F8]">
                  {profile.name}
                </Box>
                <Row className="mt-[4px] gap-[6px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
                  <Icon name="shield" size={13} />
                  <Text>{t('profilesPage.levelPrefix', { level: levelDisplay(profile.level, t) })}</Text>
                </Row>
              </Box>
            </Card>
          );
        })}
      </Grid>

      {/* Active Profile Settings Card */}
      {activeProfile && (
        <Card className="gap-[18px]">
          <Row className="flex-wrap justify-between gap-[12px]">
            <Row className="gap-[12px]">
              <button
                type="button"
                onClick={() => setAvatarOpen(true)}
                title="Ganti Avatar"
                className="cursor-pointer rounded-full p-0 transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#5B3FD9]"
              >
                <Avatar
                  initials={activeProfile.name.slice(0, 1).toUpperCase()}
                  src={activeProfile.avatar}
                  alt={activeProfile.name}
                  className="h-[44px] w-[44px] rounded-full text-[16px]"
                />
              </button>
              <Stack className="gap-[2px]">
                <Text className="text-[13px] font-semibold">
                  {t('profilesPage.settingsTitle', { name: activeProfile.name })}
                </Text>
                <button
                  type="button"
                  onClick={() => setAvatarOpen(true)}
                  className="w-fit cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold text-[#5B3FD9] hover:underline dark:text-[#A896FF]"
                >
                  Ganti Avatar
                </button>
              </Stack>
            </Row>
            <Button
              variant="outline"
              onClick={() => void handleDeleteActive()}
              disabled={activeProfile.isDefault}
              className="h-[36px] gap-[6px] border-[#B4472F] text-[#B4472F] hover:bg-[#FDF0ED]"
            >
              <Icon name="trash" size={14} />
              {t('profilesPage.deleteBtn')}
            </Button>
          </Row>

          <Row className="flex-col items-stretch gap-[16px] sm:flex-row">
            <Box className="flex-1">
              <Text
                as="label"
                className="text-[11px] font-semibold tracking-[0.04em] text-[#6B6B78] dark:text-[#9698AE]"
              >
                {t('profilesPage.nameLabel')}
              </Text>
              <Input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={() => {
                  const trimmed = draftName.trim();
                  if (trimmed && trimmed !== activeProfile.name) {
                    void handleUpdateActive({ name: trimmed });
                  } else {
                    setDraftName(activeProfile.name);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="mt-[6px] h-[44px] border-[1.5px]"
              />
            </Box>
            <Box className="flex-1">
              <Text
                as="label"
                className="text-[11px] font-semibold tracking-[0.04em] text-[#6B6B78] dark:text-[#9698AE]"
              >
                {t('profilesPage.levelLabel')}
              </Text>
              <Box className="mt-[6px]">
                <Select
                  value={activeProfile.level}
                  onValueChange={(lvl) => void handleUpdateActive({ level: lvl })}
                >
                  <SelectTrigger className="h-[44px] border-[1.5px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">{t('protectionPage.levels.standard')}</SelectItem>
                    <SelectItem value="balanced">{t('protectionPage.levels.balanced')}</SelectItem>
                    <SelectItem value="strict">{t('protectionPage.levels.strict')}</SelectItem>
                  </SelectContent>
                </Select>
              </Box>
            </Box>
          </Row>

          <Row className="justify-between gap-[16px]">
            <Row className="gap-[12px]">
              <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#242142] dark:text-[#C5B8FF]">
                <Icon name="ad-block" size={16} />
              </Box>
              <Box className="text-[12px] font-semibold">
                <Text>{t('protectionPage.modules.adBlock')}</Text>
                <Text
                  as="small"
                  className="mt-[2px] block text-[10px] font-normal text-[#6B6B78] dark:text-[#9698AE]"
                >
                  {t('protectionPage.modules.adBlockDesc')}
                </Text>
              </Box>
            </Row>
            <Switch
              aria-label={t('protectionPage.modules.adBlock')}
              checked={activeProfile.adBlock}
              onCheckedChange={(checked) => void handleUpdateActive({ adBlock: checked })}
            />
          </Row>

          <Row className="justify-between gap-[16px]">
            <Row className="gap-[12px]">
              <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[9px] bg-[#E8F0FE] text-[#2F6FE4] dark:bg-[#1F2C45] dark:text-[#86B3FF]">
                <Icon name="tracker-block" size={16} />
              </Box>
              <Box className="text-[12px] font-semibold">
                <Text>{t('protectionPage.modules.antiTracker')}</Text>
                <Text
                  as="small"
                  className="mt-[2px] block text-[10px] font-normal text-[#6B6B78] dark:text-[#9698AE]"
                >
                  {t('protectionPage.modules.antiTrackerDesc')}
                </Text>
              </Box>
            </Row>
            <Switch
              aria-label={t('protectionPage.modules.antiTracker')}
              checked={activeProfile.antiTracker}
              onCheckedChange={(checked) => void handleUpdateActive({ antiTracker: checked })}
            />
          </Row>

          <Row className="justify-between gap-[16px]">
            <Row className="gap-[12px]">
              <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[9px] bg-[#FDF0ED] text-[#B4472F] dark:bg-[#3A2120] dark:text-[#F29D8B]">
                <Icon name="shield-check" size={16} />
              </Box>
              <Box className="text-[12px] font-semibold">
                <Text>{t('protectionPage.modules.malware')}</Text>
                <Text
                  as="small"
                  className="mt-[2px] block text-[10px] font-normal text-[#6B6B78] dark:text-[#9698AE]"
                >
                  {t('protectionPage.modules.malwareDesc')}
                </Text>
              </Box>
            </Row>
            <Switch
              aria-label={t('protectionPage.modules.malware')}
              checked={activeProfile.malwareBlock}
              onCheckedChange={(checked) => void handleUpdateActive({ malwareBlock: checked })}
            />
          </Row>
        </Card>
      )}

      {/* Free Banner */}
      <Card className="flex-row items-center gap-[14px]">
        <OmniBlockLogo size={28} />
        <Box>
          <Box className="text-[13px] font-semibold">{t('profilesPage.freeBannerTitle')}</Box>
          <Box className="mt-[4px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('profilesPage.freeBannerDesc')}
          </Box>
        </Box>
      </Card>

      {/* Create Profile Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('profilesPage.createTitle')}</DialogTitle>
            <DialogDescription>{t('profilesPage.createDesc')}</DialogDescription>
          </DialogHeader>
          <Stack className="mt-[14px] gap-[12px]">
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('profilesPage.nameLabel')}</Text>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} />
            </Stack>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('profilesPage.scopeLabel')}</Text>
              <Input value={newScope} onChange={(e) => setNewScope(e.target.value)} />
            </Stack>
            <Stack className="gap-[6px]">
              <Text className="text-[12px] font-semibold">{t('profilesPage.levelLabel')}</Text>
              <Select
                value={newLevel}
                onValueChange={(v) => setNewLevel(v as 'standard' | 'balanced' | 'strict')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">{t('protectionPage.levels.standard')}</SelectItem>
                  <SelectItem value="balanced">{t('protectionPage.levels.balanced')}</SelectItem>
                  <SelectItem value="strict">{t('protectionPage.levels.strict')}</SelectItem>
                </SelectContent>
              </Select>
            </Stack>
          </Stack>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t('settings.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void handleCreateSubmit()}>
              {t('profilesPage.createSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {activeProfile && (
        <AvatarPickerDialog
          open={avatarOpen}
          onOpenChange={setAvatarOpen}
          profileName={activeProfile.name}
          currentAvatar={activeProfile.avatar ?? ''}
          onSave={async (avatar) => {
            await handleUpdateActive({ avatar });
            toast.success('Avatar profil berhasil diperbarui.');
          }}
        />
      )}
    </Stack>
  );
}
