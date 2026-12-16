-- fn_generate_asset_code
-- TSD 5.2 | BR-10
-- Format: KATEGORI-ddMMyy-NNN (akhiran selalu ada, 3 digit; lewat 999 otomatis jadi 4 digit).
-- Nomor = nomor terbesar yang sudah ada pada kategori+tanggal itu + 1 (bukan hitungan baris),
-- jadi tidak bentrok walau ada aset yang dihapus. Kode lama tanpa akhiran dianggap nomor 1,
-- kode lama "-02" dst tetap dikenali. Panggil di bawah sp_getapplock 'asset_code' agar aman dari balapan.
CREATE OR ALTER FUNCTION dbo.fn_generate_asset_code (@category_id INT, @date DATE)
RETURNS NVARCHAR(30)
AS
BEGIN
  DECLARE @prefix NVARCHAR(10) = (SELECT category_code FROM dbo.asset_categories WHERE category_id = @category_id);
  DECLARE @basis NVARCHAR(30) = @prefix + N'-' + FORMAT(@date, 'ddMMyy');
  DECLARE @max INT = (
    SELECT MAX(CASE WHEN asset_code = @basis THEN 1
                    ELSE TRY_CAST(SUBSTRING(asset_code, LEN(@basis) + 2, 10) AS INT) END)
    FROM dbo.assets
    WHERE asset_code = @basis OR asset_code LIKE @basis + N'-[0-9]%');
  DECLARE @next INT = ISNULL(@max, 0) + 1;
  RETURN @basis + N'-' + CASE WHEN @next < 1000 THEN RIGHT(N'000' + CAST(@next AS NVARCHAR(10)), 3)
                              ELSE CAST(@next AS NVARCHAR(10)) END;
END;
