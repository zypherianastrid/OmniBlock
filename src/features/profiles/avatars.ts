export type AvatarCategory =
  | 'all'
  | 'characters'
  | 'animals'
  | 'nature'
  | 'space'
  | 'geometric';

export interface PresetAvatar {
  id: string;
  label: string;
  category: Exclude<AvatarCategory, 'all'>;
  url: string;
}

export const AVATAR_CATEGORIES: { id: AvatarCategory; labelId: string; labelEn: string }[] = [
  { id: 'all', labelId: 'Semua', labelEn: 'All' },
  { id: 'characters', labelId: 'Karakter', labelEn: 'Characters' },
  { id: 'animals', labelId: 'Hewan', labelEn: 'Animals' },
  { id: 'nature', labelId: 'Alam', labelEn: 'Nature' },
  { id: 'space', labelId: 'Angkasa', labelEn: 'Space' },
  { id: 'geometric', labelId: 'Geometri', labelEn: 'Geometric' },
];

// Official Google Material inspired background + accent pairings
const PALETTES: [string, string, string][] = [
  ['#E8F0FE', '#4285F4', '#174EA6'], // Google Blue
  ['#FCE8E6', '#EA4335', '#A50E0E'], // Google Red
  ['#FEF7E0', '#FBBC04', '#E37400'], // Google Yellow
  ['#E6F4EA', '#34A853', '#137333'], // Google Green
  ['#F1EEFF', '#5B3FD9', '#2A1B8F'], // OmniBlock Violet
  ['#E4F7FB', '#12B5CB', '#007B83'], // Material Cyan
  ['#FEEFE3', '#FA7B17', '#B06000'], // Material Orange
  ['#F3E8FD', '#A142F4', '#681DA8'], // Material Purple
  ['#E8EAF6', '#3F51B5', '#1A237E'], // Material Indigo
  ['#FCE4EC', '#E91E63', '#880E4F'], // Material Pink
  ['#E0F2F1', '#009688', '#004D40'], // Material Teal
  ['#EFEBE9', '#795548', '#3E2723'], // Material Brown
  ['#ECEFF1', '#607D8B', '#263238'], // Blue Grey
  ['#F1F8E9', '#7CB342', '#33691E'], // Light Green
  ['#FFF8E1', '#FFB300', '#FF6F00'], // Amber
  ['#EDE7F6', '#673AB7', '#311B92'], // Deep Purple
  ['#E1F5FE', '#039BE5', '#01579B'], // Light Blue
  ['#FBE9E7', '#F4511E', '#BF360C'], // Deep Orange
  ['#F9FBE7', '#C0CA33', '#827717'], // Lime
  ['#E0F7FA', '#00ACC1', '#006064'], // Cyan Dark
  ['#4285F4', '#FFFFFF', '#D2E3FC'], // Solid Blue
  ['#EA4335', '#FFFFFF', '#FAD2CF'], // Solid Red
  ['#34A853', '#FFFFFF', '#CEEAD6'], // Solid Green
  ['#5B3FD9', '#FFFFFF', '#DCD4FF'], // Solid Violet
  ['#1F2937', '#60A5FA', '#F9FAFB'], // Slate Night
];

