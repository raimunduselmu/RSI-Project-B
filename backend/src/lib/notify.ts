// FSD-2.21 — Notifikasi aplikasi dan email.
// BR-48, BR-49, BR-113.

import { env } from '../config/env.js';
import type { RoleName } from '../config/constants.js';

import { officerNotice } from './emailTemplates.js';
import { query } from './sql.js';
import {
  deliverEmailLog,
  emailDevMode,
} from './emailDelivery.js';

export interface EmailInput {
  to: string;
  subject: string;
  html: string;
}

export interface AppNotice {
  type: string;
  title: string;
  message: string;
  relatedId?: string | null;
}

/**
 * Membuat log terlebih dahulu, kemudian mengirim email.
 *
 * Email tidak pernah menggagalkan transaksi bisnis utama.
 * Fungsi ini harus dipanggil setelah transaksi utama commit.
 */
export async function sendEmailLogged({
  to,
  subject,
  html,
}: EmailInput): Promise<void> {
  try {
    const rows = await query<{ log_id: string }>(
      `
        INSERT INTO dbo.notification_logs (
          recipient,
          channel,
          subject,
          body,
          status,
          attempts
        )

        OUTPUT inserted.log_id

        VALUES (
          @recipient,
          N'EMAIL',
          @subject,
          @body,
          N'PENDING',
          0
        )
      `,
      {
        recipient: to.trim(),
        subject,
        body: html,
      },
    );

    const logId = rows[0]?.log_id;

    if (!logId) {
      console.error('[email] log tidak berhasil dibuat');
      return;
    }

    // SMTP belum dikonfigurasi:
    // simpan FAILED dengan attempts 0 agar bisa dicoba
    // setelah konfigurasi SMTP tersedia.
    if (emailDevMode()) {
      await query(
        `
          UPDATE dbo.notification_logs

          SET
            status = N'FAILED',
            last_error = N'SMTP belum dikonfigurasi',
            attempts = 0

          WHERE log_id = @log_id
        `,
        { log_id: logId },
      );

      console.log(`[email:dev] log ${logId} ke ${to}`);
      return;
    }

    await deliverEmailLog(logId);
  } catch (error) {
    // Jangan pernah melempar error ke transaksi utama.
    console.error('[email] gagal mencatat atau mengirim email', error);
  }
}

/**
 * Membuat notifikasi aplikasi untuk pengguna aktif.
 * Jika email tersedia, sistem juga mengirim salinan email.
 */
export async function notifyUsers(
  userIds: string[],
  notice: AppNotice,
): Promise<void> {
  const ids = [...new Set(userIds)].filter(Boolean);

  if (ids.length === 0) {
    return;
  }

  const params: Record<string, unknown> = {};

  ids.forEach((id, index) => {
    params[`u${index}`] = id;
  });

  try {
    const users = await query<{
      user_id: string;
      email: string | null;
    }>(
      `
        SELECT
          user_id,
          email

        FROM dbo.users

        WHERE is_active = 1
          AND user_id IN (
            ${ids.map((_, index) => `@u${index}`).join(',')}
          )
      `,
      params,
    );

    for (const user of users) {
      try {
        let inserted: { notification_id: string }[] = [];

        if (
          notice.type === 'MAINTENANCE_DUE'
          && notice.relatedId
        ) {
          // BR-48:
          // Satu jadwal pemeliharaan tidak boleh menghasilkan
          // notifikasi lebih dari satu kali per hari per user.
          inserted = await query<{ notification_id: string }>(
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

              SELECT
                @uid,
                @email,
                @type,
                @title,
                @message,
                N'APLIKASI',
                @related_id,
                SYSUTCDATETIME()

              WHERE NOT EXISTS (
                SELECT 1

                FROM dbo.notifications WITH (UPDLOCK, HOLDLOCK)

                WHERE recipient_user_id = @uid
                  AND type = @type
                  AND related_id = @related_id
                  AND CAST(
                    DATEADD(HOUR, 7, created_at)
                    AS DATE
                  ) = CAST(
                    DATEADD(HOUR, 7, SYSUTCDATETIME())
                    AS DATE
                  )
              )
            `,
            {
              uid: user.user_id,
              email: user.email,
              type: notice.type,
              title: notice.title,
              message: notice.message,
              related_id: notice.relatedId,
            },
          );
        } else {
          inserted = await query<{ notification_id: string }>(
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
                @uid,
                @email,
                @type,
                @title,
                @message,
                N'APLIKASI',
                @related_id,
                SYSUTCDATETIME()
              )
            `,
            {
              uid: user.user_id,
              email: user.email,
              type: notice.type,
              title: notice.title,
              message: notice.message,
              related_id: notice.relatedId ?? null,
            },
          );
        }

        // Bila notifikasi pemeliharaan sudah pernah dibuat
        // hari ini, email juga tidak dikirim ulang.
        if (
          inserted.length > 0
          && user.email?.trim()
        ) {
          const mail = officerNotice(
            notice.title,
            notice.message,
            env.APP_URL || undefined,
          );

          await sendEmailLogged({
            to: user.email.trim(),
            ...mail,
          });
        }
      } catch (error) {
        // Kesalahan satu penerima tidak menghentikan penerima lain.
        console.error(
          `[notify] gagal memproses user ${user.user_id}`,
          error,
        );
      }
    }
  } catch (error) {
    console.error('[notify] gagal mengambil penerima', error);
  }
}

/**
 * Mengirim notifikasi ke semua pengguna aktif yang mempunyai
 * salah satu role yang diminta.
 *
 * Admin tidak otomatis ikut, sesuai pola notifyRoles sebelumnya.
 */
export async function notifyRoles(
  roles: RoleName[],
  notice: AppNotice,
  exceptUserId?: string,
): Promise<void> {
  if (roles.length === 0) {
    return;
  }

  const params: Record<string, unknown> = {};

  roles.forEach((role, index) => {
    params[`r${index}`] = role;
  });

  try {
    const rows = await query<{ user_id: string }>(
      `
        SELECT DISTINCT ur.user_id

        FROM dbo.user_roles ur

        INNER JOIN dbo.roles r
          ON r.role_id = ur.role_id

        INNER JOIN dbo.users u
          ON u.user_id = ur.user_id

        WHERE ur.revoked_at IS NULL
          AND u.is_active = 1
          AND r.role_name IN (
            ${roles.map((_, index) => `@r${index}`).join(',')}
          )
      `,
      params,
    );

    await notifyUsers(
      rows
        .map((row) => row.user_id)
        .filter((id) => id !== exceptUserId),
      notice,
    );
  } catch (error) {
    console.error('[notify] gagal mencari penerima role', error);
  }
}