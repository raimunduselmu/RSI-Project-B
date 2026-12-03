// Halaman yang endpoint backend-nya MASIH 501 (ERR-SYS-02 "Belum diimplementasikan").
// Selama terdaftar di sini, halaman menampilkan DATA CONTOH dan layout memberi spanduk peringatan.
// Setelah endpoint selesai di backend: sambungkan halamannya (useFetch/usePaged) lalu HAPUS barisnya dari daftar ini.
//
// Yang MASIH 501 di backend (per 3 Des 2026): Events (FSD-2.29–2.31), Pastoral (FSD-2.36–2.37), Workflows (FSD-2.39),
// Serah terima jabatan (FSD-2.26), Ekspor laporan (FSD-2.41), POST /public/status/cancel (FSD-2.46).
// Modul lain sudah memakai data asli.

export const PENDING_BACKEND: { path: string; endpoint: string; publicOnly?: boolean }[] = [
  { path: '/reports', endpoint: 'GET /dashboard/export' },
  { path: '/committees', endpoint: 'GET/POST /events' },
  { path: '/handover', endpoint: 'GET/POST /handovers' },
  { path: '/events', endpoint: 'GET/POST /events (publik: GET /public/events)' },
  { path: '/events/:id/participants', endpoint: 'GET/POST /events/:id/registrations' },
  { path: '/events/:id/lpj', endpoint: 'GET /events/:id/report' },
  { path: '/admin/workflows', endpoint: 'GET /workflows' },
  { path: '/pastoral/intentions', endpoint: 'GET/POST /mass-intentions' },
  { path: '/pastoral/care', endpoint: 'GET/POST /pastoral-cares' },
];

const match = (pattern: string, path: string) => {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  return a.length === b.length && a.every((seg, i) => seg.startsWith(':') || seg === b[i]);
};

export const pendingFor = (pathname: string) => PENDING_BACKEND.find((p) => match(p.path, pathname));
