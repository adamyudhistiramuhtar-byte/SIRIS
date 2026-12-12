# Deskripsi Final PR #77 (Siap Digunakan)

Tanggal: 11 Desember 2026
PR: #77
Base: `develop` (`cf83dc4`)
Head kode terverifikasi: `fe1eee4`
Head kode/CI: `2c10a37` (tip PR memuat dokumen Phase 7)
Status review: `CHANGES_REQUESTED` (belum ada approval)
Commit dokumen Phase 7 ditambahkan setelah koreksi CI; gunakan head PR terbaru
untuk melihat dokumen ini.

> Catatan operasional: lingkungan eksekusi tidak memiliki `gh` maupun token
> tulis GitHub. Deskripsi PR **belum dapat diperbarui melalui API**. Maintainer
> harus menyalin isi di bawah ke deskripsi PR secara manual. Jangan mengklaim
> pembaruan sudah dilakukan sebelum benar-benar tersimpan di GitHub.

## Ringkasan

Sprint 4 menghubungkan frontend, API, database, audit, dan alur impor UJI
(end-to-end) dengan batas keamanan yang eksplisit. ACTUAL tetap tidak aktif.
Domain writer tetap `SOURCE_REQUIRED`. Migrasi kanonik `001`–`011` diterapkan
secara forward-only; usulan `013` tidak dieksekusi; migrasi PR #71 belum
direkonsiliasi.

## Commit dan Scope

- Rentang kode: `cf83dc4..2c10a37` (60 commit, 197 file; ukuran diff tidak
  dihitung ulang di Phase 7).
- Kode runtime terverifikasi: `fe1eee4`.
- Perubahan utama:
  - Autentikasi sesi UJI, CSRF, origin, role, dan isolasi gudang.
  - Staging/preview/validate/cancel/commit fail-closed untuk UJI.
  - Idempotency stage dan replay; commit domain belum diaktifkan.
  - Audit append-only dengan allowlist reason code.
  - Histori `INVALID`, guard `MODE_NOT_ENABLED`, retensi isu terbaru.
  - Frontend AppShell, navigasi role, pemilih gudang, state/error, aksesibilitas.
  - Migrasi `001`–`011` dan ledger checksum.
  - Template staging tanpa kredensial.

## Frontend

- `apps/web/src/layouts/AppShell.vue`: shell, navigasi role, gudang, mobile,
  `aria-*`.
- `apps/web/src/shared/access/access-matrix.ts` dan `navigation.ts`: matriks
  halaman/aksi per role.
- `apps/web/src/router/access-guard.ts`: redirect login dan penolakan akses.
- `apps/web/src/pages/inbound/UjiInboundImportPage.vue`: unggah, validasi,
  preview, pembatalan, pesan error.
- `apps/web/src/pages/AuditEventsPage.vue`, `InboundHistoryPage.vue`: audit dan
  histori.
- `apps/web/src/shared/api/client.ts`: credential, abort, pemetaan error.

## Backend

- `apps/api/src/auth/*`: sesi, CSRF, origin, role, otorisasi transaksional.
- `apps/api/src/modules/imports/*`: staging, preview, cutoff, commit
  fail-closed, pembatalan, idempotency.
- `apps/api/src/audit/audit.repository.ts` dan `modules/audit/audit.routes.ts`:
  audit dan filter reason code.
- `apps/api/src/middleware/*`: correlation ID, error, redaksi log.
- `apps/api/src/shared/db/pool.ts`: runtime pool.

## Database

| Versi | Isi |
| --- | --- |
| 001–003 | Baseline |
| 004 | Sesi auth |
| 005 | Persistensi preview/staging UJI |
| 006 | Metadata sumber |
| 007 | Lebar versi validasi |
| 008 | Audit append-only |
| 009 | Referensi batch audit |
| 010 | Idempotency actor+action+key |
| 011 | Allowlist `reason_code` |

Usulan `proposed/013_reconcile_idempotency_scope.sql` tidak dieksekusi; proposal
ini memuat penjaga actor untuk baris baru tetapi belum disetujui.
PR #71 `proposed/012` tidak kompatibel dengan kanonik `010`.

## Tata Kelola Migrasi

- Migrasi root unik dan berurutan; `proposed/` tidak dieksekusi runner.
- Fresh DB: 11/11 migrasi, 13 tabel.
- UJI: ledger 11 baris, checksum drift 0, file hilang 0.
- Runtime: `siris_app`, `super=false`, `CREATE TABLE` ditolak `42501`.
- Audit: append-only; baris historis tetap ada.
- Guard: `migration-sequence.test.ts` 5/5; suite database 18/18.
- PR #71: `SCHEMA_RECONCILIATION_PENDING`; migrasi `004`–`008` ditolak apa
  adanya dan tidak diterapkan.

## Status PMD-01–PMD-12

