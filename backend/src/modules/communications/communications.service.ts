// ============================================================
// PACKAGE 7 — KOMUNIKASI
//
// FSD-2.21: Notifikasi Otomatis & Pengingat
// FSD-2.38: Kelola Pengumuman & Templat Notifikasi
//
// BR-48, BR-49, BR-92, BR-93, BR-94, BR-113
// TSD Tabel 55, 81, 82, 83
// ============================================================

import { AppError } from '../../lib/AppError.js';
import { writeAudit } from '../../lib/assetRef.js';

import {
  isUniqueViolation,
  query,
  withTransaction,
} from '../../lib/sql.js';

import {
  deliverEmailLog,
  emailDevMode,
} from '../../lib/emailDelivery.js';

import type { AuthUser } from '../../types/express.js';

import type {
  AnnouncementsQuery,
  CreateAnnouncementInput,
  CreateTemplateInput,
  ManageAnnouncementsQuery,
  NotificationLogsQuery,
  UpdateAnnouncementInput,
  UpdateTemplateInput,
} from './communications.schema.js';

// ============================================================
// TYPES
// ============================================================

interface AnnouncementRow {
  announcement_id: string;
  title: string;
  message: string;
  channel: string;
  target_group: string;
  publish_at: Date;
  template_id: number | null;
  status: string;
  published_at: Date | null;
  created_by: string;
  created_at: Date;
}

interface RecipientRow {
  user_id: string | null;
  email: string | null;
  full_name: string;
}

interface TemplateRow {
  template_id: number;
  template_name: string;
  channel: string;
  body: string;
}

interface NotificationLogRow {
  log_id: string;
}

// ============================================================
// HELPERS
// ============================================================

function parseWibDate(value?: string): Date {
  if (!value) {
    return new Date();
  }

  const [datePart, timePart] = value.split('T');

  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);

  const validation = new Date(
    Date.UTC(year, month - 1, day, hour, minute),
  );

  // Mencegah tanggal tidak valid seperti 31 Februari.
  if (
    validation.getUTCFullYear() !== year
    || validation.getUTCMonth() !== month - 1
    || validation.getUTCDate() !== day
    || hour > 23
    || minute > 59
  ) {
    throw new AppError(
      'ERR-VAL-04',
      'Tanggal dan waktu pengumuman tidak valid',
    );
  }

  // WIB = UTC+7.
  return new Date(
    Date.UTC(year, month - 1, day, hour - 7, minute),
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char] as string);
}

function fillBody(
  body: string,
  name: string,
): string {
  return body.replace(/\{nama\}/gi, name);
}

