
// ============================================================
// FSD-2.27 — LITURGY SCHEDULE SERVICE
// SRS: FR-025, FR-028
// BR: BR-66, BR-67
// TSD: Table 30, 65, 68
// ============================================================

import { randomUUID } from 'node:crypto';

import { AppError } from '../../lib/AppError.js';
import {
  query,
  withTransaction,
} from '../../lib/sql.js';

import { monthRangeUtc } from '../../lib/time.js';
import { notifyRoles } from '../../lib/notify.js';

import type { AuthUser } from '../../types/express.js';
import {
  publishAnnouncementNow,
} from '../communications/communications.service.js';

import type {
  CreateLiturgyScheduleInput,
  ListLiturgySchedulesInput,
  UpdateLiturgyScheduleInput,
  UpdateWorshipOrderInput,
} from './liturgy.schema.js';

// ============================================================
// TYPES
// ============================================================

interface ScheduleRow {
  schedule_id: string;
  title: string;
  worship_type: string;
  room_id: number;
  room_name: string;
  start_at: Date;
  end_at: Date;
  celebrant_id: string | null;
  celebrant_name: string | null;
  status: string;
  period_id: number;
  worship_order: string | null;
  file_path: string | null;
  revision_no: number | null;
}

interface ConflictRow {
  source: string;
  ref_code: string;
}

interface ScheduleInput {
  schedule_id: string;
  title: string;
  worship_type: string;
  room_id: number;
  start_at: Date;
  end_at: Date;
  celebrant_id: string | null;
  status: string;
  period_id: number;
}

// ============================================================
// HELPER: TIME VALIDATION
// ============================================================

function assertValidScheduleTime(
  startAt: Date,
  endAt: Date,
) {
  if (
    Number.isNaN(startAt.getTime()) ||
    Number.isNaN(endAt.getTime()) ||
    endAt <= startAt ||
    startAt.getTime() < Date.now()
  ) {
    throw new AppError(
      'ERR-VAL-04',
      'Waktu selesai harus setelah waktu mulai dan tidak boleh di masa lalu',
    );
  }
}

// ============================================================
// HELPER: ROOM VALIDATION
// ============================================================

async function lockAndValidateRoom(
  roomId: number,
  tx: Parameters<typeof withTransaction>[2] extends (
    tx: infer T,
  ) => unknown ? T : never,
) {
  const rooms = await query<{ room_id: number }>(
    `
      SELECT room_id

      FROM dbo.rooms WITH (UPDLOCK, HOLDLOCK)

      WHERE room_id = @room_id
        AND is_active = 1
    `,
    { room_id: roomId },
    tx,
  );

  if (!rooms[0]) {
    throw new AppError(
      'ERR-DATA-01',
      'Ruangan tidak ditemukan atau tidak aktif',
    );
  }
}

// ============================================================
// HELPER: ACTIVE PERIOD
// ============================================================

async function getActivePeriod(
  tx: Parameters<typeof withTransaction>[2] extends (
    tx: infer T,
  ) => unknown ? T : never,
): Promise<number> {
  const rows = await query<{ period_id: number }>(
    `
      SELECT TOP (1) period_id

      FROM dbo.periods

      WHERE status = N'AKTIF'
    `,
    {},
    tx,
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-DATA-01',
      'Tidak ada periode kepengurusan aktif',
    );
  }

  return rows[0].period_id;
}

// ============================================================
// HELPER: ROOM AVAILABILITY
// BR-66
// ============================================================

