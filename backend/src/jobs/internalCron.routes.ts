// Pemicu tugas terjadwal dari luar proses (untuk hosting serverless seperti Vercel).
// Di server biasa (laptop/Docker) tugas yang sama dijalankan node-cron (jobs/scheduler.ts, CRON_ENABLED=true).
// Di Vercel (CRON_ENABLED=false) Vercel Cron memanggil GET /api/v1/internal/cron/daily sekali sehari
// dengan header "Authorization: Bearer <CRON_SECRET>" (lihat backend/vercel.json).
import { Router } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../lib/AppError.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { ok } from '../lib/response.js';
import { publishDueAnnouncements } from '../modules/communications/communications.service.js';
import { remindDueMaintenance } from '../modules/maintenance/maintenance.service.js';
import { retryFailedEmails } from './retryEmail.js';

export const internalCronRoutes = Router();

internalCronRoutes.get(
  '/internal/cron/daily',
  asyncHandler(async (req, res) => {
    // Vercel mengirim nilai env CRON_SECRET; untuk pemanggilan manual pakai INTERNAL_CRON_SECRET
    const secret = process.env.CRON_SECRET || env.INTERNAL_CRON_SECRET;
    if (req.headers.authorization !== `Bearer ${secret}`) throw new AppError('ERR-AUTH-01', 'Tidak berwenang');

    const result: Record<string, number | string> = {};
    const run = async (name: string, fn: () => Promise<number>) => {
      try {
        result[name] = await fn();
      } catch (e) {
        console.error(`[cron-http] ${name} gagal`, e);
        result[name] = 'GAGAL';
      }
    };
    await run('pengingat_pemeliharaan', remindDueMaintenance); // BR-48
    await run('pengumuman_terjadwal', publishDueAnnouncements); // FSD-2.21 (sekali sehari di Vercel)
    await run('retry_email', retryFailedEmails); // BR-49, BR-113
    ok(res, result);
  }),
);
