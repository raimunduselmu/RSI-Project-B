// SCR-38 Dokumen & Arsip (FSD-2.38) — Template B (form di kiri)
// Data: GET /document-categories · GET /documents?q&category_id&classification · POST /documents (multipart) · GET /documents/:id/download
import { useState, type FormEvent } from 'react';
import { TableFormPage } from '@/components/templates';
import { Alert, Badge, FileDrop, Input, Select } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, ApiError, BASE } from '@/lib/api';
import { tanggal } from '@/lib/format';

// Bentuk data MENGIKUTI respons backend (documents.service.ts)
interface Doc {
  document_id: string;
  title: string;
  category_id: number;
  category_name: string;
  document_no: string | null;
  document_date: string | null;
  classification: 'UMUM' | 'INTERNAL' | 'RAHASIA';
  current_version: number;
}
interface Category {
  category_id: number;
  category_name: string;
}

// Batas dari backend 10 MB, tetapi di Vercel isi permintaan dibatasi sekitar 4,5 MB
const MAX_MB = 4;
// Peran yang boleh membuka dokumen RAHASIA (dipilih bila klasifikasi RAHASIA)
const ROLE_OPTIONS = ['Sarpras', 'PHT', 'Liturgi', 'Bendahara', 'Pastor'];

export default function DocumentList() {
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [docNo, setDocNo] = useState('');
  const [docDate, setDocDate] = useState('');
  const [cls, setCls] = useState<'UMUM' | 'INTERNAL' | 'RAHASIA'>('INTERNAL');
  const [roles, setRoles] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fileKey, setFileKey] = useState(0); // untuk mengosongkan input file
  const [showArchived, setShowArchived] = useState(false);

  const { data: cats } = useFetch<Category[]>('/document-categories');
  const { rows, error: listError, reload } = usePaged<Doc>(`/documents${qs({ q, archived: showArchived ? '1' : '', per_page: 50 })}`);
  const err = (k: string) => error?.details?.[k]?.[0];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!file) return setError(new ApiError(422, 'ERR-VAL-01', 'Pilih berkas yang akan diunggah.'));
    if (file.size > MAX_MB * 1024 * 1024) return setError(new ApiError(422, 'ERR-FILE-01', `Ukuran berkas maksimal ${MAX_MB} MB.`));
    const fd = new FormData();
    fd.append('title', title.trim());
    fd.append('category_id', categoryId);
    fd.append('classification', cls);
    if (docNo.trim()) fd.append('document_no', docNo.trim());
    if (docDate) fd.append('document_date', docDate);
    fd.append('allowed_roles', JSON.stringify(cls === 'RAHASIA' ? roles : []));
    fd.append('file', file);
    setSaving(true);
    try {
      await api.post('/documents', fd);
      setSuccess('Dokumen berhasil diunggah.');
      setTitle('');
      setDocNo('');
      setDocDate('');
      setRoles([]);
      setFile(null);
      setFileKey((k) => k + 1);
      reload();
    } catch (e2) {
      setError(e2 as ApiError);
    } finally {
      setSaving(false);
    }
  };

  /** Ubah judul & nomor dokumen (isi file tidak berubah; versi baru lewat unggah ulang) */
  const editDoc = async (d: Doc) => {
    const t = window.prompt('Judul dokumen:', d.title);
    if (t === null) return;
    const no = window.prompt('Nomor dokumen (kosongkan bila tidak ada):', d.document_no ?? '');
    if (no === null) return;
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/documents/${d.document_id}`, { title: t.trim() || d.title, document_no: no.trim() || null });
      setSuccess('Dokumen diperbarui.');
      reload();
    } catch (e2) {
      setError(e2 as ApiError);
    }
  };

  /** Soft delete: dokumen & semua versinya tetap tersimpan, hanya disembunyikan dari daftar aktif */
  const archiveDoc = async (d: Doc) => {
    const archive = !showArchived;
    if (archive && !window.confirm(`Arsipkan dokumen "${d.title}"? Dokumen disembunyikan dari daftar, bisa dipulihkan.`)) return;
    setError(null);
    setSuccess(null);
    try {
      await api.post(`/documents/${d.document_id}/${archive ? 'archive' : 'restore'}`, {});
      setSuccess(archive ? 'Dokumen diarsipkan.' : 'Dokumen dipulihkan.');
      reload();
    } catch (e2) {
      setError(e2 as ApiError);
    }
  };

  const toggleRole = (r: string) => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  return (
    <TableFormPage<Doc>
      code="SCR-38"
      eyebrow="Dokumen"
      title="Dokumen & Arsip"
      actions={
        <span className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 whitespace-nowrap text-sm text-ink/70">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Tampilkan arsip
          </label>
          <input className="field !w-72" placeholder="Cari judul, nomor, kata kunci…" value={q} onChange={(e) => setQ(e.target.value)} />
        </span>
      }
      formSide="left"
      formTitle="Unggah Dokumen"
      submitLabel="Unggah"
      onSubmit={submit}
      loading={saving}
      form={
        <>
          {success && <Alert tone="success">{success}</Alert>}
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <Input no={1} label="Judul Dokumen" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} error={err('title')} />
          <Select
            no={2}
            label="Kategori"
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            error={err('category_id')}
            options={[{ value: '', label: 'Pilih kategori…' }, ...(cats ?? []).map((c) => ({ value: String(c.category_id), label: c.category_name }))]}
          />
          <div className="grid grid-cols-[1.3fr_1fr] gap-3">
            <Input no={3} label="Nomor Dokumen" value={docNo} onChange={(e) => setDocNo(e.target.value)} error={err('document_no')} />
            <Input label="Tanggal" type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} error={err('document_date')} />
          </div>
          <Select no={4} label="Klasifikasi" required value={cls} onChange={(e) => setCls(e.target.value as typeof cls)} options={['UMUM', 'INTERNAL', 'RAHASIA']} />
          {cls === 'RAHASIA' && (
            <div className="space-y-1.5">
              <p className="field-label">Peran yang boleh membuka <span className="text-rose-600">*</span></p>
              <div className="flex flex-wrap gap-3 text-sm">
                {ROLE_OPTIONS.map((r) => (
                  <label key={r} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={roles.includes(r)} onChange={() => toggleRole(r)} />
                    {r}
                  </label>
                ))}
              </div>
              {err('allowed_roles') && <p className="text-xs text-rose-600">{err('allowed_roles')}</p>}
            </div>
          )}
          <div className="space-y-1.5">
            <p className="field-label">File <span className="text-rose-600">*</span></p>
            <FileDrop key={fileKey} hint={`PDF/JPG/PNG/DOCX, maks ${MAX_MB} MB`} accept=".pdf,.jpg,.jpeg,.png,.docx" onFile={setFile} />
            {file && <p className="text-xs text-ink/60">Dipilih: {file.name}</p>}
          </div>
        </>
      }
      listTitle="Arsip"
      afterTable={listError && <Alert tone="error">{listError.message}</Alert>}
      rows={rows}
      rowKey={(d) => d.document_id}
      columns={[
        { header: 'Judul', cell: (d) => <span className="font-medium text-ink">{d.title}</span> },
        { header: 'Kategori', cell: (d) => d.category_name },
        { header: 'Nomor', cell: (d) => <span className="whitespace-nowrap font-mono text-[12px]">{d.document_no ?? '—'}</span> },
        { header: 'Tanggal', cell: (d) => (d.document_date ? tanggal(d.document_date) : '—') },
        { header: 'Klasifikasi', cell: (d) => <Badge status={d.classification} /> },
        { header: 'Versi', cell: (d) => `v${d.current_version}` },
        {
          header: '',
          align: 'right',
          cell: (d) => (
            <a className="whitespace-nowrap font-mono text-xs text-ink/70 hover:text-ink" href={`${BASE}/documents/${encodeURIComponent(d.document_id)}/download`} target="_blank" rel="noreferrer">
              Unduh ↓
            </a>
          ),
        },
        {
          header: '',
          align: 'right',
          cell: (d) => (
            <span className="flex justify-end gap-3 whitespace-nowrap font-mono text-xs text-ink/70">
              {!showArchived && (
                <button type="button" className="hover:text-ink" onClick={() => editDoc(d)}>
                  Ubah
                </button>
              )}
              <button type="button" className="hover:text-ink" onClick={() => archiveDoc(d)}>
                {showArchived ? 'Pulihkan' : 'Arsipkan'}
              </button>
            </span>
          ),
        },
      ]}
    />
  );
}
