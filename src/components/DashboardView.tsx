import React, { useDeferredValue, useMemo } from 'react';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  Filter,
  Landmark,
  Layers,
  RotateCcw,
  Scale,
  Search,
  Users,
} from 'lucide-react';
import type {
  AppConfigData,
  KebutuhanKafalah,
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
  normalizeKebutuhanItem,
  UNSET_SUMBER_LABEL,
} from '../utils/formatters';

type BreakdownSortKey =
  | 'amount-desc'
  | 'amount-asc'
  | 'count-desc'
  | 'name-asc'
  | 'name-desc';

interface DashboardViewProps {
  config: AppConfigData;
  selectedPeriode: string;
  availablePeriodes: string[];
  onSelectPeriode: (periode: string) => void;
  kebutuhanList: KebutuhanKafalah[];
  transaksiList: MutasiTransaksi[];
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
  loading: boolean;
}

interface BreakdownRow {
  label: string;
  amount: number;
  count: number;
  sharePercent: number;
  colorKey?: string;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  config,
  selectedPeriode,
  availablePeriodes,
  onSelectPeriode,
  kebutuhanList,
  transaksiList,
  masterKategori,
  masterSumberDana,
  loading,
}) => {
  const currentPeriode = getCurrentPeriode();

  const [tipeFilter, setTipeFilter] = useTabPersistentState<'ALL' | 'CR' | 'DB'>(
    'public-dash:tipe',
    'ALL'
  );
  const [sumberFilter, setSumberFilter] = useTabPersistentState<string>(
    'public-dash:sumber',
    ''
  );
  const [kategoriFilter, setKategoriFilter] = useTabPersistentState<string>(
    'public-dash:kategori',
    ''
  );
  const [searchQuery, setSearchQuery] = useTabPersistentState<string>(
    'public-dash:search',
    ''
  );
  const deferredSearch = useDeferredValue(searchQuery);
  const [sortBy, setSortBy] = useTabPersistentState<BreakdownSortKey>(
    'public-dash:sort',
    'amount-desc'
  );

  const hasExtraFilter =
    tipeFilter !== 'ALL' ||
    sumberFilter !== '' ||
    kategoriFilter !== '' ||
    searchQuery.trim() !== '' ||
    sortBy !== 'amount-desc';

  const resetAllFilters = () => {
    onSelectPeriode(currentPeriode);
    setTipeFilter('ALL');
    setSumberFilter('');
    setKategoriFilter('');
    setSearchQuery('');
    setSortBy('amount-desc');
  };

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((cat) => map.set(cat.namaKategori, cat.warnaBadge));
    return map;
  }, [masterKategori]);

  const allSumberOptions = useMemo(() => {
    const set = new Set<string>(masterSumberDana.map((s) => s.namaSumber));
    transaksiList.forEach((tx) => {
      if (tx.sumberDana.trim()) set.add(tx.sumberDana.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [masterSumberDana, transaksiList]);

  const metrics = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();

    const filteredTx = transaksiList.filter((tx) => {
      if (selectedPeriode && tx.periode !== selectedPeriode) return false;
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

    const normalizedKebutuhanList = kebutuhanList.map((k) => normalizeKebutuhanItem(k));
    const kebutuhan = selectedPeriode
      ? normalizedKebutuhanList.find((k) => k.periode === selectedPeriode) ?? null
      : null;

    const totalKebutuhan = selectedPeriode
      ? kebutuhan?.totalKebutuhan ?? 0
      : normalizedKebutuhanList.reduce((acc, item) => acc + item.totalKebutuhan, 0);

    const totalPenerima = selectedPeriode
      ? kebutuhan?.totalPenerima ?? 0
      : normalizedKebutuhanList[0]?.totalPenerima ?? 0;

    let totalDanaMasuk = 0;
    let totalDanaKeluar = 0;
    let realisasiKafalahKeluar = 0;
    let countCr = 0;
    let countDb = 0;
    let countBelumDitandai = 0;

    const sumberMasukMap = new Map<string, { amount: number; count: number }>();
    const kategoriMasukMap = new Map<string, { amount: number; count: number }>();
    const kategoriKeluarMap = new Map<string, { amount: number; count: number }>();

    for (const tx of filteredTx) {
      if (tx.statusKlasifikasi !== 'Sudah Ditandai') {
        countBelumDitandai++;
      }

      if (tx.tipe === 'CR') {
        countCr++;
        totalDanaMasuk += tx.nominal;

        const sumberKey = tx.sumberDana.trim() || UNSET_SUMBER_LABEL;
        const curSumber = sumberMasukMap.get(sumberKey) ?? { amount: 0, count: 0 };
        curSumber.amount += tx.nominal;
        curSumber.count += 1;
        sumberMasukMap.set(sumberKey, curSumber);

        const katKey = tx.kategori.trim() || 'Belum Dikategorikan';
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

        const katKey = tx.kategori.trim() || 'Belum Dikategorikan';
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

    return {
      kebutuhan,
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
      countBelumDitandai,
      totalTxCount: filteredTx.length,
      rekapSumberMasuk: toBreakdown(sumberMasukMap, totalDanaMasuk, false),
      rekapKategoriMasuk: toBreakdown(kategoriMasukMap, totalDanaMasuk, true),
      rekapKategoriKeluar: toBreakdown(kategoriKeluarMap, totalDanaKeluar, true),
    };
  }, [
    selectedPeriode,
    transaksiList,
    kebutuhanList,
    categoryColorMap,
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
        <div className="glass-panel rounded-3xl h-28 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-panel rounded-2xl h-32 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-panel rounded-3xl h-72 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const barWidth = Math.min(100, Math.max(0, metrics.pemenuhanPercent));

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Banner Ringkasan Utama + Pilih Periode */}
      <section className="glass-emerald-hero glossy-sheen rounded-3xl p-5 sm:p-7 text-white">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-emerald-100/95 mb-2">
              <span>{config.namaLembaga}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">BSI {config.noRekeningBsi}</span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedPeriode === currentPeriode
                  ? `${formatPeriodeLabel(selectedPeriode)} (Bulan Ini)`
                  : formatPeriodeLabel(selectedPeriode)}
              </span>
            </div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white text-balance leading-tight">
              Ringkasan Kafalah Dai &amp; Arus Kas Rekening
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 mt-2 leading-relaxed">
              Default menampilkan bulan berjalan. Gunakan panel filter di bawah untuk
              melihat bulan lain, keseluruhan periode, sumber dana, maupun kategori tertentu.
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
                aria-label="Filter periode bulanan"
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
                Saldo Terakhir Filter
              </p>
              <p className="text-base font-bold font-mono-tabular text-white mt-0.5 truncate">
                {formatRupiah(metrics.saldoAkhirPeriode)}
              </p>
            </div>
          </div>
        </div>

        {/* Progres Pemenuhan Kafalah */}
        <div className="relative z-10 mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-white/15">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 mb-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-100/90">
                Progres Realisasi Kafalah Keluar terhadap Kebutuhan
              </p>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 mt-1">
                <span className="text-lg sm:text-2xl font-bold font-mono-tabular">
                  {formatRupiah(metrics.realisasiKafalahKeluar)}
                </span>
                <span className="text-xs text-emerald-100/85 font-mono-tabular">
                  dari target {formatRupiah(metrics.totalKebutuhan)}
                </span>
              </div>
            </div>
            <div className="sm:text-right shrink-0">
              <span className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-white">
                {metrics.totalKebutuhan > 0
                  ? `${metrics.pemenuhanPercent.toFixed(1)}%`
                  : '—'}
              </span>
              <p className="text-xs text-emerald-100/85">
                {metrics.totalKebutuhan > 0
                  ? metrics.pemenuhanPercent >= 100
                    ? 'Target kafalah terpenuhi'
                    : `Sisa ${formatRupiah(
                        Math.max(0, metrics.totalKebutuhan - metrics.realisasiKafalahKeluar)
                      )}`
                  : 'Target periode belum diinput'}
              </p>
            </div>
          </div>
          <div className="w-full h-2.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-200 via-white to-sky-200 transition-all duration-300"
              style={{ width: `${barWidth}%` }}
            />
          </div>
        </div>
      </section>

      {/* Panel Filter & Urutkan Rekap Lengkap (Mobile-First) */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Filter className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Filter &amp; Urutkan Data Rekap</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedPeriode !== currentPeriode && (
              <button
                type="button"
                onClick={() => onSelectPeriode(currentPeriode)}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                Bulan Ini
              </button>
            )}
            {selectedPeriode !== '' && (
              <button
                type="button"
                onClick={() => onSelectPeriode('')}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200/80 transition-colors cursor-pointer whitespace-nowrap"
              >
                Tampilkan Semua Bulan
              </button>
            )}
            {(hasExtraFilter || selectedPeriode !== currentPeriode) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {/* Pencarian */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari uraian / FT..."
              className="w-full min-w-0 pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          {/* Filter Tipe */}
          <select
            value={tipeFilter}
            onChange={(e) => setTipeFilter(e.target.value as 'ALL' | 'CR' | 'DB')}
            aria-label="Filter tipe transaksi"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="ALL">Semua Tipe (CR &amp; DB)</option>
            <option value="CR">Hanya Dana Masuk (CR)</option>
            <option value="DB">Hanya Dana Keluar (DB)</option>
          </select>

          {/* Filter Sumber Dana */}
          <select
            value={sumberFilter}
            onChange={(e) => setSumberFilter(e.target.value)}
            aria-label="Filter sumber dana"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Sumber Dana</option>
            <option value="__UNSET__">{UNSET_SUMBER_LABEL}</option>
            {allSumberOptions.map((nama) => (
              <option key={nama} value={nama}>
                {nama}
              </option>
            ))}
          </select>

          {/* Filter Jenis Kategori */}
          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            aria-label="Filter jenis kategori"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Jenis Kategori</option>
            <option value="__UNSET__">Belum Dikategorikan</option>
            {masterKategori.map((k) => (
              <option key={k.idKategori} value={k.namaKategori}>
                {k.namaKategori} ({k.berlakuUntuk})
              </option>
            ))}
          </select>

          {/* Urutkan (Sort) Rekap */}
          <div className="relative">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as BreakdownSortKey)}
              aria-label="Urutkan data rekap"
              className="w-full min-w-0 pl-8 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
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

      {/* Baris 4 Kartu KPI Utama */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Kebutuhan Kafalah</p>
            <Users className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl xl:text-2xl font-bold text-slate-900 font-mono-tabular break-words">
            {formatRupiah(metrics.totalKebutuhan)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums leading-relaxed">
            {metrics.totalPenerima > 0 ? (
              <>
                <span className="font-semibold text-slate-700">
                  {formatNumberId(metrics.totalPenerima)} Penerima
                </span>
                {metrics.kebutuhan && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>
                      {metrics.kebutuhan.jumlahDai} Dai, {metrics.kebutuhan.jumlahDaiyah} Daiyah
                    </span>
                  </>
                )}
              </>
            ) : (
              'Belum ada data kebutuhan pada periode ini'
            )}
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Total Dana Masuk (CR)</p>
            <ArrowDownLeft className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl xl:text-2xl font-bold text-emerald-800 font-mono-tabular break-words">
            {formatRupiah(metrics.totalDanaMasuk)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums leading-relaxed">
            <span className="font-semibold text-slate-700">
              {formatNumberId(metrics.countCr)} transaksi kredit
            </span>
            <span aria-hidden="true"> · </span>
            <span>{metrics.rekapSumberMasuk.length} sumber</span>
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Total Dana Keluar (DB)</p>
            <ArrowUpRight className="w-4 h-4 text-sky-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl xl:text-2xl font-bold text-slate-900 font-mono-tabular break-words">
            {formatRupiah(metrics.totalDanaKeluar)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums leading-relaxed">
            <span className="font-semibold text-slate-700">
              {formatNumberId(metrics.countDb)} transaksi debit
            </span>
            <span aria-hidden="true"> · </span>
            <span>Kafalah {formatRupiah(metrics.realisasiKafalahKeluar)}</span>
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-semibold text-slate-500">Surplus / Defisit Kas</p>
            <Scale
              className={`w-4 h-4 shrink-0 ${
                metrics.surplusDefisit >= 0 ? 'text-teal-700' : 'text-rose-700'
              }`}
            />
          </div>
          <p
            className={`text-lg sm:text-xl xl:text-2xl font-bold font-mono-tabular break-words ${
              metrics.surplusDefisit >= 0 ? 'text-teal-800' : 'text-rose-700'
            }`}
          >
            {metrics.surplusDefisit >= 0 ? '+' : ''}
            {formatRupiah(metrics.surplusDefisit)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums leading-relaxed">
            <span className="font-semibold text-slate-700">
              {metrics.surplusDefisit >= 0 ? 'Surplus periode' : 'Defisit periode'}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{formatNumberId(metrics.totalTxCount)} total mutasi</span>
          </p>
        </article>
      </section>

      {/* Rekap 3 Kolom: Sumber Dana Masuk, Kategori Masuk, Kategori Keluar */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Panel 1: Rekap Dana Masuk per Sumber Dana */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Sumber Dana
              </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Termasuk dana masuk yang belum diisi sumbernya (klik untuk filter)
                </p>
              </div>
              <Landmark className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            </div>

            {metrics.rekapSumberMasuk.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
                Belum ada mutasi dana masuk sesuai filter ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/60 mt-1 flex-1">
                {metrics.rekapSumberMasuk.map((row) => {
                  const isSelected =
                    sumberFilter ===
                    (row.label === UNSET_SUMBER_LABEL ? '__UNSET__' : row.label);
                  return (
                    <button
                      key={row.label}
                      type="button"
                      onClick={() => {
                        const target =
                          row.label === UNSET_SUMBER_LABEL ? '__UNSET__' : row.label;
                        setSumberFilter((prev) => (prev === target ? '' : target));
                      }}
                    className={`w-full text-left py-3.5 px-1.5 -mx-1.5 rounded-xl transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50/80' : 'hover:bg-slate-50/70'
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
                        className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500"
                        style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500">Total Penerimaan</span>
            <span className="font-bold text-slate-900 font-mono-tabular">
              {formatRupiah(metrics.totalDanaMasuk)}
            </span>
          </div>
        </div>

        {/* Panel 2: Rekap Dana Masuk per Kategori */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik kategori untuk memfilter langsung
              </p>
            </div>
            <Layers className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
          </div>

          {metrics.rekapKategoriMasuk.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada transaksi masuk sesuai filter ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {metrics.rekapKategoriMasuk.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'teal');
                const target =
                  row.label === 'Belum Dikategorikan' ? '__UNSET__' : row.label;
                const isSelected = kategoriFilter === target;
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() =>
                      setKategoriFilter((prev) => (prev === target ? '' : target))
                    }
                    className={`w-full text-left py-3.5 px-1.5 -mx-1.5 rounded-xl transition-colors cursor-pointer ${
                      isSelected ? 'bg-teal-50/80' : 'hover:bg-slate-50/70'
                    }`}
                  >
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
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500">Total Kategori Masuk</span>
            <span className="font-bold text-slate-900 font-mono-tabular">
              {formatRupiah(metrics.totalDanaMasuk)}
            </span>
          </div>
        </div>

        {/* Panel 3: Rekap Dana Keluar per Kategori */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Keluar per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik kategori untuk memfilter langsung
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-sky-700 shrink-0 mt-1" />
          </div>

          {metrics.rekapKategoriKeluar.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada transaksi keluar sesuai filter ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {metrics.rekapKategoriKeluar.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'sky');
                const target =
                  row.label === 'Belum Dikategorikan' ? '__UNSET__' : row.label;
                const isSelected = kategoriFilter === target;
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() =>
                      setKategoriFilter((prev) => (prev === target ? '' : target))
                    }
                    className={`w-full text-left py-3.5 px-1.5 -mx-1.5 rounded-xl transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-50/80' : 'hover:bg-slate-50/70'
                    }`}
                  >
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
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500">Total Pengeluaran</span>
            <span className="font-bold text-slate-900 font-mono-tabular">
              {formatRupiah(metrics.totalDanaKeluar)}
            </span>
          </div>
        </div>
      </section>

      {/* Catatan Ringkas Periode */}
      {metrics.kebutuhan?.catatan && (
        <section className="glass-panel rounded-2xl px-5 py-4 text-xs text-slate-600">
          <strong className="font-semibold text-slate-800">Catatan Periode:</strong>{' '}
          {metrics.kebutuhan.catatan}
        </section>
      )}
    </div>
  );
};
