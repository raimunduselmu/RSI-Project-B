-- sp_extend_usage
-- FSD-2.13 (perluasan) | POST /usage-reports/{id}/extend — perpanjang jam selesai pemakaian internal
-- Hasil (@result): SUCCESS | NOT_FOUND | NOT_ONGOING | INVALID_TIME | TIME_CONFLICT
-- Hanya bisa memperpanjang (jam selesai baru > jam selesai lama). Bagian tambahan [jam selesai lama, jam selesai baru)
-- dicek bentrok dengan peminjaman/pemakaian lain memakai applock yang sama dengan sp_report_usage.
CREATE OR ALTER PROCEDURE dbo.sp_extend_usage
  @report_id   UNIQUEIDENTIFIER,
  @new_end_at  DATETIME2,
  @result      NVARCHAR(30) OUTPUT
AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRY
    BEGIN TRANSACTION;
    EXEC sp_getapplock @Resource = N'usage_report', @LockMode = N'Exclusive', @LockOwner = N'Transaction';

    DECLARE @status NVARCHAR(20), @room_id INT, @old_end DATETIME2;
    SELECT @status = status, @room_id = room_id, @old_end = planned_end_at
    FROM dbo.usage_reports WITH (UPDLOCK, ROWLOCK) WHERE report_id = @report_id;

    IF @status IS NULL BEGIN SET @result = N'NOT_FOUND'; ROLLBACK; RETURN; END;
    IF @status <> N'BERLANGSUNG' BEGIN SET @result = N'NOT_ONGOING'; ROLLBACK; RETURN; END;
    IF @new_end_at <= @old_end BEGIN SET @result = N'INVALID_TIME'; ROLLBACK; RETURN; END;

    DECLARE @assets NVARCHAR(MAX) = (
      SELECT N'[' + ISNULL(STRING_AGG(N'"' + CAST(asset_id AS NVARCHAR(36)) + N'"', N','), N'') + N']'
      FROM dbo.usage_report_items WHERE report_id = @report_id);

    IF EXISTS (SELECT 1 FROM dbo.fn_check_availability(@room_id, @assets, @old_end, @new_end_at, NULL))
    BEGIN SET @result = N'TIME_CONFLICT'; ROLLBACK; RETURN; END;

    UPDATE dbo.usage_reports SET planned_end_at = @new_end_at WHERE report_id = @report_id;
    COMMIT;
    SET @result = N'SUCCESS';
  END TRY
  BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    THROW;
  END CATCH
END;
