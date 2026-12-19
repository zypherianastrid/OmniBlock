import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Avatar,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Icon,
  Input,
  Row,
  Stack,
  Text,
} from '@/ui';
import { cn } from '@/lib/cn';
import {
  AVATAR_CATEGORIES,
  getPresetAvatars,
  type AvatarCategory,
} from './avatars';

const PAGE_SIZE = 48;

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('File gambar kosong.'));
        return;
      }
      if (file.type === 'image/svg+xml' && result.length < 350_000) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        const dx = (size - w) / 2;
        const dy = (size - h) / 2;
        ctx.drawImage(img, dx, dy, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.88);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 350_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
        resolve(dataUrl);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function AvatarPickerDialog({
  open,
  onOpenChange,
  profileName,
  currentAvatar,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileName: string;
  currentAvatar: string;
  onSave: (avatar: string) => Promise<void> | void;
}) {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const allAvatars = React.useMemo(() => getPresetAvatars(), []);

  const [tab, setTab] = React.useState<'presets' | 'url' | 'local'>('presets');
  const [category, setCategory] = React.useState<AvatarCategory>('all');
  const [query, setQuery] = React.useState('');
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);
  const [selected, setSelected] = React.useState(currentAvatar);
  const [urlInput, setUrlInput] = React.useState(
    currentAvatar.startsWith('http') ? currentAvatar : '',
  );
  const [urlError, setUrlError] = React.useState(false);
  const [localPreview, setLocalPreview] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (open) {
      setSelected(currentAvatar);
      setUrlInput(currentAvatar.startsWith('http') ? currentAvatar : '');
      setUrlError(false);
      setLocalPreview('');
      setVisibleCount(PAGE_SIZE);
    }
  }, [open, currentAvatar]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return allAvatars.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
    });
  }, [allAvatars, category, query]);

  const shown = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > visibleCount;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(isEn ? 'Please select a valid image file.' : 'Pilih file gambar yang valid.');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setLocalPreview(dataUrl);
      setSelected(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleApplyUrl = () => {
    const clean = urlInput.trim();
    if (!clean.startsWith('https://') && !clean.startsWith('http://')) {
      toast.error(
        isEn
          ? 'Enter a valid image URL starting with https:// or http://'
          : 'Masukkan URL gambar yang valid (https:// atau http://)',
      );
      return;
    }
    setUrlError(false);
    setSelected(clean);
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      const target =
        tab === 'url' && urlInput.trim().startsWith('http')
          ? urlInput.trim()
          : tab === 'local' && localPreview
            ? localPreview
            : selected;
      await onSave(target);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const previewSrc =
    tab === 'url' && urlInput.trim().startsWith('http') && !urlError
      ? urlInput.trim()
      : tab === 'local' && localPreview
        ? localPreview
        : selected;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[680px]">
        <DialogHeader>
          <DialogTitle>
            {isEn ? `Change Avatar: ${profileName}` : `Ganti Avatar: ${profileName}`}
          </DialogTitle>
          <DialogDescription>
            {isEn
              ? 'Choose from 500 Google-style avatars, embed an image URL, or upload a local image.'
              : 'Pilih dari 500 avatar bergaya Google, sematkan URL gambar, atau unggah gambar lokal.'}
          </DialogDescription>
        </DialogHeader>

        {/* Live Preview + Tabs */}
        <Row className="mt-[14px] flex-wrap items-center justify-between gap-[12px]">
          <Row className="gap-[10px]">
            <Avatar
              initials={profileName.slice(0, 1).toUpperCase()}
              src={previewSrc}
              alt={profileName}
              className="h-[48px] w-[48px] rounded-full text-[18px]"
            />
            <Box>
              <Text className="block text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                {profileName}
              </Text>
              <Text className="block text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
                {previewSrc
                  ? isEn
                    ? 'Custom avatar selected'
                    : 'Avatar kustom dipilih'
                  : isEn
                    ? 'Default initials'
                    : 'Inisial bawaan'}
              </Text>
            </Box>
          </Row>

          <Row className="gap-[6px] rounded-[12px] bg-[#F4F4F6] p-[4px] dark:bg-[#25283B]">
            {(
              [
                { id: 'presets', label: isEn ? '500 Avatars' : '500 Avatar' },
                { id: 'url', label: isEn ? 'Embed URL' : 'Embed URL' },
                { id: 'local', label: isEn ? 'Local Image' : 'Gambar Lokal' },
              ] as const
            ).map((item) => (
              <Button
                key={item.id}
                variant="ghost"
                size="sm"
                noMotion
                onClick={() => setTab(item.id)}
                className={cn(
                  'h-[30px] rounded-[8px] px-[12px] text-[11px] font-semibold',
                  tab === item.id
                    ? 'bg-[#5B3FD9] text-white hover:bg-[#5B3FD9] hover:text-white'
                    : 'text-[#6B6B78] hover:text-[#14121F] dark:text-[#9698AE] dark:hover:text-[#F2F2F8]',
                )}
              >
                {item.label}
              </Button>
            ))}
          </Row>
        </Row>

        {/* Tab 1: 500 Preset Avatars */}
        {tab === 'presets' && (
          <Stack className="mt-[14px] gap-[12px]">
            <Row className="flex-wrap gap-[8px]">
              <Box className="relative min-w-[160px] flex-1">
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  placeholder={isEn ? 'Search avatar...' : 'Cari avatar...'}
                  className="h-[36px] text-[12px]"
                />
              </Box>
              <Text className="text-[11px] tabular-nums text-[#6B6B78] dark:text-[#9698AE]">
                {filtered.length} {isEn ? 'avatars' : 'avatar'}
              </Text>
            </Row>

            <Row className="flex-wrap gap-[6px]">
              {AVATAR_CATEGORIES.map((cat) => (
                <Button
                  key={cat.id}
                  variant="ghost"
                  size="sm"
                  noMotion
                  onClick={() => {
                    setCategory(cat.id);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={cn(
                    'h-[28px] rounded-full border px-[12px] text-[11px] font-medium',
                    category === cat.id
                      ? 'border-[#5B3FD9] bg-[#5B3FD9] text-white hover:bg-[#5B3FD9] hover:text-white'
                      : 'border-[#E2E0EA] bg-white text-[#6B6B78] hover:bg-[#F4F4F6] dark:border-[#343850] dark:bg-[#1E2030] dark:text-[#9698AE]',
                  )}
                >
                  {isEn ? cat.labelEn : cat.labelId}
                </Button>
              ))}
            </Row>

            <Box className="max-h-[300px] overflow-y-auto rounded-[14px] border border-[#ECECF1] bg-[#FAFAFC] p-[10px] dark:border-[#2A2D40] dark:bg-[#161824]">
              <Box className="grid grid-cols-6 gap-[10px] sm:grid-cols-8">
                {shown.map((item) => {
                  const active = selected === item.url;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      aria-label={item.label}
                      aria-pressed={active}
                      onClick={() => setSelected(item.url)}
                      className={cn(
                        'group relative aspect-square w-full cursor-pointer overflow-hidden rounded-full border-2 p-0 transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#5B3FD9]',
                        active
                          ? 'border-[#5B3FD9] ring-2 ring-[#5B3FD9]/30'
                          : 'border-transparent hover:border-[#D4CCF7]',
                      )}
                    >
                      <img
                        src={item.url}
                        alt={item.label}
                        loading="lazy"
                        className="h-full w-full rounded-full object-cover"
                      />
                    </button>
                  );
                })}
              </Box>
              {hasMore && (
                <Row className="mt-[12px] justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  >
                    {isEn
                      ? `Load more (${filtered.length - visibleCount} left)`
                      : `Muat lebih banyak (${filtered.length - visibleCount} tersisa)`}
                  </Button>
                </Row>
              )}
            </Box>
          </Stack>
        )}

        {/* Tab 2: Embed Image URL */}
        {tab === 'url' && (
          <Stack className="mt-[14px] gap-[12px] rounded-[14px] border border-[#ECECF1] bg-[#FAFAFC] p-[16px] dark:border-[#2A2D40] dark:bg-[#161824]">
            <Text className="text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
              {isEn ? 'Image URL (Google Images / HTTPS)' : 'URL Gambar (Google Images / HTTPS)'}
            </Text>
            <Row className="gap-[8px]">
              <Input
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setUrlError(false);
                }}
                placeholder="https://lh3.googleusercontent.com/..."
                className="h-[40px] flex-1 bg-white text-[12px] dark:bg-[#1E2030]"
              />
              <Button variant="outline" onClick={handleApplyUrl} className="h-[40px]">
                {isEn ? 'Preview' : 'Pratinjau'}
              </Button>
            </Row>
            <Row className="justify-center py-[12px]">
              <Box className="grid h-[112px] w-[112px] place-items-center overflow-hidden rounded-full border-2 border-dashed border-[#D4CCF7] bg-white dark:border-[#3A3566] dark:bg-[#1E2030]">
                {urlInput.trim().startsWith('http') && !urlError ? (
                  <img
                    src={urlInput.trim()}
                    alt="Preview"
                    onError={() => setUrlError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Text className="px-[8px] text-center text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
                    {urlError
                      ? isEn
                        ? 'Failed to load URL'
                        : 'Gagal memuat URL'
                      : isEn
                        ? 'Image preview'
                        : 'Pratinjau gambar'}
                  </Text>
                )}
              </Box>
            </Row>
          </Stack>
        )}

        {/* Tab 3: Local Image Upload */}
        {tab === 'local' && (
          <Stack className="mt-[14px] items-center gap-[12px] rounded-[14px] border border-dashed border-[#D4CCF7] bg-[#FAFAFC] p-[24px] text-center dark:border-[#3A3566] dark:bg-[#161824]">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <Box className="grid h-[112px] w-[112px] place-items-center overflow-hidden rounded-full border-2 border-[#ECECF1] bg-white dark:border-[#2A2D40] dark:bg-[#1E2030]">
              {localPreview ? (
                <img src={localPreview} alt="Local preview" className="h-full w-full object-cover" />
              ) : (
                <Icon name="user" size={32} className="text-[#6B6B78] dark:text-[#9698AE]" />
              )}
            </Box>
            <Text className="text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {isEn
                ? 'Supports PNG, JPG, WebP, GIF, and SVG. Automatically cropped to 256×256.'
                : 'Mendukung PNG, JPG, WebP, GIF, dan SVG. Otomatis dipotong rapi 256×256.'}
            </Text>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              {isEn ? 'Choose Local Image' : 'Pilih Gambar dari Komputer'}
            </Button>
          </Stack>
        )}

        <DialogFooter className="flex-wrap justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              setSelected('');
              setUrlInput('');
              setLocalPreview('');
            }}
            className="text-[#B4472F] hover:bg-[#FDF0ED] hover:text-[#B4472F]"
          >
            {isEn ? 'Reset to Initial' : 'Reset ke Inisial'}
          </Button>
          <Row className="gap-[8px]">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {isEn ? 'Cancel' : 'Batal'}
            </Button>
            <Button
              variant="primary"
              disabled={saving}
              onClick={() => void handleConfirm()}
            >
              {saving ? (isEn ? 'Saving...' : 'Menyimpan...') : isEn ? 'Save Avatar' : 'Simpan Avatar'}
            </Button>
          </Row>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
