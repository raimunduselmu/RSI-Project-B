// FSD-2.18 — Unit test validasi filter transparansi donatur.
// Pengujian schema tidak memerlukan koneksi database.

import { describe, expect, it } from 'vitest';

import {
  donorTransparencyQuery,
} from '../src/modules/public/public.schema.js';

describe(
  'FSD-2.18 — Filter transparansi donatur',
  () => {
    it(
      'menggunakan pagination default sesuai TSD 7.2',
      () => {
        expect(
          donorTransparencyQuery.parse({}),
        ).toMatchObject({
          page: 1,
          per_page: 15,
        });
      },
    );

    it(
      'menerima filter nama dan tahun',
      () => {
        expect(
          donorTransparencyQuery.parse({
            donor_name: 'Maria',
            year: '2026',
            page: '2',
            per_page: '25',
          }),
        ).toMatchObject({
          donor_name: 'Maria',
          year: 2026,
          page: 2,
          per_page: 25,
        });
      },
    );

    it(
      'menolak nama kosong dan tahun tidak valid',
      () => {
        expect(
          donorTransparencyQuery.safeParse({
            donor_name: '   ',
          }).success,
        ).toBe(false);

        expect(
          donorTransparencyQuery.safeParse({
            year: '20XX',
          }).success,
        ).toBe(false);

        expect(
          donorTransparencyQuery.safeParse({
            year: '999',
          }).success,
        ).toBe(false);
      },
    );

    it(
      'menolak pagination di luar batas TSD',
      () => {
        expect(
          donorTransparencyQuery.safeParse({
            page: 0,
          }).success,
        ).toBe(false);

        expect(
          donorTransparencyQuery.safeParse({
            per_page: 101,
          }).success,
        ).toBe(false);
      },
    );
  },
);