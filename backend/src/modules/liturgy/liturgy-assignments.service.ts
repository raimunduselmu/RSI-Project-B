
// ============================================================
// FSD-2.28 — LITURGY ASSIGNMENTS SERVICE
// SRS: FR-026, FR-027
// BR: BR-68, BR-69, BR-70
// TSD: Table 65, 66, 67
// ============================================================

import { randomUUID } from 'node:crypto';

import type sql from 'mssql';

import { AppError } from '../../lib/AppError.js';

import {
  query,
  withTransaction,
  isUniqueViolation,
} from '../../lib/sql.js';

import { waLink } from '../../lib/waLink.js';
import { notifyUsers } from '../../lib/notify.js';

import type { AuthUser } from '../../types/express.js';

import type {
  CreateLiturgyAssignmentInput,
  CreateLiturgyRoleTypeInput,
  RollingLiturgyAssignmentsInput,
  UpdateLiturgyConfirmationInput,
} from './liturgy-assignments.schema.js';

// ============================================================
// TYPES
// ============================================================

interface MemberCandidate {
  member_id: string;
  full_name: string;
  phone: string | null;
  user_id: string | null;
  assignment_count: number;
}

interface ScheduleAssignment {
  schedule_id: string;
  title: string;
  start_at: Date;
  end_at: Date;
  status: string;
  period_id: number;
}

interface AssignmentRow {
  assignment_id: string;
  schedule_id: string;
  role_type_id: number;
  role_name: string;
  member_id: string;
  full_name: string;
  phone: string | null;
  confirm_status: string;
  assigned_at: Date;
}

// ============================================================
// HELPER: MEMBER ACTIVE
// BR-70
// ============================================================

async function findActiveMember(
  memberId: string,
  tx: sql.Transaction,
): Promise<MemberCandidate> {
  const rows = await query<MemberCandidate>(
    `
      SELECT
        member_id,
        full_name,
        phone,
        user_id,
        0 AS assignment_count

      FROM dbo.members WITH (UPDLOCK, HOLDLOCK)

      WHERE member_id = @member_id
        AND status = N'AKTIF'
        AND is_deleted = 0
    `,
    {
      member_id: memberId,
    },
    tx,
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-VAL-01',
      'Petugas harus berasal dari umat berstatus AKTIF',
    );
  }

  return rows[0];
}

// ============================================================
// HELPER: SCHEDULE
// ============================================================

async function findAssignableSchedule(
  scheduleId: string,
  tx: sql.Transaction,
): Promise<ScheduleAssignment> {
  const rows = await query<ScheduleAssignment>(
    `
      SELECT
        schedule_id,
        title,
        start_at,
        end_at,
        status,
        period_id

      FROM dbo.liturgy_schedules

      WHERE schedule_id = @schedule_id
    `,
    {
      schedule_id: scheduleId,
    },
    tx,
  );

  if (!rows[0]) {
    throw new AppError('ERR-DATA-01');
  }

  if (rows[0].status === 'BATAL') {
    throw new AppError(
      'ERR-DATA-02',
      'Jadwal yang dibatalkan tidak dapat diberi petugas',
    );
  }

  const period = await query<{ status: string }>(
    `
      SELECT status
      FROM dbo.periods
      WHERE period_id = @period_id
    `,
    {
      period_id: rows[0].period_id,
    },
    tx,
  );

  if (period[0]?.status !== 'AKTIF') {
    throw new AppError('ERR-DATA-04');
  }

  return rows[0];
}

// ============================================================
// HELPER: ROLE TYPE
// ============================================================

async function assertRoleTypeExists(
  roleTypeId: number,
  tx: sql.Transaction,
) {
  const rows = await query<{ role_type_id: number }>(
    `
      SELECT role_type_id

      FROM dbo.liturgy_role_types

      WHERE role_type_id = @role_type_id
    `,
    {
      role_type_id: roleTypeId,
    },
    tx,
  );

  if (!rows[0]) {
    throw new AppError('ERR-DATA-01');
  }
}

