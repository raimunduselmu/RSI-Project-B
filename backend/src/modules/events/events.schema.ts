// FSD-2.20 / 2.29–2.31 Kegiatan — validasi isian
import { z } from 'zod';
import { PHONE_REGEX } from '../../lib/phone.js';

const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ''))
  .refine((s) => PHONE_REGEX.test(s), 'Nomor HP tidak valid (contoh 081234567890)');
const optPhone = z.preprocess((v) => (v === '' ? null : v), phone.nullable().optional());
const optText = (max: number) => z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(max).nullable().optional());
const optNum = z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().nonnegative().nullable().optional());
const optInt = (min: number, max: number) => z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().min(min).max(max).nullable().optional());
const ymd = z.preprocess((v) => (v === '' ? null : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD').nullable().optional());

export const EVENT_TYPES = ['ROHANI', 'SOSIAL', 'RAPAT', 'LAINNYA'] as const;
export const EVENT_STATUSES = ['DRAFT', 'TERBIT', 'SELESAI', 'DIBATALKAN'] as const;

export const idParam = z.object({ id: z.string().uuid('ID kegiatan tidak valid') });
export const regParam = z.object({ id: z.string().uuid(), regId: z.string().uuid() });

const committee = z.array(
  z.object({
    member_name: z.string().trim().min(2, 'Nama panitia minimal 2 huruf').max(100),
    committee_role: z.string().trim().min(2).max(50),
    section: optText(50),
    phone: optPhone,
  }),
).max(50);

const eventBase = {
  event_name: z.string().trim().min(3, 'Nama kegiatan minimal 3 huruf').max(150),
  event_type: z.enum(EVENT_TYPES),
  description: optText(500),
  location: optText(150),
  start_at: z.coerce.date(),
  end_at: z.coerce.date(),
  pic_name: z.string().trim().min(3, 'Nama penanggung jawab minimal 3 huruf').max(100),
  pic_phone: optPhone,
  budget: optNum,
  quota: optInt(1, 10000),
  registration_deadline: ymd,
  is_public: z.boolean().default(false),
  program_order: optInt(1, 3),
  committee: committee.default([]),
};

export const createEventSchema = z
  .object(eventBase)
  .refine((v) => v.end_at > v.start_at, { message: 'Waktu selesai harus setelah waktu mulai', path: ['end_at'] });

export const updateEventSchema = z
  .object({ ...eventBase, status: z.enum(EVENT_STATUSES).optional() })
  .partial()
  .refine((v) => !v.start_at || !v.end_at || v.end_at > v.start_at, { message: 'Waktu selesai harus setelah waktu mulai', path: ['end_at'] });

export const listEventQuery = z.object({
  status: z.enum(EVENT_STATUSES).optional(),
  period_id: z.coerce.number().int().positive().optional(),
  main_only: z.enum(['true', 'false']).optional(), // hanya proker utama (FSD-2.20)
});

export const registerSchema = z.object({
  participant_name: z.string().trim().min(3, 'Nama minimal 3 huruf').max(100),
  participant_phone: phone,
  participant_email: z.preprocess((v) => (v === '' ? null : v), z.string().trim().email('Email tidak valid').max(150).nullable().optional()),
});

export const attendanceSchema = z.object({ attended: z.boolean() });

export const listRegistrationQuery = z.object({
  q: z.string().trim().max(100).optional(),
  attended: z.enum(['true', 'false']).optional(),
});

export const reportSchema = z.object({
  summary: z.string().trim().min(20, 'Ringkasan minimal 20 huruf').max(2000),
  realization_amount: z.coerce.number().nonnegative('Realisasi tidak boleh negatif'),
});

export const reviewReportSchema = z
  .object({ decision: z.enum(['DISETUJUI', 'REVISI']), note: optText(500) })
  .refine((v) => v.decision !== 'REVISI' || (v.note ?? '').length >= 5, { message: 'Catatan revisi wajib diisi', path: ['note'] });

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type ListEventQuery = z.infer<typeof listEventQuery>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ListRegistrationQuery = z.infer<typeof listRegistrationQuery>;
export type ReportInput = z.infer<typeof reportSchema>;
