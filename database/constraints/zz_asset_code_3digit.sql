-- Seragamkan kode aset format lama ke format 3 digit (KATEGORI-ddMMyy-NNN).
-- Format lama: unit pertama tanpa nomor (PERA-081226), unit berikutnya 2 digit (PERA-081226-02).
-- Aman dijalankan ulang: hanya baris berformat lama yang diubah. Relasi antartabel memakai asset_id,
-- jadi tidak ada FK yang terpengaruh. Riwayat lama (asset_histories, audit_logs) tetap menyimpan kode lama.

-- 2 digit (-02) -> 3 digit (-002)
UPDATE a
SET asset_code = LEFT(a.asset_code, LEN(a.asset_code) - 2) + N'0' + RIGHT(a.asset_code, 2),
    updated_at = SYSUTCDATETIME()
FROM dbo.assets a
WHERE a.asset_code LIKE N'%-[0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9]'
  AND NOT EXISTS (SELECT 1 FROM dbo.assets x
                  WHERE x.asset_code = LEFT(a.asset_code, LEN(a.asset_code) - 2) + N'0' + RIGHT(a.asset_code, 2));
GO

-- tanpa nomor -> -001
UPDATE a
SET asset_code = a.asset_code + N'-001',
    updated_at = SYSUTCDATETIME()
FROM dbo.assets a
WHERE a.asset_code LIKE N'%-[0-9][0-9][0-9][0-9][0-9][0-9]'
  AND NOT EXISTS (SELECT 1 FROM dbo.assets x WHERE x.asset_code = a.asset_code + N'-001');
GO
