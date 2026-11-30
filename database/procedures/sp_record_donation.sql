-- sp_record_donation
-- TSD 5.1 | FSD-2.42 | POST /donations
-- TODO: implementasi mengikuti "Logic / Pseudocode" di TSD 5.1.
-- Pola: lihat sp_approve_loan.sql (TRY/CATCH, UPDLOCK, @result OUTPUT).
CREATE OR ALTER PROCEDURE dbo.sp_record_donation
  @result NVARCHAR(30) OUTPUT
AS
BEGIN
  SET NOCOUNT ON;
  SET @result = N'NOT_IMPLEMENTED';
END;
-- sp_record_donation
-- FSD-2.32 | TSD 5.1 | BR-78, BR-79, BR-80, BR-105
-- Mencatat donasi, kas masuk atau aset barang dalam satu transaksi atomik.

CREATE OR ALTER PROCEDURE dbo.sp_record_donation
  @donation_type NVARCHAR(20),
  @donor_id INT = NULL,
  @amount DECIMAL(15,2) = NULL,
  @item_name NVARCHAR(150) = NULL,
  @item_category_id INT = NULL,
  @quantity INT = 1,
  @received_date DATE,
  @period_id INT,
  @recorded_by UNIQUEIDENTIFIER,
  @note NVARCHAR(1000) = NULL,

  @donor_name NVARCHAR(150) = NULL,
  @donor_phone NVARCHAR(20) = NULL,
  @donor_email NVARCHAR(150) = NULL,
  @consent_public BIT = NULL,

  @donation_id UNIQUEIDENTIFIER OUTPUT,
  @asset_id UNIQUEIDENTIFIER OUTPUT,
  @asset_code NVARCHAR(30) OUTPUT,
  @result NVARCHAR(30) OUTPUT
