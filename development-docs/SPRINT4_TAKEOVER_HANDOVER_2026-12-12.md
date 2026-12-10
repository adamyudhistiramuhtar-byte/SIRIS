# Sprint 4 Takeover — Handover Paket (12 Desember 2026)

Project: SIRIS CAPSTONE — pendamping Erasoft, Warehouse PT Harina Chemicals Industry
Branch baseline: `feature/adam-sprint4-vertical-integration`
Status keseluruhan: **PARTIAL** (pekerjaan independen selesai; dependency eksternal/PM masih terbuka)
Bukan UAT READY dan bukan production-ready.

Dokumen pendukung:
`REPOSITORY_STABILIZATION_REPORT_2026-12-12.md`, `BRANCH_REGISTER_2026-12-12.md`,
`REMEDIASI_FRONTEND_2026-12-11.md`, `DB_ROLE_PROVISIONING_SRS-44.md`,
`SPRINT4_PR77_JIRA_RECONCILIATION_2026-12-10.md`, `SPRINT4_PM_DECISION_PACKAGE_2026-12-10.md`.

## 1. Executive Summary

Pengambilalihan menyelesaikan pekerjaan teknis lokal yang independen dan mengubah worktree yang
kotor menjadi baseline yang dapat diaudit:

- 4 commit logis + paket dokumentasi; tidak ada history rewrite/force push/merge.
- Worktree prunable dibersihkan; artefak pemulihan `*.bundle` diabaikan (tidak dihapus).
- `check:repo` **findings=0**; tidak ada secret/artefak DB terlacak.
- Regresi: web 228 lulus; root 485 lulus, 2 gagal (lingkungan), 1 skip; typecheck/lint/build/token
  lulus.
- Akar kegagalan SRS-44 terbukti **lingkungan** (role DB), bukan regresi; 13/13 lulus dengan role
  runtime non-superuser yang benar. Alat provisi role dibuat (dry-run tervalidasi).
- Jira diverifikasi live: 108 issue (45 In Progress, 41 To Do, 14 In Review, 8 Done).
- **Belum selesai:** PR review/approval, deploy staging, verifikasi browser, dan dependency
  backend/PM (API-09, API-13, filter periode/aktor, domain commit, sumber UC-04/05/06/11/13).

## 2. Repository Baseline

| Item | Nilai |
| --- | --- |
| Remote | `https://github.com/adamyudhistiramuhtar-byte/SIRIS.git` |
| Default remote head | `origin/main` = `3b17306` (2026-11-10) |
| Integration branch tim | `origin/develop` = `cf83dc4` (2026-12-06) |
| Baseline Sprint 4 | `feature/adam-sprint4-vertical-integration` (base `develop`) |
| Tip pra-takeover | `625875c` |
| Node / npm | v24.21.0 / 11.19.0 (CI memakai Node 22) |
| Workspace | npm workspaces: `packages/*`, `apps/*` |
| Migrations | `database/migrations/001`–`010` + `proposed/` |
| Seeds | `database/seeds/001`–`002` (UJI) |
| CI | `.github/workflows/repository-checks.yml` (check:repo, lint, typecheck, build, test) |

Baseline otoritatif adalah branch Sprint 4, **bukan** `main`/`develop`, karena keduanya belum
memuat integrasi vertikal Sprint 4.

## 3. Branch Register

Ringkasan (lengkap di `BRANCH_REGISTER_2026-12-12.md`):

| Klasifikasi | Jumlah |
| --- | --- |
| Authoritative Sprint 4 integration | 1 |
| Integration branch (`develop`) | 1 |
| Main | 1 |
| Merged ke `develop` | 38 |
| Divergent (commit unik, menunggu review/decision) | 58 |
| **Total remote** | **99** |

Tidak ada branch dihapus/di-rename. Branch divergent prioritas: PR #71
(`feature/SRS-52-commit-idempotency-fase-b`, ahead 45), PR #70 (`feature/SRS-34-business-validator`),
`feature/SRS-53-import-wizard`, `feature/SRS-62-modul-frontend-uc01-15`,
`feature/SRS-67-fixture-uc12-uc14`.

## 4. Commit Register (pengambilalihan)

| SHA | Conventional | Isi |
| --- | --- | --- |
| `e6efb80` | `fix(imports): ...` | Reservasi idempotency hanya saat baris baru; +test (SRS-52) |
| `710bd29` | `feat(web): ...` | Akses peran, view-only, hapus halaman UC-16 mandiri, a11y, state, 404, audit filter, test |
| `61973bf` | `docs: ...` | Koreksi status UC-16 + laporan remediasi + dua arsip rekonsiliasi |
| `5416015` | `chore(repo): ...` | `.gitignore *.bundle` + klien MCP Jira |
| tip | `feat(db)/docs/chore` | Alat provisi role DB, branch register, stabilisasi, handover |

