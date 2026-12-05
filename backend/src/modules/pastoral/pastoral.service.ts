// FSD-2.36 Permohonan Misa/Intensi · FSD-2.37 Pendampingan, Konseling & Kunjungan
// - Umat mengajukan lewat formulir publik → mendapat kode lacak (INT-/PST-DDMMYY-NNN) untuk Cek Status
// - Intensi: Pastor mengonfirmasi/menolak & menautkan ke jadwal misa TERBIT; Liturgi ikut melihat (untuk dibacakan)
// - Pendampingan: HANYA Pastor yang melihat. Ringkasan bersifat rahasia dan tidak dicatat ke audit log (lihat trigger)
import { TRACKING_PREFIX } from '../../config/constants.js';
import { AppError } from '../../lib/AppError.js';
import { query, withTransaction } from '../../lib/sql.js';
import type { AuthUser } from '../../types/express.js';
import type { CreateCareInput, CreateIntentionInput, RequestCareInput, UpdateCareInput, UpdateIntentionInput } from './pastoral.schema.js';

type Tx = Parameters<Parameters<typeof withTransaction>[2]>[0];

/** Kode lacak berurutan per hari (WIB); dikunci dengan sp_getapplock agar tidak bentrok */
async function nextCode(tx: Tx, kind: 'MASS_INTENTION' | 'PASTORAL', table: string, column: string) {
  const d = new Date(Date.now() + 7 * 3600_000);
  const ddmmyy = `${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCFullYear()).slice(-2)}`;
  const prefix = `${TRACKING_PREFIX[kind]}-${ddmmyy}-`;
  const [r] = await query<{ code: string }>(
    `EXEC sp_getapplock @Resource = @res, @LockMode = N'Exclusive', @LockOwner = N'Transaction';
     SELECT @prefix + RIGHT(N'00' + CAST(1 + (SELECT COUNT(*) FROM ${table} WHERE ${column} LIKE @prefix + N'%') AS NVARCHAR(4)), 3) AS code;`,
    { res: `${table}_code`, prefix },
    tx,
  );
  return r.code;
}

/* ================= Intensi Misa (FSD-2.36) ================= */

/** Jadwal misa TERBIT yang akan datang (untuk formulir publik) */
export async function upcomingSchedules() {
  return query(
    `SELECT TOP 30 schedule_id, title, worship_type, start_at
     FROM liturgy_schedules WHERE status = N'TERBIT' AND start_at > SYSUTCDATETIME() ORDER BY start_at`,
  );
}

async function assertSchedule(id: string, tx?: Tx) {
  const [s] = await query<{ status: string; start_at: Date }>(`SELECT status, start_at FROM liturgy_schedules WHERE schedule_id = @id`, { id }, tx);
  if (!s || s.status !== 'TERBIT') {
    throw new AppError('ERR-VAL-01', 'Jadwal misa tidak tersedia', { schedule_id: ['Pilih jadwal misa yang sudah terbit'] });
  }
  return s;
}

export async function createIntention(input: CreateIntentionInput, ip?: string) {
  const s = await assertSchedule(input.schedule_id);
  if (new Date(s.start_at).getTime() <= Date.now()) {
    throw new AppError('ERR-VAL-01', 'Jadwal misa sudah lewat', { schedule_id: ['Pilih jadwal yang akan datang'] });
  }
  return withTransaction(undefined, ip, async (tx) => {
    const code = await nextCode(tx, 'MASS_INTENTION', 'mass_intentions', 'intention_code');
    await query(
      `INSERT INTO mass_intentions (intention_code, requester_name, requester_phone, requester_email, intention_type, intention_text, schedule_id)
       VALUES (@code, @n, @p, @e, @t, @x, @s)`,
      { code, n: input.requester_name, p: input.requester_phone, e: input.requester_email ?? null, t: input.intention_type, x: input.intention_text, s: input.schedule_id },
      tx,
    );
    return { intention_code: code, status: 'DIAJUKAN' };
  });
}

const INTENTION_SELECT = `
  SELECT mi.intention_id, mi.intention_code, mi.requester_name, mi.requester_phone, mi.requester_email, mi.intention_type,
         mi.intention_text, mi.schedule_id, ls.title AS schedule_title, ls.start_at AS schedule_start_at,
         mi.member_id, m.full_name AS member_name, mi.status, mi.decision_note,
         COALESCE(u.full_name, u.username) AS decided_by_name, mi.decided_at, mi.created_at
  FROM mass_intentions mi
  LEFT JOIN liturgy_schedules ls ON ls.schedule_id = mi.schedule_id
  LEFT JOIN members m ON m.member_id = mi.member_id
  LEFT JOIN users u ON u.user_id = mi.decided_by`;

export async function listIntentions(status?: string) {
  return query(`${INTENTION_SELECT} ${status ? 'WHERE mi.status = @s' : ''} ORDER BY mi.created_at DESC`, status ? { s: status } : {});
}

