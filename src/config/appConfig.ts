import type {
  BadgeColorKey,
  DarkBadgeColorKey,
  LightBadgeColorKey,
} from '../types/kafalah';

/**
 * KONFIGURASI DEFAULT FRONTEND
 * Setelah deploy `backend/Code.gs` sebagai Google Apps Script Web App,
 * URL Web App dapat diatur di sini atau melalui menu Pengaturan Admin.
 */
export const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbzPVasenaAZZpZxBwGw_htnTbb3sGSemnk8eIrRVmV940rooMR9D6iEPBvpsh798BXm/exec';

export const DEFAULT_DRIVE_FOLDER_ID = '1i4615Lg-hSGi8Fn4SdqmG9jJt2tl9yzZ';
export const DEFAULT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1i4615Lg-hSGi8Fn4SdqmG9jJt2tl9yzZ?usp=drive_link';

export const DEFAULT_NAMA_LEMBAGA = 'Lajnah Dai - DUWD';
export const DEFAULT_NO_REKENING_BSI = '7777767407';
export const DEFAULT_LOCAL_ADMIN_PASSCODE = '.';

export const STORAGE_KEYS = {
  GAS_URL: 'kafalah_dai_gas_webapp_url',
  LOCAL_DATASET: 'kafalah_dai_local_dataset_v2',
  SWR_CACHE: 'kafalah_dai_swr_cache_v2',
  LOGO_DATAURL_CACHE: 'kafalah_dai_logo_dataurl_v1',
  LOCAL_ADMIN_CODE: 'kafalah_dai_local_admin_passcode_v1',
} as const;

export interface BadgeColorOption {
  value: LightBadgeColorKey | DarkBadgeColorKey;
  label: string;
  tone: 'light' | 'dark';
  /** Kelas visual utama untuk lencana kategori (latar + teks + garis tepi) */
  pillClass: string;
  /** Titik warna indikator */
  dotClass: string;
  /** Kelas warna teks utama (kompatibilitas komponen lama) */
  textClass: string;
  /** Kelas latar lembut (kompatibilitas komponen lama) */
  softBgClass: string;
  /** Kode hex untuk preview warna & grafik */
  hexBg: string;
  hexText: string;
}

/**
 * 15 WARNA TERANG (Dana Masuk / CR)
 * Latar cerah lembut dengan warna teks gelap agar sangat mudah dibaca.
 */
