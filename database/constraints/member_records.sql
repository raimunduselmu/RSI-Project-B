
-- ============================================================
-- FSD-2.24
-- BR-59: Append-only.
-- BR-60: Semua tanggal riwayat tidak boleh di masa depan.
-- TSD: Table 63 member_records, Table 64 sacraments.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Jenis member_records
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_member_records_record_type', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.member_records
    ADD CONSTRAINT CK_member_records_record_type
    CHECK (
        record_type IN (
            N'PELAYANAN',
            N'KATEKESE'
        )
    );
END;
GO

-- ------------------------------------------------------------
-- 2. Tanggal pelayanan/katekese
-- BR-60
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_member_records_record_date', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.member_records
    ADD CONSTRAINT CK_member_records_record_date
    CHECK (
        record_date <= CAST(SYSUTCDATETIME() AS DATE)
    );
END;
GO

-- ------------------------------------------------------------
-- 3. Tanggal sakramen
-- BR-60
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_sacraments_sacrament_date', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.sacraments
    ADD CONSTRAINT CK_sacraments_sacrament_date
    CHECK (
        sacrament_date <= CAST(SYSUTCDATETIME() AS DATE)
    );
END;
GO

-- ------------------------------------------------------------
-- 4. Relasi koreksi pelayanan/katekese
-- BR-59
-- ------------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = N'FK_member_records_corrects_record'
      AND parent_object_id = OBJECT_ID(N'dbo.member_records')
)
BEGIN
    ALTER TABLE dbo.member_records
    ADD CONSTRAINT FK_member_records_corrects_record
    FOREIGN KEY (corrects_record_id)
    REFERENCES dbo.member_records(record_id);
END;
GO

-- ------------------------------------------------------------
-- 5. Indeks riwayat per umat dan tanggal
-- ------------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_member_records_member_date'
      AND object_id = OBJECT_ID(N'dbo.member_records')
)
BEGIN
    CREATE INDEX IX_member_records_member_date
    ON dbo.member_records (
        member_id,
        record_date DESC,
        created_at DESC
    );
END;
GO

-- ------------------------------------------------------------
-- 6. Indeks filter periode dan jenis
-- ------------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_member_records_period_type'
      AND object_id = OBJECT_ID(N'dbo.member_records')
)
BEGIN
    CREATE INDEX IX_member_records_period_type
    ON dbo.member_records (
        period_id,
        record_type
    );
END;
GO

-- ------------------------------------------------------------
-- 7. Indeks sakramen per umat dan tanggal
-- ------------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_sacraments_member_date'
      AND object_id = OBJECT_ID(N'dbo.sacraments')
)
BEGIN
    CREATE INDEX IX_sacraments_member_date
    ON dbo.sacraments (
        member_id,
        sacrament_date DESC,
        created_at DESC
    );
END;
GO
