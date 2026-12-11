# Sprint 4 — Migration Governance Report

Tanggal: 12 Desember 2026
Baseline: `ae7dadd`
Database UJI lokal: PostgreSQL 18.6, database `siris_uji`.

> Status Phase 5 terbaru: lihat `SPRINT4_MIGRATION_GOVERNANCE_FINAL.md` dan
> `SPRINT4_MIGRATION_COLLISION_AUDIT.md` (hasil renumber `proposed/013`).

## 1. Keputusan

PMD-02 A: migrasi `001`–`010` dari PR #77 adalah **baseline kanonik**. Satu lineage, satu ledger,
checksum dipertahankan. Perubahan baru harus forward-only; `011`/`012` tidak diterapkan tanpa
analisis kompatibilitas.

## 2. Inventaris read-only sebelum eksekusi

| Item | Hasil |
| --- | --- |
| Ledger | 10 baris `001`–`010` dengan `content_hash` |
| `audit_events` | 24 baris; belum ada kolom `reason_code`; 0 baris memiliki context reason |
| `idempotency_records` | UNIQUE `(actor_id, action_type, idempotency_key)` (hasil `010`) |
| Skema | 13 tabel, 14 FK, 13 PK, 7 unique, 20 check, 78 not-null, 27 indeks |

Checksum ledger (12 karakter awal):

| File | Hash |
| --- | --- |
| `001_initial_schema.sql` | `848195fff1a1` |
| `002_reference_masters.sql` | `da88ec593f51` |
| `003_import_batches_kind.sql` | `52c6a10b3bec` |
| `004_z_auth_sessions.sql` | `28aa504700e3` |
| `005_uji_import_preview_persistence.sql` | `9537e14b0416` |
| `006_uji_source_metadata.sql` | `f3087f16737d` |
| `007_uji_validation_version_width.sql` | `82d78fa47b89` |
| `008_uji_audit_events.sql` | `c0dbb5d482ca` |
| `009_audit_batch_reference.sql` | `b27490a6eef1` |
| `010_uji_idempotency_stage.sql` | `6da6a59a92f2` |

## 3. Konflik dengan PR #71

PR #71 (`feature/SRS-52-commit-idempotency-fase-b` = `3269cf7`) memiliki rantai berbeda:

| Nomor | Kanonik (PR #77) | PR #71 |
| --- | --- | --- |
| 004 | `004_z_auth_sessions` | `004_audit_lineage` |
| 005 | `005_uji_import_preview_persistence` | `005_cutoff_time_nullable` |
| 006 | `006_uji_source_metadata` | `006_import_staging_sources` |
| 007 | `007_uji_validation_version_width` | `007_audit_append_only_hardening` |
| 008 | `008_uji_audit_events` | `008_cutoff_uji_guards` |
| proposed | `proposed/013_reconcile_idempotency_scope` (dulu `011`) | `proposed/012_import_commit_idempotency` |
| recovery | — | `recovery/005_restore_cutoff_time_required` |

Konflik nyata:

1. **`audit_events` ganda.** Kanonik `008` memakai `CREATE TABLE IF NOT EXISTS` dengan kolom
   `run_id`, `evidence_id`, `batch_id` FK tunggal, dan CHECK panjang `action`. PR #71 `004`
   mendefinisikan `source_row_id`, FK komposit `(batch_id, warehouse_id, mode)`, dan allowlist
   `action` tertutup. Menggabungkan keduanya membuat skema bergantung urutan eksekusi.
2. **Idempotency.** Kanonik `010` menghapus UNIQUE global dan memakai
   `(actor_id, action_type, idempotency_key)`. `proposed/012` PR #71 mengasumsikan skema/kolom
   tambahan yang belum direkonsiliasi.
3. **Interleaving ledger.** Runner mengurutkan nama file; dua rantai `004`–`008` akan bercampur.

## 4. Migrasi baru `011` (forward-only, aditif, lineage-neutral)

`database/migrations/011_audit_reason_codes.sql`:

- menambah kolom `reason_code TEXT` nullable (baris historis tetap valid);
- CHECK `ck_audit_events_reason_code` berisi 15 kode (9 legacy + 6 SRS-52), ditambahkan
  `NOT VALID` lalu `VALIDATE`;
- indeks `idx_audit_events_reason_created` untuk filter;
- tidak mengubah `001`–`010`, tidak menghapus data, tidak memakai `DROP`/`TRUNCATE`.

Migrasi ini kompatibel dengan skema `audit_events` mana pun karena hanya menambah kolom nullable,
sehingga dapat menjadi bagian rekonsiliasi PR #71 di masa depan.

## 5. Eksekusi dan verifikasi

| Langkah | Hasil |
| --- | --- |
| `npm run db:migrate` | `APPLIED 011_audit_reason_codes.sql` |
| Ledger `011` | `7809ce522e1a` |
| Kolom | `reason_code text NULL` |
| Constraint | `ck_audit_events_reason_code`, `convalidated=true` |
| Indeks | `idx_audit_events_reason_created` |
| Baris historis | 24 baris tetap; `reason_code` 0 terisi |
| `migrations.test.ts` | 13/13 lulus (termasuk fresh/upgrade dalam transaksi) |

## 6. Rencana rekonsiliasi PR #71 (belum dieksekusi)

1. Review schema owner (`dwiraniameru-source`) atas `011` dan allowlist #22.
2. Rebase PR #71 ke `develop` kanonik; jangan mempertahankan `004`–`008` yang bertabrakan.
3. Terjemahkan delta PR #71 yang masih dibutuhkan menjadi **satu** migrasi forward-only baru
   (mis. `source_row_id`, FK komposit) setelah keputusan skema.
4. Jangan menerapkan `proposed/012` sampai idempotency dan skema audit disetujui.
5. Uji pada database isolasi baru (fresh install, upgrade legacy) sebelum staging.

## 7. Kesimpulan

- Baseline kanonik: **established dan terverifikasi**.
- Migrasi `011`: **applied & verified** pada UJI.
- Rekonsiliasi PR #71: **IMPLEMENTATION_IN_PROGRESS / BLOCKED** pada review schema owner.
- Tidak ada operasi destruktif; tidak ada database di-reset.
