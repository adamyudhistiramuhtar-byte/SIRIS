# Development Handoff — SIRIS (Sprint 4 / 9 Desember 2026)

Branch kerja: `feature/adam-sprint4-vertical-integration`
HEAD aktual: `7f8555d`; ahead 18 / behind 0 terhadap `origin/feature/adam-sprint4-vertical-integration` (`f57b2c1`); belum di-push.
Remote state: ahead 6 commit dari `origin`, belum di-push (sesi ini tidak mengubah ini).

## Ringkasan sesi terakhir

1. Recovery state: branch, HEAD, untracked files, migrasi, dan kontrak dipastikan.
2. Perbaikan keamanan/otorisasi: redaksi log error, siklus sesi login sukses, re-check
   otorisasi transaksional `FOR SHARE`, body pembatalan `{ reason }`, dan penolak wildcard
   `ALLOWED_ORIGIN`. Tes terfokus lulus; PostgreSQL belum dijalankan.
3. Penyelesaian akses UC-16: layar validasi impor baru (`/imports/validation`) berbasis
   endpoint staging UJI yang sudah ada, tanpa commit. Route, navigasi, dan matriks akses
   diperbarui bersama tes terkait.

## Status implementasi saat ini

- UC-01, UC-02, UC-03, UC-09, UC-10: staging + validasi + audit + preview + pembatalan.
- UC-07, UC-08, UC-12, UC-14: backend/komponen sebagian nyata (fixture UJI untuk metrik dan
  rekonsiliasi; history inbound masih fixture).
- UC-15: kegagalan/penolakan audit tercatat; verifikasi PostgreSQL menyusul.
- UC-16: layar validasi baru; backend domain commit/tabel domain belum tersedia.
- UC-04, UC-05, UC-06, UC-11, UC-13: placeholder/terblokir karena keputusan PM atau sumber
  yang belum ada.

## Hal yang perlu dilakukan berikutnya

1. Tunggu keputusan PM pada PM-001..PM-005 sebelum integrasi migrasi/PR #71.
2. Selesaikan API-04 (domain commit) dan API-01 (idempotency) setelah keputusan Adam.
3. Hubungkan UC-04/UC-05 ke source dan aturan bisnis final.
4. Hubungkan UC-11/UC-13 dengan keputusan skema dan kebijakan run.

Lihat `development-docs/NEXT_TASKS.md` dan `development-docs/PM_DECISION_REGISTER.md`.

## Pembaruan handoff terakhir

- Commit baru: `cc2afe1` (replay/konkurensi API-01), `f78560a` (API-04/API-05),
  `4b622e2` (cutoff lock), `877bfc8` (dokumentasi/regresi UC-16), `080caf3`
  (katalog audit kanonik `import.*`).
- Verifikasi: typecheck API/Web PASS; ESLint PASS; vitest terfokus 27 file /
  249 tes PASS. PostgreSQL NOT RUN; inventory migration per environment BLOCKED.
- Cutoff lock sudah tersedia tetapi tidak dipanggil writer (domain commit belum
  disetujui). Rekomendasi PM-003/domain commit ada di `PM_DECISION_REGISTER.md`.
- Empat file untracked tetap dipertahankan; tidak ada push/merge/PR approval.

## Handoff terakhir (commit `6edf3fd`)

- Commit baru sejak laporan sebelumnya: `080caf3` (audit kanonik), `be94fc9`
  (dokumen inventory + rekomendasi), `6edf3fd` (boundary cutoff & filter audit legacy).
- Tes: typecheck API/Web PASS, ESLint PASS, vitest terfokus 27 file / 253 tes PASS
  (termasuk 8 tes cutoff-lock dan 3 tes AuditEventsPage). PostgreSQL NOT RUN.
- Tidak ada domain writer/target table baru; semua kind EXPECTED/COMMITMENT/
  RECEIVING/STOCK/COUNT tetap fail-closed. Matriks lengkap ada di
  `IMPLEMENTATION_STATUS.md`.
- `proposed/012` PR #71 tidak diterapkan; konflik dengan `010` tercatat di
  `MIGRASI_REKONSILIASI_SPRINT4.md`.

## Handoff phase domain commit

- Commit baru: `7f8555d` — orkestrasi commit domain fail-closed + 11 tes;
  perubahan `scripts/migrate.mjs` (ledger SHA-256) dan proposal
  `database/migrations/proposed/013_reconcile_idempotency_scope.sql` (dulu `proposed/011`).
- Kelima writer tetap `SOURCE_REQUIRED`; tidak ada tabel target di migrasi
  `001`–`010`, tidak ada route commit yang diaktifkan, ACTUAL tetap ditolak.
- Tes: typecheck API/Web PASS, ESLint PASS, vitest terfokus 27 file / 264 tes
  PASS. PostgreSQL NOT RUN (tanpa Docker/pg_isready/env DB).
- Enam kode penolakan #22 sudah bersumber persis; review owner schema #22
  masih diperlukan untuk perubahan allowlist.

## Handoff siklus 10 Desember 2026 (`4cf7df6`)

- HEAD lokal `4cf7df6`; ahead 19 / behind 0 terhadap `origin/feature/...` (`f57b2c1`).
- Berkas baru: `apps/web/src/shared/navigation/safe-redirect.ts`,
  `apps/web/src/tests/safe-redirect.spec.ts`.
- Dokumen baru: `FULL_VERTICAL_DEVELOPMENT_BASELINE.md`,
  `FULL_VERTICAL_DEVELOPMENT_BACKLOG.md`, `UC_REQUIREMENT_TRACEABILITY.md`,
  `CROSS_MODULE_INTEGRATION_MATRIX.md`, `TEAM_FINALIZATION_HANDOFF.md`.
- Semua UC tetap: UC-04/05/06/11/13 `SOURCE_BLOCKED`; commit domain `SOURCE_REQUIRED`.
- Tes: suite penuh 467 lulus / 14 di-skip; typecheck PASS; ESLint web PASS.
- Belum di-push; belum ada review/QA/UAT.
