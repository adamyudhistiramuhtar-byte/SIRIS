# Backend Completion Report — Sprint 4

Tanggal: 12 Desember 2026
Baseline kode: `017a8b1` (kode API terakhir berubah pada `e6efb80`)
Stack: Node.js + Express 4.21, PostgreSQL (`pg` 8.13), Zod 3.24
Suite penuh: **487 lulus, 0 gagal, 1 skip**; opt-in PostgreSQL: **1/1 lulus**

## 1. Endpoint yang terimplementasi

| Endpoint | Modul | Otorisasi | Bukti uji |
| --- | --- | --- | --- |
| `GET /health` | health | publik (liveness) | controller |
| `POST /api/v1/auth/login` | auth | publik + origin | `auth.routes` |
| `GET /api/v1/auth/session` | auth | sesi | `auth.routes` |
| `POST /api/v1/auth/logout` | auth | sesi + CSRF | `auth.routes` |
| `POST /api/v1/imports` | imports | peran + gudang + `Idempotency-Key` | `import-staging.repository`, route test |
| `GET /api/v1/imports` | imports | peran + gudang | route test |
| `POST /api/v1/imports/:batchId/validation` | imports/import-validation | peran + gudang + recheck transaksional | `import-validation.test` |
| `GET /api/v1/imports/:batchId/preview` | imports | peran + gudang | route test; PG opt-in |
| `POST /api/v1/imports/:batchId/cancellation` | imports | peran + gudang + `reason` | route test |
| `GET /api/v1/inbound/metrics` | metrics | peran + gudang | `metrics-routes.test` |
| `GET /api/v1/inventory/metrics` | metrics | peran + gudang | `metrics-routes.test` |
| `GET /api/v1/inventory/reconciliation` | reconciliation | peran + gudang | `reconciliation-routes.test` |
| `GET /api/v1/audit/events` | audit | peran + filter aman | `audit-repository.test` |

## 2. Aturan bisnis dan keamanan

- **Idempotency staging (SRS-52):** reservasi `idempotency_records` hanya saat membuat baris baru;
  replay fingerprint sama → batch lama; fingerprint beda → `409 IDEMPOTENCY_CONFLICT`; rollback
  transaksi menghapus reservasi. Perbaikan `e6efb80` menutup kasus replay yang salah mereservasi.
- **Otorisasi transaksional:** recheck `users.is_active`, `user_warehouses`, `warehouses.is_active`
  dengan `FOR SHARE` di dalam transaksi staging/validasi/pembatalan.
- **Sesi/CSRF/origin:** cookie sesi, token CSRF, validasi origin; login sukses mencabut sesi lama.
- **Redaksi log:** error handler hanya mencatat correlation ID UUID + kode; diagnostik koneksi
  dipetakan ke allowlist.
- **Cutoff/commit domain:** `cutoff-lock.ts` dan `domain-commit.ts` tersedia dengan writer
  **fail-closed `SOURCE_REQUIRED`**; tidak ada route commit domain yang diaktifkan.
- Mode ACTUAL tetap nonaktif; seluruh data metrik/rekonsiliasi berlabel UJI.

## 3. Kontrak yang belum terimplementasi (bukan pekerjaan yang diabaikan)

| Endpoint | Status kontrak | Alasan tidak diimplementasikan |
| --- | --- | --- |
| `GET /inbound/history` (API-09) | belum disetujui/PROPOSED | UC-07 masih fixture; butuh kontrak final |
| `POST /inventory/reconciliations` (API-13) | PROPOSED | Butuh D-05/D-06 + schema run/line |
| `GET /inventory/reconciliations/{run_id}` (API-14) | PROPOSED | Bergantung API-13 |
| `GET /inventory/reconciliations` (API-15) | PROPOSED | Bergantung API-13/14 |
| Filter periode metrik | tidak ada di kontrak nyata | `metrics.routes` hanya menerima `warehouse_id` |
| Filter periode/aktor audit | aktor bahkan belum ada di kontrak | Risiko keamanan bila ditambah tanpa keputusan |

Tidak ada endpoint atau perilaku bisnis fiktif yang ditambahkan untuk "menutup" alur ini.

## 4. Drift dokumentasi kontrak

- DOC-09 `API-20` menulis `GET /audit` dengan `mode`, `cursor`, `sort`; implementasi nyata adalah
  `GET /audit/events` dengan `warehouse_id,batch_id,action,outcome,correlation_id,limit,offset`.
- `GET /inventory/reconciliation` ada tetapi belum didokumentasikan di DOC-09.
- Perbaikan memerlukan keputusan API owner (kontrak), bukan perubahan kode sepihak.

## 5. Verifikasi

- Unit/route/integration: lulus dalam suite penuh.
- PostgreSQL opt-in (`SIRIS_RUN_PG_IMPORT_TESTS=true`): staging + persisted preview UC-01 lulus
  dengan role runtime non-superuser `siris_app`.
- Migrasi/role SRS-44: 13/13 lulus.
- Typecheck API/Web, ESLint, build: lulus.

## 6. Sisa pekerjaan backend

| Klasifikasi | Item |
| --- | --- |
| `BLOCKED_EXTERNAL_DEPENDENCY` | API-09, API-13/14/15, DOMAIN-COMMIT, katalog reason code #22, rekonsiliasi migrasi PR #71 |
| `NON_BLOCKING_BACKLOG` | Filter periode metrik/audit, aktor audit, penyatuan kontrak audit dengan DOC-09 |
