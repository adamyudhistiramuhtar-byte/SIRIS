# TEAM FINALIZATION HANDOFF

Dokumen ini membagi sisa pekerjaan setelah siklus implementasi primer. Kode
yang tercantum sudah ada di branch; status QA/UAT **belum** dicapai dan tidak
boleh diklaim selesai.

## Yang sudah diimplementasikan oleh pengembang primer

- Staging/validasi/preview UJI untuk UC-01, UC-02, UC-03, UC-09, UC-10, UC-16.
- Idempotency API-01, status API-04, pembatalan API-05, cutoff lock, audit `import.*`.
- Metrik supplier (UC-08), metrik persediaan (UC-14), pratinjau rekonsiliasi (UC-12).
- Audit read-only (UC-15).
- Autentikasi/sesi/RBAC dasar, navigasi berbasis role, dan pengalihan aman.
- Pemilih gudang aktif untuk sesi multi-gudang, penanganan 401 global, resume batch.
- Commit orchestration fail-closed; tidak ada writer domain yang diaktifkan.

## Prioritas finalisasi per area

### Review backend (independen)
- `apps/api/src/modules/imports/*` — transaksi, idempotency, cutoff, audit.
- `apps/api/src/auth/*` — sesi, CSRF, origin, otorisasi.
- `apps/api/src/modules/metrics/*`, `reconciliation/*`, `audit/*`.
- Reviewer disarankan: pemilik schema audit #22 dan reviewer backend.

### Polish frontend
- `apps/web/src/layouts/AppShell.vue` — switcher gudang, state responsif.
- `apps/web/src/pages/inbound/UjiInboundImportPage.vue` — alur resume, pesan.
- `apps/web/src/pages/*` — konsistensi loading/empty/error dan aksesibilitas.
- Reviewer disarankan: reviewer UI/UX.

### Perbaikan kecil
- Satukan pemetaan pesan error yang masih diduplikasi antar halaman.
- Tambah fokus/aria pada tabel dan dialog konfirmasi.
- Periksa teks istilah agar konsisten dengan DOC-07/DOC-08.

### QA dan E2E
- Jalankan suite penuh, typecheck, dan build.
- Uji E2E login → staging → validasi → preview → batal untuk tiap role.
- Uji 401, CSRF, gudang di luar assignment, dan replay idempotency.
- PostgreSQL: butuh DB UJI disposable; saat ini NOT RUN.

### Keamanan
- Verifikasi tidak ada data ACTUAL, tidak ada fallback fixture produksi.
- Verifikasi audit DENIED tanpa kebocoran ID batch.
- Verifikasi open-redirect tertutup (sudah ada `safe-redirect.ts`).

### UAT
- Butuh skrip dan peserta UAT (SRS-74/SRS-75).
- Jangan menandai Done tanpa bukti UAT.

## Per UC

| UC | Sudah ada | Belum / blocker | File kunci | Reviewer | QA |
|---|---|---|---|---|---|
| UC-01 | Staging/validasi/preview/resume | Commit domain | `modules/imports/*`, `UjiInboundImportPage.vue` | backend | E2E impor |
| UC-02 | Staging/validasi | Event domain INITIAL/CHANGE | sama | backend | kontrak event |
| UC-03 | Staging/validasi | Aturan partial/closing OD-06 | sama | backend | batas partial |
| UC-04 | Shell jujur | Sumber aturan exception | `IntegrationStatusPage.vue` | PM | — |
| UC-05 | Shell jujur | Sumber notifikasi | sama | PM | — |
| UC-06 | Shell jujur | Sumber WO | sama | PM | — |
| UC-07 | Halaman riwayat (fixture klien) | API/sumber backend | `InboundHistoryPage.vue` | frontend | integrasi API |
| UC-08 | API metrik + halaman | Eligibility final | `metrics.routes.ts`, `SupplierMetricsPage.vue` | PM + QA | oracle metrik |
| UC-09 | Staging + cutoff | Tabel stok domain | `UjiInboundImportPage.vue`, `cutoff-lock.ts` | backend | cutoff |
| UC-10 | Staging | Kontrak count domain | sama | backend | count |
| UC-11 | Shell view-only | Skema evidence | `IntegrationStatusPage.vue` | PM | — |
| UC-12 | Pratinjau rekonsiliasi | Simpan run (D-05/D-06) | `reconciliation/*` | backend | rekonsiliasi |
| UC-13 | Shell jujur | Riwayat run (D-06) | `IntegrationStatusPage.vue` | PM | — |
| UC-14 | API I-VAR + halaman | Latest-run/eligibility | `i-var.ts`, `InventoryMetricsPage.vue` | backend | metrik |
| UC-15 | Audit API + halaman | Append-only runtime bukti | `audit/*`, `AuditEventsPage.vue` | schema owner | audit |
| UC-16 | Validasi + preview | Reference revision | `import-validation/*` | backend | validasi |

## Bukti tes yang sudah ada

- `npx vitest run` — 45 file lulus, 2 di-skip; 460 lulus, 14 di-skip (baseline sebelum siklus).
- Tes baru siklus: `safe-redirect.spec.ts`, tambahan `AppShell.spec.ts`, tambahan `UjiInboundImportPage.spec.ts`.
- PostgreSQL: NOT RUN.

## Tambahan (`56bfad1`)

- `StockBalancePreview.vue` sudah dipakai pada `UjiInboundImportPage.vue` untuk
  jenis STOCK. QA perlu memverifikasi cutoff tanggal-saja, nilai null vs nol, dan
  baris yang tidak valid pada preview tersimpan.
- `PersistedPreview` menambah `cutoff_id`; perubahan ini aditif tetapi perlu
  direview bersama kontrak DOC-08 (khususnya status cutoff CF-04).
- build produksi `npm run build` PASS pada commit ini.
