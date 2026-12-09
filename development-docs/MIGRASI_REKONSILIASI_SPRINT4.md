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
