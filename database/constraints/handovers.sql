-- FSD-2.26 Serah terima jabatan. Dilewati bila tabel belum dibuat (jalankan migrasi dulu).
IF OBJECT_ID(N'dbo.handovers', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_handovers_status', N'C') IS NULL
  ALTER TABLE dbo.handovers ADD CONSTRAINT CK_handovers_status CHECK (status IN (N'MENUNGGU', N'DISETUJUI', N'DITOLAK'));
IF OBJECT_ID(N'dbo.handovers', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_handovers_checklist', N'C') IS NULL
  ALTER TABLE dbo.handovers ADD CONSTRAINT CK_handovers_checklist CHECK (ISJSON(checklist) = 1);
IF OBJECT_ID(N'dbo.handovers', N'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_handovers_period_status')
  CREATE INDEX IX_handovers_period_status ON dbo.handovers (period_id, status) INCLUDE (division_id);
