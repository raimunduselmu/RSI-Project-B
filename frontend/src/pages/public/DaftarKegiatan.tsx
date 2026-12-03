// SCR-28 Pendaftaran Kegiatan — versi publik (FSD-2.30) — Template H
// /events                  → daftar kegiatan terbuka (GET /events/public)
// /events/:id/participants → detail kegiatan + form pendaftaran (GET /events/public/:id, POST /events/:id/registrations)
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicFormPage, TrackingCode } from '@/components/templates';
import { Alert, Badge, Button, Icon, InfoGrid, Input } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { api, ApiError } from '@/lib/api';
import { rentang, typeLabel } from '@/lib/events';
import { tanggal } from '@/lib/format';

interface PublicEvent {
  event_id: string;
  event_name: string;
  event_type: string;
  description: string | null;
  location: string | null;
  start_at: string;
  end_at: string;
  pic_name: string;
  quota: number | null;
  registered: number;
  remaining: number | null;
  registration_deadline: string | null;
  registration_open: boolean;
}

const kuota = (e: PublicEvent) => (e.quota == null ? `${e.registered} terdaftar` : `${e.quota} peserta · sisa ${e.remaining}`);

export default function DaftarKegiatan() {
  const { id } = useParams();
  return id ? <Detail id={id} /> : <Daftar />;
}

function Daftar() {
  const { data, loading, error } = useFetch<PublicEvent[]>('/events/public');
  return (
    <div>
      <div className="mb-8">
        <span className="eyebrow">Layanan publik</span>
        <h1 className="mt-2">Kegiatan</h1>
        <p className="mt-1.5 text-sm text-ink/75">Daftar tanpa login. Kode REG diberikan untuk Cek Status atau pembatalan.</p>
      </div>
      {error && <Alert tone="error">{error.message}</Alert>}
      {!loading && !error && (data ?? []).length === 0 && <p className="glass p-6 text-sm text-ink/60">Belum ada kegiatan yang membuka pendaftaran.</p>}
      <div className="grid gap-5 md:grid-cols-2">
        {(data ?? []).map((e) => (
          <Link key={e.event_id} to={`/events/${e.event_id}/participants`} className="glass group block p-6 transition hover:-translate-y-0.5 hover:border-slate-900/[0.08]">
            <div className="flex items-center gap-2">
              <Badge status="TERBIT" label={`Kegiatan ${typeLabel(e.event_type)}`} tone="blue" />
              {!e.registration_open && <Badge status="DITUTUP" label="Pendaftaran ditutup" tone="slate" />}
            </div>
            <h2 className="mt-4 font-display text-3xl font-normal">{e.event_name}</h2>
            {e.description && <p className="mt-2 text-sm text-ink/65">{e.description}</p>}
            <div className="mt-5 flex flex-wrap gap-4 font-mono text-[11.5px] text-ink/60">
              <span className="flex items-center gap-1.5"><Icon name="calendar" size={14} /> {rentang(e.start_at, e.end_at)}</span>
              <span className="flex items-center gap-1.5"><Icon name="users" size={14} /> {kuota(e)}</span>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs text-ink/70 group-hover:text-ink">
              {e.registration_open ? 'Daftar' : 'Lihat detail'} <Icon name="arrowRight" size={13} />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const { data: ev, error: loadError, reload } = useFetch<PublicEvent>(`/events/public/${id}`);
  const [form, setForm] = useState({ participant_name: '', participant_phone: '', participant_email: '' });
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
      const r = await api.post<{ reg_code: string }>(`/events/${id}/registrations`, form);
      setCode(r.reg_code);
      reload();
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert tone="error">{loadError.message}</Alert>
        <Link to="/events" className="font-mono text-xs text-ink/60 hover:text-ink">← Semua kegiatan</Link>
      </div>
    );
  }
  if (!ev) return <p className="p-6 text-sm text-ink/60">Memuat…</p>;

  return (
    <PublicFormPage
      code="SCR-28"
      title={ev.event_name}
      subtitle={ev.description ?? undefined}
      aside={
        <div className="glass p-5">
          <span className="rounded-full border border-slate-900/[0.08] px-2 py-0.5 font-mono text-[10px] text-ink/55">PUBLIK · TANPA LOGIN</span>
          <h2 className="mt-3">Daftar Kegiatan</h2>
          {code ? (
            <div className="mt-4 space-y-3">
              <Alert tone="success" title="Pendaftaran berhasil">Simpan kode ini untuk Cek Status atau pembatalan.</Alert>
              <TrackingCode code={code} />
              <Link to="/status" className="inline-block font-mono text-xs text-brand-700 hover:text-ink">Cek Status →</Link>
            </div>
          ) : !ev.registration_open ? (
            <div className="mt-4">
              <Alert tone="info">{ev.remaining === 0 ? 'Kuota peserta sudah penuh.' : 'Pendaftaran untuk kegiatan ini sudah ditutup.'}</Alert>
            </div>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={submit}>
              {error && !fe && <Alert tone="error">{error.message}</Alert>}
              <Input no={1} label="Nama Peserta" required maxLength={100} value={form.participant_name} onChange={set('participant_name')} error={fe?.participant_name?.[0]} />
              <Input no={2} label="Telepon" required inputMode="tel" placeholder="08xxxxxxxxxx" value={form.participant_phone} onChange={set('participant_phone')} error={fe?.participant_phone?.[0]} />
              <Input no={3} label="Email" type="email" hint="Opsional" value={form.participant_email} onChange={set('participant_email')} error={fe?.participant_email?.[0]} />
              <Button type="submit" variant="brand" className="w-full" loading={busy}>Daftar</Button>
            </form>
          )}
        </div>
      }
    >
      <div className="glass p-5">
        <InfoGrid
          items={[
            { label: 'Jenis', value: typeLabel(ev.event_type) },
            { label: 'Waktu', value: rentang(ev.start_at, ev.end_at) },
            { label: 'Tempat', value: ev.location ?? '—' },
            { label: 'Penanggung Jawab', value: ev.pic_name },
            { label: 'Kuota', value: kuota(ev) },
            { label: 'Batas Pendaftaran', value: ev.registration_deadline ? tanggal(ev.registration_deadline) : '—' },
          ]}
        />
      </div>
      <div className="mt-6 border-t border-slate-900/[0.08] pt-5">
        <Link to="/events" className="font-mono text-xs text-ink/60 hover:text-ink">← Semua kegiatan</Link>
      </div>
    </PublicFormPage>
  );
}
