
// ============================================================
// FSD-2.27 — VALIDATION SCHEMA
// SRS: FR-025, FR-028
// BR: BR-66, BR-67
// TSD: Table 65, Table 68
// ============================================================

import { z } from 'zod';

const worshipType = z.enum([
  'MISA',
  'IBADAH',
  'DOA',
  'LAINNYA',
]);

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
};

// ============================================================
// PARAMETER UUID
// ============================================================

export const idParam = z.object({
  id: z.string().uuid(),
});

// ============================================================
// GET /liturgy-schedules
// ============================================================

export const listLiturgySchedulesSchema = z.object({
  ...pagination,

  month: z.string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Format bulan harus YYYY-MM')
    .optional(),

  room_id: z.coerce.number().int().positive().optional(),
});

// ============================================================
// POST /liturgy-schedules
// ============================================================

export const createLiturgyScheduleSchema = z.object({
  title: z.string()
    .trim()
    .min(1)
    .max(150),

  worship_type: worshipType,

  room_id: z.coerce.number().int().positive(),

  start_at: z.coerce.date(),

  end_at: z.coerce.date(),

  celebrant_id: z.string().uuid().nullable().optional(),

  worship_order: z.string()
    .max(100000)
    .optional(),

  // FSD-2.27 AF-1: Pengulangan mingguan.
  // Tanggal akhir pengulangan, format YYYY-MM-DD.
  repeat_until: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
}).superRefine((data, ctx) => {
  if (data.end_at <= data.start_at) {
    ctx.addIssue({
      code: 'custom',
      path: ['end_at'],
      message: 'Waktu selesai harus setelah waktu mulai',
    });
  }

  if (data.start_at.getTime() < Date.now()) {
    ctx.addIssue({
      code: 'custom',
      path: ['start_at'],
      message: 'Waktu mulai tidak boleh di masa lalu',
    });
  }

  if (data.repeat_until) {
    const endDate = new Date(
      `${data.repeat_until}T23:59:59.999+07:00`,
    );

    if (
      Number.isNaN(endDate.getTime()) ||
      endDate < data.start_at
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['repeat_until'],
        message: 'Tanggal akhir pengulangan tidak valid',
      });
    }
  }
});

// ============================================================
// PATCH /liturgy-schedules/:id
// ============================================================

export const updateLiturgyScheduleSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),

  worship_type: worshipType.optional(),

  room_id: z.coerce.number().int().positive().optional(),

  start_at: z.coerce.date().optional(),

  end_at: z.coerce.date().optional(),

  celebrant_id: z.string().uuid().nullable().optional(),

  status: z.literal('BATAL').optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Minimal satu data harus diubah' },
);

// ============================================================
// PATCH /liturgy-schedules/:id/worship-order
// ============================================================

export const updateWorshipOrderSchema = z.object({
  content: z.string()
    .min(1)
    .max(100000),
});

// ============================================================
// TYPES
// ============================================================

export type ListLiturgySchedulesInput =
  z.infer<typeof listLiturgySchedulesSchema>;

export type CreateLiturgyScheduleInput =
  z.infer<typeof createLiturgyScheduleSchema>;

export type UpdateLiturgyScheduleInput =
  z.infer<typeof updateLiturgyScheduleSchema>;

export type UpdateWorshipOrderInput =
  z.infer<typeof updateWorshipOrderSchema>;
