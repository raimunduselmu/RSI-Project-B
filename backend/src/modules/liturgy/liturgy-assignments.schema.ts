
// ============================================================
// FSD-2.28 — VALIDATION SCHEMA
// SRS: FR-026, FR-027
// BR: BR-68, BR-69, BR-70
// TSD: Table 66, Table 67
// ============================================================

import { z } from 'zod';

// ============================================================
// PAGINATION
// ============================================================

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
};

// ============================================================
// UUID PARAM
// ============================================================

export const assignmentIdParam = z.object({
  id: z.string().uuid(),
});

// ============================================================
// GET /liturgy-role-types
// ============================================================

export const listLiturgyRoleTypesSchema = z.object({
  ...pagination,
});

// ============================================================
// POST /liturgy-role-types
// ============================================================

export const createLiturgyRoleTypeSchema = z.object({
  role_name: z.string()
    .trim()
    .min(1)
    .max(150),

  description: z.string()
    .max(5000)
    .nullable()
    .optional(),
});

// ============================================================
// POST /liturgy-assignments
// ============================================================

export const createLiturgyAssignmentSchema = z.object({
  schedule_id: z.string().uuid(),

  role_type_id: z.coerce.number()
    .int()
    .positive(),

  member_id: z.string().uuid(),
});

// ============================================================
// POST /liturgy-assignments/rolling
// FSD-2.28: Rentang tanggal
// ============================================================

export const rollingLiturgyAssignmentsSchema = z.object({
  role_type_id: z.coerce.number()
    .int()
    .positive(),

  roll_start: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/),

  roll_end: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/),
}).refine(
  (data) => data.roll_end >= data.roll_start,
  {
    path: ['roll_end'],
    message: 'Tanggal akhir harus setelah atau sama dengan tanggal mulai',
  },
);

// ============================================================
// PATCH /liturgy-assignments/:id/confirmation
// ============================================================

export const updateLiturgyConfirmationSchema = z.object({
  confirm_status: z.enum([
    'BERSEDIA',
    'MENOLAK',
  ]),
});

// ============================================================
// GET /liturgy-assignments/summary
// ============================================================

export const assignmentSummaryQuerySchema = z.object({
  period_id: z.coerce.number()
    .int()
    .positive()
    .optional(),
});

// ============================================================
// TYPES
// ============================================================

export type CreateLiturgyAssignmentInput =
  z.infer<typeof createLiturgyAssignmentSchema>;

export type CreateLiturgyRoleTypeInput =
  z.infer<typeof createLiturgyRoleTypeSchema>;

export type RollingLiturgyAssignmentsInput =
  z.infer<typeof rollingLiturgyAssignmentsSchema>;

export type UpdateLiturgyConfirmationInput =
  z.infer<typeof updateLiturgyConfirmationSchema>;
