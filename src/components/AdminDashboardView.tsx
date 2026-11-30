import React, { useDeferredValue, useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  FileArchive,
  Filter,
  Landmark,
  Layers,
  RotateCcw,
  Scale,
  Search,
  Users,
} from 'lucide-react';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import type {
  AppConfigData,
  KebutuhanKafalah,
  LogUploadPdf,
  MasterKategori,
  MasterSumberDana,
  MutasiTransaksi,
} from '../types/kafalah';
import { getBadgeColorStyle } from '../config/appConfig';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  getCurrentPeriode,
  isKafalahOutflowCategory,
  isTransactionIgnored,
  isTransactionPending,
  isTransactionVerified,
  normalizeKebutuhanItem,
  UNSET_SUMBER_LABEL,
} from '../utils/formatters';

type BreakdownSortKey =
  | 'amount-desc'
  | 'amount-asc'
  | 'count-desc'
  | 'name-asc'
  | 'name-desc';

type AdminVerifFilterKey = 'ALL' | 'VERIFIED' | 'UNVERIFIED' | 'IGNORED' | 'ALL_RAW';

interface AdminDashboardViewProps {
  config: AppConfigData;
  selectedPeriode: string;
  availablePeriodes: string[];
  onSelectPeriode: (periode: string) => void;
  kebutuhanList: KebutuhanKafalah[];
  transaksiList: MutasiTransaksi[];
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
  logUploadList: LogUploadPdf[];
  loading: boolean;
  onGoToVerifyUnverified: () => void;
  onGoToViewIgnored: () => void;
  onGoToImportPdf: () => void;
}

