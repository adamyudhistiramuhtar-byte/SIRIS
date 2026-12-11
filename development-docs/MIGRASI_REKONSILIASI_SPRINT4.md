# Rekonsiliasi Migrasi Sprint 4 (SRS-44 / SRS-52 / SRS-49)

Terakhir diperbarui: 9 Desember 2026
Branch kerja: `feature/adam-sprint4-vertical-integration`
Status: **BLOCKED — menunggu keputusan Product Manager**

Dokumen ini mencatat konflik migrasi yang nyata antarbranch. Tidak ada migrasi
yang dihapus, diganti nama, atau ditimpa dalam penyusunan dokumen ini. Tidak ada
klaim bahwa PostgreSQL sudah diverifikasi pada sesi ini.

## Baseline yang benar-benar ada

`origin/develop` hanya berisi migrasi berikut:

| Nomor | Berkas |
|---|---|
| 001 | `001_initial_schema.sql` |
| 002 | `002_reference_masters.sql` |
| 003 | `003_import_batches_kind.sql` |

Runner `scripts/migrate.mjs` membaca berkas `^\d{3}_.+\.sql$` di
`database/migrations/`, mengurutkan berdasarkan nama, lalu menerapkan satu per
satu secara transaksional dengan ledger `siris_schema_migrations(filename)`.
Artinya nomor 004+ **belum pernah** menjadi bagian `develop`.

## Dua rantai 004+ yang bertabrakan

### Rantai branch kerja ini (Adam)

| Nomor | Berkas | Isi utama |
|---|---|---|
| 004 | `004_z_auth_sessions.sql` | tabel `auth_sessions` |
| 005 | `005_uji_import_preview_persistence.sql` | kolom preview/staging di `import_batches` |
| 006 | `006_uji_source_metadata.sql` | `source_metadata` |
| 007 | `007_uji_validation_version_width.sql` | lebar `validation_version` |
| 008 | `008_uji_audit_events.sql` | tabel `audit_events` + aksi `IMPORT_STAGED`/`IMPORT_VALIDATED`/`IMPORT_CANCELLED` |
| 009 | `009_audit_batch_reference.sql` | lepas FK `audit_events.batch_id` |

### Rantai PR #71 (`feature/SRS-52-commit-idempotency-fase-b`)

| Nomor | Berkas | Isi utama |
|---|---|---|
| 004 | `004_audit_lineage.sql` | `audit_events` + `source_row_id` + FK lineage; aksi `import.stage`/`import.validate`/`import.commit`/`import.cancel`/`auth.*`/`authorization.check`/`reconciliation.create` |
| 005 | `005_cutoff_time_nullable.sql` | `cutoff_time` nullable + guard |
| 006 | `006_import_staging_sources.sql` | kolom staging + tabel `import_source_files` |
| 007 | `007_audit_append_only_hardening.sql` | trigger append-only statement-level |
| 008 | `008_cutoff_uji_guards.sql` | guard status cutoff UJI/ACTUAL |

## Konflik yang teridentifikasi

1. **Nomor ganda 004–008** dengan isi berbeda. Menerapkan keduanya akan gagal
   atau menghasilkan skema ganda.
2. **Skema `audit_events` berbeda**: rantai Adam memakai `run_id`, `evidence_id`,
   FK batch `ON DELETE SET NULL`, lalu dilepas pada 009; PR #71 memakai
   `source_row_id`, FK komposit `(batch_id, warehouse_id, mode)` dan
   `(source_row_id, batch_id)`, serta fingerprint drift `SRS-49/proposed-0.1`.
