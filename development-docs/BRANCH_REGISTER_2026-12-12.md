# Branch Register — SIRIS (11 Desember 2026)

Total branch remote: **99**. Sumber: `git for-each-ref refs/remotes/origin` dan `git rev-list --left-right --count origin/develop...<branch>`.

## Ringkasan klasifikasi

| Klasifikasi | Jumlah |
| --- | --- |
| Authoritative Sprint 4 integration | 1 |
| Integration branch | 1 |
| Main (production baseline) | 1 |
| Merged into develop | 38 |
| Unmerged · divergent (review/decision pending) | 58 |

Catatan: **tidak ada branch yang dihapus atau di-rename** dalam pengambilalihan ini. Branch origin yang tidak dimiliki agent tetap dipertahankan; status "divergent" berarti memiliki commit unik terhadap `develop` dan memerlukan review/decision pemiliknya.

## Register lengkap

| Branch | Ahead/Behind vs develop | Merged develop | Merged main | Commit terakhir | Subjek | Klasifikasi |
| --- | --- | --- | --- | --- | --- | --- |
| `origin/feature/adam-sprint4-vertical-integration` | 37/0 | no | no | 2026-12-10 | docs: catat tindak lanjut Jira SRS-52 | Authoritative Sprint 4 integration |
| `origin/develop` | 0/0 | yes | no | 2026-12-06 | Merge PR #40: enam metrik supplier traceable (SRS-24) | Integration branch |
| `origin/main` | 0/53 | yes | yes | 2026-11-10 | Merge pull request #2 from adamyudhistiramuhtar-byte/chore/p | Main (production baseline) |
| `origin/feature/SRS-67-inbound-history-page` | 0/6 | yes | no | 2026-11-26 | feat(web): tambah halaman Riwayat Inbound UC-07 pada adapter | Merged into develop |
| `origin/feature/SRS-24-supplier-metrics` | 0/15 | yes | no | 2026-11-25 | test(SRS-24): strengthen metric boundary regressions | Merged into develop |
| `origin/feature/SRS-83-preview-saldo-cutoff` | 0/18 | yes | no | 2026-11-24 | feat(web): komponen preview saldo dan cutoff impor stok (SRS | Merged into develop |
| `origin/feature/SRS-71-kontras-a11y` | 0/18 | yes | no | 2026-11-24 | fix(web): perbaiki kontras menu aktif dan badge use case (SR | Merged into develop |
| `origin/feature/SRS-63-izin-lintas-role-gudang` | 0/18 | yes | no | 2026-11-24 | test(web): uji izin lintas role dan gudang sisi klien (SRS-6 | Merged into develop |
| `origin/feature/SRS-32-i-var-per-pasangan` | 0/18 | yes | no | 2026-11-24 | feat(SRS-32): tambahkan perhitungan I-VAR per pasangan valid | Merged into develop |
| `origin/feature/SRS-29-reconciliation-engine` | 0/18 | yes | no | 2026-11-24 | feat(SRS-29): tambahkan engine rekonsiliasi murni enam statu | Merged into develop |
| `origin/feature/SRS-27-count-dto-repository` | 0/18 | yes | no | 2026-11-24 | feat(SRS-27): tambahkan kontrak DTO dan repository COUNT | Merged into develop |
| `origin/feature/SRS-46-role-routing` | 0/26 | yes | no | 2026-11-22 | fix(web): sembunyikan seksi pintasan Beranda yang kosong (SR | Merged into develop |
| `origin/docs/SRS-36-permission-matrix` | 0/29 | yes | no | 2026-11-15 | docs(SRS-36): selaraskan kind F-01 dan akses UC-16 Productio | Merged into develop |
| `origin/feature/SRS-44-database-migrations` | 0/29 | yes | no | 2026-11-13 | fix(SRS-44): validasi bentuk CHECK sebelum 003 menerima atau | Merged into develop |
| `origin/fix/design-token-line-ending` | 0/33 | yes | no | 2026-11-12 | fix(web): toleransi CRLF/LF pada design-tokens.spec dan kunc | Merged into develop |
| `origin/docs/SRS-37-source-contracts` | 0/44 | yes | no | 2026-11-12 | docs(SRS-37): tindak lanjuti review sumber mitra dan grain E | Merged into develop |
| `origin/feature/SRS-45-design-tokens-komponen-dasar` | 0/48 | yes | no | 2026-11-11 | test(SRS-45): tambahkan regression test propagasi klik BaseB | Merged into develop |
| `origin/feature/SRS-42-vue-api-adapter` | 0/47 | yes | no | 2026-11-11 | fix(SRS-42): tangani konfigurasi API saat request | Merged into develop |
| `origin/feature/uc-16-import-validation` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-15-audit-process` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-14-inventory-metrics` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-13-reconciliation-history` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-12-stock-reconciliation` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-11-stock-evidence` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-10-physical-count-import` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-09-stock-import` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-08-supplier-metrics` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-07-inbound-history` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-06-wo-material-reference` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-05-inbound-notices` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-04-inbound-exceptions` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-03-receiving-import` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-02-supplier-commitment-import` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/uc-01-inbound-reference-import` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/shared-import-framework` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/frontend-app-shell` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/feature/auth-rbac` | 0/57 | yes | yes | 2026-11-10 | chore(repo): initialize SIRIS development workspace | Merged into develop |
| `origin/docs/SRS-40-technical-decisions` | 0/54 | yes | no | 2026-11-10 | docs(SRS-40): catat keputusan minimum yang disetujui | Merged into develop |
| `origin/chore/project-foundation` | 0/55 | yes | yes | 2026-11-10 | chore(foundations): initialize SIRIS monorepo | Merged into develop |
| `origin/chore/SRS-41-reconcile-main-develop` | 0/51 | yes | no | 2026-11-10 | style(SRS-41): rapikan whitespace pada scaffold | Merged into develop |
| `origin` | 0/53 | yes | yes | 2026-11-10 | Merge pull request #2 from adamyudhistiramuhtar-byte/chore/p | Merged into develop |
| `origin/feature/SRS-91-kerangka-i-repeat` | 3/7 | no | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-86-fixture-dto-rekonsiliasi` | 3/7 | no | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-67-fixture-uc12-uc14` | 11/0 | no | no | 2026-12-09 | Merge remote-tracking branch 'origin/feature/SRS-86-fixture- | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-62-modul-frontend-uc01-15` | 3/0 | no | no | 2026-12-09 | fix(web): route UC-01 tidak ditimpa halaman status, koordina | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-53-import-wizard` | 11/0 | no | no | 2026-12-09 | fix(web): mitigasi sementara persiapan tidak pasti tanpa bat | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-52-fixture-dto-commit-audit` | 3/7 | no | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-52-commit-idempotency-fase-b` | 45/7 | no | no | 2026-12-09 | docs(SRS-52): lengkapi rujukan nomor migrasi dan cek ulang b | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-32-fixture-dto-metrik` | 3/7 | no | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-31-fixture-api15` | 3/7 | no | no | 2026-12-09 | test(SRS-86): normalisasi CRLF sebelum pola lama pada tes re | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-34-business-validator` | 4/0 | no | no | 2026-12-08 | SRS-34: Bedakan asal diagnostic duplicate | Unmerged · divergent (review/decision pending) |
| `origin/docs/SRS-38-cutoff-evidence-identity` | 10/42 | no | no | 2026-12-08 | docs(SRS-38): rinci inventaris lingkungan 10234 dan recovery | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-47-48-auth-scope` | 10/7 | no | no | 2026-12-07 | SRS-48: perkuat kontrak provenance scope dan regression test | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-33-audit-process-trace` | 1/0 | no | no | 2026-12-07 | SRS-33: query interface audit proses dengan filter, paginati | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-28-evidence-core` | 6/7 | no | no | 2026-12-07 | SRS-28 enforce XOR evidence targets | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-23-inbound-history-timeline` | 1/0 | no | no | 2026-12-07 | SRS-23: timeline riwayat inbound dengan lineage, filter, dan | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-20-inbound-exception-evaluation` | 1/0 | no | no | 2026-12-07 | SRS-20: evaluasi exception inbound memisahkan overdue terbuk | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-19-partial-receiving-close` | 1/0 | no | no | 2026-12-07 | SRS-19: implementasi penerimaan parsial dan penutup yang sah | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-18` | 3/7 | no | no | 2026-12-07 | SRS-18: validasi komponen kalender, jam, dan offset pada eve | Unmerged · divergent (review/decision pending) |
| `origin/docs/SRS-58-contract-matrix` | 9/28 | no | no | 2026-12-06 | fix(SRS-58): konversi uji kontrak srs58.cjs ke ESM srs58.mjs | Unmerged · divergent (review/decision pending) |
| `origin/work/SRS-80-laporan-keterlacakan` | 2/19 | no | no | 2026-11-28 | docs(SRS-80): perbarui laporan dengan status aktual dan 55 I | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-43-log-boundary` | 17/32 | no | no | 2026-11-27 | Selaraskan tes kode kegagalan database aman | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-18-event-calendar` | 3/7 | no | no | 2026-11-27 | Tolak tanggal kalender tidak sah pada janji supplier | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-47-48-51-auth-preview` | 8/7 | no | no | 2026-11-27 | fix(SRS-51): prevent preview issue collisions | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-87-konkurensi-replay-fake` | 2/7 | no | no | 2026-11-26 | test(SRS-87): uji konkurensi dan replay rekonsiliasi dengan  | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-59-oracle-integritas-impor` | 1/7 | no | no | 2026-11-26 | test(SRS-59): siapkan oracle dan matriks kasus integritas li | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-43-express-service-error-contract` | 14/32 | no | no | 2026-11-26 | fix(SRS-43): remove credential-url scanner findings from poo | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-30-retry-konteks-fake` | 2/7 | no | no | 2026-11-26 | test(SRS-30): uji retry, konteks, dan versi run rekonsiliasi | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-26-kontrak-schema-009` | 1/7 | no | no | 2026-11-26 | docs(SRS-26): tambah draf kontrak schema 009 STOCK dan dukun | Unmerged · divergent (review/decision pending) |
| `origin/docs/SRS-79-manual-pengguna-draf` | 1/7 | no | no | 2026-11-26 | docs(SRS-79): tambah draf manual pengguna per use case sesua | Unmerged · divergent (review/decision pending) |
| `origin/work/SRS-74-persiapan-uat` | 2/19 | no | no | 2026-11-25 | docs(SRS-74): pisahkan UAT-W langkah 4 dan 5 menjadi dua tah | Unmerged · divergent (review/decision pending) |
| `origin/work/SRS-60-uji-inbound-fixture` | 3/19 | no | no | 2026-11-25 | Tambah kasus PVT-16 data DOC-13 terpisah dan perbarui dokume | Unmerged · divergent (review/decision pending) |
| `origin/work/SRS-26-stock-support` | 28/19 | no | no | 2026-11-25 | Selaraskan paket STOCK dengan keputusan PM dan adapter paket | Unmerged · divergent (review/decision pending) |
| `origin/qa/staging-integrasi` | 34/19 | no | no | 2026-11-25 | Uji pelepasan lock saat commit dan rollback | Unmerged · divergent (review/decision pending) |
| `origin/qa/SRS-61-count-rekonsiliasi-ivar` | 1/7 | no | no | 2026-11-25 | Uji keluaran COUNT hingga metrik I-VAR | Unmerged · divergent (review/decision pending) |
| `origin/qa/SRS-55-shutdown-postgres` | 11/32 | no | no | 2026-11-25 | Uji penutupan pool PostgreSQL aktif pada shutdown | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-60-inbound-oracle-import` | 2/19 | no | no | 2026-11-25 | fix(SRS-60): gunakan ekstensi .js pada import inbound-oracle | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-53-wizard-regression` | 6/19 | no | no | 2026-11-25 | fix(SRS-53): cegah progress terlambat, AbortError commit, da | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-50-staging-hardening` | 27/19 | no | no | 2026-11-25 | Uji pelepasan lock saat commit dan rollback | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-49-54-audit-trigger` | 4/28 | no | no | 2026-11-25 | Perkuat append-only dan pertahankan cause audit | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-24-metric-boundaries` | 1/18 | no | no | 2026-11-25 | fix(SRS-24): tolak expected negatif dan gunakan >= pada late | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-52-commit-idempotency` | 2/7 | no | no | 2026-11-25 | feat(SRS-52): selaraskan Fase A dengan preview PR #54 | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-32-latest-run-metrics` | 1/7 | no | no | 2026-11-25 | feat(SRS-32): pilih latest run COMMITTED dan hitung I-EXACT/ | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-29-reconciliation-service` | 1/7 | no | no | 2026-11-25 | feat(SRS-29): bangun service rekonsiliasi di atas engine dan | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-27-count-commit-writer` | 1/7 | no | no | 2026-11-25 | feat(SRS-27): tambahkan port penulisan commit COUNT dan kont | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-25-import-stock-page` | 8/7 | no | no | 2026-11-25 | Pasang halaman impor stok pada adapter fixture QTY AKHIR (SR | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-16-inbound-reference-ui` | 12/7 | no | no | 2026-11-25 | Gabungkan routing develop dengan halaman inbound | Unmerged · divergent (review/decision pending) |
| `origin/docs/SRS-35-source-baseline` | 4/56 | no | no | 2026-11-25 | Catat pemulihan sumber baseline dan matriks uji | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-56-uji-impor` | 6/19 | no | no | 2026-11-24 | test(web): uji integrasi komponen impor dan laporan SRS-56 | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-50-staging-core` | 23/19 | no | no | 2026-11-24 | Lengkapi verifikasi browser dan screenshot empat role UJI | Unmerged · divergent (review/decision pending) |
| `origin/docs/adam-decisions-20261122` | 5/28 | no | no | 2026-11-24 | Catat keputusan lanjutan dan handoff dependency Adam | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-38-cutoff-time-nullable` | 21/19 | no | no | 2026-11-23 | Siapkan kandidat cutoff tanggal-saja dan pemulihan aman | Unmerged · divergent (review/decision pending) |
| `origin/docs/SRS-43-runtime-evidence` | 11/32 | no | no | 2026-11-23 | Perbarui bukti runtime dan lokasi dokumentasi SRS-43 | Unmerged · divergent (review/decision pending) |
| `origin/integration/adam-20261121` | 20/19 | no | no | 2026-11-22 | Merge remote-tracking branch 'origin/develop' into integrati | Unmerged · divergent (review/decision pending) |
| `origin/feature/SRS-49-54-audit-harness` | 3/28 | no | no | 2026-11-21 | Jaga reapply dan tolak drift migrasi audit saat integrasi SR | Unmerged · divergent (review/decision pending) |
| `origin/fix/SRS-43-shutdown-failure` | 9/32 | no | no | 2026-11-20 | Perbaiki exit dan redaksi log kegagalan shutdown SRS-43 | Unmerged · divergent (review/decision pending) |
| `origin/docs/sprint-1-team-assignment` | 1/56 | no | no | 2026-11-10 | docs(sprint-1): catat pembagian tugas tim | Unmerged · divergent (review/decision pending) |
| `origin/docs/SRS-55-verification-evidence` | 1/56 | no | no | 2026-11-10 | docs(SRS-55): siapkan matriks bukti pengujian | Unmerged · divergent (review/decision pending) |
| `origin/docs/SRS-39-inbound-metrics` | 1/56 | no | no | 2026-11-10 | docs(SRS-39): catat kontrak inbound dan metrik | Unmerged · divergent (review/decision pending) |
