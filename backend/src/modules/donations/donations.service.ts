// FSD-2.32 — Logika bisnis Persembahan & Donasi
// TSD 4/5: query berparameter dan sp_record_donation untuk transaksi lintas tabel.

import { AppError } from '../../lib/AppError.js';
import { notifyRoles } from '../../lib/notify.js';
import {
  callProcedure,
  query,
  sql,
  withTransaction,
} from '../../lib/sql.js';

import type { AuthUser } from '../../types/express.js';

import type {
  CreateDonationCorrectionInput,
  CreateDonationInput,
  CreateDonorInput,
  UpdateDonorInput,
  ListDonationsQuery,
  ListDonorsQuery,
} from './donations.schema.js';

interface CountRow {
  total: number | string;
}

function escapeLike(value: string) {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '\\%')
    .replaceAll('_', '\\_')
    .replaceAll('[', '\\[');
}

async function activePeriodId() {
  const rows = await query<{ period_id: number }>(
    `SELECT TOP 1 period_id
     FROM periods
     WHERE status = N'AKTIF'
     ORDER BY start_date DESC`,
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-CFG-01',
      'Belum ada periode kepengurusan yang aktif. Hubungi Admin',
    );
  }

  return rows[0].period_id;
}

// ==================================================
// FSD-2.32 — Daftar Donatur
// ==================================================

export async function listDonors(
  input: ListDonorsQuery,
  page: number,
  perPage: number,
) {
  const params = {
    search: input.q ? `%${escapeLike(input.q)}%` : null,
  };

  const where = `
    WHERE (
      @search IS NULL
      OR donor_name LIKE @search ESCAPE N'\\'
      OR phone LIKE @search ESCAPE N'\\'
      OR email LIKE @search ESCAPE N'\\'
    )
    AND (is_active = 1 OR ${input.include_inactive ? '1' : '0'} = 1)
  `;

  const [count, rows] = await Promise.all([
    query<CountRow>(
      `SELECT COUNT(*) AS total
       FROM donors
       ${where}`,
      params,
    ),

    query(
      `SELECT
         donor_id,
         donor_name,
         phone,
         email,
         consent_public,
         is_active,
         created_at
       FROM donors
       ${where}
       ORDER BY donor_name ASC, donor_id ASC
       OFFSET @offset ROWS
       FETCH NEXT @limit ROWS ONLY`,
      {
        ...params,
        offset: (page - 1) * perPage,
        limit: perPage,
      },
    ),
  ]);

  return {
    rows,
    total: Number(count[0]?.total ?? 0),
  };
}

// ==================================================
// FSD-2.32 AF-2 — Tambah Donatur
// ==================================================

export async function createDonor(
  input: CreateDonorInput,
  user: AuthUser,
  ip?: string,
) {
  // withTransaction dipakai agar SESSION_CONTEXT pelaku
  // tersedia untuk trigger audit.
  const rows = await withTransaction(user, ip, (tx) =>
    query(
      `INSERT INTO donors (
         donor_name,
         phone,
         email,
         consent_public
       )
       OUTPUT
         inserted.donor_id,
         inserted.donor_name,
         inserted.phone,
         inserted.email,
         inserted.consent_public,
         inserted.created_at
       VALUES (
         @name,
         @phone,
         @email,
         @consent
       )`,
      {
        name: input.donor_name,
        phone: input.phone ?? null,
        email: input.email ?? null,
        consent: input.consent_public,
      },
      tx,
    ),
  );

  return rows[0];
}

// ==================================================
// FSD-2.32 — Daftar Persembahan dan Donasi
// ==================================================

