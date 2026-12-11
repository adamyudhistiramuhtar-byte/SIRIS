# DB-001_IDEMPOTENCY_SCHEMA_CONTRACT_FINAL

Status: kontrak kanonik diusulkan; **belum disetujui** schema owner. Tidak ada DDL baru yang diterapkan.

## 1. Kontrak kanonik (#77)

| Aspek | Kontrak | Bukti |
| --- | --- | --- |
| Tabel | `idempotency_records` dari `001_initial_schema.sql:93-102` | `expires_at TIMESTAMPTZ NOT NULL`, `actor_id UUID` nullable |
| Scope | `uq_idempotency_actor_action_key UNIQUE (actor_id, action_type, idempotency_key)` dari `010_uji_idempotency_stage.sql:23-25` | Probe B hanya menemukan constraint ini |
| Global key | `001` global unique dihapus oleh loop `010:12-19` | Loop tidak dibatasi nama constraint |
| Reservation | `INSERT … ON CONFLICT … DO UPDATE … WHERE expires_at <= CURRENT_TIMESTAMP` | `import-staging.repository.ts:138-149` |
| Expired key | Upsert mengambil alih baris expired secara atomik | Tes `mengambil alih reservation yang sudah kedaluwarsa secara atomik` |
| Replay | Hanya `status='COMPLETED'` dengan payload batch yang valid; fingerprint dibandingkan | `import-staging.repository.ts:158-186` |
| Otorisasi | `assertTransactionalAuthorization` sebelum replay dikembalikan | `import-staging.repository.ts:163-167` |
| Audit konflik | `reasonCode: 'IDEMPOTENCY_CONFLICT'`, `context_safe` tanpa kunci | `import-staging.repository.ts:245-261` |
| Frontend key | UUID v4 via `crypto.randomUUID()` atau fallback aman | SHA `b4f0798` |
| TTL | Default 86400 detik, dikonfigurasi untuk rilis API berikutnya (PMD-09/10) | `env.SIRIS_UJI_PREVIEW_TTL_SECONDS` untuk preview; stage TTL pada repository |

## 2. Celah yang terkonfirmasi

Probe pada scratch DB kanonik:
- Constraint aktif: hanya `uq_idempotency_actor_action_key UNIQUE (actor_id, action_type, idempotency_key)`.
- Dua INSERT dengan `actor_id = NULL`, `action_type='import.stage'`, kunci berbeda, dan expiry sama-sama berhasil. `SELECT count(*)` menghasilkan **2** → `GAP_CONFIRMED`.
- Penyebab: PostgreSQL memperlakukan NULL sebagai nilai berbeda dalam UNIQUE.
- Dampak praktis saat ini rendah karena jalur API selalu mengirim actor dari sesi, tetapi ini bukan jaminan skema.

## 3. Kontrak PR #71 dan tabrakan

`proposed/012_import_commit_idempotency.sql` mensyaratkan:
- global unique `idempotency_records_idempotency_key_key` (UNIQUE pada `idempotency_key`) dan gagal dengan `IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT` bila tidak ada;
- kolom `request_hash`, `batch_id`, FK batch `RESTRICT`, CHECK hash, dan status `SUCCEEDED` untuk `import.commit`;
- partial unique `uq_srs52_idempotency_scope (actor_id, action_type, idempotency_key) WHERE actor_id IS NOT NULL`.

Kanonik #77 menghapus global unique di `010` dan `proposed/013` secara eksplisit menolak keberadaannya (`013:29-37`). Keduanya tidak dapat diterapkan bersama. Selain itu `013` membuat partial index dengan nama berbeda, sehingga akan duplikat bila `012` diterapkan apa adanya.

## 4. Usulan forward-only (BELUM DISETUJUI)

1. Pertahankan `010` apa adanya; jangan mengedit migrasi terpasang.
2. Tulis ulang `proposed/012` menjadi migrasi baru di atas nomor maksimum kanonik, tanpa syarat global unique, dengan kolom `request_hash`/`batch_id` ditambahkan via `ADD COLUMN IF NOT EXISTS`.
3. Samakan status: `COMPLETED/IN_PROGRESS` #77 dan `SUCCEEDED` #71 harus memiliki arti yang disepakati di layer aplikasi; adapter melakukan pemetaan, bukan migrasi destruktif.
4. Gunakan `proposed/013` hanya setelah Dwi menyetujui partial index dan guard actor.
5. Untuk NULL actor, pilih salah satu (keputusan Dwi):
   - `CHECK (actor_id IS NOT NULL) NOT VALID` → `VALIDATE` setelah inventori baris lama; atau
   - `CREATE UNIQUE INDEX … UNIQUE NULLS NOT DISTINCT`.
   Rekomendasi Adam: guard `NOT VALID` lebih aman untuk data historis.
6. Batasi loop drop `010` hanya untuk constraint yang memang dimaksud pada migrasi korektif baru; jangan mengubah `010` yang sudah terpasang.

## 5. Bukti pengujian

| Uji | Hasil |
| --- | --- |
| Matching replay | PASS (unit + PG) |
| Conflicting replay + audit `IDEMPOTENCY_CONFLICT` | PASS (unit + PG) |
| Expired key takeover | PASS (unit + PG) |
| Concurrent duplicate key | PASS (unit) |
| Key-order canonicalization | PASS (unit) |
| Unauthorized replay | PASS (unit) |
| Warehouse isolation | PASS (unit + PG) |
| Transaction rollback | PASS (unit) |
| Status mapping `toApiHistoryState` | PASS (unit) |
| UUID v4 frontend + retry reuse + new key | PASS (4 tes frontend) |
| UNIQUE NULL actor | GAP CONFIRMED |

Status: `DB001_SCHEMA_OWNER_APPROVAL_PENDING`.
