
-- ============================================================
-- FSD-2.24
-- BR-59: Riwayat sakramen tidak boleh UPDATE maupun DELETE.
-- TSD: Append-only.
-- ============================================================

CREATE OR ALTER TRIGGER dbo.trg_sacraments_append_only
ON dbo.sacraments
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    THROW 50002,
        N'Tabel sacraments bersifat append-only',
        1;
END;
GO