const SKIN_TONES = ['#F8D9C6', '#F1C2A5', '#E0AC89', '#C6865A', '#8D5524'];
const HAIR_COLORS = ['#1F2937', '#3E2723', '#6D4C41', '#D97706', '#374151', '#7C3AED', '#B91C1C', '#0F766E'];

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildCharacterSvg(idx: number): string {
  const [bg, accent, deep] = PALETTES[idx % PALETTES.length]!;
  const skin = SKIN_TONES[(idx * 3 + Math.floor(idx / 10)) % SKIN_TONES.length]!;
  const hair = HAIR_COLORS[(idx * 5 + Math.floor(idx / 7)) % HAIR_COLORS.length]!;
  const hairStyle = idx % 5;
  const glasses = idx % 4 === 0;
  const smile = idx % 3 === 0 ? 'M41 59 Q50 67 59 59' : idx % 3 === 1 ? 'M42 60 Q50 65 58 60' : 'M44 60 L56 60';

  const hairBack =
    hairStyle === 1
      ? `<rect x="26" y="28" width="48" height="36" rx="22" fill="${hair}"/>`
      : hairStyle === 3
        ? `<circle cx="50" cy="24" r="12" fill="${hair}"/><ellipse cx="50" cy="36" rx="22" ry="18" fill="${hair}"/>`
        : '';

  const hairTop =
    hairStyle === 0
      ? `<path d="M29 44 Q32 20 50 20 Q68 20 71 44 Q64 34 50 34 Q36 34 29 44Z" fill="${hair}"/>`
      : hairStyle === 1
        ? `<path d="M27 46 Q30 19 50 19 Q70 19 73 46 Q62 31 50 31 Q38 31 27 46Z" fill="${hair}"/>`
        : hairStyle === 2
          ? `<path d="M30 42 Q34 22 50 22 Q68 22 70 42 Q66 30 50 28 Q34 30 30 42Z" fill="${hair}"/><rect x="34" y="18" width="32" height="10" rx="5" fill="${deep}"/>`
          : hairStyle === 3
            ? `<path d="M30 43 Q34 24 50 24 Q66 24 70 43 Q60 33 50 33 Q40 33 30 43Z" fill="${hair}"/>`
            : `<path d="M29 41 Q40 16 58 21 Q69 24 71 42 Q63 32 50 32 Q37 32 29 41Z" fill="${hair}"/>`;

  const glassSvg = glasses
    ? `<rect x="36" y="45" width="12" height="9" rx="3" fill="none" stroke="${deep}" stroke-width="2.2"/><rect x="52" y="45" width="12" height="9" rx="3" fill="none" stroke="${deep}" stroke-width="2.2"/><line x1="48" y1="49" x2="52" y2="49" stroke="${deep}" stroke-width="2"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/><circle cx="50" cy="96" r="32" fill="${accent}"/><path d="M38 72 L50 84 L62 72 Z" fill="${deep}" opacity="0.28"/>${hairBack}<rect x="44" y="64" width="12" height="14" rx="5" fill="${skin}"/><circle cx="50" cy="48" r="20" fill="${skin}"/>${hairTop}<circle cx="42" cy="49.5" r="2.4" fill="#1F2937"/><circle cx="58" cy="49.5" r="2.4" fill="#1F2937"/>${glassSvg}<path d="${smile}" fill="none" stroke="#1F2937" stroke-width="2.4" stroke-linecap="round"/></svg>`;
}

const ANIMAL_NAMES = [
  'Rubah',
  'Kucing',
  'Beruang',
  'Burung Hantu',
  'Panda',
  'Kelinci',
  'Penguin',
  'Katak',
  'Shiba',
  'Koala',
];

function addVariantLayer(idx: number, accent: string, deep: string): string {
  const v = Math.floor(idx / 25) % 4;
  if (v === 1) {
    return `<circle cx="50" cy="50" r="44" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.28"/>`;
  }
  if (v === 2) {
    return `<circle cx="16" cy="18" r="5" fill="${deep}" opacity="0.18"/><circle cx="84" cy="82" r="7" fill="${accent}" opacity="0.18"/>`;
  }
  if (v === 3) {
    return `<path d="M0 78 Q50 96 100 78 V100 H0Z" fill="${deep}" opacity="0.12"/>`;
  }
  return '';
}

