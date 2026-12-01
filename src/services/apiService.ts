import {
  DEFAULT_GAS_WEBAPP_URL,
  DEFAULT_LOCAL_ADMIN_PASSCODE,
  STORAGE_KEYS,
} from '../config/appConfig';
import { createInitialSeedDataset } from '../data/initialSeedData';
import type {
  AppConfigData,
  AppDataset,
  KebutuhanKafalah,
  LogUploadPdf,
  MasterKategori,
  MasterSumberDana,
  MutasiTransaksi,
  ParsedBsiTransaction,
  StatusKlasifikasi,
  TransaksiPatchItem,
} from '../types/kafalah';
import {
  buildTxId,
  extractDriveFolderId,
  normalizeKebutuhanItem,
} from '../utils/formatters';

export function getSavedGasUrl(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.GAS_URL);
    if (stored !== null && stored.trim() !== '') {
      return stored.trim();
    }
    if (stored === '__LOCAL_ONLY__') {
      return '';
    }
  } catch {
    // Abaikan jika storage terbatas
  }
  return DEFAULT_GAS_WEBAPP_URL.trim();
}

export function saveGasUrl(url: string): void {
  try {
    const cleaned = url.trim();
    localStorage.setItem(STORAGE_KEYS.GAS_URL, cleaned === '' ? '__LOCAL_ONLY__' : cleaned);
  } catch {
    // Abaikan jika storage terbatas
  }
}

export function isLiveBackendConfigured(): boolean {
  const url = getSavedGasUrl();
  return /^https:\/\/script\.google\.com\/macros\/s\//.test(url);
}

function normalizeDataset(raw: AppDataset): AppDataset {
  return {
    config: raw.config,
    kebutuhanKafalah: Array.isArray(raw.kebutuhanKafalah)
      ? raw.kebutuhanKafalah.map((k) => normalizeKebutuhanItem(k))
      : [],
    transaksi: Array.isArray(raw.transaksi)
      ? raw.transaksi.map((tx) => ({
          ...tx,
          keterangan: typeof tx.keterangan === 'string' ? tx.keterangan : '',
        }))
      : [],
    masterKategori: Array.isArray(raw.masterKategori)
      ? raw.masterKategori
          .map((item, idx) => ({
            ...item,
            urutan: typeof item.urutan === 'number' && item.urutan > 0 ? item.urutan : idx + 1,
            _idx: idx,
          }))
          .sort((a, b) => a.urutan - b.urutan || a._idx - b._idx)
          .map(({ _idx: _ignored, ...rest }, idx) => ({ ...rest, urutan: idx + 1 }))
      : [],
    masterSumberDana: Array.isArray(raw.masterSumberDana)
      ? raw.masterSumberDana
          .map((item, idx) => ({
            ...item,
            urutan: typeof item.urutan === 'number' && item.urutan > 0 ? item.urutan : idx + 1,
            _idx: idx,
          }))
          .sort((a, b) => a.urutan - b.urutan || a._idx - b._idx)
          .map(({ _idx: _ignored, ...rest }, idx) => ({ ...rest, urutan: idx + 1 }))
      : [],
    logUploadPdf: Array.isArray(raw.logUploadPdf) ? raw.logUploadPdf : [],
  };
}

/**
 * Cache Stale-While-Revalidate (SWR) di localStorage agar aplikasi terbuka INSTAN (<50ms)
 * tanpa menunggu cold-start Google Apps Script, lalu disinkronkan di latar belakang.
 */
export function readCachedDataset(): {
  dataset: AppDataset;
  source: 'live-gas' | 'local-preview';
} | null {
  try {
    if (isLiveBackendConfigured()) {
      const raw = localStorage.getItem(STORAGE_KEYS.SWR_CACHE);
      if (raw) {
        const parsed = JSON.parse(raw) as AppDataset;
        if (parsed && parsed.config && Array.isArray(parsed.transaksi)) {
          return {
            dataset: normalizeDataset(parsed),
            source: 'live-gas',
          };
        }
      }
      return null;
    }
    return {
      dataset: readLocalDataset(),
      source: 'local-preview',
    };
  } catch {
    return null;
  }
}

