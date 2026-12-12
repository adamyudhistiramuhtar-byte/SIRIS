# Sprint 4 — PM Decision Register (Final)

Tanggal: 12 Desember 2026
Otoritas: Project Owner / PM (Adam) — keputusan pada Phase 4.
Baseline kode implementasi: `ae7dadd`
Status keseluruhan: **PM decisions recorded; implementation/verification terpisah per PMD.**

Legenda status implementasi: `PM_DECIDED`, `IMPLEMENTATION_IN_PROGRESS`, `IMPLEMENTED_PENDING_TEST`,
`IMPLEMENTED_VERIFIED`, `DEFERRED`, `BLOCKED`.

## Ringkasan

| PMD | Topik | Efektif | Status implementasi |
| --- | --- | --- | --- |
| PMD-01 | Riwayat INVALID | Sprint 4 | `IMPLEMENTED_VERIFIED` |
| PMD-02 | Baseline migrasi kanonik | Sprint 4 | `IMPLEMENTATION_IN_PROGRESS` |
| PMD-03 | Enam reason code audit | Sprint 4 | `IMPLEMENTED_VERIFIED` (review schema owner PENDING) |
| PMD-04 | Audit pembatalan | Sprint 4 | `IMPLEMENTED_VERIFIED` |
| PMD-05 | Penegakan mode UJI | Sprint 4 | `IMPLEMENTED_VERIFIED` |
| PMD-06 | Retensi issue validasi | Sprint 4 | `IMPLEMENTED_VERIFIED` |
| PMD-07 | Cutoff STOCK/COUNT | Sprint 5 | `PM_DECIDED` (backlog siap) |
| PMD-08 | Duplikat COUNT | Sebelum aktivasi COUNT | `PM_DECIDED` (backlog siap) |
| PMD-09 | Header/expiry idempotency | Rilis berikutnya | `PM_DECIDED` (backlog siap) |
| PMD-10 | State EXPIRED turunan | Dijadwalkan | `PM_DECIDED` (desain siap) |
| PMD-11 | Domain writer | Ditunda | `DEFERRED` |
| PMD-12 | UC-11/UC-13 | Ditunda | `DEFERRED` |

## PMD-01 — INVALID Batch History

- **Decision:** A — APPROVED. Status INVALID diturunkan dari `preview_state`.
- **Rationale:** Riwayat tidak boleh menampilkan preview INVALID sebagai PREVIEW_READY.
- **Effective sprint:** Sprint 4.
- **Requirement:** API-04/UC-01; konsistensi riwayat dan preview.
- **API:** `GET /imports` diselaraskan dengan `GET /imports/:batchId/preview`.
- **Code:** `apps/api/src/modules/imports/batch-status.ts:13`, `imports.routes.ts:176`,
  `apps/web/src/pages/inbound/UjiInboundImportPage.vue` (tipe + aksi).
- **Schema/migration:** Tidak ada perubahan skema (memakai `preview_state`).
- **Implementation status:** `IMPLEMENTED_VERIFIED`.
- **Test evidence:** `batch-status.test.ts` (pemetaan INVALID); PG opt-in
  `import-preview.postgres.test.ts:201` (riwayat `status='INVALID'`).
- **Review status:** PENDING (reviewer frontend/backend).
- **Remaining blocker:** Review independen PR #77.

## PMD-02 — Canonical Migration Baseline

- **Decision:** A — APPROVED. Migrasi `001`–`010` PR #77 adalah baseline Sprint 4 kanonik.
- **Rationale:** Satu lineage dan satu ledger mencegah drift/checksum ganda.
- **Effective sprint:** Sprint 4.
- **Requirement:** SRS-44; PMD-02.
- **API:** Tidak langsung.
- **Code/DB:** `database/migrations/011_audit_reason_codes.sql` (forward-only baru).
- **Schema/migration:** `001`–`010` tidak diubah; `011` aditif (nullable).
- **Implementation status:** `IMPLEMENTATION_IN_PROGRESS`.
- **Test evidence:** Ledger 11 baris + checksum; `migrations.test.ts` 13/13; laporan
  `SPRINT4_MIGRATION_GOVERNANCE_REPORT.md`.