function emailHtml(
  title: string,
  message: string,
): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;color:#1c1917">
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>
      <hr />
      <p style="font-size:12px;color:#78716c">
        Email otomatis dari Sistem Gereja Kampus KMK UNS.
        Mohon tidak membalas email ini.
      </p>
    </div>
  `;
}

function normalizeChannels(channels: string[]): string {
  return ['APLIKASI', 'EMAIL']
    .filter((channel) => channels.includes(channel))
    .join(',');
}

// ============================================================
// RECIPIENT RESOLUTION
// BR-94
// ============================================================

async function getAnnouncementRecipients(
  targetGroup: string,
): Promise<RecipientRow[]> {
  if (targetGroup === 'PUBLIK') {
    return [];
 }
  if (targetGroup === 'PENGURUS') {
    return query<RecipientRow>(
      `
        SELECT DISTINCT
          u.user_id,
          u.email,
          u.full_name

        FROM dbo.users u

        INNER JOIN dbo.user_roles ur
          ON ur.user_id = u.user_id

        INNER JOIN dbo.roles r
          ON r.role_id = ur.role_id

        WHERE u.is_active = 1
          AND ur.revoked_at IS NULL

          AND r.role_name IN (
            N'Admin',
            N'Sarpras',
            N'PHT',
            N'Liturgi',
            N'Bendahara',
            N'Pastor'
          )
      `,
    );
  }

  if (
    targetGroup !== 'SEMUA_UMAT'
    && targetGroup !== 'MAHASISWA'
  ) {
    // Perlindungan tambahan selain validasi schema.
    throw new AppError(
      'ERR-VAL-01',
      'Kelompok penerima belum tersedia',
    );
  }

  return query<RecipientRow>(
    `
      SELECT DISTINCT
        CASE
          WHEN u.is_active = 1 THEN m.user_id
          ELSE NULL
        END AS user_id,

        COALESCE(
          NULLIF(m.email, N''),
          NULLIF(u.email, N'')
        ) AS email,

        m.full_name

      FROM dbo.members m

      LEFT JOIN dbo.users u
        ON u.user_id = m.user_id
       AND u.is_active = 1

      WHERE m.is_deleted = 0
        AND m.status IN (N'AKTIF', N'ALUMNI')

        -- BR-94: wajib memiliki persetujuan khusus notifikasi.
        AND m.notification_consent = 1

        AND (
          NULLIF(m.email, N'') IS NOT NULL
          OR u.user_id IS NOT NULL
        )

        AND (
          @student_only = 0
          OR m.member_category = N'MAHASISWA'
          AND m.status = N'AKTIF'
        )
    `,
    {
      student_only: targetGroup === 'MAHASISWA',
    },
  );
}

// ============================================================
// TEMPLATE
// ============================================================

export async function listTemplates(
  channel?: string,
) {
  return query(
    `
      SELECT
        template_id,
        template_name,
        channel,
        body

      FROM dbo.notification_templates

      WHERE (
        @channel IS NULL
        OR channel = @channel
      )

      ORDER BY template_name ASC
    `,
    {
      channel: channel ?? null,
    },
  );
}

export async function createTemplate(
  input: CreateTemplateInput,
) {
  try {
    const rows = await query(
      `
        INSERT INTO dbo.notification_templates (
          template_name,
          channel,
          body
        )

        OUTPUT
          inserted.template_id,
          inserted.template_name,
          inserted.channel,
          inserted.body

        VALUES (
          @template_name,
          @channel,
          @body
        )
      `,
      input,
    );

    return rows[0];
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        'ERR-DATA-02',
        'Nama templat sudah digunakan',
      );
    }

    throw error;
  }
}

export async function updateTemplate(
  templateId: number,
  input: UpdateTemplateInput,
) {
  const rows = await query(
    `
      UPDATE dbo.notification_templates

      SET
        template_name = COALESCE(@template_name, template_name),
        channel = COALESCE(@channel, channel),
        body = COALESCE(@body, body)

      OUTPUT
        inserted.template_id,
        inserted.template_name,
        inserted.channel,
        inserted.body

      WHERE template_id = @template_id
    `,
    {
      template_id: templateId,
      template_name: input.template_name ?? null,
      channel: input.channel ?? null,
      body: input.body ?? null,
    },
  );

  if (rows.length === 0) {
    throw new AppError(
      'ERR-DATA-01',
      'Templat notifikasi tidak ditemukan',
    );
  }

  return rows[0];
}

// ============================================================
// ANNOUNCEMENT CREATE
// ============================================================

export async function createAnnouncement(
  input: CreateAnnouncementInput,
  user: AuthUser,
  ip?: string,
) {
  const publishAt = parseWibDate(input.publish_at);

  let template: TemplateRow | null = null;

  if (input.template_id !== undefined) {
    const rows = await query<TemplateRow>(
      `
        SELECT
          template_id,
          template_name,
          channel,
          body

        FROM dbo.notification_templates

        WHERE template_id = @template_id
      `,
      { template_id: input.template_id },
    );

    template = rows[0] ?? null;

    if (!template) {
      throw new AppError(
        'ERR-DATA-01',
        'Templat notifikasi tidak ditemukan',
      );
    }

    if (
      template.channel === 'WHATSAPP'
      || !input.channels.includes(
        template.channel as 'APLIKASI' | 'EMAIL',
      )
    ) {
      throw new AppError(
        'ERR-VAL-01',
        'Kanal templat tidak sesuai dengan kanal pengumuman',
      );
    }
  }

  const rows = await withTransaction(
    user,
    ip,
    async (tx) => query<AnnouncementRow>(
      `
        INSERT INTO dbo.announcements (
          title,
          message,
          channel,
          target_group,
          publish_at,
          template_id,
          status,
          created_by
        )

        OUTPUT inserted.*

        VALUES (
          @title,
          @message,
          @channel,
          @target_group,
          @publish_at,
          @template_id,
          N'TERJADWAL',
          @created_by
        )
      `,
      {
        title: input.title,
        message: input.message,
        channel: normalizeChannels(input.channels),
        target_group: input.target_group,
        publish_at: publishAt,
        template_id: input.template_id ?? null,
        created_by: user.id,
      },
      tx,
    ),
  );

  const announcement = rows[0];

  if (!announcement) {
    throw new AppError(
      'ERR-SYS-01',
      'Pengumuman gagal disimpan',
    );
  }

  // Catat ke audit log (tabel announcements tidak punya trigger audit).
  await writeAudit({
    userId: user.id,
    username: user.username,
    action: 'ANNOUNCEMENT_CREATED',
    resourceType: 'announcements',
    resourceId: announcement.announcement_id,
    detail: {
      title: input.title,
      target_group: input.target_group,
      scheduled: publishAt.getTime() > Date.now(),
    },
    ip,
  });

  // Email dan notifikasi diproses setelah transaksi utama commit.
  if (publishAt.getTime() <= Date.now()) {
    await dispatchAnnouncement(announcement.announcement_id);
  }

  return getAnnouncementById(announcement.announcement_id);
}

async function getAnnouncementById(id: string) {
  const rows = await query(
    `
      SELECT
        announcement_id,
        title,
        message,
        channel,
        target_group,
        publish_at,
        template_id,
        status,
        published_at,
        created_by,
        created_at,
        last_error

      FROM dbo.announcements

      WHERE announcement_id = @id
    `,
    { id },
  );

  if (!rows[0]) {
    throw new AppError('ERR-DATA-01');
  }

  return rows[0];
}

// ============================================================
// ANNOUNCEMENT DISPATCH
// FSD-2.38 — Main Flow
// BR-92, BR-93, BR-94
// ============================================================

async function dispatchAnnouncement(
  announcementId: string,
): Promise<void> {
  // Claim satu pengumuman secara atomik.
  // DIPROSES yang tertinggal lebih dari 10 menit dapat dipulihkan.
  const claimed = await query<AnnouncementRow>(
    `
      UPDATE dbo.announcements

      SET
        status = N'DIPROSES',
        processing_at = SYSUTCDATETIME(),
        last_error = NULL

      OUTPUT inserted.*

      WHERE announcement_id = @id
        AND publish_at <= SYSUTCDATETIME()
        AND (
          status = N'TERJADWAL'
          OR (
            status = N'DIPROSES'
            AND processing_at < DATEADD(
              MINUTE,
              -10,
              SYSUTCDATETIME()
            )
          )
        )
    `,
    { id: announcementId },
  );

  const announcement = claimed[0];

  if (!announcement) {
    return;
  }

  try {
    const recipients = await getAnnouncementRecipients(
      announcement.target_group,
    );

    const channels = announcement.channel.split(',');

    const appRecipients = new Map<string, RecipientRow>();
    const emailRecipients = new Map<string, RecipientRow>();

    for (const recipient of recipients) {
      if (
        channels.includes('APLIKASI')
        && recipient.user_id
      ) {
        appRecipients.set(
          recipient.user_id,
          recipient,
        );
      }

      if (
        channels.includes('EMAIL')
        && recipient.email?.trim()
      ) {
        emailRecipients.set(
          recipient.email.trim().toLowerCase(),
          recipient,
        );
      }
    }

    const totalRecipients =
      appRecipients.size + emailRecipients.size;

    if (totalRecipients === 0
        && announcement.target_group !== 'PUBLIK'
    ) {
      await query(
        `
          UPDATE dbo.announcements

          SET
            status = N'GAGAL',
            processing_at = NULL,
            last_error = N'Tidak ada penerima yang memenuhi persyaratan'

          WHERE announcement_id = @id
        `,
        { id: announcementId },
      );

      return;
    }

    let templateBody: string | null = null;

    if (announcement.template_id) {
      const templates = await query<TemplateRow>(
        `
          SELECT
            template_id,
            template_name,
            channel,
            body

          FROM dbo.notification_templates

          WHERE template_id = @template_id
        `,
        { template_id: announcement.template_id },
      );

      templateBody = templates[0]?.body ?? null;
    }

    // Semua notifikasi aplikasi dan log email dibuat dalam transaksi.
    // Pengiriman SMTP dilakukan setelah transaksi ini commit.
    await withTransaction(
      undefined,
      undefined,
      async (tx) => {
        for (const [userId, recipient] of appRecipients) {
          const existing = await query<NotificationLogRow>(
            `
              SELECT TOP (1) log_id

              FROM dbo.notification_logs WITH (UPDLOCK, HOLDLOCK)

              WHERE announcement_id = @announcement_id
                AND recipient = @recipient
                AND channel = N'APLIKASI'
            `,
            {
              announcement_id: announcementId,
              recipient: userId,
            },
            tx,
          );

          if (existing.length > 0) {
            continue;
          }

          const message = fillBody(
            templateBody ?? announcement.message,
            recipient.full_name,
          );

          const notifications = await query<{
            notification_id: string;
          }>(
            `
              INSERT INTO dbo.notifications (
                recipient_user_id,
                recipient_email,
                type,
                title,
                message,
                channel,
                related_id,
                sent_at
              )

              OUTPUT inserted.notification_id

              VALUES (
                @user_id,
                @email,
                N'ANNOUNCEMENT',
                @title,
                @message,
                N'APLIKASI',
                @announcement_id,
                SYSUTCDATETIME()
              )
            `,
            {
              user_id: userId,
              email: recipient.email,
              title: announcement.title,
              message,
              announcement_id: announcementId,
            },
            tx,
          );

          const notificationId =
            notifications[0]?.notification_id;

          if (notificationId) {
            await query(
              `
                INSERT INTO dbo.notification_logs (
                  notification_id,
                  announcement_id,
                  recipient,
                  channel,
                  status,
                  attempts,
                  sent_at
                )

                VALUES (
                  @notification_id,
                  @announcement_id,
                  @recipient,
                  N'APLIKASI',
                  N'SENT',
                  1,
                  SYSUTCDATETIME()
                )
              `,
              {
                notification_id: notificationId,
                announcement_id: announcementId,
                recipient: userId,
              },
              tx,
            );
          }
        }

        for (const [email, recipient] of emailRecipients) {
          const existing = await query<NotificationLogRow>(
            `
              SELECT TOP (1) log_id

              FROM dbo.notification_logs WITH (UPDLOCK, HOLDLOCK)

              WHERE announcement_id = @announcement_id
                AND recipient = @recipient
                AND channel = N'EMAIL'
            `,
            {
              announcement_id: announcementId,
              recipient: email,
            },
            tx,
          );

          if (existing.length > 0) {
            continue;
          }

          const message = fillBody(
            templateBody ?? announcement.message,
            recipient.full_name,
          );

          await query(
            `
              INSERT INTO dbo.notification_logs (
                announcement_id,
                recipient,
                channel,
                subject,
                body,
                status,
                attempts
              )

              VALUES (
                @announcement_id,
                @recipient,
                N'EMAIL',
                @subject,
                @body,
                N'PENDING',
                0
              )
            `,
            {
              announcement_id: announcementId,
              recipient: email,
              subject: announcement.title,
              body: emailHtml(announcement.title, message),
            },
            tx,
          );
        }
      },
    );

    // SMTP dilakukan setelah log PENDING tersimpan.
    const emailLogs = await query<{ log_id: string }>(
      `
        SELECT log_id

        FROM dbo.notification_logs

        WHERE announcement_id = @announcement_id
          AND channel = N'EMAIL'
          AND status IN (N'PENDING', N'FAILED')
          AND attempts < 3
      `,
      { announcement_id: announcementId },
    );

    if (emailDevMode()) {
      await query(
        `
          UPDATE dbo.notification_logs

          SET
            status = N'FAILED',
            last_error = N'SMTP belum dikonfigurasi',
            attempts = 0

          WHERE announcement_id = @announcement_id
            AND channel = N'EMAIL'
            AND status = N'PENDING'
        `,
        { announcement_id: announcementId },
      );
    } else {
      for (const log of emailLogs) {
        await deliverEmailLog(log.log_id);
      }
    }

    // TERBIT berarti pengumuman sudah dipublikasikan.
    // Kegagalan email tetap tercatat di notification_logs
    // dan diproses kembali oleh retry scheduler.
    await query(
      `
        UPDATE dbo.announcements

        SET
          status = N'TERBIT',
          published_at = SYSUTCDATETIME(),
          processing_at = NULL,
          last_error = NULL

        WHERE announcement_id = @id
      `,
      { id: announcementId },
    );
  } catch (error) {
    await query(
      `
        UPDATE dbo.announcements

        SET
          status = N'GAGAL',
          processing_at = NULL,
          last_error = @error

        WHERE announcement_id = @id
      `,
      {
        id: announcementId,
        error: String(
          error instanceof Error
            ? error.message
            : error,
        ).slice(0, 255),
      },
    );

    console.error(
      `[announcement] gagal memproses ${announcementId}`,
      error,
    );
  }
}

/**
 * Digunakan oleh modul liturgi setelah transaksi publikasi
 * jadwal berhasil commit.
 */
export async function publishAnnouncementNow(
  announcementId: string,
): Promise<void> {
  await dispatchAnnouncement(announcementId);
}

// ============================================================
// SCHEDULER — PENGUMUMAN TERJADWAL
// ============================================================

export async function publishDueAnnouncements(): Promise<number> {
  const due = await query<{ announcement_id: string }>(
    `
      SELECT TOP (20)
        announcement_id

      FROM dbo.announcements

      WHERE (
        status = N'TERJADWAL'
        AND publish_at <= SYSUTCDATETIME()
      )
      OR (
        status = N'DIPROSES'
        AND processing_at < DATEADD(
          MINUTE,
          -10,
          SYSUTCDATETIME()
        )
      )

      ORDER BY publish_at ASC
    `,
  );

  for (const item of due) {
    await dispatchAnnouncement(item.announcement_id);
  }

  return due.length;
}

// ============================================================
// PUBLIC ANNOUNCEMENTS
// GET /announcements
// ============================================================

export async function listPublicAnnouncements(
  input: AnnouncementsQuery,
) {
  // Tidak bergantung pada cron: pengumuman yang jamnya sudah lewat diterbitkan saat daftar dibuka
  try {
    await publishDueAnnouncements();
  } catch {
    /* kegagalan penerbitan tidak boleh menggagalkan tampilan daftar */
  }

  const counts = await query<{ total: number }>(
    `
      SELECT COUNT_BIG(*) AS total

      FROM dbo.announcements

      WHERE status = N'TERBIT'
        AND publish_at <= SYSUTCDATETIME()
    `,
  );

  const rows = await query(
    `
      SELECT
        announcement_id,
        title,
        message,
        publish_at,
        published_at

      FROM dbo.announcements

      WHERE status = N'TERBIT'
        AND publish_at <= SYSUTCDATETIME()

      ORDER BY publish_at DESC, announcement_id DESC

      OFFSET @offset ROWS
      FETCH NEXT @limit ROWS ONLY
    `,
    {
      offset: (input.page - 1) * input.per_page,
      limit: input.per_page,
    },
  );

  return {
    rows,
    total: Number(counts[0]?.total ?? 0),
  };
}

// ============================================================
// NOTIFICATION LOGS
// GET /notification-logs
// ============================================================

export async function listNotificationLogs(
  input: NotificationLogsQuery,
) {
  const conditions: string[] = [];
  const params: Record<string, unknown> = {
    offset: (input.page - 1) * input.per_page,
    limit: input.per_page,
  };

  if (input.announcement_id) {
    conditions.push('nl.announcement_id = @announcement_id');
    params.announcement_id = input.announcement_id;
  }

  if (input.channel) {
    conditions.push('nl.channel = @channel');
    params.channel = input.channel;
  }

  if (input.status) {
    conditions.push('nl.status = @status');
    params.status = input.status;
  }

  if (input.date_from) {
    conditions.push('nl.created_at >= @date_from');
    params.date_from = new Date(
        `${input.date_from}T00:00:00+07:00`,
    );
  }

  if (input.date_to) {
    conditions.push('nl.created_at < DATEADD(DAY, 1, @date_to)');
    params.date_to = new Date(
        `${input.date_to}T00:00:00+07:00`,
    );
  }

  const where = conditions.length
    ? `WHERE ${conditions.join(' AND ')}`
    : '';

  const counts = await query<{ total: number }>(
    `
      SELECT COUNT_BIG(*) AS total

      FROM dbo.notification_logs nl

      ${where}
    `,
    params,
  );

  const rows = await query(
    `
      SELECT
        nl.log_id,
        nl.notification_id,
        nl.announcement_id,
        a.title AS announcement_title,
        COALESCE(u.full_name, nl.recipient) AS recipient,
        nl.channel,
        nl.subject,
        nl.status,
        nl.attempts,
        nl.last_error,
        nl.sent_at,
        nl.created_at

      FROM dbo.notification_logs nl

      LEFT JOIN dbo.announcements a
        ON a.announcement_id = nl.announcement_id

      LEFT JOIN dbo.users u
        ON nl.channel = 'APLIKASI'
        AND nl.recipient = CONVERT(NVARCHAR(36), u.user_id)

      ${where}

      ORDER BY nl.created_at DESC, nl.log_id DESC

      OFFSET @offset ROWS
      FETCH NEXT @limit ROWS ONLY
    `,
    params,
  );

  return {
    rows,
    total: Number(counts[0]?.total ?? 0),
  };
}

export async function getMemberNotificationConsent(
  memberId: string,
  user: AuthUser,
) {
  const isManager = user.roles.some((role) =>
    ['Admin', 'PHT', 'Pastor'].includes(role),
  );

  const rows = await query(
    `
      SELECT
        member_id,
        notification_consent,
        notification_consent_updated_at

      FROM dbo.members

      WHERE member_id = @member_id
        AND is_deleted = 0
        AND (
          @is_manager = 1
          OR user_id = @user_id
        )
    `,
    {
      member_id: memberId,
      is_manager: isManager,
      user_id: user.id,
    },
  );

  if (rows.length > 0) {
    return rows[0];
  }

  const exists = await query(
    `
      SELECT member_id

      FROM dbo.members

      WHERE member_id = @member_id
        AND is_deleted = 0
    `,
    { member_id: memberId },
  );

  if (exists.length === 0) {
    throw new AppError('ERR-DATA-01', 'Data umat tidak ditemukan');
  }

  throw new AppError(
    'ERR-AUTH-03',
    'Tidak memiliki hak untuk melihat persetujuan notifikasi',
  );
}

// ============================================================
// MEMBER NOTIFICATION CONSENT
// BR-94
// ============================================================

export async function updateMemberNotificationConsent(
  memberId: string,
  consent: boolean,
  user: AuthUser,
  ip?: string,
) {
  const isManager = user.roles.some((role) =>
    ['Admin', 'PHT', 'Pastor'].includes(role),
  );

  const rows = await withTransaction(
    user,
    ip,
    async (tx) => query(
      `
        UPDATE dbo.members

        SET
          notification_consent = @consent,
          notification_consent_updated_at = SYSUTCDATETIME()

        OUTPUT
          inserted.member_id,
          inserted.notification_consent,
          inserted.notification_consent_updated_at

        WHERE member_id = @member_id
          AND is_deleted = 0
          AND (
            @is_manager = 1
            OR user_id = @user_id
          )
      `,
      {
        member_id: memberId,
        consent,
        is_manager: isManager,
        user_id: user.id,
      },
      tx,
    ),
  );

  if (rows.length > 0) {
    return rows[0];
  }

  const exists = await query(
    `
      SELECT member_id

      FROM dbo.members

      WHERE member_id = @member_id
        AND is_deleted = 0
    `,
    { member_id: memberId },
  );

  if (exists.length === 0) {
    throw new AppError(
      'ERR-DATA-01',
      'Data umat tidak ditemukan',
    );
  }

  throw new AppError(
    'ERR-AUTH-03',
    'Tidak memiliki hak untuk mengubah persetujuan notifikasi',
  );
}

// ============================================================
// KELOLA PENGUMUMAN: daftar, edit, batalkan (soft delete — tidak ada hapus permanen)
// ============================================================

export async function listManagedAnnouncements(input: ManageAnnouncementsQuery) {
  const where = input.status ? 'WHERE status = @status' : '';
  const params = { status: input.status ?? null, offset: (input.page - 1) * input.per_page, limit: input.per_page };
  const [count, rows] = await Promise.all([
    query<{ total: number }>(`SELECT COUNT_BIG(*) AS total FROM dbo.announcements ${where}`, params),
    query(
      `SELECT announcement_id, title, message, channel, target_group, publish_at, published_at, status, created_at
       FROM dbo.announcements ${where}
       ORDER BY CASE WHEN status = N'TERJADWAL' THEN 0 ELSE 1 END, publish_at DESC, announcement_id DESC
       OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
      params,
    ),
  ]);
  return { rows, total: Number(count[0]?.total ?? 0) };
}

