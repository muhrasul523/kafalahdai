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
  ParsedBsiTransaction,
  StatusKlasifikasi,
} from '../types/kafalah';
import { buildTxId, extractDriveFolderId } from '../utils/formatters';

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

function readLocalDataset(): AppDataset {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOCAL_DATASET);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataset;
      if (parsed && parsed.config && Array.isArray(parsed.transaksi)) {
        return parsed;
      }
    }
  } catch {
    // Jatuh kembali ke seed awal jika JSON korup
  }
  const seeded = createInitialSeedDataset();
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
    return {
      dataset: res.data,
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
    message: 'Logo aplikasi berhasil diperbarui (tersimpan lokal; sambungkan Apps Script untuk arsip Google Drive).',
  };
}

export async function previewCheckDuplicates(
  transactions: ParsedBsiTransaction[]
): Promise<{
  totalChecked: number;
  newCount: number;
  duplicateCount: number;
  duplicateIds: Set<string>;
}> {
  if (isLiveBackendConfigured()) {
    const res = await callGasPost<{
      totalChecked: number;
      newCount: number;
      duplicateCount: number;
      items: Array<{ txId: string; isDuplicate: boolean }>;
    }>({
      action: 'previewCheckDuplicates',
      transactions,
    });
    const duplicateIds = new Set(res.items.filter((i) => i.isDuplicate).map((i) => i.txId));
    return {
      totalChecked: res.totalChecked,
      newCount: res.newCount,
      duplicateCount: res.duplicateCount,
      duplicateIds,
    };
  }

  const dataset = readLocalDataset();
  const existingSet = new Set(dataset.transaksi.map((t) => t.txId));
  const seenInBatch = new Set<string>();
  const duplicateIds = new Set<string>();

  for (const tx of transactions) {
    const id = buildTxId(tx.tanggal, tx.jam, tx.ftNumber, tx.tipe, tx.nominal, tx.saldo);
    if (existingSet.has(id) || seenInBatch.has(id)) {
      duplicateIds.add(id);
    } else {
      seenInBatch.add(id);
    }
  }

  return {
    totalChecked: transactions.length,
    newCount: transactions.length - duplicateIds.size,
    duplicateCount: duplicateIds.size,
    duplicateIds,
  };
}

export async function importMutasiBatch(params: {
  adminCode: string;
  transactions: ParsedBsiTransaction[];
  periodeMutasi: string;
  originalFileName: string;
  pdfBase64: string;
  driveFolderId: string;
}): Promise<{
  totalTerbaca: number;
  transaksiBaru: number;
  transaksiDuplikat: number;
  namaFileDrive: string;
  driveFileId: string;
  linkDrive: string;
  logEntry: LogUploadPdf;
  message: string;
}> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'importMutasiBatch',
      ...params,
    });
  }

  const dataset = readLocalDataset();
  const existingSet = new Set(dataset.transaksi.map((t) => t.txId));
  const seenInBatch = new Set<string>();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const noRek = (dataset.config.noRekeningBsi || '7777767407').replace(/[^0-9A-Za-z]/g, '');
  const formattedName = `Mutasi_BSI_${noRek}_${params.periodeMutasi || 'PERIODE'}_${stamp}.pdf`;
  const nowIso = now.toISOString();

  let newCount = 0;
  let dupCount = 0;

  for (const tx of params.transactions) {
    const txId = buildTxId(tx.tanggal, tx.jam, tx.ftNumber, tx.tipe, tx.nominal, tx.saldo);
    if (existingSet.has(txId) || seenInBatch.has(txId)) {
      dupCount++;
      continue;
    }
    seenInBatch.add(txId);
    newCount++;

    dataset.transaksi.unshift({
      txId,
      periode: tx.periode,
      tanggal: tx.tanggal,
      jam: tx.jam,
      ftNumber: tx.ftNumber,
      deskripsi: tx.deskripsi,
      tipe: tx.tipe,
      nominal: tx.nominal,
      saldo: tx.saldo,
      kategori: '',
      sumberDana: '',
      statusKlasifikasi: 'Belum Ditandai',
      namaFileArsip: formattedName,
      driveFileId: '',
      createdAt: nowIso,
    });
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
    transaksiDuplikat: dupCount,
  };

  dataset.logUploadPdf.unshift(logEntry);
  writeLocalDataset(dataset);

  return {
    totalTerbaca: params.transactions.length,
    transaksiBaru: newCount,
    transaksiDuplikat: dupCount,
    namaFileDrive: formattedName,
    driveFileId: '',
    linkDrive: '',
    logEntry,
    message: `Import selesai: ${newCount} transaksi baru disimpan, ${dupCount} duplikat dilewati.`,
  };
}

