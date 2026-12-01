import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Save,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import {
  CollapsibleFilterPanel,
  buildKategoriCheckboxOptions,
  type CheckboxOption,
} from './CollapsibleFilterPanel';
import { PeriodPickerBar } from './PeriodPickerBar';
import { getBadgeColorStyle } from '../config/appConfig';
import type {
  MasterKategori,
  MasterSumberDana,
  MutasiTransaksi,
  RowSaveStatus,
  StatusKlasifikasi,
} from '../types/kafalah';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  formatTanggalDisplay,
  getCurrentPeriode,
  isTransactionIgnored,
  isTransactionPending,
  isTransactionVerified,
  UNSET_SUMBER_LABEL,
} from '../utils/formatters';

type AdminTxSortKey =
  | 'date-desc'
  | 'date-asc'
  | 'nominal-desc'
  | 'nominal-asc'
  | 'sumber-asc'
  | 'kategori-asc';

type AdminStatusFilterKey = 'ALL' | 'UNSET' | 'SET' | 'IGNORED';

const OTHER_SUMBER_VALUE = '__OTHER__';
const PAGE_SIZE = 40;

export interface AdminTxPatchPayload {
  kategori?: string;
  sumberDana?: string;
  keterangan?: string;
  statusKlasifikasi?: StatusKlasifikasi;
}

interface AdminTransactionsViewProps {
  transaksiList: MutasiTransaksi[];
  availablePeriodes: string[];
  defaultPeriode: string;
  statusJumpRequest?: { status: 'UNSET' | 'IGNORED'; seq: number } | null;
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
  rowSaveStatuses: Record<string, RowSaveStatus>;
  onQueueRowPatch: (txId: string, patch: AdminTxPatchPayload) => void;
  onRetryRowPatch: (txId: string) => void;
  onBulkUpdateKlasifikasi: (params: {
    txIds: string[];
    kategori?: string;
    sumberDana?: string;
    keterangan?: string;
    statusKlasifikasi?: StatusKlasifikasi;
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
        {!compact && <span>Menyimpan...</span>}
      </span>
    );
  }

  if (status === 'saved') {
    return (
      <span
        title="Tersimpan ke basis data"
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

interface AutoGrowTextareaProps {
  value: string;
  onChange: (val: string) => void;
  onBlur: () => void;
  placeholder: string;
  ariaLabel: string;
  className?: string;
}

/**
 * Kotak teks yang menyesuaikan tinggi otomatis agar keterangan panjang selalu tampil penuh
 * tanpa terpotong ke samping.
 */
const AutoGrowTextarea: React.FC<AutoGrowTextareaProps> = ({
  value,
  onChange,
  onBlur,
  placeholder,
  ariaLabel,
  className = '',
}) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 36)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={`resize-none overflow-hidden whitespace-pre-wrap break-words leading-snug ${className}`}
    />
  );
};

interface AdminTxRowProps {
  tx: MutasiTransaksi;
  isChecked: boolean;
  saveStatus?: RowSaveStatus;
  kategoriOptions: MasterKategori[];
  categoryColorMap: Map<string, string>;
  activeSumberDana: MasterSumberDana[];
  activeSumberNameSet: Set<string>;
  onToggleSelect: (txId: string) => void;
  onQueueRowPatch: (txId: string, patch: AdminTxPatchPayload) => void;
  onRetryRowPatch: (txId: string) => void;
  onRequestDelete: (tx: MutasiTransaksi) => void;
}

