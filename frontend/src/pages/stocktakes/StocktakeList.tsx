
// SCR-14 Pemeriksaan Fisik Inventaris (FSD-2.17) — Integrasi Backend

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/shared/PageHeader';
import { api } from '@/lib/api';

type AssetCondition = 'BAIK' | 'RUSAK_RINGAN' | 'RUSAK_BERAT';
type ItemState = 'BELUM' | 'DITEMUKAN' | 'TIDAK_DITEMUKAN';

interface StocktakePeriod {
  period_id: string;
  period_name: string;
  start_date: string;
  end_date: string | null;
  status: string;
  closed_at?: string | null;
  created_by_name?: string | null;
  total_items: number;
  ditemukan: number;
  tidak_ditemukan: number;
  belum_diperiksa: number;
}

interface StocktakeItem {
  item_id: string;
  asset_id: string;
  asset_code: string;
  asset_name: string;
  category_name: string;
  recorded_location: string | null;
  recorded_condition: AssetCondition;
  asset_status: string;
  found: boolean | null;
  actual_location: string | null;
  actual_condition: AssetCondition | null;
  note: string | null;
  checked_at: string | null;
  checked_by_name: string | null;
  has_difference: boolean | number;
}

interface ItemDraft {
  found: '' | 'true' | 'false';
  actual_location: string;
  actual_condition: '' | AssetCondition;
  note: string;
}

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

