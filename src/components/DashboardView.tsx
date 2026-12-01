import React, { useDeferredValue, useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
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
  const [selectedSumberList, setSelectedSumberList] = useTabPersistentState<string[]>(
    'public-dash:sumberList',
    []
  );
  const [selectedKategoriList, setSelectedKategoriList] = useTabPersistentState<string[]>(
    'public-dash:kategoriList',
    []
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

  const filterStabilityKey = `${selectedPeriode}|${tipeFilter}|${selectedSumberList.join(',')}|${selectedKategoriList.join(',')}|${deferredSearch}|${sortBy}`;
  const { outerRef, contentRef } = useSmoothScrollStabilizer(filterStabilityKey, !loading);

  const activeFilterCount =
    (selectedPeriode !== currentPeriode ? 1 : 0) +
    (tipeFilter !== 'ALL' ? 1 : 0) +
    selectedSumberList.length +
    selectedKategoriList.length +
    (searchQuery.trim() !== '' ? 1 : 0) +
    (sortBy !== 'amount-desc' ? 1 : 0);

  const resetAllFilters = () => {
    onSelectPeriode(currentPeriode);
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

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((cat) => map.set(cat.namaKategori, cat.warnaBadge));
    return map;
  }, [masterKategori]);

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
      { value: '__UNSET__', label: 'Belum Dikategorikan' },
      ...buildKategoriCheckboxOptions([...orderedMaster, ...extra], masterKategori),
    ];
  }, [masterKategori, transaksiList]);

  const metrics = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();

    const filteredTx = transaksiList.filter((tx) => {
      if (selectedPeriode && tx.periode !== selectedPeriode) return false;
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
          colorKey: attachCategoryColor ? categoryColorMap.get(label) : undefined,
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
    selectedSumberList,
    selectedKategoriList,
    deferredSearch,
    sortBy,
  ]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl h-44 animate-pulse" />
        <div className="glass-panel rounded-3xl h-20 animate-pulse" />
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
    <div ref={outerRef} className="[overflow-anchor:none]">
      <div ref={contentRef} className="space-y-5 sm:space-y-6">
      {/* Banner Ringkasan Utama + Pilih Periode */}
      <section className="glass-emerald-hero glossy-sheen z-20 rounded-3xl p-5 sm:p-7 text-white">
        <div className="relative z-20 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-emerald-100/95 mb-1.5">
              <span>{config.namaLembaga}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">BSI {config.noRekeningBsi}</span>
              <span aria-hidden="true">·</span>
              <span>{formatPeriodeLabel(selectedPeriode)}</span>
            </div>
            <h1 className="text-xl sm:text-2xl xl:text-3xl font-bold tracking-tight text-white text-balance leading-tight">
              Ringkasan Kafalah Dai &amp; Arus Kas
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

            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl px-3.5 py-2 min-w-0">
              <p className="text-[10px] font-medium text-emerald-100/90 leading-none">
                Saldo Terakhir
              </p>
              <p className="text-sm sm:text-base font-bold font-mono-tabular text-white mt-1 truncate">
                {formatRupiah(metrics.saldoAkhirPeriode)}
              </p>
            </div>
          </div>
        </div>

        {/* Progres Pemenuhan Kafalah */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/15">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-100/90">
                Realisasi Kafalah Keluar terhadap Target Kebutuhan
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
                  : 'Target periode belum diisi'}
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

      {/* Panel Filter Lipat + Radio Langsung + Multi-Centang Sumber & Kategori */}
      <CollapsibleFilterPanel
        storageKey="public-dash"
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Cari uraian, keterangan, nomor referensi, atau nominal..."
        segmentedGroups={[
          {
            id: 'tipe',
            label: 'Jenis Arus Kas',
            value: tipeFilter,
            onChange: (val) => setTipeFilter(val as 'ALL' | 'CR' | 'DB'),
            options: [
              { value: 'ALL', label: 'Semua Transaksi' },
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
            Menampilkan <strong className="text-slate-900">{formatNumberId(metrics.totalTxCount)}</strong>{' '}
            mutasi terverifikasi ({formatNumberId(metrics.countCr)} masuk ·{' '}
            {formatNumberId(metrics.countDb)} keluar)
          </span>
        }
      />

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

      {/* Rekap 3 Kolom: 1) Dana Masuk per Kategori, 2) Dana Masuk per Sumber Dana, 3) Dana Keluar per Kategori */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Panel 1: Rekap Dana Masuk per Kategori (Warna Terang) */}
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

          {metrics.rekapKategoriMasuk.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada transaksi masuk sesuai filter ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {metrics.rekapKategoriMasuk.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'light-mint', 'light');
                const target =
                  row.label === 'Belum Dikategorikan' ? '__UNSET__' : row.label;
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

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500">Total Masuk</span>
            <span className="font-bold text-emerald-800 font-mono-tabular">
              {formatRupiah(metrics.totalDanaMasuk)}
            </span>
          </div>
        </div>

        {/* Panel 2: Rekap Dana Masuk per Sumber Dana */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col min-w-0 min-h-[260px]">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Sumber Dana
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Termasuk transaksi tanpa sumber dana
              </p>
            </div>
            <Landmark className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
          </div>

          {metrics.rekapSumberMasuk.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada mutasi dana masuk sesuai filter ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {metrics.rekapSumberMasuk.map((row) => {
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

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500">Total Penerimaan</span>
            <span className="font-bold text-emerald-800 font-mono-tabular">
              {formatRupiah(metrics.totalDanaMasuk)}
            </span>
          </div>
        </div>

        {/* Panel 3: Rekap Dana Keluar per Kategori (Warna Gelap) */}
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

          {metrics.rekapKategoriKeluar.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada transaksi keluar sesuai filter ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-1 flex-1">
              {metrics.rekapKategoriKeluar.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'dark-emerald', 'dark');
                const target =
                  row.label === 'Belum Dikategorikan' ? '__UNSET__' : row.label;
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

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500">Total Pengeluaran</span>
            <span className="font-bold text-rose-800 font-mono-tabular">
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
    </div>
  );
};