export function writeCachedDataset(dataset: AppDataset): void {
  try {
    if (isLiveBackendConfigured()) {
      localStorage.setItem(STORAGE_KEYS.SWR_CACHE, JSON.stringify(dataset));
    } else {
      writeLocalDataset(dataset);
    }
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

function readLocalDataset(): AppDataset {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOCAL_DATASET);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataset;
      if (parsed && parsed.config && Array.isArray(parsed.transaksi)) {
        return normalizeDataset(parsed);
      }
    }
  } catch {
    // Jatuh kembali ke seed awal jika JSON korup
  }
  const seeded = normalizeDataset(createInitialSeedDataset());
  writeLocalDataset(seeded);
  return seeded;
}

function writeLocalDataset(dataset: AppDataset): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LOCAL_DATASET, JSON.stringify(dataset));
  } catch {
    // Abaikan jika kuota penuh
  }
}

function getLocalAdminCode(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.LOCAL_ADMIN_CODE);
    if (stored && stored.trim().length >= 1) return stored.trim();
  } catch {
    // Abaikan
  }
  return DEFAULT_LOCAL_ADMIN_PASSCODE;
}

function setLocalAdminCode(code: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LOCAL_ADMIN_CODE, code.trim());
  } catch {
    // Abaikan
  }
}