async function assertRoomAvailable(
  roomId: number,
  startAt: Date,
  endAt: Date,
  excludeScheduleId: string | null,
  tx: Parameters<typeof withTransaction>[2] extends (
    tx: infer T,
  ) => unknown ? T : never,
) {
  // Pemeriksaan peminjaman dan pemakaian internal.
  const conflicts = await query<ConflictRow>(
    `
      SELECT source, ref_code

      FROM dbo.fn_check_availability(
        @room_id,
        N'[]',
        @start_at,
        @end_at,
        NULL
      )
    `,
    {
      room_id: roomId,
      start_at: startAt,
      end_at: endAt,
    },
    tx,
  );

  const blockingConflict = conflicts.some((item) => {
    if (
      item.source === 'LITURGI' &&
      excludeScheduleId &&
      item.ref_code === excludeScheduleId
    ) {
      return false;
    }

    return true;
  });

  if (blockingConflict) {
    throw new AppError(
      'ERR-LOAN-01',
      'Jadwal bentrok dengan kegiatan lain. Pilih waktu lain',
    );
  }

  // Pemeriksaan tambahan jadwal ibadah.
  // Tetap diperlukan selama function database belum diperbarui.
  const scheduleConflicts = await query<{
    schedule_id: string;
  }>(
    `
      SELECT TOP (1) schedule_id

      FROM dbo.liturgy_schedules

      WHERE room_id = @room_id
        AND status IN (N'DRAFT', N'TERBIT')

        AND start_at < @end_at
        AND end_at > @start_at

        AND (
          @exclude_id IS NULL
          OR schedule_id <> @exclude_id
        )
    `,
    {
      room_id: roomId,
      start_at: startAt,
      end_at: endAt,
      exclude_id: excludeScheduleId,
    },
    tx,
  );

  if (scheduleConflicts.length > 0) {
    throw new AppError(
      'ERR-LOAN-01',
      'Jadwal bentrok dengan kegiatan lain. Pilih waktu lain',
    );
  }
}

// ============================================================
// HELPER: GET SCHEDULE
// ============================================================

async function findSchedule(
  scheduleId: string,
  tx?: Parameters<typeof withTransaction>[2] extends (
    tx: infer T,
  ) => unknown ? T : never,
): Promise<ScheduleInput> {
  const rows = await query<ScheduleInput>(
    `
      SELECT
        schedule_id,
        title,
        worship_type,
        room_id,
        start_at,
        end_at,
        celebrant_id,
        status,
        period_id

      FROM dbo.liturgy_schedules

      WHERE schedule_id = @schedule_id
    `,
    { schedule_id: scheduleId },
    tx,
  );

  if (!rows[0]) {
    throw new AppError('ERR-DATA-01');
  }

  return rows[0];
}

// ============================================================
// FSD-2.27 MAIN FLOW
// GET /liturgy-schedules
// ============================================================

export async function listLiturgySchedules(
  input: ListLiturgySchedulesInput,
  includeDraft: boolean,
) {
  const range = input.month
    ? monthRangeUtc(input.month)
    : null;

  const filters = {
    room_id: input.room_id ?? null,
    start_range: range?.start ?? null,
    end_range: range?.end ?? null,
    include_draft: includeDraft,
  };

  const where = `
    WHERE (
      @include_draft = 1
      OR ls.status = N'TERBIT'
    )

    AND (
      @room_id IS NULL
      OR ls.room_id = @room_id
    )

    AND (
      @start_range IS NULL
      OR (
        ls.start_at < @end_range
        AND ls.end_at > @start_range
      )
    )
  `;

  const counts = await query<{ total: number }>(
    `
      SELECT COUNT(*) AS total

      FROM dbo.liturgy_schedules ls

      ${where}
    `,
    filters,
  );

  const rows = await query<ScheduleRow>(
    `
      SELECT
        ls.schedule_id,
        ls.title,
        ls.worship_type,
        ls.room_id,
        r.room_name,
        ls.start_at,
        ls.end_at,
        ls.celebrant_id,
        m.full_name AS celebrant_name,
        ls.status,
        ls.period_id,
        wo.content AS worship_order,
        wo.file_path,
        wo.revision_no

      FROM dbo.liturgy_schedules ls

      JOIN dbo.rooms r
        ON r.room_id = ls.room_id

      LEFT JOIN dbo.members m
        ON m.member_id = ls.celebrant_id

      OUTER APPLY (
        SELECT TOP (1)
          content,
          file_path,
          revision_no

        FROM dbo.worship_orders

        WHERE schedule_id = ls.schedule_id

        ORDER BY revision_no DESC, order_id DESC
      ) wo

      ${where}

      ORDER BY ls.start_at ASC

      OFFSET @offset ROWS
      FETCH NEXT @per_page ROWS ONLY
    `,
    {
      ...filters,
      offset: (input.page - 1) * input.per_page,
      per_page: input.per_page,
    },
  );

  return {
    rows,
    total: Number(counts[0]?.total ?? 0),
  };
}