// ============================================================
// HELPER: CONFLICT CHECK
// BR-68
// ============================================================

async function hasAssignmentConflict(
  memberId: string,
  startAt: Date,
  endAt: Date,
  tx: sql.Transaction,
): Promise<boolean> {
  const rows = await query<{ assignment_id: string }>(
    `
      SELECT TOP (1)
        a.assignment_id

      FROM dbo.liturgy_assignments a

      JOIN dbo.liturgy_schedules s
        ON s.schedule_id = a.schedule_id

      WHERE a.member_id = @member_id

        AND a.confirm_status IN (
          N'MENUNGGU',
          N'TERIMA'
        )

        AND s.status IN (
          N'DRAFT',
          N'TERBIT'
        )

        AND s.start_at < @end_at
        AND s.end_at > @start_at
    `,
    {
      member_id: memberId,
      start_at: startAt,
      end_at: endAt,
    },
    tx,
  );

  return rows.length > 0;
}

// ============================================================
// HELPER: WA LINK
// ============================================================

function createAssignmentWaLink(
  phone: string | null,
  memberName: string,
  roleName: string,
  schedule: ScheduleAssignment,
): string | null {
  if (!phone) return null;

  const date = new Date(schedule.start_at)
    .toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'full',
      timeStyle: 'short',
    });

  const message =
    `Shalom ${memberName},\n\n` +
    `Anda mendapatkan tugas liturgi sebagai ${roleName}.\n` +
    `Jadwal: ${schedule.title}\n` +
    `Waktu: ${date}\n\n` +
    `Mohon konfirmasi kepada Divisi Liturgi. Terima kasih.`;

  return waLink(phone, message);
}

// ============================================================
// HELPER: CREATE ASSIGNMENT
// ============================================================

async function insertAssignment(
  schedule: ScheduleAssignment,
  roleTypeId: number,
  member: MemberCandidate,
  roleName: string,
  tx: sql.Transaction,
) {
  if (
    await hasAssignmentConflict(
      member.member_id,
      schedule.start_at,
      schedule.end_at,
      tx,
    )
  ) {
    throw new AppError(
      'ERR-DATA-02',
      'Petugas sudah memiliki penugasan pada waktu tersebut',
    );
  }

  const assignmentId = randomUUID();

  await query(
    `
      INSERT INTO dbo.liturgy_assignments (
        assignment_id,
        schedule_id,
        role_type_id,
        member_id,
        confirm_status
      )

      VALUES (
        @assignment_id,
        @schedule_id,
        @role_type_id,
        @member_id,
        N'MENUNGGU'
      )
    `,
    {
      assignment_id: assignmentId,
      schedule_id: schedule.schedule_id,
      role_type_id: roleTypeId,
      member_id: member.member_id,
    },
    tx,
  );

  return {
    assignment_id: assignmentId,
    schedule_id: schedule.schedule_id,
    role_type_id: roleTypeId,
    role_name: roleName,
    member_id: member.member_id,
    full_name: member.full_name,
    confirm_status: 'MENUNGGU',
    wa_link: createAssignmentWaLink(
      member.phone,
      member.full_name,
      roleName,
      schedule,
    ),
    user_id: member.user_id,
  };
}

// ============================================================
// FSD-2.28
// GET /liturgy-role-types
// ============================================================

export async function listRoleTypes(
  page: number,
  perPage: number,
) {
  const counts = await query<{ total: number }>(
    `
      SELECT COUNT(*) AS total
      FROM dbo.liturgy_role_types
    `,
  );

  const rows = await query(
    `
      SELECT
        role_type_id,
        role_name,
        description

      FROM dbo.liturgy_role_types

      ORDER BY role_name ASC

      OFFSET @offset ROWS
      FETCH NEXT @per_page ROWS ONLY
    `,
    {
      offset: (page - 1) * perPage,
      per_page: perPage,
    },
  );

  return {
    rows,
    total: Number(counts[0]?.total ?? 0),
  };
}

