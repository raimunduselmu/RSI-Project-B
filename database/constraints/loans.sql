-- CHECK & UNIQUE constraint tabel peminjaman (TSD Bagian 4). Aman dijalankan ulang.
IF OBJECT_ID(N'dbo.CK_loan_requests_type', N'C') IS NULL
  ALTER TABLE dbo.loan_requests ADD CONSTRAINT CK_loan_requests_type
    CHECK (request_type IN (N'RUANGAN', N'ASET'));
IF OBJECT_ID(N'dbo.CK_loan_requests_status', N'C') IS NULL
  ALTER TABLE dbo.loan_requests ADD CONSTRAINT CK_loan_requests_status
    CHECK (status IN (N'MENUNGGU', N'DISETUJUI', N'DITOLAK', N'DIAMBIL', N'SELESAI', N'DIBATALKAN'));
IF OBJECT_ID(N'dbo.CK_loan_requests_time', N'C') IS NULL
  ALTER TABLE dbo.loan_requests ADD CONSTRAINT CK_loan_requests_time CHECK (end_at > start_at);
-- Kondisi disederhanakan: BAIK | RUSAK
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_loan_items_condition' AND definition LIKE N'%RUSAK[_]RINGAN%')
  ALTER TABLE dbo.loan_items DROP CONSTRAINT CK_loan_items_condition;
UPDATE dbo.loan_items SET condition_out = N'RUSAK' WHERE condition_out IN (N'RUSAK_RINGAN', N'RUSAK_BERAT');
UPDATE dbo.loan_items SET condition_in  = N'RUSAK' WHERE condition_in  IN (N'RUSAK_RINGAN', N'RUSAK_BERAT');
IF OBJECT_ID(N'dbo.CK_loan_items_condition', N'C') IS NULL
  ALTER TABLE dbo.loan_items ADD CONSTRAINT CK_loan_items_condition
    CHECK ((condition_out IS NULL OR condition_out IN (N'BAIK', N'RUSAK'))
       AND (condition_in  IS NULL OR condition_in  IN (N'BAIK', N'RUSAK')));
IF OBJECT_ID(N'dbo.UQ_loan_items_loan_asset', N'UQ') IS NULL
  ALTER TABLE dbo.loan_items ADD CONSTRAINT UQ_loan_items_loan_asset UNIQUE (loan_id, asset_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_loan_requests_status_start')
  CREATE INDEX IX_loan_requests_status_start ON dbo.loan_requests (status, start_at) INCLUDE (end_at, room_id);
