# Independent Backend Code Review — Sprint 4

- Tanggal: 2026-12-10
- Reviewer: Senior Full-Stack Engineer (independent review)
- Basis kode: `b006097` + perubahan Sprint 4 pada branch `feature/adam-sprint4-vertical-integration`
- Ruang lingkup: import staging, validation, preview, cancellation, cutoff lock, audit, authentication/authorization.
- Batas sprint: **tidak ada eksekusi test suite baru**. Seluruh temuan berstatus `PENDING VERIFICATION` sampai sprint pengujian berikutnya, kecuali dinyatakan sebagai temuan statis murni.

## Ringkasan

Review menemukan beberapa isu integritas transaksi dan pertahanan berlapis. Lima perbaikan aman diterapkan pada sprint ini (null cutoff, replay fingerprint, pemetaan serialization failure, klasifikasi audit pembatalan, dan guard preview INVALID pada orkestrasi commit domain). Temuan yang membutuhkan keputusan PM atau pengujian runtime tidak diubah dan dicatat sebagai deferred.

## Temuan

| Finding ID | Severity | File | Location | Evidence | Impact | Recommendation | Action |
|---|---|---|---|---|---|---|---|
| BE-01 | High | `apps/api/src/modules/imports/domain-commit.ts` | `commitDomainBatch` | Status hanya diperiksa `batch.status !== 'VALIDATED'`; `batch.preview_state` tidak diperiksa. | Batch yang preview-nya `INVALID` tetap berstatus DB `VALIDATED`, sehingga writer (jika kelak diaktifkan) dapat menulis data yang gagal validasi. | Tolak commit bila `preview_state !== 'VALID'` dan tambahkan test regresi pada sprint pengujian. | Fix (guard `INVALID`/`null`) / PENDING VERIFICATION |
| BE-02 | High | `apps/api/src/auth/auth.routes.ts` | `POST /auth/login` | Tidak ada rate limit, lockout, atau backoff pada login. | Brute force kredensial UJI; dampak dibatasi karena autentikasi UJI tidak aktif di production. | Terapkan rate limit per akun/IP dan catat audit login gagal; verifikasi pada security testing sprint berikutnya. | Defer / PM Decision |
| BE-03 | Medium | `apps/api/src/modules/imports/domain-commit.ts` | `commitDomainBatch` | Tidak ada pemeriksaan `preview_expires_at` terhadap jam database. | Preview kedaluwarsa dapat di-commit bila writer diaktifkan; kode `PREVIEW_EXPIRED` belum ditegakkan di jalur commit. | Tambahkan pemeriksaan `preview_expires_at <= CURRENT_TIMESTAMP` sebelum writer; gunakan keputusan kontrak SRS-52. | Defer / PM Decision |
| BE-04 | Medium | `apps/api/src/modules/imports/domain-commit.ts` | cutoff check | `cutoffId: batch.cutoff_id ?? ''` dikirim ke query UUID. | Batch STOCK/COUNT tanpa cutoff menghasilkan error PostgreSQL 22P02 dan respons 500, bukan `CUTOFF_UNVERIFIED`. | Guard `cutoffId` kosong sebelum query. | Fix — `cutoff-lock.ts` |
| BE-05 | Medium | `apps/api/src/modules/imports/import-staging.repository.ts` | replay idempotency | `if (storedFingerprint && ...)` melewati perbandingan saat fingerprint tersimpan null. | Key yang sama dengan payload berbeda dapat replay batch lama bila record legacy tidak memiliki fingerprint. | Bandingkan fingerprint secara ketat; null tidak boleh lolos. | Fix |
| BE-06 | Medium | `apps/api/src/modules/imports/import-preview.service.ts` | `validate` / `getPreview` catch | `REPEATABLE READ` + `FOR UPDATE` dapat memunculkan SQLSTATE `40001`/`40P01` saat cancel/validate bersamaan. | Race condition tampil sebagai 500 `INTERNAL_SERVER_ERROR`, bukan konflik state yang dapat ditangani UI. | Petakan `40001`/`40P01` ke `409 BATCH_STATE_CHANGED`. | Fix |
| BE-07 | Medium | `apps/api/src/modules/imports/imports.routes.ts` | cancellation catch | `BATCH_STATE_INVALID` diklasifikasikan `DENIED` dan `batch_id` di-null-kan. | Konflik state yang sah kehilangan referensi batch pada audit dan tercampur dengan penolakan keamanan. | Hanya 403/404 yang `DENIED`; konflik state menjadi `FAILURE` dengan `batch_id` dipertahankan. | Fix |
| BE-08 | Medium | `apps/api/src/modules/imports/import-staging.repository.ts` | `createBatch` catch | Audit `FAILURE` ditulis best-effort dengan `.catch(() => undefined)`. | Jika audit juga gagal (DB down), kegagalan staging tidak memiliki jejak audit. | Definisikan kebijakan outbox/retry audit; jangan diam-diam menelan kegagalan audit pada sprint pengujian. | Defer / PM Decision |
| BE-09 | Medium | `apps/api/src/modules/imports/domain-commit.ts` | `commitDomainBatch` | `idempotencyKey` hanya dicatat di audit, tidak dipakai untuk reservation/replay. | Jika commit domain diaktifkan, retry setelah commit sukses akan menghasilkan `BATCH_STATE_INVALID`, bukan replay idempoten. | Implementasikan reservation `import.commit` bersama aktivasi writer. | Defer (domain commit freeze) |
| BE-10 | Medium | `apps/api/src/modules/imports/imports.routes.ts` | `GET /imports` | Otorisasi hanya memakai daftar warehouse dari sesi; tidak ada re-check transaksional seperti staging/validate/cancel. | Read-only, tetapi pencabutan assignment di tengah request masih dapat membaca satu halaman riwayat. | Tambahkan re-check otorisasi pada read endpoint atau terima sebagai risiko rendah dengan alasan terdokumentasi. | Defer / PM Decision |
| BE-11 | Low | `apps/api/src/modules/imports/import-preview.service.ts` | `getPreview` | `410 PREVIEW_EXPIRED` tidak mengubah state batch menjadi `EXPIRED`; DB tidak memiliki status tersebut. | Riwayat batch dapat tetap menampilkan `PREVIEW_READY` setelah preview kedaluwarsa. | Tegaskan kontrak: status turunan `EXPIRED` di API vs status DB; jangan ubah skema tanpa keputusan PM. | Defer / PM Decision |
| BE-12 | Low | `apps/api/src/auth/auth.repository.ts` | `touchSession` | Setiap request terautentikasi melakukan `UPDATE auth_sessions`. | Write amplification dan latensi pada beban tinggi; TTL sesi tidak diperpanjang. | Pertimbangkan throttling `last_seen_at` (mis. per menit). | Defer |
| BE-13 | Low | `apps/api/src/auth/auth.middleware.ts` | `assertTrustedOrigin` | Origin kosong diizinkan. | Klien non-browser tetap dilindungi CSRF untuk mutasi; login mengandalkan Origin browser. | Dokumentasikan sebagai asumsi; verifikasi pada security testing. | Accepted / PENDING VERIFICATION |
| BE-14 | Low | `apps/api/src/modules/imports/import-preview.service.ts` | `response()` | `preview_expires_at` fallback ke `new Date()` bila null. | Respons dapat menampilkan waktu kedaluwarsa yang menyesatkan pada record tidak lengkap. | Ganti dengan error kontrak atau `null` eksplisit. | Defer |

