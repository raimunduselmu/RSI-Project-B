// FSD-2.26 Serah Terima Jabatan
// Alur: pengurus lama mengisi daftar serah terima per divisi → PHT menyetujui/menolak (workflow SERAH_TERIMA)
// Aturan:
//  - hanya untuk periode AKTIF; divisi harus milik periode itu
//  - satu divisi hanya boleh punya satu serah terima yang MENUNGGU/DISETUJUI per periode (yang DITOLAK boleh diajukan ulang)
//  - PHT tidak boleh menyetujui pengajuannya sendiri (kecuali Admin); semua butir harus sudah dicentang sebelum disetujui
//  - keputusan dicatat ke approval_logs; periode tidak bisa diarsipkan selama masih ada yang MENUNGGU (lihat archivePeriod)
import { randomUUID } from 'node:crypto';
import { AppError } from '../../lib/AppError.js';
import { query, withTransaction } from '../../lib/sql.js';
import type { AuthUser } from '../../types/express.js';
import type { CreateHandoverInput, ListHandoverQuery } from './handover.schema.js';

type Item = { label: string; done: boolean };
type HandoverRow = {
  handover_id: string;
  period_id: number;
  period_name: string;
  division_id: number;
  division_name: string;
  receiver_name: string;
  next_period_name: string | null;
  checklist: string;
  notes: string | null;
  status: string;
  submitted_by: string;
  submitted_by_name: string;
  decided_by_name: string | null;
  decided_at: Date | null;
  decision_note: string | null;
  created_at: Date;
};

const SELECT = `
  SELECT h.handover_id, h.period_id, p.period_name, h.division_id, d.division_name, h.receiver_name, h.next_period_name,
         h.checklist, h.notes, h.status, h.submitted_by, COALESCE(us.full_name, us.username) AS submitted_by_name,
         COALESCE(ud.full_name, ud.username) AS decided_by_name, h.decided_at, h.decision_note, h.created_at
  FROM handovers h
  JOIN periods p ON p.period_id = h.period_id
  JOIN divisions d ON d.division_id = h.division_id
  JOIN users us ON us.user_id = h.submitted_by
  LEFT JOIN users ud ON ud.user_id = h.decided_by`;

const shape = (r: HandoverRow) => {
  const checklist = JSON.parse(r.checklist) as Item[];
  return { ...r, checklist, items_done: checklist.filter((i) => i.done).length, items_total: checklist.length };
};

export async function list(q: ListHandoverQuery) {
  const where: string[] = [];
  const params: Record<string, unknown> = {};
  if (q.period_id) {
    where.push('h.period_id = @p');
    params.p = q.period_id;
  } else {
    where.push(`p.status = N'AKTIF'`);
  }
  if (q.status) {
    where.push('h.status = @s');
    params.s = q.status;
  }
  const rows = await query<HandoverRow>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY h.created_at DESC`, params);
  return rows.map(shape);
}

async function getRow(id: string) {
  const rows = await query<HandoverRow>(`${SELECT} WHERE h.handover_id = @id`, { id });
  if (!rows[0]) throw new AppError('ERR-DATA-01', 'Serah terima tidak ditemukan');
  return rows[0];
}

export async function create(input: CreateHandoverInput, user: AuthUser, ip?: string) {
  const [div] = await query<{ period_id: number; status: string }>(
    `SELECT d.period_id, p.status FROM divisions d JOIN periods p ON p.period_id = d.period_id WHERE d.division_id = @d`,
    { d: input.division_id },
  );
  if (!div) throw new AppError('ERR-DATA-01', 'Divisi tidak ditemukan');
  if (div.status !== 'AKTIF') throw new AppError('ERR-DATA-04', 'Serah terima hanya bisa diajukan pada periode aktif');

  const [dup] = await query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM handovers WHERE division_id = @d AND period_id = @p AND status IN (N'MENUNGGU', N'DISETUJUI')`,
    { d: input.division_id, p: div.period_id },
  );
  if (dup.n > 0) {
    throw new AppError('ERR-VAL-01', 'Divisi ini sudah punya serah terima yang menunggu atau sudah disetujui', { division_id: ['Sudah ada serah terima untuk divisi ini'] });
  }

  // OUTPUT tanpa INTO tidak boleh pada tabel bertrigger audit → id dibuat di sini
  const id = randomUUID();
  await withTransaction(user, ip, (tx) =>
    query(
      `INSERT INTO handovers (handover_id, period_id, division_id, receiver_name, next_period_name, checklist, notes, submitted_by)
       VALUES (@id, @p, @d, @r, @np, @c, @n, @u)`,
      {
        id,
        p: div.period_id,
        d: input.division_id,
        r: input.receiver_name,
        np: input.next_period_name ?? null,
        c: JSON.stringify(input.checklist),
        n: input.notes || null,
        u: user.id,
      },
      tx,
    ),
  );
  return shape(await getRow(id));
}

export async function decide(id: string, approve: boolean, reason: string | null, user: AuthUser, ip?: string) {
  const h = await getRow(id);
  if (h.status !== 'MENUNGGU') throw new AppError('ERR-LOAN-03', 'Serah terima ini sudah diputuskan');
  if (h.submitted_by.toLowerCase() === user.id.toLowerCase() && !user.roles.includes('Admin')) {
    throw new AppError('ERR-AUTH-03', 'Anda tidak dapat memutuskan serah terima yang Anda ajukan sendiri');
  }
  const items = JSON.parse(h.checklist) as Item[];
  const undone = items.filter((i) => !i.done);
  if (approve && undone.length > 0) {
    throw new AppError('ERR-VAL-01', `Masih ada ${undone.length} butir yang belum diserahkan: ${undone.map((i) => i.label).join('; ')}. Tolak dulu agar pengaju melengkapi.`);
  }

  await withTransaction(user, ip, async (tx) => {
    await query(
      `UPDATE handovers SET status = @s, decided_by = @u, decided_at = SYSUTCDATETIME(), decision_note = @note
       WHERE handover_id = @id AND status = N'MENUNGGU'`,
      { s: approve ? 'DISETUJUI' : 'DITOLAK', u: user.id, note: reason, id },
      tx,
    );
    // FSD-2.39: jejak persetujuan (workflow SERAH_TERIMA)
    await query(
      `DECLARE @step INT = (SELECT TOP 1 ws.step_id FROM workflow_steps ws JOIN workflows w ON w.workflow_id = ws.workflow_id
                            WHERE w.module = N'SERAH_TERIMA' AND w.is_active = 1 ORDER BY w.version DESC, ws.step_order);
       IF @step IS NOT NULL
         INSERT INTO approval_logs (step_id, ref_module, ref_id, approver_id, decision, note)
         VALUES (@step, N'SERAH_TERIMA', @ref, @u, @d, @note)`,
      { ref: id, u: user.id, d: approve ? 'SETUJU' : 'TOLAK', note: reason },
      tx,
    );
  });
  return shape(await getRow(id));
}