// ============================================================
// FSD-2.28
// POST /liturgy-role-types
// ============================================================

export async function createRoleType(
  input: CreateLiturgyRoleTypeInput,
  user: AuthUser,
  ip?: string,
) {
  try {
    return await withTransaction(
      user,
      ip,
      async (tx) => {
        const rows = await query<{
          role_type_id: number;
        }>(
          `
            INSERT INTO dbo.liturgy_role_types (
              role_name,
              description
            )

            VALUES (
              @role_name,
              @description
            );

            SELECT CAST(SCOPE_IDENTITY() AS INT)
              AS role_type_id;
          `,
          {
            role_name: input.role_name,
            description: input.description ?? null,
          },
          tx,
        );

        const roleTypeId = rows[0]?.role_type_id;

        if (!roleTypeId) {
          throw new Error(
            'Gagal membaca ID jenis petugas',
          );
        }

        return {
          role_type_id: roleTypeId,
          role_name: input.role_name,
          description: input.description ?? null,
        };
      },
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        'ERR-DATA-02',
        'Jenis petugas sudah terdaftar',
      );
    }

    throw error;
  }
}

// ============================================================
// FSD-2.28
// GET /liturgy-schedules/:id/assignments
// ============================================================

export async function listScheduleAssignments(
  scheduleId: string,
  page: number,
  perPage: number,
) {
  const schedule = await query<{
    schedule_id: string;
  }>(
    `
      SELECT schedule_id
      FROM dbo.liturgy_schedules
      WHERE schedule_id = @schedule_id
    `,
    {
      schedule_id: scheduleId,
    },
  );

  if (!schedule[0]) {
    throw new AppError('ERR-DATA-01');
  }

  const counts = await query<{ total: number }>(
    `
      SELECT COUNT(*) AS total

      FROM dbo.liturgy_assignments

      WHERE schedule_id = @schedule_id
    `,
    {
      schedule_id: scheduleId,
    },
  );

  const rows = await query<AssignmentRow>(
    `
      SELECT
        a.assignment_id,
        a.schedule_id,
        a.role_type_id,
        rt.role_name,
        a.member_id,
        m.full_name,
        m.phone,
        a.confirm_status,
        a.assigned_at

      FROM dbo.liturgy_assignments a

      JOIN dbo.liturgy_role_types rt
        ON rt.role_type_id = a.role_type_id

      JOIN dbo.members m
        ON m.member_id = a.member_id

      WHERE a.schedule_id = @schedule_id

      ORDER BY
        rt.role_name ASC,
        m.full_name ASC

      OFFSET @offset ROWS
      FETCH NEXT @per_page ROWS ONLY
    `,
    {
      schedule_id: scheduleId,
      offset: (page - 1) * perPage,
      per_page: perPage,
    },
  );

  return {
    rows,
    total: Number(counts[0]?.total ?? 0),
  };
}

// ============================================================
// FSD-2.28 MAIN FLOW STEP 2-4
// POST /liturgy-assignments
// ============================================================

export async function createAssignment(
  input: CreateLiturgyAssignmentInput,
  user: AuthUser,
  ip?: string,
) {
  const result = await withTransaction(
    user,
    ip,
    async (tx) => {
      const schedule = await findAssignableSchedule(
        input.schedule_id,
        tx,
      );

      const member = await findActiveMember(
        input.member_id,
        tx,
      );

      await assertRoleTypeExists(
        input.role_type_id,
        tx,
      );

      const role = await query<{ role_name: string }>(
        `
          SELECT role_name

          FROM dbo.liturgy_role_types

          WHERE role_type_id = @role_type_id
        `,
        {
          role_type_id: input.role_type_id,
        },
        tx,
      );

      if (!role[0]) {
        throw new AppError('ERR-DATA-01');
      }

      return insertAssignment(
        schedule,
        input.role_type_id,
        member,
        role[0].role_name,
        tx,
      );
    },
  );

  if (result.user_id) {
    await notifyUsers(
      [result.user_id],
      {
        type: 'LITURGY_ASSIGNMENT',
        title: 'Penugasan petugas liturgi',
        message: `Anda ditugaskan sebagai ${result.role_name}.`,
        relatedId: result.assignment_id,
      },
    );
  }

  const { user_id: _userId, ...response } = result;

  return response;
}

