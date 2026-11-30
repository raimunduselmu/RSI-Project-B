
-- ============================================================
-- FSD-2.27 / FSD-2.28
-- TSD TABLE 65, 66, 67, 68
-- Constraint dan index modul Liturgi.
-- Aman dijalankan ulang.
-- ============================================================

-- ------------------------------------------------------------
-- TSD TABLE 65
-- LITURGY_SCHEDULES
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_liturgy_schedules_worship_type', N'C') IS NULL
BEGIN
  ALTER TABLE dbo.liturgy_schedules
  ADD CONSTRAINT CK_liturgy_schedules_worship_type
  CHECK (
    worship_type IN (
      N'MISA',
      N'IBADAH',
      N'DOA',
      N'LAINNYA'
    )
  );
END;
GO

IF OBJECT_ID(N'dbo.CK_liturgy_schedules_status', N'C') IS NULL
BEGIN
  ALTER TABLE dbo.liturgy_schedules
  ADD CONSTRAINT CK_liturgy_schedules_status
  CHECK (
    status IN (
      N'DRAFT',
      N'TERBIT',
      N'BATAL'
    )
  );
END;
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = N'IX_liturgy_schedules_room_time'
    AND object_id = OBJECT_ID(N'dbo.liturgy_schedules')
)
BEGIN
  CREATE INDEX IX_liturgy_schedules_room_time
  ON dbo.liturgy_schedules (
    room_id,
    status,
    start_at,
    end_at
  );
END;
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = N'IX_liturgy_schedules_period'
    AND object_id = OBJECT_ID(N'dbo.liturgy_schedules')
)
BEGIN
  CREATE INDEX IX_liturgy_schedules_period
  ON dbo.liturgy_schedules (
    period_id,
    start_at
  );
END;
GO

-- ------------------------------------------------------------
-- TSD TABLE 66
-- LITURGY_ROLE_TYPES
-- ------------------------------------------------------------

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = N'UX_liturgy_role_types_name'
    AND object_id = OBJECT_ID(N'dbo.liturgy_role_types')
)
BEGIN
  CREATE UNIQUE INDEX UX_liturgy_role_types_name
  ON dbo.liturgy_role_types(role_name);
END;
GO

-- ------------------------------------------------------------
-- TSD TABLE 67
-- LITURGY_ASSIGNMENTS
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_liturgy_assignments_confirm_status', N'C') IS NULL
BEGIN
  ALTER TABLE dbo.liturgy_assignments
  ADD CONSTRAINT CK_liturgy_assignments_confirm_status
  CHECK (
    confirm_status IN (
      N'MENUNGGU',
      N'TERIMA',
      N'TOLAK'
    )
  );
END;
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = N'IX_liturgy_assignments_schedule'
    AND object_id = OBJECT_ID(N'dbo.liturgy_assignments')
)
BEGIN
  CREATE INDEX IX_liturgy_assignments_schedule
  ON dbo.liturgy_assignments (
    schedule_id,
    role_type_id
  )
  INCLUDE (
    member_id,
    confirm_status
  );
END;
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = N'IX_liturgy_assignments_member'
    AND object_id = OBJECT_ID(N'dbo.liturgy_assignments')
)
BEGIN
  CREATE INDEX IX_liturgy_assignments_member
  ON dbo.liturgy_assignments (
    member_id,
    confirm_status
  );
END;
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = N'UX_liturgy_assignment_unique'
    AND object_id = OBJECT_ID(N'dbo.liturgy_assignments')
)
BEGIN
  CREATE UNIQUE INDEX UX_liturgy_assignment_unique
  ON dbo.liturgy_assignments (
    schedule_id,
    role_type_id,
    member_id
  );
END;
GO

-- ------------------------------------------------------------
-- TSD TABLE 68
-- WORSHIP_ORDERS
-- ------------------------------------------------------------

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = N'IX_worship_orders_revision'
    AND object_id = OBJECT_ID(N'dbo.worship_orders')
)
BEGIN
  CREATE INDEX IX_worship_orders_revision
  ON dbo.worship_orders (
    schedule_id,
    revision_no DESC
  );
END;
GO