// ============================================================
// FSD-2.27
// GET /liturgy-schedules/:id
// ============================================================

export async function getLiturgySchedule(
  scheduleId: string,
  includeDraft: boolean,
) {
  const rows = await query<ScheduleRow>(
    `
      SELECT
        ls.schedule_id,
        ls.title,
        ls.worship_type,
        ls.room_id,
        r.room_name,
        ls.start_at,
        ls.end_at,
        ls.celebrant_id,
        m.full_name AS celebrant_name,
        ls.status,
        ls.period_id,
        wo.content AS worship_order,
        wo.file_path,
        wo.revision_no

      FROM dbo.liturgy_schedules ls

      JOIN dbo.rooms r
        ON r.room_id = ls.room_id

      LEFT JOIN dbo.members m
        ON m.member_id = ls.celebrant_id

      OUTER APPLY (
        SELECT TOP (1)
          content,
          file_path,
          revision_no

        FROM dbo.worship_orders

        WHERE schedule_id = ls.schedule_id

        ORDER BY revision_no DESC, order_id DESC
      ) wo

      WHERE ls.schedule_id = @schedule_id

        AND (
          @include_draft = 1
          OR ls.status = N'TERBIT'
        )
    `,
    {
      schedule_id: scheduleId,
      include_draft: includeDraft,
    },
  );

  if (!rows[0]) {
    throw new AppError('ERR-DATA-01');
  }

  return rows[0];
}

// ============================================================
// FSD-2.27 MAIN FLOW STEP 2-4
// POST /liturgy-schedules
// AF-1: Pengulangan mingguan
// ============================================================

export async function createLiturgySchedule(
  input: CreateLiturgyScheduleInput,
  user: AuthUser,
  ip?: string,
) {
  assertValidScheduleTime(
    input.start_at,
    input.end_at,
  );

  const startAt = input.start_at;
  const endAt = input.end_at;

  const repeatUntil = input.repeat_until
    ? new Date(
        `${input.repeat_until}T23:59:59.999+07:00`,
      )
    : startAt;

  const createdSchedules = await withTransaction(
    user,
    ip,
    async (tx) => {
      const periodId = await getActivePeriod(tx);

      await lockAndValidateRoom(input.room_id, tx);

      const createdRows: Array<{
        schedule_id: string;
        status: string;
        start_at: Date;
        end_at: Date;
      }> = [];

      let currentStart = new Date(startAt);
      let currentEnd = new Date(endAt);

      while (currentStart <= repeatUntil) {
        assertValidScheduleTime(
          currentStart,
          currentEnd,
        );

        await assertRoomAvailable(
          input.room_id,
          currentStart,
          currentEnd,
          null,
          tx,
        );

        const scheduleId = randomUUID();

        await query(
          `
            INSERT INTO dbo.liturgy_schedules (
              schedule_id,
              title,
              worship_type,
              room_id,
              start_at,
              end_at,
              celebrant_id,
              status,
              period_id
            )

            VALUES (
              @schedule_id,
              @title,
              @worship_type,
              @room_id,
              @start_at,
              @end_at,
              @celebrant_id,
              N'DRAFT',
              @period_id
            )
          `,
          {
            schedule_id: scheduleId,
            title: input.title,
            worship_type: input.worship_type,
            room_id: input.room_id,
            start_at: currentStart,
            end_at: currentEnd,
            celebrant_id: input.celebrant_id ?? null,
            period_id: periodId,
          },
          tx,
        );

        if (input.worship_order) {
          await query(
            `
              INSERT INTO dbo.worship_orders (
                order_id,
                schedule_id,
                content,
                revision_no
              )

              VALUES (
                @order_id,
                @schedule_id,
                @content,
                1
              )
            `,
            {
              order_id: randomUUID(),
              schedule_id: scheduleId,
              content: input.worship_order,
            },
            tx,
          );
        }

        createdRows.push({
          schedule_id: scheduleId,
          status: 'DRAFT',
          start_at: new Date(currentStart),
          end_at: new Date(currentEnd),
        });

        // FSD-2.27 AF-1: Interval mingguan.
        currentStart = new Date(
          currentStart.getTime() + 7 * 24 * 60 * 60 * 1000,
        );

        currentEnd = new Date(
          currentEnd.getTime() + 7 * 24 * 60 * 60 * 1000,
        );
      }

      return createdRows;
    },
  );

  return createdSchedules;
}

