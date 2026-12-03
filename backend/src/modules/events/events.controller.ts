import { asyncHandler } from '../../lib/asyncHandler.js';
import { created, ok } from '../../lib/response.js';
import { sendStoredFile } from '../../lib/storage.js';
import type { ListEventQuery, ListRegistrationQuery } from './events.schema.js';
import * as service from './events.service.js';

/* Kegiatan (FSD-2.29, 2.20) */
export const list = asyncHandler(async (req, res) => ok(res, await service.list(req.query as unknown as ListEventQuery)));
export const create = asyncHandler(async (req, res) => created(res, await service.create(req.body, req.user!, req.ip), 'Kegiatan disimpan'));
export const getById = asyncHandler(async (req, res) => ok(res, await service.get(req.params.id)));
export const updateById = asyncHandler(async (req, res) => ok(res, await service.update(req.params.id, req.body, req.user!, req.ip), 'Kegiatan diperbarui'));

/* Publik (FSD-2.30) */
export const publicList = asyncHandler(async (_req, res) => ok(res, await service.publicList()));
export const publicGet = asyncHandler(async (req, res) => ok(res, await service.publicGet(req.params.id)));
export const postByIdRegistrations = asyncHandler(async (req, res) =>
  created(res, await service.register(req.params.id, req.body, req.ip), 'Pendaftaran berhasil. Simpan kode untuk Cek Status atau pembatalan'),
);

/* Peserta & presensi (FSD-2.30) */
export const getByIdRegistrations = asyncHandler(async (req, res) =>
  ok(res, await service.listRegistrations(req.params.id, req.query as unknown as ListRegistrationQuery)),
);
export const patchAttendance = asyncHandler(async (req, res) =>
  ok(res, await service.setAttendance(req.params.id, req.params.regId, req.body.attended, req.user!, req.ip)),
);
export const getRegistrationsExport = asyncHandler(async (req, res) => {
  const f = await service.exportRegistrations(req.params.id, req.query.format === 'XLSX' ? 'XLSX' : 'PDF', req.user!, req.ip);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
  res.send(f.file);
});

/* LPJ (FSD-2.31) */
export const getByIdReport = asyncHandler(async (req, res) => ok(res, await service.getReport(req.params.id)));
export const postReport = asyncHandler(async (req, res) =>
  ok(res, await service.submitReport(req.params.id, req.body, req.file, req.user!, req.ip), 'LPJ diajukan, menunggu tinjauan PHT'),
);
export const postReportReview = asyncHandler(async (req, res) =>
  ok(res, await service.reviewReport(req.params.id, req.body.decision, req.body.note ?? null, req.user!, req.ip)),
);
export const getReportAttachment = asyncHandler(async (req, res) => sendStoredFile(res, await service.reportAttachmentPath(req.params.id)));
