// FSD-2.29 Kegiatan & panitia · FSD-2.20 Proker utama · FSD-2.30 Pendaftaran & presensi · FSD-2.31 LPJ
// Alur: PHT membuat kegiatan (DRAFT) + panitia → TERBIT (bila is_public, muncul di halaman publik & bisa didaftari)
//       → peserta daftar (kode REG) → panitia mengisi presensi → SELESAI → LPJ diajukan → PHT lain menyetujui/minta revisi
import { randomUUID } from 'node:crypto';
import { TRACKING_PREFIX } from '../../config/constants.js';
import { AppError } from '../../lib/AppError.js';
import { writeAudit, ymd } from '../../lib/assetRef.js';
import { buildTablePdf } from '../../lib/pdf.js';
import { isUniqueViolation, query, withTransaction } from '../../lib/sql.js';
import { todayWib } from '../../lib/time.js';
import { buildXlsx } from '../../lib/xlsx.js';
import type { AuthUser } from '../../types/express.js';
import type { CreateEventInput, ListEventQuery, ListRegistrationQuery, RegisterInput, ReportInput, UpdateEventInput } from './events.schema.js';

type Tx = Parameters<Parameters<typeof withTransaction>[2]>[0];
type Row = Record<string, unknown>;

const EVENT_SELECT = `
  SELECT e.event_id, e.period_id, p.period_name, e.event_name, e.event_type, e.description, e.location, e.start_at, e.end_at,
         e.pic_name, e.pic_phone, e.budget, e.quota, e.registration_deadline, e.is_public, e.program_order, e.status,
         e.created_at, e.updated_at,
         (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.event_id AND r.status = N'TERDAFTAR') AS registered,
         (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.event_id AND r.status = N'TERDAFTAR' AND r.attended = 1) AS attended,
         (SELECT COUNT(*) FROM event_committee_members c WHERE c.event_id = e.event_id) AS committee_count,
         (SELECT TOP 1 rp.status FROM event_reports rp WHERE rp.event_id = e.event_id) AS report_status
  FROM events e JOIN periods p ON p.period_id = e.period_id`;

const shape = (r: Row) => ({ ...r, registration_deadline: ymd(r.registration_deadline), is_public: !!r.is_public });

async function activePeriodId(tx?: Tx) {
  const [p] = await query<{ period_id: number }>(`SELECT TOP 1 period_id FROM periods WHERE status = N'AKTIF' ORDER BY start_date DESC`, {}, tx);
  if (!p) throw new AppError('ERR-DATA-01', 'Belum ada periode aktif');
  return p.period_id;
}

async function getEventRow(id: string, tx?: Tx) {
  const [e] = await query<Row & { status: string; start_at: Date; end_at: Date; is_public: boolean; quota: number | null; registration_deadline: unknown; event_name: string; budget: number | null; period_id: number }>(
    `${EVENT_SELECT} WHERE e.event_id = @id`,
    { id },
    tx,
  );
  if (!e) throw new AppError('ERR-DATA-01', 'Kegiatan tidak ditemukan');
  return e;
}

/* ---------------- Kegiatan (FSD-2.29, 2.20) ---------------- */
export async function list(q: ListEventQuery) {
  const where: string[] = [];
  const params: Row = {};
  if (q.period_id) {
    where.push('e.period_id = @p');
    params.p = q.period_id;
  } else {
    where.push(`p.status = N'AKTIF'`);
  }
  if (q.status) {
    where.push('e.status = @s');
    params.s = q.status;
  }
  if (q.main_only === 'true') where.push('e.program_order IS NOT NULL');
  const rows = await query(`${EVENT_SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(e.program_order, 9), e.start_at DESC`, params);
  return rows.map(shape);
}

export async function get(id: string) {
  const e = await getEventRow(id);
  const committee = await query(
    `SELECT committee_member_id, member_name, committee_role, section, phone FROM event_committee_members WHERE event_id = @id ORDER BY
       CASE committee_role WHEN N'Ketua' THEN 1 WHEN N'Wakil Ketua' THEN 2 WHEN N'Sekretaris' THEN 3 WHEN N'Bendahara' THEN 4 ELSE 5 END, member_name`,
    { id },
  );
  return { ...shape(e), committee };
}

