
// SCR-12 Jadwal Pemeliharaan (FSD-2.14) — Integrasi Backend

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/shared/PageHeader';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface Asset {
  asset_id: string;
  asset_code: string;
  asset_name: string;
  location_text?: string;
  status: string;
}

interface MaintenanceSchedule {
  schedule_id: string;
  asset_id: string;
  asset_code: string;
  asset_name: string;
  asset_status: string;
  asset_condition: string;
  task_name: string;
  interval_days: number | null;
  next_due_date: string;
  last_done_date: string | null;
  reminder_days_before: number;
  is_active: boolean;
  created_at: string;
  days_until_due: number | null;
  due_state: 'NONAKTIF' | 'TERLAMBAT' | 'SEGERA' | 'TERJADWAL';
}

interface MaintenanceLog {
  log_id: string;
  schedule_id: string;
  asset_id: string;
  performed_date: string;
  performed_by: string;
  result_condition: 'BAIK' | 'RUSAK_RINGAN' | 'RUSAK_BERAT';
  notes: string | null;
  created_at: string;
}

const INITIAL_FORM = {
  asset_id: '',
  task_name: '',
  interval_days: '',
  next_due_date: '',
  reminder_days_before: '7',
};

const INITIAL_LOG_FORM = {
  performed_date: '',
  performed_by: '',
  result_condition: 'BAIK' as MaintenanceLog['result_condition'],
  notes: '',
};

function formatDate(value: string | null | undefined) {
  if (!value) return '-';

  const date = value.slice(0, 10);
  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return value;

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
  }).format(parsed);
}

function dueLabel(state: MaintenanceSchedule['due_state']) {
  switch (state) {
    case 'TERLAMBAT':
      return 'Terlambat';
    case 'SEGERA':
      return 'Segera';
    case 'NONAKTIF':
      return 'Nonaktif';
    default:
      return 'Terjadwal';
  }
}

function dueClass(state: MaintenanceSchedule['due_state']) {
  switch (state) {
    case 'TERLAMBAT':
      return 'bg-red-100 text-red-700';
    case 'SEGERA':
      return 'bg-amber-100 text-amber-800';
    case 'NONAKTIF':
      return 'bg-stone-100 text-stone-600';
    default:
      return 'bg-green-100 text-green-700';
  }
}

