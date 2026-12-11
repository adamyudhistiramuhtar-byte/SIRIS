# DB-001_CANONICAL_MIGRATION_MAP_FINAL

Dokumen ini adalah peta rekonsiliasi **read-only**. Tidak ada file SQL baru yang ditulis, tidak ada migrasi yang diterapkan ke database existing, dan tidak ada entri ledger yang diubah. Status peta: **USULAN FINAL UNTUK KEPUTUSAN**, belum disetujui PM/schema owner.

## 1. Lineage kanonik dan runner

- Baseline `develop` `cf83dc4`: `001_initial_schema.sql`, `002_reference_masters.sql`, `003_import_batches_kind.sql`. Blob `001`–`003` identik di develop, PR #77, dan PR #71.
- PR #77 `688af96`: `001`–`011` di root plus `database/migrations/proposed/013_reconcile_idempotency_scope.sql`. Ini adalah satu-satunya lineage yang diusulkan kanonik (PMD-02).
- PR #71 `3269cf7`: `001`–`008` di root dengan isi `004`–`008` berbeda, plus `proposed/012_import_commit_idempotency.sql` dan `recovery/005_restore_cutoff_time_required.sql`.
- `scripts/migrate.mjs:17-18` hanya membaca file root yang cocok `/^\d{3}_.+\.sql$/`, diurutkan lexikografis. Folder `proposed/` dan `recovery/` **tidak pernah** dijalankan otomatis.
- Ledger `siris_schema_migrations`: `filename TEXT PRIMARY KEY`, `applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`, `content_hash TEXT` (`migrate.mjs:13-16`). Hash = SHA-256 atas byte UTF-8 file mentah (`:20-21`), tanpa normalisasi.
- Jika baris ada dan hash berbeda, runner gagal `Migration content drift detected`; jika `content_hash` NULL, runner melakukan backfill tanpa verifikasi historis (`:25-38`). Eksekusi per file memakai transaksi dan `pg_advisory_xact_lock` (`:41-57`).

## 2. Urutan kanonik yang diusulkan

```
001_initial_schema.sql
002_reference_masters.sql
003_import_batches_kind.sql
004_z_auth_sessions.sql
005_uji_import_preview_persistence.sql
006_uji_source_metadata.sql
007_uji_validation_version_width.sql
008_uji_audit_events.sql
009_audit_batch_reference.sql
010_uji_idempotency_stage.sql
011_audit_reason_codes.sql
```
`proposed/013_reconcile_idempotency_scope.sql` tetap di luar eksekusi sampai disetujui. `012` sengaja dikosongkan di kanonik karena PR #71 harus ditulis ulang forward-only, bukan menimpa `004`–`008`.

## 3. Conflict matrix 004–008

| Nomor | PR #77 | PR #71 | Dampak gabungan | Bukti |
| --- | --- | --- | --- | --- |
| 004 | `004_z_auth_sessions.sql` (tabel `auth_sessions`) | `004_audit_lineage.sql` (`audit_events`, UQ scope) | Objek berbeda, tetapi fingerprint reapply #71 sensitif terhadap perubahan #77 | S2/S5: `P0001 SRS49_AUDIT_SCHEMA_DRIFT` |
| 005 | `005_uji_import_preview_persistence.sql` (11 kolom `import_batches`) | `005_cutoff_time_nullable.sql` (`DROP NOT NULL` cutoff_time) | Keduanya dapat jalan, tetapi `cutoff_id` #77 mereferensi tabel yang dilonggarkan #71 | S2/S3 |
| 006 | `006_uji_source_metadata.sql` (`source_metadata`) | `006_import_staging_sources.sql` (`contract_version`, `source_hash`, `cutoff_id`, tanpa `IF NOT EXISTS`) | **Hard fail** `42701 column "contract_version" … already exists` | S2/S5 |
| 007 | `007_uji_validation_version_width.sql` | `007_audit_append_only_hardening.sql` | Gagal `P0001 SRS49_AUDIT_SCHEMA_DRIFT` setelah `008`/`011` #77 mengubah `audit_events` | S2/S5 |
| 008 | `008_uji_audit_events.sql` (`CREATE TABLE IF NOT EXISTS`) | `008_cutoff_uji_guards.sql` | Jika #71 lebih dulu, tabel bentuk #71 menang secara diam-diam; trigger/grant #77 tetap diterapkan | S3 |

