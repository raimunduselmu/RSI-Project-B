
// ============================================================
// FSD-2.27 — LITURGY CONTROLLER
// SRS: FR-025, FR-028
// BR: BR-66, BR-67
// ============================================================

import type { Request } from 'express';

import { asyncHandler } from '../../lib/asyncHandler.js';
import {
  ok,
  created,
  paginated,
} from '../../lib/response.js';

import * as service from './liturgy.service.js';

function canManageSchedules(req: Request): boolean {
  const roles = req.user?.roles ?? [];

  return roles.some((role) =>
    ['Admin', 'PHT', 'Liturgi'].includes(role),
  );
}

// ============================================================
// GET /liturgy-schedules
// Public: hanya TERBIT.
// Internal pengelola: termasuk DRAFT dan BATAL.
// ============================================================

export const getLiturgySchedules = asyncHandler(
  async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const perPage = Number(req.query.per_page ?? 15);

    const result = await service.listLiturgySchedules(
      req.query as never,
      canManageSchedules(req),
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
// GET /liturgy-schedules/:id
// ============================================================

export const getLiturgySchedulesById = asyncHandler(
  async (req, res) => {
    const result = await service.getLiturgySchedule(
      req.params.id,
      canManageSchedules(req),
    );

    ok(res, result, 'Detail jadwal ibadah berhasil diperoleh');
  },
);

// ============================================================
// POST /liturgy-schedules
// ============================================================

export const postLiturgySchedules = asyncHandler(
  async (req, res) => {
    const result = await service.createLiturgySchedule(
      req.body,
      req.user!,
      req.ip,
    );

    created(
      res,
      result,
      'Jadwal ibadah berhasil dibuat',
    );
  },
);

// ============================================================
// PATCH /liturgy-schedules/:id
// ============================================================

export const patchLiturgySchedulesById = asyncHandler(
  async (req, res) => {
    const result = await service.updateLiturgySchedule(
      req.params.id,
      req.body,
      req.user!,
      req.ip,
    );

    ok(
      res,
      result,
      'Jadwal ibadah berhasil diperbarui',
    );
  },
);

// ============================================================
// POST /liturgy-schedules/:id/publish
// ============================================================

export const postLiturgySchedulesByIdPublish = asyncHandler(
  async (req, res) => {
    const result = await service.publishLiturgySchedule(
      req.params.id,
      req.user!,
      req.ip,
    );

    ok(
      res,
      result,
      'Jadwal ibadah berhasil diterbitkan',
    );
  },
);

// ============================================================
// PATCH /liturgy-schedules/:id/worship-order
// ============================================================

export const patchLiturgySchedulesByIdWorshipOrder =
  asyncHandler(async (req, res) => {
    const result = await service.updateWorshipOrder(
      req.params.id,
      req.body,
      req.user!,
      req.ip,
    );

    ok(
      res,
      result,
      'Tata ibadah berhasil diperbarui',
    );
  });
