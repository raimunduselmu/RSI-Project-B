
// ============================================================
// FSD-2.23: Controller Data Umat
// SRS: FR-019, FR-021, FR-053
// BR: BR-56, BR-57, BR-58, BR-114
// TSD: Response Envelope 3.1
// ============================================================

import { asyncHandler } from '../../lib/asyncHandler.js';
import {
  created,
  ok,
  paginated,
} from '../../lib/response.js';

import type {
  ListMembersQuery,
  UpdateMemberInput,
  UpdateMemberStatusInput,
} from './members.schema.js';

import * as membersService from './members.service.js';

// ------------------------------------------------------------
// GET /members
// FSD-2.23: Daftar, pencarian, filter, pagination.
// ------------------------------------------------------------

export const list = asyncHandler(async (req, res) => {
  const filters = req.query as unknown as ListMembersQuery;

  const result = await membersService.listMembers(filters);

  return paginated(
    res,
    result.data,
    filters.page,
    filters.per_page,
    result.total,
  );
});

// ------------------------------------------------------------
// POST /members
// FSD-2.23: Tambah umat.
// BR-114: Consent wajib.
// ------------------------------------------------------------

export const create = asyncHandler(async (req, res) => {
  const member = await membersService.createMember(
    req.body,
    req.user!,
    req.ip,
  );

  return created(
    res,
    member,
    'Data umat berhasil ditambahkan',
  );
});

// ------------------------------------------------------------
// GET /members/:id
// FSD-2.23: Detail umat.
// ------------------------------------------------------------

export const getById = asyncHandler(async (req, res) => {
  const member = await membersService.getMemberById(
    req.params.id,
  );

  return ok(
    res,
    member,
    'Detail umat berhasil diperoleh',
  );
});

// ------------------------------------------------------------
// PATCH /members/:id
// FSD-2.23: Update profil dan consent.
// ------------------------------------------------------------

export const updateById = asyncHandler(async (req, res) => {
  const member = await membersService.updateMember(
    req.params.id,
    req.body as UpdateMemberInput,
    req.user!,
    req.ip,
  );

  return ok(
    res,
    member,
    'Data umat berhasil diperbarui',
  );
});

// ------------------------------------------------------------
// PATCH /members/:id/status
// FSD-2.23 AF-1: Perubahan status beserta alasan.
// ------------------------------------------------------------

export const updateStatus = asyncHandler(async (req, res) => {
  const result = await membersService.updateMemberStatus(
    req.params.id,
    req.body as UpdateMemberStatusInput,
    req.user!,
    req.ip,
  );

  return ok(
    res,
    result,
    'Status umat berhasil diperbarui',
  );
});

// ------------------------------------------------------------
// DELETE /members/:id
// FSD FR-019 + BR-58.
// Soft-delete, bukan penghapusan permanen.
// Admin only sesuai TSD Endpoint Matrix.
// ------------------------------------------------------------

export const remove = asyncHandler(async (req, res) => {
  const result = await membersService.softDeleteMember(
    req.params.id,
    req.user!,
    req.ip,
  );

  return ok(
    res,
    result,
    'Data umat berhasil dinonaktifkan',
  );
});
