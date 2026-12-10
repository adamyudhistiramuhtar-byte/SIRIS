# PR Final Register — SIRIS (12 Desember 2026)

Sumber: GitHub REST API live (`GET /repos/adamyudhistiramuhtar-byte/SIRIS/pulls?state=all`), diambil 12 Des 2026. Total **77** PR.

| Klasifikasi | Jumlah |
| --- | --- |
| CLOSED_UNMERGED | 2 |
| DRAFT | 27 |
| MERGED | 23 |
| OPEN_REVIEW_PENDING | 15 |
| OPEN_STACKED | 10 |

Catatan: klasifikasi berbasis state/draft/base/merged. Review dan CI hanya diverifikasi untuk PR #77 (lihat bawah); PR lain belum diaudit thread-by-thread agar tidak melampaui rate limit API tanpa autentikasi. Tidak ada PR yang di-approve, di-merge, atau ditutup oleh agent.

## PR #77 — status kandidat Sprint 4 (live)

| Field | Nilai |
| --- | --- |
| Head SHA | `017a8b1455ee774936ef91a131ed308a41e8cf72` |
| Base | `develop` |
| State / draft / merged | open / false / belum |
| Commit / file berubah | 43 / 141 |
| Mergeable state | `clean` |
| Review terkirim | **0** (diminta: Yunaaaaa13, vassellenha, dwiraniameru-source) |
| CI pada head | application-ci: success; repository-checks: success |
| Komentar review / umum | 0 / 0 |

Disposisi: **REVIEW_PENDING**. CI hijau dan tidak ada konflik, tetapi belum ada review independen; agent **tidak** melakukan self-approve/merge.

## Register lengkap

