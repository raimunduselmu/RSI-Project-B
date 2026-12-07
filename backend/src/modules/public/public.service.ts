// FSD-2.46 — Cek Status publik.
// FSD-2.18 — Dashboard Transparansi Donatur.

import { AppError } from '../../lib/AppError.js';
import { samePhone } from '../../lib/phone.js';
import { query } from '../../lib/sql.js';
import { writeAudit } from '../../lib/assetRef.js';
import { sarprasWaLink } from '../loans/loans.service.js';

import type {
  DonorTransparencyQuery,
} from './public.schema.js';

// ==================================================
// FSD-2.46 — Cek Status Publik
// ==================================================

export async function checkStatus(
  code: string,
  phone: string,
) {
  if (code.startsWith('PJM-')) {
    return loanStatus(code, phone);
  }
  if (code.startsWith('INT-')) {
    return intentionStatus(code, phone);
  }
  if (code.startsWith('PST-')) {
    return careStatus(code, phone);
  }

  if (code.startsWith('REG-')) {
    return registrationStatus(code, phone);
  }
  throw new AppError('ERR-STS-01');
}

/** FSD-2.30: status pendaftaran kegiatan */
async function registrationStatus(code: string, phone: string) {
  const [r] = await query<{ participant_phone: string; status: string; attended: boolean; event_name: string; start_at: Date; end_at: Date }>(
    `SELECT r.participant_phone, r.status, r.attended, e.event_name, e.start_at, e.end_at
     FROM event_registrations r JOIN events e ON e.event_id = r.event_id WHERE r.reg_code = @code`,
    { code },
  );
  if (!r || !samePhone(r.participant_phone, phone)) throw new AppError('ERR-STS-01');
  return {
    type: 'PENDAFTARAN',
    code,
    status: r.status === 'TERDAFTAR' && r.attended ? 'HADIR' : r.status,
    item: r.event_name,
    schedule: { start_at: r.start_at, end_at: r.end_at },
    decided_at: null,
    reject_reason: null,
  };
}

/** FSD-2.36: status intensi misa */
async function intentionStatus(code: string, phone: string) {
  const [r] = await query<{ requester_phone: string; status: string; title: string | null; start_at: Date | null; end_at: Date | null; decision_note: string | null; decided_at: Date | null }>(
    `SELECT mi.requester_phone, mi.status, ls.title, ls.start_at, ls.end_at, mi.decision_note, mi.decided_at
     FROM mass_intentions mi LEFT JOIN liturgy_schedules ls ON ls.schedule_id = mi.schedule_id
     WHERE mi.intention_code = @code`,
    { code },
  );
  if (!r || !samePhone(r.requester_phone, phone)) throw new AppError('ERR-STS-01');
  return {
    type: 'INTENSI',
    code,
    status: r.status,
    item: r.title,
    schedule: r.start_at ? { start_at: r.start_at, end_at: r.end_at } : null,
    decided_at: r.decided_at,
    reject_reason: r.status === 'DITOLAK' ? r.decision_note : null,
  };
}

/** FSD-2.37: status pendampingan — hanya status & jadwal, TANPA isi keperluan/ringkasan (rahasia) */
async function careStatus(code: string, phone: string) {
  const [r] = await query<{ requester_phone: string; status: string; care_type: string; scheduled_at: Date | null }>(
    `SELECT requester_phone, status, care_type, scheduled_at FROM pastoral_cares WHERE care_code = @code`,
    { code },
  );
  if (!r || !samePhone(r.requester_phone, phone)) throw new AppError('ERR-STS-01');
  return {
    type: 'PASTORAL',
    code,
    status: r.status,
    item: r.care_type,
    schedule: r.scheduled_at ? { start_at: r.scheduled_at, end_at: null } : null,
    decided_at: null,
    reject_reason: null,
  };
}

