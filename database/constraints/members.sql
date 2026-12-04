
-- ============================================================
-- FSD-2.23: Database constraints untuk members
-- BR-56: Kategori umat.
-- BR-58: Tidak ada penghapusan permanen melalui aplikasi.
-- BR-114: Direktori membutuhkan consent.
-- TSD: Table 62.
--
-- Dikerjakan melalui db:objects.
-- Tidak menjalankan db:generate.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Kategori umat
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_members_category', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.members
    ADD CONSTRAINT CK_members_category
    CHECK (
        member_category IN (
            N'MAHASISWA',
            N'DOSEN',
            N'STAF',
            N'ALUMNI'
        )
    );
END;
GO

-- ------------------------------------------------------------
-- 2. Status umat
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_members_status', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.members
    ADD CONSTRAINT CK_members_status
    CHECK (
        status IN (
            N'AKTIF',
            N'NONAKTIF',
            N'ALUMNI'
        )
    );
END;
GO

-- ------------------------------------------------------------
-- 3. Keunikan NIM/NIP
-- TSD Table 62: UNIQUE nullable.
-- ------------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'UX_members_nim_nip'
      AND object_id = OBJECT_ID(N'dbo.members')
)
BEGIN
    CREATE UNIQUE INDEX UX_members_nim_nip
    ON dbo.members(nim_nip)
    WHERE nim_nip IS NOT NULL;
END;
GO

-- ------------------------------------------------------------
-- 4. Keunikan email
-- FSD-2.23 Main Flow Step 3.
-- Email kosong diperbolehkan.
-- Database collation harus case-insensitive untuk menjamin
-- perbandingan email tidak membedakan huruf besar/kecil.
-- ------------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'UX_members_email'
      AND object_id = OBJECT_ID(N'dbo.members')
)
BEGIN
    CREATE UNIQUE INDEX UX_members_email
    ON dbo.members(email)
    WHERE email IS NOT NULL;
END;
GO

-- ------------------------------------------------------------
-- 5. Consent dan publikasi direktori.
-- BR-114.
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.CK_members_directory_consent', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.members
    ADD CONSTRAINT CK_members_directory_consent
    CHECK (
        show_in_directory = 0
        OR consent_given = 1
    );
END;
GO

-- ------------------------------------------------------------
-- 6. Indeks pencarian dan filter.
-- ------------------------------------------------------------

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_members_category_status'
      AND object_id = OBJECT_ID(N'dbo.members')
)
BEGIN
    CREATE INDEX IX_members_category_status
    ON dbo.members (
        is_deleted,
        member_category,
        status
    )
    INCLUDE (
        full_name,
        nim_nip,
        entry_year
    );
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_members_entry_year'
      AND object_id = OBJECT_ID(N'dbo.members')
)
BEGIN
    CREATE INDEX IX_members_entry_year
    ON dbo.members (
        is_deleted,
        entry_year
    );
END;
GO
