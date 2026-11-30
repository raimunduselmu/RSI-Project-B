-- FSD-2.32 BR-79
-- Catatan donasi dan jurnal koreksi tidak boleh dihapus/ditimpa.
-- Satu-satunya UPDATE pada donations yang diperbolehkan adalah
-- pengisian asset_id saat SP mencatat donasi barang.

CREATE OR ALTER TRIGGER dbo.trg_donations_append_only
ON dbo.donations
AFTER UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  -- Larang penghapusan catatan donasi.
  IF EXISTS (
    SELECT 1
    FROM deleted d
    LEFT JOIN inserted i
      ON i.donation_id = d.donation_id
    WHERE i.donation_id IS NULL
  )
    THROW 50079, N'ERR-VAL-01', 1;

  -- Larang perubahan data awal.
  -- Perubahan asset_id diperbolehkan untuk menghubungkan aset pertama.
  IF EXISTS (
    SELECT 1
    FROM inserted i
    JOIN deleted d
      ON d.donation_id = i.donation_id
    WHERE
      ISNULL(i.donation_type, N'') <> ISNULL(d.donation_type, N'')
      OR ISNULL(i.donor_id, -1) <> ISNULL(d.donor_id, -1)
      OR ISNULL(i.amount, -1) <> ISNULL(d.amount, -1)
      OR ISNULL(i.item_name, N'') <> ISNULL(d.item_name, N'')
      OR ISNULL(i.item_category_id, -1) <> ISNULL(d.item_category_id, -1)
      OR i.quantity <> d.quantity
      OR i.received_date <> d.received_date
      OR i.period_id <> d.period_id
      OR i.recorded_by <> d.recorded_by
      OR ISNULL(i.note, N'') <> ISNULL(d.note, N'')
  )
    THROW 50079, N'ERR-VAL-01', 1;
END;
GO

-- Jurnal koreksi juga bersifat append-only.
CREATE OR ALTER TRIGGER dbo.trg_donation_corrections_append_only
ON dbo.donation_corrections
AFTER UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1 FROM deleted)
    THROW 50079, N'ERR-VAL-01', 1;
END;
GO

-- Donasi pada periode arsip tidak dapat ditambahkan.
CREATE OR ALTER TRIGGER dbo.trg_donations_period_guard
ON dbo.donations
AFTER INSERT
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (
    SELECT 1
    FROM inserted i
    JOIN dbo.periods p
      ON p.period_id = i.period_id
    WHERE p.status = N'ARSIP'
  )
    THROW 50004, N'ERR-DATA-04', 1;
END;
GO

-- Koreksi pada donasi periode arsip juga ditolak.
CREATE OR ALTER TRIGGER dbo.trg_donation_corrections_period_guard
ON dbo.donation_corrections
AFTER INSERT
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (
    SELECT 1
    FROM inserted i
    JOIN dbo.donations d
      ON d.donation_id = i.donation_id
    JOIN dbo.periods p
      ON p.period_id = d.period_id
    WHERE p.status = N'ARSIP'
  )
    THROW 50004, N'ERR-DATA-04', 1;
END;
GO