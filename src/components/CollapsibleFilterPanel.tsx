import React from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { getBadgeColorStyle } from '../config/appConfig';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import type { MasterKategori } from '../types/kafalah';

export interface SegmentedOption {
  value: string;
  label: string;
  count?: number;
  activeClass?: string;
}

export interface SegmentedGroup {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SegmentedOption[];
}

export interface CheckboxOption {
  value: string;
  label: string;
  badgeColorKey?: string;
  badgeTone?: 'light' | 'dark';
}

interface CollapsibleFilterPanelProps {
  /** Kunci unik agar status buka/tutup panel tersimpan saat berpindah tab */
  storageKey: string;
  /** Kata kunci pencarian */
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  /** Grup pilihan cepat berbentuk tombol radio/segmen (tanpa dropdown untuk 2-4 opsi) */
  segmentedGroups?: SegmentedGroup[];
  /** Daftar kotak centang Sumber Dana (multi-pilih langsung) */
  sumberOptions?: CheckboxOption[];
  selectedSumber?: string[];
  onChangeSelectedSumber?: (next: string[]) => void;
  /** Daftar kotak centang Kategori (multi-pilih langsung dengan preview warna) */
  kategoriOptions?: CheckboxOption[];
  selectedKategori?: string[];
  onChangeSelectedKategori?: (next: string[]) => void;
  /** Pilihan urutan (jika <= 4 opsi tampil sebagai tombol radio, selainnya select rapi) */
  sortLabel?: string;
  sortValue?: string;
  onSortChange?: (val: string) => void;
  sortOptions?: Array<{ value: string; label: string }>;
  /** Jumlah filter aktif saat ini (untuk lencana indikator saat panel tertutup) */
  activeFilterCount: number;
  /** Fungsi atur ulang seluruh filter ke bawaan */
  onResetFilters: () => void;
  /** Konten tambahan opsional di sisi kanan baris atas (mis. pemilih periode) */
  topRightSlot?: React.ReactNode;
  /** Ringkasan hasil di bawah baris atas */
  resultSummary?: React.ReactNode;
}

export function buildKategoriCheckboxOptions(
  kategoriNames: string[],
  masterKategori: MasterKategori[]
): CheckboxOption[] {
  const map = new Map<string, MasterKategori>();
  for (const k of masterKategori) {
    map.set(k.namaKategori, k);
  }
  return kategoriNames.map((name) => {
    const meta = map.get(name);
    const tone: 'light' | 'dark' = meta?.berlakuUntuk === 'DB' ? 'dark' : 'light';
    return {
      value: name,
      label: name,
      badgeColorKey: meta?.warnaBadge,
      badgeTone: tone,
    };
  });
}

