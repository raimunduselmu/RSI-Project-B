
// ============================================================
// FSD-2.23: Service Kelola Data Umat
// SRS: FR-019, FR-021, FR-053
// BR: BR-56, BR-57, BR-58, BR-114
// TSD: Table 62, Endpoint Matrix 3.2, Audit 5.4
// ============================================================

import { AppError } from '../../lib/AppError.js';
import {
  query,
  withTransaction,
  isUniqueViolation,
} from '../../lib/sql.js';

import type { AuthUser } from '../../types/express.js';

import type {
  CreateMemberInput,
  ListMembersQuery,
  UpdateMemberInput,
  UpdateMemberStatusInput,
} from './members.schema.js';

// ============================================================
// TYPES
// ============================================================

interface MemberRow {
  member_id: string;
  full_name: string;
  member_category: string;
  nim_nip: string | null;
  phone: string | null;
  email: string | null;
  faculty: string | null;
  entry_year: number | null;
  status: string;
  consent_given: boolean;
  show_in_directory: boolean;
  is_deleted?: boolean;
}

interface CountRow {
  total: number | string;
}

// ============================================================
// HELPER
// ============================================================

function escapeLike(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '\\%')
    .replaceAll('_', '\\_')
    .replaceAll('[', '\\[');
}

function mapUniqueError(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new AppError(
      'ERR-DATA-02',
      'NIM/NIP atau email sudah terdaftar',
    );
  }

  throw error;
}

// ============================================================
// FSD-2.23 MAIN FLOW STEP 1
// GET /members
//
// BR-57: Akses dibatasi oleh middleware RBAC.
// BR-58: Data soft-delete tidak ditampilkan.
// TSD Table 62: entry_year.
// ============================================================