## Pemeriksaan yang Dilakukan

- Transaction boundary: `BEGIN`/`COMMIT`/`ROLLBACK`, penggunaan satu `PoolClient`, `FOR UPDATE` pada batch, `FOR SHARE` pada cutoff dan otorisasi.
- Idempotency: reservation `ON CONFLICT`, replay status `COMPLETED`, fingerprint request, perilaku key sama dengan payload berbeda.
- Cutoff: `LockedBatch`, `FOR SHARE`, konsistensi warehouse/mode/status `SIMULATED`.
- Audit: taksonomi kanonik `import.*`, kompatibilitas legacy `IMPORT_*`, `DENIED`/`FAILURE`, sanitasi konteks, audit non-owner.
- Auth: validasi sesi, owner-only batch, role UC, assignment warehouse, cookie `HttpOnly`/`SameSite=strict`, CSRF, penolakan mode ACTUAL.

## Pemeriksaan Statis Sprint Ini

- `npm run typecheck --workspace=@siris/api` — lulus (static check, bukan test evidence).
- `npm run typecheck --workspace=@siris/web` — lulus (static check, bukan test evidence).
- `eslint` pada file yang diubah — lulus (static check, bukan test evidence).
- Test suite, integration test, PostgreSQL runtime, E2E, security, dan UAT **tidak dijalankan** pada sprint ini.

## Kesimpulan

Tidak ditemukan bukti bahwa writer domain aktif atau bahwa data domain ditulis tanpa sumber otoritatif. Seluruh writer tetap fail-closed `SOURCE_REQUIRED`. Temuan High yang belum diperbaiki (BE-02, BE-03) membutuhkan keputusan PM dan pengujian pada sprint berikutnya; temuan tersebut tidak disembunyikan.
