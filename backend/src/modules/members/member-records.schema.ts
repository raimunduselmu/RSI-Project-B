
// ============================================================
// FSD-2.24: Kelola Riwayat Pelayanan & Sakramen/Katekese
// SRS: FR-020
// BRD: BR-008
// BR: BR-59, BR-60
// TSD: Table 63 (member_records), Table 64 (sacraments)
// ============================================================

import { z } from 'zod';

// ------------------------------------------------------------
// Validasi kalender YYYY-MM-DD.
// Mencegah tanggal tidak valid seperti 2025-02-31.
// ------------------------------------------------------------

const ymd = z.string()
  .regex(
    /^\d{4}-\d{2}-\d{2}$/,
    'Gunakan format tanggal YYYY-MM-DD',
  )
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, 'Tanggal kalender tidak valid');

// ------------------------------------------------------------
// Field catatan opsional.
// ------------------------------------------------------------

const optionalNote = z.preprocess(
  (value) => (
    typeof value === 'string' && value.trim() === ''
      ? null
      : value
  ),
  z.string().trim().max(255).nullable().optional(),
);

// ------------------------------------------------------------
// FSD-2.24 AF-2
// Filter jenis dan periode.
//
// period_id pada TSD Table 63 hanya tersedia untuk
// PELAYANAN dan KATEKESE.
// ------------------------------------------------------------

export const listMemberRecordsQuerySchema = z.object({
  record_type: z.enum([
    'PELAYANAN',
    'SAKRAMEN',
    'KATEKESE',
  ]).optional(),

  period_id: z.coerce.number()
    .int()
    .positive()
    .optional(),
}).strict();

// ------------------------------------------------------------
// PELAYANAN DAN KATEKESE
// TSD Table 63: member_records.
// BR-59: Koreksi berupa record baru.
// ------------------------------------------------------------

const memberServiceRecordSchema = z.object({
  record_type: z.enum([
    'PELAYANAN',
    'KATEKESE',
  ]),

  title: z.string()
    .trim()
    .min(1)
    .max(150),

  record_date: ymd,

  period_id: z.coerce.number()
    .int()
    .positive(),

  note: optionalNote,

  corrects_record_id: z.string()
    .uuid()
    .optional(),
}).strict();

// ------------------------------------------------------------
// SAKRAMEN
// TSD Table 64: sacraments.
//
// CATATAN:
// TSD Table 64 belum menyediakan period_id maupun
// corrects_sacrament_id. Jangan menambahkan kolom tersebut
// sebelum perubahan TSD disetujui Remon.
// ------------------------------------------------------------

const sacramentRecordSchema = z.object({
  record_type: z.literal('SAKRAMEN'),

  title: z.string()
    .trim()
    .min(1)
    .max(30),

  record_date: ymd,

  place: z.preprocess(
    (value) => (
      typeof value === 'string' && value.trim() === ''
        ? null
        : value
    ),
    z.string().trim().max(150).nullable().optional(),
  ),

  note: optionalNote,
}).strict();

// ------------------------------------------------------------
// FSD-2.24: Satu endpoint untuk tiga jenis riwayat.
// ------------------------------------------------------------

export const createMemberRecordSchema = z
  .discriminatedUnion('record_type', [
    memberServiceRecordSchema,
    sacramentRecordSchema,
  ])
  .superRefine((value, ctx) => {
    // FSD-2.24 AF-1:
    // Koreksi harus memiliki penjelasan.
    if (
      value.record_type !== 'SAKRAMEN' &&
      value.corrects_record_id &&
      !value.note?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Catatan koreksi wajib diisi',
      });
    }
  });

// ------------------------------------------------------------
// Types
// ------------------------------------------------------------

export type ListMemberRecordsQuery =
  z.infer<typeof listMemberRecordsQuerySchema>;

export type CreateMemberRecordInput =
  z.infer<typeof createMemberRecordSchema>;
