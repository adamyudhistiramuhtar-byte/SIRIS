# Defect and Blocker Register — Sprint 4

Tanggal: 12 Desember 2026
Baseline: `017a8b1`

Severity: **P0** keamanan/data loss/integritas transaksi; **P1** kegagalan UC inti/requirement
wajib; **P2** defect fungsional/usabilitas mayor; **P3** polishing.

## P0 — tidak ada

Tidak ada defect P0 yang teridentifikasi pada baseline ini (tidak ada secret terlacak, tidak ada
jalur data ACTUAL aktif, tidak ada operasi destruktif).

## P1 — wajib diselesaikan sebelum staging acceptance

### DB-001 — Tabrakan migrasi dengan PR #71
- **Deskripsi:** nomor/nama/skema `004`–`008` bertabrakan; `proposed/012` bergantung pada UNIQUE
  global yang dihapus `010`.
- **Reproduksi:** bandingkan `database/migrations/004..008` dengan PR #71
  (`feature/SRS-52-commit-idempotency-fase-b`).
- **Bukti:** `MIGRASI_REKONSILIASI_SPRINT4.md`; `IMPLEMENTATION_STATUS.md` §Konflik migrasi.
- **Root cause:** dua jalur pengembangan paralel menambah migrasi tanpa koordinasi.
- **Owner:** Adam (PM) + Dwi. **Dependency:** keputusan PM (PMD-02/06).
- **Next action:** tetapkan urutan/penomoran final, review schema owner, jangan terapkan `011/012`.
- **AC:** satu rantai migrasi disetujui, ledger konsisten, CI migrasi lulus.

### API-001 — API-09 `GET /inbound/history` belum ada (UC-07)
- **Deskripsi:** UC-07 hanya fixture klien; tidak ada endpoint riwayat.
- **Reproduksi:** `grep -r "inbound/history" apps/api` → tidak ada route.
- **Bukti:** `09_API_SPECIFICATION.md` L225-239; `IMPLEMENTATION_STATUS.md` L18.
- **Root cause:** kontrak belum disetujui; sumber event historis belum final.
- **Owner:** Luthfi/Adam. **Dependency:** keputusan kontrak API-09.
- **Next action:** finalkan kontrak, implementasi, test, ganti fixture.
- **AC:** endpoint + test; UC-07 memakai data nyata.

### API-002 — API-13/14/15 belum ada (UC-12/UC-13)
- **Deskripsi:** create/rekam run rekonsiliasi dan riwayat selisih tidak tersedia.
- **Reproduksi:** `grep -r "reconciliations" apps/api` → hanya `GET /inventory/reconciliation`.
- **Bukti:** DOC-09 API-13/14/15; `IMPLEMENTATION_STATUS.md` L20, L55.
- **Root cause:** D-05/D-06 (persistensi run/line, latest run) belum diputuskan.
- **Owner:** Dwi + PM. **Dependency:** D-05/D-06.
- **Next action:** putuskan skema, implementasi, test; UC-13 tetap placeholder sampai itu.
- **AC:** run/line tersimpan, endpoint + test, riwayat terbaca.

### UC-001 — Sumber/keputusan UC-04/05/06/11/13 belum ada
- **Deskripsi:** UC-04/05 (OD-06/CF-06), UC-06 (sumber WO), UC-11 (skema bukti) tetap placeholder.
- **Bukti:** `IMPLEMENTATION_STATUS.md` L139-142.
- **Root cause:** keputusan bisnis/sumber otoritatif belum tersedia.
- **Owner:** PM. **Dependency:** stakeholder/OD.
- **Next action:** tutup OD/CF dan sumber; jangan invent aturan.
- **AC:** requirement/sumber final + implementasi + test.

### GOV-001 — Review independen PR #77 belum ada
- **Deskripsi:** PR #77 head `017a8b1`, CI hijau, `mergeable_state=clean`, tetapi 0 review.
- **Bukti:** `PR_FINAL_REGISTER.md` (live GitHub API).
- **Root cause:** reviewer belum meninjau; agent tidak boleh self-approve.
- **Owner:** reviewer (Yunaaaaa13, vassellenha, dwiraniameru-source) + PM.
- **Next action:** reviewer meninjau; selesaikan thread; merge via proses.
- **AC:** approval sesuai aturan + thread resolved + CI pada SHA merge.