async function callGasPost<T>(payload: Record<string, unknown>): Promise<T> {
  const gasUrl = getSavedGasUrl();
  if (!gasUrl) {
    throw new Error('URL Google Apps Script Web App belum diatur.');
  }

  // Menggunakan text/plain agar Google Apps Script tidak terkena blokir CORS preflight OPTIONS
  const response = await fetch(gasUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Server Google Apps Script merespons dengan kode ${response.status}.`);
  }

  const json = (await response.json()) as T & { success?: boolean; error?: string };
  if (json && json.success === false) {
    throw new Error(json.error || 'Terjadi kesalahan pada backend Google Apps Script.');
  }
  return json;
}

export async function fetchInitialData(): Promise<{
  dataset: AppDataset;
  source: 'live-gas' | 'local-preview';
}> {
  if (isLiveBackendConfigured()) {
    const res = await callGasPost<{ success: boolean; data: AppDataset }>({
      action: 'getInitialData',
    });
    const normalized = normalizeDataset(res.data);
    writeCachedDataset(normalized);
    return {
      dataset: normalized,
      source: 'live-gas',
    };
  }

  return {
    dataset: readLocalDataset(),
    source: 'local-preview',
  };
}

export async function verifyAdminPasscode(adminCode: string): Promise<{
  valid: boolean;
  message: string;
}> {
  if (isLiveBackendConfigured()) {
    return callGasPost<{ valid: boolean; message: string }>({
      action: 'verifyAdminCode',
      adminCode,
    });
  }

  const valid = adminCode.trim() === getLocalAdminCode();
  return {
    valid,
    message: valid ? 'Kode akses valid.' : 'Kode akses admin tidak sesuai.',
  };
}

export async function updateAdminPasscode(
  adminCode: string,
  newAdminCode: string
): Promise<{ message: string }> {
  if (newAdminCode.trim().length < 1) {
    throw new Error('Kode akses admin baru tidak boleh kosong.');
  }

  if (isLiveBackendConfigured()) {
    return callGasPost<{ message: string }>({
      action: 'updateAdminCode',
      adminCode,
      newAdminCode: newAdminCode.trim(),
    });
  }

  if (adminCode.trim() !== getLocalAdminCode()) {
    throw new Error('Kode akses admin saat ini tidak sesuai.');
  }
  setLocalAdminCode(newAdminCode.trim());
  return { message: 'Kode akses admin berhasil diperbarui.' };
}

export async function uploadAppLogo(params: {
  adminCode: string;
  base64Data?: string;
  mimeType?: string;
  fileName?: string;
  driveFolderId?: string;
  resetToDefault?: boolean;
}): Promise<{ logoUrl: string; logoDriveId: string; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost<{ logoUrl: string; logoDriveId: string; message: string }>({
      action: 'uploadAppLogo',
      ...params,
    });
  }

  const dataset = readLocalDataset();
  if (params.resetToDefault) {
    dataset.config.logoUrl = '';
    dataset.config.logoDriveId = '';
    writeLocalDataset(dataset);
    return {
      logoUrl: '',
      logoDriveId: '',
      message: 'Logo aplikasi dikembalikan ke ikon bawaan.',
    };
  }

  const dataUrl = params.base64Data || '';
  dataset.config.logoUrl = dataUrl;
  dataset.config.logoDriveId = 'LOCAL_LOGO';
  writeLocalDataset(dataset);
  return {
    logoUrl: dataUrl,
    logoDriveId: 'LOCAL_LOGO',
    message:
      'Logo aplikasi berhasil diperbarui (tersimpan lokal; sambungkan Apps Script untuk arsip Google Drive).',
  };
}

export interface DuplicateCheckItemResult {
  index: number;
  txId: string;
  isDuplicate: boolean;
  duplicateSource?: 'database' | 'pdf';
}

export async function previewCheckDuplicates(
  transactions: ParsedBsiTransaction[],
  localExistingTxIds?: Set<string>
): Promise<{
  totalChecked: number;
  newCount: number;
  duplicateCount: number;
  items: DuplicateCheckItemResult[];
}> {
  if (isLiveBackendConfigured()) {
    const res = await callGasPost<{
      totalChecked: number;
      newCount: number;
      duplicateCount: number;
      items: Array<{
        index?: number;
        txId: string;
        isDuplicate: boolean;
        duplicateSource?: string;
      }>;
    }>({
      action: 'previewCheckDuplicates',
      transactions,
    });

    const items: DuplicateCheckItemResult[] = res.items.map((item, idx) => ({
      index: item.index ?? idx,
      txId: item.txId,
      isDuplicate: Boolean(item.isDuplicate),
      duplicateSource:
        item.duplicateSource === 'database' || item.duplicateSource === 'pdf'
          ? item.duplicateSource
          : item.isDuplicate
            ? 'database'
            : undefined,
    }));

    return {
      totalChecked: res.totalChecked,
      newCount: res.newCount,
      duplicateCount: res.duplicateCount,
      items,
    };
  }

  const existingSet =
    localExistingTxIds ?? new Set(readLocalDataset().transaksi.map((t) => t.txId));
  const seenInBatch = new Set<string>();
  const items: DuplicateCheckItemResult[] = [];
  let dupCount = 0;

  transactions.forEach((tx, index) => {
    const id = buildTxId(tx.tanggal, tx.jam, tx.ftNumber, tx.tipe, tx.nominal, tx.saldo);
    const inDb = existingSet.has(id);
    const inPdf = seenInBatch.has(id);
    const isDuplicate = inDb || inPdf;
    if (isDuplicate) dupCount++;
    seenInBatch.add(id);

    items.push({
      index,
      txId: id,
      isDuplicate,
      duplicateSource: inDb ? 'database' : inPdf ? 'pdf' : undefined,
    });
  });

  return {
    totalChecked: transactions.length,
    newCount: transactions.length - dupCount,
    duplicateCount: dupCount,
    items,
  };
}

export async function importMutasiBatch(params: {
  adminCode: string;
  transactions: ParsedBsiTransaction[];
  periodeMutasi: string;
  originalFileName: string;
  pdfBase64: string;
  fileBase64?: string;
  fileMimeType?: string;
  driveFolderId: string;
}): Promise<{
  totalTerbaca: number;
  transaksiBaru: number;
  transaksiDuplikat: number;
  duplikatDisimpan?: number;
  namaFileDrive: string;
  driveFileId: string;
  linkDrive: string;
  insertedTransactions?: MutasiTransaksi[];
  logEntry: LogUploadPdf;
  message: string;
}> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'importMutasiBatch',
      ...params,
      fileBase64: params.fileBase64 || params.pdfBase64,
    });
  }

  const dataset = readLocalDataset();
  const existingSet = new Set(dataset.transaksi.map((t) => t.txId));
  const seenInBatch = new Set<string>();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const noRek = (dataset.config.noRekeningBsi || '7777767407').replace(/[^0-9A-Za-z]/g, '');
  const lowerOriginal = params.originalFileName.toLowerCase();
  const ext = lowerOriginal.endsWith('.csv')
    ? 'csv'
    : lowerOriginal.endsWith('.xlsx')
      ? 'xlsx'
      : lowerOriginal.endsWith('.xls')
        ? 'xls'
        : 'pdf';
  const formattedName = `Mutasi_BSI_${noRek}_${params.periodeMutasi || 'PERIODE'}_${stamp}.${ext}`;
  const nowIso = now.toISOString();

  let newCount = 0;
  let dupSkippedCount = 0;
  let dupKeptCount = 0;
  const insertedTransactions: MutasiTransaksi[] = [];

  for (const tx of params.transactions) {
    const baseTxId = buildTxId(tx.tanggal, tx.jam, tx.ftNumber, tx.tipe, tx.nominal, tx.saldo);
    const isCollision = existingSet.has(baseTxId) || seenInBatch.has(baseTxId);
    let finalTxId = baseTxId;

    if (isCollision) {
      if (!tx.forceKeepDuplicate) {
        dupSkippedCount++;
        continue;
      }
      let counter = 2;
      while (
        existingSet.has(`${baseTxId}#DUP-${counter}`) ||
        seenInBatch.has(`${baseTxId}#DUP-${counter}`)
      ) {
        counter++;
      }
      finalTxId = `${baseTxId}#DUP-${counter}`;
      dupKeptCount++;
    }

    seenInBatch.add(finalTxId);
    existingSet.add(finalTxId);
    newCount++;

    const autoKat = (tx.kategori || '').trim();
    const autoSumber = tx.tipe === 'CR' ? (tx.sumberDana || '').trim() : '';
    const autoKet = (tx.keterangan || '').trim();
    const statusKlasifikasi: StatusKlasifikasi =
      autoKat !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi';

    const newItem: MutasiTransaksi = {
      txId: finalTxId,
      periode: tx.periode,
      tanggal: tx.tanggal,
      jam: tx.jam,
      ftNumber: tx.ftNumber,
      deskripsi: tx.deskripsi,
      tipe: tx.tipe,
      nominal: tx.nominal,
      saldo: tx.saldo,
      kategori: autoKat,
      sumberDana: autoSumber,
      keterangan: autoKet,
      statusKlasifikasi,
      namaFileArsip: formattedName,
      driveFileId: '',
      createdAt: nowIso,
    };

    dataset.transaksi.unshift(newItem);
    insertedTransactions.push(newItem);
  }

  const logEntry: LogUploadPdf = {
    idLog: `LOG-${stamp}`,
    waktuUpload: nowIso,
    periodeMutasi: params.periodeMutasi,
    namaFileAsli: params.originalFileName,
    namaFileDrive: formattedName,
    driveFileId: '',
    linkDrive: '',
    totalTerbaca: params.transactions.length,
    transaksiBaru: newCount,
    transaksiDuplikat: dupSkippedCount,
  };

  dataset.logUploadPdf.unshift(logEntry);
  writeLocalDataset(dataset);

  const parts = [`${newCount} transaksi disimpan`];
  if (dupKeptCount > 0) parts.push(`${dupKeptCount} duplikat disimpan keduanya`);
  if (dupSkippedCount > 0) parts.push(`${dupSkippedCount} duplikat dilewati`);

  return {
    totalTerbaca: params.transactions.length,
    transaksiBaru: newCount,
    transaksiDuplikat: dupSkippedCount,
    duplikatDisimpan: dupKeptCount,
    namaFileDrive: formattedName,
    driveFileId: '',
    linkDrive: '',
    insertedTransactions,
    logEntry,
    message: `Impor selesai: ${parts.join(', ')}.`,
  };
}