async function loanStatus(
  code: string,
  phone: string,
) {
  const rows = await query<{
    loan_code: string;
    borrower_name: string;
    borrower_phone: string;
    request_type: string;
    room_name: string | null;
    asset_names: string | null;
    start_at: Date;
    end_at: Date;
    status: string;
    reject_reason: string | null;
    reviewed_at: Date | null;
  }>(
    `SELECT
       lr.loan_code,
       lr.borrower_name,
       lr.borrower_phone,
       lr.request_type,
       r.room_name,

       (SELECT STRING_AGG(g.label, N', ') FROM (SELECT a.asset_name + CASE WHEN COUNT(*) > 1 THEN N' (' + CAST(COUNT(*) AS NVARCHAR(10)) + N'x)' ELSE N'' END AS label FROM loan_items li JOIN assets a ON a.asset_id = li.asset_id WHERE li.loan_id = lr.loan_id GROUP BY a.asset_name) g) AS asset_names,

       lr.start_at,
       lr.end_at,
       lr.status,
       lr.reject_reason,
       lr.reviewed_at

     FROM loan_requests lr

     LEFT JOIN rooms r
       ON r.room_id = lr.room_id

     WHERE lr.loan_code = @code`,
    { code },
  );

  const l = rows[0];

  // Pesan sama untuk kode tidak ada dan telepon salah.
  if (!l || !samePhone(l.borrower_phone, phone)) {
    throw new AppError('ERR-STS-01');
  }

  return {
    type: 'PEMINJAMAN',
    code: l.loan_code,
    status: l.status,

    item: l.request_type === 'RUANGAN'
      ? l.room_name
      : l.asset_names,

    schedule: {
      start_at: l.start_at,
      end_at: l.end_at,
    },

    decided_at: l.reviewed_at,
    reject_reason: l.reject_reason,

    pic_wa_link: await sarprasWaLink(
      l.loan_code,
      l.borrower_name,
    ),
  };
}

/**
 * FSD-2.46 — Batalkan pengajuan dari halaman Cek Status.
 * Peminjaman (PJM) boleh dibatalkan selama masih MENUNGGU/DISETUJUI dan waktu mulai belum tiba.
 * Persetujuan tidak mengubah status aset, jadi cukup mengubah status pengajuan.
 */
export async function cancelRequest(code: string, phone: string, ip?: string) {
  if (code.startsWith('REG-')) {
    return cancelRegistration(code, phone, ip);
  }
  if (!code.startsWith('PJM-')) {
    // Intensi & pendampingan dibatalkan dengan menghubungi Pastor.
    throw new AppError('ERR-STS-01');
  }

  const rows = await query<{ loan_id: string; borrower_phone: string; status: string; start_at: Date }>(
    `SELECT loan_id, borrower_phone, status, start_at FROM loan_requests WHERE loan_code = @code`,
    { code },
  );
  const l = rows[0];
  if (!l || !samePhone(l.borrower_phone, phone)) {
    throw new AppError('ERR-STS-01');
  }
  if (!['MENUNGGU', 'DISETUJUI'].includes(l.status)) {
    throw new AppError('ERR-LOAN-03', 'Pengajuan ini sudah diproses lebih lanjut dan tidak dapat dibatalkan.');
  }
  if (new Date(l.start_at).getTime() <= Date.now()) {
    throw new AppError('ERR-LOAN-03', 'Waktu peminjaman sudah dimulai, pengajuan tidak dapat dibatalkan.');
  }

  const updated = await query<{ loan_id: string }>(
    `UPDATE loan_requests SET status = N'DIBATALKAN'
     OUTPUT inserted.loan_id
     WHERE loan_code = @code AND status IN (N'MENUNGGU', N'DISETUJUI')`,
    { code },
  );
  if (updated.length === 0) {
    throw new AppError('ERR-LOAN-03');
  }

  await writeAudit({
    action: 'UPDATE',
    resourceType: 'loan_requests',
    resourceId: l.loan_id,
    detail: { status: 'DIBATALKAN', oleh: 'peminjam (cek status publik)', status_sebelumnya: l.status },
    ip: ip ?? null,
  });

  return { code, status: 'DIBATALKAN' };
}

// ==================================================
// FSD-2.18 — Dashboard Transparansi Donatur
// BR-42, BR-43, BR-80, BR-87
// TSD 5.2, 5.3, 7.2
// ==================================================

interface CountRow {
  total: number | string;
}

interface TransparencySummaryRow {
  total_assets: number | string;

  condition_good: number | string;
  condition_light_damage: number | string;
  condition_heavy_damage: number | string;

  status_available: number | string;
  status_borrowed: number | string;
  status_in_use: number | string;
  status_maintenance: number | string;
  status_lost: number | string;
  status_inactive: number | string;

  total_utilization: number | string;
}

interface FinancialSummaryRow {
  period_id: number;
  period_name: string;
  total_public_receipts: number | string;
  total_cash_expenses: number | string;
}

const numberValue = (
  value: number | string | null | undefined,
) => Number(value ?? 0);

/**
 * FSD-2.18 Main Flow.
 *
 * Mengambil daftar aset donasi/hibah, ringkasan kondisi,
 * status, frekuensi pemanfaatan, dan ringkasan keuangan publik.
 *
 * Identitas donatur dimasking oleh SQL view.
 * Data pribadi peminjam tidak diambil oleh endpoint ini.
 */
