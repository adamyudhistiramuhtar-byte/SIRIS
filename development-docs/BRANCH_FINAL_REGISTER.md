# Branch Final Register — SIRIS (12 Desember 2026)

Total branch remote: **99**. Sumber: `git for-each-ref refs/remotes/origin`, `git rev-list --left-right --count origin/develop...<branch>`, dan pemetaan PR live.

| Klasifikasi | Jumlah |
| --- | --- |
| MERGED | 44 |
| READY_FOR_REVIEW | 24 |
| ACTIVE_BLOCKED/DRAFT | 27 |
| ACTIVE_CANDIDATE | 4 |

Tidak ada branch yang dihapus/di-rename. `MERGED` = sudah di develop atau PR-nya merged; `READY_FOR_REVIEW` = ada PR terbuka non-draft; `ACTIVE_BLOCKED/DRAFT` = PR draft/stacked; `ACTIVE_CANDIDATE` = punya commit unik tanpa PR terdeteksi; `NO_UNIQUE_COMMITS` = tidak ada commit unik terhadap develop (kandidat duplikat, tetap dipertahankan).

| Branch | Klasifikasi | PR | Jira | Ahead/Behind | Merged dev | Commit terakhir | Subjek |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `origin/fix/SRS-43-shutdown-failure` | MERGED | #21 (merged) | SRS-43 | 9/32 | no | 2026-11-20 | Perbaiki exit dan redaksi log kegagalan shutdown SRS-43 |
| `origin/feature/SRS-56-uji-impor` | MERGED | #32 (merged) | SRS-56 | 6/19 | no | 2026-11-24 | test(web): uji integrasi komponen impor dan laporan SRS-56 |
| `origin/fix/SRS-53-wizard-regression` | MERGED | #41 (merged) | SRS-53 | 6/19 | no | 2026-11-25 | fix(SRS-53): cegah progress terlambat, AbortError commit, da |
| `origin/fix/SRS-60-inbound-oracle-import` | MERGED | #42 (merged) | SRS-60 | 2/19 | no | 2026-11-25 | fix(SRS-60): gunakan ekstensi .js pada import inbound-oracle |
| `origin` | MERGED | — | — | 0/53 | yes | 2026-11-10 | Merge pull request #2 from adamyudhistiramuhtar-byte/chore/p |
| `origin/chore/project-foundation` | MERGED | #2 (merged) | — | 0/55 | yes | 2026-11-10 | chore(foundations): initialize SIRIS monorepo |
| `origin/chore/SRS-41-reconcile-main-develop` | MERGED | #4 (merged) | SRS-41 | 0/51 | yes | 2026-11-10 | style(SRS-41): rapikan whitespace pada scaffold |
| `origin/develop` | MERGED | #9 | — | 0/0 | yes | 2026-12-06 | Merge PR #40: enam metrik supplier traceable (SRS-24) |
| `origin/docs/SRS-36-permission-matrix` | MERGED | #19 (merged) | SRS-36 | 0/29 | yes | 2026-11-15 | docs(SRS-36): selaraskan kind F-01 dan akses UC-16 Productio |
| `origin/docs/SRS-37-source-contracts` | MERGED | #13 (merged) | SRS-37 | 0/44 | yes | 2026-11-12 | docs(SRS-37): tindak lanjuti review sumber mitra dan grain E |
| `origin/docs/SRS-40-technical-decisions` | MERGED | #5 (merged) | SRS-40 | 0/54 | yes | 2026-11-10 | docs(SRS-40): catat keputusan minimum yang disetujui |
| `origin/feature/auth-rbac` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/frontend-app-shell` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/shared-import-framework` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/SRS-24-supplier-metrics` | MERGED | #40 (merged) | SRS-24 | 0/15 | yes | 2026-11-25 | test(SRS-24): strengthen metric boundary regressions |
| `origin/feature/SRS-27-count-dto-repository` | MERGED | #38 (merged) | SRS-27 | 0/18 | yes | 2026-11-24 | feat(SRS-27): tambahkan kontrak DTO dan repository COUNT |
| `origin/feature/SRS-29-reconciliation-engine` | MERGED | #36 (merged) | SRS-29 | 0/18 | yes | 2026-11-24 | feat(SRS-29): tambahkan engine rekonsiliasi murni enam statu |
| `origin/feature/SRS-32-i-var-per-pasangan` | MERGED | #37 (merged) | SRS-32 | 0/18 | yes | 2026-11-24 | feat(SRS-32): tambahkan perhitungan I-VAR per pasangan valid |
| `origin/feature/SRS-42-vue-api-adapter` | MERGED | #10 (merged) | SRS-42 | 0/47 | yes | 2026-11-11 | fix(SRS-42): tangani konfigurasi API saat request |
| `origin/feature/SRS-44-database-migrations` | MERGED | #15 (merged) | SRS-44 | 0/29 | yes | 2026-11-13 | fix(SRS-44): validasi bentuk CHECK sebelum 003 menerima atau |
| `origin/feature/SRS-45-design-tokens-komponen-dasar` | MERGED | #12 (merged) | SRS-45 | 0/48 | yes | 2026-11-11 | test(SRS-45): tambahkan regression test propagasi klik BaseB |
| `origin/feature/SRS-46-role-routing` | MERGED | #24 (merged) | SRS-46 | 0/26 | yes | 2026-11-22 | fix(web): sembunyikan seksi pintasan Beranda yang kosong (SR |
| `origin/feature/SRS-63-izin-lintas-role-gudang` | MERGED | #31 (merged) | SRS-63 | 0/18 | yes | 2026-11-24 | test(web): uji izin lintas role dan gudang sisi klien (SRS-6 |
| `origin/feature/SRS-67-inbound-history-page` | MERGED | #56 (merged) | SRS-67 | 0/6 | yes | 2026-11-26 | feat(web): tambah halaman Riwayat Inbound UC-07 pada adapter |
| `origin/feature/SRS-71-kontras-a11y` | MERGED | #29 (merged) | SRS-71 | 0/18 | yes | 2026-11-24 | fix(web): perbaiki kontras menu aktif dan badge use case (SR |
| `origin/feature/SRS-83-preview-saldo-cutoff` | MERGED | #30 (merged) | SRS-83 | 0/18 | yes | 2026-11-24 | feat(web): komponen preview saldo dan cutoff impor stok (SRS |
| `origin/feature/uc-01-inbound-reference-import` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-02-supplier-commitment-import` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-03-receiving-import` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-04-inbound-exceptions` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-05-inbound-notices` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-06-wo-material-reference` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-07-inbound-history` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-08-supplier-metrics` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-09-stock-import` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-10-physical-count-import` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-11-stock-evidence` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-12-stock-reconciliation` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-13-reconciliation-history` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-14-inventory-metrics` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-15-audit-process` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/feature/uc-16-import-validation` | MERGED | — | — | 0/57 | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace |
| `origin/fix/design-token-line-ending` | MERGED | #16 (merged) | — | 0/33 | yes | 2026-11-12 | fix(web): toleransi CRLF/LF pada design-tokens.spec dan kunc |
| `origin/main` | MERGED | — | — | 0/53 | yes | 2026-11-10 | Merge pull request #2 from adamyudhistiramuhtar-byte/chore/p |
| `origin/feature/adam-sprint4-vertical-integration` | READY_FOR_REVIEW | #77 | — | 37/0 | no | 2026-12-10 | docs: catat tindak lanjut Jira SRS-52 |
| `origin/work/SRS-26-stock-support` | READY_FOR_REVIEW | #39 | SRS-26 | 28/19 | no | 2026-11-25 | Selaraskan paket STOCK dengan keputusan PM dan adapter paket |
| `origin/feature/SRS-50-staging-core` | READY_FOR_REVIEW | #27 | SRS-50 | 23/19 | no | 2026-11-24 | Lengkapi verifikasi browser dan screenshot empat role UJI |
| `origin/fix/SRS-43-log-boundary` | READY_FOR_REVIEW | #51 | SRS-43 | 17/32 | no | 2026-11-27 | Selaraskan tes kode kegagalan database aman |
| `origin/feature/SRS-43-express-service-error-contract` | READY_FOR_REVIEW | #18 | SRS-43 | 14/32 | no | 2026-11-26 | fix(SRS-43): remove credential-url scanner findings from poo |
| `origin/feature/SRS-53-import-wizard` | READY_FOR_REVIEW | #17 | SRS-53 | 11/0 | no | 2026-12-09 | fix(web): mitigasi sementara persiapan tidak pasti tanpa bat |
| `origin/qa/SRS-55-shutdown-postgres` | READY_FOR_REVIEW | #44 | SRS-55 | 11/32 | no | 2026-11-25 | Uji penutupan pool PostgreSQL aktif pada shutdown |
| `origin/fix/SRS-47-48-auth-scope` | READY_FOR_REVIEW | #69 | SRS-47 | 10/7 | no | 2026-12-07 | SRS-48: perkuat kontrak provenance scope dan regression test |
| `origin/feature/SRS-25-import-stock-page` | READY_FOR_REVIEW | #55 | SRS-25 | 8/7 | no | 2026-11-25 | Pasang halaman impor stok pada adapter fixture QTY AKHIR (SR |
| `origin/feature/SRS-47-48-51-auth-preview` | READY_FOR_REVIEW | #54 | SRS-47 | 8/7 | no | 2026-11-27 | fix(SRS-51): prevent preview issue collisions |
| `origin/docs/adam-decisions-20261122` | READY_FOR_REVIEW | #28 | — | 5/28 | no | 2026-11-24 | Catat keputusan lanjutan dan handoff dependency Adam |
| `origin/feature/SRS-34-business-validator` | READY_FOR_REVIEW | #70 | SRS-34 | 4/0 | no | 2026-12-08 | SRS-34: Bedakan asal diagnostic duplicate |
| `origin/fix/SRS-49-54-audit-trigger` | READY_FOR_REVIEW | #50 | SRS-49 | 4/28 | no | 2026-11-25 | Perkuat append-only dan pertahankan cause audit |
| `origin/feature/SRS-18` | READY_FOR_REVIEW | #58 | SRS-18 | 3/7 | no | 2026-12-07 | SRS-18: validasi komponen kalender, jam, dan offset pada eve |
| `origin/fix/SRS-18-event-calendar` | READY_FOR_REVIEW | #68 | SRS-18 | 3/7 | no | 2026-11-27 | Tolak tanggal kalender tidak sah pada janji supplier |
| `origin/work/SRS-60-uji-inbound-fixture` | READY_FOR_REVIEW | #35 | SRS-60 | 3/19 | no | 2026-11-25 | Tambah kasus PVT-16 data DOC-13 terpisah dan perbarui dokume |
| `origin/work/SRS-74-persiapan-uat` | READY_FOR_REVIEW | #34 | SRS-74 | 2/19 | no | 2026-11-25 | docs(SRS-74): pisahkan UAT-W langkah 4 dan 5 menjadi dua tah |
| `origin/work/SRS-80-laporan-keterlacakan` | READY_FOR_REVIEW | #33 | SRS-80 | 2/19 | no | 2026-11-28 | docs(SRS-80): perbarui laporan dengan status aktual dan 55 I |
| `origin/docs/SRS-79-manual-pengguna-draf` | READY_FOR_REVIEW | #57 | SRS-79 | 1/7 | no | 2026-11-26 | docs(SRS-79): tambah draf manual pengguna per use case sesua |
| `origin/feature/SRS-19-partial-receiving-close` | READY_FOR_REVIEW | #72 | SRS-19 | 1/0 | no | 2026-12-07 | SRS-19: implementasi penerimaan parsial dan penutup yang sah |
| `origin/feature/SRS-20-inbound-exception-evaluation` | READY_FOR_REVIEW | #73 | SRS-20 | 1/0 | no | 2026-12-07 | SRS-20: evaluasi exception inbound memisahkan overdue terbuk |
| `origin/feature/SRS-23-inbound-history-timeline` | READY_FOR_REVIEW | #74 | SRS-23 | 1/0 | no | 2026-12-07 | SRS-23: timeline riwayat inbound dengan lineage, filter, dan |
| `origin/feature/SRS-33-audit-process-trace` | READY_FOR_REVIEW | #75 | SRS-33 | 1/0 | no | 2026-12-07 | SRS-33: query interface audit proses dengan filter, paginati |
| `origin/qa/SRS-61-count-rekonsiliasi-ivar` | READY_FOR_REVIEW | #45 | SRS-61 | 1/7 | no | 2026-11-25 | Uji keluaran COUNT hingga metrik I-VAR |
| `origin/feature/SRS-52-commit-idempotency-fase-b` | ACTIVE_BLOCKED/DRAFT | #71 (draft) | SRS-52 | 45/7 | no | 2026-12-09 | docs(SRS-52): lengkapi rujukan nomor migrasi dan cek ulang b |
| `origin/fix/SRS-50-staging-hardening` | ACTIVE_BLOCKED/DRAFT | #52 (draft) | SRS-50 | 27/19 | no | 2026-11-25 | Uji pelepasan lock saat commit dan rollback |
| `origin/feature/SRS-38-cutoff-time-nullable` | ACTIVE_BLOCKED/DRAFT | #26 (draft) | SRS-38 | 21/19 | no | 2026-11-23 | Siapkan kandidat cutoff tanggal-saja dan pemulihan aman |
| `origin/integration/adam-20261121` | ACTIVE_BLOCKED/DRAFT | #23 (draft) | — | 20/19 | no | 2026-11-22 | Merge remote-tracking branch 'origin/develop' into integrati |
| `origin/feature/SRS-16-inbound-reference-ui` | ACTIVE_BLOCKED/DRAFT | #11 (draft) | SRS-16 | 12/7 | no | 2026-11-25 | Gabungkan routing develop dengan halaman inbound |
| `origin/docs/SRS-38-cutoff-evidence-identity` | ACTIVE_BLOCKED/DRAFT | #14 (draft) | SRS-38 | 10/42 | no | 2026-12-08 | docs(SRS-38): rinci inventaris lingkungan 10234 dan recovery |
| `origin/docs/SRS-58-contract-matrix` | ACTIVE_BLOCKED/DRAFT | #20 (draft) | SRS-58 | 9/28 | no | 2026-12-06 | fix(SRS-58): konversi uji kontrak srs58.cjs ke ESM srs58.mjs |
| `origin/feature/SRS-28-evidence-core` | ACTIVE_BLOCKED/DRAFT | #53 (draft) | SRS-28 | 6/7 | no | 2026-12-07 | SRS-28 enforce XOR evidence targets |
| `origin/docs/SRS-35-source-baseline` | ACTIVE_BLOCKED/DRAFT | #3 (draft) | SRS-35 | 4/56 | no | 2026-11-25 | Catat pemulihan sumber baseline dan matriks uji |
| `origin/feature/SRS-31-fixture-api15` | ACTIVE_BLOCKED/DRAFT | #66 (draft) | SRS-31 | 3/7 | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re |
| `origin/feature/SRS-32-fixture-dto-metrik` | ACTIVE_BLOCKED/DRAFT | #60 (draft) | SRS-32 | 3/7 | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re |
| `origin/feature/SRS-49-54-audit-harness` | ACTIVE_BLOCKED/DRAFT | #22 (draft) | SRS-49 | 3/28 | no | 2026-11-21 | Jaga reapply dan tolak drift migrasi audit saat integrasi SR |
| `origin/feature/SRS-52-fixture-dto-commit-audit` | ACTIVE_BLOCKED/DRAFT | #61 (draft) | SRS-52 | 3/7 | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re |
| `origin/feature/SRS-62-modul-frontend-uc01-15` | ACTIVE_BLOCKED/DRAFT | #76 (draft) | SRS-62 | 3/0 | no | 2026-12-09 | fix(web): route UC-01 tidak ditimpa halaman status, koordina |
| `origin/feature/SRS-86-fixture-dto-rekonsiliasi` | ACTIVE_BLOCKED/DRAFT | #59 (draft) | SRS-86 | 3/7 | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re |
| `origin/feature/SRS-91-kerangka-i-repeat` | ACTIVE_BLOCKED/DRAFT | #67 (draft) | SRS-91 | 3/7 | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re |
| `origin/feature/SRS-30-retry-konteks-fake` | ACTIVE_BLOCKED/DRAFT | #64 (draft) | SRS-30 | 2/7 | no | 2026-11-26 | test(SRS-30): uji retry, konteks, dan versi run rekonsiliasi |
| `origin/feature/SRS-52-commit-idempotency` | ACTIVE_BLOCKED/DRAFT | #46 (draft) | SRS-52 | 2/7 | no | 2026-11-25 | feat(SRS-52): selaraskan Fase A dengan preview PR #54 |
| `origin/feature/SRS-87-konkurensi-replay-fake` | ACTIVE_BLOCKED/DRAFT | #65 (draft) | SRS-87 | 2/7 | no | 2026-11-26 | test(SRS-87): uji konkurensi dan replay rekonsiliasi dengan  |
| `origin/docs/sprint-1-team-assignment` | ACTIVE_BLOCKED/DRAFT | #6 (draft) | — | 1/56 | no | 2026-11-10 | docs(sprint-1): catat pembagian tugas tim |
| `origin/docs/SRS-39-inbound-metrics` | ACTIVE_BLOCKED/DRAFT | #7 (draft) | SRS-39 | 1/56 | no | 2026-11-10 | docs(SRS-39): catat kontrak inbound dan metrik |
| `origin/docs/SRS-55-verification-evidence` | ACTIVE_BLOCKED/DRAFT | #8 (draft) | SRS-55 | 1/56 | no | 2026-11-10 | docs(SRS-55): siapkan matriks bukti pengujian |
| `origin/feature/SRS-26-kontrak-schema-009` | ACTIVE_BLOCKED/DRAFT | #63 (draft) | SRS-26 | 1/7 | no | 2026-11-26 | docs(SRS-26): tambah draf kontrak schema 009 STOCK dan dukun |
| `origin/feature/SRS-27-count-commit-writer` | ACTIVE_BLOCKED/DRAFT | #48 (draft) | SRS-27 | 1/7 | no | 2026-11-25 | feat(SRS-27): tambahkan port penulisan commit COUNT dan kont |
| `origin/feature/SRS-29-reconciliation-service` | ACTIVE_BLOCKED/DRAFT | #47 (draft) | SRS-29 | 1/7 | no | 2026-11-25 | feat(SRS-29): bangun service rekonsiliasi di atas engine dan |
| `origin/feature/SRS-32-latest-run-metrics` | ACTIVE_BLOCKED/DRAFT | #49 (draft) | SRS-32 | 1/7 | no | 2026-11-25 | feat(SRS-32): pilih latest run COMMITTED dan hitung I-EXACT/ |
| `origin/feature/SRS-59-oracle-integritas-impor` | ACTIVE_BLOCKED/DRAFT | #62 (draft) | SRS-59 | 1/7 | no | 2026-11-26 | test(SRS-59): siapkan oracle dan matriks kasus integritas li |
| `origin/qa/staging-integrasi` | ACTIVE_CANDIDATE | — | — | 34/19 | no | 2026-11-25 | Uji pelepasan lock saat commit dan rollback |
| `origin/docs/SRS-43-runtime-evidence` | ACTIVE_CANDIDATE | #25 | SRS-43 | 11/32 | no | 2026-11-23 | Perbarui bukti runtime dan lokasi dokumentasi SRS-43 |
| `origin/feature/SRS-67-fixture-uc12-uc14` | ACTIVE_CANDIDATE | — | SRS-67 | 11/0 | no | 2026-12-09 | Merge remote-tracking branch 'origin/feature/SRS-86-fixture- |
| `origin/fix/SRS-24-metric-boundaries` | ACTIVE_CANDIDATE | #43 | SRS-24 | 1/18 | no | 2026-11-25 | fix(SRS-24): tolak expected negatif dan gunakan >= pada late |