interface BreakdownRow {
  label: string;
  amount: number;
  count: number;
  sharePercent: number;
  colorKey?: string;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  config,
  selectedPeriode,
  availablePeriodes,
  onSelectPeriode,
  kebutuhanList,
  transaksiList,
  masterKategori,
  masterSumberDana,
  logUploadList,
  loading,
  onGoToVerifyUnverified,
  onGoToViewIgnored,
  onGoToImportPdf,
}) => {
  const currentPeriode = getCurrentPeriode();

  const [verifFilter, setVerifFilter] = useTabPersistentState<AdminVerifFilterKey>(
    'admin-dashboard:verifFilter',
    'ALL'
  );
  const [tipeFilter, setTipeFilter] = useTabPersistentState<'ALL' | 'CR' | 'DB'>(
    'admin-dashboard:tipeFilter',
    'ALL'
  );
  const [sumberFilter, setSumberFilter] = useTabPersistentState<string>(
    'admin-dashboard:sumberFilter',
    ''
  );
  const [kategoriFilter, setKategoriFilter] = useTabPersistentState<string>(
    'admin-dashboard:kategoriFilter',
    ''
  );
  const [searchQuery, setSearchQuery] = useTabPersistentState<string>(
    'admin-dashboard:searchQuery',
    ''
  );
  const deferredSearch = useDeferredValue(searchQuery);
  const [sortBy, setSortBy] = useTabPersistentState<BreakdownSortKey>(
    'admin-dashboard:sortBy',
    'amount-desc'
  );

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((cat) => map.set(cat.namaKategori, cat.warnaBadge));
    return map;
  }, [masterKategori]);

  const hasExtraFilter =
    verifFilter !== 'ALL' ||
    tipeFilter !== 'ALL' ||
    sumberFilter !== '' ||
    kategoriFilter !== '' ||
    searchQuery.trim() !== '' ||
    sortBy !== 'amount-desc';

  const resetAllFilters = () => {
    onSelectPeriode(currentPeriode);
    setVerifFilter('ALL');
    setTipeFilter('ALL');
    setSumberFilter('');
    setKategoriFilter('');
    setSearchQuery('');
    setSortBy('amount-desc');
  };

  const allSumberOptions = useMemo(() => {
    const set = new Set<string>(masterSumberDana.map((s) => s.namaSumber));
    transaksiList.forEach((tx) => {
      if (tx.sumberDana.trim()) set.add(tx.sumberDana.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [masterSumberDana, transaksiList]);

  const summary = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();

    // 1. Transaksi periode terpilih (sebelum filter verifikasi) untuk Rekap Status Verifikasi yang akurat
    const periodBaseTx = transaksiList.filter((tx) => {
      if (selectedPeriode && tx.periode !== selectedPeriode) return false;
      return true;
    });

    const verifStats = {
      totalCount: periodBaseTx.length,
      verifiedCount: 0,
      unverifiedCount: 0,
      ignoredCount: 0,
      verifiedCrCount: 0,
      verifiedCrAmount: 0,
      verifiedDbCount: 0,
      verifiedDbAmount: 0,
      unverifiedCrCount: 0,
      unverifiedCrAmount: 0,
      unverifiedDbCount: 0,
      unverifiedDbAmount: 0,
      ignoredCrCount: 0,
      ignoredCrAmount: 0,
      ignoredDbCount: 0,
      ignoredDbAmount: 0,
      allCrCount: 0,
      allCrAmount: 0,
      allDbCount: 0,
      allDbAmount: 0,
    };

    for (const tx of periodBaseTx) {
      const verified = isTransactionVerified(tx);
      const ignored = isTransactionIgnored(tx);

      if (tx.tipe === 'CR') {
        verifStats.allCrCount++;
        verifStats.allCrAmount += tx.nominal;
      } else {
        verifStats.allDbCount++;
        verifStats.allDbAmount += tx.nominal;
      }

      if (verified) {
        verifStats.verifiedCount++;
        if (tx.tipe === 'CR') {
          verifStats.verifiedCrCount++;
          verifStats.verifiedCrAmount += tx.nominal;
        } else {
          verifStats.verifiedDbCount++;
          verifStats.verifiedDbAmount += tx.nominal;
        }
      } else if (ignored) {
        verifStats.ignoredCount++;
        if (tx.tipe === 'CR') {
          verifStats.ignoredCrCount++;
          verifStats.ignoredCrAmount += tx.nominal;
        } else {
          verifStats.ignoredDbCount++;
          verifStats.ignoredDbAmount += tx.nominal;
        }
      } else {
        verifStats.unverifiedCount++;
        if (tx.tipe === 'CR') {
          verifStats.unverifiedCrCount++;
          verifStats.unverifiedCrAmount += tx.nominal;
        } else {
          verifStats.unverifiedDbCount++;
          verifStats.unverifiedDbAmount += tx.nominal;
        }
      }
    }

    const handledCount = verifStats.verifiedCount + verifStats.ignoredCount;
    const verifProgressPct =
      verifStats.totalCount > 0
        ? (handledCount / verifStats.totalCount) * 100
        : 100;

    // 2. Transaksi yang lolos seluruh filter Admin (untuk KPI detail & breakdown 3 kolom)
    const filteredTx = periodBaseTx.filter((tx) => {
      const verified = isTransactionVerified(tx);
      const ignored = isTransactionIgnored(tx);
      const pending = isTransactionPending(tx);

      if (verifFilter === 'ALL' && ignored) return false;
      if (verifFilter === 'VERIFIED' && !verified) return false;
      if (verifFilter === 'UNVERIFIED' && !pending) return false;
      if (verifFilter === 'IGNORED' && !ignored) return false;
      if (tipeFilter !== 'ALL' && tx.tipe !== tipeFilter) return false;

      if (kategoriFilter) {
        if (kategoriFilter === '__UNSET__') {
          if (tx.kategori.trim() !== '') return false;
        } else if (tx.kategori !== kategoriFilter) {
          return false;
        }
      }

      if (sumberFilter) {
        if (sumberFilter === '__UNSET__') {
          if (tx.sumberDana.trim() !== '') return false;
        } else if (tx.sumberDana !== sumberFilter) {
          return false;
        }
      }

      if (q) {
        const hay = [
          tx.deskripsi,
          tx.keterangan,
          tx.ftNumber,
          tx.kategori,
          tx.sumberDana,
          tx.tanggal,
          String(tx.nominal),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const normalizedKebutuhan = kebutuhanList.map((k) => normalizeKebutuhanItem(k));
    const kebutuhan = selectedPeriode
      ? normalizedKebutuhan.find((k) => k.periode === selectedPeriode) ?? null
      : null;

    const totalKebutuhan = selectedPeriode
      ? kebutuhan?.totalKebutuhan ?? 0
      : normalizedKebutuhan.reduce((acc, item) => acc + item.totalKebutuhan, 0);

    const totalPenerima = selectedPeriode
      ? kebutuhan?.totalPenerima ?? 0
      : normalizedKebutuhan[0]?.totalPenerima ?? 0;

    let totalDanaMasuk = 0;
    let totalDanaKeluar = 0;
    let realisasiKafalahKeluar = 0;
    let countCr = 0;
    let countDb = 0;

    const sumberMasukMap = new Map<string, { amount: number; count: number }>();
    const kategoriMasukMap = new Map<string, { amount: number; count: number }>();
    const kategoriKeluarMap = new Map<string, { amount: number; count: number }>();

    for (const tx of filteredTx) {
      if (tx.tipe === 'CR') {
        countCr++;
        totalDanaMasuk += tx.nominal;

        const sumberKey = tx.sumberDana.trim() || UNSET_SUMBER_LABEL;
        const curSumber = sumberMasukMap.get(sumberKey) ?? { amount: 0, count: 0 };
        curSumber.amount += tx.nominal;
        curSumber.count += 1;
        sumberMasukMap.set(sumberKey, curSumber);

        const katKey =
          tx.kategori.trim() ||
          (isTransactionIgnored(tx)
            ? 'Ditolak / Diabaikan'
            : 'Belum Diverifikasi (Tanpa Kategori)');
        const curKat = kategoriMasukMap.get(katKey) ?? { amount: 0, count: 0 };
        curKat.amount += tx.nominal;
        curKat.count += 1;
        kategoriMasukMap.set(katKey, curKat);
      } else {
        countDb++;
        totalDanaKeluar += tx.nominal;

        if (isKafalahOutflowCategory(tx.kategori)) {
          realisasiKafalahKeluar += tx.nominal;
        }

        const katKey =
          tx.kategori.trim() ||
          (isTransactionIgnored(tx)
            ? 'Ditolak / Diabaikan'
            : 'Belum Diverifikasi (Tanpa Kategori)');
        const curKat = kategoriKeluarMap.get(katKey) ?? { amount: 0, count: 0 };
        curKat.amount += tx.nominal;
        curKat.count += 1;
        kategoriKeluarMap.set(katKey, curKat);
      }
    }

    const surplusDefisit = totalDanaMasuk - totalDanaKeluar;
    const pemenuhanPercent =
      totalKebutuhan > 0
        ? Math.min(999, (realisasiKafalahKeluar / totalKebutuhan) * 100)
        : 0;

    const sortedLatest = [...filteredTx].sort((a, b) =>
      `${b.tanggal} ${b.jam}`.localeCompare(`${a.tanggal} ${a.jam}`)
    );
    const saldoAkhirPeriode = sortedLatest[0]?.saldo ?? 0;

    const sortRows = (rows: BreakdownRow[]): BreakdownRow[] => {
      const copied = [...rows];
      switch (sortBy) {
        case 'amount-asc':
          return copied.sort((a, b) => a.amount - b.amount);
        case 'count-desc':
          return copied.sort((a, b) => b.count - a.count || b.amount - a.amount);
        case 'name-asc':
          return copied.sort((a, b) => a.label.localeCompare(b.label, 'id'));
        case 'name-desc':
          return copied.sort((a, b) => b.label.localeCompare(a.label, 'id'));
        case 'amount-desc':
        default:
          return copied.sort((a, b) => b.amount - a.amount);
      }
    };

    const toBreakdown = (
      map: Map<string, { amount: number; count: number }>,
      total: number,
      attachCategoryColor = false
    ): BreakdownRow[] =>
      sortRows(
        Array.from(map.entries()).map(([label, val]) => ({
          label,
          amount: val.amount,
          count: val.count,
          sharePercent: total > 0 ? (val.amount / total) * 100 : 0,
          colorKey: attachCategoryColor ? categoryColorMap.get(label) || 'slate' : undefined,
        }))
      );

    // Hitungan global seluruh database (lintas semua periode)
    const globalUnverifiedCount = transaksiList.filter((t) => isTransactionPending(t)).length;
    const globalIgnoredCount = transaksiList.filter((t) => isTransactionIgnored(t)).length;

    return {
      verifStats,
      verifProgressPct,
      globalUnverifiedCount,
      globalIgnoredCount,
      totalKebutuhan,
      totalPenerima,
      totalDanaMasuk,
      totalDanaKeluar,
      realisasiKafalahKeluar,
      surplusDefisit,
      pemenuhanPercent,
      saldoAkhirPeriode,
      countCr,
      countDb,
      filteredTxCount: filteredTx.length,
      rekapSumberMasuk: toBreakdown(sumberMasukMap, totalDanaMasuk, false),
      rekapKategoriMasuk: toBreakdown(kategoriMasukMap, totalDanaMasuk, true),
      rekapKategoriKeluar: toBreakdown(kategoriKeluarMap, totalDanaKeluar, true),
    };
  }, [
    selectedPeriode,
    transaksiList,
    kebutuhanList,
    categoryColorMap,
    verifFilter,
    tipeFilter,
    sumberFilter,
    kategoriFilter,
    deferredSearch,
    sortBy,
  ]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl h-44 animate-pulse" />
        <div className="glass-panel rounded-3xl h-48 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-panel rounded-2xl h-32 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Banner Header Dashboard Admin */}
      <section className="glass-emerald-hero glossy-sheen rounded-3xl p-5 sm:p-7 text-white">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-emerald-100/95 mb-2">
              <span>Dashboard Admin</span>
              <span aria-hidden="true">·</span>
              <span>{config.namaLembaga}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">BSI {config.noRekeningBsi}</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white text-balance leading-tight">
              Rekap Keseluruhan &amp; Kontrol Verifikasi Mutasi
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 mt-2 leading-relaxed">
              Memantau seluruh transaksi masuk &amp; keluar (baik yang sudah maupun belum
              diverifikasi). Hanya transaksi yang telah dipilih kategorinya yang otomatis
              tayang di halaman Publik.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 w-full lg:w-auto">
            <label className="flex items-center gap-2.5 bg-white/15 backdrop-blur-md border border-white/25 rounded-2xl px-3.5 py-2.5 min-w-0">
              <Calendar className="w-4 h-4 text-emerald-100 shrink-0" />
              <span className="text-xs font-semibold text-emerald-50 whitespace-nowrap">
                Periode
              </span>
              <select
                value={selectedPeriode}
                onChange={(e) => onSelectPeriode(e.target.value)}
                aria-label="Filter periode dashboard admin"
                className="bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer pr-1 min-w-0 flex-1"
              >
                <option value="" className="text-slate-900">
                  Semua Periode
                </option>
                {availablePeriodes.map((p) => (
                  <option key={p} value={p} className="text-slate-900">
                    {formatPeriodeLabel(p)}
                    {p === currentPeriode ? ' (Bulan Ini)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-2.5 min-w-0">
              <p className="text-[11px] font-medium text-emerald-100/90">
                Total Mutasi Periode
              </p>
              <p className="text-base font-bold font-mono-tabular text-white mt-0.5">
                {formatNumberId(summary.verifStats.totalCount)} Transaksi
              </p>
            </div>
          </div>
        </div>

        {/* Progres Verifikasi Admin */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/15">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-2">
            <div className="text-xs text-emerald-100/90">
              Progres Peninjauan Periode{' '}
              <strong className="text-white">
                {formatPeriodeLabel(selectedPeriode)}
              </strong>{' '}
              ({formatNumberId(summary.verifStats.verifiedCount)} diverifikasi
              {summary.verifStats.ignoredCount > 0 && (
                <> · {formatNumberId(summary.verifStats.ignoredCount)} diabaikan</>
              )}{' '}
              dari {formatNumberId(summary.verifStats.totalCount)} transaksi)
            </div>
            <div className="text-sm font-extrabold font-mono-tabular text-white">
              {summary.verifStats.totalCount > 0
                ? `${summary.verifProgressPct.toFixed(1)}% Selesai Ditinjau`
                : 'Belum ada transaksi'}
            </div>
          </div>
          <div className="w-full h-2.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-200 via-white to-sky-200 transition-all duration-300"
              style={{
                width: `${
                  summary.verifStats.totalCount > 0
                    ? Math.min(100, summary.verifProgressPct)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </section>

      {/* PANEL REKAP VERIFIKASI KREDIT & DEBIT (SUDAH VS BELUM DIVERIFIKASI) */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">
              Rekap Status Verifikasi Transaksi (Kredit &amp; Debit)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan transaksi yang sudah diverifikasi (tampil di Publik) dengan yang
              masih menunggu verifikasi kategori oleh Admin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToImportPdf}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Import PDF Mutasi
            </button>
            <button
              type="button"
              onClick={onGoToVerifyUnverified}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Verifikasi Sekarang
              {summary.globalUnverifiedCount > 0 && (
                <span className="font-mono-tabular">
                  ({formatNumberId(summary.globalUnverifiedCount)})
                </span>
              )}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 divide-y md:divide-y-0 xl:divide-x divide-slate-200/70">
          {/* Kolom 1: Sudah Diverifikasi (Tampil di Publik) */}
          <div className="pt-1 md:pt-0 xl:pr-4 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <h3 className="text-sm font-bold text-emerald-900">
                  Sudah Diverifikasi
                </h3>
              </div>
              <span className="text-sm font-extrabold font-mono-tabular text-emerald-800 whitespace-nowrap">
                {formatNumberId(summary.verifStats.verifiedCount)} tx
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-2 py-2 border-b border-slate-200/60">
                <span className="text-slate-600">
                  CR ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.verifiedCrCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-emerald-800 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.verifiedCrAmount)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 py-2">
                <span className="text-slate-600">
                  DB ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.verifiedDbCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.verifiedDbAmount)}
                </span>
              </div>
              <p className="text-[11px] text-emerald-700/90">
                Otomatis tayang di halaman Publik.
              </p>
            </div>
          </div>

          {/* Kolom 2: Belum Diverifikasi (Menunggu Admin) */}
          <div className="pt-4 md:pt-0 xl:px-4 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                <h3 className="text-sm font-bold text-amber-900">
                  Belum Diverifikasi
                </h3>
              </div>
              <span className="text-sm font-extrabold font-mono-tabular text-amber-800 whitespace-nowrap">
                {formatNumberId(summary.verifStats.unverifiedCount)} tx
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-2 py-2 border-b border-slate-200/60">
                <span className="text-slate-600">
                  CR ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.unverifiedCrCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-amber-800 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.unverifiedCrAmount)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 py-2">
                <span className="text-slate-600">
                  DB ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.unverifiedDbCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-amber-800 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.unverifiedDbAmount)}
                </span>
              </div>
              <p className="text-[11px] text-amber-800/90">
                Menunggu dipilih kategori atau diabaikan.
              </p>
            </div>
          </div>

          {/* Kolom 3: Ditolak / Diabaikan (Tersembunyi dari Publik & Rekap) */}
          <div className="pt-4 md:pt-0 xl:px-4 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Ban className="w-4 h-4 text-rose-700 shrink-0" />
                <h3 className="text-sm font-bold text-rose-900">
                  Ditolak / Diabaikan
                </h3>
              </div>
              <span className="text-sm font-extrabold font-mono-tabular text-rose-800 whitespace-nowrap">
                {formatNumberId(summary.verifStats.ignoredCount)} tx
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-2 py-2 border-b border-slate-200/60">
                <span className="text-slate-600">
                  CR ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.ignoredCrCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-rose-800 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.ignoredCrAmount)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 py-2">
                <span className="text-slate-600">
                  DB ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.ignoredDbCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-rose-800 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.ignoredDbAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                <span className="text-slate-500">Tidak tayang di Publik</span>
                {(summary.verifStats.ignoredCount > 0 || summary.globalIgnoredCount > 0) && (
                  <button
                    type="button"
                    onClick={onGoToViewIgnored}
                    className="font-semibold text-rose-700 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Tinjau ({formatNumberId(summary.globalIgnoredCount)}) →
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Kolom 4: Total Gabungan Periode + Inventaris Database */}
          <div className="pt-4 md:pt-0 xl:pl-4 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileArchive className="w-4 h-4 text-sky-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">
                  Total Mutasi &amp; Sistem
                </h3>
              </div>
              <span className="text-sm font-extrabold font-mono-tabular text-slate-900 whitespace-nowrap">
                {formatNumberId(summary.verifStats.totalCount)} tx
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-2 py-2 border-b border-slate-200/60">
                <span className="text-slate-600">
                  Total CR ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.allCrCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-emerald-800 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.allCrAmount)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 py-2 border-b border-slate-200/60">
                <span className="text-slate-600">
                  Total DB ·{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {formatNumberId(summary.verifStats.allDbCount)} tx
                  </strong>
                </span>
                <span className="font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                  {formatRupiah(summary.verifStats.allDbAmount)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[11px] text-slate-500 tabular-nums">
                <span>{formatNumberId(logUploadList.length)} PDF</span>
                <span aria-hidden="true">·</span>
                <span>{formatNumberId(masterKategori.filter((k) => k.aktif).length)} kat</span>
                <span aria-hidden="true">·</span>
                <span>{formatNumberId(masterSumberDana.filter((s) => s.aktif).length)} sumber</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PANEL FILTER & SORT REKAP ADMIN */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Filter className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Filter &amp; Urutkan Rekapan Admin</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedPeriode !== currentPeriode && (
              <button
                type="button"
                onClick={() => onSelectPeriode(currentPeriode)}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
              >
                Bulan Ini
              </button>
            )}
            {selectedPeriode !== '' && (
              <button
                type="button"
                onClick={() => onSelectPeriode('')}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200/80 cursor-pointer whitespace-nowrap"
              >
                Semua Bulan
              </button>
            )}
            {(hasExtraFilter || selectedPeriode !== currentPeriode) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari uraian / FT..."
              className="w-full min-w-0 pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <select
            value={verifFilter}
            onChange={(e) => setVerifFilter(e.target.value as AdminVerifFilterKey)}
            aria-label="Filter status verifikasi"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          >
            <option value="ALL">Aktif (Kecuali Diabaikan)</option>
            <option value="VERIFIED">Sudah Diverifikasi (Publik)</option>
            <option value="UNVERIFIED">Belum Diverifikasi</option>
            <option value="IGNORED">Ditolak / Diabaikan</option>
            <option value="ALL_RAW">Semua (Termasuk Diabaikan)</option>
          </select>

          <select
            value={tipeFilter}
            onChange={(e) => setTipeFilter(e.target.value as 'ALL' | 'CR' | 'DB')}
            aria-label="Filter tipe transaksi"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          >
            <option value="ALL">Semua Tipe (CR &amp; DB)</option>
            <option value="CR">Dana Masuk (CR)</option>
            <option value="DB">Dana Keluar (DB)</option>
          </select>

          <select
            value={sumberFilter}
            onChange={(e) => setSumberFilter(e.target.value)}
            aria-label="Filter sumber dana"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          >
            <option value="">Semua Sumber Dana</option>
            <option value="__UNSET__">{UNSET_SUMBER_LABEL}</option>
            {allSumberOptions.map((nama) => (
              <option key={nama} value={nama}>
                {nama}
              </option>
            ))}
          </select>

          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            aria-label="Filter kategori"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          >
            <option value="">Semua Jenis Kategori</option>
            <option value="__UNSET__">Belum Diverifikasi</option>
            {masterKategori.map((k) => (
              <option key={k.idKategori} value={k.namaKategori}>
                {k.namaKategori} ({k.berlakuUntuk})
              </option>
            ))}
          </select>

          <div className="relative">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as BreakdownSortKey)}
              aria-label="Urutkan rekap"
              className="w-full min-w-0 pl-8 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              <option value="amount-desc">Urut: Nominal Terbesar</option>
              <option value="amount-asc">Urut: Nominal Terkecil</option>
              <option value="count-desc">Urut: Transaksi Terbanyak</option>
              <option value="name-asc">Urut: Nama (A → Z)</option>
              <option value="name-desc">Urut: Nama (Z → A)</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4 Kartu KPI Sesuai Filter Aktif */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Kebutuhan &amp; Realisasi</p>
            <Users className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 font-mono-tabular break-words">
            {formatRupiah(summary.totalKebutuhan)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            Realisasi:{' '}
            <strong className="text-emerald-800 font-mono-tabular">
              {formatRupiah(summary.realisasiKafalahKeluar)}
            </strong>{' '}
            ({summary.totalKebutuhan > 0 ? `${summary.pemenuhanPercent.toFixed(1)}%` : '—'})
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Dana Masuk Filter (CR)</p>
            <ArrowDownLeft className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl font-bold text-emerald-800 font-mono-tabular break-words">
            {formatRupiah(summary.totalDanaMasuk)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            <strong className="text-slate-700">{formatNumberId(summary.countCr)}</strong>{' '}
            transaksi kredit
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Dana Keluar Filter (DB)</p>
            <ArrowUpRight className="w-4 h-4 text-sky-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 font-mono-tabular break-words">
            {formatRupiah(summary.totalDanaKeluar)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            <strong className="text-slate-700">{formatNumberId(summary.countDb)}</strong>{' '}
            transaksi debit
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Selisih Kas &amp; Saldo</p>
            <Scale
              className={`w-4 h-4 shrink-0 ${
                summary.surplusDefisit >= 0 ? 'text-teal-700' : 'text-rose-700'
              }`}
            />
          </div>
          <p
            className={`text-lg sm:text-xl font-bold font-mono-tabular break-words ${
              summary.surplusDefisit >= 0 ? 'text-teal-800' : 'text-rose-700'
            }`}
          >
            {summary.surplusDefisit >= 0 ? '+' : ''}
            {formatRupiah(summary.surplusDefisit)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            Saldo terakhir:{' '}
            <strong className="font-mono-tabular text-slate-700">
              {formatRupiah(summary.saldoAkhirPeriode)}
            </strong>
          </p>
        </article>
      </section>

      {/* Rekap 3 Kolom Interaktif */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Sumber
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Termasuk transaksi CR tanpa sumber dana (opsional)
              </p>
            </div>
            <Landmark className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
          </div>

          {summary.rekapSumberMasuk.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Tidak ada transaksi masuk sesuai filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {summary.rekapSumberMasuk.map((row) => (
                <div key={row.label} className="py-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <p className="text-sm font-semibold text-slate-800 break-words min-w-0">
                      {row.label}
                    </p>
                    <p className="text-sm font-bold text-emerald-800 font-mono-tabular whitespace-nowrap">
                      {formatRupiah(row.amount)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                    <span>{formatNumberId(row.count)} transaksi</span>
                    <span>{row.sharePercent.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500"
                      style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Klasifikasi CR</p>
            </div>
            <Layers className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
          </div>

          {summary.rekapKategoriMasuk.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Tidak ada kategori masuk sesuai filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {summary.rekapKategoriMasuk.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'teal');
                return (
                  <div key={row.label} className="py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <p className={`text-sm font-semibold break-words min-w-0 ${style.textClass}`}>
                        {row.label}
                      </p>
                      <p className="text-sm font-bold text-slate-900 font-mono-tabular whitespace-nowrap">
                        {formatRupiah(row.amount)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                      <span>{formatNumberId(row.count)} transaksi</span>
                      <span>{row.sharePercent.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-teal-600 to-sky-500"
                        style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Keluar per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Klasifikasi DB</p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-sky-700 shrink-0 mt-1" />
          </div>

          {summary.rekapKategoriKeluar.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Tidak ada kategori keluar sesuai filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {summary.rekapKategoriKeluar.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'sky');
                return (
                  <div key={row.label} className="py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <p className={`text-sm font-semibold break-words min-w-0 ${style.textClass}`}>
                        {row.label}
                      </p>
                      <p className="text-sm font-bold text-slate-900 font-mono-tabular whitespace-nowrap">
                        {formatRupiah(row.amount)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                      <span>{formatNumberId(row.count)} transaksi</span>
                      <span>{row.sharePercent.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-600 to-indigo-500"
                        style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
