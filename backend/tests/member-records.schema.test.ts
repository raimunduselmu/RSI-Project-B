
// ============================================================
// FSD-2.24: Unit test schema riwayat umat
// BR-59: Append-only
// BR-60: Tanggal tidak boleh di masa depan
// TSD: Table 63 dan Table 64
// ============================================================

import { describe, expect, it } from 'vitest';

import {
  createMemberRecordSchema,
  listMemberRecordsQuerySchema,
} from '../src/modules/members/member-records.schema.js';

const VALID_UUID =
  '550e8400-e29b-41d4-a716-446655440000';

describe('FSD-2.24 — Pelayanan dan Katekese', () => {
  const valid = {
    record_type: 'PELAYANAN',
    title: 'Anggota koor',
    record_date: '2025-05-10',
    period_id: 1,
  };

  it('menerima pelayanan yang valid', () => {
    expect(
      createMemberRecordSchema.safeParse(valid).success,
    ).toBe(true);
  });

  it('menerima katekese yang valid', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        record_type: 'KATEKESE',
      }).success,
    ).toBe(true);
  });

  it('menolak jenis riwayat yang tidak dikenal', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        record_type: 'LAINNYA',
      }).success,
    ).toBe(false);
  });

  it('menolak judul kosong', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        title: ' ',
      }).success,
    ).toBe(false);
  });

  it('menolak format tanggal yang salah', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        record_date: '10-05-2025',
      }).success,
    ).toBe(false);
  });

  it('menolak tanggal kalender tidak valid', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        record_date: '2025-02-31',
      }).success,
    ).toBe(false);
  });

  it('menolak period_id yang tidak positif', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        period_id: 0,
      }).success,
    ).toBe(false);
  });

  it('mewajibkan catatan saat melakukan koreksi', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        corrects_record_id: VALID_UUID,
      }).success,
    ).toBe(false);
  });

  it('menerima koreksi dengan catatan', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        corrects_record_id: VALID_UUID,
        note: 'Koreksi tanggal pencatatan',
      }).success,
    ).toBe(true);
  });

  it('menolak UUID koreksi tidak valid', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        corrects_record_id: '123',
        note: 'Koreksi',
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.24 — Sakramen', () => {
  const valid = {
    record_type: 'SAKRAMEN',
    title: 'Baptis',
    record_date: '2020-08-15',
    place: 'Gereja St. Maria',
  };

  it('menerima data sakramen yang valid', () => {
    expect(
      createMemberRecordSchema.safeParse(valid).success,
    ).toBe(true);
  });

  it('menerima sakramen tanpa tempat', () => {
    const { place: _place, ...data } = valid;

    expect(
      createMemberRecordSchema.safeParse(data).success,
    ).toBe(true);
  });

  it('menolak judul sakramen lebih dari 30 karakter', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        title: 'x'.repeat(31),
      }).success,
    ).toBe(false);
  });

  it('menolak period_id karena belum tersedia di TSD Table 64', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        period_id: 1,
      }).success,
    ).toBe(false);
  });

  it('menolak corrects_record_id untuk sakramen', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        corrects_record_id: VALID_UUID,
      }).success,
    ).toBe(false);
  });

  it('menolak field yang tidak dikenal', () => {
    expect(
      createMemberRecordSchema.safeParse({
        ...valid,
        unexpected: true,
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.24 — Filter riwayat', () => {
  it('menerima filter jenis dan periode', () => {
    const result = listMemberRecordsQuerySchema.safeParse({
      record_type: 'KATEKESE',
      period_id: '2',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.period_id).toBe(2);
    }
  });

  it('menerima filter sakramen', () => {
    expect(
      listMemberRecordsQuerySchema.safeParse({
        record_type: 'SAKRAMEN',
      }).success,
    ).toBe(true);
  });

  it('menolak jenis riwayat yang tidak valid', () => {
    expect(
      listMemberRecordsQuerySchema.safeParse({
        record_type: 'LAINNYA',
      }).success,
    ).toBe(false);
  });

  it('menolak periode nol', () => {
    expect(
      listMemberRecordsQuerySchema.safeParse({
        period_id: '0',
      }).success,
    ).toBe(false);
  });
});
