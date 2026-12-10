# Rekonsiliasi PR #77 dan Jira — Sprint 4

- Tanggal: 2026-12-10
- PR: #77 `Sprint 4: Vertical Integration, Backend Foundation & Frontend Improvements`
- Source: `feature/adam-sprint4-vertical-integration`
- Target: `develop`
- Head terverifikasi: `7ff0e12` (riwayat awal rekonsiliasi memakai `19635ca`)
- Jira cloud: `4a011f0c-8630-4a56-8321-2138141cc822`
- Project: `SRS`

## Status GitHub

- PR #77: OPEN, bukan draft, belum merged.
- Commit di atas `develop`: 33 (`cf83dc4..19635ca`).
- File berubah: 125.
- Reviewer diminta: `Yunaaaaa13`, `dwiraniameru-source`, `vassellenha`.
- Belum ada review submission.
- CI `19635ca`: `application-ci` dan `repository-checks` completed success.
- CI `5b8a2b9`: `application-ci` failure karena regresi watcher frontend; diperbaiki pada `19635ca`.
- Tidak ada PR duplikat; PR yang ada untuk branch ini adalah #77.
- Tidak ada approval, auto-merge, atau merge yang dilakukan.

## Inventaris Jira

Hasil verifikasi live: 108 issue, terdiri dari 12 Epic, 19 Story, 47 Task, dan 30 Subtask.

| Status | Jumlah |
|---|---|
| In Progress | 45 |
| To Do | 41 |
| In Review | 14 |
| Done | 8 |

Epic `SRS-4`–`SRS-15` terverifikasi. Anak langsung per epic berhasil dipetakan melalui JQL `parent = SRS-<n>` (66 Story/Task); 30 Subtask tetap berada di bawah Story/Task masing-masing.

## Matriks Keterlacakan

| Jira Issue | Epic | UC | Status Jira | Implementation Evidence | PR | Remaining Work |
|---|---|---|---|---|---|---|
| SRS-16 | SRS-7 | UC-01 | In Progress | Staging EXPECTED, validation, preview, resume batch, UI UC-01 | #77 | Review independen; Sprint 5 E2E/PostgreSQL; sumber mitra final |
| SRS-25 | SRS-10 | UC-09 | In Review | Preview saldo stok, cutoff STOCK, `StockBalancePreview` | #77 | Review Vassell; verifikasi Sprint 5; koordinasi co-owned |
| SRS-34 | SRS-6 | UC-16 / lintas impor | To Do | Validasi lima jenis, bridge, preview tersimpan | #77 | Review backend; test validasi Sprint 5; status Jira belum berubah |
| SRS-43 | SRS-4 | Lintas | In Review | Kontrak error, origin/CORS, batas log | #77 | Review backend; security test Sprint 5 |
| SRS-47 | SRS-5 | Lintas | In Progress | Sesi server-side, rotasi login, cookie/CSRF | #77 | Review Yunaaaaa13; rate limit PM decision |
| SRS-48 | SRS-5 | Lintas | In Progress | Otorisasi role/warehouse/objek, owner-only 404, audit DENIED | #77 | Review Yunaaaaa13; cross-warehouse test Sprint 5 |
| SRS-49 | SRS-12 | UC-15 | In Progress | Audit `import.*`, legacy compatibility, DENIED/FAILURE, audit route | #77 | Review backend; audit integrity test Sprint 5 |
| SRS-50 | SRS-6 | UC-01/02/03/09/10 | In Progress | Staging, normalisasi, cutoff lock | #77 | Review backend; PostgreSQL test Sprint 5 |
| SRS-52 | SRS-6 | Lintas impor | In Progress | Idempotency stage, replay, commit fail-closed, guard preview INVALID | #77 | Review dwira; keputusan six denial codes; domain commit tetap freeze |
| SRS-53 | SRS-13 | UC-01/02/03/09/10 | In Review | Alur impor bersama, komponen upload/validasi | #77 | Review Vassell; komponen/a11y test Sprint 5 |
| SRS-24 | SRS-9 | UC-08 | In Progress | Metrik supplier dan I-VAR via API UJI | #77 | Verifikasi Sprint 5 |
| SRS-29 | SRS-11 | UC-12 | In Progress | Pratinjau rekonsiliasi baca-saja | #77 | Verifikasi Sprint 5 |
| SRS-32 | SRS-11 | UC-14 | In Progress | Metrik persediaan dari pasangan valid | #77 | Verifikasi Sprint 5 |

