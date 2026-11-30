-- sp_correct_donation
-- FSD-2.32 AF-1 | BR-79
-- Koreksi dicatat sebagai jurnal; data awal tidak dihapus/ditimpa.
-- Perubahan nominal menghasilkan transaksi kas penyesuaian.

CREATE OR ALTER PROCEDURE dbo.sp_correct_donation
  @donation_id UNIQUEIDENTIFIER,
  @corrected_data NVARCHAR(MAX),
  @reason NVARCHAR(255),
  @corrected_by UNIQUEIDENTIFIER,

  @correction_id UNIQUEIDENTIFIER OUTPUT,
  @result NVARCHAR(30) OUTPUT
AS
BEGIN
  SET NOCOUNT ON;
  SET XACT_ABORT ON;

  SET @correction_id = NULL;
  SET @result = N'INVALID_FIELD';

  BEGIN TRY
    BEGIN TRANSACTION;

    IF ISJSON(@corrected_data) <> 1
       OR NULLIF(LTRIM(RTRIM(@reason)), N'') IS NULL
      THROW 50002, N'ERR-VAL-01', 1;

    -- Field yang boleh dikoreksi pada implementasi ini:
    -- amount dan note.
    IF EXISTS (
      SELECT 1
      FROM OPENJSON(@corrected_data)
      WHERE [key] NOT IN (N'amount', N'note')
    )
      THROW 50002, N'ERR-VAL-01', 1;

    DECLARE
      @type NVARCHAR(20),
      @period_id INT,
      @period_status NVARCHAR(20),

      @old_amount DECIMAL(15,2),
      @new_amount DECIMAL(15,2),

      @old_item NVARCHAR(150),
      @new_item NVARCHAR(150),

      @old_date DATE,
      @new_date DATE,

      @old_note NVARCHAR(1000),
      @new_note NVARCHAR(1000),

      @delta DECIMAL(15,2),
      @correction_ref NVARCHAR(100);

    -- Ambil nilai efektif terakhir.
    SELECT
      @type = d.donation_type,
      @period_id = d.period_id,

      @old_amount = COALESCE(
        TRY_CONVERT(
          DECIMAL(15,2),
          JSON_VALUE(c.new_values, '$.amount')
        ),
        d.amount
      ),

      @old_item = COALESCE(
        JSON_VALUE(c.new_values, '$.item_name'),
        d.item_name
      ),

      @old_date = COALESCE(
        TRY_CONVERT(
          DATE,
          JSON_VALUE(c.new_values, '$.received_date')
        ),
        d.received_date
      ),

      @old_note = COALESCE(
        JSON_VALUE(c.new_values, '$.note'),
        d.note
      )

    FROM dbo.donations d WITH (UPDLOCK, ROWLOCK)

    OUTER APPLY (
      SELECT TOP 1
        new_values
      FROM dbo.donation_corrections
      WHERE donation_id = d.donation_id
      ORDER BY created_at DESC, correction_id DESC
    ) c

    WHERE d.donation_id = @donation_id;

    IF @type IS NULL
      THROW 50001, N'ERR-DATA-01', 1;

    -- Periode harus masih aktif.
    SELECT
      @period_status = status
    FROM dbo.periods WITH (UPDLOCK, ROWLOCK)
    WHERE period_id = @period_id;

    IF @period_status <> N'AKTIF'
      THROW 50004, N'ERR-DATA-04', 1;

    -- Hitung nilai efektif setelah koreksi.
    SET @new_amount =
      CASE
        WHEN EXISTS (
          SELECT 1
          FROM OPENJSON(@corrected_data)
          WHERE [key] = N'amount'
        )
        THEN TRY_CONVERT(
          DECIMAL(15,2),
          JSON_VALUE(@corrected_data, '$.amount')
        )
        ELSE @old_amount
      END;

    SET @new_item = @old_item;
    SET @new_date = @old_date;

    SET @new_note =
      CASE
        WHEN EXISTS (
          SELECT 1
          FROM OPENJSON(@corrected_data)
          WHERE [key] = N'note'
        )
        THEN JSON_VALUE(@corrected_data, '$.note')
        ELSE @old_note
      END;

    -- Nominal hanya dapat dikoreksi untuk donasi uang/persembahan.
    IF EXISTS (
      SELECT 1
      FROM OPENJSON(@corrected_data)
      WHERE [key] = N'amount'
    )
    AND (
      @type = N'BARANG'
      OR @new_amount IS NULL
      OR @new_amount <= 0
    )
      THROW 50008, N'ERR-VAL-08', 1;

    IF @new_date IS NULL
      THROW 50002, N'ERR-VAL-01', 1;

    DECLARE
      @old_json NVARCHAR(MAX),
      @new_json NVARCHAR(MAX);

    SET @old_json = (
      SELECT
        @old_amount AS amount,
        @old_item AS item_name,
        @old_date AS received_date,
        @old_note AS note
      FOR JSON PATH, INCLUDE_NULL_VALUES, WITHOUT_ARRAY_WRAPPER
    );

    SET @new_json = (
      SELECT
        @new_amount AS amount,
        @new_item AS item_name,
        @new_date AS received_date,
        @new_note AS note
      FOR JSON PATH, INCLUDE_NULL_VALUES, WITHOUT_ARRAY_WRAPPER
    );

    SET @correction_id = NEWID();

    -- Jurnal koreksi bersifat append-only.
    INSERT INTO dbo.donation_corrections (
      correction_id,
      donation_id,
      reason,
      old_values,
      new_values,
      corrected_by
    )
    VALUES (
      @correction_id,
      @donation_id,
      @reason,
      @old_json,
      @new_json,
      @corrected_by
    );

    -- Jika nominal berubah, catat selisihnya ke kas.
    -- Nominal lebih besar: kas masuk.
    -- Nominal lebih kecil: kas keluar.
    IF @type IN (N'PERSEMBAHAN', N'UANG')
       AND @new_amount <> @old_amount
    BEGIN
      SET @delta = @new_amount - @old_amount;

      SET @correction_ref =
        N'DONATION_CORRECTION:'
        + CONVERT(NVARCHAR(36), @correction_id);

      INSERT INTO dbo.cash_transactions (
        transaction_type,
        amount,
        category,
        transaction_date,
        period_id,
        source_ref,
        status,
        description,
        created_by
      )
      VALUES (
        CASE
          WHEN @delta > 0 THEN N'MASUK'
          ELSE N'KELUAR'
        END,
        ABS(@delta),
        N'KOREKSI DONASI',
        CONVERT(
          DATE,
          DATEADD(HOUR, 7, SYSUTCDATETIME())
        ),
        @period_id,
        @correction_ref,
        N'DISETUJUI',
        CONCAT(
          N'Koreksi donasi ',
          CONVERT(NVARCHAR(36), @donation_id),
          N': ',
          @reason
        ),
        @corrected_by
      );
    END;

    SET @result = N'SUCCESS';

    COMMIT TRANSACTION;

    SELECT
      @correction_id AS correction_id,
      @result AS result;
  END TRY
  BEGIN CATCH
    IF XACT_STATE() <> 0
      ROLLBACK TRANSACTION;

    THROW;
  END CATCH;
END;
GO