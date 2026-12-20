// ============================================================
// TEST FSD-2.27
// SRS: FR-025, FR-028
// BR: BR-66, BR-67
// ============================================================

import { describe, expect, it } from 'vitest';

import {
  listLiturgySchedulesSchema,
  createLiturgyScheduleSchema,
  updateLiturgyScheduleSchema,
  updateWorshipOrderSchema,
} from '../src/modules/liturgy/liturgy.schema.js';

// Tanggal dihitung dari hari ini supaya tes tidak kedaluwarsa
// (skema menolak start_at di masa lalu).
const HARI = 24 * 60 * 60 * 1000;

function jam(tanggal: Date, h: number, m = 0): string {
  const d = new Date(tanggal);
  d.setUTCHours(h, m, 0, 0);
  return d.toISOString();
}

function tanggalSaja(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const besok = new Date(Date.now() + HARI);

const validSchedule = {
  title: 'Misa Minggu',
  worship_type: 'MISA',
  room_id: 1,
  start_at: jam(besok, 2),
  end_at: jam(besok, 3, 30),
  worship_order: 'Pembukaan, bacaan, homili, komuni.',
};

describe('FSD-2.27 — List jadwal', () => {
  it('menggunakan pagination default', () => {
    const result = listLiturgySchedulesSchema.parse({});

    expect(result.page).toBe(1);
    expect(result.per_page).toBe(15);
  });

  it('menerima format bulan valid', () => {
    expect(
      listLiturgySchedulesSchema.safeParse({
        month: '2026-12',
      }).success,
    ).toBe(true);
  });

  it('menolak format bulan salah', () => {
    expect(
      listLiturgySchedulesSchema.safeParse({
        month: '12-2026',
      }).success,
    ).toBe(false);
  });

  it('menolak pagination lebih dari 100', () => {
    expect(
      listLiturgySchedulesSchema.safeParse({
        per_page: '101',
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.27 — Create jadwal', () => {
  it('menerima jadwal valid', () => {
    expect(
      createLiturgyScheduleSchema.safeParse(validSchedule).success,
    ).toBe(true);
  });

  it('menerima seluruh jenis ibadah', () => {
    for (const type of ['MISA', 'IBADAH', 'DOA', 'LAINNYA']) {
      expect(
        createLiturgyScheduleSchema.safeParse({
          ...validSchedule,
          worship_type: type,
        }).success,
      ).toBe(true);
    }
  });

  it('menolak jenis ibadah tidak valid', () => {
    expect(
      createLiturgyScheduleSchema.safeParse({
        ...validSchedule,
        worship_type: 'KONSER',
      }).success,
    ).toBe(false);
  });

  it('menolak waktu selesai sebelum waktu mulai', () => {
    expect(
      createLiturgyScheduleSchema.safeParse({
        ...validSchedule,
        end_at: jam(besok, 1),
      }).success,
    ).toBe(false);
  });

  it('menolak ruangan tidak valid', () => {
    expect(
      createLiturgyScheduleSchema.safeParse({
        ...validSchedule,
        room_id: 0,
      }).success,
    ).toBe(false);
  });

  it('menerima pengulangan mingguan', () => {
    expect(
      createLiturgyScheduleSchema.safeParse({
        ...validSchedule,
        repeat_until: tanggalSaja(new Date(besok.getTime() + 21 * HARI)),
      }).success,
    ).toBe(true);
  });

  it('menolak tanggal akhir pengulangan sebelum jadwal', () => {
    expect(
      createLiturgyScheduleSchema.safeParse({
        ...validSchedule,
        repeat_until: tanggalSaja(new Date(besok.getTime() - HARI)),
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.27 — Update jadwal', () => {
  it('menerima perubahan judul', () => {
    expect(
      updateLiturgyScheduleSchema.safeParse({
        title: 'Misa Natal',
      }).success,
    ).toBe(true);
  });

  it('menerima pembatalan jadwal', () => {
    expect(
      updateLiturgyScheduleSchema.safeParse({
        status: 'BATAL',
      }).success,
    ).toBe(true);
  });

  it('menolak body kosong', () => {
    expect(updateLiturgyScheduleSchema.safeParse({}).success).toBe(false);
  });

  it('menolak status yang tidak dikenal', () => {
    expect(
      updateLiturgyScheduleSchema.safeParse({
        status: 'SELESAI',
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.27 — Tata ibadah', () => {
  it('menerima isi tata ibadah valid', () => {
    expect(
      updateWorshipOrderSchema.safeParse({
        content: 'Lagu pembukaan dan bacaan.',
      }).success,
    ).toBe(true);
  });

  it('menolak isi kosong', () => {
    expect(
      updateWorshipOrderSchema.safeParse({
        content: '',
      }).success,
    ).toBe(false);
  });

  it('menolak isi lebih dari batas', () => {
    expect(
      updateWorshipOrderSchema.safeParse({
        content: 'x'.repeat(100001),
      }).success,
    ).toBe(false);
  });
});