import { asyncHandler } from '../../lib/asyncHandler.js';
import { created, ok } from '../../lib/response.js';
import type { ListOfficerQuery } from './organization.schema.js';
import * as service from './organization.service.js';
import * as handover from './handover.service.js';
import type { ListHandoverQuery } from './handover.schema.js';

/* Periode (FSD-2.25) */
export const getPeriods = asyncHandler(async (_req, res) => ok(res, await service.listPeriods()));
export const getActivePeriod = asyncHandler(async (_req, res) => ok(res, await service.activePeriod()));
export const postPeriods = asyncHandler(async (req, res) => created(res, await service.createPeriod(req.body, req.user!, req.ip), 'Periode dibuat'));
export const updatePeriodsById = asyncHandler(async (req, res) => ok(res, await service.updatePeriod(Number(req.params.id), req.body, req.user!, req.ip)));
export const postPeriodsByIdArchive = asyncHandler(async (req, res) =>
  ok(res, await service.archivePeriod(Number(req.params.id), req.body.confirm_name, req.user!, req.ip), 'Periode diarsipkan. Data periode ini sekarang hanya bisa dibaca'),
);
export const postPeriodsByIdCopyStructure = asyncHandler(async (req, res) =>
  created(res, await service.copyStructure(Number(req.params.id), req.body.from_period_id, req.user!, req.ip), 'Struktur divisi & jabatan disalin'),
);

/* Divisi & jabatan (FSD-2.25) */
export const getDivisions = asyncHandler(async (req, res) => ok(res, await service.listDivisions(req.query.period_id ? Number(req.query.period_id) : undefined, req.query.include_inactive === '1')));
export const postDivisions = asyncHandler(async (req, res) => created(res, await service.createDivision(req.body, req.user!, req.ip), 'Divisi ditambahkan'));
export const updateDivisionsById = asyncHandler(async (req, res) => ok(res, await service.updateDivision(Number(req.params.id), req.body, req.user!, req.ip)));
export const postDivisionsByIdPositions = asyncHandler(async (req, res) =>
  created(res, await service.createPosition(Number(req.params.id), req.body, req.user!, req.ip), 'Jabatan ditambahkan'),
);

export const updatePositionsById = asyncHandler(async (req, res) => ok(res, await service.updatePosition(Number(req.params.id), req.body, req.user!, req.ip), 'Jabatan diperbarui'));
export const postPositionsByIdDeactivate = asyncHandler(async (req, res) => ok(res, await service.setPositionActive(Number(req.params.id), false, req.user!, req.ip), 'Jabatan dinonaktifkan'));
export const postPositionsByIdActivate = asyncHandler(async (req, res) => ok(res, await service.setPositionActive(Number(req.params.id), true, req.user!, req.ip), 'Jabatan diaktifkan kembali'));
export const postDivisionsByIdDeactivate = asyncHandler(async (req, res) => ok(res, await service.setDivisionActive(Number(req.params.id), false, req.user!, req.ip), 'Divisi dinonaktifkan'));
export const postDivisionsByIdActivate = asyncHandler(async (req, res) => ok(res, await service.setDivisionActive(Number(req.params.id), true, req.user!, req.ip), 'Divisi diaktifkan kembali'));

/* Pengurus (FSD-2.25) */
export const getOfficers = asyncHandler(async (req, res) => ok(res, await service.listOfficers(req.query as unknown as ListOfficerQuery)));
export const getOfficersById = asyncHandler(async (req, res) => ok(res, await service.getOfficer(req.params.id)));
export const postOfficers = asyncHandler(async (req, res) => created(res, await service.createOfficer(req.body, req.user!, req.ip), 'Pengurus ditetapkan'));
export const updateOfficersById = asyncHandler(async (req, res) => ok(res, await service.updateOfficer(req.params.id, req.body, req.user!, req.ip)));

/* Serah terima jabatan (FSD-2.26) */
export const getHandovers = asyncHandler(async (req, res) => ok(res, await handover.list(req.query as unknown as ListHandoverQuery)));
export const postHandovers = asyncHandler(async (req, res) => created(res, await handover.create(req.body, req.user!, req.ip), 'Serah terima diajukan, menunggu persetujuan PHT'));
export const postHandoversByIdApprove = asyncHandler(async (req, res) =>
  ok(res, await handover.decide(req.params.id, true, null, req.user!, req.ip), 'Serah terima disetujui'),
);
export const postHandoversByIdReject = asyncHandler(async (req, res) =>
  ok(res, await handover.decide(req.params.id, false, req.body.reason, req.user!, req.ip), 'Serah terima ditolak'),
);
