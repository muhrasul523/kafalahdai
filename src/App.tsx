import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LogOut, RefreshCw, Shield } from 'lucide-react';
import { AdminAuthModal } from './components/AdminAuthModal';
import { AdminImportPdfView } from './components/AdminImportPdfView';
import { AdminSettingsView } from './components/AdminSettingsView';
import { AdminTransactionsView } from './components/AdminTransactionsView';
import { AppLogo } from './components/AppLogo';
import { DashboardView } from './components/DashboardView';
import { KafalahNeedsView } from './components/KafalahNeedsView';
import { PublicTransactionsView } from './components/PublicTransactionsView';
import { ToastNotification } from './components/ToastNotification';
import { createInitialSeedDataset } from './data/initialSeedData';
import * as api from './services/apiService';
import type {
  AdminTab,
  AppDataset,
  AppRole,
  BerlakuUntuk,
  ParsedBsiTransaction,
  PublicTab,
  ToastMessage,
} from './types/kafalah';

export default function App() {
  const [dataset, setDataset] = useState<AppDataset>(() => createInitialSeedDataset());
  const [dataSource, setDataSource] = useState<'live-gas' | 'local-preview'>('local-preview');
  const [gasUrl, setGasUrl] = useState<string>(() => api.getSavedGasUrl());
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Role & Navigation
  const [role, setRole] = useState<AppRole>('public');
  const [adminCode, setAdminCode] = useState<string>('');
  const [publicTab, setPublicTab] = useState<PublicTab>('dashboard');
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  // Selected Period for Dashboard
  const [selectedPeriode, setSelectedPeriode] = useState<string>('');

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await api.fetchInitialData();
        setDataset(res.dataset);
        setDataSource(res.source);

        // Set periode default paling mutakhir jika belum dipilih
        const allPeriodes = new Set<string>();
        res.dataset.kebutuhanKafalah.forEach((k) => k.periode && allPeriodes.add(k.periode));
        res.dataset.transaksi.forEach((t) => t.periode && allPeriodes.add(t.periode));
        const sorted = Array.from(allPeriodes).sort((a, b) => b.localeCompare(a));

        setSelectedPeriode((prev) => {
          if (prev && (sorted.includes(prev) || prev === '')) return prev;
          return sorted[0] ?? '';
        });

        if (isManualRefresh) {
          pushToast(
            'success',
            'Data berhasil disinkronkan',
            res.source === 'live-gas'
              ? 'Terhubung langsung ke Google Sheets & Drive.'
              : 'Menggunakan data penyimpanan lokal browser.'
          );
        }
      } catch (err) {
        pushToast(
          'error',
          'Gagal memuat data dari server',
          err instanceof Error ? err.message : 'Periksa kembali URL Web App Apps Script.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const availablePeriodes = useMemo(() => {
    const set = new Set<string>();
    dataset.kebutuhanKafalah.forEach((k) => k.periode && set.add(k.periode));
    dataset.transaksi.forEach((t) => t.periode && set.add(t.periode));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [dataset.kebutuhanKafalah, dataset.transaksi]);

  // Klik logo di header: jika Mode Publik -> buka modal Kode Akses Admin
  const handleLogoClick = () => {
    if (role === 'public') {
      setAuthModalOpen(true);
    } else {
      setAdminTab('dashboard');
    }
  };

  const handleVerifyAdmin = async (inputCode: string): Promise<boolean> => {
    const res = await api.verifyAdminPasscode(inputCode);
    if (res.valid) {
      setAdminCode(inputCode);
      setRole('admin');
      setAdminTab('dashboard');
      setAuthModalOpen(false);
      pushToast('success', 'Berhasil masuk Mode Admin', 'Akses penuh manajemen data diaktifkan.');
      return true;
    }
    return false;
  };

  const handleExitAdmin = () => {
    setRole('public');
    setAdminCode('');
    setPublicTab('dashboard');
    pushToast('info', 'Kembali ke Mode Publik', 'Tampilan kini dalam mode lihat saja.');
  };

  // === HANDLER AKSI ADMIN ===

  const handleImportBatch = async (params: {
    transactions: ParsedBsiTransaction[];
    periodeMutasi: string;
    originalFileName: string;
    pdfBase64: string;
    driveFolderId: string;
  }) => {
    const res = await api.importMutasiBatch({
      adminCode,
      ...params,
    });
    await loadData(false);
    pushToast('success', 'Import Mutasi PDF Selesai', res.message);
    return res;
  };

  const handleUpdateKlasifikasi = async (params: {
    txId?: string;
    txIds?: string[];
    kategori?: string;
    sumberDana?: string;
  }) => {
    try {
      const res = await api.updateTransaksiKlasifikasi({
        adminCode,
        ...params,
      });
      await loadData(false);
      pushToast('success', 'Klasifikasi diperbarui', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal memperbarui klasifikasi',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleDeleteTransaksi = async (txId: string) => {
    try {
      const res = await api.deleteTransaksi(adminCode, txId);
      await loadData(false);
      pushToast('success', 'Transaksi dihapus', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menghapus transaksi',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleSaveKebutuhan = async (payload: {
    idKebutuhan?: string;
    periode: string;
    jumlahDai: number;
    nominalPerDai: number;
    totalKebutuhan: number;
    catatan: string;
  }) => {
    try {
      const res = await api.saveKebutuhanKafalah({
        adminCode,
        ...payload,
      });
      await loadData(false);
      setSelectedPeriode(payload.periode);
      pushToast('success', 'Kebutuhan kafalah tersimpan', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menyimpan kebutuhan kafalah',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleDeleteKebutuhan = async (idKebutuhan: string) => {
    try {
      const res = await api.deleteKebutuhanKafalah(adminCode, idKebutuhan);
      await loadData(false);
      pushToast('success', 'Kebutuhan kafalah dihapus', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menghapus kebutuhan kafalah',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleSaveGasUrlAndSync = async (url: string) => {
    api.saveGasUrl(url);
    setGasUrl(url);
    await loadData(true);
  };

  const handleSaveAppConfig = async (params: {
    driveFolderId: string;
    namaLembaga: string;
    noRekeningBsi: string;
  }) => {
    try {
      const res = await api.saveAppConfig({
        adminCode,
        ...params,
      });
      setDataset((prev) => ({ ...prev, config: res.config }));
      pushToast('success', 'Pengaturan tersimpan', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menyimpan pengaturan',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleUploadLogo = async (params: {
    base64Data?: string;
    mimeType?: string;
    fileName?: string;
    resetToDefault?: boolean;
  }) => {
    try {
      const res = await api.uploadAppLogo({
        adminCode,
        driveFolderId: dataset.config.driveFolderId,
        ...params,
      });
      setDataset((prev) => ({
        ...prev,
        config: {
          ...prev.config,
          logoUrl: res.logoUrl,
          logoDriveId: res.logoDriveId,
        },
      }));
      pushToast('success', 'Logo aplikasi diperbarui', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal mengunggah logo',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleUpdateAdminCode = async (currentCode: string, newCode: string) => {
    try {
      const res = await api.updateAdminPasscode(currentCode, newCode);
      setAdminCode(newCode);
      pushToast('success', 'Kode akses admin diperbarui', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal mengubah kode akses',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleSaveKategori = async (params: {
    mode?: 'upsert' | 'delete';
    idKategori?: string;
    namaKategori?: string;
    berlakuUntuk?: BerlakuUntuk;
    warnaBadge?: string;
    aktif?: boolean;
  }) => {
    try {
      const res = await api.saveMasterKategori({
        adminCode,
        ...params,
      });
      await loadData(false);
      pushToast('success', 'Master kategori diperbarui', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menyimpan kategori',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleSaveSumberDana = async (params: {
    mode?: 'upsert' | 'delete';
    idSumber?: string;
    namaSumber?: string;
    keterangan?: string;
    aktif?: boolean;
  }) => {
    try {
      const res = await api.saveMasterSumberDana({
        adminCode,
        ...params,
      });
      await loadData(false);
      pushToast('success', 'Master sumber dana diperbarui', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menyimpan sumber dana',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const publicNavItems: Array<{ key: PublicTab; label: string }> = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'transaksi', label: 'Mutasi Transaksi' },
    { key: 'kebutuhan', label: 'Kebutuhan Kafalah' },
  ];

  const adminNavItems: Array<{ key: AdminTab; label: string }> = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'import-pdf', label: 'Import PDF' },
    { key: 'kelola-transaksi', label: 'Kelola Transaksi' },
    { key: 'kebutuhan', label: 'Kebutuhan Kafalah' },
    { key: 'pengaturan', label: 'Pengaturan' },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header Tunggal Frosted Glass */}
      <header className="sticky top-0 z-40 glass-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zona 1: Brand & Logo Interaktif (Klik logo di Mode Publik -> Modal Kode Akses Admin) */}
          <button
            type="button"
            onClick={handleLogoClick}
            title={
              role === 'public'
                ? 'Klik logo untuk masuk Mode Admin'
                : 'Kembali ke Dashboard Admin'
            }
            className="flex items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30 rounded-xl pr-2 py-1 cursor-pointer shrink-0"
          >
            <AppLogo
              logoUrl={dataset.config.logoUrl}
              alt={dataset.config.namaLembaga}
              sizeClass="w-10 h-10"
            />
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 group-hover:text-emerald-800 transition-colors whitespace-nowrap">
              {dataset.config.namaLembaga}
            </span>
          </button>

          {/* Zona 2: Navigasi Desktop (Clean Single-Line Typography) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden lg:flex items-center gap-6 text-sm font-semibold"
          >
            {role === 'public'
              ? publicNavItems.map((item) => {
                  const active = publicTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setPublicTab(item.key)}
                      className={`py-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-emerald-700 text-emerald-800'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })
              : adminNavItems.map((item) => {
                  const active = adminTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setAdminTab(item.key)}
                      className={`py-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-emerald-700 text-emerald-800'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
          </nav>

          {/* Zona 3: Status Role & Aksi Keluar (Mode Admin) */}
          <div className="flex items-center gap-3 shrink-0">
            {role === 'public' ? (
              <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                Mode Publik (Lihat Saja)
              </span>
            ) : (
              <div className="flex items-center gap-2.5">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 whitespace-nowrap">
                  <Shield className="w-3.5 h-3.5" />
                  Mode Admin
                </span>
                <button
                  type="button"
                  onClick={() => void loadData(true)}
                  disabled={refreshing}
                  aria-label="Muat ulang data"
                  className="p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/70 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleExitAdmin}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar ke Publik
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigasi Mobile / Tablet (Single-Line Scrollable, Hemat Tinggi Layar) */}
        <nav
          aria-label="Navigasi seluler"
          className="lg:hidden border-t border-slate-200/60 px-4 py-2 overflow-x-auto flex items-center gap-4 text-xs font-semibold"
        >
          {role === 'public'
            ? publicNavItems.map((item) => {
                const active = publicTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPublicTab(item.key)}
                    className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-emerald-700 text-emerald-800'
                        : 'border-transparent text-slate-600'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })
            : adminNavItems.map((item) => {
                const active = adminTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setAdminTab(item.key)}
                    className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-emerald-700 text-emerald-800'
                        : 'border-transparent text-slate-600'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
        </nav>
      </header>

      {/* Konten Utama */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {role === 'public' ? (
          <>
            {publicTab === 'dashboard' && (
              <DashboardView
                config={dataset.config}
                selectedPeriode={selectedPeriode}
                availablePeriodes={availablePeriodes}
                onSelectPeriode={setSelectedPeriode}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={dataset.transaksi}
                masterKategori={dataset.masterKategori}
                loading={loading}
              />
            )}

            {publicTab === 'transaksi' && (
              <PublicTransactionsView
                transaksiList={dataset.transaksi}
                availablePeriodes={availablePeriodes}
                defaultPeriode={selectedPeriode}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
              />
            )}

            {publicTab === 'kebutuhan' && (
              <KafalahNeedsView
                isAdmin={false}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={dataset.transaksi}
              />
            )}
          </>
        ) : (
          <>
            {adminTab === 'dashboard' && (
              <DashboardView
                config={dataset.config}
                selectedPeriode={selectedPeriode}
                availablePeriodes={availablePeriodes}
                onSelectPeriode={setSelectedPeriode}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={dataset.transaksi}
                masterKategori={dataset.masterKategori}
                loading={loading}
              />
            )}

            {adminTab === 'import-pdf' && (
              <AdminImportPdfView
                config={dataset.config}
                logUploadList={dataset.logUploadPdf}
                onCheckDuplicates={api.previewCheckDuplicates}
                onImportBatch={handleImportBatch}
              />
            )}

            {adminTab === 'kelola-transaksi' && (
              <AdminTransactionsView
                transaksiList={dataset.transaksi}
                availablePeriodes={availablePeriodes}
                defaultPeriode={selectedPeriode}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
                onUpdateKlasifikasi={handleUpdateKlasifikasi}
                onDeleteTransaksi={handleDeleteTransaksi}
              />
            )}

            {adminTab === 'kebutuhan' && (
              <KafalahNeedsView
                isAdmin={true}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={dataset.transaksi}
                onSave={handleSaveKebutuhan}
                onDelete={handleDeleteKebutuhan}
              />
            )}

            {adminTab === 'pengaturan' && (
              <AdminSettingsView
                config={dataset.config}
                gasUrl={gasUrl}
                dataSource={dataSource}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
                onSaveGasUrlAndSync={handleSaveGasUrlAndSync}
                onSaveAppConfig={handleSaveAppConfig}
                onUploadLogo={handleUploadLogo}
                onUpdateAdminCode={handleUpdateAdminCode}
                onSaveKategori={handleSaveKategori}
                onSaveSumberDana={handleSaveSumberDana}
              />
            )}
          </>
        )}
      </main>

      {/* Footer Minimalis Bersih */}
      <footer className="border-t border-slate-200/70 bg-white/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            Sistem Manajemen Kafalah Dai &amp; Mutasi Rekening · {dataset.config.namaLembaga}
          </p>
          <p className="font-mono-tabular">
            Rekening BSI {dataset.config.noRekeningBsi}
          </p>
        </div>
      </footer>

      {/* Modal Kode Akses Admin */}
      <AdminAuthModal
        isOpen={authModalOpen}
        logoUrl={dataset.config.logoUrl}
        namaLembaga={dataset.config.namaLembaga}
        onClose={() => setAuthModalOpen(false)}
        onVerify={handleVerifyAdmin}
      />

      {/* Notifikasi Toast */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