Tidak ada commit ditulis ulang. Histori lama (`625875c` dan sebelumnya) dipertahankan.

## 5. PR Register

Verifikasi live GitHub **tidak dapat** dilakukan dari mesin ini (`gh` tidak terpasang). Register
memakai snapshot terdokumentasi 2026-12-10 + riwayat Git.

| PR | Branch | Target | Status (snapshot 2026-12-10) | Catatan |
| --- | --- | --- | --- | --- |
| #77 | `feature/adam-sprint4-vertical-integration` | `develop` | OPEN, bukan draft, belum merged; `mergeable_state=blocked` | Reviewer: Yunaaaaa13, dwiraniameru-source, vassellenha; 0 review; CI hijau pada `19635ca`/`7ff0e12` |
| #71 | `feature/SRS-52-commit-idempotency-fase-b` | `develop` | Draft/stacked | Overlap migrasi/audit/staging; butuh keputusan PM (PMD-02) |
| #70 | `feature/SRS-34-business-validator` | `develop` | Review | Validator yang juga ada di #77 |
| #55 / #76 / #11 / #54 / #52 / #51 | beragam | `develop` | Terbuka | Overlap kecil dengan #77 (AppShell, router, session, staging, pool) |

Tindakan yang **tidak** dilakukan: approve, merge, auto-merge, atau mengubah PR. PR #77 tetap
menunggu review independen dan penyelesaian dependency.

## 6. Jira Reconciliation

Verifikasi **live** 2026-12-11 (Atlassian MCP): 108 issue — 45 In Progress, 41 To Do, 14 In Review,
8 Done (identik dengan snapshot 2026-12-10, tidak ada drift).

| Issue | Tipe | Status live | Assignee | Bukti implementasi | Rekomendasi (butuh owner) |
| --- | --- | --- | --- | --- | --- |
| SRS-16 | Story | In Progress | Adam | Staging/validasi/preview/resume UC-01 | Review independen; jangan Done |
| SRS-24 | Story | In Progress | Luthfi | Metrik supplier UJI | Verifikasi Sprint 5 |
| SRS-25 | Story | In Review | Vassell | Preview saldo STOK | Review Vassell |
| SRS-29 | Story | In Progress | Dwi | Pratinjau rekonsiliasi baca-saja | Verifikasi Sprint 5 |
| SRS-32 | Story | In Progress | Dwi | Metrik I-VAR | Verifikasi Sprint 5 |
| SRS-34 | Story | **To Do** | Adam | Validasi internal lima jenis | Status belum berubah; verifikasi Sprint 5 |
| SRS-43 | Task | In Review | Luthfi | Kontrak error/CORS/log | Review backend/security |
| SRS-47 | Task | In Progress | Luthfi | Sesi/CSRF/origin | Review Yunaaaaa13; rate limit PM |
| SRS-48 | Task | In Progress | Luthfi | Otorisasi role/gudang/objek | Cross-warehouse test |
| SRS-49 | Task | In Progress | Adam | Audit `import.*`, route audit | Audit integrity test |
| SRS-50 | Task | In Progress | Adam | Staging/normalisasi/cutoff | PostgreSQL test |
| SRS-52 | Task | In Progress | Dwi | Idempotency/replay/commit fail-closed | Review pemilik area; denial codes PMD-03 |
| SRS-53 | Task | In Review | Vassell | Komponen alur impor | Review Vassell |
| SRS-74 | Task | In Review | Vassell | Persiapan UAT | Butuh peserta/lingkungan |

Tidak ada transisi status/assignee yang dilakukan (status hanya diubah dengan bukti dan izin
workflow; pekerjaan belum Done).

## 7. Frontend Completion

| UC | Status | Catatan |
| --- | --- | --- |
| UC-01/02/03/09/10 | Aktif UJI | Form impor, validasi, preview, resume, cancel; commit domain freeze |
| UC-07 | Parsial | Fixture UJI; API-09 belum ada |
| UC-08/14 | Parsial | Metrik UJI; filter periode belum didukung backend |
| UC-11 | View-only | Upload/download evidence belum disetujui |
| UC-12 | View-only | `GET /inventory/reconciliation`; API-13 belum ada |
| UC-15 | Parsial | Filter batch/action/outcome/correlation; periode/aktor belum |
| UC-16 | Internal | Tidak ada route/menu; validasi via alur impor (API-02) |
| UC-04/05/06/13 | Source-blocked | Menu non-aktif; placeholder jujur |

