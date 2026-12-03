// FSD-2.39 Workflow Persetujuan — hanya baca.
// Definisi workflow dibuat oleh seeder (db/seed/workflows.ts) dan TIDAK diubah dari aplikasi.
// Keputusan setuju/tolak dicatat ke approval_logs oleh stored procedure modul masing-masing
// (sp_approve_loan untuk peminjaman, sp_verify_kas_payment untuk iuran kas).
import { AppError } from '../../lib/AppError.js';
import { query } from '../../lib/sql.js';
import type { ListApprovalQuery } from './workflows.schema.js';

type WorkflowRow = { workflow_id: number; workflow_name: string; module: string; version: number; is_active: boolean };
type StepRow = { step_id: number; workflow_id: number; step_order: number; approver_role: string; is_required: boolean; condition: string | null };

async function stepsFor(ids: number[]) {
  if (ids.length === 0) return [];
  return query<StepRow>(
    `SELECT step_id, workflow_id, step_order, approver_role, is_required, condition
     FROM workflow_steps WHERE workflow_id IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))
     ORDER BY workflow_id, step_order`,
    { ids: JSON.stringify(ids) },
  );
}

/** GET /workflows — semua workflow beserta langkahnya */
export async function list() {
  const rows = await query<WorkflowRow>(
    `SELECT workflow_id, workflow_name, module, version, is_active FROM workflows ORDER BY workflow_id`,
  );
  const steps = await stepsFor(rows.map((r) => r.workflow_id));
  return rows.map((r) => ({ ...r, steps: steps.filter((s) => s.workflow_id === r.workflow_id) }));
}

/** GET /workflows/:id — satu workflow beserta langkahnya */
export async function get(id: number) {
  const [row] = await query<WorkflowRow>(
    `SELECT workflow_id, workflow_name, module, version, is_active FROM workflows WHERE workflow_id = @id`,
    { id },
  );
  if (!row) throw new AppError('ERR-DATA-01', 'Workflow tidak ditemukan');
  return { ...row, steps: await stepsFor([id]) };
}

/** GET /workflows/approval-logs — jejak keputusan persetujuan, terbaru dulu */
export async function approvalLogs(q: ListApprovalQuery, page: number, perPage: number) {
  const where = ['1=1'];
  const params: Record<string, unknown> = { off: (page - 1) * perPage, lim: perPage };
  if (q.q) {
    where.push('al.ref_id LIKE @q');
    params.q = `%${q.q}%`;
  }
  if (q.module) {
    where.push('al.ref_module = @m');
    params.m = q.module;
  }
  const w = where.join(' AND ');
  const [{ total }] = await query<{ total: number }>(`SELECT COUNT(*) AS total FROM approval_logs al WHERE ${w}`, params);
  const rows = await query(
    `SELECT al.approval_id, al.ref_module, al.ref_id, al.decision, al.note, al.decided_at,
            u.username AS approver_username, u.full_name AS approver_name,
            ws.step_order, ws.approver_role, wf.workflow_name
     FROM approval_logs al
     JOIN users u ON u.user_id = al.approver_id
     JOIN workflow_steps ws ON ws.step_id = al.step_id
     JOIN workflows wf ON wf.workflow_id = ws.workflow_id
     WHERE ${w}
     ORDER BY al.decided_at DESC
     OFFSET @off ROWS FETCH NEXT @lim ROWS ONLY`,
    params,
  );
  return { rows, total };
}
