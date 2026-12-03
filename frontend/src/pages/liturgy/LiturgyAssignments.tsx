// SCR-26 Penugasan & Rolling Petugas Liturgi (FSD-2.28) — Template A
// Data: GET /liturgy-schedules · GET /liturgy-role-types · GET /liturgy-assignments/summary
//       GET /liturgy-schedules/:id/assignments · POST /liturgy-assignments · POST /liturgy-assignments/rolling
//       PATCH /liturgy-assignments/:id/confirmation
import { useState } from 'react';
import { TablePage } from '@/components/templates';
import { WaLink } from '@/components/shared/Extras';
import { Alert, Badge, Button, Input, Select } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { errText, waktuWib } from '@/lib/liturgy';

// Bentuk data MENGIKUTI respons backend (liturgy-assignments.service.ts)
interface Sched {
  schedule_id: string;
  title: string;
  start_at: string;
  status: string;
}
interface Role {
  role_type_id: number;
  role_name: string;
}
interface Summary {
  period_id: number;
  members: { member_id: string; full_name: string; assignment_count: number }[];
}
interface Assign {
  assignment_id: string;
  role_name: string;
  member_id: string;
  full_name: string;
  phone: string | null;
  confirm_status: 'MENUNGGU' | 'TERIMA' | 'TOLAK';
}

interface RollResult {
  assignments: unknown[];
  skipped: { schedule_id: string; title: string; start_at: string; reason: string }[];
}

const CONFIRM: Record<Assign['confirm_status'], { label: string; tone: 'amber' | 'green' | 'red' }> = {
  MENUNGGU: { label: 'Menunggu', tone: 'amber' },
  TERIMA: { label: 'Bersedia', tone: 'green' },
  TOLAK: { label: 'Menolak', tone: 'red' },
};

