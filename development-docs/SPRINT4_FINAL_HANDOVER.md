# Serah Terima Final Sprint 4

Tanggal: 11 Desember 2026 (diperbarui Phase 7)
Branch: `feature/adam-sprint4-vertical-integration`
Head kode/CI Phase 7: `2c10a37` (dokumen Phase 7 ditambahkan setelahnya)
Kode runtime terverifikasi: `fe1eee4`
PR: #77
Review: **`CHANGES_REQUESTED`**
Status: **`SPRINT4_PARTIAL_BLOCKED`**

## 1. Ringkasan

Sprint 4 terimplementasi dan terverifikasi secara lokal/CI untuk PMD-01,
PMD-03, PMD-04, PMD-05, dan PMD-06. Migrasi `001`–`011` terverifikasi.
Namun Sprint 4 **belum selesai**: review database berstatus
`CHANGES_REQUESTED`, PR #71 belum direkonsiliasi, dan staging belum
dideploy/diterima.

## 2. Status Ringkas

| Dimensi | Status |
| --- | --- |
| Implementasi | `IMPLEMENTED_VERIFIED` untuk PMD-01/03/04/05/06 |
| Review | `CHANGES_REQUESTED` (1 review, 0 approval) |
| PR #71 | `SCHEMA_RECONCILIATION_PENDING` (ditolak apa adanya) |
| Staging | `STAGING_PREPARED` |
| Acceptance | Tidak dijalankan |
| RC | Tidak diterbitkan |
| Sprint 4 | `SPRINT4_PARTIAL_BLOCKED` |

## 3. Bukti Utama

- Tes: 493 lulus, 1 skip; DB 18/18; PG opt-in 1/1.
- E2E lokal: 11/11; 0 pageerror, 0 failed request, 0 HTTP 5xx.
- Build: web `180e216704117ee6`; API `3b02e29ddab80133`.
- Migrasi: 11/11; ledger 11 baris; checksum 0 drift; audit append-only.
- Runtime: `siris_app`, non-superuser, CREATE ditolak `42501`.
- CI: `application-ci` dan `repository-checks` sukses pada `2c10a37`; tes
  migrasi berjalan dengan PostgreSQL 16.6.
- Review: 1 `CHANGES_REQUESTED` (`dwiraniameru-source`), 0 approval.

## 4. Keputusan yang Belum Ada

1. Penutupan `Request changes`: blocker rantai migrasi #77/#71 dan temuan
   `reason_code`/fingerprint.
2. Approval reviewer independen pada SHA kode terbaru.
3. Keputusan schema owner untuk PR #71 (`004`–`008`, `proposed/012`) dan tes
   upgrade #71.
4. Otorisasi PM untuk staging dan data UJI.
5. Keputusan auth UJI pada staging production-like.
6. Otorisasi batas impor/TTL staging, serta akses tulis GitHub untuk
   memperbarui deskripsi dan meminta re-review.

## 5. Langkah Berikutnya

1. Schema owner memutuskan rantai migrasi/fingerprint pada
   `SPRINT4_PR71_SCHEMA_DECISION.md`; jangan menerapkan `012`/`013` atau
   mengedit `008`/`010`.
2. Pemilik PR #71 menyiapkan migrasi pengganti forward-only dan tes S1/S3/S5
   serta INSERT kedua repository audit.
3. Maintainer dengan akses tulis memperbarui deskripsi PR dan meminta
   re-review; `Yunaaaaa13`/`vassellenha` diminta review memakai paket.
4. Setelah semua temuan ditutup dan approval ada, jalankan CI final.
5. Setelah review dan skema disetujui, provision staging dan deploy.
6. Jalankan acceptance staging; jangan memakai E2E lokal sebagai bukti staging.
7. Terbitkan RC hanya setelah gate `SPRINT4_RELEASE_CANDIDATE_REPORT.md`
   terpenuhi.

## 6. Perintah Penting

```bash
npm ci
npm run typecheck
npm run lint
npm test
SIRIS_RUN_PG_IMPORT_TESTS=true npx vitest run tests/integration/import-preview.postgres.test.ts
npx vitest run tests/integration/database
npm run build
npm run test:e2e        # butuh dev server + akun UJI
npm run db:migrate      # role owner, bukan runtime
bash deploy/staging-templates/preflight.sh
```

## 7. Berkas Kunci

| Kebutuhan | Lokasi |
| --- | --- |
| Bukti Phase 6 | `SPRINT4_PHASE6_EXECUTION_REPORT.md` |
| Bukti Phase 7 | `SPRINT4_PHASE7_EXECUTION_REPORT.md` |
| Penutupan review | `SPRINT4_INDEPENDENT_REVIEW_CLOSURE.md` |
| Keputusan skema | `SPRINT4_PR71_SCHEMA_DECISION.md` |
| Tata kelola PR | `SPRINT4_PR77_FINAL_GOVERNANCE.md` |
| Deskripsi PR | `SPRINT4_PR77_FINAL_DESCRIPTION.md` |
| Review historis Phase 6 | `SPRINT4_INDEPENDENT_REVIEW_FINAL.md` (superseded) |
| PR #71 | `SPRINT4_PR71_SCHEMA_RECONCILIATION.md` |
| Bukti rilis | `SPRINT4_RELEASE_EVIDENCE_FINAL.md` |
| Staging deploy | `SPRINT4_STAGING_DEPLOYMENT_REPORT.md` |
| Staging acceptance | `SPRINT4_STAGING_ACCEPTANCE_REPORT.md` |
| Paket review | `development-docs/review-packets/` |
| Template staging | `deploy/staging-templates/` |
| Migrasi | `database/migrations/` |
| Traceability PMD | `SPRINT4_PM_DECISION_TRACEABILITY_FINAL.md` |

## 8. Peringatan

- Jangan merge PR #77 tanpa approval dan check yang disyaratkan.
- Jangan menerapkan migrasi PR #71 sebelum schema owner menyetujui.
- Jangan menyebut staging deployed/accepted tanpa bukti staging nyata.
- Jangan memakai data atau kredensial production.
- Jangan memulai implementasi Sprint 5 dalam serah terima ini.

## 9. Riwayat Baseline

Serah terima Phase 3 sebelumnya mencatat baseline `2426da8`, 487 tes lulus,
E2E 11/11, build web `1f10eb2d…`/API `d1af914a…`, dan 0 review. Angka tersebut
bersifat historis; bukti Phase 7 di atas menggantikannya. Batasan historis
(PMD-11/12, UC-11/13, ACTUAL, staging) tetap berlaku.

## 10. Pernyataan

Serah terima ini menyatakan status apa adanya: pekerjaan teknis Sprint 4
terverifikasi, tetapi gate review, rekonsiliasi skema, dan staging belum
terpenuhi. Tidak ada approval, deployment, atau acceptance yang difabrikasi.
