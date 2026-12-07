# Sistem Informasi Manajemen Terpadu Gereja Kampus KMK UNS

Aplikasi web untuk mengelola sarana prasarana, peminjaman, keumatan dan organisasi, liturgi dan kegiatan, keuangan, serta pastoral di Gereja Kampus KMK UNS. Dibangun sesuai **FSD v1.2** dan **TSD v1.1** (mata kuliah Rekayasa Sistem Informasi).

Situs publik: <https://icms-kmk.vercel.app>

## Fitur utama

| Modul | Isi |
|---|---|
| Sarana Prasarana | Daftar aset (tampilan per kelompok dan per unit), kategori aset, peminjaman ruangan/aset (per jumlah), lapor pemakaian, pemeliharaan, kehilangan dan kerusakan, pemeriksaan fisik, laporan inventaris (ekspor PDF/Excel) |
| Keumatan & Organisasi | Data umat, periode dan jabatan pengurus, kepanitiaan proker |
| Liturgi & Kegiatan | Jadwal ibadah, kegiatan dengan pendaftaran publik, LPJ |
| Keuangan | Persembahan dan donasi, kas dan anggaran (bukti transaksi wajib, pos anggaran), pembayaran peminjaman, laporan keuangan (ekspor Excel), iuran kas dan verifikasi |
| Pastoral | Intensi misa, pendampingan |
| Administrasi | Pengumuman, dokumen dan arsip, workflow persetujuan, pengguna, audit log, pengaturan |
| Publik (tanpa login) | Kalender, form peminjaman, transparansi donatur, cek status pengajuan, jadwal ibadah, daftar kegiatan |

Fitur yang disembunyikan karena ditunda (kodenya masih ada): cetak label aset, serah terima jabatan, petugas liturgi, dokumen aset, kanal email pengumuman, consent dan direktori umat.

## Peran dan akses

Peran: **Admin**, **Sarpras**, **PHT**, **Liturgi**, **Bendahara**, **Pastor**. Admin lolos semua pengecekan peran.

| Peran | Fokus akses |
|---|---|
| Admin | Semua modul, kelola pengguna |
| Sarpras | Aset, peminjaman, pemeliharaan, insiden, pemeriksaan fisik, pengumuman |
| PHT | Persetujuan (peminjaman, pengeluaran, workflow), data umat, laporan keuangan, audit log |
| Liturgi | Jadwal ibadah, kegiatan, intensi misa, pengumuman |
| Bendahara | Kas, donasi, laporan keuangan, verifikasi iuran, pengaturan tarif dan QRIS |
| Pastor | Data umat, intensi misa, pendampingan, aset dan laporan inventaris (hanya lihat) |

Audit Log hanya dapat dibuka Admin dan PHT.

## Stack

| Bagian | Teknologi |
|---|---|
| Frontend | React 18 + Vite 5 + Tailwind 3 + React Router 6 (TypeScript) |
| Backend | Node.js 24 + TypeScript + Express |
| ORM | Drizzle ORM (dialek MSSQL, versi `rc`, dikunci lewat `package-lock.json`) |
| Database | SQL Server 2022 (lokal via Docker) / SQL Server cloud (produksi) |
| Penyimpanan file | Disk lokal (development) / Vercel Blob (produksi) |
| Email | Nodemailer (SMTP) |
| Penjadwal | node-cron (lokal) / Vercel Cron harian + penerbitan saat dibuka (produksi) |
| Deployment | Vercel (frontend dan backend sebagai dua project terpisah) |

## Struktur folder

```
PROJECT/
├── backend/      API Express (modul per fungsi FSD), tes Vitest, migrasi Drizzle
├── frontend/     React SPA (halaman per SCR FSD)
├── database/     Stored procedure, function, view, trigger, constraint (.sql)
├── deploy/       Dokumentasi/berkas deployment opsi VM (Docker, nginx, backup)
├── docs/         Dokumentasi, OpenAPI, panduan
└── docker-compose.yml
```

## Prasyarat

