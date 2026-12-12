# Migration Lineage Report — Phase 3

Tanggal: 12 Desember 2026
Baseline: `2426da8` (branch Sprint 4) vs PR #71
(`origin/feature/SRS-52-commit-idempotency-fase-b` = `3269cf7`).

## 1. Ringkasan

Terdapat **dua rantai migrasi paralel** setelah `003`. `001`–`003` identik (tidak ada diff).
Rantai `004`–`008` berbeda nama, isi, dan skema. Karena ledger migrasi memakai **nama file**,
menggabungkan kedua branch tanpa rekonsiliasi akan mengeksekusi campuran dua rantai dan berisiko
konflik/skema tidak konsisten. **Tidak ada migrasi `011`/`012` yang diterapkan.**

## 2. Perbandingan rantai

| Nomor | Branch ini (terpasang di `siris_uji`) | PR #71 (belum di-merge) |
| --- | --- | --- |
| 001–003 | identik | identik |
| 004 | `004_z_auth_sessions.sql` — `auth_sessions` | `004_audit_lineage.sql` — `audit_events` + constraint lineage |
| 005 | `005_uji_import_preview_persistence.sql` | `005_cutoff_time_nullable.sql` |
| 006 | `006_uji_source_metadata.sql` | `006_import_staging_sources.sql` |
| 007 | `007_uji_validation_version_width.sql` | `007_audit_append_only_hardening.sql` |
| 008 | `008_uji_audit_events.sql` — `audit_events` | `008_cutoff_uji_guards.sql` |
| 009 | `009_audit_batch_reference.sql` | — |
| 010 | `010_uji_idempotency_stage.sql` | — |
| proposed | `013_reconcile_idempotency_scope.sql` (dulu `011`) | `012_import_commit_idempotency.sql` |
| recovery | — | `recovery/005_restore_cutoff_time_required.sql` |

## 3. Konflik teknis konkret

### 3.1 `audit_events` didefinisikan dua kali dengan skema berbeda

| Aspek | Branch ini (`008`) | PR #71 (`004`) |
| --- | --- | --- |
| `id` default | `uuid_generate_v4()` | tanpa default |
| `source_row_id` | tidak ada | ada (+ FK komposit ke `staging_rows`) |
| `run_id`/`evidence_id` | ada | tidak ada |
| `action` | CHECK panjang 1–64 (mendukung legacy `IMPORT_*`) | CHECK allowlist aksi tertutup |
| FK `batch_id` | `REFERENCES import_batches ON DELETE SET NULL` | FK komposit ke `import_batches(id,warehouse_id,mode)` |

Karena branch ini memakai `CREATE TABLE IF NOT EXISTS`, urutan eksekusi menentukan skema yang
menang; query aplikasi yang mengharapkan kolom tertentu dapat gagal. Ini **bukan** konflik kosmetik.

### 3.2 Idempotency uniqueness

- `001` membuat `idempotency_key VARCHAR(128) UNIQUE`.
- `010` (branch ini) **menghapus** UNIQUE global dan menambah `UNIQUE (actor_id, action_type,
  idempotency_key)`.
- `proposed/012` PR #71 membutuhkan skema/kolom tambahan (`request_hash`, `batch_id`, status) dan
  diasumsikan kompatibel dengan UNIQUE global. Menggabungkan keduanya tanpa rekonsiliasi berisiko
  `ALTER` gagal atau replay lintas aktor berbeda perilaku.

### 3.3 Interleaving ledger

Runner mengurutkan nama file. Jika kedua branch digabung, urutan menjadi campuran
(`004_audit_lineage` → `004_z_auth_sessions` → `005_cutoff...` → `005_uji...`), sehingga asumsi
dependency antar-file (mis. `007` PR #71 membutuhkan `audit_events` dari `004` PR #71) dapat
bertabrakan dengan `008` branch ini.

## 4. Rekomendasi (belum dieksekusi; butuh keputusan PM)

1. Pilih **satu lineage** sebagai baseline resmi.
2. Jangan menyunting migrasi yang sudah diterapkan (`001`–`010` di `siris_uji`).
3. Buat **satu migrasi forward-only baru** yang merekonsiliasi skema `audit_events` dan idempotency
   sesuai keputusan PMD-02/06.
4. Uji pada database isolasi baru (fresh install, reapply, upgrade legacy) sebelum staging.
5. Setelah disetujui, baru pertimbangkan `011`/`012` sebagai bagian lineage resmi.

## 5. Bukti

- `git diff --stat origin/feature/SRS-52-commit-idempotency-fase-b -- database/migrations`
  (15 file, 218 insertions, 405 deletions).
- `git ls-tree` PR #71: `004_audit_lineage` … `008_cutoff_uji_guards`, `proposed/012`,
  `recovery/005`.
- Ledger `siris_uji`: 10 baris `001`–`010` (checksum SHA-256) — hanya rantai branch ini.
- `migrations.test.ts`: 13/13 lulus untuk rantai branch ini.

## 6. Kesimpulan

Migrasi **tidak boleh** digabung/diterapkan otomatis. Status: **BLOCKED** sampai keputusan lineage
dan rekonsiliasi forward-only disetujui.
