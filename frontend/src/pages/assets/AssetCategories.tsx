// Kategori Aset (FSD-2.5) — Template B (form di kiri)
// Data: GET /asset-categories · POST /asset-categories · PATCH /asset-categories/:id
// Kode kategori = prefix kode unik aset (BR-10), tidak bisa diubah setelah dibuat.
// Interval bawaan dipakai jadwal pemeliharaan bila kolom interval dikosongkan (AF-1).
import { useState, type FormEvent } from 'react';
import { TableFormPage } from '@/components/templates';
import { Alert, Badge, Button, Input } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { api, ApiError } from '@/lib/api';
import type { Category } from '@/lib/types';

export default function AssetCategories() {
  const { data, error: listError, reload } = useFetch<Category[]>('/asset-categories?all=1');
  const [editing, setEditing] = useState<Category | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [days, setDays] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const err = (k: string) => error?.details?.[k]?.[0];

  const reset = () => {
    setEditing(null);
    setCode('');
    setName('');
    setDays('');
    setError(null);
  };

  const pick = (c: Category) => {
    setEditing(c);
    setCode(c.category_code);
    setName(c.category_name);
    setDays(c.maintenance_default_days ? String(c.maintenance_default_days) : '');
    setError(null);
    setSuccess(null);
  };

  /** Nonaktifkan/aktifkan (soft delete): aset lama tetap ada, tetapi kategori tidak muncul untuk aset baru */
  const toggleActive = async () => {
    if (!editing) return;
    const next = editing.is_active === false;
    if (!next && !window.confirm(`Nonaktifkan kategori ${editing.category_code}? Aset lama tidak terpengaruh, tetapi kategori ini tidak bisa dipakai untuk aset baru.`)) return;
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/asset-categories/${editing.category_id}`, { is_active: next });
      setSuccess(next ? 'Kategori diaktifkan kembali.' : 'Kategori dinonaktifkan.');
      reset();
      reload();
    } catch (e2) {
      setError(e2 as ApiError);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    const maintenance_default_days = days.trim() ? Number(days) : null;
    try {
      if (editing) {
        await api.patch(`/asset-categories/${editing.category_id}`, { category_name: name.trim(), maintenance_default_days });
        setSuccess('Kategori diperbarui.');
      } else {
        await api.post('/asset-categories', { category_code: code.trim(), category_name: name.trim(), maintenance_default_days });
        setSuccess('Kategori ditambahkan.');
      }
      reset();
      reload();
    } catch (e2) {
      setError(e2 as ApiError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <TableFormPage<Category>
      code="SCR-05"
      eyebrow="Sarana Prasarana"
      title="Kategori Aset"
      subtitle="Kelompok aset, prefix kode unik, dan interval pemeliharaan bawaan."
      formSide="left"
      formTitle={editing ? `Ubah Kategori ${editing.category_code}` : 'Tambah Kategori'}
      submitLabel={editing ? 'Simpan Perubahan' : 'Tambah Kategori'}
      onSubmit={submit}
      loading={saving}
      form={
        <>
          {success && <Alert tone="success">{success}</Alert>}
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <Input
            no={1}
            label="Kode (prefix)"
            required
            maxLength={10}
            value={code}
            disabled={!!editing}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            hint={editing ? 'Kode tidak dapat diubah karena sudah menjadi bagian kode aset' : '2–10 huruf kapital/angka, mis. ELEC → ELEC-120326'}
            error={err('category_code')}
          />
          <Input no={2} label="Nama Kategori" required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} error={err('category_name')} />
          <Input
            no={3}
            label="Interval Pemeliharaan Bawaan (hari)"
            type="number"
            min={1}
            max={3650}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            hint="Opsional. Dipakai bila interval jadwal pemeliharaan dikosongkan"
            error={err('maintenance_default_days')}
          />
          {editing && (
            <>
              <Button type="button" variant="secondary" onClick={toggleActive}>
                {editing.is_active === false ? 'Aktifkan Kembali' : 'Nonaktifkan'}
              </Button>
              <Button type="button" variant="secondary" onClick={reset}>
                Batal Ubah
              </Button>
            </>
          )}
        </>
      }
      listTitle="Daftar Kategori"
      afterTable={listError && <Alert tone="error">{listError.message}</Alert>}
      rows={data ?? []}
      rowKey={(c) => c.category_id}
      onRowClick={pick}
      isActive={(c) => editing?.category_id === c.category_id}
      columns={[
        { header: 'Kode', cell: (c) => <span className="font-mono text-[13px] text-brand-700">{c.category_code}</span> },
        { header: 'Nama', cell: (c) => <span className="font-medium text-ink">{c.category_name}</span> },
        { header: 'Interval Bawaan', cell: (c) => (c.maintenance_default_days ? `${c.maintenance_default_days} hari` : '—') },
        { header: 'Jumlah Aset', cell: (c) => c.asset_count ?? 0, align: 'center' },
        { header: 'Status', cell: (c) => (c.is_active === false ? <Badge status="NONAKTIF" /> : <Badge status="AKTIF" />) },
      ]}
    />
  );
}