- **Review status:** `CHANGES_REQUESTED` (schema owner, `dwiraniameru-source`,
  review `6295986646`).
- **Remaining blocker:** Blocker rantai migrasi #77/#71, `reason_code` vs
  `context_safe`, dan fingerprint audit. Rekonsiliasi harus forward-only dan
  disetujui schema owner; tidak ada operasi destruktif.

## PMD-03 — Audit Denial Reason Codes

- **Decision:** A — APPROVED. Tambahkan enam kode SRS-52 persis ke allowlist audit, legacy tetap.
- **Rationale:** Penolakan bisnis harus dapat difilter tanpa memutus kompatibilitas historis.
- **Effective sprint:** Sprint 4.
- **Requirement:** SRS-52; #22; UC-15.
- **API:** `GET /audit/events` (filter `reason_code`), event audit.
- **Code:** `audit.repository.ts:26-75`, `audit.routes.ts:14`, `imports.routes.ts:151`.
- **Schema/migration:** `011_audit_reason_codes.sql` — kolom `reason_code` nullable, CHECK
  (15 kode: 9 legacy + 6 SRS-52), indeks filter.
- **Implementation status:** `IMPLEMENTED_VERIFIED` (review schema owner PENDING).
- **Test evidence:** `audit-repository.test.ts` (6 kode + penolakan kode asing); probe DB
  transaksional: 6 kode tercatat & terquery, kode asing ditolak `23514`; migrasi tervalidasi.
- **Review status:** PENDING (`dwiraniameru-source`).
- **Remaining blocker:** Review independen allowlist #22 sebelum dianggap final.

## PMD-04 — Cancellation Audit

- **Decision:** A — APPROVED. `reason_code='USER_CANCELLED'`; teks bebas tidak masuk audit.
- **Rationale:** Mencegah data sensitif pada audit/log; mempertahankan kontrak request.
- **Effective sprint:** Sprint 4.
- **Requirement:** API-05; SRS-52.
- **API:** `POST /imports/:batchId/cancellation` (kontrak `reason` dipertahankan).
- **Code:** `imports.routes.ts:343` (sukses), `imports.routes.ts:367` (gagal/denied).
- **Schema/migration:** memakai `reason_code` dari PMD-03.
- **Implementation status:** `IMPLEMENTED_VERIFIED`.
- **Test evidence:** PG opt-in `import-preview.postgres.test.ts:279-289` — `reason_code`
  USER_CANCELLED, `context_safe` tanpa `reason`, teks bebas tidak tersimpan; non-owner
  `ACCESS_DENIED`; filter audit berfungsi.
- **Review status:** PENDING (backend/security reviewer).
- **Remaining blocker:** Review independen PR #77.

## PMD-05 — UJI-only Mode Enforcement

- **Decision:** A — APPROVED. Validate/preview/cancel menolak ACTUAL dengan `422 MODE_NOT_ENABLED`;
  commit tetap menolak ACTUAL.
- **Rationale:** Defense-in-depth bila baris ACTUAL pernah ada.
- **Effective sprint:** Sprint 4.
- **Requirement:** PM-006; UC-01/02/03.
- **API:** `POST .../validation`, `GET .../preview`, `POST .../cancellation`.
- **Code:** `import-preview.service.ts:122,236`, `imports.routes.ts:311`,
  `domain-commit.ts:71` (sudah ada).
- **Schema/migration:** Tidak ada perubahan skema.
- **Implementation status:** `IMPLEMENTED_VERIFIED`.
- **Test evidence:** PG opt-in `import-preview.postgres.test.ts:211` — ACTUAL ditolak 422
  pada tiga endpoint; operasi UJI tetap lulus.
- **Review status:** PENDING (backend reviewer).
- **Remaining blocker:** Review independen PR #77.

## PMD-06 — Validation Issue Retention