## Selisih Status dan Catatan

- Implementasi tersedia di branch/PR bukan alasan untuk memindahkan issue ke Done. Tidak ada transisi status massal.
- SRS-25, SRS-43, dan SRS-53 berstatus In Review di Jira; PR #77 memuat pekerjaan terkait, tetapi review independen PR tetap belum selesai.
- SRS-34 masih To Do meskipun implementasi validasi tersedia; status tidak diubah karena verifikasi Sprint 5 belum dilakukan.
- SRS-52 dimiliki dwira; perubahan idempotency pada PR #77 perlu direview oleh pemilik area sebelum approval.
- UC-04/05/06/11/13 tetap `SOURCE_BLOCKED`; tidak ada issue yang dibuat atau ditutup untuk menutupi blocker.

## Komentar Jira

- SRS-16: komentar progres `10391` — PR #77, head `a715568`, CI hijau pada `19635ca`, reviewer independen, testing deferred.
- SRS-52: komentar review `10392` — perbaikan idempotency/cutoff/audit/preview guard, reviewer database/schema, domain commit tetap freeze.
- SRS-52: tindak lanjut `10393` — pertanyaan `10390` dipetakan ke paket keputusan PM; belum ada keputusan baru; head `84c7d91`; CI `7ff0e12` hijau; review GitHub #77 masih 0.
- Tidak ada transisi status, perubahan assignee, atau klaim Done.

## Pembaruan Live — 2026-12-10 13:16 WIB

### GitHub PR #77

- Head: `7ff0e12de1763f7cae88ca16b71d989bee52fc0a`; base: `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47` (`develop`).
- State: OPEN, bukan draft, belum merged; `mergeable=true`, `mergeable_state=blocked`.
- Commit di atas `develop`: 35; file berubah: 126.
- Reviewer diminta: `Yunaaaaa13`, `dwiraniameru-source`, `vassellenha`.
- Review submitted: 0. Review comments inline: 0. Komentar top-level PR: 0.
- CI pada head: `application-ci` dan `repository-checks` completed success (metadata eksternal, bukan test Sprint 5).
- Local/remote: `0/0`; empat file untracked historis tetap tidak disentuh.
- Tidak ada approval, merge, auto-merge, atau review APPROVE dari penulis.

### Jira Live

- Total 108 issue: 12 Epic, 19 Story, 47 Task, 30 Subtask.
- Status: 45 In Progress, 41 To Do, 14 In Review, 8 Done.
- Assignee: Adam 37, Luthfi 34, Vassell 19, Dwi 18.
- Epic dan anak langsung terverifikasi ulang; 66 Story/Task terpetakan, 30 Subtask berada di bawah Story/Task.
- Tidak ada transisi status, perubahan assignee, atau issue baru pada pembaruan ini.

### Feedback Review yang Masuk

Belum ada review GitHub untuk #77. Feedback konkret berasal dari Jira dan review PR terkait:

