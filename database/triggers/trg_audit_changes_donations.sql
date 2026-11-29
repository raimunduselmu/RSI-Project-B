-- FSD-2.32 | TSD 5.4
-- Audit trail untuk donatur, donasi, dan jurnal koreksi.

CREATE OR ALTER TRIGGER dbo.trg_audit_changes_donors
ON dbo.donors
AFTER INSERT, UPDATE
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

    N'donors_' +
      CASE
        WHEN i.donor_id IS NOT NULL AND d.donor_id IS NOT NULL
          THEN N'UPDATE'
        ELSE N'INSERT'
      END,

    N'donors',

    CAST(
      COALESCE(i.donor_id, d.donor_id)
      AS NVARCHAR(100)
    ),

    CASE
      WHEN d.donor_id IS NULL THEN NULL
      ELSE (
        SELECT
          d.donor_id,
          d.donor_name,
          d.phone,
          d.email,
          d.consent_public
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
      )
    END,

    CASE
      WHEN i.donor_id IS NULL THEN NULL
      ELSE (
        SELECT
          i.donor_id,
          i.donor_name,
          i.phone,
          i.email,
          i.consent_public
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
      )
    END,

    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()

  FROM inserted i
  FULL OUTER JOIN deleted d
    ON d.donor_id = i.donor_id;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_audit_changes_donations
ON dbo.donations
AFTER INSERT, UPDATE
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

    N'donations_' +
      CASE
        WHEN i.donation_id IS NOT NULL AND d.donation_id IS NOT NULL
          THEN N'UPDATE'
        ELSE N'INSERT'
      END,

    N'donations',

    CONVERT(
      NVARCHAR(100),
      COALESCE(i.donation_id, d.donation_id)
    ),

    CASE
      WHEN d.donation_id IS NULL THEN NULL
      ELSE (
        SELECT
          d.donation_id,
          d.donation_type,
          d.donor_id,
          d.amount,
          d.item_name,
          d.item_category_id,
          d.quantity,
          d.asset_id,
          d.received_date,
          d.period_id,
          d.note
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
      )
    END,

    CASE
      WHEN i.donation_id IS NULL THEN NULL
      ELSE (
        SELECT
          i.donation_id,
          i.donation_type,
          i.donor_id,
          i.amount,
          i.item_name,
          i.item_category_id,
          i.quantity,
          i.asset_id,
          i.received_date,
          i.period_id,
          i.note
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
      )
    END,

    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()

  FROM inserted i
  FULL OUTER JOIN deleted d
    ON d.donation_id = i.donation_id;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_audit_changes_donation_corrections
ON dbo.donation_corrections
AFTER INSERT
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
    N'donation_corrections_INSERT',
    N'donation_corrections',
    CONVERT(NVARCHAR(100), i.correction_id),
    i.old_values,

    (
      SELECT
        i.donation_id,
        i.reason,
        i.new_values,
        i.corrected_by
      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    ),

    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()

  FROM inserted i;
END;
GO