export default function LiturgyAssignments() {
  const [scheduleId, setScheduleId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [rolling, setRolling] = useState(false);
  const [rollRole, setRollRole] = useState('');
  const [rollStart, setRollStart] = useState('');
  const [rollEnd, setRollEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const schedules = usePaged<Sched>(`/liturgy-schedules${qs({ per_page: 100 })}`);
  const roles = usePaged<Role>(`/liturgy-role-types${qs({ per_page: 100 })}`);
  const summary = useFetch<Summary>('/liturgy-assignments/summary');

  const usable = schedules.rows.filter((s) => s.status !== 'BATAL');
  const sid = scheduleId || usable[0]?.schedule_id || '';
  const rid = roleId || String(roles.rows[0]?.role_type_id ?? '');
  const members = summary.data?.members ?? [];
  const mid = memberId || members[0]?.member_id || '';
  const rrid = rollRole || String(roles.rows[0]?.role_type_id ?? '');
  const current = usable.find((s) => s.schedule_id === sid);
  const count = (id: string) => members.find((m) => m.member_id === id)?.assignment_count ?? 0;

  const list = usePaged<Assign>(sid ? `/liturgy-schedules/${sid}/assignments${qs({ per_page: 100 })}` : null);

  const run = async (fn: () => Promise<unknown>, msg: (r: unknown) => string) => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const r = await fn();
      setSuccess(msg(r));
      list.reload();
      summary.reload();
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <TablePage<Assign>
      code="SCR-26"
      eyebrow="Liturgi"
      title="Penugasan & Rolling Petugas Liturgi"
      actions={
        <Button variant="secondary" icon="history" onClick={() => setRolling((v) => !v)}>
          {rolling ? 'Tutup Rolling' : 'Buat Rolling'}
        </Button>
      }
      topSlot={
        <div className="space-y-3">
          {error && <Alert tone="error">{errText(error)}</Alert>}
          {success && <Alert tone="success">{success}</Alert>}
          {summary.error && <Alert tone="error">Daftar petugas tidak dapat dimuat: {summary.error.message}</Alert>}
          <form
            className="glass grid items-end gap-3 p-5 md:grid-cols-[1.4fr_1fr_1.2fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api.post('/liturgy-assignments', { schedule_id: sid, role_type_id: Number(rid), member_id: mid }), () => 'Petugas ditugaskan.');
            }}
          >
            <Select no={1} label="Jadwal Ibadah" required value={sid} onChange={(e) => setScheduleId(e.target.value)} options={usable.map((s) => ({ value: s.schedule_id, label: `${waktuWib(s.start_at)} — ${s.title}` }))} />
            <Select no={2} label="Jenis Petugas" required value={rid} onChange={(e) => setRoleId(e.target.value)} options={roles.rows.map((r) => ({ value: String(r.role_type_id), label: r.role_name }))} />
            <Select no={3} label="Petugas (umat aktif)" required value={mid} onChange={(e) => setMemberId(e.target.value)} options={members.map((m) => ({ value: m.member_id, label: `${m.full_name} (${m.assignment_count} tugas)` }))} />
            <Button type="submit" loading={busy} disabled={!sid || !rid || !mid}>
              Tugaskan
            </Button>
          </form>
          {rolling && (
            <form
              className="glass grid items-end gap-3 p-5 md:grid-cols-[1fr_1fr_1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                run(
                  () => api.post<RollResult>('/liturgy-assignments/rolling', { role_type_id: Number(rrid), roll_start: rollStart, roll_end: rollEnd }),
                  (r) => {
                    const res = r as RollResult;
                    const skip = res.skipped ?? [];
                    const base = `Rolling selesai: ${res.assignments?.length ?? 0} penugasan dibuat`;
                    return skip.length === 0 ? `${base}.` : `${base}, ${skip.length} jadwal dilewati — ${skip.map((s) => `${s.title} ${waktuWib(s.start_at)} (${s.reason})`).join('; ')}.`;
                  },
                );
              }}
            >
              <Select no={1} label="Jenis Petugas" required value={rrid} onChange={(e) => setRollRole(e.target.value)} options={roles.rows.map((r) => ({ value: String(r.role_type_id), label: r.role_name }))} />
              <Input no={2} label="Dari tanggal" type="date" required value={rollStart} onChange={(e) => setRollStart(e.target.value)} />
              <Input no={3} label="Sampai tanggal" type="date" required value={rollEnd} onChange={(e) => setRollEnd(e.target.value)} />
              <Button type="submit" loading={busy} disabled={!rrid}>
                Jalankan Rolling
              </Button>
            </form>
          )}
        </div>
      }
      cardTitle={current ? `Petugas ${current.title}` : 'Petugas'}
      rows={list.rows}
      rowKey={(d) => d.assignment_id}
      empty={sid ? 'Belum ada petugas untuk jadwal ini.' : 'Belum ada jadwal ibadah. Buat dulu di menu Jadwal Ibadah.'}
      columns={[
        { header: 'Jenis Petugas', cell: (d) => d.role_name },
        { header: 'Petugas', cell: (d) => <span className="font-medium text-ink">{d.full_name}</span> },
        { header: 'Jumlah Tugas (Periode)', cell: (d) => count(d.member_id), align: 'center' },
        { header: 'Status', cell: (d) => <Badge status={d.confirm_status} label={CONFIRM[d.confirm_status].label} tone={CONFIRM[d.confirm_status].tone} /> },
        {
          header: 'Konfirmasi',
          cell: (d) =>
            d.confirm_status === 'MENUNGGU' ? (
              <div className="flex gap-1.5">
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => api.patch(`/liturgy-assignments/${d.assignment_id}/confirmation`, { confirm_status: 'BERSEDIA' }), () => 'Konfirmasi dicatat: bersedia.')}>
                  Bersedia
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => api.patch(`/liturgy-assignments/${d.assignment_id}/confirmation`, { confirm_status: 'MENOLAK' }), () => 'Konfirmasi dicatat: menolak.')}>
                  Menolak
                </Button>
              </div>
            ) : (
              <span className="text-ink/40">—</span>
            ),
        },
        { header: 'Hubungi', cell: (d) => (d.phone ? <WaLink phone={d.phone} text={`Halo ${d.full_name}, Anda dijadwalkan sebagai ${d.role_name}${current ? ` pada ${current.title}` : ''}.`} /> : <span className="text-ink/40">—</span>) },
      ]}
    >
      <Alert tone="info">Konfirmasi dicatat oleh Divisi Liturgi setelah petugas dihubungi melalui tautan wa.me. Konfirmasi hanya dapat dicatat sekali.</Alert>
    </TablePage>
  );
}
