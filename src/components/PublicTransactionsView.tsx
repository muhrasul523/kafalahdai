import React, { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import type {
  MasterKategori,
  MasterSumberDana,
  MutasiTransaksi,
} from '../types/kafalah';
import { getBadgeColorStyle } from '../config/appConfig';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  formatTanggalDisplay,
  getCurrentPeriode,
  UNSET_SUMBER_LABEL,
} from '../utils/formatters';

type TxSortKey =
  | 'date-desc'
  | 'date-asc'
  | 'nominal-desc'
  | 'nominal-asc'
  | 'sumber-asc'
  | 'kategori-asc';

const PAGE_SIZE = 40;

interface PublicTransactionsViewProps {
  transaksiList: MutasiTransaksi[];
  availablePeriodes: string[];
  defaultPeriode: string;
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
}

export const PublicTransactionsView: React.FC<PublicTransactionsViewProps> = ({
  transaksiList,
  availablePeriodes,
  defaultPeriode,
  masterKategori,
  masterSumberDana,
}) => {
  const currentPeriode = getCurrentPeriode();

  const [periodeFilter, setPeriodeFilter] = useTabPersistentState<string>(
    'public-tx:periode',
    defaultPeriode
  );
  const [tipeFilter, setTipeFilter] = useTabPersistentState<'ALL' | 'CR' | 'DB'>(
    'public-tx:tipe',
    'ALL'
  );
  const [kategoriFilter, setKategoriFilter] = useTabPersistentState<string>(
    'public-tx:kategori',
    ''
  );
  const [sumberFilter, setSumberFilter] = useTabPersistentState<string>(
    'public-tx:sumber',
    ''
  );
  const [searchQuery, setSearchQuery] = useTabPersistentState<string>(
    'public-tx:search',
    ''
  );
  const deferredSearch = useDeferredValue(searchQuery);
  const [sortBy, setSortBy] = useTabPersistentState<TxSortKey>(
    'public-tx:sort',
    'date-desc'
  );
  const [page, setPage] = useTabPersistentState<number>('public-tx:page', 1);
  const [showAllRows, setShowAllRows] = useTabPersistentState<boolean>(
    'public-tx:showAll',
    false
  );

  // Reset halaman hanya ketika pengguna mengubah filter, bukan saat remount ganti tab
  const filterSignature = `${periodeFilter}|${tipeFilter}|${kategoriFilter}|${sumberFilter}|${deferredSearch}|${sortBy}`;
  const prevFilterSigRef = useRef<string>(filterSignature);
  useEffect(() => {
    if (prevFilterSigRef.current !== filterSignature) {
      prevFilterSigRef.current = filterSignature;
      setPage(1);
    }
  }, [filterSignature, setPage]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((c) => map.set(c.namaKategori, c.warnaBadge));
    return map;
  }, [masterKategori]);

  const allSumberOptions = useMemo(() => {
    const set = new Set<string>(masterSumberDana.map((s) => s.namaSumber));
    transaksiList.forEach((tx) => {
      if (tx.sumberDana.trim()) set.add(tx.sumberDana.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [masterSumberDana, transaksiList]);

  const filteredList = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const filtered = transaksiList.filter((tx) => {
      if (periodeFilter && tx.periode !== periodeFilter) return false;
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

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'date-asc':
          return `${a.tanggal} ${a.jam}`.localeCompare(`${b.tanggal} ${b.jam}`);
        case 'nominal-desc':
          return b.nominal - a.nominal;
        case 'nominal-asc':
          return a.nominal - b.nominal;
        case 'sumber-asc':
          return (a.sumberDana || 'ZZZ').localeCompare(b.sumberDana || 'ZZZ', 'id');
        case 'kategori-asc':
          return (a.kategori || 'ZZZ').localeCompare(b.kategori || 'ZZZ', 'id');
        case 'date-desc':
        default:
          return `${b.tanggal} ${b.jam}`.localeCompare(`${a.tanggal} ${a.jam}`);
      }
    });
  }, [
    transaksiList,
    periodeFilter,
    tipeFilter,
    kategoriFilter,
    sumberFilter,
    deferredSearch,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const visibleList = useMemo(() => {
    if (showAllRows || filteredList.length <= PAGE_SIZE) {
      return filteredList;
    }
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredList.slice(start, start + PAGE_SIZE);
  }, [filteredList, showAllRows, safePage]);

  const totals = useMemo(() => {
    let cr = 0;
    let db = 0;
    for (const tx of filteredList) {
      if (tx.tipe === 'CR') cr += tx.nominal;
      else db += tx.nominal;
    }
    return { cr, db };
  }, [filteredList]);

  const resetFilters = () => {
    setPeriodeFilter(currentPeriode);
    setTipeFilter('ALL');
    setKategoriFilter('');
    setSumberFilter('');
    setSearchQuery('');
    setSortBy('date-desc');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <section className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 sm:pb-5 border-b border-slate-200/70">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Daftar Mutasi Transaksi Rekening
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Tampilan publik terverifikasi · Menampilkan{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {formatNumberId(filteredList.length)}
              </span>{' '}
              dari{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {formatNumberId(transaksiList.length)}
              </span>{' '}
              transaksi
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
            <span className="text-emerald-800 font-semibold">
              Masuk: <span className="font-mono-tabular">{formatRupiah(totals.cr)}</span>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-800 font-semibold">
              Keluar: <span className="font-mono-tabular">{formatRupiah(totals.db)}</span>
            </span>
          </div>
        </div>

        {/* Kontrol Filter & Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 sm:gap-3 mt-4 sm:mt-5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari uraian, keterangan, FT Number, kategori..."
              className="w-full min-w-0 pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <select
            value={periodeFilter}
            onChange={(e) => setPeriodeFilter(e.target.value)}
            aria-label="Filter bulan"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Bulan</option>
            {availablePeriodes.map((p) => (
              <option key={p} value={p}>
                {formatPeriodeLabel(p)}
                {p === currentPeriode ? ' (Bulan Ini)' : ''}
              </option>
            ))}
          </select>

          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            aria-label="Filter kategori"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Kategori</option>
            {masterKategori.map((k) => (
              <option key={k.idKategori} value={k.namaKategori}>
                {k.namaKategori}
              </option>
            ))}
          </select>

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

          <div className="relative">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as TxSortKey)}
              aria-label="Urutkan transaksi"
              className="w-full min-w-0 pl-8 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="date-desc">Terbaru</option>
              <option value="date-asc">Terlama</option>
              <option value="nominal-desc">Nominal Terbesar</option>
              <option value="nominal-asc">Nominal Terkecil</option>
              <option value="sumber-asc">Sumber Dana (A-Z)</option>
              <option value="kategori-asc">Kategori (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Segmented Control Tipe CR/DB + Quick Period + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 mt-4">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/70 max-w-full overflow-x-auto">
            {(
              [
                { key: 'ALL', label: 'Semua' },
                { key: 'CR', label: 'Masuk (CR)' },
                { key: 'DB', label: 'Keluar (DB)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTipeFilter(opt.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tipeFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {periodeFilter !== '' && (
              <button
                type="button"
                onClick={() => setPeriodeFilter('')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200/80 cursor-pointer whitespace-nowrap"
              >
                Semua Bulan
              </button>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer whitespace-nowrap px-2 py-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </section>

      {/* Tabel Read-Only Desktop & Kartu Mobile */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Tidak ada transaksi yang sesuai filter
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Coba pilih "Semua Bulan" atau ubah kategori/kata kunci pencarian.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                    <th className="py-3.5 px-5">Tanggal &amp; Jam</th>
                    <th className="py-3.5 px-4">Uraian &amp; Keterangan (Lengkap)</th>
                    <th className="py-3.5 px-4">Kategori &amp; Sumber Dana</th>
                    <th className="py-3.5 px-4 text-right">Tipe</th>
                    <th className="py-3.5 px-4 text-right">Nominal</th>
                    <th className="py-3.5 px-5 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-sm">
                  {visibleList.map((tx) => {
                    const colorKey = categoryColorMap.get(tx.kategori) || 'slate';
                    const badgeStyle = getBadgeColorStyle(colorKey);
                    return (
                      <tr
                        key={tx.txId}
                        className="hover:bg-emerald-50/30 transition-colors"
                      >
                        <td className="py-3.5 px-5 align-top whitespace-nowrap">
                          <div className="font-semibold text-slate-800 tabular-nums">
                            {formatTanggalDisplay(tx.tanggal)}
                          </div>
                          <div className="text-xs text-slate-400 font-mono-tabular mt-0.5">
                            {tx.jam}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top min-w-[280px]">
                          <p className="text-slate-800 font-medium leading-relaxed whitespace-pre-wrap break-words">
                            {tx.deskripsi}
                          </p>
                          {tx.keterangan && (
                            <p className="text-xs text-emerald-900 bg-emerald-50/80 border border-emerald-200/70 px-2.5 py-1.5 rounded-lg mt-1.5 leading-relaxed whitespace-pre-wrap break-words">
                              <strong className="font-semibold">Keterangan:</strong> {tx.keterangan}
                            </p>
                          )}
                          <p className="text-xs text-slate-400 font-mono-tabular mt-1 break-all">
                            {tx.ftNumber ? tx.ftNumber : 'Non-FT / Otomatis Bank'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top min-w-[180px]">
                          <div className="text-xs space-y-1">
                            <p
                              className={`font-semibold break-words ${
                                tx.kategori ? badgeStyle.textClass : 'text-slate-400 italic'
                              }`}
                            >
                              {tx.kategori || 'Belum ditandai'}
                            </p>
                            {tx.tipe === 'CR' && (
                              <p className="text-slate-500 break-words">
                                Sumber:{' '}
                                <span className="font-medium text-slate-700">
                                  {tx.sumberDana || 'Tanpa sumber (belum diisi)'}
                                </span>
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <span
                            className={`text-xs font-bold font-mono-tabular ${
                              tx.tipe === 'CR' ? 'text-emerald-700' : 'text-sky-700'
                            }`}
                          >
                            {tx.tipe === 'CR' ? 'CR · Masuk' : 'DB · Keluar'}
                          </span>
                        </td>
                        <td
                          className={`py-3.5 px-4 align-top text-right font-mono-tabular font-bold whitespace-nowrap ${
                            tx.tipe === 'CR' ? 'text-emerald-800' : 'text-slate-900'
                          }`}
                        >
                          {tx.tipe === 'CR' ? '+' : '-'}
                          {formatRupiah(tx.nominal)}
                        </td>
                        <td className="py-3.5 px-5 align-top text-right font-mono-tabular text-slate-600 whitespace-nowrap">
                          {formatRupiah(tx.saldo)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (Anti-Overlap & Tampil Lengkap) */}
            <div className="md:hidden divide-y divide-slate-200/70">
              {visibleList.map((tx) => {
                const colorKey = categoryColorMap.get(tx.kategori) || 'slate';
                const badgeStyle = getBadgeColorStyle(colorKey);
                return (
                  <div key={tx.txId} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="text-xs text-slate-500 tabular-nums">
                        <span className="font-semibold text-slate-700">
                          {formatTanggalDisplay(tx.tanggal)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-tabular">{tx.jam}</span>
                      </div>
                      <span
                        className={`text-sm font-bold font-mono-tabular whitespace-nowrap ${
                          tx.tipe === 'CR' ? 'text-emerald-800' : 'text-slate-900'
                        }`}
                      >
                        {tx.tipe === 'CR' ? '+' : '-'}
                        {formatRupiah(tx.nominal)}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                      {tx.deskripsi}
                    </p>

                    {tx.keterangan && (
                      <p className="text-xs text-emerald-900 bg-emerald-50/80 border border-emerald-200/70 px-2.5 py-1.5 rounded-lg leading-relaxed whitespace-pre-wrap break-words">
                        <strong className="font-semibold">Keterangan:</strong> {tx.keterangan}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500 pt-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                        <span className={`font-semibold ${badgeStyle.textClass}`}>
                          {tx.kategori || 'Belum ditandai'}
                        </span>
                        {tx.tipe === 'CR' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="break-words">
                              {tx.sumberDana || 'Tanpa sumber'}
                            </span>
                          </>
                        )}
                      </div>
                      <span className="font-mono-tabular text-slate-500 whitespace-nowrap">
                        Saldo {formatRupiah(tx.saldo)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Ringan */}
            {filteredList.length > PAGE_SIZE && (
              <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200/70 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-slate-600 tabular-nums">
                  {showAllRows ? (
                    <>
                      Menampilkan semua{' '}
                      <strong className="text-slate-900">
                        {formatNumberId(filteredList.length)}
                      </strong>{' '}
                      transaksi
                    </>
                  ) : (
                    <>
                      Menampilkan{' '}
                      <strong className="text-slate-900">
                        {formatNumberId((safePage - 1) * PAGE_SIZE + 1)}–
                        {formatNumberId(Math.min(safePage * PAGE_SIZE, filteredList.length))}
                      </strong>{' '}
                      dari{' '}
                      <strong className="text-slate-900">
                        {formatNumberId(filteredList.length)}
                      </strong>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllRows((prev) => !prev);
                      setPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    {showAllRows ? `${PAGE_SIZE}/halaman` : 'Semua'}
                  </button>

                  {!showAllRows && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        aria-label="Halaman sebelumnya"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-2 font-mono-tabular font-semibold text-slate-700">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        aria-label="Halaman berikutnya"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
