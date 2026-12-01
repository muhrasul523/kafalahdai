import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';
import { AppLogo } from './AppLogo';

interface AdminAuthModalProps {
  isOpen: boolean;
  logoUrl: string;
  namaLembaga: string;
  onClose: () => void;
  onVerify: (code: string) => Promise<boolean>;
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({
  isOpen,
  logoUrl,
  namaLembaga,
  onClose,
  onVerify,
}) => {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setCode('');
      setErrorMsg('');
      setShowCode(false);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setErrorMsg('Masukkan Kode Akses Admin terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const ok = await onVerify(trimmed);
      if (!ok) {
        setErrorMsg('Kode Akses Admin tidak cocok. Silakan periksa kembali.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memverifikasi kode akses admin.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="glass-panel rounded-3xl w-full max-w-md p-6 sm:p-7 relative">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="Tutup dialog"
          className="absolute top-5 right-5 w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100/80 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3.5 mb-5">
          <AppLogo logoUrl={logoUrl} sizeClass="w-11 h-11" />
          <div>
            <h2 id="admin-auth-title" className="text-lg font-bold text-slate-900">
              Masuk Mode Admin
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{namaLembaga}</p>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed mb-5">
          Masukkan Kode Akses Admin untuk mengelola impor mutasi rekening BSI (CSV, Excel,
          PDF), verifikasi transaksi, kebutuhan kafalah bulanan, dan pengaturan sistem.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-passcode-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Kode Akses Admin
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                id="admin-passcode-input"
                type={showCode ? 'text' : 'password'}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Masukkan kode akses..."
                autoComplete="current-password"
                disabled={submitting}
                className="w-full pl-10 pr-11 py-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? 'Sembunyikan kode' : 'Tampilkan kode'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errorMsg && (
              <p className="mt-2 text-xs font-medium text-rose-700">{errorMsg}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Memeriksa...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Buka Mode Admin
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
