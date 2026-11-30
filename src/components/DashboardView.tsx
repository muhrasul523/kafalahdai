import React, { useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Landmark,
  Layers,
  Scale,
  Users,
} from 'lucide-react';
import type {
  AppConfigData,
  KebutuhanKafalah,
  MasterKategori,
  MutasiTransaksi,
} from '../types/kafalah';
import { getBadgeColorStyle } from '../config/appConfig';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  isKafalahOutflowCategory,
} from '../utils/formatters';

interface DashboardViewProps {
  config: AppConfigData;
  selectedPeriode: string;
  availablePeriodes: string[];
  onSelectPeriode: (periode: string) => void;
  kebutuhanList: KebutuhanKafalah[];
  transaksiList: MutasiTransaksi[];
  masterKategori: MasterKategori[];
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
  loading,
}) => {
  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((cat) => map.set(cat.namaKategori, cat.warnaBadge));
    return map;
  }, [masterKategori]);

  const metrics = useMemo(() => {
    const periodTx = selectedPeriode
      ? transaksiList.filter((tx) => tx.periode === selectedPeriode)
      : transaksiList;

    const kebutuhan = selectedPeriode
      ? kebutuhanList.find((k) => k.periode === selectedPeriode) ?? null
      : null;

    const totalKebutuhan = selectedPeriode
      ? kebutuhan?.totalKebutuhan ?? 0
      : kebutuhanList.reduce((acc, item) => acc + item.totalKebutuhan, 0);

    const jumlahDai = selectedPeriode
      ? kebutuhan?.jumlahDai ?? 0
      : kebutuhanList[0]?.jumlahDai ?? 0;

    const nominalPerDai = kebutuhan?.nominalPerDai ?? 0;

    let totalDanaMasuk = 0;
    let totalDanaKeluar = 0;
    let realisasiKafalahKeluar = 0;
    let countCr = 0;
    let countDb = 0;
    let countBelumDitandai = 0;

    const sumberMasukMap = new Map<string, { amount: number; count: number }>();
    const kategoriMasukMap = new Map<string, { amount: number; count: number }>();
    const kategoriKeluarMap = new Map<string, { amount: number; count: number }>();

    for (const tx of periodTx) {
      if (tx.statusKlasifikasi !== 'Sudah Ditandai') {
        countBelumDitandai++;
      }

      if (tx.tipe === 'CR') {
        countCr++;
        totalDanaMasuk += tx.nominal;

        const sumberKey = tx.sumberDana.trim() || 'Belum Ditandai Sumber Dana';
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

    // Saldo akhir periode berdasarkan transaksi paling mutakhir pada periode terpilih
    const sortedLatest = [...periodTx].sort((a, b) => {
      const keyA = `${a.tanggal} ${a.jam}`;
      const keyB = `${b.tanggal} ${b.jam}`;
      return keyB.localeCompare(keyA);
    });
    const saldoAkhirPeriode = sortedLatest[0]?.saldo ?? 0;

    const toBreakdown = (
      map: Map<string, { amount: number; count: number }>,
      total: number,
      attachCategoryColor = false
    ): BreakdownRow[] =>
      Array.from(map.entries())
        .map(([label, val]) => ({
          label,
          amount: val.amount,
          count: val.count,
          sharePercent: total > 0 ? (val.amount / total) * 100 : 0,
          colorKey: attachCategoryColor ? categoryColorMap.get(label) || 'slate' : undefined,
        }))
        .sort((a, b) => b.amount - a.amount);

    return {
      kebutuhan,
      totalKebutuhan,
      jumlahDai,
      nominalPerDai,
      totalDanaMasuk,
      totalDanaKeluar,
      realisasiKafalahKeluar,
      surplusDefisit,
      pemenuhanPercent,
      saldoAkhirPeriode,
      countCr,
      countDb,
      countBelumDitandai,
      totalTxCount: periodTx.length,
      rekapSumberMasuk: toBreakdown(sumberMasukMap, totalDanaMasuk, false),
      rekapKategoriMasuk: toBreakdown(kategoriMasukMap, totalDanaMasuk, true),
      rekapKategoriKeluar: toBreakdown(kategoriKeluarMap, totalDanaKeluar, true),
    };
  }, [selectedPeriode, transaksiList, kebutuhanList, categoryColorMap]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="glass-panel rounded-3xl h-44 animate-pulse" />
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
    <div className="space-y-6">
      {/* Banner Ringkasan Utama + Filter Periode */}
      <section className="glass-emerald-hero glossy-sheen rounded-3xl p-6 sm:p-7 text-white">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-emerald-100/95 mb-2">
              <span>{config.namaLembaga}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">BSI {config.noRekeningBsi}</span>
              <span aria-hidden="true">·</span>
              <span>{formatPeriodeLabel(selectedPeriode)}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              Ringkasan Kafalah Dai &amp; Arus Kas Rekening
            </h1>
            <p className="text-sm text-emerald-50/90 mt-2 leading-relaxed">
              Pantauan realisasi penyaluran kafalah, komposisi sumber dana masuk, serta
              keseimbangan mutasi rekening per periode bulanan.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <label className="flex items-center gap-2.5 bg-white/15 backdrop-blur-md border border-white/25 rounded-2xl px-4 py-2.5">
              <Calendar className="w-4 h-4 text-emerald-100 shrink-0" />
              <span className="text-xs font-semibold text-emerald-50 whitespace-nowrap">
                Periode
              </span>
              <select
                value={selectedPeriode}
                onChange={(e) => onSelectPeriode(e.target.value)}
                aria-label="Filter periode bulanan"
                className="bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer pr-1"
              >
                <option value="" className="text-slate-900">
                  Semua Periode
                </option>
                {availablePeriodes.map((p) => (
                  <option key={p} value={p} className="text-slate-900">
                    {formatPeriodeLabel(p)} ({p})
                  </option>
                ))}
              </select>
            </label>

            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-2.5">
              <p className="text-[11px] font-medium text-emerald-100/90">
                Saldo Terakhir Periode
              </p>
              <p className="text-base font-bold font-mono-tabular text-white mt-0.5">
                {formatRupiah(metrics.saldoAkhirPeriode)}
              </p>
            </div>
          </div>
        </div>

        {/* Progres Pemenuhan Kafalah */}
        <div className="relative z-10 mt-6 pt-5 border-t border-white/15">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-2.5">
            <div>
              <p className="text-xs font-medium text-emerald-100/90">
                Progres Realisasi Kafalah Keluar terhadap Kebutuhan
              </p>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-1">
                <span className="text-xl sm:text-2xl font-bold font-mono-tabular">
                  {formatRupiah(metrics.realisasiKafalahKeluar)}
                </span>
                <span className="text-xs text-emerald-100/85 font-mono-tabular">
                  dari target {formatRupiah(metrics.totalKebutuhan)}
                </span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-2xl font-extrabold font-mono-tabular text-white">
                {metrics.totalKebutuhan > 0
                  ? `${metrics.pemenuhanPercent.toFixed(1)}%`
                  : '—'}
              </span>
              <p className="text-xs text-emerald-100/85">
                {metrics.totalKebutuhan > 0
                  ? metrics.pemenuhanPercent >= 100
                    ? 'Target kafalah terpenuhi'
                    : `Sisa kebutuhan ${formatRupiah(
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

      {/* Baris 4 Kartu KPI Utama */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Kebutuhan Kafalah */}
        <article className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs font-semibold text-slate-500">Kebutuhan Kafalah</p>
            <Users className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-tabular">
            {formatRupiah(metrics.totalKebutuhan)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {metrics.jumlahDai > 0 ? (
              <>
                <span className="font-semibold text-slate-700">
                  {formatNumberId(metrics.jumlahDai)} Dai
                </span>
                {metrics.nominalPerDai > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{formatRupiah(metrics.nominalPerDai)} / dai</span>
                  </>
                )}
              </>
            ) : (
              'Belum ada data kebutuhan pada periode ini'
            )}
          </p>
        </article>

        {/* KPI 2: Total Dana Masuk (CR) */}
        <article className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs font-semibold text-slate-500">Total Dana Masuk (CR)</p>
            <ArrowDownLeft className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-emerald-800 font-mono-tabular">
            {formatRupiah(metrics.totalDanaMasuk)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            <span className="font-semibold text-slate-700">
              {formatNumberId(metrics.countCr)} transaksi kredit
            </span>
            <span aria-hidden="true"> · </span>
            <span>{metrics.rekapSumberMasuk.length} sumber dana</span>
          </p>
        </article>

        {/* KPI 3: Total Dana Keluar (DB) */}
        <article className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs font-semibold text-slate-500">Total Dana Keluar (DB)</p>
            <ArrowUpRight className="w-4 h-4 text-sky-700 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-tabular">
            {formatRupiah(metrics.totalDanaKeluar)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            <span className="font-semibold text-slate-700">
              {formatNumberId(metrics.countDb)} transaksi debit
            </span>
            <span aria-hidden="true"> · </span>
            <span>Kafalah {formatRupiah(metrics.realisasiKafalahKeluar)}</span>
          </p>
        </article>

        {/* KPI 4: Surplus / Defisit */}
        <article className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs font-semibold text-slate-500">Surplus / Defisit Kas</p>
            <Scale
              className={`w-4 h-4 shrink-0 ${
                metrics.surplusDefisit >= 0 ? 'text-teal-700' : 'text-rose-700'
              }`}
            />
          </div>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono-tabular ${
              metrics.surplusDefisit >= 0 ? 'text-teal-800' : 'text-rose-700'
            }`}
          >
            {metrics.surplusDefisit >= 0 ? '+' : ''}
            {formatRupiah(metrics.surplusDefisit)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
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
        <div className="glass-panel rounded-3xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Sumber Dana
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Komposisi asal penerimaan (CR)
              </p>
            </div>
            <Landmark className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
          </div>

          {metrics.rekapSumberMasuk.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada mutasi dana masuk pada periode ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-2 flex-1">
              {metrics.rekapSumberMasuk.map((row) => (
                <div key={row.label} className="py-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-800 truncate">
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

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">Total Penerimaan</span>
            <span className="font-bold text-slate-900 font-mono-tabular">
              {formatRupiah(metrics.totalDanaMasuk)}
            </span>
          </div>
        </div>

        {/* Panel 2: Rekap Dana Masuk per Kategori */}
        <div className="glass-panel rounded-3xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Dana Masuk per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klasifikasi transaksi kredit (CR)
              </p>
            </div>
            <Layers className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
          </div>

          {metrics.rekapKategoriMasuk.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada transaksi masuk yang tercatat.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-2 flex-1">
              {metrics.rekapKategoriMasuk.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'teal');
                return (
                  <div key={row.label} className="py-3.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className={`text-sm font-semibold truncate ${style.textClass}`}>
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

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">Total Kategori Masuk</span>
            <span className="font-bold text-slate-900 font-mono-tabular">
              {formatRupiah(metrics.totalDanaMasuk)}
            </span>
          </div>
        </div>

        {/* Panel 3: Rekap Dana Keluar per Kategori */}
        <div className="glass-panel rounded-3xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Dana Keluar per Kategori
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Realisasi penyaluran &amp; biaya (DB)
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-sky-700 shrink-0 mt-1" />
          </div>

          {metrics.rekapKategoriKeluar.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
              Belum ada transaksi keluar pada periode ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 mt-2 flex-1">
              {metrics.rekapKategoriKeluar.map((row) => {
                const style = getBadgeColorStyle(row.colorKey || 'sky');
                return (
                  <div key={row.label} className="py-3.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className={`text-sm font-semibold truncate ${style.textClass}`}>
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

          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">Total Pengeluaran</span>
            <span className="font-bold text-slate-900 font-mono-tabular">
              {formatRupiah(metrics.totalDanaKeluar)}
            </span>
          </div>
        </div>
      </section>

      {/* Catatan Ringkas Periode (jika ada catatan kebutuhan atau transaksi belum ditandai) */}
      {(metrics.kebutuhan?.catatan || metrics.countBelumDitandai > 0) && (
        <section className="glass-panel rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            {metrics.kebutuhan?.catatan ? (
              <span>
                <strong className="font-semibold text-slate-800">Catatan Periode:</strong>{' '}
                {metrics.kebutuhan.catatan}
              </span>
            ) : (
              <span>Rekap dihitung otomatis dari mutasi rekening yang tersimpan.</span>
            )}
          </div>
          {metrics.countBelumDitandai > 0 && (
            <span className="font-medium text-amber-800 whitespace-nowrap tabular-nums">
              {formatNumberId(metrics.countBelumDitandai)} mutasi belum ditandai klasifikasinya
            </span>
          )}
        </section>
      )}
    </div>
  );
};