### STG-001 — Staging belum dideploy/diverifikasi
- **Deskripsi:** tidak ada deployment staging.
- **Root cause:** belum ada otorisasi PM, target hosting, dan secret.
- **Owner:** PM. **Dependency:** gate `STAGING_DEPLOYMENT_REPORT.md` §1.
- **Next action:** sediakan host/secret/otorisasi; jalankan runbook.
- **AC:** `STAGING_ACCEPTANCE_REPORT.md` semua kriteria PASS dengan bukti.

## P2 — mayor, tidak memblokir staging awal

### CON-001 — Drift kontrak audit
- **Deskripsi:** DOC-09 `GET /audit` + `mode/cursor/sort` vs implementasi `GET /audit/events` +
  `limit/offset`.
- **Bukti:** `apps/api/src/modules/audit/audit.routes.ts`; DOC-09 API-20.
- **Owner:** API owner/PM. **Next action:** selaraskan DOC-09 atau route.
- **AC:** satu kontrak kanonik + test.

### CON-002 — Filter periode metrik/audit dan aktor audit
- **Deskripsi:** `metrics.routes` hanya `warehouse_id`; audit tanpa periode/aktor.
- **Root cause:** belum ada di kontrak nyata; aktor belum dimodelkan.
- **Owner:** backend + PM. **Next action:** perluas kontrak bila disetujui, lalu implementasi.
- **AC:** parameter terdokumentasi + test + UI.

### DB-002 — Ownership migrator belum ditransfer
- **Deskripsi:** `siris_migrator` bukan pemilik objek; DDL memakai koneksi owner.
- **Bukti:** `DATABASE_VERIFICATION_REPORT.md` §4.
- **Owner:** Adam/Dwi. **Next action:** review lalu transfer ownership terencana.
- **AC:** migrasi berjalan sebagai role migrasi non-superuser.

### QA-001 — Verifikasi browser/AT belum dijalankan
- **Deskripsi:** tidak ada tooling otomasi; checklist manual belum diisi.
- **Owner:** QA/Vassell. **Next action:** jalankan `FRONTEND_COMPLETION_REPORT.md` §4.
- **AC:** 17 layar PASS/FAIL terdokumentasi.

### DOM-001 — Domain commit dan reason code #22
- **Deskripsi:** writer fail-closed; enam kode penolakan bisnis #22 belum final.
- **Owner:** PM. **Dependency:** DOMAIN-COMMIT + allowlist.
- **AC:** DTO/schema/replay disetujui, writer aktif dengan test, allowlist final.

## P3 — polishing

- Penyatuan pesan error antarhalaman.
- Fokus/aria tabel dan dialog.
- Konsistensi istilah DOC-07/08.

## Pembaruan 12 Desember 2026 — F0 s/d F3

- **F0 baseline (selesai):** `npm ci`, typecheck, lint, test, build hijau pada
  `feature/adam-sprint4-vertical-integration` setelah PR #80/#81 dan guard tes
  migrasi di-merge. Suite penuh terakhir: 521 lulus, 15 di-skip.
- **DB-001 (sebagian):** migrasi forward-only `012` (tabel domain) dan `013`
  (rekonsiliasi + evidence) ditambahkan; `proposed/013` diganti nama menjadi
  `proposed/014` agar tidak memakai nomor root. `001`–`011` tidak diubah.
- **DOM-001 (sebagian):** 5 writer default aktif untuk UJI, route commit dan
  idempotency `import.commit` ditambahkan. Verifikasi PostgreSQL **NOT RUN**.
- **API-001 (sebagian):** `GET /inbound/history` tersedia dengan scope
  warehouse/mode UJI, cursor, test route, dan UI SCR-07 terhubung ke API
  (fixture sisi klien dihapus). Verifikasi DB **NOT RUN**.
- **API-002 (sebagian):** API-13/14/15 tersedia dan menyimpan run/line; test
  kontrak route tersedia. Verifikasi DB **NOT RUN**.
- **Blocker tetap:** tidak ada akses GitHub API (`gh`/token) untuk menutup PR,
  memberi komentar, atau memperbarui Jira; tidak ada kredensial PostgreSQL
  untuk verifikasi runtime; review independen PR #77 (GOV-001) tetap terbuka.

## Sudah diselesaikan

- **ENV-001 (resolved):** dua test SRS-44 gagal karena runtime superuser. Diperbaiki via provisioning
  role (`siris_app`) dan `.env`; 13/13 lulus, suite 487/0.
- **DOC-001 (resolved):** referensi UC-16 lama pada dokumen tracking.
