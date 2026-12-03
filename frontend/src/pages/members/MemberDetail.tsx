// SCR-22 Riwayat Pelayanan & Sakramen/Katekese (FSD-2.24) — Template E
// Data: GET /members/:id · GET /members/:id/records · POST /members/:id/records (append-only) · GET /periods
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/PageHeader';
import { Split } from '@/components/templates';
import { Alert, Badge, Button, Card, Input, Select, Textarea } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { api, ApiError } from '@/lib/api';
import { tanggal } from '@/lib/format';

// Bentuk data MENGIKUTI respons backend (member-records.service.ts)
interface MemberRecord {
  record_id: string;
  record_type: 'PELAYANAN' | 'KATEKESE' | 'SAKRAMEN';
  title: string;
  record_date: string;
  period_id: number | null;
  place: string | null;
  note: string | null;
  corrects_record_id: string | null;
}
interface MemberInfo {
  full_name: string;
}
interface Period {
  period_id: number;
  period_name: string;
  status?: string;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function MemberDetail() {
  const { id = '' } = useParams();
  const { data: member } = useFetch<MemberInfo>(`/members/${id}`);
  const { data: records, error: listError, reload } = useFetch<MemberRecord[]>(`/members/${id}/records`);
  const { data: periods } = useFetch<Period[]>('/periods');

  const [kind, setKind] = useState<'PELAYANAN' | 'SAKRAMEN' | 'KATEKESE'>('PELAYANAN');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today());
  const [periodId, setPeriodId] = useState('');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const err = (k: string) => error?.details?.[k]?.[0];

  const periodName = (pid: number | null) => periods?.find((p) => p.period_id === pid)?.period_name;
  const isSacrament = kind === 'SAKRAMEN';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!isSacrament && !periodId) return setError(new ApiError(422, 'ERR-VAL-01', 'Pilih periode.'));
    setSaving(true);
    try {
      await api.post(`/members/${id}/records`, {
        record_type: kind,
        title: title.trim(),
        record_date: date,
        ...(isSacrament ? (place.trim() ? { place: place.trim() } : {}) : { period_id: Number(periodId) }),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setSuccess('Riwayat ditambahkan.');
      setTitle('');
      setNote('');
      setPlace('');
      reload();
    } catch (e2) {
      setError(e2 as ApiError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        code="SCR-22"
        eyebrow={`Keumatan / ${member?.full_name ?? '…'}`}
        title="Riwayat Pelayanan & Sakramen/Katekese"
        subtitle="Append-only — koreksi ditambahkan sebagai catatan baru, tidak mengubah catatan lama."
      />
      <Split
        main={
          <Card title="Riwayat">
            {listError && <Alert tone="error">{listError.message}</Alert>}
            {records && records.length === 0 && <p className="text-sm text-ink/60">Belum ada riwayat.</p>}
            <ol className="relative space-y-6 border-l border-slate-900/[0.08] pl-6">
              {(records ?? []).map((r) => (
                <li key={r.record_id} className="relative">
                  <span className="absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-300 ring-4 ring-slate-900/10" />
                  <div className="flex items-center gap-2">
                    <Badge status={r.record_type} tone={r.record_type === 'SAKRAMEN' ? 'violet' : r.record_type === 'KATEKESE' ? 'amber' : 'blue'} />
                    <span className="font-mono text-[11px] text-ink/55">{tanggal(r.record_date)}</span>
                  </div>
                  <p className="mt-1.5 font-medium text-ink">{r.title}</p>
                  <p className="text-sm text-ink/60">
                    {[r.place, r.period_id ? `Periode ${periodName(r.period_id) ?? r.period_id}` : null, r.note].filter(Boolean).join(' · ') || '—'}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        }
        side={
          <Card title="Tambah Riwayat">
            <form className="space-y-4" onSubmit={submit}>
              {success && <Alert tone="success">{success}</Alert>}
              {error && !error.details && <Alert tone="error">{error.message}</Alert>}
              <Select no={1} label="Jenis Riwayat" required value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} options={['PELAYANAN', 'SAKRAMEN', 'KATEKESE']} />
              <Input no={2} label={isSacrament ? 'Jenis Sakramen' : 'Judul'} required maxLength={isSacrament ? 30 : 150} value={title} onChange={(e) => setTitle(e.target.value)} error={err('title')} />
              <div className="grid grid-cols-2 gap-3">
                <Input no={3} label="Tanggal" type="date" required max={today()} value={date} onChange={(e) => setDate(e.target.value)} error={err('record_date')} />
                {isSacrament ? (
                  <Input no={4} label="Tempat" maxLength={150} value={place} onChange={(e) => setPlace(e.target.value)} error={err('place')} />
                ) : (
                  <Select
                    no={4}
                    label="Periode"
                    required
                    value={periodId}
                    onChange={(e) => setPeriodId(e.target.value)}
                    error={err('period_id')}
                    options={[{ value: '', label: 'Pilih periode…' }, ...(periods ?? []).map((p) => ({ value: String(p.period_id), label: p.period_name }))]}
                  />
                )}
              </div>
              <Textarea no={5} label="Catatan" maxLength={255} rows={2} value={note} onChange={(e) => setNote(e.target.value)} error={err('note')} />
              <Button type="submit" loading={saving}>
                Simpan
              </Button>
            </form>
          </Card>
        }
      />
    </>
  );
}
