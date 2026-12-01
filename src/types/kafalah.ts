export type AppRole = 'public' | 'admin';

export type PublicTab = 'dashboard' | 'rekap-kafalah' | 'transaksi' | 'kebutuhan';

export type AdminTab =
  | 'dashboard'
  | 'rekap-kafalah'
  | 'import-pdf'
  | 'kelola-transaksi'
  | 'kebutuhan'
  | 'pengaturan';

export type TxType = 'CR' | 'DB';

export type BerlakuUntuk = 'CR' | 'DB' | 'Keduanya';

export type StatusKlasifikasi =
  | 'Belum Diverifikasi'
  | 'Sudah Diverifikasi'
  | 'Diabaikan'
  | 'Belum Ditandai'
  | 'Sudah Ditandai';

export type LightBadgeColorKey =
  | 'light-mint'
  | 'light-emerald'
  | 'light-teal'
  | 'light-cyan'
  | 'light-sky'
  | 'light-blue'
  | 'light-indigo'
  | 'light-violet'
  | 'light-pink'
  | 'light-rose'
  | 'light-peach'
  | 'light-amber'
  | 'light-yellow'
  | 'light-lime'
  | 'light-silver';

export type DarkBadgeColorKey =
  | 'dark-emerald'
  | 'dark-forest'
  | 'dark-teal'
  | 'dark-cyan'
  | 'dark-ocean'
  | 'dark-navy'
  | 'dark-indigo'
  | 'dark-purple'
  | 'dark-plum'
  | 'dark-maroon'
  | 'dark-crimson'
  | 'dark-rust'
  | 'dark-bronze'
  | 'dark-olive'
  | 'dark-charcoal';

export type LegacyBadgeColorKey =
  | 'emerald'
  | 'teal'
  | 'sky'
  | 'blue'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'slate'
  | 'cyan';

export type BadgeColorKey = LightBadgeColorKey | DarkBadgeColorKey | LegacyBadgeColorKey;

export interface AppConfigData {
  namaLembaga: string;
  noRekeningBsi: string;
  logoUrl: string;
  logoDriveId: string;
  driveFolderId: string;
}

export interface KebutuhanKafalah {
  idKebutuhan: string;
  periode: string; // YYYY-MM
  jumlahDai: number;
  nominalDai: number;
  jumlahDaiyah: number;
  nominalDaiyah: number;
  jumlahTimLajnah: number;
  nominalTimLajnah: number;
  jumlahSupportLainnya: number;
  nominalSupportLainnya: number;
  totalPenerima: number;
  totalKebutuhan: number;
  /** Dipertahankan opsional demi kompatibilitas data lama */
  nominalPerDai?: number;
  catatan: string;
  updatedAt: string;
}

export interface MutasiTransaksi {
  txId: string;
  periode: string; // YYYY-MM
  tanggal: string; // YYYY-MM-DD
  jam: string; // HH:MM:SS
  ftNumber: string;
  deskripsi: string;
  tipe: TxType;
  nominal: number;
  saldo: number;
  kategori: string;
  sumberDana: string;
  keterangan: string;
  statusKlasifikasi: StatusKlasifikasi;
  namaFileArsip: string;
  driveFileId: string;
  createdAt: string;
}

export interface MasterKategori {
  idKategori: string;
  namaKategori: string;
  berlakuUntuk: BerlakuUntuk;
  warnaBadge: BadgeColorKey | string;
  aktif: boolean;
  urutan?: number;
}

export interface MasterSumberDana {
  idSumber: string;
  namaSumber: string;
  keterangan: string;
  aktif: boolean;
  urutan?: number;
}

export interface LogUploadPdf {
  idLog: string;
  waktuUpload: string;
  periodeMutasi: string;
  namaFileAsli: string;
  namaFileDrive: string;
  driveFileId: string;
  linkDrive: string;
  totalTerbaca: number;
  transaksiBaru: number;
  transaksiDuplikat: number;
}

export interface AppDataset {
  config: AppConfigData;
  kebutuhanKafalah: KebutuhanKafalah[];
  transaksi: MutasiTransaksi[];
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
  logUploadPdf: LogUploadPdf[];
}

export interface ParsedBsiTransaction {
  txId: string;
  periode: string;
  tanggal: string;
  jam: string;
  ftNumber: string;
  deskripsi: string;
  tipe: TxType;
  nominal: number;
  saldo: number;
  kategori?: string;
  sumberDana?: string;
  keterangan?: string;
  statusKlasifikasi?: StatusKlasifikasi;
  autoClassifiedReason?: string;
  isDuplicate?: boolean;
  duplicateSource?: 'database' | 'pdf';
  forceKeepDuplicate?: boolean;
}

export interface PdfExtractionResult {
  transactions: ParsedBsiTransaction[];
  detectedAccountNumber: string;
  detectedPeriode: string;
  totalPages: number;
  rawLineCount: number;
}

export interface BalanceAuditResult {
  checkedCount: number;
  mismatchCount: number;
  openingBalance: number | null;
  closingBalance: number | null;
  expectedClosingBalance: number | null;
  isPerfectMatch: boolean;
}

export interface StatementExtractionResult extends PdfExtractionResult {
  sourceFormat: 'csv' | 'excel' | 'pdf';
  autoClassifiedCount: number;
  balanceAudit: BalanceAuditResult;
}

export interface TransaksiPatchItem {
  txId: string;
  kategori?: string;
  sumberDana?: string;
  keterangan?: string;
  statusKlasifikasi?: StatusKlasifikasi;
}

export type RowSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
