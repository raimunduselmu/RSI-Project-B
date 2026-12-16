// FSD-2.38 — Controller pengumuman, templat, dan log.
// FSD-2.21 — Persetujuan notifikasi.

import { asyncHandler } from '../../lib/asyncHandler.js';
import { created, ok, paginated } from '../../lib/response.js';

import type {
  ManageAnnouncementsQuery,
  UpdateAnnouncementInput,
  AnnouncementsQuery,
  CreateAnnouncementInput,
  CreateTemplateInput,
  NotificationLogsQuery,
  UpdateTemplateInput,
} from './communications.schema.js';

import * as service from './communications.service.js';

// GET /announcements — Public
export const listPublicAnnouncements = asyncHandler(
  async (req, res) => {
    const filters =
      req.query as unknown as AnnouncementsQuery;

    const result = await service.listPublicAnnouncements(filters);

    return paginated(
      res,
      result.rows,
      filters.page,
      filters.per_page,
      result.total,
    );
  },
);

// POST /announcements
export const createAnnouncement = asyncHandler(
  async (req, res) => {
    const announcement = await service.createAnnouncement(
      req.body as CreateAnnouncementInput,
      req.user!,
      req.ip,
    );

    return created(
      res,
      announcement,
      announcement.status === 'TERJADWAL'
        ? 'Pengumuman berhasil dijadwalkan'
        : announcement.status === 'TERBIT'
            ? 'Pengumuman berhasil diterbitkan'
            : 'Pengumuman tersimpan, tetapi gagal diterbitkan. Periksa status dan log sistem.',
    );
  },
);

// GET /notification-templates
export const listTemplates = asyncHandler(
  async (req, res) => {
    const channel = req.query.channel as string | undefined;

    return ok(
      res,
      await service.listTemplates(channel),
    );
  },
);

// POST /notification-templates
export const createTemplate = asyncHandler(
  async (req, res) => {
    const template = await service.createTemplate(
      req.body as CreateTemplateInput,
    );

    return created(
      res,
      template,
      'Templat notifikasi berhasil ditambahkan',
    );
  },
);

// PATCH /notification-templates/:id
export const updateTemplate = asyncHandler(
  async (req, res) => {
    const template = await service.updateTemplate(
      Number(req.params.id),
      req.body as UpdateTemplateInput,
    );

    return ok(
      res,
      template,
      'Templat notifikasi berhasil diperbarui',
    );
  },
);

// GET /notification-logs
export const listNotificationLogs = asyncHandler(
  async (req, res) => {
    const filters =
      req.query as unknown as NotificationLogsQuery;

    const result = await service.listNotificationLogs(filters);

    return paginated(
      res,
      result.rows,
      filters.page,
      filters.per_page,
      result.total,
    );
  },
);

export const getNotificationConsent = asyncHandler(
  async (req, res) => {
    const result = await service.getMemberNotificationConsent(
      req.params.id,
      req.user!,
    );

    return ok(
      res,
      result,
      'Status persetujuan notifikasi berhasil diperoleh',
    );
  },
);

// PATCH /members/:id/notification-consent
export const updateNotificationConsent = asyncHandler(
  async (req, res) => {
    const result =
      await service.updateMemberNotificationConsent(
        req.params.id,
        req.body.notification_consent,
        req.user!,
        req.ip,
      );

    return ok(
      res,
      result,
      'Persetujuan notifikasi berhasil diperbarui',
    );
  },
);

// GET /announcements/manage — daftar semua status (pengelola)
export const listManagedAnnouncements = asyncHandler(async (req, res) => {
  const q = req.query as unknown as ManageAnnouncementsQuery;
  const result = await service.listManagedAnnouncements(q);
  return paginated(res, result.rows, q.page, q.per_page, result.total);
});

// PATCH /announcements/:id — edit selama TERJADWAL
export const updateAnnouncement = asyncHandler(async (req, res) =>
  ok(res, await service.updateAnnouncement(req.params.id, req.body as UpdateAnnouncementInput, req.user!, req.ip), 'Pengumuman diperbarui'));

// POST /announcements/:id/cancel — batalkan selama TERJADWAL
export const cancelAnnouncement = asyncHandler(async (req, res) =>
  ok(res, await service.cancelAnnouncement(req.params.id, req.user!, req.ip), 'Pengumuman dibatalkan'));
