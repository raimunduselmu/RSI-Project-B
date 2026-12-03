// FSD-2.39 Workflow Persetujuan (hanya baca)
import { z } from 'zod';

export const idParam = z.object({ id: z.coerce.number().int().positive('ID workflow tidak valid') });

/** Jejak persetujuan: cari kode pengajuan, filter modul */
export const listApprovalQuery = z.object({
  q: z.string().trim().max(50).optional(),
  module: z.enum(['PEMINJAMAN', 'OVER_BUDGET', 'IURAN_KAS', 'SERAH_TERIMA', 'LPJ']).optional(),
});

export type ListApprovalQuery = z.infer<typeof listApprovalQuery>;
