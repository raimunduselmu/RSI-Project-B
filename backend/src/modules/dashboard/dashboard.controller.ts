import { asyncHandler } from '../../lib/asyncHandler.js';
import { ok } from '../../lib/response.js';
import * as service from './dashboard.service.js';

/** GET /  —  Ringkasan dashboard per role (FSD-2.40) */
export const list = asyncHandler(async (req, res) => ok(res, await service.summary(req.user!)));

/** GET /export  —  Ekspor laporan (FSD-2.41) */
export const getExport = asyncHandler(async (req, res) => {
  const format = req.query.format === 'XLSX' ? 'XLSX' : 'PDF';
  const f = await service.exportSummary(req.user!, format, req.ip);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
  res.send(f.file);
});
