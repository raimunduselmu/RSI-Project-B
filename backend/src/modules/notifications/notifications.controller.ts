// FSD-2.21 — Controller notifikasi aplikasi.

import { asyncHandler } from '../../lib/asyncHandler.js';
import { ok } from '../../lib/response.js';

import type {
  ListNotificationQuery,
} from './notifications.schema.js';

import * as service from './notifications.service.js';

/** GET /notifications — Notifikasi milik pengguna sendiri */
export const list = asyncHandler(async (req, res) => {
  const filters =
    req.query as unknown as ListNotificationQuery;

  const result = await service.listMine(
    req.user!.id,
    filters.unread === 'true',
    filters.page,
    filters.per_page,
  );

  return ok(
    res,
    result.rows,
    undefined,
    {
      current_page: filters.page,
      per_page: filters.per_page,
      total: result.total,
      last_page: Math.max(
        1,
        Math.ceil(result.total / filters.per_page),
      ),
      unread: result.unread,
    },
  );
});

/** PATCH /notifications/:id/read */
export const updateByIdRead = asyncHandler(async (req, res) => {
  await service.markRead(
    req.params.id,
    req.user!.id,
  );

  return ok(
    res,
    null,
    'Notifikasi ditandai dibaca',
  );
});

/** POST /notifications/read-all */
export const postReadAll = asyncHandler(async (req, res) => {
  await service.markAllRead(req.user!.id);

  return ok(
    res,
    null,
    'Semua notifikasi ditandai dibaca',
  );
});