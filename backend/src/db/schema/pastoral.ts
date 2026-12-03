// FSD-2.36 Permohonan Misa/Intensi · FSD-2.37 Pendampingan, Konseling & Kunjungan
// Pengajuan datang dari formulir publik (tanpa login) dengan kode lacak INT-/PST-DDMMYY-NNN.
// CHECK status/jenis ada di database/constraints/pastoral.sql
import { sql } from 'drizzle-orm';
import { bit, datetime2, mssqlTable, nvarchar } from 'drizzle-orm/mssql-core';
import { uniqueidentifier } from './_types.js';
import { users } from './auth.js';
import { liturgySchedules } from './liturgy.js';
import { members } from './members.js';

export const massIntentions = mssqlTable('mass_intentions', {
  intentionId: uniqueidentifier('intention_id').primaryKey().default(sql`NEWID()`),
  intentionCode: nvarchar('intention_code', { length: 30 }).notNull().unique(),
  requesterName: nvarchar('requester_name', { length: 100 }).notNull(),
  requesterPhone: nvarchar('requester_phone', { length: 20 }).notNull(),
  requesterEmail: nvarchar('requester_email', { length: 150 }),
  intentionType: nvarchar('intention_type', { length: 20 }).notNull(), // SYUKUR | ARWAH | STUDI | KESEHATAN | LAINNYA
  intentionText: nvarchar('intention_text', { length: 255 }).notNull(),
  scheduleId: uniqueidentifier('schedule_id').references(() => liturgySchedules.scheduleId), // misa yang dipilih / ditetapkan
  memberId: uniqueidentifier('member_id').references(() => members.memberId), // tautan opsional ke data umat
  status: nvarchar('status', { length: 20 }).notNull().default('DIAJUKAN'), // DIAJUKAN | DIKONFIRMASI | DITOLAK | DILAKSANAKAN
  decisionNote: nvarchar('decision_note', { length: 255 }),
  decidedBy: uniqueidentifier('decided_by').references(() => users.userId),
  decidedAt: datetime2('decided_at'),
  createdAt: datetime2('created_at').notNull().default(sql`SYSUTCDATETIME()`),
});

export const pastoralCares = mssqlTable('pastoral_cares', {
  careId: uniqueidentifier('care_id').primaryKey().default(sql`NEWID()`),
  careCode: nvarchar('care_code', { length: 30 }).notNull().unique(),
  requesterName: nvarchar('requester_name', { length: 100 }).notNull(),
  requesterPhone: nvarchar('requester_phone', { length: 20 }).notNull(),
  requesterEmail: nvarchar('requester_email', { length: 150 }),
  careType: nvarchar('care_type', { length: 20 }).notNull(), // PENDAMPINGAN | KONSELING | KUNJUNGAN
  need: nvarchar('need', { length: 255 }).notNull(), // keperluan singkat dari pemohon
  scheduledAt: datetime2('scheduled_at'),
  summary: nvarchar('summary', { length: 'max' }), // catatan Pastor — RAHASIA, tidak masuk audit log
  isConfidential: bit('is_confidential').notNull().default(true),
  status: nvarchar('status', { length: 20 }).notNull().default('BARU'), // BARU | PROSES | SELESAI
  handledBy: uniqueidentifier('handled_by').references(() => users.userId),
  createdAt: datetime2('created_at').notNull().default(sql`SYSUTCDATETIME()`),
  updatedAt: datetime2('updated_at'),
});
