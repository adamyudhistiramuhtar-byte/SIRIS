# DB-001_ENVIRONMENT_LEDGER_MATRIX

Inventori lingkungan dan ledger per 11 Desember 2026. Prinsip: baris ledger hanya dicatat dari database yang benar-benar dihubungi dan dibaca. Tidak ada inferensi antar-database.

## 1. Matriks lingkungan

| Lingkungan | Pemilik | Akses Adam | Target koneksi | Versi PostgreSQL | Ledger | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Workspace Adam (UJI) | Adam | Ya, read-only untuk Fase 9 | `localhost:5432/siris_uji`; migrator role `adamyudhistira`, runtime `siris_app` | 18.6 | 11 baris | `VERIFIED` |
| Scratch Phase 9 (fresh) | Adam | Ya | `localhost:5432/siris_phase9_fresh_1796996066080` | 18.6 | 11 baris | `VERIFIED`, terisolasi |
| Scratch Phase 9 (percobaan awal) | Adam | Ya | `localhost:5432/siris_phase9_fresh_1796996047900` | 18.6 | 11 baris (sebelum seed gagal) | `VERIFIED`, tidak dipakai sebagai bukti akhir |
| Clone `/private/tmp/siris-srs34` | Adam | File dibaca; DB tidak aktif | Env clone menunjuk `127.0.0.1:55433/siris_uji`, role `siris_migrator`/`siris_app` | Tidak terdeteksi | Tidak dapat dibaca (`ECONNREFUSED`) | `NOT VERIFIED` |
| Amel (frontend-only) | Amel | Tidak ada | Tidak ada `DATABASE_URL`, tidak ada server/client PostgreSQL, tidak ada ledger, tidak ada migrasi lokal | Tidak berlaku | Tidak berlaku | `NOT APPLICABLE / NOT VERIFIED` |
| Luthfi | Luthfi | Tidak ada | Review menyebut container disposable `postgres:16.6` | 16.6 (menurut review) | Tidak disediakan | `NOT VERIFIED` |
| Vassell | Vassell | Tidak ada | Review frontend tanpa backend/PostgreSQL | Tidak berlaku | Tidak disediakan | `NOT VERIFIED` |
| Shared/staging | Tim | Tidak ada | Tidak di-deploy pada Fase 9 | Tidak berlaku | Tidak dibaca | `NOT VERIFIED` |

Catatan penting: env clone `/private/tmp` berbeda dari env workspace utama. Ledger `siris_uji` pada port 5432 **tidak** boleh dipakai sebagai pengganti ledger port 55433.

## 2. Ledger aktual — `siris_uji` (localhost:5432)

Dibaca dengan `SELECT filename, applied_at, content_hash FROM siris_schema_migrations ORDER BY filename`; tidak ada mutasi.

| filename | applied_at (UTC) | content_hash (SHA-256) |
| --- | --- | --- |
| 001_initial_schema.sql | 2026-12-10T06:40:30.854Z | 848195fff1a111aa84efd18e7ef095a0eb837777bc8f50d6ec7a55c539ded1d7 |
| 002_reference_masters.sql | 2026-12-10T06:40:30.885Z | da88ec593f51e9d359f44190341715782fdefc87c6b6e4878ef9e54169e8a381 |
| 003_import_batches_kind.sql | 2026-12-10T06:40:30.889Z | 52c6a10b3becf74386990418af3f946d866fc6bd74d1fdf439adbbfa687c3b4c |
| 004_z_auth_sessions.sql | 2026-12-10T06:40:30.902Z | 28aa504700e3ece364b451fb54c901bb446d71ddcc4c61830fb3c8ab3d5979f9 |
| 005_uji_import_preview_persistence.sql | 2026-12-10T06:40:30.904Z | 9537e14b0416af55976e80759e383e5bb32006be99a07ccb1ec424f05a275d7b |
| 006_uji_source_metadata.sql | 2026-12-10T06:40:30.908Z | f3087f16737d02d199afd76e0a5f666ff9ad140e712ae0daab3b9c2cbc5bc8fe |
| 007_uji_validation_version_width.sql | 2026-12-10T06:40:30.910Z | 82d78fa47b89c6c22041cdee86e7a7757754994b1019fb5405b264e3ca4847e2 |
| 008_uji_audit_events.sql | 2026-12-10T06:40:30.911Z | c0dbb5d482ca496a46162a4ca2bdbe612d1858cf8808bb34d364983b7f1f869d |
| 009_audit_batch_reference.sql | 2026-12-10T06:40:30.915Z | b27490a6eef1580cdf51d9fbcad8a3dad505378afe2e63c2cbf722c6f7dd0bf9 |
| 010_uji_idempotency_stage.sql | 2026-12-10T06:40:30.917Z | 6da6a59a92f2ddc0ab61db98b6c5c111be897d4b6dff6599937d4bcfc7e6d50c |
| 011_audit_reason_codes.sql | 2026-12-11T06:34:53.610Z | 7809ce522e1ae5c06efb80db9fd655e6e2627019f96f2146bb2dc8e02e06b488 |

