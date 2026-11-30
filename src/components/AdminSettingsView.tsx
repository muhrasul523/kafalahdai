import React, { useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Globe,
  ImagePlus,
  KeyRound,
  Landmark,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import codeGsSource from '../../backend/Code.gs?raw';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import type {
  AppConfigData,
  BadgeColorKey,
  BerlakuUntuk,
  MasterKategori,
  MasterSumberDana,
} from '../types/kafalah';
import { BADGE_COLOR_OPTIONS, getBadgeColorStyle } from '../config/appConfig';
import {
  generateFaviconPngFromLogo,
  generateWaPreviewJpg,
  getCachedLogoDataUrl,
  triggerDataUrlDownload,
} from '../utils/brandingAssets';
import { extractDriveFolderId, prepareLogoImageUpload } from '../utils/formatters';
import { AppLogo } from './AppLogo';

interface AdminSettingsViewProps {
  config: AppConfigData;
  gasUrl: string;
  dataSource: 'live-gas' | 'local-preview';
  masterKategori: MasterKategori[];
  masterSumberDana: MasterSumberDana[];
  onSaveGasUrlAndSync: (url: string) => Promise<void>;
  onSaveAppConfig: (params: {
    driveFolderId: string;
    namaLembaga: string;
    noRekeningBsi: string;
  }) => Promise<void>;
  onUploadLogo: (params: {
    base64Data?: string;
    mimeType?: string;
    fileName?: string;
    resetToDefault?: boolean;
  }) => Promise<void>;
  onUpdateAdminCode: (currentCode: string, newCode: string) => Promise<void>;
  onSaveKategori: (params: {
    mode?: 'upsert' | 'delete';
    idKategori?: string;
    namaKategori?: string;
    berlakuUntuk?: BerlakuUntuk;
    warnaBadge?: string;
    aktif?: boolean;
  }) => Promise<void>;
  onSaveSumberDana: (params: {
    mode?: 'upsert' | 'delete';
    idSumber?: string;
    namaSumber?: string;
    keterangan?: string;
    aktif?: boolean;
  }) => Promise<void>;
}

type SettingsSection =
  | 'umum'
  | 'logo-akses'
  | 'kategori'
  | 'sumber-dana'
  | 'kode-gs';

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  config,
  gasUrl,
  dataSource,
  masterKategori,
  masterSumberDana,
  onSaveGasUrlAndSync,
  onSaveAppConfig,
  onUploadLogo,
  onUpdateAdminCode,
  onSaveKategori,
  onSaveSumberDana,
}) => {
  const [section, setSection] = useTabPersistentState<SettingsSection>(
    'admin-settings:section',
    'umum'
  );

  // 1. Koneksi GAS & Identitas Lembaga
  const [gasUrlInput, setGasUrlInput] = useState(gasUrl);
  const [syncingGas, setSyncingGas] = useState(false);

  const [driveFolderInput, setDriveFolderInput] = useState(config.driveFolderId || '');
  const [namaLembagaInput, setNamaLembagaInput] = useState(config.namaLembaga || '');
  const [noRekInput, setNoRekInput] = useState(config.noRekeningBsi || '');
  const [savingConfig, setSavingConfig] = useState(false);

  // 2. Upload Logo, Favicon, Preview WA & Ubah Kode Akses Admin
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoPreview, setLogoPreview] = useState<string>(config.logoUrl || '');
  const [pendingLogoPayload, setPendingLogoPayload] = useState<{
    dataUrl: string;
    mimeType: string;
    fileName: string;
  } | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState('');

  // Preview WA teks di bawah logo
  const [waJudul, setWaJudul] = useState('Sistem Manajemen Kafalah Dai');
  const [waSubjudul, setWaSubjudul] = useState(
    `${config.namaLembaga || 'Lajnah Dai - DUWD'} · Transparansi Mutasi Rekening`
  );
  const [waBarisBawah, setWaBarisBawah] = useState(
    `kafalahdai.duwd.web.id · BSI ${config.noRekeningBsi || '7777767407'}`
  );
  const [exportingAsset, setExportingAsset] = useState<'favicon' | 'wa' | null>(null);
  const [exportNote, setExportNote] = useState('');

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [savingPasscode, setSavingPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState('');

  // 3. Master Kategori CRUD
  const [editKatId, setEditKatId] = useState('');
  const [katNama, setKatNama] = useState('');
  const [katBerlaku, setKatBerlaku] = useState<BerlakuUntuk>('DB');
  const [katWarna, setKatWarna] = useState<BadgeColorKey>('emerald');
  const [katAktif, setKatAktif] = useState(true);
  const [savingKat, setSavingKat] = useState(false);

  // 4. Master Sumber Dana CRUD
  const [editSbrId, setEditSbrId] = useState('');
  const [sbrNama, setSbrNama] = useState('');
  const [sbrKet, setSbrKet] = useState('');
  const [sbrAktif, setSbrAktif] = useState(true);
  const [savingSbr, setSavingSbr] = useState(false);

  // 5. Copy Code.gs state
  const [copiedCodeGs, setCopiedCodeGs] = useState(false);

  const effectiveLogoForDisplay = logoPreview || config.logoUrl || getCachedLogoDataUrl();
  const effectiveLogoForCanvas =
    pendingLogoPayload?.dataUrl || getCachedLogoDataUrl() || config.logoUrl || '';

  const handleCopyCodeGs = async () => {
    try {
      await navigator.clipboard.writeText(codeGsSource);
      setCopiedCodeGs(true);
      window.setTimeout(() => setCopiedCodeGs(false), 2600);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = codeGsSource;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedCodeGs(true);
      window.setTimeout(() => setCopiedCodeGs(false), 2600);
    }
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([codeGsSource], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConnectGas = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncingGas(true);
    try {
      await onSaveGasUrlAndSync(gasUrlInput.trim());
    } finally {
      setSyncingGas(false);
    }
  };

  const handleSaveIdentityAndDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await onSaveAppConfig({
        driveFolderId: extractDriveFolderId(driveFolderInput),
        namaLembaga: namaLembagaInput.trim(),
        noRekeningBsi: noRekInput.trim(),
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSelectLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError('');
    setExportNote('');
    try {
      const prepared = await prepareLogoImageUpload(file);
      setPendingLogoPayload(prepared);
      setLogoPreview(prepared.dataUrl);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memproses file gambar logo.');
    }
  };

  const handleCommitLogoUpload = async () => {
    if (!pendingLogoPayload) return;
    setUploadingLogo(true);
    setLogoError('');
    try {
      await onUploadLogo({
        base64Data: pendingLogoPayload.dataUrl,
        mimeType: pendingLogoPayload.mimeType,
        fileName: pendingLogoPayload.fileName,
      });
      setPendingLogoPayload(null);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal mengunggah logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleResetDefaultLogo = async () => {
    setUploadingLogo(true);
    setLogoError('');
    try {
      await onUploadLogo({ resetToDefault: true });
      setPendingLogoPayload(null);
      setLogoPreview('');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleDownloadFaviconPng = async () => {
    setExportingAsset('favicon');
    setExportNote('');
    try {
      const pngDataUrl = await generateFaviconPngFromLogo(effectiveLogoForCanvas);
      triggerDataUrlDownload(pngDataUrl, 'favicon.png');
      setExportNote(
        'favicon.png berhasil diunduh. Unggah/timpa ke folder public/favicon.png di GitHub agar permanen.'
      );
    } catch (err) {
      setExportNote(
        err instanceof Error
          ? `${err.message} Coba pilih ulang file logo dari perangkat Anda lalu unduh lagi.`
          : 'Gagal membuat favicon.png.'
      );
    } finally {
      setExportingAsset(null);
    }
  };

  const handleDownloadWaPreviewJpg = async () => {
    setExportingAsset('wa');
    setExportNote('');
    try {
      const jpgDataUrl = await generateWaPreviewJpg({
        logoSource: effectiveLogoForCanvas,
        judul: waJudul.trim(),
        subjudul: waSubjudul.trim(),
        barisBawah: waBarisBawah.trim(),
      });
      triggerDataUrlDownload(jpgDataUrl, 'og-preview.jpg');
      setExportNote(
        'og-preview.jpg (1200×630) berhasil diunduh. Unggah/timpa ke public/og-preview.jpg di GitHub agar link WhatsApp langsung memakai logo & teks ini.'
      );
    } catch (err) {
      setExportNote(
        err instanceof Error
          ? `${err.message} Coba pilih ulang file logo dari perangkat Anda lalu unduh lagi.`
          : 'Gagal membuat og-preview.jpg.'
      );
    } finally {
      setExportingAsset(null);
    }
  };

  const handleUpdatePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError('');

    if (newPasscode.trim().length < 1) {
      setPasscodeError('Kode akses baru tidak boleh kosong.');
      return;
    }
    if (newPasscode.trim() !== confirmPasscode.trim()) {
      setPasscodeError('Konfirmasi kode akses baru tidak cocok.');
      return;
    }

    setSavingPasscode(true);
    try {
      await onUpdateAdminCode(currentPasscode.trim(), newPasscode.trim());
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
    } catch (err) {
      setPasscodeError(
        err instanceof Error ? err.message : 'Gagal memperbarui kode akses admin.'
      );
    } finally {
      setSavingPasscode(false);
    }
  };

  const resetKatForm = () => {
    setEditKatId('');
    setKatNama('');
    setKatBerlaku('DB');
    setKatWarna('emerald');
    setKatAktif(true);
  };

  const handleSaveKatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!katNama.trim()) return;
    setSavingKat(true);
    try {
      await onSaveKategori({
        mode: 'upsert',
        idKategori: editKatId || undefined,
        namaKategori: katNama.trim(),
        berlakuUntuk: katBerlaku,
        warnaBadge: katWarna,
        aktif: katAktif,
      });
      resetKatForm();
    } finally {
      setSavingKat(false);
    }
  };

  const resetSbrForm = () => {
    setEditSbrId('');
    setSbrNama('');
    setSbrKet('');
    setSbrAktif(true);
  };

  const handleSaveSbrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sbrNama.trim()) return;
    setSavingSbr(true);
    try {
      await onSaveSumberDana({
        mode: 'upsert',
        idSumber: editSbrId || undefined,
        namaSumber: sbrNama.trim(),
        keterangan: sbrKet.trim(),
        aktif: sbrAktif,
      });
      resetSbrForm();
    } finally {
      setSavingSbr(false);
    }
  };

  const codeGsLineCount = codeGsSource.split('\n').length;

  return (
    <div className="space-y-6">
      {/* Header Pengaturan + Sub-Navigasi */}
      <section className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Pengaturan Sistem Admin
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Kelola koneksi Apps Script, folder Drive, logo, favicon &amp; preview WA,
              kode akses, master data, dan salin <span className="font-mono-tabular">Code.gs</span>.
            </p>
          </div>
          <div className="text-xs font-semibold text-slate-600 shrink-0">
            Sumber Data:{' '}
            <span
              className={
                dataSource === 'live-gas' ? 'text-emerald-700' : 'text-amber-700'
              }
            >
              {dataSource === 'live-gas' ? 'Google Sheets Live' : 'Penyimpanan Lokal'}
            </span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto pb-1">
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70">
            {(
              [
                { key: 'umum', label: 'Backend & Drive', icon: Database },
                { key: 'logo-akses', label: 'Logo, Favicon & WA', icon: KeyRound },
                { key: 'kategori', label: 'Kategori', icon: Layers },
                { key: 'sumber-dana', label: 'Sumber Dana', icon: Landmark },
                { key: 'kode-gs', label: 'Kode Code.gs', icon: Code2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSection(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    section === tab.key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* BAGIAN 1: KONEKSI APPS SCRIPT, DRIVE & IDENTITAS LEMBAGA */}
      {section === 'umum' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="pb-4 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">
                URL Web App Google Apps Script
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Tempelkan URL deployment <span className="font-mono-tabular">Code.gs</span>{' '}
                (berakhiran <span className="font-mono-tabular">/exec</span>) agar seluruh
                data langsung tersimpan ke Google Sheets &amp; Google Drive.
              </p>
            </div>

            <form onSubmit={handleConnectGas} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Endpoint Web App URL
                </label>
                <input
                  type="url"
                  value={gasUrlInput}
                  onChange={(e) => setGasUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-mono-tabular text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Sudah terpasang otomatis dengan URL Web App Anda. Ubah hanya bila Anda
                  membuat deployment URL baru.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="submit"
                  disabled={syncingGas}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {syncingGas ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  Simpan URL &amp; Sinkronkan Data
                </button>
              </div>
            </form>
          </section>

          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="pb-4 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">
                Identitas Lembaga &amp; Folder Arsip Google Drive
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Mendukung input berupa ID Folder maupun tautan penuh folder Google Drive.
              </p>
            </div>

            <form onSubmit={handleSaveIdentityAndDrive} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lembaga
                </label>
                <input
                  type="text"
                  value={namaLembagaInput}
                  onChange={(e) => setNamaLembagaInput(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nomor Rekening BSI
                </label>
                <input
                  type="text"
                  value={noRekInput}
                  onChange={(e) => setNoRekInput(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Link atau ID Folder Google Drive Arsip PDF &amp; Logo
                </label>
                <input
                  type="text"
                  value={driveFolderInput}
                  onChange={(e) => setDriveFolderInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/... atau ID folder"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-mono-tabular text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {driveFolderInput.trim() && (
                  <p className="text-[11px] text-emerald-700 font-mono-tabular mt-1.5 break-all">
                    ID Folder terdeteksi: {extractDriveFolderId(driveFolderInput)}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {savingConfig ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Simpan Pengaturan
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* BAGIAN 2: UPLOAD LOGO, FAVICON, PREVIEW LINK WHATSAPP & KODE AKSES ADMIN */}
      {section === 'logo-akses' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Upload Logo Aplikasi */}
            <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="pb-4 border-b border-slate-200/70">
                <h2 className="text-base font-bold text-slate-900">
                  Upload &amp; Ganti Logo Aplikasi
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Logo yang diunggah langsung diterapkan ke <strong>header aplikasi</strong>{' '}
                  dan <strong>favicon tab browser</strong> secara otomatis.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5">
                <AppLogo
                  logoUrl={effectiveLogoForDisplay}
                  alt={config.namaLembaga}
                  sizeClass="w-24 h-24"
                />
                <div className="space-y-3 flex-1 text-center sm:text-left">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.svg"
                    onChange={handleSelectLogoFile}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      disabled={uploadingLogo}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ImagePlus className="w-4 h-4 text-emerald-700" />
                      Pilih File Logo
                    </button>

                    {(config.logoUrl || logoPreview) && (
                      <button
                        type="button"
                        onClick={handleResetDefaultLogo}
                        disabled={uploadingLogo}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Ikon Bawaan
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Disarankan rasio persegi (1:1) PNG transparan atau JPG resolusi jelas.
                  </p>
                </div>
              </div>

              {logoError && (
                <p className="text-xs font-medium text-rose-700">{logoError}</p>
              )}

              {pendingLogoPayload && (
                <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-600 truncate max-w-full">
                    Siap diterapkan: <strong>{pendingLogoPayload.fileName}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingLogoPayload(null);
                        setLogoPreview(config.logoUrl || '');
                      }}
                      disabled={uploadingLogo}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleCommitLogoUpload}
                      disabled={uploadingLogo}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      Simpan Logo &amp; Terapkan Favicon
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Ubah Kode Akses Admin */}
            <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="pb-4 border-b border-slate-200/70">
                <h2 className="text-base font-bold text-slate-900">
                  Ubah Kode Akses Admin
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Kode akses bawaan saat ini adalah titik (
                  <span className="font-mono-tabular font-bold text-slate-800">.</span>).
                  Anda dapat menggantinya kapan saja (minimal 1 karakter).
                </p>
              </div>

              <form onSubmit={handleUpdatePasscodeSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kode Akses Saat Ini
                  </label>
                  <input
                    type="password"
                    value={currentPasscode}
                    onChange={(e) => setCurrentPasscode(e.target.value)}
                    required
                    placeholder="Masukkan kode akses aktif saat ini"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kode Akses Baru
                    </label>
                    <input
                      type="password"
                      value={newPasscode}
                      onChange={(e) => setNewPasscode(e.target.value)}
                      required
                      minLength={1}
                      placeholder="Masukkan kode baru"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Ulangi Kode Baru
                    </label>
                    <input
                      type="password"
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      required
                      minLength={1}
                      placeholder="Ketik ulang kode baru"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                </div>

                {passcodeError && (
                  <p className="text-xs font-medium text-rose-700">{passcodeError}</p>
                )}

                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={savingPasscode}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {savingPasscode ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    Perbarui Kode Akses
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Generator Favicon & Preview Link WhatsApp (Logo + Teks di Bawahnya) */}
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  Generator Favicon &amp; Preview Link WhatsApp (Logo + Teks)
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Favicon tab browser otomatis memakai logo Anda saat dibuka. Untuk{' '}
                  <strong>Preview Link WhatsApp</strong> (yang dibaca server WhatsApp secara
                  statis), unduh file <span className="font-mono-tabular">og-preview.jpg</span>{' '}
                  &amp; <span className="font-mono-tabular">favicon.png</span> siap pakai dari
                  logo Anda di bawah ini lalu unggah ke folder{' '}
                  <span className="font-mono-tabular">public/</span> di GitHub.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Live Visual Preview Kartu WhatsApp (Rasio 1200x630 = 1.9:1) */}
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Pratinjau Kartu Share Link WhatsApp (1200 × 630 px)
                </p>

                <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white">
                  {/* Area Gambar OG 1200x630 */}
                  <div className="relative aspect-[1200/630] w-full bg-gradient-to-br from-emerald-700 via-teal-600 to-sky-700 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
                    <div className="w-full h-full rounded-2xl bg-white/12 border border-white/25 flex flex-col items-center justify-center px-4 py-3 text-center">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-2 shadow-md flex items-center justify-center shrink-0">
                        {effectiveLogoForDisplay ? (
                          <img
                            src={effectiveLogoForDisplay}
                            alt="Logo preview WhatsApp"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-lg font-extrabold text-emerald-800">LD</span>
                        )}
                      </div>
                      <p className="text-sm sm:text-lg font-bold text-white mt-3 leading-tight line-clamp-1">
                        {waJudul || 'Sistem Manajemen Kafalah Dai'}
                      </p>
                      <p className="text-[11px] sm:text-xs font-medium text-emerald-50/95 mt-1 line-clamp-1">
                        {waSubjudul || 'Lajnah Dai - DUWD · Transparansi Mutasi Rekening'}
                      </p>
                      <div className="w-24 h-px bg-white/30 my-2" />
                      <p className="text-[10px] sm:text-[11px] font-mono-tabular text-sky-100 line-clamp-1">
                        {waBarisBawah || 'kafalahdai.duwd.web.id'}
                      </p>
                    </div>
                  </div>

                  {/* Simulasi Footer Link WhatsApp + Preview Tab Favicon */}
                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {waJudul || 'Sistem Manajemen Kafalah Dai'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        kafalahdai.duwd.web.id
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-slate-200">
                      <div className="w-7 h-7 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center">
                        {effectiveLogoForDisplay ? (
                          <img
                            src={effectiveLogoForDisplay}
                            alt="Preview favicon"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Globe className="w-4 h-4 text-emerald-700" />
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600">
                        Favicon
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Editor Teks di Bawah Logo + Tombol Unduh Aset */}
              <div className="lg:col-span-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Utama (di bawah logo)
                  </label>
                  <input
                    type="text"
                    value={waJudul}
                    onChange={(e) => setWaJudul(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subjudul Lembaga
                  </label>
                  <input
                    type="text"
                    value={waSubjudul}
                    onChange={(e) => setWaSubjudul(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Baris Domain / Rekening
                  </label>
                  <input
                    type="text"
                    value={waBarisBawah}
                    onChange={(e) => setWaBarisBawah(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={exportingAsset !== null}
                    onClick={() => void handleDownloadWaPreviewJpg()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {exportingAsset === 'wa' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    Unduh og-preview.jpg (Preview WA)
                  </button>

                  <button
                    type="button"
                    disabled={exportingAsset !== null}
                    onClick={() => void handleDownloadFaviconPng()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {exportingAsset === 'favicon' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4 text-emerald-700" />
                    )}
                    Unduh favicon.png (Ikon Tab Browser)
                  </button>
                </div>

                {exportNote && (
                  <p className="text-[11px] font-medium text-emerald-800 bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-3 leading-relaxed">
                    {exportNote}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* BAGIAN 3: MASTER KATEGORI CRUD */}
      {section === 'kategori' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">
                {editKatId ? 'Edit Kategori' : 'Tambah Kategori Baru'}
              </h2>
              {editKatId && (
                <button
                  type="button"
                  onClick={resetKatForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Batal
                </button>
              )}
            </div>

            <form onSubmit={handleSaveKatSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Kategori
                </label>
                <input
                  type="text"
                  value={katNama}
                  onChange={(e) => setKatNama(e.target.value)}
                  required
                  placeholder="Contoh: Kafalah Dai Pedalaman"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Berlaku Untuk
                </label>
                <select
                  value={katBerlaku}
                  onChange={(e) => setKatBerlaku(e.target.value as BerlakuUntuk)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  <option value="DB">Dana Keluar (DB)</option>
                  <option value="CR">Dana Masuk (CR)</option>
                  <option value="Keduanya">Keduanya (CR &amp; DB)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Warna Identitas
                </label>
                <select
                  value={katWarna}
                  onChange={(e) => setKatWarna(e.target.value as BadgeColorKey)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  {BADGE_COLOR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={katAktif}
                  onChange={(e) => setKatAktif(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                Kategori Aktif (tampil di pilihan klasifikasi)
              </label>

              <button
                type="submit"
                disabled={savingKat}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {savingKat ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : editKatId ? (
                  <Save className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {editKatId ? 'Simpan Perubahan' : 'Tambahkan Kategori'}
              </button>
            </form>
          </section>

          <section className="glass-panel rounded-3xl overflow-hidden lg:col-span-2">
            <div className="p-5 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">
                Daftar Master Kategori ({masterKategori.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4 sm:px-5">Nama Kategori</th>
                    <th className="py-3 px-3 sm:px-4">Peruntukan</th>
                    <th className="py-3 px-3 sm:px-4">Status</th>
                    <th className="py-3 px-4 sm:px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {masterKategori.map((kat) => {
                    const style = getBadgeColorStyle(kat.warnaBadge);
                    return (
                      <tr key={kat.idKategori} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4 sm:px-5">
                          <span className={`font-bold text-sm ${style.textClass}`}>
                            {kat.namaKategori}
                          </span>
                          <div className="text-[11px] text-slate-400 font-mono-tabular">
                            {kat.idKategori}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 sm:px-4 font-semibold text-slate-700 whitespace-nowrap">
                          {kat.berlakuUntuk}
                        </td>
                        <td className="py-3.5 px-3 sm:px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveKategori({
                                mode: 'upsert',
                                idKategori: kat.idKategori,
                                namaKategori: kat.namaKategori,
                                berlakuUntuk: kat.berlakuUntuk,
                                warnaBadge: kat.warnaBadge,
                                aktif: !kat.aktif,
                              })
                            }
                            className={`text-xs font-semibold cursor-pointer ${
                              kat.aktif ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {kat.aktif ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditKatId(kat.idKategori);
                                setKatNama(kat.namaKategori);
                                setKatBerlaku(kat.berlakuUntuk);
                                setKatWarna((kat.warnaBadge as BadgeColorKey) || 'emerald');
                                setKatAktif(kat.aktif);
                              }}
                              aria-label={`Edit ${kat.namaKategori}`}
                              className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onSaveKategori({
                                  mode: 'delete',
                                  idKategori: kat.idKategori,
                                })
                              }
                              aria-label={`Hapus ${kat.namaKategori}`}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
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
          </section>
        </div>
      )}

      {/* BAGIAN 4: MASTER SUMBER DANA CRUD */}
      {section === 'sumber-dana' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">
                {editSbrId ? 'Edit Sumber Dana' : 'Tambah Sumber Dana'}
              </h2>
              {editSbrId && (
                <button
                  type="button"
                  onClick={resetSbrForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Batal
                </button>
              )}
            </div>

            <form onSubmit={handleSaveSbrSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Sumber Dana (Khusus Dana Masuk / CR)
                </label>
                <input
                  type="text"
                  value={sbrNama}
                  onChange={(e) => setSbrNama(e.target.value)}
                  required
                  placeholder="Contoh: WIZ Cabang / Mitra Strategis"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Keterangan
                </label>
                <textarea
                  rows={3}
                  value={sbrKet}
                  onChange={(e) => setSbrKet(e.target.value)}
                  placeholder="Keterangan singkat mengenai sumber pendanaan ini"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sbrAktif}
                  onChange={(e) => setSbrAktif(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                Sumber Dana Aktif
              </label>

              <button
                type="submit"
                disabled={savingSbr}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {savingSbr ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : editSbrId ? (
                  <Save className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {editSbrId ? 'Simpan Perubahan' : 'Tambahkan Sumber Dana'}
              </button>
            </form>
          </section>

          <section className="glass-panel rounded-3xl overflow-hidden lg:col-span-2">
            <div className="p-5 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">
                Daftar Master Sumber Dana ({masterSumberDana.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4 sm:px-5">Nama Sumber Dana</th>
                    <th className="py-3 px-3 sm:px-4">Keterangan</th>
                    <th className="py-3 px-3 sm:px-4">Status</th>
                    <th className="py-3 px-4 sm:px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {masterSumberDana.map((sbr) => (
                    <tr key={sbr.idSumber} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4 sm:px-5">
                        <div className="font-bold text-sm text-slate-900">
                          {sbr.namaSumber}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-tabular">
                          {sbr.idSumber}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 sm:px-4 text-slate-600 whitespace-pre-wrap break-words">
                        {sbr.keterangan || '—'}
                      </td>
                      <td className="py-3.5 px-3 sm:px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            void onSaveSumberDana({
                              mode: 'upsert',
                              idSumber: sbr.idSumber,
                              namaSumber: sbr.namaSumber,
                              keterangan: sbr.keterangan,
                              aktif: !sbr.aktif,
                            })
                          }
                          className={`text-xs font-semibold cursor-pointer ${
                            sbr.aktif ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {sbr.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditSbrId(sbr.idSumber);
                              setSbrNama(sbr.namaSumber);
                              setSbrKet(sbr.keterangan);
                              setSbrAktif(sbr.aktif);
                            }}
                            aria-label={`Edit ${sbr.namaSumber}`}
                            className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveSumberDana({
                                mode: 'delete',
                                idSumber: sbr.idSumber,
                              })
                            }
                            aria-label={`Hapus ${sbr.namaSumber}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* BAGIAN 5: SALIN KODE BACKEND Code.gs LANGSUNG DARI APLIKASI */}
      {section === 'kode-gs' && (
        <section className="glass-panel rounded-3xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Kode Backend Google Apps Script (Code.gs)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Lengkap {codeGsLineCount} baris — sudah mendukung simpan batch latar belakang,
                status tolak/diabaikan, kolom keterangan, 4 kategori kebutuhan kafalah, dan opsi
                duplikat.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadCodeGs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Unduh Code.gs
              </button>
              <button
                type="button"
                onClick={() => void handleCopyCodeGs()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedCodeGs ? (
                  <>
                    <Check className="w-4 h-4" />
                    Tersalin ke Clipboard
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Salin Seluruh Code.gs
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-3.5 bg-emerald-50/60 border-b border-slate-200/70 text-xs text-slate-700 leading-relaxed">
            <strong>Langkah pembaruan Apps Script:</strong> Tempel di editor Apps Script →
            Simpan (<span className="font-mono-tabular">Ctrl+S</span>) → Jalankan fungsi{' '}
            <span className="font-mono-tabular font-semibold">setupDatabase</span> (aman,
            otomatis menambah kolom baru tanpa menghapus data lama) → klik{' '}
            <strong>Terapkan → Kelola deployment → Edit → Versi baru → Terapkan</strong>.
          </div>

          <div className="bg-slate-950 text-slate-100 p-4 sm:p-5 overflow-auto max-h-[540px]">
            <pre className="text-[11px] sm:text-xs font-mono-tabular leading-relaxed whitespace-pre select-all">
              <code>{codeGsSource}</code>
            </pre>
          </div>
        </section>
      )}
    </div>
  );
};
