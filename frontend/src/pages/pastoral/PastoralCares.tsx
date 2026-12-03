// SCR-35 Pendampingan, Konseling & Kunjungan (FSD-2.37) — Template C (versi Pastor)
// Data: GET /pastoral-cares?status · PATCH /pastoral-cares/:id · POST /pastoral-cares (catat langsung)
// Data rahasia: hanya Pastor; ringkasan tidak masuk audit log.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { PanelSection, ProcessPage } from '@/components/templates';
import { Alert, Badge, Button, InfoGrid, Input, Select, Textarea } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { tanggalJam } from '@/lib/format';

interface Care {
  care_id: string;
  care_code: string;
  requester_name: string;
  requester_phone: string;
  requester_email: string | null;
  care_type: string;
  need: string;
  scheduled_at: string | null;
  summary: string | null;
  is_confidential: boolean;
  status: string;
  handled_by_name: string | null;
  created_at: string;
}

const TYPES = ['PENDAMPINGAN', 'KONSELING', 'KUNJUNGAN'];
const STATUSES = ['BARU', 'PROSES', 'SELESAI'];
/** ISO (UTC) → nilai input datetime-local dalam WIB */
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 16) : '');
const fromLocal = (v: string) => (v ? `${v}:00+07:00` : null);

export default function PastoralCares() {
  const [status, setStatus] = useState('');
  const { data, error, reload } = useFetch<Care[]>(`/pastoral-cares${qs({ status })}`);
  const [sel, setSel] = useState<Care | null>(null);
  const [f, setF] = useState({ care_type: 'KONSELING', scheduled_at: '', summary: '', is_confidential: true, status: 'BARU' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const rows = useMemo(() => data ?? [], [data]);
  useEffect(() => {
    if (!sel && rows.length) setSel(rows[0]);
  }, [rows, sel]);
  useEffect(() => {
    if (!sel) return;
    setF({ care_type: sel.care_type, scheduled_at: toLocal(sel.scheduled_at), summary: sel.summary ?? '', is_confidential: !!sel.is_confidential, status: sel.status });
    setMsg(null);
  }, [sel?.care_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e: FormEvent, c: Care) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api.patch<Care>(`/pastoral-cares/${c.care_id}`, { ...f, scheduled_at: fromLocal(f.scheduled_at) });
      setSel(updated);
      setMsg({ tone: 'success', text: 'Tersimpan.' });
      reload();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Gagal menyimpan' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProcessPage<Care>
      code="SCR-35"
      eyebrow="Pastoral"
      title="Pendampingan, Konseling & Kunjungan"
      subtitle="Ringkasan bersifat rahasia — hanya terlihat oleh Pastor dan tidak dicatat di audit log."
      listTitle={`Daftar Permintaan (${rows.length})`}
      listActions={
        <select className="field py-1 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Semua status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      }
      filters={error ? <Alert tone="error">{error.message}</Alert> : undefined}
      rows={rows}
      rowKey={(c) => c.care_id}
      selected={sel}
      onSelect={setSel}
      emptyPanel="Belum ada permintaan pendampingan."
      columns={[
        { header: 'Kode', cell: (c) => <span className="whitespace-nowrap font-mono text-[12.5px] text-brand-700">{c.care_code}</span> },
        { header: 'Pemohon', cell: (c) => c.requester_name },
        { header: 'Layanan', cell: (c) => c.care_type },
        { header: 'Jadwal', cell: (c) => <span className="whitespace-nowrap">{c.scheduled_at ? tanggalJam(c.scheduled_at) : '—'}</span> },
        { header: 'Status', cell: (c) => <Badge status={c.status} /> },
      ]}
      panel={(c) => (
        <>
          <PanelSection>
            <div className="flex items-start justify-between">
              <p className="font-mono text-base text-ink">{c.care_code}</p>
              <Badge status={c.status} />
            </div>
          </PanelSection>
          <PanelSection>
            <InfoGrid
              items={[
                { label: 'Pemohon', value: c.requester_name },
                { label: 'Telepon', value: c.requester_phone },
                { label: 'Email', value: c.requester_email ?? '—' },
                { label: 'Diajukan', value: tanggalJam(c.created_at) },
              ]}
            />
            <p className="mt-4 rounded-xl bg-white p-3 text-sm text-ink/85">{c.need}</p>
          </PanelSection>
          <PanelSection>
            <form className="space-y-4" onSubmit={(e) => save(e, c)}>
              {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
              <Select no={5} label="Jenis Layanan" required value={f.care_type} onChange={(e) => setF({ ...f, care_type: e.target.value })} options={TYPES} />
              <Input no={6} label="Jadwal Pertemuan" type="datetime-local" value={f.scheduled_at} onChange={(e) => setF({ ...f, scheduled_at: e.target.value })} />
              <Textarea no={7} label="Ringkasan" rows={3} placeholder="Catatan pendampingan… (wajib saat SELESAI)" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
              <label className="flex items-center gap-2 text-sm text-ink/80">
                <input type="checkbox" className="check" checked={f.is_confidential} onChange={(e) => setF({ ...f, is_confidential: e.target.checked })} /> Tandai rahasia
              </label>
              <Select no={8} label="Status Tindak Lanjut" required value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} options={STATUSES} />
              <Button type="submit" loading={busy}>
                Simpan
              </Button>
            </form>
          </PanelSection>
        </>
      )}
    />
  );
}
