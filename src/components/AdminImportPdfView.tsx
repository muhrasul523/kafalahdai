import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type {
  AppConfigData,
  LogUploadPdf,
  ParsedBsiTransaction,
} from '../types/kafalah';
import { extractBsiMutasiFromPdf } from '../utils/bsiPdfParser';
import {
  fileToBase64,
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  formatTanggalDisplay,
  formatTimestampDisplay,
  getCurrentPeriode,
} from '../utils/formatters';

interface AdminImportPdfViewProps {
  config: AppConfigData;
  logUploadList: LogUploadPdf[];
  onCheckDuplicates: (transactions: ParsedBsiTransaction[]) => Promise<{
    totalChecked: number;
    newCount: number;
    duplicateCount: number;
    duplicateIds: Set<string>;
  }>;
  onImportBatch: (params: {
    transactions: ParsedBsiTransaction[];
    periodeMutasi: string;
    originalFileName: string;
    pdfBase64: string;
    driveFolderId: string;
  }) => Promise<{
    totalTerbaca: number;
    transaksiBaru: number;
    transaksiDuplikat: number;
    namaFileDrive: string;
    linkDrive: string;
  }>;
  onGoToVerifyUnverified: () => void;
}

export const AdminImportPdfView: React.FC<AdminImportPdfViewProps> = ({
  config,
  logUploadList,
  onCheckDuplicates,
  onImportBatch,
  onGoToVerifyUnverified,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string>('');
  const [periodeMutasi, setPeriodeMutasi] = useState<string>(getCurrentPeriode());
  const [totalPages, setTotalPages] = useState<number>(0);
  const [detectedAccount, setDetectedAccount] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedBsiTransaction[]>([]);
  const [stats, setStats] = useState<{
    total: number;
    baru: number;
    duplikat: number;
  }>({ total: 0, baru: 0, duplikat: 0 });
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'NEW' | 'DUP'>('ALL');
  const [lastSuccessArchive, setLastSuccessArchive] = useState<{
    namaFileDrive: string;
    transaksiBaru: number;
    transaksiDuplikat: number;
    linkDrive: string;
  } | null>(null);

  // Ringkasan langsung Debit, Kredit, dan Total (jumlah transaksi & nominal) dari hasil baca PDF
  const pdfSummary = useMemo(() => {
    let crCountAll = 0;
    let crAmountAll = 0;
    let dbCountAll = 0;
    let dbAmountAll = 0;

    let crCountNew = 0;
    let crAmountNew = 0;
    let dbCountNew = 0;
    let dbAmountNew = 0;

    for (const tx of parsedRows) {
      if (tx.tipe === 'CR') {
        crCountAll++;
        crAmountAll += tx.nominal;
        if (!tx.isDuplicate) {
          crCountNew++;
          crAmountNew += tx.nominal;
        }
      } else {
        dbCountAll++;
        dbAmountAll += tx.nominal;
        if (!tx.isDuplicate) {
          dbCountNew++;
          dbAmountNew += tx.nominal;
        }
      }
    }

    return {
      totalCountAll: parsedRows.length,
      totalCountNew: crCountNew + dbCountNew,
      crCountAll,
      crAmountAll,
      dbCountAll,
      dbAmountAll,
      crCountNew,
      crAmountNew,
      dbCountNew,
      dbAmountNew,
      netAll: crAmountAll - dbAmountAll,
      netNew: crAmountNew - dbAmountNew,
    };
  }, [parsedRows]);

  const processPdfFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setErrorMsg('Format file tidak didukung. Harap pilih file rekening koran BSI berformat PDF.');
      return;
    }

    setErrorMsg('');
    setLastSuccessArchive(null);
    setExtracting(true);
    setSelectedFile(file);

    try {
      const [extraction, base64] = await Promise.all([
        extractBsiMutasiFromPdf(file),
        fileToBase64(file),
      ]);

      setPdfBase64(base64);
      setTotalPages(extraction.totalPages);
      setDetectedAccount(extraction.detectedAccountNumber || config.noRekeningBsi);
      if (extraction.detectedPeriode) {
        setPeriodeMutasi(extraction.detectedPeriode);
      }

      if (extraction.transactions.length === 0) {
        setParsedRows([]);
        setStats({ total: 0, baru: 0, duplikat: 0 });
        setErrorMsg(
          'Tidak ditemukan baris transaksi BSI yang valid pada PDF ini. Pastikan PDF merupakan rekening koran digital (bukan hasil scan gambar).'
        );
        return;
      }

      const dupResult = await onCheckDuplicates(extraction.transactions);
      const annotated = extraction.transactions.map((tx) => ({
        ...tx,
        isDuplicate: dupResult.duplicateIds.has(tx.txId),
      }));

      setParsedRows(annotated);
      setStats({
        total: dupResult.totalChecked,
        baru: dupResult.newCount,
        duplikat: dupResult.duplicateCount,
      });
      setFilterStatus('ALL');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengekstrak isi PDF mutasi rekening BSI.'
      );
      setParsedRows([]);
      setStats({ total: 0, baru: 0, duplikat: 0 });
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processPdfFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processPdfFile(file);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile || parsedRows.length === 0) return;

    setImporting(true);
    setErrorMsg('');
    try {
      const res = await onImportBatch({
        transactions: parsedRows,
        periodeMutasi: periodeMutasi || parsedRows[0].periode,
        originalFileName: selectedFile.name,
        pdfBase64,
        driveFolderId: config.driveFolderId,
      });

      setLastSuccessArchive({
        namaFileDrive: res.namaFileDrive,
        transaksiBaru: res.transaksiBaru,
        transaksiDuplikat: res.transaksiDuplikat,
        linkDrive: res.linkDrive,
      });

      setSelectedFile(null);
      setPdfBase64('');
      setParsedRows([]);
      setStats({ total: 0, baru: 0, duplikat: 0 });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan hasil import ke backend.'
      );
    } finally {
      setImporting(false);
    }
  };

  const visiblePreviewRows = parsedRows.filter((row) => {
    if (filterStatus === 'NEW') return !row.isDuplicate;
    if (filterStatus === 'DUP') return Boolean(row.isDuplicate);
    return true;
  });

  const cleanNoRek = (config.noRekeningBsi || '7777767407').replace(/[^0-9A-Za-z]/g, '');
  const archivePreviewName = `Mutasi_BSI_${cleanNoRek}_${periodeMutasi || 'YYYY-MM'}_YYYYMMDD_HHmmss.pdf`;

  return (
    <div className="space-y-6">
      {/* Panel Upload & Ekstraksi PDF */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-slate-200/70">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Import Mutasi Rekening PDF BSI
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Otomatis membaca jumlah transaksi &amp; nominal Debit, Kredit, serta Total,
              mencegah duplikasi via Tx_ID, dan mengarsipkan PDF ke Google Drive.
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular whitespace-nowrap shrink-0">
            Rekening: <strong className="text-slate-800">{config.noRekeningBsi}</strong>
          </div>
        </div>

        {/* Dropzone PDF */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => !extracting && !importing && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !extracting && !importing) {
              fileInputRef.current?.click();
            }
          }}
          className={`mt-5 rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors cursor-pointer ${
            dragging
              ? 'border-emerald-600 bg-emerald-50/70'
              : 'border-slate-300/90 bg-white/60 hover:border-emerald-500 hover:bg-emerald-50/30'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            className="hidden"
          />

          {extracting ? (
            <div className="flex flex-col items-center gap-3 py-2">
              <Loader2 className="w-8 h-8 text-emerald-700 animate-spin" />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Mengekstrak transaksi &amp; menghitung ringkasan Debit/Kredit...
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Membaca koordinat kolom Tanggal, Referensi FT, Uraian, Nominal, dan Saldo.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-1">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Seret file PDF Rekening Koran BSI ke sini, atau klik untuk memilih file
                </p>
                <p className="text-xs text-slate-500 mt-1 break-all">
                  Format arsip otomatis:{' '}
                  <span className="font-mono-tabular text-slate-700">
                    {archivePreviewName}
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        {lastSuccessArchive && (
          <div className="mt-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-950 space-y-1 min-w-0">
                <p className="font-bold text-sm">Import &amp; Arsip Berhasil Disimpan</p>
                <p className="tabular-nums">
                  <strong>{formatNumberId(lastSuccessArchive.transaksiBaru)}</strong> transaksi
                  baru masuk berstatus <strong>Belum Diverifikasi</strong> ·{' '}
                  <strong>{formatNumberId(lastSuccessArchive.transaksiDuplikat)}</strong>{' '}
                  duplikat dilewati.
                </p>
                <p className="font-mono-tabular text-emerald-800 break-all">
                  Arsip: {lastSuccessArchive.namaFileDrive}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {lastSuccessArchive.linkDrive && (
                <a
                  href={lastSuccessArchive.linkDrive}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/60 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka PDF
                </a>
              )}
              {lastSuccessArchive.transaksiBaru > 0 && (
                <button
                  type="button"
                  onClick={onGoToVerifyUnverified}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Verifikasi Sekarang
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* PANEL RINGKASAN HASIL BACA PDF (DEBIT, KREDIT & TOTAL — JUMLAH & NOMINAL) */}
      {parsedRows.length > 0 && selectedFile && (
        <section className="glass-panel rounded-3xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-200/70 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 mb-1">
                  <FileText className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="font-semibold text-slate-800 break-all">
                    {selectedFile.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{totalPages} halaman</span>
                  {detectedAccount && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">Rek {detectedAccount}</span>
                    </>
                  )}
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  Ringkasan Baca PDF &amp; Cek Duplikasi
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl px-3 py-2">
                  <span>Periode</span>
                  <input
                    type="month"
                    value={periodeMutasi}
                    onChange={(e) => setPeriodeMutasi(e.target.value)}
                    className="font-mono-tabular font-bold text-slate-900 focus:outline-none"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setParsedRows([]);
                    setStats({ total: 0, baru: 0, duplikat: 0 });
                  }}
                  disabled={importing}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={importing}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {importing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Menyimpan &amp; Mengarsipkan...
                    </>
                  ) : (
                    <>
                      <CloudUpload className="w-4 h-4" />
                      Simpan {formatNumberId(stats.baru)} Baru &amp; Arsipkan PDF
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 3 Kolom Ringkasan Langsung Debit, Kredit, Total */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200/70 divide-y md:divide-y-0 md:divide-x divide-slate-200/70">
              <div className="pt-1 md:pt-0 md:pr-4 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500 inline-flex items-center gap-1.5">
                    <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-700" />
                    Kredit / Dana Masuk (CR)
                  </span>
                  <span className="font-mono-tabular font-bold text-slate-800">
                    {formatNumberId(pdfSummary.crCountAll)} tx
                  </span>
                </div>
                <p className="text-lg font-bold font-mono-tabular text-emerald-800">
                  {formatRupiah(pdfSummary.crAmountAll)}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Baru masuk:{' '}
                  <strong className="text-emerald-700">
                    {formatNumberId(pdfSummary.crCountNew)} tx (
                    {formatRupiah(pdfSummary.crAmountNew)})
                  </strong>
                </p>
              </div>

              <div className="pt-3 md:pt-0 md:px-4 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500 inline-flex items-center gap-1.5">
                    <ArrowUpRight className="w-3.5 h-3.5 text-sky-700" />
                    Debit / Dana Keluar (DB)
                  </span>
                  <span className="font-mono-tabular font-bold text-slate-800">
                    {formatNumberId(pdfSummary.dbCountAll)} tx
                  </span>
                </div>
                <p className="text-lg font-bold font-mono-tabular text-slate-900">
                  {formatRupiah(pdfSummary.dbAmountAll)}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Baru masuk:{' '}
                  <strong className="text-sky-800">
                    {formatNumberId(pdfSummary.dbCountNew)} tx (
                    {formatRupiah(pdfSummary.dbAmountNew)})
                  </strong>
                </p>
              </div>

              <div className="pt-3 md:pt-0 md:pl-4 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500">
                    Total Transaksi &amp; Selisih (Net)
                  </span>
                  <span className="font-mono-tabular font-bold text-slate-900">
                    {formatNumberId(pdfSummary.totalCountAll)} tx
                  </span>
                </div>
                <p
                  className={`text-lg font-bold font-mono-tabular ${
                    pdfSummary.netAll >= 0 ? 'text-teal-800' : 'text-rose-700'
                  }`}
                >
                  {pdfSummary.netAll >= 0 ? '+' : ''}
                  {formatRupiah(pdfSummary.netAll)}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Baru:{' '}
                  <strong className="text-emerald-700">
                    {formatNumberId(stats.baru)}
                  </strong>{' '}
                  · Duplikat dilewati:{' '}
                  <strong className="text-amber-700">
                    {formatNumberId(stats.duplikat)}
                  </strong>
                </p>
              </div>
            </div>

            {/* Pengingat Alur Verifikasi Admin */}
            <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Seluruh <strong>{formatNumberId(stats.baru)} transaksi baru</strong> akan
                disimpan terlebih dahulu dengan status <strong>Belum Diverifikasi</strong>{' '}
                sehingga <strong>belum tampil di halaman Publik</strong>. Setelah admin
                memilih kategorinya di menu <strong>Verifikasi &amp; Transaksi</strong>,
                data otomatis terverifikasi dan tampil ke publik.
              </p>
            </div>

            {/* Filter Status Pratinjau */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/70">
                {(
                  [
                    { key: 'ALL', label: `Semua (${stats.total})` },
                    { key: 'NEW', label: `Baru (${stats.baru})` },
                    { key: 'DUP', label: `Duplikat (${stats.duplikat})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFilterStatus(opt.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      filterStatus === opt.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200/80 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Tanggal &amp; Jam</th>
                  <th className="py-3 px-4">FT / Referensi</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4 text-right">Tipe</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-xs">
                {visiblePreviewRows.map((tx, idx) => (
                  <tr
                    key={`${tx.txId}-${idx}`}
                    className={
                      tx.isDuplicate
                        ? 'bg-amber-50/40 text-slate-500'
                        : 'hover:bg-emerald-50/30'
                    }
                  >
                    <td className="py-3 px-4 whitespace-nowrap font-bold">
                      {tx.isDuplicate ? (
                        <span className="text-amber-700">DUPLIKAT</span>
                      ) : (
                        <span className="text-emerald-700">BARU</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono-tabular">
                      <div>{formatTanggalDisplay(tx.tanggal)}</div>
                      <div className="text-[11px] text-slate-400">{tx.jam}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono-tabular text-slate-600">
                      {tx.ftNumber || 'Non-FT'}
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <p className="text-slate-800 leading-snug">{tx.deskripsi}</p>
                      <p className="text-[10px] text-slate-400 font-mono-tabular mt-0.5 truncate max-w-xs">
                        ID: {tx.txId}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap font-bold font-mono-tabular">
                      <span className={tx.tipe === 'CR' ? 'text-emerald-700' : 'text-sky-700'}>
                        {tx.tipe}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap font-mono-tabular font-bold text-slate-900">
                      {formatRupiah(tx.nominal)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap font-mono-tabular text-slate-600">
                      {formatRupiah(tx.saldo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Riwayat Arsip PDF (Log_Upload_PDF) */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Riwayat Upload &amp; Arsip PDF Mutasi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan file rekening koran yang telah diekstrak dan diarsipkan (Log_Upload_PDF)
            </p>
          </div>
          <FolderArchive className="w-5 h-5 text-emerald-700 shrink-0" />
        </div>

        {logUploadList.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada riwayat upload PDF mutasi rekening.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-5">Waktu Upload</th>
                  <th className="py-3 px-4">Periode</th>
                  <th className="py-3 px-4">Nama File Arsip Drive</th>
                  <th className="py-3 px-4 text-right">Terbaca</th>
                  <th className="py-3 px-4 text-right">Baru</th>
                  <th className="py-3 px-4 text-right">Duplikat</th>
                  <th className="py-3 px-5 text-right">Arsip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-xs">
                {logUploadList.map((log) => (
                  <tr key={log.idLog} className="hover:bg-emerald-50/30 transition-colors">
                    <td className="py-3.5 px-5 whitespace-nowrap text-slate-700 tabular-nums">
                      {formatTimestampDisplay(log.waktuUpload)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-800">
                      {formatPeriodeLabel(log.periodeMutasi)}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-mono-tabular font-semibold text-slate-800">
                        {log.namaFileDrive}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Asli: {log.namaFileAsli}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-700">
                      {formatNumberId(log.totalTerbaca)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-emerald-700">
                      +{formatNumberId(log.transaksiBaru)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-amber-700">
                      {formatNumberId(log.transaksiDuplikat)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {log.linkDrive ? (
                        <a
                          href={log.linkDrive}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                        >
                          Drive
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-slate-400 inline-flex items-center gap-1">
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Lokal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="glass-panel rounded-2xl px-5 py-4 flex items-start gap-3 text-xs text-slate-600">
        <RefreshCw className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-slate-800">Pencegahan Duplikasi Presisi:</strong> Setiap
          baris mutasi diberi identitas unik{' '}
          <span className="font-mono-tabular text-slate-800">
            Tanggal|Jam|FT_Number|Tipe|Nominal|Saldo
          </span>
          . Jika satu <span className="font-mono-tabular">FT_Number</span> muncul dua kali
          pada detik yang sama (misalnya transfer utama dan biaya e-Banking Rp 6.500),
          keduanya tetap tersimpan terpisah dan tidak terhapus saat impor ulang.
        </p>
      </section>
    </div>
  );
};
