# Integration Test Report — Sprint 4

Tanggal: 12 Desember 2026
Baseline kode: `017a8b1`
Environment: macOS (darwin), Node **v24.21.0**, npm **11.19.0**, PostgreSQL **18.6** (`siris_uji`),
role runtime **`siris_app`** (non-superuser), role migrasi owner.

## 1. Ringkasan sebelum vs sesudah

| Tahap | Hasil root suite |
| --- | --- |
| Sebelum pengambilalihan (Phase 1) | **485 lulus, 2 gagal, 1 skip** (488) |
| Sesudah provisioning role + `.env` runtime non-superuser | **487 lulus, 0 gagal, 1 skip** (488) |
| Opt-in PostgreSQL (`SIRIS_RUN_PG_IMPORT_TESTS=true`) | **1 lulus** (staging + persisted preview UC-01) |
| SRS-44 terfokus | **13/13 lulus** |

Skip yang tersisa: `tests/integration/import-preview.postgres.test.ts` hanya berjalan bila
`SIRIS_RUN_PG_IMPORT_TESTS=true`; saat diaktifkan, test **lulus**. Skip ini bukan kegagalan yang
disembunyikan.

## 2. Investigasi dua kegagalan (root cause)

Kegagalan direproduksi secara independen:

```
FAIL tests/integration/database/migrations.test.ts > SRS-44 role runtime database bukan superuser
  > tidak memiliki atribut superuser, createdb, atau createrole
AssertionError: expected { rolsuper: true, rolcreatedb: true, rolcreaterole: true }
  to deeply equal { rolsuper: false, rolcreatedb: false, rolcreaterole: false }

FAIL ... > tidak dapat membuat objek pada schema public
AssertionError: expected true to be false
```

Evidence: `SELECT rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user`
mengembalikan `true/true/true`; `has_schema_privilege(current_user,'public','CREATE')` = `true`.

- **Root cause:** `DATABASE_URL` menunjuk role superuser (`adamyudhistira`), sehingga aplikasi
  runtime berjalan sebagai superuser. Role `siris_app`/`siris_migrator` belum ada.
- **Klasifikasi:** `DATABASE_PRIVILEGE` + `ENVIRONMENT_CONFIGURATION`. **Bukan** `APPLICATION_DEFECT`
  dan bukan `TEST_DEFECT`; assertion test benar dan menangkap pelanggaran least-privilege.
- **Perbaikan:** bug `format()` pada alat provisi (cast `::text`) diperbaiki; role diprovision;
  `DATABASE_URL` diarahkan ke `siris_app`. Tidak ada test yang di-skip atau diubah agar hijau.
- **Regression coverage:** dua assertion SRS-44 tetap ada dan kini lulus.

## 3. Perintah dan hasil

| Pemeriksaan | Perintah | Hasil |
| --- | --- | --- |
| Web unit | `npm test` (project web) | 20 berkas / 228 lulus |
| Root suite | `npm test` | 47 berkas lulus, 1 skip; 487 lulus, 1 skip |
| SRS-44 | `npx vitest run tests/integration/database/migrations.test.ts` | 13/13 lulus |
| PG opt-in | `SIRIS_RUN_PG_IMPORT_TESTS=true npx vitest run tests/integration/import-preview.postgres.test.ts` | 1/1 lulus |
| Typecheck | `npm run typecheck` | Lulus |
| ESLint | `npm run lint` | Lulus |
| Build | `npm run build` | Lulus (JS 215,50 kB / gzip 68,94; CSS 38,89 kB / gzip 7,84) |
| Token | `npm run tokens:check` | 424 sinkron |
| Repository | `npm run check:repo` | findings=0 |
| Whitespace | `git diff --check` | bersih |

## 4. Cakupan yang belum diverifikasi

- **Browser/E2E:** tidak ada Playwright/Cypress/Puppeteer; PENDING (lihat
  `FRONTEND_COMPLETION_REPORT.md` §4 untuk prosedur manual).
- **Staging:** tidak dideploy; tidak ada klaim staging PASS.
- **Migrasi `011`/`012`:** tidak diterapkan (belum disetujui).
- **Domain commit:** writer tetap fail-closed; tidak ada data domain yang ditulis.

## 5. Kesimpulan

Tidak ada kegagalan test yang tersisa pada suite default. Dua kegagalan lama telah dijelaskan,
diperbaiki pada akar lingkungannya, dan diverifikasi ulang. Kegagalan yang pernah ada **tidak**
diubah menjadi skip.
