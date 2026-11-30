-- v_donor_transparency
-- TSD 5.3 | FSD-2.18
-- BR-42, BR-43, BR-80

-- Menyajikan aset DONASI/HIBAH aktif untuk halaman publik.
-- Identitas donatur hanya ditampilkan jika consent_public = 1.
-- Selain itu, nama wajib ditampilkan sebagai Anonim.

-- location_text ditambahkan untuk memenuhi AF-2.
-- Pastikan lokasi yang diinput pengelola merupakan lokasi umum,
-- bukan alamat atau informasi lokasi yang bersifat terbatas.

CREATE OR ALTER VIEW dbo.v_donor_transparency
AS
SELECT
    a.asset_id,
    a.asset_code,

    CASE
        WHEN ISNULL(dr.consent_public, 0) = 1
            THEN COALESCE(
                dr.donor_name,
                a.donor_name,
                N'Anonim'
            )
        ELSE N'Anonim'
    END AS donor_display,

    a.source_type,
    a.asset_name,
    ac.category_name,

    a.location_text,
    a.asset_condition,
    a.status,
    a.acquired_date,

    dbo.fn_asset_loan_count(a.asset_id) AS loan_count

FROM dbo.assets a

INNER JOIN dbo.asset_categories ac
    ON ac.category_id = a.category_id

LEFT JOIN dbo.donations d
    ON d.donation_id = a.donation_id

LEFT JOIN dbo.donors dr
    ON dr.donor_id = d.donor_id

WHERE a.source_type IN (
    N'DONASI',
    N'HIBAH'
)
AND a.is_deleted = 0;