/**
 * Simpan banyak perubahan transaksi (kategori, sumber dana, keterangan) dalam satu request
 * untuk antrean latar belakang non-blocking.
 */
export async function batchUpdateTransaksi(params: {
  adminCode: string;
  updates: TransaksiPatchItem[];
}): Promise<{ updatedCount: number; message: string }> {
  if (params.updates.length === 0) {
    return { updatedCount: 0, message: 'Tidak ada perubahan.' };
  }

  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'batchUpdateTransaksi',
      adminCode: params.adminCode,
      updates: params.updates,
    });
  }

  const dataset = readLocalDataset();
  const patchMap = new Map(params.updates.map((u) => [u.txId, u]));
  let updatedCount = 0;

  dataset.transaksi = dataset.transaksi.map((tx) => {
    const patch = patchMap.get(tx.txId);
    if (!patch) return tx;
    updatedCount++;
    let nextKategori =
      patch.kategori !== undefined ? patch.kategori.trim() : tx.kategori;
    const nextSumber =
      tx.tipe === 'CR'
        ? patch.sumberDana !== undefined
          ? patch.sumberDana.trim()
          : tx.sumberDana
        : '';
    const nextKeterangan =
      patch.keterangan !== undefined ? patch.keterangan.trim() : tx.keterangan;

    let computedStatus: StatusKlasifikasi;
    if (patch.statusKlasifikasi === 'Diabaikan') {
      computedStatus = 'Diabaikan';
      nextKategori = '';
    } else if (patch.statusKlasifikasi === 'Belum Diverifikasi') {
      computedStatus = 'Belum Diverifikasi';
      if (patch.kategori === undefined) nextKategori = '';
    } else if (nextKategori !== '') {
      computedStatus = 'Sudah Diverifikasi';
    } else if (patch.kategori !== undefined && nextKategori === '') {
      computedStatus = 'Belum Diverifikasi';
    } else {
      computedStatus =
        tx.statusKlasifikasi === 'Diabaikan' ? 'Diabaikan' : 'Belum Diverifikasi';
    }

    return {
      ...tx,
      kategori: nextKategori,
      sumberDana: nextSumber,
      keterangan: nextKeterangan,
      statusKlasifikasi: computedStatus,
    };
  });

  writeLocalDataset(dataset);
  return {
    updatedCount,
    message: `${updatedCount} transaksi berhasil disimpan.`,
  };
}

