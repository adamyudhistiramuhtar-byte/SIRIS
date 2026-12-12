# Penutupan Review Independen Sprint 4

Tanggal: 11 Desember 2026
PR: #77
Reviewer: `dwiraniameru-source`
Review: `CHANGES_REQUESTED`
Review id: `6295986646`
Status: **`CHANGES_REQUESTED`** — belum ditutup

## 1. Fakta Review

| Item | Nilai |
| --- | --- |
| Reviewer | `dwiraniameru-source` |
| State | `CHANGES_REQUESTED` |
| `commit_id` review | `151de4e` |
| SHA yang dinyatakan direview | `f761d07` |
| Waktu | `2026-12-11T09:10:43Z` |
| Komentar inline | 0 |
| Komentar isu | 0 |
| Reviewer diminta tersisa | `Yunaaaaa13`, `vassellenha` |

Reviewer mencatat bahwa permintaan menyebut `0e3ed9d`, tetapi head PR sudah
lebih baru, sehingga review dilakukan pada `f761d07`. Pembanding PR #71 adalah
`bbc66f2`; `004`–`008` di sana identik dengan head PR #71 saat review
(`3269cf7`). Review ini tidak dapat diperlakukan sebagai approval untuk
`151de4e` atau `2c10a37`.

## 2. Metode Review

Reviewer memakai container PostgreSQL 16.6 disposable, role migrator
non-superuser, dan menjalankan setiap file dalam satu transaksi seperti
`scripts/migrate.mjs`. Skenario:

| Skenario | Isi |
| --- | --- |
| S1 | `001`–`003` dari `develop` + #77 `004`–`011` |
| S2 | S1 + #71 `004`–`008` |
| S3 | `001`–`003` + #71 `004`–`008` + #77 `004`–`011` |
| S4 | `001`–`003` + #71 saja |
| S5 | Gabungan kedua PR diurutkan per nama file, cara `migrate.mjs` membaca folder |

## 3. Temuan

### 3.1 Blocker — rantai migrasi tabrakan dua arah

Lokasi yang dirujuk:

- `database/migrations/008_uji_audit_events.sql:2-15`
- `database/migrations/009_audit_batch_reference.sql:3-4`
- `apps/api/src/audit/audit.repository.ts:71-77`
- PR #71: `database/migrations/004_audit_lineage.sql`,
  `006_import_staging_sources.sql`,
  `apps/api/src/modules/audit/audit.repository.ts:9-16`

Bukti:

- S1 dan S4 lolos sebagai jalur murni.
- S2: #71 `004` gagal `SRS49_AUDIT_SCHEMA_DRIFT`; `006` gagal
  `column "contract_version" of relation "import_batches" already exists`;
  `007` gagal `SRS49_AUDIT_SCHEMA_DRIFT`.
- S3: semua file lolos, tetapi `008` memakai `CREATE TABLE IF NOT EXISTS`
  sehingga bentuk `audit_events` milik #71 dipertahankan diam-diam: `id` tanpa
  default, tanpa `run_id`/`evidence_id`, dan CHECK action 8 nilai. `009` hanya
  melepas `audit_events_batch_id_fkey`; `fk_srs49_batch_scope`
  (`ON DELETE RESTRICT`) tetap ada. INSERT gaya #77 tanpa `id` gagal
  `null value in column "id" of relation "audit_events" violates not-null
  constraint`.
- Arah sebaliknya: INSERT gaya #71 dengan `id` dan `source_row_id` gagal di
  S1/S2 karena `source_row_id` tidak ada.
- S5: prefiks `004`–`008` dobel; `006_import_staging_sources` berjalan setelah
  `005_uji_import_preview_persistence` lalu gagal `contract_version already
  exists`.

Kriteria penerimaan reviewer:

1. Satu rantai migrasi yang disepakati bersama #71, tanpa nomor dobel.
2. `008` gagal tegas atau merekonsiliasi bentuk lain secara eksplisit.
3. Tes otomatis membuktikan S1, S3, dan urutan gabungan lolos, lalu INSERT dari
   kedua repository audit berhasil.

Status: **terbuka**. Tidak ada migrasi yang sudah diterapkan diubah. Ini
memerlukan keputusan schema owner dan penggantian forward-only, bukan edit
`008`/`009`.

### 3.2 Tinggi — `reason_code` vs `context_safe` dan fingerprint audit

Lokasi:

- `011_audit_reason_codes.sql:6-7`
- `apps/api/src/audit/audit.repository.ts:73`
- PR #71: `apps/api/src/modules/audit/audit.service.ts:82`

Bukti: menjalankan ulang `004` #71 di S3 gagal `SRS49_AUDIT_SCHEMA_DRIFT`,
sedangkan di S4 lolos. #71 + hanya `011` sudah memicu drift; #71 + `004`–`010`
#77 tanpa `011` juga drift karena fingerprint #71 menghitung kolom, constraint,
index, dan trigger.