export const CollapsibleFilterPanel: React.FC<CollapsibleFilterPanelProps> = ({
  storageKey,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Cari deskripsi, referensi FT, kategori, atau catatan...',
  segmentedGroups = [],
  sumberOptions = [],
  selectedSumber = [],
  onChangeSelectedSumber,
  kategoriOptions = [],
  selectedKategori = [],
  onChangeSelectedKategori,
  sortLabel = 'Urutkan',
  sortValue,
  onSortChange,
  sortOptions = [],
  activeFilterCount,
  onResetFilters,
  topRightSlot,
  resultSummary,
}) => {
  const [isOpen, setIsOpen] = useTabPersistentState<boolean>(
    `filter_drawer_open_${storageKey}`,
    false
  );

  const toggleItem = (
    current: string[],
    value: string,
    onChange?: (next: string[]) => void
  ) => {
    if (!onChange) return;
    if (current.includes(value)) {
      onChange(current.filter((v) => v !== value));
    } else {
      onChange([...current, value]);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-3.5 sm:p-4 [overflow-anchor:none]">
      {/* Baris Utama: Pencarian + Tombol Buka/Tutup Filter + Slot Kanan */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        {onSearchChange && (
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                title="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {topRightSlot}

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              isOpen || activeFilterCount > 0
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filter &amp; Urutkan</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-700 text-white text-[11px] font-bold tabular-nums">
                {activeFilterCount}
              </span>
            )}
            {isOpen ? (
              <ChevronUp className="w-4 h-4 text-emerald-700" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50/50 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Atur Ulang</span>
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan filter aktif saat panel dilipat */}
      {!isOpen && resultSummary && (
        <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600">
          {resultSummary}
        </div>
      )}

      {/* Isi Panel Filter dengan transisi buka/tutup yang halus */}
      <div
        aria-hidden={!isOpen}
        className={`grid transition-[grid-template-rows,opacity,visibility] duration-250 ease-out ${
          isOpen
            ? 'grid-rows-[1fr] opacity-100 visible'
            : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
        }`}
      >
        <div className="overflow-hidden min-h-0">
          <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-4">
          {/* 1. Grup Pilihan Radio / Segmen (langsung klik tanpa dropdown) */}
          {segmentedGroups.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {segmentedGroups.map((group) => (
                <div key={group.id} className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {group.label}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.options.map((opt) => {
                      const active = group.value === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => group.onChange(opt.value)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? opt.activeClass ||
                                'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full border ${
                              active
                                ? 'bg-white border-white'
                                : 'bg-transparent border-slate-400'
                            }`}
                          />
                          <span>{opt.label}</span>
                          {typeof opt.count === 'number' && (
                            <span
                              className={`tabular-nums text-[11px] px-1.5 py-0.2 rounded-md ${
                                active
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {opt.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 2. Urutan Data */}
          {sortOptions.length > 0 && onSortChange && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {sortLabel}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {sortOptions.map((opt) => {
                  const active = sortValue === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onSortChange(opt.value)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? 'bg-slate-800 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Multi-Pilih Kotak Centang: Sumber Dana */}
          {sumberOptions.length > 0 && onChangeSelectedSumber && (
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Sumber Dana{' '}
                  <span className="font-semibold normal-case text-slate-500">
                    (
                    {selectedSumber.length === 0
                      ? 'Semua ditampilkan'
                      : `${selectedSumber.length} dipilih`}
                    )
                  </span>
                </p>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeSelectedSumber(sumberOptions.map((o) => o.value))
                    }
                    className="text-emerald-700 hover:underline cursor-pointer"
                  >
                    Centang Semua
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedSumber([])}
                    className="text-slate-600 hover:text-rose-700 hover:underline cursor-pointer"
                  >
                    Tampilkan Semua
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sumberOptions.map((opt) => {
                  const checked = selectedSumber.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        toggleItem(selectedSumber, opt.value, onChangeSelectedSumber)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition cursor-pointer ${
                        checked
                          ? 'bg-sky-50 border-sky-400 text-sky-950 font-semibold shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border transition ${
                          checked
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Multi-Pilih Kotak Centang: Kategori (dengan preview warna terang/gelap asli) */}
          {kategoriOptions.length > 0 && onChangeSelectedKategori && (
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Kategori Transaksi{' '}
                  <span className="font-semibold normal-case text-slate-500">
                    (
                    {selectedKategori.length === 0
                      ? 'Semua ditampilkan'
                      : `${selectedKategori.length} dipilih`}
                    )
                  </span>
                </p>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeSelectedKategori(kategoriOptions.map((o) => o.value))
                    }
                    className="text-emerald-700 hover:underline cursor-pointer"
                  >
                    Centang Semua
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedKategori([])}
                    className="text-slate-600 hover:text-rose-700 hover:underline cursor-pointer"
                  >
                    Tampilkan Semua
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {kategoriOptions.map((opt) => {
                  const checked = selectedKategori.includes(opt.value);
                  const style = opt.badgeColorKey
                    ? getBadgeColorStyle(opt.badgeColorKey, opt.badgeTone)
                    : null;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        toggleItem(selectedKategori, opt.value, onChangeSelectedKategori)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs border transition cursor-pointer ${
                        checked
                          ? 'ring-2 ring-emerald-500/60 border-emerald-500 font-semibold bg-emerald-50/60 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                          checked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      {style ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${style.pillClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${style.dotClass}`} />
                          {opt.label}
                        </span>
                      ) : (
                        <span>{opt.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer Panel */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
            <div className="text-xs text-slate-600">{resultSummary}</div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Tutup Panel Filter</span>
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};