// ============================================================
// FSD-2.27
// PATCH /liturgy-schedules/:id
// ============================================================

export async function updateLiturgySchedule(
  scheduleId: string,
  input: UpdateLiturgyScheduleInput,
  user: AuthUser,
  ip?: string,
) {
  return withTransaction(
    user,
    ip,
    async (tx) => {
      const existing = await findSchedule(scheduleId, tx);

      const periodRows = await query<{
        status: string;
      }>(
        `
          SELECT status

          FROM dbo.periods

          WHERE period_id = @period_id
        `,
        { period_id: existing.period_id },
        tx,
      );

      if (periodRows[0]?.status !== 'AKTIF') {
        throw new AppError('ERR-DATA-04');
      }

      if (existing.status === 'BATAL') {
        throw new AppError(
          'ERR-DATA-02',
          'Jadwal yang sudah dibatalkan tidak dapat diubah',
        );
      }

      const next = {
        title: input.title ?? existing.title,
        worship_type: input.worship_type ?? existing.worship_type,
        room_id: input.room_id ?? existing.room_id,
        start_at: input.start_at ?? existing.start_at,
        end_at: input.end_at ?? existing.end_at,
        celebrant_id:
          input.celebrant_id === undefined
            ? existing.celebrant_id
            : input.celebrant_id,
        status: input.status ?? existing.status,
      };

      if (next.status !== 'BATAL') {
        assertValidScheduleTime(
          next.start_at,
          next.end_at,
        );

        await lockAndValidateRoom(next.room_id, tx);

        await assertRoomAvailable(
          next.room_id,
          next.start_at,
          next.end_at,
          scheduleId,
          tx,
        );
      }

      await query(
        `
          UPDATE dbo.liturgy_schedules

          SET
            title = @title,
            worship_type = @worship_type,
            room_id = @room_id,
            start_at = @start_at,
            end_at = @end_at,
            celebrant_id = @celebrant_id,
            status = @status

          WHERE schedule_id = @schedule_id
        `,
        {
          ...next,
          schedule_id: scheduleId,
        },
        tx,
      );

      return {
        schedule_id: scheduleId,
        ...next,
      };
    },
  );
}


// ============================================================
// FSD-2.27 MAIN FLOW STEP 5
// POST /liturgy-schedules/:id/publish
// ============================================================

