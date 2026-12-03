// SCR-35 Pendampingan, Konseling & Kunjungan — versi publik (FSD-2.37) — Template H
// Data: POST /pastoral-cares/requests → kode PST
import { useState, type FormEvent } from 'react';
import { PublicFormPage, TrackingCode } from '@/components/templates';
import { Alert, Button, Input, Segmented, Textarea } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

type Kind = 'PENDAMPINGAN' | 'KONSELING' | 'KUNJUNGAN';

export default function FormPastoral() {
  const [kind, setKind] = useState<Kind>('KONSELING');
  const [form, setForm] = useState({ requester_name: '', requester_phone: '', requester_email: '', need: '' });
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
      const r = await api.post<{ care_code: string }>('/pastoral-cares/requests', { ...form, care_type: kind });
      setCode(r.care_code);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicFormPage code="SCR-35" title="Ajukan Pendampingan, Konseling, atau Kunjungan" subtitle="Formulir publik, tanpa login. Pastor akan menghubungi Anda.">
      {code ? (
        <div className="space-y-3">
          <Alert tone="success">Permintaan terkirim. Simpan kode ini untuk Cek Status. Pastor akan menghubungi Anda lewat telepon.</Alert>
          <TrackingCode code={code} />
        </div>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          {error && !fe && <Alert tone="error">{error.message}</Alert>}
          <Input no={1} label="Nama Pemohon" required value={form.requester_name} onChange={set('requester_name')} error={fe?.requester_name?.[0]} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input no={2} label="Telepon" required inputMode="tel" placeholder="08xxxxxxxxxx" value={form.requester_phone} onChange={set('requester_phone')} error={fe?.requester_phone?.[0]} />
            <Input no={3} label="Email" type="email" placeholder="Opsional" hint="Email hanya berisi status dan jadwal, tanpa detail permasalahan." value={form.requester_email} onChange={set('requester_email')} error={fe?.requester_email?.[0]} />
          </div>
          <Textarea no={4} label="Keperluan Singkat" required maxLength={255} hint="Tidak perlu menuliskan detail yang bersifat rahasia." value={form.need} onChange={set('need')} error={fe?.need?.[0]} />
          <div className="space-y-1.5">
            <p className="field-label">
              Jenis Layanan <span className="text-rose-600">*</span>
            </p>
            <Segmented value={kind} onChange={setKind} options={[{ value: 'PENDAMPINGAN', label: 'Pendampingan' }, { value: 'KONSELING', label: 'Konseling' }, { value: 'KUNJUNGAN', label: 'Kunjungan' }]} />
          </div>
          <Button type="submit" variant="brand" loading={busy}>
            Kirim Permintaan
          </Button>
        </form>
      )}
    </PublicFormPage>
  );
}
