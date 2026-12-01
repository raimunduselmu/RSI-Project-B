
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
  ListAuditLogsQuery,
} from './audit.schema.js';

/**
 * GET /api/v1/admin/audit-logs
 *
 * Daftar audit log dengan pagination.
 */
export const getAuditLogs = asyncHandler(async (req, res) => {
  const filters = req.query as unknown as ListAuditLogsQuery;

  const result = await service.listAuditLogs(filters);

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
  const result = await service.getAuditLogById(req.params.id);

  return ok(
    res,
    result,
    'Detail audit log berhasil diperoleh',
  );
});
