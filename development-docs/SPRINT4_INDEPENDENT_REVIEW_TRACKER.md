# Sprint 4 — Independent Review Tracker

Tanggal: 11 Desember 2026 (diperbarui Phase 7)
PR: #77 · Branch: `feature/adam-sprint4-vertical-integration`
Head kode terverifikasi: `fe1eee4` · Tip PR: `2c10a37`

> Status aktual: 1 review `CHANGES_REQUESTED` dari `dwiraniameru-source`;
> 0 approval. Dokumen rinci: `SPRINT4_INDEPENDENT_REVIEW_CLOSURE.md`.

## 1. Status GitHub aktual

| Field | Nilai |
| --- | --- |
| State | `open` (non-draft) |
| Mergeable | `true`, `mergeable_state=clean` |
| Commit / file | 60 / 197 (tip `2c10a37`) |
| Review terkirim | **1 — `CHANGES_REQUESTED`** |
| Komentar review | 0 |
| Reviewer diminta tersisa | `Yunaaaaa13`, `vassellenha` |
| CI `2c10a37` | `application-ci` success; `repository-checks` success |

Tidak ada approval yang dibuat/diklaim oleh agent. Agent tidak memiliki kredensial tulis GitHub;
review dan merge harus dilakukan reviewer manusia.

## 2. Reviewer packet

### Yunaaaaa13 — backend/API

- **Scope:** endpoint import, status riwayat, mode guard, audit reason code.
- **Files:** `apps/api/src/modules/imports/{batch-status.ts,imports.routes.ts,import-preview.service.ts}`,
  `apps/api/src/audit/audit.repository.ts`, `apps/api/src/modules/audit/audit.routes.ts`.
- **Checklist:**
  - `GET /imports` menurunkan INVALID dari `preview_state` (PMD-01).
  - Validate/preview/cancel menolak ACTUAL `422 MODE_NOT_ENABLED` (PMD-05).
  - Audit pembatalan memakai `USER_CANCELLED`, tanpa teks bebas (PMD-04).
  - Filter `reason_code` dan serialisasi (PMD-03).
  - Tidak ada perubahan kontrak di luar yang disetujui.
- **Command:** `npm run typecheck`, `npm run lint`, `npm test`,
  `SIRIS_RUN_PG_IMPORT_TESTS=true npx vitest run tests/integration/import-preview.postgres.test.ts`.

### dwiraniameru-source — database/schema

- **Scope:** migrasi `011`, allowlist #22, lineage, checksum.
- **Files:** `database/migrations/011_audit_reason_codes.sql`,
  `tests/integration/database/migrations.test.ts`, `SPRINT4_MIGRATION_GOVERNANCE_REPORT.md`.
- **Checklist:**
  - Forward-only, aditif, tanpa `DROP`/`TRUNCATE`; `001`–`010` tidak berubah.
  - CHECK mencakup 9 legacy + 6 SRS-52; `VALIDATE CONSTRAINT` lulus.
  - Baris historis tetap valid (nullable).
  - Kompatibel dengan rekonsiliasi PR #71.
- **Command:** `npm run db:migrate`, `npm test -- migrations`.

### vassellenha — frontend

- **Scope:** tipe dan aksi riwayat impor UJI.
- **Files:** `apps/web/src/pages/inbound/UjiInboundImportPage.vue`.
- **Checklist:**
  - Tipe `status` mencakup `INVALID`.
  - Batch INVALID dapat dibuka/direvalidasi.
  - Tombol aksi tidak menampilkan state palsu.
- **Command:** `npm test -- UjiInboundImportPage`, `npm run test:e2e` (lokal).

## 3. Findings

| ID | Sumber | Severity | Status |
| --- | --- | --- | --- |
| R-01 | `dwiraniameru-source` | Blocker | Rantai migrasi #77/#71; terbuka |
| R-02 | `dwiraniameru-source` | Tinggi | `reason_code`/`context_safe` + fingerprint; terbuka |
| R-03 | `dwiraniameru-source` | Sedang | CI tes migrasi skip; dikoreksi pada `2c10a37` |
| R-04 | `dwiraniameru-source` | Rendah | UNIQUE actor NULL; mitigasi proposal `013` |
| R-05 | `dwiraniameru-source` | Rendah | Line ending hash; selesai |

Temuan sudah masuk: klasifikasikan P0–P3, petakan ke file/requirement, perbaiki, tambah regresi,
lalu minta re-review. Jangan menyatakan approval tanpa bukti GitHub.

## 4. Gate merge

- [ ] ≥1 approval reviewer berwenang (backend + schema untuk perubahan ini).
- [ ] Semua thread review resolved.
- [ ] CI hijau pada SHA final yang akan di-merge.
- [ ] Tidak ada force-push/rewrite setelah review.

Sampai gate terpenuhi: **CHANGES_REQUESTED / NOT MERGEABLE BY POLICY**.
