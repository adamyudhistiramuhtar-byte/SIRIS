# Sprint 4 — Pemetaan Temuan Review Backend/API

Tanggal: 11 Desember 2026
Label mandat: Luthfi / backend-API
Review GitHub aktual: `Yunaaaaa13`, review `6296409312`, `CHANGES_REQUESTED`, `688af96`
Base remediasi: `688af96`
HEAD remediasi lokal: `e3e614e`

Tidak ada review backend GitHub atas nama Luthfi pada SHA yang diperiksa. Pemetaan di bawah mengikuti temuan aktual review `6296409312` dan mandat Phase 8. Jangan mengklaim Luthfi telah menyetujui remediasi ini.

## BE-01 — Idempotency `POST /imports`

**Temuan aktual:** record kedaluwarsa tidak ditangani; fingerprint memakai `JSON.stringify`; replay mendahului otorisasi; replay memakai `toApiBatchState`; konflik belum diaudit.

**Implementasi:** commit `b6244c2`.

- Reservation memakai UPSERT dengan syarat `expires_at <= CURRENT_TIMESTAMP`; key kedaluwarsa dapat dipakai request baru tanpa menghapus histori.
- Fingerprint memakai `stableJson`, sehingga objek metadata dengan urutan key berbeda menghasilkan hash yang sama.
- Row idempotency dikunci `FOR UPDATE`; `assertTransactionalAuthorization` dipanggil sebelum status replay, fingerprint conflict, dan pengembalian hasil.
- Replay mengembalikan `preview_state` aktual dan route memakai `toApiHistoryState`.
- `IDEMPOTENCY_CONFLICT` diaudit setelah rollback, dengan `context_safe` hanya memuat `kind` dan `failure_code`.

**Tes:**

| Kasus | Bukti |
| --- | --- |
| Key sama, payload sama | `apps/api/src/modules/imports/import-staging.repository.test.ts` |
| Key sama, payload berbeda | tes yang sama, `IDEMPOTENCY_CONFLICT` |
| TTL kedaluwarsa | tes takeover reservation |
| Dua request bersaing | tes `Promise.allSettled`, satu sukses dan satu `OUTCOME_UNKNOWN` |
| Urutan key metadata berbeda | tes canonical fingerprint |
| Nilai metadata berbeda | tes canonical fingerprint |
| Replay tanpa otorisasi | tes 403 sebelum query batch |
| Replay di luar scope gudang | tes 404 |
| Rollback dan audit | tes urutan `ROLLBACK` sebelum audit |
| Status riwayat | `toApiHistoryState` menghasilkan `INVALID` |
| Route PostgreSQL | tes opt-in replay, konflik, audit, dan TTL |

**Status:** implementasi dan tes lokal PASS. Re-review GitHub belum dilakukan.

## BE-02 — `commitDomainBatch`

**Temuan aktual:** belum ada pemeriksaan `preview_expires_at`; audit error memuat `idempotency_key`; reason code belum diisi.

**Implementasi:** commit `545b062`.

- `preview_expires_at` diperiksa dengan `CURRENT_TIMESTAMP` setelah batch dikunci.
- Preview kedaluwarsa menghasilkan `410 PREVIEW_EXPIRED` sebelum writer.
- Warning pada `validation_issues` memblokir writer sampai `acknowledgeWarnings` diberikan; kode `WARNING_ACKNOWLEDGEMENT_OPEN`.
- Status/fingerprint tetap divalidasi sebelum writer.
- Audit memakai allowlist alasan yang disetujui dan tidak lagi memuat idempotency key.

**Tes:** 15 tes `domain-commit.test.ts`, termasuk preview kedaluwarsa, preview invalid, warning belum diakui, warning diakui, writer tidak dipanggil, `STATE_CONFLICT`, `PREVIEW_EXPIRED`, dan tidak ada key sensitif pada context.

**Batas:** route `/commit` tetap tidak tersedia; lima writer tetap `SOURCE_REQUIRED`.

## BE-03 — Audit `DENIED`

**Temuan aktual:** staging `DENIED` tanpa `reasonCode`; validasi `ForbiddenError` masih menyertakan `batchId`.

**Implementasi:** commit `0f9bc1e`.

- Staging menulis `reasonCode: ACCESS_DENIED`.
- Validasi memisahkan security denial dari kegagalan bisnis; security denial menulis `batchId: null`, `ACCESS_DENIED`, dan `denial_reason`.
- Context validasi disiapkan sebelum lookup agar non-owner yang menghasilkan 404 tetap dapat diaudit sebagai security denial tanpa membocorkan batch.

**Tes:** dua assertion PostgreSQL opt-in untuk audit staging dan validasi, ditambah suite route UC-01.

## BE-04 — Line ending migrasi

**Temuan aktual:** `.gitattributes` tidak mencakup subfolder `proposed/`.

**Implementasi:** commit `e3e614e`.

- Aturan menjadi `database/migrations/**/*.sql text eol=lf`.
- `git check-attr eol` untuk `011` dan `proposed/013` menghasilkan `lf`.
- Tes urutan migrasi memverifikasi aturan baru dan tidak menemukan byte CR pada file root maupun `proposed/`.

**Status:** PASS lokal. CI Windows belum dijalankan; aturan Git bersifat lintas platform.

## Klaim yang tidak boleh dibuat

- Jangan menyatakan review Luthfi sudah APPROVED.
- Jangan menyatakan CI lulus pada `e3e614e` sebelum commit dipush.
- Jangan menyatakan route commit aktif atau writer domain siap.
- Jangan menyatakan tes PostgreSQL 16.6 lokal; yang dijalankan adalah PostgreSQL 18.6.
