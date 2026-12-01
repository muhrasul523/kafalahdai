import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, RefreshCw, Shield } from 'lucide-react';
import { AdminAuthModal } from './components/AdminAuthModal';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AdminImportPdfView } from './components/AdminImportPdfView';
import { AdminSettingsView } from './components/AdminSettingsView';
import { AdminTransactionsView } from './components/AdminTransactionsView';
import { AppLogo } from './components/AppLogo';
import { DashboardView } from './components/DashboardView';
import { KafalahNeedsView } from './components/KafalahNeedsView';
import { KafalahRecapView } from './components/KafalahRecapView';
import { PublicTransactionsView } from './components/PublicTransactionsView';
import { ToastNotification } from './components/ToastNotification';
import { createInitialSeedDataset } from './data/initialSeedData';
import { useTabPersistentState } from './hooks/useTabPersistentState';
import * as api from './services/apiService';
import type {
  AdminTab,
  AppDataset,
  AppRole,
  BerlakuUntuk,
  ParsedBsiTransaction,
  PublicTab,
  RowSaveStatus,
  StatusKlasifikasi,
  ToastMessage,
  TransaksiPatchItem,
} from './types/kafalah';
import {
  applyDynamicFavicon,
  setCachedLogoDataUrl,
} from './utils/brandingAssets';
import {
  getCurrentPeriode,
  isTransactionPending,
  isTransactionVerified,
} from './utils/formatters';

