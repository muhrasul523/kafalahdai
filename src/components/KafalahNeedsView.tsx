import React, { useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import type { KebutuhanKafalah, MutasiTransaksi } from '../types/kafalah';
import type { SaveKebutuhanPayload } from '../services/apiService';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  formatTimestampDisplay,
  getCurrentPeriode,
  getNextPeriode,
  normalizeKebutuhanItem,
} from '../utils/formatters';

interface KafalahNeedsViewProps {
  isAdmin: boolean;
  kebutuhanList: KebutuhanKafalah[];
  transaksiList: MutasiTransaksi[];
  onSave?: (payload: SaveKebutuhanPayload) => Promise<void>;
  onDelete?: (idKebutuhan: string) => Promise<void>;
}

export const KafalahNeedsView: React.FC<KafalahNeedsViewProps> = ({
  isAdmin,
  kebutuhanList,
  transaksiList,
  onSave,
  onDelete,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string>('');
  const [periode, setPeriode] = useState<string>(getCurrentPeriode());

  // 4 Kategori manual: Jumlah Penerima + Total Nominal langsung (TANPA dikali)
  const [jumlahDai, setJumlahDai] = useState<string>('0');
  const [nominalDai, setNominalDai] = useState<string>('0');
  const [jumlahDaiyah, setJumlahDaiyah] = useState<string>('0');
  const [nominalDaiyah, setNominalDaiyah] = useState<string>('0');
  const [jumlahTimLajnah, setJumlahTimLajnah] = useState<string>('0');
  const [nominalTimLajnah, setNominalTimLajnah] = useState<string>('0');
  const [jumlahSupportLainnya, setJumlahSupportLainnya] = useState<string>('0');
  const [nominalSupportLainnya, setNominalSupportLainnya] = useState<string>('0');
  const [catatan, setCatatan] = useState('');

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<KebutuhanKafalah | null>(null);

  const normalizedList = useMemo(
    () =>
      kebutuhanList
        .map((item) => normalizeKebutuhanItem(item))
        .sort((a, b) => b.periode.localeCompare(a.periode)),
    [kebutuhanList]
  );

  // Dana masuk pada bulan N+1 (pasangan realisasi kafalah bulan N)
  const danaMasukByPeriode = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transaksiList) {
      if (tx.tipe === 'CR' && tx.periode) {
        map.set(tx.periode, (map.get(tx.periode) ?? 0) + tx.nominal);
      }
    }
    return map;
  }, [transaksiList]);

  const liveTotals = useMemo(() => {
    const n = (v: string) => Math.max(0, Number(v) || 0);
    const totalPenerima =
      n(jumlahDai) + n(jumlahDaiyah) + n(jumlahTimLajnah) + n(jumlahSupportLainnya);
    const totalKebutuhan =
      n(nominalDai) + n(nominalDaiyah) + n(nominalTimLajnah) + n(nominalSupportLainnya);
    return { totalPenerima, totalKebutuhan };
  }, [
    jumlahDai,
    nominalDai,
    jumlahDaiyah,
    nominalDaiyah,
    jumlahTimLajnah,
    nominalTimLajnah,
    jumlahSupportLainnya,
    nominalSupportLainnya,
  ]);

  const openCreateForm = () => {
    setEditingId('');
    setPeriode(getCurrentPeriode());
    setJumlahDai('');
    setNominalDai('');
    setJumlahDaiyah('');
    setNominalDaiyah('');
    setJumlahTimLajnah('');
    setNominalTimLajnah('');
    setJumlahSupportLainnya('');
    setNominalSupportLainnya('');
    setCatatan('');
    setFormOpen(true);
  };

  const openEditForm = (item: KebutuhanKafalah) => {
    const k = normalizeKebutuhanItem(item);
    setEditingId(k.idKebutuhan);
    setPeriode(k.periode);
    setJumlahDai(String(k.jumlahDai));
    setNominalDai(String(k.nominalDai));
    setJumlahDaiyah(String(k.jumlahDaiyah));
    setNominalDaiyah(String(k.nominalDaiyah));
    setJumlahTimLajnah(String(k.jumlahTimLajnah));
    setNominalTimLajnah(String(k.nominalTimLajnah));
    setJumlahSupportLainnya(String(k.jumlahSupportLainnya));
    setNominalSupportLainnya(String(k.nominalSupportLainnya));
    setCatatan(k.catatan || '');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSave) return;
    if (!/^\d{4}-\d{2}$/.test(periode)) return;

    const toNum = (v: string) => Math.max(0, Number(v) || 0);
    setSaving(true);
    try {
      await onSave({
        idKebutuhan: editingId || undefined,
        periode,
        jumlahDai: toNum(jumlahDai),
        nominalDai: toNum(nominalDai),
        jumlahDaiyah: toNum(jumlahDaiyah),
        nominalDaiyah: toNum(nominalDaiyah),
        jumlahTimLajnah: toNum(jumlahTimLajnah),
        nominalTimLajnah: toNum(nominalTimLajnah),
        jumlahSupportLainnya: toNum(jumlahSupportLainnya),
        nominalSupportLainnya: toNum(nominalSupportLainnya),
        catatan: catatan.trim(),
      });
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem || !onDelete) return;
    setDeletingId(confirmDeleteItem.idKebutuhan);
    try {
      await onDelete(confirmDeleteItem.idKebutuhan);
      setConfirmDeleteItem(null);
    } finally {
      setDeletingId(null);
    }
  };

  const categoryFields = [
    {
      key: 'dai',
      label: 'Dai',
      countVal: jumlahDai,
      setCount: setJumlahDai,
      nominalVal: nominalDai,
      setNominal: setNominalDai,
    },
    {
      key: 'daiyah',
      label: 'Daiyah',
      countVal: jumlahDaiyah,
      setCount: setJumlahDaiyah,
      nominalVal: nominalDaiyah,
      setNominal: setNominalDaiyah,
    },
    {
      key: 'tim-lajnah',
      label: 'Tim Lajnah',
      countVal: jumlahTimLajnah,
      setCount: setJumlahTimLajnah,
      nominalVal: nominalTimLajnah,
      setNominal: setNominalTimLajnah,
    },
    {
      key: 'support',
      label: 'Support Lainnya',
      countVal: jumlahSupportLainnya,
      setCount: setJumlahSupportLainnya,
      nominalVal: nominalSupportLainnya,
      setNominal: setNominalSupportLainnya,
    },
  ];

  return (
    <div className="space-y-5">
      <section className="glass-panel rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">
            {isAdmin ? 'Input Kebutuhan Kafalah Bulanan' : 'Daftar Kebutuhan Kafalah Bulanan'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Pilih bulan lalu isi langsung jumlah penerima dan total nominal untuk Dai, Daiyah, Tim Lajnah, dan Support Lainnya (tanpa dikali otomatis).'
              : 'Rincian jumlah penerima dan total kebutuhan kafalah setiap bulan untuk Dai, Daiyah, Tim Lajnah, dan Support Lainnya.'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            Input Bulan Baru
          </button>
        )}
      </section>

      {/* Form Input 4 Kategori (Khusus Admin — Tanpa Perkalian Otomatis) */}
      {isAdmin && formOpen && (
        <section className="glass-panel rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200/70 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingId
                  ? `Edit Kebutuhan Kafalah ${formatPeriodeLabel(periode)}`
                  : 'Input Kebutuhan Kafalah Bulanan'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Isi jumlah penerima dan total nominal (Rp) masing-masing kategori secara langsung.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Tutup form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilih Bulan Kafalah
                </label>
                <input
                  type="month"
                  value={periode}
                  onChange={(e) => setPeriode(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {periode && (
                  <p className="text-[11px] text-emerald-700 mt-1">
                    Di tab Rekap Kafalah akan disandingkan dengan mutasi{' '}
                    <strong>{formatPeriodeLabel(getNextPeriode(periode))}</strong>.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Bulan Ini (Opsional)
                </label>
                <input
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Tambahan 2 dai binaan baru bulan ini"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            {/* 4 Kategori Input Manual */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {categoryFields.map((cat) => (
                <div
                  key={cat.key}
                  className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-4 space-y-3"
                >
                  <p className="text-sm font-bold text-slate-900">{cat.label}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Jumlah Penerima
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={cat.countVal}
                        onChange={(e) => cat.setCount(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Total Nominal (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={cat.nominalVal}
                        onChange={(e) => cat.setNominal(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-mono-tabular font-semibold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Ringkasan Otomatis Penjumlahan 4 Kategori */}
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/80 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-emerald-950">
                <span className="font-semibold">Total Akumulasi 4 Kategori:</span>{' '}
                <strong className="font-mono-tabular">
                  {formatNumberId(liveTotals.totalPenerima)} penerima
                </strong>
              </div>
              <div className="text-base sm:text-lg font-extrabold font-mono-tabular text-emerald-900">
                {formatRupiah(liveTotals.totalKebutuhan)}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Simpan Kebutuhan
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Daftar Kebutuhan Kafalah per Bulan */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {normalizedList.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada data kebutuhan kafalah bulanan
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {isAdmin
                ? 'Klik tombol "Input Bulan Baru" di atas untuk menambahkan kebutuhan kafalah.'
                : 'Data kebutuhan kafalah bulanan akan muncul setelah diisi oleh Admin.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                    <th className="py-3.5 px-5">Bulan Kafalah</th>
                    <th className="py-3.5 px-3 text-right">Dai</th>
                    <th className="py-3.5 px-3 text-right">Daiyah</th>
                    <th className="py-3.5 px-3 text-right">Tim Lajnah</th>
                    <th className="py-3.5 px-3 text-right">Support Lainnya</th>
                    <th className="py-3.5 px-4 text-right">Total Kebutuhan</th>
                    <th className="py-3.5 px-4 text-right">Dana Masuk (N+1)</th>
                    {isAdmin && <th className="py-3.5 px-5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {normalizedList.map((item) => {
                    const nextPeriode = getNextPeriode(item.periode);
                    const masukNext = danaMasukByPeriode.get(nextPeriode) ?? 0;
                    return (
                      <tr
                        key={item.idKebutuhan}
                        className="hover:bg-emerald-50/30 transition-colors"
                      >
                        <td className="py-3.5 px-5 align-top min-w-[210px]">
                          <div className="text-sm font-bold text-slate-900 whitespace-nowrap">
                            {formatPeriodeLabel(item.periode)}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5 whitespace-nowrap">
                            {formatNumberId(item.totalPenerima)} penerima ·{' '}
                            {formatTimestampDisplay(item.updatedAt)}
                          </div>
                          {item.catatan && (
                            <p className="text-[11px] text-slate-500 mt-1 whitespace-pre-wrap break-words">
                              {item.catatan}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono-tabular">
                          <div className="font-semibold text-slate-900">
                            {formatRupiah(item.nominalDai)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatNumberId(item.jumlahDai)} org
                          </div>
                        </td>
                        <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono-tabular">
                          <div className="font-semibold text-slate-900">
                            {formatRupiah(item.nominalDaiyah)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatNumberId(item.jumlahDaiyah)} org
                          </div>
                        </td>
                        <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono-tabular">
                          <div className="font-semibold text-slate-900">
                            {formatRupiah(item.nominalTimLajnah)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatNumberId(item.jumlahTimLajnah)} org
                          </div>
                        </td>
                        <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono-tabular">
                          <div className="font-semibold text-slate-900">
                            {formatRupiah(item.nominalSupportLainnya)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatNumberId(item.jumlahSupportLainnya)} org
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap font-mono-tabular">
                          <div className="text-sm font-extrabold text-slate-900">
                            {formatRupiah(item.totalKebutuhan)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatNumberId(item.totalPenerima)} total
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap font-mono-tabular">
                          <div className="font-bold text-emerald-800">
                            {formatRupiah(masukNext)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Mutasi {formatPeriodeLabel(nextPeriode)}
                          </div>
                        </td>
                        {isAdmin && (
                          <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditForm(item)}
                                aria-label={`Edit periode ${item.periode}`}
                                className="p-2 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteItem(item)}
                                disabled={deletingId === item.idKebutuhan}
                                aria-label={`Hapus periode ${item.periode}`}
                                className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Card List */}
            <div className="lg:hidden divide-y divide-slate-200/70">
              {normalizedList.map((item) => {
                const nextPeriode = getNextPeriode(item.periode);
                const masukNext = danaMasukByPeriode.get(nextPeriode) ?? 0;
                return (
                  <div key={item.idKebutuhan} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900">
                          {formatPeriodeLabel(item.periode)}
                        </h3>
                        <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          Total {formatNumberId(item.totalPenerima)} penerima
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-extrabold font-mono-tabular text-slate-900">
                          {formatRupiah(item.totalKebutuhan)}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-emerald-700">
                          Masuk {formatPeriodeLabel(nextPeriode)}: {formatRupiah(masukNext)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        { label: 'Dai', c: item.jumlahDai, n: item.nominalDai },
                        { label: 'Daiyah', c: item.jumlahDaiyah, n: item.nominalDaiyah },
                        {
                          label: 'Tim Lajnah',
                          c: item.jumlahTimLajnah,
                          n: item.nominalTimLajnah,
                        },
                        {
                          label: 'Support Lainnya',
                          c: item.jumlahSupportLainnya,
                          n: item.nominalSupportLainnya,
                        },
                      ].map((cat) => (
                        <div
                          key={cat.label}
                          className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5"
                        >
                          <p className="text-[11px] font-semibold text-slate-500">
                            {cat.label} · {formatNumberId(cat.c)} org
                          </p>
                          <p className="font-bold font-mono-tabular text-slate-900 mt-0.5">
                            {formatRupiah(cat.n)}
                          </p>
                        </div>
                      ))}
                    </div>

                    {item.catatan && (
                      <p className="text-xs text-slate-600 leading-relaxed">{item.catatan}</p>
                    )}

                    {isAdmin && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/60">
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:text-emerald-700 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteItem(item)}
                          disabled={deletingId === item.idKebutuhan}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50/70 text-xs font-semibold text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Modal Konfirmasi Hapus */}
      {isAdmin && confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel rounded-3xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Kebutuhan {formatPeriodeLabel(confirmDeleteItem.periode)}?
            </h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Target kafalah sebesar{' '}
              <strong className="font-mono-tabular">
                {formatRupiah(confirmDeleteItem.totalKebutuhan)}
              </strong>{' '}
              akan dihapus dari daftar. Mutasi rekening tidak ikut terhapus.
            </p>
            <div className="flex items-center justify-end gap-2.5 mt-6">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                disabled={Boolean(deletingId)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(deletingId)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800 disabled:opacity-60 cursor-pointer"
              >
                {deletingId ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
