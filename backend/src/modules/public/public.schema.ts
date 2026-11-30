// FSD-2.46 — Cek Status publik dengan kode lacak + nomor telepon
// FSD-2.18 — Filter Dashboard Transparansi Donatur

import { z } from 'zod';
import { TRACKING_REGEX } from '../../lib/trackingCode.js';

export const statusQuery = z.object({
  code: z.string().trim().toUpperCase().regex(
    TRACKING_REGEX,
    'Format kode: PJM/INT/PST/REG-DDMMYY-NNN',
  ),
  phone: z.string().trim().min(8).max(20),
});

export type StatusQuery = z.infer<typeof statusQuery>;

// ==================================================
// FSD-2.18 — Dashboard Transparansi Donatur
// ==================================================

export const donorTransparencyQuery = z.object({
  donor_name: z.string().trim().min(1).max(150).optional(),

  year: z.coerce.number()
    .int()
    .min(1000)
    .max(9999)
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
});

export type DonorTransparencyQuery =
  z.infer<typeof donorTransparencyQuery>;