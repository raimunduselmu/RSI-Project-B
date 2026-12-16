
/**
 * FSD-2.40 — Kelola Dokumen & Arsip.
 *
 * BR-98  : PDF/JPG/PNG/DOCX maksimal 10 MB.
 * BR-99  : Versi lama tetap disimpan.
 * BR-100 : Dokumen RAHASIA dibatasi berdasarkan role.
 *
 * TSD 3.2:
 * GET /document-categories
 * GET /documents
 * POST /documents
 * GET /documents/:id
 * POST /documents/:id/versions
 * GET /documents/:id/download
 */

import { z } from 'zod';

import { ROLES } from '../../config/constants.js';
import { todayWib } from '../../lib/time.js';

const classificationSchema = z.enum([
  'UMUM',
  'INTERNAL',
  'RAHASIA',
]);

const roleSchema = z.enum(ROLES);

const optionalText = (max: number) =>
  z.preprocess(
    (value) => (value === '' ? null : value),
    z.string().trim().max(max).nullable().optional(),
  );

const optionalUuid = z.preprocess(
  (value) => (value === '' || value === null ? null : value),
  z.string().uuid().nullable().optional(),
);

const optionalPeriodId = z.preprocess(
  (value) => {
    if (value === '' || value === null || value === undefined) {
      return null;
    }

    return value;
  },
  z.coerce.number().int().positive().nullable().optional(),
);

const optionalDate = z.preprocess(
  (value) => (value === '' ? null : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD')
    .refine((value) => {
      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }, 'Tanggal tidak valid')
    .refine(
      (value) => value <= todayWib(),
      'Tanggal dokumen tidak boleh di masa depan',
    )
    .nullable()
    .optional(),
);

/**
 * Form multipart dapat mengirim allowed_roles sebagai JSON string.
 * Contoh: ["PHT","Pastor"]
 */
const allowedRolesSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }

    return value;
  },
  z
    .array(roleSchema)
    .max(ROLES.length)
    .refine(
      (roles) => new Set(roles).size === roles.length,
      'Role tidak boleh duplikat',
    )
    .default([]),
);

/**
 * Parameter UUID dokumen.
 */
export const idParam = z.object({
  id: z.string().uuid(),
});

/**
 * GET /documents
 *
 * Pencarian dan filter:
 * - q
 * - category_id
 * - event_id
 * - period_id
 * - classification
 * - page
 * - per_page
 */
export const listDocumentsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),

  category_id: z.coerce
    .number()
    .int()
    .positive()
    .optional(),

  event_id: z.string().uuid().optional(),

  period_id: z.coerce
    .number()
    .int()
    .positive()
    .optional(),

  classification: classificationSchema.optional(),

  /** archived=1 → tampilkan dokumen yang diarsipkan (default: yang aktif) */
  archived: z.enum(['1']).optional(),

  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1),

  per_page: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(15),
});

/**
 * POST /documents
 *
 * Metadata dokumen dikirim melalui multipart/form-data.
 * Field file diproses oleh documents.upload.ts.
 */
export const createDocumentSchema = z
  .object({
    title: z.string().trim().min(1).max(150),

    category_id: z.coerce
      .number()
      .int()
      .positive(),

    document_no: optionalText(100),

    document_date: optionalDate,

    event_id: optionalUuid,

    period_id: optionalPeriodId,

    classification: classificationSchema,

    allowed_roles: allowedRolesSchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.classification === 'RAHASIA' &&
      value.allowed_roles.length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['allowed_roles'],
        message:
          'Dokumen RAHASIA wajib memiliki minimal satu role yang diizinkan',
      });
    }

    if (
      value.classification !== 'RAHASIA' &&
      value.allowed_roles.length > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['allowed_roles'],
        message:
          'allowed_roles hanya berlaku untuk dokumen RAHASIA',
      });
    }
  });

  /**
 * GET /documents/:id/download
 *
 * Tanpa version_no:
 * Unduh versi terbaru.
 *
 * Dengan version_no:
 * Unduh versi tertentu.
 */
export const downloadDocumentQuerySchema = z.object({
  version_no: z.coerce
    .number()
    .int()
    .positive()
    .optional(),
});

export type ListDocumentsQuery = z.infer<
  typeof listDocumentsQuerySchema
>;

export type CreateDocumentInput = z.infer<
  typeof createDocumentSchema
>;

export type DownloadDocumentQuery = z.infer<
  typeof downloadDocumentQuerySchema
>;

// Edit metadata dokumen (file & klasifikasi tidak diubah di sini; versi baru lewat POST /:id/versions)
export const updateDocumentSchema = z
  .object({
    title: z.string().trim().min(1).max(150).optional(),
    category_id: z.coerce.number().int().positive().optional(),
    document_no: z.string().trim().max(100).nullable().optional(),
    document_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD').nullable().optional(),
  })
  .strict()
  .refine((d) => Object.values(d).some((v) => v !== undefined), 'Tidak ada data yang diubah');
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;
