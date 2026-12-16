
/**
 * FSD-2.22 — Audit Log Routes.
 *
 * RBAC:
 * Admin  : akses baca.
 * PHT    : akses baca.
 * Peran lain (termasuk Sarpras) tidak boleh melihat audit log.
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
import { requireRole, requireSuperAdmin } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import * as c from './audit.controller.js';

import {
  exportPartQuerySchema,
  exportPlanQuerySchema,
  idParam,
  listAuditLogsQuerySchema,
} from './audit.schema.js';

export const auditRoutes = Router();

/**
 * Autentikasi wajib dan password harus sudah diperbarui.
 *
 * Admin lolos otomatis dari requireRole.
 * PHT diberi akses baca untuk pengawasan.
 */
const authed = [
  requireAuth,
  enforcePasswordChange,
  requireRole('PHT'),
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
// Ekspor Excel — HANYA SuperAdmin (didaftarkan SEBELUM /audit-logs/:id)
// ==================================================

const superOnly = [requireAuth, enforcePasswordChange, requireSuperAdmin];

auditRoutes.get('/audit-logs/export/plan', ...superOnly, validate(exportPlanQuerySchema, 'query'), c.getExportPlan);
auditRoutes.get('/audit-logs/export', ...superOnly, validate(exportPartQuerySchema, 'query'), c.getExportPart);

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