## 3. Ledger aktual — scratch `siris_phase9_fresh_1796996066080`

Database baru dibuat pada 11 Desember 2026, migrasi `001`–`011` dijalankan sekali, seed UJI sintetis dan empat akun UJI diterapkan. Hash identik dengan `siris_uji`; `applied_at` berbeda karena database baru.

| filename | applied_at (UTC) | content_hash (SHA-256) |
| --- | --- | --- |
| 001_initial_schema.sql | 2026-12-11T13:34:26.443Z | 848195fff1a111aa84efd18e7ef095a0eb837777bc8f50d6ec7a55c539ded1d7 |
| 002_reference_masters.sql | 2026-12-11T13:34:26.471Z | da88ec593f51e9d359f44190341715782fdefc87c6b6e4878ef9e54169e8a381 |
| 003_import_batches_kind.sql | 2026-12-11T13:34:26.478Z | 52c6a10b3becf74386990418af3f946d866fc6bd74d1fdf839adbbfa687c3b4c |
| 004_z_auth_sessions.sql | 2026-12-11T13:34:26.494Z | 28aa504700e3ece364b451fb54c901bb446d71ddcc4c61830fb3c8ab3d5979f9 |
| 005_uji_import_preview_persistence.sql | 2026-12-11T13:34:26.499Z | 9537e14b0416af55976e80759e383e5bb32006be99a07ccb1ec424f05a275d7b |
| 006_uji_source_metadata.sql | 2026-12-11T13:34:26.507Z | f3087f16737d02d199afd76e0a5f666ff9ad140e712ae0daab3b9c2cbc5bc8fe |
| 007_uji_validation_version_width.sql | 2026-12-11T13:34:26.509Z | 82d78fa47b89c6c22041cdee86e7a7757754994b1019fb5405b264e3ca4847e2 |
| 008_uji_audit_events.sql | 2026-12-11T13:34:26.511Z | c0dbb5d482ca496a46162a4ca2bdbe612d1858cf8808bb34d364983b7f1f869d |
| 009_audit_batch_reference.sql | 2026-12-11T13:34:26.518Z | b27490a6eef1580cdf51d9fbcad8a3dad505378afe2e63c2cbf722c6f7dd0bf9 |
| 010_uji_idempotency_stage.sql | 2026-12-11T13:34:26.521Z | 6da6a59a92f2ddc0ab61db98b6c5c111be897d4b6dff6599937d4bcfc7e6d50c |
| 011_audit_reason_codes.sql | 2026-12-11T13:34:26.525Z | 7809ce522e1ae5c06efb80db9fd655e6e2627019f96f2146bb2dc8e02e06b488 |

## 4. Bukti preservasi data

- `siris_uji` hanya dibaca dengan `SELECT` untuk metadata role/version/database dan ledger.
- Tidak ada `CREATE DATABASE`, `DROP DATABASE`, `TRUNCATE`, `DELETE`, `UPDATE`, seeder, atau migrasi yang dijalankan pada `siris_uji`.
- Database scratch dibuat baru dan dipakai untuk migrasi, seed sintetis, dan pengujian; tidak ada penghapusan database scratch.
- Skenario S1/S2/S3/S5 dijalankan di schema sementara dalam transaksi yang selalu di-`ROLLBACK`.
- Tidak ada entri ledger yang diedit, dihapus, atau di-backfill.