Kriteria penerimaan: satu lokasi kanonik `reason_code` yang disepakati dengan
PR #22/#71; fingerprint #71 diperbarui atau disesuaikan secara eksplisit;
reapply `004` #71 setelah migrasi #77 tidak drift.

Status: **terbuka**. Perubahan harus dikoordinasikan dengan PR #71; tidak ada
perubahan sepihak yang dilakukan.

### 3.3 Sedang — CI tidak menjalankan tes migrasi

Lokasi: `.github/workflows/repository-checks.yml:31-55`,
`tests/integration/database/migrations.test.ts:89`.

Bukti reviewer: run `48749464247` pada `f761d07` menunjukkan tes migrasi dan
PG opt-in skip karena tidak ada service PostgreSQL.

Kriteria penerimaan: job CI dengan service `postgres:16.6` dan
`DATABASE_MIGRATION_URL` bernilai contoh; tes migrasi berjalan dan mencakup
skenario upgrade dari #71.

Status: **sebagian dikoreksi**. CI sekarang memakai PostgreSQL 16.6, role
runtime non-superuser, dan tes migrasi berjalan. CI sukses pada `2c10a37`.
**Belum** ditambahkan skenario upgrade #71 otomatis; itu bergantung pada
keputusan blocker.

### 3.4 Rendah — UNIQUE idempotency dengan `actor_id NULL`

Lokasi: `010_uji_idempotency_stage.sql:12-25`,
`001_initial_schema.sql:96`.

Bukti: dua INSERT dengan key/action sama dan `actor_id NULL` sama-sama masuk
(count = 2). Jalur stage saat ini mengirim actor sesi, sehingga ini lapisan
pertahanan.

Kriteria penerimaan: `actor_id NOT NULL` untuk baris baru (mis. CHECK
`NOT VALID` lalu `VALIDATE`) atau `UNIQUE NULLS NOT DISTINCT`; loop drop
dibatasi ke nama constraint yang dimaksud.

Status: **mitigasi proposal**. `010` tidak diubah. `proposed/013` ditambah
`CHECK (actor_id IS NOT NULL) NOT VALID` untuk baris baru; belum diterapkan dan
belum divalidasi terhadap data historis. Perbaikan penuh memerlukan keputusan
schema owner.

### 3.5 Rendah — `content_hash` sensitif line ending

Lokasi: `scripts/migrate.mjs:20-21`, `.gitattributes:1-3`.

Bukti: SHA-256 versi LF `7809ce52…b488`, versi CRLF `ab26229a…bbfd`; checkout
dengan autocrlf dapat memicu `Migration content drift detected`.

Kriteria penerimaan: tambahkan `database/migrations/*.sql text eol=lf` atau
normalisasi sebelum hash, plus tes.

Status: **dikoreksi dan diverifikasi**. Aturan `.gitattributes` dan tes LF
ditambahkan; tes database 18/18 lulus; CI sukses pada `2c10a37`.

## 4. Matriks Status Temuan

| Temuan | Severity | Status Phase 7 | Dapat ditutup tanpa schema owner? |
| --- | --- | --- | --- |
| Tabrakan rantai #77/#71 | Blocker | Terbuka | Tidak |
| `reason_code`/`context_safe` + fingerprint | Tinggi | Terbuka | Tidak |
| CI tes migrasi skip | Sedang | Dikoreksi (kecuali skenario #71) | Sebagian |
| UNIQUE actor NULL | Rendah | Mitigasi proposal | Tidak penuh |
| Line ending hash | Rendah | Selesai | Ya |

## 5. Yang Sudah Baik Menurut Reviewer

- `011` forward-only, kolom nullable sehingga baris historis valid.
- CHECK `reason_code` ditambahkan `NOT VALID` lalu `VALIDATE`, idempotent.
- Instalasi bersih S1 lolos `001`–`011` dengan role migrator non-superuser.
- `migrate.mjs` memakai advisory lock dan mendeteksi drift isi file.

## 6. Tindakan yang Diperlukan untuk Re-review

1. Schema owner menyetujui satu urutan migrasi gabungan dan penggantian
   forward-only (lihat `SPRINT4_PR71_SCHEMA_DECISION.md`).
2. Pemilik PR #71 memperbarui fingerprint/semantik audit dan menyediakan tes
   S1/S3/S5 serta INSERT dari kedua repository.
3. Tambahkan skenario upgrade #71 ke CI setelah urutan disepakati.
4. Minta re-review pada SHA kode terbaru.
5. Jangan mengklaim review selesai sebelum submission baru benar-benar ada.

## 7. Kesimpulan

Review ini substantif dan tidak dapat ditutup dengan perbaikan CI/line ending
saja. Blocker dan temuan tinggi berada di persimpangan PR #77–#71 dan merupakan
kewenangan schema owner. Status tetap **`CHANGES_REQUESTED`**; reviewer
menyatakan siap review ulang setelah ada urutan migrasi gabungan yang
disepakati.
