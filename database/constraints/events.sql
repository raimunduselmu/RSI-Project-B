-- FSD-2.20 / 2.29–2.31 Kegiatan. Dilewati bila tabel belum dibuat (jalankan migrasi dulu).
IF OBJECT_ID(N'dbo.events', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_events_status', N'C') IS NULL
  ALTER TABLE dbo.events ADD CONSTRAINT CK_events_status CHECK (status IN (N'DRAFT', N'TERBIT', N'SELESAI', N'DIBATALKAN'));
IF OBJECT_ID(N'dbo.events', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_events_type', N'C') IS NULL
  ALTER TABLE dbo.events ADD CONSTRAINT CK_events_type CHECK (event_type IN (N'ROHANI', N'SOSIAL', N'RAPAT', N'LAINNYA'));
IF OBJECT_ID(N'dbo.events', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_events_time', N'C') IS NULL
  ALTER TABLE dbo.events ADD CONSTRAINT CK_events_time CHECK (end_at > start_at);
IF OBJECT_ID(N'dbo.events', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_events_program_order', N'C') IS NULL
  ALTER TABLE dbo.events ADD CONSTRAINT CK_events_program_order CHECK (program_order IS NULL OR program_order BETWEEN 1 AND 3);
-- FSD-2.20: maksimal 3 proker utama per periode, urutan unik
IF OBJECT_ID(N'dbo.events', N'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_events_period_program')
  CREATE UNIQUE INDEX UX_events_period_program ON dbo.events (period_id, program_order) WHERE program_order IS NOT NULL;
IF OBJECT_ID(N'dbo.event_registrations', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_event_registrations_status', N'C') IS NULL
  ALTER TABLE dbo.event_registrations ADD CONSTRAINT CK_event_registrations_status CHECK (status IN (N'TERDAFTAR', N'DIBATALKAN'));
IF OBJECT_ID(N'dbo.event_reports', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.CK_event_reports_status', N'C') IS NULL
  ALTER TABLE dbo.event_reports ADD CONSTRAINT CK_event_reports_status CHECK (status IN (N'DIAJUKAN', N'REVISI', N'DISETUJUI'));