export async function updateTransaksiKlasifikasi(params: {
  adminCode: string;
  txId?: string;
  txIds?: string[];
  kategori?: string;
  sumberDana?: string;
  keterangan?: string;
  statusKlasifikasi?: StatusKlasifikasi;
}): Promise<{ updatedCount: number; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'updateTransaksiKlasifikasi',
      ...params,
    });
  }

  const dataset = readLocalDataset();
  const targetSet = new Set(params.txIds ?? (params.txId ? [params.txId] : []));
  let updatedCount = 0;

  dataset.transaksi = dataset.transaksi.map((tx) => {
    if (!targetSet.has(tx.txId)) return tx;
    updatedCount++;
    let nextKategori = params.kategori !== undefined ? params.kategori.trim() : tx.kategori;
    const nextSumber =
      tx.tipe === 'CR'
        ? params.sumberDana !== undefined
          ? params.sumberDana.trim()
          : tx.sumberDana
        : '';
    const nextKeterangan =
      params.keterangan !== undefined ? params.keterangan.trim() : tx.keterangan;

    let computedStatus: StatusKlasifikasi =
      nextKategori !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi';
    if (params.statusKlasifikasi === 'Diabaikan') {
      computedStatus = 'Diabaikan';
      nextKategori = '';
    } else if (params.statusKlasifikasi) {
      computedStatus = params.statusKlasifikasi;
    }

    return {
      ...tx,
      kategori: nextKategori,
      sumberDana: nextSumber,
      keterangan: nextKeterangan,
      statusKlasifikasi: computedStatus,
    };
  });

  writeLocalDataset(dataset);
  return {
    updatedCount,
    message: `${updatedCount} transaksi berhasil diperbarui klasifikasinya.`,
  };
}