Non-fungsional: navigasi per role SRS-36, penolakan route/aksi, drawer mobile aksesibel, 404,
state loading/empty/error/retry, konsistensi token (424 sinkron), audit filter `batch_id`.

Verifikasi browser: **PENDING** (tidak ada Playwright/Cypress/Puppeteer). Checklist manual 20 baris
ada di `REMEDIASI_FRONTEND_2026-12-11.md` §10; semua baris wajib diisi PASS/FAIL oleh QA.

## 8. Backend Completion

Terimplementasi (dengan test): staging/preview/validation/cancellation UC-01/02/03/09/10; auth
sesi/CSRF/origin; RBAC + isolasi gudang; audit `GET /audit/events`; metrik `GET /inbound/metrics`,
`GET /inventory/metrics`; rekonsiliasi baca `GET /inventory/reconciliation`; idempotency stage.

Belum terimplementasi (blocked/decision): API-09 `GET /inbound/history`; API-13
`POST /inventory/reconciliations`; API-14/15 riwayat run; filter periode metrik; filter periode dan
aktor audit; writer commit domain (sengaja freeze). Drift kontrak audit `/audit` vs `/audit/events`
dan `mode`/`cursor`/`sort` vs `limit`/`offset` perlu keputusan API owner.

## 9. Database Verification

- Migrasi `001`–`010` tersedia; `proposed/` tidak diterapkan.
- SRS-44 integration (temp schema, transaksi rollback): instalasi bersih, reapply, upgrade legacy,
  fail-closed, dan pemisahan ACTUAL/UJI lulus **11/13** pada lingkungan default; **13/13** saat
  memakai role runtime non-superuser sementara.
- Role `siris_app`/`siris_migrator` **belum diprovision permanen** di cluster lokal; alat
  `scripts/provision-db-roles.mjs` tersedia (dry-run tervalidasi, tanpa reset/seed).
- Tidak ada reset database UJI, seed ulang, atau perubahan production.

## 10. Integration Test Report

| Suite | Hasil |
| --- | --- |
| Web (project `web`) | 20 berkas / 228 lulus |
| Root (`npm test`) | 485 lulus, 2 gagal, 1 skip (488) |
| Integration (`tests/integration`) | 15 lulus, 2 gagal, 1 skip (18) |
| SRS-44 dengan role runtime non-superuser | 13/13 lulus |
| Typecheck / ESLint / Build | Lulus / Lulus / Lulus |
| Build size | JS 215,50 kB (gzip 68,94), CSS 38,89 kB (gzip 7,84) |
| `check:repo` | findings=0 |
| `tokens:check` / `git diff --check` | 424 sinkron / bersih |

Dua kegagalan: assertion runtime-role SRS-44 karena `DATABASE_URL` lokal = superuser. 1 skip:
`import-preview.postgres.test.ts` (menulis staging UJI; sengaja tidak diaktifkan).

## 11. Staging Deployment Report

**Tidak dilakukan deploy.** Alasan: butuh otorisasi PM, approval PR, CI sukses pada head final,
review migrasi, dan target hosting staging. Tidak ada kredensial/host staging di repositori.

Kesiapan kandidat:

- Kandidat: tip `feature/adam-sprint4-vertical-integration` setelah commit handover.
- Build identifier: `@siris/web` + `@siris/api` dari tip tersebut; artefak `dist/` (tidak dikomit).
- Dependency: lihat `package-lock.json`; Node 22 (CI) / v24 lokal.
- Migrasi: `npm run db:migrate` dengan `DATABASE_MIGRATION_URL` role DDL; **review owner wajib**.
- Role runtime: `npm run db:provision-roles -- --apply` (butuh otorisasi environment).
- Rollback: roll-forward migrasi yang direview atau restore backup terverifikasi; **jangan** reset
  data. Prosedur rinci di `17_DEPLOYMENT_OPERATIONAL_GUIDE.md` dan
  `DB_ROLE_PROVISIONING_SRS-44.md`.
- Verifikasi pasca-deploy: health check API, login 4 role UJI, unable `create` schema runtime,
  smoke import/preview, audit read.

## 12. Defect Register

