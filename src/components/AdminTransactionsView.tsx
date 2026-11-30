import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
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
  RowSaveStatus,
} from '../types/kafalah';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  formatTanggalDisplay,
  getCurrentPeriode,
  isTransactionVerified,
} from '../utils/formatters';

type AdminTxSortKey =
  | 'date-desc'
  | 'date-asc'
  | 'nominal-desc'
  | 'nominal-asc'
  | 'sumber-asc'
  | 'kategori-asc';

const OTHER_SUMBER_VALUE = '__OTHER__';
const PAGE_SIZE = 40;

interface AdminTransactionsViewProps {
  transaksiList: MutasiTransaksi[];
  availablePeriodes: string[];
  defaultPeriode: string;
  initialStatusFilter?: 'ALL' | 'UNSET' | 'SET';
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
  rowSaveStatuses: Record<string, RowSaveStatus>;
  onQueueRowPatch: (
    txId: string,
    patch: { kategori?: string; sumberDana?: string; keterangan?: string }
  ) => void;
  onRetryRowPatch: (txId: string) => void;
  onBulkUpdateKlasifikasi: (params: {
    txIds: string[];
    kategori?: string;
    sumberDana?: string;
    keterangan?: string;
  }) => void;
  onDeleteTransaksi: (txId: string) => Promise<void>;
}

interface RowSaveIndicatorProps {
  status?: RowSaveStatus;
  onRetry: () => void;
  compact?: boolean;
}

