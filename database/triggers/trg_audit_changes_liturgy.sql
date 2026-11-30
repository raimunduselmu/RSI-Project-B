
-- ============================================================
-- TSD 5.4 — AUDIT TRAIL LITURGI
-- FSD-2.27 / FSD-2.28
--
-- Mencatat INSERT, UPDATE, DELETE.
-- Tidak menyimpan data sensitif di luar kebutuhan audit.
-- ============================================================

-- ------------------------------------------------------------
-- LITURGY SCHEDULES
-- ------------------------------------------------------------

CREATE OR ALTER TRIGGER dbo.trg_audit_liturgy_schedules
ON dbo.liturgy_schedules
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  INSERT INTO dbo.audit_logs (
    user_id,
    user_email,
    action_type,
    resource_type,
    resource_id,
    old_values,
    new_values,
    ip_address,
    created_at
  )
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),

    N'liturgy_schedules_' +
      CASE
        WHEN i.schedule_id IS NOT NULL AND d.schedule_id IS NOT NULL THEN N'UPDATE'
        WHEN i.schedule_id IS NOT NULL THEN N'INSERT'
        ELSE N'DELETE'
      END,

    N'liturgy_schedules',

    CAST(COALESCE(i.schedule_id, d.schedule_id) AS NVARCHAR(100)),

    (
      SELECT
        d.title,
        d.worship_type,
        d.room_id,
        d.start_at,
        d.end_at,
        d.status,
        d.period_id
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    (
      SELECT
        i.title,
        i.worship_type,
        i.room_id,
        i.start_at,
        i.end_at,
        i.status,
        i.period_id
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()

  FROM inserted i

  FULL OUTER JOIN deleted d
    ON d.schedule_id = i.schedule_id;
END;
GO

-- ------------------------------------------------------------
-- WORSHIP ORDERS
-- ------------------------------------------------------------

CREATE OR ALTER TRIGGER dbo.trg_audit_worship_orders
ON dbo.worship_orders
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  INSERT INTO dbo.audit_logs (
    user_id,
    user_email,
    action_type,
    resource_type,
    resource_id,
    old_values,
    new_values,
    ip_address,
    created_at
  )
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'worship_orders_CHANGE',
    N'worship_orders',
    CAST(COALESCE(i.order_id, d.order_id) AS NVARCHAR(100)),

    (
      SELECT
        d.schedule_id,
        d.revision_no
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    (
      SELECT
        i.schedule_id,
        i.revision_no
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()

  FROM inserted i

  FULL OUTER JOIN deleted d
    ON d.order_id = i.order_id;
END;
GO

-- ------------------------------------------------------------
-- LITURGY ROLE TYPES
-- ------------------------------------------------------------

CREATE OR ALTER TRIGGER dbo.trg_audit_liturgy_role_types
ON dbo.liturgy_role_types
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  INSERT INTO dbo.audit_logs (
    user_id,
    user_email,
    action_type,
    resource_type,
    resource_id,
    old_values,
    new_values,
    ip_address,
    created_at
  )
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'liturgy_role_types_CHANGE',
    N'liturgy_role_types',
    CAST(COALESCE(i.role_type_id, d.role_type_id) AS NVARCHAR(100)),

    (
      SELECT d.role_name, d.description
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    (
      SELECT i.role_name, i.description
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()

  FROM inserted i

  FULL OUTER JOIN deleted d
    ON d.role_type_id = i.role_type_id;
END;
GO

-- ------------------------------------------------------------
-- LITURGY ASSIGNMENTS
-- ------------------------------------------------------------

CREATE OR ALTER TRIGGER dbo.trg_audit_liturgy_assignments
ON dbo.liturgy_assignments
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  INSERT INTO dbo.audit_logs (
    user_id,
    user_email,
    action_type,
    resource_type,
    resource_id,
    old_values,
    new_values,
    ip_address,
    created_at
  )
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'liturgy_assignments_CHANGE',
    N'liturgy_assignments',
    CAST(COALESCE(i.assignment_id, d.assignment_id) AS NVARCHAR(100)),

    (
      SELECT
        d.schedule_id,
        d.role_type_id,
        d.member_id,
        d.confirm_status
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    (
      SELECT
        i.schedule_id,
        i.role_type_id,
        i.member_id,
        i.confirm_status
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()

  FROM inserted i

  FULL OUTER JOIN deleted d
    ON d.assignment_id = i.assignment_id;
END;
GO
