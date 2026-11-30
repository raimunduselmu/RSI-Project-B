// FSD-2.21 — Scheduler komunikasi.
// BR-48, BR-49, BR-113.

import cron from 'node-cron';

import {
  remindDueMaintenance,
} from '../modules/maintenance/maintenance.service.js';

import {
  publishDueAnnouncements,
} from '../modules/communications/communications.service.js';

import {
  retryFailedEmails,
} from './retryEmail.js';

export function startScheduler() {
  // ----------------------------------------------------------
  // Retry email setiap menit.
  // BR-49 dan BR-113.
  // ----------------------------------------------------------

  cron.schedule('* * * * *', async () => {
    try {
      const processed = await retryFailedEmails();

      if (processed > 0) {
        console.log(`[cron] email diproses ulang: ${processed}`);
      }
    } catch (error) {
      console.error('[cron] retry email gagal', error);
    }
  });

  // ----------------------------------------------------------
  // Pengumuman terjadwal setiap menit.
  // ----------------------------------------------------------

  cron.schedule('* * * * *', async () => {
    try {
      const processed = await publishDueAnnouncements();

      if (processed > 0) {
        console.log(
          `[cron] pengumuman diproses: ${processed}`,
        );
      }
    } catch (error) {
      console.error(
        '[cron] publikasi pengumuman gagal',
        error,
      );
    }
  });

  // ----------------------------------------------------------
  // Pengingat pemeliharaan setiap hari pukul 07.00 WIB.
  // BR-48.
  // ----------------------------------------------------------

  cron.schedule(
    '0 7 * * *',
    async () => {
      try {
        const count = await remindDueMaintenance();

        if (count > 0) {
          console.log(
            `[cron] jadwal pemeliharaan diperiksa: ${count}`,
          );
        }
      } catch (error) {
        console.error(
          '[cron] pengingat pemeliharaan gagal',
          error,
        );
      }
    },
    {
      timezone: 'Asia/Jakarta',
    },
  );

  // TODO: pembentukan kas_dues tiap awal bulan.
  console.log('[cron] penjadwal aktif');
}