const AdminTxDesktopRow: React.FC<AdminTxRowProps> = React.memo(
  ({
    tx,
    isChecked,
    saveStatus,
    kategoriOptions,
    categoryColorMap,
    activeSumberDana,
    activeSumberNameSet,
    onToggleSelect,
    onQueueRowPatch,
    onRetryRowPatch,
    onRequestDelete,
  }) => {
    const ignored = isTransactionIgnored(tx);
    const verified = isTransactionVerified(tx);
    const tone: 'light' | 'dark' = tx.tipe === 'CR' ? 'light' : 'dark';
    const selectedBadgeStyle = tx.kategori
      ? getBadgeColorStyle(
          categoryColorMap.get(tx.kategori) ||
            (tone === 'light' ? 'light-mint' : 'dark-emerald'),
          tone
        )
      : null;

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

    const handleKategoriChange = (val: string) => {
      onQueueRowPatch(tx.txId, {
        kategori: val,
        statusKlasifikasi: val.trim() !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi',
      });
    };

    const handleIgnoreToggle = () => {
      if (ignored) {
        onQueueRowPatch(tx.txId, {
          kategori: '',
          statusKlasifikasi: 'Belum Diverifikasi',
        });
      } else {
        onQueueRowPatch(tx.txId, {
          kategori: '',
          statusKlasifikasi: 'Diabaikan',
        });
      }
    };

    const selectSumberValue = manualSumberMode
      ? OTHER_SUMBER_VALUE
      : activeSumberNameSet.has(tx.sumberDana)
        ? tx.sumberDana
        : tx.sumberDana
          ? OTHER_SUMBER_VALUE
          : '';

    const isMasuk = tx.tipe === 'CR';

    return (
      <tr
        className={`border-l-4 transition-colors ${
          ignored
            ? 'border-l-slate-300 bg-slate-100/55 hover:bg-slate-100/80'
            : isMasuk
              ? isChecked
                ? 'border-l-emerald-600 bg-emerald-100/60'
                : 'border-l-emerald-500 bg-emerald-50/25 hover:bg-emerald-50/50'
              : isChecked
                ? 'border-l-rose-600 bg-rose-100/60'
                : 'border-l-rose-500 bg-rose-50/25 hover:bg-rose-50/50'
        }`}
      >
        <td className="py-3 pl-3.5 pr-2 align-top">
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

        <td className="py-3 px-2.5 align-top min-w-[270px]">
          <p
            className={`font-medium leading-relaxed whitespace-pre-wrap break-words ${
              ignored ? 'text-slate-500 line-through decoration-rose-300' : 'text-slate-800'
            }`}
          >
            {tx.deskripsi}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] mt-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold ${
                ignored
                  ? 'bg-slate-200/80 text-slate-600'
                  : verified
                    ? 'bg-emerald-100/80 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
              }`}
            >
              {ignored
                ? 'Diabaikan'
                : verified
                  ? 'Terverifikasi'
                  : 'Menunggu Verifikasi'}
            </span>
            <span className="font-mono-tabular text-slate-400">
              {tx.ftNumber || 'Otomatis Bank'}
            </span>
          </div>
        </td>

        <td className="py-3 px-2.5 align-top text-right whitespace-nowrap">
          <div className="flex items-center justify-end gap-1.5 mb-1">
            <span
              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                ignored
                  ? 'bg-slate-100 text-slate-500 border-slate-200'
                  : isMasuk
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-rose-100 text-rose-800 border-rose-200'
              }`}
            >
              {isMasuk ? (
                <>
                  <ArrowDownLeft className="w-3 h-3 stroke-[2.5]" />
                  MASUK
                </>
              ) : (
                <>
                  <ArrowUpRight className="w-3 h-3 stroke-[2.5]" />
                  KELUAR
                </>
              )}
            </span>
          </div>
          <div
            className={`font-mono-tabular font-extrabold text-sm ${
              ignored
                ? 'text-slate-400 line-through'
                : isMasuk
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            {isMasuk ? '+ ' : '- '}
            {formatRupiah(tx.nominal)}
          </div>
          <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
            Saldo {formatRupiah(tx.saldo)}
          </div>
        </td>

        <td className="py-3 px-2.5 align-top min-w-[190px] space-y-1.5">
          {selectedBadgeStyle && (
            <div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${selectedBadgeStyle.pillClass}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${selectedBadgeStyle.dotClass}`}
                />
                {tx.kategori}
              </span>
            </div>
          )}
          <select
            value={tx.kategori}
            onChange={(e) => handleKategoriChange(e.target.value)}
            aria-label={`Kategori transaksi ${tx.txId}`}
            className={`w-full px-2.5 py-2 rounded-xl bg-white border text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
              ignored
                ? 'border-rose-200 bg-rose-50/40 text-slate-500'
                : verified
                  ? 'border-emerald-200'
                  : 'border-amber-300 bg-amber-50/40'
            }`}
          >
            <option value="">
              {ignored ? '-- Diabaikan (Pilih untuk Verifikasi) --' : '-- Pilih Kategori --'}
            </option>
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

        <td className="py-3 px-2.5 align-top min-w-[180px]">
          {tx.tipe === 'CR' ? (
            <div className="space-y-1.5">
              <select
                value={selectSumberValue}
                onChange={(e) => handleSumberSelectChange(e.target.value)}
                aria-label={`Sumber dana transaksi ${tx.txId}`}
                className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                <option value="">-- Opsional (Boleh Kosong) --</option>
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
              Khusus Dana Masuk
            </span>
          )}
        </td>

        <td className="py-3 px-2.5 align-top min-w-[210px]">
          <AutoGrowTextarea
            value={ketInput}
            onChange={handleKetChange}
            onBlur={flushKet}
            placeholder="Catatan manual lengkap..."
            ariaLabel={`Keterangan transaksi ${tx.txId}`}
            className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </td>

        <td className="py-3 pl-2 pr-4 align-top text-right whitespace-nowrap">
          <div className="inline-flex items-center justify-end gap-1">
            <RowSaveIndicator
              status={saveStatus}
              onRetry={() => onRetryRowPatch(tx.txId)}
              compact={true}
            />
            <button
              type="button"
              onClick={handleIgnoreToggle}
              title={
                ignored
                  ? 'Pulihkan ke daftar verifikasi'
                  : 'Tolak / abaikan dari verifikasi (tidak tayang di publik)'
              }
              aria-label={
                ignored
                  ? `Pulihkan transaksi ${tx.txId}`
                  : `Tolak atau abaikan transaksi ${tx.txId}`
              }
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                ignored
                  ? 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                  : 'text-slate-500 hover:text-amber-800 hover:bg-amber-50'
              }`}
            >
              {ignored ? (
                <>
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Pulihkan</span>
                </>
              ) : (
                <>
                  <Ban className="w-3.5 h-3.5" />
                  <span>Abaikan</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(tx)}
              title="Hapus permanen transaksi"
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
    categoryColorMap,
    activeSumberDana,
    activeSumberNameSet,
    onToggleSelect,
    onQueueRowPatch,
    onRetryRowPatch,
    onRequestDelete,
  }) => {
    const ignored = isTransactionIgnored(tx);
    const verified = isTransactionVerified(tx);
    const tone: 'light' | 'dark' = tx.tipe === 'CR' ? 'light' : 'dark';
    const selectedBadgeStyle = tx.kategori
      ? getBadgeColorStyle(
          categoryColorMap.get(tx.kategori) ||
            (tone === 'light' ? 'light-mint' : 'dark-emerald'),
          tone
        )
      : null;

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

    const handleKategoriChange = (val: string) => {
      onQueueRowPatch(tx.txId, {
        kategori: val,
        statusKlasifikasi: val.trim() !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi',
      });
    };

    const handleIgnoreToggle = () => {
      if (ignored) {
        onQueueRowPatch(tx.txId, {
          kategori: '',
          statusKlasifikasi: 'Belum Diverifikasi',
        });
      } else {
        onQueueRowPatch(tx.txId, {
          kategori: '',
          statusKlasifikasi: 'Diabaikan',
        });
      }
    };

    const selectSumberValue = manualSumberMode
      ? OTHER_SUMBER_VALUE
      : activeSumberNameSet.has(tx.sumberDana)
        ? tx.sumberDana
        : tx.sumberDana
          ? OTHER_SUMBER_VALUE
          : '';

    const isMasuk = tx.tipe === 'CR';

    return (
      <div
        className={`p-4 space-y-3 border-l-4 ${
          ignored
            ? 'border-l-slate-300 bg-slate-100/55'
            : isMasuk
              ? isChecked
                ? 'border-l-emerald-600 bg-emerald-100/50'
                : 'border-l-emerald-500 bg-emerald-50/25'
              : isChecked
                ? 'border-l-rose-600 bg-rose-100/50'
                : 'border-l-rose-500 bg-rose-50/25'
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
            <div className="min-w-0 text-xs space-y-1">
              <div className="font-semibold text-slate-700 tabular-nums">
                {formatTanggalDisplay(tx.tanggal)}{' '}
                <span className="font-mono-tabular text-slate-400 font-normal">
                  {tx.jam}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                    ignored
                      ? 'bg-slate-100 text-slate-500 border-slate-200'
                      : isMasuk
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-rose-100 text-rose-800 border-rose-200'
                  }`}
                >
                  {isMasuk ? (
                    <>
                      <ArrowDownLeft className="w-3 h-3 stroke-[2.5]" />
                      MASUK
                    </>
                  ) : (
                    <>
                      <ArrowUpRight className="w-3 h-3 stroke-[2.5]" />
                      KELUAR
                    </>
                  )}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    ignored
                      ? 'bg-slate-200/80 text-slate-600'
                      : verified
                        ? 'bg-emerald-100/80 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {ignored ? 'Diabaikan' : verified ? 'Terverifikasi' : 'Menunggu'}
                </span>
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div
              className={`text-sm font-extrabold font-mono-tabular ${
                ignored
                  ? 'text-slate-400 line-through'
                  : isMasuk
                    ? 'text-emerald-700'
                    : 'text-rose-700'
              }`}
            >
              {isMasuk ? '+ ' : '- '}
              {formatRupiah(tx.nominal)}
            </div>
          </div>
        </div>

        <p
          className={`text-xs font-medium leading-relaxed whitespace-pre-wrap break-words ${
            ignored ? 'text-slate-500 line-through decoration-rose-300' : 'text-slate-800'
          }`}
        >
          {tx.deskripsi}
        </p>

        <div className="grid grid-cols-1 gap-2.5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-semibold text-slate-500">
                Kategori (Otomatis Verifikasi)
              </label>
              {selectedBadgeStyle && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${selectedBadgeStyle.pillClass}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${selectedBadgeStyle.dotClass}`}
                  />
                  {tx.kategori}
                </span>
              )}
            </div>
            <select
              value={tx.kategori}
              onChange={(e) => handleKategoriChange(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl bg-white border text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                ignored
                  ? 'border-rose-200 bg-rose-50/40'
                  : verified
                    ? 'border-emerald-200'
                    : 'border-amber-300 bg-amber-50/40'
              }`}
            >
              <option value="">
                {ignored ? '-- Diabaikan (Pilih untuk Verifikasi) --' : '-- Pilih Kategori --'}
              </option>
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
                Sumber Dana (Opsional · Boleh Kosong)
              </label>
              <select
                value={selectSumberValue}
                onChange={(e) => handleSumberSelectChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="">-- Opsional (Boleh Kosong) --</option>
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
              Keterangan Manual (Tampil Lengkap)
            </label>
            <AutoGrowTextarea
              value={ketInput}
              onChange={handleKetChange}
              onBlur={flushKet}
              placeholder="Tambahkan keterangan transaksi lengkap..."
              ariaLabel={`Keterangan transaksi ${tx.txId}`}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="font-mono-tabular text-slate-500">
            Saldo {formatRupiah(tx.saldo)}
          </span>
          <div className="inline-flex items-center gap-2">
            <RowSaveIndicator
              status={saveStatus}
              onRetry={() => onRetryRowPatch(tx.txId)}
              compact={false}
            />
            <button
              type="button"
              onClick={handleIgnoreToggle}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                ignored
                  ? 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                  : 'text-amber-800 hover:bg-amber-50'
              }`}
            >
              {ignored ? (
                <>
                  <Undo2 className="w-3.5 h-3.5" />
                  Pulihkan
                </>
              ) : (
                <>
                  <Ban className="w-3.5 h-3.5" />
                  Abaikan
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(tx)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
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
  statusJumpRequest = null,
  masterKategori,
  masterSumberDana,
  rowSaveStatuses,
  onQueueRowPatch,
  onRetryRowPatch,
  onBulkUpdateKlasifikasi,
  onDeleteTransaksi,
}) => {
  const currentPeriode = getCurrentPeriode();

  // Semua filter & urutan dipertahankan otomatis saat berpindah-pindah tab
  const [periodeFilter, setPeriodeFilter] = useTabPersistentState<string>(
    'admin-tx:periode',
    defaultPeriode
  );
  const [statusFilter, setStatusFilter] = useTabPersistentState<AdminStatusFilterKey>(
    'admin-tx:status',
    'ALL'
  );
  const [tipeFilter, setTipeFilter] = useTabPersistentState<'ALL' | 'CR' | 'DB'>(
    'admin-tx:tipe',
    'ALL'
  );
  const [selectedKategoriList, setSelectedKategoriList] = useTabPersistentState<string[]>(
    'admin-tx:kategoriList',
    []
  );
  const [selectedSumberList, setSelectedSumberList] = useTabPersistentState<string[]>(
    'admin-tx:sumberList',
    []
  );
  const [searchQuery, setSearchQuery] = useTabPersistentState<string>(
    'admin-tx:search',
    ''
  );
  const deferredSearch = useDeferredValue(searchQuery);
  const [sortBy, setSortBy] = useTabPersistentState<AdminTxSortKey>(
    'admin-tx:sort',
    'date-desc'
  );
  const [page, setPage] = useTabPersistentState<number>('admin-tx:page', 1);
  const [showAllRows, setShowAllRows] = useTabPersistentState<boolean>(
    'admin-tx:showAll',
    false
  );

  // Hanya terapkan loncat status bila dipicu oleh tombol pintas eksplisit
  const lastAppliedJumpSeqRef = useRef<number>(statusJumpRequest?.seq ?? 0);
  useEffect(() => {
    if (statusJumpRequest && statusJumpRequest.seq !== lastAppliedJumpSeqRef.current) {
      lastAppliedJumpSeqRef.current = statusJumpRequest.seq;
      setStatusFilter(statusJumpRequest.status);
      setPage(1);
    }
  }, [statusJumpRequest, setStatusFilter, setPage]);

  // Reset halaman hanya ketika pengguna mengubah filter (bukan saat remount tab)
  const filterSignature = `${periodeFilter}|${statusFilter}|${tipeFilter}|${selectedKategoriList.join(',')}|${selectedSumberList.join(',')}|${deferredSearch}|${sortBy}`;
  const prevFilterSigRef = useRef<string>(filterSignature);
  useEffect(() => {
    if (prevFilterSigRef.current !== filterSignature) {
      prevFilterSigRef.current = filterSignature;
      setPage(1);
    }
  }, [filterSignature, setPage]);

  // Toolbar aksi massal
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkKategori, setBulkKategori] = useState<string>('');
  const [bulkSumberSelect, setBulkSumberSelect] = useState<string>('');
  const [bulkSumberManual, setBulkSumberManual] = useState<string>('');
  const [bulkKeterangan, setBulkKeterangan] = useState<string>('');

  const [confirmDeleteTx, setConfirmDeleteTx] = useState<MutasiTransaksi | null>(null);
  const [deletingTx, setDeletingTx] = useState(false);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    masterKategori.forEach((k) => map.set(k.namaKategori, k.warnaBadge));
    return map;
  }, [masterKategori]);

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
      { value: '__UNSET__', label: 'Tanpa Kategori' },
      ...buildKategoriCheckboxOptions([...orderedMaster, ...extra], masterKategori),
    ];
  }, [masterKategori, transaksiList]);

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

  // Rekap lengkap 3 status: Sudah Diverifikasi, Belum Diverifikasi, dan Ditolak/Diabaikan (CR & DB)
  const verifSummary = useMemo(() => {
    const base = periodeFilter
      ? transaksiList.filter((tx) => tx.periode === periodeFilter)
      : transaksiList;

    const s = {
      total: base.length,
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
    };

    for (const tx of base) {
      if (isTransactionIgnored(tx)) {
        s.ignoredCount++;
        if (tx.tipe === 'CR') {
          s.ignoredCrCount++;
          s.ignoredCrAmount += tx.nominal;
        } else {
          s.ignoredDbCount++;
          s.ignoredDbAmount += tx.nominal;
        }
      } else if (isTransactionVerified(tx)) {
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
      const ignored = isTransactionIgnored(tx);
      const pending = isTransactionPending(tx);

      if (periodeFilter && tx.periode !== periodeFilter) return false;
      if (tipeFilter !== 'ALL' && tx.tipe !== tipeFilter) return false;
      if (statusFilter === 'UNSET' && !pending) return false;
      if (statusFilter === 'SET' && !verified) return false;
      if (statusFilter === 'IGNORED' && !ignored) return false;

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
    statusFilter,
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
      statusKlasifikasi: bulkKategori ? 'Sudah Diverifikasi' : undefined,
    });
    setSelectedIds(new Set());
    setBulkKategori('');
    setBulkSumberSelect('');
    setBulkSumberManual('');
    setBulkKeterangan('');
  };

  const handleBulkIgnore = () => {
    if (selectedIds.size === 0) return;
    onBulkUpdateKlasifikasi({
      txIds: Array.from(selectedIds),
      kategori: '',
      statusKlasifikasi: 'Diabaikan',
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

  const activeFilterCount =
    (periodeFilter !== currentPeriode ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (tipeFilter !== 'ALL' ? 1 : 0) +
    selectedKategoriList.length +
    selectedSumberList.length +
    (searchQuery.trim() !== '' ? 1 : 0) +
    (sortBy !== 'date-desc' ? 1 : 0);

  const resetAllFilters = () => {
    setPeriodeFilter(currentPeriode);
    setStatusFilter('ALL');
    setTipeFilter('ALL');
    setSelectedKategoriList([]);
    setSelectedSumberList([]);
    setSearchQuery('');
    setSortBy('date-desc');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header Terpadu: Judul + Pemilih Bulan Modern + Tab Status Verifikasi */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Verifikasi &amp; Kelola Mutasi
            </h1>
            {bgQueueStats.saving > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold tabular-nums">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Menyimpan {bgQueueStats.saving}...
              </span>
            )}
            {bgQueueStats.saving === 0 && bgQueueStats.saved > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Tersimpan
              </span>
            )}
          </div>

          <PeriodPickerBar
            value={periodeFilter}
            availablePeriodes={availablePeriodes}
            onChange={setPeriodeFilter}
            variant="light"
            align="right"
          />
        </div>

        {/* 4 Kartu Tab Status Verifikasi (Terpadu & Tanpa Duplikasi) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white/80 text-slate-800 border-slate-200/80 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-xs font-bold">Semua Mutasi</span>
              <span className="text-sm font-extrabold font-mono-tabular">
                {formatNumberId(verifSummary.total)}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 tabular-nums ${
                statusFilter === 'ALL' ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              {formatPeriodeLabel(periodeFilter)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'UNSET' ? 'ALL' : 'UNSET'))}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              statusFilter === 'UNSET'
                ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400'
                : 'bg-white/80 border-slate-200/80 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-900">
                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                Menunggu
              </span>
              <span className="text-sm font-extrabold font-mono-tabular text-amber-800">
                {formatNumberId(verifSummary.unverifiedCount)}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 mt-1 tabular-nums truncate">
              <span className="text-emerald-700 font-semibold">
                +{formatNumberId(verifSummary.unverifiedCrCount)}
              </span>{' '}
              masuk ·{' '}
              <span className="text-rose-700 font-semibold">
                -{formatNumberId(verifSummary.unverifiedDbCount)}
              </span>{' '}
              keluar
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'SET' ? 'ALL' : 'SET'))}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              statusFilter === 'SET'
                ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400'
                : 'bg-white/80 border-slate-200/80 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Terverifikasi
              </span>
              <span className="text-sm font-extrabold font-mono-tabular text-emerald-800">
                {formatNumberId(verifSummary.verifiedCount)}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 mt-1 tabular-nums truncate">
              <span className="text-emerald-700 font-semibold">
                +{formatNumberId(verifSummary.verifiedCrCount)}
              </span>{' '}
              masuk ·{' '}
              <span className="text-rose-700 font-semibold">
                -{formatNumberId(verifSummary.verifiedDbCount)}
              </span>{' '}
              keluar
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'IGNORED' ? 'ALL' : 'IGNORED'))}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              statusFilter === 'IGNORED'
                ? 'bg-rose-50 border-rose-400 ring-1 ring-rose-400'
                : 'bg-white/80 border-slate-200/80 hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-900">
                <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                Diabaikan
              </span>
              <span className="text-sm font-extrabold font-mono-tabular text-rose-800">
                {formatNumberId(verifSummary.ignoredCount)}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 mt-1 tabular-nums truncate">
              {formatNumberId(verifSummary.ignoredCrCount)} masuk ·{' '}
              {formatNumberId(verifSummary.ignoredDbCount)} keluar
            </div>
          </button>
        </div>
      </section>

      {/* Panel Filter Lipat + Tombol Cepat Semua/Masuk/Keluar */}
      <CollapsibleFilterPanel
        storageKey="admin-tx"
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Cari uraian, keterangan, nomor referensi, atau nominal..."
        topRightSlot={
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-bold">
            {(
              [
                { value: 'ALL', label: 'Semua', active: 'bg-white text-slate-900 shadow-2xs' },
                {
                  value: 'CR',
                  label: 'Masuk',
                  active: 'bg-emerald-600 text-white shadow-2xs',
                },
                {
                  value: 'DB',
                  label: 'Keluar',
                  active: 'bg-rose-600 text-white shadow-2xs',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTipeFilter(opt.value)}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  tipeFilter === opt.value
                    ? opt.active
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
        sortLabel="Urutkan Transaksi"
        sortValue={sortBy}
        onSortChange={(val) => setSortBy(val as AdminTxSortKey)}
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
        onResetFilters={resetAllFilters}
        resultSummary={
          <span className="tabular-nums">
            Periode:{' '}
            <strong className="text-slate-800">
              {periodeFilter ? formatPeriodeLabel(periodeFilter) : 'Semua Bulan'}
            </strong>{' '}
            · <strong className="text-slate-900">{formatNumberId(filteredList.length)}</strong>{' '}
            transaksi ditampilkan
          </span>
        }
      />

      {/* Bilah Verifikasi / Tolak Massal (Berjalan di Latar Belakang) */}
      {selectedIds.size > 0 && (
        <section className="glass-panel rounded-2xl p-4 border-emerald-300/80 bg-emerald-50/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-950 tabular-nums">
              {formatNumberId(selectedIds.size)} transaksi dipilih untuk aksi massal
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Batalkan Pilihan
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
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
                aria-label="Pilih sumber dana massal (opsional)"
                className="w-full px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
              >
                <option value="">-- Sumber Dana (Opsional) --</option>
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
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Terapkan ({formatNumberId(selectedIds.size)})
            </button>

            <button
              type="button"
              onClick={handleBulkIgnore}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Ban className="w-3.5 h-3.5" />
              Abaikan / Tolak ({formatNumberId(selectedIds.size)})
            </button>
          </div>
        </section>
      )}

      {/* Daftar Edit & Verifikasi: Tabel Desktop + Kartu Mobile */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {statusFilter === 'UNSET'
              ? 'Semua transaksi pada periode ini sudah diproses (diverifikasi atau diabaikan).'
              : statusFilter === 'IGNORED'
                ? 'Tidak ada transaksi yang ditolak atau diabaikan pada filter ini.'
                : 'Tidak ada transaksi yang cocok dengan filter saat ini.'}
          </div>
        ) : (
          <>
            {/* Tabel Desktop */}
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
                    <th className="py-3.5 px-2.5">Uraian Bank (Lengkap)</th>
                    <th className="py-3.5 px-2.5 text-right">Nominal</th>
                    <th className="py-3.5 px-2.5">Kategori (Verifikasi)</th>
                    <th className="py-3.5 px-2.5">Sumber Dana (Opsional · CR)</th>
                    <th className="py-3.5 px-2.5">Keterangan (Lengkap)</th>
                    <th className="py-3.5 pl-2 pr-4 text-right">Aksi</th>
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
                      categoryColorMap={categoryColorMap}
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

            {/* Kartu Mobile */}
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
                <span className="text-slate-500">Simpan otomatis di latar belakang</span>
              </div>

              <div className="divide-y divide-slate-200/70">
                {visibleList.map((tx) => (
                  <AdminTxMobileCard
                    key={tx.txId}
                    tx={tx}
                    isChecked={selectedIds.has(tx.txId)}
                    saveStatus={rowSaveStatuses[tx.txId]}
                    kategoriOptions={tx.tipe === 'CR' ? kategoriCrOptions : kategoriDbOptions}
                    categoryColorMap={categoryColorMap}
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

            {/* Bilah Navigasi Halaman Ringan */}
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
            <p className="text-sm text-slate-600 mt-2 leading-relaxed whitespace-pre-wrap break-words">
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