/** Alur status: DIAJUKAN → DIKONFIRMASI/DITOLAK; DIKONFIRMASI → DILAKSANAKAN */
export async function updateIntention(id: string, input: UpdateIntentionInput, user: AuthUser, ip?: string) {
  const [cur] = await query<{ status: string; schedule_id: string | null }>(`SELECT status, schedule_id FROM mass_intentions WHERE intention_id = @id`, { id });
  if (!cur) throw new AppError('ERR-DATA-01', 'Permohonan intensi tidak ditemukan');
  const allowed: Record<string, string[]> = { DIAJUKAN: ['DIKONFIRMASI', 'DITOLAK'], DIKONFIRMASI: ['DILAKSANAKAN', 'DITOLAK'] };
  if (!(allowed[cur.status] ?? []).includes(input.status)) {
    throw new AppError('ERR-LOAN-03', `Status ${cur.status} tidak bisa diubah menjadi ${input.status}`);
  }
  if (input.schedule_id) await assertSchedule(input.schedule_id);
  if (input.member_id) {
    const [m] = await query(`SELECT 1 AS x FROM members WHERE member_id = @m AND is_deleted = 0`, { m: input.member_id });
    if (!m) throw new AppError('ERR-DATA-01', 'Data umat tidak ditemukan');
  }
  await withTransaction(user, ip, (tx) =>
    query(
      `UPDATE mass_intentions
       SET status = @st, schedule_id = COALESCE(@s, schedule_id),
           member_id = CASE WHEN @setMember = 1 THEN @m ELSE member_id END,
           decision_note = COALESCE(@note, decision_note), decided_by = @u, decided_at = SYSUTCDATETIME()
       WHERE intention_id = @id`,
      {
        st: input.status,
        s: input.schedule_id ?? null,
        setMember: input.member_id !== undefined ? 1 : 0,
        m: input.member_id ?? null,
        note: input.decision_note ?? null,
        u: user.id,
        id,
      },
      tx,
    ),
  );
  const [row] = await query(`${INTENTION_SELECT} WHERE mi.intention_id = @id`, { id });
  return row;
}

/* ================= Pendampingan Pastoral (FSD-2.37) ================= */

export async function requestCare(input: RequestCareInput, ip?: string) {
  return withTransaction(undefined, ip, async (tx) => {
    const code = await nextCode(tx, 'PASTORAL', 'pastoral_cares', 'care_code');
    await query(
      `INSERT INTO pastoral_cares (care_code, requester_name, requester_phone, requester_email, care_type, need)
       VALUES (@code, @n, @p, @e, @t, @x)`,
      { code, n: input.requester_name, p: input.requester_phone, e: input.requester_email ?? null, t: input.care_type, x: input.need },
      tx,
    );
    return { care_code: code, status: 'BARU' };
  });
}

export async function createCare(input: CreateCareInput, user: AuthUser, ip?: string) {
  const code = await withTransaction(user, ip, async (tx) => {
    const c = await nextCode(tx, 'PASTORAL', 'pastoral_cares', 'care_code');
    await query(
      `INSERT INTO pastoral_cares (care_code, requester_name, requester_phone, requester_email, care_type, need, scheduled_at, summary, status, handled_by, updated_at)
       VALUES (@code, @n, @p, @e, @t, @x, @at, @sum, @st, @u, SYSUTCDATETIME())`,
      {
        code: c,
        n: input.requester_name,
        p: input.requester_phone,
        e: input.requester_email ?? null,
        t: input.care_type,
        x: input.need,
        at: input.scheduled_at ?? null,
        sum: input.summary ?? null,
        st: input.scheduled_at ? 'PROSES' : 'BARU',
        u: user.id,
      },
      tx,
    );
    return c;
  });
  const [row] = await query(`${CARE_SELECT} WHERE pc.care_code = @c`, { c: code });
  return row;
}

const CARE_SELECT = `
  SELECT pc.care_id, pc.care_code, pc.requester_name, pc.requester_phone, pc.requester_email, pc.care_type, pc.need,
         pc.scheduled_at, pc.summary, pc.is_confidential, pc.status, COALESCE(u.full_name, u.username) AS handled_by_name,
         pc.created_at, pc.updated_at
  FROM pastoral_cares pc LEFT JOIN users u ON u.user_id = pc.handled_by`;

export async function listCares(status?: string) {
  return query(`${CARE_SELECT} ${status ? 'WHERE pc.status = @s' : ''} ORDER BY pc.created_at DESC`, status ? { s: status } : {});
}

export async function updateCare(id: string, input: UpdateCareInput, user: AuthUser, ip?: string) {
  const [cur] = await query<{ status: string }>(`SELECT status FROM pastoral_cares WHERE care_id = @id`, { id });
  if (!cur) throw new AppError('ERR-DATA-01', 'Permintaan pendampingan tidak ditemukan');
  if (input.status === 'SELESAI' && !(input.summary ?? '').trim()) {
    const [s] = await query<{ summary: string | null }>(`SELECT summary FROM pastoral_cares WHERE care_id = @id`, { id });
    if (!s.summary) throw new AppError('ERR-VAL-01', 'Isi ringkasan sebelum menandai selesai', { summary: ['Wajib diisi saat selesai'] });
  }
  await withTransaction(user, ip, (tx) =>
    query(
      `UPDATE pastoral_cares
       SET care_type = COALESCE(@t, care_type),
           scheduled_at = CASE WHEN @setAt = 1 THEN @at ELSE scheduled_at END,
           summary = COALESCE(@sum, summary),
           is_confidential = COALESCE(@conf, is_confidential),
           status = COALESCE(@st, status),
           handled_by = @u, updated_at = SYSUTCDATETIME()
       WHERE care_id = @id`,
      {
        t: input.care_type ?? null,
        setAt: input.scheduled_at !== undefined ? 1 : 0,
        at: input.scheduled_at ?? null,
        sum: input.summary ?? null,
        conf: input.is_confidential === undefined ? null : input.is_confidential,
        st: input.status ?? null,
        u: user.id,
        id,
      },
      tx,
    ),
  );
  const [row] = await query(`${CARE_SELECT} WHERE pc.care_id = @id`, { id });
  return row;
}