| PMD | Status |
| --- | --- |
| PMD-01 | `IMPLEMENTED_VERIFIED` |
| PMD-02 | `IMPLEMENTATION_IN_PROGRESS` |
| PMD-03 | `IMPLEMENTED_VERIFIED` |
| PMD-04 | `IMPLEMENTED_VERIFIED` |
| PMD-05 | `IMPLEMENTED_VERIFIED` |
| PMD-06 | `IMPLEMENTED_VERIFIED` |
| PMD-07 | `PM_DECIDED` (Sprint 5) |
| PMD-08 | `PM_DECIDED` |
| PMD-09 | `PM_DECIDED` |
| PMD-10 | `PM_DECIDED` |
| PMD-11 | `DEFERRED` |
| PMD-12 | `DEFERRED` |

## Bukti Tes Terbaru (lokal, Phase 7)

| Pemeriksaan | Hasil | Sifat |
| --- | --- | --- |
| `npm test` | 493 lulus, 1 skip | Lokal |
| Typecheck | Lulus | Lokal |
| Lint | Lulus | Lokal |
| Suite database | 18/18 | Lokal |
| PG opt-in import route | 1/1 | Lokal |
| Build | Lulus | Lokal |
| Web digest | `180e216704117ee6` | Lokal |
| API digest | `3b02e29ddab80133` | Lokal |
| E2E browser | 11/11, 0 pageerror/failedReq/5xx | Lokal, data UJI |
| CI migrasi | Berjalan (tidak skip) pada `2c10a37` | GitHub Actions |

## Bukti Historis

- Phase 3 E2E: 11/11 PASS dengan Chrome sistem; artifact
  `/tmp/siris-e2e-results.json`.
- Phase 5 fresh DB: 11/11 migrasi, 6 kode alasan, invalid ditolak, runtime
  least privilege.
- Bukti historis tidak diubah; hasil Phase 6 dijalankan ulang dan dicatat
  terpisah.

## CI

- `application-ci`: sukses pada `2c10a37`; tes migrasi berjalan dengan
  PostgreSQL 16.6 dan role runtime non-superuser.
- `repository-checks`: sukses pada `2c10a37`.
- CI tidak menjalankan staging atau production.

## Reviewer

| Reviewer | Fokus | Status |
| --- | --- | --- |
| `Yunaaaaa13` | Backend/API | Diminta, belum review |
| `dwiraniameru-source` | Database/schema | `CHANGES_REQUESTED` pada `151de4e` (body menyebut `f761d07`) |
| `vassellenha` | Frontend | Diminta, belum review |

Paket review:
`development-docs/review-packets/SPRINT4_REVIEW_PACKET_*.md`.

## Keterbatasan yang Diketahui

1. **Review `CHANGES_REQUESTED`; 0 approval.** Blocker migrasi #71, temuan
   `reason_code`/fingerprint, dan skenario upgrade #71 belum ditutup.
2. **PR #71 belum direkonsiliasi.** `004`–`008` ditolak apa adanya;
   `proposed/012` mensyaratkan UNIQUE global yang dihapus kanonik `010`.
3. **Staging belum dideploy.** Tidak ada host/domain/TLS/secret/otorisasi PM.
   Localhost bukan staging.
4. **Belum ada staging acceptance.** E2E lokal bukan bukti staging.
5. `NODE_ENV=production` menolak `SIRIS_UJI_AUTH_ENABLED=true`, sehingga alur
   terautentikasi UJI pada staging production-like memerlukan keputusan PM.
6. Batas impor default 0; uji impor staging memerlukan nilai UJI yang disetujui.
7. ACTUAL, domain writer nyata, UC-11/UC-13 tetap ditunda.
8. Temuan rendah idempotency actor baru dimitigasi di proposal `013`; `010`
   tetap immutable dan perbaikan penuh menunggu schema owner.

## Tes yang Ditunda

- PMD-07/08/09/10 (backlog/COUNT/rilis berikutnya).
- Commit domain nyata untuk lima jenis impor.
- Aktivasi ACTUAL dan rekonsiliasi datanya.
- Matriks staging penuh: auth, RBAC, isolasi gudang, impor, audit, idempotency,
  error, keamanan, E2E staging.
- Uji beban/ketahanan dan uji keamanan independen di luar cakupan Sprint 4.

## Status Staging

`STAGING_PREPARED`: template dan runbook ada; **belum deployed, belum
accepted**. Status Sprint 4: `SPRINT4_PARTIAL_BLOCKED` sampai review, PR #71,
dan staging selesai.

## Checklist Sebelum Merge

- [ ] Minimal satu approval independen pada SHA kode terbaru.
- [ ] Semua `Request changes` ditutup, termasuk blocker migrasi dan temuan
      `reason_code`/fingerprint.
- [ ] Keputusan schema owner PR #71 tercatat dan tes upgrade #71 tersedia.
- [ ] CI hijau pada SHA final.
- [ ] Tidak ada konflik dengan `develop`.
- [ ] Staging/acceptance atau waiver PM tercatat.
- [ ] Deskripsi GitHub benar-benar diperbarui dari dokumen ini; dokumen ini
      sendiri bukan bukti deskripsi sudah berubah.
