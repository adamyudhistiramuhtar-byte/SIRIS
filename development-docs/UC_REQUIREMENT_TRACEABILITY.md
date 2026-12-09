# UC REQUIREMENT TRACEABILITY

Matriks ini mencatat implementasi **aktual** per Use Case. FR/NFR/TC asli belum
tersedia lengkap; sel yang tidak memiliki sumber eksplisit ditandai
`SOURCE_REQUIRED` dan tidak diisi dengan nomor karangan.

Status yang dipakai: `NOT_STARTED`, `SHELL_VISIBLE`, `FRONTEND_PARTIAL`,
`BACKEND_PARTIAL`, `VERTICAL_SLICE_PARTIAL`, `VERTICAL_SLICE_IMPLEMENTED`,
`SOURCE_BLOCKED`, `INTEGRATION_BLOCKED`, `READY_FOR_TEAM_REVIEW`, `READY_FOR_QA`.

| UC | Modul | Requirement | Route | Page/Component | API | Backend | Data | Role | Tes | Status | Gap |
|---|---|---|---|---|---|---|---|---|---|---|---|
| UC-01 | Inbound Reference Import | SOURCE_REQUIRED (SRS-16/17) | `/inbound/import-reference` | `pages/inbound/UjiInboundImportPage.vue` (kind EXPECTED) | `POST /imports`, `GET /imports`, `POST /imports/:id/validation`, `GET /imports/:id/preview`, `POST /imports/:id/cancellation` | `modules/imports/imports.routes.ts`, `import-staging.repository.ts`, `import-preview.service.ts` | `import_batches`, staging rows, `validation_issues` (UJI) | PURCHASING | `UjiInboundImportPage.spec.ts`, `import-staging.repository.test.ts` | VERTICAL_SLICE_PARTIAL | Fixture JSON UJI; commit domain `SOURCE_REQUIRED` |
| UC-02 | Supplier Commitment Import | SOURCE_REQUIRED (SRS-18) | `/inbound/import-commitment` | same page (kind COMMITMENT) | same staging API | same | same staging | PURCHASING | same | VERTICAL_SLICE_PARTIAL | Event INITIAL/CHANGE belum dipersist ke tabel domain |
| UC-03 | Receiving Import | SOURCE_REQUIRED (SRS-19) | `/inbound/import-receiving` | same page (kind RECEIVING) | same staging API | same | same staging | WAREHOUSE | same | VERTICAL_SLICE_PARTIAL | Aturan partial/closing OD-06 belum diputuskan |
| UC-04 | Inbound Exceptions | SOURCE_BLOCKED (SRS-20) | `/inbound/exceptions` | `IntegrationStatusPage.vue` | — | — | — | PURCHASING, WAREHOUSE | `role-access.spec.ts` | SOURCE_BLOCKED | Aturan delay/mismatch belum ada |
| UC-05 | Inbound Notifications | SOURCE_BLOCKED (SRS-21) | `/inbound/notices` | `IntegrationStatusPage.vue` | — | — | — | PURCHASING, WAREHOUSE | `role-access.spec.ts` | SOURCE_BLOCKED | Sumber notifikasi belum ada |
| UC-06 | WO Material Reference | SOURCE_BLOCKED (SRS-22) | `/materials/work-orders` | `IntegrationStatusPage.vue` | — | — | — | PURCHASING, PRODUCTION | `role-access.spec.ts` | SOURCE_BLOCKED | Sumber WO otoritatif belum ada |
| UC-07 | Inbound History | SOURCE_REQUIRED (SRS-23) | `/inbound/history` | `pages/inbound/InboundHistoryPage.vue` | — | — | fixture klien `database/fixtures/uji/*` | PURCHASING, WAREHOUSE | `InboundHistoryPage.spec.ts` | FRONTEND_PARTIAL | Belum ada API; fixture klien, bukan backend |
| UC-08 | Supplier Metrics | SRS-24 (CANDIDATE) | `/inbound/metrics` | `pages/inbound/SupplierMetricsPage.vue` | `GET /inbound/metrics` | `modules/metrics/metrics.routes.ts`, `features/supplier-metrics` | fixture UJI berversi | PURCHASING, MANAGEMENT | `SupplierMetricsPage.spec.ts`, `supplier-metrics.test.ts`, `metrics-routes.test.ts` | VERTICAL_SLICE_PARTIAL | Eligibility OD-06/CF-06 belum final |
| UC-09 | Stock Import | SOURCE_REQUIRED (SRS-25/26) | `/inventory/import-stock` | `UjiInboundImportPage.vue` (kind STOCK) | staging API | same + `cutoff-lock.ts` | staging + cutoff UJI | WAREHOUSE | same | VERTICAL_SLICE_PARTIAL | Tabel stok domain belum ada |
| UC-10 | Physical Count Import | SOURCE_REQUIRED (SRS-27) | `/inventory/import-count` | `UjiInboundImportPage.vue` (kind COUNT) | staging API | same | staging | WAREHOUSE | same | VERTICAL_SLICE_PARTIAL | Kontrak count domain belum disetujui |
| UC-11 | Stock Evidence | SOURCE_BLOCKED (SRS-28) | `/inventory/evidence` | `IntegrationStatusPage.vue` | — | — | — | WAREHOUSE | `role-access.spec.ts` | SOURCE_BLOCKED | Skema evidence/storage belum ada; view-only |
| UC-12 | Stock Reconciliation | SRS-29 (PROPOSED) | `/inventory/reconcile` | `pages/inventory/ReconciliationPreviewPage.vue` | `GET /inventory/reconciliation` | `modules/reconciliation/*` | fixture UJI + master material | WAREHOUSE | `ReconciliationPreviewPage.spec.ts`, `reconciliation-*.test.ts` | VERTICAL_SLICE_PARTIAL | Tidak menyimpan run; D-05/D-06 terbuka |
| UC-13 | Reconciliation History | SOURCE_BLOCKED (SRS-31) | `/inventory/history` | `IntegrationStatusPage.vue` | — | — | — | WAREHOUSE, MANAGEMENT | `role-access.spec.ts` | SOURCE_BLOCKED | Riwayat run belum disetujui (D-06) |
| UC-14 | Inventory Metrics | SRS-32 (PROPOSED) | `/inventory/metrics` | `pages/inventory/InventoryMetricsPage.vue` | `GET /inventory/metrics` | `modules/inventory-metrics/i-var.ts` | fixture UJI | WAREHOUSE, MANAGEMENT | `InventoryMetricsPage.spec.ts`, `i-var.test.ts` | VERTICAL_SLICE_PARTIAL | Latest-run/eligibility terbuka |
| UC-15 | Audit Process | SRS-33 | `/audit` | `pages/AuditEventsPage.vue` | `GET /audit/events` | `modules/audit/audit.routes.ts`, `audit/audit.repository.ts` | `audit_events` | WAREHOUSE | `AuditEventsPage.spec.ts`, `audit-repository.test.ts` | VERTICAL_SLICE_PARTIAL | Append-only di DB; runtime hanya UJI |
| UC-16 | Import Validation | SRS-34/SRS-51 | `/imports/validation` | `pages/ImportValidationPage.vue` | `POST /imports/:id/validation`, `GET /imports/:id/preview`, `GET /imports` | `modules/import-validation/*`, `import-preview.service.ts` | `validation_issues`, `import_batches` | PURCHASING, WAREHOUSE | `ImportValidationPage.spec.ts`, `import-validation.test.ts` | VERTICAL_SLICE_PARTIAL | Reference revision `SOURCE REQUIRED` |

## Shared foundation yang sudah dipakai lintas UC

- Autentikasi/sesi: `apps/api/src/auth/*`, `apps/web/src/shared/session/session-context.ts`.
- RBAC + gudang: `apps/web/src/shared/access/*`, `auth.middleware.ts` (`isUseCaseRoleAllowed`).
- API client + CSRF + 401: `apps/web/src/shared/api/client.ts`.
- Audit: `apps/api/src/audit/audit.repository.ts`.
- Staging/validasi: `apps/api/src/modules/imports/*`, `modules/import-validation/*`.
- Commit orchestration fail-closed: `apps/api/src/modules/imports/domain-commit.ts` (tidak diaktifkan).

## Catatan sumber

- Nomor FR/NFR/TC asli belum tersedia; jangan mengisi `SOURCE_REQUIRED` dengan ID baru.
- Sumber PM terbaru tetap `PM_DECISION_REGISTER.md`.
