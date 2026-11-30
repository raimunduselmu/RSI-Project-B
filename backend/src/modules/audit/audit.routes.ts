
/**
 * FSD-2.22 — Audit Log Routes.
 *
 * RBAC:
 * Admin  : akses baca.
 * Sarpras: akses baca.
 * PHT    : akses baca.
 *
 * Admin selalu lolos requireRole sesuai implementasi
 * middleware proyek.
 *
 * BR-50:
 * Tidak ada route POST, PATCH, PUT, atau DELETE.
 */

import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import * as c from './audit.controller.js';

import {
  idParam,
  listAuditLogsQuerySchema,
} from './audit.schema.js';

export const auditRoutes = Router();

/**
 * Autentikasi wajib dan password harus sudah diperbarui.
 *
 * Admin lolos otomatis dari requireRole.
 * Sarpras dan PHT diberi akses baca sesuai FSD/TSD.
 */
const authed = [
  requireAuth,
  enforcePasswordChange,
  requireRole('Sarpras', 'PHT'),
];

// ==================================================
// FSD-2.22 — Daftar, pencarian, dan filter audit log
// GET /api/v1/admin/audit-logs
// ==================================================

auditRoutes.get(
  '/audit-logs',
  ...authed,
  validate(listAuditLogsQuerySchema, 'query'),
  c.getAuditLogs,
);

// ==================================================
// FSD-2.22 — Detail old_values dan new_values
// GET /api/v1/admin/audit-logs/:id
// ==================================================

auditRoutes.get(
  '/audit-logs/:id',
  ...authed,
  validate(idParam, 'params'),
  c.getAuditLogDetail,
);
