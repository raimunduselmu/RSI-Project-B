
/**
 * FSD-2.40 — Kelola Dokumen & Arsip.
 *
 * BR-98  : PDF/JPG/PNG/DOCX maksimal 10 MB.
 * BR-99  : Versi dokumen lama tidak dihapus.
 * BR-100 : Dokumen RAHASIA dibatasi berdasarkan role.
 *
 * TSD:
 * Table 54 document_categories
 * Table 55 documents
 * Table 56 document_versions
 *
 * document_access_roles merupakan ekstensi database yang
 * diperlukan untuk menyimpan izin role pada dokumen RAHASIA.
 */

import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { AppError } from '../../lib/AppError.js';
import { writeAudit } from '../../lib/assetRef.js';
import {
  query,
  withTransaction,
  sql,
} from '../../lib/sql.js';

import { removeFile } from '../../lib/storage.js';

import type { AuthUser } from '../../types/express.js';
import type { UpdateDocumentInput } from './documents.schema.js';
import type { RoleName } from '../../config/constants.js';

import type {
  CreateDocumentInput,
  DownloadDocumentQuery,
  ListDocumentsQuery,
} from './documents.schema.js';

interface CountRow {
  total: number | string;
}

interface CategoryRow {
  category_id: number;
  category_name: string;
}

interface DocumentListRow {
  document_id: string;
  title: string;
  category_id: number;
  category_name: string;
  document_no: string | null;
  document_date: string | Date | null;
  event_id: string | null;
  period_id: number | null;
  classification: string;
  current_version: number;
  latest_uploaded_at: string | Date | null;
}

interface DocumentDetailRow {
  document_id: string;
  title: string;
  category_id: number;
  category_name: string;
  document_no: string | null;
  document_date: string | Date | null;
  event_id: string | null;
  period_id: number | null;
  classification: string;
  current_version: number;
}

interface DocumentVersionRow {
  version_id: string;
  version_no: number;
  uploaded_by: string;
  uploaded_by_name: string | null;
  uploaded_at: string | Date;
}

interface DocumentAccessRow {
  document_id: string;
  title: string;
  classification: string;
  current_version: number;
  period_id: number | null;
}

interface DocumentFileRow {
  file_path: string;
  version_no: number;
}

interface RoleRow {
  role_id: number;
  role_name: string;
}

interface PeriodRow {
  status: string;
}

/**
 * Escape karakter LIKE agar input pencarian diperlakukan
 * sebagai teks biasa, bukan wildcard SQL.
 */
function escapeLike(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '\\%')
    .replaceAll('_', '\\_')
    .replaceAll('[', '\\[');
}

/**
 * Membentuk kondisi akses dokumen.
 *
 * UMUM dan INTERNAL:
 * Dapat dibaca oleh pengurus yang telah login.
 *
 * RAHASIA:
 * Hanya dapat dibaca oleh role yang tercatat pada
 * document_access_roles.
 *
 * Admin:
 * Memiliki akses penuh.
 */
function buildAccessCondition(
  alias: string,
  roles: RoleName[],
) {
  if (roles.includes('Admin')) {
    return {
      sql: '1 = 1',
      params: {} as Record<string, unknown>,
    };
  }

  if (roles.length === 0) {
    return {
      sql: `(
        ${alias}.classification <> N'RAHASIA'
        OR 1 = 0
      )`,
      params: {} as Record<string, unknown>,
    };
  }

  const params: Record<string, unknown> = {};

  const placeholders = roles.map((role, index) => {
    const key = `access_role_${index}`;
    params[key] = role;
    return `@${key}`;
  });

  return {
    sql: `(
      ${alias}.classification <> N'RAHASIA'
      OR EXISTS (
        SELECT 1
        FROM document_access_roles dar
        INNER JOIN roles r
          ON r.role_id = dar.role_id
        WHERE dar.document_id = ${alias}.document_id
          AND r.role_name IN (${placeholders.join(', ')})
      )
    )`,
    params,
  };
}

/**
 * Membuat parameter IN secara aman.
 */