/** Hanya pengumuman TERJADWAL yang boleh diubah (yang sudah diproses/terbit tidak). */
export async function updateAnnouncement(id: string, input: UpdateAnnouncementInput, user: AuthUser, ip?: string) {
  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  if (input.title !== undefined) { sets.push('title = @title'); params.title = input.title; }
  if (input.message !== undefined) { sets.push('message = @message'); params.message = input.message; }
  if (input.channels !== undefined) { sets.push('channel = @channel'); params.channel = normalizeChannels(input.channels); }
  if (input.target_group !== undefined) { sets.push('target_group = @tg'); params.tg = input.target_group; }
  if (input.publish_at !== undefined) {
    const at = parseWibDate(input.publish_at);
    if (at.getTime() <= Date.now()) throw new AppError('ERR-VAL-04', 'Jadwal terbit harus di masa depan');
    sets.push('publish_at = @at');
    params.at = at;
  }
  const rows = await withTransaction(user, ip, (tx) =>
    query<AnnouncementRow>(`UPDATE dbo.announcements SET ${sets.join(', ')} OUTPUT inserted.* WHERE announcement_id = @id AND status = N'TERJADWAL'`, params, tx),
  );
  if (!rows[0]) throw new AppError('ERR-DATA-03', 'Pengumuman tidak ditemukan atau sudah diproses sehingga tidak dapat diubah');
  await writeAudit({ userId: user.id, username: user.username, action: 'ANNOUNCEMENT_UPDATED', resourceType: 'announcements', resourceId: id, detail: { fields: Object.keys(input) }, ip });
  return rows[0];
}

export async function cancelAnnouncement(id: string, user: AuthUser, ip?: string) {
  const rows = await withTransaction(user, ip, (tx) =>
    query<AnnouncementRow>(`UPDATE dbo.announcements SET status = N'DIBATALKAN' OUTPUT inserted.* WHERE announcement_id = @id AND status = N'TERJADWAL'`, { id }, tx),
  );
  if (!rows[0]) throw new AppError('ERR-DATA-03', 'Pengumuman tidak ditemukan atau sudah diproses sehingga tidak dapat dibatalkan');
  await writeAudit({ userId: user.id, username: user.username, action: 'ANNOUNCEMENT_CANCELLED', resourceType: 'announcements', resourceId: id, detail: {}, ip });
  return rows[0];
}
