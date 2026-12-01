import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronsDown,
  ChevronsUp,
  Code2,
  Copy,
  Database,
  Download,
  Globe,
  GripVertical,
  ImagePlus,
  KeyRound,
  Landmark,
  Layers,
  ListPlus,
  Loader2,
  Moon,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import codeGsSource from '../../backend/Code.gs?raw';
import {
  DARK_BADGE_COLORS,
  LIGHT_BADGE_COLORS,
  getBadgeColorStyle,
  getDefaultColorForBerlakuUntuk,
} from '../config/appConfig';
import { useTabPersistentState } from '../hooks/useTabPersistentState';
import type {
  AppConfigData,
  BadgeColorKey,
  BerlakuUntuk,
  MasterKategori,
  MasterSumberDana,
} from '../types/kafalah';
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
  onBatchSaveKategori: (
    items: Array<{
      namaKategori: string;
      berlakuUntuk: BerlakuUntuk;
      warnaBadge: string;
      aktif?: boolean;
    }>
  ) => Promise<void>;
  onReorderKategori: (orderedIds: string[], onDone?: (ok: boolean) => void) => void;
  onSaveSumberDana: (params: {
    mode?: 'upsert' | 'delete';
    idSumber?: string;
    namaSumber?: string;
    keterangan?: string;
    aktif?: boolean;
  }) => Promise<void>;
  onBatchSaveSumberDana: (
    items: Array<{
      namaSumber: string;
      keterangan?: string;
      aktif?: boolean;
    }>
  ) => Promise<void>;
  onReorderSumberDana: (orderedIds: string[], onDone?: (ok: boolean) => void) => void;
}

type SettingsSection =
  | 'umum'
  | 'logo-akses'
  | 'kategori'
  | 'sumber-dana'
  | 'kode-gs';

interface BatchKategoriDraftRow {
  tempId: string;
  namaKategori: string;
  berlakuUntuk: BerlakuUntuk;
  warnaBadge: BadgeColorKey;
}

interface BatchSumberDraftRow {
  tempId: string;
  namaSumber: string;
  keterangan: string;
}

/**
 * Pemilih Warna Visual 30 Pilihan:
 * - 15 Warna Terang (untuk Dana Masuk / CR — latar cerah, teks gelap)
 * - 15 Warna Gelap (untuk Dana Keluar / DB — latar gelap, teks cerah)
 */
