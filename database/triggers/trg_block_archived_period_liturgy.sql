
-- ============================================================
-- FSD-2.25 / FSD-2.27 / FSD-2.28
-- TSD 5.4
-- ERR-DATA-04
--
-- Perlindungan data Liturgi dari perubahan periode ARSIP.
-- ============================================================

-- ------------------------------------------------------------
-- Jadwal
-- ------------------------------------------------------------

CREATE OR ALTER TRIGGER dbo.trg_block_archived_liturgy_schedules
ON dbo.liturgy_schedules
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (
    SELECT 1
    FROM (
      SELECT period_id FROM inserted
      UNION
      SELECT period_id FROM deleted
    ) x
    JOIN dbo.periods p
      ON p.period_id = x.period_id
    WHERE p.status = N'ARSIP'
  )
  BEGIN
    THROW 50004, N'ERR-DATA-04', 1;
  END
END;
GO

-- ------------------------------------------------------------
-- Tata ibadah
-- ------------------------------------------------------------

CREATE OR ALTER TRIGGER dbo.trg_block_archived_worship_orders
ON dbo.worship_orders
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (
    SELECT 1
    FROM (
      SELECT schedule_id FROM inserted
      UNION
      SELECT schedule_id FROM deleted
    ) x
    JOIN dbo.liturgy_schedules ls
      ON ls.schedule_id = x.schedule_id
    JOIN dbo.periods p
      ON p.period_id = ls.period_id
    WHERE p.status = N'ARSIP'
  )
  BEGIN
    THROW 50004, N'ERR-DATA-04', 1;
  END
END;
GO

-- ------------------------------------------------------------
-- Penugasan
-- ------------------------------------------------------------

CREATE OR ALTER TRIGGER dbo.trg_block_archived_liturgy_assignments
ON dbo.liturgy_assignments
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (
    SELECT 1
    FROM (
      SELECT schedule_id FROM inserted
      UNION
      SELECT schedule_id FROM deleted
    ) x
    JOIN dbo.liturgy_schedules ls
      ON ls.schedule_id = x.schedule_id
    JOIN dbo.periods p
      ON p.period_id = ls.period_id
    WHERE p.status = N'ARSIP'
  )
  BEGIN
    THROW 50004, N'ERR-DATA-04', 1;
  END
END;
GO