export async function deleteTransaksi(
  adminCode: string,
  txId: string
): Promise<{ message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'deleteTransaksi',
      adminCode,
      txId,
    });
  }

  const dataset = readLocalDataset();
  dataset.transaksi = dataset.transaksi.filter((t) => t.txId !== txId);
  writeLocalDataset(dataset);
  return { message: 'Transaksi berhasil dihapus.' };
}

export interface SaveKebutuhanPayload {
  idKebutuhan?: string;
  periode: string;
  jumlahDai: number;
  nominalDai: number;
  jumlahDaiyah: number;
  nominalDaiyah: number;
  jumlahTimLajnah: number;
  nominalTimLajnah: number;
  jumlahSupportLainnya: number;
  nominalSupportLainnya: number;
  catatan: string;
}

export async function saveKebutuhanKafalah(
  params: { adminCode: string } & SaveKebutuhanPayload
): Promise<{ item: KebutuhanKafalah; message: string }> {
  if (isLiveBackendConfigured()) {
    const res = await callGasPost<{ item: KebutuhanKafalah; message: string }>({
      action: 'saveKebutuhanKafalah',
      ...params,
    });
    return {
      item: normalizeKebutuhanItem(res.item),
      message: res.message,
    };
  }

  const dataset = readLocalDataset();
  const nowIso = new Date().toISOString();
  const existingIdx = dataset.kebutuhanKafalah.findIndex(
    (k) =>
      (params.idKebutuhan && k.idKebutuhan === params.idKebutuhan) ||
      k.periode === params.periode
  );

  const item = normalizeKebutuhanItem({
    idKebutuhan:
      existingIdx >= 0
        ? dataset.kebutuhanKafalah[existingIdx].idKebutuhan
        : params.idKebutuhan || `KEB-${params.periode.replace('-', '')}`,
    periode: params.periode,
    jumlahDai: params.jumlahDai,
    nominalDai: params.nominalDai,
    jumlahDaiyah: params.jumlahDaiyah,
    nominalDaiyah: params.nominalDaiyah,
    jumlahTimLajnah: params.jumlahTimLajnah,
    nominalTimLajnah: params.nominalTimLajnah,
    jumlahSupportLainnya: params.jumlahSupportLainnya,
    nominalSupportLainnya: params.nominalSupportLainnya,
    catatan: params.catatan,
    updatedAt: nowIso,
  });

  if (existingIdx >= 0) {
    dataset.kebutuhanKafalah[existingIdx] = item;
  } else {
    dataset.kebutuhanKafalah.unshift(item);
  }
  dataset.kebutuhanKafalah.sort((a, b) => b.periode.localeCompare(a.periode));
  writeLocalDataset(dataset);

  return {
    item,
    message: `Kebutuhan kafalah periode ${params.periode} berhasil disimpan.`,
  };
}

export async function deleteKebutuhanKafalah(
  adminCode: string,
  idKebutuhan: string
): Promise<{ message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'deleteKebutuhanKafalah',
      adminCode,
      idKebutuhan,
    });
  }

  const dataset = readLocalDataset();
  dataset.kebutuhanKafalah = dataset.kebutuhanKafalah.filter(
    (k) => k.idKebutuhan !== idKebutuhan
  );
  writeLocalDataset(dataset);
  return { message: 'Data kebutuhan kafalah berhasil dihapus.' };
}

