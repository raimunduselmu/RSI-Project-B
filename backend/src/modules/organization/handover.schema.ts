// FSD-2.26 Serah Terima Jabatan — validasi isian
import { z } from 'zod';

const item = z.object({
  label: z.string().trim().min(1, 'Butir tidak boleh kosong').max(200),
  done: z.boolean(),
});

export const createHandoverSchema = z.object({
  division_id: z.coerce.number().int().positive(),
  receiver_name: z.string().trim().min(3, 'Nama penerima minimal 3 huruf').max(150),
  next_period_name: z.string().trim().regex(/^\d{4}\/\d{4}$/, 'Format periode: 2027/2028').optional().or(z.literal('').transform(() => undefined)),
  checklist: z.array(item).min(1, 'Isi minimal satu butir serah terima').max(30),
  notes: z.string().trim().max(255).optional(),
});

export const listHandoverQuery = z.object({
  period_id: z.coerce.number().int().positive().optional(),
  status: z.enum(['MENUNGGU', 'DISETUJUI', 'DITOLAK']).optional(),
});

export const rejectHandoverSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan penolakan minimal 5 huruf').max(500),
});

export const handoverIdParam = z.object({ id: z.string().uuid('ID serah terima tidak valid') });

export type CreateHandoverInput = z.infer<typeof createHandoverSchema>;
export type ListHandoverQuery = z.infer<typeof listHandoverQuery>;
