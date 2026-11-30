import React, { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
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
} from '../utils/formatters';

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
  const [periodeFilter, setPeriodeFilter] = useState<string>(defaultPeriode);
  const [tipeFilter, setTipeFilter] = useState<'ALL' | 'CR' | 'DB'>('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<string>('');
  const [sumberFilter, setSumberFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((c) => map.set(c.namaKategori, c.warnaBadge));
    return map;
  }, [masterKategori]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transaksiList
      .filter((tx) => {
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
      })
      .sort((a, b) => `${b.tanggal} ${b.jam}`.localeCompare(`${a.tanggal} ${a.jam}`));
  }, [transaksiList, periodeFilter, tipeFilter, kategoriFilter, sumberFilter, searchQuery]);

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
    setPeriodeFilter('');
    setTipeFilter('ALL');
    setKategoriFilter('');
    setSumberFilter('');
    setSearchQuery('');
  };

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-slate-200/70">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Daftar Mutasi Transaksi Rekening
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Tampilan transparansi publik (hanya lihat) · Menampilkan{' '}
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
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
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

        {/* Kontrol Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari deskripsi, FT Number, kategori..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <select
            value={periodeFilter}
            onChange={(e) => setPeriodeFilter(e.target.value)}
            aria-label="Filter bulan"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Bulan</option>
            {availablePeriodes.map((p) => (
              <option key={p} value={p}>
                {formatPeriodeLabel(p)}
              </option>
            ))}
          </select>

          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            aria-label="Filter kategori"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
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
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Sumber Dana</option>
            <option value="__UNSET__">Belum Ditandai Sumber</option>
            {masterSumberDana.map((s) => (
              <option key={s.idSumber} value={s.namaSumber}>
                {s.namaSumber}
              </option>
            ))}
          </select>
        </div>

        {/* Segmented Control Tipe CR/DB + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
            {(
              [
                { key: 'ALL', label: 'Semua Tipe' },
                { key: 'CR', label: 'Dana Masuk (CR)' },
                { key: 'DB', label: 'Dana Keluar (DB)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTipeFilter(opt.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tipeFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer whitespace-nowrap px-2 py-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filter
          </button>
        </div>
      </section>

      {/* Tabel Read-Only Desktop & Kartu Mobile */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Tidak ada transaksi yang sesuai filter
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Ubah pilihan bulan, kategori, atau kata kunci pencarian untuk melihat mutasi lain.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3.5 px-5">Tanggal &amp; Jam</th>
                    <th className="py-3.5 px-4">Uraian &amp; Referensi</th>
                    <th className="py-3.5 px-4">Kategori &amp; Sumber Dana</th>
                    <th className="py-3.5 px-4 text-right">Tipe</th>
                    <th className="py-3.5 px-4 text-right">Nominal</th>
                    <th className="py-3.5 px-5 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-sm">
                  {filteredList.map((tx) => {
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
                        <td className="py-3.5 px-4 align-top max-w-md">
                          <p className="text-slate-800 font-medium leading-snug">
                            {tx.deskripsi}
                          </p>
                          <p className="text-xs text-slate-400 font-mono-tabular mt-1">
                            {tx.ftNumber ? tx.ftNumber : 'Non-FT / Otomatis Bank'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="text-xs space-y-1">
                            <p
                              className={`font-semibold ${
                                tx.kategori ? badgeStyle.textClass : 'text-slate-400 italic'
                              }`}
                            >
                              {tx.kategori || 'Belum ditandai'}
                            </p>
                            {tx.tipe === 'CR' && (
                              <p className="text-slate-500">
                                Sumber:{' '}
                                <span className="font-medium text-slate-700">
                                  {tx.sumberDana || 'Belum ditandai'}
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

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200/70">
              {filteredList.map((tx) => {
                const colorKey = categoryColorMap.get(tx.kategori) || 'slate';
                const badgeStyle = getBadgeColorStyle(colorKey);
                return (
                  <div key={tx.txId} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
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

                    <p className="text-sm font-medium text-slate-800 leading-snug">
                      {tx.deskripsi}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className={`font-semibold ${badgeStyle.textClass}`}>
                          {tx.kategori || 'Belum ditandai'}
                        </span>
                        {tx.tipe === 'CR' && tx.sumberDana && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{tx.sumberDana}</span>
                          </>
                        )}
                      </div>
                      <span className="font-mono-tabular text-slate-500">
                        Saldo {formatRupiah(tx.saldo)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
