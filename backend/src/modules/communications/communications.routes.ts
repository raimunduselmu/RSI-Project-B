// ============================================================
// PACKAGE 7 — COMMUNICATION ROUTES
//
// FSD-2.21
// FSD-2.38
// BR-48, BR-49, BR-92, BR-93, BR-94, BR-113
// ============================================================

import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import * as c from './communications.controller.js';

import {
  announcementsQuerySchema,
  announcementIdParamSchema,
  manageAnnouncementsQuerySchema,
  updateAnnouncementSchema,
  createAnnouncementSchema,
  createTemplateSchema,
  updateTemplateSchema,
  templateIdParamSchema,
  notificationLogsQuerySchema,
  notificationConsentParamSchema,
  notificationConsentSchema,
  listTemplatesQuerySchema,
} from './communications.schema.js';

export const communicationsRoutes = Router();

const authed = [
  requireAuth,
  enforcePasswordChange,
];

// Admin otomatis diizinkan oleh requireRole.
const announcementManagers = [
  ...authed,
  requireRole('Sarpras', 'PHT', 'Liturgi'),
];

const templateReaders = [
  ...authed,
  requireRole('Sarpras', 'PHT', 'Liturgi'),
];

const logReaders = [
  ...authed,
  requireRole('Sarpras', 'PHT', 'Liturgi'),
];

// ============================================================
// FSD-2.38 — PUBLIC ANNOUNCEMENTS
// ============================================================

communicationsRoutes.get(
  '/announcements',
  validate(announcementsQuerySchema, 'query'),
  c.listPublicAnnouncements,
);

// Kelola: daftar semua status, edit, dan batalkan (rute statis /manage sebelum /:id)
communicationsRoutes.get('/announcements/manage', ...announcementManagers, validate(manageAnnouncementsQuerySchema, 'query'), c.listManagedAnnouncements);
communicationsRoutes.patch('/announcements/:id', ...announcementManagers, validate(announcementIdParamSchema, 'params'), validate(updateAnnouncementSchema, 'body'), c.updateAnnouncement);
communicationsRoutes.post('/announcements/:id/cancel', ...announcementManagers, validate(announcementIdParamSchema, 'params'), c.cancelAnnouncement);

// ============================================================
// FSD-2.38 — CREATE ANNOUNCEMENT
// ============================================================

communicationsRoutes.post(
  '/announcements',
  ...announcementManagers,
  validate(createAnnouncementSchema, 'body'),
  c.createAnnouncement,
);

// ============================================================
// FSD-2.38 — NOTIFICATION TEMPLATES
// ============================================================

communicationsRoutes.get(
  '/notification-templates',
  ...templateReaders,
  validate(listTemplatesQuerySchema, 'query'),
  c.listTemplates,
);

communicationsRoutes.post(
  '/notification-templates',
  ...authed,
  requireRole('Admin'),
  validate(createTemplateSchema, 'body'),
  c.createTemplate,
);

communicationsRoutes.patch(
  '/notification-templates/:id',
  ...authed,
  requireRole('Admin'),
  validate(templateIdParamSchema, 'params'),
  validate(updateTemplateSchema, 'body'),
  c.updateTemplate,
);

// ============================================================
// FSD-2.38 — NOTIFICATION LOGS
// ============================================================

communicationsRoutes.get(
  '/notification-logs',
  ...logReaders,
  validate(notificationLogsQuerySchema, 'query'),
  c.listNotificationLogs,
);

communicationsRoutes.get(
  '/members/:id/notification-consent',
  ...authed,
  validate(notificationConsentParamSchema, 'params'),
  c.getNotificationConsent,
);

// ============================================================
// FSD-2.21 / BR-94 — MEMBER NOTIFICATION CONSENT
//
// Pengguna dapat mengubah persetujuan miliknya sendiri.
// Admin, PHT, dan Pastor dapat membantu pencatatan.
// ============================================================

communicationsRoutes.patch(
  '/members/:id/notification-consent',
  ...authed,
  validate(notificationConsentParamSchema, 'params'),
  validate(notificationConsentSchema, 'body'),
  c.updateNotificationConsent,
);