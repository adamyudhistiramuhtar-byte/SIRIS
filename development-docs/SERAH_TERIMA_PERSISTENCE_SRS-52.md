# Serah-Terima Persistence Commit/Cancel SRS-52 untuk Layer Integrasi

| Atribut | Nilai |
| --- | --- |
| Issue | [SRS-52](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-52) (T-18), parent SRS-6 |
| Pembaca | Pemilik layer integrasi (Adam): route HTTP, sesi, bootstrap aplikasi |
| Status dokumen | **PROPOSED.** Dokumen ini menjelaskan cara memakai kode yang **sudah ada** di PR #46 (Fase A) dan PR #71 (Fase B). Tidak ada kontrak baru. Seluruh kode masih Draft dan belum direview nonpenulis |
| Basis kode | Branch `feature/SRS-52-commit-idempotency-fase-b` (PR #71, Draft) @ `528bdf9`, stacked di atas kandidat `bbc66f2` (`qa/staging-integrasi`) yang memuat migrasi 001–008, audit #22/#50, dan staging #27/#52 |
| Tanggal | 8 Desember 2026, Asia/Jakarta |
| Pemilik | Persistence & Database (Dwi Rani Amelia) |
| Rujukan | `KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md` (revisi 0.4); komentar Jira SRS-52 nomor 10198, 10215, 10221, 10357 |

## 1. Batas tanggung jawab

| Bagian | Pemilik | Isi |
| --- | --- | --- |
| Persistence SRS-52 (dokumen ini) | Dwi | `CommitService`, `CancelService`, port, adapter PostgreSQL, migrasi PROPOSED 012 |
| Layer integrasi | Adam | Route HTTP, middleware sesi, pembentukan `CommitActor` dari sesi, pemetaan `ImportCommitError` ke response, bootstrap dan wiring pool |
| Preview dan reference revision | Belum ada sumber (C58-03, 10215 butir 7) | Port `PreviewReader` dan `ReferenceRevisionReader` |
| Penulis domain per kind | Pemilik schema domain | `DomainCommitWriter` (COUNT = SRS-27/010, ditunda) |

Modul SRS-52 **tidak** memasang route, membaca header, atau membaca sesi. Seluruh nilai identitas harus diberikan oleh layer integrasi dari sumber tepercaya di server.

## 2. Berkas dan export

Semua berkas ada di `apps/api/src/modules/import-commit/`.

| Berkas | Export yang dipakai integrasi |
| --- | --- |
| `commit.service.ts` | `CommitService`, `CancelService`, `CommitCommand`, `CancelCommand`, `CommitDependencies`, `MutationDependencies`, `CommitOptions` |
| `commit-pg.adapters.ts` | `createPgCommitDependencies`, `createPgMutationDependencies`, `sourceRequiredPreviewReader`, `sourceRequiredReferenceReader`, `PgTx` |
| `commit-errors.ts` | `ImportCommitError`, `isImportCommitError`, `IMPORT_COMMIT_HTTP_STATUS`, `ImportCommitErrorCode` |
| `commit-ports.ts` | `CommitActor`, `CommitResult`, `CancelResult`, `PreviewReader`, `ReferenceRevisionReader`, `DomainCommitWriter` |
| `srs51-preview-adapter.ts` | `createSrs51PreviewReader` (membaca bentuk preview PR #54 dari `Srs51PreviewSource`; sumbernya belum ada) |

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
| `PREVIEW_EXPIRED` | 410 | DOC-08 | Preview sudah kedaluwarsa menurut `clock`. Catatan: #54 memakai 409 untuk expiry; penyelarasan tercatat di #20 (C58-05) |
| `WARNING_ACKNOWLEDGEMENT_OPEN` | 422 | **Placeholder** (C58-04) | Preview memiliki warning, atau body membawa `acknowledged_warnings` tidak kosong |
| `SOURCE_REQUIRED` | 422 | **Placeholder** | Reader preview atau reference revision belum punya sumber; kind tanpa writer |
| `TRANSACTION_FAILED` | 500 | DOC-08 | Error lain di dalam transaksi, termasuk COMMIT yang dijawab ROLLBACK oleh server. Transaksi pasti di-rollback |
| `TRANSACTION_OUTCOME_UNKNOWN` | 500 | **Placeholder** | COMMIT terkirim tetapi hasilnya tidak diketahui. Bukan bukti rollback |

Audit: SUCCESS dan CANCELLED ditulis di dalam transaksi. FAILURE dan DENIED ditulis setelah rollback lewat koneksi baru (`AuditService.recordOutcome`). `FORBIDDEN` dan `NOT_FOUND` dicatat DENIED; `NOT_FOUND` tidak merujuk batch. `TRANSACTION_OUTCOME_UNKNOWN` tidak menulis FAILURE, hanya log `IMPORT_MUTATION_OUTCOME_UNKNOWN`.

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
| 6 | Kepemilikan batch | Commit dan cancel hanya oleh `created_by`; batch tanpa `created_by` ditolak | SRS-47/48 (selaras dengan #69) |
| 7 | Kode ACTUAL | ACTUAL ditolak `MODE_NOT_ENABLED` | 10221 |
| 8 | Idempotency cancel | Cancel tanpa key | 10215 butir 4 |
| 9 | Audit replay | Replay tidak menulis audit kedua | 10215 butir 8 |
| 10 | Kelas error dan reason audit | Kode placeholder di §6; reason audit hanya `TRANSACTION_FAILED`, `ACCESS_DENIED`, `USER_CANCELLED` | 10198 butir 1 |
| 11 | `committed_count` di audit | Dipetakan ke `row_count` (allowlist audit #22 strict) | 10198 butir 1 |
| 12 | Retensi record idempotency | Parameter wajib tanpa default; 30 menit hanya nilai uji | 10215 butir 3 |
| 13 | `LockedBatch` tanpa `cutoff_id` | Writer STOCK/COUNT nanti perlu membaca cutoff sendiri atau port diperluas | Kontrak 010 §8 butir 5 |

## 9. Prasyarat database

- Adapter idempotency memerlukan migrasi `database/migrations/proposed/012_import_commit_idempotency.sql`. File ini **PROPOSED** dan **belum diterapkan ke database mana pun**. Runner dan harness tidak membacanya karena berada di folder `proposed/`.
- Otorisasi di dalam transaksi memakai `lockStageScope` dari kandidat staging (`bbc66f2`) yang membutuhkan tabel 001–002.
- Tidak ada migrasi lain yang ditambahkan SRS-52.

## 10. Status verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| Tes Fase A dengan fake (PR #46 @ `6cf5bbf`) | Diverifikasi ulang Adam: 102 PASS / 17 TODO (komentar Jira SRS-52 nomor 10279) |
| Lint, typecheck API, build API, `check:repo` pada #71 | PASS (lihat deskripsi PR #71) |
| Tes unit adapter (fake client) dan tes PostgreSQL #71 | **NOT RUN** |
| CI #71 | Tidak terpicu (base bukan `develop`/`main`); `workflow_dispatch` sudah diminta di 10357 |
| Integrasi route, sesi, dan preview nyata | Belum ada |

Dokumen ini tidak menyatakan SRS-52 Done atau lulus QA.

## 11. Riwayat revisi

| Versi | Tanggal | Perubahan | Persetujuan |
| --- | --- | --- | --- |
| 0.1 | 2026-12-08 | Serah-terima awal untuk layer integrasi | Belum ada; seluruh isi PROPOSED |