export async function saveMasterKategori(params: {
  adminCode: string;
  mode?: 'upsert' | 'delete';
  idKategori?: string;
  namaKategori?: string;
  berlakuUntuk?: 'CR' | 'DB' | 'Keduanya';
  warnaBadge?: string;
  aktif?: boolean;
}): Promise<{ item?: MasterKategori; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'saveMasterKategori',
      ...params,
    });
  }

  const dataset = readLocalDataset();
  if (params.mode === 'delete' && params.idKategori) {
    dataset.masterKategori = dataset.masterKategori.filter(
      (k) => k.idKategori !== params.idKategori
    );
    writeLocalDataset(dataset);
    return { message: 'Master kategori berhasil dihapus.' };
  }

  const existingIdx = params.idKategori
    ? dataset.masterKategori.findIndex((k) => k.idKategori === params.idKategori)
    : -1;

  const nextUrutan =
    existingIdx >= 0
      ? dataset.masterKategori[existingIdx].urutan ?? existingIdx + 1
      : dataset.masterKategori.length + 1;

  const item: MasterKategori = {
    idKategori: params.idKategori || `KAT-${Date.now().toString().slice(-6)}`,
    namaKategori: (params.namaKategori || '').trim(),
    berlakuUntuk: params.berlakuUntuk || 'Keduanya',
    warnaBadge: params.warnaBadge || 'emerald',
    aktif: params.aktif !== undefined ? params.aktif : true,
    urutan: nextUrutan,
  };

  if (existingIdx >= 0) {
    dataset.masterKategori[existingIdx] = item;
  } else {
    dataset.masterKategori.push(item);
  }
  writeLocalDataset(dataset);
  return { item, message: 'Master kategori berhasil disimpan.' };
}

export async function saveMasterSumberDana(params: {
  adminCode: string;
  mode?: 'upsert' | 'delete';
  idSumber?: string;
  namaSumber?: string;
  keterangan?: string;
  aktif?: boolean;
}): Promise<{ item?: MasterSumberDana; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'saveMasterSumberDana',
      ...params,
    });
  }

  const dataset = readLocalDataset();
  if (params.mode === 'delete' && params.idSumber) {
    dataset.masterSumberDana = dataset.masterSumberDana.filter(
      (s) => s.idSumber !== params.idSumber
    );
    writeLocalDataset(dataset);
    return { message: 'Master sumber dana berhasil dihapus.' };
  }

  const existingIdx = params.idSumber
    ? dataset.masterSumberDana.findIndex((s) => s.idSumber === params.idSumber)
    : -1;

  const nextUrutan =
    existingIdx >= 0
      ? dataset.masterSumberDana[existingIdx].urutan ?? existingIdx + 1
      : dataset.masterSumberDana.length + 1;

  const item: MasterSumberDana = {
    idSumber: params.idSumber || `SBR-${Date.now().toString().slice(-6)}`,
    namaSumber: (params.namaSumber || '').trim(),
    keterangan: (params.keterangan || '').trim(),
    aktif: params.aktif !== undefined ? params.aktif : true,
    urutan: nextUrutan,
  };

  if (existingIdx >= 0) {
    dataset.masterSumberDana[existingIdx] = item;
  } else {
    dataset.masterSumberDana.push(item);
  }
  writeLocalDataset(dataset);
  return { item, message: 'Master sumber dana berhasil disimpan.' };
}

export async function batchSaveMasterKategori(params: {
  adminCode: string;
  items: Array<{
    namaKategori: string;
    berlakuUntuk: 'CR' | 'DB' | 'Keduanya';
    warnaBadge: string;
    aktif?: boolean;
  }>;
}): Promise<{ items: MasterKategori[]; skippedCount: number; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'batchSaveMasterKategori',
      adminCode: params.adminCode,
      items: params.items,
    });
  }

  const dataset = readLocalDataset();
  const existingNames = new Set(
    dataset.masterKategori.map((k) => k.namaKategori.trim().toLowerCase())
  );
  const savedItems: MasterKategori[] = [];
  let skippedCount = 0;

  params.items.forEach((raw, idx) => {
    const nama = raw.namaKategori.trim();
    if (!nama) return;
    if (existingNames.has(nama.toLowerCase())) {
      skippedCount++;
      return;
    }
    existingNames.add(nama.toLowerCase());
    const item: MasterKategori = {
      idKategori: `KAT-${Date.now().toString().slice(-5)}-${idx + 1}`,
      namaKategori: nama,
      berlakuUntuk: raw.berlakuUntuk || 'Keduanya',
      warnaBadge: raw.warnaBadge || (raw.berlakuUntuk === 'DB' ? 'dark-emerald' : 'light-mint'),
      aktif: raw.aktif !== undefined ? raw.aktif : true,
      urutan: dataset.masterKategori.length + 1,
    };
    dataset.masterKategori.push(item);
    savedItems.push(item);
  });

  writeLocalDataset(dataset);
  const msg =
    skippedCount > 0
      ? `${savedItems.length} kategori baru berhasil ditambahkan sekaligus (${skippedCount} nama sudah ada dilewati).`
      : `${savedItems.length} kategori baru berhasil ditambahkan sekaligus.`;
  return { items: savedItems, skippedCount, message: msg };
}

