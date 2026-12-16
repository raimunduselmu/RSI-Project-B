-- Perluasan "edit + nonaktifkan/arsip" (tanpa hapus permanen). Aman dijalankan ulang.
-- Kolom baru dibuat di sini (bukan lewat migrasi Drizzle) agar database cloud yang sudah berisi tinggal menjalankan `npm run db:objects`.

-- 1. Kolom aktif/arsip
IF COL_LENGTH(N'dbo.positions', N'is_active') IS NULL
  ALTER TABLE dbo.positions ADD is_active BIT NOT NULL CONSTRAINT DF_positions_is_active DEFAULT 1;
GO
IF COL_LENGTH(N'dbo.divisions', N'is_active') IS NULL
  ALTER TABLE dbo.divisions ADD is_active BIT NOT NULL CONSTRAINT DF_divisions_is_active DEFAULT 1;
GO
IF COL_LENGTH(N'dbo.asset_categories', N'is_active') IS NULL
  ALTER TABLE dbo.asset_categories ADD is_active BIT NOT NULL CONSTRAINT DF_asset_categories_is_active DEFAULT 1;
GO
IF COL_LENGTH(N'dbo.donors', N'is_active') IS NULL
  ALTER TABLE dbo.donors ADD is_active BIT NOT NULL CONSTRAINT DF_donors_is_active DEFAULT 1;
GO
IF COL_LENGTH(N'dbo.documents', N'is_archived') IS NULL
  ALTER TABLE dbo.documents ADD is_archived BIT NOT NULL CONSTRAINT DF_documents_is_archived DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.asset_documents', N'is_archived') IS NULL
  ALTER TABLE dbo.asset_documents ADD is_archived BIT NOT NULL CONSTRAINT DF_asset_documents_is_archived DEFAULT 0;
GO

-- 2. Pengumuman boleh DIBATALKAN (selama masih TERJADWAL)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_announcements_status' AND definition NOT LIKE N'%DIBATALKAN%')
  ALTER TABLE dbo.announcements DROP CONSTRAINT CK_announcements_status;
GO
IF OBJECT_ID(N'dbo.CK_announcements_status', N'C') IS NULL
  ALTER TABLE dbo.announcements ADD CONSTRAINT CK_announcements_status
    CHECK (status IN (N'TERJADWAL', N'DIPROSES', N'TERBIT', N'GAGAL', N'DIBATALKAN'));
GO

-- 3. Kas keluar yang masih menunggu persetujuan boleh DIBATALKAN oleh pengaju
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_cash_tx_status' AND definition NOT LIKE N'%DIBATALKAN%')
  ALTER TABLE dbo.cash_transactions DROP CONSTRAINT CK_cash_tx_status;
GO
IF OBJECT_ID(N'dbo.CK_cash_tx_status', N'C') IS NULL
  ALTER TABLE dbo.cash_transactions ADD CONSTRAINT CK_cash_tx_status
    CHECK (status IN (N'DISETUJUI', N'MENUNGGU_PERSETUJUAN', N'DITOLAK', N'DIBATALKAN'));
GO
