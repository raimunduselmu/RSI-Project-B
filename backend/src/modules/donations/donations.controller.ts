// FSD-2.32 — Controller persembahan dan donasi
// Controller hanya menangani HTTP; query dan aturan bisnis berada di service.

import { asyncHandler } from '../../lib/asyncHandler.js';
import { getPagination } from '../../lib/pagination.js';
import { created, ok, paginated } from '../../lib/response.js';

import type {
  ListDonationsQuery,
  ListDonorsQuery,
} from './donations.schema.js';

import * as service from './donations.service.js';

/** GET /donors — daftar donatur (FSD-2.32) */
export const listDonors = asyncHandler(async (req, res) => {
  const filters = req.query as unknown as ListDonorsQuery;
  const { page, perPage } = getPagination(req);

  const result = await service.listDonors(filters, page, perPage);

  return paginated(
    res,
    result.rows,
    page,
    perPage,
    result.total,
  );
});

/** POST /donors — tambah donatur (FSD-2.32 AF-2) */
export const createDonor = asyncHandler(async (req, res) => {
  const donor = await service.createDonor(
    req.body,
    req.user!,
    req.ip,
  );

  return created(
    res,
    donor,
    'Data donatur berhasil ditambahkan',
  );
});

/** PATCH /donors/:id — edit donatur */
export const updateDonor = asyncHandler(async (req, res) =>
  ok(res, await service.updateDonor(Number(req.params.id), req.body, req.user!, req.ip), 'Data donatur diperbarui'));

/** POST /donors/:id/deactivate|activate — soft delete donatur */
export const deactivateDonor = asyncHandler(async (req, res) =>
  ok(res, await service.setDonorActive(Number(req.params.id), false, req.user!, req.ip), 'Donatur dinonaktifkan'));
export const activateDonor = asyncHandler(async (req, res) =>
  ok(res, await service.setDonorActive(Number(req.params.id), true, req.user!, req.ip), 'Donatur diaktifkan kembali'));

/** GET /donations — daftar persembahan dan donasi (FSD-2.32) */
export const listDonations = asyncHandler(async (req, res) => {
  const filters = req.query as unknown as ListDonationsQuery;
  const { page, perPage } = getPagination(req);

  const result = await service.listDonations(
    filters,
    page,
    perPage,
  );

  return paginated(
    res,
    result.rows,
    page,
    perPage,
    result.total,
  );
});

/** POST /donations — catat penerimaan (FSD-2.32) */
export const createDonation = asyncHandler(async (req, res) => {
  const donation = await service.createDonation(
    req.body,
    req.user!,
    req.ip,
  );

  return created(
    res,
    donation,
    'Donasi tercatat',
  );
});

/** GET /donations/:id/corrections — riwayat jurnal koreksi */
export const listDonationCorrections = asyncHandler(async (req, res) => {
  const corrections = await service.listDonationCorrections(
    req.params.id,
  );

  return ok(
    res,
    corrections,
    'Riwayat koreksi donasi berhasil diperoleh',
  );
});

/** POST /donations/:id/corrections — jurnal koreksi (FSD-2.32 AF-1) */
export const createDonationCorrection = asyncHandler(async (req, res) => {
  const correction = await service.createDonationCorrection(
    req.params.id,
    req.body,
    req.user!,
    req.ip,
  );

  return created(
    res,
    correction,
    'Jurnal koreksi donasi berhasil dicatat',
  );
});