export default function App() {
  const currentPeriode = getCurrentPeriode();

  // Hidrasi INSTAN dari cache SWR lokal (<50ms, tanpa layar loading membeku)
  const initialHydration = useMemo(() => api.readCachedDataset(), []);

  const [dataset, setDataset] = useState<AppDataset>(
    () => initialHydration?.dataset ?? createInitialSeedDataset()
  );
  const [dataSource, setDataSource] = useState<'live-gas' | 'local-preview'>(
    () => initialHydration?.source ?? (api.isLiveBackendConfigured() ? 'live-gas' : 'local-preview')
  );
  const [gasUrl, setGasUrl] = useState<string>(() => api.getSavedGasUrl());
  const [loading, setLoading] = useState<boolean>(
    () => !initialHydration && api.isLiveBackendConfigured()
  );
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Role & Navigation (persisten saat berpindah tab)
  const [role, setRole] = useState<AppRole>('public');
  const [adminCode, setAdminCode] = useState<string>('');
  const [publicTab, setPublicTab] = useTabPersistentState<PublicTab>('app:publicTab', 'dashboard');
  const [adminTab, setAdminTab] = useTabPersistentState<AdminTab>('app:adminTab', 'dashboard');
  const [adminTxJumpRequest, setAdminTxJumpRequest] = useState<{
    status: 'UNSET' | 'IGNORED';
    seq: number;
  } | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  // Default periode dashboard selalu bulan ini / berjalan (YYYY-MM), persisten antar tab
  const [selectedPeriode, setSelectedPeriode] = useTabPersistentState<string>(
    'app:selectedPeriode',
    currentPeriode
  );

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // === ANTREAN SIMPAN VERIFIKASI LATAR BELAKANG (NON-BLOCKING BATCHED QUEUE) ===
  const [rowSaveStatuses, setRowSaveStatuses] = useState<Record<string, RowSaveStatus>>({});
  const pendingPatchesRef = useRef<Map<string, TransaksiPatchItem>>(new Map());
  const lastAttemptedPatchesRef = useRef<Map<string, TransaksiPatchItem>>(new Map());
  const flushTimerRef = useRef<number | null>(null);
  const flushingRef = useRef<boolean>(false);
  const savedClearTimersRef = useRef<Map<string, number>>(new Map());
  const reorderKatTimerRef = useRef<number | null>(null);
  const reorderSbrTimerRef = useRef<number | null>(null);
  const adminCodeRef = useRef<string>(adminCode);
  adminCodeRef.current = adminCode;

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Mutator terpusat agar state + cache SWR lokal selalu sinkron instan
  const updateDatasetOptimistic = useCallback((updater: (prev: AppDataset) => AppDataset) => {
    setDataset((prev) => {
      const next = updater(prev);
      api.writeCachedDataset(next);
      return next;
    });
  }, []);

  // Terapkan favicon dinamis WAJIB memakai logo yang diunggah admin
  useEffect(() => {
    applyDynamicFavicon(dataset.config.logoUrl);
  }, [dataset.config.logoUrl]);

  // Bersihkan timer antrean saat unmount
  useEffect(() => {
    return () => {
      if (flushTimerRef.current) window.clearTimeout(flushTimerRef.current);
      if (reorderKatTimerRef.current) window.clearTimeout(reorderKatTimerRef.current);
      if (reorderSbrTimerRef.current) window.clearTimeout(reorderSbrTimerRef.current);
      savedClearTimersRef.current.forEach((t) => window.clearTimeout(t));
      savedClearTimersRef.current.clear();
    };
  }, []);

  const loadData = useCallback(
    async (options: { isManualRefresh?: boolean; silent?: boolean } = {}) => {
      const { isManualRefresh = false, silent = false } = options;
      if (isManualRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const res = await api.fetchInitialData();
        // Jangan timpa baris yang sedang dalam antrean simpan latar belakang
        setDataset((prev) => {
          if (pendingPatchesRef.current.size === 0) {
            return res.dataset;
          }
          const prevMap = new Map(prev.transaksi.map((t) => [t.txId, t]));
          const mergedTx = res.dataset.transaksi.map((tx) =>
            pendingPatchesRef.current.has(tx.txId) ? prevMap.get(tx.txId) ?? tx : tx
          );
          const merged = { ...res.dataset, transaksi: mergedTx };
          api.writeCachedDataset(merged);
          return merged;
        });
        setDataSource(res.source);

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
        if (!silent || isManualRefresh) {
          pushToast(
            'error',
            'Gagal menyinkronkan data dari server',
            err instanceof Error ? err.message : 'Periksa kembali URL Web App Apps Script.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [pushToast]
  );

  // Sinkronisasi di latar belakang saat aplikasi dibuka (tanpa menghalangi tampilan)
  useEffect(() => {
    void loadData({ silent: Boolean(initialHydration) });
  }, [loadData, initialHydration]);

  // Halaman Publik HANYA menampilkan & menghitung transaksi yang SUDAH DIVERIFIKASI
  const verifiedTransaksiList = useMemo(
    () => dataset.transaksi.filter((tx) => isTransactionVerified(tx)),
    [dataset.transaksi]
  );

  // Hitungan badge "Verifikasi (N)" HANYA menghitung yang masih menunggu (tidak termasuk Diabaikan)
  const unverifiedTotalCount = useMemo(
    () => dataset.transaksi.filter((tx) => isTransactionPending(tx)).length,
    [dataset.transaksi]
  );

  const existingTxIdSet = useMemo(
    () => new Set(dataset.transaksi.map((t) => t.txId)),
    [dataset.transaksi]
  );

  const availablePeriodesAdmin = useMemo(() => {
    const set = new Set<string>([currentPeriode]);
    dataset.kebutuhanKafalah.forEach((k) => k.periode && set.add(k.periode));
    dataset.transaksi.forEach((t) => t.periode && set.add(t.periode));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentPeriode, dataset.kebutuhanKafalah, dataset.transaksi]);

  const availablePeriodesPublic = useMemo(() => {
    const set = new Set<string>([currentPeriode]);
    dataset.kebutuhanKafalah.forEach((k) => k.periode && set.add(k.periode));
    verifiedTransaksiList.forEach((t) => t.periode && set.add(t.periode));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentPeriode, dataset.kebutuhanKafalah, verifiedTransaksiList]);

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
      pushToast('success', 'Berhasil masuk Mode Admin', 'Akses penuh manajemen & verifikasi aktif.');
      return true;
    }
    return false;
  };

  const handleExitAdmin = () => {
    setRole('public');
    setAdminCode('');
    setPublicTab('dashboard');
    pushToast(
      'info',
      'Kembali ke Mode Publik',
      'Hanya menampilkan data transaksi yang telah diverifikasi.'
    );
  };

  const openVerificationQueue = () => {
    setAdminTxJumpRequest((prev) => ({ status: 'UNSET', seq: (prev?.seq ?? 0) + 1 }));
    setAdminTab('kelola-transaksi');
  };

  const openIgnoredQueue = () => {
    setAdminTxJumpRequest((prev) => ({ status: 'IGNORED', seq: (prev?.seq ?? 0) + 1 }));
    setAdminTab('kelola-transaksi');
  };

  // === FLUSH ANTREAN VERIFIKASI LATAR BELAKANG ===
  const flushPendingPatches = useCallback(async () => {
    if (flushingRef.current) return;
    if (pendingPatchesRef.current.size === 0) return;

    flushingRef.current = true;
    const batchEntries = Array.from(pendingPatchesRef.current.entries());
    pendingPatchesRef.current.clear();

    const updates: TransaksiPatchItem[] = [];
    for (const [txId, patch] of batchEntries) {
      lastAttemptedPatchesRef.current.set(txId, patch);
      updates.push(patch);
    }

    try {
      await api.batchUpdateTransaksi({
        adminCode: adminCodeRef.current,
        updates,
      });

      const completedIds = updates
        .map((u) => u.txId)
        .filter((txId) => !pendingPatchesRef.current.has(txId));

      if (completedIds.length > 0) {
        setRowSaveStatuses((prev) => {
          const next = { ...prev };
          completedIds.forEach((txId) => {
            next[txId] = 'saved';
          });
          return next;
        });

        // Hilangkan ikon centang otomatis setelah 2.5 detik
        completedIds.forEach((txId) => {
          const prevTimer = savedClearTimersRef.current.get(txId);
          if (prevTimer) window.clearTimeout(prevTimer);
          const timerId = window.setTimeout(() => {
            savedClearTimersRef.current.delete(txId);
            setRowSaveStatuses((prev) => {
              if (prev[txId] !== 'saved') return prev;
              const next = { ...prev };
              delete next[txId];
              return next;
            });
          }, 2500);
          savedClearTimersRef.current.set(txId, timerId);
        });
      }
    } catch (err) {
      setRowSaveStatuses((prev) => {
        const next = { ...prev };
        updates.forEach((u) => {
          if (!pendingPatchesRef.current.has(u.txId)) {
            next[u.txId] = 'error';
          }
        });
        return next;
      });
      pushToast(
        'error',
        'Gagal menyimpan perubahan ke server',
        err instanceof Error
          ? err.message
          : 'Klik tombol Ulangi pada baris transaksi untuk menyimpan kembali.'
      );
    } finally {
      flushingRef.current = false;
      if (pendingPatchesRef.current.size > 0) {
        if (flushTimerRef.current) window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = window.setTimeout(() => {
          flushTimerRef.current = null;
          void flushPendingPatches();
        }, 120);
      }
    }
  }, [pushToast]);

  const scheduleFlush = useCallback(
    (delayMs = 350) => {
      if (flushTimerRef.current) window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null;
        void flushPendingPatches();
      }, delayMs);
    },
    [flushPendingPatches]
  );

  // Optimistic 0ms + antrekan simpan ke background (tidak pernah memblokir kerja admin)
  const handleQueueRowPatch = useCallback(
    (
      txId: string,
      patch: {
        kategori?: string;
        sumberDana?: string;
        keterangan?: string;
        statusKlasifikasi?: StatusKlasifikasi;
      }
    ) => {
      // 1. Update UI + cache lokal seketika (0ms)
      updateDatasetOptimistic((prev) => ({
        ...prev,
        transaksi: prev.transaksi.map((tx) => {
          if (tx.txId !== txId) return tx;

          const nextSumber =
            tx.tipe === 'CR'
              ? patch.sumberDana !== undefined
                ? patch.sumberDana.trim()
                : tx.sumberDana
              : '';
          const nextKeterangan =
            patch.keterangan !== undefined ? patch.keterangan.trim() : tx.keterangan;

          let nextKategori = tx.kategori;
          let computedStatus: StatusKlasifikasi = tx.statusKlasifikasi;

          if (patch.statusKlasifikasi === 'Diabaikan') {
            nextKategori = '';
            computedStatus = 'Diabaikan';
          } else if (patch.statusKlasifikasi === 'Belum Diverifikasi') {
            nextKategori = '';
            computedStatus = 'Belum Diverifikasi';
          } else if (patch.kategori !== undefined) {
            nextKategori = patch.kategori.trim();
            computedStatus =
              nextKategori !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi';
          } else {
            computedStatus =
              tx.statusKlasifikasi === 'Diabaikan'
                ? 'Diabaikan'
                : nextKategori.trim() !== ''
                  ? 'Sudah Diverifikasi'
                  : 'Belum Diverifikasi';
          }

          return {
            ...tx,
            kategori: nextKategori,
            sumberDana: nextSumber,
            keterangan: nextKeterangan,
            statusKlasifikasi: computedStatus,
          };
        }),
      }));

      // 2. Gabungkan patch ke antrean background dengan konsistensi status
      const existing = pendingPatchesRef.current.get(txId) ?? { txId };
      const merged: TransaksiPatchItem = {
        ...existing,
        ...patch,
      };
      if (patch.statusKlasifikasi === 'Diabaikan') {
        merged.kategori = '';
        merged.statusKlasifikasi = 'Diabaikan';
      } else if (patch.statusKlasifikasi === 'Belum Diverifikasi') {
        merged.kategori = '';
        merged.statusKlasifikasi = 'Belum Diverifikasi';
      } else if (patch.kategori !== undefined) {
        const trimmedKat = patch.kategori.trim();
        merged.kategori = trimmedKat;
        merged.statusKlasifikasi =
          trimmedKat !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi';
      }
      pendingPatchesRef.current.set(txId, merged);

      // 3. Tampilkan ikon loading kecil di baris terkait
      const existingClearTimer = savedClearTimersRef.current.get(txId);
      if (existingClearTimer) {
        window.clearTimeout(existingClearTimer);
        savedClearTimersRef.current.delete(txId);
      }
      setRowSaveStatuses((prev) => ({
        ...prev,
        [txId]: 'saving',
      }));

      // 4. Jadwalkan batch flush (otomatis menggabungkan klik cepat dari banyak baris)
      scheduleFlush(350);
    },
    [scheduleFlush, updateDatasetOptimistic]
  );

  const handleRetryRowPatch = useCallback(
    (txId: string) => {
      const last = lastAttemptedPatchesRef.current.get(txId);
      if (!last) return;
      pendingPatchesRef.current.set(txId, last);
      setRowSaveStatuses((prev) => ({ ...prev, [txId]: 'saving' }));
      scheduleFlush(50);
    },
    [scheduleFlush]
  );

  const handleBulkUpdateKlasifikasi = useCallback(
    (params: {
      txIds: string[];
      kategori?: string;
      sumberDana?: string;
      keterangan?: string;
      statusKlasifikasi?: StatusKlasifikasi;
    }) => {
      if (params.txIds.length === 0) return;
      const targetSet = new Set(params.txIds);

      updateDatasetOptimistic((prev) => ({
        ...prev,
        transaksi: prev.transaksi.map((tx) => {
          if (!targetSet.has(tx.txId)) return tx;

          const nextSumber =
            tx.tipe === 'CR'
              ? params.sumberDana !== undefined
                ? params.sumberDana.trim()
                : tx.sumberDana
              : '';
          const nextKeterangan =
            params.keterangan !== undefined ? params.keterangan.trim() : tx.keterangan;

          let nextKategori = tx.kategori;
          let computedStatus: StatusKlasifikasi = tx.statusKlasifikasi;

          if (params.statusKlasifikasi === 'Diabaikan') {
            nextKategori = '';
            computedStatus = 'Diabaikan';
          } else if (params.statusKlasifikasi === 'Belum Diverifikasi') {
            nextKategori = '';
            computedStatus = 'Belum Diverifikasi';
          } else if (params.kategori !== undefined) {
            nextKategori = params.kategori.trim();
            computedStatus =
              nextKategori !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi';
          } else {
            computedStatus =
              tx.statusKlasifikasi === 'Diabaikan'
                ? 'Diabaikan'
                : nextKategori.trim() !== ''
                  ? 'Sudah Diverifikasi'
                  : 'Belum Diverifikasi';
          }

          return {
            ...tx,
            kategori: nextKategori,
            sumberDana: nextSumber,
            keterangan: nextKeterangan,
            statusKlasifikasi: computedStatus,
          };
        }),
      }));

      params.txIds.forEach((txId) => {
        const existing = pendingPatchesRef.current.get(txId) ?? { txId };
        const merged: TransaksiPatchItem = { ...existing };
        if (params.sumberDana !== undefined) merged.sumberDana = params.sumberDana;
        if (params.keterangan !== undefined) merged.keterangan = params.keterangan;

        if (params.statusKlasifikasi === 'Diabaikan') {
          merged.kategori = '';
          merged.statusKlasifikasi = 'Diabaikan';
        } else if (params.statusKlasifikasi === 'Belum Diverifikasi') {
          merged.kategori = '';
          merged.statusKlasifikasi = 'Belum Diverifikasi';
        } else if (params.kategori !== undefined) {
          const trimmedKat = params.kategori.trim();
          merged.kategori = trimmedKat;
          merged.statusKlasifikasi =
            trimmedKat !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi';
        }

        pendingPatchesRef.current.set(txId, merged);

        const prevTimer = savedClearTimersRef.current.get(txId);
        if (prevTimer) {
          window.clearTimeout(prevTimer);
          savedClearTimersRef.current.delete(txId);
        }
      });

      setRowSaveStatuses((prev) => {
        const next = { ...prev };
        params.txIds.forEach((txId) => {
          next[txId] = 'saving';
        });
        return next;
      });

      scheduleFlush(100);
    },
    [scheduleFlush, updateDatasetOptimistic]
  );

  // === HANDLER AKSI ADMIN LAINNYA (OPTIMISTIK, TANPA RELOAD PENUH) ===

  const handleCheckDuplicates = useCallback(
    (transactions: ParsedBsiTransaction[]) =>
      api.previewCheckDuplicates(transactions, existingTxIdSet),
    [existingTxIdSet]
  );

  const handleImportBatch = async (params: {
    transactions: ParsedBsiTransaction[];
    periodeMutasi: string;
    originalFileName: string;
    pdfBase64: string;
    fileBase64?: string;
    fileMimeType?: string;
    driveFolderId: string;
  }) => {
    const res = await api.importMutasiBatch({
      adminCode,
      ...params,
    });

    if (Array.isArray(res.insertedTransactions) && res.insertedTransactions.length > 0) {
      updateDatasetOptimistic((prev) => {
        const existingIds = new Set(prev.transaksi.map((t) => t.txId));
        const fresh = res.insertedTransactions!.filter((t) => !existingIds.has(t.txId));
        return {
          ...prev,
          transaksi: [...fresh, ...prev.transaksi],
          logUploadPdf: res.logEntry
            ? [res.logEntry, ...prev.logUploadPdf]
            : prev.logUploadPdf,
        };
      });
    } else if (res.logEntry) {
      updateDatasetOptimistic((prev) => ({
        ...prev,
        logUploadPdf: [res.logEntry, ...prev.logUploadPdf],
      }));
      if (res.transaksiBaru > 0) {
        void loadData({ silent: true });
      }
    }

    pushToast('success', 'Impor Mutasi Selesai', res.message);
    return res;
  };

  const handleDeleteTransaksi = async (txId: string) => {
    try {
      const res = await api.deleteTransaksi(adminCode, txId);
      pendingPatchesRef.current.delete(txId);
      updateDatasetOptimistic((prev) => ({
        ...prev,
        transaksi: prev.transaksi.filter((t) => t.txId !== txId),
      }));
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

  const handleSaveKebutuhan = async (payload: api.SaveKebutuhanPayload) => {
    try {
      const res = await api.saveKebutuhanKafalah({
        adminCode,
        ...payload,
      });
      updateDatasetOptimistic((prev) => {
        const idx = prev.kebutuhanKafalah.findIndex(
          (k) =>
            k.idKebutuhan === res.item.idKebutuhan || k.periode === res.item.periode
        );
        const list = [...prev.kebutuhanKafalah];
        if (idx >= 0) list[idx] = res.item;
        else list.unshift(res.item);
        list.sort((a, b) => b.periode.localeCompare(a.periode));
        return { ...prev, kebutuhanKafalah: list };
      });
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
      updateDatasetOptimistic((prev) => ({
        ...prev,
        kebutuhanKafalah: prev.kebutuhanKafalah.filter(
          (k) => k.idKebutuhan !== idKebutuhan
        ),
      }));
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
    await loadData({ isManualRefresh: true });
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
      updateDatasetOptimistic((prev) => ({ ...prev, config: res.config }));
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

      if (params.resetToDefault) {
        setCachedLogoDataUrl('');
      } else if (params.base64Data) {
        setCachedLogoDataUrl(params.base64Data);
      }

      updateDatasetOptimistic((prev) => ({
        ...prev,
        config: {
          ...prev.config,
          logoUrl: res.logoUrl,
          logoDriveId: res.logoDriveId,
        },
      }));
      applyDynamicFavicon(res.logoUrl || params.base64Data || '');
      pushToast(
        'success',
        'Logo & Favicon diperbarui',
        `${res.message} Favicon browser langsung diperbarui otomatis.`
      );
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
      updateDatasetOptimistic((prev) => {
        if (params.mode === 'delete' && params.idKategori) {
          return {
            ...prev,
            masterKategori: prev.masterKategori.filter(
              (k) => k.idKategori !== params.idKategori
            ),
          };
        }
        if (res.item) {
          const idx = prev.masterKategori.findIndex(
            (k) => k.idKategori === res.item!.idKategori
          );
          const list = [...prev.masterKategori];
          if (idx >= 0) list[idx] = res.item;
          else list.push(res.item);
          return { ...prev, masterKategori: list };
        }
        return prev;
      });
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
      updateDatasetOptimistic((prev) => {
        if (params.mode === 'delete' && params.idSumber) {
          return {
            ...prev,
            masterSumberDana: prev.masterSumberDana.filter(
              (s) => s.idSumber !== params.idSumber
            ),
          };
        }
        if (res.item) {
          const idx = prev.masterSumberDana.findIndex(
            (s) => s.idSumber === res.item!.idSumber
          );
          const list = [...prev.masterSumberDana];
          if (idx >= 0) list[idx] = res.item;
          else list.push(res.item);
          return { ...prev, masterSumberDana: list };
        }
        return prev;
      });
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

  const handleBatchSaveKategori = async (
    items: Array<{
      namaKategori: string;
      berlakuUntuk: BerlakuUntuk;
      warnaBadge: string;
      aktif?: boolean;
    }>
  ) => {
    try {
      const res = await api.batchSaveMasterKategori({
        adminCode,
        items,
      });
      if (res.items.length > 0) {
        updateDatasetOptimistic((prev) => ({
          ...prev,
          masterKategori: [...prev.masterKategori, ...res.items],
        }));
      }
      pushToast('success', 'Kategori Ditambahkan Sekaligus', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menambahkan kategori sekaligus',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleBatchSaveSumberDana = async (
    items: Array<{
      namaSumber: string;
      keterangan?: string;
      aktif?: boolean;
    }>
  ) => {
    try {
      const res = await api.batchSaveMasterSumberDana({
        adminCode,
        items,
      });
      if (res.items.length > 0) {
        updateDatasetOptimistic((prev) => ({
          ...prev,
          masterSumberDana: [...prev.masterSumberDana, ...res.items],
        }));
      }
      pushToast('success', 'Sumber Dana Ditambahkan Sekaligus', res.message);
    } catch (err) {
      pushToast(
        'error',
        'Gagal menambahkan sumber dana sekaligus',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleReorderKategori = useCallback(
    (orderedIds: string[], onDone?: (ok: boolean) => void) => {
      const rankMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
      updateDatasetOptimistic((prev) => ({
        ...prev,
        masterKategori: [...prev.masterKategori]
          .sort(
            (a, b) =>
              (rankMap.get(a.idKategori) ?? 9999) - (rankMap.get(b.idKategori) ?? 9999)
          )
          .map((k, idx) => ({ ...k, urutan: idx + 1 })),
      }));

      if (reorderKatTimerRef.current) window.clearTimeout(reorderKatTimerRef.current);
      reorderKatTimerRef.current = window.setTimeout(async () => {
        reorderKatTimerRef.current = null;
        try {
          await api.reorderMasterKategori(adminCodeRef.current, orderedIds);
          onDone?.(true);
        } catch (err) {
          onDone?.(false);
          pushToast(
            'error',
            'Gagal menyimpan urutan kategori',
            err instanceof Error ? err.message : undefined
          );
        }
      }, 450);
    },
    [pushToast, updateDatasetOptimistic]
  );

  const handleReorderSumberDana = useCallback(
    (orderedIds: string[], onDone?: (ok: boolean) => void) => {
      const rankMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
      updateDatasetOptimistic((prev) => ({
        ...prev,
        masterSumberDana: [...prev.masterSumberDana]
          .sort(
            (a, b) => (rankMap.get(a.idSumber) ?? 9999) - (rankMap.get(b.idSumber) ?? 9999)
          )
          .map((s, idx) => ({ ...s, urutan: idx + 1 })),
      }));

      if (reorderSbrTimerRef.current) window.clearTimeout(reorderSbrTimerRef.current);
      reorderSbrTimerRef.current = window.setTimeout(async () => {
        reorderSbrTimerRef.current = null;
        try {
          await api.reorderMasterSumberDana(adminCodeRef.current, orderedIds);
          onDone?.(true);
        } catch (err) {
          onDone?.(false);
          pushToast(
            'error',
            'Gagal menyimpan urutan sumber dana',
            err instanceof Error ? err.message : undefined
          );
        }
      }, 450);
    },
    [pushToast, updateDatasetOptimistic]
  );

  const publicNavItems: Array<{ key: PublicTab; label: string }> = [
    { key: 'dashboard', label: 'Beranda' },
    { key: 'rekap-kafalah', label: 'Rekap Kafalah' },
    { key: 'transaksi', label: 'Mutasi Transaksi' },
    { key: 'kebutuhan', label: 'Kebutuhan Kafalah' },
  ];

  const adminNavItems: Array<{ key: AdminTab; label: string }> = [
    { key: 'dashboard', label: 'Beranda Admin' },
    { key: 'rekap-kafalah', label: 'Rekap Kafalah' },
    { key: 'import-pdf', label: 'Impor Mutasi' },
    {
      key: 'kelola-transaksi',
      label:
        unverifiedTotalCount > 0
          ? `Verifikasi (${unverifiedTotalCount})`
          : 'Verifikasi',
    },
    { key: 'kebutuhan', label: 'Kebutuhan' },
    { key: 'pengaturan', label: 'Pengaturan' },
  ];

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip">
      {/* Header Tunggal Frosted Glass (Anti-Overlap Mobile & Desktop) */}
      <header className="sticky top-0 z-40 glass-header">
        <div className="w-full lg:w-[95%] mx-auto px-3.5 sm:px-5 lg:px-0 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-5">
          {/* Zona 1: Brand & Logo Interaktif */}
          <button
            type="button"
            onClick={handleLogoClick}
            title={
              role === 'public'
                ? 'Klik logo untuk masuk Mode Admin'
                : 'Kembali ke Beranda Admin'
            }
            className="flex items-center gap-2.5 sm:gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30 rounded-xl pr-1 py-1 cursor-pointer min-w-0"
          >
            <AppLogo
              logoUrl={dataset.config.logoUrl}
              alt={dataset.config.namaLembaga}
              sizeClass="w-9 h-9 sm:w-10 sm:h-10"
            />
            <span className="text-xs sm:text-base font-bold tracking-tight text-slate-900 group-hover:text-emerald-800 transition-colors truncate max-w-[155px] sm:max-w-[220px] xl:max-w-none">
              {dataset.config.namaLembaga}
            </span>
          </button>

          {/* Zona 2: Navigasi Desktop */}
          <nav
            aria-label="Navigasi utama"
            className="hidden lg:flex items-center gap-5 text-sm font-semibold"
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
                      className={`py-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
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

          {/* Zona 3: Sinkronisasi & Aksi Keluar Admin */}
          <div className="flex items-center gap-2 shrink-0">
            {role === 'public' ? (
              refreshing ? (
                <RefreshCw
                  aria-label="Menyinkronkan data di latar belakang"
                  className="w-3.5 h-3.5 text-emerald-700 animate-spin"
                />
              ) : null
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                <span className="hidden xl:inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 whitespace-nowrap">
                  <Shield className="w-3.5 h-3.5" />
                  Mode Admin
                </span>
                <button
                  type="button"
                  onClick={() => void loadData({ isManualRefresh: true })}
                  disabled={refreshing}
                  aria-label="Muat ulang data"
                  className="p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/70 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleExitAdmin}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="sm:hidden">Keluar</span>
                  <span className="hidden sm:inline">Keluar ke Publik</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigasi Mobile / Tablet */}
        <nav
          aria-label="Navigasi seluler"
          className="lg:hidden border-t border-slate-200/60 px-3.5 py-1.5 overflow-x-auto flex items-center gap-4 text-xs font-semibold"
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
                    className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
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
      <main className="flex-1 w-full lg:w-[95%] mx-auto px-3.5 sm:px-5 lg:px-0 py-5 sm:py-7">
        {role === 'public' ? (
          <>
            {publicTab === 'dashboard' && (
              <DashboardView
                config={dataset.config}
                selectedPeriode={selectedPeriode}
                availablePeriodes={availablePeriodesPublic}
                onSelectPeriode={setSelectedPeriode}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={verifiedTransaksiList}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
                loading={loading}
              />
            )}

            {publicTab === 'rekap-kafalah' && (
              <KafalahRecapView
                isAdmin={false}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={verifiedTransaksiList}
              />
            )}

            {publicTab === 'transaksi' && (
              <PublicTransactionsView
                transaksiList={verifiedTransaksiList}
                availablePeriodes={availablePeriodesPublic}
                defaultPeriode={selectedPeriode}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
              />
            )}

            {publicTab === 'kebutuhan' && (
              <KafalahNeedsView
                isAdmin={false}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={verifiedTransaksiList}
              />
            )}
          </>
        ) : (
          <>
            {adminTab === 'dashboard' && (
              <AdminDashboardView
                config={dataset.config}
                selectedPeriode={selectedPeriode}
                availablePeriodes={availablePeriodesAdmin}
                onSelectPeriode={setSelectedPeriode}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={dataset.transaksi}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
                logUploadList={dataset.logUploadPdf}
                loading={loading}
                onGoToVerifyUnverified={openVerificationQueue}
                onGoToViewIgnored={openIgnoredQueue}
                onGoToImportPdf={() => setAdminTab('import-pdf')}
              />
            )}

            {adminTab === 'rekap-kafalah' && (
              <KafalahRecapView
                isAdmin={true}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={dataset.transaksi}
              />
            )}

            {adminTab === 'import-pdf' && (
              <AdminImportPdfView
                config={dataset.config}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
                logUploadList={dataset.logUploadPdf}
                onCheckDuplicates={handleCheckDuplicates}
                onImportBatch={handleImportBatch}
                onGoToVerifyUnverified={openVerificationQueue}
              />
            )}

            {adminTab === 'kelola-transaksi' && (
              <AdminTransactionsView
                transaksiList={dataset.transaksi}
                availablePeriodes={availablePeriodesAdmin}
                defaultPeriode={selectedPeriode}
                statusJumpRequest={adminTxJumpRequest}
                masterKategori={dataset.masterKategori}
                masterSumberDana={dataset.masterSumberDana}
                rowSaveStatuses={rowSaveStatuses}
                onQueueRowPatch={handleQueueRowPatch}
                onRetryRowPatch={handleRetryRowPatch}
                onBulkUpdateKlasifikasi={handleBulkUpdateKlasifikasi}
                onDeleteTransaksi={handleDeleteTransaksi}
              />
            )}

            {adminTab === 'kebutuhan' && (
              <KafalahNeedsView
                isAdmin={true}
                kebutuhanList={dataset.kebutuhanKafalah}
                transaksiList={verifiedTransaksiList}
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
                onBatchSaveKategori={handleBatchSaveKategori}
                onReorderKategori={handleReorderKategori}
                onSaveSumberDana={handleSaveSumberDana}
                onBatchSaveSumberDana={handleBatchSaveSumberDana}
                onReorderSumberDana={handleReorderSumberDana}
              />
            )}
          </>
        )}
      </main>

      {/* Footer Minimalis Bersih */}
      <footer className="border-t border-slate-200/70 bg-white/75">
        <div className="w-full lg:w-[95%] mx-auto px-4 sm:px-5 lg:px-0 py-4 sm:py-5 flex flex-col sm:flex-row items-center justify-between gap-1.5 text-xs text-slate-500 text-center sm:text-left">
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