| Sumber | Finding | Severity | Disposisi |
|---|---|---|---|
| SRS-52 `10390` butir 1 | Tabrakan migrasi 004–008, baseline ganda, risiko drift/ledger, `validation_issues` dihapus saat validasi ulang | High | PM DECISION — lihat PMD-02/PMD-06 |
| SRS-52 `10390` butir 2 | Allowlist enam reason code SRS-52, kompatibilitas legacy, CHECK action | High | PM DECISION — PMD-03 |
| SRS-52 `10390` butir 3 | API-01 header opsional, replay tidak memeriksa `expires_at`, retensi OD-08 | Medium | PM DECISION — PMD-09 |
| SRS-52 `10390` butir 4 | Batch preview INVALID dapat terbaca `PREVIEW_READY` pada riwayat | High | PM DECISION — PMD-01; commit tetap ditahan guard |
| SRS-52 `10390` butir 5 | API-05 `BATCH_STATE_INVALID` vs `STATE_CONFLICT`; teks reason bebas masuk audit | Medium | PM DECISION — PMD-04 |
| SRS-52 `10390` butir 6 | `findOwnedBatch` tanpa filter mode; ACTUAL hanya ditolak di commit | Medium | PM DECISION — PMD-05; tidak ada jalur create ACTUAL |
| SRS-52 `10390` butir 7 | Data preview lama belum diverifikasi runtime | Informational | PENDING VERIFICATION — Sprint 5 |
| SRS-52 `10390` butir 8 | EXPIRED belum ada di state/CHECK; housekeeping belum ada | Medium | PM DECISION — PMD-10 |
| PR #70 review `dwiraniameru-source` | `INVALID_FILE` untuk cutoff STOCK/COUNT vs `INVALID_METADATA` | Medium | PM DECISION — PMD-07; tes eksisting mengharapkan `INVALID_FILE` |
| PR #70 review `dwiraniameru-source` | Duplikat COUNT warning vs UNIQUE commit | High sebelum commit | PM DECISION — PMD-08 |
| PR #70 review `dwiraniameru-source` | `is_counted: null` dan konversi Boolean | Low | PENDING VERIFICATION — Sprint 5 |
| PR #70 review `dwiraniameru-source` | Fingerprint validasi vs preview | Medium | REPLY — fungsi fingerprint sudah disatukan di `import-validation/fingerprint.ts` |
| PR #70 review `dwiraniameru-source` | Workbench membaca fixture saat startup | Medium | N/A pada #77 — modul workbench tidak ada di branch ini |
| PR #70 review `dwiraniameru-source` | Regresi route UC-07 | High | REPLY — #77 masih memakai `InboundHistoryPage` pada route histori |

Catatan: review #70 adalah review PR terkait, bukan review resmi PR #77. Temuan yang relevan tetap dicatat karena #77 memuat kode validator yang sama.

### Koordinasi PR Terbuka

Overlap file dengan #77 (berdasarkan daftar file GitHub):

| PR | Branch | Overlap | Risiko |
|---|---|---|---|
| #71 | `feature/SRS-52-commit-idempotency-fase-b` | 11 file | Migrasi/audit/staging; stacked di `bbc66f2`; draft |
| #70 | `feature/SRS-34-business-validator` | 19 file | Validator dan test; PR terpisah untuk kode yang juga ada di #77 |
| #55 | `feature/SRS-25-import-stock-page` | 5 file | `AppShell.vue`, router, halaman stok; milik Vassell |
| #76 | `feature/SRS-62-modul-frontend-uc01-15` | 1 file | `router/index.ts`; draft |
| #11 | `feature/SRS-16-inbound-reference-ui` | 1 file | `router/index.ts`; dirty |
| #54 | `feature/SRS-47-48-51-auth-preview` | 1 file | `session-context.ts` |
| #52 | `fix/SRS-50-staging-hardening` | 1 file | `staging-contract.ts` |
| #51 | `fix/SRS-43-log-boundary` | 1 file | `pool.ts` |

Tidak ada file bersama yang diubah pada pembaruan ini. Perubahan lanjutan pada `AppShell.vue` atau `router/index.ts` harus dikoordinasikan dengan Vassell/#55/#76 terlebih dahulu.

### Dokumen Baru

- `SPRINT4_PM_DECISION_PACKAGE_2026-12-10.md` — 12 paket keputusan (PMD-01 sampai PMD-12).
- `SPRINT5_TESTING_HANDOFF_2026-12-10.md` — entry/exit criteria, urutan TST-01–TST-16, bukti, dan blocker.

### Batas Verifikasi

- Tidak ada unit/integration/PostgreSQL/E2E/security/regression/UAT yang dijalankan.
- Tidak ada test file yang diubah.
- CI `7ff0e12` adalah metadata workflow eksternal.
- Tidak ada perubahan schema, migration, API contract, atau writer domain.

## Tindakan yang Tidak Dilakukan

- Tidak mengubah acceptance criteria.
- Tidak menandai Done.
- Tidak mengubah assignee.
- Tidak membuat issue baru.
- Tidak melakukan merge, approval, atau auto-merge.
- Tidak menjalankan test suite pada Sprint 4.
