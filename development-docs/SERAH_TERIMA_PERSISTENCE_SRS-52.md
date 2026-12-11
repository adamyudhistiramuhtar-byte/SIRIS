# Serah-Terima Persistence Commit/Cancel SRS-52 untuk Layer Integrasi

| Atribut | Nilai |
| --- | --- |
| Issue | [SRS-52](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-52) (T-18), parent SRS-6 |
| Pembaca | Pemilik layer integrasi (Adam): route HTTP, sesi, bootstrap aplikasi |
| Status dokumen | **PROPOSED.** Dokumen ini menjelaskan cara memakai kode yang **sudah ada** di PR #46 (Fase A) dan PR #71 (Fase B). Tidak ada kontrak baru. Seluruh kode masih Draft dan belum direview nonpenulis |
| Basis kode | Revisi 0.6: branch `feature/SRS-52-fase-b-align-non-sql`, dibuat dari HEAD PR #71 `3269cf7` (`feature/SRS-52-commit-idempotency-fase-b`, Draft). PR #71 sendiri: revisi 0.2 di atas `c66bff9` (lihat §11), stacked di atas kandidat `bbc66f2` (`qa/staging-integrasi`) yang memuat migrasi 001–008, audit #22/#50, dan staging #27/#52. Sejak revisi 0.8: `bbc66f2` = referensi historis; keputusan aktif mengikuti PMD-02 (#77 kandidat canonical, #71 direkonsiliasi forward-only). PMD-02 tercatat di `PM_DECISION_REGISTER.md` pada branch #77, bukan di branch ini |
| Tanggal | 8 Desember 2026, Asia/Jakarta |
| Pemilik | Persistence & Database (Dwi Rani Amelia) |
| Rujukan | `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` (revisi 0.4); komentar Jira SRS-52 nomor 10198, 10215, 10221, 10357; prompt strict PM Fase B dan jawaban PM di chat grup 8 Des 2026 16.20; keputusan PM Adam 11 Des 2026 untuk pekerjaan non-SQL PR #71 (revisi 0.6; sumber tertulis belum ditautkan di repo); keputusan PM Adam 11 Des 2026 22.48 (revisi 0.8; sumber tertulis belum ditautkan di repo) |

## Daftar isi