// ============================================================
// FSD-2.28 MAIN FLOW
// POST /liturgy-assignments/rolling
// BR-69: Pemerataan berdasarkan jumlah penugasan.
// ============================================================

export async function createRollingAssignments(
  input: RollingLiturgyAssignmentsInput,
  user: AuthUser,
  ip?: string,
) {
  const startAt = new Date(
    `${input.roll_start}T00:00:00+07:00`,
  );

  const nextDay = new Date(
    `${input.roll_end}T00:00:00Z`,
  );

  nextDay.setUTCDate(nextDay.getUTCDate() + 1);

  const endAt = new Date(
    `${nextDay.toISOString().slice(0, 10)}T00:00:00+07:00`,
  );

  const result = await withTransaction(
    user,
    ip,
    async (tx) => {
      const periodRows = await query<{
        period_id: number;
      }>(
        `
          SELECT TOP (1) period_id

          FROM dbo.periods

          WHERE status = N'AKTIF'
        `,
        {},
        tx,
      );

      if (!periodRows[0]) {
        throw new AppError('ERR-DATA-01');
      }

      const periodId = periodRows[0].period_id;

      await assertRoleTypeExists(
        input.role_type_id,
        tx,
      );

      const role = await query<{ role_name: string }>(
        `
          SELECT role_name

          FROM dbo.liturgy_role_types

          WHERE role_type_id = @role_type_id
        `,
        {
          role_type_id: input.role_type_id,
        },
        tx,
      );

      const roleName = role[0]?.role_name;

      if (!roleName) {
        throw new AppError('ERR-DATA-01');
      }

      // ------------------------------------------------------
      // Ambil seluruh jadwal dalam rentang.
      // ------------------------------------------------------

      const schedules = await query<ScheduleAssignment>(
        `
          SELECT
            schedule_id,
            title,
            start_at,
            end_at,
            status,
            period_id

          FROM dbo.liturgy_schedules

          WHERE period_id = @period_id

            AND status IN (
              N'DRAFT',
              N'TERBIT'
            )

            AND start_at >= @start_at
            AND start_at < @end_at

          ORDER BY start_at ASC
        `,
        {
          period_id: periodId,
          start_at: startAt,
          end_at: endAt,
        },
        tx,
      );

      if (schedules.length === 0) {
        throw new AppError(
          'ERR-DATA-01',
          'Tidak ditemukan jadwal dalam rentang rolling',
        );
      }

      const createdAssignments = [];

      // Jadwal yang dilewati tidak menggagalkan seluruh rolling; alasannya dikembalikan ke pengguna.
      const skipped: { schedule_id: string; title: string; start_at: Date; reason: string }[] = [];

      // ------------------------------------------------------
      // Proses setiap jadwal secara berurutan.
      // Jumlah penugasan diperbarui setelah setiap INSERT.
      // ------------------------------------------------------

      for (const schedule of schedules) {
        // Lewati jadwal yang sudah punya petugas aktif untuk jenis ini (cegah dobel Lektor, dsb.)
        const filled = await query<{ assignment_id: string }>(
          `
            SELECT TOP (1) assignment_id
            FROM dbo.liturgy_assignments
            WHERE schedule_id = @schedule_id
              AND role_type_id = @role_type_id
              AND confirm_status IN (N'MENUNGGU', N'TERIMA')
          `,
          {
            schedule_id: schedule.schedule_id,
            role_type_id: input.role_type_id,
          },
          tx,
        );

        if (filled.length > 0) {
          skipped.push({
            schedule_id: schedule.schedule_id,
            title: schedule.title,
            start_at: schedule.start_at,
            reason: `Sudah ada petugas ${roleName}`,
          });
          continue;
        }

        const candidates = await query<MemberCandidate>(
          `
            SELECT
              m.member_id,
              m.full_name,
              m.phone,
              m.user_id,
              counts.assignment_count

            FROM dbo.members m

            OUTER APPLY (
              SELECT COUNT(*) AS assignment_count

              FROM dbo.liturgy_assignments a

              JOIN dbo.liturgy_schedules s
                ON s.schedule_id = a.schedule_id

              WHERE a.member_id = m.member_id
                AND s.period_id = @period_id

                AND s.status IN (
                  N'DRAFT',
                  N'TERBIT'
                )

                AND a.confirm_status IN (
                  N'MENUNGGU',
                  N'TERIMA'
                )
            ) counts

            WHERE m.status = N'AKTIF'
              AND m.is_deleted = 0

            ORDER BY
              counts.assignment_count ASC,
              m.full_name ASC,
              m.member_id ASC
          `,
          {
            period_id: periodId,
          },
          tx,
        );

        let selected: MemberCandidate | null = null;

        for (const candidate of candidates) {
          const conflict = await hasAssignmentConflict(
            candidate.member_id,
            schedule.start_at,
            schedule.end_at,
            tx,
          );

          if (!conflict) {
            selected = candidate;
            break;
          }
        }

        if (!selected) {
          skipped.push({
            schedule_id: schedule.schedule_id,
            title: schedule.title,
            start_at: schedule.start_at,
            reason: 'Tidak ada umat aktif yang bebas di jam itu',
          });
          continue;
        }

        const assignment = await insertAssignment(
          schedule,
          input.role_type_id,
          selected,
          roleName,
          tx,
        );

        createdAssignments.push(assignment);
      }

      return { createdAssignments, skipped };
    },
  );

  // Notifikasi hanya setelah transaksi rolling berhasil.
  const userIds = result.createdAssignments
    .map((item) => item.user_id)
    .filter((id): id is string => Boolean(id));

  if (userIds.length > 0) {
    await notifyUsers(
      userIds,
      {
        type: 'LITURGY_ROLLING',
        title: 'Penugasan rolling liturgi',
        message: 'Anda mendapatkan penugasan petugas liturgi.',
      },
    );
  }

  return {
    assignments: result.createdAssignments.map(({ user_id: _userId, ...item }) => item),
    skipped: result.skipped,
  };
}

