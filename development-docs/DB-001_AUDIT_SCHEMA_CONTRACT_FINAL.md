# DB-001_AUDIT_SCHEMA_CONTRACT_FINAL

Status: kontrak kanonik diusulkan; **belum disetujui** schema owner. Tidak ada DDL baru yang diterapkan.

## 1. Kontrak kanonik (#77)

Berkas: `database/migrations/008_uji_audit_events.sql`, `009_audit_batch_reference.sql`, `011_audit_reason_codes.sql`; writer `apps/api/src/audit/audit.repository.ts`.

| Aspek | Kontrak |
| --- | --- |
| Primary key | `id UUID PRIMARY KEY DEFAULT uuid_generate_v4()`; writer tidak mengirim `id` |
| Actor/warehouse | `UUID REFERENCES users(id)/warehouses(id) ON DELETE RESTRICT` |
| Batch | `batch_id UUID REFERENCES import_batches(id) ON DELETE SET NULL`, FK dihapus oleh `009`; baris audit tetap ada saat batch dihapus |
| Lineage | `run_id UUID`, `evidence_id UUID`; **tidak ada** `source_row_id` |
| Mode | `TEXT CHECK (mode IS NULL OR mode IN ('ACTUAL','UJI'))`; aplikasi menulis `UJI` |
| Action | `TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 64)`; daftar aplikasi: 4 kanonik + 4 legacy `IMPORT_*` dengan mapping `canonicalAuditAction` |
| Outcome | `SUCCESS`, `FAILURE`, `CANCELLED`, `DENIED` |
| Reason | `reason_code TEXT` nullable, CHECK 15 kode: 9 legacy + 6 SRS-52 = `IDEMPOTENCY_CONFLICT`, `PREVIEW_CHANGED`, `PREVIEW_EXPIRED`, `STATE_CONFLICT`, `WARNING_ACKNOWLEDGEMENT_OPEN`, `MODE_NOT_ENABLED`; CHECK ditambahkan `NOT VALID` lalu `VALIDATE` |
| Context | `context_safe JSONB NOT NULL DEFAULT '{}'::jsonb` berobjek; bukan pengganti `reason_code` |
| Correlation | `correlation_id UUID NOT NULL` |
| Append-only | Trigger row-level `BEFORE UPDATE OR DELETE`; grant SELECT/INSERT ke `siris_app` |
| Timestamp | `created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP` |

Writer kanonik memvalidasi `reasonCode` terhadap allowlist sebelum insert (`audit.repository.ts:26-51,67-78`). `recordAuditEvent` memakai koneksi dan transaksi terpisah agar audit FAILURE tetap tercatat saat transaksi domain di-rollback.

## 2. Kontrak PR #71 dan ketidakcocokan

| Aspek | #71 | Dampak terhadap kanonik |
| --- | --- | --- |
| `id` | Dikirim aplikasi, tanpa default DB | Insert kanonik tanpa `id` gagal `23502` pada bentuk #71 (terbukti di S3) |
| `source_row_id` | Ada + composite FK RESTRICT | Kolom tidak ada di kanonik; insert #71 gagal `42703` (terbukti A2) |
| `action` | CHECK 8 nilai | Legacy `IMPORT_*` #77 ditolak |
| Reason | `context_safe.reason_code` | Tidak dapat difilter lewat kolom `reason_code` API #77 |
| FK batch scope | `(batch_id, warehouse_id, mode)` RESTRICT | Menghalangi penghapusan batch UJI; `009` hanya menghapus FK lama #77 |
| Fingerprint | `SRS49_AUDIT_SCHEMA_DRIFT` | `008`/`011` #77 mengubah bentuk yang dipantau #71, sehingga reapply 004 #71 gagal `P0001` |

## 3. Adapter yang disarankan (satu abstraksi, bukan tabel baru)

Amel mengimplementasikan adapter pada repository #71, bukan menambah tabel audit kedua:
1. Hapus `id` dari INSERT dan biarkan default DB yang menghasilkan.
2. Petakan `context_safe.reason_code` yang valid ke kolom `reason_code`; jangan menulis kode di luar 15 nilai allowlist.
3. Pindahkan `source_row_id` ke `context_safe.source_row_id` bila bukti baris sumber harus dipertahankan; gunakan `run_id`/`evidence_id` bila tersedia dari domain.
4. Ubah filter/read repository agar memakai `reason_code`, bukan kunci JSON.
5. Pertahankan `DENIED` dengan `batchId: null` dan `ACCESS_DENIED` (PMD-03).
6. Pertahankan append-only; jangan mengizinkan UPDATE/DELETE pada adapter.

Adapter ini tidak memerlukan migrasi tambahan selama kanonik `008`–`011` dipertahankan. Jika Dwi memutuskan menambah kolom/konstrain, nomor migrasi baru harus di atas `011` dan tidak boleh menimpa `012`/`013`.

## 4. Bukti pengujian

| Uji | Hasil |
| --- | --- |
| A1 Insert gaya #77 tanpa `id` + `reason_code='USER_CANCELLED'` pada skema kanonik, lalu SELECT by correlation id | PASS; read mengembalikan `reason_code` dan `context_safe.probe` |
| A2 Insert gaya #71 dengan `id` + `source_row_id` pada skema kanonik | FAIL `42703 column "source_row_id" … does not exist` — ketidakcocokan terkonfirmasi, bukan bug implementasi |
| S3 insert gaya #77 pada bentuk #71 | FAIL `23502 null value in column "id"` |
| S3 insert gaya #71 pada bentuk #71 | PASS |
| Filter API audit #77 pada tes integrasi PG | PASS (reason code, outcome, correlation id) |
| Append-only dan FK scope #71 | Belum diuji untuk operasi DELETE nyata; keberadaan constraint dibuktikan melalui definisi |

## 5. Keputusan yang masih diperlukan

Dwi harus memutuskan: kanonik `reason_code` dipertahankan (rekomendasi Adam), bentuk #71 direwrite, dan adapter #71 menjadi satu-satunya jembatan aplikasi. Sampai keputusan itu, kontrak ini berstatus `DB001_SCHEMA_OWNER_APPROVAL_PENDING`.