export async function getDonorTransparency(
  input: DonorTransparencyQuery,
  page: number,
  perPage: number,
) {
  const params = {
    donor_name: input.donor_name ?? null,
    year: input.year ?? null,

    offset: (page - 1) * perPage,
    limit: perPage,
  };

  // Filter menggunakan CHARINDEX agar karakter pencarian
  // tidak diperlakukan sebagai wildcard LIKE.
  const where = `
    WHERE (
      @donor_name IS NULL
      OR CHARINDEX(
        LOWER(@donor_name),
        LOWER(donor_display)
      ) > 0
    )
    AND (
      @year IS NULL
      OR YEAR(acquired_date) = @year
    )
  `;

  const [
    countRows,
    assets,
    summaryRows,
    financialRows,
  ] = await Promise.all([

    // --------------------------------------------------
    // Jumlah seluruh aset sesuai filter.
    // --------------------------------------------------

    query<CountRow>(
      `SELECT COUNT_BIG(*) AS total
       FROM dbo.v_donor_transparency
       ${where}`,
      params,
    ),

    // --------------------------------------------------
    // Daftar aset dengan pagination.
    // --------------------------------------------------

    query(
      `SELECT
         asset_id,
         asset_code,
         donor_display,
         source_type,
         asset_name,
         category_name,
         location_text,
         asset_condition,
         status,
         acquired_date,
         loan_count

       FROM dbo.v_donor_transparency

       ${where}

       ORDER BY
         acquired_date DESC,
         asset_name ASC,
         asset_id ASC

       OFFSET @offset ROWS
       FETCH NEXT @limit ROWS ONLY`,
      params,
    ),

    // --------------------------------------------------
    // Ringkasan jumlah aset, kondisi, status,
    // dan frekuensi pemanfaatan.
    // --------------------------------------------------

    query<TransparencySummaryRow>(
      `SELECT
         COUNT_BIG(*) AS total_assets,

         SUM(
           CASE
             WHEN asset_condition = N'BAIK'
             THEN 1 ELSE 0
           END
         ) AS condition_good,

         SUM(
           CASE
             WHEN asset_condition = N'RUSAK_RINGAN'
             THEN 1 ELSE 0
           END
         ) AS condition_light_damage,

         SUM(
           CASE
             WHEN asset_condition = N'RUSAK_BERAT'
             THEN 1 ELSE 0
           END
         ) AS condition_heavy_damage,

         SUM(
           CASE
             WHEN status = N'TERSEDIA'
             THEN 1 ELSE 0
           END
         ) AS status_available,

         SUM(
           CASE
             WHEN status = N'DIPINJAM'
             THEN 1 ELSE 0
           END
         ) AS status_borrowed,

         SUM(
           CASE
             WHEN status = N'DIGUNAKAN'
             THEN 1 ELSE 0
           END
         ) AS status_in_use,

         SUM(
           CASE
             WHEN status = N'PEMELIHARAAN'
             THEN 1 ELSE 0
           END
         ) AS status_maintenance,

         SUM(
           CASE
             WHEN status = N'HILANG'
             THEN 1 ELSE 0
           END
         ) AS status_lost,

         SUM(
           CASE
             WHEN status = N'NONAKTIF'
             THEN 1 ELSE 0
           END
         ) AS status_inactive,

         COALESCE(
           SUM(CAST(loan_count AS BIGINT)),
           0
         ) AS total_utilization

       FROM dbo.v_donor_transparency

       ${where}`,
      params,
    ),

    // --------------------------------------------------
    // AF-3 — Ringkasan keuangan publik.
    // --------------------------------------------------

    getPublicFinancialSummary(input.year),
  ]);

  const total = numberValue(countRows[0]?.total);
  const summary = summaryRows[0];

  // AF-1: Tidak ditemukan donatur berdasarkan nama.
  // EF-1: Tidak ada data transparansi sama sekali.
  if (
    total === 0
    && !input.donor_name
    && financialRows.length === 0
  ) {
    throw new AppError('ERR-DATA-01');
  }

  return {
    total,

    summary: {
      total_assets: numberValue(summary?.total_assets),

      by_condition: {
        BAIK: numberValue(summary?.condition_good),
        RUSAK_RINGAN: numberValue(
          summary?.condition_light_damage,
        ),
        RUSAK_BERAT: numberValue(
          summary?.condition_heavy_damage,
        ),
      },

      by_status: {
        TERSEDIA: numberValue(summary?.status_available),
        DIPINJAM: numberValue(summary?.status_borrowed),
        DIGUNAKAN: numberValue(summary?.status_in_use),
        PEMELIHARAAN: numberValue(
          summary?.status_maintenance,
        ),
        HILANG: numberValue(summary?.status_lost),
        NONAKTIF: numberValue(summary?.status_inactive),
      },

      total_utilization: numberValue(
        summary?.total_utilization,
      ),
    },

    assets,

    financial_summary: financialRows.map((row) => ({
      period_id: row.period_id,
      period_name: row.period_name,

      total_public_receipts: numberValue(
        row.total_public_receipts,
      ),

      total_cash_expenses: numberValue(
        row.total_cash_expenses,
      ),
    })),
  };
}

