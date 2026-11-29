
// ============================================================
// FSD-2.23: Kelola Data Umat
// FSD-2.24: Kelola Riwayat Pelayanan & Sakramen/Katekese
// SRS: FR-019, FR-020, FR-021, FR-053
// BR: BR-56, BR-57, BR-58, BR-59, BR-60, BR-114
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

import type {
  ListMemberRecordsQuery,
  CreateMemberRecordInput,
} from './member-records.schema.js';

import * as recordsService from './member-records.service.js';

// ============================================================
// FSD-2.23: DATA UMAT
// ============================================================

// GET /members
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

// POST /members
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

// GET /members/:id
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

// PATCH /members/:id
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

// PATCH /members/:id/status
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

// DELETE /members/:id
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

// ============================================================
// FSD-2.24: RIWAYAT UMAT
// ============================================================

// GET /members/:id/records
export const getByIdRecords = asyncHandler(async (req, res) => {
  const records = await recordsService.listMemberRecords(
    req.params.id,
    req.query as unknown as ListMemberRecordsQuery,
  );

  return ok(
    res,
    records,
    'Riwayat umat berhasil diperoleh',
  );
});

// POST /members/:id/records
export const postByIdRecords = asyncHandler(async (req, res) => {
  const record = await recordsService.createMemberRecord(
    req.params.id,
    req.body as CreateMemberRecordInput,
    req.user!,
    req.ip,
  );

  return created(
    res,
    record,
    'Riwayat umat berhasil ditambahkan',
  );
});
