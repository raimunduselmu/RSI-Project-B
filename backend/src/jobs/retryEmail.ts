// FSD-2.21 — Retry email FAILED/PENDING.
// BR-49 dan BR-113.
// Maksimal 3 percobaan.

import { query } from '../lib/sql.js';
import {
  deliverEmailLog,
  emailDevMode,
} from '../lib/emailDelivery.js';

export async function retryFailedEmails(): Promise<number> {
  if (emailDevMode()) {
    return 0;
  }

  const logs = await query<{ log_id: string }>(
    `
      SELECT TOP (20)
        log_id

      FROM dbo.notification_logs

      WHERE channel = N'EMAIL'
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

      ORDER BY created_at ASC
    `,
  );

  let processed = 0;

  for (const log of logs) {
    // Penguncian sesungguhnya dilakukan secara atomik
    // di deliverEmailLog(), bukan pada SELECT di atas.
    const attempted = await deliverEmailLog(log.log_id);

    if (attempted) {
      processed++;
    }
  }

  return processed;
}