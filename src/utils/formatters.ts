import type { TxType } from '../types/kafalah';

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatRupiah(amount: number, showDecimals = false): string {
  const safeVal = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safeVal);
}

export function formatNumberId(value: number): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID').format(safeVal);
}

export function formatPeriodeLabel(periode: string): string {
  if (!periode) return 'Semua Periode';
  const match = periode.match(/^(\d{4})-(\d{2})$/);
  if (!match) return periode;
  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return periode;
  return `${MONTHS_ID[monthIdx]} ${year}`;
}

export function formatTanggalDisplay(tanggal: string): string {
  if (!tanggal) return '-';
  const match = tanggal.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return tanggal;
  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  const day = match[3];
  if (monthIdx < 0 || monthIdx > 11) return tanggal;
  return `${day} ${MONTHS_SHORT_ID[monthIdx]} ${year}`;
}

export function formatTimestampDisplay(isoStr: string): string {
  if (!isoStr) return '-';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getCurrentPeriode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Membangun Tx_ID deterministik dan unik untuk mencegah duplikasi mutasi BSI
 * (termasuk ketika satu FT_Number muncul dua kali pada detik yang sama, misalnya
 * transaksi utama + Biaya Pemindahbukuan e-Banking Rp 6.500 DB).
 * Format seragam dengan `backend/Code.gs`: Tanggal|Jam|FT_Number|Tipe|Nominal|Saldo
 */
export function buildTxId(
  tanggal: string,
  jam: string,
  ftNumber: string,
  tipe: TxType,
  nominal: number,
  saldo: number
): string {
  const cleanDate = tanggal.trim();
  const cleanTime = (jam || '00:00:00').trim();
  const cleanFt = (ftNumber || '').trim().toUpperCase() || 'NONFT';
  const cleanTipe: TxType = tipe === 'CR' ? 'CR' : 'DB';
  const cleanNom = (Number.isFinite(nominal) ? nominal : 0).toFixed(2);
  const cleanSaldo = (Number.isFinite(saldo) ? saldo : 0).toFixed(2);
  return [cleanDate, cleanTime, cleanFt, cleanTipe, cleanNom, cleanSaldo].join('|');
}

export function extractDriveFolderId(input: string): string {
  const raw = input.trim();
  if (!raw) return '';
  const folderMatch = raw.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch && folderMatch[1]) return folderMatch[1];
  const idParamMatch = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch && idParamMatch[1]) return idParamMatch[1];
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file yang dipilih.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Kompresi & resize aman untuk upload logo aplikasi (PNG/JPG/WEBP -> maks 320px),
 * sedangkan SVG dibaca langsung tanpa rasterisasi agar tetap tajam.
 */
export async function prepareLogoImageUpload(file: File): Promise<{
  dataUrl: string;
  mimeType: string;
  fileName: string;
}> {
  const maxBytes = 4 * 1024 * 1024; // 4 MB input guard
  if (file.size > maxBytes) {
    throw new Error('Ukuran file logo terlalu besar (maksimal 4 MB).');
  }

  const lowerType = (file.type || '').toLowerCase();
  if (lowerType === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const dataUrl = await fileToBase64(file);
    return {
      dataUrl,
      mimeType: 'image/svg+xml',
      fileName: file.name,
    };
  }

  const rawDataUrl = await fileToBase64(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 320;
      let targetW = img.width;
      let targetH = img.height;
      if (targetW > maxDim || targetH > maxDim) {
        const scale = Math.min(maxDim / targetW, maxDim / targetH);
        targetW = Math.max(1, Math.round(targetW * scale));
        targetH = Math.max(1, Math.round(targetH * scale));
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          dataUrl: rawDataUrl,
          mimeType: file.type || 'image/png',
          fileName: file.name,
        });
        return;
      }

      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outputMime = lowerType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      const compressed = canvas.toDataURL(outputMime, 0.9);
      resolve({
        dataUrl: compressed,
        mimeType: outputMime,
        fileName: file.name,
      });
    };
    img.onerror = () => reject(new Error('Format gambar logo tidak valid atau rusak.'));
    img.src = rawDataUrl;
  });
}

export function isKafalahOutflowCategory(kategori: string): boolean {
  const lower = (kategori || '').toLowerCase();
  return lower.includes('kafalah');
}

/**
 * Aturan verifikasi transaksi:
 * Transaksi dinyatakan SUDAH DIVERIFIKASI oleh admin apabila kategorinya telah dipilih.
 * Transaksi yang belum diverifikasi (kategori kosong) tidak ditampilkan pada halaman publik.
 */
export function isTransactionVerified(tx: {
  kategori?: string;
  statusKlasifikasi?: string;
}): boolean {
  return Boolean((tx.kategori || '').trim() !== '');
}