Skenario dari review Dwi direproduksi ulang pada scratch DB terisolasi:
- **S1** (develop + #77): `PASS`, 11/11 file, 13 kolom `audit_events`.
- **S2** (#77 lalu #71): `004_audit_lineage` FAIL `P0001`, `006_import_staging_sources` FAIL `42701`, `007_audit_append_only_hardening` FAIL `P0001`; file lain lolos dalam savepoint.
- **S3** (#71 lalu #77): semua file lolos, tetapi `audit_events` berbentuk #71; insert gaya #77 FAIL `23502 null value in column "id"`, insert gaya #71 PASS. Kolom: `id, actor_id, warehouse_id, mode, batch_id, source_row_id, action, outcome, correlation_id, context_safe, created_at, reason_code`.
- **S5** (gabungan diurutkan nama file): sama dengan S2; berhenti praktis pada `006_import_staging_sources.sql`.

## 4. Existing-schema compatibility matrix

| Lingkungan | Skema aktual | Kompatibilitas |
| --- | --- | --- |
| `siris_uji` lokal (5432) | 11 baris ledger #77, hash sama dengan fresh install | Kompatibel dengan `scripts/migrate.mjs`; tidak ada drift |
| Scratch `siris_phase9_fresh_1796996066080` | Fresh 001–011, seed UJI, 21 tes PG PASS | Kompatibel |
#71 | Tabel `audit_events` tanpa default `id`, dengan `source_row_id` dan CHECK action 8 nilai | Tidak kompatibel dengan repository #77; perlu adapter/rewrite |
| `/private/tmp/siris-srs34` (port 55433) | Tidak dapat dihubungi (`ECONNREFUSED`) | `NOT VERIFIED`; tidak boleh disimpulkan dari `siris_uji` |
| Luthfi, Vassell, shared | Tidak ada akses ledger | `NOT VERIFIED` |

## 5. Contract ringkas

- **Audit kanonik (#77)**: `id UUID PRIMARY KEY DEFAULT uuid_generate_v4()`, `run_id`, `evidence_id`, tanpa `source_row_id`; `reason_code TEXT` nullable dengan CHECK 15 kode; `context_safe JSONB NOT NULL DEFAULT '{}'`; FK actor/warehouse `RESTRICT`; FK batch `SET NULL` di `008` lalu dihapus di `009`; trigger append-only row-level; action hanya CHECK panjang 1–64 sehingga legacy `IMPORT_*` diterima aplikasi.
- **Audit #71**: `id` tanpa default, `source_row_id`, composite FK scope `RESTRICT`, CHECK action 8 nilai, reason di `context_safe.reason_code`, fingerprint `SRS49_AUDIT_SCHEMA_DRIFT`.
- **Idempotency kanonik (#77)**: `UNIQUE (actor_id, action_type, idempotency_key)` dari `010`; `expires_at NOT NULL`; loop drop `010` tidak dibatasi nama; `actor_id` nullable sehingga duplikat NULL masih masuk; `proposed/013` menambah partial unique dan guard `NOT VALID`.
- **Idempotency #71**: `proposed/012` mensyaratkan global unique `idempotency_key`, kolom `request_hash`/`batch_id`, status `SUCCEEDED`, dan fingerprint yang bertabrakan dengan `010`/`013`.

## 6. Migration ownership map

| Pihak | Tanggung jawab |
| --- | --- |
| Dwi (`dwiraniameru-source`) | Pemilik skema; approval final urutan, filename, dan kontrak |
| Adam | Penjaga lineage #77, runner, ledger, dan paket bukti |
| Amel (`dwiraniameru-source` pada PR #71) | Implementasi non-SQL PR #71 dan adapter audit/idempotency setelah numbering disetujui; tidak menimpa cabangnya |
| Luthfi | Re-review backend dan kontrak API |
| Vassell | Re-review frontend |

## 7. Required forward-only changes (BELUM DISETUJUI)

1. Pertahankan `001`–`011` apa adanya; dilarang mengedit file yang sudah terpasang.
2. Tulis ulang isi #71 `004`–`008` sebagai migrasi baru di atas `011`. Kandidat penomoran: `012_import_commit_idempotency_forward.sql` (turunan `proposed/012`), `013_reconcile_idempotency_scope.sql` (usulan #77 yang sudah ada, masih menunggu approval), `014_audit_adapter_compatibility.sql` **hanya jika** diperlukan kolom tambahan, `015_idempotency_actor_guard.sql` untuk NULL actor. Nomor final wajib ditetapkan Dwi; `012` saat ini dipakai #71 dan `013` dipakai #77, keduanya belum dieksekusi.
3. Adapter audit di level aplikasi (satu abstraksi) menerjemahkan `context_safe.reason_code` → `reason_code`, menghilangkan penulisan `id` agar memakai default DB, dan memetakan `source_row_id` ke `context_safe.source_row_id` bila bukti harus dipertahankan. Tidak membuat tabel audit kedua.
4. Perbaikan NULL actor: `CHECK (actor_id IS NOT NULL) NOT VALID` plus `VALIDATE` setelah inventori baris lama, atau `UNIQUE NULLS NOT DISTINCT` jika disetujui Dwi.
5. Tidak ada eksekusi SQL sampai checkpoint `DB-001_SCHEMA_OWNER_APPROVAL_PACKAGE.md` disetujui.

## 8. Investigasi eksplisit

| Topik | Kesimpulan |
| --- | --- |
| 004–008 collision | Dua prefix yang sama dengan isi berbeda; konfirmasi S2/S3/S5 di atas |
| `audit_events` PK/default | #77 ada default `uuid_generate_v4()`; #71 tidak ada dan menyebabkan `23502` |
| `reason_code` vs `context_safe` | #77 kolom khusus + CHECK 15 kode; #71 nested JSON; keduanya tidak kompatibel tanpa adapter |
| Legacy `IMPORT_*` | Diterima #77 oleh CHECK panjang; ditolak CHECK 8 nilai #71 |
| `source_row_id`, `run_id`, `evidence_id` | `run_id`/`evidence_id` ada di #77; `source_row_id` hanya di #71 |
| FK delete behavior | #77: actor/warehouse `RESTRICT`, batch `SET NULL` lalu FK dihapus; #71: batch scope `RESTRICT` tetap bertahan pada S3 |
| Loop drop UNIQUE `010` | Menghapus semua UNIQUE tanpa filter nama, lalu menambah scope tertentu |
| `actor_id NULL` uniqueness | PostgreSQL memperlakukan NULL sebagai berbeda; probe membuktikan dua baris duplikat masuk |
| Checksum line ending | SHA-256 mentah; CRLF mengubah hash. `.gitattributes` rekursif ada di SHA backend; checkout CRLF simulation `NOT RUN` |
| 011/012/013 dan masa depan | `011` root sudah dipakai; `012` dipakai proposal #71; `013` dipakai proposal #77; future numbering harus dimulai di atasnya dengan keputusan Dwi |

## 9. Risiko dan recovery

- Risiko tertinggi: silent shape-winner pada S3 yang membuat kedua repository audit gagal. Mitigasi: fail-closed fingerprint atau rekonsiliasi eksplisit, bukan `CREATE TABLE IF NOT EXISTS` yang diam.
- Risiko ledger: backfill hash NULL tanpa verifikasi. Mitigasi: inventori hash historis sebelum promosi.
- Risiko migrasi gagal di tengah: runner sudah transaksional per file dan advisory lock; kegagalan tidak meninggalkan perubahan pada file tersebut.
- Recovery bersifat forward-only: tidak ada down-migration atau reset database. Jika kegagalan terjadi, hentikan promosi, pulihkan dari backup yang disetujui, lalu buat migrasi korektif baru dengan nomor di atas yang terakhir dipakai.
- Data preservation: tidak ada `DROP TABLE`, `TRUNCATE`, atau `DELETE FROM` pada tabel aplikasi di `001`–`011`; penghapusan hanya pada constraint yang terverifikasi (`003`, `008`, `009`, `010`).
