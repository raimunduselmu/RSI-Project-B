// SCR-37 Workflow Persetujuan (FSD-2.39) — Template A (hanya lihat)
// Data: GET /workflows (definisi + langkah) · GET /workflows/approval-logs?q&module&page (jejak keputusan)
// Definisi workflow dibuat seeder (backend/src/db/seed/workflows.ts) dan tidak dapat diubah dari antarmuka.
import { useState } from 'react';
import { TablePage } from '@/components/templates';
import { Alert, Badge, Button, Card, Select, Table } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { usePaged, qs } from '@/hooks/usePaged';
import { tanggalJam } from '@/lib/format';

interface Step {
  step_id: number;
  step_order: number;
  approver_role: string;
  is_required: boolean;
  condition: string | null;
}
interface Workflow {
  workflow_id: number;
  workflow_name: string;
  module: string;
  version: number;
  is_active: boolean;
  steps: Step[];
}
interface Trail {
  approval_id: string;
  ref_module: string;
  ref_id: string;
  decision: 'SETUJU' | 'TOLAK';
  note: string | null;
  decided_at: string;
  approver_username: string;
  approver_name: string;
  workflow_name: string;
}

// Penjelasan singkat tiap modul (kapan workflow ini berjalan)
const MODULE_INFO: Record<string, { label: string; cond: string }> = {
  PEMINJAMAN: { label: 'Sarana Prasarana', cond: 'Setiap pengajuan peminjaman ruangan/aset dari tamu' },
  OVER_BUDGET: { label: 'Keuangan', cond: 'Pengeluaran yang melebihi sisa pos anggaran' },
  IURAN_KAS: { label: 'Keuangan', cond: 'Setiap pembayaran iuran kas; milik Bendahara diverifikasi PHT' },
  SERAH_TERIMA: { label: 'Kepengurusan', cond: 'Serah terima jabatan & LPJ kegiatan' },
};
const MODULES = [{ value: '', label: 'Semua modul' }, ...Object.keys(MODULE_INFO).map((m) => ({ value: m, label: m.replace('_', ' ') })), { value: 'LPJ', label: 'LPJ' }];

export default function WorkflowPage() {
  const { data: workflows, error } = useFetch<Workflow[]>('/workflows');
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [mod, setMod] = useState('');
  const [page, setPage] = useState(1);
  const trail = usePaged<Trail>(`/workflows/approval-logs${qs({ q: applied, module: mod, page, per_page: 15 })}`);

  // Satu baris per langkah (saat ini semua workflow 1 langkah)
  const rows = (workflows ?? []).flatMap((w) => w.steps.map((s) => ({ ...s, wf: w })));

  return (
    <TablePage
      code="SCR-37"
      eyebrow="Administrasi"
      title="Workflow Persetujuan"
      subtitle="Hanya lihat — definisi workflow diatur melalui seeder."
      actions={<Badge status="READ_ONLY" label="Read-only" tone="slate" />}
      topSlot={error && <Alert tone="error">{error.message}</Alert>}
      cardTitle="Daftar Workflow"
      rows={rows}
      rowKey={(r) => r.step_id}
      columns={[
        { header: 'Nama Workflow', cell: (r) => <span className="font-medium text-ink">{r.wf.workflow_name}</span> },
        { header: 'Modul', cell: (r) => MODULE_INFO[r.wf.module]?.label ?? r.wf.module },
        { header: 'Langkah', cell: (r) => r.step_order, align: 'center' },
        { header: 'Role Penyetuju', cell: (r) => <Badge status={r.approver_role} tone="blue" label={r.approver_role} /> },
        { header: 'Kondisi', cell: (r) => r.condition ?? MODULE_INFO[r.wf.module]?.cond ?? '—' },
        { header: 'Status', cell: (r) => <Badge status={r.wf.is_active ? 'AKTIF' : 'NONAKTIF'} /> },
      ]}
    >
      <Card
        title={`Jejak Persetujuan${trail.meta ? ` (${trail.meta.total})` : ''}`}
        no={6}
        actions={
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(q.trim()); }}>
            <Select className="!w-40 !py-1.5" value={mod} onChange={(e) => { setMod(e.target.value); setPage(1); }} options={MODULES} />
            <input className="field !w-52 !py-1.5" placeholder="Cari kode pengajuan…" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
        }
      >
        {trail.error && <Alert tone="error">{trail.error.message}</Alert>}
        <Table
          rows={trail.rows}
          rowKey={(t) => t.approval_id}
          empty="Belum ada keputusan persetujuan."
          columns={[
            { header: 'Kode', cell: (t) => <span className="whitespace-nowrap font-mono text-[12.5px] text-brand-700">{t.ref_module === 'OVER_BUDGET' ? `KAS-${t.ref_id.slice(0, 8)}` : t.ref_id}</span> },
            { header: 'Workflow', cell: (t) => t.workflow_name },
            { header: 'Oleh', cell: (t) => t.approver_username },
            { header: 'Waktu', cell: (t) => <span className="whitespace-nowrap font-mono text-[12.5px]">{tanggalJam(t.decided_at)}</span> },
            { header: 'Keputusan', cell: (t) => <Badge status={t.decision === 'SETUJU' ? 'DISETUJUI' : 'DITOLAK'} /> },
            { header: 'Catatan', cell: (t) => t.note ?? '—' },
          ]}
        />
        {trail.meta && trail.meta.last_page > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2 text-sm text-ink/70">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelumnya</Button>
            <span>{trail.meta.current_page} / {trail.meta.last_page}</span>
            <Button size="sm" variant="ghost" disabled={page >= trail.meta.last_page} onClick={() => setPage((p) => p + 1)}>Berikutnya</Button>
          </div>
        )}
      </Card>
    </TablePage>
  );
}
