// TSD Bagian 4 — events, event_committee_members, event_registrations, event_reports
// FSD-2.29 Kegiatan & panitia · FSD-2.20 Proker utama (program_order 1–3 per periode)
// FSD-2.30 Pendaftaran publik (kode REG) & presensi · FSD-2.31 LPJ ditinjau PHT
// CHECK & UNIQUE gabungan ada di database/constraints/events.sql
import { sql } from 'drizzle-orm';
import { bit, datetime2, int, mssqlTable, nvarchar } from 'drizzle-orm/mssql-core';
import { dateOnly, money, uniqueidentifier } from './_types.js';
import { users } from './auth.js';
import { periods } from './organization.js';

export const events = mssqlTable('events', {
  eventId: uniqueidentifier('event_id').primaryKey().default(sql`NEWID()`),
  periodId: int('period_id').notNull().references(() => periods.periodId),
  eventName: nvarchar('event_name', { length: 150 }).notNull(),
  eventType: nvarchar('event_type', { length: 20 }).notNull(), // ROHANI | SOSIAL | RAPAT | LAINNYA
  description: nvarchar('description', { length: 500 }),
  location: nvarchar('location', { length: 150 }),
  startAt: datetime2('start_at').notNull(),
  endAt: datetime2('end_at').notNull(),
  picName: nvarchar('pic_name', { length: 100 }).notNull(), // penanggung jawab / ketua panitia
  picPhone: nvarchar('pic_phone', { length: 20 }),
  budget: money('budget'),
  quota: int('quota'), // kosong = tanpa batas
  registrationDeadline: dateOnly('registration_deadline'),
  isPublic: bit('is_public').notNull().default(false), // buka pendaftaran publik
  programOrder: int('program_order'), // 1–3 = proker utama periode (FSD-2.20)
  status: nvarchar('status', { length: 20 }).notNull().default('DRAFT'), // DRAFT | TERBIT | SELESAI | DIBATALKAN
  createdBy: uniqueidentifier('created_by').notNull().references(() => users.userId),
  createdAt: datetime2('created_at').notNull().default(sql`SYSUTCDATETIME()`),
  updatedAt: datetime2('updated_at'),
});

export const eventCommitteeMembers = mssqlTable('event_committee_members', {
  committeeMemberId: uniqueidentifier('committee_member_id').primaryKey().default(sql`NEWID()`),
  eventId: uniqueidentifier('event_id').notNull().references(() => events.eventId),
  memberName: nvarchar('member_name', { length: 100 }).notNull(),
  committeeRole: nvarchar('committee_role', { length: 50 }).notNull(), // Ketua, Sekretaris, Koordinator, Anggota
  section: nvarchar('section', { length: 50 }), // seksi: Acara, Konsumsi, ...
  phone: nvarchar('phone', { length: 20 }),
});

export const eventRegistrations = mssqlTable('event_registrations', {
  registrationId: uniqueidentifier('registration_id').primaryKey().default(sql`NEWID()`),
  eventId: uniqueidentifier('event_id').notNull().references(() => events.eventId),
  regCode: nvarchar('reg_code', { length: 30 }).notNull().unique(),
  participantName: nvarchar('participant_name', { length: 100 }).notNull(),
  participantPhone: nvarchar('participant_phone', { length: 20 }).notNull(),
  participantEmail: nvarchar('participant_email', { length: 150 }),
  status: nvarchar('status', { length: 20 }).notNull().default('TERDAFTAR'), // TERDAFTAR | DIBATALKAN
  attended: bit('attended').notNull().default(false),
  createdAt: datetime2('created_at').notNull().default(sql`SYSUTCDATETIME()`),
});

export const eventReports = mssqlTable('event_reports', {
  reportId: uniqueidentifier('report_id').primaryKey().default(sql`NEWID()`),
  eventId: uniqueidentifier('event_id').notNull().unique().references(() => events.eventId), // satu LPJ per kegiatan
  summary: nvarchar('summary', { length: 2000 }).notNull(),
  realizationAmount: money('realization_amount').notNull().default(0),
  attachmentPath: nvarchar('attachment_path', { length: 500 }),
  status: nvarchar('status', { length: 20 }).notNull().default('DIAJUKAN'), // DIAJUKAN | REVISI | DISETUJUI
  reviewNote: nvarchar('review_note', { length: 500 }),
  submittedBy: uniqueidentifier('submitted_by').notNull().references(() => users.userId),
  submittedAt: datetime2('submitted_at').notNull().default(sql`SYSUTCDATETIME()`),
  reviewedBy: uniqueidentifier('reviewed_by').references(() => users.userId),
  reviewedAt: datetime2('reviewed_at'),
});
