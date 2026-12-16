
/**
 * FSD-2.22 — Lihat Audit Log.
 *
 * BR-50:
 * Audit log bersifat append-only.
 *
 * FSD-2.22 Data Elements:
 * user_email, action_type, date_from, date_to, ip_address.
 *
 * TSD 3.2:
 * GET /api/v1/admin/audit-logs
 * GET /api/v1/admin/audit-logs/{id}
 *
 * Tidak ada schema untuk create, update, atau delete.
 */

import { z } from 'zod';

/**
 * Filter teks opsional.
 * Query kosong diperlakukan sebagai filter yang tidak digunakan.
 */
const optionalFilter = (maxLength: number) =>
  z.preprocess(
    (value) => {
      if (typeof value === 'string' && value.trim() === '') {
        return undefined;
      }

      return value;
    },
    z.string().trim().max(maxLength).optional(),
  );

/**
 * Memastikan string merupakan tanggal kalender YYYY-MM-DD.
 * Validasi dilakukan tanpa bergantung pada timezone server.
 */
function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

/**
 * GET /api/v1/admin/audit-logs
 *
 * Filter TSD:
 * - user_email
 * - action_type
 * - ip_address
 * - date_from
 * - date_to
 * - page
 * - per_page
 */
export const listAuditLogsQuerySchema = z
  .object({
    user_email: optionalFilter(150),

    action_type: optionalFilter(50),

    ip_address: optionalFilter(45),

    date_from: optionalFilter(10),

    date_to: optionalFilter(10),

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
  })
  .superRefine((value, ctx) => {
    const fromInvalid =
      value.date_from !== undefined &&
      !isValidCalendarDate(value.date_from);

    const toInvalid =
      value.date_to !== undefined &&
      !isValidCalendarDate(value.date_to);

    const invalidOrder =
      value.date_from !== undefined &&
      value.date_to !== undefined &&
      !fromInvalid &&
      !toInvalid &&
      value.date_to <= value.date_from;

    if (fromInvalid || toInvalid || invalidOrder) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['date_to'],
        message:
          'Rentang tanggal tidak valid. Tanggal akhir harus setelah tanggal awal dan menggunakan format YYYY-MM-DD',
      });
    }
  });

/**
 * GET /api/v1/admin/audit-logs/:id
 */
export const idParam = z.object({
  id: z.string().uuid('ID audit log tidak valid'),
});

export type ListAuditLogsQuery = z.infer<
  typeof listAuditLogsQuerySchema
>;

/**
 * Ekspor audit log (Excel) — hanya SuperAdmin.
 * Rentang tanggal WAJIB dan dibatasi MAKS_HARI_EKSPOR hari agar satu ekspor tidak
 * menyentuh jutaan baris. Data dipecah menjadi bagian (part) berisi PART_SIZE baris.
 */
export const EXPORT_MAX_DAYS = 31;
export const EXPORT_PART_SIZE = 20000;

const exportFilterShape = {
  user_email: optionalFilter(150),
  action_type: optionalFilter(50),
  ip_address: optionalFilter(45),
  date_from: z.string().trim().refine(isValidCalendarDate, 'Tanggal awal wajib dan berformat YYYY-MM-DD'),
  date_to: z.string().trim().refine(isValidCalendarDate, 'Tanggal akhir wajib dan berformat YYYY-MM-DD'),
};

function checkRange(value: { date_from: string; date_to: string }, ctx: z.RefinementCtx) {
  if (!isValidCalendarDate(value.date_from) || !isValidCalendarDate(value.date_to)) return;
  const days = (Date.parse(value.date_to) - Date.parse(value.date_from)) / 86_400_000;
  if (days < 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['date_to'], message: 'Tanggal akhir tidak boleh sebelum tanggal awal' });
  } else if (days + 1 > EXPORT_MAX_DAYS) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['date_to'], message: `Rentang ekspor maksimal ${EXPORT_MAX_DAYS} hari` });
  }
}

export const exportPlanQuerySchema = z.object(exportFilterShape).superRefine(checkRange);

export const exportPartQuerySchema = z
  .object({
    ...exportFilterShape,
    part: z.coerce.number().int().min(1).max(1000).default(1),
    cursor: z.string().trim().max(120).optional(),
  })
  .superRefine(checkRange);

export type ExportPlanQuery = z.infer<typeof exportPlanQuerySchema>;
export type ExportPartQuery = z.infer<typeof exportPartQuerySchema>;
