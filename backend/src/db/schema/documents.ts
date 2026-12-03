// TSD Bagian 4 — document_categories, documents, document_versions, document_access_roles (FSD-2.38)
// Dipakai oleh modules/documents. Klasifikasi: UMUM | INTERNAL | RAHASIA (divalidasi di Zod schema modul).
// event_id belum memakai FK karena tabel events belum dibuat (modul Kegiatan).

import { sql } from 'drizzle-orm';

import {
  datetime2,
  int,
  mssqlTable,
  nvarchar,
} from 'drizzle-orm/mssql-core';

import { dateOnly, uniqueidentifier } from './_types.js';

import { roles, users } from './auth.js';
import { periods } from './organization.js';

export const documentCategories = mssqlTable('document_categories', {
  categoryId: int('category_id').primaryKey().identity(),
  categoryName: nvarchar('category_name', { length: 100 }).notNull(),
});

export const documents = mssqlTable('documents', {
  documentId: uniqueidentifier('document_id').primaryKey().default(sql`NEWID()`),
  title: nvarchar('title', { length: 150 }).notNull(),
  categoryId: int('category_id').notNull().references(() => documentCategories.categoryId),
  documentNo: nvarchar('document_no', { length: 100 }),
  documentDate: dateOnly('document_date'),
  eventId: uniqueidentifier('event_id'), // FK → events menyusul saat modul Kegiatan dibuat
  periodId: int('period_id').references(() => periods.periodId),
  classification: nvarchar('classification', { length: 20 }).notNull().default('INTERNAL'),
  currentVersion: int('current_version').notNull().default(1),
  createdAt: datetime2('created_at').notNull().default(sql`SYSUTCDATETIME()`),
});

export const documentVersions = mssqlTable('document_versions', {
  versionId: uniqueidentifier('version_id').primaryKey().default(sql`NEWID()`),
  documentId: uniqueidentifier('document_id').notNull().references(() => documents.documentId),
  versionNo: int('version_no').notNull(),
  filePath: nvarchar('file_path', { length: 500 }).notNull(),
  uploadedBy: uniqueidentifier('uploaded_by').notNull().references(() => users.userId),
  uploadedAt: datetime2('uploaded_at').notNull().default(sql`SYSUTCDATETIME()`),
});

// Peran yang boleh membuka dokumen RAHASIA
export const documentAccessRoles = mssqlTable('document_access_roles', {
  accessId: uniqueidentifier('access_id').primaryKey().default(sql`NEWID()`),
  documentId: uniqueidentifier('document_id').notNull().references(() => documents.documentId),
  roleId: int('role_id').notNull().references(() => roles.roleId),
});
