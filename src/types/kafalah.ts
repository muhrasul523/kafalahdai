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

export type BadgeColorKey =
  | 'emerald'
  | 'teal'
  | 'sky'
  | 'blue'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'slate'
  | 'cyan';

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
}

export interface MasterSumberDana {
  idSumber: string;
  namaSumber: string;
  keterangan: string;
  aktif: boolean;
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
