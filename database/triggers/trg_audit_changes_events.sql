-- trg_audit_changes_events — TSD 5.4 | FSD-2.29–2.31 Kegiatan, pendaftaran, LPJ
CREATE OR ALTER TRIGGER dbo.trg_audit_changes_events
ON dbo.events
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO dbo.audit_logs (user_id, user_email, action_type, resource_type, resource_id,
                              old_values, new_values, ip_address, created_at)
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'events_' + CASE WHEN i.event_id IS NOT NULL AND d.event_id IS NOT NULL THEN N'UPDATE'
                     WHEN i.event_id IS NOT NULL THEN N'INSERT' ELSE N'DELETE' END,
    N'events',
    CAST(COALESCE(i.event_name, d.event_name) AS NVARCHAR(100)),
    (SELECT d.event_name, d.status, d.start_at, d.end_at, d.quota, d.budget, d.program_order FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    (SELECT i.event_name, i.status, i.start_at, i.end_at, i.quota, i.budget, i.program_order, i.is_public FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()
  FROM inserted i
  FULL OUTER JOIN deleted d ON d.event_id = i.event_id;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_audit_changes_event_registrations
ON dbo.event_registrations
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO dbo.audit_logs (user_id, user_email, action_type, resource_type, resource_id,
                              old_values, new_values, ip_address, created_at)
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'event_registrations_' + CASE WHEN i.registration_id IS NOT NULL AND d.registration_id IS NOT NULL THEN N'UPDATE'
                     WHEN i.registration_id IS NOT NULL THEN N'INSERT' ELSE N'DELETE' END,
    N'event_registrations',
    CAST(COALESCE(i.reg_code, d.reg_code) AS NVARCHAR(100)),
    (SELECT d.status, d.attended FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    (SELECT i.event_id, i.participant_name, i.status, i.attended FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()
  FROM inserted i
  FULL OUTER JOIN deleted d ON d.registration_id = i.registration_id;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_audit_changes_event_reports
ON dbo.event_reports
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO dbo.audit_logs (user_id, user_email, action_type, resource_type, resource_id,
                              old_values, new_values, ip_address, created_at)
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'event_reports_' + CASE WHEN i.report_id IS NOT NULL AND d.report_id IS NOT NULL THEN N'UPDATE'
                     WHEN i.report_id IS NOT NULL THEN N'INSERT' ELSE N'DELETE' END,
    N'event_reports',
    CAST(COALESCE(i.event_id, d.event_id) AS NVARCHAR(100)),
    (SELECT d.status, d.realization_amount, d.review_note FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    (SELECT i.status, i.realization_amount, i.review_note FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()
  FROM inserted i
  FULL OUTER JOIN deleted d ON d.report_id = i.report_id;
END;
