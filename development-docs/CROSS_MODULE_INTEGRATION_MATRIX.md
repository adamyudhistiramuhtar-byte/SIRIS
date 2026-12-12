# CROSS MODULE INTEGRATION MATRIX

| Alur | Sumber | Tujuan | Pemicu | API | Dependensi data | Otorisasi | Error | Status | Bukti |
|---|---|---|---|---|---|---|---|---|---|
| Login → sesi | LoginPage | AppShell/session | submit login | `POST /auth/login`, `GET /auth/session` | `auth_sessions`, `user_warehouses` | kredensial + CSRF | 401/403/503 | IMPLEMENTED (UJI) | `auth.routes.test.ts`, `session-context.spec.ts` |
| Sesi kedaluwarsa | semua page | LoginPage | respons 401 | global handler di `main.ts` | cookie sesi | sesi | redirect + clear | IMPLEMENTED | `api-client.spec.ts` (regresi) |
| Ganti gudang | AppShell | semua page | pilih gudang | — | assignment sesi | kepemilikan gudang | tolak gudang luar assignment | IMPLEMENTED | `AppShell.spec.ts` |
| Impor → staging | UjiInboundImportPage | API staging | unggah fixture | `POST /imports` | `import_batches`, staging rows | role UC + gudang | 400/403/409/413/422/503 | IMPLEMENTED (UJI) | `UjiInboundImportPage.spec.ts`, repository tests |
| Impor → validasi | import pages | API validasi | tombol validasi | `POST /imports/:id/validation` | `validation_issues` | pemilik batch | 404/409/410 | IMPLEMENTED (UJI) | `import-preview.service`, `ImportValidationPage.spec.ts` |
| Batch → resume | riwayat batch | detail batch | tombol lanjutkan | `GET /imports/:id/preview` | preview tersimpan | pemilik batch | 404/410 | IMPLEMENTED | `UjiInboundImportPage.spec.ts` |
| Impor → audit | staging/validasi/batal | Audit page | operasi impor | event `import.*` | `audit_events` | warehouse + UC-15 | redaksi konteks | IMPLEMENTED (UJI) | `audit-repository.test.ts` |
| Impor → commit domain | staging | domain tables | commit | — | tabel domain belum ada | owner-only | `SOURCE_REQUIRED`/`MODE_NOT_ENABLED` | BLOCKED | `domain-commit.test.ts` |
| Rekonsiliasi | stock+count fixture | metrik I-VAR | jalankan | `GET /inventory/reconciliation` | master material + fixture | UC-12 + gudang | 403/422 | PARTIAL | `reconciliation-*.test.ts` |
| Metrik supplier | fixture | Supplier page | muat | `GET /inbound/metrics` | fixture | UC-08 + gudang | 403 | PARTIAL | `metrics-routes.test.ts` |
| Metrik persediaan | fixture | Inventory page | muat | `GET /inventory/metrics` | fixture | UC-14 + gudang | 403 | PARTIAL | `i-var.test.ts` |

## Prinsip integrasi yang dijaga

- Satu `apiClient` dengan parsing envelope, CSRF, correlation ID, dan penanganan 401.
- Backend tetap otoritas akses; frontend hanya menyaring tampilan.
- ACTUAL ditolak; semua alur data memakai label UJI.
- Tidak ada respons sukses palsu atau fallback fixture pada jalur produksi.
- `COMMITTED` hanya boleh setelah penulisan domain nyata (saat ini belum aktif).
