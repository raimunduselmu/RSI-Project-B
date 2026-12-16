// Ketepatan pengembalian peminjaman. Dihitung saat query (bukan kolom tersimpan) karena toleransinya
// bisa diubah di Pengaturan (LOAN_LATE_TOLERANCE_MINUTES). Waktu end_at/returned_at disimpan UTC.
import { getSetting } from './settings.js';

export const LATE_TOLERANCE_KEY = 'LOAN_LATE_TOLERANCE_MINUTES';
export const LATE_TOLERANCE_DEFAULT = 120;

/** Toleransi keterlambatan (menit); jatuh ke bawaan 120 bila belum diatur. */
export async function getLateToleranceMinutes(): Promise<number> {
  const n = Number(await getSetting(LATE_TOLERANCE_KEY));
  return Number.isFinite(n) && n >= 0 ? n : LATE_TOLERANCE_DEFAULT;
}

/** Kondisi "terlambat": sudah kembali melewati batas+toleransi, atau masih DIAMBIL padahal batas+toleransi lewat. Param: @tol */
export const lateCondition = (a = 'lr') =>
  `((${a}.status = N'SELESAI' AND ${a}.returned_at > DATEADD(MINUTE, @tol, ${a}.end_at))
    OR (${a}.status = N'DIAMBIL' AND SYSUTCDATETIME() > DATEADD(MINUTE, @tol, ${a}.end_at)))`;

/** Kolom SELECT: return_timeliness (TEPAT_WAKTU | TERLAMBAT | TERLAMBAT_BELUM_KEMBALI | NULL) dan late_minutes. Param: @tol */
export const timelinessColumns = (a = 'lr') =>
  `CASE WHEN ${a}.status = N'SELESAI' AND ${a}.returned_at IS NOT NULL
          THEN CASE WHEN ${a}.returned_at > DATEADD(MINUTE, @tol, ${a}.end_at) THEN N'TERLAMBAT' ELSE N'TEPAT_WAKTU' END
        WHEN ${a}.status = N'DIAMBIL' AND SYSUTCDATETIME() > DATEADD(MINUTE, @tol, ${a}.end_at) THEN N'TERLAMBAT_BELUM_KEMBALI'
        ELSE NULL END AS return_timeliness,
   CASE WHEN ${lateCondition(a)} THEN DATEDIFF(MINUTE, ${a}.end_at, COALESCE(${a}.returned_at, SYSUTCDATETIME())) ELSE NULL END AS late_minutes`;