export const LIGHT_BADGE_COLORS: BadgeColorOption[] = [
  {
    value: 'light-mint',
    label: 'Mint Cerah',
    tone: 'light',
    pillClass: 'bg-emerald-100 text-emerald-950 border border-emerald-300',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-950',
    softBgClass: 'bg-emerald-100',
    hexBg: '#d1fae5',
    hexText: '#022c22',
  },
  {
    value: 'light-emerald',
    label: 'Zamrud Muda',
    tone: 'light',
    pillClass: 'bg-green-100 text-green-950 border border-green-300',
    dotClass: 'bg-green-600',
    textClass: 'text-green-950',
    softBgClass: 'bg-green-100',
    hexBg: '#dcfce7',
    hexText: '#052e16',
  },
  {
    value: 'light-teal',
    label: 'Toska Cerah',
    tone: 'light',
    pillClass: 'bg-teal-100 text-teal-950 border border-teal-300',
    dotClass: 'bg-teal-600',
    textClass: 'text-teal-950',
    softBgClass: 'bg-teal-100',
    hexBg: '#ccfbf1',
    hexText: '#042f2e',
  },
  {
    value: 'light-cyan',
    label: 'Sian Segar',
    tone: 'light',
    pillClass: 'bg-cyan-100 text-cyan-950 border border-cyan-300',
    dotClass: 'bg-cyan-600',
    textClass: 'text-cyan-950',
    softBgClass: 'bg-cyan-100',
    hexBg: '#cffafe',
    hexText: '#083344',
  },
  {
    value: 'light-sky',
    label: 'Biru Langit',
    tone: 'light',
    pillClass: 'bg-sky-100 text-sky-950 border border-sky-300',
    dotClass: 'bg-sky-600',
    textClass: 'text-sky-950',
    softBgClass: 'bg-sky-100',
    hexBg: '#e0f2fe',
    hexText: '#082f49',
  },
  {
    value: 'light-blue',
    label: 'Biru Pastel',
    tone: 'light',
    pillClass: 'bg-blue-100 text-blue-950 border border-blue-300',
    dotClass: 'bg-blue-600',
    textClass: 'text-blue-950',
    softBgClass: 'bg-blue-100',
    hexBg: '#dbeafe',
    hexText: '#172554',
  },
  {
    value: 'light-indigo',
    label: 'Indigo Muda',
    tone: 'light',
    pillClass: 'bg-indigo-100 text-indigo-950 border border-indigo-300',
    dotClass: 'bg-indigo-600',
    textClass: 'text-indigo-950',
    softBgClass: 'bg-indigo-100',
    hexBg: '#e0e7ff',
    hexText: '#1e1b4b',
  },
  {
    value: 'light-violet',
    label: 'Lavender Cerah',
    tone: 'light',
    pillClass: 'bg-violet-100 text-violet-950 border border-violet-300',
    dotClass: 'bg-violet-600',
    textClass: 'text-violet-950',
    softBgClass: 'bg-violet-100',
    hexBg: '#ede9fe',
    hexText: '#2e1065',
  },
  {
    value: 'light-pink',
    label: 'Merah Muda',
    tone: 'light',
    pillClass: 'bg-pink-100 text-pink-950 border border-pink-300',
    dotClass: 'bg-pink-600',
    textClass: 'text-pink-950',
    softBgClass: 'bg-pink-100',
    hexBg: '#fce7f3',
    hexText: '#500724',
  },
  {
    value: 'light-rose',
    label: 'Mawar Pastel',
    tone: 'light',
    pillClass: 'bg-rose-100 text-rose-950 border border-rose-300',
    dotClass: 'bg-rose-600',
    textClass: 'text-rose-950',
    softBgClass: 'bg-rose-100',
    hexBg: '#ffe4e6',
    hexText: '#4c0519',
  },
  {
    value: 'light-peach',
    label: 'Persik Hangat',
    tone: 'light',
    pillClass: 'bg-orange-100 text-orange-950 border border-orange-300',
    dotClass: 'bg-orange-600',
    textClass: 'text-orange-950',
    softBgClass: 'bg-orange-100',
    hexBg: '#ffedd5',
    hexText: '#431407',
  },
  {
    value: 'light-amber',
    label: 'Kuning Madu',
    tone: 'light',
    pillClass: 'bg-amber-100 text-amber-950 border border-amber-300',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-950',
    softBgClass: 'bg-amber-100',
    hexBg: '#fef3c7',
    hexText: '#451a03',
  },
  {
    value: 'light-yellow',
    label: 'Kuning Lemon',
    tone: 'light',
    pillClass: 'bg-yellow-100 text-yellow-950 border border-yellow-300',
    dotClass: 'bg-yellow-600',
    textClass: 'text-yellow-950',
    softBgClass: 'bg-yellow-100',
    hexBg: '#fef9c3',
    hexText: '#422006',
  },
  {
    value: 'light-lime',
    label: 'Hijau Limau',
    tone: 'light',
    pillClass: 'bg-lime-100 text-lime-950 border border-lime-300',
    dotClass: 'bg-lime-600',
    textClass: 'text-lime-950',
    softBgClass: 'bg-lime-100',
    hexBg: '#ecfccb',
    hexText: '#1a2e05',
  },
  {
    value: 'light-silver',
    label: 'Perak Terang',
    tone: 'light',
    pillClass: 'bg-slate-200 text-slate-900 border border-slate-300',
    dotClass: 'bg-slate-600',
    textClass: 'text-slate-900',
    softBgClass: 'bg-slate-200',
    hexBg: '#e2e8f0',
    hexText: '#0f172a',
  },
];

/**
 * 15 WARNA GELAP (Dana Keluar / DB)
 * Latar pekat gelap dengan teks putih/cerah agar tegas dan kontras dengan Dana Masuk.
 */
