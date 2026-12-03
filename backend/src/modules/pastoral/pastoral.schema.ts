// FSD-2.36 Intensi Misa · FSD-2.37 Pendampingan Pastoral — validasi isian
import { z } from 'zod';
import { PHONE_REGEX } from '../../lib/phone.js';

const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ''))
  .refine((s) => PHONE_REGEX.test(s), 'Nomor HP tidak valid (contoh 081234567890)');
const email = z.preprocess((v) => (v === '' ? null : v), z.string().trim().email('Email tidak valid').max(150).nullable().optional());
const optText = (max: number) => z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(max).nullable().optional());

export const INTENTION_TYPES = ['SYUKUR', 'ARWAH', 'STUDI', 'KESEHATAN', 'LAINNYA'] as const;
export const INTENTION_STATUSES = ['DIAJUKAN', 'DIKONFIRMASI', 'DITOLAK', 'DILAKSANAKAN'] as const;
export const CARE_TYPES = ['PENDAMPINGAN', 'KONSELING', 'KUNJUNGAN'] as const;
export const CARE_STATUSES = ['BARU', 'PROSES', 'SELESAI'] as const;

export const idParam = z.object({ id: z.string().uuid() });

/* Intensi misa */
export const createIntentionSchema = z.object({
  requester_name: z.string().trim().min(3, 'Nama minimal 3 huruf').max(100),
  requester_phone: phone,
  requester_email: email,
  intention_type: z.enum(INTENTION_TYPES),
  intention_text: z.string().trim().min(5, 'Keterangan minimal 5 huruf').max(255),
  schedule_id: z.string().uuid('Pilih jadwal misa'),
});
export const listIntentionQuery = z.object({ status: z.enum(INTENTION_STATUSES).optional() });
export const updateIntentionSchema = z
  .object({
    status: z.enum(['DIKONFIRMASI', 'DITOLAK', 'DILAKSANAKAN']),
    schedule_id: z.string().uuid().optional(),
    member_id: z.preprocess((v) => (v === '' ? null : v), z.string().uuid().nullable().optional()),
    decision_note: optText(255),
  })
  .refine((v) => v.status !== 'DITOLAK' || (v.decision_note ?? '').length >= 5, { message: 'Alasan penolakan wajib diisi', path: ['decision_note'] });

/* Pendampingan pastoral */
export const requestCareSchema = z.object({
  requester_name: z.string().trim().min(3, 'Nama minimal 3 huruf').max(100),
  requester_phone: phone,
  requester_email: email,
  care_type: z.enum(CARE_TYPES),
  need: z.string().trim().min(5, 'Keperluan minimal 5 huruf').max(255),
});
/** Pastor mencatat langsung (mis. umat datang tanpa formulir) */
export const createCareSchema = requestCareSchema.extend({
  scheduled_at: z.coerce.date().optional(),
  summary: optText(4000),
});
export const updateCareSchema = z.object({
  care_type: z.enum(CARE_TYPES).optional(),
  scheduled_at: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
  summary: optText(4000),
  is_confidential: z.boolean().optional(),
  status: z.enum(CARE_STATUSES).optional(),
});
export const listCareQuery = z.object({ status: z.enum(CARE_STATUSES).optional() });

export type CreateIntentionInput = z.infer<typeof createIntentionSchema>;
export type UpdateIntentionInput = z.infer<typeof updateIntentionSchema>;
export type RequestCareInput = z.infer<typeof requestCareSchema>;
export type CreateCareInput = z.infer<typeof createCareSchema>;
export type UpdateCareInput = z.infer<typeof updateCareSchema>;
