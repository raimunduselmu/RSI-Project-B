// SCR-29 LPJ Kegiatan (FSD-2.31) — Template E
// Data: GET /events/:id/report · POST /events/:id/report (multipart: summary, realization_amount, file opsional)
//       POST /events/:id/report/review { decision: DISETUJUI|REVISI, note } — PHT lain (bukan pengaju)
// Jumlah hadir dihitung otomatis dari presensi; anggaran diambil dari data kegiatan.
import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusFlow } from '@/components/shared/Extras';
import { Split } from '@/components/templates';
import { Alert, Badge, Button, Card, FileDrop, Input, StatCard, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useFetch } from '@/hooks/useFetch';
import { api, ApiError, BASE } from '@/lib/api';
import type { EventRow } from '@/lib/events';
import { rupiah, tanggalJam } from '@/lib/format';

interface ReportData {
  event: EventRow;
  attended: number;
  registered: number;
  budget: number | null;
  report: {
    summary: string;
    realization_amount: number;
    has_attachment: boolean;
    status: 'DIAJUKAN' | 'REVISI' | 'DISETUJUI';
    review_note: string | null;
    submitted_by: string;
    submitted_by_name: string;
    submitted_at: string;
    reviewed_by_name: string | null;
    reviewed_at: string | null;
  } | null;
}

export default function EventLpj() {
  const { id = '' } = useParams();
  const { user, hasRole } = useAuth();
  const { data, error, reload } = useFetch<ReportData>(`/events/${id}/report`);
  const [summary, setSummary] = useState('');
  const [amount, setAmount] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [fe, setFe] = useState<Record<string, string[] | undefined>>({});

  const r = data?.report;
  useEffect(() => {
    if (r) {
      setSummary(r.summary);
      setAmount(String(Number(r.realization_amount)));
    }
  }, [r?.submitted_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const ev = data?.event;
  const ended = ev && (ev.status === 'SELESAI' || new Date(ev.end_at).getTime() < Date.now());
  const editable = !hasRole('Admin') && ended && ev?.status !== 'DIBATALKAN' && (!r || r.status === 'REVISI' || r.status === 'DIAJUKAN');
  const own = r && user && r.submitted_by.toLowerCase() === user.id.toLowerCase();
  const canReview = r?.status === 'DIAJUKAN' && hasRole('PHT') && (!own || hasRole('Admin'));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setFe({});
    try {
      const form = new FormData();
      form.append('summary', summary);
      form.append('realization_amount', amount || '0');
      if (file) form.append('file', file);
      await api.post(`/events/${id}/report`, form);
      setMsg({ tone: 'success', text: 'LPJ diajukan dan menunggu tinjauan PHT.' });
      setFile(null);
      reload();
    } catch (err) {
      const ae = err as ApiError;
      setFe((ae.details as Record<string, string[]>) ?? {});
      setMsg({ tone: 'error', text: ae.message });
    } finally {
      setBusy(false);
    }
  };

  const review = async (decision: 'DISETUJUI' | 'REVISI') => {
    setBusy(true);
    setMsg(null);
    try {
      await api.post(`/events/${id}/report/review`, { decision, note });
      setMsg({ tone: 'success', text: decision === 'DISETUJUI' ? 'LPJ disetujui.' : 'LPJ dikembalikan untuk revisi.' });
      setNote('');
      reload();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Gagal menyimpan' });
    } finally {
      setBusy(false);
    }
  };

  const budget = data?.budget;
  return (
    <>
      <PageHeader code="SCR-29" eyebrow={`Kegiatan / ${ev?.event_name ?? '…'}`} title="LPJ Kegiatan" actions={r ? <Badge status={r.status} /> : <Badge status="BELUM_DIAJUKAN" label="Belum diajukan" />} />
      {error && <Alert tone="error">{error.message}</Alert>}
      <Split
        main={
          <Card>
            <form className="space-y-5" onSubmit={submit}>
              {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
              {ev && !ended && <Alert tone="info">LPJ bisa diajukan setelah kegiatan selesai.</Alert>}
              {r?.status === 'REVISI' && r.review_note && <Alert tone="error">Catatan revisi PHT: {r.review_note}</Alert>}
              <fieldset disabled={!editable} className="space-y-5">
                <Textarea no={1} label="Ringkasan Kegiatan" required maxLength={2000} rows={6} value={summary} onChange={(e) => setSummary(e.target.value)} error={fe.summary?.[0]} />
                <Input no={2} label="Realisasi Anggaran (Rp)" required inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} error={fe.realization_amount?.[0]} />
                <div className="space-y-1.5">
                  <p className="field-label">Lampiran (opsional)</p>
                  <FileDrop hint="PDF/JPG/PNG/DOCX, maks 10 MB" onFile={setFile} />
                  {file && <p className="text-xs text-ink/60">Dipilih: {file.name}</p>}
                  {r?.has_attachment && (
                    <a className="text-xs text-brand-700 hover:underline" href={`${BASE}/events/${id}/report/attachment`} target="_blank" rel="noreferrer">
                      Lihat lampiran tersimpan →
                    </a>
                  )}
                </div>
                {editable && <Button type="submit" icon="upload" loading={busy}>{r ? 'Ajukan Ulang LPJ' : 'Ajukan LPJ'}</Button>}
              </fieldset>
            </form>
          </Card>
        }
        side={
          <>
            <StatCard no={2} label="Peserta Hadir (otomatis)" value={`${data?.attended ?? 0} orang`} sub={`Dari presensi · ${data?.registered ?? 0} terdaftar`} tone="green" />
            <StatCard
              no={3}
              label="Realisasi vs Anggaran"
              value={rupiah(Number(amount || 0))}
              sub={budget == null ? 'Anggaran tidak diisi' : `dari ${rupiah(Number(budget))}${Number(amount || 0) > Number(budget) ? ' · MELEBIHI anggaran' : ''}`}
              tone={budget != null && Number(amount || 0) > Number(budget) ? 'ember' : 'brand'}
            />
            <Card title="Tinjauan PHT">
              <StatusFlow steps={['DIAJUKAN', 'REVISI', 'DISETUJUI']} active={r?.status} />
              {r && (
                <p className="mt-3 text-xs text-ink/60">
                  Diajukan {r.submitted_by_name}, {tanggalJam(r.submitted_at)}
                  {r.reviewed_by_name ? ` · ditinjau ${r.reviewed_by_name}${r.reviewed_at ? `, ${tanggalJam(r.reviewed_at)}` : ''}` : ''}
                </p>
              )}
              {canReview && (
                <div className="mt-4 space-y-2">
                  <Textarea label="Catatan (wajib untuk revisi)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                  <div className="flex gap-2">
                    <Button size="sm" variant="success" loading={busy} onClick={() => review('DISETUJUI')}>Setujui</Button>
                    <Button size="sm" variant="danger" loading={busy} onClick={() => review('REVISI')}>Minta Revisi</Button>
                  </div>
                </div>
              )}
              {r?.status === 'DIAJUKAN' && own && !hasRole('Admin') && <p className="mt-3 text-xs text-ink/55">LPJ yang Anda ajukan ditinjau oleh anggota PHT lain.</p>}
            </Card>
          </>
        }
      />
    </>
  );
}
