// TSD Bagian 4 — donors, donations, donation_corrections (FSD-2.32)
// DDL dan constraint tambahan dijalankan melalui
// database/constraints/donations.sql.

import { sql } from 'drizzle-orm';

import {
  bit,
  datetime2,
  int,
  mssqlTable,
  nvarchar,
} from 'drizzle-orm/mssql-core';

import {
  dateOnly,
  money,
  uniqueidentifier,
} from './_types.js';

import { users } from './auth.js';
import { periods } from './organization.js';
import { assetCategories } from './assets.js';

export const donors = mssqlTable('donors', {
  donorId: int('donor_id')
    .primaryKey()
    .identity(),

  donorName: nvarchar('donor_name', { length: 150 })
    .notNull(),

  phone: nvarchar('phone', { length: 20 }),

  email: nvarchar('email', { length: 150 }),

  consentPublic: bit('consent_public')
    .notNull()
    .default(false),

  createdAt: datetime2('created_at')
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
});

export const donations = mssqlTable('donations', {
  donationId: uniqueidentifier('donation_id')
    .primaryKey()
    .default(sql`NEWID()`),

  donationType: nvarchar('donation_type', { length: 20 })
    .notNull(),

  donorId: int('donor_id')
    .references(() => donors.donorId, { onDelete: 'set null' }),

  amount: money('amount'),

  itemName: nvarchar('item_name', { length: 150 }),

  itemCategoryId: int('item_category_id')
    .references(() => assetCategories.categoryId),

  quantity: int('quantity')
    .notNull()
    .default(1),

  // FK silang assets.donation_id dikelola dalam SQL object
  // untuk menghindari circular import pada Drizzle schema.
  assetId: uniqueidentifier('asset_id'),

  receivedDate: dateOnly('received_date')
    .notNull(),

  periodId: int('period_id')
    .notNull()
    .references(() => periods.periodId),

  recordedBy: uniqueidentifier('recorded_by')
    .notNull()
    .references(() => users.userId),

  note: nvarchar('note', { length: 'max' }),

  createdAt: datetime2('created_at')
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
});

export const donationCorrections = mssqlTable('donation_corrections', {
  correctionId: uniqueidentifier('correction_id')
    .primaryKey()
    .default(sql`NEWID()`),

  donationId: uniqueidentifier('donation_id')
    .notNull()
    .references(() => donations.donationId),

  reason: nvarchar('reason', { length: 255 })
    .notNull(),

  oldValues: nvarchar('old_values', { length: 'max' })
    .notNull(),

  newValues: nvarchar('new_values', { length: 'max' })
    .notNull(),

  correctedBy: uniqueidentifier('corrected_by')
    .notNull()
    .references(() => users.userId),

  createdAt: datetime2('created_at')
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
});