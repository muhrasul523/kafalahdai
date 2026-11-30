import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckSquare,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  MasterKategori,
  MasterSumberDana,
  MutasiTransaksi,
} from '../types/kafalah';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  formatTanggalDisplay,
  getCurrentPeriode,
} from '../utils/formatters';

type AdminTxSortKey =
  | 'date-desc'
  | 'date-asc'
  | 'nominal-desc'
  | 'nominal-asc'
  | 'sumber-asc'
  | 'kategori-asc';

interface AdminTransactionsViewProps {
  transaksiList: MutasiTransaksi[];
  availablePeriodes: string[];
  defaultPeriode: string;
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
  onUpdateKlasifikasi: (params: {
    txId?: string;
    txIds?: string[];
    kategori?: string;
    sumberDana?: string;
  }) => Promise<void>;
  onDeleteTransaksi: (txId: string) => Promise<void>;
}

export const AdminTransactionsView: React.FC<AdminTransactionsViewProps> = ({
  transaksiList,
  availablePeriodes,
  defaultPeriode,
  masterKategori,
  masterSumberDana,
  onUpdateKlasifikasi,
  onDeleteTransaksi,
}) => {
  const currentPeriode = getCurrentPeriode();
  const [periodeFilter, setPeriodeFilter] = useState<string>(defaultPeriode);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNSET' | 'SET'>('ALL');
  const [tipeFilter, setTipeFilter] = useState<'ALL' | 'CR' | 'DB'>('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<string>('');
  const [sumberFilter, setSumberFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<AdminTxSortKey>('date-desc');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkKategori, setBulkKategori] = useState<string>('');
  const [bulkSumberDana, setBulkSumberDana] = useState<string>('');
  const [bulkSaving, setBulkSaving] = useState(false);

  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<MutasiTransaksi | null>(null);
  const [deletingTx, setDeletingTx] = useState(false);

  const activeKategori = useMemo(
    () => masterKategori.filter((k) => k.aktif),
    [masterKategori]
  );
  const activeSumberDana = useMemo(
    () => masterSumberDana.filter((s) => s.aktif),
    [masterSumberDana]
  );

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = transaksiList.filter((tx) => {
      if (periodeFilter && tx.periode !== periodeFilter) return false;
      if (tipeFilter !== 'ALL' && tx.tipe !== tipeFilter) return false;
      if (statusFilter === 'UNSET' && tx.statusKlasifikasi === 'Sudah Ditandai')
        return false;
      if (statusFilter === 'SET' && tx.statusKlasifikasi !== 'Sudah Ditandai')
        return false;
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
    statusFilter,
    tipeFilter,
    kategoriFilter,
    sumberFilter,
    searchQuery,
    sortBy,
  ]);

  const unlabelledCount = useMemo(
    () => transaksiList.filter((t) => t.statusKlasifikasi !== 'Sudah Ditandai').length,
    [transaksiList]
  );

  const allVisibleSelected =
    filteredList.length > 0 && filteredList.every((tx) => selectedIds.has(tx.txId));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredList.map((tx) => tx.txId)));
    }
  };

  const toggleSelectOne = (txId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(txId)) next.delete(txId);
      else next.add(txId);
      return next;
    });
  };

  const handleRowChange = async (
    tx: MutasiTransaksi,
    patch: { kategori?: string; sumberDana?: string }
  ) => {
    setSavingRowId(tx.txId);
    try {
      await onUpdateKlasifikasi({
        txId: tx.txId,
        kategori: patch.kategori !== undefined ? patch.kategori : tx.kategori,
        sumberDana:
          tx.tipe === 'CR'
            ? patch.sumberDana !== undefined
              ? patch.sumberDana
              : tx.sumberDana
            : '',
      });
    } finally {
      setSavingRowId(null);
    }
  };

  const handleApplyBulk = async () => {
    if (selectedIds.size === 0) return;
    if (!bulkKategori && !bulkSumberDana) return;

    setBulkSaving(true);
    try {
      await onUpdateKlasifikasi({
        txIds: Array.from(selectedIds),
        kategori: bulkKategori || undefined,
        sumberDana: bulkSumberDana || undefined,
      });
      setSelectedIds(new Set());
      setBulkKategori('');
      setBulkSumberDana('');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTx) return;
    setDeletingTx(true);
    try {
      await onDeleteTransaksi(confirmDeleteTx.txId);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(confirmDeleteTx.txId);
        return next;
      });
      setConfirmDeleteTx(null);
    } finally {
      setDeletingTx(false);
    }
  };

  const getKategoriOptionsForType = (tipe: 'CR' | 'DB') =>
    activeKategori.filter(
      (k) => k.berlakuUntuk === 'Keduanya' || k.berlakuUntuk === tipe
    );

  const resetAllFilters = () => {
    setPeriodeFilter(currentPeriode);
    setStatusFilter('ALL');
    setTipeFilter('ALL');
    setKategoriFilter('');
    setSumberFilter('');
    setSearchQuery('');
    setSortBy('date-desc');
  };

  return (
    <div className="space-y-5">
      {/* Header & Filter Lengkap */}
      <section className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 sm:pb-5 border-b border-slate-200/70">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Kelola Transaksi &amp; Klasifikasi
            </h1>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              Tandai kategori (CR/DB) &amp; sumber dana (CR) satuan atau massal ·{' '}
              <span className="font-semibold text-amber-800">
                {formatNumberId(unlabelledCount)} belum ditandai
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer whitespace-nowrap px-2 py-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mt-4 sm:mt-5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari uraian, FT Number, nominal..."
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'UNSET' | 'SET')}
            aria-label="Filter status klasifikasi"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="ALL">Semua Status</option>
            <option value="UNSET">Belum Ditandai</option>
            <option value="SET">Sudah Ditandai</option>
          </select>

          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            aria-label="Filter kategori"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Kategori</option>
            <option value="__UNSET__">Belum Dikategorikan</option>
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
            <option value="__UNSET__">Belum Ditandai Sumber</option>
            {masterSumberDana.map((s) => (
              <option key={s.idSumber} value={s.namaSumber}>
                {s.namaSumber}
              </option>
            ))}
          </select>

          <div className="relative">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as AdminTxSortKey)}
              aria-label="Urutkan transaksi"
              className="w-full min-w-0 pl-8 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="date-desc">Urut: Terbaru</option>
              <option value="date-asc">Urut: Terlama</option>
              <option value="nominal-desc">Urut: Nominal Terbesar</option>
              <option value="nominal-asc">Urut: Nominal Terkecil</option>
              <option value="sumber-asc">Urut: Sumber Dana (A-Z)</option>
              <option value="kategori-asc">Urut: Kategori (A-Z)</option>
            </select>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/70 w-full justify-between">
            {(
              [
                { key: 'ALL', label: 'Semua' },
                { key: 'CR', label: 'CR' },
                { key: 'DB', label: 'DB' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTipeFilter(opt.key)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tipeFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Toolbar Klasifikasi Massal */}
      {selectedIds.size > 0 && (
        <section className="glass-panel rounded-2xl p-4 border-emerald-300/80 bg-emerald-50/75 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-xs font-bold text-emerald-950 tabular-nums">
            {formatNumberId(selectedIds.size)} transaksi dipilih untuk klasifikasi massal
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5">
            <select
              value={bulkKategori}
              onChange={(e) => setBulkKategori(e.target.value)}
              aria-label="Pilih kategori massal"
              className="w-full sm:w-auto px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
            >
              <option value="">-- Terapkan Kategori --</option>
              {activeKategori.map((k) => (
                <option key={k.idKategori} value={k.namaKategori}>
                  {k.namaKategori} ({k.berlakuUntuk})
                </option>
              ))}
            </select>

            <select
              value={bulkSumberDana}
              onChange={(e) => setBulkSumberDana(e.target.value)}
              aria-label="Pilih sumber dana massal (khusus CR)"
              className="w-full sm:w-auto px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
            >
              <option value="">-- Sumber Dana (Khusus CR) --</option>
              {activeSumberDana.map((s) => (
                <option key={s.idSumber} value={s.namaSumber}>
                  {s.namaSumber}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyBulk}
                disabled={bulkSaving || (!bulkKategori && !bulkSumberDana)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {bulkSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Terapkan Massal
              </button>

              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Batal
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Daftar Edit Transaksi: Desktop Table + Mobile Card List */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada transaksi yang cocok dengan filter saat ini.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3.5 pl-5 pr-2 w-10">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        aria-label="Pilih semua transaksi tampil"
                        className="text-slate-500 hover:text-emerald-700 cursor-pointer"
                      >
                        {allVisibleSelected ? (
                          <CheckSquare className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="py-3.5 px-3">Tanggal</th>
                    <th className="py-3.5 px-3">Uraian &amp; Referensi</th>
                    <th className="py-3.5 px-3 text-right">Nominal</th>
                    <th className="py-3.5 px-3">Kategori</th>
                    <th className="py-3.5 px-3">Sumber Dana (CR)</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {filteredList.map((tx) => {
                    const isChecked = selectedIds.has(tx.txId);
                    const isSavingThis = savingRowId === tx.txId;
                    const kategoriOptions = getKategoriOptionsForType(tx.tipe);
                    return (
                      <tr
                        key={tx.txId}
                        className={`transition-colors ${
                          isChecked ? 'bg-emerald-50/60' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-2 align-top">
                          <button
                            type="button"
                            onClick={() => toggleSelectOne(tx.txId)}
                            aria-label={`Pilih transaksi ${tx.txId}`}
                            className="text-slate-400 hover:text-emerald-700 cursor-pointer mt-0.5"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-emerald-700" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                          <div className="font-semibold text-slate-800 tabular-nums">
                            {formatTanggalDisplay(tx.tanggal)}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono-tabular">
                            {tx.jam}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 align-top max-w-xs">
                          <p className="text-slate-800 font-medium leading-snug break-words">
                            {tx.deskripsi}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400 mt-1">
                            <span className="font-mono-tabular">
                              {tx.ftNumber || 'Non-FT'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                tx.statusKlasifikasi === 'Sudah Ditandai'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-amber-700 font-semibold'
                              }
                            >
                              {tx.statusKlasifikasi}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                          <div
                            className={`font-mono-tabular font-bold text-sm ${
                              tx.tipe === 'CR' ? 'text-emerald-800' : 'text-slate-900'
                            }`}
                          >
                            {tx.tipe === 'CR' ? '+' : '-'}
                            {formatRupiah(tx.nominal)}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-400">
                            {tx.tipe} · Saldo {formatRupiah(tx.saldo)}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 align-top min-w-[180px]">
                          <select
                            value={tx.kategori}
                            disabled={isSavingThis}
                            onChange={(e) =>
                              void handleRowChange(tx, { kategori: e.target.value })
                            }
                            aria-label={`Kategori transaksi ${tx.txId}`}
                            className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                          >
                            <option value="">-- Belum Ditandai --</option>
                            {kategoriOptions.map((k) => (
                              <option key={k.idKategori} value={k.namaKategori}>
                                {k.namaKategori}
                              </option>
                            ))}
                            {tx.kategori &&
                              !kategoriOptions.some((k) => k.namaKategori === tx.kategori) && (
                                <option value={tx.kategori}>{tx.kategori}</option>
                              )}
                          </select>
                        </td>
                        <td className="py-3.5 px-3 align-top min-w-[190px]">
                          {tx.tipe === 'CR' ? (
                            <select
                              value={tx.sumberDana}
                              disabled={isSavingThis}
                              onChange={(e) =>
                                void handleRowChange(tx, { sumberDana: e.target.value })
                              }
                              aria-label={`Sumber dana transaksi ${tx.txId}`}
                              className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                            >
                              <option value="">-- Pilih Sumber Dana --</option>
                              {activeSumberDana.map((s) => (
                                <option key={s.idSumber} value={s.namaSumber}>
                                  {s.namaSumber}
                                </option>
                              ))}
                              {tx.sumberDana &&
                                !activeSumberDana.some((s) => s.namaSumber === tx.sumberDana) && (
                                  <option value={tx.sumberDana}>{tx.sumberDana}</option>
                                )}
                            </select>
                          ) : (
                            <span className="inline-block py-2 text-slate-400">
                              Khusus Dana Masuk (CR)
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isSavingThis && (
                              <Loader2 className="w-4 h-4 text-emerald-700 animate-spin" />
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTx(tx)}
                              aria-label={`Hapus transaksi ${tx.txId}`}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (Nyaman dipakai di HP tanpa saling menimpa) */}
            <div className="md:hidden">
              <div className="px-4 py-3 border-b border-slate-200/70 bg-slate-50/70 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer"
                >
                  {allVisibleSelected ? (
                    <CheckSquare className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  Pilih Semua ({formatNumberId(filteredList.length)})
                </button>
                <span className="text-slate-500">Edit langsung per kartu</span>
              </div>

              <div className="divide-y divide-slate-200/70">
                {filteredList.map((tx) => {
                  const isChecked = selectedIds.has(tx.txId);
                  const isSavingThis = savingRowId === tx.txId;
                  const kategoriOptions = getKategoriOptionsForType(tx.tipe);
                  return (
                    <div
                      key={tx.txId}
                      className={`p-4 space-y-3 ${isChecked ? 'bg-emerald-50/50' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleSelectOne(tx.txId)}
                            aria-label={`Pilih transaksi ${tx.txId}`}
                            className="mt-0.5 text-slate-400 hover:text-emerald-700 cursor-pointer shrink-0"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-emerald-700" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                          <div className="min-w-0 text-xs">
                            <div className="font-semibold text-slate-700 tabular-nums">
                              {formatTanggalDisplay(tx.tanggal)}{' '}
                              <span className="font-mono-tabular text-slate-400 font-normal">
                                {tx.jam}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-tabular truncate">
                              {tx.ftNumber || 'Non-FT'} · {tx.statusKlasifikasi}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-bold font-mono-tabular ${
                              tx.tipe === 'CR' ? 'text-emerald-800' : 'text-slate-900'
                            }`}
                          >
                            {tx.tipe === 'CR' ? '+' : '-'}
                            {formatRupiah(tx.nominal)}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-400">
                            {tx.tipe}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs font-medium text-slate-800 leading-snug break-words">
                        {tx.deskripsi}
                      </p>

                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Kategori
                          </label>
                          <select
                            value={tx.kategori}
                            disabled={isSavingThis}
                            onChange={(e) =>
                              void handleRowChange(tx, { kategori: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                          >
                            <option value="">-- Belum Ditandai --</option>
                            {kategoriOptions.map((k) => (
                              <option key={k.idKategori} value={k.namaKategori}>
                                {k.namaKategori}
                              </option>
                            ))}
                            {tx.kategori &&
                              !kategoriOptions.some((k) => k.namaKategori === tx.kategori) && (
                                <option value={tx.kategori}>{tx.kategori}</option>
                              )}
                          </select>
                        </div>

                        {tx.tipe === 'CR' && (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Sumber Dana (CR)
                            </label>
                            <select
                              value={tx.sumberDana}
                              disabled={isSavingThis}
                              onChange={(e) =>
                                void handleRowChange(tx, { sumberDana: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                            >
                              <option value="">-- Pilih Sumber Dana --</option>
                              {activeSumberDana.map((s) => (
                                <option key={s.idSumber} value={s.namaSumber}>
                                  {s.namaSumber}
                                </option>
                              ))}
                              {tx.sumberDana &&
                                !activeSumberDana.some((s) => s.namaSumber === tx.sumberDana) && (
                                  <option value={tx.sumberDana}>{tx.sumberDana}</option>
                                )}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="font-mono-tabular text-slate-500">
                          Saldo {formatRupiah(tx.saldo)}
                        </span>
                        <div className="inline-flex items-center gap-2">
                          {isSavingThis && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Menyimpan...
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTx(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {/* Modal Konfirmasi Hapus Transaksi */}
      {confirmDeleteTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel rounded-3xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Transaksi Ini?
            </h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed break-words">
              {confirmDeleteTx.deskripsi}
            </p>
            <p className="text-xs font-mono-tabular text-slate-500 mt-2">
              {formatTanggalDisplay(confirmDeleteTx.tanggal)} · {confirmDeleteTx.tipe} ·{' '}
              <strong>{formatRupiah(confirmDeleteTx.nominal)}</strong>
            </p>
            <div className="flex items-center justify-end gap-2.5 mt-6">
              <button
                type="button"
                onClick={() => setConfirmDeleteTx(null)}
                disabled={deletingTx}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingTx}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800 disabled:opacity-60 cursor-pointer"
              >
                {deletingTx ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Hapus Transaksi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
