# Kontrak Schema 012 dan Service Commit/Cancel — SRS-52

| Atribut | Nilai |
| --- | --- |
| Issue | [SRS-52](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-52) (T-18), parent SRS-6 / EPIC-03 |
| UC terkait | UC-01, UC-02, UC-03, UC-09, UC-10 |
| FR/NFR terkait | SOURCE REQUIRED (mengikuti deskripsi SRS-52); tidak ada ID FR/NFR baru |
| Status dokumen | **PROPOSED — Fase A dan Fase B (revisi 0.5).** Dokumen ini adalah rancangan dan bukan keputusan final. File migrasi 012 berada di `database/migrations/proposed/` dan **belum diterapkan ke database mana pun**. Nomor 012 adalah reservasi nomor/modul dari Adam (komentar Jira SRS-38 nomor 10153 butir 5), bukan schema final. Butir bertanda **MENUNGGU ADAM** merujuk komentar Jira SRS-52 nomor 10198/10221 |
| Tanggal | 25 November 2026 (0.1–0.2); 7 Desember 2026 (0.3); 8 Desember 2026 (0.4); 11 Desember 2026 (0.5), Asia/Jakarta |
| Baseline repo | Fase A: `origin/develop` @ `0ff9e4a` (migrasi 001–003). Fase B ditulis di atas kandidat stacked `bbc66f2` (`qa/staging-integrasi`, Adam) yang memuat migrasi 001–008, audit append-only, staging, dan guard transaksi `readOwnedStaging`; **belum merged ke develop**. Sejak revisi 0.5: `bbc66f2` = referensi historis; keputusan aktif mengikuti PMD-02 (#77 kandidat canonical, #71 direkonsiliasi forward-only). PMD-02 tercatat di `PM_DECISION_REGISTER.md` pada branch #77, bukan di branch ini |
| Pemilik | Backend & Database (Dwi Rani Amelia); reviewer nonpenulis Adam dan Luthfi (deskripsi SRS-52) |

## 1. Sumber

| Sumber | Versi / lokasi | Bagian yang dipakai |
| --- | --- | --- |
| [DOC-07](07_DATABASE_DESIGN.md) | 0.2.0 | Tabel `idempotency_records` (§15); aturan commit atomik dan audit FAILURE terpisah |
| [DOC-08](08_DATA_CONTRACT_IMPORT_SPECIFICATION.md) | 0.2.0 | State machine impor PROPOSED; katalog error (`IDEMPOTENCY_CONFLICT`, `PREVIEW_EXPIRED`, `PREVIEW_CHANGED`, `FORBIDDEN`, `TRANSACTION_FAILED`) |
| [DOC-09](09_API_SPECIFICATION.md) | 0.2.0 | API-04 commit (Idempotency-Key wajib), API-05 cancellation (tanpa Idempotency-Key) |
| `database/migrations/001_initial_schema.sql` | `0ff9e4a` | `import_batches` (status, `preview_fingerprint`, `preview_expires_at`), `idempotency_records` |
| `KONTRAK_LINTAS_MODUL_SRS-58.md` (PR #20) | `3099525`, Draft, belum merged | API-04/05: urutan transaksi, replay, unknown outcome, status 409/410 |
| `KEPUTUSAN_HANDOFF_ADAM_2026-11-23.md` (PR #28) | `c68893a`, belum merged | C58-03 (OPEN), C58-04 (PROPOSED), C58-05 (PROPOSED) |
| Komentar Jira SRS-52 nomor 10159 (Adam) | 25 Nov 2026 | 012 untuk idempotency commit/cancel; isi fingerprint; tes wajib |
| Komentar Jira SRS-52 nomor 10198 (Dwi) | 25 Nov 2026 | Tujuh pertanyaan keputusan untuk Adam |
| Komentar Jira SRS-38 nomor 10197 (Dwi) | 25 Nov 2026 | Temuan guard transaksi `readOwnedStaging` |
| PR #54 (Luthfi), preview SRS-51 | `ab91423`, belum merged | Bentuk `PreviewResult`, komposisi fingerprint, expiry, ID warning, penolakan ACTUAL (revisi 0.2) |
| Komentar Jira SRS-52 nomor 10221 (Dwi) | 25 Nov 2026 | Keputusan yang diminta dari Adam: C58-03/04/05, reference revision dan actor di fingerprint, kode error ACTUAL |

## 2. Kondisi saat ini

`idempotency_records` sudah dibuat oleh migrasi 001, tetapi berbeda dari rancangan DOC-07 §15:

| Aspek | DOC-07 §15 | Migrasi 001 (`0ff9e4a`) |
| --- | --- | --- |
| Nama kolom operasi | `operation` | `action_type` |
| `actor_id` | NOT NULL, FK users | Nullable, FK users |
| `request_hash` | Wajib ("payload canonical + scope") | **Tidak ada** |
| State | `state` IN_PROGRESS/SUCCEEDED | `status` VARCHAR(32) NOT NULL tanpa CHECK |
| Respons | `response_safe` jsonb | `response_payload` jsonb |
| Referensi hasil | `result_id` uuid | Tidak ada |
| Expiry | Tidak ada | `expires_at` NOT NULL |
| Unique | (`actor_id`, `operation`, `idempotency_key`) | `idempotency_key` **global** |

Akibat unique global, dua aktor berbeda tidak dapat memakai key yang sama, dan tanpa `request_hash` konflik "key sama, body berbeda" tidak dapat dideteksi di database. Migrasi 001 tidak boleh disunting (komentar Jira SRS-38 nomor 10153 butir 5), sehingga koreksi memerlukan migrasi maju 012.

`import_batches.status` pada 001 memiliki domain STAGED/VALIDATED/COMMITTED/CANCELLED, berbeda dari state machine DOC-08 (VALIDATING, INVALID, PREVIEW_READY, EXPIRED). Daftar state final adalah C58-03 (OPEN).

## 3. Usulan bentuk 012

**Revisi 0.3 — bentuk yang ditulis pada Fase B.** Komentar Jira SRS-52 nomor 10215 butir 5 merekomendasikan agar data 001 dipertahankan dan perubahan diajukan secara **additive**. File `database/migrations/proposed/012_import_commit_idempotency.sql` mengikuti arah itu, sehingga berbeda dari opsi A di bawah:

| Unsur | Fase B (0.3, PROPOSED) |
| --- | --- |
| Kolom/constraint 001 | Tidak ada yang di-drop atau di-rename. **UNIQUE global `idempotency_key` tetap ada**, sehingga key sama dari aktor berbeda tetap ditolak (fail-closed, dipetakan ke `IDEMPOTENCY_CONFLICT`). Melepas UNIQUE global adalah usulan lanjutan setelah inventaris data |
| `request_hash` | Kolom baru `VARCHAR(64)` nullable di level tabel; CHECK `ck_srs52_request_hash_format` (hex huruf kecil 64) |
| `batch_id` | Kolom baru UUID nullable, FK `fk_srs52_idempotency_batch` ke `import_batches(id)` `ON DELETE RESTRICT`, index `ix_srs52_idempotency_batch` |
| Aturan `import.commit` | CHECK `ck_srs52_import_commit_record`: actor, request_hash, batch_id wajib; `status='SUCCEEDED'`; `response_payload` objek JSON |
| Scope DOC-07 §15 | UNIQUE index parsial `uq_srs52_idempotency_scope` (`actor_id`, `action_type`, `idempotency_key`) `WHERE actor_id IS NOT NULL` |
| Baris lama | Baris `action_type` lain dipertahankan apa adanya. Baris `import.commit` lama tanpa sumber hash → migrasi berhenti atomik `IDEMPOTENCY012_LEGACY_IMPORT_ROWS_REVIEW_REQUIRED` (pola 008) |
| `import.cancel` | Tidak diberi aturan; idempotency cancel masih OPEN (10215 butir 4) |
| Penempatan | `database/migrations/proposed/` agar tidak dibaca runner/harness (`database/migrations/NNN_*.sql`). Dipindah setelah review schema |

Bagian di bawah ini adalah usulan revisi 0.1–0.2 dan dipertahankan sebagai riwayat.

### Usulan awal 0.1–0.2 — MENUNGGU ADAM (butir 5)

| Opsi | Uraian | Kelebihan | Kekurangan |
| --- | --- | --- | --- |
| **A (usulan)** | Ubah `idempotency_records` dari 001 dengan migrasi maju yang memeriksa bentuk schema dahulu (pola 006/007) | Satu tabel sesuai nama DOC-07; tidak ada tabel ganda | Perlu menangani data lama; nama kolom 001 (`action_type`, `status`, `response_payload`) berbeda dari DOC-07 |
| B | Tabel baru khusus impor; tabel 001 dibiarkan | Tidak menyentuh data lama | Dua tabel untuk konsep yang sama; tabel 001 menjadi yatim |

Rincian opsi A (usulan, belum final):

| Unsur | Usulan | Catatan |
| --- | --- | --- |
| Pemeriksaan awal | Tolak bila bentuk tabel tidak dikenal; tolak atomik bila ada baris tanpa `actor_id` atau tanpa sumber `request_hash` | Mengikuti pola 008; tidak mengarang hash untuk baris lama |
| Unique | Lepas UNIQUE global `idempotency_key`; tambah UNIQUE (`actor_id`, `action_type`, `idempotency_key`) | Sesuai DOC-07 §15 |
| `actor_id` | NOT NULL | Sesuai DOC-07 §15 |
| `request_hash` | Kolom baru, NOT NULL, CHECK 64 karakter hex huruf kecil | Komposisi pada §4 |
| `action_type` | CHECK `IN ('import.commit')`; `import.cancel` hanya bila butir 4 menetapkan cancel memakai idempotency | Nama `operation` DOC-07 vs `action_type` 001: dipertahankan nama 001 kecuali Adam memutuskan lain |
| `batch_id` | Kolom baru, FK `import_batches(id)` `ON DELETE RESTRICT` | Menggantikan `result_id` polimorfik untuk operasi impor |
| `status` | CHECK `IN ('SUCCEEDED')` | Lihat §4 "Siklus record"; DOC-07 juga menyebut IN_PROGRESS |
| `response_payload` | Hanya `{batch_id, state, committed_count}`; tanpa raw, key, atau pesan error | Sesuai larangan DOC-07 "tanpa raw key/secret" |
| `expires_at` | Tetap NOT NULL dari 001; nilai = waktu commit + retensi | Lama retensi **MENUNGGU ADAM** (butir 3) |

## 4. request_hash dan siklus record

**Komposisi `request_hash` (diimplementasikan di `apps/api/src/modules/import-commit/request-hash.ts`).** SHA-256 hex atas JSON kanonik (key objek diurutkan, tanpa spasi) berisi:

- `version` = `SRS-52/request-hash/proposed-0.1`;
- `operation` = `import.commit`;
- `actor_id`, `batch_id`;
- `scope` = `{warehouse_id, mode}` dari batch yang sudah dikunci;
- `preview_fingerprint` dari body request;
- `acknowledged_warnings` yang diurutkan (duplikat ditolak `BAD_REQUEST`).

Scope disertakan sesuai DOC-07 ("payload canonical + scope").

**Koreksi revisi 0.2.** Versi 0.1 menyatakan bahwa reference revision terikat melalui `preview_fingerprint` milik SRS-51. Klaim itu dicabut karena tidak sesuai dengan implementasi SRS-51 yang tersedia. Fakta dari PR #54 @ `ab91423` (`apps/api/src/validation/preview-service.ts`, fungsi `computePreviewFingerprint`):

- fingerprint #54 berisi `batchId`, `warehouseId`, `mode`, `importType`, `sourceHash`, `contractVersion`, `validationVersion`, `metadata`, dan baris staging;
- fingerprint #54 **tidak** memuat reference revision dan **tidak** memuat actor;
- #54 tidak memiliki field reference revision sama sekali.

Akibatnya, kesegaran referensi saat ini hanya dijaga oleh perbandingan `ReferenceRevisionReader.current()` dengan `reference_revision` yang disimpan bersama preview (lihat §6, adapter `PreviewReader`). **PERTANYAAN TERBUKA (MENUNGGU ADAM, komentar Jira SRS-52 nomor 10221):** dari mana reference revision diambil, apakah reference revision masuk fingerprint, dan apakah actor masuk fingerprint. Sumber reference revision: tidak ditemukan.

**Siklus record (usulan).** Record ditulis hanya untuk hasil sukses, di transaksi yang sama dengan domain, audit SUCCESS, dan perubahan state batch. Kegagalan di-rollback sehingga tidak meninggalkan record, dan retry dengan key yang sama tetap aman. Karena record tidak pernah terlihat sebelum COMMIT, state IN_PROGRESS pada DOC-07 tidak diperlukan; ini perbedaan dengan DOC-07 yang perlu dikonfirmasi Adam.

**Konkurensi tanpa IN_PROGRESS (revisi 0.3, menanggapi 10215 butir 9; PROPOSED).** Skenario pesaing ditutup oleh dua mekanisme PostgreSQL, bukan oleh state reservasi:

| Skenario | Mekanisme | Hasil yang diharapkan |
| --- | --- | --- |
| Key sama, body sama, batch sama, paralel | Request kedua menunggu `SELECT … FOR UPDATE` pada `import_batches`. Pada `READ COMMITTED`, pembacaan idempotency sesudah lock melihat record yang baru ter-commit | Replay; satu domain write |
| Key sama, body beda (batch beda), paralel | Kedua transaksi berjalan; INSERT kedua menunggu unique index lalu gagal 23505 saat transaksi pertama COMMIT | Satu sukses, satu `IDEMPOTENCY_CONFLICT`; domain write kedua di-rollback |
| Commit vs cancel, batch sama | `FOR UPDATE` + guard state ganda pada `UPDATE … WHERE status = ANY(...)` | Tepat satu state terminal |
| COMMIT terputus | Klien mengulang dengan key sama: bila sudah ter-commit → replay; bila belum → dijalankan ulang | Tidak ada mutasi ganda |

Syaratnya, `PgUnitOfWork` wajib membuka transaksi `READ COMMITTED` (eksplisit di `BEGIN`). Pada `REPEATABLE READ`, snapshot diambil sebelum menunggu lock sehingga replay tidak terlihat. Bukti PostgreSQL untuk tabel ini masih **NOT RUN** (§9).

**Tabel keputusan (diimplementasikan di `commit-rules.ts`).**

| Record untuk (actor, operation, key) | Hash request | Hasil |
| --- | --- | --- |
| Tidak ada | — | Jalankan commit |
| Ada | Sama | Kembalikan respons lama (replay), tanpa menulis domain atau audit kedua |
| Ada | Berbeda | `IDEMPOTENCY_CONFLICT` 409 |

Record yang `expires_at`-nya sudah lewat tetap dihormati sampai dihapus oleh prosedur retensi yang belum ditetapkan (fail-closed).

## 5. Service commit dan cancel (Fase A)

**Urutan commit** (`commit.service.ts`), mengikuti #20 API-04 dengan satu penegasan: replay dikembalikan setelah otorisasi diulang, sesuai frasa #20 "replay yang disepakati setelah otorisasi".

1. Validasi request sebelum transaksi: batch UUID, correlation UUID, key 1–128 karakter (batas VARCHAR(128) pada 001), body tepat `{preview_fingerprint, acknowledged_warnings}`.
2. Dalam satu transaksi: kunci batch (`FOR UPDATE`) → baca record idempotency → otorisasi ulang → tolak mode selain UJI dengan `MODE_NOT_ENABLED` (sebelum replay dan sebelum preview dibaca) → keputusan replay/konflik. Penolakan ini eksplisit dan tidak bergantung pada authorizer; bila authorizer menolak lebih dulu, hasilnya tetap `FORBIDDEN`. ACTUAL tetap SOURCE REQUIRED dan ditahan (CF-04/OD-08).
3. Guard state: commit hanya dari VALIDATED; state lain atau tidak dikenal → `STATE_CONFLICT`.
4. Preview: tidak ada atau milik batch lain → `PREVIEW_CHANGED`; ada error → `STATE_CONFLICT`; fingerprint berbeda → `PREVIEW_CHANGED`; jam server ≥ `expires_at` → `PREVIEW_EXPIRED`; reference revision berubah → `PREVIEW_CHANGED`.
5. Warning: preview memiliki warning atau request membawa acknowledgement → `WARNING_ACKNOWLEDGEMENT_OPEN` (fail-closed sampai C58-04 diputuskan, sejalan dengan PR #11).
6. Domain + source_row melalui `DomainCommitWriter` per kind; kind tanpa writer → `SOURCE_REQUIRED`.
7. Audit SUCCESS → batch COMMITTED → record idempotency → COMMIT.

**Cancel** (`CancelService`): kunci batch → otorisasi ulang → hanya STAGED/VALIDATED → CANCELLED → audit CANCELLED dengan `reason_code` `USER_CANCELLED`. Alasan dari pengguna tidak disalin ke audit atau log. Cancel tidak memakai Idempotency-Key, mengikuti OpenAPI kandidat; pembatalan ulang batch CANCELLED ditolak `STATE_CONFLICT`. Keduanya **MENUNGGU ADAM** (butir 4).

**Kegagalan.**

| Kondisi | Perilaku |
| --- | --- |
| Error domain pada allowlist | Rollback; audit FAILURE (atau DENIED untuk `FORBIDDEN`/`NOT_FOUND`) pada koneksi baru; error domain dilempar ulang |
| Error lain (termasuk driver) | Rollback; audit FAILURE `TRANSACTION_FAILED`; log `{code:'IMPORT_MUTATION_FAILED', correlation_id}`; dilempar `TRANSACTION_FAILED` tanpa `cause` |
| COMMIT terputus | Tidak menulis FAILURE; log `IMPORT_MUTATION_OUTCOME_UNKNOWN`; dilempar `TRANSACTION_OUTCOME_UNKNOWN` |
| Audit FAILURE gagal ditulis | Error asli tetap dilempar; log `AUDIT_UNAVAILABLE` |

`NOT_FOUND` tidak merujuk `batch_id` pada audit. Logger hanya menerima `{code, correlation_id}`; objek error tidak pernah dicetak. Ini menanggapi temuan review bundle bahwa `util.inspect` membawa pesan driver melalui `Error.cause`.

**Kode error.**

| Kode | HTTP | Asal |
| --- | --- | --- |
| `IDEMPOTENCY_CONFLICT` | 409 | DOC-08 |
| `PREVIEW_CHANGED` | 409 | DOC-08 |
| `PREVIEW_EXPIRED` | 410 | DOC-08 |
| `FORBIDDEN` | 403 | DOC-08 |
| `TRANSACTION_FAILED` | 500 | DOC-08 |
| `BAD_REQUEST` / `NOT_FOUND` | 400 / 404 | `AppError` yang sudah ada |
| `STATE_CONFLICT` | 409 | **Placeholder, MENUNGGU ADAM (butir 1)**; #20 menyebut 409 untuk konflik state tanpa nama kode |
| `WARNING_ACKNOWLEDGEMENT_OPEN` | 422 | **Placeholder, MENUNGGU ADAM (butir 3)** |
| `SOURCE_REQUIRED` | 422 | **Placeholder**; meminjam istilah staging #27 |
| `MODE_NOT_ENABLED` | 422 | **Placeholder, belum ada di katalog DOC-08; MENUNGGU ADAM (komentar 10221)**. Meniru penolakan ACTUAL pada PR #54 dan alasan sesi web (`session-context.ts`) |
| `TRANSACTION_OUTCOME_UNKNOWN` | 500 | **Placeholder**; meminjam istilah `AuditService` #22 |

**Audit.** `reason_code` dibatasi ke nilai yang sudah ada pada `audit-event.ts` #22 (`TRANSACTION_FAILED`, `ACCESS_DENIED`, `USER_CANCELLED`). Akibatnya konflik idempotency tercatat sebagai FAILURE `TRANSACTION_FAILED`, sama dengan temuan review bundle. Kode audit baru **MENUNGGU ADAM** (butir 1) dan memerlukan perubahan file milik #22, yang tidak disentuh di sini.

## 6. Port dan adapter

Service bergantung pada port di `commit-ports.ts`, bukan pada kode yang belum merged:

| Port | Adapter Fase B yang direncanakan | Ketergantungan |
| --- | --- | --- |
| `UnitOfWork` | Client `pg` BEGIN/COMMIT/ROLLBACK; COMMIT terputus → `UnitOfWorkOutcomeUnknownError` | — |
| `BatchStore` | `import_batches` `SELECT … FOR UPDATE`, update state | 001/003 |
| `CommitAuthorizer` | Ulang sesi/role/assignment di transaksi | SRS-47/48; `StageAuthorizer` #27 |
| `PreviewReader` | Fase A: adapter `createSrs51PreviewReader` (`srs51-preview-adapter.ts`) di atas port `Srs51PreviewSource`; sumber tersimpan dibuat Fase B | SRS-51 PR #54 (belum merged; tidak menyimpan preview, C58-03); guard transaksi `readOwnedStaging` (butir 2) |
| `ReferenceRevisionReader` | Sumber versi referensi | **Tidak ditemukan** (butir 7) |
| `DomainCommitWriter` | Per kind; kandidat pertama COUNT setelah migrasi 010 | 009/010/inbound schema |
| `IdempotencyStore` | `idempotency_records` setelah 012; 23505 → `IdempotencyKeyTakenError` | 012 |
| `CommitAuditWriter` | `appendAuditEvent` (dalam transaksi) dan `recordOutcome` (setelah rollback) dari #22 | #22 + patch `afa00a9` |

**Adapter preview #54 (revisi 0.2).** `srs51-preview-adapter.ts` memetakan bentuk `PreviewResult` PR #54 @ `ab91423` ke `PreviewSnapshot` tanpa mengubah port SRS-52 dan tanpa mengimpor kode #54. Tipe #54 disalin ke modul ini dan wajib diperbarui bila kontrak #54 berubah.

| Bentuk #54 | Bentuk port SRS-52 | Aturan |
| --- | --- | --- |
| `batchId` | `batch_id` | String tidak kosong |
| `fingerprint` | `fingerprint` | String tidak kosong; nilai dibandingkan apa adanya |
| `expiresAt` (string ISO) | `expires_at` (`Date`) | String yang tidak dapat diurai menjadi `Invalid Date` dan dianggap kedaluwarsa (fail-closed; #54 sendiri fail-open) |
| `errors[]` | `error_count` | `errors.length`; bila `status` bukan VALID atau `canCommit` bukan true, minimal 1 |
| `warnings[].id` | `warning_issue_ids` | Urutan dipertahankan |
| — (tidak ada di #54) | `reference_revision` | Wajib disediakan sumber tersimpan (`StoredSrs51Preview.reference_revision`) |

Bentuk yang tidak sesuai dilempar `SRS51_PREVIEW_SHAPE_INVALID` dan berakhir `TRANSACTION_FAILED` tanpa data parsial. Karena #54 tidak menyimpan preview, `Srs51PreviewSource` belum punya implementasi nyata (C58-03).

**Adapter PostgreSQL Fase B (revisi 0.3).** Semua di `apps/api/src/modules/import-commit/commit-pg.adapters.ts`, memakai ulang kode kandidat `bbc66f2` tanpa menyalin:

| Port | Adapter | Catatan |
| --- | --- | --- |
| `UnitOfWork` | `PgUnitOfWork` | `BEGIN ISOLATION LEVEL READ COMMITTED`; work gagal → ROLLBACK + error asli; COMMIT gagal → `UnitOfWorkOutcomeUnknownError`, client dibuang, tanpa pesan driver; COMMIT dijawab tag `ROLLBACK` (transaksi sudah aborted, misalnya error SQL ditelan di dalam work) → `TransactionRolledBackError`, dipetakan service ke `TRANSACTION_FAILED` (0.4, pertahanan berlapis; belum terjangkau lewat `CommitService` karena query lanjutan setelah writer gagal lebih dulu) |
| `BatchStore` | `PgBatchStore` | `status AS state` dari `import_batches`; UPDATE dengan guard state; 0 baris → `STATE_CONFLICT` |
| `CommitAuthorizer` | `PgCommitAuthorizer` | Memakai `lockStageScope` (#27): role per kind, user dan assignment aktif, `FOR SHARE`. **Ditambah syarat pemilik batch** (`created_by = actor`), sejalan dengan `readOwnedStaging`; PROPOSED sampai kebijakan SRS-47/48 final |
| `IdempotencyStore` | `PgIdempotencyStore` | Memerlukan 012. 23505 hanya pada `idempotency_records_idempotency_key_key` atau `uq_srs52_idempotency_scope` → `IdempotencyKeyTakenError`; constraint lain dilempar apa adanya |
| `CommitAuditWriter` | `PgCommitAuditWriter` | Dalam transaksi: `appendAuditEvent` + `createAuditRecord`; setelah rollback: `AuditService.recordOutcome`. **`committed_count` dipetakan ke `row_count`** karena allowlist `context_safe` #22 bersifat strict dan tidak memuat `committed_count` (tanpa pemetaan ini setiap commit gagal `INVALID_AUDIT_EVENT`). PROPOSED |
| `PreviewReader` | `sourceRequiredPreviewReader` | Selalu `SOURCE_REQUIRED` sampai C58-03 menetapkan penyimpanan preview |
| `ReferenceRevisionReader` | `sourceRequiredReferenceReader` | Selalu `SOURCE_REQUIRED` sampai sumber revisi disetujui (10215 butir 7) |
| `DomainCommitWriter` | — | Dibuat pemilik schema domain per kind (COUNT: SRS-27 / migrasi 010) |

Factory `createPgCommitDependencies` dan `createPgMutationDependencies` mewajibkan `previews`, `references`, dan `writers` diisi eksplisit, sehingga tidak ada default yang diam-diam menerima commit. Belum ada route HTTP; jalur API menunggu SRS-58 dan SRS-51.

## 7. Keputusan yang masih terbuka

| No. | Keputusan | Status | Perlakuan sementara di Fase A |
| --- | --- | --- | --- |
| 1 | Kelas error konflik dan `reason_code` audit baru | MENUNGGU ADAM (10198 butir 1) | Error domain bertipe dengan allowlist; audit memakai kode #22 yang ada |
| 2 | Guard transaksi `readOwnedStaging` | **Dijawab 10215 butir 2**; guard ada di `bbc66f2` (SAVEPOINT/25P01, Pool ditolak) | Fase B memakai `PgTx` = `PoolClient` dalam BEGIN |
| 3 | State C58-03, warning C58-04, expiry C58-05, retensi | MENUNGGU ADAM (butir 3) | Empat state 001; warning ditolak; expiry dari preview; retensi parameter wajib tanpa default |
| 4 | Idempotency untuk cancel | MENUNGGU ADAM (butir 4) | Cancel tanpa key; pembatalan ulang ditolak |
| 5 | Bentuk 012 (opsi A atau B) | **Arah dijawab 10215 butir 5** (additive, data 001 dipertahankan); alter vs tabel baru tetap PROPOSED | File PROPOSED additive di `database/migrations/proposed/` (§3), belum diterapkan |
| 6 | Basis Fase B | **Dijawab 10215 butir 6** (stacked candidate ber-SHA) | Branch `feature/SRS-52-commit-idempotency-fase-b` = #46 + merge `bbc66f2`. Revisi 0.5: `bbc66f2` = referensi historis; keputusan aktif mengikuti PMD-02 (#77 kandidat canonical, #71 direkonsiliasi forward-only) |
| 7 | Sumber reference revision | MENUNGGU ADAM (butir 7); **tidak ditemukan** | Port `ReferenceRevisionReader` |
| 8 | Audit untuk replay | **Belum ditanyakan**; tidak ditemukan keputusannya | Replay tidak menulis audit kedua |
| 9 | State IN_PROGRESS DOC-07 vs record sukses saja | OPEN (10215 butir 9) | Hanya `SUCCEEDED`; konkurensi ditutup lock batch + unique index + READ COMMITTED (§4), menunggu konfirmasi |
| 16 | Syarat pemilik batch pada otorisasi commit/cancel | **Baru (0.3)**, PROPOSED | Fail-closed: hanya `created_by`; kebijakan final SRS-47/48 |
| 17 | Pemetaan `committed_count` → `row_count` pada audit #22 | **Baru (0.3)**, PROPOSED | Dipetakan di adapter; field baru memerlukan perubahan file audit #22 |
| 18 | Melepas UNIQUE global `idempotency_key` dari 001 | **Baru (0.3)**, PROPOSED | Dipertahankan; key sama lintas aktor → `IDEMPOTENCY_CONFLICT` |
| 10 | Nama kode placeholder (`STATE_CONFLICT`, dll.) | Termasuk butir 1 | Ditandai placeholder (§5) |
| 11 | Penyimpanan preview dan pemetaan VALID/INVALID ke VALIDATED/PREVIEW_READY (C58-03) | MENUNGGU ADAM (komentar 10221) | Port `Srs51PreviewSource`; preview tidak dapat di-commit dihitung sebagai error |
| 12 | Format ID warning dan pembatalan acknowledgement saat validasi ulang (C58-04) | MENUNGGU ADAM (komentar 10221) | Warning tetap ditolak; tes kontrak P2/P4 berupa `it.todo` |
| 13 | Expiry tersimpan dan otoritatif di server, 409 atau 410, `PREVIEW_INVALIDATED` atau `PREVIEW_CHANGED` (C58-05) | MENUNGGU ADAM (komentar 10221) | Tetap `PREVIEW_EXPIRED` 410 dan `PREVIEW_CHANGED` 409 sesuai DOC-08; tes kontrak P5/P9 berupa `it.todo` |
| 14 | Reference revision dan actor di fingerprint | MENUNGGU ADAM (komentar 10221); fakta #54 di §4 | Revision dibandingkan terpisah dari fingerprint |
| 15 | Kode error penolakan ACTUAL | MENUNGGU ADAM (komentar 10221) | Placeholder `MODE_NOT_ENABLED` 422 |

## 8. Rencana Fase B dan prasyarat

Fase B (file migrasi 012 dan tes DB) dimulai setelah:

1. Migrasi 004–008, audit (#22 dengan perbaikan `afa00a9`), dan staging (#27) tersedia di basis branch, baik merged ke develop maupun HEAD PR yang sudah dipush, sesuai jawaban butir 6.
2. Guard transaksi staging diperbaiki atau dibungkus (butir 2).
3. Bentuk 012 diputuskan (butir 5) dan schema contract ini direview Adam dan Luthfi.

Daftar tes DB tercatat sebagai `it.todo` pada `apps/api/src/tests/import-commit-db.todo.test.ts` (13 butir): perilaku migrasi 012, konkurensi dua koneksi, pemetaan 23505, COMMIT terputus, fault injection, audit atomik, commit vs cancel dengan `FOR UPDATE`, dan guard transaksi.

**Status revisi 0.3.** Prasyarat 1 dan 2 terpenuhi melalui kandidat stacked `bbc66f2` (belum merged; sejak revisi 0.5 `bbc66f2` = referensi historis; keputusan aktif mengikuti PMD-02 (#77 kandidat canonical, #71 direkonsiliasi forward-only)). Prasyarat 3 belum: file 012 ditulis sebagai PROPOSED dan menunggu review schema Adam/Luthfi. File `it.todo` di atas diganti oleh tes nyata:

- `apps/api/src/tests/import-commit-pg-adapters.test.ts`: perilaku adapter dengan client palsu (bukan bukti PostgreSQL);
- `tests/integration/imports/import-commit.test.ts`: PostgreSQL 16.6 UJI pada schema terisolasi `createUjiDatabase`, menerapkan 012 PROPOSED hanya ke schema uji itu. Di-skip tanpa `DATABASE_URL`/`DATABASE_MIGRATION_URL`.

Butir TODO lama "reapply 012 aman dan checksum ledger 001–011 tidak berubah" diganti dengan uji reapply 012; ledger tidak relevan selama 012 berada di `proposed/`. Butir "guard `readOwnedStaging`" tidak diulang karena sudah diuji oleh suite staging kandidat.

## 9. Verifikasi Fase A

Diisi dari hasil eksekusi aktual pada branch `feature/SRS-52-commit-idempotency` (25 November 2026, Node.js v24.18.0 lokal; CI memakai Node 22):

| Pemeriksaan | Hasil |
| --- | --- |
| Tes modul murni `import-commit-rules.test.ts` | 23 PASS |
| Tes service dengan fake `import-commit-service.test.ts` | 58 PASS (revisi 0.2: +3 tes penolakan ACTUAL) |
| Tes adapter preview #54 `import-commit-srs51-adapter.test.ts` (revisi 0.2) | 21 PASS, 4 TODO (kontrak P2/P4/P5/P9, menunggu keputusan Adam; bukan PASS) |
| Tes DB `import-commit-db.todo.test.ts` | 13 TODO (belum dibuat; bukan PASS) |
| Uji mutasi sementara revisi 0.2 (tidak di-commit): guard ACTUAL dihapus | 2 tes gagal; file asli dipulihkan |
| Uji mutasi sementara (tidak di-commit): `>=` menjadi `>`, konflik diabaikan, unknown COMMIT dimatikan | Masing-masing tertangkap: 2, 3, dan 2 tes gagal; file asli dipulihkan |
| Lint, typecheck, build | PASS (lint tanpa warning) |
| Seluruh test, `DATABASE_URL` dan `DATABASE_MIGRATION_URL` kosong seperti CI | Revisi 0.2: 383 PASS, 17 TODO (13 Fase B + 4 kontrak #54), 13 skipped (tes migrasi SRS-44 yang memang di-skip tanpa DB), 0 FAIL. Revisi 0.1: 359 PASS, 13 TODO, 13 skipped |
| Repository check mode workspace | Revisi 0.2: 165 berkas, 0 temuan (revisi 0.1: 163 berkas, 0 temuan) |
| Catatan lingkungan | Dengan hanya `DATABASE_URL` dikosongkan, `migrations.test.ts` membaca `.env` lokal lewat `dotenv/config` lalu gagal `ECONNREFUSED` karena DB lokal mati. Ini perilaku lingkungan yang sudah ada sebelumnya dan tidak terkait perubahan ini |

Batas bukti: fake meniru kunci per batch dan rollback, tetapi **tidak** membuktikan perilaku PostgreSQL (isolasi, deadlock, FK, CHECK, trigger). Konkurensi, unknown COMMIT, dan audit atomik pada database nyata masih NOT RUN. Belum ada route, sesi nyata, atau integrasi SRS-51.

**Verifikasi Fase B (revisi 0.3, 7 Desember 2026, branch `feature/SRS-52-commit-idempotency-fase-b`).** Sesuai aturan Sprint 4, test suite tidak dijalankan manual.

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run lint` | PASS (tanpa temuan) |
| `npm run typecheck` (contracts, api, web) | PASS |
| `npm run typecheck:harness` | 0 error pada berkas non-Playwright, termasuk tes integrasi baru. Error tersisa hanya `@playwright/test` tidak ditemukan karena `node_modules` lokal belum di-install ulang setelah merge `bbc66f2`; tidak terkait perubahan ini |
| `npm run build` | PASS |
| Tes unit adapter, tes integrasi PostgreSQL 012 | **NOT RUN** (ditulis; eksekusi pada fase QA Sprint 5) |
| Penerapan 012 ke database | **NOT RUN / tidak diterapkan** ke DB mana pun, termasuk `siris_uji` lokal |
| CI | Tidak terpicu: workflow hanya untuk PR ke `develop`/`main`, sedangkan PR Fase B stacked di atas #46 |

## 10. Keterlacakan dan iterasi Prototyping

- **Kebutuhan:** acceptance criteria SRS-52 (fault injection tanpa data parsial; key sama/payload sama mengembalikan hasil lama; key sama/payload beda konflik; cancelled tidak dapat commit).
- **Rancangan:** dokumen ini (§3–§6).
- **Implementasi prototipe:** modul `apps/api/src/modules/import-commit/` dan tes di `apps/api/src/tests/`.
- **Evaluasi:** tes Fase A (§9). Belum ada review nonpenulis dan belum ada feedback stakeholder.
- **Perbaikan:** menunggu jawaban butir 1–7 dan review.

| Acceptance criteria SRS-52 | Bukti Fase A | Bukti yang masih diperlukan |
| --- | --- | --- |
| Fault injection tidak meninggalkan data parsial | 9 langkah fault injection dengan fake | Tes PostgreSQL (TODO) |
| Key sama/payload sama mengembalikan hasil lama | Tes replay, termasuk sesudah expiry | Tes PostgreSQL dua koneksi (TODO) |
| Key sama/payload beda konflik | Tes konflik berurutan dan paralel dengan fake | Tes PostgreSQL + 23505 (TODO) |
| Cancelled tidak dapat commit | Tes guard state dan commit setelah cancel | Tes PostgreSQL commit vs cancel (TODO) |

SRS-52 **belum selesai**: Definition of Done memerlukan implementasi DB, integrasi, review nonpenulis, dan PR merged.

## 11. Riwayat revisi

| Versi | Tanggal | Perubahan | Persetujuan |
| --- | --- | --- | --- |
| 0.1 | 2026-11-25 | Rancangan awal Fase A: kondisi 001 vs DOC-07, usulan 012 opsi A/B, komposisi request_hash, tabel keputusan, urutan service, port, keputusan terbuka, rencana Fase B | Belum ada; seluruh isi PROPOSED |
| 0.2 | 2026-11-25 | Cabut klaim "reference revision terikat melalui `preview_fingerprint`" dan catat fakta fingerprint PR #54 @ `ab91423` (§4); tambah adapter `PreviewReader` untuk bentuk #54 (§6); tambah penolakan ACTUAL eksplisit dengan placeholder `MODE_NOT_ENABLED` (§5); tambah tes kontrak P2/P4/P5/P9 sebagai `it.todo`; butir terbuka 11–15 (§7); perbarui §9 | Belum ada; seluruh isi PROPOSED |
| 0.3 | 2026-12-07 | Fase B di atas kandidat `bbc66f2`: file migrasi PROPOSED 012 additive (§3), penjelasan konkurensi tanpa IN_PROGRESS (§4), adapter PostgreSQL (§6), butir 2/5/6 dijawab dan butir baru 16–18 (§7), status prasyarat (§8), verifikasi statis Fase B (§9). Izin menulis file 012 di feature branch: Dwi, 7 Des 2026 | Belum ada review nonpenulis; seluruh isi PROPOSED |
| 0.4 | 2026-12-08 | `PgUnitOfWork` memeriksa command tag COMMIT: jawaban `ROLLBACK` menjadi `TransactionRolledBackError` (rollback pasti), bukan sukses (§6); tes unit fake client dan satu kasus PostgreSQL (ditulis, NOT RUN) | Belum ada review nonpenulis; seluruh isi PROPOSED |
| 0.5 | 2026-12-11 | Dokumen saja (keputusan PM Adam 11 Des 22.48): rujukan `bbc66f2` sebagai baseline diganti menjadi referensi historis; keputusan aktif mengikuti PMD-02 (#77 kandidat canonical, #71 direkonsiliasi forward-only). Isi kontrak, file SQL 012, dan kode tidak berubah | Belum ada review nonpenulis; seluruh isi PROPOSED |
