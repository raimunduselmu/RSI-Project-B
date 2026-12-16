
/**
 * FSD-2.22 — Audit Log Controller.
 *
 * Controller hanya menangani request dan response.
 * Aturan query berada pada audit.service.ts.
 */

import { asyncHandler } from '../../lib/asyncHandler.js';
import {
  ok,
  paginated,
} from '../../lib/response.js';

import * as service from './audit.service.js';

import type {
  ExportPartQuery,
  ExportPlanQuery,
  ListAuditLogsQuery,
} from './audit.schema.js';

/**
 * GET /api/v1/admin/audit-logs
 *
 * Daftar audit log dengan pagination.
 */
export const getAuditLogs = asyncHandler(async (req, res) => {
  const filters = req.query as unknown as ListAuditLogsQuery;

  const result = await service.listAuditLogs(filters, !!req.user?.roles.includes('SuperAdmin'));

  return paginated(
    res,
    result.data,
    filters.page,
    filters.per_page,
    result.total,
  );
});

/**
 * GET /api/v1/admin/audit-logs/:id
 *
 * Detail audit log termasuk old_values dan new_values.
 */
export const getAuditLogDetail = asyncHandler(async (req, res) => {
  const result = await service.getAuditLogById(req.params.id, !!req.user?.roles.includes('SuperAdmin'));

  return ok(
    res,
    result,
    'Detail audit log berhasil diperoleh',
  );
});

/** GET /admin/audit-logs/export/plan — jumlah baris & daftar bagian ekspor (SuperAdmin) */
export const getExportPlan = asyncHandler(async (req, res) =>
  ok(res, await service.planAuditExport(req.query as unknown as ExportPlanQuery), 'Rencana ekspor audit log'),
);

/** GET /admin/audit-logs/export — unduh satu bagian (maks 20.000 baris) sebagai .xlsx (SuperAdmin) */
export const getExportPart = asyncHandler(async (req, res) => {
  const q = req.query as unknown as ExportPartQuery;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="audit-log_${q.date_from}_${q.date_to}_bagian-${q.part}.xlsx"`);
  await service.streamAuditExportPart(q, res, req.user!, req.ip);
});
