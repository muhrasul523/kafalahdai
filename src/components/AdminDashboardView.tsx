import React, { useDeferredValue, useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Clock,
  Landmark,
  Layers,
  Scale,
  Users,
} from 'lucide-react';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import { useSmoothScrollStabilizer } from '../hooks/useSmoothScrollStabilizer';
import {
  CollapsibleFilterPanel,
  buildKategoriCheckboxOptions,
  type CheckboxOption,
} from './CollapsibleFilterPanel';
import { PeriodPickerBar } from './PeriodPickerBar';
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
  const [selectedSumberList, setSelectedSumberList] = useTabPersistentState<string[]>(
    'admin-dashboard:sumberList',
    []
  );
  const [selectedKategoriList, setSelectedKategoriList] = useTabPersistentState<string[]>(
    'admin-dashboard:kategoriList',
    []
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

  const filterStabilityKey = `${selectedPeriode}|${verifFilter}|${tipeFilter}|${selectedSumberList.join(',')}|${selectedKategoriList.join(',')}|${deferredSearch}|${sortBy}`;
  const { outerRef, contentRef } = useSmoothScrollStabilizer(filterStabilityKey, !loading);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((cat) => map.set(cat.namaKategori, cat.warnaBadge));
    return map;
  }, [masterKategori]);

  const activeFilterCount =
    (selectedPeriode !== currentPeriode ? 1 : 0) +
    (verifFilter !== 'ALL' ? 1 : 0) +
    (tipeFilter !== 'ALL' ? 1 : 0) +
    selectedSumberList.length +
    selectedKategoriList.length +
    (searchQuery.trim() !== '' ? 1 : 0) +
    (sortBy !== 'amount-desc' ? 1 : 0);

  const resetAllFilters = () => {
    onSelectPeriode(currentPeriode);
    setVerifFilter('ALL');
    setTipeFilter('ALL');
    setSelectedSumberList([]);
    setSelectedKategoriList([]);
    setSearchQuery('');
    setSortBy('amount-desc');
  };

  const toggleSumberChip = (target: string) => {
    setSelectedSumberList((prev) =>
      prev.includes(target) ? prev.filter((item) => item !== target) : [...prev, target]
    );
  };

  const toggleKategoriChip = (target: string) => {
    setSelectedKategoriList((prev) =>
      prev.includes(target) ? prev.filter((item) => item !== target) : [...prev, target]
    );
  };

  const sumberCheckboxOptions = useMemo<CheckboxOption[]>(() => {
    const orderedMaster = masterSumberDana.map((s) => s.namaSumber.trim()).filter(Boolean);
    const seen = new Set<string>(orderedMaster);
    const extra: string[] = [];
    transaksiList.forEach((tx) => {
      const val = tx.sumberDana.trim();
      if (val && !seen.has(val)) {
        seen.add(val);
        extra.push(val);
      }
    });
    extra.sort((a, b) => a.localeCompare(b, 'id'));
    return [
      { value: '__UNSET__', label: UNSET_SUMBER_LABEL },
      ...[...orderedMaster, ...extra].map((nama) => ({ value: nama, label: nama })),
    ];
  }, [masterSumberDana, transaksiList]);

  const kategoriCheckboxOptions = useMemo<CheckboxOption[]>(() => {
    const orderedMaster = masterKategori.map((k) => k.namaKategori.trim()).filter(Boolean);
    const seen = new Set<string>(orderedMaster);
    const extra: string[] = [];
    transaksiList.forEach((tx) => {
      const val = tx.kategori.trim();
      if (val && !seen.has(val)) {
        seen.add(val);
        extra.push(val);
      }
    });
    extra.sort((a, b) => a.localeCompare(b, 'id'));
    return [
      { value: '__UNSET__', label: 'Belum Diverifikasi (Tanpa Kategori)' },
      ...buildKategoriCheckboxOptions([...orderedMaster, ...extra], masterKategori),
    ];
  }, [masterKategori, transaksiList]);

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
      verifStats.totalCount > 0 ? (handledCount / verifStats.totalCount) * 100 : 100;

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

      if (selectedKategoriList.length > 0) {
        const txKatKey = tx.kategori.trim() === '' ? '__UNSET__' : tx.kategori.trim();
        if (!selectedKategoriList.includes(txKatKey)) return false;
      }

      if (selectedSumberList.length > 0) {
        const txSumberKey = tx.sumberDana.trim() === '' ? '__UNSET__' : tx.sumberDana.trim();
        if (!selectedSumberList.includes(txSumberKey)) return false;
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
          colorKey: attachCategoryColor ? categoryColorMap.get(label) : undefined,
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
    selectedSumberList,
    selectedKategoriList,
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
    <div ref={outerRef} className="[overflow-anchor:none]">
      <div ref={contentRef} className="space-y-5 sm:space-y-6">
      {/* Banner Header Beranda Admin */}
      <section className="glass-emerald-hero glossy-sheen z-20 rounded-3xl p-5 sm:p-7 text-white">
        <div className="relative z-20 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-emerald-100/95 mb-1.5">
              <span>Beranda Admin</span>
              <span aria-hidden="true">·</span>
              <span>{config.namaLembaga}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">BSI {config.noRekeningBsi}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {formatNumberId(logUploadList.length)} arsip
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl xl:text-3xl font-bold tracking-tight text-white text-balance leading-tight">
              Rekap &amp; Kontrol Verifikasi Mutasi
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PeriodPickerBar
              value={selectedPeriode}
              availablePeriodes={availablePeriodes}
              onChange={onSelectPeriode}
              variant="hero"
              align="right"
            />
          </div>
        </div>

        {/* Progres Verifikasi Admin */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/15">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-2">
            <div className="text-xs text-emerald-100/90 tabular-nums">
              Peninjauan{' '}
              <strong className="text-white">{formatPeriodeLabel(selectedPeriode)}</strong>:{' '}
              {formatNumberId(summary.verifStats.verifiedCount)} diverifikasi
              {summary.verifStats.ignoredCount > 0 && (
                <> · {formatNumberId(summary.verifStats.ignoredCount)} diabaikan</>
              )}{' '}
              dari {formatNumberId(summary.verifStats.totalCount)} mutasi
            </div>
            <div className="text-sm font-extrabold font-mono-tabular text-white">
              {summary.verifStats.totalCount > 0
                ? `${summary.verifProgressPct.toFixed(1)}% Selesai`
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

      {/* PANEL RINGKAS 3 STATUS VERIFIKASI (KLIK UNTUK SARING LANGSUNG) */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            Status Verifikasi ({formatPeriodeLabel(selectedPeriode)})
          </h2>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToImportPdf}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Impor Mutasi
            </button>
            <button
              type="button"
              onClick={onGoToVerifyUnverified}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Verifikasi
              {summary.globalUnverifiedCount > 0 && (
                <span className="font-mono-tabular">
                  ({formatNumberId(summary.globalUnverifiedCount)})
                </span>
              )}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Kartu 1: Sudah Diverifikasi */}
          <button
            type="button"
            onClick={() =>
              setVerifFilter((prev) => (prev === 'VERIFIED' ? 'ALL' : 'VERIFIED'))
            }
            className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
              verifFilter === 'VERIFIED'
                ? 'bg-emerald-50/90 border-emerald-400 ring-1 ring-emerald-400'
                : 'bg-white/80 border-slate-200/80 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                Terverifikasi (Publik)
              </span>
              <span className="text-sm font-extrabold font-mono-tabular text-emerald-800">
                {formatNumberId(summary.verifStats.verifiedCount)}
              </span>
            </div>
            <div className="space-y-1 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">
                  Masuk ({formatNumberId(summary.verifStats.verifiedCrCount)})
                </span>
                <span className="font-mono-tabular font-bold text-emerald-700">
                  +{formatRupiah(summary.verifStats.verifiedCrAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">
                  Keluar ({formatNumberId(summary.verifStats.verifiedDbCount)})
                </span>
                <span className="font-mono-tabular font-bold text-rose-700">
                  -{formatRupiah(summary.verifStats.verifiedDbAmount)}
                </span>
              </div>
            </div>
          </button>

          {/* Kartu 2: Menunggu Verifikasi */}
          <button
            type="button"
            onClick={() =>
              setVerifFilter((prev) => (prev === 'UNVERIFIED' ? 'ALL' : 'UNVERIFIED'))
            }
            className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
              verifFilter === 'UNVERIFIED'
                ? 'bg-amber-50/90 border-amber-400 ring-1 ring-amber-400'
                : 'bg-white/80 border-slate-200/80 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                Menunggu Verifikasi
              </span>
              <span className="text-sm font-extrabold font-mono-tabular text-amber-800">
                {formatNumberId(summary.verifStats.unverifiedCount)}
              </span>
            </div>
            <div className="space-y-1 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">
                  Masuk ({formatNumberId(summary.verifStats.unverifiedCrCount)})
                </span>
                <span className="font-mono-tabular font-bold text-emerald-700">
                  +{formatRupiah(summary.verifStats.unverifiedCrAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">
                  Keluar ({formatNumberId(summary.verifStats.unverifiedDbCount)})
                </span>
                <span className="font-mono-tabular font-bold text-rose-700">
                  -{formatRupiah(summary.verifStats.unverifiedDbAmount)}
                </span>
              </div>
            </div>
          </button>

          {/* Kartu 3: Ditolak / Diabaikan */}
          <div
            className={`rounded-2xl border p-4 transition-all ${
              verifFilter === 'IGNORED'
                ? 'bg-rose-50/90 border-rose-400 ring-1 ring-rose-400'
                : 'bg-white/80 border-slate-200/80 hover:border-rose-300'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setVerifFilter((prev) => (prev === 'IGNORED' ? 'ALL' : 'IGNORED'))
              }
              className="w-full text-left cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-900">
                  <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                  Diabaikan
                </span>
                <span className="text-sm font-extrabold font-mono-tabular text-rose-800">
                  {formatNumberId(summary.verifStats.ignoredCount)}
                </span>
              </div>
              <div className="space-y-1 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">
                    Masuk ({formatNumberId(summary.verifStats.ignoredCrCount)})
                  </span>
                  <span className="font-mono-tabular font-semibold text-slate-700">
                    {formatRupiah(summary.verifStats.ignoredCrAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">
                    Keluar ({formatNumberId(summary.verifStats.ignoredDbCount)})
                  </span>
                  <span className="font-mono-tabular font-semibold text-slate-700">
                    {formatRupiah(summary.verifStats.ignoredDbAmount)}
                  </span>
                </div>
              </div>
            </button>
            {summary.globalIgnoredCount > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-200/60 flex justify-end">
                <button
                  type="button"
                  onClick={onGoToViewIgnored}
                  className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  Tinjau semua diabaikan ({formatNumberId(summary.globalIgnoredCount)}) →
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* PANEL FILTER LIPAT ADMIN + RADIO + MULTI-CENTANG */}
      <CollapsibleFilterPanel
        storageKey="admin-dash"
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Cari uraian, keterangan, nomor referensi, atau nominal..."
        segmentedGroups={[
          {
            id: 'verif',
            label: 'Status Verifikasi',
            value: verifFilter,
            onChange: (val) => setVerifFilter(val as AdminVerifFilterKey),
            options: [
              { value: 'ALL', label: 'Aktif (Tanpa Diabaikan)' },
              {
                value: 'VERIFIED',
                label: 'Terverifikasi',
                count: summary.verifStats.verifiedCount,
                activeClass: 'bg-emerald-700 text-white border-emerald-800 shadow-xs',
              },
              {
                value: 'UNVERIFIED',
                label: 'Belum Diverifikasi',
                count: summary.verifStats.unverifiedCount,
                activeClass: 'bg-amber-600 text-white border-amber-700 shadow-xs',
              },
              {
                value: 'IGNORED',
                label: 'Diabaikan',
                count: summary.verifStats.ignoredCount,
                activeClass: 'bg-rose-700 text-white border-rose-800 shadow-xs',
              },
              {
                value: 'ALL_RAW',
                label: 'Semua Data',
                count: summary.verifStats.totalCount,
              },
            ],
          },
          {
            id: 'tipe',
            label: 'Jenis Arus Kas',
            value: tipeFilter,
            onChange: (val) => setTipeFilter(val as 'ALL' | 'CR' | 'DB'),
            options: [
              { value: 'ALL', label: 'Semua' },
              {
                value: 'CR',
                label: 'Dana Masuk (CR)',
                activeClass: 'bg-emerald-700 text-white border-emerald-800 shadow-xs',
              },
              {
                value: 'DB',
                label: 'Dana Keluar (DB)',
                activeClass: 'bg-slate-800 text-white border-slate-900 shadow-xs',
              },
            ],
          },
        ]}
        sortLabel="Urutkan Daftar Rekap"
        sortValue={sortBy}
        onSortChange={(val) => setSortBy(val as BreakdownSortKey)}
        sortOptions={[
          { value: 'amount-desc', label: 'Nominal Terbesar' },
          { value: 'amount-asc', label: 'Nominal Terkecil' },
          { value: 'count-desc', label: 'Transaksi Terbanyak' },
          { value: 'name-asc', label: 'Nama (A → Z)' },
          { value: 'name-desc', label: 'Nama (Z → A)' },
        ]}
        sumberOptions={sumberCheckboxOptions}
        selectedSumber={selectedSumberList}
        onChangeSelectedSumber={setSelectedSumberList}
        kategoriOptions={kategoriCheckboxOptions}
        selectedKategori={selectedKategoriList}
        onChangeSelectedKategori={setSelectedKategoriList}
        activeFilterCount={activeFilterCount}
        onResetFilters={resetAllFilters}
        resultSummary={
          <span className="tabular-nums">
            Rekap di bawah menghitung{' '}
            <strong className="text-slate-900">
              {formatNumberId(summary.filteredTxCount)}
            </strong>{' '}
            transaksi ({formatNumberId(summary.countCr)} masuk ·{' '}
            {formatNumberId(summary.countDb)} keluar)
          </span>
        }
      />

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
            <p className="text-xs font-semibold text-slate-500">Dana Masuk Tersaring (CR)</p>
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
            <p className="text-xs font-semibold text-slate-500">Dana Keluar Tersaring (DB)</p>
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

      {/* Rekap 3 Kolom Interaktif: 1) Dana Masuk per Kategori, 2) Dana Masuk per Sumber, 3) Dana Keluar per Kategori */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Panel 1: Dana Masuk per Kategori */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0 min-h-[260px]">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik kategori untuk menyaring langsung
              </p>
            </div>
            <Layers className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
          </div>

          {summary.rekapKategoriMasuk.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Tidak ada kategori masuk sesuai filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {summary.rekapKategoriMasuk.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'light-mint', 'light');
                const isUnset =
                  row.label === 'Belum Diverifikasi (Tanpa Kategori)' ||
                  row.label === 'Ditolak / Diabaikan';
                const target = isUnset ? '__UNSET__' : row.label;
                const isSelected = selectedKategoriList.includes(target);
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => toggleKategoriChip(target)}
                    className={`w-full text-left py-3.5 px-2 -mx-2 rounded-xl transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/90 ring-1 ring-emerald-300'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold break-words ${style.pillClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dotClass}`} />
                        {row.label}
                      </span>
                      <p className="text-sm font-bold text-emerald-800 font-mono-tabular whitespace-nowrap">
                        {formatRupiah(row.amount)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1.5 tabular-nums">
                      <span>{formatNumberId(row.count)} transaksi</span>
                      <span>{row.sharePercent.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500"
                        style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Panel 2: Dana Masuk per Sumber Dana */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0 min-h-[260px]">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Sumber Dana
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Termasuk dana masuk tanpa sumber dana
              </p>
            </div>
            <Landmark className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
          </div>

          {summary.rekapSumberMasuk.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Tidak ada transaksi masuk sesuai filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {summary.rekapSumberMasuk.map((row) => {
                const target =
                  row.label === UNSET_SUMBER_LABEL ? '__UNSET__' : row.label;
                const isSelected = selectedSumberList.includes(target);
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => toggleSumberChip(target)}
                    className={`w-full text-left py-3.5 px-2 -mx-2 rounded-xl transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50/90 ring-1 ring-teal-300'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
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
                        className="h-full rounded-full bg-gradient-to-r from-teal-600 to-sky-500"
                        style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Panel 3: Dana Keluar per Kategori */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0 min-h-[260px]">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Keluar per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik kategori untuk menyaring langsung
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-rose-700 shrink-0 mt-1" />
          </div>

          {summary.rekapKategoriKeluar.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Tidak ada kategori keluar sesuai filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {summary.rekapKategoriKeluar.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'dark-emerald', 'dark');
                const isUnset =
                  row.label === 'Belum Diverifikasi (Tanpa Kategori)' ||
                  row.label === 'Ditolak / Diabaikan';
                const target = isUnset ? '__UNSET__' : row.label;
                const isSelected = selectedKategoriList.includes(target);
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => toggleKategoriChip(target)}
                    className={`w-full text-left py-3.5 px-2 -mx-2 rounded-xl transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-rose-50/90 ring-1 ring-rose-300'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold break-words ${style.pillClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dotClass}`} />
                        {row.label}
                      </span>
                      <p className="text-sm font-bold text-rose-800 font-mono-tabular whitespace-nowrap">
                        {formatRupiah(row.amount)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1.5 tabular-nums">
                      <span>{formatNumberId(row.count)} transaksi</span>
                      <span>{row.sharePercent.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rose-600 to-orange-500"
                        style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
      </div>
    </div>
  );
};