const CORE_COMMITTEE_ROLES = ['Ketua', 'Wakil Ketua', 'Sekretaris', 'Bendahara'];

/** Tiap jabatan inti hanya satu orang; tiap seksi hanya satu Koordinator Seksi */
function assertCommitteeUnique(members: CreateEventInput['committee']) {
  const seen = new Set<string>();
  for (const m of members) {
    let key: string | null = null;
    if (CORE_COMMITTEE_ROLES.includes(m.committee_role)) key = `core:${m.committee_role}`;
    else if (m.committee_role === 'Koordinator Seksi') key = `coord:${(m.section ?? '').toLowerCase()}`;
    if (!key) continue;
    if (seen.has(key)) {
      const msg = key.startsWith('core:')
        ? `Jabatan ${m.committee_role} hanya boleh satu orang`
        : `Seksi ${m.section ?? '(tanpa nama)'} hanya boleh memiliki satu Koordinator`;
      throw new AppError('ERR-VAL-01', msg, { committee: [msg] });
    }
    seen.add(key);
  }
}

async function replaceCommittee(eventId: string, members: CreateEventInput['committee'], tx: Tx) {
  assertCommitteeUnique(members);
  await query(`DELETE FROM event_committee_members WHERE event_id = @id`, { id: eventId }, tx);
  for (const m of members) {
    await query(
      `INSERT INTO event_committee_members (event_id, member_name, committee_role, section, phone) VALUES (@e, @n, @r, @s, @p)`,
      { e: eventId, n: m.member_name, r: m.committee_role, s: m.section ?? null, p: m.phone ?? null },
      tx,
    );
  }
}

const programTaken = () =>
  new AppError('ERR-DATA-02', 'Urutan proker utama sudah dipakai kegiatan lain di periode ini', { program_order: ['Pilih urutan lain (maks. 3 proker utama per periode)'] });

