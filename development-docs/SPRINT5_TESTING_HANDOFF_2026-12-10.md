# Handoff Pengujian Sprint 5

- Tanggal: 2026-12-10 13:16 WIB
- Baseline kode: `7ff0e12` (`feature/adam-sprint4-vertical-integration`)
- PR acuan: #77
- Backlog rinci: `SPRINT5_DEFERRED_TESTING_BACKLOG_2026-12-10.md`
- Status: **DEFERRED — belum ada pengujian Sprint 4/Sprint 5 yang dijalankan.**
- Pemilik keputusan: PM Adam.

## Tujuan

Menyediakan urutan eksekusi, dependency, bukti, dan batas yang dapat direproduksi pada Sprint 5 tanpa mengubah keputusan bisnis atau mengaktifkan fitur yang belum disetujui.

## Entry Criteria

1. PM menyetujui dimulainya Sprint 5 testing.
2. PR #77 sudah melewati review independen atau temuan blocking sudah diputuskan.
3. Environment PostgreSQL UJI terpisah tersedia dan URL-nya tercatat.
4. Migrasi yang disetujui sudah diterapkan dengan ledger/checksum tervalidasi; `proposed/013` (dulu `011`) dan `proposed/012` hanya jika disetujui.
5. Akun UJI per role dan assignment gudang ganda tersedia.
6. Fixture UJI lima jenis tersedia dan berlabel UJI.
7. Variabel lingkungan minimum tersedia:
   - `DATABASE_URL`
   - `SIRIS_UJI_AUTH_ENABLED=true`
   - `SIRIS_SESSION_COOKIE_SECURE` sesuai environment
   - `SIRIS_UJI_IMPORT_MAX_BYTES>0`
   - `SIRIS_UJI_PREVIEW_TTL_SECONDS>0`
   - `SIRIS_RUN_PG_IMPORT_TESTS=1` untuk tes PostgreSQL

## Baseline dan Bukti

- Catat `git rev-parse HEAD` sebelum eksekusi.
- Setiap hasil harus menyebut SHA, environment, perintah, timestamp, dan artefak log.
- Jangan mencampur data ACTUAL dan UJI.
- Jangan menyalin data operasional mitra.
- Jangan menggunakan CI PR sebagai pengganti bukti eksekusi lokal/Sprint 5; CI hanya metadata eksternal.

## Urutan Eksekusi

| Urutan | Item backlog | Fokus | Dependency |
|---|---|---|---|
| 1 | TST-01 | Unit test backend dan regresi BE-01/04/05/06/07 | Node/Vitest |
| 2 | TST-03 | PostgreSQL runtime import preview | DB UJI + migrasi |
| 3 | TST-02 | Integration stage → validate → preview → cancel | DB UJI + akun |
| 4 | TST-08 | Idempotency replay/concurrency | DB UJI |
| 5 | TST-09 | Cutoff transaction STOCK/COUNT | DB UJI + cutoff |
| 6 | TST-10 | Audit integrity dan legacy | DB UJI |
| 7 | TST-05 | Session/auth lifecycle | DB UJI |
| 8 | TST-06 | Authorization/cross-warehouse | akun multi-gudang |
| 9 | TST-07 | CSRF/origin | browser/proxy UJI |
| 10 | TST-11 | Frontend component | Vitest/Vue Test Utils |
| 11 | TST-12 | Accessibility | browser + axe/manual |
| 12 | TST-04 | E2E import workflow | web + API + DB |
| 13 | TST-13 | Regression suite | baseline test count |
| 14 | TST-14 | Security testing | environment terisolasi |
| 15 | TST-15 | UAT | stakeholder + data UJI |
| 16 | TST-16 | Deployment readiness | staging |

## Exit Criteria

- Semua item memiliki status eksplisit: `PASS`, `FAIL`, `SKIPPED`, `NOT RUN`, atau `BLOCKED`.
- Tidak ada `PASS` tanpa log/artefak.
- Temuan blocking memiliki owner, commit perbaikan, dan bukti retest.
- `SOURCE_BLOCKED` tetap dicatat untuk UC-04/05/06/11/13.
- Domain writer dan mode ACTUAL tidak diaktifkan tanpa keputusan PM.
- Laporan akhir menyebut SHA yang diuji dan batas yang belum terverifikasi.

## Known Blockers Saat Handoff

- PostgreSQL runtime belum tersedia pada sesi ini.
- Migrasi `011/012` dan tabrakan 004–008 menunggu keputusan PM.
- Enam kode penolakan SRS-52 dan allowlist audit menunggu keputusan.
- Domain commit kelima kind tetap `SOURCE_REQUIRED`.
- UC-04/05/06/11/13 tetap `SOURCE_BLOCKED`.

## Larangan

- Jangan menjalankan pengujian sebelum otorisasi PM.
- Jangan mengubah test untuk membuat hasil lulus.
- Jangan mengklaim UAT atau production readiness tanpa bukti.
- Jangan menerapkan migrasi proposed tanpa persetujuan.
- Jangan merge PR #77 tanpa approval independen dan keputusan PM.
