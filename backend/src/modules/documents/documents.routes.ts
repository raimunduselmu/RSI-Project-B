
/**
 * FSD-2.40 — Routes Dokumen & Arsip.
 *
 * RBAC:
 * Admin, Sarpras, PHT, Liturgi, Bendahara, Pastor.
 *
 * Admin selalu lolos requireRole proyek.
 * Umat dan Tamu tidak memiliki akses.
 *
 * TSD 3.2:
 * Kategori dipasang pada /document-categories.
 * Dokumen dipasang pada /documents.
 */

import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import { documentUpload } from './documents.upload.js';

import * as c from './documents.controller.js';

import {
  idParam,
  listDocumentsQuerySchema,
  createDocumentSchema,
  downloadDocumentQuerySchema,
  updateDocumentSchema,
} from './documents.schema.js';

const authed = [
  requireAuth,
  enforcePasswordChange,
  requireRole(
    'Sarpras',
    'PHT',
    'Liturgi',
    'Bendahara',
  ),
];

/**
 * GET /api/v1/document-categories
 */
export const documentCategoriesRoutes = Router();

documentCategoriesRoutes.get(
  '/',
  ...authed,
  c.categories,
);

/**
 * /api/v1/documents
 */
export const documentsRoutes = Router();

// GET /documents
documentsRoutes.get(
  '/',
  ...authed,
  validate(listDocumentsQuerySchema, 'query'),
  c.list,
);

// POST /documents
documentsRoutes.post(
  '/',
  ...authed,
  documentUpload,
  validate(createDocumentSchema, 'body'),
  c.create,
);

// POST /documents/:id/versions
documentsRoutes.post(
  '/:id/versions',
  ...authed,
  validate(idParam, 'params'),
  documentUpload,
  c.createVersion,
);

// GET /documents/:id/download
documentsRoutes.get(
  '/:id/download',
  ...authed,
  validate(idParam, 'params'),
  validate(downloadDocumentQuerySchema, 'query'),
  c.download,
);

// PATCH /documents/:id  (edit metadata)
documentsRoutes.patch('/:id', ...authed, validate(idParam, 'params'), validate(updateDocumentSchema, 'body'), c.update);

// POST /documents/:id/archive | /restore  (soft delete)
documentsRoutes.post('/:id/archive', ...authed, validate(idParam, 'params'), c.archive);
documentsRoutes.post('/:id/restore', ...authed, validate(idParam, 'params'), c.restore);

// GET /documents/:id
documentsRoutes.get(
  '/:id',
  ...authed,
  validate(idParam, 'params'),
  c.detail,
);