export async function listDonations(
  input: ListDonationsQuery,
  page: number,
  perPage: number,
) {
  const filters = {
    search: input.q ? `%${escapeLike(input.q)}%` : null,
    donation_type: input.donation_type ?? null,
    period_id: input.period_id ?? null,
    date_from: input.date_from ?? null,
    date_to: input.date_to ?? null,
  };

  const where = `
    WHERE (@type IS NULL OR d.donation_type = @type)
      AND (@period IS NULL OR d.period_id = @period)
      AND (@date_from IS NULL OR d.received_date >= @date_from)
      AND (@date_to IS NULL OR d.received_date <= @date_to)
      AND (
        @search IS NULL
        OR ISNULL(dr.donor_name, N'Donatur anonim') LIKE @search ESCAPE N'\\'
        OR ISNULL(d.item_name, N'') LIKE @search ESCAPE N'\\'
        OR ISNULL(d.note, N'') LIKE @search ESCAPE N'\\'
        OR EXISTS (
          SELECT 1
          FROM assets ax
          WHERE ax.donation_id = d.donation_id
            AND ax.asset_code LIKE @search ESCAPE N'\\'
        )
      )
  `;

  const params = {
    search: filters.search,
    type: filters.donation_type,
    period: filters.period_id,
    date_from: filters.date_from,
    date_to: filters.date_to,
    offset: (page - 1) * perPage,
    limit: perPage,
  };

  const from = `
    FROM donations d
    LEFT JOIN donors dr
      ON dr.donor_id = d.donor_id
    LEFT JOIN asset_categories ac
      ON ac.category_id = d.item_category_id
    OUTER APPLY (
      SELECT TOP 1
        c.correction_id,
        c.reason,
        c.created_at,
        c.corrected_by,
        c.new_values
      FROM donation_corrections c
      WHERE c.donation_id = d.donation_id
      ORDER BY c.created_at DESC, c.correction_id DESC
    ) latest
  `;

  const [count, rows] = await Promise.all([
    query<CountRow>(
      `SELECT COUNT(*) AS total
       ${from}
       ${where}`,
      params,
    ),

    query(
      `SELECT
         d.donation_id,
         d.donation_type,
         d.donor_id,

         CASE
           WHEN dr.donor_id IS NULL THEN N'Donatur anonim'
           ELSE dr.donor_name
         END AS donor_name,

         dr.consent_public,

         COALESCE(
           TRY_CONVERT(
             DECIMAL(15,2),
             JSON_VALUE(latest.new_values, '$.amount')
           ),
           d.amount
         ) AS amount,

         COALESCE(
           JSON_VALUE(latest.new_values, '$.item_name'),
           d.item_name
         ) AS item_name,

         d.item_category_id,
         ac.category_name AS item_category_name,

         COALESCE(
           TRY_CONVERT(
             INT,
             JSON_VALUE(latest.new_values, '$.quantity')
           ),
           d.quantity
         ) AS quantity,

         COALESCE(
           TRY_CONVERT(
             DATE,
             JSON_VALUE(latest.new_values, '$.received_date')
           ),
           d.received_date
         ) AS received_date,

         COALESCE(
           JSON_VALUE(latest.new_values, '$.note'),
           d.note
         ) AS note,

         d.period_id,
         d.asset_id,

         (
           SELECT STRING_AGG(a.asset_code, N', ')
           FROM assets a
           WHERE a.donation_id = d.donation_id
         ) AS asset_codes,

         d.recorded_by,
         d.created_at,

         CASE
           WHEN latest.correction_id IS NULL THEN 0
           ELSE 1
         END AS has_correction,

         latest.correction_id AS latest_correction_id,
         latest.reason AS latest_correction_reason,
         latest.created_at AS latest_correction_at,
         latest.corrected_by AS latest_corrected_by

       ${from}
       ${where}

       ORDER BY d.received_date DESC, d.created_at DESC
       OFFSET @offset ROWS
       FETCH NEXT @limit ROWS ONLY`,
      params,
    ),
  ]);

  return {
    rows,
    total: Number(count[0]?.total ?? 0),
  };
}

// ==================================================
// FSD-2.32 Main Flow
// BR-78, BR-79, BR-80, BR-105
// ==================================================