- Node.js 24 LTS dan npm 10+
- Docker Desktop (untuk SQL Server lokal) **atau** SQL Server 2022 terpasang
- Git

## Menjalankan untuk development

```bash
# 1. clone dan salin env
git clone <url-repo> && cd PROJECT
cp .env.example .env                 # isi password, JWT_SECRET, SMTP

# 2. nyalakan SQL Server saja
docker compose up -d db

# 3. backend
cd backend
npm install
npm run db:create                    # membuat database kmk_uns bila belum ada
npm run db:migrate                   # tabel dari skema Drizzle
npm run db:objects                   # SP, function, view, trigger dari /database
npm run db:seed                      # role, admin, workflow, pengaturan, data demo
npm run dev                          # http://localhost:4000/api/v1/health

# 4. frontend (terminal lain)
cd frontend
npm install
npm run dev                          # http://localhost:5173
```

Login awal: username `admin`, password dari `SEED_ADMIN_PASSWORD` di `.env` (akun wajib ganti password saat login pertama). Data demo (akun per peran, umat, aset, kegiatan) ikut dibuat oleh `db:seed`.

Jika port 1433 di komputer sudah terpakai, buat `docker-compose.override.yml` lokal (jangan di-commit) untuk mengganti port database.

## Perintah backend

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development dengan reload |
| `npm run build` / `npm start` | Build dan jalankan produksi |
| `npm run typecheck` | Pengecekan tipe TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Tes Vitest |
| `npm run db:setup` | create + migrate + objects + seed |
| `npm run db:migrate:sql -- --from=<folder> [--dry-run]` | Terapkan migrasi SQL (dipakai untuk database cloud) |
| `npm run db:objects` | Terapkan ulang SP, function, view, trigger |
| `npm run db:seed` | Isi ulang data awal dan demo |

## Variabel lingkungan penting (produksi)

| Variabel | Fungsi |
|---|---|
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_ENCRYPT` | Koneksi database |
| `JWT_SECRET` | Kunci token login |
| `APP_URL` | Alamat situs frontend, dipakai pada tautan di email |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Pengiriman email (Gmail memakai App Password) |
| `STORAGE_DRIVER=blob`, `BLOB_READ_WRITE_TOKEN` | Penyimpanan file di Vercel Blob |
| `CRON_SECRET` | Pengaman endpoint cron |

Setelah mengubah variabel di Vercel, lakukan Redeploy agar berlaku.

## Deployment (Vercel)

Frontend (`frontend/`) dan backend (`backend/`) di-deploy sebagai dua project Vercel. Alur cabang: `feat/*` atau `fix/*` → `dev` → `main`. Pull request **wajib ke `dev`**, bukan langsung ke `main`. Perubahan skema database tidak otomatis: jalankan `db:migrate:sql` dan `db:objects` ke database cloud bila ada migrasi atau SP baru. Detail alternatif deployment ada di `deploy/vercel/README.md`.

## Dokumentasi

- `docs/api/openapi.yaml` — spesifikasi API
- `docs/PANDUAN-SAMBUNG-LAYAR.md` — peta halaman frontend ke endpoint backend
- `docs/BACKLOG.md` — fitur yang belum dikerjakan

## Aturan kerja tim

Baca **CONTRIBUTING.md** sebelum membuat branch pertama.

Anggota tim: Raimundus (project leader, backend, deploy), Gerald Nafis Lathufa, Andra Rahmadika Putra, dan Faiz Hikmal Athallah.

| Peran | Folder utama |
|---|---|
| Back end | `backend/src/modules`, `backend/src/middleware`, `backend/src/lib`, `backend/src/jobs` |
| Full stack | `database/`, `backend/src/db`, `deploy/`, `docker-compose.yml`, `frontend/src/lib`, `frontend/src/context` |
| Front end | `frontend/src/pages`, `frontend/src/layouts`, `frontend/src/routes`, `frontend/src/hooks` |
| UI/UX | `frontend/src/components`, `frontend/tailwind.config.js`, `docs/screenshots`, manual pengguna |
