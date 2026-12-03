import { asyncHandler } from '../../lib/asyncHandler.js';
import { created, ok } from '../../lib/response.js';
import * as service from './pastoral.service.js';

/* Intensi misa (FSD-2.36) */
export const getMassIntentions = asyncHandler(async (req, res) => ok(res, await service.listIntentions(req.query.status as string | undefined)));
export const getIntentionSchedules = asyncHandler(async (_req, res) => ok(res, await service.upcomingSchedules()));
export const postMassIntentions = asyncHandler(async (req, res) =>
  created(res, await service.createIntention(req.body, req.ip), 'Permohonan intensi terkirim. Simpan kode untuk Cek Status'),
);
export const updateMassIntentionsById = asyncHandler(async (req, res) => ok(res, await service.updateIntention(req.params.id, req.body, req.user!, req.ip)));

/* Pendampingan pastoral (FSD-2.37) — hanya Pastor */
export const getPastoralCares = asyncHandler(async (req, res) => ok(res, await service.listCares(req.query.status as string | undefined)));
export const postPastoralCares = asyncHandler(async (req, res) => created(res, await service.createCare(req.body, req.user!, req.ip), 'Pendampingan dicatat'));
export const postPastoralCaresRequests = asyncHandler(async (req, res) =>
  created(res, await service.requestCare(req.body, req.ip), 'Permintaan terkirim. Pastor akan menghubungi Anda'),
);
export const updatePastoralCaresById = asyncHandler(async (req, res) => ok(res, await service.updateCare(req.params.id, req.body, req.user!, req.ip)));
