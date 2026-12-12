# Sprint 4 — PM Decision Implementation Report

Tanggal: 12 Desember 2026
Baseline sebelum Phase 4: `0e3ed9d`; implementasi: `ae7dadd`; tip dokumentasi: `e129f70`.
CI: `application-ci` dan `repository-checks` **success** pada `ae7dadd` dan `e129f70`.

## 1. Ringkasan

PMD-01, PMD-03, PMD-04, PMD-05, dan PMD-06 diimplementasikan dan diverifikasi dengan unit test
serta PostgreSQL route test. PMD-02 menetapkan baseline kanonik dan menambahkan migrasi
forward-only `011`; rekonsiliasi eksekusi PR #71 menunggu review schema owner. PMD-07–PMD-10
disiapkan sebagai backlog sesuai batas sprint; PMD-11/PMD-12 tetap deferred.

## 2. Perubahan per PMD

### PMD-01 — INVALID history

- `batch-status.ts`: fungsi `toApiHistoryState(status, preview_state)`; `VALIDATED` + `INVALID`
  → `INVALID`, selain itu tetap `PREVIEW_READY`.
- `imports.routes.ts`: `GET /imports` memakai pemetaan baru.
- Frontend: tipe status riwayat + aksi membuka preview menerima `INVALID`.
- Tanpa perubahan skema.

### PMD-03 — reason codes

- `audit.repository.ts`: `LEGACY_AUDIT_REASON_CODES` (9) + `SRS52_DENIAL_REASON_CODES` (6) =
  `AUDIT_REASON_CODES` (15); validasi runtime; kolom `reason_code` pada insert.
- `audit.routes.ts`: filter `reason_code`, kolom pada respons.
- Migrasi `011_audit_reason_codes.sql`: kolom nullable, CHECK tervalidasi, indeks filter.
- Kode asing ditolak sebelum insert dan oleh CHECK (`23514`).

### PMD-04 — cancellation audit

- Sukses: `reason_code='USER_CANCELLED'`; `context_safe` tanpa `reason`.
- Gagal/denied: `reason_code` dari allowlist (`ACCESS_DENIED`, `MODE_NOT_ENABLED`, dll.);
  teks bebas tidak disimpan.
- Kontrak request `reason` dipertahankan; nilainya tidak dipakai audit/log.

### PMD-05 — UJI-only

- Validate, preview, dan cancel menolak baris ACTUAL dengan `422 MODE_NOT_ENABLED`.
- Domain commit tetap menolak ACTUAL (sudah ada).
- Tanpa perubahan skema; ACTUAL tetap nonaktif.

### PMD-06 — retensi issue

- Perilaku DELETE-lalu-INSERT hasil terbaru dipertahankan.
- Audit `import.validate` tetap append-only dan tidak dihapus saat revalidasi.

### PMD-02 + PMD-03 — migrasi

- Baseline `001`–`010` tidak diubah.
- `011_audit_reason_codes.sql` diterapkan pada UJI lokal; ledger dan checksum tercatat.
- Tidak ada reset/truncate/drop; 24 baris audit historis tetap `reason_code = NULL`.

## 3. Bukti verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | lulus |
| `npm run lint` | lulus |
| `npm test` | 490 lulus, 0 gagal, 1 skip |
| `migrations.test.ts` | 13/13 |
| PG opt-in `SIRIS_RUN_PG_IMPORT_TESTS=true` | 1/1 lulus |
| Probe DB enam reason code | 6 tercatat & terquery; kode asing `23514` |
| `npm run build` | lulus (JS 215,57 kB / gzip 68,96; CSS 38,89 / 7,84) |
| CI `ae7dadd` | `application-ci` success; `repository-checks` success |

## 4. Commit

| SHA | Pesan |
| --- | --- |
| `2dfc852` | `feat(db): tambahkan migrasi forward-only allowlist reason_code audit` |
| `c820b5d` | `feat(imports): selaraskan status INVALID, tegakkan mode UJI, dan redaksi audit pembatalan` |
| `ae7dadd` | `test(imports): tambah regresi PMD-01, PMD-03, PMD-04, PMD-05, dan PMD-06` |

## 5. Keterbatasan

- PG route test bersifat opt-in (butuh `SIRIS_RUN_PG_IMPORT_TESTS=true` + kredensial UJI).
- PMD-10 (`EXPIRED` pada riwayat) belum diimplementasikan; hanya desain/backlog.
- PMD-02 rekonsiliasi PR #71 belum dieksekusi (menunggu review schema owner).
- Review independen PR #77 masih 0; tidak ada approval yang diklaim.

## 6. Status akhir per PMD

`IMPLEMENTED_VERIFIED`: PMD-01, PMD-03, PMD-04, PMD-05, PMD-06.
`IMPLEMENTATION_IN_PROGRESS`: PMD-02.
`PM_DECIDED`: PMD-07, PMD-08, PMD-09, PMD-10.
`DEFERRED`: PMD-11, PMD-12.
