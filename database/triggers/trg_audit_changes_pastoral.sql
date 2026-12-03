-- trg_audit_changes_pastoral
-- TSD 5.4 | FSD-2.36 & FSD-2.37. Isi pendampingan (need, summary) bersifat RAHASIA dan sengaja TIDAK dicatat.
CREATE OR ALTER TRIGGER dbo.trg_audit_changes_mass_intentions
ON dbo.mass_intentions
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO dbo.audit_logs (user_id, user_email, action_type, resource_type, resource_id,
                              old_values, new_values, ip_address, created_at)
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'mass_intentions_' + CASE WHEN i.intention_id IS NOT NULL AND d.intention_id IS NOT NULL THEN N'UPDATE'
                               WHEN i.intention_id IS NOT NULL THEN N'INSERT' ELSE N'DELETE' END,
    N'mass_intentions',
    CAST(COALESCE(i.intention_code, d.intention_code) AS NVARCHAR(100)),
    (SELECT d.status, d.schedule_id, d.member_id, d.decision_note FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    (SELECT i.status, i.intention_type, i.schedule_id, i.member_id, i.decision_note FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()
  FROM inserted i
  FULL OUTER JOIN deleted d ON d.intention_id = i.intention_id;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_audit_changes_pastoral_cares
ON dbo.pastoral_cares
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO dbo.audit_logs (user_id, user_email, action_type, resource_type, resource_id,
                              old_values, new_values, ip_address, created_at)
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'pastoral_cares_' + CASE WHEN i.care_id IS NOT NULL AND d.care_id IS NOT NULL THEN N'UPDATE'
                              WHEN i.care_id IS NOT NULL THEN N'INSERT' ELSE N'DELETE' END,
    N'pastoral_cares',
    CAST(COALESCE(i.care_code, d.care_code) AS NVARCHAR(100)),
    (SELECT d.status, d.care_type, d.scheduled_at FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    (SELECT i.status, i.care_type, i.scheduled_at FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()
  FROM inserted i
  FULL OUTER JOIN deleted d ON d.care_id = i.care_id;
END;
