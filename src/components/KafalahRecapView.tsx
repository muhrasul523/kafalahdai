import React, { useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Info,
  Scale,
  Table2,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import type { KebutuhanKafalah, MutasiTransaksi } from '../types/kafalah';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatPeriodeShort,
  formatRupiah,
  getNextPeriode,
  getPrevPeriode,
  isKafalahOutflowCategory,
  isTransactionIgnored,
  isTransactionVerified,
  normalizeKebutuhanItem,
} from '../utils/formatters';

interface KafalahRecapViewProps {
  isAdmin: boolean;
  kebutuhanList: KebutuhanKafalah[];
  /** Di halaman publik hanya menerima transaksi terverifikasi; di admin menerima semua transaksi */
  transaksiList: MutasiTransaksi[];
}

interface PairedRecapRow {
  kafalahPeriode: string; // Bulan N (misal 2026-10)
  mutasiPeriode: string; // Bulan N+1 (misal 2026-11)
  kebutuhan: KebutuhanKafalah | null;
  totalKebutuhan: number;
  totalPenerima: number;
  danaMasuk: number;
  countCr: number;
  danaKeluar: number;
  countDb: number;
  keluarKafalah: number;
  selisihMasukVsKebutuhan: number;
  saldoMutasiBulan: number;
  persenKecukupanMasuk: number;
  persenRealisasiKeluar: number;
}

function formatAxisRupiah(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.0', '')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(0)} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toFixed(0)} Rb`;
  }
  return `${sign}Rp ${abs}`;
}

