# DB-001_SCHEMA_OWNER_APPROVAL_PACKAGE

Ditujukan kepada: **Dwi** sebagai pemilik skema. Disusun oleh Adam, 11 Desember 2026. Paket ini **belum** meminta approval tanpa bukti; seluruh bukti yang tersedia tercantum di bawah, dan bukti yang tidak tersedia diberi label eksplisit.

Fase 9 berhenti di sini untuk urusan SQL: tidak ada file migrasi baru yang ditulis, tidak ada migrasi yang dijalankan pada databaseexisting, dan tidak ada ledger yang diubah.

## 1. Bukti yang disyaratkan

### 1. Fresh database migration evidence — AVAILABLE
- Database scratch baru `siris_phase9_fresh_1796996066080`, PostgreSQL 18.6 lokal.
- `node scripts/migrate.mjs`: `APPLIED 001`–`011`, 11/11, tanpa drift.
- Seed sintetis UJI dan empat akun UJI diterapkan hanya pada scratch ini.
- Tes: `migrations.test.ts` 13/13, `migration-sequence.test.ts` 5/5, `connection.test.ts` 1/1, `import-preview.postgres.test.ts` 2/2 pada cabang backend → total 21/21 PASS.
- Cabang frontend (tanpa commit backend) menghasilkan 20/20 PASS karena tes idempotency tambahan belum ada di SHA itu.

### 2. Existing #77 database reconciliation evidence — AVAILABLE
- `siris_uji` (localhost:5432) dibaca read-only: 11 baris ledger.
- Seluruh `content_hash` identik dengan scratch fresh; `applied_at` berbeda sesuai waktu pemasangan.
- Rincian 22 baris ledger ada di `DB-001_ENVIRONMENT_LEDGER_MATRIX.md`.
- Tidak ada mutasi pada `siris_uji`.