3. **Katalog aksi berbeda**: `IMPORT_STAGED` (Adam) vs `import.stage` (PR #71).
   Katalog `AUDIT_ACTIONS` pada kode hanya berisi aksi rantai Adam.
4. **Kolom staging berbeda**: PR #71 menambahkan `import_source_files` dan
   `component`/`normalized_payload` lewat 006; rantai Adam menambahkan
   `source_metadata` lewat 006.
5. **Ekspor repositori**: `PgCommitAuthorizer` PR #71 mengimpor
   `lockStageScope` dari `staging.repository.js`; ekspor tersebut tidak ada pada
   rantai branch ini.

## Keputusan PM terbaru (baseline kerja, 9 Desember 2026)

- PM memilih `bbc66f2` dari PR #71 sebagai baseline migration yang diprioritaskan.
- Fitur dari jalur #77 yang masih diperlukan harus direkonsiliasi ke forward-only migration setelah baseline tersebut.
- Nomor migration rancangan Amel `009`–`012` belum final; nomor final ditentukan berdasarkan urutan migrasi aktual saat integrasi ke `develop`.
- Branch kerja ini kini memiliki migrasi baru `010_uji_idempotency_stage.sql` untuk scope idempotency actor-scoped; migrasi ini tidak menyentuh `001`–`009`.

## Rekomendasi teknis (perlu persetujuan PM)

Jalur forward-only yang paling kecil risikonya:

1. Tetapkan rantai `001`–`009` pada branch ini sebagai **baseline kanonik**
   `develop` berikutnya (karena `develop` baru memiliki 001–003).
2. PR #71 **tidak** menerapkan 004–008 miliknya. Migrasinya dinomori ulang
   menjadi `010+` dan diadaptasi agar kompatibel dengan `audit_events` kanonik.
3. Tetapkan satu katalog aksi audit. Pilihan yang perlu diputuskan PM:
   - `IMPORT_STAGED`/`IMPORT_VALIDATED`/`IMPORT_CANCELLED` (kode saat ini), atau
   - `import.stage`/`import.validate`/`import.cancel` (PR #71).
4. Putuskan apakah lineage `source_row_id` dan tabel `import_source_files`
   diperlukan sekarang; jika ya, tambahkan sebagai migrasi `010+`, bukan dengan
   menimpa 004–009.
5. Status batch pasca-validasi sudah diputuskan PM (PM-004): DB legacy `VALIDATED`,
   domain/API `PREVIEW_READY`. CHECK constraint migrasi `001` tidak diubah.

Catatan tinjauan migration `010` (commit `475839c`): forward-only, tidak mengubah
`001`–`009`; menambah `UNIQUE (actor_id, action_type, idempotency_key)` untuk
scope API-01. Konsekuensi: uniqueness global lama pada `idempotency_key`
digantikan oleh scope actor+action sesuai keputusan PM. Inventory migration per
environment belum dapat diperiksa karena tidak ada koneksi PostgreSQL yang
tersedia; statusnya BLOCKED/NOT RUN, bukan PASS.

Branch ini mempertahankan rantai 004–009 dan tidak mengadopsi skema PR #71
tanpa rekonsiliasi. Penjaga urutan ada di
`tests/integration/database/migration-sequence.test.ts` (tidak menggantikan
verifikasi PostgreSQL).

## Inventory berbasis bukti (9 Desember 2026, tanpa koneksi database)

- Baseline `bbc66f2` **ada secara lokal** (SHA lengkap
  `bbc66f2367f6cef6ad0a06e556785c8f0f5ada98`) dan merupakan ancestor dari
  `origin/feature/SRS-52-commit-idempotency-fase-b` (`3269cf7`). Rantai baseline
  memuat `004_audit_lineage.sql`, `005_cutoff_time_nullable.sql`,
  `006_import_staging_sources.sql`, `007_audit_append_only_hardening.sql`,
  `008_cutoff_uji_guards.sql`, `recovery/005_restore_cutoff_time_required.sql`,
  dan `proposed/012_import_commit_idempotency.sql` (tidak diterapkan).
- Rantai #77 pada branch kerja: `004_z_auth_sessions.sql` (`2b044f4`),
  `005_uji_import_preview_persistence.sql`/`006`/`007` (`0edd2fd`),
  `008_uji_audit_events.sql`/`009_audit_batch_reference.sql` (`f57b2c1`),
  `010_uji_idempotency_stage.sql` (`475839c`). Blob `001`–`003` identik di
  baseline dan branch kerja.
- `scripts/migrate.mjs` mencatat ledger berdasarkan **nama file** tanpa
  checksum. Jika dua environment memiliki blob berbeda dengan nama `004`–`008`
  yang sama, runner dapat melewati re-aplikasi tanpa terdeteksi. Pemeriksaan
  `siris_schema_migrations` per environment **BLOCKED/NOT RUN**.
- Risiko deterministik dari teks SQL: `010` menghapus seluruh UNIQUE pada
  `idempotency_records`, termasuk `idempotency_records_idempotency_key_key`
  dari `001`. `proposed/012` pada baseline mensyaratkan constraint global
  tersebut dan akan gagal (`IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT`) jika dijalankan
  setelah `010`. `012` juga mengharapkan `request_hash`, `batch_id`, dan status
  `SUCCEEDED`, sedangkan kode saat ini memakai `response_payload` dan
  `COMPLETED`. Penomoran akhir `010`–`012` belum diputuskan PM.
- Katalog aksi: baseline `004` hanya menerima `import.*`/`auth.*`/dll, sedangkan
  `008` branch kerja hanya membatasi panjang 1–64. Sejak `080caf3`, writer
  memakai aksi kanonik `import.*`; event `IMPORT_*` lama tetap dibaca.
- `cutoff_contexts` di branch kerja (`001:42-51`) memakai `cutoff_date DATE`,
  `cutoff_time TIME NOT NULL`, `status` tanpa CHECK; baseline `005`/`008`
  mengubah `cutoff_time` nullable dan menambah CHECK `SIMULATED`. Perbedaan ini
  harus direkonsiliasi sebelum cutoff writer diaktifkan.
- Tidak ada `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, atau `DELETE FROM` tabel
  aplikasi pada `001`–`010`. Yang dihapus hanya constraint/trigger terverifikasi
  (`003`, `008`, `009`, `010`). Status data nyata tetap **BLOCKED/NOT RUN**.
- Eksekusi `npm run migrate`, runtime `003`/`008`/`010`, dan isi ledger tidak
  dijalankan karena `DATABASE_MIGRATION_URL` tidak tersedia (hanya `.env.example`).

## Reconciliation PR #71 vs #77 (commit `6edf3fd`)

- Ancestry: merge-base `0ff9e4a`; #71 tip `3269cf7`, #77/local remote tip
  `f57b2c1`; local `6edf3fd` = `f57b2c1` + 15 commit. `001`–`003` identik.
- Overlap konflik: `004`–`008` bernomor sama tetapi DDL berbeda
  (`004_audit_lineage` vs `004_z_auth_sessions`, `005_cutoff_time_nullable` vs
  `005_uji_import_preview_persistence`, `006_import_staging_sources` vs
  `006_uji_source_metadata`, `007_audit_append_only_hardening` vs
  `007_uji_validation_version_width`, `008_cutoff_uji_guards` vs
  `008_uji_audit_events`). `009` hanya di #77; `proposed/012` dan
  `recovery/005` hanya di #71. `010` hanya di local.
- Overlap kode: `audit.repository.ts`, `import-preview.service.ts`,
  `import-staging.repository.ts`, `imports.routes.ts`, `validation-bridge.*`,
  dan test terkait dihapus/diganti di #71, sedangkan local mengembangkannya;
  `staging-contract.ts` diubah di kedua jalur. Tidak ada cherry-pick atau merge.
- Audit schema: #71 `audit_events` memuat `source_row_id`, allowlist aksi
  kanonik, dan composite FK; #77 `008` hanya CHECK panjang aksi dan trigger
  append-only, `009` menghapus FK batch. Kode local kini menulis `import.*`
  dengan fallback baca `IMPORT_*`.
- Status/cancellation: local memetakan `VALIDATED`↔`PREVIEW_READY` dan API-05
  reason wajib; #71 tidak memiliki route cancellation dan commit masih test
  double. Preview source tetap `SOURCE_REQUIRED` di kedua jalur.

## Penyelesaian ledger dan proposal forward-only (commit `7f8555d`)

- `scripts/migrate.mjs` menambah kolom `content_hash` pada
  `siris_schema_migrations` (nullable), menghitung SHA-256 isi file, backfill
  baris lama, dan menolak drift (`Migration content drift detected`) sebelum
  melanjutkan. Ini menutup celah ledger berbasis nama-file untuk siklus
  berikutnya; environment yang sudah punya baris tanpa hash tidak dapat
  diverifikasi historisnya (evidence gap). Runtime tidak dijalankan.
- `database/migrations/proposed/013_reconcile_idempotency_scope.sql` (dulu `proposed/011`)
  disiapkan: memastikan `uq_idempotency_actor_action_key` dari `010` ada,
  menolak kembalinya UNIQUE global `001`, dan menambah partial index
  `(actor_id, action_type, idempotency_key) WHERE actor_id IS NOT NULL`.
  File berada di folder `proposed/` sehingga tidak dipilih runner top-level.
  Tidak diterapkan, tidak mengubah data.
- `proposed/012` PR #71 tidak diterapkan. Jika diputuskan dipakai, tulis ulang:
  hapus keharusan UNIQUE global, selaraskan status `COMPLETED`/`IN_PROGRESS`
  dengan `SUCCEEDED`, dan tambah `request_hash`/`batch_id` via migrasi
  forward-only terpisah setelah keputusan PM.