export async function updateTransaksiKlasifikasi(params: {
  adminCode: string;
  txId?: string;
  txIds?: string[];
  kategori?: string;
  sumberDana?: string;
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
    const nextKategori = params.kategori !== undefined ? params.kategori.trim() : tx.kategori;
    const nextSumber =
      tx.tipe === 'CR'
        ? params.sumberDana !== undefined
          ? params.sumberDana.trim()
          : tx.sumberDana
        : '';

    const computedStatus: StatusKlasifikasi =
      nextKategori !== '' || (tx.tipe === 'CR' && nextSumber !== '')
        ? 'Sudah Ditandai'
        : 'Belum Ditandai';

    return {
      ...tx,
      kategori: nextKategori,
      sumberDana: nextSumber,
      statusKlasifikasi: params.statusKlasifikasi ?? computedStatus,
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

export async function saveKebutuhanKafalah(params: {
  adminCode: string;
  idKebutuhan?: string;
  periode: string;
  jumlahDai: number;
  nominalPerDai: number;
  totalKebutuhan: number;
  catatan: string;
}): Promise<{ item: KebutuhanKafalah; message: string }> {
  if (isLiveBackendConfigured()) {
    return callGasPost({
      action: 'saveKebutuhanKafalah',
      ...params,
    });
  }

  const dataset = readLocalDataset();
  const nowIso = new Date().toISOString();
  const existingIdx = dataset.kebutuhanKafalah.findIndex(
    (k) =>
      (params.idKebutuhan && k.idKebutuhan === params.idKebutuhan) ||
      k.periode === params.periode
  );

  const item: KebutuhanKafalah = {
    idKebutuhan:
      existingIdx >= 0
        ? dataset.kebutuhanKafalah[existingIdx].idKebutuhan
        : params.idKebutuhan || `KEB-${params.periode.replace('-', '')}`,
    periode: params.periode,
    jumlahDai: params.jumlahDai,
    nominalPerDai: params.nominalPerDai,
    totalKebutuhan: params.totalKebutuhan,
    catatan: params.catatan,
    updatedAt: nowIso,
  };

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

  const item: MasterKategori = {
    idKategori: params.idKategori || `KAT-${Date.now().toString().slice(-6)}`,
    namaKategori: (params.namaKategori || '').trim(),
    berlakuUntuk: params.berlakuUntuk || 'Keduanya',
    warnaBadge: params.warnaBadge || 'emerald',
    aktif: params.aktif !== undefined ? params.aktif : true,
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

  const item: MasterSumberDana = {
    idSumber: params.idSumber || `SBR-${Date.now().toString().slice(-6)}`,
    namaSumber: (params.namaSumber || '').trim(),
    keterangan: (params.keterangan || '').trim(),
    aktif: params.aktif !== undefined ? params.aktif : true,
  };

  if (existingIdx >= 0) {
    dataset.masterSumberDana[existingIdx] = item;
  } else {
    dataset.masterSumberDana.push(item);
  }
  writeLocalDataset(dataset);
  return { item, message: 'Master sumber dana berhasil disimpan.' };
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