### 3. #71 schema compatibility evidence — AVAILABLE
- S1 (develop + #77): 11/11 file OK, 13 kolom `audit_events`.
- S2 (#77 lalu #71): `004_audit_lineage` FAIL `P0001 SRS49_AUDIT_SCHEMA_DRIFT`; `006_import_staging_sources` FAIL `42701 column "contract_version" … already exists`; `007_audit_append_only_hardening` FAIL `P0001`.
- S3 (#71 lalu #77): semua file OK tetapi bentuk audit #71 menang; insert #77 FAIL `23502`, insert #71 PASS.
- S5 (gabungan sorted): sama dengan S2; eksekusi praktis berhenti di `006`.
- Semua skenario berjalan dalam schema sementara yang di-`ROLLBACK`.

### 4. Both audit repository insert/read tests — AVAILABLE (sebagai bukti ketidakcocokan)
- A1: insert gaya #77 tanpa `id`, dengan `reason_code='USER_CANCELLED'` dan `context_safe`, lalu SELECT by `correlation_id` → **PASS**.
- A2: insert gaya #71 dengan `id` dan `source_row_id` pada skema #77 → **FAIL `42703`** (`source_row_id` tidak ada). Ini bukan kegagalan Kode yang harus disembunyikan; ini adalah bukti kontrak yang bertabrakan.
- S3: insert #77 pada bentuk #71 → **FAIL `23502`** (`id` NOT NULL tanpa default); insert #71 → PASS.
- Kontrak dan adapter ada di `DB-001_AUDIT_SCHEMA_CONTRACT_FINAL.md`.

### 5. Idempotency constraint tests — AVAILABLE
- Constraint aktif hanya `uq_idempotency_actor_action_key UNIQUE (actor_id, action_type, idempotency_key)`.
- Dua baris dengan `actor_id NULL`, action sama, kunci berbeda → dua-duanya masuk (count 2). `GAP_CONFIRMED`.
- Tes fungsional replay/konflik/expired/konkurensi: PASS di unit dan PG.
- Kontrak ada di `DB-001_IDEMPOTENCY_SCHEMA_CONTRACT_FINAL.md`.

### 6. Migration checksum evidence — AVAILABLE dengan satu batasan
- SHA-256 ke-11 file checkout LF tercatat dan sama dengan ledger `siris_uji` serta scratch DB.
- `git check-attr --source=a5b8b9e eol -- database/migrations/proposed/013_reconcile_idempotency_scope.sql` → `eol: lf`.
- Runner: SHA-256 byte mentah, drift gagal keras, backfill untuk hash NULL.
- **NOT RUN**: simulasi checkout `core.autocrlf=true` pada Windows tidak dilakukan di sesi ini. Bukti perbedaan hash LF/CRLF berasal dari review Dwi (`6295986646`).

### 7. Exact final sequence and filenames — CANDIDATE, NOT APPROVED
Kanonik immutable: `001_initial_schema.sql` … `011_audit_reason_codes.sql`.

Kandidat forward-only (nomor final harap ditetapkan Dwi):
```
012_import_commit_idempotency_forward.sql   (rewrite #71 proposed/012)
013_reconcile_idempotency_scope.sql         (usulan #77 yang sudah ada, belum dieksekusi)
014_audit_adapter_compatibility.sql         (HANYA jika Dwi memerlukan kolom/konstrain tambahan)
015_idempotency_actor_guard.sql             (perbaikan NULL actor)
```
Tidak boleh menimpa `004`–`008`, tidak boleh menulis ulang `011`, dan tidak boleh menjalankan `proposed/` sebelum disetujui.

### 8. Data preservation evidence — AVAILABLE
- Hanya `SELECT` pada database yang sudah ada.
- Tidak ada reset, drop, truncate, delete, update, seeder ulang, atau perubahan ledger pada databaseexisting.
- Dua database scratch dibuat; tidak ada yang dihapus.
- S1/S2/S3/S5 memakai transaksi yang di-`ROLLBACK`.

## 2. Bukti yang tidak tersedia / tidak diverifikasi

| Bukti | Status |
| --- | --- |
| GitHub CI pada SHA final dengan `postgres:16.6` | `a5b8b9e…` (PR #77) PASS; `83d4590…` (PR #80) dan docs PR #81 tidak terpicu karena basis PR adalah cabang fitur |
| Eksekusi PostgreSQL versi 16.6 oleh Adam | `NOT RUN` — lokal hanya 18.6 |
| Simulasi checkout CRLF Windows | `NOT RUN` |
| Ledger Luthfi, Vassell, shared/staging | `NOT VERIFIED` — tidak ada akses |
| Ledger Amel | `NOT APPLICABLE / NOT VERIFIED` — tidak ada server/client PostgreSQL, `DATABASE_URL`, ledger, atau migrasi lokal |
| Ledger `/private/tmp` port 55433 | `NOT VERIFIED` — koneksi `ECONNREFUSED` |
| Efek nyata DELETE pada FK scope #71 di S3 | `NOT RUN` — keberadaan constraint dibuktikan, eksekusi DELETE tidak |
| Review GitHub `APPROVED` | `NOT AVAILABLE` — tiga review masih `CHANGES_REQUESTED`; belum ada re-review |
| Implementasi non-SQL PR #71 | `PENDING` — menjadi tanggung jawab Amel pada cabang terpisah |

## 3. Keputusan yang diminta

Dwi diminta menandatangani keenam keputusan berikut:

1. **KANONIK**: setujui/tolak `001`–`011` sebagai lineage immutable dan `proposed/` tetap tidak dieksekusi otomatis.
2. **AUDIT**: setujui/tolak `reason_code` sebagai lokasi kanonik, 15 kode allowlist, dan adapter #71 tanpa tabel audit kedua.
3. **NUMBERING**: tetapkan nomor final untuk rewrite #71, status `013`, serta apakah `014`/`015` diperlukan.
4. **IDEMPOTENCY**: setujui/tolak pendekatan NULL actor (`CHECK NOT VALID` direkomendasikan) dan penghapusan syarat global unique #71.
5. **PRESERVASI**: setujui/tolak aturan forward-only tanpa reset/down-migration dan larangan edit migrasi terpasang.
6. **CI**: setujui/tolak bahwa `postgres:16.6` tetap menjadi versi CI wajib dan tidak ada tes migrasi yang boleh di-skip.

Tanda tangan/schema owner: ____________________  Tanggal: ____________

## 4. Koordinasi PR #71 non-SQL (tidak menunggu SQL)

Amel tetap pemilik cabang `feature/SRS-52-commit-idempotency-fase-b` (`3269cf7…`). Adam tidak menimpa cabang tersebut. Paket handoff application-level yang tidak bergantung pada eksekusi SQL:
- Cancellation: non-owner 404, owner repeat 200, COMMITTED 409 `STATE_CONFLICT`, UJI-only, audit `USER_CANCELLED`, tanpa reason bebas (PMD-04/05).
- Authorization: transactional authorization, owner/warehouse boundary, DENIED dengan `ACCESS_DENIED` dan `batchId: null` (PMD-03).
- Staging/cutoff: `LockedBatch` memuat `cutoff_id`, validasi mode/cutoff, UJI-only, writer tidak diaktifkan.
- Preview: `preview_state=VALID`, nol blocking error, 410 `PREVIEW_EXPIRED` (PMD-01/06/10).
- Adapter: gunakan kontrak `DB-001_AUDIT_SCHEMA_CONTRACT_FINAL.md` dan `DB-001_IDEMPOTENCY_SCHEMA_CONTRACT_FINAL.md`; jangan membuat SQL schema lain.

Amel harus mengerjakan ini di cabang terpisah lalu membuka/memperbarui PR-nya sendiri. Tidak ada merge otomatis.

## 5. Status paket

`DB001_PM_APPROVAL_PENDING`, `DB001_SCHEMA_OWNER_APPROVAL_PENDING`, `RE_REVIEW_PENDING`. Eksekusi SQL ditahan sampai keputusan di atas lengkap.

## 6. Pembaruan 12 Desember 2026 — guard dan CI PostgreSQL

Bagian ini menggantikan status pada §1.7 dan §2 yang sudah tidak aktual. Keputusan
schema owner tetap **belum diperoleh**.

### File forward-only yang sudah ada

- `database/migrations/014_audit_schema_guard.sql` — guard fail-closed untuk
  bentuk tabel `audit_events` yang tidak kompatibel, termasuk lineage PR #71.
- `database/migrations/015_idempotency_actor_guard.sql` — CHECK actor
  `NOT VALID` dan partial unique index untuk scope idempotency yang disetujui.
- `database/migrations/proposed/016_reconcile_idempotency_scope.sql` — rencana
  rekonsiliasi idempotency; masih di folder `proposed/` dan tidak dieksekusi
  runner.

`014`/`015` sudah diterapkan ke database disposable `siris_verify` dan
`siris_test_verify`. Tidak ada SQL baru yang diterapkan ke `siris_uji`, database
bersama, staging, atau production. Guard tidak menyelesaikan konflik lineage
`004`–`008`; guard hanya memastikan drift gagal tegas.

### Bukti CI PostgreSQL 16.6

- Workflow memakai image `postgres:16.6`.
- Run `48985891306` (commit `4d8d85b`) dan `48986270700` (commit `74a1f65`):
  `repository-checks` dan `application-ci` SUCCESS.
- `application-ci` menjalankan 63 file test dan 660 test, 0 skipped.
- `import-preview.postgres.test.ts` (2 tes) dan `domain-commit.postgres.test.ts`
  (4 tes) benar-benar dieksekusi.
- Workflow menyiapkan role runtime, migrasi `001`–`015`, grant DML, seed
  referensi UJI, seed akun UJI, dan direktori evidence privat.

### Status approval yang diminta

1. **KANONIK**: `001`–`015` sebagai lineage immutable; `proposed/016` tetap di
   luar eksekusi otomatis.
2. **AUDIT**: setujui/tolak guard `014` sebagai pengganti adaptasi diam-diam.
3. **NUMBERING**: tetapkan jalur rewrite PR #71 di atas `015`; `proposed/016`
   belum menjadi nomor final.
4. **IDEMPOTENCY**: setujui/tolak guard actor `015`.
5. **PRESERVASI**: pertahankan aturan forward-only tanpa reset/down-migration.
6. **CI**: setujui/tolak `postgres:16.6` dan larangan skip tes migrasi.

Status paket: `DB001_SCHEMA_OWNER_APPROVAL_PENDING`, `RE_REVIEW_PENDING`.
