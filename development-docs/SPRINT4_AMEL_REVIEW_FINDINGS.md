# Sprint 4 — Pemetaan Temuan Review Database/Migrasi

Tanggal: 11 Desember 2026
Label mandat: Amel / database-migration
Review GitHub aktual: `dwiraniameru-source`, review `6295986646`, `CHANGES_REQUESTED`
`commit_id` review: `151de4e`; isi review meninjau `f761d07`
Base remediasi backend: `688af96`
HEAD remediasi lokal: `e3e614e`

Review database **tidak** diubah, tidak diselesaikan, dan tidak dianggap disetujui. Semua keputusan di bawah adalah analisis read-only yang menunggu PM.

## DB-001 — Konflik lineage migrasi

**Temuan:** rantai #77 dan #71 bertabrakan dua arah; `008` memakai `CREATE TABLE IF NOT EXISTS` sehingga dapat mempertahankan bentuk tabel yang salah.

**Bukti aktual review:**

- S2 gagal pada `004` dan `007` (`SRS49_AUDIT_SCHEMA_DRIFT`) serta `006` (`contract_version already exists`).
- S3 lolos file-nya, tetapi `audit_events` mempertahankan bentuk #71; INSERT gaya #77 gagal karena `id` tanpa default.
- S5 memiliki prefiks ganda dan `migrate.mjs` membaca urutan nama file.

**Keputusan:** PR #77 `001`–`011` adalah kandidat kanonik. PR #71 `004`–`008` dan `012` harus diganti melalui perubahan forward-only, bukan digabung. Tidak ada SQL baru dibuat.

**Bukti:** `DB-001_CANONICAL_MIGRATION_MAP.md`; pemeriksaan ledger lokal 11/11 hash cocok.

## DB-002 — `reason_code` versus `context_safe`

**Temuan:** #77 menyimpan alasan di kolom `reason_code`; #71 menyimpannya di `context_safe`; fingerprint #71 menghitung kolom, constraint, index, dan trigger sehingga berubah.

**Keputusan kandidat:**

- `reason_code` adalah lokasi kanonik.
- `context_safe` hanya untuk konteks aman, bukan sumber kebenaran alasan.
- Enam kode SRS-52 dipertahankan persis.
- `ACCESS_DENIED` dan `USER_CANCELLED` dipertahankan.
- Event legacy tidak dihapus.
- Fingerprint #71 harus disesuaikan secara eksplisit, bukan dianggap cocok.

**Bukti:** `DB-001_AUDIT_SCHEMA_CONTRACT.md`; `apps/api/src/audit/audit.repository.ts`; `011_audit_reason_codes.sql`.

## DB-003 — Tes PostgreSQL di CI

**Temuan:** pada review awal, 13 tes migrasi di-skip karena tidak ada service PostgreSQL.

**Kondisi saat ini pada `688af96`:** workflow sudah memakai `postgres:16.6`, `DATABASE_URL`, `DATABASE_MIGRATION_URL`, dan `SIRIS_REQUIRE_MIGRATION_TESTS=true`; kedua job CI sukses.

**Verifikasi lokal Phase 8:**

- PostgreSQL 18.6.
- `13/13` migrasi lulus.
- `2/2` tes route/idempotency opt-in lulus.
- Ledger tetap 11 baris; tidak ada migrasi baru diterapkan.

**Batas:** CI PostgreSQL 16.6 untuk HEAD `e3e614e` **NOT RUN** karena commit belum dipush. Tes lokal tidak boleh disebut sebagai CI 16.6.

## DB-004 — `actor_id` nullable pada uniqueness

**Temuan:** `010` menghapus semua UNIQUE lalu menambah `UNIQUE (actor_id, action_type, idempotency_key)`; `actor_id` masih nullable sehingga NULL dapat lolos uniqueness.

**Pemeriksaan data lokal:**

- 5 baris `idempotency_records`.
- 0 baris dengan `actor_id` NULL.
- 2 baris sudah kedaluwarsa.
- Tidak ada key global unik.

**Keputusan:** jangan tambah constraint sebelum data diperiksa. Kandidat forward-only adalah `CHECK (actor_id IS NOT NULL) NOT VALID` untuk baris baru, tanpa menghapus data. `UNIQUE NULLS NOT DISTINCT` boleh dipertimbangkan hanya setelah audit seluruh data dan persetujuan PM.

**Batas:** belum ada perubahan SQL atau constraint diterapkan.

## DB-005 — Checksum sensitif line ending

**Temuan:** content hash berbeda antara LF dan CRLF; `.gitattributes` lama hanya mencakup file root.

**Implementasi:** commit `e3e614e`.

- Aturan menjadi `database/migrations/**/*.sql text eol=lf`.
- `git check-attr eol` untuk `011` dan `proposed/013` = `lf`.
- Tes urutan migrasi memeriksa aturan dan byte CR.
- File migrasi yang sudah diterapkan tidak diubah.

**Batas:** checkout Windows nyata belum dijalankan; klaim hanya verifikasi atribut Git dan isi file.

## Status

- DB-001: audit selesai; implementasi menunggu PM.
- DB-002: kontrak kandidat selesai; implementasi menunggu PM.
- DB-003: CI tersedia; HEAD baru belum diuji CI.
- DB-004: analisis selesai; tidak ada constraint baru.
- DB-005: remediasi line ending selesai.

**Status keputusan: DB001_PM_APPROVAL_PENDING.**
