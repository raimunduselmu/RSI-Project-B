// TSD Bagian 4 — members (Keumatan, FSD-2.23)
// Tabel ini dibuat di gelombang 2 karena dibutuhkan Kepengurusan (officers.member_id).
// Endpoint & layar Keumatan dikerjakan Andra; member_records & sacraments menyusul (FSD-2.24).
// CHECK constraint ada di database/constraints/organization.sql
import { sql } from 'drizzle-orm';
import {
  bit,
  datetime2,
  int,
  mssqlTable,
  nvarchar,
} from 'drizzle-orm/mssql-core';

import { uniqueidentifier } from './_types.js';
import { users } from './auth.js';

export const members = mssqlTable('members', {
  memberId: uniqueidentifier('member_id')
    .primaryKey()
    .default(sql`NEWID()`),

  fullName: nvarchar('full_name', { length: 100 }).notNull(),
  memberCategory: nvarchar('member_category', { length: 20 }).notNull(),

  nimNip: nvarchar('nim_nip', { length: 30 }),
  phone: nvarchar('phone', { length: 20 }),
  email: nvarchar('email', { length: 150 }),
  faculty: nvarchar('faculty', { length: 100 }),
  entryYear: int('entry_year'),

  status: nvarchar('status', { length: 20 })
    .notNull()
    .default('AKTIF'),

  // BR-114 — Persetujuan pengelolaan data.
  consentGiven: bit('consent_given')
    .notNull()
    .default(false),

  // BR-94 — Persetujuan khusus menerima pemberitahuan.
  // Default false: tidak boleh otomatis menganggap umat setuju.
  notificationConsent: bit('notification_consent')
    .notNull()
    .default(false),

  notificationConsentUpdatedAt: datetime2(
    'notification_consent_updated_at',
  ),

  showInDirectory: bit('show_in_directory')
    .notNull()
    .default(false),

  userId: uniqueidentifier('user_id')
    .references(() => users.userId),

  isDeleted: bit('is_deleted')
    .notNull()
    .default(false),
});
