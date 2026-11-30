
// ============================================================
// TEST FSD-2.28
// SRS: FR-026, FR-027
// BR: BR-68, BR-69, BR-70
// ============================================================

import { describe, expect, it } from 'vitest';

import {
  createLiturgyRoleTypeSchema,
  createLiturgyAssignmentSchema,
  rollingLiturgyAssignmentsSchema,
  updateLiturgyConfirmationSchema,
  assignmentSummaryQuerySchema,
} from '../src/modules/liturgy/liturgy-assignments.schema.js';

describe('FSD-2.28 — Role type', () => {
  it('menerima jenis petugas valid', () => {
    expect(
      createLiturgyRoleTypeSchema.safeParse({
        role_name: 'Lektor',
        description: 'Pembaca bacaan Kitab Suci',
      }).success,
    ).toBe(true);
  });

  it('menolak nama kosong', () => {
    expect(
      createLiturgyRoleTypeSchema.safeParse({
        role_name: ' ',
      }).success,
    ).toBe(false);
  });

  it('menolak nama lebih dari 150 karakter', () => {
    expect(
      createLiturgyRoleTypeSchema.safeParse({
        role_name: 'x'.repeat(151),
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.28 — Assignment', () => {
  it('menerima UUID valid', () => {
    expect(
      createLiturgyAssignmentSchema.safeParse({
        schedule_id: '11111111-1111-4111-8111-111111111111',
        role_type_id: 1,
        member_id: '22222222-2222-4222-8222-222222222222',
      }).success,
    ).toBe(true);
  });

  it('menolak UUID jadwal tidak valid', () => {
    expect(
      createLiturgyAssignmentSchema.safeParse({
        schedule_id: 'abc',
        role_type_id: 1,
        member_id: '22222222-2222-4222-8222-222222222222',
      }).success,
    ).toBe(false);
  });

  it('menolak role_type_id nol', () => {
    expect(
      createLiturgyAssignmentSchema.safeParse({
        schedule_id: '11111111-1111-4111-8111-111111111111',
        role_type_id: 0,
        member_id: '22222222-2222-4222-8222-222222222222',
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.28 — Rolling', () => {
  it('menerima rentang tanggal valid', () => {
    expect(
      rollingLiturgyAssignmentsSchema.safeParse({
        role_type_id: 1,
        roll_start: '2026-12-01',
        roll_end: '2026-12-31',
      }).success,
    ).toBe(true);
  });

  it('menolak tanggal akhir sebelum tanggal mulai', () => {
    expect(
      rollingLiturgyAssignmentsSchema.safeParse({
        role_type_id: 1,
        roll_start: '2026-12-31',
        roll_end: '2026-12-01',
      }).success,
    ).toBe(false);
  });

  it('menolak format tanggal tidak valid', () => {
    expect(
      rollingLiturgyAssignmentsSchema.safeParse({
        role_type_id: 1,
        roll_start: '01-12-2026',
        roll_end: '31-12-2026',
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.28 — Confirmation', () => {
  it('menerima BERSEDIA', () => {
    expect(
      updateLiturgyConfirmationSchema.safeParse({
        confirm_status: 'BERSEDIA',
      }).success,
    ).toBe(true);
  });

  it('menerima MENOLAK', () => {
    expect(
      updateLiturgyConfirmationSchema.safeParse({
        confirm_status: 'MENOLAK',
      }).success,
    ).toBe(true);
  });

  it('menolak status selain dua pilihan', () => {
    expect(
      updateLiturgyConfirmationSchema.safeParse({
        confirm_status: 'MENUNGGU',
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.28 — Summary', () => {
  it('menerima period_id valid', () => {
    expect(
      assignmentSummaryQuerySchema.safeParse({
        period_id: '1',
      }).success,
    ).toBe(true);
  });

  it('menolak period_id nol', () => {
    expect(
      assignmentSummaryQuerySchema.safeParse({
        period_id: '0',
      }).success,
    ).toBe(false);
  });

  it('menerima tanpa period_id untuk periode aktif', () => {
    expect(
      assignmentSummaryQuerySchema.safeParse({}).success,
    ).toBe(true);
  });
});
