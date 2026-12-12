# DB-001 — Peta Migrasi Kanonik (Kandidat)

Tanggal: 11 Desember 2026
Status: **DB001_AUDIT_COMPLETE / DB001_PM_APPROVAL_PENDING**
Sifat: read-only proposal. Tidak ada file migrasi `012`–`015` yang dibuat atau dijalankan.

## 1. Baseline kanonik

Rantai yang diusulkan tetap adalah `001`–`011` dari PR #77. File ini tidak boleh diedit karena sudah diterapkan pada `siris_uji`.

| File | SHA-256 (12 karakter awal) | Peran |
| --- | --- | --- |
| `001_initial_schema.sql` | `848195fff1a1` | Skema awal |
| `002_reference_masters.sql` | `da88ec593f51` | Master referensi |
| `003_import_batches_kind.sql` | `52c6a10b3bec` | Kind impor |
| `004_z_auth_sessions.sql` | `28aa504700e3` | Sesi autentikasi |
| `005_uji_import_preview_persistence.sql` | `9537e14b0416` | Preview persisten |
| `006_uji_source_metadata.sql` | `f3087f16737d` | Metadata sumber |
| `007_uji_validation_version_width.sql` | `82d78fa47b89` | Lebar versi validasi |
| `008_uji_audit_events.sql` | `c0dbb5d482ca` | Tabel audit kanonik |
| `009_audit_batch_reference.sql` | `b27490a6eef1` | Reference audit |
| `010_uji_idempotency_stage.sql` | `6da6a59a92f2` | Scope idempotency |
| `011_audit_reason_codes.sql` | `7809ce522e1a` | Reason code allowlist |

Ledger lokal: 11 baris, 11 file, 0 mismatch, file terakhir `011`, diterapkan `2026-12-11T06:34:53.610Z`.

## 2. Matriks konflik PR #71

| File #71 | Efek | Konflik | Disposisi |
| --- | --- | --- | --- |
| `004_audit_lineage.sql` | Membuat `audit_events` bentuk #71 | Bertabrakan dengan #77 `008`; `id` tanpa default; `source_row_id` | Tolak as-is; tulis ulang forward-only |
| `005_cutoff_time_nullable.sql` | Membuat `cutoff_time` nullable | Berbeda dari kontrak saat ini | Tunda |
| `006_import_staging_sources.sql` | Menambah `contract_version`, sumber, `import_source_files` | `contract_version` sudah ada | Tolak as-is |
| `007_audit_append_only_hardening.sql` | Fingerprint audit #71 | Fingerprint berubah karena kolom/constraint/trigger #77 | Tolak as-is |
| `008_cutoff_uji_guards.sql` | Guard cutoff | Bergantung pada cutoff nullable | Tunda |
| `012_import_commit_idempotency.sql` | `request_hash`/`batch_id`, mengasumsikan UNIQUE global | UNIQUE global sudah dihapus #77 `010` | Tolak as-is |

Kesimpulan: tidak ada urutan gabungan yang aman dengan menambahkan file #71 apa adanya. Prefiks `004`–`008` tidak boleh diduplikasi.

## 3. Kandidat urutan forward-only

| Kandidat | Efek skema | Dependensi | Status |
| --- | --- | --- | --- |
| `001`–`011` | Baseline #77 | Sudah diterapkan di `siris_uji` | Immutable |
| `012_audit_lineage_canonical.sql` | Rekonsiliasi audit: lineage, default ID, kolom/constraint, kompatibilitas action/reason, fail-closed shape | `008`, `009`, `011` | Usul; belum dibuat |
| `013_idempotency_actor_guard.sql` | Guard actor untuk baris baru dan verifikasi scope | `010` | Usul; belum dibuat |
| `014_import_commit_idempotency.sql` | `request_hash`/`batch_id`, tanpa UNIQUE global | `010`, `013` | Tunda |
| `015_cutoff_source_alignment.sql` | Nullable cutoff/source files/guards | `005`–`008` #77, keputusan PM | Tunda |

Nomor final harus disetujui PM sebelum ada file SQL. `proposed/013` yang ada sekarang tidak otomatis menjadi migrasi resmi.

## 4. Efek yang harus dibuktikan oleh `012`

1. `audit_events.id` memiliki default yang konsisten.
2. Kolom lineage yang dibutuhkan tersedia; baris historis tetap valid.
3. Shape table yang tidak kompatibel gagal tegas, bukan lolos karena `IF NOT EXISTS`.
4. Action `import.*` dan legacy `IMPORT_*` dapat ditulis/dibaca.
5. Enam reason code SRS-52 tetap persis.
6. Insert audit dari repository #77 dan repository #71 yang sudah disesuaikan berhasil.
7. `009` tidak lagi menyisakan FK batch yang menghalangi retensi audit.

## 5. Urutan pengujian minimum

- S1: `001`–`011` bersih.
- S2: S1 + file #71 versi baru (bukan file lama).
- S3: upgrade dari bentuk #71 yang didukung ke bentuk kanonik.
- S4: insert/read audit dari kedua repository.
- S5: urutan nama file di folder migrasi, tanpa duplikasi.
- S6: data historis, row audit tanpa `source_row_id`, dan actor NULL tetap dapat dibaca.

## 6. Larangan

- Jangan membuat `012`–`015` sebelum persetujuan.
- Jangan mengedit `001`–`011`.
- Jangan memakai `CREATE TABLE IF NOT EXISTS` untuk menutupi bentuk yang salah.
- Jangan menjalankan reset, drop, truncate, reseed, atau edit ledger.
