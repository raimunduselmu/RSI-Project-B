import { asyncHandler } from '../../lib/asyncHandler.js';
import { getPagination } from '../../lib/pagination.js';
import { ok, paginated } from '../../lib/response.js';
import type { ListApprovalQuery } from './workflows.schema.js';
import * as service from './workflows.service.js';

/** GET /  —  Daftar workflow (read-only) (FSD-2.39) */
export const list = asyncHandler(async (_req, res) => ok(res, await service.list()));

/** GET /approval-logs  —  Jejak persetujuan (FSD-2.39) */
export const listApprovalLogs = asyncHandler(async (req, res) => {
  const { page, perPage } = getPagination(req);
  const { rows, total } = await service.approvalLogs(req.query as unknown as ListApprovalQuery, page, perPage);
  paginated(res, rows, page, perPage, total);
});

/** GET /:id  —  Detail langkah workflow (FSD-2.39) */
export const getById = asyncHandler(async (req, res) => ok(res, await service.get(Number(req.params.id))));
