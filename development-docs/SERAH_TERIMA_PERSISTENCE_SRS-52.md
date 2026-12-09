# Serah-Terima Persistence Commit/Cancel SRS-52 untuk Layer Integrasi

| Atribut | Nilai |
| --- | --- |
| Issue | [SRS-52](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-52) (T-18), parent SRS-6 |
| Pembaca | Pemilik layer integrasi (Adam): route HTTP, sesi, bootstrap aplikasi |
| Status dokumen | **PROPOSED.** Dokumen ini menjelaskan cara memakai kode yang **sudah ada** di PR #46 (Fase A) dan PR #71 (Fase B). Tidak ada kontrak baru. Seluruh kode masih Draft dan belum direview nonpenulis |
| Basis kode | Branch `feature/SRS-52-commit-idempotency-fase-b` (PR #71, Draft), revisi 0.2 di atas `c66bff9` (lihat §11), stacked di atas kandidat `bbc66f2` (`qa/staging-integrasi`) yang memuat migrasi 001–008, audit #22/#50, dan staging #27/#52 |
| Tanggal | 8 Desember 2026, Asia/Jakarta |
| Pemilik | Persistence & Database (Dwi Rani Amelia) |
| Rujukan | `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` (revisi 0.4); komentar Jira SRS-52 nomor 10198, 10215, 10221, 10357; prompt strict PM Fase B dan jawaban PM di chat grup 8 Des 2026 16.20 |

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
10. [Status verifikasi](#10-status-verifikasi): [10.1 Bukti PostgreSQL UJI](#101-bukti-postgresql-uji-8-des-2026)
11. [Riwayat revisi](#11-riwayat-revisi)

## 1. Batas tanggung jawab

| Bagian | Pemilik | Isi |
| --- | --- | --- |
| Persistence SRS-52 (dokumen ini) | Dwi | `CommitService`, `CancelService`, port, adapter PostgreSQL, migrasi PROPOSED 012 |
| Layer integrasi | Adam | Route HTTP, middleware sesi, pembentukan `CommitActor` dari sesi, pemetaan `ImportCommitError` ke response, bootstrap dan wiring pool |
| Preview dan reference revision | Belum ada sumber (C58-03, 10215 butir 7) | Port `PreviewReader` dan `ReferenceRevisionReader` |
| Penulis domain per kind | Pemilik schema domain | `DomainCommitWriter` (COUNT = SRS-27/010, ditunda) |

Modul SRS-52 **tidak** memasang route, membaca header, atau membaca sesi. Seluruh nilai identitas harus diberikan oleh layer integrasi dari sumber tepercaya di server.

**Selisih `CountCommitWriter` (#48 @ `2d6fd67`, belum merged) dengan port `DomainCommitWriter`:** signature `count-commit-writer.ts:112` adalah `write(tx, CountCommitBatch)`, sedangkan port `commit-ports.ts:62–65` memakai `write(tx, LockedBatch, PreviewSnapshot, CommitActor)` dan properti `kind`; keempat kode error COUNT (`INVALID_FILE`, `INVALID_METADATA`, `MISSING_REFERENCE`, `CUTOFF_UNVERIFIED`, `count-commit-writer.ts:21`) tidak ada di `ImportCommitErrorCode` (`commit-errors.ts:20–32`), sehingga writer COUNT perlu adapter dan pemetaan error sebelum dipasang ke `writers` (§3).

## 2. Berkas dan export

Semua berkas ada di `apps/api/src/modules/import-commit/`.

| Berkas | Export yang dipakai integrasi |
| --- | --- |
| `commit.service.ts` | `CommitService`, `CancelService`, `CommitCommand`, `CancelCommand`, `CommitDependencies`, `MutationDependencies`, `CommitOptions` |
| `commit-pg.adapters.ts` | `createPgCommitDependencies`, `createPgMutationDependencies`, `sourceRequiredPreviewReader`, `sourceRequiredReferenceReader`, `PgTx` |
| `commit-errors.ts` | `ImportCommitError`, `isImportCommitError`, `IMPORT_COMMIT_HTTP_STATUS`, `ImportCommitErrorCode` |
| `commit-ports.ts` | `CommitActor`, `CommitResult`, `CancelResult`, `PreviewReader`, `ReferenceRevisionReader`, `DomainCommitWriter` |
| `srs51-preview-adapter.ts` | `createSrs51PreviewReader` (membaca bentuk preview PR #54 dari `Srs51PreviewSource`; sumbernya belum ada) |

### 2.1 Lokasi penting (file:baris)

Nomor baris dicek ulang di branch `feature/SRS-52-commit-idempotency-fase-b` pada 9 Des 2026 (revisi 0.5 dokumen ini). Revisi 0.4 dan 0.5 hanya mengubah dokumen ini, sehingga baris kode sama dengan `3036828`. Bila kode berubah, perbarui tabel ini. Path modul relatif terhadap `apps/api/src/modules/import-commit/`.

| Yang dicari | Lokasi |
| --- | --- |
| `CancelService` dan alur cancel | `commit.service.ts:283` (kelas), `:288` `cancel()`, `:299` otorisasi `import.cancel`, `:300` `assertCanCancel`, `:301` `markCancelled`, `:303–312` audit CANCELLED (`reason_code: 'USER_CANCELLED'` di `:311`), `:316` gagal → `failAfterRollback` |
| Validasi body cancel `{ reason }` | `commit.service.ts:98` (`parseCancelBody`) |
| Aturan cancel (state yang boleh) | `commit-rules.ts:36` (`assertCanCancel`: hanya STAGED/VALIDATED); daftar state `:27`, state terminal `:28` |
| `CommitService` dan alur commit | `commit.service.ts:176` (kelas), `:190` `commit()`, `:205` otorisasi `import.commit`, `:218` keputusan idempotency, `:229` `assertCanCommit`, `:235` `PREVIEW_EXPIRED`, `:264` simpan record idempotency |
| Validasi body commit | `commit.service.ts:86` (`parseCommitBody`) |
| Aturan commit, expiry, retensi | `commit-rules.ts:22` (`decideIdempotency`), `:31` (`assertCanCommit`), `:41` (`isPreviewExpired`), `:49` (`assertRetentionMs`) |
| Peta HTTP error | `commit-errors.ts:35–48` (`IMPORT_COMMIT_HTTP_STATUS`); daftar kode `:20–32`; `ImportCommitError` `:50`; `isImportCommitError` `:61` |
| Pemetaan `reason_code` audit (§6.1) | `commit.service.ts:112` (`auditReasonFor`); allowlist `commit-ports.ts:118` (`CommitAuditReason`) |
| Audit setelah rollback (FAILURE/DENIED) | `commit.service.ts:138` (`failAfterRollback`) |
| Owner-only (`created_by`) | `commit-pg.adapters.ts:186`, di dalam `PgCommitAuthorizer` `:183` (role `:185`, `lockStageScope` `:194`) |
| Idempotency: hash, key, operasi | `request-hash.ts:64` (`commitRequestHash`), `:12` versi hash, `:26` `assertIdempotencyKey`, `:14` `ImportOperation` |
| Adapter PostgreSQL | `commit-pg.adapters.ts:87` `PgUnitOfWork`, `:57` `TransactionRolledBackError`, `:148` `PgBatchStore`, `:224` `PgIdempotencyStore`, `:210` `toCommitResult` (validasi replay), `:284` `PgCommitAuditWriter`, `:270` `toAuditInput` |
| Reader `SOURCE_REQUIRED` | `commit-pg.adapters.ts:301` (preview), `:308` (reference revision) |
| Factory wiring (§3) | `commit-pg.adapters.ts:326` (`createPgMutationDependencies`), `:337` (`createPgCommitDependencies`) |
| Port yang diisi integrasi | `commit-ports.ts:62` (`DomainCommitWriter`), `:52` (`PreviewReader`), `:57` (`ReferenceRevisionReader`), `:14` (`CommitActor`), `:139` (`UnitOfWorkOutcomeUnknownError`) |
| Migrasi PROPOSED 012 | `database/migrations/proposed/012_import_commit_idempotency.sql:8` (asal nomor), `:59`/`:75`/`:84`/`:109` pemeriksaan basis, `:133` unique scope, `:180` drift index |
| Tes PostgreSQL | `tests/integration/imports/import-commit.test.ts:38` (di-skip tanpa `DATABASE_URL`/`DATABASE_MIGRATION_URL`), `:137` migrasi 012, `:243` service di atas adapter |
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

Body harus tepat `{ "reason": string tidak kosong }`. Alasan **tidak** disalin ke audit maupun log. Cancel **tidak** memakai Idempotency-Key (§5.4). Response sukses: `CancelResult = { batch_id, state: 'CANCELLED' }`.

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

Cancel tidak memakai key (OpenAPI kandidat belum menentukan header cancel; 10215 butir 4 OPEN). Pembatalan ulang batch yang sudah CANCELLED ditolak `STATE_CONFLICT`. Setelah `TRANSACTION_OUTCOME_UNKNOWN` pada cancel, baca ulang state batch sebelum mencoba lagi.

## 6. Pemetaan kode error

Service hanya melempar `ImportCommitError` dengan kode pada allowlist di bawah. Error lain sudah dipetakan menjadi `TRANSACTION_FAILED` di dalam service. Layer integrasi cukup memeriksa `isImportCommitError(error)` lalu memakai `error.httpStatus` dan `error.code`. Error ini tidak membawa `cause` atau pesan driver.

| Kode | HTTP | Status kode | Kapan |
| --- | --- | --- | --- |
| `BAD_REQUEST` | 400 | AppError yang ada | `actor_id`, `batch_id`, atau `correlation_id` bukan UUID; key tidak sah; body tidak sesuai §4; warning duplikat |
| `NOT_FOUND` | 404 | AppError yang ada | Batch tidak ada |
| `FORBIDDEN` | 403 | DOC-08 | Role tidak sah untuk kind, user atau gudang nonaktif, gudang di luar assignment, atau aktor bukan pemilik batch (`created_by`) |
| `MODE_NOT_ENABLED` | 422 | **Placeholder** (10221) | Batch bermode ACTUAL |
| `IDEMPOTENCY_CONFLICT` | 409 | DOC-08 | §5.2 |
| `STATE_CONFLICT` | 409 | **Placeholder** (10198 butir 1) | Commit pada state selain VALIDATED; cancel pada state selain STAGED/VALIDATED; preview memiliki error |
| `PREVIEW_CHANGED` | 409 | DOC-08 | Preview tidak ada atau milik batch lain, fingerprint berbeda, atau reference revision berubah |
| `PREVIEW_EXPIRED` | 410 | DOC-08, **BELUM SELARAS** | Preview sudah kedaluwarsa menurut `clock`. **Status HTTP belum selaras:** PR #54 (preview SRS-51) memakai 409, dokumen (DOC-08, kode ini) memakai 410. Menunggu keputusan Adam (juga tercatat di #20, C58-05). Kode **tidak** diubah sampai ada keputusan |
| `WARNING_ACKNOWLEDGEMENT_OPEN` | 422 | **Placeholder** (C58-04) | Preview memiliki warning, atau body membawa `acknowledged_warnings` tidak kosong |
| `SOURCE_REQUIRED` | 422 | **Placeholder** | Reader preview atau reference revision belum punya sumber; kind tanpa writer |
| `TRANSACTION_FAILED` | 500 | DOC-08 | Error lain di dalam transaksi, termasuk COMMIT yang dijawab ROLLBACK oleh server. Transaksi pasti di-rollback |
| `TRANSACTION_OUTCOME_UNKNOWN` | 500 | **Placeholder** | COMMIT terkirim tetapi hasilnya tidak diketahui. Bukan bukti rollback |

Audit: SUCCESS dan CANCELLED ditulis di dalam transaksi. FAILURE dan DENIED ditulis setelah rollback lewat koneksi baru (`AuditService.recordOutcome`). `FORBIDDEN` dan `NOT_FOUND` dicatat DENIED; `NOT_FOUND` tidak merujuk batch. `TRANSACTION_OUTCOME_UNKNOWN` tidak menulis FAILURE, hanya log `IMPORT_MUTATION_OUTCOME_UNKNOWN`. Replay identik tidak menulis audit apa pun (tidak ada SUCCESS kedua).

### 6.1 Pemetaan `reason_code` audit (revisi 0.2)

`reason_code` hanya diambil dari allowlist audit #22 yang sudah ada (`audit-event.ts`) dan hanya bila padanannya tepat secara semantik. Tidak ada reason code baru. Sebelum revisi 0.2 semua kegagalan non-DENIED dicatat `TRANSACTION_FAILED`; itu salah untuk penolakan bisnis.

| Kode error | Outcome audit | `reason_code` |
| --- | --- | --- |
| `FORBIDDEN`, `NOT_FOUND` | DENIED | `ACCESS_DENIED` |
| `SOURCE_REQUIRED` | FAILURE | `SOURCE_REQUIRED` |
| `TRANSACTION_FAILED` (error tak terduga, COMMIT dijawab ROLLBACK, record idempotency tidak konsisten) | FAILURE | `TRANSACTION_FAILED` |
| `TRANSACTION_FAILED` karena koneksi transaksi tidak dapat dibuka (sebelum BEGIN) | FAILURE | `DATABASE_UNAVAILABLE` |
| `IDEMPOTENCY_CONFLICT`, `PREVIEW_CHANGED`, `PREVIEW_EXPIRED`, `STATE_CONFLICT`, `WARNING_ACKNOWLEDGEMENT_OPEN`, `MODE_NOT_ENABLED` | FAILURE | **Tidak diisi.** Tidak ada padanan tepat di allowlist #22 |
| `TRANSACTION_OUTCOME_UNKNOWN` | Tidak ditulis | — |

**Gap untuk pemilik schema audit #22 (dilaporkan, tidak diselesaikan sepihak):** enam penolakan bisnis di baris kelima tidak punya reason code yang tepat. `INVALID_METADATA`, `CUTOFF_UNVERIFIED`, dan kode lain di allowlist tidak dipakai karena maknanya berbeda. Bila alasan ini perlu terlihat di audit, perlu keputusan perubahan allowlist #22 (10198 butir 1).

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
| 6 | Kepemilikan batch (owner-only) | **PROPOSED, tidak diubah.** Commit dan cancel hanya oleh `created_by`; batch tanpa `created_by` ditolak. Dampak: (a) pengguna lain dengan role dan assignment gudang yang sah tidak dapat meneruskan atau membatalkan batch rekan, termasuk saat pembuat batch tidak hadir; (b) batch lama tanpa `created_by` tidak dapat di-commit atau dibatalkan lewat API ini; (c) MANAGEMENT tidak punya jalur override. Review diminta ke Luthfi; kebijakan tidak diubah sepihak | SRS-47/48 (selaras dengan #69), review Luthfi |
| 7 | Kode ACTUAL | ACTUAL ditolak `MODE_NOT_ENABLED` | 10221 |
| 8 | Idempotency cancel | Cancel tanpa key | 10215 butir 4 |
| 9 | Audit replay | Replay tidak menulis audit kedua | 10215 butir 8 |
| 10 | Kelas error dan reason audit | Kode placeholder di §6; reason audit sesuai §6.1, hanya dari allowlist #22 yang ada; penolakan bisnis tanpa padanan dicatat tanpa `reason_code` | 10198 butir 1, pemilik schema audit #22 |
| 11 | `committed_count` di audit | **Tidak dipetakan** (revisi 0.2). Di #22 dan staging `row_count` = jumlah baris sumber yang di-stage (`import_batches.row_count`); `committed_count` = jumlah record yang ditulis writer domain per kind. Kesamaan makna tidak dijamin kontrak mana pun, jadi pemetaan tidak dipaksakan. Nilai tetap ada di response dan record idempotency. Menambah field ke allowlist = perubahan shared audit schema, perlu review | 10198 butir 1, pemilik schema audit #22 |
| 14 | Status HTTP `PREVIEW_EXPIRED` | **BELUM SELARAS**: #54 memakai 409, dokumen dan kode ini 410. Kode tidak diubah | Keputusan Adam (C58-05) |
| 12 | Retensi record idempotency | Parameter wajib tanpa default; 30 menit hanya nilai uji | 10215 butir 3 |
| 13 | `LockedBatch` tanpa `cutoff_id` | Writer STOCK/COUNT nanti perlu membaca cutoff sendiri atau port diperluas | Kontrak 010 §8 butir 5 |

## 9. Prasyarat database

- Adapter idempotency memerlukan migrasi `database/migrations/proposed/012_import_commit_idempotency.sql`. File ini **PROPOSED**, tetap di folder `proposed/`, dan **belum diterapkan ke database bersama mana pun**. Runner dan harness tidak membacanya; tes integrasi menerapkannya secara eksplisit hanya ke schema uji sementara.
- Revisi 0.2 menambah deteksi schema drift pada 012 (additive tetap; UNIQUE global 001 tidak di-drop; migrasi 001–011 tidak diubah): tabel dicari hanya di `current_schema()`; tipe kolom 001 diperiksa; UNIQUE global 001 wajib ada dengan definisi persis (`IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT`); kolom 012 saat reapply wajib nullable tanpa default; setiap index diperiksa strukturnya setelah `CREATE INDEX IF NOT EXISTS`, sehingga index bernama sama tetapi berbeda definisi menghentikan migrasi secara atomik (`IDEMPOTENCY012_INDEX_DRIFT`). Constraint bernama SRS-52 tetap di-drop lalu dibuat ulang saat reapply.
- **Ketidaksesuaian dokumen yang tersisa:** `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` (PROPOSED, revisi 0.4) baris `CommitAuditWriter` dan butir 17 masih menyebut pemetaan `committed_count` → `row_count`, dan belum memuat deteksi drift di atas. Dokumen kontrak itu sengaja tidak diubah di revisi ini; penyelarasan menunggu review.
- Otorisasi di dalam transaksi memakai `lockStageScope` dari kandidat staging (`bbc66f2`) yang membutuhkan tabel 001–002.
- Tidak ada migrasi lain yang ditambahkan SRS-52.

### 9.1 Nomor migrasi 009–012 masih reservasi

Nomor 009 (STOCK), 010 (COUNT), 011 (rekonsiliasi), dan 012 (idempotency) adalah reservasi nomor/modul dari Adam (komentar Jira SRS-38 nomor 10153 butir 5; SRS-52 nomor 10159), bukan nomor final. Hanya 012 yang sudah berupa file SQL, dan itu pun di `proposed/`; 009–011 baru dokumen kontrak. Per 9 Des 2026 nomor 009 **sudah dipakai** PR #77 (`009_audit_batch_reference.sql` @ `f57b2c1`), dan 004–008 di #77 berisi migrasi yang berbeda dari 004–008 di basis `bbc66f2`. Nomor final menunggu keputusan Adam; sampai ada keputusan, file dan teks di bawah **tidak** diubah.

Tempat yang menulis nomor itu secara langsung (dicek di HEAD tiap PR pada 9 Des 2026):

| PR @ HEAD | Lokasi |
| --- | --- |
| #71 @ HEAD dokumen ini | Nama file `database/migrations/proposed/012_import_commit_idempotency.sql` (juga `:2`, `:8`, `:27`); `commit-pg.adapters.ts:6, 11, 223`; `commit-ports.ts:6` dan `request-hash.ts:5` (rujukan nama dokumen kontrak 012); `tests/integration/imports/import-commit.test.ts:8, 30, 65, 137, 185, 209`; kode error berprefiks `IDEMPOTENCY012_` di SQL 012 `:44, 46, 59, 75, 84, 98, 109, 180` dan di tes integrasi `:178, 180, 191, 194, 196, 200, 202, 212, 222`; dokumen ini §9, §10.1; nama file `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` |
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

Dokumen ini tidak menyatakan SRS-52 Done atau lulus QA.

## 11. Riwayat revisi

| Versi | Tanggal | Perubahan | Persetujuan |
| --- | --- | --- | --- |
| 0.1 | 2026-12-08 | Serah-terima awal untuk layer integrasi | Belum ada; seluruh isi PROPOSED |
| 0.2 | 2026-12-08 | Validasi `response_payload.batch_id` (§5.2); pemetaan `reason_code` audit (§6.1); `committed_count` tidak lagi dipetakan ke `row_count` (§8 butir 11); dampak owner-only (§8 butir 6); `PREVIEW_EXPIRED` ditandai belum selaras (§6, §8 butir 14); deteksi drift 012 (§9); status verifikasi (§10) | Belum ada; seluruh isi PROPOSED |
| 0.3 | 2026-12-08 | Bukti PostgreSQL UJI terisolasi dan CI `workflow_dispatch` (§10, §10.1) | Belum ada; seluruh isi PROPOSED |
| 0.4 | 2026-12-09 | Dokumen saja: daftar isi; lokasi penting file:baris (§2.1); selisih `CountCommitWriter` vs `DomainCommitWriter` (§1); nomor migrasi 009–012 masih reservasi dan daftar tempat yang menuliskannya (§9.1). Kode, tes, dan migrasi tidak berubah | Belum ada; seluruh isi PROPOSED |
| 0.5 | 2026-12-09 | Dokumen saja: nomor baris §2.1 dan klaim §1 dicek ulang (tidak ada yang bergeser); baris #71 di §9.1 dilengkapi rujukan yang terlewat (`012…sql:27`, `commit-ports.ts:6`, `request-hash.ts:5`) dan kode error berprefiks `IDEMPOTENCY012_`. Kode, tes, dan migrasi tidak berubah | Belum ada; seluruh isi PROPOSED |
