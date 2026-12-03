// SCR-34 Permohonan Misa/Intensi (FSD-2.36) — Template C (versi Pastor/Liturgi)
// Data: GET /mass-intentions?status · PATCH /mass-intentions/:id (hanya Pastor) · GET /mass-intentions/schedules · GET /members
// Liturgi hanya melihat (untuk dibacakan saat misa); keputusan oleh Pastor.
import { useEffect, useMemo, useState } from 'react';
import { PanelSection, ProcessPage } from '@/components/templates';
import { Alert, Badge, Button, InfoGrid, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useFetch } from '@/hooks/useFetch';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { tanggalJam } from '@/lib/format';
import { waktuWib } from '@/lib/liturgy';

interface Intent {
  intention_id: string;
  intention_code: string;
  requester_name: string;
  requester_phone: string;
  requester_email: string | null;
  intention_type: string;
  intention_text: string;
  schedule_id: string | null;
  schedule_title: string | null;
  schedule_start_at: string | null;
  member_id: string | null;
  member_name: string | null;
  status: string;
  decision_note: string | null;
  decided_by_name: string | null;
  created_at: string;
}
interface Schedule {
  schedule_id: string;
  title: string;
  start_at: string;
}

const TYPE_LABEL: Record<string, string> = { SYUKUR: 'Syukur', ARWAH: 'Arwah', STUDI: 'Ujian/Studi', KESEHATAN: 'Kesehatan', LAINNYA: 'Lainnya' };

export default function MassIntentions() {
  const { hasRole } = useAuth();
  const isPastor = hasRole('Pastor');
  const [status, setStatus] = useState('');
  const { data, error, reload } = useFetch<Intent[]>(`/mass-intentions${qs({ status })}`);
  const { data: schedules } = useFetch<Schedule[]>('/mass-intentions/schedules');
  const members = usePaged<{ member_id: string; full_name: string; nim_nip: string | null }>(isPastor ? '/members?per_page=100' : null);
  const [sel, setSel] = useState<Intent | null>(null);
  const [scheduleId, setScheduleId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  const rows = useMemo(() => data ?? [], [data]);
  useEffect(() => {
    if (!sel && rows.length) setSel(rows[0]);
  }, [rows, sel]);
  useEffect(() => {
    setScheduleId(sel?.schedule_id ?? '');
    setMemberId(sel?.member_id ?? '');
    setNote('');
    setActError(null);
  }, [sel?.intention_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (i: Intent, next: 'DIKONFIRMASI' | 'DITOLAK' | 'DILAKSANAKAN') => {
    setBusy(true);
    setActError(null);
    try {
      const updated = await api.patch<Intent>(`/mass-intentions/${i.intention_id}`, {
        status: next,
        schedule_id: scheduleId || undefined,
        member_id: memberId,
        decision_note: note,
      });
      setSel(updated);
      reload();
    } catch (e) {
      setActError(e instanceof ApiError ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProcessPage<Intent>
      code="SCR-34"
      eyebrow="Pastoral"
      title="Permohonan Misa / Intensi"
      subtitle={isPastor ? 'Permohonan masuk dari formulir publik.' : 'Mode baca untuk Liturgi: intensi yang dikonfirmasi dibacakan saat misa.'}
      listTitle={`Daftar Permohonan (${rows.length})`}
      listActions={
        <select className="field py-1 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Semua status</option>
          {['DIAJUKAN', 'DIKONFIRMASI', 'DITOLAK', 'DILAKSANAKAN'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      }
      filters={error ? <Alert tone="error">{error.message}</Alert> : undefined}
      rows={rows}
      rowKey={(i) => i.intention_id}
      selected={sel}
      onSelect={setSel}
      emptyPanel="Belum ada permohonan intensi."
      columns={[
        { header: 'Kode', cell: (i) => <span className="whitespace-nowrap font-mono text-[12.5px] text-brand-700">{i.intention_code}</span> },
        { header: 'Pemohon', cell: (i) => i.requester_name },
        { header: 'Jenis', cell: (i) => TYPE_LABEL[i.intention_type] ?? i.intention_type },
        { header: 'Jadwal Misa', cell: (i) => <span className="whitespace-nowrap">{i.schedule_start_at ? waktuWib(i.schedule_start_at) : '—'}</span> },
        { header: 'Status', cell: (i) => <Badge status={i.status} /> },
      ]}
      panel={(i) => (
        <>
          <PanelSection>
            <div className="flex items-start justify-between">
              <p className="font-mono text-base text-ink">{i.intention_code}</p>
              <Badge status={i.status} />
            </div>
          </PanelSection>
          <PanelSection>
            <InfoGrid
              items={[
                { label: 'Pemohon', value: i.requester_name },
                { label: 'Telepon', value: i.requester_phone },
                { label: 'Email', value: i.requester_email ?? '—' },
                { label: 'Jenis', value: TYPE_LABEL[i.intention_type] ?? i.intention_type },
                { label: 'Misa', value: i.schedule_title ? `${i.schedule_title}${i.schedule_start_at ? `, ${waktuWib(i.schedule_start_at)}` : ''}` : '—' },
                { label: 'Data Umat', value: i.member_name ?? '—' },
                { label: 'Diajukan', value: tanggalJam(i.created_at) },
              ]}
            />
            <p className="mt-4 rounded-xl bg-white p-3 text-sm text-ink/85">{i.intention_text}</p>
            {i.decision_note && <p className="mt-2 text-xs text-ink/60">Catatan: {i.decision_note}{i.decided_by_name ? ` — ${i.decided_by_name}` : ''}</p>}
          </PanelSection>
          {isPastor && (i.status === 'DIAJUKAN' || i.status === 'DIKONFIRMASI') && (
            <PanelSection>
              <div className="space-y-4">
                {actError && <Alert tone="error">{actError}</Alert>}
                {i.status === 'DIAJUKAN' && (
                  <>
                    <Select label="Kaitkan ke Jadwal Misa" value={scheduleId} onChange={(e) => setScheduleId(e.target.value)}>
                      <option value="">— Tetap seperti pilihan pemohon —</option>
                      {(schedules ?? []).map((s) => (
                        <option key={s.schedule_id} value={s.schedule_id}>
                          {waktuWib(s.start_at)} — {s.title}
                        </option>
                      ))}
                    </Select>
                    <Select label="Tautkan ke Data Umat (opsional)" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                      <option value="">— Tidak ditautkan —</option>
                      {members.rows.map((m) => (
                        <option key={m.member_id} value={m.member_id}>
                          {m.full_name}
                          {m.nim_nip ? ` · ${m.nim_nip}` : ''}
                        </option>
                      ))}
                    </Select>
                  </>
                )}
                <Textarea label="Catatan (wajib bila menolak)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  {i.status === 'DIAJUKAN' && (
                    <Button variant="success" icon="check" loading={busy} onClick={() => act(i, 'DIKONFIRMASI')}>
                      Konfirmasi
                    </Button>
                  )}
                  {i.status === 'DIKONFIRMASI' && (
                    <Button variant="success" icon="check" loading={busy} onClick={() => act(i, 'DILAKSANAKAN')}>
                      Tandai Dilaksanakan
                    </Button>
                  )}
                  <Button variant="danger" icon="x" loading={busy} onClick={() => act(i, 'DITOLAK')}>
                    Tolak
                  </Button>
                </div>
              </div>
            </PanelSection>
          )}
        </>
      )}
    />
  );
}
