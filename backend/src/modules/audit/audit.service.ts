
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

import type { Writable } from 'node:stream';
import ExcelJS from 'exceljs';

import { AppError } from '../../lib/AppError.js';
import { writeAudit } from '../../lib/assetRef.js';
import { query } from '../../lib/sql.js';

import { EXPORT_PART_SIZE } from './audit.schema.js';
import type {
  ExportPartQuery,
  ExportPlanQuery,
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
 * Non-SuperAdmin (PHT, Admin) hanya melihat aktivitas pengurus: aksi yang dilakukan
 * akun ber-role Admin/SuperAdmin disembunyikan.
 */
const HIDE_ADMIN_ACTORS = `AND NOT EXISTS (
        SELECT 1 FROM user_roles ur
        JOIN roles rr ON rr.role_id = ur.role_id
        WHERE ur.user_id = al.user_id AND ur.revoked_at IS NULL
          AND rr.role_name IN (N'Admin', N'SuperAdmin')
      )`;

/**
 * Membentuk kondisi filter.
 *
 * Seluruh nilai tetap dikirim sebagai parameter query,
 * bukan disisipkan langsung ke SQL.
 */
function buildAuditFilter(input: ListAuditLogsQuery, hideAdminActors = false) {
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
      ${hideAdminActors ? HIDE_ADMIN_ACTORS : ''}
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
  isSuperAdmin = false,
) {
  const { where, params } = buildAuditFilter(input, !isSuperAdmin);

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
  isSuperAdmin = false,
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
      ${isSuperAdmin ? '' : HIDE_ADMIN_ACTORS}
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

// ==================================================
// Ekspor Excel (SuperAdmin) — keyset pagination + streaming
// ==================================================

const BATCH = 2000;
const WIB_MS = 7 * 3600_000;

const wib = (v: unknown) => {
  if (!v) return '';
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : new Date(d.getTime() + WIB_MS).toISOString().replace('T', ' ').slice(0, 19);
};
// batas sel Excel 32.767 karakter
const cell = (v: string | null) => (v == null ? '' : v.length > 32000 ? `${v.slice(0, 32000)}…[dipotong]` : v);

function exportFilter(input: ExportPlanQuery) {
  return buildAuditFilter({ ...input, page: 1, per_page: 1 } as ListAuditLogsQuery);
}

/**
 * Rencana ekspor: jumlah baris dan daftar bagian beserta kursor awal tiap bagian.
 * Kursor = baris terakhir bagian sebelumnya (keyset), dihitung sekali dengan satu
 * pemindaian kolom sempit — tidak ada OFFSET besar saat mengunduh bagian.
 */
export async function planAuditExport(input: ExportPlanQuery) {
  const { where, params } = exportFilter(input);
  const from = `FROM v_audit_detail v INNER JOIN audit_logs al ON al.log_id = v.log_id ${where}`;
  const count = await query<CountRow>(`SELECT COUNT(*) AS total ${from}`, params);
  const total = Number(count[0]?.total ?? 0);
  const size = EXPORT_PART_SIZE;
  const parts = Math.max(1, Math.ceil(total / size));

  let boundaries: { ts: string; id: string; rn: number | string }[] = [];
  if (total > size) {
    boundaries = await query(
      `SELECT ts, id, rn FROM (
         SELECT CONVERT(varchar(27), v.created_at, 126) AS ts, CONVERT(varchar(36), v.log_id) AS id,
                ROW_NUMBER() OVER (ORDER BY v.created_at DESC, v.log_id DESC) AS rn
         ${from}
       ) x WHERE x.rn % @size = 0 ORDER BY x.rn`,
      { ...params, size },
    );
  }
  const list = Array.from({ length: parts }, (_, i) => {
    const b = i === 0 ? null : boundaries[i - 1];
    const rows = i === parts - 1 ? total - i * size : size;
    return {
      part: i + 1,
      rows: Math.max(0, rows),
      cursor: b ? Buffer.from(`${b.ts}|${b.id}`).toString('base64url') : null,
    };
  });
  return { total, part_size: size, parts: list };
}

function parseCursor(raw?: string) {
  if (!raw) return null;
  try {
    const [ts, id] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
    if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(ts ?? '') || !/^[0-9a-fA-F-]{36}$/.test(id ?? '')) throw new Error('x');
    return { ts: ts!, id: id! };
  } catch {
    throw new AppError('ERR-VAL-01', 'Kursor ekspor tidak valid. Muat ulang rencana ekspor.');
  }
}

/** Menulis satu bagian ekspor langsung ke stream HTTP (tanpa menampung semua baris di memori) */
export async function streamAuditExportPart(
  input: ExportPartQuery,
  out: Writable,
  user: { id: string; username: string },
  ip: string | undefined,
) {
  const { where, params } = exportFilter(input);
  const cur = parseCursor(input.cursor);
  if (input.part > 1 && !cur) throw new AppError('ERR-VAL-01', 'Kursor bagian ekspor wajib untuk bagian > 1.');

  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: false });
  wb.creator = 'Sistem Informasi KMK UNS';
  const ws = wb.addWorksheet('Audit Log', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Waktu (WIB)', key: 'waktu', width: 20 },
    { header: 'Pengguna', key: 'pengguna', width: 22 },
    { header: 'Nama', key: 'nama', width: 24 },
    { header: 'Peran', key: 'peran', width: 20 },
    { header: 'Aksi', key: 'aksi', width: 26 },
    { header: 'Objek', key: 'objek', width: 22 },
    { header: 'ID Objek', key: 'rid', width: 38 },
    { header: 'Nilai Lama', key: 'old', width: 50 },
    { header: 'Nilai Baru', key: 'new', width: 50 },
    { header: 'IP', key: 'ip', width: 16 },
  ];
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.commit();

  let after = cur;
  let remaining = EXPORT_PART_SIZE;
  let written = 0;
  while (remaining > 0) {
    const take = Math.min(BATCH, remaining);
    const rows = await query<AuditLogRow & { ts: string; id: string }>(
      `SELECT TOP (@take) v.log_id, v.created_at, al.user_email, v.username, v.full_name, v.role_names,
              v.action_type, v.resource_type, v.resource_id, v.old_values, v.new_values, v.ip_address,
              CONVERT(varchar(27), v.created_at, 126) AS ts, CONVERT(varchar(36), v.log_id) AS id
       FROM v_audit_detail v INNER JOIN audit_logs al ON al.log_id = v.log_id
       ${where}
       ${after ? `AND (v.created_at < CONVERT(datetime2, @c_ts, 126) OR (v.created_at = CONVERT(datetime2, @c_ts, 126) AND v.log_id < CONVERT(uniqueidentifier, @c_id)))` : ''}
       ORDER BY v.created_at DESC, v.log_id DESC`,
      { ...params, take, ...(after ? { c_ts: after.ts, c_id: after.id } : {}) },
    );
    for (const r of rows) {
      ws.addRow({
        waktu: wib(r.created_at),
        pengguna: r.username ?? r.user_email ?? 'sistem',
        nama: r.full_name ?? '',
        peran: r.role_names ?? '',
        aksi: r.action_type,
        objek: r.resource_type ?? '',
        rid: r.resource_id ?? '',
        old: cell(r.old_values),
        new: cell(r.new_values),
        ip: r.ip_address ?? '',
      }).commit();
    }
    written += rows.length;
    remaining -= rows.length;
    if (rows.length < take) break;
    const last = rows[rows.length - 1]!;
    after = { ts: last.ts, id: last.id };
  }
  await ws.commit();
  await wb.commit();

  // Setiap ekspor tercatat di audit log (siapa, rentang, bagian, jumlah baris)
  await writeAudit({
    userId: user.id,
    username: user.username,
    action: 'AUDIT_EXPORTED',
    resourceType: 'audit_logs',
    detail: { dari: input.date_from, sampai: input.date_to, bagian: input.part, baris: written, aksi: input.action_type ?? null, pengguna: input.user_email ?? null },
    ip,
  });
  return written;
}
