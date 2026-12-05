-- trg_audit_changes_handovers
-- TSD 5.4 | FSD-2.26 Serah terima jabatan: catat pengajuan & keputusan PHT ke audit_logs
CREATE OR ALTER TRIGGER dbo.trg_audit_changes_handovers
ON dbo.handovers
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO dbo.audit_logs (user_id, user_email, action_type, resource_type, resource_id,
                              old_values, new_values, ip_address, created_at)
  SELECT
    TRY_CAST(SESSION_CONTEXT(N'user_id') AS UNIQUEIDENTIFIER),
    CAST(SESSION_CONTEXT(N'username') AS NVARCHAR(150)),
    N'handovers_' + CASE WHEN i.handover_id IS NOT NULL AND d.handover_id IS NOT NULL THEN N'UPDATE'
                         WHEN i.handover_id IS NOT NULL THEN N'INSERT' ELSE N'DELETE' END,
    N'handovers',
    CAST(COALESCE(i.handover_id, d.handover_id) AS NVARCHAR(100)),
    (SELECT d.period_id, d.division_id, d.receiver_name, d.status, d.decision_note FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    (SELECT i.period_id, i.division_id, i.receiver_name, i.status, i.decision_note, i.checklist FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
    CAST(SESSION_CONTEXT(N'ip_address') AS VARCHAR(45)),
    SYSUTCDATETIME()
  FROM inserted i
  FULL OUTER JOIN deleted d ON d.handover_id = i.handover_id;
END;
