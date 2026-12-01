
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { queryMock } = vi.hoisted(() => ({
  queryMock: vi.fn(),
}));

vi.mock('../src/lib/sql.js', () => ({
  query: queryMock,
}));

import { AppError } from '../src/lib/AppError.js';

import {
  getAuditLogById,
  listAuditLogs,
} from '../src/modules/audit/audit.service.js';

const sampleLog = {
  log_id: 'a1b2c3d4-e5f6-4789-8123-123456789abc',
  created_at: new Date('2026-11-20T10:00:00.000Z'),

  user_email: 'admin@kmk.uns.ac.id',
  username: 'admin',
  full_name: 'Administrator',
  role_names: 'Admin',

  action_type: 'USER_UPDATED',
  resource_type: 'users',
  resource_id: 'b1b2c3d4-e5f6-4789-8123-123456789abc',

  old_values: '{"full_name":"Nama Lama"}',
  new_values: '{"full_name":"Nama Baru"}',

  ip_address: '192.168.1.10',
};

describe('FSD-2.22 — Audit Log Service', () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  describe('listAuditLogs', () => {
    it('mengambil daftar audit log dan total pagination', async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([sampleLog]);

      const result = await listAuditLogs({
        page: 1,
        per_page: 15,
      });

      expect(result.total).toBe(1);
      expect(result.data).toEqual([sampleLog]);
      expect(queryMock).toHaveBeenCalledTimes(2);
    });

    it('mengirim seluruh filter sebagai parameter SQL', async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([sampleLog]);

      await listAuditLogs({
        user_email: 'admin@kmk.uns.ac.id',
        action_type: 'USER_UPDATED',
        ip_address: '192.168.1.10',
        date_from: '2026-11-01',
        date_to: '2026-11-30',
        page: 2,
        per_page: 20,
      });

      const calls = queryMock.mock.calls;

      expect(calls).toHaveLength(2);

      const countParams = calls[0][1];
      const dataParams = calls[1][1];

      expect(countParams).toMatchObject({
        user_email: 'admin@kmk.uns.ac.id',
        action_type: 'USER_UPDATED',
        ip_address: '192.168.1.10',
        date_from: '2026-11-01',
        date_to: '2026-11-30',
      });

      expect(dataParams).toMatchObject({
        user_email: 'admin@kmk.uns.ac.id',
        action_type: 'USER_UPDATED',
        ip_address: '192.168.1.10',
        date_from: '2026-11-01',
        date_to: '2026-11-30',
        offset: 20,
        per_page: 20,
      });
    });

    it('mengamankan karakter wildcard pada filter email', async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 0 }])
        .mockResolvedValueOnce([]);

      await listAuditLogs({
        user_email: 'admin%_',
        page: 1,
        per_page: 15,
      });

      const params = queryMock.mock.calls[0][1];

      expect(params.user_email).toBe('admin\\%\\_');
    });

    it('menggunakan v_audit_detail dan audit_logs', async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 0 }])
        .mockResolvedValueOnce([]);

      await listAuditLogs({
        page: 1,
        per_page: 15,
      });

      const [countSql, dataSql] = queryMock.mock.calls.map(
        (call) => call[0] as string,
      );

      expect(countSql).toContain('v_audit_detail');
      expect(countSql).toContain('audit_logs');

      expect(dataSql).toContain('v_audit_detail');
      expect(dataSql).toContain('audit_logs');
      expect(dataSql).toContain('ORDER BY');
      expect(dataSql).toContain('OFFSET @offset ROWS');
      expect(dataSql).toContain('FETCH NEXT @per_page ROWS ONLY');
    });

    it('hanya menjalankan SELECT untuk daftar audit log', async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 0 }])
        .mockResolvedValueOnce([]);

      await listAuditLogs({
        page: 1,
        per_page: 15,
      });

      for (const call of queryMock.mock.calls) {
        const sql = String(call[0]).trim();

        expect(sql.startsWith('SELECT')).toBe(true);
      }
    });
  });

  describe('getAuditLogById', () => {
    it('mengembalikan detail termasuk old_values dan new_values', async () => {
      queryMock.mockResolvedValueOnce([sampleLog]);

      const result = await getAuditLogById(sampleLog.log_id);

      expect(result).toEqual(sampleLog);
      expect(result.old_values).toBe('{"full_name":"Nama Lama"}');
      expect(result.new_values).toBe('{"full_name":"Nama Baru"}');
    });

    it('menggunakan ID sebagai parameter query', async () => {
      queryMock.mockResolvedValueOnce([sampleLog]);

      await getAuditLogById(sampleLog.log_id);

      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining('WHERE v.log_id = @log_id'),
        {
          log_id: sampleLog.log_id,
        },
      );
    });

    it('menghasilkan ERR-DATA-01 jika audit log tidak ditemukan', async () => {
      queryMock.mockResolvedValueOnce([]);

      await expect(
        getAuditLogById(sampleLog.log_id),
      ).rejects.toMatchObject({
        code: 'ERR-DATA-01',
        status: 404,
      });
    });

    it('hanya menjalankan SELECT pada detail audit log', async () => {
      queryMock.mockResolvedValueOnce([sampleLog]);

      await getAuditLogById(sampleLog.log_id);

      const sql = String(queryMock.mock.calls[0][0]).trim();

      expect(sql.startsWith('SELECT')).toBe(true);
    });
  });
});
