# Status Implementasi SIRIS — Sprint 4

Terakhir diperbarui: 9 Desember 2026
Branch: `feature/adam-sprint4-vertical-integration`
Basis commit: `c02bfb3` (setelah `f57b2c1`)

Dokumen ini mencatat kondisi implementasi aktual. Status QA/E2E/UAT/rilis **tidak** dinyatakan di sini.

## Sudah terimplementasi dan terintegrasi

| UC | Fitur | Backend | Frontend | Verifikasi |
|---|---|---|---|---|
| UC-01 | Impor referensi inbound (EXPECTED) | `modules/imports/*` staging + validasi + audit | `UjiInboundImportPage.vue` | unit/integration tersedia |
| UC-02 | Impor janji supplier (COMMITMENT) | pipeline staging bersama | `UjiInboundImportPage.vue` | unit |
| UC-03 | Impor penerimaan (RECEIVING) | pipeline staging bersama | `UjiInboundImportPage.vue` | unit |
| UC-09 | Impor stok (STOCK) | pipeline staging bersama | `UjiInboundImportPage.vue` | unit |
| UC-10 | Impor hitung fisik (COUNT) | pipeline staging bersama | `UjiInboundImportPage.vue` | unit |
| UC-07 | Riwayat inbound | — (fixture UJI sisi klien) | `InboundHistoryPage.vue` | unit |
| UC-08 | Metrik supplier | `GET /api/v1/inbound/metrics` (engine `features/supplier-metrics`) | `SupplierMetricsPage.vue` | `metrics-routes.test.ts`, `SupplierMetricsPage.spec.ts` |
| UC-12 | Rekonsiliasi stok (pratinjau hanya-baca) | `GET /api/v1/inventory/reconciliation` (engine `reconciliation-engine` + `reconciliation-preview`) | `ReconciliationPreviewPage.vue` | `reconciliation-routes.test.ts`, `ReconciliationPreviewPage.spec.ts` |
| UC-14 | Metrik persediaan (I-VAR) | `GET /api/v1/inventory/metrics` (engine `inventory-metrics/i-var`) | `InventoryMetricsPage.vue` | `metrics-routes.test.ts`, `InventoryMetricsPage.spec.ts` |
| UC-15 | Audit proses (staging/validasi/pembatalan, termasuk kegagalan/penolakan) | `audit/audit.repository.ts`, `modules/audit/audit.routes.ts`, `modules/imports/imports.routes.ts` | `AuditEventsPage.vue` | `audit-repository.test.ts`; unit/integration tersedia |
| UC-16 | Validasi impor | `modules/import-validation/*`, terintegrasi ke preview | — | `import-validation.test.ts` |

Catatan batas yang dijaga:

- Semua metrik/rekonsiliasi baru memakai fixture UJI sintetis dan menyatakan `data_status: UJI`, `contract_status: CANDIDATE/PROPOSED`, serta `open_decisions`.
- Rekonsiliasi UC-12 hanya satu run on-demand: tidak menyimpan run/line dan tidak memilih latest run.
- Mode ACTUAL dan commit domain tetap dinonaktifkan.

Pada sesi pengembangan ini (UC-15), kegagalan operasi impor kini direkam pada jejak audit:

- Staging gagal (`STAGING_FAILED`/`OUTCOME_UNKNOWN`) -> `IMPORT_STAGED`/`FAILURE`, transaksi audit dipisah setelah rollback operasi.
- Validasi gagal -> `IMPORT_VALIDATED`/`FAILURE`; penolakan otorisasi -> `IMPORT_VALIDATED`/`DENIED`.
- Pembatalan dengan batch tidak dapat divalidasi (`BATCH_STATE_INVALID`) atau ditolak -> `IMPORT_CANCELLED`/`DENIED`.
- Catatan batas: audit kegagalan diletakkan setelah rollback; event keamanan (denial) tidak menyertakan batch.

## Verifikasi yang dijalankan pada commit ini

- `npm run build:contracts`, `npm run build:api`, `npm run build:web` — lulus.
- `npm run typecheck --workspace=@siris/api`, `--workspace=@siris/web` — lulus.
- `npm run lint` — lulus.
- `npx vitest run` untuk `audit-repository`, `metrics-routes`, `reconciliation-routes`, `i-var`, `reconciliation-engine`, `SupplierMetricsPage`, `InventoryMetricsPage`, `ReconciliationPreviewPage` — 166 tes lulus (termasuk 2 tes audit repository baru).

Pengujian PostgreSQL (`SIRIS_RUN_PG_IMPORT_TESTS`) tidak dijalankan pada sesi ini; hasilnya belum diklaim.

## Sisa pekerjaan dan dependensi persis

| UC | Status | Dependensi yang belum tersedia |
|---|---|---|
| UC-04 | Placeholder | Aturan delay/mismatch (OD-06) belum final; sumber event exception belum disetujui. |
| UC-05 | Placeholder | Aturan prioritas/notifikasi inbound belum final. |
| UC-06 | Placeholder | Sumber referensi material Work Order belum tersedia (SOURCE REQUIRED). |
| UC-11 | Placeholder (hanya lihat) | Skema penyimpanan bukti dan izin mutasi unggah belum disetujui. |
| UC-13 | Placeholder | Persistensi `reconciliation_runs/lines` (D-05) dan kebijakan latest run (D-06) belum diputuskan. |
| UC-15 | Implementasi kegagalan/penolakan selesai; verifikasi PostgreSQL menyusul. | Katalog aksi perlu disetujui lebih lanjut (opsional); verifikasi database wajib sebelum klaim. |

## Langkah berikutnya

1. Setelah OD-06/CF-06 ditutup, hubungkan UC-04/UC-05 ke engine metrik dan audit yang ada.
2. Setelah D-05/D-06 ditutup, tambahkan tabel run/line dan jadikan UC-13 membaca riwayat tersimpan.
3. Setelah sumber WO tersedia, implementasikan UC-06 sebagai referensi hanya-baca dengan adapter eksplisit.
4. Setelah izin mutasi bukti disetujui, implementasikan UC-11 beserta penyimpanan berkas.
5. Lengkapi audit kegagalan/penolakan dengan katalog aksi yang disetujui, lalu verifikasi dengan PostgreSQL.
