
import { describe, expect, it } from 'vitest';

import {
  createDocumentSchema,
  listDocumentsQuerySchema,
  downloadDocumentQuerySchema,
} from '../src/modules/documents/documents.schema.js';

describe('FSD-2.40 — Document schemas', () => {
  const validDocument = {
    title: 'Surat Keputusan Pengurus',
    category_id: '1',
    document_no: 'SK/001/KMK/2026',
    document_date: '2026-11-20',
    event_id: '',
    period_id: '1',
    classification: 'INTERNAL',
  };

  describe('createDocumentSchema', () => {
    it('menerima metadata dokumen valid dari multipart', () => {
      const result = createDocumentSchema.safeParse(validDocument);

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.category_id).toBe(1);
        expect(result.data.period_id).toBe(1);
        expect(result.data.allowed_roles).toEqual([]);
      }
    });

    it('menolak judul kosong', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          title: '',
        }).success,
      ).toBe(false);
    });

    it('menolak judul lebih dari 150 karakter', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          title: 'A'.repeat(151),
        }).success,
      ).toBe(false);
    });

    it('menolak category_id nol', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          category_id: '0',
        }).success,
      ).toBe(false);
    });

    it.each(['UMUM', 'INTERNAL'])(
      'menerima klasifikasi %s',
      (classification) => {
        expect(
          createDocumentSchema.safeParse({
            ...validDocument,
            classification,
          }).success,
        ).toBe(true);
      },
    );

    it('menolak klasifikasi yang tidak dikenal', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          classification: 'PUBLIC',
        }).success,
      ).toBe(false);
    });

    it('menolak dokumen RAHASIA tanpa allowed_roles', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          classification: 'RAHASIA',
        }).success,
      ).toBe(false);
    });

    it('menerima dokumen RAHASIA dengan role valid', () => {
      const result = createDocumentSchema.safeParse({
        ...validDocument,
        classification: 'RAHASIA',
        allowed_roles: JSON.stringify(['PHT', 'Pastor']),
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.allowed_roles).toEqual([
          'PHT',
          'Pastor',
        ]);
      }
    });

    it('menolak role yang tidak dikenal', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          classification: 'RAHASIA',
          allowed_roles: JSON.stringify(['PHT', 'Umat']),
        }).success,
      ).toBe(false);
    });

    it('menolak role duplikat', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          classification: 'RAHASIA',
          allowed_roles: JSON.stringify(['PHT', 'PHT']),
        }).success,
      ).toBe(false);
    });

    it('menolak allowed_roles untuk klasifikasi INTERNAL', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          classification: 'INTERNAL',
          allowed_roles: JSON.stringify(['PHT']),
        }).success,
      ).toBe(false);
    });

    it('menolak tanggal kalender yang tidak valid', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          document_date: '2026-02-30',
        }).success,
      ).toBe(false);
    });

    it('menolak tanggal dokumen di masa depan', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          document_date: '2999-12-31',
        }).success,
      ).toBe(false);
    });

    it('menerima event_id UUID valid', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          event_id: 'a1b2c3d4-e5f6-4789-8123-123456789abc',
        }).success,
      ).toBe(true);
    });

    it('menolak event_id bukan UUID', () => {
      expect(
        createDocumentSchema.safeParse({
          ...validDocument,
          event_id: 'event-001',
        }).success,
      ).toBe(false);
    });
  });

  describe('listDocumentsQuerySchema', () => {
    it('memberikan pagination default', () => {
      const result = listDocumentsQuerySchema.parse({});

      expect(result.page).toBe(1);
      expect(result.per_page).toBe(15);
    });

    it('menerima pencarian dan filter dokumen', () => {
      const result = listDocumentsQuerySchema.parse({
        q: 'surat keputusan',
        category_id: '2',
        period_id: '3',
        classification: 'INTERNAL',
        page: '2',
        per_page: '20',
      });

      expect(result.q).toBe('surat keputusan');
      expect(result.category_id).toBe(2);
      expect(result.period_id).toBe(3);
      expect(result.page).toBe(2);
      expect(result.per_page).toBe(20);
    });

    it('menolak per_page lebih dari 100', () => {
      expect(
        listDocumentsQuerySchema.safeParse({
          per_page: '101',
        }).success,
      ).toBe(false);
    });

    it('menolak page nol', () => {
      expect(
        listDocumentsQuerySchema.safeParse({
          page: '0',
        }).success,
      ).toBe(false);
    });
  });

  describe('downloadDocumentQuerySchema', () => {
    it('menerima unduhan versi terbaru', () => {
      expect(
        downloadDocumentQuerySchema.safeParse({}).success,
      ).toBe(true);
    });

    it('menerima version_no positif', () => {
      const result = downloadDocumentQuerySchema.parse({
        version_no: '2',
      });

      expect(result.version_no).toBe(2);
    });

    it('menolak version_no nol', () => {
      expect(
        downloadDocumentQuerySchema.safeParse({
          version_no: '0',
        }).success,
      ).toBe(false);
    });
  });
});
