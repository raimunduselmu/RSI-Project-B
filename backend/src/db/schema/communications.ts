// FSD-2.38 — Kelola Pengumuman & Templat Notifikasi
// TSD Tabel 81 dan 82.

import { sql } from 'drizzle-orm';

import {
  datetime2,
  int,
  mssqlTable,
  nvarchar,
} from 'drizzle-orm/mssql-core';

import { uniqueidentifier } from './_types.js';
import { users } from './auth.js';

export const notificationTemplates = mssqlTable(
  'notification_templates',
  {
    templateId: int('template_id')
      .primaryKey()
      .identity(),

    templateName: nvarchar('template_name', { length: 150 })
      .notNull()
      .unique(),

    channel: nvarchar('channel', { length: 20 }).notNull(),
    body: nvarchar('body', { length: 'max' }).notNull(),
  },
);

export const announcements = mssqlTable('announcements', {
  announcementId: uniqueidentifier('announcement_id')
    .primaryKey()
    .default(sql`NEWID()`),

  title: nvarchar('title', { length: 150 }).notNull(),
  message: nvarchar('message', { length: 'max' }).notNull(),

  // APLIKASI, EMAIL, atau APLIKASI,EMAIL.
  channel: nvarchar('channel', { length: 50 }).notNull(),

  targetGroup: nvarchar('target_group', { length: 50 }).notNull(),

  publishAt: datetime2('publish_at').notNull(),

  templateId: int('template_id')
    .references(() => notificationTemplates.templateId),

  // Kolom tambahan untuk mengendalikan penjadwalan dan mencegah
  // satu pengumuman diproses berulang kali.
  status: nvarchar('status', { length: 20 })
    .notNull()
    .default('TERJADWAL'),

  publishedAt: datetime2('published_at'),
  processingAt: datetime2('processing_at'),
  lastError: nvarchar('last_error', { length: 255 }),

  createdBy: uniqueidentifier('created_by')
    .notNull()
    .references(() => users.userId),

  createdAt: datetime2('created_at')
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
});