const VisualColorSwatchPicker: React.FC<{
  selectedColor: string;
  berlakuUntuk: BerlakuUntuk;
  previewText?: string;
  onSelect: (colorKey: BadgeColorKey) => void;
}> = ({ selectedColor, berlakuUntuk, previewText, onSelect }) => {
  const recommendedTone: 'light' | 'dark' = berlakuUntuk === 'DB' ? 'dark' : 'light';
  const currentStyle = getBadgeColorStyle(selectedColor, recommendedTone);

  return (
    <div className="space-y-3">
      {/* Pratinjau Warna Terpilih */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-600">
          Pratinjau Tampilan Lencana:
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold shadow-2xs ${currentStyle.pillClass}`}
        >
          <span className={`w-2 h-2 rounded-full ${currentStyle.dotClass}`} />
          {previewText?.trim() || currentStyle.label}
        </span>
      </div>

      {/* Kelompok 1: 15 Warna Terang (Dana Masuk / CR) */}
      <div className="rounded-xl border border-emerald-200/80 bg-white p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-emerald-900 inline-flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            15 Warna Terang — Khusus Dana Masuk (CR)
          </p>
          {berlakuUntuk === 'CR' && (
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              Direkomendasikan
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {LIGHT_BADGE_COLORS.map((opt) => {
            const isSelected = currentStyle.value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSelect(opt.value)}
                className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${opt.pillClass} ${
                  isSelected
                    ? 'ring-2 ring-offset-1 ring-emerald-600 scale-[1.01]'
                    : 'opacity-90 hover:opacity-100'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`} />
                  <span className="truncate">{opt.label}</span>
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0 stroke-[3]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Kelompok 2: 15 Warna Gelap (Dana Keluar / DB) */}
      <div className="rounded-xl border border-slate-300/80 bg-white p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-slate-900 inline-flex items-center gap-1.5">
            <Moon className="w-3.5 h-3.5 text-indigo-700" />
            15 Warna Gelap — Khusus Dana Keluar (DB)
          </p>
          {berlakuUntuk === 'DB' && (
            <span className="text-[10px] font-bold text-slate-800 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-md">
              Direkomendasikan
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {DARK_BADGE_COLORS.map((opt) => {
            const isSelected = currentStyle.value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSelect(opt.value)}
                className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${opt.pillClass} ${
                  isSelected
                    ? 'ring-2 ring-offset-1 ring-sky-500 scale-[1.01]'
                    : 'opacity-92 hover:opacity-100'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`} />
                  <span className="truncate">{opt.label}</span>
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0 stroke-[3]" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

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
  onBatchSaveKategori,
  onReorderKategori,
  onSaveSumberDana,
  onBatchSaveSumberDana,
  onReorderSumberDana,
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

  // 3. Master Kategori (Batch Multi-Baris + Edit Satuan)
  const [editKatId, setEditKatId] = useState('');
  const [katNama, setKatNama] = useState('');
  const [katBerlaku, setKatBerlaku] = useState<BerlakuUntuk>('DB');
  const [katWarna, setKatWarna] = useState<BadgeColorKey>('dark-emerald');
  const [katAktif, setKatAktif] = useState(true);
  const [savingKat, setSavingKat] = useState(false);

  const [batchKatRows, setBatchKatRows] = useState<BatchKategoriDraftRow[]>([
    { tempId: 'kat-1', namaKategori: '', berlakuUntuk: 'CR', warnaBadge: 'light-mint' },
    { tempId: 'kat-2', namaKategori: '', berlakuUntuk: 'DB', warnaBadge: 'dark-emerald' },
    { tempId: 'kat-3', namaKategori: '', berlakuUntuk: 'DB', warnaBadge: 'dark-ocean' },
  ]);
  const [activeColorRowId, setActiveColorRowId] = useState<string | null>('kat-1');
  const [savingBatchKat, setSavingBatchKat] = useState(false);

  // 4. Master Sumber Dana (Batch Multi-Baris + Tempel Banyak Baris + Edit Satuan)
  const [editSbrId, setEditSbrId] = useState('');
  const [sbrNama, setSbrNama] = useState('');
  const [sbrKet, setSbrKet] = useState('');
  const [sbrAktif, setSbrAktif] = useState(true);
  const [savingSbr, setSavingSbr] = useState(false);

  const [batchSbrRows, setBatchSbrRows] = useState<BatchSumberDraftRow[]>([
    { tempId: 'sbr-1', namaSumber: '', keterangan: '' },
    { tempId: 'sbr-2', namaSumber: '', keterangan: '' },
    { tempId: 'sbr-3', namaSumber: '', keterangan: '' },
  ]);
  const [quickPasteSumberText, setQuickPasteSumberText] = useState('');
  const [savingBatchSbr, setSavingBatchSbr] = useState(false);

  // 5. Status urutan & drag-and-drop
  const [katOrderStatus, setKatOrderStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [sbrOrderStatus, setSbrOrderStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [dragKatIndex, setDragKatIndex] = useState<number | null>(null);
  const [dragOverKatIndex, setDragOverKatIndex] = useState<number | null>(null);
  const [dragSbrIndex, setDragSbrIndex] = useState<number | null>(null);
  const [dragOverSbrIndex, setDragOverSbrIndex] = useState<number | null>(null);

  // 6. Copy Code.gs state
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

  // === HANDLER MASTER KATEGORI ===
  const resetKatEditForm = () => {
    setEditKatId('');
    setKatNama('');
    setKatBerlaku('DB');
    setKatWarna('dark-emerald');
    setKatAktif(true);
  };

  const handleSaveKatEditSubmit = async (e: React.FormEvent) => {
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
      resetKatEditForm();
    } finally {
      setSavingKat(false);
    }
  };

  const addBatchKatRow = (berlakuUntuk: BerlakuUntuk = 'DB') => {
    const newId = `kat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextColor = getDefaultColorForBerlakuUntuk(berlakuUntuk, batchKatRows.length);
    setBatchKatRows((prev) => [
      ...prev,
      {
        tempId: newId,
        namaKategori: '',
        berlakuUntuk,
        warnaBadge: nextColor,
      },
    ]);
    setActiveColorRowId(newId);
  };

  const updateBatchKatRow = (
    tempId: string,
    patch: Partial<BatchKategoriDraftRow>
  ) => {
    setBatchKatRows((prev) =>
      prev.map((row, idx) => {
        if (row.tempId !== tempId) return row;
        const next = { ...row, ...patch };
        // Otomatis sesuaikan warna ke Terang (CR) atau Gelap (DB) ketika peruntukan diganti
        if (patch.berlakuUntuk && !patch.warnaBadge) {
          const curTone = getBadgeColorStyle(row.warnaBadge).tone;
          if (patch.berlakuUntuk === 'CR' && curTone === 'dark') {
            next.warnaBadge = getDefaultColorForBerlakuUntuk('CR', idx);
          } else if (patch.berlakuUntuk === 'DB' && curTone === 'light') {
            next.warnaBadge = getDefaultColorForBerlakuUntuk('DB', idx);
          }
        }
        return next;
      })
    );
  };

  const removeBatchKatRow = (tempId: string) => {
    setBatchKatRows((prev) => {
      const next = prev.filter((r) => r.tempId !== tempId);
      return next.length > 0
        ? next
        : [{ tempId: `kat-${Date.now()}`, namaKategori: '', berlakuUntuk: 'CR', warnaBadge: 'light-mint' }];
    });
    if (activeColorRowId === tempId) {
      setActiveColorRowId(null);
    }
  };

  const validBatchKatItems = batchKatRows.filter((r) => r.namaKategori.trim() !== '');

  const handleSaveBatchKatSubmit = async () => {
    if (validBatchKatItems.length === 0) return;
    setSavingBatchKat(true);
    try {
      await onBatchSaveKategori(
        validBatchKatItems.map((r) => ({
          namaKategori: r.namaKategori.trim(),
          berlakuUntuk: r.berlakuUntuk,
          warnaBadge: r.warnaBadge,
          aktif: true,
        }))
      );
      setBatchKatRows([
        { tempId: `kat-${Date.now()}-1`, namaKategori: '', berlakuUntuk: 'CR', warnaBadge: 'light-mint' },
        { tempId: `kat-${Date.now()}-2`, namaKategori: '', berlakuUntuk: 'DB', warnaBadge: 'dark-emerald' },
      ]);
      setActiveColorRowId(null);
    } finally {
      setSavingBatchKat(false);
    }
  };

  // === HANDLER MASTER SUMBER DANA ===
  const resetSbrEditForm = () => {
    setEditSbrId('');
    setSbrNama('');
    setSbrKet('');
    setSbrAktif(true);
  };

  const handleSaveSbrEditSubmit = async (e: React.FormEvent) => {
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
      resetSbrEditForm();
    } finally {
      setSavingSbr(false);
    }
  };

  const addBatchSbrRow = () => {
    setBatchSbrRows((prev) => [
      ...prev,
      {
        tempId: `sbr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        namaSumber: '',
        keterangan: '',
      },
    ]);
  };

  const updateBatchSbrRow = (tempId: string, patch: Partial<BatchSumberDraftRow>) => {
    setBatchSbrRows((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row))
    );
  };

  const removeBatchSbrRow = (tempId: string) => {
    setBatchSbrRows((prev) => {
      const next = prev.filter((r) => r.tempId !== tempId);
      return next.length > 0
        ? next
        : [{ tempId: `sbr-${Date.now()}`, namaSumber: '', keterangan: '' }];
    });
  };

  const handleApplyQuickPasteSumber = () => {
    const lines = quickPasteSumberText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed: BatchSumberDraftRow[] = lines.map((line, idx) => {
      const parts = line.split('|');
      return {
        tempId: `paste-${Date.now()}-${idx}`,
        namaSumber: (parts[0] || '').trim(),
        keterangan: (parts.slice(1).join('|') || '').trim(),
      };
    });

    setBatchSbrRows((prev) => {
      const nonEmptyExisting = prev.filter(
        (r) => r.namaSumber.trim() !== '' || r.keterangan.trim() !== ''
      );
      return [...nonEmptyExisting, ...parsed];
    });
    setQuickPasteSumberText('');
  };

  const validBatchSbrItems = batchSbrRows.filter((r) => r.namaSumber.trim() !== '');

  const handleSaveBatchSbrSubmit = async () => {
    if (validBatchSbrItems.length === 0) return;
    setSavingBatchSbr(true);
    try {
      await onBatchSaveSumberDana(
        validBatchSbrItems.map((r) => ({
          namaSumber: r.namaSumber.trim(),
          keterangan: r.keterangan.trim(),
          aktif: true,
        }))
      );
      setBatchSbrRows([
        { tempId: `sbr-${Date.now()}-1`, namaSumber: '', keterangan: '' },
        { tempId: `sbr-${Date.now()}-2`, namaSumber: '', keterangan: '' },
      ]);
    } finally {
      setSavingBatchSbr(false);
    }
  };

  // === REORDER HELPER (ATAS / BAWAH / DRAG-AND-DROP) ===
  const moveKategoriItem = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= masterKategori.length ||
      toIdx >= masterKategori.length
    ) {
      return;
    }
    const ids = masterKategori.map((k) => k.idKategori);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    setKatOrderStatus('saving');
    onReorderKategori(ids, (ok) => {
      setKatOrderStatus(ok ? 'saved' : 'idle');
      if (ok) {
        window.setTimeout(() => setKatOrderStatus('idle'), 2400);
      }
    });
  };

  const moveSumberItem = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= masterSumberDana.length ||
      toIdx >= masterSumberDana.length
    ) {
      return;
    }
    const ids = masterSumberDana.map((s) => s.idSumber);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    setSbrOrderStatus('saving');
    onReorderSumberDana(ids, (ok) => {
      setSbrOrderStatus(ok ? 'saved' : 'idle');
      if (ok) {
        window.setTimeout(() => setSbrOrderStatus('idle'), 2400);
      }
    });
  };

  const codeGsLineCount = codeGsSource.split('\n').length;

  const activeColorRow = batchKatRows.find((r) => r.tempId === activeColorRowId) || null;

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
              Kelola koneksi Apps Script, folder Drive, logo, favicon &amp; pratinjau WA, kode
              akses, master kategori &amp; sumber dana (input sekaligus), serta salin{' '}
              <span className="font-mono-tabular">Code.gs</span>.
            </p>
          </div>
          <div className="text-xs font-semibold text-slate-600 shrink-0">
            Sumber Data:{' '}
            <span
              className={
                dataSource === 'live-gas' ? 'text-emerald-700' : 'text-amber-700'
              }
            >
              {dataSource === 'live-gas' ? 'Google Sheets Aktif' : 'Penyimpanan Lokal'}
            </span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto pb-1">
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70">
            {(
              [
                { key: 'umum', label: 'Server & Drive', icon: Database },
                { key: 'logo-akses', label: 'Logo, Favicon & WA', icon: KeyRound },
                { key: 'kategori', label: 'Kategori & Warna', icon: Layers },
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
                Tautan Web App Google Apps Script
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Tempelkan tautan penerapan <span className="font-mono-tabular">Code.gs</span>{' '}
                (berakhiran <span className="font-mono-tabular">/exec</span>) agar seluruh
                data langsung tersimpan ke Google Sheets &amp; Google Drive.
              </p>
            </div>

            <form onSubmit={handleConnectGas} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alamat Tautan Web App
                </label>
                <input
                  type="url"
                  value={gasUrlInput}
                  onChange={(e) => setGasUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-mono-tabular text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Sudah terpasang otomatis dengan tautan Web App Anda. Ubah hanya bila Anda
                  membuat tautan penerapan baru.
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
                  Simpan Tautan &amp; Sinkronkan Data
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
                  Tautan atau ID Folder Google Drive Arsip Mutasi &amp; Logo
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

      {/* BAGIAN 2: UNGGAH LOGO, FAVICON, PRATINJAU LINK WHATSAPP & KODE AKSES ADMIN */}
      {section === 'logo-akses' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="pb-4 border-b border-slate-200/70">
                <h2 className="text-base font-bold text-slate-900">
                  Unggah &amp; Ganti Logo Aplikasi
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Logo yang diunggah langsung diterapkan ke <strong>bagian atas aplikasi</strong>{' '}
                  dan <strong>ikon tab peramban (favicon)</strong> secara otomatis.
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
                    Disarankan rasio persegi (1:1) PNG transparan atau JPG beresolusi jelas.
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

          {/* Pembuat Favicon & Pratinjau Link WhatsApp */}
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  Pembuat Favicon &amp; Pratinjau Tautan WhatsApp (Logo + Teks)
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Unduh berkas <span className="font-mono-tabular">og-preview.jpg</span> &amp;{' '}
                  <span className="font-mono-tabular">favicon.png</span> siap pakai dari logo Anda
                  di bawah ini lalu unggah ke folder <span className="font-mono-tabular">public/</span>{' '}
                  di GitHub.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Pratinjau Kartu Bagikan Tautan WhatsApp (1200 × 630 px)
                </p>

                <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white">
                  <div className="relative aspect-[1200/630] w-full bg-gradient-to-br from-emerald-700 via-teal-600 to-sky-700 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
                    <div className="w-full h-full rounded-2xl bg-white/12 border border-white/25 flex flex-col items-center justify-center px-4 py-3 text-center">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-2 shadow-md flex items-center justify-center shrink-0">
                        {effectiveLogoForDisplay ? (
                          <img
                            src={effectiveLogoForDisplay}
                            alt="Logo pratinjau WhatsApp"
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
                            alt="Pratinjau favicon"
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
                    Unduh og-preview.jpg (Pratinjau WA)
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
                    Unduh favicon.png (Ikon Tab Peramban)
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

      {/* BAGIAN 3: MASTER KATEGORI (INPUT SEKALIGUS + 30 WARNA TERANG/GELAP VISUAL) */}
      {section === 'kategori' && (
        <div className="space-y-6">
          {/* Panel Tambah Banyak Kategori Sekaligus ATAU Ubah Satu Kategori */}
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            {editKatId ? (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Ubah Kategori: {katNama}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pilih warna terang untuk Dana Masuk (CR) atau warna gelap untuk Dana Keluar (DB).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetKatEditForm}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Batal Ubah
                  </button>
                </div>

                <form onSubmit={handleSaveKatEditSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nama Kategori
                      </label>
                      <input
                        type="text"
                        value={katNama}
                        onChange={(e) => setKatNama(e.target.value)}
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Berlaku Untuk
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { value: 'CR', label: 'Dana Masuk (CR)' },
                            { value: 'DB', label: 'Dana Keluar (DB)' },
                            { value: 'Keduanya', label: 'Keduanya' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setKatBerlaku(opt.value);
                              const curTone = getBadgeColorStyle(katWarna).tone;
                              if (opt.value === 'CR' && curTone === 'dark') {
                                setKatWarna('light-mint');
                              } else if (opt.value === 'DB' && curTone === 'light') {
                                setKatWarna('dark-emerald');
                              }
                            }}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                              katBerlaku === opt.value
                                ? 'bg-emerald-700 text-white border-emerald-800'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={katAktif}
                        onChange={(e) => setKatAktif(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      Kategori Aktif (tampil di pilihan verifikasi)
                    </label>

                    <button
                      type="submit"
                      disabled={savingKat}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {savingKat ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      Simpan Perubahan Kategori
                    </button>
                  </div>

                  <div className="lg:col-span-7">
                    <VisualColorSwatchPicker
                      selectedColor={katWarna}
                      berlakuUntuk={katBerlaku}
                      previewText={katNama}
                      onSelect={setKatWarna}
                    />
                  </div>
                </form>
              </>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <ListPlus className="w-4 h-4 text-emerald-700" />
                      Tambah Banyak Kategori Sekaligus (1 Kali Simpan)
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Isi beberapa baris kategori sekaligus lalu tekan satu tombol simpan. Klik
                      tombol warna pada tiap baris untuk membandingkan langsung 15 warna terang
                      (Dana Masuk) dan 15 warna gelap (Dana Keluar).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => addBatchKatRow('CR')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Baris Dana Masuk
                    </button>
                    <button
                      type="button"
                      onClick={() => addBatchKatRow('DB')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Baris Dana Keluar
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  {/* Daftar Baris Input Kategori */}
                  <div className="xl:col-span-6 space-y-2.5">
                    {batchKatRows.map((row, idx) => {
                      const style = getBadgeColorStyle(
                        row.warnaBadge,
                        row.berlakuUntuk === 'DB' ? 'dark' : 'light'
                      );
                      const isPickingColor = activeColorRowId === row.tempId;
                      return (
                        <div
                          key={row.tempId}
                          className={`rounded-2xl border p-3 space-y-2.5 transition ${
                            isPickingColor
                              ? 'border-emerald-400 bg-emerald-50/35 ring-2 ring-emerald-500/15'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-slate-400 tabular-nums w-5">
                              #{idx + 1}
                            </span>
                            <input
                              type="text"
                              value={row.namaKategori}
                              onFocus={() => setActiveColorRowId(row.tempId)}
                              onChange={(e) =>
                                updateBatchKatRow(row.tempId, {
                                  namaKategori: e.target.value,
                                })
                              }
                              placeholder="Ketik nama kategori baru..."
                              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                            />
                            <button
                              type="button"
                              onClick={() => removeBatchKatRow(row.tempId)}
                              title="Hapus baris"
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                            {/* Radio langsung Peruntukan */}
                            <div className="inline-flex items-center gap-1">
                              {(
                                [
                                  { value: 'CR', label: 'Masuk (CR)' },
                                  { value: 'DB', label: 'Keluar (DB)' },
                                  { value: 'Keduanya', label: 'Keduanya' },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => {
                                    setActiveColorRowId(row.tempId);
                                    updateBatchKatRow(row.tempId, {
                                      berlakuUntuk: opt.value,
                                    });
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                    row.berlakuUntuk === opt.value
                                      ? opt.value === 'CR'
                                        ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
                                        : opt.value === 'DB'
                                          ? 'bg-slate-800 text-white border-slate-900'
                                          : 'bg-sky-700 text-white border-sky-800'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>

                            {/* Tombol Pilih Warna Visual */}
                            <button
                              type="button"
                              onClick={() => setActiveColorRowId(row.tempId)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${style.pillClass} ${
                                isPickingColor ? 'ring-2 ring-emerald-500 ring-offset-1' : ''
                              }`}
                            >
                              <Palette className="w-3 h-3" />
                              {style.label}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-slate-500 tabular-nums">
                        Siap disimpan:{' '}
                        <strong className="text-slate-900">
                          {validBatchKatItems.length} kategori baru
                        </strong>
                      </span>
                      <button
                        type="button"
                        disabled={savingBatchKat || validBatchKatItems.length === 0}
                        onClick={() => void handleSaveBatchKatSubmit()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 transition cursor-pointer"
                      >
                        {savingBatchKat ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        Simpan Semua ({validBatchKatItems.length}) Kategori Sekaligus
                      </button>
                    </div>
                  </div>

                  {/* Panel Bandingkan 30 Warna di Sisi Kanan */}
                  <div className="xl:col-span-6">
                    {activeColorRow ? (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-700">
                          Pilih Warna untuk Baris #
                          {batchKatRows.findIndex((r) => r.tempId === activeColorRow.tempId) + 1}{' '}
                          {activeColorRow.namaKategori.trim()
                            ? `(${activeColorRow.namaKategori.trim()})`
                            : ''}
                        </p>
                        <VisualColorSwatchPicker
                          selectedColor={activeColorRow.warnaBadge}
                          berlakuUntuk={activeColorRow.berlakuUntuk}
                          previewText={activeColorRow.namaKategori}
                          onSelect={(colorKey) =>
                            updateBatchKatRow(activeColorRow.tempId, { warnaBadge: colorKey })
                          }
                        />
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                        Klik kolom nama atau tombol warna pada salah satu baris di sebelah kiri
                        untuk membandingkan dan memilih dari 30 warna (15 Terang + 15 Gelap).
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Tabel Daftar Master Kategori (Bisa Diatur Urutannya Atas–Bawah) */}
          <section className="glass-panel rounded-3xl overflow-hidden">
            <div className="p-5 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Daftar Master Kategori ({masterKategori.length})
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Geser baris atau gunakan tombol panah untuk mengatur urutan tampilan di seluruh
                  menu pilihan &amp; filter.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                {katOrderStatus === 'saving' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menyimpan urutan...
                  </span>
                )}
                {katOrderStatus === 'saved' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">
                    <Check className="w-3.5 h-3.5" />
                    Urutan tersimpan
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  Terang = Masuk
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-800">
                  <Moon className="w-3.5 h-3.5 text-indigo-700" />
                  Gelap = Keluar
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pl-4 pr-2 w-28">Urutan</th>
                    <th className="py-3 px-3 sm:px-4">Tampilan Lencana Kategori</th>
                    <th className="py-3 px-3 sm:px-4">Peruntukan</th>
                    <th className="py-3 px-3 sm:px-4">Tema Warna</th>
                    <th className="py-3 px-3 sm:px-4">Status</th>
                    <th className="py-3 px-4 sm:px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {masterKategori.map((kat, idx) => {
                    const style = getBadgeColorStyle(
                      kat.warnaBadge,
                      kat.berlakuUntuk === 'DB' ? 'dark' : 'light'
                    );
                    const isFirst = idx === 0;
                    const isLast = idx === masterKategori.length - 1;
                    const isDragging = dragKatIndex === idx;
                    const isDragOver = dragOverKatIndex === idx && dragKatIndex !== idx;
                    return (
                      <tr
                        key={kat.idKategori}
                        draggable
                        onDragStart={() => setDragKatIndex(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverKatIndex !== idx) setDragOverKatIndex(idx);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragKatIndex !== null) moveKategoriItem(dragKatIndex, idx);
                          setDragKatIndex(null);
                          setDragOverKatIndex(null);
                        }}
                        onDragEnd={() => {
                          setDragKatIndex(null);
                          setDragOverKatIndex(null);
                        }}
                        className={`transition-colors ${
                          isDragging
                            ? 'opacity-45 bg-emerald-50/70'
                            : isDragOver
                              ? 'bg-emerald-50/90 border-t-2 border-t-emerald-600'
                              : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <span
                              title="Tarik baris ini untuk memindahkan urutan"
                              className="p-1 text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </span>
                            <span className="w-6 text-center font-mono-tabular font-bold text-slate-500">
                              #{idx + 1}
                            </span>
                            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                              <button
                                type="button"
                                disabled={isFirst}
                                onClick={() => moveKategoriItem(idx, 0)}
                                title="Pindahkan ke paling atas"
                                aria-label={`Pindahkan ${kat.namaKategori} ke paling atas`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 cursor-pointer"
                              >
                                <ChevronsUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isFirst}
                                onClick={() => moveKategoriItem(idx, idx - 1)}
                                title="Naik satu tingkat"
                                aria-label={`Naikkan ${kat.namaKategori}`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 border-l border-slate-200 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isLast}
                                onClick={() => moveKategoriItem(idx, idx + 1)}
                                title="Turun satu tingkat"
                                aria-label={`Turunkan ${kat.namaKategori}`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 border-l border-slate-200 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isLast}
                                onClick={() => moveKategoriItem(idx, masterKategori.length - 1)}
                                title="Pindahkan ke paling bawah"
                                aria-label={`Pindahkan ${kat.namaKategori} ke paling bawah`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 border-l border-slate-200 cursor-pointer"
                              >
                                <ChevronsDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 sm:px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold ${style.pillClass}`}
                          >
                            <span className={`w-2 h-2 rounded-full ${style.dotClass}`} />
                            {kat.namaKategori}
                          </span>
                        </td>
                        <td className="py-3 px-3 sm:px-4 font-semibold text-slate-700 whitespace-nowrap">
                          {kat.berlakuUntuk === 'CR'
                            ? 'Dana Masuk'
                            : kat.berlakuUntuk === 'DB'
                              ? 'Dana Keluar'
                              : 'Keduanya'}
                        </td>
                        <td className="py-3 px-3 sm:px-4 whitespace-nowrap text-slate-600">
                          {style.label}{' '}
                          <span className="text-[11px] text-slate-400">
                            ({style.tone === 'light' ? 'Terang' : 'Gelap'})
                          </span>
                        </td>
                        <td className="py-3 px-3 sm:px-4 whitespace-nowrap">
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
                        <td className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditKatId(kat.idKategori);
                                setKatNama(kat.namaKategori);
                                setKatBerlaku(kat.berlakuUntuk);
                                setKatWarna(style.value);
                                setKatAktif(kat.aktif);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              aria-label={`Ubah ${kat.namaKategori}`}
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

      {/* BAGIAN 4: MASTER SUMBER DANA (INPUT SEKALIGUS + TEMPEL BANYAK BARIS + EDIT) */}
      {section === 'sumber-dana' && (
        <div className="space-y-6">
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            {editSbrId ? (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
                  <h2 className="text-base font-bold text-slate-900">
                    Ubah Sumber Dana: {sbrNama}
                  </h2>
                  <button
                    type="button"
                    onClick={resetSbrEditForm}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Batal Ubah
                  </button>
                </div>

                <form onSubmit={handleSaveSbrEditSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Sumber Dana (Khusus Dana Masuk / CR)
                    </label>
                    <input
                      type="text"
                      value={sbrNama}
                      onChange={(e) => setSbrNama(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Keterangan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={sbrKet}
                      onChange={(e) => setSbrKet(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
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
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 transition cursor-pointer"
                    >
                      {savingSbr ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      Simpan Perubahan Sumber Dana
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <ListPlus className="w-4 h-4 text-emerald-700" />
                      Tambah Banyak Sumber Dana Sekaligus (1 Kali Simpan)
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Ketik banyak sumber dana langsung pada daftar baris di bawah, atau tempel
                      daftar dari catatan/Excel lalu simpan semuanya sekali klik tanpa menunggu
                      satu per satu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addBatchSbrRow}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Baris
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Daftar Baris Input Sumber Dana */}
                  <div className="lg:col-span-7 space-y-2.5">
                    {batchSbrRows.map((row, idx) => (
                      <div
                        key={row.tempId}
                        className="rounded-2xl border border-slate-200 bg-white p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-5 flex items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-400 tabular-nums w-5 shrink-0">
                            #{idx + 1}
                          </span>
                          <input
                            type="text"
                            value={row.namaSumber}
                            onChange={(e) =>
                              updateBatchSbrRow(row.tempId, { namaSumber: e.target.value })
                            }
                            placeholder="Nama Sumber Dana..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <input
                            type="text"
                            value={row.keterangan}
                            onChange={(e) =>
                              updateBatchSbrRow(row.tempId, { keterangan: e.target.value })
                            }
                            placeholder="Keterangan singkat (opsional)"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => removeBatchSbrRow(row.tempId)}
                            title="Hapus baris"
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-slate-500 tabular-nums">
                        Siap disimpan:{' '}
                        <strong className="text-slate-900">
                          {validBatchSbrItems.length} sumber dana baru
                        </strong>
                      </span>
                      <button
                        type="button"
                        disabled={savingBatchSbr || validBatchSbrItems.length === 0}
                        onClick={() => void handleSaveBatchSbrSubmit()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 transition cursor-pointer"
                      >
                        {savingBatchSbr ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        Simpan Semua ({validBatchSbrItems.length}) Sumber Dana Sekaligus
                      </button>
                    </div>
                  </div>

                  {/* Kotak Tempel Cepat Banyak Baris */}
                  <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Tempel Cepat Banyak Baris (Opsional)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        Satu baris untuk satu sumber dana. Gunakan tanda{' '}
                        <code className="font-mono-tabular font-bold">|</code> jika ingin menambah
                        keterangan.
                      </p>
                    </div>
                    <textarea
                      rows={5}
                      value={quickPasteSumberText}
                      onChange={(e) => setQuickPasteSumberText(e.target.value)}
                      placeholder={
                        'Contoh:\nDPW Sulawesi Selatan | Setoran rutin wilayah\nDPD Makassar\nDonatur Tetap Grup A | Infak bulanan'
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                    />
                    <button
                      type="button"
                      disabled={!quickPasteSumberText.trim()}
                      onClick={handleApplyQuickPasteSumber}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Masukkan ke Daftar Baris di Kiri
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Tabel Daftar Master Sumber Dana (Bisa Diatur Urutannya Atas–Bawah) */}
          <section className="glass-panel rounded-3xl overflow-hidden">
            <div className="p-5 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Daftar Master Sumber Dana ({masterSumberDana.length})
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Geser baris atau gunakan tombol panah untuk mengatur urutan pilihan sumber dana
                  masuk dari paling atas sampai bawah.
                </p>
              </div>
              {sbrOrderStatus === 'saving' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menyimpan urutan...
                </span>
              )}
              {sbrOrderStatus === 'saved' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                  <Check className="w-3.5 h-3.5" />
                  Urutan tersimpan
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pl-4 pr-2 w-28">Urutan</th>
                    <th className="py-3 px-3 sm:px-4">Nama Sumber Dana</th>
                    <th className="py-3 px-3 sm:px-4">Keterangan</th>
                    <th className="py-3 px-3 sm:px-4">Status</th>
                    <th className="py-3 px-4 sm:px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {masterSumberDana.map((sbr, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === masterSumberDana.length - 1;
                    const isDragging = dragSbrIndex === idx;
                    const isDragOver = dragOverSbrIndex === idx && dragSbrIndex !== idx;
                    return (
                      <tr
                        key={sbr.idSumber}
                        draggable
                        onDragStart={() => setDragSbrIndex(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverSbrIndex !== idx) setDragOverSbrIndex(idx);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragSbrIndex !== null) moveSumberItem(dragSbrIndex, idx);
                          setDragSbrIndex(null);
                          setDragOverSbrIndex(null);
                        }}
                        onDragEnd={() => {
                          setDragSbrIndex(null);
                          setDragOverSbrIndex(null);
                        }}
                        className={`transition-colors ${
                          isDragging
                            ? 'opacity-45 bg-emerald-50/70'
                            : isDragOver
                              ? 'bg-emerald-50/90 border-t-2 border-t-emerald-600'
                              : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <span
                              title="Tarik baris ini untuk memindahkan urutan"
                              className="p-1 text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </span>
                            <span className="w-6 text-center font-mono-tabular font-bold text-slate-500">
                              #{idx + 1}
                            </span>
                            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                              <button
                                type="button"
                                disabled={isFirst}
                                onClick={() => moveSumberItem(idx, 0)}
                                title="Pindahkan ke paling atas"
                                aria-label={`Pindahkan ${sbr.namaSumber} ke paling atas`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 cursor-pointer"
                              >
                                <ChevronsUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isFirst}
                                onClick={() => moveSumberItem(idx, idx - 1)}
                                title="Naik satu tingkat"
                                aria-label={`Naikkan ${sbr.namaSumber}`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 border-l border-slate-200 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isLast}
                                onClick={() => moveSumberItem(idx, idx + 1)}
                                title="Turun satu tingkat"
                                aria-label={`Turunkan ${sbr.namaSumber}`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 border-l border-slate-200 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isLast}
                                onClick={() => moveSumberItem(idx, masterSumberDana.length - 1)}
                                title="Pindahkan ke paling bawah"
                                aria-label={`Pindahkan ${sbr.namaSumber} ke paling bawah`}
                                className="p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 border-l border-slate-200 cursor-pointer"
                              >
                                <ChevronsDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 sm:px-4">
                          <div className="font-bold text-sm text-slate-900">
                            {sbr.namaSumber}
                          </div>
                        </td>
                        <td className="py-3 px-3 sm:px-4 text-slate-600 whitespace-pre-wrap break-words">
                          {sbr.keterangan || '—'}
                        </td>
                        <td className="py-3 px-3 sm:px-4 whitespace-nowrap">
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
                        <td className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditSbrId(sbr.idSumber);
                                setSbrNama(sbr.namaSumber);
                                setSbrKet(sbr.keterangan);
                                setSbrAktif(sbr.aktif);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              aria-label={`Ubah ${sbr.namaSumber}`}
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
                    );
                  })}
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
                Kode Server Google Apps Script (Code.gs)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Lengkap {codeGsLineCount} baris — sudah mendukung arsip file CSV/Excel/PDF ke
                Drive, simpan banyak kategori &amp; sumber dana sekaligus, simpan latar belakang,
                status diabaikan, dan 4 kategori kebutuhan kafalah.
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
                    Tersalin ke Papan Klip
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
            otomatis menambah kolom &amp; kategori paten tanpa menghapus data lama) → klik{' '}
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