// Semua perubahan lintas tabel dilakukan oleh stored procedure
// dalam satu transaksi: donations, cash_transactions,
// assets, dan asset_histories.
export async function createDonation(
  input: CreateDonationInput,
  user: AuthUser,
  ip?: string,
) {
  const periodId = await activePeriodId();
  const donor = input.new_donor;

  if (input.donor_id) {
    const d = await query<{ is_active: boolean }>(`SELECT is_active FROM donors WHERE donor_id = @id`, { id: input.donor_id });
    if (d[0] && !d[0].is_active) throw new AppError('ERR-DATA-03', 'Donatur ini sudah dinonaktifkan. Aktifkan kembali untuk mencatat donasi baru');
  }

  const { output } = await callProcedure(
    'sp_record_donation',
    {
      donation_type: {
        type: sql.NVarChar(20),
        value: input.donation_type,
      },

      donor_id: {
        type: sql.Int,
        value: input.donor_id ?? null,
      },

      amount: {
        type: sql.Decimal(15, 2),
        value: input.amount ?? null,
      },

      item_name: {
        type: sql.NVarChar(150),
        value: input.item_name ?? null,
      },

      item_category_id: {
        type: sql.Int,
        value: input.item_category_id ?? null,
      },

      quantity: {
        type: sql.Int,
        value: input.donation_type === 'BARANG'
          ? input.quantity
          : 1,
      },

      received_date: {
        type: sql.Date,
        value: input.received_date,
      },

      period_id: {
        type: sql.Int,
        value: periodId,
      },

      recorded_by: {
        type: sql.UniqueIdentifier,
        value: user.id,
      },

      note: {
        type: sql.NVarChar(1000),
        value: input.note ?? null,
      },

      donor_name: {
        type: sql.NVarChar(150),
        value: donor?.donor_name ?? null,
      },

      donor_phone: {
        type: sql.NVarChar(20),
        value: donor?.phone ?? null,
      },

      donor_email: {
        type: sql.NVarChar(150),
        value: donor?.email ?? null,
      },

      consent_public: {
        type: sql.Bit,
        value: donor?.consent_public
          ?? input.consent_public
          ?? null,
      },
    },
    {
      donation_id: sql.UniqueIdentifier,
      asset_id: sql.UniqueIdentifier,
      asset_code: sql.NVarChar(30),
      result: sql.NVarChar(30),
    },
    user,
    ip,
  );

  if (output.result !== 'SUCCESS') {
    if (output.result === 'INVALID_AMOUNT') {
      throw new AppError('ERR-VAL-08');
    }

    if (output.result === 'ARCHIVED_PERIOD') {
      throw new AppError('ERR-DATA-04');
    }

    if (
      output.result === 'DONOR_REQUIRED'
      || output.result === 'INVALID_INPUT'
    ) {
      throw new AppError('ERR-VAL-01');
    }

    throw new AppError('ERR-SYS-01');
  }

  // Notifikasi dijalankan setelah transaksi utama berhasil commit.
  // Kegagalan notifikasi tidak membatalkan pencatatan donasi.
  if (input.donation_type === 'BARANG') {
    await notifyRoles(
      ['Sarpras'],
      {
        type: 'DONATION_ASSET_CREATED',
        title: 'Aset baru dari donasi',
        message:
          `Donasi barang ${input.item_name} tercatat dan membentuk `
          + `${input.quantity} aset. Lengkapi lokasi dan kondisi aset. `
          + `Kode awal: ${String(output.asset_code ?? '-')}.`,
        relatedId: String(output.donation_id),
      },
    );
  }

  return {
    donation_id: output.donation_id,
    asset_id: output.asset_id ?? null,
    asset_code: output.asset_code ?? null,
    quantity: input.donation_type === 'BARANG'
      ? input.quantity
      : null,
  };
}

// ==================================================
// FSD-2.32 AF-1 — Riwayat Jurnal Koreksi
// ==================================================

