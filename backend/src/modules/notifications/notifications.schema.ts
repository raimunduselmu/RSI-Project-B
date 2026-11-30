// FSD-2.21 — Daftar dan pembaruan notifikasi aplikasi.

import { z } from 'zod';

export const listNotificationQuery = z.object({
  unread: z.enum(['true', 'false']).optional(),

  page: z.coerce.number()
    .int()
    .min(1)
    .default(1),

  per_page: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(15),
});

export const idParam = z.object({
  id: z.string().uuid('ID notifikasi tidak valid'),
});

export type ListNotificationQuery =
  z.infer<typeof listNotificationQuery>;