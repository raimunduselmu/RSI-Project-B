// SCR-21 Data Umat (FSD-2.23) — Template B
// Data: GET /members?q&member_category&status&entry_year&page · POST /members
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { TableFormPage } from '@/components/templates';
import { Alert, Badge, Button, Input, Select } from '@/components/ui';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';

// Bentuk data MENGIKUTI respons backend (members.service.ts)
interface Member {
  member_id: string;
  full_name: string;
  member_category: 'MAHASISWA' | 'DOSEN' | 'STAF' | 'ALUMNI';
  nim_nip: string | null;
  status: 'AKTIF' | 'NONAKTIF' | 'ALUMNI';
  consent_given: boolean;
  show_in_directory: boolean;
  entry_year: number | null;
}

const CATEGORIES = [
  { value: 'MAHASISWA', label: 'Mahasiswa' },
  { value: 'DOSEN', label: 'Dosen' },
  { value: 'STAF', label: 'Staf' },
  { value: 'ALUMNI', label: 'Alumni' },
];
const label = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? v;

export default function MemberList() {
  const nav = useNavigate();
  // Filter
  const [q, setQ] = useState('');
  const [fCat, setFCat] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fYear, setFYear] = useState('');
  const [page, setPage] = useState(1);
  // Form tambah
  const [name, setName] = useState('');
  const [cat, setCat] = useState('MAHASISWA');
  const [nim, setNim] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [entryYear, setEntryYear] = useState('');
  const [status, setStatus] = useState('AKTIF');
  const [consent, setConsent] = useState(false);
  const [dir, setDir] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const { rows, meta, error: listError, reload } = usePaged<Member>(
    `/members${qs({ q, member_category: fCat, status: fStatus, entry_year: fYear, page, per_page: 15 })}`,
  );
  const err = (k: string) => error?.details?.[k]?.[0];
  const resetPage = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!consent) return setError(new ApiError(422, 'ERR-VAL-01', 'Persetujuan pengelolaan data (UU PDP) wajib dicentang.'));
    setSaving(true);
    try {
      await api.post('/members', {
        full_name: name.trim(),
        member_category: cat,
        ...(nim.trim() ? { nim_nip: nim.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(entryYear ? { entry_year: Number(entryYear) } : {}),
        status,
        consent_given: true,
        show_in_directory: dir,
      });
      setSuccess('Data umat ditambahkan.');
      setName('');
      setNim('');
      setPhone('');
      setEmail('');
      setEntryYear('');
      setConsent(false);
      setDir(false);
      reload();
    } catch (e2) {
      setError(e2 as ApiError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <TableFormPage<Member>
      code="SCR-21"
      eyebrow="Keumatan"
      title="Data Umat"
      subtitle="Data sensitif — hanya Admin, PHT, dan Pastor (UU PDP)."
      filters={
        <>
          <input className="field sm:col-span-3" placeholder="Cari nama / NIM" value={q} onChange={(e) => resetPage(setQ)(e.target.value)} />
          <Select value={fCat} onChange={(e) => resetPage(setFCat)(e.target.value)} options={[{ value: '', label: 'Semua kategori' }, ...CATEGORIES]} />
          <Select value={fStatus} onChange={(e) => resetPage(setFStatus)(e.target.value)} options={[{ value: '', label: 'Semua status' }, 'AKTIF', 'NONAKTIF', 'ALUMNI']} />
          <input className="field" type="number" placeholder="Tahun masuk" min={1900} max={2100} value={fYear} onChange={(e) => resetPage(setFYear)(e.target.value)} />
        </>
      }
      listTitle={meta ? `Daftar Umat (${meta.total})` : 'Daftar Umat'}
      listActions={
        meta && meta.last_page > 1 ? (
          <div className="flex items-center gap-2 text-sm text-ink/70">
            <Button size="sm" variant="ghost" icon="chevronLeft" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Sebelumnya
            </Button>
            <span>
              {meta.current_page} / {meta.last_page}
            </span>
            <Button size="sm" variant="ghost" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
              Berikutnya
            </Button>
          </div>
        ) : undefined
      }
      afterTable={listError && <Alert tone="error">{listError.status === 403 ? 'Anda tidak berwenang melihat data umat (hanya Admin, PHT, Pastor).' : listError.message}</Alert>}
      rows={rows}
      rowKey={(m) => m.member_id}
      columns={[
        { header: 'Nama', cell: (m) => <span className="font-medium text-ink">{m.full_name}</span> },
        { header: 'Kategori', cell: (m) => label(m.member_category) },
        { header: 'NIM/NIP', cell: (m) => <span className="whitespace-nowrap font-mono text-[13px]">{m.nim_nip ?? '—'}</span> },
        { header: 'Status', cell: (m) => <Badge status={m.status} /> },
        { header: 'Consent', cell: (m) => <Badge status={m.consent_given ? 'YA' : 'TIDAK'} label={m.consent_given ? 'Ya' : 'Tidak'} /> },
        { header: 'Direktori', cell: (m) => (m.show_in_directory ? 'Tampil' : 'Tidak') },
        {
          header: '',
          align: 'right',
          cell: (m) => (
            <button className="whitespace-nowrap font-mono text-xs text-ink/70 hover:text-ink" onClick={() => nav(`/members/${m.member_id}/records`)}>
              Riwayat →
            </button>
          ),
        },
      ]}
      formTitle="Tambah Umat"
      submitLabel="Simpan"
      onSubmit={submit}
      loading={saving}
      form={
        <>
          {success && <Alert tone="success">{success}</Alert>}
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <Input no={2} label="Nama Lengkap" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} error={err('full_name')} />
          <div className="grid grid-cols-2 gap-3">
            <Select no={3} label="Kategori Umat" required value={cat} onChange={(e) => setCat(e.target.value)} options={CATEGORIES} />
            <Input no={4} label="NIM / NIP" maxLength={30} value={nim} onChange={(e) => setNim(e.target.value)} error={err('nim_nip')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input no={5} label="Telepon" inputMode="tel" placeholder="08xxxxxxxxxx" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, ''))} error={err('phone')} />
            <Input no={6} label="Tahun Masuk Keumatan" type="number" min={1900} max={new Date().getFullYear()} placeholder="mis. 2024" value={entryYear} onChange={(e) => setEntryYear(e.target.value)} error={err('entry_year')} />
          </div>
          <Input no={7} label="Email (opsional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={err('email')} />
          <Select no={8} label="Status Keaktifan" required value={status} onChange={(e) => setStatus(e.target.value)} options={['AKTIF', 'NONAKTIF', 'ALUMNI']} />
          <label className="flex gap-3 rounded-xl border border-amber-300/25 bg-amber-400/[0.07] p-3 text-sm text-amber-700">
            <input type="checkbox" className="check mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            Pemilik data telah menyetujui pengelolaan data pribadinya sesuai UU PDP. (Wajib)
          </label>
          <label className="flex gap-3 text-sm text-ink/80">
            <input type="checkbox" className="check mt-0.5" checked={dir} onChange={(e) => setDir(e.target.checked)} />
            Tampilkan di direktori internal (hanya bila pemilik setuju)
          </label>
        </>
      }
    />
  );
}
