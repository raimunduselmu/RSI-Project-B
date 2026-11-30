
// ============================================================
// TSD BAGIAN 4 — MODUL LITURGI
//
// FSD-2.27:
//   liturgy_schedules
//   worship_orders
//
// FSD-2.28:
//   liturgy_role_types
//   liturgy_assignments
//
// Perubahan tabel wajib melalui Remon (db:generate).
// ============================================================

import { sql } from 'drizzle-orm';
import {
  datetime2,
  int,
  mssqlTable,
  nvarchar,
} from 'drizzle-orm/mssql-core';

import { uniqueidentifier } from './_types.js';
import { rooms } from './assets.js';
import { members } from './members.js';
import { periods } from './organization.js';

// ============================================================
// TSD TABLE 65 — LITURGY_SCHEDULES
// FSD-2.27: Jadwal Ibadah/Misa
// ============================================================

export const liturgySchedules = mssqlTable('liturgy_schedules', {
  scheduleId: uniqueidentifier('schedule_id')
    .primaryKey()
    .default(sql`NEWID()`),

  title: nvarchar('title', { length: 150 }).notNull(),

  worshipType: nvarchar('worship_type', { length: 20 })
    .notNull(),

  roomId: int('room_id')
    .notNull()
    .references(() => rooms.roomId, { onDelete: 'no action' }),

  startAt: datetime2('start_at').notNull(),

  endAt: datetime2('end_at').notNull(),

  celebrantId: uniqueidentifier('celebrant_id')
    .references(() => members.memberId, { onDelete: 'set null' }),

  status: nvarchar('status', { length: 20 })
    .notNull()
    .default('DRAFT'),

  periodId: int('period_id')
    .notNull()
    .references(() => periods.periodId, { onDelete: 'no action' }),
});

// ============================================================
// TSD TABLE 66 — LITURGY_ROLE_TYPES
// FSD-2.28: Master jenis petugas
// ============================================================

export const liturgyRoleTypes = mssqlTable('liturgy_role_types', {
  roleTypeId: int('role_type_id')
    .primaryKey()
    .identity(),

  roleName: nvarchar('role_name', { length: 150 })
    .notNull()
    .unique(),

  description: nvarchar('description', { length: 'max' }),
});

// ============================================================
// TSD TABLE 67 — LITURGY_ASSIGNMENTS
// FSD-2.28: Penugasan petugas
// ============================================================

export const liturgyAssignments = mssqlTable('liturgy_assignments', {
  assignmentId: uniqueidentifier('assignment_id')
    .primaryKey()
    .default(sql`NEWID()`),

  scheduleId: uniqueidentifier('schedule_id')
    .notNull()
    .references(() => liturgySchedules.scheduleId, {
      onDelete: 'no action',
    }),

  roleTypeId: int('role_type_id')
    .notNull()
    .references(() => liturgyRoleTypes.roleTypeId, {
      onDelete: 'no action',
    }),

  memberId: uniqueidentifier('member_id')
    .notNull()
    .references(() => members.memberId, {
      onDelete: 'no action',
    }),

  confirmStatus: nvarchar('confirm_status', { length: 20 })
    .notNull()
    .default('MENUNGGU'),

  assignedAt: datetime2('assigned_at')
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
});

// ============================================================
// TSD TABLE 68 — WORSHIP_ORDERS
// FSD-2.27: Tata ibadah dan revisi
// ============================================================

export const worshipOrders = mssqlTable('worship_orders', {
  orderId: uniqueidentifier('order_id')
    .primaryKey()
    .default(sql`NEWID()`),

  scheduleId: uniqueidentifier('schedule_id')
    .notNull()
    .references(() => liturgySchedules.scheduleId, {
      onDelete: 'no action',
    }),

  content: nvarchar('content', { length: 'max' }),

  filePath: nvarchar('file_path', { length: 255 }),

  revisionNo: int('revision_no')
    .notNull()
    .default(1),
});