export const DARK_BADGE_COLORS: BadgeColorOption[] = [
  {
    value: 'dark-emerald',
    label: 'Zamrud Pekat',
    tone: 'dark',
    pillClass: 'bg-emerald-800 text-emerald-50 border border-emerald-900',
    dotClass: 'bg-emerald-300',
    textClass: 'text-emerald-50',
    softBgClass: 'bg-emerald-800',
    hexBg: '#065f46',
    hexText: '#ecfdf5',
  },
  {
    value: 'dark-forest',
    label: 'Hijau Rimba',
    tone: 'dark',
    pillClass: 'bg-green-900 text-green-50 border border-green-950',
    dotClass: 'bg-green-300',
    textClass: 'text-green-50',
    softBgClass: 'bg-green-900',
    hexBg: '#14532d',
    hexText: '#f0fdf4',
  },
  {
    value: 'dark-teal',
    label: 'Toska Gelap',
    tone: 'dark',
    pillClass: 'bg-teal-800 text-teal-50 border border-teal-900',
    dotClass: 'bg-teal-300',
    textClass: 'text-teal-50',
    softBgClass: 'bg-teal-800',
    hexBg: '#115e59',
    hexText: '#f0fdfa',
  },
  {
    value: 'dark-cyan',
    label: 'Sian Dalam',
    tone: 'dark',
    pillClass: 'bg-cyan-900 text-cyan-50 border border-cyan-950',
    dotClass: 'bg-cyan-300',
    textClass: 'text-cyan-50',
    softBgClass: 'bg-cyan-900',
    hexBg: '#164e63',
    hexText: '#ecfeff',
  },
  {
    value: 'dark-ocean',
    label: 'Biru Samudra',
    tone: 'dark',
    pillClass: 'bg-sky-900 text-sky-50 border border-sky-950',
    dotClass: 'bg-sky-300',
    textClass: 'text-sky-50',
    softBgClass: 'bg-sky-900',
    hexBg: '#0c4a6e',
    hexText: '#f0f9ff',
  },
  {
    value: 'dark-navy',
    label: 'Biru Dongker',
    tone: 'dark',
    pillClass: 'bg-blue-900 text-blue-50 border border-blue-950',
    dotClass: 'bg-blue-300',
    textClass: 'text-blue-50',
    softBgClass: 'bg-blue-900',
    hexBg: '#1e3a8a',
    hexText: '#eff6ff',
  },
  {
    value: 'dark-indigo',
    label: 'Nila Gelap',
    tone: 'dark',
    pillClass: 'bg-indigo-900 text-indigo-50 border border-indigo-950',
    dotClass: 'bg-indigo-300',
    textClass: 'text-indigo-50',
    softBgClass: 'bg-indigo-900',
    hexBg: '#312e81',
    hexText: '#eef2ff',
  },
  {
    value: 'dark-purple',
    label: 'Ungu Royal',
    tone: 'dark',
    pillClass: 'bg-purple-900 text-purple-50 border border-purple-950',
    dotClass: 'bg-purple-300',
    textClass: 'text-purple-50',
    softBgClass: 'bg-purple-900',
    hexBg: '#581c87',
    hexText: '#faf5ff',
  },
  {
    value: 'dark-plum',
    label: 'Plum Tua',
    tone: 'dark',
    pillClass: 'bg-fuchsia-900 text-fuchsia-50 border border-fuchsia-950',
    dotClass: 'bg-fuchsia-300',
    textClass: 'text-fuchsia-50',
    softBgClass: 'bg-fuchsia-900',
    hexBg: '#701a75',
    hexText: '#fdf4ff',
  },
  {
    value: 'dark-maroon',
    label: 'Merah Marun',
    tone: 'dark',
    pillClass: 'bg-rose-900 text-rose-50 border border-rose-950',
    dotClass: 'bg-rose-300',
    textClass: 'text-rose-50',
    softBgClass: 'bg-rose-900',
    hexBg: '#881337',
    hexText: '#fff1f2',
  },
  {
    value: 'dark-crimson',
    label: 'Merah Bata Tua',
    tone: 'dark',
    pillClass: 'bg-red-900 text-red-50 border border-red-950',
    dotClass: 'bg-red-300',
    textClass: 'text-red-50',
    softBgClass: 'bg-red-900',
    hexBg: '#7f1d1d',
    hexText: '#fef2f2',
  },
  {
    value: 'dark-rust',
    label: 'Karat Gelap',
    tone: 'dark',
    pillClass: 'bg-orange-900 text-orange-50 border border-orange-950',
    dotClass: 'bg-orange-300',
    textClass: 'text-orange-50',
    softBgClass: 'bg-orange-900',
    hexBg: '#7c2d12',
    hexText: '#fff7ed',
  },
  {
    value: 'dark-bronze',
    label: 'Perunggu Tua',
    tone: 'dark',
    pillClass: 'bg-amber-900 text-amber-50 border border-amber-950',
    dotClass: 'bg-amber-300',
    textClass: 'text-amber-50',
    softBgClass: 'bg-amber-900',
    hexBg: '#78350f',
    hexText: '#fffbeb',
  },
  {
    value: 'dark-olive',
    label: 'Zaitun Gelap',
    tone: 'dark',
    pillClass: 'bg-lime-900 text-lime-50 border border-lime-950',
    dotClass: 'bg-lime-300',
    textClass: 'text-lime-50',
    softBgClass: 'bg-lime-900',
    hexBg: '#365314',
    hexText: '#f7fee7',
  },
  {
    value: 'dark-charcoal',
    label: 'Arang Elegan',
    tone: 'dark',
    pillClass: 'bg-slate-800 text-slate-50 border border-slate-900',
    dotClass: 'bg-slate-300',
    textClass: 'text-slate-50',
    softBgClass: 'bg-slate-800',
    hexBg: '#1e293b',
    hexText: '#f8fafc',
  },
];