| PR | Klasifikasi | Draft | Head → Base | Head SHA | Pemilik | Dibuat | Update | Merge | Judul |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| #77 | OPEN_REVIEW_PENDING | tidak | `feature/adam-sprint4-vertical-integration` → `develop` | `017a8b1` | adamyudhistiramuhtar-byte | 2026-12-08 | 2026-12-10 | — | Sprint 4: Vertical Integration, Backend Foundation & Frontend Improvements |
| #76 | DRAFT | ya | `feature/SRS-62-modul-frontend-uc01-15` → `develop` | `962de60` | vassellenha | 2026-12-08 | 2026-12-09 | — | feat(web): halaman status integrasi UC-01 sampai UC-15 (SRS-62) |
| #75 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-33-audit-process-trace` → `develop` | `e433707` | Yunaaaaa13 | 2026-12-07 | 2026-12-07 | — | [SRS-33] Query interface audit proses: filter, pagination, proyeksi aman |
| #74 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-23-inbound-history-timeline` → `develop` | `11e80d1` | Yunaaaaa13 | 2026-12-07 | 2026-12-07 | — | [SRS-23] Timeline riwayat inbound: lineage, filter, dan pagination keyset |
| #73 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-20-inbound-exception-evaluation` → `develop` | `ad8de3a` | Yunaaaaa13 | 2026-12-07 | 2026-12-07 | — | [SRS-20] Evaluasi exception inbound: overdue terbuka terpisah dari delay/mismatch final |
| #72 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-19-partial-receiving-close` → `develop` | `d7d6583` | Yunaaaaa13 | 2026-12-07 | 2026-12-07 | — | [SRS-19] Penerimaan parsial dan penutup sah |
| #71 | DRAFT | ya | `feature/SRS-52-commit-idempotency-fase-b` → `feature/SRS-52-commit-idempotency` | `3269cf7` | dwiraniameru-source | 2026-12-07 | 2026-12-09 | — | [SRS-52] Fase B adapter PostgreSQL dan migrasi PROPOSED 012 (stacked bbc66f2) |
| #70 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-34-business-validator` → `develop` | `b325362` | adamyudhistiramuhtar-byte | 2026-12-06 | 2026-12-08 | — | Feature/srs 34 business validator |
| #69 | OPEN_STACKED | tidak | `fix/SRS-47-48-auth-scope` → `feature/SRS-47-48-51-auth-preview` | `5d72776` | adamyudhistiramuhtar-byte | 2026-11-27 | 2026-12-08 | — | Tolak scope kosong dan bersihkan sesi setelah login gagal |
| #68 | OPEN_STACKED | tidak | `fix/SRS-18-event-calendar` → `feature/SRS-18` | `446deab` | adamyudhistiramuhtar-byte | 2026-11-27 | 2026-12-02 | — | Tolak tanggal kalender tidak sah pada janji supplier |
| #67 | DRAFT | ya | `feature/SRS-91-kerangka-i-repeat` → `develop` | `da5a2d9` | dwiraniameru-source | 2026-11-26 | 2026-12-09 | — | test(SRS-91): kerangka tes I-REPEAT tanpa angka hitungan |
| #66 | DRAFT | ya | `feature/SRS-31-fixture-api15` → `develop` | `909fe21` | dwiraniameru-source | 2026-11-26 | 2026-12-09 | — | test(SRS-31): fixture dan DTO daftar riwayat run API-15 |
| #65 | DRAFT | ya | `feature/SRS-87-konkurensi-replay-fake` → `feature/SRS-29-reconciliation-service` | `5f117bd` | dwiraniameru-source | 2026-11-26 | 2026-11-26 | — | test(SRS-87): konkurensi dan replay rekonsiliasi (fake, stacked #47) |
| #64 | DRAFT | ya | `feature/SRS-30-retry-konteks-fake` → `feature/SRS-29-reconciliation-service` | `69b1e48` | dwiraniameru-source | 2026-11-26 | 2026-11-26 | — | test(SRS-30): retry, konteks, dan versi run rekonsiliasi (fake, stacked #47) |
| #63 | DRAFT | ya | `feature/SRS-26-kontrak-schema-009` → `develop` | `8f2a4ce` | dwiraniameru-source | 2026-11-26 | 2026-11-26 | — | docs(SRS-26): draf kontrak schema 009 STOCK dan dukungan |
| #62 | DRAFT | ya | `feature/SRS-59-oracle-integritas-impor` → `develop` | `437f56f` | dwiraniameru-source | 2026-11-26 | 2026-11-26 | — | test(SRS-59): oracle dan matriks kasus integritas lima impor |
| #61 | DRAFT | ya | `feature/SRS-52-fixture-dto-commit-audit` → `develop` | `d1abf51` | dwiraniameru-source | 2026-11-26 | 2026-12-09 | — | feat(SRS-52): fixture dan DTO layar commit dan audit untuk SRS-67 |
| #60 | DRAFT | ya | `feature/SRS-32-fixture-dto-metrik` → `develop` | `7471bac` | dwiraniameru-source | 2026-11-26 | 2026-12-09 | — | feat(SRS-32): fixture dan DTO layar metrik persediaan untuk SRS-67 |
| #59 | DRAFT | ya | `feature/SRS-86-fixture-dto-rekonsiliasi` → `develop` | `fb07e66` | dwiraniameru-source | 2026-11-26 | 2026-12-09 | — | feat(SRS-86): fixture dan DTO layar rekonsiliasi untuk SRS-67 |
| #58 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-18` → `develop` | `2891a74` | Yunaaaaa13 | 2026-11-26 | 2026-12-07 | — | Feature/srs 18 |
| #57 | OPEN_REVIEW_PENDING | tidak | `docs/SRS-79-manual-pengguna-draf` → `develop` | `de8cd1e` | vassellenha | 2026-11-25 | 2026-11-27 | — | docs(SRS-79): tambah draf manual pengguna per use case sesuai status build |
| #56 | MERGED | tidak | `feature/SRS-67-inbound-history-page` → `develop` | `ea4eab0` | vassellenha | 2026-11-25 | 2026-12-06 | 2026-12-06 | feat(web): tambah halaman Riwayat Inbound UC-07 pada adapter fixture UJI (SRS-67) |
| #55 | OPEN_STACKED | tidak | `feature/SRS-25-import-stock-page` → `feature/SRS-53-import-wizard` | `1cfde82` | vassellenha | 2026-11-25 | 2026-12-06 | — | feat(web): pasang halaman impor stok pada adapter fixture QTY AKHIR (SRS-25) |
| #54 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-47-48-51-auth-preview` → `develop` | `6205dae` | Yunaaaaa13 | 2026-11-25 | 2026-11-27 | — | feat(SRS-47/48/51): fondasi session, authorization, dan validated preview |
| #53 | DRAFT | ya | `feature/SRS-28-evidence-core` → `develop` | `c60b00d` | adamyudhistiramuhtar-byte | 2026-11-25 | 2026-12-08 | — | Siapkan pemeriksaan awal evidence UJI (SRS-28) |
| #52 | DRAFT | ya | `fix/SRS-50-staging-hardening` → `feature/SRS-50-staging-core` | `ce37fb5` | adamyudhistiramuhtar-byte | 2026-11-25 | 2026-12-06 | — | Kandidat hardening staging dan cutoff UJI (SRS-50) |
| #51 | OPEN_STACKED | tidak | `fix/SRS-43-log-boundary` → `feature/SRS-43-express-service-error-contract` | `9b1f75c` | adamyudhistiramuhtar-byte | 2026-11-25 | 2026-12-08 | — | Amankan batas log runtime SRS-43 |
| #50 | OPEN_STACKED | tidak | `fix/SRS-49-54-audit-trigger` → `feature/SRS-49-54-audit-harness` | `d4e72cd` | adamyudhistiramuhtar-byte | 2026-11-25 | 2026-12-02 | — | Perkuat audit append-only dan sebab transaksi (SRS-49) |
| #49 | DRAFT | ya | `feature/SRS-32-latest-run-metrics` → `develop` | `9668a00` | dwiraniameru-source | 2026-11-25 | 2026-11-25 | — | feat(SRS-32): pilih latest run COMMITTED dan hitung I-EXACT/I-COVER |
| #48 | DRAFT | ya | `feature/SRS-27-count-commit-writer` → `develop` | `2d6fd67` | dwiraniameru-source | 2026-11-25 | 2026-11-25 | — | feat(SRS-27): tambahkan port penulisan commit COUNT dan kontrak 010 |
| #47 | DRAFT | ya | `feature/SRS-29-reconciliation-service` → `develop` | `542384b` | dwiraniameru-source | 2026-11-25 | 2026-11-25 | — | feat(SRS-29): bangun service rekonsiliasi di atas engine dan port |
| #46 | DRAFT | ya | `feature/SRS-52-commit-idempotency` → `develop` | `6cf5bbf` | dwiraniameru-source | 2026-11-25 | 2026-11-27 | — | feat(SRS-52): bangun Fase A commit/cancel idempotency di atas port |
| #45 | OPEN_REVIEW_PENDING | tidak | `qa/SRS-61-count-rekonsiliasi-ivar` → `develop` | `c5a51ca` | adamyudhistiramuhtar-byte | 2026-11-24 | 2026-12-10 | — | Uji kontrak COUNT sampai rekonsiliasi dan I-VAR (SRS-61) |
| #44 | OPEN_STACKED | tidak | `qa/SRS-55-shutdown-postgres` → `feature/SRS-43-express-service-error-contract` | `39b6563` | adamyudhistiramuhtar-byte | 2026-11-24 | 2026-12-10 | — | Uji shutdown dengan pool PostgreSQL aktif (SRS-55/SRS-43) |
| #43 | CLOSED_UNMERGED | tidak | `fix/SRS-24-metric-boundaries` → `feature/SRS-24-supplier-metrics` | `4d65d8d` | adamyudhistiramuhtar-byte | 2026-11-24 | 2026-12-06 | — | fix(SRS-24): tolak expected quantity negatif dan koreksi batas latestCommitmentBefore |
| #42 | MERGED | tidak | `fix/SRS-60-inbound-oracle-import` → `work/SRS-60-uji-inbound-fixture` | `911dbeb` | adamyudhistiramuhtar-byte | 2026-11-24 | 2026-11-25 | 2026-11-25 | fix(SRS-60): gunakan ekstensi .js pada import inbound-oracle |
| #41 | MERGED | tidak | `fix/SRS-53-wizard-regression` → `feature/SRS-53-import-wizard` | `44d7c02` | adamyudhistiramuhtar-byte | 2026-11-24 | 2026-11-25 | 2026-11-25 | fix(SRS-53): cegah progress terlambat, AbortError commit, dan retry validate |
| #40 | MERGED | tidak | `feature/SRS-24-supplier-metrics` → `develop` | `86b937b` | Yunaaaaa13 | 2026-11-24 | 2026-12-06 | 2026-12-06 | feat(SRS-24): implement six traceable supplier metrics |
| #39 | OPEN_STACKED | tidak | `work/SRS-26-stock-support` → `feature/SRS-50-staging-core` | `2abb325` | vassellenha | 2026-11-24 | 2026-11-25 | — | feat(SRS-26): tambahkan adapter support dan validator paket STOCK UJI |
| #38 | MERGED | tidak | `feature/SRS-27-count-dto-repository` → `develop` | `bea1f14` | dwiraniameru-source | 2026-11-24 | 2026-11-24 | 2026-11-24 | feat(SRS-27): tambahkan kontrak DTO dan repository COUNT |
| #37 | MERGED | tidak | `feature/SRS-32-i-var-per-pasangan` → `develop` | `c8da43b` | dwiraniameru-source | 2026-11-24 | 2026-11-24 | 2026-11-24 | feat(SRS-32): tambahkan perhitungan I-VAR per pasangan valid |
| #36 | MERGED | tidak | `feature/SRS-29-reconciliation-engine` → `develop` | `70d1ec4` | dwiraniameru-source | 2026-11-24 | 2026-11-24 | 2026-11-24 | feat(SRS-29): tambahkan engine rekonsiliasi murni enam status |
| #35 | OPEN_REVIEW_PENDING | tidak | `work/SRS-60-uji-inbound-fixture` → `develop` | `f5aff6a` | vassellenha | 2026-11-24 | 2026-11-27 | — | test(inbound): uji alur parsial, final, dan exception pada fixture UJI (SRS-60) |
| #34 | OPEN_REVIEW_PENDING | tidak | `work/SRS-74-persiapan-uat` → `develop` | `86ecf19` | vassellenha | 2026-11-24 | 2026-11-25 | — | docs(SRS-74): tambah persiapan skrip, peserta, dan lingkungan UAT |
| #33 | OPEN_REVIEW_PENDING | tidak | `work/SRS-80-laporan-keterlacakan` → `develop` | `b5d4d8f` | vassellenha | 2026-11-24 | 2026-11-27 | — | docs(SRS-80): tambah laporan keterlacakan dan hasil pengujian |
| #32 | MERGED | tidak | `feature/SRS-56-uji-impor` → `feature/SRS-53-import-wizard` | `a79339c` | vassellenha | 2026-11-24 | 2026-12-06 | 2026-12-06 | test(web): uji integrasi komponen impor dan laporan SRS-56 |
| #31 | MERGED | tidak | `feature/SRS-63-izin-lintas-role-gudang` → `develop` | `e342f8c` | vassellenha | 2026-11-24 | 2026-11-24 | 2026-11-24 | test(web): uji izin lintas role dan gudang sisi klien (SRS-63) |
| #30 | MERGED | tidak | `feature/SRS-83-preview-saldo-cutoff` → `develop` | `0eada91` | vassellenha | 2026-11-24 | 2026-11-24 | 2026-11-24 | feat(web): komponen preview saldo dan cutoff impor stok (SRS-83) |
| #29 | MERGED | tidak | `feature/SRS-71-kontras-a11y` → `develop` | `35fb4fc` | vassellenha | 2026-11-24 | 2026-11-24 | 2026-11-24 | fix(web): perbaiki kontras menu aktif dan badge use case (SRS-71) |
| #28 | OPEN_STACKED | tidak | `docs/adam-decisions-20261122` → `docs/SRS-58-contract-matrix` | `c68893a` | adamyudhistiramuhtar-byte | 2026-11-23 | 2026-11-24 | — | Catat keputusan lanjutan dan handoff seluruh tugas Adam |
| #27 | OPEN_STACKED | tidak | `feature/SRS-50-staging-core` → `integration/adam-20261121` | `0c3a7f0` | adamyudhistiramuhtar-byte | 2026-11-23 | 2026-11-24 | — | Bangun core staging UJI untuk membuka preview SRS-51 |
| #26 | DRAFT | ya | `feature/SRS-38-cutoff-time-nullable` → `integration/adam-20261121` | `1886b2c` | adamyudhistiramuhtar-byte | 2026-11-23 | 2026-11-24 | — | Siapkan kandidat F3-1 cutoff tanggal-saja pada migrasi 005 |
| #25 | CLOSED_UNMERGED | tidak | `docs/SRS-43-runtime-evidence` → `feature/SRS-43-express-service-error-contract` | `f7a0ab8` | adamyudhistiramuhtar-byte | 2026-11-23 | 2026-12-06 | — | Perbarui evidence runtime SRS-43 setelah stacked PR #21 |
| #24 | MERGED | tidak | `feature/SRS-46-role-routing` → `develop` | `ec88cc8` | vassellenha | 2026-11-22 | 2026-11-24 | 2026-11-22 | feat(web): bangun navigasi, konteks, dan routing berbasis peran UJI (… |
| #23 | DRAFT | ya | `integration/adam-20261121` → `develop` | `17e0a1a` | adamyudhistiramuhtar-byte | 2026-11-20 | 2026-11-24 | — | Integrasi kandidat SRS-43/44/49/54: fondasi, audit dan harness UJI |
| #22 | DRAFT | ya | `feature/SRS-49-54-audit-harness` → `develop` | `7c20a65` | adamyudhistiramuhtar-byte | 2026-11-20 | 2026-11-25 | — | SRS-49/SRS-54: audit atomik, lineage dan harness UJI PostgreSQL/E2E |
| #21 | MERGED | tidak | `fix/SRS-43-shutdown-failure` → `feature/SRS-43-express-service-error-contract` | `842b406` | adamyudhistiramuhtar-byte | 2026-11-19 | 2026-11-21 | 2026-11-20 | SRS-43: perbaiki exit dan log pada kegagalan shutdown |
| #20 | DRAFT | ya | `docs/SRS-58-contract-matrix` → `develop` | `2a76213` | adamyudhistiramuhtar-byte | 2026-11-19 | 2026-12-08 | — | SRS-58: kontrak kandidat dan matriks 22 operasi lintas modul |
| #19 | MERGED | tidak | `docs/SRS-36-permission-matrix` → `develop` | `e16d634` | Yunaaaaa13 | 2026-11-14 | 2026-11-19 | 2026-11-19 | docs(SRS-36): baseline RBAC UJI v0.1 (keputusan PM) |
| #18 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-43-express-service-error-contract` → `develop` | `3b683bd` | Yunaaaaa13 | 2026-11-12 | 2026-11-27 | — | Feature/srs 43 express service error contract |
| #17 | OPEN_REVIEW_PENDING | tidak | `feature/SRS-53-import-wizard` → `develop` | `1b43fb4` | vassellenha | 2026-11-12 | 2026-12-09 | — |    feat(web): tambah FileUpload, ValidationReport, dan ImportWizard (SRS-53) |
| #16 | MERGED | tidak | `fix/design-token-line-ending` → `develop` | `be4fbdf` | vassellenha | 2026-11-12 | 2026-11-12 | 2026-11-12 | fix(web): toleransi CRLF/LF pada design-tokens.spec dan kunci LF untuk berkas hasil generate |
| #15 | MERGED | tidak | `feature/SRS-44-database-migrations` → `develop` | `e56d73e` | dwiraniameru-source | 2026-11-12 | 2026-11-22 | 2026-11-22 | feat(SRS-44): siapkan migrasi referensi dan pemisahan ACTUAL/UJI |
| #14 | DRAFT | ya | `docs/SRS-38-cutoff-evidence-identity` → `develop` | `683a562` | dwiraniameru-source | 2026-11-12 | 2026-12-08 | — | docs(SRS-38): usulkan keputusan cutoff, evidence, dan identitas hasil |
| #13 | MERGED | tidak | `docs/SRS-37-source-contracts` → `develop` | `09652fe` | dwiraniameru-source | 2026-11-12 | 2026-11-12 | 2026-11-12 | docs(SRS-37): usulkan kontrak sumber lima jenis impor dan fixture UJI |
| #12 | MERGED | tidak | `feature/SRS-45-design-tokens-komponen-dasar` → `develop` | `97ab59e` | vassellenha | 2026-11-11 | 2026-11-12 | 2026-11-12 | feat(SRS-45): tambahkan token desain dan komponen dasar antarmuka |
| #11 | DRAFT | ya | `feature/SRS-16-inbound-reference-ui` → `develop` | `e08fc74` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-25 | — | feat(SRS-16): integrasikan komponen dasar pada impor referensi |
| #10 | MERGED | tidak | `feature/SRS-42-vue-api-adapter` → `develop` | `93d1eef` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-12 | 2026-11-12 | feat(SRS-42): siapkan adapter API frontend bertipe dan penanganan error |
| #9 | OPEN_STACKED | tidak | `develop` → `main` | `cf83dc4` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-12-06 | — | Develop |
| #8 | DRAFT | ya | `docs/SRS-55-verification-evidence` → `develop` | `485c8d1` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-10 | — | docs(SRS-55): siapkan matriks bukti pengujian |
| #7 | DRAFT | ya | `docs/SRS-39-inbound-metrics` → `develop` | `60ca3b0` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-10 | — | docs(SRS-39): catat kontrak inbound dan metrik |
| #6 | DRAFT | ya | `docs/sprint-1-team-assignment` → `develop` | `16f4dc0` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-10 | — | docs(sprint-1): catat pembagian tugas tim |
| #5 | MERGED | tidak | `docs/SRS-40-technical-decisions` → `develop` | `6dc2e8d` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-10 | 2026-11-10 | docs(SRS-40): catat usulan keputusan teknis |
| #4 | MERGED | tidak | `chore/SRS-41-reconcile-main-develop` → `develop` | `d644454` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-11 | 2026-11-11 | chore(SRS-41): selaraskan fondasi main ke develop |
| #3 | DRAFT | ya | `docs/SRS-35-source-baseline` → `develop` | `189cd8d` | adamyudhistiramuhtar-byte | 2026-11-10 | 2026-11-27 | — | docs(SRS-35): catat register sumber baseline |
| #2 | MERGED | tidak | `chore/project-foundation` → `main` | `74b79ab` | adamyudhistiramuhtar-byte | 2026-11-09 | 2026-11-09 | 2026-11-09 | chore(foundations): initialize SIRIS monorepo |
| #1 | MERGED | tidak | `develop` → `main` | `ea6dd9c` | adamyudhistiramuhtar-byte | 2026-11-09 | 2026-11-09 | 2026-11-09 | docs(repo): update readiness and publication verification status |