function createInParams(
  values: string[],
  prefix: string,
) {
  const params: Record<string, unknown> = {};

  const placeholders = values.map((value, index) => {
    const key = `${prefix}_${index}`;
    params[key] = value;
    return `@${key}`;
  });

  return {
    params,
    placeholders,
  };
}

/**
 * Menyimpan audit log di dalam transaksi yang sama.
 */
async function insertDocumentAudit(
  tx: sql.Transaction,
  user: AuthUser,
  ip: string | undefined,
  action: string,
  documentId: string,
  detail: Record<string, unknown>,
) {
  await query(
    `
      INSERT INTO audit_logs (
        user_id,
        user_email,
        action_type,
        resource_type,
        resource_id,
        new_values,
        ip_address
      )
      VALUES (
        @user_id,
        @user_email,
        @action_type,
        N'documents',
        @resource_id,
        @new_values,
        @ip_address
      )
    `,
    {
      user_id: user.id,
      user_email: user.username,
      action_type: action,
      resource_id: documentId,
      new_values: JSON.stringify(detail),
      ip_address: ip ?? null,
    },
    tx,
  );
}

/**
 * Memastikan kategori tersedia.
 */
async function ensureCategory(
  categoryId: number,
  tx?: sql.Transaction,
) {
  const rows = await query<CategoryRow>(
    `
      SELECT category_id, category_name
      FROM document_categories
      WHERE category_id = @category_id
    `,
    {
      category_id: categoryId,
    },
    tx,
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-DATA-01',
      'Kategori dokumen tidak ditemukan',
    );
  }

  return rows[0];
}

/**
 * Memastikan kegiatan tersedia.
 */
async function ensureEvent(
  eventId: string | null | undefined,
  tx?: sql.Transaction,
) {
  if (!eventId) return;

  const rows = await query<{ event_id: string }>(
    `
      SELECT event_id
      FROM events
      WHERE event_id = @event_id
    `,
    {
      event_id: eventId,
    },
    tx,
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-DATA-01',
      'Kegiatan yang dipilih tidak ditemukan',
    );
  }
}

/**
 * Memastikan periode tersedia dan belum diarsipkan.
 *
 * BR-62:
 * Data periode ARSIP bersifat read-only.
 */
async function ensureWritablePeriod(
  periodId: number | null | undefined,
  tx?: sql.Transaction,
) {
  if (!periodId) return;

  const rows = await query<PeriodRow>(
    `
      SELECT status
      FROM periods
      WHERE period_id = @period_id
    `,
    {
      period_id: periodId,
    },
    tx,
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-DATA-01',
      'Periode dokumen tidak ditemukan',
    );
  }

  if (rows[0].status === 'ARSIP') {
    throw new AppError('ERR-DATA-04');
  }
}

/**
 * Memastikan seluruh role yang dipilih tersedia.
 */
async function ensureAllowedRoles(
  allowedRoles: RoleName[],
  tx: sql.Transaction,
): Promise<RoleRow[]> {
  if (allowedRoles.length === 0) return [];

  const { params, placeholders } = createInParams(
    allowedRoles,
    'allowed_role',
  );

  const rows = await query<RoleRow>(
    `
      SELECT role_id, role_name
      FROM roles
      WHERE role_name IN (${placeholders.join(', ')})
    `,
    params,
    tx,
  );

  if (rows.length !== allowedRoles.length) {
    throw new AppError(
      'ERR-VAL-01',
      'Terdapat role dokumen yang tidak valid',
    );
  }

  return rows;
}

/**
 * GET /document-categories
 */
export async function listDocumentCategories() {
  return query<CategoryRow>(
    `
      SELECT category_id, category_name
      FROM document_categories
      ORDER BY category_name ASC
    `,
  );
}

/**
 * GET /documents
 *
 * Pencarian:
 * - title
 * - document_no
 *
 * Filter:
 * - category_id
 * - event_id
 * - period_id
 * - classification
 *
 * BR-100:
 * Dokumen RAHASIA yang tidak dapat diakses tidak ditampilkan.
 */
