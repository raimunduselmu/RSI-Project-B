# Panduan Menyambungkan Layar Frontend ke Backend

Untuk: Faiz (frontend). Contoh lengkap yang sudah jadi: `frontend/src/pages/incidents/IncidentList.tsx`.

## Konsep singkat

Banyak layar masih memakai data contoh (`const DUMMY = [...]`) dan menampilkan spanduk "Data contoh".
Backend-nya sebagian besar **sudah jadi**. Tugasnya: ganti data contoh dengan data dari backend.

```
Layar (pages/...)  --api.get / api.post-->  Backend /api/v1/...  -->  Database
```

File yang dipakai, **tidak perlu diubah**:
- `lib/api.ts` — `api.get`, `api.post`, `api.patch`, `api.del` (cookie login & error sudah diurus)
- `hooks/usePaged.ts` — ambil daftar berhalaman → `{ rows, meta, loading, error, reload }`
- `hooks/useFetch.ts` — ambil satu data / daftar biasa → `{ data, loading, error, reload }`

## Empat langkah per layar

1. **Samakan tipe data dengan respons backend.**
   Cara melihat respons: jalankan backend, login, lalu buka `http://localhost:5173/api/v1/<endpoint>` di browser
   (atau Postman / Swagger `http://localhost:3000/api/docs`). Nama field di `interface` harus sama persis
   (`asset_name`, bukan `asset`).
2. **Ganti `DUMMY` dengan hook.**
   ```tsx
   const { rows, error, reload } = usePaged<Tipe>('/endpoint?per_page=50');
   ...
   rows={rows}          // sebelumnya rows={DUMMY}
   ```
   Pilihan dropdown yang ditulis manual (mis. daftar aset) juga diambil dari backend.
3. **Sambungkan form ke backend.**
   Ubah input menjadi terkontrol (`value` + `onChange`), lalu di `onSubmit`:
   ```tsx
   try {
     await api.post('/endpoint', { field_a, field_b });
     reload();
   } catch (e) {
     setError(e as ApiError);   // tampilkan error.details[field] di bawah input: error={err('field_a')}
   }
   ```
   Nama field body lihat di `backend/src/modules/<modul>/<modul>.schema.ts`.
4. **Hapus baris layar itu dari `frontend/src/lib/backendStatus.ts`** — hanya setelah layar benar-benar memakai data asli.

## Daftar layar yang backend-nya sudah siap

Urutan = prioritas (yang paling atas paling penting untuk demo).

| No | Layar (path) | File | Endpoint backend |
|---|---|---|---|
| 1 | `/maintenance` | `pages/maintenance/MaintenanceList.tsx` | `GET/POST /maintenance-schedules`, catat pelaksanaan |
| 2 | `/usage/report` | `pages/usage/UsageReport.tsx` | `GET/POST /usage-reports` |
| 3 | `/stocktake` | `pages/stocktakes/StocktakeList.tsx` | `GET/POST /stocktakes` |
| 4 | `/dashboard/overview` | `pages/dashboard/Overview.tsx` | `GET /dashboard` |
| 5 | `/finance/dues` | `pages/kas/KasMine.tsx` | `GET /kas/dues/me`, `POST /kas/payments` (upload bukti) |
| 6 | `/finance/dues/verify` | `pages/kas/KasVerification.tsx` | `GET /kas/payments`, approve / reject |
| 7 | `/admin/settings` | `pages/admin/SettingsPage.tsx` | `GET/PATCH /settings` (gambar QRIS = upload) |
| 8 | `/admin/users` | `pages/admin/UserList.tsx` | `GET/POST /users` |
| 9 | `/finance/cash` | `pages/finance/CashPage.tsx` | `/finance/cash-transactions`, `/finance/budgets` |
| 10 | `/finance/reports` | `pages/finance/FinanceReport.tsx` | `GET /finance/reports` |
| 11 | `/finance/loan-payments` | `pages/finance/LoanPayments.tsx` | `POST /finance/cash-transactions` |
| 12 | `/notifications` | `pages/notifications/NotificationList.tsx` | `GET /notifications` |
| 13 | `/admin/periods` | `pages/organization/OrganizationPage.tsx` | `/periods`, `/officers` |
| 14 | `/members`, `/members/:id/records` | `pages/members/*.tsx` | `/members`, `/members/:id/records` (koordinasi dengan Andra) |

**Jangan dikerjakan dulu** (backend masih 501 "Belum diimplementasikan"): kegiatan & kepanitiaan, LPJ, liturgi,
pastoral, donasi, dokumen, workflow, audit log, transparansi, pengumuman, serah terima jabatan (`/handover`).

Catatan: `MaintenanceList.tsx` dan `Dashboard.tsx` juga punya teks "belum diimplementasikan" yang ditulis langsung di dalam file; hapus teks itu saat layarnya disambungkan.

## Aturan kerja

- Satu layar = satu branch = satu PR:
  ```
  git switch main && git pull
  git switch -c feat/sambung-<nama-layar>
  ```
- Sebelum push, wajib lolos:
  ```
  cd frontend && npm run build
  ```
  CI di GitHub menolak merge kalau merah.
- Commit hanya file yang diubah (`git add <file>`), **jangan `git add .`**.
- Uji minimal: 1 kasus berhasil + 1 kasus gagal (mis. field kosong / format salah) — pesan error harus muncul
  di bawah input yang salah.
- Akun uji: `fransiskus.sarpras` (Sarpras), `maria.bendahara` (Bendahara), `gregorius.pht` (PHT),
  `yohanes.liturgi`, password `Demo-12345`; admin minta ke Remon.
