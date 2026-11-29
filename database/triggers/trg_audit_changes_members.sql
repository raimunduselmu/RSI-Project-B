
-- ============================================================
-- FSD-2.23: Audit perubahan data umat
-- BR-57, BR-58, BR-114.
-- TSD Bagian 5.4: Audit changes.
--
-- Mencatat:
-- MEMBER_CREATED
-- MEMBER_UPDATED
-- MEMBER_STATUS_CHANGED
-- MEMBER_CONSENT_WITHDRAWN
-- MEMBER_SOFT_DELETED
--
-- Mendukung multi-row INSERT/UPDATE/DELETE.
-- ============================================================

CREATE OR ALTER TRIGGER dbo.trg_audit_changes_members
ON dbo.members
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
        TRY_CAST(
            SESSION_CONTEXT(N'user_id')
            AS UNIQUEIDENTIFIER
        ),

        CAST(
            SESSION_CONTEXT(N'username')
            AS NVARCHAR(150)
        ),

        CASE
            WHEN d.member_id IS NULL
                THEN N'MEMBER_CREATED'

            WHEN i.member_id IS NULL
                THEN N'MEMBER_DELETED'

            WHEN i.is_deleted = 1
                 AND d.is_deleted = 0
                THEN N'MEMBER_SOFT_DELETED'

            WHEN i.consent_given = 0
                 AND d.consent_given = 1
                THEN N'MEMBER_CONSENT_WITHDRAWN'

            WHEN i.status <> d.status
                THEN N'MEMBER_STATUS_CHANGED'

            ELSE N'MEMBER_UPDATED'
        END,

        N'members',

        CAST(
            COALESCE(i.member_id, d.member_id)
            AS NVARCHAR(100)
        ),

        CASE
            WHEN d.member_id IS NULL THEN NULL
            ELSE (
                SELECT
                    d.member_id,
                    d.full_name,
                    d.member_category,
                    d.nim_nip,
                    d.phone,
                    d.email,
                    d.faculty,
                    d.entry_year,
                    d.status,
                    d.consent_given,
                    d.show_in_directory,
                    d.is_deleted
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
            )
        END,

        CASE
            WHEN i.member_id IS NULL THEN NULL
            ELSE (
                SELECT
                    i.member_id,
                    i.full_name,
                    i.member_category,
                    i.nim_nip,
                    i.phone,
                    i.email,
                    i.faculty,
                    i.entry_year,
                    i.status,
                    i.consent_given,
                    i.show_in_directory,
                    i.is_deleted,
                    CAST(
                        SESSION_CONTEXT(N'member_change_reason')
                        AS NVARCHAR(255)
                    ) AS change_reason
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
            )
        END,

        CAST(
            SESSION_CONTEXT(N'ip_address')
            AS VARCHAR(45)
        ),

        SYSUTCDATETIME()

    FROM inserted AS i
    FULL OUTER JOIN deleted AS d
        ON i.member_id = d.member_id;
END;
GO
