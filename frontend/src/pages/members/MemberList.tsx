// SCR-21 Data Umat (FSD-2.23) — Template B
// Data: GET /members?q&member_category&status&entry_year&page · POST /members
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { TableFormPage } from '@/components/templates';
import { Alert, Button, Input } from '@/components/ui';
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
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
const label = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? v;

export default function MemberList() {
  const nav = useNavigate();
  // Filter
  const [q, setQ] = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  const [fCat, setFCat] = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  const [fStatus, setFStatus] = useState('');
  const [fYear, setFYear] = useState('');
  const [page, setPage] = useState(1);
  // Form tambah
  const [name, setName] = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  const [cat, setCat] = useState('MAHASISWA');
  const [nim, setNim] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [entryYear, setEntryYear] = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  const [status, setStatus] = useState('AKTIF');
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
        show_in_directory: false,
      });
      setSuccess('Data umat ditambahkan.');
      setName('');
      setNim('');
      setPhone('');
      setEmail('');
      setEntryYear('');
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
          {/* DISEMBUNYIKAN (fitur ditunda): filter kategori umat dan status keaktifan */}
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
        // DISEMBUNYIKAN (fitur ditunda): kolom Kategori dan Status
        { header: 'NIM', cell: (m) => <span className="whitespace-nowrap font-mono text-[13px]">{m.nim_nip ?? '—'}</span> },
        // DISEMBUNYIKAN (fitur ditunda): kolom Consent dan Direktori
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
            {/* DISEMBUNYIKAN (fitur ditunda): Kategori Umat (default MAHASISWA) */}
            <Input no={3} label="NIM" maxLength={30} value={nim} onChange={(e) => setNim(e.target.value)} error={err('nim_nip')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input no={4} label="Telepon" inputMode="tel" placeholder="08xxxxxxxxxx" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, ''))} error={err('phone')} />
            <Input no={5} label="Tahun Masuk Keumatan" type="number" min={1900} max={new Date().getFullYear()} placeholder="mis. 2024" value={entryYear} onChange={(e) => setEntryYear(e.target.value)} error={err('entry_year')} />
          </div>
          <Input no={6} label="Email (opsional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={err('email')} />
          {/* DISEMBUNYIKAN (fitur ditunda): Status Keaktifan (default AKTIF) */}
          {/* DISEMBUNYIKAN (fitur ditunda): persetujuan UU PDP dan direktori internal. Data tersimpan dengan consent_given=true, show_in_directory=false. */}
        </>
      }
    />
  );
}
