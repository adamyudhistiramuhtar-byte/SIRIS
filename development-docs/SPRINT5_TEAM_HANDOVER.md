# Sprint 5 Team Handover — SIRIS

Tanggal: 12 Desember 2026
Baseline: `017a8b1` (+ commit dokumentasi Phase 2)
Baca lebih dulu: `SPRINT4_FINAL_DELIVERY_REPORT.md`, `DEFECT_AND_BLOCKER_REGISTER.md`,
`REPOSITORY_FINAL_BASELINE.md`.

## 1. Kondisi awal Sprint 5 (jangan diulang)

- Repo sudah direkonsiliasi; **tidak perlu** discovery ulang.
- 6 commit sudah di remote; PR #77 CI hijau, menunggu review independen.
- DB lokal memakai role runtime least-privilege `siris_app`; suite 487 lulus, 0 gagal.
- Jangan reset database, jangan seed ulang akun, jangan terapkan migrasi `011/012`.

## 2. Prioritas kerja

| Prioritas | Pekerjaan | Owner | Dependency | Definition of Done |
| --- | --- | --- | --- | --- |
| 1 | Review & merge PR #77 | Reviewer + Adam | 3 reviewer, thread resolved | Approved + CI pada SHA merge + merged |
| 2 | Tutup DB-001 (migrasi PR #71) | Adam + Dwi | PMD-02/06 | Satu rantai migrasi disetujui; ledger konsisten |
| 3 | API-09 riwayat inbound (UC-07) | Luthfi | Kontrak API-09 | Endpoint + test + UI nyata |
| 4 | API-13/14/15 rekonsiliasi (UC-12/13) | Dwi | D-05/D-06 | Run/line tersimpan; endpoint + test |
| 5 | Sumber UC-04/05/06/11 | Adam + stakeholder | OD-06/CF-06, sumber WO, skema bukti | Requirement final + implementasi + test |
| 6 | DOMAIN-COMMIT + reason code #22 | Adam | Keputusan PM | Writer aktif, test transaksi, allowlist final |
| 7 | Filter periode/aktor + drift audit | Luthfi | Keputusan API owner | Kontrak DOC-09 selaras + test |
| 8 | Browser/AT verification 17 layar | QA/Vassell | Tooling/manual | Checklist PASS/FAIL terdokumentasi |
| 9 | Staging deploy + acceptance | Adam/DevOps | Otorisasi, host, secret | `STAGING_ACCEPTANCE_REPORT.md` PASS |

## 3. Keputusan yang harus diambil PM lebih dulu

1. Penomoran/ownership migrasi final vs PR #71.
2. D-05/D-06: skema `reconciliation_runs/lines` dan kebijakan latest run.
3. OD-06/CF-06 dan aturan prioritas notifikasi inbound.
4. Sumber Work Order otoritatif (UC-06).
5. Skema/izin bukti kartu stok (UC-11).
6. DOMAIN-COMMIT (DTO, replay, otorisasi) dan allowlist reason code #22.

## 4. Perintah kerja

```bash
npm ci
npm run db:migrate                 # role migrasi; review dulu
npm run db:provision-roles         # dry-run; --apply hanya dengan otorisasi
npm test
npm run test:integration
SIRIS_RUN_PG_IMPORT_TESTS=true npx vitest run tests/integration/import-preview.postgres.test.ts
npm run lint && npm run typecheck && npm run build
npm run check:repo && npm run tokens:check
```

## 5. Aturan yang tidak boleh dilanggar

- Jangan force push, reset DB, atau menghapus branch tanpa verifikasi.
- Jangan self-approve atau mengarang review/CI.
- Jangan mengaktifkan ACTUAL/SOURCE_REQUIRED writer tanpa keputusan.
- Jangan menerapkan migrasi `011/012` tanpa approval.
- Jangan menampilkan data/transaksi palsu sebagai operasional.
- Jangan menandai Done tanpa bukti acceptance.

## 6. Peta dokumen

| Kebutuhan | Dokumen |
| --- | --- |
| Status akhir & gate | `SPRINT4_FINAL_DELIVERY_REPORT.md` |
| Baseline & cara verifikasi | `REPOSITORY_FINAL_BASELINE.md` |
| Branch / PR | `BRANCH_FINAL_REGISTER.md`, `PR_FINAL_REGISTER.md` |
| Frontend / backend | `FRONTEND_COMPLETION_REPORT.md`, `BACKEND_COMPLETION_REPORT.md` |
| Database / role | `DATABASE_VERIFICATION_REPORT.md`, `DB_ROLE_PROVISIONING_SRS-44.md` |
| Test | `INTEGRATION_TEST_REPORT.md` |
| Staging | `STAGING_DEPLOYMENT_REPORT.md`, `STAGING_ACCEPTANCE_REPORT.md` |
| Defect/blocker | `DEFECT_AND_BLOCKER_REGISTER.md` |
| Keputusan PM | `SPRINT4_PM_DECISION_PACKAGE_2026-12-10.md`, `PM_DECISION_REGISTER.md` |
