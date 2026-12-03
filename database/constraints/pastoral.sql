-- FSD-2.36 / FSD-2.37 Pastoral. Dilewati bila tabel belum dibuat (jalankan migrasi dulu).
IF OBJECT_ID(N'dbo.mass_intentions', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_mass_intentions_status', N'C') IS NULL
  ALTER TABLE dbo.mass_intentions ADD CONSTRAINT CK_mass_intentions_status CHECK (status IN (N'DIAJUKAN', N'DIKONFIRMASI', N'DITOLAK', N'DILAKSANAKAN'));
IF OBJECT_ID(N'dbo.mass_intentions', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_mass_intentions_type', N'C') IS NULL
  ALTER TABLE dbo.mass_intentions ADD CONSTRAINT CK_mass_intentions_type CHECK (intention_type IN (N'SYUKUR', N'ARWAH', N'STUDI', N'KESEHATAN', N'LAINNYA'));
IF OBJECT_ID(N'dbo.pastoral_cares', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_pastoral_cares_status', N'C') IS NULL
  ALTER TABLE dbo.pastoral_cares ADD CONSTRAINT CK_pastoral_cares_status CHECK (status IN (N'BARU', N'PROSES', N'SELESAI'));
IF OBJECT_ID(N'dbo.pastoral_cares', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_pastoral_cares_type', N'C') IS NULL
  ALTER TABLE dbo.pastoral_cares ADD CONSTRAINT CK_pastoral_cares_type CHECK (care_type IN (N'PENDAMPINGAN', N'KONSELING', N'KUNJUNGAN'));
