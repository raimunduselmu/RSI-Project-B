// FSD-2.32 — Catat Persembahan & Donasi
// TSD 3.2 — Validasi endpoint /donors dan /donations
import { z } from 'zod';
import { optionalPhone } from '../../lib/phone.js';

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Tanggal tidak valid');

const optionalText = (max: number) => z.preprocess(
  (value) => value === '' ? null : value,
  z.string().trim().max(max).nullable().optional(),
);

const optionalEmail = z.preprocess(
  (value) => value === '' ? null : value,
  z.string().trim().email('Format email tidak valid').max(150).nullable().optional(),
);

export const donationIdParam = z.object({
  id: z.string().uuid('ID donasi tidak valid'),
});

// FSD-2.32: daftar donatur dan pencarian.
export const listDonorsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  include_inactive: z.enum(['1']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
});

// FSD-2.32 AF-2: tambah donatur.
export const createDonorSchema = z.object({
  donor_name: z.string().trim().min(1, 'Nama donatur wajib diisi').max(150),
  phone: optionalPhone,
  email: optionalEmail,
  consent_public: z.boolean().default(false),
});

export const listDonationsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  donation_type: z.enum(['PERSEMBAHAN', 'UANG', 'BARANG']).optional(),
  period_id: z.coerce.number().int().positive().optional(),
  date_from: ymd.optional(),
  date_to: ymd.optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
}).refine(
  (value) => !value.date_from || !value.date_to || value.date_from <= value.date_to,
  {
    message: 'Tanggal awal tidak boleh melebihi tanggal akhir',
    path: ['date_to'],
  },
);

const newDonorSchema = z.object({
  donor_name: z.string().trim().min(1).max(150),
  phone: optionalPhone,
  email: optionalEmail,
  consent_public: z.boolean().optional(),
});

// TSD Table 26 + perluasan kolom yang diperlukan FSD:
// quantity, item_category_id, dan note.
export const createDonationSchema = z.object({
  donation_type: z.enum(['PERSEMBAHAN', 'UANG', 'BARANG']),

  donor_id: z.coerce.number().int().positive().optional(),
  new_donor: newDonorSchema.optional(),

  // Untuk donatur lama, consent hanya diubah jika dikirim eksplisit.
  consent_public: z.boolean().optional(),

  amount: z.coerce.number()
    .positive('Nominal harus lebih dari 0')
    .max(9_999_999_999_999)
    .optional(),

  item_name: z.string().trim().min(1).max(150).optional(),
  item_category_id: z.coerce.number().int().positive().optional(),

  quantity: z.coerce.number().int().min(1).max(500).default(1),

  received_date: ymd,

  note: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().trim().max(1000).optional(),
  ),
}).superRefine((value, ctx) => {
  if (value.donor_id && value.new_donor) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['new_donor'],
      message: 'Pilih donatur lama atau isi donatur baru, bukan keduanya',
    });
  }

  if (value.donation_type === 'BARANG') {
    if (!value.item_name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['item_name'],
        message: 'Nama barang wajib diisi',
      });
    }

    if (!value.item_category_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['item_category_id'],
        message: 'Kategori barang wajib dipilih',
      });
    }

    if (!value.donor_id && !value.new_donor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['donor_id'],
        message: 'Donatur wajib dipilih untuk donasi barang',
      });
    }

    if (value.amount !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['donation_type'],
        message: 'Nominal tidak digunakan untuk donasi barang',
      });
    }
  } else {
    if (value.amount === undefined) {
      // Field kosong → ERR-VAL-01 sesuai EF-2 FSD.
      ctx.addIssue({
        code: z.ZodIssueCode.invalid_type,
        expected: 'number',
        received: 'undefined',
        path: ['amount'],
        message: 'Nominal wajib diisi',
      });
    } else if (value.amount <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amount'],
        message: 'Nominal harus lebih dari 0',
      });
    }

    if (value.item_name !== undefined || value.item_category_id !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['item_name'],
        message: 'Data barang hanya untuk jenis BARANG',
      });
    }

    if (value.quantity !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantity'],
        message: 'Jumlah barang hanya untuk jenis BARANG',
      });
    }
  }
});

// FSD-2.32 AF-1: koreksi melalui jurnal.
// Catatan awal tidak ditimpa atau dihapus.
export const createDonationCorrectionSchema = z.object({
  reason: z.string()
    .trim()
    .min(5, 'Alasan koreksi minimal 5 karakter')
    .max(255),

  corrected_data: z.object({
    amount: z.coerce.number()
      .positive('Nominal harus lebih dari 0')
      .max(9_999_999_999_999)
      .optional(),

    note: z.string().trim().max(1000).optional(),
  }).strict().refine(
    (value) => Object.keys(value).length > 0,
    'Minimal satu data koreksi harus diisi',
  ),
});

// Edit donatur (soft delete lewat /deactivate, tidak ada hapus permanen)
export const updateDonorSchema = z
  .object({
    donor_name: z.string().trim().min(1, 'Nama donatur wajib diisi').max(150).optional(),
    phone: optionalPhone,
    email: optionalEmail,
    consent_public: z.boolean().optional(),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), 'Tidak ada data yang diubah');
export const donorIdParam = z.object({ id: z.coerce.number().int().positive() });
export type UpdateDonorInput = z.infer<typeof updateDonorSchema>;

export type ListDonorsQuery = z.infer<typeof listDonorsQuery>;
export type CreateDonorInput = z.infer<typeof createDonorSchema>;
export type ListDonationsQuery = z.infer<typeof listDonationsQuery>;
export type CreateDonationInput = z.infer<typeof createDonationSchema>;
export type CreateDonationCorrectionInput = z.infer<typeof createDonationCorrectionSchema>;