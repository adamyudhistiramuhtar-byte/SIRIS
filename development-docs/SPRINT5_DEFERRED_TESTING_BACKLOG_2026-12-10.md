# Backlog Pengujian Sprint Berikutnya — Sprint 4 Finalization

- Tanggal: 2026-12-10
- Status: **DEFERRED** — seluruh item di bawah ini tidak dikerjakan pada Sprint 4.
- Tujuan: menyiapkan dependency, prerequisite, dan acceptance criteria agar sprint pengujian dapat langsung dieksekusi.

## Prerequisite Lintas Item

1. Environment PostgreSQL UJI tersedia (`DATABASE_URL`, database terpisah dari data operasional).
2. Variabel `SIRIS_UJI_AUTH_ENABLED=true`, `SIRIS_SESSION_COOKIE_SECURE` sesuai environment, `SIRIS_UJI_IMPORT_MAX_BYTES>0`, `SIRIS_UJI_PREVIEW_TTL_SECONDS>0`.
3. Migrasi `001`–`010` diterapkan pada database uji dengan ledger/checksum terverifikasi; `proposed/013` (dulu `011`) dan `proposed/012` menunggu keputusan PM.
4. Fixture UJI `EXPECTED`, `COMMITMENT`, `RECEIVING`, `STOCK`, `COUNT` tersedia dan berlabel UJI.
5. Akun UJI per role (PURCHASING, WAREHOUSE, PRODUCTION, MANAGEMENT) dengan assignment warehouse ganda untuk skenario cross-warehouse.
6. Branch PR Sprint 4 sudah direview dan tidak ada perubahan schema yang belum diputuskan.

## Daftar Pekerjaan

| ID | Area | Dependency | Acceptance Criteria |
|---|---|---|---|
| TST-01 | Unit test backend | Node/Vitest tersedia | Seluruh unit test lama lulus; perbaikan BE-01, BE-04, BE-05, BE-06, BE-07 memiliki test regresi. |
| TST-02 | Integration test import | PostgreSQL UJI + migrasi | Stage → validate → preview → cancel berjalan pada DB nyata; replay idempotency mengembalikan batch yang sama. |
| TST-03 | PostgreSQL runtime test | `SIRIS_RUN_PG_IMPORT_TESTS=1` | `tests/integration/import-preview.postgres.test.ts` lulus; tidak ada data ACTUAL. |
| TST-04 | E2E import workflow | Web + API + DB UJI | Alur unggah fixture, resume batch, preview, dan cancel berjalan tanpa fake success state. |
| TST-05 | Session & authentication | Akun UJI | Login/logout, sesi kedaluwarsa, cookie `HttpOnly`/`SameSite`, dan pembersihan sesi pada 401 terverifikasi. |
| TST-06 | Authorization & cross-warehouse | Akun multi-warehouse | Non-owner mendapat 404, role tidak sesuai mendapat 403, warehouse di luar assignment ditolak, audit `DENIED` tercatat. |
| TST-07 | CSRF verification | Browser/proxy uji | Mutasi tanpa token CSRF ditolak; login/logout memeriksa origin. |
| TST-08 | Idempotency replay & concurrency | DB UJI | Request paralel dengan key sama menghasilkan satu batch; key sama dengan payload berbeda menghasilkan `IDEMPOTENCY_CONFLICT`. |
| TST-09 | Cutoff transaction | `cutoff_contexts` UJI | `STOCK`/`COUNT` tanpa cutoff ditolak `CUTOFF_UNVERIFIED`; cutoff berubah status selama transaksi ditolak; `FOR SHARE` terverifikasi. |
| TST-10 | Audit integrity | DB UJI | Event `import.stage/validate/commit/cancel` konsisten, legacy `IMPORT_*` terbaca, tidak ada `ACTUAL`, `batch_id` tidak bocor pada `DENIED`. |
| TST-11 | Frontend component | Vitest + Vue Test Utils | Warehouse switcher, resume batch, preview STOCK, error state, dan empty state lulus. |
| TST-12 | Accessibility validation | Browser + axe atau manual | Tidak ada duplicate `h1`, focus terlihat, `aria-current` benar, tabel memiliki caption, status tidak hanya warna. |
| TST-13 | Regression test | Suite penuh | Tidak ada regresi pada 471 test historis (baseline Sprint 4). |
| TST-14 | Security testing | Environment terisolasi | Rate limit login, session fixation, CSRF, cross-warehouse, dan information leakage terverifikasi. |
| TST-15 | UAT | Stakeholder + data UJI | Skenario UC-01/02/03/09/10/16 sesuai kontrak; UC-04/05/06/11/13 tetap dinyatakan `SOURCE_BLOCKED`. |
| TST-16 | Deployment readiness | Staging | Build, migrasi, health check, dan rollback plan terverifikasi tanpa menyentuh data ACTUAL. |

## Batasan

- Jangan menjalankan pengujian ini pada Sprint 4.
- Jangan mengklaim `PASS` untuk item yang belum dieksekusi; gunakan `PENDING VERIFICATION`.
- Jangan menggunakan data operasional mitra atau mencampur data ACTUAL dengan UJI.
- Jangan mengaktifkan domain writer atau mode ACTUAL selama sprint pengujian tanpa keputusan PM.
