
// ============================================================
// FSD-2.27 — ROUTES JADWAL IBADAH
// SRS: FR-025, FR-028
// BR: BR-66, BR-67
// ============================================================

import { Router } from 'express';

import {
  optionalAuth,
  requireAuth,
} from '../../middleware/auth.js';

import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import * as c from './liturgy.controller.js';

import {
  idParam,
  listLiturgySchedulesSchema,
  createLiturgyScheduleSchema,
  updateLiturgyScheduleSchema,
  updateWorshipOrderSchema,
} from './liturgy.schema.js';

export const liturgyRoutes = Router();

const authed = [
  requireAuth,
  enforcePasswordChange,
];

const managers = [
  ...authed,
  requireRole('Liturgi', 'PHT'),
];

// ============================================================
// FSD-2.27: PUBLIC READ
// ============================================================

liturgyRoutes.get(
  '/liturgy-schedules',
  optionalAuth,
  validate(listLiturgySchedulesSchema, 'query'),
  c.getLiturgySchedules,
);

liturgyRoutes.get(
  '/liturgy-schedules/:id',
  optionalAuth,
  validate(idParam, 'params'),
  c.getLiturgySchedulesById,
);

// ============================================================
// FSD-2.27: MANAGEMENT
// ============================================================

liturgyRoutes.post(
  '/liturgy-schedules',
  ...managers,
  validate(createLiturgyScheduleSchema),
  c.postLiturgySchedules,
);

liturgyRoutes.patch(
  '/liturgy-schedules/:id',
  ...managers,
  validate(idParam, 'params'),
  validate(updateLiturgyScheduleSchema),
  c.patchLiturgySchedulesById,
);

// ============================================================
// FSD-2.27: PUBLICATION
// ============================================================

liturgyRoutes.post(
  '/liturgy-schedules/:id/publish',
  ...managers,
  validate(idParam, 'params'),
  c.postLiturgySchedulesByIdPublish,
);

// ============================================================
// FSD-2.27 BR-67: WORSHIP ORDER REVISION
// ============================================================

liturgyRoutes.patch(
  '/liturgy-schedules/:id/worship-order',
  ...managers,
  validate(idParam, 'params'),
  validate(updateWorshipOrderSchema),
  c.patchLiturgySchedulesByIdWorshipOrder,
);
