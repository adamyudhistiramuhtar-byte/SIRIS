# Frontend Completion Report — Sprint 4

Tanggal: 12 Desember 2026
Baseline kode: `017a8b1` (sama dengan `5416015` untuk kode aplikasi; dua commit sesudahnya hanya skrip/docs)
Stack: Vue 3.5, Vue Router 4.5, Vite 6.1
Hasil test web: **228 lulus / 20 berkas** (bagian dari 487 lulus suite penuh)

## 1. Cakupan 17 layar

17 layar = 15 layar UC + Beranda + Login. Halaman utilitas `ForbiddenPage` dan `NotFoundPage`
tidak dihitung sebagai layar fungsional.

| # | Layar / Route | Komponen | UC | Data source | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | `/` Beranda | `HomePage.vue` | — | Sesi + ringkasan | Selesai |
| 2 | `/inbound/import-reference` | `UjiInboundImportPage.vue` (EXPECTED) | UC-01 | API nyata | Selesai (UJI) |
| 3 | `/inbound/import-commitment` | `UjiInboundImportPage.vue` (COMMITMENT) | UC-02 | API nyata | Selesai (UJI) |
| 4 | `/inbound/import-receiving` | `UjiInboundImportPage.vue` (RECEIVING) | UC-03 | API nyata | Selesai (UJI) |
| 5 | `/inbound/exceptions` | `IntegrationStatusPage.vue` | UC-04 | — | BLOCKED (sumber/OD-06) |
| 6 | `/inbound/notices` | `IntegrationStatusPage.vue` | UC-05 | — | BLOCKED (aturan prioritas) |
| 7 | `/materials/work-orders` | `IntegrationStatusPage.vue` | UC-06 | — | BLOCKED (SOURCE REQUIRED) |
| 8 | `/inbound/history` | `InboundHistoryPage.vue` | UC-07 | Fixture UJI | PARTIAL (API-09 belum ada) |
| 9 | `/inbound/metrics` | `SupplierMetricsPage.vue` | UC-08 | API nyata (UJI) | PARTIAL (tanpa filter periode) |
| 10 | `/inventory/import-stock` | `UjiInboundImportPage.vue` (STOCK) | UC-09 | API nyata | Selesai (UJI) |
| 11 | `/inventory/import-count` | `UjiInboundImportPage.vue` (COUNT) | UC-10 | API nyata | Selesai (UJI) |
| 12 | `/inventory/evidence` | `IntegrationStatusPage.vue` | UC-11 | — | BLOCKED (skema bukti) |
| 13 | `/inventory/reconcile` | `ReconciliationPreviewPage.vue` | UC-12 | `GET /inventory/reconciliation` | PARTIAL (hanya-baca; API-13 belum ada) |
| 14 | `/inventory/history` | `IntegrationStatusPage.vue` | UC-13 | — | BLOCKED (D-05/D-06) |
| 15 | `/inventory/metrics` | `InventoryMetricsPage.vue` | UC-14 | API nyata (UJI) | PARTIAL (tanpa filter periode) |
| 16 | `/audit` | `AuditEventsPage.vue` | UC-15 | `GET /audit/events` | PARTIAL (tanpa filter periode/aktor) |
| 17 | `/login` | `LoginPage.vue` | — | `POST /auth/login` | Selesai |

UC-16 **tidak** memiliki layar/route/menu mandiri; validasi berjalan internal melalui alur impor
(API-02). `ImportValidationPage.vue` dan route terkait sudah dihapus pada `710bd29`.

## 2. Navigasi, akses, dan otorisasi

- Menu per peran: `src/shared/access/navigation.ts`; matriks izin: `src/shared/access/access-matrix.ts`.
- Direct-URL guard: `src/router/access-guard.ts` mengalihkan ke `akses-ditolak` bila peran tidak berhak.
- Aksi disembunyikan **dan** ditolak di backend (bukan hanya menyembunyikan menu).
- Uji: `role-access.spec.ts` (17), `access-guard.spec.ts` (7), `cross-role-warehouse.spec.ts` (33),
  `AppShell.spec.ts` (8), `safe-redirect.spec.ts` (4) — semuanya lulus.

## 3. State, integrasi, dan UX

- State loading/empty/error/retry, sesi kedaluwarsa (401 global → login), dan halaman 404 tersedia.
- Pemilih gudang aktif untuk pengguna multi-gudang; perubahan mereset konteks halaman.
- Mode jujur: UC yang belum punya API menampilkan status integrasi/placeholder, bukan data atau
  transaksi palsu. Semua metrik/rekonsiliasi UJI menyatakan `data_status: UJI`.
- Responsif: drawer `AppShell` untuk layar kecil; tabel dapat digulir.
- Aksesibilitas: label/aria pada kontrol utama; `a11y-contrast.spec.ts` (7) lulus; token desain
  `424` sinkron dengan `design.md`.
- Build: JS 215,50 kB (gzip 68,94), CSS 38,89 kB (gzip 7,84).

## 4. Verifikasi browser — PENDING

Tidak ada Playwright/Cypress/Puppeteer (tidak ada di `package.json`, `node_modules`, maupun config).
Oleh karena itu **tidak ada klaim browser PASS**. Prosedur manual reproducible:

1. `npm run db:migrate` (role migrasi) lalu `npm run db:seed:uji-users`; jalankan `npm run dev:api`
   dan `npm run dev:web`.
2. Login sebagai PURCHASING, WAREHOUSE, PRODUCTION, MANAGEMENT (akun UJI).
3. Untuk setiap baris pada tabel §1, verifikasi: menu terlihat, akses langsung URL diizinkan/ditolak
   sesuai peran, aksi yang tidak berhak tidak tampil dan ditolak server, state loading/empty/error.
4. Uji alur UC-01/09: unggah fixture UJI, validasi, preview, batalkan, replay idempoten.
5. Cek console browser, tab Network (tidak ada 4xx/5xx tak terduga), dan log API.
6. Catat PASS/FAIL per baris; checklist 20 baris ada di `REMEDIASI_FRONTEND_2026-12-11.md` §10.

Sampai checklist diisi, seluruh bukti browser berstatus **PENDING**.

## 5. Sisa pekerjaan frontend

| Klasifikasi | Item |
| --- | --- |
| `POLISHING` | Penyatuan pesan error antarhalaman, fokus/aria tabel & dialog |
| `NON_BLOCKING_BACKLOG` | Filter periode metrik/audit, filter aktor audit, halaman UC-13 (D-06) |
| `BLOCKED_EXTERNAL_DEPENDENCY` | UC-04/05/06/11/13 (sumber/keputusan), UC-07 (API-09), UC-12 (API-13) |
