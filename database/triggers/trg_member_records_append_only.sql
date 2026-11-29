
-- ============================================================
-- FSD-2.24
-- BR-59: Riwayat pelayanan dan katekese tidak boleh UPDATE
-- maupun DELETE.
-- TSD: Append-only.
-- ============================================================

CREATE OR ALTER TRIGGER dbo.trg_member_records_append_only
ON dbo.member_records
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    THROW 50001,
        N'Tabel member_records bersifat append-only',
        1;
END;
GO
