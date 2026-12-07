// FSD-2.21 — Notifikasi aplikasi milik sendiri.

import { AppError } from '../../lib/AppError.js';
import { query } from '../../lib/sql.js';
import { publishDueAnnouncements } from '../communications/communications.service.js';

export async function listMine(
  userId: string,
  unreadOnly: boolean,
  page: number,
  perPage: number,
) {
  // Pengumuman terjadwal yang jamnya sudah lewat diterbitkan di sini juga, agar muncul di lonceng pengguna
  // tanpa menunggu cron harian (Vercel hanya menjalankan cron sekali sehari).
  try {
    await publishDueAnnouncements();
  } catch {
    /* kegagalan penerbitan tidak boleh menggagalkan daftar notifikasi */
  }

  const where = `
    recipient_user_id = @user_id
    AND channel = N'APLIKASI'
    ${unreadOnly ? 'AND is_read = 0' : ''}
  `;

  const counts = await query<{ total: number }>(
    `
      SELECT COUNT_BIG(*) AS total

      FROM dbo.notifications

      WHERE ${where}
    `,
    { user_id: userId },
  );

  const rows = await query(
    `
      SELECT
        notification_id,
        type,
        title,
        message,
        related_id,
        is_read,
        created_at

      FROM dbo.notifications

      WHERE ${where}

      ORDER BY created_at DESC, notification_id DESC

      OFFSET @offset ROWS
      FETCH NEXT @limit ROWS ONLY
    `,
    {
      user_id: userId,
      offset: (page - 1) * perPage,
      limit: perPage,
    },
  );

  const unreadRows = await query<{ unread: number }>(
    `
      SELECT COUNT_BIG(*) AS unread

      FROM dbo.notifications

      WHERE recipient_user_id = @user_id
        AND channel = N'APLIKASI'
        AND is_read = 0
    `,
    { user_id: userId },
  );

  return {
    rows,
    total: Number(counts[0]?.total ?? 0),
    unread: Number(unreadRows[0]?.unread ?? 0),
  };
}

export async function markRead(
  id: string,
  userId: string,
) {
  const rows = await query(
    `
      UPDATE dbo.notifications

      SET is_read = 1

      OUTPUT inserted.notification_id

      WHERE notification_id = @id
        AND recipient_user_id = @user_id
        AND channel = N'APLIKASI'
    `,
    {
      id,
      user_id: userId,
    },
  );

  if (rows.length === 0) {
    throw new AppError(
      'ERR-DATA-01',
      'Notifikasi tidak ditemukan',
    );
  }
}

export async function markAllRead(userId: string) {
  await query(
    `
      UPDATE dbo.notifications

      SET is_read = 1

      WHERE recipient_user_id = @user_id
        AND channel = N'APLIKASI'
        AND is_read = 0
    `,
    { user_id: userId },
  );
}