const RowSaveIndicator: React.FC<RowSaveIndicatorProps> = ({
  status,
  onRetry,
  compact = false,
}) => {
  if (!status || status === 'idle') return null;

  if (status === 'saving') {
    return (
      <span
        title="Menyimpan di latar belakang..."
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700"
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        {!compact && <span>Simpan...</span>}
      </span>
    );
  }

  if (status === 'saved') {
    return (
      <span
        title="Tersimpan ke database"
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 transition-opacity duration-300"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        {!compact && <span>Tersimpan</span>}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      title="Gagal menyimpan. Klik untuk coba lagi."
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Ulangi</span>
    </button>
  );
};

interface AdminTxRowProps {
  tx: MutasiTransaksi;
  isChecked: boolean;
  saveStatus?: RowSaveStatus;
  kategoriOptions: MasterKategori[];
  activeSumberDana: MasterSumberDana[];
  activeSumberNameSet: Set<string>;
  onToggleSelect: (txId: string) => void;
  onQueueRowPatch: (
    txId: string,
    patch: { kategori?: string; sumberDana?: string; keterangan?: string }
  ) => void;
  onRetryRowPatch: (txId: string) => void;
  onRequestDelete: (tx: MutasiTransaksi) => void;
}

const AdminTxDesktopRow: React.FC<AdminTxRowProps> = React.memo(
  ({
    tx,
    isChecked,
    saveStatus,
    kategoriOptions,
    activeSumberDana,
    activeSumberNameSet,
    onToggleSelect,
    onQueueRowPatch,
    onRetryRowPatch,
    onRequestDelete,
  }) => {
    const verified = isTransactionVerified(tx);
    const isCustomSumber =
      tx.sumberDana.trim() !== '' && !activeSumberNameSet.has(tx.sumberDana.trim());

    const [manualSumberMode, setManualSumberMode] = useState<boolean>(isCustomSumber);
    const [manualSumberInput, setManualSumberInput] = useState<string>(
      isCustomSumber ? tx.sumberDana : ''
    );
    const [ketInput, setKetInput] = useState<string>(tx.keterangan || '');

    const sumberDebounceRef = useRef<number | null>(null);
    const ketDebounceRef = useRef<number | null>(null);
    const manualSumberRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      const customNow =
        tx.sumberDana.trim() !== '' && !activeSumberNameSet.has(tx.sumberDana.trim());
      if (customNow) {
        setManualSumberMode(true);
        setManualSumberInput(tx.sumberDana);
      } else if (tx.sumberDana.trim() !== '' && activeSumberNameSet.has(tx.sumberDana.trim())) {
        setManualSumberMode(false);
        setManualSumberInput('');
      }
    }, [tx.sumberDana, activeSumberNameSet]);

    useEffect(() => {
      setKetInput(tx.keterangan || '');
    }, [tx.keterangan]);

    useEffect(() => {
      return () => {
        if (sumberDebounceRef.current) window.clearTimeout(sumberDebounceRef.current);
        if (ketDebounceRef.current) window.clearTimeout(ketDebounceRef.current);
      };
    }, []);

    const handleSumberSelectChange = (val: string) => {
      if (sumberDebounceRef.current) {
        window.clearTimeout(sumberDebounceRef.current);
        sumberDebounceRef.current = null;
      }

      if (val === OTHER_SUMBER_VALUE) {
        setManualSumberMode(true);
        if (!isCustomSumber) {
          setManualSumberInput('');
        }
        window.setTimeout(() => manualSumberRef.current?.focus(), 20);
        return;
      }

      setManualSumberMode(false);
      setManualSumberInput('');
      onQueueRowPatch(tx.txId, { sumberDana: val });
    };

    const handleManualSumberChange = (val: string) => {
      setManualSumberInput(val);
      if (sumberDebounceRef.current) window.clearTimeout(sumberDebounceRef.current);
      sumberDebounceRef.current = window.setTimeout(() => {
        onQueueRowPatch(tx.txId, { sumberDana: val.trim() });
      }, 550);
    };

    const flushManualSumber = () => {
      if (sumberDebounceRef.current) {
        window.clearTimeout(sumberDebounceRef.current);
        sumberDebounceRef.current = null;
      }
      const trimmed = manualSumberInput.trim();
      if (trimmed !== tx.sumberDana.trim()) {
        onQueueRowPatch(tx.txId, { sumberDana: trimmed });
      }
    };

    const handleKetChange = (val: string) => {
      setKetInput(val);
      if (ketDebounceRef.current) window.clearTimeout(ketDebounceRef.current);
      ketDebounceRef.current = window.setTimeout(() => {
        onQueueRowPatch(tx.txId, { keterangan: val.trim() });
      }, 550);
    };

    const flushKet = () => {
      if (ketDebounceRef.current) {
        window.clearTimeout(ketDebounceRef.current);
        ketDebounceRef.current = null;
      }
      const trimmed = ketInput.trim();
      if (trimmed !== (tx.keterangan || '').trim()) {
        onQueueRowPatch(tx.txId, { keterangan: trimmed });
      }
    };

    const selectSumberValue = manualSumberMode
      ? OTHER_SUMBER_VALUE
      : activeSumberNameSet.has(tx.sumberDana)
        ? tx.sumberDana
        : tx.sumberDana
          ? OTHER_SUMBER_VALUE
          : '';

    return (
      <tr
        className={`transition-colors ${
          isChecked
            ? 'bg-emerald-50/60'
            : !verified
              ? 'bg-amber-50/35 hover:bg-amber-50/55'
              : 'hover:bg-slate-50/70'
        }`}
      >
        <td className="py-3 pl-4 pr-2 align-top">
          <button
            type="button"
            onClick={() => onToggleSelect(tx.txId)}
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

        <td className="py-3 px-2.5 align-top whitespace-nowrap">
          <div className="font-semibold text-slate-800 tabular-nums">
            {formatTanggalDisplay(tx.tanggal)}
          </div>
          <div className="text-[11px] text-slate-400 font-mono-tabular">{tx.jam}</div>
        </td>

        <td className="py-3 px-2.5 align-top max-w-[260px]">
          <p className="text-slate-800 font-medium leading-snug break-words">{tx.deskripsi}</p>
          <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] mt-1">
            <span className="font-mono-tabular text-slate-400">
              {tx.ftNumber || 'Non-FT'}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span
              className={
                verified ? 'text-emerald-700 font-semibold' : 'text-amber-800 font-semibold'
              }
            >
              {verified ? 'Terverifikasi' : 'Belum Verifikasi'}
            </span>
          </div>
        </td>

        <td className="py-3 px-2.5 align-top text-right whitespace-nowrap">
          <div
            className={`font-mono-tabular font-bold text-sm ${
              tx.tipe === 'CR' ? 'text-emerald-800' : 'text-slate-900'
            }`}
          >
            {tx.tipe === 'CR' ? '+' : '-'}
            {formatRupiah(tx.nominal)}
          </div>
          <div className="text-[11px] font-mono-tabular text-slate-400">
            {tx.tipe} · {formatRupiah(tx.saldo)}
          </div>
        </td>

        <td className="py-3 px-2.5 align-top min-w-[175px]">
          <select
            value={tx.kategori}
            onChange={(e) => onQueueRowPatch(tx.txId, { kategori: e.target.value })}
            aria-label={`Kategori transaksi ${tx.txId}`}
            className={`w-full px-2.5 py-2 rounded-xl bg-white border text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
              verified ? 'border-emerald-200' : 'border-amber-300 bg-amber-50/40'
            }`}
          >
            <option value="">-- Pilih Kategori --</option>
            {kategoriOptions.map((k) => (
              <option key={k.idKategori} value={k.namaKategori}>
                {k.namaKategori}
              </option>
            ))}
            {tx.kategori && !kategoriOptions.some((k) => k.namaKategori === tx.kategori) && (
              <option value={tx.kategori}>{tx.kategori}</option>
            )}
          </select>
        </td>

        <td className="py-3 px-2.5 align-top min-w-[185px]">
          {tx.tipe === 'CR' ? (
            <div className="space-y-1.5">
              <select
                value={selectSumberValue}
                onChange={(e) => handleSumberSelectChange(e.target.value)}
                aria-label={`Sumber dana transaksi ${tx.txId}`}
                className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                <option value="">-- Pilih Sumber Dana --</option>
                {activeSumberDana.map((s) => (
                  <option key={s.idSumber} value={s.namaSumber}>
                    {s.namaSumber}
                  </option>
                ))}
                <option value={OTHER_SUMBER_VALUE}>Lainnya (Input Manual)...</option>
              </select>

              {manualSumberMode && (
                <input
                  ref={manualSumberRef}
                  type="text"
                  value={manualSumberInput}
                  onChange={(e) => handleManualSumberChange(e.target.value)}
                  onBlur={flushManualSumber}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Ketik sumber dana manual..."
                  aria-label={`Input manual sumber dana ${tx.txId}`}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-50/50 border border-emerald-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              )}
            </div>
          ) : (
            <span className="inline-block py-2 text-[11px] text-slate-400">
              Khusus CR
            </span>
          )}
        </td>

        <td className="py-3 px-2.5 align-top min-w-[165px]">
          <input
            type="text"
            value={ketInput}
            onChange={(e) => handleKetChange(e.target.value)}
            onBlur={flushKet}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            placeholder="Catatan manual..."
            aria-label={`Keterangan transaksi ${tx.txId}`}
            className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </td>

        <td className="py-3 pl-2 pr-4 align-top text-right whitespace-nowrap">
          <div className="inline-flex items-center justify-end gap-1.5 min-w-[68px]">
            <RowSaveIndicator
              status={saveStatus}
              onRetry={() => onRetryRowPatch(tx.txId)}
              compact={true}
            />
            <button
              type="button"
              onClick={() => onRequestDelete(tx)}
              aria-label={`Hapus transaksi ${tx.txId}`}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </td>
      </tr>
    );
  }
);
AdminTxDesktopRow.displayName = 'AdminTxDesktopRow';