export const BADGE_COLOR_OPTIONS: BadgeColorOption[] = [
  ...LIGHT_BADGE_COLORS,
  ...DARK_BADGE_COLORS,
];

const LEGACY_TO_MODERN_LIGHT: Record<string, LightBadgeColorKey> = {
  emerald: 'light-mint',
  teal: 'light-teal',
  sky: 'light-sky',
  blue: 'light-blue',
  cyan: 'light-cyan',
  indigo: 'light-indigo',
  amber: 'light-amber',
  rose: 'light-rose',
  slate: 'light-silver',
};

const LEGACY_TO_MODERN_DARK: Record<string, DarkBadgeColorKey> = {
  emerald: 'dark-emerald',
  teal: 'dark-teal',
  sky: 'dark-ocean',
  blue: 'dark-navy',
  cyan: 'dark-cyan',
  indigo: 'dark-indigo',
  amber: 'dark-bronze',
  rose: 'dark-maroon',
  slate: 'dark-charcoal',
};

export function getBadgeColorStyle(
  colorKey: BadgeColorKey | string,
  preferredTone?: 'light' | 'dark'
): BadgeColorOption {
  const direct = BADGE_COLOR_OPTIONS.find((item) => item.value === colorKey);
  if (direct) return direct;

  const mappedKey =
    preferredTone === 'dark'
      ? LEGACY_TO_MODERN_DARK[colorKey]
      : LEGACY_TO_MODERN_LIGHT[colorKey];

  if (mappedKey) {
    const mapped = BADGE_COLOR_OPTIONS.find((item) => item.value === mappedKey);
    if (mapped) return mapped;
  }

  return preferredTone === 'dark' ? DARK_BADGE_COLORS[0] : LIGHT_BADGE_COLORS[0];
}

export function getDefaultColorForBerlakuUntuk(
  berlakuUntuk: 'CR' | 'DB' | 'Keduanya',
  index = 0
): LightBadgeColorKey | DarkBadgeColorKey {
  if (berlakuUntuk === 'DB') {
    return DARK_BADGE_COLORS[index % DARK_BADGE_COLORS.length].value;
  }
  return LIGHT_BADGE_COLORS[index % LIGHT_BADGE_COLORS.length].value;
}
