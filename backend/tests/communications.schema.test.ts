// FSD-2.21 dan FSD-2.38.

import { describe, expect, it } from 'vitest';

import {
  announcementsQuerySchema,
  createAnnouncementSchema,
  createTemplateSchema,
  notificationConsentSchema,
  notificationLogsQuerySchema,
  updateTemplateSchema,
} from '../src/modules/communications/communications.schema.js';

describe('Package 7 — Communications schema', () => {
  describe('FSD-2.38 — Announcement', () => {
    it('menggunakan pagination default sesuai TSD', () => {
      expect(
        announcementsQuerySchema.parse({}),
      ).toMatchObject({
        page: 1,
        per_page: 15,
      });
    });

    it('menerima pengumuman dengan target pengurus', () => {
      const result = createAnnouncementSchema.safeParse({
        title: 'Informasi Kegiatan',
        message: 'Kegiatan akan dilaksanakan hari Minggu.',
        channels: ['APLIKASI', 'EMAIL'],
        target_group: 'PENGURUS',
      });

      expect(result.success).toBe(true);
    });

    it('menerima target semua umat dan mahasiswa', () => {
      for (const target of ['SEMUA_UMAT', 'MAHASISWA']) {
        expect(
          createAnnouncementSchema.safeParse({
            title: 'Informasi',
            message: 'Pesan pengumuman',
            channels: ['EMAIL'],
            target_group: target,
          }).success,
        ).toBe(true);
      }
    });

    it('menolak target PANITIA_NATAL sampai FSD-2.20 tersedia', () => {
      expect(
        createAnnouncementSchema.safeParse({
          title: 'Informasi',
          message: 'Pesan pengumuman',
          channels: ['EMAIL'],
          target_group: 'PANITIA_NATAL',
        }).success,
      ).toBe(false);
    });

    it('menolak kanal kosong dan duplikat', () => {
      const base = {
        title: 'Informasi',
        message: 'Pesan pengumuman',
        target_group: 'PENGURUS',
      };

      expect(
        createAnnouncementSchema.safeParse({
          ...base,
          channels: [],
        }).success,
      ).toBe(false);

      expect(
        createAnnouncementSchema.safeParse({
          ...base,
          channels: ['EMAIL', 'EMAIL'],
        }).success,
      ).toBe(false);
    });

    it('menolak kanal WhatsApp sebagai pengiriman otomatis', () => {
      expect(
        createAnnouncementSchema.safeParse({
          title: 'Informasi',
          message: 'Pesan pengumuman',
          channels: ['WHATSAPP'],
          target_group: 'PENGURUS',
        }).success,
      ).toBe(false);
    });
  });

  describe('FSD-2.38 — Notification templates', () => {
    it('menerima templat WhatsApp untuk tautan manual', () => {
      expect(
        createTemplateSchema.safeParse({
          template_name: 'Template WA',
          channel: 'WHATSAPP',
          body: 'Halo {nama}, silakan hubungi kami.',
        }).success,
      ).toBe(true);
    });

    it('menolak nama templat yang terlalu pendek', () => {
      expect(
        createTemplateSchema.safeParse({
          template_name: 'A',
          channel: 'EMAIL',
          body: 'Isi pesan',
        }).success,
      ).toBe(false);
    });

    it('menolak perubahan templat kosong', () => {
      expect(
        updateTemplateSchema.safeParse({}).success,
      ).toBe(false);
    });
  });

  describe('FSD-2.38 — Notification logs', () => {
    it('menggunakan pagination default', () => {
      expect(
        notificationLogsQuerySchema.parse({}),
      ).toMatchObject({
        page: 1,
        per_page: 15,
      });
    });

    it('menolak per_page di atas 100', () => {
      expect(
        notificationLogsQuerySchema.safeParse({
          per_page: 101,
        }).success,
      ).toBe(false);
    });

    it('menolak tanggal akhir sebelum tanggal awal', () => {
      expect(
        notificationLogsQuerySchema.safeParse({
          date_from: '2026-12-20',
          date_to: '2026-12-10',
        }).success,
      ).toBe(false);
    });
  });

  describe('BR-94 — Persetujuan notifikasi', () => {
    it('menerima nilai persetujuan boolean', () => {
      expect(
        notificationConsentSchema.safeParse({
          notification_consent: true,
        }).success,
      ).toBe(true);

      expect(
        notificationConsentSchema.safeParse({
          notification_consent: false,
        }).success,
      ).toBe(true);
    });

    it('menolak nilai persetujuan non-boolean', () => {
      expect(
        notificationConsentSchema.safeParse({
          notification_consent: 'yes',
        }).success,
      ).toBe(false);
    });
  });
});