AS
BEGIN
  SET NOCOUNT ON;
  SET XACT_ABORT ON;

  SET @donation_id = NULL;
  SET @asset_id = NULL;
  SET @asset_code = NULL;
  SET @result = N'INVALID_INPUT';

  BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE
      @period_status NVARCHAR(20),
      @resolved_donor_name NVARCHAR(150),
      @actor_name NVARCHAR(150);

    -- Periode harus aktif.
    SELECT
      @period_status = status
    FROM dbo.periods WITH (UPDLOCK, ROWLOCK)
    WHERE period_id = @period_id;

    IF @period_status IS NULL
      THROW 50001, N'ERR-CFG-01', 1;

    IF @period_status <> N'AKTIF'
      THROW 50004, N'ERR-DATA-04', 1;

    -- Validasi jenis dan jumlah.
    IF @donation_type NOT IN (
      N'PERSEMBAHAN',
      N'UANG',
      N'BARANG'
    )
    OR @quantity < 1
    OR @quantity > 500
      THROW 50002, N'ERR-VAL-01', 1;

    IF @donation_type <> N'BARANG'
       AND (
         @quantity <> 1
         OR @item_name IS NOT NULL
         OR @item_category_id IS NOT NULL
       )
      THROW 50002, N'ERR-VAL-01', 1;

    IF @donation_type = N'BARANG'
       AND @amount IS NOT NULL
      THROW 50002, N'ERR-VAL-01', 1;

    IF @donation_type IN (N'PERSEMBAHAN', N'UANG')
       AND ISNULL(@amount, 0) <= 0
      THROW 50008, N'ERR-VAL-08', 1;

    -- Donasi barang wajib memiliki nama, kategori, dan donatur.
    IF @donation_type = N'BARANG'
       AND (
         NULLIF(LTRIM(RTRIM(@item_name)), N'') IS NULL
         OR @item_category_id IS NULL
         OR (
           @donor_id IS NULL
           AND NULLIF(LTRIM(RTRIM(@donor_name)), N'') IS NULL
         )
       )
      THROW 50002, N'ERR-VAL-01', 1;

    IF @donation_type = N'BARANG'
       AND NOT EXISTS (
         SELECT 1
         FROM dbo.asset_categories
         WHERE category_id = @item_category_id
       )
      THROW 50002, N'ERR-VAL-01', 1;

    -- Gunakan donatur yang sudah terdaftar jika donor_id dikirim.
    IF @donor_id IS NOT NULL
    BEGIN
      SELECT
        @resolved_donor_name = donor_name
      FROM dbo.donors WITH (UPDLOCK, ROWLOCK)
      WHERE donor_id = @donor_id;

      IF @resolved_donor_name IS NULL
        THROW 50002, N'ERR-VAL-01', 1;

      -- Consent hanya berubah jika dikirim secara eksplisit.
      IF @consent_public IS NOT NULL
      BEGIN
        UPDATE dbo.donors
        SET consent_public = @consent_public
        WHERE donor_id = @donor_id;
      END;
    END
    ELSE IF NULLIF(LTRIM(RTRIM(@donor_name)), N'') IS NOT NULL
    BEGIN
      -- AF-2: donatur baru dapat dibuat dari formulir donasi.
      INSERT INTO dbo.donors (
        donor_name,
        phone,
        email,
        consent_public
      )
      VALUES (
        LTRIM(RTRIM(@donor_name)),
        NULLIF(@donor_phone, N''),
        NULLIF(@donor_email, N''),
        ISNULL(@consent_public, 0)
      );

      SET @donor_id = CONVERT(INT, SCOPE_IDENTITY());
      SET @resolved_donor_name = LTRIM(RTRIM(@donor_name));
    END;

    IF @donation_type = N'BARANG'
       AND @resolved_donor_name IS NULL
      THROW 50002, N'ERR-VAL-01', 1;

    -- Identitas pencatat untuk riwayat aset.
    SELECT
      @actor_name = full_name
    FROM dbo.users
    WHERE user_id = @recorded_by;

    IF @actor_name IS NULL
      THROW 50002, N'ERR-AUTH-03', 1;

    -- Buat catatan donasi.
    DECLARE @new_donation TABLE (
      donation_id UNIQUEIDENTIFIER
    );

    INSERT INTO dbo.donations (
      donation_type,
      donor_id,
      amount,
      item_name,
      item_category_id,
      quantity,
      received_date,
      period_id,
      recorded_by,
      note
    )
    OUTPUT inserted.donation_id INTO @new_donation
    VALUES (
      @donation_type,
      @donor_id,
      CASE
        WHEN @donation_type = N'BARANG' THEN NULL
        ELSE @amount
      END,
      CASE
        WHEN @donation_type = N'BARANG' THEN @item_name
        ELSE NULL
      END,
      CASE
        WHEN @donation_type = N'BARANG' THEN @item_category_id
        ELSE NULL
      END,
      @quantity,
      @received_date,
      @period_id,
      @recorded_by,
      @note
    );

    SELECT
      @donation_id = donation_id
    FROM @new_donation;

    -- Donasi uang dan persembahan menjadi kas masuk.
    IF @donation_type IN (N'PERSEMBAHAN', N'UANG')
    BEGIN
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
        N'MASUK',
        @amount,
        CASE
          WHEN @donation_type = N'PERSEMBAHAN'
            THEN N'PERSEMBAHAN'
          ELSE N'DONASI'
        END,
        @received_date,
        @period_id,
        CONVERT(NVARCHAR(100), @donation_id),
        N'DISETUJUI',
        @note,
        @recorded_by
      );
    END
    ELSE
    BEGIN
      -- Mengunci pembentukan kode agar dua donasi serentak
      -- tidak menghasilkan kode aset yang sama.
      DECLARE @lock_result INT;

      EXEC @lock_result = sys.sp_getapplock
        @Resource = N'asset_code',
        @LockMode = N'Exclusive',
        @LockOwner = N'Transaction',
        @LockTimeout = 10000;

      IF @lock_result < 0
        THROW 50001, N'ERR-SYS-01', 1;

      DECLARE
        @i INT = 1,
        @new_asset_id UNIQUEIDENTIFIER,
        @new_asset_code NVARCHAR(30);

      DECLARE @created TABLE (
        asset_id UNIQUEIDENTIFIER,
        asset_code NVARCHAR(30)
      );

      WHILE @i <= @quantity
      BEGIN
        DELETE FROM @created;

        SET @new_asset_code =
          dbo.fn_generate_asset_code(
            @item_category_id,
            @received_date
          );

        INSERT INTO dbo.assets (
          asset_code,
          asset_name,
          category_id,
          location_text,
          asset_condition,
          status,
          is_lendable,
          source_type,
          donor_name,
          acquired_date,
          description,
          created_by,
          donation_id
        )
        OUTPUT
          inserted.asset_id,
          inserted.asset_code
        INTO @created
        VALUES (
          @new_asset_code,
          @item_name,
          @item_category_id,
          N'Belum ditentukan',
          N'BAIK',
          N'TERSEDIA',
          1,
          N'DONASI',
          @resolved_donor_name,
          @received_date,
          @note,
          @recorded_by,
          @donation_id
        );

        SELECT TOP 1
          @new_asset_id = asset_id,
          @new_asset_code = asset_code
        FROM @created;

        -- Riwayat registrasi otomatis untuk setiap unit aset.
        INSERT INTO dbo.asset_histories (
          asset_id,
          event_type,
          new_value,
          note,
          actor_user_id,
          actor_name
        )
        VALUES (
          @new_asset_id,
          N'REGISTRASI',
          (
            SELECT
              @new_asset_code AS kode,
              @item_name AS nama,
              N'DONASI' AS sumber,
              @resolved_donor_name AS donatur
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
          ),
          N'Didaftarkan otomatis dari donasi barang; lokasi dan kondisi perlu dilengkapi Sarpras.',
          @recorded_by,
          @actor_name
        );

        -- Simpan unit pertama pada donations.asset_id.
        IF @i = 1
        BEGIN
          SET @asset_id = @new_asset_id;
          SET @asset_code = @new_asset_code;
        END;

        SET @i += 1;
      END;

      -- Trigger append-only mengizinkan pengisian asset_id ini,
      -- tetapi melarang perubahan pada isi catatan donasi lainnya.
      UPDATE dbo.donations
      SET asset_id = @asset_id
      WHERE donation_id = @donation_id;
    END;

    SET @result = N'SUCCESS';

    COMMIT TRANSACTION;

    SELECT
      @donation_id AS donation_id,
      @asset_id AS asset_id,
      @asset_code AS asset_code,
      @result AS result;
  END TRY
  BEGIN CATCH
    IF XACT_STATE() <> 0
      ROLLBACK TRANSACTION;

    THROW;
  END CATCH;
END;
GO