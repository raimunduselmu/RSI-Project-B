
/**
 * FSD-2.22 — Audit Log Service.
 *
 * BR-50:
 * Modul ini hanya melakukan SELECT.
 * Tidak menyediakan INSERT, UPDATE, atau DELETE audit log.
 *
 * BR-51:
 * Riwayat perubahan disediakan oleh audit_logs,
 * yang diisi melalui trigger database dan event middleware.
 *
 * TSD:
 * - Table 21: audit_logs
 * - View: v_audit_detail
 * - Index: audit_logs(user_id)
 * - Index: audit_logs(created_at)
 */

import { AppError } from '../../lib/AppError.js';
import { query } from '../../lib/sql.js';

import type {
  ListAuditLogsQuery,
} from './audit.schema.js';

/**
 * Bentuk data yang disediakan oleh v_audit_detail
 * dan audit_logs.
 */
interface AuditLogRow {
  log_id: string;
  created_at: string | Date;

  user_email: string | null;
  username: string | null;
  full_name: string | null;
  role_names: string | null;

  action_type: string;
  resource_type: string | null;
  resource_id: string | null;

  old_values: string | null;
  new_values: string | null;

  ip_address: string | null;
}

interface CountRow {
  total: number | string;
}

/**
 * Mengamankan karakter khusus LIKE.
 *
 * Pencarian user_email menggunakan pencocokan sebagian.
 * Karakter %, _, dan [ dari input tidak boleh diperlakukan
 * sebagai wildcard SQL.
 */
function escapeLike(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '\\%')
    .replaceAll('_', '\\_')
    .replaceAll('[', '\\[');
}

/**
 * Membentuk kondisi filter.
 *
 * Seluruh nilai tetap dikirim sebagai parameter query,
 * bukan disisipkan langsung ke SQL.
 */
function buildAuditFilter(input: ListAuditLogsQuery) {
  const params = {
    user_email: input.user_email
      ? escapeLike(input.user_email)
      : null,

    action_type: input.action_type ?? null,

    ip_address: input.ip_address ?? null,

    date_from: input.date_from ?? null,

    date_to: input.date_to ?? null,
  };

  const where = `
    WHERE
      (
        @user_email IS NULL
        -- Kolom filter di layar bernama "Username": cocokkan username, nama, atau email
        OR al.user_email LIKE N'%' + @user_email + N'%' ESCAPE N'\\'
        OR v.username LIKE N'%' + @user_email + N'%' ESCAPE N'\\'
        OR v.full_name LIKE N'%' + @user_email + N'%' ESCAPE N'\\'
      )
      AND (
        @action_type IS NULL
        OR v.action_type = @action_type
      )
      AND (
        @ip_address IS NULL
        OR v.ip_address = @ip_address
      )
      AND (
        @date_from IS NULL
        OR v.created_at >= CONVERT(date, @date_from, 23)
      )
      AND (
        @date_to IS NULL
        OR v.created_at < DATEADD(
          DAY,
          1,
          CONVERT(date, @date_to, 23)
        )
      )
  `;

  return {
    where,
    params,
  };
}

/**
 * GET /api/v1/admin/audit-logs
 *
 * FSD-2.22:
 * Daftar audit log dengan filter dan pagination.
 *
 * TSD:
 * Menggunakan v_audit_detail.
 *
 * audit_logs di-join untuk memperoleh user_email
 * yang disimpan sebagai snapshot saat event terjadi.
 */
export async function listAuditLogs(
  input: ListAuditLogsQuery,
) {
  const { where, params } = buildAuditFilter(input);

  const [countRows, dataRows] = await Promise.all([
    query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM v_audit_detail v
        INNER JOIN audit_logs al
          ON al.log_id = v.log_id
        ${where}
      `,
      params,
    ),

    query<AuditLogRow>(
      `
        SELECT
          v.log_id,
          v.created_at,

          al.user_email,

          v.username,
          v.full_name,
          v.role_names,

          v.action_type,
          v.resource_type,
          v.resource_id,

          v.old_values,
          v.new_values,

          v.ip_address
        FROM v_audit_detail v
        INNER JOIN audit_logs al
          ON al.log_id = v.log_id
        ${where}
        ORDER BY
          v.created_at DESC,
          v.log_id DESC
        OFFSET @offset ROWS
        FETCH NEXT @per_page ROWS ONLY
      `,
      {
        ...params,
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

/**
 * GET /api/v1/admin/audit-logs/:id
 *
 * FSD-2.22 Step 4:
 * Menampilkan old_values dan new_values.
 *
 * Log tidak ditemukan:
 * ERR-DATA-01.
 *
 * Data JSON dikembalikan sebagai string sesuai tipe
 * penyimpanan NVARCHAR(MAX) pada TSD Table 21.
 */
export async function getAuditLogById(
  logId: string,
): Promise<AuditLogRow> {
  const rows = await query<AuditLogRow>(
    `
      SELECT
        v.log_id,
        v.created_at,

        al.user_email,

        v.username,
        v.full_name,
        v.role_names,

        v.action_type,
        v.resource_type,
        v.resource_id,

        v.old_values,
        v.new_values,

        v.ip_address
      FROM v_audit_detail v
      INNER JOIN audit_logs al
        ON al.log_id = v.log_id
      WHERE v.log_id = @log_id
    `,
    {
      log_id: logId,
    },
  );

  const log = rows[0];

  if (!log) {
    throw new AppError(
      'ERR-DATA-01',
      'Audit log tidak ditemukan',
    );
  }

  return log;
}