1. [Batas tanggung jawab](#1-batas-tanggung-jawab)
2. [Berkas dan export](#2-berkas-dan-export)
   - [2.1 Lokasi penting (file:baris)](#21-lokasi-penting-filebaris)
3. [Wiring](#3-wiring)
4. [Kontrak masukan](#4-kontrak-masukan): [4.1 Commit](#41-commit-api-04), [4.2 Cancel](#42-cancel-api-05)
5. [Idempotency-Key](#5-idempotency-key): [5.2 Tabel keputusan](#52-tabel-keputusan), [5.4 Cancel](#54-cancel)
6. [Pemetaan kode error](#6-pemetaan-kode-error): [6.1 Pemetaan `reason_code` audit](#61-pemetaan-reason_code-audit-revisi-02)
7. [Contoh pemakaian di route](#7-contoh-pemakaian-di-route)
8. [Placeholder, SOURCE_REQUIRED, dan asumsi fail-closed](#8-placeholder-source_required-dan-asumsi-fail-closed)
9. [Prasyarat database](#9-prasyarat-database)
   - [9.1 Nomor migrasi 009–012 masih reservasi](#91-nomor-migrasi-009012-masih-reservasi)
10. [Status verifikasi](#10-status-verifikasi): [10.1 Bukti PostgreSQL UJI](#101-bukti-postgresql-uji-8-des-2026), [10.2 Guard tes integrasi database](#102-guard-tes-integrasi-database-revisi-08), [10.3 Isolated migration test](#103-isolated-migration-test-11-des-2026)
11. [Riwayat revisi](#11-riwayat-revisi)

## 1. Batas tanggung jawab

| Bagian | Pemilik | Isi |
| --- | --- | --- |
| Persistence SRS-52 (dokumen ini) | Dwi | `CommitService`, `CancelService`, port, adapter PostgreSQL, migrasi PROPOSED 012 |
| Layer integrasi | Adam | Route HTTP, middleware sesi, pembentukan `CommitActor` dari sesi, pemetaan `ImportCommitError` ke response, bootstrap dan wiring pool |
| Preview dan reference revision | Belum ada sumber (C58-03, 10215 butir 7) | Port `PreviewReader` dan `ReferenceRevisionReader` |
| Penulis domain per kind | Pemilik schema domain | `DomainCommitWriter` (COUNT = SRS-27/010, ditunda) |

Modul SRS-52 **tidak** memasang route, membaca header, atau membaca sesi. Seluruh nilai identitas harus diberikan oleh layer integrasi dari sumber tepercaya di server.

**Selisih `CountCommitWriter` (#48 @ `2d6fd67`, belum merged) dengan port `DomainCommitWriter`:** signature `count-commit-writer.ts:112` adalah `write(tx, CountCommitBatch)`, sedangkan port `commit-ports.ts:91–94` memakai `write(tx, LockedBatch, PreviewSnapshot, CommitActor)` dan properti `kind`; dari empat kode error COUNT (`count-commit-writer.ts:21`), `INVALID_FILE`, `INVALID_METADATA`, dan `MISSING_REFERENCE` tidak ada di `ImportCommitErrorCode` (`commit-errors.ts:25–38`; `CUTOFF_UNVERIFIED` ada sejak revisi 0.6), sehingga writer COUNT perlu adapter dan pemetaan error sebelum dipasang ke `writers` (§3).

## 2. Berkas dan export

Semua berkas ada di `apps/api/src/modules/import-commit/`.

| Berkas | Export yang dipakai integrasi |
| --- | --- |
| `commit.service.ts` | `CommitService`, `CancelService`, `CommitCommand`, `CancelCommand`, `CommitDependencies`, `MutationDependencies`, `CommitOptions` |
| `commit-pg.adapters.ts` | `createPgCommitDependencies`, `createPgMutationDependencies`, `sourceRequiredPreviewReader`, `sourceRequiredReferenceReader`, `PgTx`; sejak revisi 0.6 juga `PgCutoffLock` dan `IDEMPOTENCY_UNIQUE_CONSTRAINTS` |
| `commit-errors.ts` | `ImportCommitError`, `isImportCommitError`, `IMPORT_COMMIT_HTTP_STATUS`, `ImportCommitErrorCode` |
| `commit-ports.ts` | `CommitActor`, `CommitResult`, `CancelResult`, `PreviewReader`, `ReferenceRevisionReader`, `DomainCommitWriter`; sejak revisi 0.6 juga `AuthorizationDecision` dan `CutoffLock` |
| `srs51-preview-adapter.ts` | `createSrs51PreviewReader` (membaca bentuk preview PR #54 dari `Srs51PreviewSource`; sumbernya belum ada) |

### 2.1 Lokasi penting (file:baris)

Nomor baris dicek ulang di branch `feature/SRS-52-fase-b-align-non-sql` pada 11 Des 2026 (revisi 0.8 dokumen ini), setelah perubahan kode revisi 0.8. Baris SQL dan tes integrasi tidak berubah. Bila kode berubah, perbarui tabel ini. Path modul relatif terhadap `apps/api/src/modules/import-commit/`.

| Yang dicari | Lokasi |
| --- | --- |
| `CancelService` dan alur cancel | `commit.service.ts:307` (kelas), `:312` `cancel()`, `:323` otorisasi `import.cancel`, `:325` tolak ACTUAL, `:328` replay CANCELLED, `:329` `assertCanCancel`, `:330` `markCancelled`, `:332–341` audit CANCELLED (`USER_CANCELLED` di `:340`), `:345` gagal → `failAfterRollback` |
| Validasi body cancel `{ reason }` | `commit.service.ts:102` (`parseCancelBody`) |
| Aturan cancel (state yang boleh) | `commit-rules.ts:46` (`assertCanCancel`: hanya STAGED/VALIDATED); daftar state `:27`, state terminal `:28` |
| Keputusan otorisasi → kode error | `commit-rules.ts:68` (`assertAuthorized`); tipe `commit-ports.ts:54` (`AuthorizationDecision`) |
| `CommitService` dan alur commit | `commit.service.ts:198` (kelas), `:212` `commit()`, `:227` otorisasi `import.commit`, `:230` tolak ACTUAL, `:240` keputusan idempotency, `:251` `assertCanCommit` (termasuk `preview_state`), `:257` `PREVIEW_EXPIRED`, `:262` kunci cutoff, `:288` simpan record idempotency |
| Validasi body commit | `commit.service.ts:90` (`parseCommitBody`) |
| Aturan commit, expiry, retensi | `commit-rules.ts:22` (`decideIdempotency`), `:36` (`assertCanCommit`), `:51` (`isPreviewExpired`), `:59` (`assertRetentionMs`) |
| Peta HTTP error | `commit-errors.ts:41–55` (`IMPORT_COMMIT_HTTP_STATUS`); daftar kode `:25–38`; `ImportCommitError` `:57`; `isImportCommitError` `:68` |
| Pemetaan `reason_code` audit (§6.1) | `commit.service.ts:120` (`auditReasonFor`), `:148` (`reasonContext`, satu-satunya tempat `reason_code` ditaruh); allowlist `commit-ports.ts:149` (`CommitAuditReason`) dan `modules/audit/audit-event.ts:13` |
| Audit setelah rollback (FAILURE/DENIED) | `commit.service.ts:160` (`failAfterRollback`) |
| Owner-only (`created_by`) | `commit-pg.adapters.ts:203` (`NOT_OWNER`), di dalam `PgCommitAuthorizer` `:201` (role `:204`, `lockStageScope` `:213`) |
| Kunci cutoff | `commit-pg.adapters.ts:230` (`PgCutoffLock`); port `commit-ports.ts:67` (`CutoffLock`) |
| Nama constraint idempotency yang dipetakan | `commit-pg.adapters.ts:76` (`IDEMPOTENCY_UNIQUE_CONSTRAINTS`) |
| Idempotency: hash, key, operasi | `request-hash.ts:64` (`commitRequestHash`), `:12` versi hash, `:26` `assertIdempotencyKey`, `:14` `ImportOperation` |
| Adapter PostgreSQL | `commit-pg.adapters.ts:101` `PgUnitOfWork`, `:59` `TransactionRolledBackError`, `:163` `PgBatchStore`, `:268` `PgIdempotencyStore`, `:254` `toCommitResult` (validasi replay), `:328` `PgCommitAuditWriter`, `:314` `toAuditInput` |
| Reader `SOURCE_REQUIRED` | `commit-pg.adapters.ts:345` (preview), `:352` (reference revision) |
| Factory wiring (§3) | `commit-pg.adapters.ts:370` (`createPgMutationDependencies`), `:381` (`createPgCommitDependencies`) |
| Port yang diisi integrasi | `commit-ports.ts:91` (`DomainCommitWriter`), `:81` (`PreviewReader`), `:86` (`ReferenceRevisionReader`), `:14` (`CommitActor`), `:181` (`UnitOfWorkOutcomeUnknownError`) |
| Migrasi PROPOSED 012 | `database/migrations/proposed/012_import_commit_idempotency.sql:8` (asal nomor), `:59`/`:75`/`:84`/`:109` pemeriksaan basis, `:133` unique scope, `:180` drift index |
| Tes PostgreSQL | `tests/integration/imports/import-commit.test.ts:41` (gate guard; di-skip tanpa `SIRIS_ALLOW_DESTRUCTIVE_DB_TESTS=true`, §10.2), `:142` migrasi 012, `:248` service di atas adapter |
| Guard tes integrasi database | `apps/api/src/tests/support/db-test-guard.ts` (`resolveDbTestGate`, `assertDisposableDbUrl`); tes `apps/api/src/tests/db-test-guard.test.ts` |
| Tes unit | `apps/api/src/tests/import-commit-rules.test.ts`, `import-commit-service.test.ts`, `import-commit-pg-adapters.test.ts`, `import-commit-srs51-adapter.test.ts` |

## 3. Wiring

```ts
// Ilustrasi wiring di layer integrasi. Bukan kode di repo.
import { AuditService } from '../audit/audit.service.js';
import { CancelService, CommitService } from '../import-commit/commit.service.js';
import {
  createPgCommitDependencies,
  createPgMutationDependencies,
  sourceRequiredPreviewReader,
  sourceRequiredReferenceReader,
} from '../import-commit/commit-pg.adapters.js';

const audit = new AuditService(pool, auditLogger, clock);     // #22; auditLogger bertipe SafeAuditLogger
const commit = new CommitService(
  createPgCommitDependencies({
    pool, audit, clock, logger,
    previews: sourceRequiredPreviewReader,                   // sampai C58-03 diputuskan
    references: sourceRequiredReferenceReader,               // sampai 10215 butir 7 diputuskan
    writers: [],                                             // writer per kind belum ada
  }),
  { idempotencyRetentionMs: RETENTION_MS },                  // wajib; nilai final OPEN (§8)
);
const cancel = new CancelService(createPgMutationDependencies({ pool, audit, clock, logger }));
```

| Parameter | Syarat |
| --- | --- |
| `pool` | `pg.Pool` runtime (`siris_app`, non-superuser). Adapter mengambil `PoolClient`, membuka `BEGIN ISOLATION LEVEL READ COMMITTED`, dan selalu melepas client. Jangan memberi client yang sudah berada dalam transaksi |
| `logger` | `SafeCommitLogger`: hanya menerima `{ code, correlation_id }`. Objek error tidak pernah diteruskan. Berbeda dari `SafeAuditLogger` milik `AuditService` |
| `clock` | `{ now(): Date }`. Dipakai untuk expiry preview dan `expires_at` record idempotency |
| `writers` | Maksimal satu writer per kind. Kind tanpa writer ditolak `SOURCE_REQUIRED` |
| `idempotencyRetentionMs` | Bilangan bulat positif. Tanpa default: nilai yang tidak sah membuat konstruktor melempar `Error('INVALID_IDEMPOTENCY_RETENTION')` saat bootstrap |

Revisi 0.6: `createPgCommitDependencies` memasang `PgCutoffLock` sendiri, sehingga tidak ada parameter wiring baru bagi layer integrasi.

Dengan wiring di atas (dua reader `SOURCE_REQUIRED`, tanpa writer), setiap commit yang lolos otorisasi dan pemeriksaan state berhenti dengan `SOURCE_REQUIRED`. Ini disengaja (fail-closed) sampai sumber preview, reference revision, dan writer domain tersedia.

## 4. Kontrak masukan

### 4.1 Commit (API-04)

```ts
interface CommitCommand {
  actor: CommitActor;        // dari sesi server
  batch_id: string;          // UUID, dari path
  idempotency_key: string;   // dari header Idempotency-Key
  correlation_id: string;    // UUID, dari middleware correlation
  body: unknown;             // body JSON mentah; divalidasi service
}
interface CommitActor { actor_id: string; role: string; warehouse_ids: readonly string[] }
```

| Field | Sumber yang benar | Validasi di service |
| --- | --- | --- |
| `actor` | Sesi terautentikasi (SRS-47/48). **Bukan** dari body, query, atau header buatan klien | `actor_id` wajib UUID. Role, assignment gudang aktif, dan kepemilikan batch diperiksa ulang di dalam transaksi |
| `batch_id` | Parameter path | UUID |
| `idempotency_key` | Header `Idempotency-Key` | String 1–128 karakter, tidak boleh kosong atau hanya spasi, dipakai apa adanya (tidak di-trim) |
| `correlation_id` | Middleware correlation | UUID |
| `body` | Body JSON | Harus tepat `{ "preview_fingerprint": string tidak kosong, "acknowledged_warnings": string[] }`. Key lain, key kurang, atau warning duplikat ditolak `BAD_REQUEST` |

Response sukses: `CommitResult = { batch_id, state: 'COMMITTED', committed_count }`.

### 4.2 Cancel (API-05)

```ts
interface CancelCommand { actor: CommitActor; batch_id: string; correlation_id: string; body: unknown }
```

Body harus tepat `{ "reason": string tidak kosong }`, termasuk pada pembatalan ulang. Alasan **tidak** disalin ke audit maupun log; audit hanya membawa `reason_code: 'USER_CANCELLED'`. Cancel **tidak** memakai Idempotency-Key (§5.4). Response sukses: `CancelResult = { batch_id, state: 'CANCELLED' }`.

Urutan pemeriksaan (revisi 0.6, keputusan PM 11 Des): validasi body → lock batch → otorisasi (bukan pemilik `NOT_FOUND` 404; role/gudang tidak cocok `FORBIDDEN` 403; keduanya dikonfirmasi Adam 11 Des) → batch ACTUAL ditolak `MODE_NOT_ENABLED` 422 → batch CANCELLED dikembalikan 200 tanpa audit baru → state selain STAGED/VALIDATED (misalnya COMMITTED) ditolak `STATE_CONFLICT` 409 → mark CANCELLED dan audit CANCELLED.

## 5. Idempotency-Key

### 5.1 Scope dan hash

- Record dicari dengan scope `(actor_id, 'import.commit', idempotency_key)`.
- `request_hash` adalah SHA-256 atas JSON kanonik `{version, operation, actor_id, batch_id, scope: {warehouse_id, mode}, preview_fingerprint, acknowledged_warnings (diurutkan)}` dengan versi `SRS-52/request-hash/proposed-0.1`.
- Record hanya ditulis untuk hasil **sukses**, di transaksi yang sama dengan domain write, audit SUCCESS, dan perubahan state.

### 5.2 Tabel keputusan

| Kondisi | Hasil |
| --- | --- |
| Key belum pernah dipakai aktor ini | Commit dijalankan |
| Key sama, `request_hash` sama | **Replay**: response sukses lama dikembalikan tanpa domain write dan tanpa audit kedua. Replay tetap dikembalikan walaupun preview sekarang sudah kedaluwarsa (#20 API-04) |
| Key sama, `request_hash` berbeda | `IDEMPOTENCY_CONFLICT` (409) |
| Key sudah dipakai **aktor lain** | `IDEMPOTENCY_CONFLICT` (409), karena UNIQUE global `idempotency_key` dari migrasi 001 dipertahankan (§8 butir 4) |
| Dua request paralel, key dan body sama | Request kedua menunggu lock batch, lalu membaca record yang sudah ter-commit dan menjadi replay |

Replay dikembalikan **setelah** otorisasi diulang. Aktor yang aksesnya sudah dicabut tidak menerima replay.

Record yang dibaca untuk replay divalidasi fail-closed (revisi 0.2): `response_payload` harus tepat berbentuk `CommitResult` (tiga key, tanpa field tambahan), `response_payload.batch_id` harus sama persis dengan kolom `batch_id` record, dan keduanya harus sama dengan batch yang sedang dikunci. Record yang tidak konsisten **tidak** dikembalikan sebagai replay; request berakhir `TRANSACTION_FAILED` dengan audit FAILURE `TRANSACTION_FAILED`. Record yang tidak lolos validasi yang sama juga tidak pernah ditulis.

### 5.3 Saran untuk klien dan layer integrasi

- Satu key per niat commit. Klien membuat key sekali dan memakai ulang key yang sama untuk percobaan ulang niat yang sama.
- Pada `TRANSACTION_OUTCOME_UNKNOWN`, jangan mengulang otomatis (sejalan dengan audit SRS-17 10340). Percobaan ulang atas permintaan pengguna dengan **key yang sama** aman: bila commit pertama sudah tersimpan, hasilnya replay. Bila belum, commit dijalankan sekali.
- Jangan membuat key baru untuk retry. Key baru pada batch yang sudah COMMITTED menghasilkan `STATE_CONFLICT`, bukan replay.

### 5.4 Cancel

Cancel tidak memakai key (OpenAPI kandidat belum menentukan header cancel; 10215 butir 4 OPEN). Sejak revisi 0.6 (keputusan PM 11 Des), pembatalan ulang oleh pemilik pada batch yang sudah CANCELLED dikembalikan **200** dengan `CancelResult` yang sama, tanpa mengubah state dan tanpa audit CANCELLED kedua. Replay ini berdasarkan state batch, bukan record idempotency. Batch COMMITTED tetap `STATE_CONFLICT` 409. Setelah `TRANSACTION_OUTCOME_UNKNOWN` pada cancel, pembatalan ulang aman: bila pembatalan pertama sudah tersimpan, hasilnya 200.

**Berbeda dari DOC-08** (`08_DATA_CONTRACT_IMPORT_SPECIFICATION.md` baris 164–168): tabel transisi DOC-08 memperlakukan CANCELLED sebagai terminal ("COMMITTED / CANCELLED → Mutasi isi → Ditolak") dan tidak memuat transisi CANCELLED → CANCELLED. DOC-08 sengaja **tidak** diubah di revisi ini; penyelarasan dokumen adalah keputusan Adam.

## 6. Pemetaan kode error

Service hanya melempar `ImportCommitError` dengan kode pada allowlist di bawah. Error lain sudah dipetakan menjadi `TRANSACTION_FAILED` di dalam service. Layer integrasi cukup memeriksa `isImportCommitError(error)` lalu memakai `error.httpStatus` dan `error.code`. Error ini tidak membawa `cause` atau pesan driver.

| Kode | HTTP | Status kode | Kapan |
| --- | --- | --- | --- |
| `BAD_REQUEST` | 400 | AppError yang ada | `actor_id`, `batch_id`, atau `correlation_id` bukan UUID; key tidak sah; body tidak sesuai §4; warning duplikat |
| `NOT_FOUND` | 404 | AppError yang ada | Batch tidak ada, atau aktor bukan pemilik batch (`created_by`) pada cancel (revisi 0.6; **dikonfirmasi Adam 11 Des**, revisi 0.8) maupun commit (revisi 0.6, **menunggu konfirmasi Adam**) |
| `FORBIDDEN` | 403 | DOC-08; dikonfirmasi Adam 11 Des (revisi 0.8) | Pemilik batch, tetapi role tidak sah untuk kind, user atau gudang nonaktif, atau gudang di luar assignment |
| `MODE_NOT_ENABLED` | 422 | Resmi (keputusan PM 11 Des) | Batch bermode ACTUAL, pada commit dan (sejak revisi 0.6) cancel |
| `IDEMPOTENCY_CONFLICT` | 409 | DOC-08 | §5.2 |
| `STATE_CONFLICT` | 409 | Resmi (keputusan PM 11 Des) | Commit pada state selain VALIDATED; commit pada VALIDATED dengan `preview_state = 'INVALID'` (revisi 0.6); cancel pada state selain STAGED/VALIDATED/CANCELLED; preview memiliki error |
| `PREVIEW_CHANGED` | 409 | DOC-08 | Preview tidak ada atau milik batch lain, fingerprint berbeda, atau reference revision berubah |
| `PREVIEW_EXPIRED` | 410 | DOC-08; 410 ditegaskan keputusan PM 11 Des | Preview sudah kedaluwarsa menurut `clock`. Kode tidak berubah. PR #54 (preview SRS-51) masih memakai 409; penyelarasan #54 di luar PR ini |
| `WARNING_ACKNOWLEDGEMENT_OPEN` | 422 | Resmi (keputusan PM 11 Des); aturan acknowledgement masih C58-04 | Preview memiliki warning, atau body membawa `acknowledged_warnings` tidak kosong |
| `CUTOFF_UNVERIFIED` | 422 | Meniru PR #77 (`cutoff-lock.ts`); belum ada di katalog DOC-08; 422 **dikonfirmasi Adam 11 Des (validation response)**, revisi 0.8. Bukan `reason_code` audit (§6.1) | Revisi 0.6. Batch punya `cutoff_id`, tetapi cutoff tidak ditemukan, beda gudang, beda mode/bukan UJI, atau status bukan `SIMULATED`. Batch tanpa `cutoff_id` tidak ditolak |
| `SOURCE_REQUIRED` | 422 | **Placeholder** | Reader preview atau reference revision belum punya sumber; kind tanpa writer |
| `TRANSACTION_FAILED` | 500 | DOC-08 | Error lain di dalam transaksi, termasuk COMMIT yang dijawab ROLLBACK oleh server. Transaksi pasti di-rollback |
| `TRANSACTION_OUTCOME_UNKNOWN` | 500 | **Placeholder** | COMMIT terkirim tetapi hasilnya tidak diketahui. Bukan bukti rollback |

Respons `NOT_FOUND` untuk batch yang tidak ada dan untuk batch milik pengguna lain identik (kode, status, pesan, dan body error), pada commit maupun cancel; respons `FORBIDDEN` tidak memuat id batch, gudang, cutoff, kind, state, atau mode. Keduanya diuji di `import-commit-service.test.ts` dengan fake (revisi 0.8), belum lewat route HTTP nyata.

Audit: SUCCESS dan CANCELLED ditulis di dalam transaksi. FAILURE dan DENIED ditulis setelah rollback lewat koneksi baru (`AuditService.recordOutcome`). `FORBIDDEN` dan `NOT_FOUND` dicatat DENIED; `NOT_FOUND` (batch tidak ada maupun bukan pemilik) tidak merujuk batch, gudang, atau mode. `TRANSACTION_OUTCOME_UNKNOWN` tidak menulis FAILURE, hanya log `IMPORT_MUTATION_OUTCOME_UNKNOWN`. Replay identik tidak menulis audit apa pun (tidak ada SUCCESS kedua). Pembatalan ulang batch CANCELLED juga tidak menulis audit apa pun.

### 6.1 Pemetaan `reason_code` audit (revisi 0.2)

`reason_code` hanya diambil dari allowlist audit #22 (`audit-event.ts`) dan hanya bila padanannya tepat secara semantik. Sebelum revisi 0.2 semua kegagalan non-DENIED dicatat `TRANSACTION_FAILED`; itu salah untuk penolakan bisnis.

Error API dan `reason_code` audit adalah dua hal terpisah: kode error menentukan respons HTTP (§6), sedangkan `reason_code` hanya diisi bila pemetaannya sudah disetujui untuk jalur #71. Kode error tanpa pemetaan yang disetujui tetap menghasilkan audit FAILURE, tetapi tanpa `reason_code`.

Revisi 0.6 (keputusan PM 11 Des): enam kode bisnis SRS-52 ditambahkan ke allowlist `context_safe.reason_code` di `audit-event.ts` dengan string persis sama dengan kode error. `reason_code` **tetap di `context_safe`**. Lokasi kanoniknya belum diputuskan: rantai #77 memakai kolom `audit_events.reason_code` (migrasi 011). Penempatan `reason_code` diisolasi di `reasonContext` (`commit.service.ts`), sehingga bila lokasinya diputuskan, cukup fungsi itu (dan `toAuditInput`) yang diubah.

| Kode error | Outcome audit | `reason_code` |
| --- | --- | --- |
| `FORBIDDEN`, `NOT_FOUND` | DENIED | `ACCESS_DENIED` |
| `SOURCE_REQUIRED` | FAILURE | `SOURCE_REQUIRED` |
| `CUTOFF_UNVERIFIED` (revisi 0.8) | FAILURE | **Tidak diisi.** `CUTOFF_UNVERIFIED` adalah error API 422, bukan `reason_code` audit jalur #71 (keputusan Adam 11 Des 22.48). Revisi 0.6 sempat memetakannya ke `reason_code` `CUTOFF_UNVERIFIED`; pemetaan itu dicabut. Keputusan terbuka di §8 butir 16 |
| `TRANSACTION_FAILED` (error tak terduga, COMMIT dijawab ROLLBACK, record idempotency tidak konsisten) | FAILURE | `TRANSACTION_FAILED` |
| `TRANSACTION_FAILED` karena koneksi transaksi tidak dapat dibuka (sebelum BEGIN) | FAILURE | `DATABASE_UNAVAILABLE` |
| `IDEMPOTENCY_CONFLICT`, `PREVIEW_CHANGED`, `PREVIEW_EXPIRED`, `STATE_CONFLICT`, `WARNING_ACKNOWLEDGEMENT_OPEN`, `MODE_NOT_ENABLED` | FAILURE | Sama dengan kode error (revisi 0.6). Sebelumnya tidak diisi |
| `BAD_REQUEST` | Tidak ditulis (ditolak sebelum transaksi) | — |
| `TRANSACTION_OUTCOME_UNKNOWN` | Tidak ditulis | — (tidak ada di allowlist; dicatat, tidak diubah) |

Gap allowlist yang tercatat sejak revisi 0.2 sudah ditutup oleh keputusan PM 11 Des di atas. Perubahan allowlist `audit-event.ts` menyentuh modul audit bersama #22, jadi tetap perlu direview pemilik schema audit.

## 7. Contoh pemakaian di route

```ts
// Ilustrasi saja. Nama resolveSessionActor dan sendError milik layer integrasi.
router.post('/imports/:batch_id/commit', async (req, res) => {
  try {
    const result = await commit.commit({
      actor: await resolveSessionActor(req),        // dari sesi server, bukan dari klien
      batch_id: req.params.batch_id,
      idempotency_key: req.header('Idempotency-Key') ?? '',  // kosong → BAD_REQUEST
      correlation_id: req.correlationId,
      body: req.body,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    if (isImportCommitError(error)) return sendError(res, error.httpStatus, error.code, req.correlationId);
    return sendError(res, 500, 'TRANSACTION_FAILED', req.correlationId);  // tidak diharapkan terjadi
  }
});
```

Pastikan pesan response hanya memakai `error.code` dan teks konstan milik layer integrasi.

## 8. Placeholder, SOURCE_REQUIRED, dan asumsi fail-closed

Bila keputusan belum ada, kode memakai asumsi berikut. Semuanya fail-closed dan tercatat di Jira SRS-52 nomor 10357.

| No. | Butir | Asumsi yang dipakai | Sumber keputusan yang ditunggu |
| --- | --- | --- | --- |
| 1 | Sumber preview tersimpan dan pemetaan status (C58-03) | `sourceRequiredPreviewReader` menolak dengan `SOURCE_REQUIRED` | 10221 |
| 2 | Sumber reference revision; actor di fingerprint | `sourceRequiredReferenceReader` menolak; timestamp tidak dipakai sebagai revisi | 10215 butir 7, 10221 |
| 3 | Identitas warning dan acknowledgement (C58-04) | Commit ditolak bila ada warning atau acknowledgement | 10221 |
| 4 | Bentuk 012 | Additive; UNIQUE global `idempotency_key` dari 001 tetap ada | 10215 butir 5 (arah), review schema |
| 5 | IN_PROGRESS (DOC-07) | Tidak dipakai. Hanya record SUCCEEDED; konkurensi ditutup lock batch, unique index, dan READ COMMITTED | 10215 butir 9 |
| 6 | Kepemilikan batch (owner-only) | **PROPOSED, tidak diubah.** Commit dan cancel hanya oleh `created_by`; batch tanpa `created_by` ditolak. Sejak revisi 0.6 penolakan non-pemilik berupa `NOT_FOUND` 404, bukan 403 (cancel: dikonfirmasi Adam 11 Des; commit: menunggu konfirmasi Adam); penolakan role/gudang `FORBIDDEN` 403 dikonfirmasi Adam 11 Des. Dampak: (a) pengguna lain dengan role dan assignment gudang yang sah tidak dapat meneruskan atau membatalkan batch rekan, termasuk saat pembuat batch tidak hadir; (b) batch lama tanpa `created_by` tidak dapat di-commit atau dibatalkan lewat API ini; (c) MANAGEMENT tidak punya jalur override. Review diminta ke Luthfi; kebijakan tidak diubah sepihak | SRS-47/48 (selaras dengan #69), review Luthfi |
| 7 | Kode ACTUAL | ACTUAL ditolak `MODE_NOT_ENABLED` 422 pada commit dan cancel; kode resmi sejak keputusan PM 11 Des | Selesai (PM 11 Des) |
| 8 | Idempotency cancel | Cancel tanpa key. Pembatalan ulang oleh pemilik pada CANCELLED → 200 tanpa audit baru (PM 11 Des), **berbeda dari DOC-08 baris 164–168** (§5.4) | 10215 butir 4; penyelarasan DOC-08 oleh Adam |
| 9 | Audit replay | Replay tidak menulis audit kedua | 10215 butir 8 |
| 10 | Kelas error dan reason audit | Placeholder yang tersisa di §6: `SOURCE_REQUIRED`, `TRANSACTION_OUTCOME_UNKNOWN`. Reason audit sesuai §6.1; enam kode bisnis SRS-52 masuk allowlist (PM 11 Des), tetap di `context_safe` | Lokasi kanonik `reason_code`; review pemilik schema audit #22 |
| 11 | `committed_count` di audit | **Tidak dipetakan** (revisi 0.2). Di #22 dan staging `row_count` = jumlah baris sumber yang di-stage (`import_batches.row_count`); `committed_count` = jumlah record yang ditulis writer domain per kind. Kesamaan makna tidak dijamin kontrak mana pun, jadi pemetaan tidak dipaksakan. Nilai tetap ada di response dan record idempotency. Menambah field ke allowlist = perubahan shared audit schema, perlu review | 10198 butir 1, pemilik schema audit #22 |
| 14 | Status HTTP `PREVIEW_EXPIRED` | 410 (DOC-08, kode ini), ditegaskan keputusan PM 11 Des. #54 masih 409 | Penyelarasan #54 (C58-05), di luar PR ini |
| 12 | Retensi record idempotency | Parameter wajib tanpa default; 30 menit hanya nilai uji | 10215 butir 3 |
| 13 | `cutoff_id` saat commit | Revisi 0.6: `LockedBatch` membawa `cutoff_id`; `PgCutoffLock` mengunci `cutoff_contexts` FOR SHARE dan memeriksa gudang, mode, dan status `SIMULATED` (meniru #77), gagal → `CUTOFF_UNVERIFIED` 422 (dikonfirmasi Adam 11 Des sebagai validation response, revisi 0.8; bukan `reason_code` audit, butir 16). **Berbeda dari #77:** batch tanpa `cutoff_id` tetap boleh (keputusan PM 11 Des), sedangkan #77 menolak STOCK/COUNT tanpa cutoff. Cancel tidak memeriksa cutoff | Kontrak 010 §8 butir 5; pencantuman `CUTOFF_UNVERIFIED` di katalog DOC-08 |
| 15 | `preview_state` (revisi 0.6) | Port `LockedBatch.preview_state` opsional; commit menolak `'INVALID'` dengan `STATE_CONFLICT` 409; null/tidak ada tidak ditolak. `PgBatchStore` **belum** membaca kolom ini (kolom hanya ada di rantai #77 migrasi 005), sehingga pada adapter lokal guard ini belum aktif. Berbeda dari `toApiHistoryState` #77 yang memetakan VALIDATED + null ke `PREVIEW_READY` | Rebase ke rantai kanonik #77 |
| 16 | `CUTOFF_UNVERIFIED` sebagai `reason_code` audit (revisi 0.8) | **Keputusan terbuka.** Jalur #71 menulis audit FAILURE tanpa `reason_code` untuk `CUTOFF_UNVERIFIED` (keputusan Adam 11 Des 22.48). Kode ini sudah ada di allowlist #22 (`audit-event.ts`) dan di CHECK migrasi 011 #77, dan `domain-commit.ts` #77 memakainya sebagai `reason_code`, tetapi pemakaiannya **belum disetujui untuk jalur #71**. Allowlist `audit-event.ts` tidak diubah | Keputusan Adam; pemilik schema audit #22 |

## 9. Prasyarat database

- Adapter idempotency memerlukan migrasi `database/migrations/proposed/012_import_commit_idempotency.sql`. File ini **PROPOSED**, tetap di folder `proposed/`, dan **belum diterapkan ke database bersama mana pun**. Runner dan harness tidak membacanya; tes integrasi menerapkannya secara eksplisit hanya ke schema uji sementara.
- Revisi 0.2 menambah deteksi schema drift pada 012 (additive tetap; UNIQUE global 001 tidak di-drop; migrasi 001–011 tidak diubah): tabel dicari hanya di `current_schema()`; tipe kolom 001 diperiksa; UNIQUE global 001 wajib ada dengan definisi persis (`IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT`); kolom 012 saat reapply wajib nullable tanpa default; setiap index diperiksa strukturnya setelah `CREATE INDEX IF NOT EXISTS`, sehingga index bernama sama tetapi berbeda definisi menghentikan migrasi secara atomik (`IDEMPOTENCY012_INDEX_DRIFT`). Constraint bernama SRS-52 tetap di-drop lalu dibuat ulang saat reapply.
- **Ketidaksesuaian dokumen yang tersisa:** `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` (PROPOSED, revisi 0.4) baris `CommitAuditWriter` dan butir 17 masih menyebut pemetaan `committed_count` → `row_count`, dan belum memuat deteksi drift di atas. Dokumen kontrak itu sengaja tidak diubah di revisi ini; penyelarasan menunggu review.
- Otorisasi di dalam transaksi memakai `lockStageScope` dari kandidat staging (`bbc66f2`, referensi historis; lihat atribut Basis kode) yang membutuhkan tabel 001–002.
- Revisi 0.6: `PgBatchStore` membaca `import_batches.cutoff_id` dan `PgCutoffLock` membaca `cutoff_contexts`. Kolom `cutoff_id` ada di rantai stacked lokal (`006_import_staging_sources.sql`) dan di rantai kanonik #77 (`005_uji_import_preview_persistence.sql`), tetapi **belum ada di `develop`** (hanya 001–003). Adapter ini tidak dapat dipakai di atas `develop` tanpa rantai migrasi tersebut.
- Revisi 0.6: `preview_state` hanya ada di rantai #77 (005); adapter lokal sengaja tidak membacanya (§8 butir 15).
- Revisi 0.6: `IDEMPOTENCY_UNIQUE_CONSTRAINTS` memetakan 23505 dari `idempotency_records_idempotency_key_key` (001), `uq_srs52_idempotency_scope` (proposed/012), `uq_idempotency_actor_action_key` (#77 migrasi 010, yang menghapus UNIQUE global 001), dan `idx_idempotency_actor_action_key_partial` (#77 proposed/013) ke `IDEMPOTENCY_CONFLICT`. Konsekuensinya, pada rantai #77 baris §5.2 "key sudah dipakai aktor lain → `IDEMPOTENCY_CONFLICT`" tidak berlaku lagi karena UNIQUE global sudah dihapus; ini mengikuti scope 010, bukan perubahan oleh revisi ini.
- Tidak ada migrasi lain yang ditambahkan SRS-52. Revisi 0.6 tidak mengubah, menambah, atau menjalankan file SQL apa pun.

### 9.1 Nomor migrasi 009–012 masih reservasi

Nomor 009 (STOCK), 010 (COUNT), 011 (rekonsiliasi), dan 012 (idempotency) adalah reservasi nomor/modul dari Adam (komentar Jira SRS-38 nomor 10153 butir 5; SRS-52 nomor 10159), bukan nomor final. Hanya 012 yang sudah berupa file SQL, dan itu pun di `proposed/`; 009–011 baru dokumen kontrak. Per 9 Des 2026 nomor 009 **sudah dipakai** PR #77 (`009_audit_batch_reference.sql` @ `f57b2c1`), dan 004–008 di #77 berisi migrasi yang berbeda dari 004–008 di `bbc66f2` (referensi historis; keputusan aktif mengikuti PMD-02). Nomor final menunggu keputusan Adam; sampai ada keputusan, file dan teks di bawah **tidak** diubah.

Tempat yang menulis nomor itu secara langsung (dicek di HEAD tiap PR pada 9 Des 2026):

| PR @ HEAD | Lokasi |
| --- | --- |
| #71 @ HEAD dokumen ini | Nama file `database/migrations/proposed/012_import_commit_idempotency.sql` (juga `:2`, `:8`, `:27`); `commit-pg.adapters.ts:6, 11, 71, 267` (baris revisi 0.6); `commit-ports.ts:6` dan `request-hash.ts:5` (rujukan nama dokumen kontrak 012); `tests/integration/imports/import-commit.test.ts:8, 30, 65, 137, 185, 209`; kode error berprefiks `IDEMPOTENCY012_` di SQL 012 `:44, 46, 59, 75, 84, 98, 109, 180` dan di tes integrasi `:178, 180, 191, 194, 196, 200, 202, 212, 222`; dokumen ini §9, §10.1; nama file `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` |
| #46 @ `6cf5bbf` | `apps/api/src/tests/import-commit-db.todo.test.ts:6, 11–13, 16` (file ini dihapus di #71) |
| #47 @ `542384b` | Nama file `KONTRAK_SCHEMA_011_RECONCILIATION_SRS-29.md` (juga `:8`); `modules/reconciliation/reconciliation-ports.ts:4, 18, 25, 64, 86`; `reconciliation.service.ts:12`; `tests/reconciliation-db.todo.test.ts:6, 10, 11, 15` |
| #48 @ `2d6fd67` | Nama file `KONTRAK_SCHEMA_010_COUNT_SRS-27.md` (juga `:8`); `modules/count/count-commit-writer.ts:11`; `tests/count-commit-db.todo.test.ts:5, 6, 10, 15` |
| #49 @ `9668a00` | `tests/inventory-metrics-db.todo.test.ts:5` |
| #63 @ `8f2a4ce` | Nama file `KONTRAK_SCHEMA_009_STOCK_SRS-26.md` (juga `:8`) |
| #64 @ `69b1e48` | `tests/reconciliation-context-retry.test.ts:156–157` |
| #65 @ `5f117bd` | `tests/reconciliation-concurrency-replay.test.ts:136–137` |

Path `modules/` dan `tests/` di tabel ini relatif terhadap `apps/api/src/`. Dokumen lain (misalnya `KEPUTUSAN_CUTOFF_EVIDENCE_SRS-38.md` di #14) juga menyebut nomor ini; untuk menemukan semuanya: `git grep -nE '\b0(09|10|11|12)\b|0(09|10|11|12)_'`.

## 10. Status verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| Tes Fase A dengan fake (PR #46 @ `6cf5bbf`) | Diverifikasi ulang Adam: 102 PASS / 17 TODO (komentar Jira SRS-52 nomor 10279) |
| Lint, typecheck API, build API, `check:repo` pada #71 | PASS (lihat deskripsi PR #71) |
| Tes unit (fake client dan fake database), revisi 0.2, lokal 8 Des 2026 | `npm run test:unit`: 26 file, 490 PASS / 4 TODO. File import-commit: 168 PASS / 4 TODO. Lint, typecheck API, `check:repo`: PASS. `typecheck:harness`: 13 error, semuanya di file Playwright/e2e dan sudah ada sebelum revisi ini |
| Tes PostgreSQL #71 (`tests/integration/imports/import-commit.test.ts`, 33 tes) pada `d797d85` | **33 PASS / 0 FAIL / 0 SKIPPED**, lokal 8 Des 2026 22.42 WIB (rincian §10.1). Di CI tanpa database suite ini tetap di-skip |
| Tes unit import-commit (4 file) pada sesi yang sama | 168 PASS / 0 FAIL / 4 TODO (TODO = butir C58-04/C58-05 yang menunggu keputusan Adam, bukan PASS) |
| CI `repository-checks.yml` (`workflow_dispatch`) pada `d797d85` | Run 48062586226: success (repository-checks, application-ci). 497 passed / 96 skipped / 4 todo; 33 tes PostgreSQL import-commit termasuk yang di-skip. Bukan pengganti tes PostgreSQL. `uji-harness.yml` tidak dijalankan (belum ada di default branch) |
| CI #71 | Tidak terpicu (base bukan `develop`/`main`); `workflow_dispatch` sudah diminta di 10357 |
| Revisi 0.6 (`feature/SRS-52-fase-b-align-non-sql`), lokal 11 Des 2026 | `npx vitest run --project api --exclude 'tests/integration/**'`: 14 file, **357 PASS / 0 FAIL / 4 TODO**. File import-commit (4 file): **215 PASS / 0 FAIL / 4 TODO**. `npm run typecheck`: PASS. `npm run lint`: PASS. `typecheck:harness`: 13 error, semuanya di file Playwright/e2e (sama dengan revisi 0.2) |
| Tes PostgreSQL dan migrasi pada revisi 0.6 | **NOT RUN.** `tests/integration/**` (7 file, termasuk `import-commit.test.ts` dan `migrations.test.ts`) dikecualikan. Perilaku `PgCutoffLock`, kolom `cutoff_id`, dan nama constraint #77 hanya diuji dengan fake client. Catatan: pada run baseline sebelum perubahan, `migrations.test.ts` sempat ikut terpanggil karena memuat `.env` sendiri (`import 'dotenv/config'`) dan mencoba koneksi ke 127.0.0.1:55432; koneksi ditolak sehingga tidak ada migrasi yang berjalan. Run berikutnya mengecualikan `tests/integration/**` |
| Revisi 0.8 (`feature/SRS-52-fase-b-align-non-sql`), lokal 11 Des 2026 | `npx vitest run --project api --exclude 'tests/integration/**'`: 15 file, **387 PASS / 0 FAIL / 4 TODO** (termasuk 27 tes guard). `npm run typecheck`: PASS. `npm run lint`: PASS |
| Tes PostgreSQL dan migrasi pada revisi 0.8 | **NOT RUN** terhadap database apa pun. `tests/integration/**` hanya dijalankan untuk membuktikan guard dengan Docker mati (§10.2) |
| Isolated migration test pada `db3df0c` (revisi 0.9), lokal 11 Des 2026 | `tests/integration/**` di container PostgreSQL 16.6 disposable: 7 file, **109 PASS / 0 FAIL / 0 SKIPPED** (rincian §10.3). Ini *isolated migration test*, **bukan** persetujuan migration lineage, dan **tidak** mengubah status HOLD SQL |
| Integrasi route, sesi, dan preview nyata | Belum ada |

### 10.1 Bukti PostgreSQL UJI (8 Des 2026)

| Atribut | Nilai |
| --- | --- |
| Lingkungan | Container disposable dari `npm run test:db:up` (image `postgres:16.6`, label `siris-uji=SRS-54`, `--rm`, hanya 127.0.0.1:55432). Database `siris_uji` **di dalam container disposable itu**, bukan database bersama. Container bersama `siris-pg-uji` tidak dipakai dan tidak dijalankan |
| PostgreSQL | `PostgreSQL 16.6 (Debian 16.6-1.pgdg120+1) on x86_64-pc-linux-gnu`, `server_version_num` 160006 |
| Role | `siris_migrator` (DDL) dan `siris_app` (runtime); keduanya `rolsuper`, `rolcreatedb`, `rolcreaterole`, `rolbypassrls` = false. Superuser hanya dipakai bootstrap harness di container disposable (CREATE ROLE/DATABASE, GRANT/REVOKE, `CREATE EXTENSION "uuid-ossp"` untuk `uuid_generate_v4()` di 001) |
| Schema | Satu schema sementara `srs_test_<32 hex>` per tes; tes `search_path` menambah `<schema>_empty` yang di-drop di `finally` |
| Migrasi | 001–008 (`database/migrations/`) per schema tes, lalu `proposed/012_import_commit_idempotency.sql` diterapkan eksplisit hanya ke schema tes. 012 tidak dipindahkan dari `proposed/` |
| Node.js | v24.18.0 lokal (CI memakai Node 22; `test:evidence` mensyaratkan Node 22 sehingga vitest dijalankan langsung) |
| Pemeriksaan katalog | Snapshot sebelum (15.42.07Z) dan sesudah (15.42.49Z) sebagai `siris_migrator`: schema non-sistem hanya `public`; `public` berisi 0 relasi dan 10 fungsi `uuid-ossp`; extension `plpgsql` 1.0 dan `uuid-ossp` 1.1; ACL database dan `public`; 0 schema `srs_test_%`. SHA-256 katalog sebelum = sesudah (`b8f82725…a417366`) |
| Audit tanpa `reason_code` | Diterima. Baris FAILURE dengan `context_safe = {}` tersimpan lewat `AuditService.recordOutcome` (tes "key sama + fingerprint beda" dan "record lama action_type lain dengan key sama") |
| Cleanup | Schema tes di-drop helper; `npm run test:db:down` menghentikan container (label diverifikasi); `docker ps -a --filter label=siris-uji=SRS-54` kosong; tidak ada volume dangling baru; `test-results/` kosong; port 55432 bebas |
| `siris-pg-uji` | `docker inspect` read-only sebelum dan sesudah identik: status `exited`, `StartedAt` 2026-11-26T05:14:36Z, `FinishedAt` 2026-11-26T06:28:02Z, RestartCount 0, restart policy `no`, volume `siris-pg-uji-data` |

Cakupan daftar tes PM: unit adapter (PASS), migrasi 012 termasuk reapply, drift, dan kegagalan atomik (PASS), replay key/body sama (PASS), key sama/body beda (PASS), konkuren key sama (PASS), konkuren batch berbeda (PASS), commit vs cancel (PASS), rollback (PASS), COMMIT tidak diketahui (PASS, disimulasikan dengan memutus jawaban COMMIT di client, bukan koneksi jaringan nyata), atomisitas audit (PASS), otorisasi (PASS), kompatibilitas record lama (PASS). Writer domain pada tes adalah test double di tabel khusus tes, bukan writer COUNT nyata (SRS-27).

### 10.2 Guard tes integrasi database (revisi 0.8)

Sejak commit `7a1270a`, semua suite di `tests/integration/**` yang membuka koneksi PostgreSQL memakai guard bersama `apps/api/src/tests/support/db-test-guard.ts`. Suite hanya berjalan bila seluruh syarat berikut terpenuhi; bila flag tidak diset, suite dilewati sebelum koneksi dibuat; bila flag diset tetapi target salah, file tes gagal dimuat dengan pesan `BLOCKED: target database tes ditolak: …` sebelum koneksi dibuat.

- `SIRIS_ALLOW_DESTRUCTIVE_DB_TESTS=true` diset eksplisit di environment proses.
- `DATABASE_MIGRATION_URL` (role `siris_migrator`) dan `DATABASE_URL` (role `siris_app`) diberikan di environment proses dan menunjuk host, port, dan database yang sama.
- Host loopback (`127.0.0.1`, `localhost`, `::1`); port ditulis eksplisit dan bukan 55432 (`siris-pg-uji`); nama database cocok `^siris_disposable_[a-z0-9_]+$`, bukan `siris_uji`, dan tidak mengandung `staging`/`prod`; tanpa query string atau fragment.
- `migrations.test.ts` tidak lagi memuat `.env` sendiri (`import 'dotenv/config'` dihapus). `connection.test.ts` baru memuat `config/env` dan pool setelah guard lolos.

**Bukti run nyata, 11 Des 2026, Docker mati** (tidak ada listener pada 5432/55432 dan tidak ada proses Docker). `npx vitest run --project api tests/integration` dijalankan dengan environment yang dibersihkan dari `DATABASE_URL`, `DATABASE_MIGRATION_URL`, flag, dan variabel `PG*`, ditambah preload yang mencatat setiap `net.Socket.connect` (kontrol positif: preload mencatat koneksi uji ke port 1 dan 2). URL uji memakai password sentinel palsu. Isi `.env` tidak dibaca.

| Kasus | Hasil per file | Pesan | Upaya koneksi |
| --- | --- | --- | --- |
| Tanpa flag dan tanpa env DB | `health.integration.test.ts` lulus (1); `audit.test.ts` 5 tes tanpa DB lulus, suite PostgreSQL dilewati; `connection`, `migrations`, `cutoff-nullable`, `staging`, `import-commit` dilewati seluruhnya. Total 6 PASS / 97 SKIPPED, exit 0 | Judul suite berakhiran `[DILEWATI: SIRIS_ALLOW_DESTRUCTIVE_DB_TESTS=true tidak diset; …]` | Hanya 127.0.0.1 port efemeral (server HTTP supertest pada tes health); tidak ada ke port database |
| Flag `true`, `siris_uji` port 55432 | 6 file gagal dimuat (BLOCKED), health lulus, exit 1 | `port 55432 (siris-pg-uji) dilarang.` | Idem |
| Flag `true`, nama disposable port 55432 | Idem | `port 55432 (siris-pg-uji) dilarang.` | Idem |
| Flag `true`, host bukan loopback (`10.0.0.5`) | Idem | `host harus loopback (127.0.0.1, localhost, ::1).` | Idem |
| Flag `true`, role salah (`postgres`) | Idem | `role koneksi harus siris_migrator.` | Idem |
| Flag `true`, tanpa port eksplisit | Idem | `port harus ditulis eksplisit.` | Idem |
| Tambahan: flag `true`, `siris_uji` pada port lain | Idem | `database siris_uji dilarang.` | Idem |

Semua pesan berawalan `BLOCKED: target database tes ditolak:`. Output run diperiksa: tidak memuat password sentinel maupun string `postgres://`/`postgresql://`. Pada kasus flag `true` dengan target salah, 5 tes tanpa DB di `audit.test.ts` ikut tidak berjalan karena file gagal dimuat (fail-closed).

**Batasan guard:**

1. Guard menolak pola CI #77 (`repository-checks.yml` @ `a5b8b9e`: database `siris_ci` tidak cocok pola nama, role migrasi `postgres` ditolak; port 5432 sendiri diizinkan). CI #77 juga tidak menyetel flag opt-in, sehingga suite akan dilewati, bukan gagal. Guard dan workflow perlu diselaraskan saat rantai disatukan.
2. Harness lama (`npm run test:db:up` dengan `siris_uji` di 127.0.0.1:55432, dan `npm run test:evidence`) kini diblokir guard. Bukti §10.1 merujuk harness itu dan tidak dapat diulang apa adanya; skrip harness tidak diubah.
3. Perubahan menyentuh `tests/helpers/uji-database.ts` dan enam file `tests/integration/**`, bukan hanya modul SRS-52.
4. `health.integration.test.ts` tidak diubah dan memuat `.env` lewat `config/env.ts` saat mengimpor aplikasi. Asumsi bahwa pemuatan itu terisolasi per file tes (tidak memengaruhi gate di file lain) belum diverifikasi.

### 10.3 Isolated migration test (11 Des 2026)

**Status: isolated migration test. Hasil ini BUKAN persetujuan migration lineage dan TIDAK mengubah status HOLD SQL.** Migrasi yang diuji adalah rantai lokal (001–008 dan `proposed/012`), bukan rantai kanonik #77. Tidak ada migrasi yang diterapkan ke database bersama mana pun.

| Atribut | Nilai |
| --- | --- |
| Lingkungan | Container baru per run (`siris-pg-isolated-<acak>`, label `siris-isolated=SRS-52`), image lokal `postgres:16.6`, `--rm`, data di `--tmpfs`, tanpa `-v`, publish hanya ke `127.0.0.1` pada port acak tinggi (bukan 5432/55432) |
| PostgreSQL | `PostgreSQL 16.6 (Debian 16.6-1.pgdg120+1)`, `server_version_num` 160006 |
| Database dan role | `siris_disposable_<acak>`, pemilik `siris_migrator`; runtime `siris_app`; keduanya `rolsuper`, `rolcreatedb`, `rolcreaterole`, `rolbypassrls` = false. Superuser hanya dipakai bootstrap: CREATE ROLE/DATABASE, GRANT/REVOKE meniru harness lama, dan `CREATE EXTENSION "uuid-ossp"` sebelum migrasi (seperti CI #77) |
| Kredensial | Acak per run, dibuat di proses runner; tidak dicetak, tidak ditulis ke file, dan diteruskan ke vitest hanya lewat environment proses bersama `SIRIS_ALLOW_DESTRUCTIVE_DB_TESTS=true`. Target dicatat dan diperiksa `resolveDbTestGate` sebelum vitest berjalan. Output run tidak memuat kredensial maupun URL koneksi |
| Perintah | `npx vitest run --project api tests/integration` (Node v24.18.0) |
| Pembersihan | Hanya container run itu yang dihapus. `docker ps -a` (11 container) dan `docker volume ls` (17 volume) identik sebelum dan sesudah; tidak ada volume anonim baru. `siris-pg-uji` tetap Exited tanpa perubahan `StartedAt`/`FinishedAt` |

**Run 1 pada `774e4f7`** (container `siris-pg-isolated-83d4cca7`): 100 PASS / 3 FAIL. Ketiga kegagalan adalah ekspektasi tes integrasi yang belum diselaraskan dengan perubahan perilaku revisi 0.6, bukan kegagalan lingkungan: dua tes `IDEMPOTENCY_CONFLICT` masih mengharapkan audit tanpa `reason_code`, dan satu tes masih mengharapkan non-pemilik `FORBIDDEN`. Ekspektasi diperbarui di `7de4921`; kode produksi tidak diubah.

**Run 2 pada `db3df0c`** (container `siris-pg-isolated-5b7b9108`):

| File | PASS | FAIL | SKIPPED |
| --- | --- | --- | --- |
| `tests/integration/api/health.integration.test.ts` | 1 | 0 | 0 |
| `tests/integration/audit/audit.test.ts` | 18 | 0 | 0 |
| `tests/integration/database/connection.test.ts` | 1 | 0 | 0 |
| `tests/integration/database/cutoff-nullable.test.ts` | 8 | 0 | 0 |
| `tests/integration/database/migrations.test.ts` | 13 | 0 | 0 |
| `tests/integration/imports/import-commit.test.ts` | 39 | 0 | 0 |
| `tests/integration/imports/staging.test.ts` | 29 | 0 | 0 |
| **Total** | **109** | **0** | **0** |

Cakupan yang relevan untuk revisi 0.6–0.8:

- **`cutoff_id` dan `PgCutoffLock`** (`db3df0c`): cutoff SIMULATED UJI di gudang yang sama lolos. Selama transaksi commit, koneksi lain masih bisa `FOR SHARE NOWAIT`, tetapi `FOR NO KEY UPDATE NOWAIT` tertahan (55P03). Kunci itu hilang setelah transaksi selesai. `FOR NO KEY UPDATE` dipakai karena tidak bentrok dengan kunci `FOR KEY SHARE` dari FK, sehingga yang terdeteksi adalah kunci `FOR SHARE` milik `PgCutoffLock`. Cutoff beda gudang, mode ACTUAL, UJI bukan SIMULATED, dan cutoff tidak ada ditolak `CUTOFF_UNVERIFIED` 422 dengan audit FAILURE tanpa `reason_code`, tanpa domain write dan tanpa record idempotency. Dua kasus terakhir tidak mungkin terjadi pada rantai lokal karena CHECK 008 `ck_srs38_uji_simulated` dan FK 006 `import_batches_cutoff_id_fkey`; tes melepas constraint itu hanya di schema uji untuk meniru data legacy/drift (pola yang sama dengan `staging.test.ts`). Tidak ditemukan cacat pada `PgCutoffLock` (nama kolom dan nilai status cocok dengan schema lokal).
- **Pemetaan 23505:** teruji untuk `idempotency_records_idempotency_key_key` (001) dan `uq_srs52_idempotency_scope` (012), termasuk dua koneksi paralel. Nama constraint #77 (`uq_idempotency_actor_action_key`, `idx_idempotency_actor_action_key_partial`) **tidak teruji** karena tidak ada di rantai lokal.
- **Otorisasi:** non-pemilik mendapat `NOT_FOUND` yang identik dengan batch tidak ada (kode, status, pesan, body), dengan audit DENIED tanpa batch/gudang/mode. Pemilik dengan role PURCHASING mendapat `FORBIDDEN` 403.
- **Migrasi:** `migrations.test.ts` 13/13, termasuk cek bahwa role runtime bukan superuser dan tidak dapat CREATE di `public`; seluruh tes migrasi PROPOSED 012 (reapply, drift, kegagalan atomik) di `import-commit.test.ts` lulus.

Batasan: `.env` tidak dibaca oleh runner, tetapi `connection.test.ts` dan `health.integration.test.ts` memuatnya lewat `config/env.ts` di proses vitest. dotenv tidak menimpa variabel yang sudah ada, dan `connection.test.ts` memeriksa bahwa `DATABASE_URL` efektif sama dengan URL yang divalidasi guard. Writer domain tetap test double. Route HTTP nyata belum diuji.

Dokumen ini tidak menyatakan SRS-52 Done atau lulus QA.

## 11. Riwayat revisi

| Versi | Tanggal | Perubahan | Persetujuan |
| --- | --- | --- | --- |
| 0.1 | 2026-12-08 | Serah-terima awal untuk layer integrasi | Belum ada; seluruh isi PROPOSED |
| 0.2 | 2026-12-08 | Validasi `response_payload.batch_id` (§5.2); pemetaan `reason_code` audit (§6.1); `committed_count` tidak lagi dipetakan ke `row_count` (§8 butir 11); dampak owner-only (§8 butir 6); `PREVIEW_EXPIRED` ditandai belum selaras (§6, §8 butir 14); deteksi drift 012 (§9); status verifikasi (§10) | Belum ada; seluruh isi PROPOSED |
| 0.3 | 2026-12-08 | Bukti PostgreSQL UJI terisolasi dan CI `workflow_dispatch` (§10, §10.1) | Belum ada; seluruh isi PROPOSED |
| 0.4 | 2026-12-09 | Dokumen saja: daftar isi; lokasi penting file:baris (§2.1); selisih `CountCommitWriter` vs `DomainCommitWriter` (§1); nomor migrasi 009–012 masih reservasi dan daftar tempat yang menuliskannya (§9.1). Kode, tes, dan migrasi tidak berubah | Belum ada; seluruh isi PROPOSED |
| 0.5 | 2026-12-09 | Dokumen saja: nomor baris §2.1 dan klaim §1 dicek ulang (tidak ada yang bergeser); baris #71 di §9.1 dilengkapi rujukan yang terlewat (`012…sql:27`, `commit-ports.ts:6`, `request-hash.ts:5`) dan kode error berprefiks `IDEMPOTENCY012_`. Kode, tes, dan migrasi tidak berubah | Belum ada; seluruh isi PROPOSED |
| 0.6 | 2026-12-11 | Pekerjaan non-SQL sesuai keputusan PM 11 Des, di branch `feature/SRS-52-fase-b-align-non-sql`: non-pemilik `NOT_FOUND` 404 pada commit dan cancel; cancel menolak ACTUAL 422 dan pembatalan ulang CANCELLED 200 tanpa audit kedua, berbeda dari DOC-08 (§4.2, §5.4, §6); kunci cutoff dan `CUTOFF_UNVERIFIED` 422 (§6, §8 butir 13); `preview_state` INVALID ditolak `STATE_CONFLICT` (§8 butir 15); enam kode bisnis SRS-52 di allowlist `reason_code` (§6.1); pemetaan 23505 constraint #77 (§9); label PLACEHOLDER dihapus untuk tiga kode (§6); lokasi file:baris (§2.1); status verifikasi (§10). Tidak ada perubahan SQL atau migrasi | Belum ada; seluruh isi PROPOSED |
| 0.7 | 2026-12-11 | Dokumen dan komentar kode saja: non-pemilik 404 pada **commit** dan kode HTTP `CUTOFF_UNVERIFIED` 422 ditandai "menunggu konfirmasi Adam" (§6, §8 butir 6 dan 13; komentar `commit-pg.adapters.ts`, `commit-ports.ts`, `commit-rules.ts`). Non-pemilik 404 pada cancel tetap keputusan PM 11 Des. Rujukan `assertAuthorized` di §2.1 digeser ke `:68`. Logika, tes, dan SQL tidak berubah | Belum ada; seluruh isi PROPOSED |
| 0.8 | 2026-12-11 | Keputusan PM Adam 11 Des 22.48. (a) `CUTOFF_UNVERIFIED` tetap error API 422 tetapi tidak lagi menjadi `reason_code` audit; audit FAILURE ditulis tanpa `reason_code`; dikeluarkan dari `auditReasonFor` dan `CommitAuditReason`; error API dan `reason_code` audit dipisahkan (§6.1, §8 butir 16). (b) Status dikonfirmasi Adam 11 Des: `CUTOFF_UNVERIFIED` 422 (validation response), non-pemilik 404 pada cancel, dan role/gudang 403 (§4.2, §6, §8 butir 6 dan 13; komentar `commit-rules.ts`, `commit-pg.adapters.ts`, `commit-errors.ts`). Non-pemilik 404 pada commit tetap menunggu konfirmasi Adam. (c) Tes unit: batch tidak ada dan batch pengguna lain menghasilkan respons identik (kode, status, body) pada commit dan cancel, audit DENIED keduanya tanpa batch/gudang/mode, dan respons 403 tidak memuat data batch (`import-commit-service.test.ts`, fake). (d) Rujukan `bbc66f2` sebagai basis diganti menjadi referensi historis; keputusan aktif mengikuti PMD-02 (atribut Basis kode, §9, §9.1; juga `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` revisi 0.5). (e) Guard tes integrasi database, bukti run dengan Docker mati, dan empat batasannya (§10.2); status verifikasi revisi 0.8 (§10). Lokasi baris §2.1 diperbarui. Tidak ada perubahan SQL | Belum ada; seluruh isi PROPOSED |
| 0.9 | 2026-12-11 | Isolated migration test di container PostgreSQL 16.6 disposable (§10, §10.3): run 1 menemukan 3 ekspektasi tes integrasi yang usang (diperbarui di `7de4921`); tes integrasi `PgCutoffLock` ditambahkan (`db3df0c`); run 2: 109 PASS / 0 FAIL / 0 SKIPPED. Bukan persetujuan migration lineage dan tidak mengubah status HOLD SQL. Kode produksi dan SQL tidak berubah | Belum ada; seluruh isi PROPOSED |