export async function publishLiturgySchedule(
  scheduleId: string,
  user: AuthUser,
  ip?: string,
) {
  const result = await withTransaction(
    user,
    ip,
    async (tx) => {
      const schedule = await findSchedule(scheduleId, tx);

      if (schedule.status !== 'DRAFT') {
        throw new AppError(
          'ERR-DATA-02',
          'Hanya jadwal DRAFT yang dapat diterbitkan',
        );
      }

      const periodRows = await query<{
        status: string;
      }>(
        `
          SELECT status
          FROM dbo.periods
          WHERE period_id = @period_id
        `,
        {
          period_id: schedule.period_id,
        },
        tx,
      );

      if (periodRows[0]?.status !== 'AKTIF') {
        throw new AppError('ERR-DATA-04');
      }

      await lockAndValidateRoom(schedule.room_id, tx);

      await assertRoomAvailable(
        schedule.room_id,
        schedule.start_at,
        schedule.end_at,
        scheduleId,
        tx,
      );

      await query(
        `
          UPDATE dbo.liturgy_schedules
          SET status = N'TERBIT'
          WHERE schedule_id = @schedule_id
            AND status = N'DRAFT'
        `,
        {
          schedule_id: scheduleId,
        },
        tx,
      );

      // FSD-2.27: Publikasi otomatis.
      // Integrasi FSD-2.38 menggunakan tabel announcements.
      const announcementId = randomUUID();

      await query(
        `
          INSERT INTO dbo.announcements (
            announcement_id,
            title,
            message,
            channel,
            target_group,
            publish_at,
            created_by
          )
          VALUES (
            @announcement_id,
            @title,
            @message,
            N'APLIKASI',
            N'PUBLIK',
            SYSUTCDATETIME(),
            @created_by
          )
        `,
        {
          announcement_id: announcementId,
          title: `Jadwal Ibadah: ${schedule.title}`,
          message:
            `Jadwal ${schedule.worship_type}: ${schedule.title}. ` +
            `Silakan melihat jadwal ibadah pada layanan publik.`,
          created_by: user.id,
        },
        tx,
      );

      return {
        schedule_id: scheduleId,
        status: 'TERBIT',
        announcement_id: announcementId,
      };
    },
  );

  // Dijalankan setelah transaksi publikasi berhasil commit.
  await publishAnnouncementNow(result.announcement_id);

  // Notifikasi internal dikirim setelah transaksi berhasil.
  await notifyRoles(
    ['Liturgi', 'PHT'],
    {
      type: 'LITURGY_PUBLISHED',
      title: 'Jadwal ibadah diterbitkan',
      message: `Jadwal ${scheduleId} telah diterbitkan.`,
      relatedId: scheduleId,
    },
  );

  return {
    schedule_id: result.schedule_id,
    status: result.status,
  };
}

// ============================================================
// FSD-2.27 BR-67
// PATCH /liturgy-schedules/:id/worship-order
//
// DRAFT: revisi isi terakhir.
// TERBIT: buat versi baru agar versi sebelumnya tetap tersedia.
// ============================================================

export async function updateWorshipOrder(
  scheduleId: string,
  input: UpdateWorshipOrderInput,
  user: AuthUser,
  ip?: string,
) {
  return withTransaction(
    user,
    ip,
    async (tx) => {
      const schedule = await findSchedule(scheduleId, tx);

      const periodRows = await query<{
        status: string;
      }>(
        `
          SELECT status
          FROM dbo.periods
          WHERE period_id = @period_id
        `,
        {
          period_id: schedule.period_id,
        },
        tx,
      );

      if (periodRows[0]?.status !== 'AKTIF') {
        throw new AppError('ERR-DATA-04');
      }

      if (schedule.status === 'BATAL') {
        throw new AppError('ERR-DATA-02');
      }

      const versions = await query<{
        order_id: string;
        revision_no: number;
      }>(
        `
          SELECT TOP (1)
            order_id,
            revision_no

          FROM dbo.worship_orders

          WHERE schedule_id = @schedule_id

          ORDER BY revision_no DESC, order_id DESC
        `,
        {
          schedule_id: scheduleId,
        },
        tx,
      );

      const latest = versions[0];

      if (schedule.status === 'DRAFT' && latest) {
        await query(
          `
            UPDATE dbo.worship_orders

            SET content = @content

            WHERE order_id = @order_id
          `,
          {
            order_id: latest.order_id,
            content: input.content,
          },
          tx,
        );

        return {
          schedule_id: scheduleId,
          revision_no: latest.revision_no,
          content: input.content,
        };
      }

      const nextRevision = latest
        ? latest.revision_no + 1
        : 1;

      await query(
        `
          INSERT INTO dbo.worship_orders (
            order_id,
            schedule_id,
            content,
            revision_no
          )

          VALUES (
            @order_id,
            @schedule_id,
            @content,
            @revision_no
          )
        `,
        {
          order_id: randomUUID(),
          schedule_id: scheduleId,
          content: input.content,
          revision_no: nextRevision,
        },
        tx,
      );

      return {
        schedule_id: scheduleId,
        revision_no: nextRevision,
        content: input.content,
      };
    },
  );
}