function buildAnimalSvg(idx: number): string {
  const [bg, accent, deep] = PALETTES[(idx * 3 + Math.floor(idx / 10) + 7) % PALETTES.length]!;
  const kind = idx % 10;
  const variant = Math.floor(idx / 10);
  const face = '#FFFFFF';
  const ear = variant % 2 === 0 ? accent : deep;
  const layer = addVariantLayer(idx, accent, deep);

  let shape = '';
  if (kind === 0) {
    // Fox
    shape = `<polygon points="24,42 32,16 48,34" fill="${ear}"/><polygon points="76,42 68,16 52,34" fill="${ear}"/><path d="M24 44 Q50 26 76 44 Q72 72 50 80 Q28 72 24 44Z" fill="${accent}"/><path d="M26 54 Q50 48 74 54 Q70 72 50 80 Q30 72 26 54Z" fill="${face}"/><circle cx="50" cy="64" r="4" fill="#1F2937"/>`;
  } else if (kind === 1) {
    // Cat
    shape = `<polygon points="26,44 26,18 44,34" fill="${ear}"/><polygon points="74,44 74,18 56,34" fill="${ear}"/><circle cx="50" cy="54" r="24" fill="${accent}"/><path d="M46 60 L54 60 L50 64 Z" fill="${face}"/><path d="M32 58 L20 55 M32 62 L21 65 M68 58 L80 55 M68 62 L79 65" stroke="${face}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (kind === 2) {
    // Bear
    shape = `<circle cx="30" cy="30" r="11" fill="${ear}"/><circle cx="70" cy="30" r="11" fill="${ear}"/><circle cx="50" cy="54" r="25" fill="${accent}"/><ellipse cx="50" cy="62" rx="11" ry="8" fill="${face}"/><circle cx="50" cy="59" r="3.5" fill="#1F2937"/>`;
  } else if (kind === 3) {
    // Owl
    shape = `<circle cx="50" cy="54" r="26" fill="${accent}"/><circle cx="40" cy="48" r="10" fill="${face}"/><circle cx="60" cy="48" r="10" fill="${face}"/><polygon points="50,53 45,62 55,62" fill="#FBBC04"/>`;
  } else if (kind === 4) {
    // Panda
    shape = `<circle cx="29" cy="29" r="10" fill="#1F2937"/><circle cx="71" cy="29" r="10" fill="#1F2937"/><circle cx="50" cy="54" r="25" fill="#FFFFFF"/><ellipse cx="40" cy="50" rx="7" ry="6" fill="#1F2937" transform="rotate(-15 40 50)"/><ellipse cx="60" cy="50" rx="7" ry="6" fill="#1F2937" transform="rotate(15 60 50)"/><circle cx="50" cy="61" r="3.2" fill="#1F2937"/>`;
  } else if (kind === 5) {
    // Bunny
    shape = `<ellipse cx="38" cy="28" rx="8" ry="18" fill="${ear}"/><ellipse cx="62" cy="28" rx="8" ry="18" fill="${ear}"/><ellipse cx="38" cy="28" rx="4" ry="11" fill="${face}" opacity="0.65"/><ellipse cx="62" cy="28" rx="4" ry="11" fill="${face}" opacity="0.65"/><circle cx="50" cy="58" r="22" fill="${accent}"/>`;
  } else if (kind === 6) {
    // Penguin
    shape = `<ellipse cx="50" cy="58" rx="24" ry="27" fill="#1F2937"/><ellipse cx="50" cy="64" rx="16" ry="19" fill="#FFFFFF"/><polygon points="50,52 44,59 56,59" fill="#FBBC04"/>`;
  } else if (kind === 7) {
    // Frog
    shape = `<circle cx="34" cy="34" r="11" fill="${accent}"/><circle cx="66" cy="34" r="11" fill="${accent}"/><ellipse cx="50" cy="56" rx="28" ry="22" fill="${accent}"/><circle cx="34" cy="34" r="5" fill="#FFFFFF"/><circle cx="66" cy="34" r="5" fill="#FFFFFF"/><path d="M36 62 Q50 70 64 62" fill="none" stroke="${deep}" stroke-width="2.6" stroke-linecap="round"/>`;
  } else if (kind === 8) {
    // Shiba
    shape = `<polygon points="24,44 28,18 46,36" fill="${ear}"/><polygon points="76,44 72,18 54,36" fill="${ear}"/><circle cx="50" cy="54" r="24" fill="${accent}"/><path d="M29 60 Q50 48 71 60 Q68 78 50 78 Q32 78 29 60Z" fill="#FFFFFF"/><circle cx="50" cy="61" r="3.4" fill="#1F2937"/>`;
  } else {
    // Koala
    shape = `<circle cx="25" cy="44" r="13" fill="${ear}"/><circle cx="75" cy="44" r="13" fill="${ear}"/><circle cx="50" cy="54" r="22" fill="${accent}"/><ellipse cx="50" cy="58" rx="7" ry="10" fill="#1F2937"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${layer}${shape}<circle cx="40" cy="49" r="2.7" fill="#1F2937"/><circle cx="60" cy="49" r="2.7" fill="#1F2937"/></svg>`;
}

const NATURE_NAMES = [
  'Gunung',
  'Mentari',
  'Ombak',
  'Daun',
  'Pinus',
  'Bunga',
  'Awan',
  'Kaktus',
  'Bulan',
  'Teratai',
];

function buildNatureSvg(idx: number): string {
  const [bg, accent, deep] = PALETTES[(idx * 3 + Math.floor(idx / 10) + 13) % PALETTES.length]!;
  const kind = idx % 10;
  const layer = addVariantLayer(idx, accent, deep);
  let art = '';
  if (kind === 0) {
    art = `<circle cx="68" cy="30" r="10" fill="#FBBC04"/><polygon points="10,82 42,32 72,82" fill="${accent}"/><polygon points="40,82 68,42 94,82" fill="${deep}" opacity="0.85"/><polygon points="42,32 33,46 51,46" fill="#FFFFFF" opacity="0.8"/>`;
  } else if (kind === 1) {
    art = `<circle cx="50" cy="50" r="22" fill="${accent}"/><circle cx="50" cy="50" r="32" fill="none" stroke="${deep}" stroke-width="5" stroke-dasharray="4 10"/>`;
  } else if (kind === 2) {
    art = `<circle cx="50" cy="50" r="34" fill="${accent}" opacity="0.22"/><path d="M14 58 Q30 40 46 56 T78 54 L88 88 L12 88 Z" fill="${accent}"/><path d="M12 68 Q30 56 50 68 T88 68 L88 94 L12 94 Z" fill="${deep}"/>`;
  } else if (kind === 3) {
    art = `<path d="M50 18 C78 24 80 58 50 82 C20 58 22 24 50 18Z" fill="${accent}"/><path d="M50 28 L50 78 M50 44 L64 36 M50 56 L36 48" stroke="${bg}" stroke-width="3" stroke-linecap="round"/>`;
  } else if (kind === 4) {
    art = `<polygon points="50,18 28,48 72,48" fill="${accent}"/><polygon points="50,36 22,68 78,68" fill="${deep}"/><rect x="44" y="68" width="12" height="16" rx="2" fill="#795548"/>`;
  } else if (kind === 5) {
    art = `<circle cx="50" cy="30" r="14" fill="${accent}"/><circle cx="70" cy="50" r="14" fill="${accent}"/><circle cx="50" cy="70" r="14" fill="${accent}"/><circle cx="30" cy="50" r="14" fill="${accent}"/><circle cx="50" cy="50" r="12" fill="#FBBC04"/>`;
  } else if (kind === 6) {
    art = `<circle cx="64" cy="36" r="12" fill="#FBBC04"/><path d="M26 68 H74 A13 13 0 0 0 70 43 A18 18 0 0 0 36 41 A13 13 0 0 0 26 68Z" fill="${accent}"/>`;
  } else if (kind === 7) {
    art = `<rect x="42" y="24" width="16" height="58" rx="8" fill="${accent}"/><path d="M42 52 H32 A6 6 0 0 1 26 46 V38" fill="none" stroke="${accent}" stroke-width="9" stroke-linecap="round"/><path d="M58 46 H68 A6 6 0 0 0 74 40 V32" fill="none" stroke="${accent}" stroke-width="9" stroke-linecap="round"/>`;
  } else if (kind === 8) {
    art = `<path d="M58 20 A30 30 0 1 0 80 68 A24 24 0 1 1 58 20Z" fill="${accent}"/><circle cx="70" cy="30" r="3" fill="${deep}"/><circle cx="78" cy="44" r="2.2" fill="${deep}"/>`;
  } else {
    art = `<ellipse cx="50" cy="64" rx="30" ry="8" fill="${deep}" opacity="0.3"/><path d="M50 24 Q64 46 50 64 Q36 46 50 24Z" fill="${accent}"/><path d="M32 34 Q48 42 50 64 Q30 56 32 34Z" fill="${accent}" opacity="0.8"/><path d="M68 34 Q52 42 50 64 Q70 56 68 34Z" fill="${accent}" opacity="0.8"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${layer}${art}</svg>`;
}

const SPACE_NAMES = [
  'Planet',
  'Roket',
  'Bintang',
  'Sabit',
  'Komet',
  'Satelit',
  'UFO',
  'Galaksi',
  'Gerhana',
  'Orbit',
];

function buildSpaceSvg(idx: number): string {
  const [bg, accent, deep] = PALETTES[(idx * 3 + Math.floor(idx / 10) + 19) % PALETTES.length]!;
  const kind = idx % 10;
  const layer = addVariantLayer(idx, accent, deep);
  let art = '';
  if (kind === 0) {
    art = `<ellipse cx="50" cy="52" rx="38" ry="12" fill="none" stroke="${deep}" stroke-width="5" transform="rotate(-18 50 52)"/><circle cx="50" cy="50" r="20" fill="${accent}"/><circle cx="42" cy="43" r="4" fill="#FFFFFF" opacity="0.4"/>`;
  } else if (kind === 1) {
    art = `<path d="M50 18 Q66 36 62 66 H38 Q34 36 50 18Z" fill="${accent}"/><polygon points="38,54 24,70 38,66" fill="${deep}"/><polygon points="62,54 76,70 62,66" fill="${deep}"/><circle cx="50" cy="44" r="6" fill="#FFFFFF"/><polygon points="44,66 50,84 56,66" fill="#FBBC04"/>`;
  } else if (kind === 2) {
    art = `<polygon points="50,16 59,39 84,41 65,57 71,82 50,69 29,82 35,57 16,41 41,39" fill="${accent}"/>`;
  } else if (kind === 3) {
    art = `<circle cx="50" cy="50" r="28" fill="${accent}"/><circle cx="62" cy="42" r="24" fill="${bg}"/>`;
  } else if (kind === 4) {
    art = `<path d="M22 76 L62 34" stroke="${deep}" stroke-width="10" stroke-linecap="round" opacity="0.45"/><path d="M30 70 L66 34" stroke="${accent}" stroke-width="5" stroke-linecap="round"/><circle cx="68" cy="32" r="12" fill="${accent}"/>`;
  } else if (kind === 5) {
    art = `<rect x="40" y="40" width="20" height="20" rx="4" fill="${accent}" transform="rotate(45 50 50)"/><rect x="16" y="42" width="18" height="16" rx="2" fill="${deep}" transform="rotate(-25 25 50)"/><rect x="66" y="42" width="18" height="16" rx="2" fill="${deep}" transform="rotate(-25 75 50)"/>`;
  } else if (kind === 6) {
    art = `<path d="M32 48 A18 18 0 0 1 68 48Z" fill="${deep}" opacity="0.8"/><ellipse cx="50" cy="52" rx="32" ry="11" fill="${accent}"/><circle cx="34" cy="52" r="3" fill="#FFFFFF"/><circle cx="50" cy="54" r="3" fill="#FFFFFF"/><circle cx="66" cy="52" r="3" fill="#FFFFFF"/>`;
  } else if (kind === 7) {
    art = `<circle cx="50" cy="50" r="32" fill="none" stroke="${accent}" stroke-width="6" stroke-dasharray="14 8"/><circle cx="50" cy="50" r="20" fill="none" stroke="${deep}" stroke-width="5" stroke-dasharray="10 6"/><circle cx="50" cy="50" r="8" fill="${accent}"/>`;
  } else if (kind === 8) {
    art = `<circle cx="50" cy="50" r="28" fill="${accent}" opacity="0.35"/><circle cx="50" cy="50" r="22" fill="${deep}"/>`;
  } else {
    art = `<ellipse cx="50" cy="50" rx="36" ry="16" fill="none" stroke="${accent}" stroke-width="4" transform="rotate(30 50 50)"/><ellipse cx="50" cy="50" rx="36" ry="16" fill="none" stroke="${deep}" stroke-width="4" transform="rotate(-30 50 50)"/><circle cx="50" cy="50" r="10" fill="${accent}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${layer}${art}</svg>`;
}

function buildGeometricSvg(idx: number): string {
  const [bg, accent, deep] = PALETTES[(idx * 3 + Math.floor(idx / 10) + 3) % PALETTES.length]!;
  const kind = idx % 10;
  const layer = addVariantLayer(idx, accent, deep);
  let art = '';
  if (kind === 0) {
    art = `<circle cx="36" cy="36" r="26" fill="${accent}"/><circle cx="66" cy="66" r="26" fill="${deep}" opacity="0.85"/>`;
  } else if (kind === 1) {
    art = `<rect x="18" y="18" width="32" height="64" rx="16" fill="${accent}"/><rect x="54" y="18" width="28" height="28" rx="14" fill="${deep}"/><circle cx="68" cy="68" r="14" fill="${accent}" opacity="0.5"/>`;
  } else if (kind === 2) {
    art = `<polygon points="50,14 86,50 50,86 14,50" fill="${accent}"/><polygon points="50,28 72,50 50,72 28,50" fill="${deep}" opacity="0.6"/>`;
  } else if (kind === 3) {
    art = `<path d="M0 60 Q25 36 50 60 T100 60 V100 H0Z" fill="${accent}"/><path d="M0 72 Q25 52 50 72 T100 72 V100 H0Z" fill="${deep}" opacity="0.7"/>`;
  } else if (kind === 4) {
    art = `<circle cx="50" cy="50" r="34" fill="${accent}"/><circle cx="50" cy="50" r="22" fill="${bg}"/><circle cx="50" cy="50" r="12" fill="${deep}"/>`;
  } else if (kind === 5) {
    art = `<polygon points="18,82 50,18 82,82" fill="${accent}"/><circle cx="50" cy="62" r="14" fill="${deep}"/>`;
  } else if (kind === 6) {
    art = `<rect x="20" y="20" width="26" height="26" rx="8" fill="${accent}"/><rect x="54" y="20" width="26" height="26" rx="13" fill="${deep}"/><rect x="20" y="54" width="26" height="26" rx="13" fill="${deep}" opacity="0.7"/><rect x="54" y="54" width="26" height="26" rx="8" fill="${accent}" opacity="0.7"/>`;
  } else if (kind === 7) {
    art = `<path d="M22 82 V46 A28 28 0 0 1 78 46 V82 Z" fill="${accent}"/><path d="M36 82 V50 A14 14 0 0 1 64 50 V82 Z" fill="${deep}"/>`;
  } else if (kind === 8) {
    art = `<polygon points="50,14 82,32 82,68 50,86 18,68 18,32" fill="${accent}"/><polygon points="50,30 68,40 68,60 50,70 32,60 32,40" fill="${deep}"/>`;
  } else {
    art = `<rect x="14" y="34" width="72" height="16" rx="8" fill="${accent}" transform="rotate(-35 50 50)"/><rect x="14" y="50" width="72" height="16" rx="8" fill="${deep}" transform="rotate(-35 50 50)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${layer}${art}</svg>`;
}

let cachedAvatars: PresetAvatar[] | null = null;

export function getPresetAvatars(): PresetAvatar[] {
  if (cachedAvatars) return cachedAvatars;
  const list: PresetAvatar[] = [];

  for (let i = 0; i < 100; i += 1) {
    list.push({
      id: `char-${i + 1}`,
      label: `Karakter #${i + 1}`,
      category: 'characters',
      url: encodeSvg(buildCharacterSvg(i)),
    });
  }
  for (let i = 0; i < 100; i += 1) {
    const base = ANIMAL_NAMES[i % ANIMAL_NAMES.length]!;
    list.push({
      id: `animal-${i + 1}`,
      label: `${base} #${Math.floor(i / ANIMAL_NAMES.length) + 1}`,
      category: 'animals',
      url: encodeSvg(buildAnimalSvg(i)),
    });
  }
  for (let i = 0; i < 100; i += 1) {
    const base = NATURE_NAMES[i % NATURE_NAMES.length]!;
    list.push({
      id: `nature-${i + 1}`,
      label: `${base} #${Math.floor(i / NATURE_NAMES.length) + 1}`,
      category: 'nature',
      url: encodeSvg(buildNatureSvg(i)),
    });
  }
  for (let i = 0; i < 100; i += 1) {
    const base = SPACE_NAMES[i % SPACE_NAMES.length]!;
    list.push({
      id: `space-${i + 1}`,
      label: `${base} #${Math.floor(i / SPACE_NAMES.length) + 1}`,
      category: 'space',
      url: encodeSvg(buildSpaceSvg(i)),
    });
  }
  for (let i = 0; i < 100; i += 1) {
    list.push({
      id: `geo-${i + 1}`,
      label: `Geometri #${i + 1}`,
      category: 'geometric',
      url: encodeSvg(buildGeometricSvg(i)),
    });
  }

  cachedAvatars = list;
  return list;
}