export async function create(input: CreateEventInput, user: AuthUser, ip?: string) {
  const id = randomUUID(); // OUTPUT tanpa INTO tidak boleh pada tabel bertrigger audit
  try {
    await withTransaction(user, ip, async (tx) => {
      const periodId = await activePeriodId(tx);
      await query(
        `INSERT INTO events (event_id, period_id, event_name, event_type, description, location, start_at, end_at, pic_name, pic_phone,
                             budget, quota, registration_deadline, is_public, program_order, created_by)
         VALUES (@id, @p, @n, @t, @d, @l, @s, @e, @pic, @pp, @b, @q, @dl, @pub, @po, @u)`,
        {
          id, p: periodId, n: input.event_name, t: input.event_type, d: input.description ?? null, l: input.location ?? null,
          s: input.start_at, e: input.end_at, pic: input.pic_name, pp: input.pic_phone ?? null, b: input.budget ?? null,
          q: input.quota ?? null, dl: input.registration_deadline ?? null, pub: input.is_public ? 1 : 0, po: input.program_order ?? null, u: user.id,
        },
        tx,
      );
      await replaceCommittee(id, input.committee, tx);
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw programTaken();
    throw e;
  }
  return get(id);
}

/** Status: DRAFT → TERBIT/DIBATALKAN, TERBIT → SELESAI/DIBATALKAN. SELESAI/DIBATALKAN tidak bisa diubah lagi. */
export async function update(id: string, input: UpdateEventInput, user: AuthUser, ip?: string) {
  const cur = await getEventRow(id);
  if (cur.status === 'SELESAI' || cur.status === 'DIBATALKAN') throw new AppError('ERR-DATA-04', `Kegiatan sudah ${cur.status} dan tidak bisa diubah`);
  if (input.status && input.status !== cur.status) {
    const allowed: Record<string, string[]> = { DRAFT: ['TERBIT', 'DIBATALKAN'], TERBIT: ['SELESAI', 'DIBATALKAN'] };
    if (!(allowed[cur.status] ?? []).includes(input.status)) throw new AppError('ERR-VAL-01', `Status ${cur.status} tidak bisa diubah menjadi ${input.status}`);
  }
  const start = input.start_at ?? new Date(cur.start_at);
  const end = input.end_at ?? new Date(cur.end_at);
  if (end <= start) throw new AppError('ERR-VAL-01', 'Waktu selesai harus setelah waktu mulai', { end_at: ['Harus setelah waktu mulai'] });

  const has = (k: keyof UpdateEventInput) => input[k] !== undefined;
  try {
    await withTransaction(user, ip, async (tx) => {
      await query(
        `UPDATE events SET
           event_name = COALESCE(@n, event_name), event_type = COALESCE(@t, event_type),
           description = CASE WHEN @hd = 1 THEN @d ELSE description END, location = CASE WHEN @hl = 1 THEN @l ELSE location END,
           start_at = @s, end_at = @e, pic_name = COALESCE(@pic, pic_name), pic_phone = CASE WHEN @hpp = 1 THEN @pp ELSE pic_phone END,
           budget = CASE WHEN @hb = 1 THEN @b ELSE budget END, quota = CASE WHEN @hq = 1 THEN @q ELSE quota END,
           registration_deadline = CASE WHEN @hdl = 1 THEN @dl ELSE registration_deadline END,
           is_public = COALESCE(@pub, is_public), program_order = CASE WHEN @hpo = 1 THEN @po ELSE program_order END,
           status = COALESCE(@st, status), updated_at = SYSUTCDATETIME()
         WHERE event_id = @id`,
        {
          id, n: input.event_name ?? null, t: input.event_type ?? null, s: start, e: end, pic: input.pic_name ?? null,
          hd: has('description') ? 1 : 0, d: input.description ?? null, hl: has('location') ? 1 : 0, l: input.location ?? null,
          hpp: has('pic_phone') ? 1 : 0, pp: input.pic_phone ?? null, hb: has('budget') ? 1 : 0, b: input.budget ?? null,
          hq: has('quota') ? 1 : 0, q: input.quota ?? null, hdl: has('registration_deadline') ? 1 : 0, dl: input.registration_deadline ?? null,
          pub: input.is_public === undefined ? null : input.is_public ? 1 : 0, hpo: has('program_order') ? 1 : 0, po: input.program_order ?? null,
          st: input.status ?? null,
        },
        tx,
      );
      if (input.committee) await replaceCommittee(id, input.committee, tx);
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw programTaken();
    throw e;
  }
  return get(id);
}

/* ---------------- Publik (FSD-2.30) ---------------- */
const PUBLIC_WHERE = `e.status = N'TERBIT' AND e.is_public = 1 AND e.end_at > SYSUTCDATETIME()`;

export async function publicList() {
  const rows = await query(`${EVENT_SELECT} WHERE ${PUBLIC_WHERE} ORDER BY e.start_at`);
  return rows.map((r) => publicShape(shape(r)));
}

export async function publicGet(id: string) {
  const [r] = await query(`${EVENT_SELECT} WHERE ${PUBLIC_WHERE} AND e.event_id = @id`, { id });
  if (!r) throw new AppError('ERR-DATA-01', 'Kegiatan tidak ditemukan atau pendaftaran sudah ditutup');
  return publicShape(shape(r));
}

/** Data publik: tanpa anggaran, kontak PJ, dan data internal */
function publicShape(r: Row) {
  const quota = r.quota == null ? null : Number(r.quota);
  const deadline = r.registration_deadline as string | null;
  const remaining = quota == null ? null : Math.max(0, quota - Number(r.registered ?? 0));
  const open = (!deadline || todayWib() <= deadline) && new Date(String(r.start_at)).getTime() > Date.now() && remaining !== 0;
  return {
    event_id: r.event_id, event_name: r.event_name, event_type: r.event_type, description: r.description, location: r.location,
    start_at: r.start_at, end_at: r.end_at, pic_name: r.pic_name, quota, registered: Number(r.registered ?? 0), remaining,
    registration_deadline: deadline, registration_open: open,
  };
}

async function nextRegCode(tx: Tx) {
  const d = new Date(Date.now() + 7 * 3600_000);
  const ddmmyy = `${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCFullYear()).slice(-2)}`;
  const prefix = `${TRACKING_PREFIX.REGISTRATION}-${ddmmyy}-`;
  const [r] = await query<{ code: string }>(
    `SELECT @prefix + RIGHT(N'00' + CAST(1 + (SELECT COUNT(*) FROM event_registrations WHERE reg_code LIKE @prefix + N'%') AS NVARCHAR(4)), 3) AS code`,
    { prefix },
    tx,
  );
  return r.code;
}

export async function register(eventId: string, input: RegisterInput, ip?: string) {
  const ev = await publicGet(eventId);
  if (!ev.registration_open) {
    throw new AppError('ERR-VAL-01', ev.remaining === 0 ? 'Kuota peserta sudah penuh' : 'Pendaftaran kegiatan ini sudah ditutup');
  }
  return withTransaction(undefined, ip, async (tx) => {
    // Kunci per kegiatan agar kuota tidak terlampaui saat pendaftaran bersamaan
    await query(`EXEC sp_getapplock @Resource = @r, @LockMode = N'Exclusive', @LockOwner = N'Transaction'`, { r: `event_reg_${eventId}` }, tx);
    await query(`EXEC sp_getapplock @Resource = N'event_reg_code', @LockMode = N'Exclusive', @LockOwner = N'Transaction'`, {}, tx);
    const [c] = await query<{ n: number; dup: number }>(
      `SELECT COUNT(*) AS n, SUM(CASE WHEN REPLACE(REPLACE(participant_phone, N'-', N''), N' ', N'') = @ph THEN 1 ELSE 0 END) AS dup
       FROM event_registrations WHERE event_id = @e AND status = N'TERDAFTAR'`,
      { e: eventId, ph: input.participant_phone },
      tx,
    );
    if ((c.dup ?? 0) > 0) throw new AppError('ERR-DATA-02', 'Nomor telepon ini sudah terdaftar di kegiatan ini', { participant_phone: ['Sudah terdaftar'] });
    if (ev.quota != null && c.n >= ev.quota) throw new AppError('ERR-VAL-01', 'Kuota peserta sudah penuh');
    const code = await nextRegCode(tx);
    await query(
      `INSERT INTO event_registrations (event_id, reg_code, participant_name, participant_phone, participant_email) VALUES (@e, @c, @n, @p, @m)`,
      { e: eventId, c: code, n: input.participant_name, p: input.participant_phone, m: input.participant_email ?? null },
      tx,
    );
    return { reg_code: code, event_name: ev.event_name };
  });
}

/* ---------------- Peserta & presensi (FSD-2.30) ---------------- */
export async function listRegistrations(eventId: string, q: ListRegistrationQuery) {
  await getEventRow(eventId);
  const where = ['event_id = @e'];
  const params: Row = { e: eventId };
  if (q.q) {
    where.push('(participant_name LIKE @q OR reg_code LIKE @q)');
    params.q = `%${q.q}%`;
  }
  if (q.attended) {
    where.push(`attended = @a AND status = N'TERDAFTAR'`);
    params.a = q.attended === 'true' ? 1 : 0;
  }
  return query(
    `SELECT registration_id, reg_code, participant_name, participant_phone, participant_email, status, attended, created_at
     FROM event_registrations WHERE ${where.join(' AND ')} ORDER BY CASE status WHEN N'TERDAFTAR' THEN 0 ELSE 1 END, created_at`,
    params,
  );
}

export async function setAttendance(eventId: string, regId: string, attended: boolean, user: AuthUser, ip?: string) {
  const ev = await getEventRow(eventId);
  if (ev.status === 'DRAFT' || ev.status === 'DIBATALKAN') throw new AppError('ERR-VAL-01', 'Presensi hanya untuk kegiatan yang terbit atau selesai');
  // OUTPUT tanpa INTO tidak boleh pada tabel bertrigger audit → hitung baris terubah lewat @@ROWCOUNT
  const rows = await withTransaction(user, ip, (tx) =>
    query<{ n: number }>(
      `UPDATE event_registrations SET attended = @a WHERE registration_id = @r AND event_id = @e AND status = N'TERDAFTAR';
       SELECT @@ROWCOUNT AS n;`,
      { a: attended ? 1 : 0, r: regId, e: eventId },
      tx,
    ),
  );
  if (!rows[0]?.n) throw new AppError('ERR-DATA-01', 'Pendaftar tidak ditemukan atau sudah membatalkan');
  return { registration_id: regId, attended };
}

export async function exportRegistrations(eventId: string, format: 'PDF' | 'XLSX', user: AuthUser, ip?: string) {
  const ev = await getEventRow(eventId);
  const rows = (await listRegistrations(eventId, {})).filter((r) => r.status === 'TERDAFTAR')
    .map((r, i) => ({ no: i + 1, kode: r.reg_code, nama: r.participant_name, telepon: r.participant_phone, email: r.participant_email ?? '-', hadir: r.attended ? 'Hadir' : '-' }));
  const title = `Daftar Peserta — ${ev.event_name}`;
  const sub = `${rows.length} peserta · ${rows.filter((r) => r.hadir === 'Hadir').length} hadir`;
  const columns = [
    { header: 'No', key: 'no', width: 0.4 }, { header: 'Kode', key: 'kode', width: 1.2 }, { header: 'Nama', key: 'nama', width: 2 },
    { header: 'Telepon', key: 'telepon', width: 1.2 }, { header: 'Email', key: 'email', width: 1.8 }, { header: 'Kehadiran', key: 'hadir', width: 0.8 },
  ];
  const file = format === 'PDF'
    ? Buffer.from(await buildTablePdf({ title, subtitle: sub, columns, rows, footnote: 'KMK UNS' }))
    : await buildXlsx([{ name: 'Peserta', columns: columns.map((c) => ({ header: c.header, key: c.key, width: Math.round(c.width * 16) })), rows }], { title });
  await writeAudit({ userId: user.id, username: user.username, action: 'DATA_EXPORTED', resourceType: 'event_registrations', resourceId: eventId, detail: { format, rows: rows.length }, ip });
  const ext = format === 'PDF' ? 'pdf' : 'xlsx';
  return {
    file,
    filename: `peserta-${todayWib().replace(/-/g, '')}.${ext}`,
    mime: format === 'PDF' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

/* ---------------- LPJ (FSD-2.31) ---------------- */
const REPORT_SELECT = `
  SELECT rp.report_id, rp.event_id, rp.summary, rp.realization_amount, rp.attachment_path, rp.status, rp.review_note,
         rp.submitted_by, COALESCE(us.full_name, us.username) AS submitted_by_name, rp.submitted_at,
         COALESCE(ur.full_name, ur.username) AS reviewed_by_name, rp.reviewed_at
  FROM event_reports rp JOIN users us ON us.user_id = rp.submitted_by LEFT JOIN users ur ON ur.user_id = rp.reviewed_by`;

export async function getReport(eventId: string) {
  const ev = await getEventRow(eventId);
  const [report] = await query(`${REPORT_SELECT} WHERE rp.event_id = @e`, { e: eventId });
  return {
    event: shape(ev),
    // Dihitung otomatis dari presensi
    attended: Number(ev.attended ?? 0),
    registered: Number(ev.registered ?? 0),
    budget: ev.budget == null ? null : Number(ev.budget),
    report: report ? { ...report, has_attachment: !!report.attachment_path, attachment_path: undefined } : null,
  };
}

export async function submitReport(eventId: string, input: ReportInput, file: { buffer: Buffer; originalname: string } | undefined, user: AuthUser, ip?: string) {
  // Admin mengelola sistem, bukan panitia: LPJ diajukan oleh PHT/panitia, bukan Admin
  if (user.roles.includes('Admin')) throw new AppError('ERR-AUTH-03', 'Admin tidak dapat mengajukan LPJ');
  const ev = await getEventRow(eventId);
  if (ev.status !== 'SELESAI' && new Date(ev.end_at).getTime() > Date.now()) {
    throw new AppError('ERR-VAL-01', 'LPJ diajukan setelah kegiatan selesai');
  }
  if (ev.status === 'DIBATALKAN') throw new AppError('ERR-VAL-01', 'Kegiatan dibatalkan, tidak perlu LPJ');
  const [cur] = await query<{ status: string; attachment_path: string | null }>(`SELECT status, attachment_path FROM event_reports WHERE event_id = @e`, { e: eventId });
  if (cur?.status === 'DISETUJUI') throw new AppError('ERR-DATA-04', 'LPJ sudah disetujui dan tidak bisa diubah');

  const { saveFile } = await import('../../lib/storage.js');
  const path = file ? await saveFile(file.buffer, file.originalname, 'lpj') : cur?.attachment_path ?? null;
  await withTransaction(user, ip, async (tx) => {
    if (cur) {
      await query(
        `UPDATE event_reports SET summary = @s, realization_amount = @a, attachment_path = @p, status = N'DIAJUKAN',
                submitted_by = @u, submitted_at = SYSUTCDATETIME(), reviewed_by = NULL, reviewed_at = NULL
         WHERE event_id = @e`,
        { s: input.summary, a: input.realization_amount, p: path, u: user.id, e: eventId },
        tx,
      );
    } else {
      await query(
        `INSERT INTO event_reports (event_id, summary, realization_amount, attachment_path, submitted_by) VALUES (@e, @s, @a, @p, @u)`,
        { e: eventId, s: input.summary, a: input.realization_amount, p: path, u: user.id },
        tx,
      );
    }
  });
  return getReport(eventId);
}

export async function reviewReport(eventId: string, decision: 'DISETUJUI' | 'REVISI', note: string | null, user: AuthUser, ip?: string) {
  const [cur] = await query<{ report_id: string; status: string; submitted_by: string }>(`SELECT report_id, status, submitted_by FROM event_reports WHERE event_id = @e`, { e: eventId });
  if (!cur) throw new AppError('ERR-DATA-01', 'LPJ belum diajukan');
  if (cur.status !== 'DIAJUKAN') throw new AppError('ERR-LOAN-03', 'LPJ ini tidak sedang menunggu tinjauan');
  if (cur.submitted_by.toLowerCase() === user.id.toLowerCase() && !user.roles.includes('Admin')) {
    throw new AppError('ERR-AUTH-03', 'Anda tidak dapat meninjau LPJ yang Anda ajukan sendiri');
  }
  await withTransaction(user, ip, async (tx) => {
    await query(
      `UPDATE event_reports SET status = @d, review_note = @n, reviewed_by = @u, reviewed_at = SYSUTCDATETIME() WHERE event_id = @e`,
      { d: decision, n: note, u: user.id, e: eventId },
      tx,
    );
    // FSD-2.39: jejak persetujuan memakai workflow "Serah Terima / LPJ" (modul SERAH_TERIMA, approver PHT)
    await query(
      `DECLARE @step INT = (SELECT TOP 1 ws.step_id FROM workflow_steps ws JOIN workflows w ON w.workflow_id = ws.workflow_id
                            WHERE w.module = N'SERAH_TERIMA' AND w.is_active = 1 ORDER BY w.version DESC, ws.step_order);
       IF @step IS NOT NULL
         INSERT INTO approval_logs (step_id, ref_module, ref_id, approver_id, decision, note)
         VALUES (@step, N'LPJ', @ref, @u, @d, @n)`,
      { ref: cur.report_id, u: user.id, d: decision === 'DISETUJUI' ? 'SETUJU' : 'TOLAK', n: note },
      tx,
    );
  });
  return getReport(eventId);
}

export async function reportAttachmentPath(eventId: string) {
  const [r] = await query<{ attachment_path: string | null }>(`SELECT attachment_path FROM event_reports WHERE event_id = @e`, { e: eventId });
  if (!r?.attachment_path) throw new AppError('ERR-DATA-01', 'Lampiran LPJ tidak ada');
  return r.attachment_path;
}
