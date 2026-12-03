
// SCR-11 Lapor Pemakaian Internal (FSD-2.13) — Integrasi Backend

import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormGrid, FormPage, FormSection } from '@/components/templates';
import { Alert, Input, Select } from '@/components/ui';
import { api } from '@/lib/api';
import UsageActive from './UsageActive';

interface Room {
  room_id: number;
  room_name: string;
  capacity: number | null;
  description: string | null;
  is_active: boolean;
}

interface AssetOption {
  asset_id: string;
  asset_code: string;
  asset_name: string;
  status: string;
}

interface UsageReportForm {
  responsibleName: string;
  phone: string;
  division: string;
  activityName: string;
  room: string;
  assets: string[];
  startTime: string;
  endTime: string;
}

const INITIAL_FORM: UsageReportForm = {
  responsibleName: '',
  phone: '',
  division: '',
  activityName: '',
  room: '',
  assets: [],
  startTime: '',
  endTime: '',
};

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;

  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message);
  }

  return 'Terjadi kesalahan saat menghubungi server.';
}

export default function UsageReport() {
  const nav = useNavigate();

  const [form, setForm] = useState<UsageReportForm>(INITIAL_FORM);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [listKey, setListKey] = useState(0); // memicu muat ulang daftar Pemakaian Berlangsung
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      setLoadingOptions(true);
      setError('');

      try {
        const [roomData, assetPage] = await Promise.all([
          api.get<Room[]>('/rooms'),
          api.page<AssetOption>(
            '/assets?status=TERSEDIA&page=1&per_page=100',
          ),
        ]);

        if (!active) return;

        setRooms(roomData);
        setAssets(assetPage.data);
      } catch (err) {
        if (active) {
          setError(`Gagal memuat pilihan ruangan dan aset: ${getErrorMessage(err)}`);
        }
      } finally {
        if (active) setLoadingOptions(false);
      }
    }

    void loadOptions();

    return () => {
      active = false;
    };
  }, []);

  function updateField(
    field: keyof UsageReportForm,
    value: string | string[],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function handleAssetChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const selectedAssets = Array.from(
      event.target.selectedOptions,
      (option) => option.value,
    );

    updateField('assets', selectedAssets);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice('');
    setError('');

    if (
      !form.responsibleName.trim() ||
      !form.phone.trim() ||
      !form.division.trim() ||
      !form.activityName.trim() ||
      !form.startTime ||
      !form.endTime
    ) {
      setError('Lengkapi seluruh informasi wajib terlebih dahulu.');
      return;
    }

    if (form.responsibleName.trim().length < 3) {
      setError('Nama penanggung jawab minimal 3 karakter.');
      return;
    }

    if (form.division.trim().length < 2) {
      setError('Divisi minimal 2 karakter.');
      return;
    }

    if (form.activityName.trim().length < 3) {
      setError('Nama kegiatan minimal 3 karakter.');
      return;
    }

    if (!/^[0-9+\-\s]{9,16}$/.test(form.phone.trim())) {
      setError('Nomor telepon harus berisi 9–16 karakter nomor telepon yang valid.');
      return;
    }

    const startDate = new Date(form.startTime);
    const endDate = new Date(form.endTime);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setError('Format waktu mulai atau selesai tidak valid.');
      return;
    }

    if (endDate <= startDate) {
      setError('Waktu selesai harus lebih besar dari waktu mulai.');
      return;
    }

    if (endDate <= new Date()) {
      setError('Perkiraan selesai tidak boleh berada di masa lalu.');
      return;
    }

    if (!form.room && form.assets.length === 0) {
      setError('Pilih ruangan atau minimal satu aset yang digunakan.');
      return;
    }

    const payload = {
      reporter_name: form.responsibleName.trim(),
      reporter_phone: form.phone.trim(),
      division: form.division.trim(),
      activity_name: form.activityName.trim(),
      room_id: form.room ? Number(form.room) : null,
      asset_ids: form.assets,
      start_at: startDate.toISOString(),
      planned_end_at: endDate.toISOString(),
    };

    setSubmitting(true);

    try {
      await api.post('/usage-reports', payload);

      setNotice('Laporan pemakaian berhasil dikirim dan tercatat di server.');
      setForm(INITIAL_FORM);
      setListKey((k) => k + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <FormPage
        code="SCR-11"
        eyebrow="Sarana Prasarana"
        title="Lapor Pemakaian Internal"
        subtitle="Tanpa persetujuan bertingkat. Jadwal langsung masuk kalender."
        submitLabel={submitting ? 'Mengirim...' : 'Kirim Laporan'}
        onSubmit={handleSubmit}
        onCancel={() => nav('/dashboard')}
      >
        <FormSection title="Informasi Penanggung Jawab" />

        <FormGrid>
          <Input
            no={1}
            label="Nama Penanggung Jawab"
            required
            maxLength={150}
            value={form.responsibleName}
            onChange={(event) =>
              updateField('responsibleName', event.target.value)
            }
            placeholder="Masukkan nama penanggung jawab"
            hint="Isi sesuai profil pengguna."
          />

          <Input
            no={2}
            label="Telepon"
            required
            value={form.phone}
            onChange={(event) => updateField('phone', event.target.value)}
            placeholder="Contoh: 081234567890"
          />

          <Input
            no={3}
            label="Divisi"
            required
            maxLength={100}
            value={form.division}
            onChange={(event) => updateField('division', event.target.value)}
            placeholder="Masukkan divisi"
          />

          <Input
            no={4}
            label="Nama Kegiatan"
            required
            maxLength={150}
            value={form.activityName}
            onChange={(event) =>
              updateField('activityName', event.target.value)
            }
            placeholder="Masukkan nama kegiatan"
          />
        </FormGrid>

        <FormSection title="Ruangan dan Aset" />

        <FormGrid>
          <Select
            no={5}
            label="Ruangan"
            value={form.room}
            onChange={(event) => updateField('room', event.target.value)}
            disabled={loadingOptions}
          >
            <option value="">— Tidak memakai ruangan —</option>
            {rooms.map((room) => (
              <option key={room.room_id} value={room.room_id}>
                {room.room_name}
              </option>
            ))}
          </Select>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-stone-700">
              Aset Dipakai
            </label>

            <select
              multiple
              value={form.assets}
              onChange={handleAssetChange}
              disabled={loadingOptions}
              className="field min-h-32 w-full"
            >
              {assets.map((asset) => (
                <option key={asset.asset_id} value={asset.asset_id}>
                  {asset.asset_code} — {asset.asset_name}
                </option>
              ))}
            </select>

            <p className="text-xs text-stone-500">
              Pilih satu atau beberapa aset. Gunakan Ctrl (Windows) atau
              Command (Mac) untuk memilih lebih dari satu.
            </p>
          </div>
        </FormGrid>

        {loadingOptions && (
          <p className="text-sm text-stone-500">
            Memuat pilihan ruangan dan aset...
          </p>
        )}

        {!loadingOptions && rooms.length === 0 && assets.length === 0 && (
          <Alert tone="warning">
            Belum ada ruangan atau aset tersedia untuk dipilih.
          </Alert>
        )}

        <FormSection title="Jadwal Pemakaian" />

        <FormGrid>
          <Input
            no={7}
            label="Waktu Mulai"
            type="datetime-local"
            required
            value={form.startTime}
            onChange={(event) =>
              updateField('startTime', event.target.value)
            }
          />

          <Input
            no={8}
            label="Perkiraan Selesai"
            type="datetime-local"
            required
            value={form.endTime}
            onChange={(event) =>
              updateField('endTime', event.target.value)
            }
          />
        </FormGrid>

        {error && (
          <div role="alert" className="mt-4">
            <Alert tone="error">{error}</Alert>
          </div>
        )}

        {notice && (
          <div role="status" className="mt-4">
            <Alert tone="success">{notice}</Alert>
          </div>
        )}
      </FormPage>

      <UsageActive refreshKey={listKey} />
    </div>
  );
}