export async function listDonationCorrections(
  donationId: string,
) {
  const exists = await query<{ donation_id: string }>(
    `SELECT donation_id
     FROM donations
     WHERE donation_id = @id`,
    { id: donationId },
  );

  if (!exists[0]) {
    throw new AppError('ERR-DATA-01', 'Donasi tidak ditemukan');
  }

  return query(
    `SELECT
       c.correction_id,
       c.donation_id,
       c.reason,
       c.old_values,
       c.new_values,
       c.corrected_by,
       u.full_name AS corrected_by_name,
       c.created_at
     FROM donation_corrections c
     JOIN users u
       ON u.user_id = c.corrected_by
     WHERE c.donation_id = @id
     ORDER BY c.created_at ASC, c.correction_id ASC`,
    { id: donationId },
  );
}

// ==================================================
// FSD-2.32 AF-1 — Tambah Jurnal Koreksi
// ==================================================

// Data donasi awal tidak pernah di-update.
// SP mencatat snapshot sebelum/sesudah koreksi dan,
// jika nominal berubah, membuat transaksi kas penyesuaian.
export async function createDonationCorrection(
  donationId: string,
  input: CreateDonationCorrectionInput,
  user: AuthUser,
  ip?: string,
) {
  const { output } = await callProcedure(
    'sp_correct_donation',
    {
      donation_id: {
        type: sql.UniqueIdentifier,
        value: donationId,
      },

      corrected_data: {
        type: sql.NVarChar(4000),
        value: JSON.stringify(input.corrected_data),
      },

      reason: {
        type: sql.NVarChar(255),
        value: input.reason,
      },

      corrected_by: {
        type: sql.UniqueIdentifier,
        value: user.id,
      },
    },
    {
      correction_id: sql.UniqueIdentifier,
      result: sql.NVarChar(30),
    },
    user,
    ip,
  );

  if (output.result !== 'SUCCESS') {
    if (output.result === 'NOT_FOUND') {
      throw new AppError('ERR-DATA-01', 'Donasi tidak ditemukan');
    }

    if (output.result === 'ARCHIVED_PERIOD') {
      throw new AppError('ERR-DATA-04');
    }

    if (output.result === 'INVALID_AMOUNT') {
      throw new AppError('ERR-VAL-08');
    }

    if (output.result === 'INVALID_FIELD') {
      throw new AppError(
        'ERR-VAL-01',
        'Field koreksi tidak sesuai dengan jenis donasi',
      );
    }

    throw new AppError('ERR-SYS-01');
  }

  return {
    correction_id: output.correction_id,
    donation_id: donationId,
  };
}

// ==================================================
// Edit & nonaktifkan donatur (soft delete)
// ==================================================

export async function updateDonor(id: number, input: UpdateDonorInput, user: AuthUser, ip?: string) {
  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  if (input.donor_name !== undefined) { sets.push('donor_name = @name'); params.name = input.donor_name; }
  if (input.phone !== undefined) { sets.push('phone = @phone'); params.phone = input.phone ?? null; }
  if (input.email !== undefined) { sets.push('email = @email'); params.email = input.email ?? null; }
  if (input.consent_public !== undefined) { sets.push('consent_public = @consent'); params.consent = input.consent_public; }
  const rows = await withTransaction(user, ip, (tx) =>
    query(
      `UPDATE donors SET ${sets.join(', ')}
       OUTPUT inserted.donor_id, inserted.donor_name, inserted.phone, inserted.email, inserted.consent_public, inserted.is_active, inserted.created_at
       WHERE donor_id = @id`,
      params,
      tx,
    ),
  );
  if (!rows[0]) throw new AppError('ERR-DATA-01', 'Donatur tidak ditemukan');
  return rows[0];
}

export async function setDonorActive(id: number, active: boolean, user: AuthUser, ip?: string) {
  const rows = await withTransaction(user, ip, (tx) =>
    query(
      `UPDATE donors SET is_active = @a
       OUTPUT inserted.donor_id, inserted.donor_name, inserted.phone, inserted.email, inserted.consent_public, inserted.is_active, inserted.created_at
       WHERE donor_id = @id`,
      { a: active ? 1 : 0, id },
      tx,
    ),
  );
  if (!rows[0]) throw new AppError('ERR-DATA-01', 'Donatur tidak ditemukan');
  return rows[0];
}