const AdminTxMobileCard: React.FC<AdminTxRowProps> = React.memo(
  ({
    tx,
    isChecked,
    saveStatus,
    kategoriOptions,
    activeSumberDana,
    activeSumberNameSet,
    onToggleSelect,
    onQueueRowPatch,
    onRetryRowPatch,
    onRequestDelete,
  }) => {
    const verified = isTransactionVerified(tx);
    const isCustomSumber =
      tx.sumberDana.trim() !== '' && !activeSumberNameSet.has(tx.sumberDana.trim());

    const [manualSumberMode, setManualSumberMode] = useState<boolean>(isCustomSumber);
    const [manualSumberInput, setManualSumberInput] = useState<string>(
      isCustomSumber ? tx.sumberDana : ''
    );
    const [ketInput, setKetInput] = useState<string>(tx.keterangan || '');

    const sumberDebounceRef = useRef<number | null>(null);
    const ketDebounceRef = useRef<number | null>(null);
    const manualSumberRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      const customNow =
        tx.sumberDana.trim() !== '' && !activeSumberNameSet.has(tx.sumberDana.trim());
      if (customNow) {
        setManualSumberMode(true);
        setManualSumberInput(tx.sumberDana);
      } else if (tx.sumberDana.trim() !== '' && activeSumberNameSet.has(tx.sumberDana.trim())) {
        setManualSumberMode(false);
        setManualSumberInput('');
      }
    }, [tx.sumberDana, activeSumberNameSet]);

    useEffect(() => {
      setKetInput(tx.keterangan || '');
    }, [tx.keterangan]);

    useEffect(() => {
      return () => {
        if (sumberDebounceRef.current) window.clearTimeout(sumberDebounceRef.current);
        if (ketDebounceRef.current) window.clearTimeout(ketDebounceRef.current);
      };
    }, []);

    const handleSumberSelectChange = (val: string) => {
      if (sumberDebounceRef.current) {
        window.clearTimeout(sumberDebounceRef.current);
        sumberDebounceRef.current = null;
      }

      if (val === OTHER_SUMBER_VALUE) {
        setManualSumberMode(true);
        if (!isCustomSumber) setManualSumberInput('');
        window.setTimeout(() => manualSumberRef.current?.focus(), 20);
        return;
      }

      setManualSumberMode(false);
      setManualSumberInput('');
      onQueueRowPatch(tx.txId, { sumberDana: val });
    };

    const handleManualSumberChange = (val: string) => {
      setManualSumberInput(val);
      if (sumberDebounceRef.current) window.clearTimeout(sumberDebounceRef.current);
      sumberDebounceRef.current = window.setTimeout(() => {
        onQueueRowPatch(tx.txId, { sumberDana: val.trim() });
      }, 550);
    };

    const flushManualSumber = () => {
      if (sumberDebounceRef.current) {
        window.clearTimeout(sumberDebounceRef.current);
        sumberDebounceRef.current = null;
      }
      const trimmed = manualSumberInput.trim();
      if (trimmed !== tx.sumberDana.trim()) {
        onQueueRowPatch(tx.txId, { sumberDana: trimmed });
      }
    };

    const handleKetChange = (val: string) => {
      setKetInput(val);
      if (ketDebounceRef.current) window.clearTimeout(ketDebounceRef.current);
      ketDebounceRef.current = window.setTimeout(() => {
        onQueueRowPatch(tx.txId, { keterangan: val.trim() });
      }, 550);
    };

    const flushKet = () => {
      if (ketDebounceRef.current) {
        window.clearTimeout(ketDebounceRef.current);
        ketDebounceRef.current = null;
      }
      const trimmed = ketInput.trim();
      if (trimmed !== (tx.keterangan || '').trim()) {
        onQueueRowPatch(tx.txId, { keterangan: trimmed });
      }
    };

    const selectSumberValue = manualSumberMode
      ? OTHER_SUMBER_VALUE
      : activeSumberNameSet.has(tx.sumberDana)
        ? tx.sumberDana
        : tx.sumberDana
          ? OTHER_SUMBER_VALUE
          : '';

    return (
      <div
        className={`p-4 space-y-3 ${
          isChecked ? 'bg-emerald-50/50' : !verified ? 'bg-amber-50/35' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onToggleSelect(tx.txId)}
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
              <div
                className={`text-[11px] font-semibold mt-0.5 ${
                  verified ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {verified
                  ? 'Terverifikasi · Tampil di Publik'
                  : 'Belum Diverifikasi · Draft Admin'}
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
            <div className="text-[11px] font-mono-tabular text-slate-400">{tx.tipe}</div>
          </div>
        </div>

        <p className="text-xs font-medium text-slate-800 leading-snug break-words">
          {tx.deskripsi}
        </p>

        <div className="grid grid-cols-1 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Kategori (Otomatis Verifikasi)
            </label>
            <select
              value={tx.kategori}
              onChange={(e) => onQueueRowPatch(tx.txId, { kategori: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl bg-white border text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                verified ? 'border-emerald-200' : 'border-amber-300 bg-amber-50/40'
              }`}
            >
              <option value="">-- Pilih Kategori (Verifikasi) --</option>
              {kategoriOptions.map((k) => (
                <option key={k.idKategori} value={k.namaKategori}>
                  {k.namaKategori}
                </option>
              ))}
              {tx.kategori && !kategoriOptions.some((k) => k.namaKategori === tx.kategori) && (
                <option value={tx.kategori}>{tx.kategori}</option>
              )}
            </select>
          </div>

          {tx.tipe === 'CR' && (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-500">
                Sumber Dana (CR)
              </label>
              <select
                value={selectSumberValue}
                onChange={(e) => handleSumberSelectChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="">-- Pilih Sumber Dana --</option>
                {activeSumberDana.map((s) => (
                  <option key={s.idSumber} value={s.namaSumber}>
                    {s.namaSumber}
                  </option>
                ))}
                <option value={OTHER_SUMBER_VALUE}>Lainnya (Input Manual)...</option>
              </select>

              {manualSumberMode && (
                <input
                  ref={manualSumberRef}
                  type="text"
                  value={manualSumberInput}
                  onChange={(e) => handleManualSumberChange(e.target.value)}
                  onBlur={flushManualSumber}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  placeholder="Ketik nama sumber dana manual..."
                  className="w-full px-3 py-2 rounded-xl bg-emerald-50/50 border border-emerald-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              )}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Keterangan Manual
            </label>
            <input
              type="text"
              value={ketInput}
              onChange={(e) => handleKetChange(e.target.value)}
              onBlur={flushKet}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              placeholder="Tambahkan keterangan transaksi..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 text-xs">
          <span className="font-mono-tabular text-slate-500">
            Saldo {formatRupiah(tx.saldo)}
          </span>
          <div className="inline-flex items-center gap-2.5">
            <RowSaveIndicator
              status={saveStatus}
              onRetry={() => onRetryRowPatch(tx.txId)}
              compact={false}
            />
            <button
              type="button"
              onClick={() => onRequestDelete(tx)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus
            </button>
          </div>
        </div>
      </div>
    );
  }
);
AdminTxMobileCard.displayName = 'AdminTxMobileCard';

export const AdminTransactionsView: React.FC<AdminTransactionsViewProps> = ({
  transaksiList,
  availablePeriodes,
  defaultPeriode,
  initialStatusFilter = 'ALL',
  masterKategori,
  masterSumberDana,
  rowSaveStatuses,
  onQueueRowPatch,
  onRetryRowPatch,
  onBulkUpdateKlasifikasi,
  onDeleteTransaksi,
}) => {
  const currentPeriode = getCurrentPeriode();
  const [periodeFilter, setPeriodeFilter] = useState<string>(defaultPeriode);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNSET' | 'SET'>(
    initialStatusFilter
  );
  const [tipeFilter, setTipeFilter] = useState<'ALL' | 'CR' | 'DB'>('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<string>('');
  const [sumberFilter, setSumberFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [sortBy, setSortBy] = useState<AdminTxSortKey>('date-desc');

  // Pagination agar rendering ratusan transaksi tetap instan
  const [page, setPage] = useState<number>(1);
  const [showAllRows, setShowAllRows] = useState<boolean>(false);

  // Bulk verification toolbar state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkKategori, setBulkKategori] = useState<string>('');
  const [bulkSumberSelect, setBulkSumberSelect] = useState<string>('');
  const [bulkSumberManual, setBulkSumberManual] = useState<string>('');
  const [bulkKeterangan, setBulkKeterangan] = useState<string>('');

  const [confirmDeleteTx, setConfirmDeleteTx] = useState<MutasiTransaksi | null>(null);
  const [deletingTx, setDeletingTx] = useState(false);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    setPage(1);
  }, [periodeFilter, statusFilter, tipeFilter, kategoriFilter, sumberFilter, deferredSearch, sortBy]);

  const activeKategori = useMemo(
    () => masterKategori.filter((k) => k.aktif),
    [masterKategori]
  );

  const kategoriCrOptions = useMemo(
    () => activeKategori.filter((k) => k.berlakuUntuk === 'Keduanya' || k.berlakuUntuk === 'CR'),
    [activeKategori]
  );
  const kategoriDbOptions = useMemo(
    () => activeKategori.filter((k) => k.berlakuUntuk === 'Keduanya' || k.berlakuUntuk === 'DB'),
    [activeKategori]
  );

  const activeSumberDana = useMemo(
    () => masterSumberDana.filter((s) => s.aktif),
    [masterSumberDana]
  );

  const activeSumberNameSet = useMemo(
    () => new Set(activeSumberDana.map((s) => s.namaSumber.trim())),
    [activeSumberDana]
  );

  // Gabungkan master sumber + sumber manual unik yang ada di transaksi untuk opsi filter
  const allSumberFilterOptions = useMemo(() => {
    const set = new Set<string>(masterSumberDana.map((s) => s.namaSumber));
    transaksiList.forEach((tx) => {
      if (tx.sumberDana.trim()) set.add(tx.sumberDana.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [masterSumberDana, transaksiList]);

  // Hitung status antrean simpan latar belakang
  const bgQueueStats = useMemo(() => {
    let saving = 0;
    let saved = 0;
    let error = 0;
    Object.values(rowSaveStatuses).forEach((st) => {
      if (st === 'saving') saving++;
      else if (st === 'saved') saved++;
      else if (st === 'error') error++;
    });
    return { saving, saved, error };
  }, [rowSaveStatuses]);

  // Rekap jumlah & nominal terverifikasi vs belum diverifikasi (Kredit & Debit) pada periode terpilih
  const verifSummary = useMemo(() => {
    const base = periodeFilter
      ? transaksiList.filter((tx) => tx.periode === periodeFilter)
      : transaksiList;

    const s = {
      total: base.length,
      verifiedCount: 0,
      unverifiedCount: 0,
      verifiedCrCount: 0,
      verifiedCrAmount: 0,
      verifiedDbCount: 0,
      verifiedDbAmount: 0,
      unverifiedCrCount: 0,
      unverifiedCrAmount: 0,
      unverifiedDbCount: 0,
      unverifiedDbAmount: 0,
    };

    for (const tx of base) {
      const verified = isTransactionVerified(tx);
      if (verified) {
        s.verifiedCount++;
        if (tx.tipe === 'CR') {
          s.verifiedCrCount++;
          s.verifiedCrAmount += tx.nominal;
        } else {
          s.verifiedDbCount++;
          s.verifiedDbAmount += tx.nominal;
        }
      } else {
        s.unverifiedCount++;
        if (tx.tipe === 'CR') {
          s.unverifiedCrCount++;
          s.unverifiedCrAmount += tx.nominal;
        } else {
          s.unverifiedDbCount++;
          s.unverifiedDbAmount += tx.nominal;
        }
      }
    }
    return s;
  }, [transaksiList, periodeFilter]);

  const filteredList = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const filtered = transaksiList.filter((tx) => {
      const verified = isTransactionVerified(tx);
      if (periodeFilter && tx.periode !== periodeFilter) return false;
      if (tipeFilter !== 'ALL' && tx.tipe !== tipeFilter) return false;
      if (statusFilter === 'UNSET' && verified) return false;
      if (statusFilter === 'SET' && !verified) return false;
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
    statusFilter,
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

  const allVisibleSelected =
    visibleList.length > 0 && visibleList.every((tx) => selectedIds.has(tx.txId));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        visibleList.forEach((tx) => next.delete(tx.txId));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        visibleList.forEach((tx) => next.add(tx.txId));
        return next;
      });
    }
  };

  const toggleSelectOne = useCallback((txId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(txId)) next.delete(txId);
      else next.add(txId);
      return next;
    });
  }, []);

  const handleRequestDelete = useCallback((tx: MutasiTransaksi) => {
    setConfirmDeleteTx(tx);
  }, []);

  const resolvedBulkSumber =
    bulkSumberSelect === OTHER_SUMBER_VALUE
      ? bulkSumberManual.trim()
      : bulkSumberSelect;

  const canApplyBulk =
    selectedIds.size > 0 &&
    Boolean(bulkKategori || resolvedBulkSumber || bulkKeterangan.trim());

  const handleApplyBulk = () => {
    if (!canApplyBulk) return;
    onBulkUpdateKlasifikasi({
      txIds: Array.from(selectedIds),
      kategori: bulkKategori || undefined,
      sumberDana: resolvedBulkSumber || undefined,
      keterangan: bulkKeterangan.trim() || undefined,
    });
    setSelectedIds(new Set());
    setBulkKategori('');
    setBulkSumberSelect('');
    setBulkSumberManual('');
    setBulkKeterangan('');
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

  const resetAllFilters = () => {
    setPeriodeFilter(currentPeriode);
    setStatusFilter('ALL');
    setTipeFilter('ALL');
    setKategoriFilter('');
    setSumberFilter('');
    setSearchQuery('');
    setSortBy('date-desc');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Rekap Verifikasi Kredit & Debit untuk Periode Terpilih */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 divide-y md:divide-y-0 md:divide-x divide-slate-200/70">
        <div className="pt-1 md:pt-0 md:pr-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Sudah Diverifikasi (Tayang di Publik)
            </span>
            <span className="text-sm font-extrabold font-mono-tabular text-emerald-800">
              {formatNumberId(verifSummary.verifiedCount)} / {formatNumberId(verifSummary.total)} tx
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>
              CR: <strong>{formatNumberId(verifSummary.verifiedCrCount)} tx</strong> (
              <span className="font-mono-tabular font-semibold text-emerald-800">
                {formatRupiah(verifSummary.verifiedCrAmount)}
              </span>
              )
            </span>
            <span>
              DB: <strong>{formatNumberId(verifSummary.verifiedDbCount)} tx</strong> (
              <span className="font-mono-tabular font-semibold text-slate-900">
                {formatRupiah(verifSummary.verifiedDbAmount)}
              </span>
              )
            </span>
          </div>
        </div>

        <div className="pt-3 md:pt-0 md:pl-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
              <Clock className="w-4 h-4 shrink-0" />
              Belum Diverifikasi (Tersembunyi dari Publik)
            </span>
            <span className="text-sm font-extrabold font-mono-tabular text-amber-800">
              {formatNumberId(verifSummary.unverifiedCount)} tx
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>
              CR: <strong>{formatNumberId(verifSummary.unverifiedCrCount)} tx</strong> (
              <span className="font-mono-tabular font-semibold text-amber-800">
                {formatRupiah(verifSummary.unverifiedCrAmount)}
              </span>
              )
            </span>
            <span>
              DB: <strong>{formatNumberId(verifSummary.unverifiedDbCount)} tx</strong> (
              <span className="font-mono-tabular font-semibold text-amber-800">
                {formatRupiah(verifSummary.unverifiedDbAmount)}
              </span>
              )
            </span>
          </div>
        </div>
      </section>

      {/* Header & Filter Lengkap */}
      <section className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 sm:pb-5 border-b border-slate-200/70">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Verifikasi Cepat &amp; Kelola Transaksi
            </h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Perubahan kategori, sumber dana (termasuk manual <strong>Lainnya</strong>), dan{' '}
              <strong>keterangan</strong> langsung disimpan otomatis di latar belakang tanpa menunggu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {bgQueueStats.saving > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold tabular-nums">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Menyimpan {bgQueueStats.saving}...
              </span>
            )}
            {bgQueueStats.saving === 0 && bgQueueStats.saved > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Tersimpan
              </span>
            )}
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

        {/* Segmented Filter Cepat Status Verifikasi */}
        <div className="mt-4 overflow-x-auto pb-1">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
            {(
              [
                { key: 'ALL', label: `Semua (${verifSummary.total})` },
                {
                  key: 'UNSET',
                  label: `Belum Diverifikasi (${verifSummary.unverifiedCount})`,
                },
                {
                  key: 'SET',
                  label: `Sudah Diverifikasi (${verifSummary.verifiedCount})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  statusFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mt-4">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari uraian, keterangan, FT Number, nominal..."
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

          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            aria-label="Filter kategori"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="">Semua Kategori</option>
            <option value="__UNSET__">Belum Diverifikasi</option>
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
            {allSumberFilterOptions.map((nama) => (
              <option key={nama} value={nama}>
                {nama}
              </option>
            ))}
          </select>

          <div className="relative sm:col-span-2">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as AdminTxSortKey)}
              aria-label="Urutkan transaksi"
              className="w-full min-w-0 pl-8 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="date-desc">Urut: Tanggal Terbaru</option>
              <option value="date-asc">Urut: Tanggal Terlama</option>
              <option value="nominal-desc">Urut: Nominal Terbesar</option>
              <option value="nominal-asc">Urut: Nominal Terkecil</option>
              <option value="sumber-asc">Urut: Sumber Dana (A-Z)</option>
              <option value="kategori-asc">Urut: Kategori (A-Z)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Toolbar Verifikasi Massal (Non-Blocking) */}
      {selectedIds.size > 0 && (
        <section className="glass-panel rounded-2xl p-4 border-emerald-300/80 bg-emerald-50/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-950 tabular-nums">
              {formatNumberId(selectedIds.size)} transaksi dipilih untuk verifikasi massal
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Batalkan Pilihan
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-center">
            <select
              value={bulkKategori}
              onChange={(e) => setBulkKategori(e.target.value)}
              aria-label="Pilih kategori massal"
              className="w-full px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
            >
              <option value="">-- Kategori (Verifikasi) --</option>
              {activeKategori.map((k) => (
                <option key={k.idKategori} value={k.namaKategori}>
                  {k.namaKategori} ({k.berlakuUntuk})
                </option>
              ))}
            </select>

            <div className="space-y-1.5">
              <select
                value={bulkSumberSelect}
                onChange={(e) => setBulkSumberSelect(e.target.value)}
                aria-label="Pilih sumber dana massal (khusus CR)"
                className="w-full px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
              >
                <option value="">-- Sumber Dana (CR) --</option>
                {activeSumberDana.map((s) => (
                  <option key={s.idSumber} value={s.namaSumber}>
                    {s.namaSumber}
                  </option>
                ))}
                <option value={OTHER_SUMBER_VALUE}>Lainnya (Input Manual)...</option>
              </select>
              {bulkSumberSelect === OTHER_SUMBER_VALUE && (
                <input
                  type="text"
                  value={bulkSumberManual}
                  onChange={(e) => setBulkSumberManual(e.target.value)}
                  placeholder="Ketik sumber dana manual..."
                  className="w-full px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
                />
              )}
            </div>

            <input
              type="text"
              value={bulkKeterangan}
              onChange={(e) => setBulkKeterangan(e.target.value)}
              placeholder="Keterangan massal (opsional)..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
            />

            <button
              type="button"
              onClick={handleApplyBulk}
              disabled={!canApplyBulk}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Terapkan ke {formatNumberId(selectedIds.size)} Baris
            </button>
          </div>
        </section>
      )}

      {/* Daftar Edit & Verifikasi: Desktop Table + Mobile Card List */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {statusFilter === 'UNSET'
              ? 'Semua transaksi pada periode ini sudah diverifikasi.'
              : 'Tidak ada transaksi yang cocok dengan filter saat ini.'}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                    <th className="py-3.5 pl-4 pr-2 w-9">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        aria-label="Pilih semua transaksi di halaman ini"
                        className="text-slate-500 hover:text-emerald-700 cursor-pointer"
                      >
                        {allVisibleSelected ? (
                          <CheckSquare className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="py-3.5 px-2.5">Tanggal</th>
                    <th className="py-3.5 px-2.5">Uraian Bank</th>
                    <th className="py-3.5 px-2.5 text-right">Nominal</th>
                    <th className="py-3.5 px-2.5">Kategori (Verifikasi)</th>
                    <th className="py-3.5 px-2.5">Sumber Dana (CR)</th>
                    <th className="py-3.5 px-2.5">Keterangan</th>
                    <th className="py-3.5 pl-2 pr-4 text-right">Status / Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {visibleList.map((tx) => (
                    <AdminTxDesktopRow
                      key={tx.txId}
                      tx={tx}
                      isChecked={selectedIds.has(tx.txId)}
                      saveStatus={rowSaveStatuses[tx.txId]}
                      kategoriOptions={tx.tipe === 'CR' ? kategoriCrOptions : kategoriDbOptions}
                      activeSumberDana={activeSumberDana}
                      activeSumberNameSet={activeSumberNameSet}
                      onToggleSelect={toggleSelectOne}
                      onQueueRowPatch={onQueueRowPatch}
                      onRetryRowPatch={onRetryRowPatch}
                      onRequestDelete={handleRequestDelete}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden">
              <div className="px-4 py-3 border-b border-slate-200/70 bg-slate-50/80 flex items-center justify-between text-xs">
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
                  Pilih Halaman ({formatNumberId(visibleList.length)})
                </button>
                <span className="text-slate-500">Simpan otomatis di background</span>
              </div>

              <div className="divide-y divide-slate-200/70">
                {visibleList.map((tx) => (
                  <AdminTxMobileCard
                    key={tx.txId}
                    tx={tx}
                    isChecked={selectedIds.has(tx.txId)}
                    saveStatus={rowSaveStatuses[tx.txId]}
                    kategoriOptions={tx.tipe === 'CR' ? kategoriCrOptions : kategoriDbOptions}
                    activeSumberDana={activeSumberDana}
                    activeSumberNameSet={activeSumberNameSet}
                    onToggleSelect={toggleSelectOne}
                    onQueueRowPatch={onQueueRowPatch}
                    onRetryRowPatch={onRetryRowPatch}
                    onRequestDelete={handleRequestDelete}
                  />
                ))}
              </div>
            </div>

            {/* Bar Pagination Ringan */}
            {filteredList.length > PAGE_SIZE && (
              <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200/70 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-slate-600 tabular-nums">
                  {showAllRows ? (
                    <>
                      Menampilkan seluruh{' '}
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
                      </strong>{' '}
                      transaksi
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
                    {showAllRows ? `Mode Halaman (${PAGE_SIZE}/hal)` : 'Tampilkan Semua'}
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

      {/* Modal Konfirmasi Hapus Transaksi */}
      {confirmDeleteTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel rounded-3xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">Hapus Transaksi Ini?</h3>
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
