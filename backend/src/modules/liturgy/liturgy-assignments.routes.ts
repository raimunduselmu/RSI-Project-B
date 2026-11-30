
// ============================================================
// FSD-2.28 — ROUTES PENUGASAN DAN ROLLING
// SRS: FR-026, FR-027
// BR: BR-68, BR-69, BR-70
// ============================================================

import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import * as c from './liturgy-assignments.controller.js';

import {
  assignmentIdParam,
  listLiturgyRoleTypesSchema,
  createLiturgyRoleTypeSchema,
  createLiturgyAssignmentSchema,
  rollingLiturgyAssignmentsSchema,
  updateLiturgyConfirmationSchema,
  assignmentSummaryQuerySchema,
} from './liturgy-assignments.schema.js';

import {
  idParam,
} from './liturgy.schema.js';

export const liturgyAssignmentsRoutes = Router();

const authed = [
  requireAuth,
  enforcePasswordChange,
];

const managers = [
  ...authed,
  requireRole('Liturgi'),
];

// ============================================================
// FSD-2.28: MASTER JENIS PETUGAS
// ============================================================

liturgyAssignmentsRoutes.get(
  '/liturgy-role-types',
  ...authed,
  requireRole('Liturgi', 'PHT'),
  validate(listLiturgyRoleTypesSchema, 'query'),
  c.getLiturgyRoleTypes,
);

liturgyAssignmentsRoutes.post(
  '/liturgy-role-types',
  ...managers,
  validate(createLiturgyRoleTypeSchema),
  c.postLiturgyRoleTypes,
);

// ============================================================
// FSD-2.28: REKAP PENUGASAN
// Route statis sebelum route parameter.
// ============================================================

liturgyAssignmentsRoutes.get(
  '/liturgy-assignments/summary',
  ...authed,
  requireRole('Liturgi', 'PHT', 'Pastor'),
  validate(assignmentSummaryQuerySchema, 'query'),
  c.getLiturgyAssignmentsSummary,
);

// ============================================================
// FSD-2.28: LIST PENUGASAN PER JADWAL
// ============================================================

liturgyAssignmentsRoutes.get(
  '/liturgy-schedules/:id/assignments',
  ...authed,
  requireRole('Liturgi', 'PHT', 'Pastor'),
  validate(idParam, 'params'),
  c.getLiturgySchedulesByIdAssignments,
);

// ============================================================
// FSD-2.28: PENUGASAN MANUAL
// ============================================================

liturgyAssignmentsRoutes.post(
  '/liturgy-assignments',
  ...managers,
  validate(createLiturgyAssignmentSchema),
  c.postLiturgyAssignments,
);

// ============================================================
// FSD-2.28: ROLLING
// ============================================================

liturgyAssignmentsRoutes.post(
  '/liturgy-assignments/rolling',
  ...managers,
  validate(rollingLiturgyAssignmentsSchema),
  c.postLiturgyAssignmentsRolling,
);

// ============================================================
// FSD-2.28: KONFIRMASI
// ============================================================

liturgyAssignmentsRoutes.patch(
  '/liturgy-assignments/:id/confirmation',
  ...managers,
  validate(assignmentIdParam, 'params'),
  validate(updateLiturgyConfirmationSchema),
  c.patchLiturgyAssignmentsConfirmation,
);
