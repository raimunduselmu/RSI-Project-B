// FSD-2.38 — Validasi pengumuman, templat, dan log.
// BR-92, BR-93, BR-94.

import { z } from 'zod';

const channelsSchema = z.array(
  z.enum(['APLIKASI', 'EMAIL']),
)
  .min(1)
  .max(2)
  .refine(
    (channels) => new Set(channels).size === channels.length,
    'Kanal tidak boleh duplikat',
  );

const localDateTime = z.string().regex(
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
  'Format jadwal harus YYYY-MM-DDTHH:mm',
);

export const announcementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(1).max(150),

  message: z.string().trim().min(1).max(1000),

  channels: channelsSchema,

  // PANITIA_NATAL sengaja tidak tersedia sampai FSD-2.20.
  target_group: z.enum([
    'PENGURUS',
    'SEMUA_UMAT',
    'MAHASISWA',
  ]),

  // Kosong berarti kirim sekarang.
  // Nilai diisi menggunakan waktu lokal WIB dari datetime-local.
  publish_at: z.preprocess(
    (value) => value === '' || value === null ? undefined : value,
    localDateTime.optional(),
  ),

  template_id: z.coerce.number()
    .int()
    .positive()
    .optional(),
}).strict();

export const listTemplatesQuerySchema = z.object({
  channel: z.enum([
    'APLIKASI',
    'EMAIL',
    'WHATSAPP',
  ]).optional(),
});

export const createTemplateSchema = z.object({
  template_name: z.string().trim().min(2).max(150),

  channel: z.enum([
    'APLIKASI',
    'EMAIL',
    'WHATSAPP',
  ]),

  body: z.string().trim().min(1).max(10000),
}).strict();

export const updateTemplateSchema = z.object({
  template_name: z.string().trim().min(2).max(150).optional(),

  channel: z.enum([
    'APLIKASI',
    'EMAIL',
    'WHATSAPP',
  ]).optional(),

  body: z.string().trim().min(1).max(10000).optional(),
}).strict().refine(
  (value) => Object.values(value).some((v) => v !== undefined),
  'Minimal satu field harus diperbarui',
);

export const templateIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const announcementIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const notificationLogsQuerySchema = z.object({
  announcement_id: z.string().uuid().optional(),

  channel: z.enum([
    'APLIKASI',
    'EMAIL',
  ]).optional(),

  status: z.enum([
    'PENDING',
    'SENT',
    'FAILED',
  ]).optional(),

  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),

  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
}).refine(
  (value) =>
    !value.date_from
    || !value.date_to
    || value.date_from <= value.date_to,
  {
    path: ['date_to'],
    message: 'Tanggal akhir harus setelah atau sama dengan tanggal awal',
  },
);

export const notificationConsentParamSchema = z.object({
  id: z.string().uuid(),
});

export const notificationConsentSchema = z.object({
  notification_consent: z.boolean(),
}).strict();

export type AnnouncementsQuery =
  z.infer<typeof announcementsQuerySchema>;

export type CreateAnnouncementInput =
  z.infer<typeof createAnnouncementSchema>;

export type CreateTemplateInput =
  z.infer<typeof createTemplateSchema>;

export type UpdateTemplateInput =
  z.infer<typeof updateTemplateSchema>;

export type NotificationLogsQuery =
  z.infer<typeof notificationLogsQuerySchema>;

// Edit pengumuman TERJADWAL (perluasan): semua isian opsional, minimal satu berubah.
export const updateAnnouncementSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  message: z.string().trim().min(1).max(1000).optional(),
  channels: channelsSchema.optional(),
  target_group: z.enum(['PENGURUS', 'SEMUA_UMAT', 'MAHASISWA']).optional(),
  publish_at: localDateTime.optional(),
}).strict().refine((d) => Object.values(d).some((v) => v !== undefined), 'Tidak ada data yang diubah');


export const manageAnnouncementsQuerySchema = z.object({
  status: z.enum(['TERJADWAL', 'DIPROSES', 'TERBIT', 'GAGAL', 'DIBATALKAN']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(20),
});

export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>;
export type ManageAnnouncementsQuery = z.infer<typeof manageAnnouncementsQuerySchema>;