// ============================================================
// FSD-2.28 AF-2
// GET /liturgy-assignments/summary
// Rekap jumlah penugasan per umat.
// ============================================================


// ============================================================
// FSD-2.28 AF-2
// BR-69: Rekap jumlah penugasan per umat.
// Hanya penugasan dalam periode yang dipilih.
// ============================================================

export async function getAssignmentSummary(
  periodId?: number,
) {
  const selectedPeriod = periodId
    ? await query<{ period_id: number }>(
        `
          SELECT period_id
          FROM dbo.periods
          WHERE period_id = @period_id
        `,
        { period_id: periodId },
      )
    : await query<{ period_id: number }>(
        `
          SELECT TOP (1) period_id
          FROM dbo.periods
          WHERE status = N'AKTIF'
        `,
      );

  if (!selectedPeriod[0]) {
    throw new AppError('ERR-DATA-01');
  }

  const rows = await query<{
    member_id: string;
    full_name: string;
    assignment_count: number;
    pending_count: number;
    accepted_count: number;
    rejected_count: number;
  }>(
    `
      SELECT
        m.member_id,
        m.full_name,

        COALESCE(a.assignment_count, 0)
          AS assignment_count,

        COALESCE(a.pending_count, 0)
          AS pending_count,

        COALESCE(a.accepted_count, 0)
          AS accepted_count,

        COALESCE(a.rejected_count, 0)
          AS rejected_count

      FROM dbo.members m

      LEFT JOIN (
        SELECT
          la.member_id,

          COUNT(*) AS assignment_count,

          SUM(
            CASE WHEN la.confirm_status = N'MENUNGGU'
            THEN 1 ELSE 0 END
          ) AS pending_count,

          SUM(
            CASE WHEN la.confirm_status = N'TERIMA'
            THEN 1 ELSE 0 END
          ) AS accepted_count,

          SUM(
            CASE WHEN la.confirm_status = N'TOLAK'
            THEN 1 ELSE 0 END
          ) AS rejected_count

        FROM dbo.liturgy_assignments la

        JOIN dbo.liturgy_schedules ls
          ON ls.schedule_id = la.schedule_id

        WHERE ls.period_id = @period_id
          AND ls.status IN (N'DRAFT', N'TERBIT')

        GROUP BY la.member_id
      ) a
        ON a.member_id = m.member_id

      WHERE m.status = N'AKTIF'
        AND m.is_deleted = 0

      ORDER BY
        COALESCE(a.assignment_count, 0) ASC,
        m.full_name ASC
    `,
    {
      period_id: selectedPeriod[0].period_id,
    },
  );

  return {
    period_id: selectedPeriod[0].period_id,
    members: rows,
  };
}


