import type { BadgeColorKey } from '../types/kafalah';

/**
 * KONFIGURASI DEFAULT FRONTEND
 * Setelah deploy `backend/Code.gs` sebagai Google Apps Script Web App,
 * Anda dapat menempelkan URL Web App di sini (opsional) ATAU langsung melalui
 * menu Pengaturan Admin di aplikasi (tersimpan otomatis di browser).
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

export const BADGE_COLOR_OPTIONS: Array<{
  value: BadgeColorKey;
  label: string;
  dotClass: string;
  textClass: string;
  softBgClass: string;
}> = [
  {
    value: 'emerald',
    label: 'Zamrud',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-800',
    softBgClass: 'bg-emerald-50/90',
  },
  {
    value: 'teal',
    label: 'Teal',
    dotClass: 'bg-teal-600',
    textClass: 'text-teal-800',
    softBgClass: 'bg-teal-50/90',
  },
  {
    value: 'sky',
    label: 'Biru Langit',
    dotClass: 'bg-sky-600',
    textClass: 'text-sky-800',
    softBgClass: 'bg-sky-50/90',
  },
  {
    value: 'blue',
    label: 'Biru',
    dotClass: 'bg-blue-600',
    textClass: 'text-blue-800',
    softBgClass: 'bg-blue-50/90',
  },
  {
    value: 'cyan',
    label: 'Sian',
    dotClass: 'bg-cyan-600',
    textClass: 'text-cyan-800',
    softBgClass: 'bg-cyan-50/90',
  },
  {
    value: 'indigo',
    label: 'Indigo',
    dotClass: 'bg-indigo-600',
    textClass: 'text-indigo-800',
    softBgClass: 'bg-indigo-50/90',
  },
  {
    value: 'amber',
    label: 'Kuning Hangat',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-800',
    softBgClass: 'bg-amber-50/90',
  },
  {
    value: 'rose',
    label: 'Merah Lembut',
    dotClass: 'bg-rose-600',
    textClass: 'text-rose-800',
    softBgClass: 'bg-rose-50/90',
  },
  {
    value: 'slate',
    label: 'Abu Netral',
    dotClass: 'bg-slate-500',
    textClass: 'text-slate-700',
    softBgClass: 'bg-slate-100/90',
  },
];

export function getBadgeColorStyle(colorKey: string) {
  const found = BADGE_COLOR_OPTIONS.find((item) => item.value === colorKey);
  return found ?? BADGE_COLOR_OPTIONS[0];
}
