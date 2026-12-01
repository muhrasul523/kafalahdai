import React, { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import {
  CollapsibleFilterPanel,
  buildKategoriCheckboxOptions,
  type CheckboxOption,
} from './CollapsibleFilterPanel';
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
  const [selectedKategoriList, setSelectedKategoriList] = useTabPersistentState<string[]>(
    'public-tx:kategoriList',
    []
  );
  const [selectedSumberList, setSelectedSumberList] = useTabPersistentState<string[]>(
    'public-tx:sumberList',
    []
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
  const filterSignature = `${periodeFilter}|${tipeFilter}|${selectedKategoriList.join(',')}|${selectedSumberList.join(',')}|${deferredSearch}|${sortBy}`;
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

  const sumberCheckboxOptions = useMemo<CheckboxOption[]>(() => {
    const set = new Set<string>(masterSumberDana.map((s) => s.namaSumber));
    transaksiList.forEach((tx) => {
      if (tx.sumberDana.trim()) set.add(tx.sumberDana.trim());
    });
    const sorted = Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
    return [
      { value: '__UNSET__', label: UNSET_SUMBER_LABEL },
      ...sorted.map((nama) => ({ value: nama, label: nama })),
    ];
  }, [masterSumberDana, transaksiList]);

  const kategoriCheckboxOptions = useMemo<CheckboxOption[]>(() => {
    const names = new Set<string>(masterKategori.map((k) => k.namaKategori));
    transaksiList.forEach((tx) => {
      if (tx.kategori.trim()) names.add(tx.kategori.trim());
    });
    const sortedNames = Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
    return buildKategoriCheckboxOptions(sortedNames, masterKategori);
  }, [masterKategori, transaksiList]);

  const filteredList = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const filtered = transaksiList.filter((tx) => {
      if (periodeFilter && tx.periode !== periodeFilter) return false;
      if (tipeFilter !== 'ALL' && tx.tipe !== tipeFilter) return false;
      if (selectedKategoriList.length > 0) {
        const key = tx.kategori.trim() === '' ? '__UNSET__' : tx.kategori.trim();
        if (!selectedKategoriList.includes(key)) return false;
      }
      if (selectedSumberList.length > 0) {
        const key = tx.sumberDana.trim() === '' ? '__UNSET__' : tx.sumberDana.trim();
        if (!selectedSumberList.includes(key)) return false;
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
    selectedKategoriList,
    selectedSumberList,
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

  const activeFilterCount =
    (periodeFilter !== currentPeriode ? 1 : 0) +
    (tipeFilter !== 'ALL' ? 1 : 0) +
    selectedKategoriList.length +
    selectedSumberList.length +
    (searchQuery.trim() !== '' ? 1 : 0) +
    (sortBy !== 'date-desc' ? 1 : 0);

  const resetFilters = () => {
    setPeriodeFilter(currentPeriode);
    setTipeFilter('ALL');
    setSelectedKategoriList([]);
    setSelectedSumberList([]);
    setSearchQuery('');
    setSortBy('date-desc');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header Ringkasan Daftar Mutasi Publik */}
      <section className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Daftar Mutasi Transaksi Rekening
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Menampilkan{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {formatNumberId(filteredList.length)}
              </span>{' '}
              dari{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {formatNumberId(transaksiList.length)}
              </span>{' '}
              transaksi terverifikasi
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
      </section>

      {/* Panel Filter Lipat + Multi-Centang Sumber & Kategori */}
      <CollapsibleFilterPanel
        storageKey="public-tx"
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Cari uraian, keterangan, nomor referensi, atau kategori..."
        topRightSlot={
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
            <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <select
              value={periodeFilter}
              onChange={(e) => setPeriodeFilter(e.target.value)}
              aria-label="Filter bulan"
              className="bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="">Semua Bulan</option>
              {availablePeriodes.map((p) => (
                <option key={p} value={p}>
                  {formatPeriodeLabel(p)}
                  {p === currentPeriode ? ' (Bulan Ini)' : ''}
                </option>
              ))}
            </select>
          </label>
        }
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
        sortLabel="Urutkan Transaksi"
        sortValue={sortBy}
        onSortChange={(val) => setSortBy(val as TxSortKey)}
        sortOptions={[
          { value: 'date-desc', label: 'Tanggal Terbaru' },
          { value: 'date-asc', label: 'Tanggal Terlama' },
          { value: 'nominal-desc', label: 'Nominal Terbesar' },
          { value: 'nominal-asc', label: 'Nominal Terkecil' },
          { value: 'sumber-asc', label: 'Sumber Dana (A–Z)' },
          { value: 'kategori-asc', label: 'Kategori (A–Z)' },
        ]}
        sumberOptions={sumberCheckboxOptions}
        selectedSumber={selectedSumberList}
        onChangeSelectedSumber={setSelectedSumberList}
        kategoriOptions={kategoriCheckboxOptions}
        selectedKategori={selectedKategoriList}
        onChangeSelectedKategori={setSelectedKategoriList}
        activeFilterCount={activeFilterCount}
        onResetFilters={resetFilters}
        resultSummary={
          <span className="tabular-nums">
            Periode:{' '}
            <strong className="text-slate-800">
              {periodeFilter ? formatPeriodeLabel(periodeFilter) : 'Semua Bulan'}
            </strong>{' '}
            · <strong className="text-slate-900">{formatNumberId(filteredList.length)}</strong>{' '}
            transaksi cocok
          </span>
        }
      />

      {/* Tabel Desktop & Kartu Mobile */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Tidak ada transaksi yang sesuai filter
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Coba pilih &quot;Semua Bulan&quot; atau ubah kategori maupun kata kunci pencarian.
            </p>
          </div>
        ) : (
          <>
            {/* Tabel Desktop */}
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
                    const tone: 'light' | 'dark' = tx.tipe === 'CR' ? 'light' : 'dark';
                    const colorKey =
                      categoryColorMap.get(tx.kategori) ||
                      (tone === 'light' ? 'light-mint' : 'dark-emerald');
                    const badgeStyle = getBadgeColorStyle(colorKey, tone);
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
                              <strong className="font-semibold">Keterangan:</strong>{' '}
                              {tx.keterangan}
                            </p>
                          )}
                          <p className="text-xs text-slate-400 font-mono-tabular mt-1 break-all">
                            {tx.ftNumber ? tx.ftNumber : 'Otomatis Bank'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top min-w-[195px]">
                          <div className="text-xs space-y-1.5">
                            {tx.kategori ? (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${badgeStyle.pillClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${badgeStyle.dotClass}`}
                                />
                                {tx.kategori}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Belum ditandai</span>
                            )}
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

            {/* Daftar Kartu Mobile (Anti-Tumpang-Tindih & Tampil Lengkap) */}
            <div className="md:hidden divide-y divide-slate-200/70">
              {visibleList.map((tx) => {
                const tone: 'light' | 'dark' = tx.tipe === 'CR' ? 'light' : 'dark';
                const colorKey =
                  categoryColorMap.get(tx.kategori) ||
                  (tone === 'light' ? 'light-mint' : 'dark-emerald');
                const badgeStyle = getBadgeColorStyle(colorKey, tone);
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

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs text-slate-500 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {tx.kategori ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${badgeStyle.pillClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${badgeStyle.dotClass}`}
                            />
                            {tx.kategori}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Belum ditandai</span>
                        )}
                        {tx.tipe === 'CR' && (
                          <span className="break-words text-slate-600">
                            · {tx.sumberDana || 'Tanpa sumber'}
                          </span>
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

            {/* Navigasi Halaman Ringan */}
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
                    {showAllRows ? `${PAGE_SIZE}/halaman` : 'Tampilkan Semua'}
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