// ============================================================
// FSD-2.28 MAIN FLOW STEP 5
// PATCH /liturgy-assignments/:id/confirmation
//
// FSD: BERSEDIA / MENOLAK
// TSD: TERIMA / TOLAK
// ============================================================

export async function updateAssignmentConfirmation(
  assignmentId: string,
  input: UpdateLiturgyConfirmationInput,
  user: AuthUser,
  ip?: string,
) {
  return withTransaction(
    user,
    ip,
    async (tx) => {
      const assignment = await query<{
        assignment_id: string;
        confirm_status: string;
        period_id: number;
        status: string;
      }>(
        `
          SELECT
            a.assignment_id,
            a.confirm_status,
            s.period_id,
            s.status

          FROM dbo.liturgy_assignments a
          JOIN dbo.liturgy_schedules s
            ON s.schedule_id = a.schedule_id

          WHERE a.assignment_id = @assignment_id
        `,
        {
          assignment_id: assignmentId,
        },
        tx,
      );

      if (!assignment[0]) {
        throw new AppError('ERR-DATA-01');
      }

      if (
        assignment[0].confirm_status !== 'MENUNGGU'
      ) {
        throw new AppError(
          'ERR-DATA-02',
          'Konfirmasi penugasan sudah diproses',
        );
      }

      if (assignment[0].status === 'BATAL') {
        throw new AppError(
          'ERR-DATA-02',
          'Jadwal sudah dibatalkan',
        );
      }

      const period = await query<{ status: string }>(
        `
          SELECT status
          FROM dbo.periods
          WHERE period_id = @period_id
        `,
        {
          period_id: assignment[0].period_id,
        },
        tx,
      );

      if (period[0]?.status !== 'AKTIF') {
        throw new AppError('ERR-DATA-04');
      }

      const dbStatus =
        input.confirm_status === 'BERSEDIA'
          ? 'TERIMA'
          : 'TOLAK';

      await query(
        `
          UPDATE dbo.liturgy_assignments

          SET confirm_status = @status

          WHERE assignment_id = @assignment_id
            AND confirm_status = N'MENUNGGU'
        `,
        {
          assignment_id: assignmentId,
          status: dbStatus,
        },
        tx,
      );

      return {
        assignment_id: assignmentId,
        confirm_status: input.confirm_status,
        database_status: dbStatus,
      };
    },
  );
}
