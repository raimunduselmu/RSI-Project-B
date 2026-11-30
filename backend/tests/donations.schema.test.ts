// FSD-2.32 — Unit test validasi donatur, donasi,
// dan jurnal koreksi (tanpa database).

import { describe, expect, it } from 'vitest';

import { pickCode } from '../src/middleware/validate.js';

import {
  createDonationCorrectionSchema,
  createDonationSchema,
  createDonorSchema,
  listDonationsQuery,
  listDonorsQuery,
} from '../src/modules/donations/donations.schema.js';

const barang = {
  donation_type: 'BARANG',
  donor_id: 2,
  item_name: 'Keyboard Yamaha',
  item_category_id: '3',
  quantity: '2',
  received_date: '2026-11-29',
};

describe('FSD-2.32 — Donatur', () => {
  it('menerima donatur valid dan default consent publik false', () => {
    const value = createDonorSchema.parse({
      donor_name: 'Keluarga Wijaya',
      phone: '081234567890',
    });

    expect(value.consent_public).toBe(false);
  });

  it('menolak nama kosong dan email tidak valid', () => {
    expect(
      createDonorSchema.safeParse({
        donor_name: ' ',
      }).success,
    ).toBe(false);

    expect(
      createDonorSchema.safeParse({
        donor_name: 'Maria',
        email: 'bukan-email',
      }).success,
    ).toBe(false);
  });

  it('paginasi donatur memiliki nilai default', () => {
    expect(listDonorsQuery.parse({})).toMatchObject({
      page: 1,
      per_page: 15,
    });
  });
});

describe('FSD-2.32 — Catat persembahan dan donasi', () => {
  it('menerima donasi barang dan mengonversi ID/jumlah menjadi angka', () => {
    const value = createDonationSchema.parse(barang);

    expect(value.item_category_id).toBe(3);
    expect(value.quantity).toBe(2);
  });

  it('menerima donatur baru langsung dari formulir (AF-2)', () => {
    const value = createDonationSchema.parse({
      donation_type: 'BARANG',
      new_donor: {
        donor_name: 'Keluarga Baru',
      },
      item_name: 'Mikrofon',
      item_category_id: 1,
      received_date: '2026-11-29',
    });

    expect(value.new_donor?.consent_public).toBeUndefined();
  });

  it('menerima uang/persembahan hanya dengan nominal positif dan kode error sesuai FSD', () => {
    const valid = {
      donation_type: 'UANG',
      amount: '150000',
      received_date: '2026-11-29',
    };

    expect(
      createDonationSchema.safeParse(valid).success,
    ).toBe(true);

    const missingInput = {
      donation_type: 'UANG',
      received_date: '2026-11-29',
    };

    const missing = createDonationSchema.safeParse(missingInput);

    expect(missing.success).toBe(false);

    if (!missing.success) {
      expect(
        pickCode(missing.error.issues, missingInput),
      ).toBe('ERR-VAL-01');
    }

    const zeroInput = {
      donation_type: 'PERSEMBAHAN',
      amount: '0',
      received_date: '2026-11-29',
    };

    const zero = createDonationSchema.safeParse(zeroInput);

    expect(zero.success).toBe(false);

    if (!zero.success) {
      expect(
        pickCode(zero.error.issues, zeroInput),
      ).toBe('ERR-VAL-08');
    }
  });

  it('menolak donasi barang tanpa donor, kategori, atau nama barang', () => {
    expect(
      createDonationSchema.safeParse({
        donation_type: 'BARANG',
        item_name: 'Mikrofon',
        item_category_id: 1,
        received_date: '2026-11-29',
      }).success,
    ).toBe(false);

    expect(
      createDonationSchema.safeParse({
        ...barang,
        item_category_id: undefined,
      }).success,
    ).toBe(false);

    expect(
      createDonationSchema.safeParse({
        ...barang,
        item_name: '',
      }).success,
    ).toBe(false);
  });

  it('menolak tanggal kalender yang tidak valid', () => {
    expect(
      createDonationSchema.safeParse({
        donation_type: 'UANG',
        amount: 1000,
        received_date: '2026-02-31',
      }).success,
    ).toBe(false);
  });

  it('filter tanggal tidak boleh terbalik', () => {
    expect(
      listDonationsQuery.safeParse({
        date_from: '2026-12-01',
        date_to: '2026-11-01',
      }).success,
    ).toBe(false);
  });
});

describe('FSD-2.32 AF-1 — Jurnal koreksi', () => {
  it('menerima koreksi nominal dengan alasan', () => {
    expect(
      createDonationCorrectionSchema.safeParse({
        reason: 'Salah input nominal',
        corrected_data: {
          amount: 250000,
        },
      }).success,
    ).toBe(true);
  });

  it('menolak alasan kosong, corrected_data kosong, dan nominal nol', () => {
    expect(
      createDonationCorrectionSchema.safeParse({
        reason: '',
        corrected_data: {
          amount: 250000,
        },
      }).success,
    ).toBe(false);

    expect(
      createDonationCorrectionSchema.safeParse({
        reason: 'Koreksi nominal',
        corrected_data: {},
      }).success,
    ).toBe(false);

    expect(
      createDonationCorrectionSchema.safeParse({
        reason: 'Koreksi nominal',
        corrected_data: {
          amount: 0,
        },
      }).success,
    ).toBe(false);
  });
});