export async function batchSaveMasterSumberDana(params: {
  adminCode: string;
  items: Array<{
    namaSumber: string;
    keterangan?: string;
    aktif?: boolean;
  }>;
}): Promise<{ items: MasterSumberDana[]; skippedCount: number; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'batchSaveMasterSumberDana',
      adminCode: params.adminCode,
      items: params.items,
    });
  }

  const dataset = readLocalDataset();
  const existingNames = new Set(
    dataset.masterSumberDana.map((s) => s.namaSumber.trim().toLowerCase())
  );
  const savedItems: MasterSumberDana[] = [];
  let skippedCount = 0;

  params.items.forEach((raw, idx) => {
    const nama = raw.namaSumber.trim();
    if (!nama) return;
    if (existingNames.has(nama.toLowerCase())) {
      skippedCount++;
      return;
    }
    existingNames.add(nama.toLowerCase());
    const item: MasterSumberDana = {
      idSumber: `SBR-${Date.now().toString().slice(-5)}-${idx + 1}`,
      namaSumber: nama,
      keterangan: (raw.keterangan || '').trim(),
      aktif: raw.aktif !== undefined ? raw.aktif : true,
      urutan: dataset.masterSumberDana.length + 1,
    };
    dataset.masterSumberDana.push(item);
    savedItems.push(item);
  });

  writeLocalDataset(dataset);
  const msg =
    skippedCount > 0
      ? `${savedItems.length} sumber dana baru berhasil ditambahkan sekaligus (${skippedCount} nama sudah ada dilewati).`
      : `${savedItems.length} sumber dana baru berhasil ditambahkan sekaligus.`;
  return { items: savedItems, skippedCount, message: msg };
}

export async function reorderMasterKategori(
  adminCode: string,
  orderedIds: string[]
): Promise<{ message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'reorderMasterKategori',
      adminCode,
      orderedIds,
    });
  }

  const dataset = readLocalDataset();
  const rankMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
  dataset.masterKategori = [...dataset.masterKategori]
    .sort((a, b) => (rankMap.get(a.idKategori) ?? 9999) - (rankMap.get(b.idKategori) ?? 9999))
    .map((k, idx) => ({ ...k, urutan: idx + 1 }));
  writeLocalDataset(dataset);
  return { message: 'Urutan Master Kategori berhasil disimpan.' };
}

export async function reorderMasterSumberDana(
  adminCode: string,
  orderedIds: string[]
): Promise<{ message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'reorderMasterSumberDana',
      adminCode,
      orderedIds,
    });
  }

  const dataset = readLocalDataset();
  const rankMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
  dataset.masterSumberDana = [...dataset.masterSumberDana]
    .sort((a, b) => (rankMap.get(a.idSumber) ?? 9999) - (rankMap.get(b.idSumber) ?? 9999))
    .map((s, idx) => ({ ...s, urutan: idx + 1 }));
  writeLocalDataset(dataset);
  return { message: 'Urutan Master Sumber Dana berhasil disimpan.' };
}

export async function saveAppConfig(params: {
  adminCode: string;
  driveFolderId: string;
  namaLembaga: string;
  noRekeningBsi: string;
}): Promise<{ config: AppConfigData; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'saveAppConfig',
      ...params,
    });
  }

  const dataset = readLocalDataset();
  dataset.config = {
    ...dataset.config,
    driveFolderId: extractDriveFolderId(params.driveFolderId),
    namaLembaga: params.namaLembaga.trim() || dataset.config.namaLembaga,
    noRekeningBsi: params.noRekeningBsi.trim() || dataset.config.noRekeningBsi,
  };
  writeLocalDataset(dataset);
  return {
    config: dataset.config,
    message: 'Pengaturan aplikasi berhasil disimpan.',
  };
}
