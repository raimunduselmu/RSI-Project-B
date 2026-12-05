-- fn_check_availability
-- TSD 5.2 | dipakai sp_submit_loan, sp_approve_loan, sp_report_usage, GET /availability
-- Mengembalikan daftar jadwal yang BENTROK. Tidak ada baris = tersedia.
-- Bentrok bila mulai_A < selesai_B AND selesai_A > mulai_B (BR-19).
-- Sumber pemblokir: peminjaman DISETUJUI/DIAMBIL dan pemakaian internal BERLANGSUNG (BR-20, BR-31).
-- Peminjaman DIAMBIL yang melewati jam selesai tetap memblokir sampai dikembalikan (barang/kunci belum kembali).
-- TODO (BACKLOG): liturgy_schedules TERBIT & events saat tabelnya dibuat.
CREATE OR ALTER FUNCTION dbo.fn_check_availability (
  @room_id INT,
  @asset_ids NVARCHAR(MAX),
  @start_at DATETIME2,
  @end_at DATETIME2,
  @exclude_loan_id UNIQUEIDENTIFIER = NULL
)
RETURNS TABLE
AS
RETURN
(
  -- ----------------------------------------------------------
  -- PEMINJAMAN
  -- ----------------------------------------------------------

  SELECT
    N'PEMINJAMAN' AS source,
    CAST(lr.loan_code AS NVARCHAR(50)) AS ref_code,
    lr.start_at,
    lr.end_at,
    CASE
      WHEN lr.room_id = @room_id THEN N'RUANGAN'
      ELSE N'ASET'
    END AS conflict_on

  FROM dbo.loan_requests lr

  WHERE lr.status IN (
    N'DISETUJUI',
    N'DIAMBIL'
  )

  AND (
    @exclude_loan_id IS NULL
    OR lr.loan_id <> @exclude_loan_id
  )

  AND lr.start_at < @end_at
  -- DIAMBIL yang lewat jam selesai tetap memblokir sampai dikembalikan
  AND (CASE WHEN lr.status = N'DIAMBIL' AND lr.end_at < SYSUTCDATETIME() THEN CAST('9999-12-31' AS DATETIME2) ELSE lr.end_at END) > @start_at

  AND (
    (
      @room_id IS NOT NULL
      AND lr.room_id = @room_id
    )

    OR EXISTS (
      SELECT 1

      FROM dbo.loan_items li

      JOIN OPENJSON(ISNULL(@asset_ids, N'[]')) j
        ON TRY_CAST(j.value AS UNIQUEIDENTIFIER) = li.asset_id

      WHERE li.loan_id = lr.loan_id
    )
  )

  UNION ALL

  -- ----------------------------------------------------------
  -- PEMAKAIAN INTERNAL
  -- ----------------------------------------------------------

  SELECT
    N'PEMAKAIAN_INTERNAL',
    N'INT-' + LEFT(CONVERT(NVARCHAR(36), ur.report_id), 8),
    ur.start_at,
    ur.planned_end_at,

    CASE
      WHEN ur.room_id = @room_id THEN N'RUANGAN'
      ELSE N'ASET'
    END

  FROM dbo.usage_reports ur

  WHERE ur.status = N'BERLANGSUNG'

    AND ur.start_at < @end_at
    AND ur.planned_end_at > @start_at

    AND (
      (
        @room_id IS NOT NULL
        AND ur.room_id = @room_id
      )

      OR EXISTS (
        SELECT 1

        FROM dbo.usage_report_items ui

        JOIN OPENJSON(ISNULL(@asset_ids, N'[]')) j
          ON TRY_CAST(j.value AS UNIQUEIDENTIFIER) = ui.asset_id

        WHERE ui.report_id = ur.report_id
      )
    )

  UNION ALL

  -- ----------------------------------------------------------
  -- LITURGI
  -- FSD-2.27 BR-66
  -- Jadwal DRAFT dan TERBIT memblokir slot (DRAFT = slot sudah dipesan Liturgi).
  -- Jadwal BATAL tidak memblokir.
  -- ----------------------------------------------------------

  SELECT
    N'LITURGI',
    CAST(ls.schedule_id AS NVARCHAR(50)),
    ls.start_at,
    ls.end_at,
    N'RUANGAN'

  FROM dbo.liturgy_schedules ls

  WHERE ls.status IN (N'DRAFT', N'TERBIT')
    AND ls.room_id = @room_id

    AND ls.start_at < @end_at
    AND ls.end_at > @start_at
);
GO