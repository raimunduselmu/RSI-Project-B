
// ============================================================
// FSD-2.28 — LITURGY ASSIGNMENTS CONTROLLER
// SRS: FR-026, FR-027
// BR: BR-68, BR-69, BR-70
// ============================================================

import { asyncHandler } from '../../lib/asyncHandler.js';
import {
  ok,
  created,
  paginated,
} from '../../lib/response.js';

import * as service from './liturgy-assignments.service.js';

// ============================================================
// GET /liturgy-role-types
// ============================================================

export const getLiturgyRoleTypes = asyncHandler(
  async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const perPage = Number(req.query.per_page ?? 15);

    const result = await service.listRoleTypes(
      page,
      perPage,
    );

    paginated(
      res,
      result.rows,
      page,
      perPage,
      result.total,
    );
  },
);

// ============================================================
// POST /liturgy-role-types
// ============================================================

export const postLiturgyRoleTypes = asyncHandler(
  async (req, res) => {
    const result = await service.createRoleType(
      req.body,
      req.user!,
      req.ip,
    );

    created(
      res,
      result,
      'Jenis petugas berhasil ditambahkan',
    );
  },
);

// ============================================================
// GET /liturgy-schedules/:id/assignments
// ============================================================

export const getLiturgySchedulesByIdAssignments =
  asyncHandler(async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const perPage = Number(req.query.per_page ?? 15);

    const result = await service.listScheduleAssignments(
      req.params.id,
      page,
      perPage,
    );

    paginated(
      res,
      result.rows,
      page,
      perPage,
      result.total,
    );
  });

// ============================================================
// POST /liturgy-assignments
// ============================================================

export const postLiturgyAssignments = asyncHandler(
  async (req, res) => {
    const result = await service.createAssignment(
      req.body,
      req.user!,
      req.ip,
    );

    created(
      res,
      result,
      'Petugas berhasil ditugaskan',
    );
  },
);

// ============================================================
// POST /liturgy-assignments/rolling
// ============================================================

export const postLiturgyAssignmentsRolling =
  asyncHandler(async (req, res) => {
    const result = await service.createRollingAssignments(
      req.body,
      req.user!,
      req.ip,
    );

    created(
      res,
      result,
      'Rolling petugas berhasil dibuat',
    );
  });

// ============================================================
// GET /liturgy-assignments/summary
// ============================================================

export const getLiturgyAssignmentsSummary =
  asyncHandler(async (req, res) => {
    const periodId = req.query.period_id
      ? Number(req.query.period_id)
      : undefined;

    const result = await service.getAssignmentSummary(
      periodId,
    );

    ok(
      res,
      result,
      'Rekap penugasan berhasil diperoleh',
    );
  });

// ============================================================
// PATCH /liturgy-assignments/:id/confirmation
// ============================================================

export const patchLiturgyAssignmentsConfirmation =
  asyncHandler(async (req, res) => {
    const result = await service.updateAssignmentConfirmation(
      req.params.id,
      req.body,
      req.user!,
      req.ip,
    );

    ok(
      res,
      result,
      'Konfirmasi petugas berhasil dicatat',
    );
  });