export async function listDocuments(
  input: ListDocumentsQuery,
  user: AuthUser,
) {
  const search = input.q
    ? `%${escapeLike(input.q)}%`
    : null;

  const access = buildAccessCondition(
    'd',
    user.roles,
  );

  const filters: Record<string, unknown> = {
    ...access.params,
    search,
    category_id: input.category_id ?? null,
    event_id: input.event_id ?? null,
    period_id: input.period_id ?? null,
    classification: input.classification ?? null,
  };

  const where = `
    WHERE ${access.sql}
      AND (
        @search IS NULL
        OR d.title LIKE @search ESCAPE '\\'
        OR d.document_no LIKE @search ESCAPE '\\'
      )
      AND (
        @category_id IS NULL
        OR d.category_id = @category_id
      )
      AND (
        @event_id IS NULL
        OR d.event_id = @event_id
      )
      AND (
        @period_id IS NULL
        OR d.period_id = @period_id
      )
      AND (
        @classification IS NULL
        OR d.classification = @classification
      )
      AND d.is_archived = ${input.archived ? 1 : 0}
  `;

  const [countRows, dataRows] = await Promise.all([
    query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM documents d
        ${where}
      `,
      filters,
    ),

    query<DocumentListRow>(
      `
        SELECT
          d.document_id,
          d.title,
          d.category_id,
          c.category_name,
          d.document_no,
          d.document_date,
          d.event_id,
          d.period_id,
          d.classification,
          d.current_version,
          latest.uploaded_at AS latest_uploaded_at
        FROM documents d
        INNER JOIN document_categories c
          ON c.category_id = d.category_id
        OUTER APPLY (
          SELECT TOP (1)
            dv.version_no,
            dv.uploaded_at
          FROM document_versions dv
          WHERE dv.document_id = d.document_id
          ORDER BY dv.version_no DESC
        ) latest
        ${where}
        ORDER BY
          d.document_date DESC,
          d.title ASC,
          d.document_id ASC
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

/**
 * Mengambil metadata dokumen dengan pengecekan akses.
 */
async function getAccessibleDocument(
  documentId: string,
  user: AuthUser,
  tx?: sql.Transaction,
  lock = false,
): Promise<DocumentAccessRow> {
  const access = buildAccessCondition(
    'd',
    user.roles,
  );

  const rows = await query<DocumentAccessRow>(
    `
      SELECT
        d.document_id,
        d.title,
        d.classification,
        d.current_version,
        d.period_id
      FROM documents d
      ${lock ? 'WITH (UPDLOCK, HOLDLOCK)' : ''}
      WHERE d.document_id = @document_id
        AND ${access.sql}
    `,
    {
      document_id: documentId,
      ...access.params,
    },
    tx,
  );

  if (!rows[0]) {
    throw new AppError(
      'ERR-DATA-01',
      'Dokumen tidak ditemukan',
    );
  }

  return rows[0];
}

/**
 * GET /documents/:id
 *
 * File path internal tidak pernah dikirim ke client.
 */
export async function getDocumentDetail(
  documentId: string,
  user: AuthUser,
) {
  await getAccessibleDocument(documentId, user);

  const documentRows = await query<DocumentDetailRow>(
    `
      SELECT
        d.document_id,
        d.title,
        d.category_id,
        c.category_name,
        d.document_no,
        d.document_date,
        d.event_id,
        d.period_id,
        d.classification,
        d.current_version
      FROM documents d
      INNER JOIN document_categories c
        ON c.category_id = d.category_id
      WHERE d.document_id = @document_id
    `,
    {
      document_id: documentId,
    },
  );

  const document = documentRows[0];

  if (!document) {
    throw new AppError('ERR-DATA-01');
  }

  const versions = await query<DocumentVersionRow>(
    `
      SELECT
        dv.version_id,
        dv.version_no,
        dv.uploaded_by,
        u.full_name AS uploaded_by_name,
        dv.uploaded_at
      FROM document_versions dv
      LEFT JOIN users u
        ON u.user_id = dv.uploaded_by
      WHERE dv.document_id = @document_id
      ORDER BY dv.version_no DESC
    `,
    {
      document_id: documentId,
    },
  );

  return {
    ...document,
    versions,
  };
}

/**
 * POST /documents
 *
 * Membuat dokumen dan versi pertama dalam satu transaksi.
 */
export async function createDocument(
  input: CreateDocumentInput,
  filePath: string,
  user: AuthUser,
  ip?: string,
) {
  const documentId = randomUUID();
  const versionId = randomUUID();

  try {
    await withTransaction(user, ip, async (tx) => {
      await ensureCategory(input.category_id, tx);

      await ensureEvent(
        input.event_id ?? null,
        tx,
      );

      await ensureWritablePeriod(
        input.period_id ?? null,
        tx,
      );

      const roleRows = await ensureAllowedRoles(
        input.allowed_roles,
        tx,
      );

      await query(
        `
          INSERT INTO documents (
            document_id,
            title,
            category_id,
            document_no,
            document_date,
            event_id,
            period_id,
            classification,
            current_version
          )
          VALUES (
            @document_id,
            @title,
            @category_id,
            @document_no,
            @document_date,
            @event_id,
            @period_id,
            @classification,
            1
          )
        `,
        {
          document_id: documentId,
          title: input.title,
          category_id: input.category_id,
          document_no: input.document_no ?? null,
          document_date: input.document_date ?? null,
          event_id: input.event_id ?? null,
          period_id: input.period_id ?? null,
          classification: input.classification,
        },
        tx,
      );

      await query(
        `
          INSERT INTO document_versions (
            version_id,
            document_id,
            version_no,
            file_path,
            uploaded_by
          )
          VALUES (
            @version_id,
            @document_id,
            1,
            @file_path,
            @uploaded_by
          )
        `,
        {
          version_id: versionId,
          document_id: documentId,
          file_path: filePath,
          uploaded_by: user.id,
        },
        tx,
      );

      for (const role of roleRows) {
        await query(
          `
            INSERT INTO document_access_roles (
              document_id,
              role_id
            )
            VALUES (
              @document_id,
              @role_id
            )
          `,
          {
            document_id: documentId,
            role_id: role.role_id,
          },
          tx,
        );
      }

      await insertDocumentAudit(
        tx,
        user,
        ip,
        'DOCUMENT_UPLOADED',
        documentId,
        {
          title: input.title,
          category_id: input.category_id,
          classification: input.classification,
          version_no: 1,
        },
      );
    });
  } catch (error) {
    await removeFile(filePath);
    throw error;
  }

  return getDocumentDetail(documentId, user);
}

/**
 * POST /documents/:id/versions
 *
 * BR-99:
 * Versi lama tidak dihapus.
 *
 * UPDLOCK + HOLDLOCK:
 * Mencegah dua unggahan bersamaan memperoleh nomor versi sama.
 */
export async function createDocumentVersion(
  documentId: string,
  filePath: string,
  user: AuthUser,
  ip?: string,
) {
  try {
    await withTransaction(user, ip, async (tx) => {
      const document = await getAccessibleDocument(
        documentId,
        user,
        tx,
        true,
      );

      await ensureWritablePeriod(
        document.period_id,
        tx,
      );

      const nextVersion = document.current_version + 1;
      const versionId = randomUUID();

      await query(
        `
          INSERT INTO document_versions (
            version_id,
            document_id,
            version_no,
            file_path,
            uploaded_by
          )
          VALUES (
            @version_id,
            @document_id,
            @version_no,
            @file_path,
            @uploaded_by
          )
        `,
        {
          version_id: versionId,
          document_id: documentId,
          version_no: nextVersion,
          file_path: filePath,
          uploaded_by: user.id,
        },
        tx,
      );

      await query(
        `
          UPDATE documents
          SET current_version = @current_version
          WHERE document_id = @document_id
        `,
        {
          current_version: nextVersion,
          document_id: documentId,
        },
        tx,
      );

      await insertDocumentAudit(
        tx,
        user,
        ip,
        'DOCUMENT_UPLOADED',
        documentId,
        {
          action: 'NEW_VERSION',
          version_no: nextVersion,
        },
      );
    });
  } catch (error) {
    await removeFile(filePath);
    throw error;
  }

  return getDocumentDetail(documentId, user);
}

/**
 * File path wajib berupa:
 * documents/{UUID}.{extension}
 *
 * Nama file selain format ini ditolak untuk mencegah
 * path traversal melalui nilai database.
 */
function validateStoredPath(filePath: string) {
  const pattern =
    /^documents\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png|docx)$/i;

  if (!pattern.test(filePath)) {
    throw new AppError(
      'ERR-SYS-03',
      'Lokasi file dokumen tidak valid',
    );
  }

  return filePath;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/**
 * GET /documents/:id/download
 *
 * Default:
 * Unduh versi terbaru.
 *
 * version_no:
 * Unduh versi tertentu.
 *
 * Semua download melewati pengecekan akses.
 */
export async function getDocumentFile(
  documentId: string,
  input: DownloadDocumentQuery,
  user: AuthUser,
) {
  const document = await getAccessibleDocument(
    documentId,
    user,
  );

  const versions = await query<DocumentFileRow>(
    `
      SELECT TOP (1)
        file_path,
        version_no
      FROM document_versions
      WHERE document_id = @document_id
        AND (
          @version_no IS NULL
          OR version_no = @version_no
        )
      ORDER BY version_no DESC
    `,
    {
      document_id: documentId,
      version_no: input.version_no ?? null,
    },
  );

  const version = versions[0];

  if (!version) {
    throw new AppError(
      'ERR-DATA-01',
      'Versi dokumen tidak ditemukan',
    );
  }

  const safePath = validateStoredPath(
    version.file_path,
  );

  const extension = path.extname(safePath).toLowerCase();

  const safeTitle = document.title
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'dokumen';

  return {
    path: safePath,
    mime: MIME_BY_EXTENSION[extension],
    filename: `${safeTitle}-v${version.version_no}${extension}`,
    version_no: version.version_no,
  };
}

// ============================================================
// Edit metadata & arsipkan (soft delete — dokumen dan semua versinya tetap tersimpan, BR-99)
// ============================================================

export async function updateDocument(documentId: string, input: UpdateDocumentInput, user: AuthUser, ip?: string) {
  await getAccessibleDocument(documentId, user);
  const sets: string[] = [];
  const params: Record<string, unknown> = { id: documentId };
  if (input.title !== undefined) { sets.push('title = @title'); params.title = input.title; }
  if (input.category_id !== undefined) { sets.push('category_id = @cat'); params.cat = input.category_id; }
  if (input.document_no !== undefined) { sets.push('document_no = @no'); params.no = input.document_no || null; }
  if (input.document_date !== undefined) { sets.push('document_date = @dt'); params.dt = input.document_date || null; }
  await withTransaction(user, ip, (tx) => query(`UPDATE documents SET ${sets.join(', ')} WHERE document_id = @id`, params, tx));
  await writeAudit({ userId: user.id, username: user.username, action: 'DOCUMENT_UPDATED', resourceType: 'documents', resourceId: documentId, detail: { fields: Object.keys(input) }, ip });
  return getDocumentDetail(documentId, user);
}

export async function setDocumentArchived(documentId: string, archived: boolean, user: AuthUser, ip?: string) {
  await getAccessibleDocument(documentId, user);
  await withTransaction(user, ip, (tx) => query(`UPDATE documents SET is_archived = @a WHERE document_id = @id`, { a: archived ? 1 : 0, id: documentId }, tx));
  await writeAudit({ userId: user.id, username: user.username, action: archived ? 'DOCUMENT_ARCHIVED' : 'DOCUMENT_RESTORED', resourceType: 'documents', resourceId: documentId, detail: {}, ip });
  return getDocumentDetail(documentId, user);
}
