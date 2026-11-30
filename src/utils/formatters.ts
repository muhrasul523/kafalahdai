import type { KebutuhanKafalah, TxType } from '../types/kafalah';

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

const RUPIAH_FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const RUPIAH_DECIMAL_FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const NUMBER_ID_FORMATTER = new Intl.NumberFormat('id-ID');

const TIMESTAMP_ID_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatRupiah(amount: number, showDecimals = false): string {
  const safeVal = Number.isFinite(amount) ? amount : 0;
  return showDecimals
    ? RUPIAH_DECIMAL_FORMATTER.format(safeVal)
    : RUPIAH_FORMATTER.format(safeVal);
}

export function formatNumberId(value: number): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  return NUMBER_ID_FORMATTER.format(safeVal);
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

export function formatPeriodeShort(periode: string): string {
  if (!periode) return 'Semua';
  const match = periode.match(/^(\d{4})-(\d{2})$/);
  if (!match) return periode;
  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return periode;
  return `${MONTHS_SHORT_ID[monthIdx]} ${year}`;
}

/**
 * Menggeser periode YYYY-MM sebanyak `deltaMonths` bulan.
 * Contoh: shiftPeriode('2026-10', 1) => '2026-11'
 *         shiftPeriode('2026-12', 1) => '2027-01'
 *         shiftPeriode('2027-01', -1) => '2026-12'
 */
export function shiftPeriode(periode: string, deltaMonths: number): string {
  const match = periode.match(/^(\d{4})-(\d{2})$/);
  if (!match) return periode;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}`;
}

export function getNextPeriode(periode: string): string {
  return shiftPeriode(periode, 1);
}

export function getPrevPeriode(periode: string): string {
  return shiftPeriode(periode, -1);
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
  return TIMESTAMP_ID_FORMATTER.format(date);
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
      const compressed = canvas.toDataURL(outputMime, 0.92);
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
 * Label tampilan untuk transaksi dana masuk (CR) yang sumber dananya dibiarkan kosong.
 * Sumber dana bersifat opsional sehingga tetap dihitung penuh dalam rekap.
 */
export const UNSET_SUMBER_LABEL = 'Tanpa Sumber Dana (Belum Diisi)';

/**
 * Transaksi dinyatakan DITOLAK / DIABAIKAN oleh admin apabila statusKlasifikasi === 'Diabaikan'.
 */
export function isTransactionIgnored(tx: { statusKlasifikasi?: string }): boolean {
  return (tx.statusKlasifikasi || '').trim() === 'Diabaikan';
}

/**
 * Aturan verifikasi transaksi:
 * Transaksi dinyatakan SUDAH DIVERIFIKASI oleh admin apabila tidak diabaikan dan
 * kategorinya telah dipilih (sumber dana bersifat opsional).
 * Hanya transaksi terverifikasi yang ditampilkan pada halaman publik.
 */
export function isTransactionVerified(tx: {
  kategori?: string;
  statusKlasifikasi?: string;
}): boolean {
  if (isTransactionIgnored(tx)) return false;
  return Boolean((tx.kategori || '').trim() !== '');
}

/**
 * Transaksi yang masih menunggu antrean verifikasi admin (bukan terverifikasi dan bukan diabaikan).
 */
export function isTransactionPending(tx: {
  kategori?: string;
  statusKlasifikasi?: string;
}): boolean {
  return !isTransactionIgnored(tx) && !isTransactionVerified(tx);
}

/**
 * Normalisasi data KebutuhanKafalah agar kompatibel dengan data lama (sebelum 4 kategori)
 * maupun data baru (Dai, Daiyah, Tim Lajnah, Support Lainnya — total langsung tanpa perkalian).
 */
export function normalizeKebutuhanItem(raw: Partial<KebutuhanKafalah>): KebutuhanKafalah {
  const jumlahDai = Math.max(0, Number(raw.jumlahDai) || 0);
  const jumlahDaiyah = Math.max(0, Number(raw.jumlahDaiyah) || 0);
  const jumlahTimLajnah = Math.max(0, Number(raw.jumlahTimLajnah) || 0);
  const jumlahSupportLainnya = Math.max(0, Number(raw.jumlahSupportLainnya) || 0);

  let nominalDai = Math.max(0, Number(raw.nominalDai) || 0);
  const nominalDaiyah = Math.max(0, Number(raw.nominalDaiyah) || 0);
  const nominalTimLajnah = Math.max(0, Number(raw.nominalTimLajnah) || 0);
  const nominalSupportLainnya = Math.max(0, Number(raw.nominalSupportLainnya) || 0);

  const sumCategories = nominalDai + nominalDaiyah + nominalTimLajnah + nominalSupportLainnya;
  const legacyTotal = Math.max(0, Number(raw.totalKebutuhan) || 0);

  // Jika data lama belum memiliki kolom Nominal_Dai, tampilkan total lama pada pos Dai
  if (sumCategories === 0 && legacyTotal > 0) {
    nominalDai = legacyTotal;
  }

  const totalPenerima =
    jumlahDai + jumlahDaiyah + jumlahTimLajnah + jumlahSupportLainnya;
  const totalKebutuhan =
    nominalDai + nominalDaiyah + nominalTimLajnah + nominalSupportLainnya;

  return {
    idKebutuhan: String(raw.idKebutuhan || ''),
    periode: String(raw.periode || ''),
    jumlahDai,
    nominalDai,
    jumlahDaiyah,
    nominalDaiyah,
    jumlahTimLajnah,
    nominalTimLajnah,
    jumlahSupportLainnya,
    nominalSupportLainnya,
    totalPenerima,
    totalKebutuhan,
    nominalPerDai: raw.nominalPerDai,
    catatan: String(raw.catatan || ''),
    updatedAt: String(raw.updatedAt || ''),
  };
}