export const KafalahRecapView: React.FC<KafalahRecapViewProps> = ({
  isAdmin,
  kebutuhanList,
  transaksiList,
}) => {
  const keyPrefix = isAdmin ? 'admin-kafalah-recap' : 'public-kafalah-recap';
  const [activeSubTab, setActiveSubTab] = useTabPersistentState<'tabel' | 'grafik'>(
    `${keyPrefix}:subTab`,
    'tabel'
  );
  const [sortOrder, setSortOrder] = useTabPersistentState<'desc' | 'asc'>(
    `${keyPrefix}:sortOrder`,
    'desc'
  );
  const [yearFilter, setYearFilter] = useTabPersistentState<string>(
    `${keyPrefix}:yearFilter`,
    ''
  );
  const [includeUnverifiedAdmin, setIncludeUnverifiedAdmin] = useTabPersistentState<boolean>(
    `${keyPrefix}:includeUnverified`,
    false
  );
  const [expandedPeriode, setExpandedPeriode] = useTabPersistentState<string | null>(
    `${keyPrefix}:expandedPeriode`,
    null
  );

  // Di Publik selalu hanya transaksi terverifikasi; di Admin default terverifikasi (bisa toggle lihat antrean, transaksi Diabaikan tetap dikecualikan)
  const effectiveTransaksi = useMemo(() => {
    if (!isAdmin) return transaksiList;
    if (includeUnverifiedAdmin) {
      return transaksiList.filter((tx) => !isTransactionIgnored(tx));
    }
    return transaksiList.filter((tx) => isTransactionVerified(tx));
  }, [isAdmin, includeUnverifiedAdmin, transaksiList]);

  const { rows, chartData, availableYears, totals } = useMemo(() => {
    const kebutuhanByPeriode = new Map<string, KebutuhanKafalah>();
    const allKafalahPeriodes = new Set<string>();

    for (const rawK of kebutuhanList) {
      const k = normalizeKebutuhanItem(rawK);
      if (k.periode) {
        kebutuhanByPeriode.set(k.periode, k);
        allKafalahPeriodes.add(k.periode);
      }
    }

    const mutasiByPeriode = new Map<
      string,
      {
        danaMasuk: number;
        countCr: number;
        danaKeluar: number;
        countDb: number;
        keluarKafalah: number;
      }
    >();

    for (const tx of effectiveTransaksi) {
      if (!tx.periode) continue;
      const cur = mutasiByPeriode.get(tx.periode) ?? {
        danaMasuk: 0,
        countCr: 0,
        danaKeluar: 0,
        countDb: 0,
        keluarKafalah: 0,
      };
      if (tx.tipe === 'CR') {
        cur.danaMasuk += tx.nominal;
        cur.countCr += 1;
      } else {
        cur.danaKeluar += tx.nominal;
        cur.countDb += 1;
        if (isKafalahOutflowCategory(tx.kategori)) {
          cur.keluarKafalah += tx.nominal;
        }
      }
      mutasiByPeriode.set(tx.periode, cur);

      const pairedKafalahPeriode = getPrevPeriode(tx.periode);
      if (/^\d{4}-\d{2}$/.test(pairedKafalahPeriode)) {
        allKafalahPeriodes.add(pairedKafalahPeriode);
      }
    }

    const yearsSet = new Set<string>();
    const allRows: PairedRecapRow[] = [];

    for (const kafalahPeriode of allKafalahPeriodes) {
      const year = kafalahPeriode.slice(0, 4);
      if (/^\d{4}$/.test(year)) yearsSet.add(year);

      const mutasiPeriode = getNextPeriode(kafalahPeriode);
      const kebutuhan = kebutuhanByPeriode.get(kafalahPeriode) ?? null;
      const mutasi = mutasiByPeriode.get(mutasiPeriode) ?? {
        danaMasuk: 0,
        countCr: 0,
        danaKeluar: 0,
        countDb: 0,
        keluarKafalah: 0,
      };

      const totalKebutuhan = kebutuhan?.totalKebutuhan ?? 0;
      const totalPenerima = kebutuhan?.totalPenerima ?? 0;
      const selisihMasukVsKebutuhan = mutasi.danaMasuk - totalKebutuhan;
      const saldoMutasiBulan = mutasi.danaMasuk - mutasi.danaKeluar;
      const persenKecukupanMasuk =
        totalKebutuhan > 0 ? (mutasi.danaMasuk / totalKebutuhan) * 100 : 0;
      const persenRealisasiKeluar =
        totalKebutuhan > 0 ? (mutasi.danaKeluar / totalKebutuhan) * 100 : 0;

      allRows.push({
        kafalahPeriode,
        mutasiPeriode,
        kebutuhan,
        totalKebutuhan,
        totalPenerima,
        danaMasuk: mutasi.danaMasuk,
        countCr: mutasi.countCr,
        danaKeluar: mutasi.danaKeluar,
        countDb: mutasi.countDb,
        keluarKafalah: mutasi.keluarKafalah,
        selisihMasukVsKebutuhan,
        saldoMutasiBulan,
        persenKecukupanMasuk,
        persenRealisasiKeluar,
      });
    }

    const yearFiltered = allRows.filter((r) =>
      !yearFilter ? true : r.kafalahPeriode.startsWith(yearFilter)
    );

    const sortedTableRows = [...yearFiltered].sort((a, b) =>
      sortOrder === 'desc'
        ? b.kafalahPeriode.localeCompare(a.kafalahPeriode)
        : a.kafalahPeriode.localeCompare(b.kafalahPeriode)
    );

    // Data grafik selalu berurutan kronologis (bulan terlama ke terbaru dari kiri ke kanan)
    const chronologicalChart = [...yearFiltered]
      .sort((a, b) => a.kafalahPeriode.localeCompare(b.kafalahPeriode))
      .map((r) => ({
        label: formatPeriodeShort(r.kafalahPeriode),
        pasanganLabel: `${formatPeriodeShort(r.kafalahPeriode)} → ${formatPeriodeShort(r.mutasiPeriode)}`,
        kebutuhan: r.totalKebutuhan,
        danaMasuk: r.danaMasuk,
        danaKeluar: r.danaKeluar,
        selisihKecukupan: r.selisihMasukVsKebutuhan,
        saldoBersih: r.saldoMutasiBulan,
        jmlDai: r.kebutuhan?.jumlahDai ?? 0,
        jmlDaiyah: r.kebutuhan?.jumlahDaiyah ?? 0,
        jmlTimLajnah: r.kebutuhan?.jumlahTimLajnah ?? 0,
        jmlSupport: r.kebutuhan?.jumlahSupportLainnya ?? 0,
        nomDai: r.kebutuhan?.nominalDai ?? 0,
        nomDaiyah: r.kebutuhan?.nominalDaiyah ?? 0,
        nomTimLajnah: r.kebutuhan?.nominalTimLajnah ?? 0,
        nomSupport: r.kebutuhan?.nominalSupportLainnya ?? 0,
      }));

    const accTotals = sortedTableRows.reduce(
      (acc, r) => {
        acc.kebutuhan += r.totalKebutuhan;
        acc.danaMasuk += r.danaMasuk;
        acc.danaKeluar += r.danaKeluar;
        acc.selisih += r.selisihMasukVsKebutuhan;
        return acc;
      },
      { kebutuhan: 0, danaMasuk: 0, danaKeluar: 0, selisih: 0 }
    );

    return {
      rows: sortedTableRows,
      chartData: chronologicalChart,
      availableYears: Array.from(yearsSet).sort((a, b) => b.localeCompare(a)),
      totals: accTotals,
    };
  }, [kebutuhanList, effectiveTransaksi, yearFilter, sortOrder]);

  return (
    <div className="space-y-5">
      {/* Header Rekap & Pembaruan Semua Bulan */}
      <section className="glass-emerald-hero glossy-sheen rounded-3xl p-5 sm:p-6 text-white">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100/95 mb-1.5">
              <CalendarRange className="w-3.5 h-3.5 shrink-0" />
              <span>Rekap &amp; Pembaruan Lintas Semua Bulan (Sanding N ↔ N+1)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight">
              Sandingan Kebutuhan Kafalah vs Dana Masuk &amp; Keluar
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 mt-1.5 leading-relaxed">
              Setiap <strong>Kebutuhan Kafalah Bulan N</strong> langsung disandingkan
              dengan realisasi <strong>Dana Masuk &amp; Dana Keluar Bulan N+1</strong>{' '}
              (contoh: Kafalah Oktober disandingkan dengan mutasi November; Kafalah Desember
              dengan mutasi Januari).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter tahun rekap kafalah"
              className="px-3.5 py-2 rounded-xl bg-white/15 border border-white/25 text-xs sm:text-sm font-semibold text-white focus:outline-none cursor-pointer"
            >
              <option value="" className="text-slate-900">
                Semua Tahun ({rows.length} bln)
              </option>
              {availableYears.map((y) => (
                <option key={y} value={y} className="text-slate-900">
                  Tahun {y}
                </option>
              ))}
            </select>

            {activeSubTab === 'tabel' && (
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 border border-white/25 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {sortOrder === 'desc' ? 'Terbaru' : 'Terlama'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Ringkasan Akumulasi Semua Bulan */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="glass-panel rounded-2xl p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-semibold text-slate-500">
              Total Kebutuhan ({rows.length} Bulan)
            </p>
            <Users className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 font-mono-tabular break-words">
            {formatRupiah(totals.kebutuhan)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">
            Akumulasi target kafalah (Bulan N)
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-semibold text-slate-500">
              Total Dana Masuk (Bulan N+1)
            </p>
            <ArrowDownLeft className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl font-bold text-emerald-800 font-mono-tabular break-words">
            {formatRupiah(totals.danaMasuk)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {totals.kebutuhan > 0
              ? `${((totals.danaMasuk / totals.kebutuhan) * 100).toFixed(1)}% terhadap total kebutuhan`
              : 'Seluruh dana masuk pada bulan pasangan'}
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-semibold text-slate-500">
              Total Dana Keluar (Bulan N+1)
            </p>
            <ArrowUpRight className="w-4 h-4 text-sky-700 shrink-0" />
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 font-mono-tabular break-words">
            {formatRupiah(totals.danaKeluar)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">
            Seluruh dana keluar pada bulan pasangan
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-semibold text-slate-500">
              Selisih Masuk vs Kebutuhan
            </p>
            <Scale
              className={`w-4 h-4 shrink-0 ${
                totals.selisih >= 0 ? 'text-teal-700' : 'text-rose-700'
              }`}
            />
          </div>
          <p
            className={`text-lg sm:text-xl font-bold font-mono-tabular break-words ${
              totals.selisih >= 0 ? 'text-teal-800' : 'text-rose-700'
            }`}
          >
            {totals.selisih >= 0 ? '+' : ''}
            {formatRupiah(totals.selisih)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {totals.selisih >= 0
              ? 'Akumulasi dana masuk mencukupi target'
              : 'Akumulasi dana masuk masih kurang dari target'}
          </p>
        </article>
      </section>

      {/* Sub-Tab Navigasi: Tabel Rekap vs Grafik & Tren + Opsi Admin */}
      <section className="glass-panel rounded-2xl p-3 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/80 self-start">
          <button
            type="button"
            onClick={() => setActiveSubTab('tabel')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeSubTab === 'tabel'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            Tabel Rekap Bulanan
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('grafik')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeSubTab === 'grafik'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Grafik &amp; Tren
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          {activeSubTab === 'tabel' && (
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              Klik baris bulan untuk melihat rincian Dai, Daiyah, Tim Lajnah &amp; Support.
            </span>
          )}
          {isAdmin && (
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={includeUnverifiedAdmin}
                onChange={(e) => setIncludeUnverifiedAdmin(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Sertakan transaksi belum diverifikasi (Khusus Admin)
            </label>
          )}
        </div>
      </section>

      {/* SUB-TAB 1: TABEL REKAP BULANAN */}
      {activeSubTab === 'tabel' && (
        <section className="glass-panel rounded-3xl overflow-hidden">
          {rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada data kebutuhan kafalah maupun mutasi untuk disandingkan.
            </div>
          ) : (
            <>
              {/* Tabel Desktop */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                      <th className="py-3.5 px-5">Kafalah (Bulan N) ↔ Mutasi (N+1)</th>
                      <th className="py-3.5 px-4 text-right">Kebutuhan Kafalah (N)</th>
                      <th className="py-3.5 px-4 text-right">Dana Masuk (N+1)</th>
                      <th className="py-3.5 px-4 text-right">Dana Keluar (N+1)</th>
                      <th className="py-3.5 px-4 text-right">Selisih (Masuk − Kebutuhan)</th>
                      <th className="py-3.5 px-5 text-right">Status &amp; Progres</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 text-sm">
                    {rows.map((row) => {
                      const isExpanded = expandedPeriode === row.kafalahPeriode;
                      const pct = Math.min(100, Math.max(0, row.persenKecukupanMasuk));
                      const statusLabel =
                        row.totalKebutuhan === 0
                          ? 'Kebutuhan belum diisi'
                          : row.danaMasuk === 0 && row.danaKeluar === 0
                            ? 'Menunggu mutasi ' + formatPeriodeShort(row.mutasiPeriode)
                            : row.selisihMasukVsKebutuhan >= 0
                              ? 'Dana Terpenuhi'
                              : 'Kurang Dana';

                      return (
                        <React.Fragment key={row.kafalahPeriode}>
                          <tr
                            onClick={() =>
                              setExpandedPeriode((prev) =>
                                prev === row.kafalahPeriode ? null : row.kafalahPeriode
                              )
                            }
                            className="hover:bg-emerald-50/35 transition-colors cursor-pointer"
                          >
                            <td className="py-4 px-5">
                              <div className="flex items-center gap-2">
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-emerald-700 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                )}
                                <div>
                                  <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                    <span>Kafalah {formatPeriodeLabel(row.kafalahPeriode)}</span>
                                  </div>
                                  <div className="text-xs text-emerald-800 font-medium inline-flex items-center gap-1 mt-0.5">
                                    <ArrowRight className="w-3 h-3 shrink-0" />
                                    <span>
                                      Mutasi {formatPeriodeLabel(row.mutasiPeriode)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              <div className="font-mono-tabular font-bold text-slate-900">
                                {row.totalKebutuhan > 0
                                  ? formatRupiah(row.totalKebutuhan)
                                  : '—'}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                {row.totalPenerima > 0
                                  ? `${formatNumberId(row.totalPenerima)} penerima`
                                  : 'Belum diinput'}
                              </div>
                            </td>

                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              <div className="font-mono-tabular font-bold text-emerald-800">
                                {formatRupiah(row.danaMasuk)}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                {formatNumberId(row.countCr)} transaksi masuk ·{' '}
                                {formatPeriodeShort(row.mutasiPeriode)}
                              </div>
                            </td>

                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              <div className="font-mono-tabular font-bold text-slate-900">
                                {formatRupiah(row.danaKeluar)}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                {formatNumberId(row.countDb)} transaksi keluar ·{' '}
                                {formatPeriodeShort(row.mutasiPeriode)}
                              </div>
                            </td>

                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              <div
                                className={`font-mono-tabular font-bold ${
                                  row.totalKebutuhan === 0
                                    ? 'text-slate-500'
                                    : row.selisihMasukVsKebutuhan >= 0
                                      ? 'text-teal-800'
                                      : 'text-rose-700'
                                }`}
                              >
                                {row.totalKebutuhan > 0
                                  ? `${row.selisihMasukVsKebutuhan >= 0 ? '+' : ''}${formatRupiah(
                                      row.selisihMasukVsKebutuhan
                                    )}`
                                  : '—'}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                                Selisih Bersih:{' '}
                                {row.saldoMutasiBulan >= 0 ? '+' : ''}
                                {formatRupiah(row.saldoMutasiBulan)}
                              </div>
                            </td>

                            <td className="py-4 px-5 text-right whitespace-nowrap min-w-[175px]">
                              <div className="flex items-center justify-end gap-2 text-xs font-bold">
                                <span
                                  className={
                                    row.totalKebutuhan === 0
                                      ? 'text-slate-500'
                                      : row.selisihMasukVsKebutuhan >= 0
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                  }
                                >
                                  {statusLabel}
                                </span>
                                {row.totalKebutuhan > 0 && (
                                  <span className="font-mono-tabular text-slate-700">
                                    {row.persenKecukupanMasuk.toFixed(1)}%
                                  </span>
                                )}
                              </div>
                              {row.totalKebutuhan > 0 && (
                                <div className="w-full h-1.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      row.selisihMasukVsKebutuhan >= 0
                                        ? 'bg-emerald-600'
                                        : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              )}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/75">
                              <td colSpan={6} className="px-6 py-4">
                                {row.kebutuhan ? (
                                  <div className="space-y-3">
                                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                      {[
                                        {
                                          label: 'Dai',
                                          count: row.kebutuhan.jumlahDai,
                                          nominal: row.kebutuhan.nominalDai,
                                        },
                                        {
                                          label: 'Daiyah',
                                          count: row.kebutuhan.jumlahDaiyah,
                                          nominal: row.kebutuhan.nominalDaiyah,
                                        },
                                        {
                                          label: 'Tim Lajnah',
                                          count: row.kebutuhan.jumlahTimLajnah,
                                          nominal: row.kebutuhan.nominalTimLajnah,
                                        },
                                        {
                                          label: 'Support Lainnya',
                                          count: row.kebutuhan.jumlahSupportLainnya,
                                          nominal: row.kebutuhan.nominalSupportLainnya,
                                        },
                                      ].map((cat) => (
                                        <div
                                          key={cat.label}
                                          className="rounded-xl bg-white border border-slate-200/80 p-3"
                                        >
                                          <p className="font-semibold text-slate-500">
                                            {cat.label}
                                          </p>
                                          <p className="text-sm font-bold font-mono-tabular text-slate-900 mt-1">
                                            {formatRupiah(cat.nominal)}
                                          </p>
                                          <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                            {formatNumberId(cat.count)} penerima
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                    {row.kebutuhan.catatan && (
                                      <p className="text-xs text-slate-600">
                                        <strong className="text-slate-800">Catatan:</strong>{' '}
                                        {row.kebutuhan.catatan}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-500">
                                    Rincian kebutuhan kafalah untuk{' '}
                                    <strong>{formatPeriodeLabel(row.kafalahPeriode)}</strong>{' '}
                                    belum diinput oleh Admin.
                                  </p>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Kartu Mobile & Tablet */}
              <div className="lg:hidden divide-y divide-slate-200/70">
                {rows.map((row) => {
                  const isExpanded = expandedPeriode === row.kafalahPeriode;
                  const pct = Math.min(100, Math.max(0, row.persenKecukupanMasuk));
                  return (
                    <div key={row.kafalahPeriode} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900">
                            Kafalah {formatPeriodeLabel(row.kafalahPeriode)}
                          </h3>
                          <p className="text-xs text-emerald-800 font-medium inline-flex items-center gap-1 mt-0.5">
                            <ArrowRight className="w-3 h-3 shrink-0" />
                            <span>Mutasi {formatPeriodeLabel(row.mutasiPeriode)}</span>
                          </p>
                        </div>
                        <span
                          className={`text-xs font-extrabold font-mono-tabular whitespace-nowrap ${
                            row.totalKebutuhan === 0
                              ? 'text-slate-500'
                              : row.selisihMasukVsKebutuhan >= 0
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {row.totalKebutuhan > 0
                            ? `${row.persenKecukupanMasuk.toFixed(1)}%`
                            : 'Belum diisi'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-2.5">
                          <p className="text-slate-500">
                            Kebutuhan ({formatPeriodeShort(row.kafalahPeriode)})
                          </p>
                          <p className="font-bold font-mono-tabular text-slate-900 mt-0.5">
                            {row.totalKebutuhan > 0 ? formatRupiah(row.totalKebutuhan) : '—'}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            {formatNumberId(row.totalPenerima)} penerima
                          </p>
                        </div>

                        <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/60 p-2.5">
                          <p className="text-slate-500">
                            Masuk ({formatPeriodeShort(row.mutasiPeriode)})
                          </p>
                          <p className="font-bold font-mono-tabular text-emerald-800 mt-0.5">
                            {formatRupiah(row.danaMasuk)}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            {formatNumberId(row.countCr)} transaksi masuk
                          </p>
                        </div>

                        <div className="rounded-xl bg-sky-50/60 border border-sky-200/60 p-2.5">
                          <p className="text-slate-500">
                            Keluar ({formatPeriodeShort(row.mutasiPeriode)})
                          </p>
                          <p className="font-bold font-mono-tabular text-slate-900 mt-0.5">
                            {formatRupiah(row.danaKeluar)}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            {formatNumberId(row.countDb)} transaksi keluar
                          </p>
                        </div>

                        <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                          <p className="text-slate-500">Selisih Masuk−Kebutuhan</p>
                          <p
                            className={`font-bold font-mono-tabular mt-0.5 ${
                              row.totalKebutuhan === 0
                                ? 'text-slate-500'
                                : row.selisihMasukVsKebutuhan >= 0
                                  ? 'text-teal-800'
                                  : 'text-rose-700'
                            }`}
                          >
                            {row.totalKebutuhan > 0
                              ? `${row.selisihMasukVsKebutuhan >= 0 ? '+' : ''}${formatRupiah(
                                  row.selisihMasukVsKebutuhan
                                )}`
                              : '—'}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                            Selisih Bersih: {row.saldoMutasiBulan >= 0 ? '+' : ''}
                            {formatRupiah(row.saldoMutasiBulan)}
                          </p>
                        </div>
                      </div>

                      {row.totalKebutuhan > 0 && (
                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              row.selisihMasukVsKebutuhan >= 0 ? 'bg-emerald-600' : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}

                      {row.kebutuhan && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPeriode((prev) =>
                              prev === row.kafalahPeriode ? null : row.kafalahPeriode
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              Sembunyikan rincian kategori
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              Lihat rincian Dai, Daiyah, Tim Lajnah &amp; Support
                            </>
                          )}
                        </button>
                      )}

                      {isExpanded && row.kebutuhan && (
                        <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                          {[
                            { label: 'Dai', c: row.kebutuhan.jumlahDai, n: row.kebutuhan.nominalDai },
                            {
                              label: 'Daiyah',
                              c: row.kebutuhan.jumlahDaiyah,
                              n: row.kebutuhan.nominalDaiyah,
                            },
                            {
                              label: 'Tim Lajnah',
                              c: row.kebutuhan.jumlahTimLajnah,
                              n: row.kebutuhan.nominalTimLajnah,
                            },
                            {
                              label: 'Support Lainnya',
                              c: row.kebutuhan.jumlahSupportLainnya,
                              n: row.kebutuhan.nominalSupportLainnya,
                            },
                          ].map((cat) => (
                            <div
                              key={cat.label}
                              className="rounded-lg bg-slate-50 border border-slate-200/70 p-2"
                            >
                              <p className="text-[11px] font-semibold text-slate-500">
                                {cat.label}
                              </p>
                              <p className="font-bold font-mono-tabular text-slate-900">
                                {formatRupiah(cat.n)}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {formatNumberId(cat.c)} orang
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* SUB-TAB 2: GRAFIK & TREN */}
      {activeSubTab === 'grafik' && (
        <div className="space-y-5">
          {chartData.length === 0 ? (
            <section className="glass-panel rounded-3xl p-10 text-center text-sm text-slate-500">
              Belum ada data untuk ditampilkan dalam bentuk grafik.
            </section>
          ) : (
            <>
              {/* Grafik 1: Perbandingan Kebutuhan Kafalah (N) vs Dana Masuk & Keluar (N+1) */}
              <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-emerald-700 shrink-0" />
                      Perbandingan Kebutuhan Kafalah (N) vs Dana Masuk &amp; Keluar (N+1)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Menampilkan kesesuaian antara target kebutuhan bulan N dengan aliran dana
                      realisasi di bulan N+1.
                    </p>
                  </div>
                </div>

                <div className="h-[300px] sm:h-[340px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                      />
                      <YAxis
                        tickFormatter={formatAxisRupiah}
                        width={72}
                        tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                      />
                      <Tooltip
                        formatter={(value: unknown, name: unknown) => [
                          formatRupiah(Number(value) || 0),
                          String(name),
                        ]}
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.pasanganLabel || ''
                        }
                        contentStyle={{
                          borderRadius: 12,
                          borderColor: '#cbd5e1',
                          fontSize: 12,
                          fontFamily: 'Montserrat',
                        }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: 12, fontFamily: 'Montserrat', paddingTop: 8 }}
                      />
                      <Bar
                        dataKey="kebutuhan"
                        name="Kebutuhan Kafalah (N)"
                        fill="#0f766e"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="danaMasuk"
                        name="Dana Masuk (N+1)"
                        fill="#10b981"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="danaKeluar"
                        name="Dana Keluar (N+1)"
                        fill="#1e3a8a"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Grafik 2: Tren Selisih Kecukupan Dana & Saldo Bersih Bulanan */}
              <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-slate-200/70">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-teal-700 shrink-0" />
                    Tren Selisih Kecukupan Dana &amp; Saldo Bersih Mutasi
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Nilai di atas garis nol menandakan surplus dana; nilai di bawah nol menandakan
                    kekurangan dana terhadap target kebutuhan.
                  </p>
                </div>

                <div className="h-[280px] sm:h-[310px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chartData}
                      margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
                    >
                      <defs>
                        <linearGradient id="gradSelisih" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0d9488" stopOpacity={0.32} />
                          <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="gradSaldo" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0284c7" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                      />
                      <YAxis
                        tickFormatter={formatAxisRupiah}
                        width={72}
                        tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                      />
                      <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" />
                      <Tooltip
                        formatter={(value: unknown, name: unknown) => [
                          formatRupiah(Number(value) || 0),
                          String(name),
                        ]}
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.pasanganLabel || ''
                        }
                        contentStyle={{
                          borderRadius: 12,
                          borderColor: '#cbd5e1',
                          fontSize: 12,
                          fontFamily: 'Montserrat',
                        }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: 12, fontFamily: 'Montserrat', paddingTop: 8 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="selisihKecukupan"
                        name="Selisih Masuk − Kebutuhan"
                        stroke="#0d9488"
                        strokeWidth={2.5}
                        fill="url(#gradSelisih)"
                      />
                      <Area
                        type="monotone"
                        dataKey="saldoBersih"
                        name="Selisih Bersih Mutasi (Masuk − Keluar)"
                        stroke="#0284c7"
                        strokeWidth={2}
                        fill="url(#gradSaldo)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Grafik 3 & 4: Komposisi Nominal & Jumlah Penerima per 4 Kategori */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200/70">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Komposisi Nominal Kebutuhan per Kategori
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Perbandingan porsi anggaran Dai, Daiyah, Tim Lajnah, dan Support Lainnya.
                    </p>
                  </div>

                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 8, right: 8, left: 2, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                        />
                        <YAxis
                          tickFormatter={formatAxisRupiah}
                          width={70}
                          tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                        />
                        <Tooltip
                          formatter={(value: unknown, name: unknown) => [
                            formatRupiah(Number(value) || 0),
                            String(name),
                          ]}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: '#cbd5e1',
                            fontSize: 12,
                            fontFamily: 'Montserrat',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'Montserrat' }} />
                        <Bar dataKey="nomDai" stackId="nom" name="Dai" fill="#047857" />
                        <Bar dataKey="nomDaiyah" stackId="nom" name="Daiyah" fill="#0d9488" />
                        <Bar dataKey="nomTimLajnah" stackId="nom" name="Tim Lajnah" fill="#0284c7" />
                        <Bar
                          dataKey="nomSupport"
                          stackId="nom"
                          name="Support Lainnya"
                          fill="#f59e0b"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200/70">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Tren Jumlah Penerima Kafalah per Kategori
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Perkembangan jumlah orang penerima manfaat kafalah setiap bulan.
                    </p>
                  </div>

                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 8, right: 8, left: 2, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          width={42}
                          tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Montserrat' }}
                        />
                        <Tooltip
                          formatter={(value: unknown, name: unknown) => [
                            `${formatNumberId(Number(value) || 0)} penerima`,
                            String(name),
                          ]}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: '#cbd5e1',
                            fontSize: 12,
                            fontFamily: 'Montserrat',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'Montserrat' }} />
                        <Bar dataKey="jmlDai" stackId="jml" name="Dai" fill="#065f46" />
                        <Bar dataKey="jmlDaiyah" stackId="jml" name="Daiyah" fill="#14b8a6" />
                        <Bar dataKey="jmlTimLajnah" stackId="jml" name="Tim Lajnah" fill="#38bdf8" />
                        <Bar
                          dataKey="jmlSupport"
                          stackId="jml"
                          name="Support Lainnya"
                          fill="#fbbf24"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