// ==================================================
// FSD-2.18 AF-3 — Ringkasan Keuangan Publik
// BR-80, BR-87
// ==================================================

/**
 * Penerimaan:
 * - Hanya donasi UANG/PERSEMBAHAN.
 * - Hanya transaksi MASUK berstatus DISETUJUI.
 * - Donatur harus memiliki consent_public = 1.
 *
 * Pengeluaran:
 * - Hanya transaksi KELUAR berstatus DISETUJUI.
 * - Ditampilkan sebagai agregat pengeluaran kas per periode.
 *
 * Catatan:
 * Skema saat ini belum menghubungkan transaksi KELUAR
 * dengan donasi tertentu melalui source_ref.
 */
async function getPublicFinancialSummary(
  year?: number,
) {
  return query<FinancialSummaryRow>(
    `WITH public_receipts AS (

       SELECT
         ct.period_id,
         SUM(ct.amount) AS total_public_receipts

       FROM dbo.cash_transactions ct

       INNER JOIN dbo.donations d
         ON TRY_CONVERT(
           UNIQUEIDENTIFIER,
           ct.source_ref
         ) = d.donation_id

       INNER JOIN dbo.donors dr
         ON dr.donor_id = d.donor_id
        AND dr.consent_public = 1

       WHERE ct.transaction_type = N'MASUK'
         AND ct.status = N'DISETUJUI'

         AND d.donation_type IN (
           N'UANG',
           N'PERSEMBAHAN'
         )

         AND (
           @year IS NULL
           OR YEAR(ct.transaction_date) = @year
         )

       GROUP BY ct.period_id
     ),

     approved_expenses AS (

       SELECT
         period_id,
         SUM(amount) AS total_cash_expenses

       FROM dbo.cash_transactions

       WHERE transaction_type = N'KELUAR'
         AND status = N'DISETUJUI'

         AND (
           @year IS NULL
           OR YEAR(transaction_date) = @year
         )

       GROUP BY period_id
     )

     SELECT
       p.period_id,
       p.period_name,

       r.total_public_receipts,

       COALESCE(
         e.total_cash_expenses,
         0
       ) AS total_cash_expenses

     FROM public_receipts r

     INNER JOIN dbo.periods p
       ON p.period_id = r.period_id

     LEFT JOIN approved_expenses e
       ON e.period_id = r.period_id

     ORDER BY
       p.start_date DESC,
       p.period_id DESC`,
    {
      year: year ?? null,
    },
  );
}
/** FSD-2.30: peserta membatalkan pendaftaran sebelum kegiatan dimulai (kuota kembali tersedia) */
async function cancelRegistration(code: string, phone: string, ip?: string) {
  const [r] = await query<{ registration_id: string; participant_phone: string; status: string; start_at: Date }>(
    `SELECT r.registration_id, r.participant_phone, r.status, e.start_at
     FROM event_registrations r JOIN events e ON e.event_id = r.event_id WHERE r.reg_code = @code`,
    { code },
  );
  if (!r || !samePhone(r.participant_phone, phone)) throw new AppError('ERR-STS-01');
  if (r.status !== 'TERDAFTAR') throw new AppError('ERR-LOAN-03', 'Pendaftaran ini sudah dibatalkan.');
  if (new Date(r.start_at).getTime() <= Date.now()) throw new AppError('ERR-LOAN-03', 'Kegiatan sudah dimulai, pendaftaran tidak dapat dibatalkan.');
  await query(`UPDATE event_registrations SET status = N'DIBATALKAN' WHERE registration_id = @id AND status = N'TERDAFTAR'`, { id: r.registration_id });
  await writeAudit({ action: 'UPDATE', resourceType: 'event_registrations', resourceId: r.registration_id, detail: { status: 'DIBATALKAN', oleh: 'peserta (cek status publik)' }, ip: ip ?? null });
  return { code, status: 'DIBATALKAN' };
}
