
/**
 * FSD-2.40 — Controller Dokumen & Arsip.
 *
 * Controller hanya menangani HTTP:
 * - Membaca parameter dan request body.
 * - Mengambil file multipart.
 * - Memanggil service.
 * - Mengirim response standar.
 *
 */

import type { NextFunction } from 'express';

import { AppError } from '../../lib/AppError.js';
import { asyncHandler } from '../../lib/asyncHandler.js';
import {
  created,
  ok,
  paginated,
} from '../../lib/response.js';

import {
  resolveFile,
  saveFile,
} from '../../lib/storage.js';

import * as service from './documents.service.js';

import type {
  CreateDocumentInput,
  DownloadDocumentQuery,
  ListDocumentsQuery,
} from './documents.schema.js';

/**
 * GET /document-categories
 */
export const categories = asyncHandler(async (_req, res) => {
  const result = await service.listDocumentCategories();

  return ok(
    res,
    result,
    'Kategori dokumen berhasil diperoleh',
  );
});

/**
 * GET /documents
 */
export const list = asyncHandler(async (req, res) => {
  const filters = req.query as unknown as ListDocumentsQuery;

  const result = await service.listDocuments(
    filters,
    req.user!,
  );

  return paginated(
    res,
    result.data,
    filters.page,
    filters.per_page,
    result.total,
  );
});

/**
 * GET /documents/:id
 */
export const detail = asyncHandler(async (req, res) => {
  const result = await service.getDocumentDetail(
    req.params.id,
    req.user!,
  );

  return ok(
    res,
    result,
    'Detail dokumen berhasil diperoleh',
  );
});

/**
 * Menyimpan file ke storage non-publik.
 *
 * Nama file fisik dibuat acak oleh lib/storage.ts.
 */
async function saveUploadedDocument(
  file: Express.Multer.File | undefined,
) {
  if (!file) {
    throw new AppError(
      'ERR-VAL-01',
      'File dokumen wajib diunggah',
      {
        file: ['Pilih file dokumen terlebih dahulu'],
      },
    );
  }

  try {
    return await saveFile(
      file.buffer,
      file.originalname,
      'documents',
    );
  } catch (error) {
    console.error(
      '[documents] gagal menyimpan file',
      error,
    );

    throw new AppError('ERR-SYS-03');
  }
}

/**
 * POST /documents
 *
 * Multipart/form-data:
 * - file
 * - title
 * - category_id
 * - document_no
 * - document_date
 * - event_id
 * - period_id
 * - classification
 * - allowed_roles (JSON array jika RAHASIA)
 */
export const create = asyncHandler(async (req, res) => {
  const filePath = await saveUploadedDocument(req.file);

  const result = await service.createDocument(
    req.body as CreateDocumentInput,
    filePath,
    req.user!,
    req.ip,
  );

  return created(
    res,
    result,
    'Dokumen berhasil diunggah',
  );
});

/**
 * POST /documents/:id/versions
 *
 * Multipart/form-data:
 * - file
 */
export const createVersion = asyncHandler(async (req, res) => {
  const filePath = await saveUploadedDocument(req.file);

  const result = await service.createDocumentVersion(
    req.params.id,
    filePath,
    req.user!,
    req.ip,
  );

  return created(
    res,
    result,
    'Versi dokumen baru berhasil diunggah',
  );
});

/**
 * GET /documents/:id/download
 *
 * Tanpa version_no:
 * Mengunduh versi terbaru.
 *
 * Dengan version_no:
 * Mengunduh versi tertentu.
 */
export const download = asyncHandler(async (
  req,
  res,
  next: NextFunction,
) => {
  const filters = req.query as unknown as DownloadDocumentQuery;

  const file = await service.getDocumentFile(
    req.params.id,
    filters,
    req.user!,
  );

  res.setHeader('Content-Type', file.mime);
  res.setHeader(
    'X-Document-Version',
    String(file.version_no),
  );

  res.download(
    resolveFile(file.path),
    file.filename,
    (error) => {
      if (error && !res.headersSent) {
        next(error);
      }
    },
  );
});

/** PATCH /documents/:id — edit metadata */
export const update = asyncHandler(async (req, res) =>
  ok(res, await service.updateDocument(req.params.id, req.body, req.user!, req.ip), 'Dokumen diperbarui'));

/** POST /documents/:id/archive | /restore — soft delete */
export const archive = asyncHandler(async (req, res) =>
  ok(res, await service.setDocumentArchived(req.params.id, true, req.user!, req.ip), 'Dokumen diarsipkan'));
export const restore = asyncHandler(async (req, res) =>
  ok(res, await service.setDocumentArchived(req.params.id, false, req.user!, req.ip), 'Dokumen dipulihkan'));
