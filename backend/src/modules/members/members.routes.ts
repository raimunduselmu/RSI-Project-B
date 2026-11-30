
// ============================================================
// FSD-2.23: Routes Data Umat
// BR-57: Admin, PHT, Pastor.
// TSD Endpoint Matrix 3.2.
// ============================================================

import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import * as c from './members.controller.js';

import {
  idParam,
  listMembersQuerySchema,
  createMemberSchema,
  updateMemberSchema,
  updateMemberStatusSchema,
} from './members.schema.js';

import {
  createMemberRecordSchema,
  listMemberRecordsQuerySchema,
} from './member-records.schema.js';

export const membersRoutes = Router();

const authed = [
  requireAuth,
  enforcePasswordChange,
];

const memberManagers = requireRole(
  'Admin',
  'PHT',
  'Pastor',
);

// ------------------------------------------------------------
// GET /members
// FSD-2.23 Main Flow Step 1.
// ------------------------------------------------------------

membersRoutes.get(
  '/',
  ...authed,
  memberManagers,
  validate(listMembersQuerySchema, 'query'),
  c.list,
);

// ------------------------------------------------------------
// POST /members
// FSD-2.23 Main Flow Step 2-4.
// ------------------------------------------------------------

membersRoutes.post(
  '/',
  ...authed,
  memberManagers,
  validate(createMemberSchema, 'body'),
  c.create,
);

// ------------------------------------------------------------
// GET /members/:id
// FSD-2.23: Detail umat.
// ------------------------------------------------------------

membersRoutes.get(
  '/:id',
  ...authed,
  memberManagers,
  validate(idParam, 'params'),
  c.getById,
);

// ------------------------------------------------------------
// PATCH /members/:id
// FSD-2.23: Ubah profil dan consent.
// ------------------------------------------------------------

membersRoutes.patch(
  '/:id',
  ...authed,
  memberManagers,
  validate(idParam, 'params'),
  validate(updateMemberSchema, 'body'),
  c.updateById,
);

membersRoutes.patch(
  '/:id/status',
  ...authed,
  memberManagers,
  validate(idParam, 'params'),
  validate(updateMemberStatusSchema, 'body'),
  c.updateStatus,
);

// Soft-delete hanya Admin.
membersRoutes.delete(
  '/:id',
  ...authed,
  requireRole('Admin'),
  validate(idParam, 'params'),
  c.remove,
);

// ============================================================
// FSD-2.24: RIWAYAT UMAT
// ============================================================

membersRoutes.get(
  '/:id/records',
  ...authed,
  memberManagers,
  validate(idParam, 'params'),
  validate(listMemberRecordsQuerySchema, 'query'),
  c.getByIdRecords,
);

membersRoutes.post(
  '/:id/records',
  ...authed,
  memberManagers,
  validate(idParam, 'params'),
  validate(createMemberRecordSchema, 'body'),
  c.postByIdRecords,
);

// ============================================================
// FSD-2.24 EF-4
// Riwayat tidak boleh diubah atau dihapus.
// ============================================================

const rejectRecordMutation: RequestHandler = (
  _req,
  _res,
  next,
) => {
  next(
    new AppError(
      'ERR-AUTH-03',
      'Riwayat bersifat append-only dan tidak dapat diubah atau dihapus',
    ),
  );
};

// Operasi mutasi terhadap koleksi riwayat.
membersRoutes.put(
  '/:id/records',
  ...authed,
  memberManagers,
  rejectRecordMutation,
);

membersRoutes.patch(
  '/:id/records',
  ...authed,
  memberManagers,
  rejectRecordMutation,
);

membersRoutes.delete(
  '/:id/records',
  ...authed,
  memberManagers,
  rejectRecordMutation,
);

// Operasi mutasi terhadap satu riwayat.
membersRoutes.put(
  '/:id/records/:recordId',
  ...authed,
  memberManagers,
  rejectRecordMutation,
);

membersRoutes.patch(
  '/:id/records/:recordId',
  ...authed,
  memberManagers,
  rejectRecordMutation,
);

membersRoutes.delete(
  '/:id/records/:recordId',
  ...authed,
  memberManagers,
  rejectRecordMutation,
);