export default function MaintenanceList() {
  const { hasRole } = useAuth();
  const canManage = hasRole('Sarpras');

  const [assets, setAssets] = useState<Asset[]>([]);
  const [schedules, setSchedules] = useState<MaintenanceSchedule[]>([]);
  const [logs, setLogs] = useState<MaintenanceLog[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<MaintenanceSchedule | null>(null);

  const [form, setForm] = useState(INITIAL_FORM);
  const [logForm, setLogForm] = useState(INITIAL_LOG_FORM);

  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showLogForm, setShowLogForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [error, setError] = useState('');
  const [assetError, setAssetError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSchedules = useCallback(async () => {
    const result = await api.page<MaintenanceSchedule>(
      '/maintenance-schedules?page=1&per_page=100',
    );
    setSchedules(result.data);
  }, []);

  const loadAssets = useCallback(async () => {
    const result = await api.page<Asset>('/assets?page=1&per_page=100');
    setAssets(result.data);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    setAssetError('');

    const [assetResult, scheduleResult] = await Promise.allSettled([
      loadAssets(),
      loadSchedules(),
    ]);

    if (assetResult.status === 'rejected') {
      setAssetError(
        assetResult.reason instanceof Error
          ? assetResult.reason.message
          : 'Gagal mengambil daftar aset.',
      );
    }

    if (scheduleResult.status === 'rejected') {
      setError(
        scheduleResult.reason instanceof Error
          ? scheduleResult.reason.message
          : 'Gagal mengambil jadwal pemeliharaan.',
      );
    }

    setLoading(false);
  }, [loadAssets, loadSchedules]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredSchedules = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) return schedules;

    return schedules.filter((item) =>
      [
        item.asset_name,
        item.asset_code,
        item.task_name,
        item.due_state,
      ].some((value) => value?.toLowerCase().includes(keyword)),
    );
  }, [schedules, search]);

  const activeCount = schedules.filter((item) => item.is_active).length;
  const overdueCount = schedules.filter(
    (item) => item.due_state === 'TERLAMBAT',
  ).length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!form.asset_id) {
      setError('Silakan pilih aset terlebih dahulu.');
      return;
    }

    if (!form.task_name.trim() || !form.next_due_date) {
      setError('Nama tugas dan tanggal jadwal berikutnya wajib diisi.');
      return;
    }

    const payload: Record<string, unknown> = {
      asset_id: form.asset_id,
      task_name: form.task_name.trim(),
      next_due_date: form.next_due_date,
      reminder_days_before: Number(form.reminder_days_before),
    };

    if (form.interval_days.trim()) {
      payload.interval_days = Number(form.interval_days);
    }

    setSaving(true);

    try {
      await api.post('/maintenance-schedules', payload);
      await loadSchedules();

      setForm(INITIAL_FORM);
      setShowForm(false);
      setSuccess('Jadwal pemeliharaan berhasil disimpan ke database.');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan jadwal pemeliharaan.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function openLogs(schedule: MaintenanceSchedule) {
    setSelectedSchedule(schedule);
    setShowLogForm(false);
    setLogForm(INITIAL_LOG_FORM);
    setError('');
    setSuccess('');
    setLoadingLogs(true);
    setLogs([]);

    try {
      const result = await api.get<MaintenanceLog[]>(
        `/maintenance-schedules/${schedule.schedule_id}/logs`,
      );
      setLogs(result);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil riwayat pemeliharaan.',
      );
    } finally {
      setLoadingLogs(false);
    }
  }

  async function handleLogSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!selectedSchedule) return;

    if (!logForm.performed_date || !logForm.performed_by.trim()) {
      setError('Tanggal pelaksanaan dan nama pelaksana wajib diisi.');
      return;
    }

    setSaving(true);

    try {
      await api.post(
        `/maintenance-schedules/${selectedSchedule.schedule_id}/logs`,
        {
          performed_date: logForm.performed_date,
          performed_by: logForm.performed_by.trim(),
          result_condition: logForm.result_condition,
          notes: logForm.notes.trim() || undefined,
        },
      );

      const result = await api.get<MaintenanceLog[]>(
        `/maintenance-schedules/${selectedSchedule.schedule_id}/logs`,
      );

      setLogs(result);
      await loadSchedules();

      setLogForm(INITIAL_LOG_FORM);
      setShowLogForm(false);
      setSuccess('Pelaksanaan pemeliharaan berhasil dicatat.');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mencatat pelaksanaan pemeliharaan.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pemeliharaan Aset"
        subtitle="Kelola jadwal dan pencatatan pelaksanaan pemeliharaan aset."
        code="SCR-12"
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Muat Ulang
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setShowForm((current) => !current);
                  setError('');
                  setSuccess('');
                }}
                className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
              >
                {showForm ? 'Tutup Form' : '+ Buat Jadwal'}
              </button>
            )}
          </div>
        }
      />

      {success && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          {success}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {assetError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
        >
          Gagal memuat daftar aset: {assetError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-stone-500">Total Jadwal</p>
          <p className="mt-2 text-2xl font-bold text-stone-800">
            {loading ? '...' : schedules.length}
          </p>
        </Card>

        <Card>
          <p className="text-sm text-stone-500">Jadwal Aktif</p>
          <p className="mt-2 text-2xl font-bold text-brand-700">
            {loading ? '...' : activeCount}
          </p>
        </Card>

        <Card>
          <p className="text-sm text-stone-500">Jadwal Terlambat</p>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {loading ? '...' : overdueCount}
          </p>
        </Card>
      </div>

      {showForm && canManage && (
        <Card title="Form Jadwal Pemeliharaan">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="maintenance-asset"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Pilih Aset
                </label>
                <select
                  id="maintenance-asset"
                  value={form.asset_id}
                  onChange={(event) =>
                    setForm({ ...form, asset_id: event.target.value })
                  }
                  disabled={loading || assets.length === 0}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600"
                  required
                >
                  <option value="">Pilih aset</option>
                  {assets.map((asset) => (
                    <option key={asset.asset_id} value={asset.asset_id}>
                      {asset.asset_code} - {asset.asset_name}
                    </option>
                  ))}
                </select>
                {!loading && !assetError && assets.length === 0 && (
                  <p className="mt-1 text-xs text-stone-500">
                    Belum ada aset yang dapat dipilih.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="maintenance-task"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Nama Tugas Pemeliharaan
                </label>
                <input
                  id="maintenance-task"
                  type="text"
                  minLength={3}
                  maxLength={150}
                  value={form.task_name}
                  onChange={(event) =>
                    setForm({ ...form, task_name: event.target.value })
                  }
                  placeholder="Contoh: Pemeriksaan AC"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="maintenance-date"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Jadwal Berikutnya
                </label>
                <input
                  id="maintenance-date"
                  type="date"
                  value={form.next_due_date}
                  onChange={(event) =>
                    setForm({ ...form, next_due_date: event.target.value })
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="maintenance-interval"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Interval (hari)
                </label>
                <input
                  id="maintenance-interval"
                  type="number"
                  min={1}
                  max={3650}
                  value={form.interval_days}
                  onChange={(event) =>
                    setForm({ ...form, interval_days: event.target.value })
                  }
                  placeholder="Kosongkan untuk default kategori aset"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <div>
                <label
                  htmlFor="maintenance-reminder"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Pengingat Sebelum Jadwal (hari)
                </label>
                <input
                  id="maintenance-reminder"
                  type="number"
                  min={0}
                  max={90}
                  value={form.reminder_days_before}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      reminder_days_before: event.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setForm(INITIAL_FORM);
                  setError('');
                }}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={saving || loading || assets.length === 0}
                className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Daftar Jadwal Pemeliharaan">
        <div className="mb-4">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama aset, kode aset, atau tugas pemeliharaan..."
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600 md:max-w-md"
          />
        </div>

        <div className="overflow-x-auto rounded-lg border border-stone-200">
          <table className="min-w-full divide-y divide-stone-200 text-sm">
            <thead className="bg-brand-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-brand-900">Aset</th>
                <th className="px-4 py-3 text-left font-semibold text-brand-900">Tugas</th>
                <th className="px-4 py-3 text-left font-semibold text-brand-900">Jadwal Berikutnya</th>
                <th className="px-4 py-3 text-left font-semibold text-brand-900">Pelaksanaan Terakhir</th>
                <th className="px-4 py-3 text-left font-semibold text-brand-900">Status</th>
                <th className="px-4 py-3 text-right font-semibold text-brand-900">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                    Memuat jadwal pemeliharaan...
                  </td>
                </tr>
              ) : filteredSchedules.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                    {error
                      ? 'Jadwal belum dapat ditampilkan.'
                      : search
                        ? 'Tidak ada jadwal yang cocok dengan pencarian.'
                        : 'Belum ada jadwal pemeliharaan.'}
                  </td>
                </tr>
              ) : (
                filteredSchedules.map((item) => (
                  <tr key={item.schedule_id} className="hover:bg-stone-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-stone-800">{item.asset_name}</p>
                      <p className="font-mono text-xs text-stone-500">{item.asset_code}</p>
                    </td>
                    <td className="px-4 py-3 text-stone-600">{item.task_name}</td>
                    <td className="px-4 py-3 text-stone-600">
                      {formatDate(item.next_due_date)}
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {formatDate(item.last_done_date)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${dueClass(item.due_state)}`}>
                        {dueLabel(item.due_state)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openLogs(item)}
                        className="text-sm font-medium text-brand-700 hover:text-brand-900"
                      >
                        Riwayat
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedSchedule && (
        <Card title={`Riwayat Pemeliharaan — ${selectedSchedule.asset_name}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-stone-500">
              {selectedSchedule.asset_code} · {selectedSchedule.task_name}
            </p>
            <div className="flex gap-2">
              {canManage && selectedSchedule.is_active && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLogForm((current) => !current);
                    setError('');
                    setSuccess('');
                  }}
                  className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-800"
                >
                  {showLogForm ? 'Tutup Form' : '+ Catat Pelaksanaan'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedSchedule(null);
                  setLogs([]);
                  setShowLogForm(false);
                }}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Tutup
              </button>
            </div>
          </div>

          {showLogForm && canManage && (
            <form onSubmit={handleLogSubmit} className="mb-6 space-y-4 rounded-lg border border-stone-200 p-4">
              <h3 className="font-semibold text-stone-800">Form Pelaksanaan Pemeliharaan</h3>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="performed-date" className="mb-1 block text-sm font-medium text-stone-700">
                    Tanggal Pelaksanaan
                  </label>
                  <input
                    id="performed-date"
                    type="date"
                    value={logForm.performed_date}
                    onChange={(event) =>
                      setLogForm({ ...logForm, performed_date: event.target.value })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="performed-by" className="mb-1 block text-sm font-medium text-stone-700">
                    Nama Pelaksana
                  </label>
                  <input
                    id="performed-by"
                    type="text"
                    minLength={2}
                    maxLength={100}
                    value={logForm.performed_by}
                    onChange={(event) =>
                      setLogForm({ ...logForm, performed_by: event.target.value })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="result-condition" className="mb-1 block text-sm font-medium text-stone-700">
                    Kondisi Setelah Pemeliharaan
                  </label>
                  <select
                    id="result-condition"
                    value={logForm.result_condition}
                    onChange={(event) =>
                      setLogForm({
                        ...logForm,
                        result_condition: event.target.value as MaintenanceLog['result_condition'],
                      })
                    }
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600"
                  >
                    <option value="BAIK">Baik</option>
                    <option value="RUSAK_RINGAN">Rusak Ringan</option>
                    <option value="RUSAK_BERAT">Rusak Berat</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="maintenance-notes" className="mb-1 block text-sm font-medium text-stone-700">
                    Catatan
                  </label>
                  <textarea
                    id="maintenance-notes"
                    rows={3}
                    maxLength={2000}
                    value={logForm.notes}
                    onChange={(event) =>
                      setLogForm({ ...logForm, notes: event.target.value })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-600"
                    placeholder="Catatan hasil pemeliharaan (opsional)"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pelaksanaan'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-lg border border-stone-200">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-stone-50">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-stone-700">Tanggal</th>
                  <th className="px-4 py-3 text-left font-semibold text-stone-700">Pelaksana</th>
                  <th className="px-4 py-3 text-left font-semibold text-stone-700">Kondisi</th>
                  <th className="px-4 py-3 text-left font-semibold text-stone-700">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {loadingLogs ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                      Memuat riwayat...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                      Belum ada riwayat pelaksanaan.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.log_id}>
                      <td className="px-4 py-3 text-stone-600">{formatDate(log.performed_date)}</td>
                      <td className="px-4 py-3 text-stone-600">{log.performed_by}</td>
                      <td className="px-4 py-3 text-stone-600">{log.result_condition.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3 text-stone-600">{log.notes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