function formatDate(value: string | null | undefined) {
  if (!value) return '-';

  const datePart = value.slice(0, 10);
  const date = new Date(`${datePart}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
  }).format(date);
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function createDraft(item: StocktakeItem): ItemDraft {
  return {
    found:
      item.found === null
        ? ''
        : item.found
          ? 'true'
          : 'false',
    actual_location: item.actual_location ?? item.recorded_location ?? '',
    actual_condition: item.actual_condition ?? '',
    note: item.note ?? '',
  };
}

export default function StocktakeList() {
  const [stocktakes, setStocktakes] = useState<StocktakePeriod[]>([]);
  const [items, setItems] = useState<StocktakeItem[]>([]);
  const [activeId, setActiveId] = useState('');
  const [periodName, setPeriodName] = useState('');
  const [periodDate, setPeriodDate] = useState(today());
  const [search, setSearch] = useState('');
  const [itemState, setItemState] = useState<ItemState | ''>('');
  const [drafts, setDrafts] = useState<Record<string, ItemDraft>>({});
  /** draf per kelompok barang (kunci: nama|kategori|lokasi) */
  const [gDrafts, setGDrafts] = useState<Record<string, ItemDraft>>({});
  const [loading, setLoading] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingItemId, setSavingItemId] = useState('');
  const [savingNoteId, setSavingNoteId] = useState('');
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);

  const activeStocktake = stocktakes.find(
    (period) => period.period_id === activeId,
  );

  const loadPeriods = useCallback(async () => {
    const result = await api.get<StocktakePeriod[]>('/stocktakes');
    setStocktakes(result);
    return result;
  }, []);

  const loadItems = useCallback(async () => {
    if (!activeId) {
      setItems([]);
      return;
    }

    setLoadingItems(true);

    try {
      const params = new URLSearchParams({
        page: '1',
        per_page: '100',
      });

      if (search.trim()) params.set('q', search.trim());
      if (itemState) params.set('state', itemState);

      const result = await api.page<StocktakeItem>(
        `/stocktakes/${activeId}/items?${params.toString()}`,
      );

      setItems(result.data);
      setDrafts(
        Object.fromEntries(
          result.data.map((item) => [item.item_id, createDraft(item)]),
        ),
      );
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal mengambil daftar aset periode.'));
    } finally {
      setLoadingItems(false);
    }
  }, [activeId, itemState, search]);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      setLoading(true);
      setError('');

      try {
        const result = await api.get<StocktakePeriod[]>('/stocktakes');

        if (mounted) {
          setStocktakes(result);

          const openPeriod = result.find(
            (period) => period.status === 'TERBUKA',
          );

          if (openPeriod) setActiveId(openPeriod.period_id);
        }
      } catch (err: unknown) {
        if (mounted) {
          setError(getErrorMessage(err, 'Gagal mengambil daftar periode.'));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void initialize();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (activeId) void loadItems();
    else setItems([]);
  }, [activeId, loadItems]);

  const totalAssets = useMemo(
    () =>
      stocktakes.reduce(
        (total, period) => Math.max(total, Number(period.total_items) || 0),
        0,
      ),
    [stocktakes],
  );

  const totalCompleted =
    Number(activeStocktake?.ditemukan ?? 0) +
    Number(activeStocktake?.tidak_ditemukan ?? 0);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  function updateDraft(
    itemId: string,
    field: keyof ItemDraft,
    value: string,
  ) {
    setDrafts((current) => ({
      ...current,
      [itemId]: {
        ...(current[itemId] ?? {
          found: '',
          actual_location: '',
          actual_condition: '',
          note: '',
        }),
        [field]: value,
      },
    }));
  }

  const gKeyOf = (it: StocktakeItem) => `${it.asset_name}|${it.category_name}|${it.recorded_location ?? ''}`;
  const groups = useMemo(() => {
    const map = new Map<string, StocktakeItem[]>();
    for (const it of items) {
      const k = gKeyOf(it);
      map.set(k, [...(map.get(k) ?? []), it]);
    }
    return [...map.entries()].map(([key, members]) => ({ key, members }));
  }, [items]);

  function groupDraft(members: StocktakeItem[], key: string): ItemDraft {
    if (gDrafts[key]) return gDrafts[key];
    const rep = members[0];
    const allChecked = members.every((m) => m.found !== null);
    const sameCond = members.every((m) => (m.actual_condition ?? '') === (members[0].actual_condition ?? ''));
    return {
      found: allChecked && members.every((m) => m.found === members[0].found) ? (members[0].found ? 'true' : 'false') : '',
      actual_location: rep.actual_location ?? rep.recorded_location ?? '',
      actual_condition: allChecked && sameCond ? (rep.actual_condition ?? '') : '',
      note: members.length === 1 ? rep.note ?? '' : '',
    };
  }

  function updateGroupDraft(members: StocktakeItem[], key: string, field: keyof ItemDraft, value: string) {
    setGDrafts((cur) => ({ ...cur, [key]: { ...groupDraft(members, key), ...cur[key], [field]: value } }));
  }

  async function saveGroupCheck(members: StocktakeItem[], key: string) {
    const draft = groupDraft(members, key);
    if (draft.found === '') {
      setError('Pilih terlebih dahulu apakah aset ditemukan atau tidak.');
      return;
    }
    if (draft.found === 'true' && !draft.actual_condition) {
      setError('Kondisi aktual wajib dipilih.');
      return;
    }
    if (draft.found === 'false' && !draft.note.trim()) {
      setError('Aset yang tidak ditemukan wajib diberi catatan.');
      return;
    }
    setError('');
    setNotice('');
    setSavingItemId(key);
    try {
      for (const m of members) {
        await api.patch(`/stocktakes/${activeId}/items/${m.item_id}`, {
          found: draft.found === 'true',
          actual_location: draft.found === 'true' ? draft.actual_location.trim() || undefined : undefined,
          actual_condition: draft.found === 'true' ? draft.actual_condition || undefined : undefined,
          note: draft.note.trim() || undefined,
        });
      }
      setGDrafts((cur) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
        const { [key]: _drop, ...rest } = cur;
        return rest;
      });
      await loadItems();
      await loadPeriods();
      setNotice(`Hasil pemeriksaan ${members[0].asset_name}${members.length > 1 ? ` (${members.length} unit)` : ''} berhasil disimpan.`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal menyimpan hasil pemeriksaan.'));
    } finally {
      setSavingItemId('');
    }
  }

  async function saveGroupNote(members: StocktakeItem[], key: string) {
    const note = groupDraft(members, key).note.trim();
    if (note.length < 3) {
      setError('Catatan minimal 3 karakter.');
      return;
    }
    setError('');
    setNotice('');
    setSavingNoteId(key);
    try {
      for (const m of members) await api.patch(`/stocktakes/${activeId}/items/${m.item_id}/note`, { note });
      setGDrafts((cur) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
        const { [key]: _drop, ...rest } = cur;
        return rest;
      });
      await loadItems();
      await loadPeriods();
      setNotice(`Catatan untuk ${members[0].asset_name} berhasil disimpan.`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal menyimpan catatan aset.'));
    } finally {
      setSavingNoteId('');
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (periodName.trim().length < 3) {
      setError('Nama periode minimal 3 karakter.');
      return;
    }

    setSubmitting(true);

    try {
      const created = await api.post<StocktakePeriod>('/stocktakes', {
        period_name: periodName.trim(),
        start_date: periodDate || undefined,
      });

      await loadPeriods();
      setActiveId(created.period_id);
      setPeriodName('');
      setPeriodDate(today());
      setShowForm(false);
      setSearch('');
      setItemState('');
      setNotice('Periode Stock Opname berhasil dibuat. Seluruh aset aktif telah dimasukkan otomatis.');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal membuat periode Stock Opname.'));
    } finally {
      setSubmitting(false);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  async function saveCheck(item: StocktakeItem) {
    const draft = drafts[item.item_id];

    if (!draft || draft.found === '') {
      setError('Pilih terlebih dahulu apakah aset ditemukan atau tidak.');
      return;
    }

    if (draft.found === 'false' && !draft.note.trim()) {
      setError('Aset yang tidak ditemukan wajib diberi catatan.');
      return;
    }

    setError('');
    setNotice('');
    setSavingItemId(item.item_id);

    try {
      await api.patch(
        `/stocktakes/${activeId}/items/${item.item_id}`,
        {
          found: draft.found === 'true',
          actual_location:
            draft.found === 'true'
              ? draft.actual_location.trim() || undefined
              : undefined,
          actual_condition:
            draft.found === 'true'
              ? draft.actual_condition || undefined
              : undefined,
          note: draft.note.trim() || undefined,
        },
      );

      await loadItems();
      await loadPeriods();
      setNotice(`Hasil pemeriksaan ${item.asset_code} berhasil disimpan.`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal menyimpan hasil pemeriksaan.'));
    } finally {
      setSavingItemId('');
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  async function saveNote(item: StocktakeItem) {
    const note = drafts[item.item_id]?.note.trim() ?? '';

    if (note.length < 3) {
      setError('Catatan minimal 3 karakter.');
      return;
    }

    setError('');
    setNotice('');
    setSavingNoteId(item.item_id);

    try {
      await api.patch(
        `/stocktakes/${activeId}/items/${item.item_id}/note`,
        { note },
      );

      await loadItems();
      await loadPeriods();
      setNotice(`Catatan untuk ${item.asset_code} berhasil disimpan.`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal menyimpan catatan aset.'));
    } finally {
      setSavingNoteId('');
    }
  }

  async function closeStocktake() {
    if (!activeStocktake || activeStocktake.status !== 'TERBUKA') return;

    const confirmed = window.confirm(
      'Tutup periode Stock Opname ini? Setelah ditutup, hasil pemeriksaan tidak dapat diubah.',
    );

    if (!confirmed) return;

    setError('');
    setNotice('');
    setClosing(true);

    try {
      await api.post(`/stocktakes/${activeId}/close`, {});
      await loadPeriods();
      await loadItems();
      setNotice('Periode Stock Opname berhasil ditutup.');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal menutup periode Stock Opname.'));
    } finally {
      setClosing(false);
    }
  }

  // Pesan error tampil di atas halaman; gulir ke sana agar tidak terlewat saat sedang di daftar aset
  useEffect(() => {
    if (error) document.getElementById('stocktake-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  const isOpen = activeStocktake?.status === 'TERBUKA';
  const progress = activeStocktake?.total_items
    ? Math.min(
        100,
        (totalCompleted / Number(activeStocktake.total_items)) * 100,
      )
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Opname"
        subtitle="Pemeriksaan dan pencatatan kondisi fisik aset inventaris."
        code="SCR-14"
        actions={
          <button
            type="button"
            disabled={stocktakes.some((period) => period.status === 'TERBUKA')}
            onClick={() => {
              setShowForm((value) => !value);
              setError('');
              setNotice('');
            }}
            className="rounded-lg bg-ember-500 px-4 py-2 text-sm font-semibold text-white hover:bg-ember-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showForm ? 'Tutup Form' : '+ Buat Periode'}
          </button>
        }
      />

      {stocktakes.some((period) => period.status === 'TERBUKA') && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Masih ada periode yang berlangsung. Selesaikan atau tutup periode tersebut sebelum membuat periode baru.
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          id="stocktake-error"
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-stone-500">Jumlah Periode</p>
          <p className="mt-2 text-2xl font-bold text-stone-800">
            {loading ? '...' : stocktakes.length}
          </p>
        </Card>

        <Card>
          <p className="text-sm text-stone-500">Total Aset Periode</p>
          <p className="mt-2 text-2xl font-bold text-ember-700">
            {loading ? '...' : activeStocktake?.total_items ?? totalAssets}
          </p>
        </Card>

        <Card>
          <p className="text-sm text-stone-500">Aset Sudah Diperiksa</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {activeStocktake
              ? `${totalCompleted}/${activeStocktake.total_items}`
              : '0'}
          </p>
        </Card>
      </div>

      {showForm && (
        <Card title="Buat Periode Stock Opname">
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="period-name"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Nama Periode
                </label>
                <input
                  id="period-name"
                  value={periodName}
                  onChange={(event) => setPeriodName(event.target.value)}
                  placeholder="Contoh: Stock Opname Semester Ganjil 2026"
                  maxLength={150}
                  minLength={3}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-ember-500"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="period-date"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Tanggal Pemeriksaan
                </label>
                <input
                  id="period-date"
                  type="date"
                  value={periodDate}
                  onChange={(event) => setPeriodDate(event.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-ember-500"
                />
              </div>
            </div>

            <p className="text-sm text-stone-500">
              Setelah periode dibuat, backend otomatis memasukkan seluruh aset aktif ke daftar pemeriksaan. Kamu tidak perlu memilih aset satu per satu.
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-ember-500 px-4 py-2 text-sm font-semibold text-white hover:bg-ember-600 disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Buat Periode'}
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Daftar Periode Stock Opname">
        {loading ? (
          <p className="py-8 text-center text-sm text-stone-500">
            Memuat daftar periode...
          </p>
        ) : stocktakes.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-500">
            Belum ada periode Stock Opname.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-ember-50">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-ink">Nama Periode</th>
                  <th className="px-4 py-3 text-left font-semibold text-ink">Tanggal</th>
                  <th className="px-4 py-3 text-left font-semibold text-ink">Jumlah Aset</th>
                  <th className="px-4 py-3 text-left font-semibold text-ink">Progres</th>
                  <th className="px-4 py-3 text-left font-semibold text-ink">Status</th>
                  <th className="px-4 py-3 text-left font-semibold text-ink">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {stocktakes.map((period) => (
                  <tr key={period.period_id} className="hover:bg-stone-50">
                    <td className="px-4 py-3 font-medium text-stone-800">
                      {period.period_name}
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {formatDate(period.start_date)}
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {period.total_items} aset
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {Number(period.ditemukan) + Number(period.tidak_ditemukan)} / {period.total_items}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          period.status === 'TERBUKA'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {period.status === 'TERBUKA' ? 'Berlangsung' : 'Selesai'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveId(period.period_id);
                          setSearch('');
                          setItemState('');
                          setError('');
                          setNotice('');
                        }}
                        className="font-medium text-ember-700 hover:text-ember-800"
                      >
                        Lihat Pemeriksaan
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {activeStocktake && (
        <Card
          title={`Pemeriksaan: ${activeStocktake.period_name}`}
          actions={
            <button
              type="button"
              onClick={() => setActiveId('')}
              className="text-sm text-stone-500 hover:text-stone-800"
            >
              Tutup
            </button>
          }
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-stone-600">
                {totalCompleted} dari {activeStocktake.total_items} aset sudah diperiksa.
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {activeStocktake.belum_diperiksa} aset belum memiliki hasil pemeriksaan.
              </p>
            </div>

            {isOpen && (
              <button
                type="button"
                onClick={closeStocktake}
                disabled={closing}
                className="rounded-lg bg-ember-500 px-4 py-2 text-sm font-semibold text-white hover:bg-ember-600 disabled:opacity-50"
              >
                {closing ? 'Menutup...' : 'Tutup Periode'}
              </button>
            )}
            {isOpen && activeStocktake.belum_diperiksa > 0 && (
              <p className="w-full text-xs text-amber-700">
                Periode baru bisa ditutup setelah semua aset diperiksa atau diberi catatan. Aset yang tidak ditemukan wajib diberi catatan.
              </p>
            )}
          </div>

          <div className="mb-4 h-2 overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-green-600 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-green-50 p-3">
              <p className="text-xs text-green-700">Ditemukan</p>
              <p className="mt-1 text-lg font-semibold text-green-800">
                {activeStocktake.ditemukan}
              </p>
            </div>
            <div className="rounded-lg bg-red-50 p-3">
              <p className="text-xs text-red-700">Tidak Ditemukan</p>
              <p className="mt-1 text-lg font-semibold text-red-800">
                {activeStocktake.tidak_ditemukan}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50 p-3">
              <p className="text-xs text-amber-700">Belum Diperiksa</p>
              <p className="mt-1 text-lg font-semibold text-amber-800">
                {activeStocktake.belum_diperiksa}
              </p>
            </div>
          </div>

          <div className="mb-4 grid gap-3 md:grid-cols-2">
            <div>
              <label
                htmlFor="stocktake-search"
                className="mb-1 block text-sm font-medium text-stone-700"
              >
                Cari Aset
              </label>
              <input
                id="stocktake-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari kode atau nama aset..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-ember-500"
              />
            </div>
            <div>
              <label
                htmlFor="stocktake-state"
                className="mb-1 block text-sm font-medium text-stone-700"
              >
                Filter Pemeriksaan
              </label>
              <select
                id="stocktake-state"
                value={itemState}
                onChange={(event) =>
                  setItemState(event.target.value as ItemState | '')
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-ember-500"
              >
                <option value="">Semua Status</option>
                <option value="BELUM">Belum Diperiksa</option>
                <option value="DITEMUKAN">Ditemukan</option>
                <option value="TIDAK_DITEMUKAN">Tidak Ditemukan</option>
              </select>
            </div>
          </div>

          {loadingItems ? (
            <p className="py-8 text-center text-sm text-stone-500">
              Memuat daftar aset...
            </p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-500">
              Tidak ada aset yang sesuai dengan pencarian atau filter.
            </p>
          ) : (
            <div className="space-y-4">
              {groups.map(({ key, members }) => {
                const rep = members[0];
                const draft = groupDraft(members, key);
                const isSaving = savingItemId === key;
                const isSavingNote = savingNoteId === key;
                const n = members.length;
                const nFound = members.filter((m) => m.found === true).length;
                const nMissing = members.filter((m) => m.found === false).length;
                const nChecked = nFound + nMissing;
                const conds = [...new Set(members.map((m) => m.recorded_condition || '-'))];
                const codes = n > 1 ? `${rep.asset_code} … ${members[n - 1].asset_code}` : rep.asset_code;
                const diff = members.some((m) => m.has_difference);
                const badge =
                  nChecked === n
                    ? nMissing === 0
                      ? ['bg-green-100 text-green-800', 'Ditemukan']
                      : nFound === 0
                        ? ['bg-red-100 text-red-800', 'Tidak Ditemukan']
                        : ['bg-amber-100 text-amber-800', `${nFound} ditemukan, ${nMissing} hilang`]
                    : nChecked > 0
                      ? ['bg-amber-100 text-amber-800', `Diperiksa ${nChecked}/${n}`]
                      : members.every((m) => m.note)
                        ? ['bg-stone-200 text-stone-700', 'Diberi Catatan']
                        : ['bg-amber-100 text-amber-800', 'Belum Diperiksa'];

                return (
                  <div key={key} className="rounded-lg border border-stone-200 p-4">
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-stone-800">
                          {rep.asset_name}
                          {n > 1 && <span className="ml-1 text-ember-700">{n}</span>}
                        </p>
                        <p className="text-xs text-stone-500">
                          {codes} · {rep.category_name}
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          Lokasi tercatat: {rep.recorded_location || 'Belum diisi'}
                        </p>
                        <p className="text-xs text-stone-500">
                          Kondisi tercatat: {conds.join(', ')}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${badge[0]}`}>{badge[1]}</span>
                    </div>

                    {diff ? (
                      <p className="mb-3 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
                        Terdapat perbedaan antara data aset dan hasil pemeriksaan fisik.
                      </p>
                    ) : null}

                    {rep.checked_by_name && (
                      <p className="mb-3 text-xs text-stone-500">
                        Diperiksa oleh {rep.checked_by_name}
                        {rep.checked_at ? ` · ${formatDate(rep.checked_at)}` : ''}
                      </p>
                    )}

                    {isOpen && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label htmlFor={`found-${key}`} className="mb-1 block text-xs font-medium text-stone-700">
                            Hasil Pemeriksaan{n > 1 ? ` (berlaku untuk ${n} unit)` : ''}
                          </label>
                          <select
                            id={`found-${key}`}
                            value={draft.found}
                            onChange={(event) => updateGroupDraft(members, key, 'found', event.target.value)}
                            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                          >
                            <option value="">Pilih hasil</option>
                            <option value="true">{n > 1 ? `Semua ${n} unit ditemukan` : 'Aset Ditemukan'}</option>
                            <option value="false">{n > 1 ? `Semua ${n} unit tidak ditemukan` : 'Aset Tidak Ditemukan'}</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor={`location-${key}`} className="mb-1 block text-xs font-medium text-stone-700">
                            Lokasi Aktual
                          </label>
                          <input
                            id={`location-${key}`}
                            value={draft.actual_location}
                            onChange={(event) => updateGroupDraft(members, key, 'actual_location', event.target.value)}
                            maxLength={100}
                            disabled={draft.found === 'false'}
                            placeholder="Lokasi aset saat diperiksa"
                            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
                          />
                        </div>

                        <div>
                          <label htmlFor={`condition-${key}`} className="mb-1 block text-xs font-medium text-stone-700">
                            Kondisi Aktual <span className="text-rose-600">*</span>
                          </label>
                          <select
                            id={`condition-${key}`}
                            value={draft.actual_condition}
                            onChange={(event) => updateGroupDraft(members, key, 'actual_condition', event.target.value)}
                            disabled={draft.found === 'false'}
                            required={draft.found === 'true'}
                            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
                          >
                            <option value="">Pilih kondisi</option>
                            <option value="BAIK">Baik</option>
                            <option value="RUSAK_RINGAN">Rusak Ringan</option>
                            <option value="RUSAK_BERAT">Rusak Berat</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor={`note-${key}`} className="mb-1 block text-xs font-medium text-stone-700">
                            Catatan
                          </label>
                          <input
                            id={`note-${key}`}
                            value={draft.note}
                            onChange={(event) => updateGroupDraft(members, key, 'note', event.target.value)}
                            maxLength={1000}
                            placeholder="Catatan hasil pemeriksaan..."
                            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                    )}

                    {n === 1 && rep.note && !isOpen && (
                      <p className="mt-2 text-sm text-stone-600">Catatan: {rep.note}</p>
                    )}

                    {isOpen && (
                      <div className="mt-3 flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => saveGroupNote(members, key)}
                          disabled={isSavingNote || draft.note.trim().length < 3}
                          className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                        >
                          {isSavingNote ? 'Menyimpan...' : 'Simpan Catatan Saja'}
                        </button>

                        <button
                          type="button"
                          onClick={() => saveGroupCheck(members, key)}
                          disabled={isSaving || !draft.found || (draft.found === 'true' && !draft.actual_condition)}
                          className="rounded-lg bg-ember-500 px-3 py-2 text-xs font-semibold text-white hover:bg-ember-600 disabled:opacity-50"
                        >
                          {isSaving ? 'Menyimpan...' : 'Simpan Hasil Pemeriksaan'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!isOpen && (
            <p className="mt-4 rounded-lg bg-stone-100 p-3 text-sm text-stone-600">
              Periode ini sudah ditutup. Hasil pemeriksaan hanya dapat dilihat dan tidak bisa diubah.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
