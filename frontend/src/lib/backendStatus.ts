// Halaman yang endpoint backend-nya MASIH 501 (ERR-SYS-02 "Belum diimplementasikan").
// Selama terdaftar di sini, halaman menampilkan DATA CONTOH dan layout memberi spanduk peringatan.
// Setelah endpoint selesai di backend: sambungkan halamannya (useFetch/usePaged) lalu HAPUS barisnya dari daftar ini.
//
// Per 3 Des 2026 tidak ada lagi modul yang 501 (daftar dibiarkan kosong untuk modul baru).
// Modul lain sudah memakai data asli.

export const PENDING_BACKEND: { path: string; endpoint: string; publicOnly?: boolean }[] = [
];

const match = (pattern: string, path: string) => {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  return a.length === b.length && a.every((seg, i) => seg.startsWith(':') || seg === b[i]);
};

export const pendingFor = (pathname: string) => PENDING_BACKEND.find((p) => match(p.path, pathname));
