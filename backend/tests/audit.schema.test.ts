
import { describe, expect, it } from 'vitest';

import { pickCode } from '../src/middleware/validate.js';

import {
  idParam,
  listAuditLogsQuerySchema,
} from '../src/modules/audit/audit.schema.js';

describe('FSD-2.22 — Audit Log Schema', () => {
  describe('listAuditLogsQuerySchema', () => {
    it('memberikan pagination default', () => {
      const result = listAuditLogsQuerySchema.parse({});

      expect(result.page).toBe(1);
      expect(result.per_page).toBe(15);
    });

    it('menerima seluruh filter yang valid', () => {
      const result = listAuditLogsQuerySchema.parse({
        user_email: 'admin@kmk.uns.ac.id',
        action_type: 'LOGIN_FAILED',
        ip_address: '192.168.1.10',
        date_from: '2026-11-01',
        date_to: '2026-11-30',
        page: '2',
        per_page: '20',
      });

      expect(result.user_email).toBe('admin@kmk.uns.ac.id');
      expect(result.action_type).toBe('LOGIN_FAILED');
      expect(result.ip_address).toBe('192.168.1.10');
      expect(result.date_from).toBe('2026-11-01');
      expect(result.date_to).toBe('2026-11-30');
      expect(result.page).toBe(2);
      expect(result.per_page).toBe(20);
    });

    it('menerima filter pengguna tanpa filter lain', () => {
      const result = listAuditLogsQuerySchema.parse({
        user_email: 'sarpras',
      });

      expect(result.user_email).toBe('sarpras');
      expect(result.action_type).toBeUndefined();
    });

    it('menerima filter LOGIN_FAILED', () => {
      const result = listAuditLogsQuerySchema.parse({
        action_type: 'LOGIN_FAILED',
      });

      expect(result.action_type).toBe('LOGIN_FAILED');
    });

    it('menerima filter IP address', () => {
      const result = listAuditLogsQuerySchema.parse({
        ip_address: '2001:db8::1',
      });

      expect(result.ip_address).toBe('2001:db8::1');
    });

    it('mengubah query kosong menjadi filter undefined', () => {
      const result = listAuditLogsQuerySchema.parse({
        user_email: '',
        action_type: '',
        ip_address: '',
        date_from: '',
        date_to: '',
      });

      expect(result.user_email).toBeUndefined();
      expect(result.action_type).toBeUndefined();
      expect(result.ip_address).toBeUndefined();
      expect(result.date_from).toBeUndefined();
      expect(result.date_to).toBeUndefined();
    });

    it('menerima rentang tanggal historis yang valid', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        date_from: '2026-01-01',
        date_to: '2026-01-31',
      });

      expect(result.success).toBe(true);
    });

    it('menolak format tanggal yang salah', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        date_from: '01-11-2026',
        date_to: '2026-11-30',
      });

      expect(result.success).toBe(false);
    });

    it('menolak tanggal kalender yang tidak valid', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        date_from: '2026-02-30',
        date_to: '2026-03-01',
      });

      expect(result.success).toBe(false);
    });

    it('menolak date_to sebelum date_from', () => {
      const input = {
        date_from: '2026-11-20',
        date_to: '2026-11-10',
      };

      const result = listAuditLogsQuerySchema.safeParse(input);

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(pickCode(result.error.issues, input)).toBe('ERR-VAL-04');
      }
    });

    it('menolak date_to sama dengan date_from', () => {
      const input = {
        date_from: '2026-11-20',
        date_to: '2026-11-20',
      };

      const result = listAuditLogsQuerySchema.safeParse(input);

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(pickCode(result.error.issues, input)).toBe('ERR-VAL-04');
      }
    });

    it('menghasilkan ERR-VAL-04 untuk format tanggal tidak valid', () => {
      const input = {
        date_from: '01-11-2026',
        date_to: '2026-11-30',
      };

      const result = listAuditLogsQuerySchema.safeParse(input);

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(pickCode(result.error.issues, input)).toBe('ERR-VAL-04');
      }
    });

    it('menerima date_from tanpa date_to', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        date_from: '2026-11-01',
      });

      expect(result.success).toBe(true);
    });

    it('menerima date_to tanpa date_from', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        date_to: '2026-11-30',
      });

      expect(result.success).toBe(true);
    });

    it('menolak page nol', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        page: '0',
      });

      expect(result.success).toBe(false);
    });

    it('menolak per_page lebih dari 100', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        per_page: '101',
      });

      expect(result.success).toBe(false);
    });

    it('menolak action_type lebih dari 50 karakter', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        action_type: 'A'.repeat(51),
      });

      expect(result.success).toBe(false);
    });

    it('menolak user_email lebih dari 150 karakter', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        user_email: 'a'.repeat(151),
      });

      expect(result.success).toBe(false);
    });

    it('menolak IP address lebih dari 45 karakter', () => {
      const result = listAuditLogsQuerySchema.safeParse({
        ip_address: '1'.repeat(46),
      });

      expect(result.success).toBe(false);
    });
  });

  describe('idParam', () => {
    it('menerima UUID audit log valid', () => {
      const result = idParam.safeParse({
        id: 'a1b2c3d4-e5f6-4789-8123-123456789abc',
      });

      expect(result.success).toBe(true);
    });

    it('menolak ID yang bukan UUID', () => {
      const result = idParam.safeParse({
        id: 'audit-001',
      });

      expect(result.success).toBe(false);
    });
  });
});
