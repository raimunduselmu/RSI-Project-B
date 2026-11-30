-- =========================================================
-- Package 7 — FSD-2.21 dan FSD-2.38
-- TSD Tabel 81, 82, 83
-- BR-48, BR-49, BR-92, BR-93, BR-94, BR-113
-- =========================================================

-- ---------------------------------------------------------
-- 1. Persetujuan notifikasi umat (BR-94)
-- ---------------------------------------------------------

IF COL_LENGTH('dbo.members', 'notification_consent') IS NULL
BEGIN
    ALTER TABLE dbo.members
    ADD notification_consent BIT NOT NULL
        CONSTRAINT DF_members_notification_consent DEFAULT (0);
END;
GO

IF COL_LENGTH('dbo.members', 'notification_consent_updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.members
    ADD notification_consent_updated_at DATETIME2 NULL;
END;
GO

-- ---------------------------------------------------------
-- 2. Penguncian log email untuk mencegah worker ganda
-- ---------------------------------------------------------

IF COL_LENGTH('dbo.notification_logs', 'locked_at') IS NULL
BEGIN
    ALTER TABLE dbo.notification_logs
    ADD locked_at DATETIME2 NULL;
END;
GO

-- ---------------------------------------------------------
-- 3. Templat notifikasi (TSD Tabel 82)
-- ---------------------------------------------------------

IF OBJECT_ID('dbo.notification_templates', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.notification_templates (
        template_id INT IDENTITY(1,1) NOT NULL,
        template_name NVARCHAR(150) NOT NULL,
        channel NVARCHAR(20) NOT NULL,
        body NVARCHAR(MAX) NOT NULL,

        CONSTRAINT PK_notification_templates
            PRIMARY KEY (template_id),

        CONSTRAINT UQ_notification_templates_name
            UNIQUE (template_name),

        CONSTRAINT CK_notification_templates_channel
            CHECK (channel IN (
                N'APLIKASI',
                N'EMAIL',
                N'WHATSAPP'
            ))
    );
END;
GO

-- ---------------------------------------------------------
-- 4. Pengumuman (TSD Tabel 81 + kebutuhan scheduler)
-- ---------------------------------------------------------

IF OBJECT_ID('dbo.announcements', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.announcements (
        announcement_id UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_announcements_id DEFAULT (NEWID()),

        title NVARCHAR(150) NOT NULL,
        message NVARCHAR(MAX) NOT NULL,

        channel NVARCHAR(50) NOT NULL,
        target_group NVARCHAR(50) NOT NULL,

        publish_at DATETIME2 NOT NULL,

        template_id INT NULL,

        status NVARCHAR(20) NOT NULL
            CONSTRAINT DF_announcements_status DEFAULT (N'TERJADWAL'),

        published_at DATETIME2 NULL,
        processing_at DATETIME2 NULL,
        last_error NVARCHAR(255) NULL,

        created_by UNIQUEIDENTIFIER NOT NULL,
        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_announcements_created_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_announcements
            PRIMARY KEY (announcement_id),

        CONSTRAINT FK_announcements_created_by
            FOREIGN KEY (created_by)
            REFERENCES dbo.users(user_id),

        CONSTRAINT FK_announcements_template
            FOREIGN KEY (template_id)
            REFERENCES dbo.notification_templates(template_id),

        CONSTRAINT CK_announcements_channel
            CHECK (channel IN (
                N'APLIKASI',
                N'EMAIL',
                N'APLIKASI,EMAIL'
            )),

        CONSTRAINT CK_announcements_target_group
            CHECK (target_group IN (
                N'PENGURUS',
                N'SEMUA_UMAT',
                N'MAHASISWA',
                N'PUBLIK'
            )),

        CONSTRAINT CK_announcements_status
            CHECK (status IN (
                N'TERJADWAL',
                N'DIPROSES',
                N'TERBIT',
                N'GAGAL'
            ))
    );
END;
GO

IF EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = N'CK_announcements_target_group'
      AND parent_object_id = OBJECT_ID(N'dbo.announcements')
)
BEGIN
    ALTER TABLE dbo.announcements
    DROP CONSTRAINT CK_announcements_target_group;
END;
GO

ALTER TABLE dbo.announcements
ADD CONSTRAINT CK_announcements_target_group
CHECK (target_group IN (
    N'PENGURUS',
    N'SEMUA_UMAT',
    N'MAHASISWA',
    N'PUBLIK'
));
GO
-- ---------------------------------------------------------
-- 5. Relasi notification_logs
-- ---------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = N'FK_notification_logs_notification'
)
BEGIN
    ALTER TABLE dbo.notification_logs
    ADD CONSTRAINT FK_notification_logs_notification
        FOREIGN KEY (notification_id)
        REFERENCES dbo.notifications(notification_id)
        ON DELETE SET NULL;
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = N'FK_notification_logs_announcement'
)
BEGIN
    ALTER TABLE dbo.notification_logs
    ADD CONSTRAINT FK_notification_logs_announcement
        FOREIGN KEY (announcement_id)
        REFERENCES dbo.announcements(announcement_id)
        ON DELETE SET NULL;
END;
GO

-- ---------------------------------------------------------
-- 6. Index retry email dan scheduler
-- ---------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_notification_logs_retry'
      AND object_id = OBJECT_ID(N'dbo.notification_logs')
)
BEGIN
    CREATE INDEX IX_notification_logs_retry
    ON dbo.notification_logs(status, attempts, created_at)
    INCLUDE (locked_at, recipient, subject)
    WHERE channel = N'EMAIL';
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'UX_notification_logs_announcement_recipient'
      AND object_id = OBJECT_ID(N'dbo.notification_logs')
)
BEGIN
    CREATE UNIQUE INDEX UX_notification_logs_announcement_recipient
    ON dbo.notification_logs(announcement_id, recipient, channel)
    WHERE announcement_id IS NOT NULL;
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_announcements_scheduler'
      AND object_id = OBJECT_ID(N'dbo.announcements')
)
BEGIN
    CREATE INDEX IX_announcements_scheduler
    ON dbo.announcements(status, publish_at, processing_at);
END;
GO

-- ---------------------------------------------------------
-- 7. Validasi notification_logs
-- ---------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = N'CK_notification_logs_channel'
)
BEGIN
    ALTER TABLE dbo.notification_logs
    ADD CONSTRAINT CK_notification_logs_channel
    CHECK (channel IN (N'APLIKASI', N'EMAIL'));
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = N'CK_notification_logs_status'
)
BEGIN
    ALTER TABLE dbo.notification_logs
    ADD CONSTRAINT CK_notification_logs_status
    CHECK (status IN (N'PENDING', N'SENT', N'FAILED'));
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = N'CK_notification_logs_attempts'
)
BEGIN
    ALTER TABLE dbo.notification_logs
    ADD CONSTRAINT CK_notification_logs_attempts
    CHECK (attempts BETWEEN 0 AND 3);
END;
GO