- **Decision:** A — APPROVED. Hanya hasil validasi terbaru; tanpa skema attempt/version.
- **Rationale:** Sesuai baseline Sprint 4; audit tetap menyimpan jejak percobaan.
- **Effective sprint:** Sprint 4.
- **Requirement:** SRS-52 butir 1.
- **API:** `POST .../validation`, `GET .../preview`.
- **Code:** `import-preview.service.ts:172` (DELETE lalu INSERT hasil terbaru).
- **Schema/migration:** Tidak ada perubahan.
- **Implementation status:** `IMPLEMENTED_VERIFIED`.
- **Test evidence:** PG opt-in `import-preview.postgres.test.ts:191` — jumlah `validation_issues`
  sama dengan hasil terbaru dan audit `import.validate` tetap 2 (tidak terhapus).
- **Review status:** PENDING (backend/database reviewer).
- **Remaining blocker:** Review independen PR #77.

## PMD-07 — Missing STOCK/COUNT Cutoff

- **Decision:** A — APPROVED, efektif Sprint 5. Gunakan `INVALID_METADATA` (setelah verifikasi rujukan).
- **Rationale:** Missing cutoff bukan INVALID_FILE.
- **Effective sprint:** Sprint 5.
- **Requirement:** DOC-08 katalog; SRS-27.
- **API/code/schema:** Belum diubah pada Sprint 4.
- **Implementation status:** `PM_DECIDED`; backlog di `SPRINT4_PM_DECISION_TRACEABILITY.md`.
- **Test evidence:** Belum ada (di luar Sprint 4).
- **Review status:** N/A.
- **Remaining blocker:** Verifikasi rujukan otoritatif + implementasi Sprint 5.

## PMD-08 — Duplicate COUNT

- **Decision:** A — APPROVED sebelum aktivasi COUNT writer.
- **Rationale:** Duplikat harus memblokir sebelum write domain.
- **Effective sprint:** Sebelum aktivasi COUNT.
- **Code/schema:** Belum diubah; COUNT writer tetap `SOURCE_REQUIRED`.
- **Implementation status:** `PM_DECIDED`; desain backlog siap.
- **Remaining blocker:** Definisi business key COUNT disetujui + writer belum aktif.

## PMD-09 — Idempotency Header and Expiry

- **Decision:** A — APPROVED untuk rilis berikutnya.
- **Rationale:** Header wajib dan expiry diperiksa sebelum replay.
- **Effective sprint:** Rilis berikutnya.
- **Code:** Belum diubah (kontrak Sprint 4 dipertahankan).
- **Implementation status:** `PM_DECIDED`; backlog siap.
- **Remaining blocker:** Versi kontrak API berikutnya + OD-08 retention.

## PMD-10 — Preview EXPIRED State

- **Decision:** A — APPROVED. EXPIRED sebagai state turunan API.
- **Rationale:** Riwayat tidak boleh menampilkan PREVIEW_READY untuk preview kedaluwarsa.
- **Effective sprint:** Dijadwalkan (desain disiapkan pada Phase 4).
- **Code/schema:** Belum diubah; tanpa state DB/CHECK baru.
- **Implementation status:** `PM_DECIDED`; desain + test backlog siap.
- **Remaining blocker:** Implementasi terjadwal; memerlukan perubahan pemetaan riwayat
  dan tipe API (tanpa skema).

## PMD-11 — Domain Commit Writers

- **Decision:** DEFERRED. Kelima writer tetap `SOURCE_REQUIRED`.
- **Implementation status:** `DEFERRED`; fail-closed dipertahankan; ACTUAL nonaktif.
- **Remaining blocker:** Keputusan per kind + sumber otoritatif (lihat `PM_DECISION_REGISTER.md`).

## PMD-12 — UC-11 and UC-13

- **Decision:** DEFERRED. UC-11/UC-13 tetap `SOURCE_BLOCKED`.
- **Implementation status:** `DEFERRED`; tidak ada tabel/bukti fiktif.
- **Remaining blocker:** Sumber bukti stok dan riwayat rekonsiliasi (PM-008/PM-009).
