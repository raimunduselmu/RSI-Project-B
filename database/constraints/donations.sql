-- FSD-2.32 | TSD Bagian 4 | BR-78, BR-79, BR-80, BR-105
-- Donors, donations, dan jurnal koreksi. Aman dijalankan ulang.

IF OBJECT_ID(N'dbo.donors', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.donors (
    donor_id INT IDENTITY(1,1) NOT NULL
      CONSTRAINT PK_donors PRIMARY KEY,

    donor_name NVARCHAR(150) NOT NULL,
    phone NVARCHAR(20) NULL,
    email NVARCHAR(150) NULL,

    consent_public BIT NOT NULL
      CONSTRAINT DF_donors_consent_public DEFAULT (0),

    created_at DATETIME2 NOT NULL
      CONSTRAINT DF_donors_created_at DEFAULT (SYSUTCDATETIME())
  );
END;
GO

IF OBJECT_ID(N'dbo.donations', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.donations (
    donation_id UNIQUEIDENTIFIER NOT NULL
      CONSTRAINT DF_donations_id DEFAULT (NEWID()),

    donation_type NVARCHAR(20) NOT NULL,
    donor_id INT NULL,
    amount DECIMAL(15,2) NULL,

    item_name NVARCHAR(150) NULL,
    item_category_id INT NULL,
    quantity INT NOT NULL
      CONSTRAINT DF_donations_quantity DEFAULT (1),

    asset_id UNIQUEIDENTIFIER NULL,

    received_date DATE NOT NULL,
    period_id INT NOT NULL,
    recorded_by UNIQUEIDENTIFIER NOT NULL,

    note NVARCHAR(1000) NULL,

    created_at DATETIME2 NOT NULL
      CONSTRAINT DF_donations_created_at DEFAULT (SYSUTCDATETIME()),

    CONSTRAINT PK_donations
      PRIMARY KEY (donation_id),

    CONSTRAINT FK_donations_donor
      FOREIGN KEY (donor_id)
      REFERENCES dbo.donors(donor_id)
      ON DELETE SET NULL,

    CONSTRAINT FK_donations_category
      FOREIGN KEY (item_category_id)
      REFERENCES dbo.asset_categories(category_id),

    CONSTRAINT FK_donations_asset
      FOREIGN KEY (asset_id)
      REFERENCES dbo.assets(asset_id),

    CONSTRAINT FK_donations_period
      FOREIGN KEY (period_id)
      REFERENCES dbo.periods(period_id),

    CONSTRAINT FK_donations_recorder
      FOREIGN KEY (recorded_by)
      REFERENCES dbo.users(user_id),

    CONSTRAINT CK_donations_type
      CHECK (
        donation_type IN (
          N'PERSEMBAHAN',
          N'UANG',
          N'BARANG'
        )
      ),

    CONSTRAINT CK_donations_amount
      CHECK (
        (
          donation_type IN (N'PERSEMBAHAN', N'UANG')
          AND amount > 0
          AND item_name IS NULL
          AND item_category_id IS NULL
        )
        OR
        (
          donation_type = N'BARANG'
          AND amount IS NULL
          AND LEN(LTRIM(RTRIM(ISNULL(item_name, N'')))) > 0
          AND item_category_id IS NOT NULL
        )
      ),

    CONSTRAINT CK_donations_quantity
      CHECK (quantity > 0)
  );
END;
GO

-- Satu donasi barang dapat membentuk lebih dari satu unit aset.
-- asset_id menyimpan unit pertama sesuai TSD, sedangkan seluruh unit
-- ditelusuri melalui assets.donation_id.
IF COL_LENGTH(N'dbo.assets', N'donation_id') IS NOT NULL
   AND NOT EXISTS (
     SELECT 1
     FROM sys.foreign_keys
     WHERE name = N'FK_assets_donation'
   )
BEGIN
  ALTER TABLE dbo.assets
  ADD CONSTRAINT FK_assets_donation
    FOREIGN KEY (donation_id)
    REFERENCES dbo.donations(donation_id);
END;
GO

IF OBJECT_ID(N'dbo.donation_corrections', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.donation_corrections (
    correction_id UNIQUEIDENTIFIER NOT NULL
      CONSTRAINT DF_donation_corrections_id DEFAULT (NEWID()),

    donation_id UNIQUEIDENTIFIER NOT NULL,
    reason NVARCHAR(255) NOT NULL,

    old_values NVARCHAR(MAX) NOT NULL,
    new_values NVARCHAR(MAX) NOT NULL,

    corrected_by UNIQUEIDENTIFIER NOT NULL,

    created_at DATETIME2 NOT NULL
      CONSTRAINT DF_donation_corrections_created_at DEFAULT (SYSUTCDATETIME()),

    CONSTRAINT PK_donation_corrections
      PRIMARY KEY (correction_id),

    CONSTRAINT FK_donation_corrections_donation
      FOREIGN KEY (donation_id)
      REFERENCES dbo.donations(donation_id),

    CONSTRAINT FK_donation_corrections_user
      FOREIGN KEY (corrected_by)
      REFERENCES dbo.users(user_id),

    CONSTRAINT CK_donation_corrections_json
      CHECK (
        ISJSON(old_values) = 1
        AND ISJSON(new_values) = 1
      )
  );
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'IX_donors_name'
)
BEGIN
  CREATE INDEX IX_donors_name
  ON dbo.donors(donor_name);
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'IX_donations_period_date'
)
BEGIN
  CREATE INDEX IX_donations_period_date
  ON dbo.donations(period_id, received_date DESC)
  INCLUDE (
    donation_type,
    donor_id,
    amount,
    item_name,
    quantity,
    asset_id
  );
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'IX_donations_donor'
)
BEGIN
  CREATE INDEX IX_donations_donor
  ON dbo.donations(donor_id, received_date DESC);
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'IX_donation_corrections_donation'
)
BEGIN
  CREATE INDEX IX_donation_corrections_donation
  ON dbo.donation_corrections(donation_id, created_at DESC);
END;
GO