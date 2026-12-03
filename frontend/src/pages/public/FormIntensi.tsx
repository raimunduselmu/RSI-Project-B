// SCR-34 Permohonan Misa/Intensi — versi publik (FSD-2.36) — Template H
// Data: GET /mass-intentions/schedules (misa TERBIT mendatang) · POST /mass-intentions → kode INT
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { StatusFlow } from '@/components/shared/Extras';
import { PublicFormPage, TrackingCode } from '@/components/templates';
import { Alert, Button, Input, Select, Textarea } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { api, ApiError } from '@/lib/api';
import { waktuWib } from '@/lib/liturgy';

interface Schedule {
  schedule_id: string;
  title: string;
  start_at: string;
}

const TYPES = [
  { value: 'SYUKUR', label: 'Syukur' },
  { value: 'ARWAH', label: 'Arwah' },
  { value: 'STUDI', label: 'Ujian / Studi' },
  { value: 'KESEHATAN', label: 'Kesehatan' },
  { value: 'LAINNYA', label: 'Lainnya' },
];

export default function FormIntensi() {
  const { data: schedules, loading: loadingSchedules } = useFetch<Schedule[]>('/mass-intentions/schedules');
  const [form, setForm] = useState({ requester_name: '', requester_phone: '', requester_email: '', intention_type: 'SYUKUR', schedule_id: '', intention_text: '' });
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const fe = error?.details as Record<string, string[] | undefined> | undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ intention_code: string }>('/mass-intentions', form);
      setCode(r.intention_code);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicFormPage
      code="SCR-34"
      title="Permohonan Misa / Intensi"
      subtitle="Formulir publik, tanpa login."
      aside={
        <>
          <div className="glass p-5">
            <h2>Setelah dikirim</h2>
            <p className="mb-3 mt-2 text-sm text-ink/65">Simpan kode ini untuk Cek Status:</p>
            {code ? <TrackingCode code={code} /> : <p className="rounded-xl border border-dashed border-slate-900/[0.08] py-3 text-center font-mono text-sm text-ink/40">INT-xxxxxx-xxx</p>}
          </div>
          <div className="glass p-5">
            <h2 className="mb-3">Status permohonan</h2>
            <StatusFlow steps={['DIAJUKAN', 'DIKONFIRMASI', 'DITOLAK', 'DILAKSANAKAN']} active={code ? 'DIAJUKAN' : undefined} />
            <p className="mt-3 text-xs text-ink/55">Status diubah oleh Pastor dan dapat dipantau lewat Cek Status.</p>
          </div>
          <Link to="/pastoral/care" className="block px-1 font-mono text-xs text-ink/60 hover:text-ink">Butuh pendampingan / konseling? →</Link>
        </>
      }
    >
      {code ? (
        <div className="space-y-4">
          <Alert tone="success">Permohonan intensi terkirim. Simpan kode di samping untuk memantau status.</Alert>
          <Link to="/status" className="font-mono text-xs text-brand-700 hover:underline">Buka Cek Status →</Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          {error && !fe && <Alert tone="error">{error.message}</Alert>}
          <Input no={1} label="Nama Pemohon" required maxLength={100} value={form.requester_name} onChange={set('requester_name')} error={fe?.requester_name?.[0]} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input no={2} label="Telepon" required inputMode="tel" placeholder="08xxxxxxxxxx" value={form.requester_phone} onChange={set('requester_phone')} error={fe?.requester_phone?.[0]} />
            <Input no={3} label="Email" type="email" placeholder="Opsional" value={form.requester_email} onChange={set('requester_email')} error={fe?.requester_email?.[0]} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select no={4} label="Jenis Intensi" required value={form.intention_type} onChange={set('intention_type')} options={TYPES} />
            <Select no={5} label="Jadwal Misa" required hint="Hanya jadwal yang sudah terbit" value={form.schedule_id} onChange={set('schedule_id')} error={fe?.schedule_id?.[0]}>
              <option value="">{loadingSchedules ? 'Memuat…' : (schedules ?? []).length ? 'Pilih jadwal misa' : 'Belum ada jadwal terbit'}</option>
              {(schedules ?? []).map((s) => (
                <option key={s.schedule_id} value={s.schedule_id}>
                  {waktuWib(s.start_at)} — {s.title}
                </option>
              ))}
            </Select>
          </div>
          <Textarea no={6} label="Keterangan Intensi" required maxLength={255} value={form.intention_text} onChange={set('intention_text')} error={fe?.intention_text?.[0]} />
          <Button type="submit" variant="brand" loading={busy}>
            Ajukan Intensi
          </Button>
        </form>
      )}
    </PublicFormPage>
  );
}
