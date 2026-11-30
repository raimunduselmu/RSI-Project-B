// FSD-2.21 — Pengiriman email dan retry.
// BR-49, BR-93, BR-113.

import { env } from '../config/env.js';
import { query } from './sql.js';
import { sendMail } from './mailer.js';

interface EmailLogRow {
  log_id: string;
  recipient: string;
  subject: string | null;
  body: string | null;
}

export const emailDevMode = () =>
  !env.SMTP_USER || !env.SMTP_PASS;

/**
 * Mengambil satu log secara atomik.
 *
 * attempts bertambah saat log berhasil dikunci.
 * locked_at mencegah worker lain mengirim log yang sama.
 * Lock kedaluwarsa setelah 10 menit agar proses yang mati
 * tidak meninggalkan log terkunci selamanya.
 */
export async function deliverEmailLog(logId: string): Promise<boolean> {
  if (emailDevMode()) {
    return false;
  }

  const claimed = await query<EmailLogRow>(
    `
      UPDATE dbo.notification_logs

      SET
        attempts = attempts + 1,
        locked_at = SYSUTCDATETIME()

      OUTPUT
        inserted.log_id,
        inserted.recipient,
        inserted.subject,
        inserted.body

      WHERE log_id = @log_id
        AND channel = N'EMAIL'
        AND status IN (N'PENDING', N'FAILED')
        AND attempts < 3
        AND (
          locked_at IS NULL
          OR locked_at < DATEADD(
            MINUTE,
            -10,
            SYSUTCDATETIME()
          )
        )
    `,
    { log_id: logId },
  );

  const log = claimed[0];

  if (!log) {
    return false;
  }

  try {
    if (!log.recipient?.trim()) {
      throw new Error('Alamat email penerima kosong');
    }

    await sendMail({
      to: log.recipient,
      subject: log.subject ?? '(tanpa judul)',
      html: log.body ?? '',
    });

    await query(
      `
        UPDATE dbo.notification_logs

        SET
          status = N'SENT',
          sent_at = SYSUTCDATETIME(),
          last_error = NULL,
          locked_at = NULL

        WHERE log_id = @log_id
      `,
      { log_id: logId },
    );

    return true;
  } catch (error) {
    await query(
      `
        UPDATE dbo.notification_logs

        SET
          status = N'FAILED',
          last_error = @error,
          locked_at = NULL

        WHERE log_id = @log_id
      `,
      {
        log_id: logId,
        error: String(
          error instanceof Error
            ? error.message
            : error,
        ).slice(0, 255),
      },
    );

    return false;
  }
}