export async function listMembers(
  input: ListMembersQuery,
) {
  const search = input.q
    ? `%${escapeLike(input.q)}%`
    : null;

  const filters = {
    search,
    category: input.member_category ?? null,
    status: input.status ?? null,
    entry_year: input.entry_year ?? null,
  };

  const where = `
    WHERE m.is_deleted = 0

      AND (
        @search IS NULL
        OR m.full_name LIKE @search ESCAPE '\\'
        OR m.nim_nip LIKE @search ESCAPE '\\'
      )

      AND (
        @category IS NULL
        OR m.member_category = @category
      )

      AND (
        @status IS NULL
        OR m.status = @status
      )

      AND (
        @entry_year IS NULL
        OR m.entry_year = @entry_year
      )
      AND (
        @entry_year IS NULL
        OR entry_year = @entry_year
      )
  `;

  const [countRows, dataRows] = await Promise.all([
    query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM dbo.members m
        ${where}
      `,
      filters,
    ),

    query<MemberRow>(
      `
        SELECT
          m.member_id,
          m.full_name,
          m.member_category,
          m.nim_nip,
          m.phone,
          m.email,
          m.faculty,
          m.entry_year,
          m.status,
          m.consent_given,
          m.show_in_directory

        FROM dbo.members m

        ${where}

        ORDER BY
          m.full_name ASC,
          m.member_id ASC

        OFFSET @offset ROWS
        FETCH NEXT @per_page ROWS ONLY
      `,
      {
        ...filters,
        offset: (input.page - 1) * input.per_page,
        per_page: input.per_page,
      },
    ),
  ]);

  return {
    data: dataRows,
    total: Number(countRows[0]?.total ?? 0),
  };
}

// ============================================================
// FSD-2.23 MAIN FLOW STEP 2-4
// POST /members
//
// BR-114: Consent wajib.
// BR-56: Kategori umat sesuai enum.
// TSD Table 62: members.
// Audit: trg_audit_changes_members.
// ============================================================

export async function createMember(
  input: CreateMemberInput,
  user: AuthUser,
  ip?: string,
): Promise<MemberRow> {
  try {
    return await withTransaction(
      user,
      ip,
      async (tx) => {
        // ----------------------------------------------------
        // FSD Main Flow Step 3
        // Pemeriksaan duplikasi NIM/NIP dan email.
        //
        // UPDLOCK + HOLDLOCK mengurangi race condition.
        // UNIQUE INDEX database tetap menjadi perlindungan final.
        // ----------------------------------------------------

        const duplicate = await query<{ member_id: string }>(
          `
            SELECT TOP (1)
              member_id

            FROM dbo.members WITH (UPDLOCK, HOLDLOCK)

            WHERE
              (
                @nim_nip IS NOT NULL
                AND nim_nip = @nim_nip
              )

              OR

              (
                @email IS NOT NULL
                AND LOWER(email) = LOWER(@email)
              )
          `,
          {
            nim_nip: input.nim_nip ?? null,
            email: input.email ?? null,
          },
          tx,
        );

        if (duplicate.length > 0) {
          throw new AppError(
            'ERR-DATA-02',
            'NIM/NIP atau email sudah terdaftar',
          );
        }

        // ----------------------------------------------------
        // FSD Main Flow Step 4
        // Insert data umat.
        //
        // Audit dibuat oleh trigger database dalam transaksi
        // yang sama. Tidak membuat audit manual agar tidak
        // terjadi audit ganda.
        // ----------------------------------------------------

        const inserted = await query<MemberRow>(
          `
            INSERT INTO dbo.members (
              full_name,
              member_category,
              nim_nip,
              phone,
              email,
              faculty,
              entry_year,
              status,
              consent_given,
              show_in_directory
            )

            OUTPUT
              inserted.member_id,
              inserted.full_name,
              inserted.member_category,
              inserted.nim_nip,
              inserted.phone,
              inserted.email,
              inserted.faculty,
              inserted.entry_year,
              inserted.status,
              inserted.consent_given,
              inserted.show_in_directory,
              inserted.is_deleted

            VALUES (
              @full_name,
              @member_category,
              @nim_nip,
              @phone,
              @email,
              @faculty,
              @entry_year,
              @status,
              @consent_given,
              @show_in_directory
            )
          `,
          {
            full_name: input.full_name,
            member_category: input.member_category,
            nim_nip: input.nim_nip ?? null,
            phone: input.phone ?? null,
            email: input.email ?? null,
            faculty: input.faculty ?? null,
            entry_year: input.entry_year ?? null,
            status: input.status,
            consent_given: input.consent_given,
            show_in_directory:
              input.consent_given
                ? input.show_in_directory
                : false,
          },
          tx,
        );

        if (!inserted[0]) {
          throw new Error(
            'Insert data umat tidak menghasilkan record',
          );
        }

        return inserted[0];
      },
    );
  } catch (error) {
    mapUniqueError(error);
  }
}

// ============================================================
// FSD-2.23
// GET /members/:id
//
// BR-57: Detail hanya untuk Admin, PHT, Pastor.
// BR-58: Data soft-delete tidak ditampilkan.
// ============================================================

export async function getMemberById(
  memberId: string,
): Promise<MemberRow> {
  const rows = await query<MemberRow>(
    `
      SELECT
        member_id,
        full_name,
        member_category,
        nim_nip,
        phone,
        email,
        faculty,
        entry_year,
        status,
        consent_given,
        show_in_directory,
        is_deleted

      FROM dbo.members

      WHERE member_id = @member_id
        AND is_deleted = 0
    `,
    {
      member_id: memberId,
    },
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-DATA-01',
      'Data umat tidak ditemukan',
    );
  }

  return rows[0];
}

// ============================================================
// FSD-2.23
// PATCH /members/:id
//
// BR-114:
// - Consent ditarik -> direktori disembunyikan.
// - Consent ditarik -> status menjadi NONAKTIF.
// - Data tidak dihapus permanen.
// - Audit dibuat oleh trigger.
// ============================================================

export async function updateMember(
  memberId: string,
  input: UpdateMemberInput,
  user: AuthUser,
  ip?: string,
): Promise<MemberRow> {
  try {
    return await withTransaction(
      user,
      ip,
      async (tx) => {
        const existingRows = await query<MemberRow>(
          `
            SELECT
              member_id,
              full_name,
              member_category,
              nim_nip,
              phone,
              email,
              faculty,
              entry_year,
              status,
              consent_given,
              show_in_directory

            FROM dbo.members WITH (UPDLOCK, ROWLOCK)

            WHERE member_id = @member_id
              AND is_deleted = 0
          `,
          { member_id: memberId },
          tx,
        );

        const existing = existingRows[0];

        if (!existing) {
          throw new AppError(
            'ERR-DATA-01',
            'Data umat tidak ditemukan',
          );
        }

        const nextConsent =
          input.consent_given ?? existing.consent_given;

        if (
          !nextConsent &&
          input.show_in_directory === true
        ) {
          throw new AppError(
            'ERR-VAL-01',
            'Direktori membutuhkan persetujuan pemilik data',
          );
        }

        const nextDirectory = nextConsent
          ? (
              input.show_in_directory ??
              existing.show_in_directory
            )
          : false;

        // ----------------------------------------------------
        // Kolom SQL ditentukan secara statis.
        // Tidak ada nama kolom dari request yang disisipkan
        // langsung ke SQL.
        // ----------------------------------------------------

        const assignments: string[] = [];

        const params: Record<string, unknown> = {
          member_id: memberId,
        };

        const fields = [
          'full_name',
          'member_category',
          'nim_nip',
          'phone',
          'email',
          'faculty',
          'entry_year',
        ] as const;

        for (const field of fields) {
          if (input[field] !== undefined) {
            assignments.push(
              `${field} = @${field}`,
            );

            params[field] = input[field];
          }
        }

        if (input.consent_given !== undefined) {
          assignments.push(
            'consent_given = @consent_given',
          );

          params.consent_given = input.consent_given;
        }

        if (
          input.show_in_directory !== undefined ||
          input.consent_given === false
        ) {
          assignments.push(
            'show_in_directory = @show_in_directory',
          );

          params.show_in_directory = nextDirectory;
        }

        if (input.consent_given === false) {
          assignments.push(
            'status = @status',
          );

          params.status = 'NONAKTIF';
        }

        if (assignments.length === 0) {
          throw new AppError(
            'ERR-VAL-01',
            'Tidak ada perubahan data',
          );
        }

        // ----------------------------------------------------
        // FSD Main Flow Step 3
        // Validasi keunikan data.
        // ----------------------------------------------------

        if (
          input.nim_nip !== undefined ||
          input.email !== undefined
        ) {
          const duplicate = await query<{ member_id: string }>(
            `
              SELECT TOP (1)
                member_id

              FROM dbo.members WITH (UPDLOCK, HOLDLOCK)

              WHERE member_id <> @member_id

                AND (
                  (
                    @nim_nip IS NOT NULL
                    AND nim_nip = @nim_nip
                  )

                  OR

                  (
                    @email IS NOT NULL
                    AND LOWER(email) = LOWER(@email)
                  )
                )
            `,
            {
              member_id: memberId,
              nim_nip:
                input.nim_nip === undefined
                  ? null
                  : input.nim_nip,
              email:
                input.email === undefined
                  ? null
                  : input.email,
            },
            tx,
          );

          if (duplicate.length > 0) {
            throw new AppError(
              'ERR-DATA-02',
              'NIM/NIP atau email sudah terdaftar',
            );
          }
        }

        // ----------------------------------------------------
        // Update atomik.
        // ----------------------------------------------------

        const updated = await query<MemberRow>(
          `
            UPDATE dbo.members

            SET ${assignments.join(', ')}

            OUTPUT
              inserted.member_id,
              inserted.full_name,
              inserted.member_category,
              inserted.nim_nip,
              inserted.phone,
              inserted.email,
              inserted.faculty,
              inserted.entry_year,
              inserted.status,
              inserted.consent_given,
              inserted.show_in_directory,
              inserted.is_deleted

            WHERE member_id = @member_id
              AND is_deleted = 0
          `,
          params,
          tx,
        );

        if (!updated[0]) {
          throw new AppError(
            'ERR-DATA-01',
            'Data umat tidak ditemukan',
          );
        }

        return updated[0];
      },
    );
  } catch (error) {
    mapUniqueError(error);
  }
}

// ============================================================
// FSD-2.23 AF-1
// PATCH /members/:id/status
//
// BR-58: Status tidak menghapus data umat.
// Audit: alasan dan status lama/baru disimpan.
// ============================================================

export async function updateMemberStatus(
  memberId: string,
  input: UpdateMemberStatusInput,
  user: AuthUser,
  ip?: string,
) {
  return withTransaction(
    user,
    ip,
    async (tx) => {
      const existingRows = await query<MemberRow>(
        `
          SELECT
            member_id,
            full_name,
            member_category,
            nim_nip,
            phone,
            email,
            faculty,
            entry_year,
            status,
            consent_given,
            show_in_directory

          FROM dbo.members WITH (UPDLOCK, ROWLOCK)

          WHERE member_id = @member_id
            AND is_deleted = 0
        `,
        { member_id: memberId },
        tx,
      );

      const existing = existingRows[0];

      if (!existing) {
        throw new AppError(
          'ERR-DATA-01',
          'Data umat tidak ditemukan',
        );
      }

      if (input.status === existing.status) {
        throw new AppError(
          'ERR-VAL-01',
          'Status umat sudah sesuai',
        );
      }

      if (
        input.status === 'AKTIF' &&
        !existing.consent_given
      ) {
        throw new AppError(
          'ERR-VAL-01',
          'Persetujuan pengelolaan data wajib diberikan sebelum umat diaktifkan',
        );
      }

      // Alasan diteruskan ke trigger melalui SESSION_CONTEXT.
      await query(
        `
          EXEC sys.sp_set_session_context
            @key = N'member_change_reason',
            @value = @reason
        `,
        {
          reason: input.reason,
        },
        tx,
      );

      try {
        const updated = await query<MemberRow>(
          `
            UPDATE dbo.members

            SET status = @status

            OUTPUT
              inserted.member_id,
              inserted.full_name,
              inserted.member_category,
              inserted.nim_nip,
              inserted.phone,
              inserted.email,
              inserted.faculty,
              inserted.entry_year,
              inserted.status,
              inserted.consent_given,
              inserted.show_in_directory,
              inserted.is_deleted

            WHERE member_id = @member_id
              AND is_deleted = 0
          `,
          {
            member_id: memberId,
            status: input.status,
          },
          tx,
        );

        if (!updated[0]) {
          throw new AppError(
            'ERR-DATA-01',
            'Data umat tidak ditemukan',
          );
        }

        return {
          ...updated[0],
          reason: input.reason,
        };
      } finally {
        await query(
          `
            EXEC sys.sp_set_session_context
              @key = N'member_change_reason',
              @value = NULL
          `,
          {},
          tx,
        );
      }
    },
  );
}

// ============================================================
// FSD-2.23 FR-019 + BR-58
// DELETE /members/:id
//
// Soft-delete saja.
// Data dan riwayat tidak dihapus permanen.
// Hanya Admin sesuai TSD Endpoint Matrix.
// ============================================================

export async function softDeleteMember(
  memberId: string,
  user: AuthUser,
  ip?: string,
) {
  return withTransaction(
    user,
    ip,
    async (tx) => {
      const existing = await query<{ member_id: string }>(
        `
          SELECT member_id
          FROM dbo.members WITH (UPDLOCK, ROWLOCK)
          WHERE member_id = @member_id
            AND is_deleted = 0
        `,
        { member_id: memberId },
        tx,
      );

      if (!existing[0]) {
        throw new AppError(
          'ERR-DATA-01',
          'Data umat tidak ditemukan',
        );
      }

      const updated = await query<{
        member_id: string;
        is_deleted: boolean;
        status: string;
      }>(
        `
          UPDATE dbo.members

          SET
            is_deleted = 1,
            show_in_directory = 0,
            status = N'NONAKTIF'

          OUTPUT
            inserted.member_id,
            inserted.is_deleted,
            inserted.status

          WHERE member_id = @member_id
            AND is_deleted = 0
        `,
        { member_id: memberId },
        tx,
      );

      if (!updated[0]) {
        throw new AppError(
          'ERR-DATA-01',
          'Data umat tidak ditemukan',
        );
      }

      return updated[0];
    },
  );
}
