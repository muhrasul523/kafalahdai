import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { formatPeriodeLabel, getCurrentPeriode } from '../utils/formatters';

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agt',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function shiftPeriodeMonth(periode: string, delta: number): string {
  const match = periode.match(/^(\d{4})-(\d{2})$/);
  const baseDate = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, 1)
    : new Date();
  const shifted = new Date(baseDate.getFullYear(), baseDate.getMonth() + delta, 1);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

function getYearFromPeriode(periode: string, fallbackYear: number): number {
  const match = periode.match(/^(\d{4})-\d{2}$/);
  return match ? Number(match[1]) : fallbackYear;
}

interface PeriodPickerBarProps {
  value: string; // 'YYYY-MM' atau '' untuk Semua Bulan
  availablePeriodes: string[];
  onChange: (nextPeriode: string) => void;
  variant?: 'hero' | 'light';
  align?: 'left' | 'right';
}

export const PeriodPickerBar: React.FC<PeriodPickerBarProps> = ({
  value,
  availablePeriodes,
  onChange,
  variant = 'light',
  align = 'right',
}) => {
  const currentPeriode = getCurrentPeriode();
  const currentYear = Number(currentPeriode.slice(0, 4));

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(() =>
    getYearFromPeriode(value || currentPeriode, currentYear)
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  const availableSet = useMemo(() => new Set(availablePeriodes), [availablePeriodes]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, viewYear]);
    availablePeriodes.forEach((p) => {
      const m = p.match(/^(\d{4})-\d{2}$/);
      if (m) years.add(Number(m[1]));
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [availablePeriodes, currentYear, viewYear]);

  useEffect(() => {
    if (value) {
      setViewYear(getYearFromPeriode(value, currentYear));
    }
  }, [value, currentYear]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleStep = (delta: number) => {
    const anchor = value || currentPeriode;
    onChange(shiftPeriodeMonth(anchor, delta));
  };

  const handleSelectMonth = (monthIndex: number) => {
    const next = `${viewYear}-${String(monthIndex + 1).padStart(2, '0')}`;
    onChange(next);
    setOpen(false);
  };

  const isHero = variant === 'hero';
  const isAll = value === '';
  const isCurrent = value === currentPeriode;

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1.5 max-w-full">
      {/* Kontrol Utama: Panah Sebelumnya · Tombol Pilih Bulan/Tahun · Panah Berikutnya */}
      <div
        className={`inline-flex items-center rounded-2xl border p-1 transition-all ${
          isHero
            ? 'bg-white/15 backdrop-blur-md border-white/25 text-white shadow-xs'
            : 'bg-white border-slate-200 text-slate-800 shadow-2xs'
        }`}
      >
        <button
          type="button"
          onClick={() => handleStep(-1)}
          title="Bulan sebelumnya"
          aria-label="Bulan sebelumnya"
          className={`p-1.5 rounded-xl transition-colors cursor-pointer shrink-0 ${
            isHero
              ? 'text-emerald-50 hover:bg-white/15'
              : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={`inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
            isHero
              ? 'text-white hover:bg-white/15'
              : 'text-slate-800 hover:bg-slate-100'
          }`}
        >
          <Calendar
            className={`w-3.5 h-3.5 shrink-0 ${isHero ? 'text-emerald-100' : 'text-emerald-700'}`}
          />
          <span className="tabular-nums">
            {isAll ? 'Semua Bulan' : formatPeriodeLabel(value)}
          </span>
          {isCurrent && (
            <span
              className={`hidden sm:inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                isHero
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              Bulan Ini
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            } ${isHero ? 'text-emerald-100' : 'text-slate-400'}`}
          />
        </button>

        <button
          type="button"
          onClick={() => handleStep(1)}
          title="Bulan berikutnya"
          aria-label="Bulan berikutnya"
          className={`p-1.5 rounded-xl transition-colors cursor-pointer shrink-0 ${
            isHero
              ? 'text-emerald-50 hover:bg-white/15'
              : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Tombol Cepat 1-Klik: Semua / Bulan Ini */}
      <button
        type="button"
        onClick={() => onChange(isAll ? currentPeriode : '')}
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isHero
            ? isAll
              ? 'bg-white text-emerald-900 border-white shadow-xs'
              : 'bg-white/12 text-emerald-50 border-white/25 hover:bg-white/20'
            : isAll
              ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
        }`}
      >
        <Layers className="w-3.5 h-3.5 shrink-0" />
        <span>{isAll ? 'Bulan Ini' : 'Semua'}</span>
      </button>

      {/* Popover Grid 12 Bulan + Pemilih Tahun */}
      {open && (
        <div
          role="dialog"
          aria-label="Pilih bulan dan tahun"
          className={`absolute top-full mt-2 z-50 w-[290px] sm:w-[310px] rounded-2xl bg-white text-slate-900 border border-slate-200/90 shadow-2xl p-3.5 space-y-3 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {/* Baris Pilih Tahun */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <button
              type="button"
              onClick={() => setViewYear((y) => y - 1)}
              aria-label="Tahun sebelumnya"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold text-slate-900 font-mono-tabular">
                {viewYear}
              </span>
              {availableYears.length > 1 && (
                <div className="flex items-center gap-1">
                  {availableYears
                    .filter((y) => y !== viewYear)
                    .slice(0, 2)
                    .map((y) => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setViewYear(y)}
                        className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[10px] font-bold text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 font-mono-tabular cursor-pointer"
                      >
                        {y}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setViewYear((y) => y + 1)}
              aria-label="Tahun berikutnya"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Grid 12 Bulan (4 × 3) */}
          <div className="grid grid-cols-4 gap-1.5">
            {MONTH_SHORT_LABELS.map((label, idx) => {
              const pKey = `${viewYear}-${String(idx + 1).padStart(2, '0')}`;
              const isSelected = value === pKey;
              const isThisMonth = currentPeriode === pKey;
              const hasData = availableSet.has(pKey);

              return (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => handleSelectMonth(idx)}
                  className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : isThisMonth
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100'
                        : hasData
                          ? 'bg-slate-50 text-slate-800 border border-slate-200/80 hover:border-emerald-300 hover:bg-emerald-50/50'
                          : 'bg-white text-slate-400 border border-transparent hover:bg-slate-50 hover:text-slate-700'
                  }`}
                >
                  <span>{label}</span>
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full mt-1 ${
                      isSelected
                        ? 'bg-emerald-200'
                        : hasData
                          ? 'bg-emerald-500'
                          : 'bg-transparent'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Pintasan Bawah */}
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onChange(currentPeriode);
                setOpen(false);
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800'
              }`}
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                isAll
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Semua Bulan
            </button>
          </div>
          <p className="text-[10px] text-slate-400 text-center">
            Titik hijau menandakan bulan yang memiliki data mutasi/kafalah.
          </p>
        </div>
      )}
    </div>
  );
};
