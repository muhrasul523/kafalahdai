import React, { useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import type { KebutuhanKafalah, MutasiTransaksi } from '../types/kafalah';
import {
  formatNumberId,
  formatPeriodeLabel,
  formatRupiah,
  formatTimestampDisplay,
  getCurrentPeriode,
  isKafalahOutflowCategory,
} from '../utils/formatters';

interface KafalahNeedsViewProps {
  isAdmin: boolean;
  kebutuhanList: KebutuhanKafalah[];
  transaksiList: MutasiTransaksi[];
  onSave?: (payload: {
    idKebutuhan?: string;
    periode: string;
    jumlahDai: number;
    nominalPerDai: number;
    totalKebutuhan: number;
    catatan: string;
  }) => Promise<void>;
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
  const [jumlahDai, setJumlahDai] = useState<string>('48');
  const [nominalPerDai, setNominalPerDai] = useState<string>('2000000');
  const [manualTotal, setManualTotal] = useState<string>('');
  const [useManualTotal, setUseManualTotal] = useState(false);
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<KebutuhanKafalah | null>(null);

  const realisasiByPeriode = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transaksiList) {
      if (tx.tipe === 'DB' && isKafalahOutflowCategory(tx.kategori)) {
        map.set(tx.periode, (map.get(tx.periode) ?? 0) + tx.nominal);
      }
    }
    return map;
  }, [transaksiList]);

  const sortedList = useMemo(
    () => [...kebutuhanList].sort((a, b) => b.periode.localeCompare(a.periode)),
    [kebutuhanList]
  );

  const computedAutoTotal = useMemo(() => {
    const j = Math.max(0, Number(jumlahDai) || 0);
    const n = Math.max(0, Number(nominalPerDai) || 0);
    return j * n;
  }, [jumlahDai, nominalPerDai]);

  const finalTotalKebutuhan = useManualTotal
    ? Math.max(0, Number(manualTotal) || 0)
    : computedAutoTotal;

  const openCreateForm = () => {
    setEditingId('');
    setPeriode(getCurrentPeriode());
    setJumlahDai('48');
    setNominalPerDai('2000000');
    setUseManualTotal(false);
    setManualTotal('');
    setCatatan('');
    setFormOpen(true);
  };

  const openEditForm = (item: KebutuhanKafalah) => {
    setEditingId(item.idKebutuhan);
    setPeriode(item.periode);
    setJumlahDai(String(item.jumlahDai));
    setNominalPerDai(String(item.nominalPerDai));
    const expectedAuto = item.jumlahDai * item.nominalPerDai;
    const isCustomTotal = Math.abs(expectedAuto - item.totalKebutuhan) > 1;
    setUseManualTotal(isCustomTotal);
    setManualTotal(String(item.totalKebutuhan));
    setCatatan(item.catatan || '');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSave) return;
    if (!/^\d{4}-\d{2}$/.test(periode)) return;

    setSaving(true);
    try {
      await onSave({
        idKebutuhan: editingId || undefined,
        periode,
        jumlahDai: Math.max(0, Number(jumlahDai) || 0),
        nominalPerDai: Math.max(0, Number(nominalPerDai) || 0),
        totalKebutuhan: finalTotalKebutuhan,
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

  return (
    <div className="space-y-5">
      <section className="glass-panel rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">
            {isAdmin ? 'Kelola Kebutuhan Kafalah Bulanan' : 'Rekap Kebutuhan Kafalah Bulanan'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Tetapkan target jumlah dai dan total kebutuhan kafalah setiap bulan sebagai tolok ukur realisasi di dashboard.'
              : 'Riwayat jumlah dai aktif, standar nominal per dai, target total kebutuhan, dan perbandingan realisasi bulanan.'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            Tambah Periode
          </button>
        )}
      </section>

      {/* Form Tambah/Edit (Khusus Admin) */}
      {isAdmin && formOpen && (
        <section className="glass-panel rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200/70 mb-5">
            <h2 className="text-base font-bold text-slate-900">
              {editingId ? 'Edit Kebutuhan Kafalah' : 'Tambah Kebutuhan Kafalah Periode Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Tutup form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Periode (YYYY-MM)
                </label>
                <input
                  type="month"
                  value={periode}
                  onChange={(e) => setPeriode(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jumlah Dai Aktif
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={jumlahDai}
                  onChange={(e) => setJumlahDai(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nominal Per Dai (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={nominalPerDai}
                  onChange={(e) => setNominalPerDai(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Total Kebutuhan Kafalah
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useManualTotal}
                      onChange={(e) => {
                        setUseManualTotal(e.target.checked);
                        if (e.target.checked && !manualTotal) {
                          setManualTotal(String(computedAutoTotal));
                        }
                      }}
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    Atur total manual
                  </label>
                </div>

                {useManualTotal ? (
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={manualTotal}
                    onChange={(e) => setManualTotal(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-emerald-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                ) : (
                  <div className="w-full px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-sm font-bold text-emerald-900 font-mono-tabular">
                    {formatRupiah(computedAutoTotal)}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Periode (Opsional)
                </label>
                <input
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: 36 Dai daerah binaan & 12 Daiyah aktif"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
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

      {/* Riwayat Kebutuhan Kafalah (Desktop Table + Mobile Cards) */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        {sortedList.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada data kebutuhan kafalah bulanan
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {isAdmin
                ? 'Klik tombol "Tambah Periode" di atas untuk menambahkan target kebutuhan kafalah.'
                : 'Data target kebutuhan bulanan akan muncul setelah ditetapkan oleh admin.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3.5 px-5">Periode</th>
                    <th className="py-3.5 px-4 text-right">Jumlah Dai</th>
                    <th className="py-3.5 px-4 text-right">Nominal / Dai</th>
                    <th className="py-3.5 px-4 text-right">Total Kebutuhan</th>
                    <th className="py-3.5 px-4 text-right">Realisasi Kafalah</th>
                    <th className="py-3.5 px-4 text-right">Pemenuhan</th>
                    <th className="py-3.5 px-4">Catatan</th>
                    {isAdmin && <th className="py-3.5 px-5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-sm">
                  {sortedList.map((item) => {
                    const realisasi = realisasiByPeriode.get(item.periode) ?? 0;
                    const pct =
                      item.totalKebutuhan > 0
                        ? (realisasi / item.totalKebutuhan) * 100
                        : 0;
                    return (
                      <tr
                        key={item.idKebutuhan}
                        className="hover:bg-emerald-50/30 transition-colors"
                      >
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <div className="font-bold text-slate-900">
                            {formatPeriodeLabel(item.periode)}
                          </div>
                          <div className="text-xs text-slate-400 font-mono-tabular">
                            {item.periode} · Diperbarui {formatTimestampDisplay(item.updatedAt)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-slate-800 whitespace-nowrap">
                          {formatNumberId(item.jumlahDai)} orang
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-600 whitespace-nowrap">
                          {formatRupiah(item.nominalPerDai)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                          {formatRupiah(item.totalKebutuhan)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-emerald-800 whitespace-nowrap">
                          {formatRupiah(realisasi)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-bold whitespace-nowrap">
                          <span
                            className={
                              pct >= 100
                                ? 'text-emerald-700'
                                : pct >= 70
                                  ? 'text-teal-700'
                                  : 'text-amber-700'
                            }
                          >
                            {pct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                          {item.catatan || '—'}
                        </td>
                        {isAdmin && (
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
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

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200/70">
              {sortedList.map((item) => {
                const realisasi = realisasiByPeriode.get(item.periode) ?? 0;
                const pct =
                  item.totalKebutuhan > 0
                    ? (realisasi / item.totalKebutuhan) * 100
                    : 0;
                return (
                  <div key={item.idKebutuhan} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900">
                          {formatPeriodeLabel(item.periode)}
                        </h3>
                        <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                          {formatNumberId(item.jumlahDai)} Dai ·{' '}
                          {formatRupiah(item.nominalPerDai)} / dai
                        </p>
                      </div>
                      <span
                        className={`text-sm font-extrabold font-mono-tabular whitespace-nowrap ${
                          pct >= 100
                            ? 'text-emerald-700'
                            : pct >= 70
                              ? 'text-teal-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {pct.toFixed(1)}%
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <p className="text-slate-500">Target Kebutuhan</p>
                        <p className="font-bold font-mono-tabular text-slate-900 mt-0.5">
                          {formatRupiah(item.totalKebutuhan)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Realisasi Kafalah</p>
                        <p className="font-bold font-mono-tabular text-emerald-800 mt-0.5">
                          {formatRupiah(realisasi)}
                        </p>
                      </div>
                    </div>

                    {item.catatan && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.catatan}
                      </p>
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel rounded-3xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Kebutuhan Periode {formatPeriodeLabel(confirmDeleteItem.periode)}?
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