| ID | Temuan | Klasifikasi | Disposisi |
| --- | --- | --- | --- |
| ENV-001 | 2 test SRS-44 gagal pada env lokal (superuser) | `BLOCKED_EXTERNAL_DEPENDENCY` | Provision role `siris_app`/`siris_migrator` (§9); 13/13 lulus saat benar |
| API-09 | `GET /inbound/history` tidak ada | `UNFINISHED_SPRINT_4_REQUIREMENT` + blocker backend | UC-07 tetap fixture; jangan buat endpoint palsu |
| API-13 | `POST /inventory/reconciliations` tidak ada | `UNFINISHED_SPRINT_4_REQUIREMENT` + blocker backend | UC-12 view-only; butuh D-05/D-06 |
| MIG-001 | Tabrakan nomor/nama migrasi 004–008 vs PR #71 | `BLOCKED_EXTERNAL_DEPENDENCY` | Keputusan PM (PMD-02/PMD-06) |
| CON-001 | Drift kontrak audit (`/audit` vs `/audit/events`, parameter) | `NON_BLOCKING_BACKLOG` | Keputusan API owner; perbaiki DOC-09/route |
| CON-002 | Filter periode metrik/audit & aktor audit tidak didukung | `NON_BLOCKING_BACKLOG` (backend) | Perluas kontrak + implementasi bila disetujui |
| SEC-001 | Enam kode penolakan bisnis #22 belum final | `BLOCKED_EXTERNAL_DEPENDENCY` | PMD-03 decision |
| QA-001 | Verifikasi browser/AT belum dijalankan | `BLOCKED_EXTERNAL_DEPENDENCY` (tooling) | Sediakan automation atau jadwalkan manual §7 |
| DOC-001 | Referensi UC-16 lama di dokumen tracking | **Selesai** (`61973bf`) | Tidak ada aksi lanjutan |

## 13. Known Limitations

- `gh` tidak tersedia → PR/CI tidak diverifikasi live; staging tidak dideploy.
- Tidak ada browser automation; verifikasi visual/AT PENDING.
- `DATABASE_URL` lokal masih superuser; role runtime permanen belum diprovision.
- 58 branch divergent; tidak dihapus/rename tanpa keputusan pemilik.
- Jira hanya diverifikasi baca; tidak ada transisi status/assignee.
- Data demo tetap UJI; tidak ada data ACTUAL atau operasional mitra.
- `*.bundle` lokal diabaikan, bukan dihapus, agar recovery tidak hilang.

## 14. Remaining Backlog (klasifikasi)

| Klasifikasi | Item |
| --- | --- |
| `POLISHING` | Konsistensi istilah DOC-07/08, fokus/aria tabel & dialog, penyatuan pesan error |
| `NON_BLOCKING_BACKLOG` | Drift kontrak audit, filter periode metrik/audit, aktor audit, halaman UC-13 (D-06) |
| `BLOCKED_EXTERNAL_DEPENDENCY` | API-09, API-13/14/15, sumber UC-04/05/06/11/13, keputusan PMD-02/03/06, role DB, browser tooling |
| `UNFINISHED_SPRINT_4_REQUIREMENT` | Integrasi nyata UC-07 (API-09) dan persistence UC-12 (API-13) |
| `CRITICAL_DEFECT` | Tidak ada defect kode kritis yang diketahui; ENV-001 bersifat lingkungan |

## 15. Team Ownership and Next Actions

| Pemilik | Area | Aksi berikutnya |
| --- | --- | --- |
| Adam (PM/Lead) | Repo, migrasi, audit, rilis | Setujui keputusan PMD-02/03/06; jadwalkan review PR #77; siapkan otorisasi staging; putuskan API-09/API-13 |
| Luthfi | Auth, sesi, RBAC, inbound backend | Review SRS-43/47/48; rate limit; API-09 bila disetujui |
| Vassell | Frontend/UI | Review SRS-25/53; polishing UI; jalankan checklist browser |
| Dwi | Rekonsiliasi, idempotency, DB | Review SRS-52/migrasi; implementasi API-13 setelah D-05/D-06 final |
| QA | Sprint 5 | E2E login→import→preview→cancel, RBAC/isolasi gudang, replay idempotency, migrasi/role |

Langkah segera tim (13 Desember): (1) review PR #77 dan commit pengambilalihan; (2) provision role
DB di UJI; (3) putuskan PMD prioritas; (4) jalankan checklist browser; (5) mulai polishing yang
disetujui. **Jangan** menandai Done tanpa bukti UAT.

## Completion Classification

**PARTIAL.**

- Selesai: stabilisasi repo, commit traceable, koreksi dokumentasi UC-16, provisi-role tooling,
  regresi penuh, investigasi SRS-44, register branch/PR/Jira, handover.
- Belum: approval/merge PR, deploy staging, verifikasi browser, keputusan PM/API, dan implementasi
  dependency backend wajib. Karena itu **bukan** UAT READY dan **bukan** production-ready.
