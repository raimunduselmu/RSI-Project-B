
// ============================================================
// FSD-2.23: Kelola Data Umat & Status Keaktifan
// SRS: FR-019, FR-021, FR-053
// BRD: BR-008
// BR: BR-56, BR-57, BR-58, BR-114
// TSD: Table 62 (members), Endpoint Matrix 3.2
// ============================================================

import { z } from 'zod';

// ------------------------------------------------------------
// Parameter UUID
// TSD: GET/PATCH/DELETE /members/{id}
// ------------------------------------------------------------

export const idParam = z.object({
  id: z.string().uuid('ID umat harus berupa UUID yang valid'),
}).strict();

// ------------------------------------------------------------
// FSD-2.23 Main Flow Step 1
// Pencarian, kategori, status, periode, pagination.
//
// CATATAN:
// TSD Table 62 menyediakan entry_year, bukan period_id.
// entry_year tidak boleh dianggap identik dengan periode
// kepengurusan. Filter periode perlu penyelarasan TSD.
// ------------------------------------------------------------

export const listMembersQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),

  member_category: z.enum([
    'MAHASISWA',
    'DOSEN',
    'STAF',
    'ALUMNI',
  ]).optional(),

  status: z.enum([
    'AKTIF',
    'NONAKTIF',
    'ALUMNI',
  ]).optional(),

  // Filter tahun masuk sesuai TSD Table 62.
  entry_year: z.coerce.number()
    .int()
    .min(1900)
    .max(2100)
    .optional(),

  page: z.coerce.number()
    .int()
    .min(1)
    .default(1),

  per_page: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(15),
}).strict();

// ------------------------------------------------------------
// Normalisasi field opsional.
// String kosong diubah menjadi NULL agar sesuai database.
// ------------------------------------------------------------

const optionalText = (max: number) =>
  z.preprocess(
    (value) => (
      typeof value === 'string' && value.trim() === ''
        ? null
        : value
    ),
    z.string().trim().max(max).nullable().optional(),
  );

const optionalEmail = z.preprocess(
  (value) => (
    typeof value === 'string' && value.trim() === ''
      ? null
      : value
  ),
  z.string()
    .trim()
    .max(150)
    .email('Format email tidak valid')
    .nullable()
    .optional(),
);

const optionalEntryYear = z.preprocess(
  (value) => (
    value === '' || value === null
      ? null
      : value
  ),
  z.coerce.number()
    .int()
    .min(1900)
    .max(2100)
    .nullable()
    .optional(),
);

// ------------------------------------------------------------
// FSD-2.23 Main Flow Step 2-4
// BR-56: kategori umat.
// BR-114: persetujuan eksplisit wajib.
// TSD Table 62: struktur kolom members.
// ------------------------------------------------------------

export const createMemberSchema = z.object({
  full_name: z.string()
    .trim()
    .min(1)
    .max(100),

  member_category: z.enum([
    'MAHASISWA',
    'DOSEN',
    'STAF',
    'ALUMNI',
  ]),

  nim_nip: optionalText(30),

  phone: optionalText(20),

  email: optionalEmail,

  faculty: optionalText(100),

  entry_year: z.preprocess(
    (value) => (
      value === '' || value === null
        ? undefined
        : value
    ),
    z.coerce.number()
      .int()
      .min(1900)
      .max(2100)
      .optional(),
  ),

  status: z.enum([
    'AKTIF',
    'NONAKTIF',
    'ALUMNI',
  ]).default('AKTIF'),

  // BR-114: tidak boleh menyimpan data pribadi
  // tanpa persetujuan eksplisit.
  consent_given: z.literal(true, {
    errorMap: () => ({
      message: 'Persetujuan pengelolaan data wajib diberikan',
    }),
  }),

  show_in_directory: z.boolean().default(false),
}).strict().superRefine((value, ctx) => {
  if (!value.consent_given && value.show_in_directory) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['show_in_directory'],
      message: 'Direktori membutuhkan persetujuan pemilik data',
    });
  }
});

// ------------------------------------------------------------
// FSD-2.23: Update profil umat.
// Field yang tidak dikirim tidak diubah.
// NULL digunakan untuk mengosongkan field opsional.
// ------------------------------------------------------------

export const updateMemberSchema = z.object({
  full_name: z.string()
    .trim()
    .min(1)
    .max(100)
    .optional(),

  member_category: z.enum([
    'MAHASISWA',
    'DOSEN',
    'STAF',
    'ALUMNI',
  ]).optional(),

  nim_nip: optionalText(30),

  phone: optionalText(20),

  email: optionalEmail,

  faculty: optionalText(100),

  entry_year: optionalEntryYear,

  consent_given: z.boolean().optional(),

  show_in_directory: z.boolean().optional(),
}).strict().superRefine((value, ctx) => {
  if (Object.keys(value).length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Minimal satu field harus diperbarui',
    });
  }

  if (
    value.consent_given === false &&
    value.show_in_directory === true
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['show_in_directory'],
      message: 'Direktori tidak dapat ditampilkan setelah consent ditarik',
    });
  }
});

// ------------------------------------------------------------
// FSD-2.23 AF-1
// Perubahan status wajib menyimpan alasan.
// ------------------------------------------------------------

export const updateMemberStatusSchema = z.object({
  status: z.enum([
    'AKTIF',
    'NONAKTIF',
    'ALUMNI',
  ]),

  reason: z.string()
    .trim()
    .min(1)
    .max(255),
}).strict();

// ------------------------------------------------------------
// FSD-2.23: Soft-delete sesuai FR-019 dan TSD.
// BR-58: tidak boleh menghapus permanen.
// ------------------------------------------------------------

export type ListMembersQuery =
  z.infer<typeof listMembersQuerySchema>;

export type CreateMemberInput =
  z.infer<typeof createMemberSchema>;

export type UpdateMemberInput =
  z.infer<typeof updateMemberSchema>;

export type UpdateMemberStatusInput =
  z.infer<typeof updateMemberStatusSchema>;
