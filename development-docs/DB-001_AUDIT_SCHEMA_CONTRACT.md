# DB-001 — Kontrak Skema Audit (Kandidat)

Tanggal: 11 Desember 2026
Status: **DB001_AUDIT_COMPLETE / DB001_PM_APPROVAL_PENDING**
Sifat: keputusan di atas kertas; belum ada SQL yang ditulis atau dijalankan.

## 1. Sumber yang dibandingkan

- `database/migrations/008_uji_audit_events.sql`
- `database/migrations/009_audit_batch_reference.sql`
- `database/migrations/011_audit_reason_codes.sql`
- `apps/api/src/audit/audit.repository.ts`
- `apps/api/src/modules/audit/audit.repository.ts`
- `apps/api/src/modules/audit/audit.service.ts`
- `database/migrations/004_audit_lineage.sql` (PR #71)
- Review database `6295986646`

## 2. Kontrak kanonik yang diusulkan

| Concern | Keputusan |
| --- | --- |
| Primary key | `id UUID PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL` |
| Actor | `actor_id UUID NOT NULL` pada event baru; histori NULL tetap boleh dibaca |
| Warehouse | `warehouse_id UUID NOT NULL` |
| Mode | `mode` mengikuti konfigurasi skema saat ini |
| Batch | `batch_id UUID NULL`, tanpa FK yang menghalangi retensi |
| Source row | `source_row_id UUID NULL`, tanpa FK; lineage dipertahankan |
| Run/evidence | `run_id`, `evidence_id` dipertahankan |
| Reason | `reason_code TEXT NULL`, allowlist 15 nilai |
| Context | `context_safe JSONB NOT NULL DEFAULT '{}'`; hanya data aman |
| Action | `import.stage`, `import.validate`, `import.commit`, `import.cancel`; legacy `IMPORT_*` tetap dibaca/ditulis sesuai repository |
| Outcome | `SUCCESS`, `FAILURE`, `CANCELLED`, `DENIED` |
| Append-only | Tolak UPDATE/DELETE; pertimbangkan guard TRUNCATE |
| Existing rows | Tidak dihapus; kolom baru nullable dan backfill hanya bila pemetaan pasti |
| Fingerprint | Dihitung dari bentuk final, bukan diasumsikan sama dengan #71 |

## 3. Reason code

Legacy yang dipertahankan:

- `TRANSACTION_FAILED`
- `ACCESS_DENIED`
- `USER_CANCELLED`
- `DATABASE_UNAVAILABLE`
- `INVALID_METADATA`
- `INVALID_FILE`
- `LIMIT_EXCEEDED`
- `SOURCE_REQUIRED`
- `CUTOFF_UNVERIFIED`

Enam kode SRS-52 yang harus persis:

- `IDEMPOTENCY_CONFLICT`
- `PREVIEW_CHANGED`
- `PREVIEW_EXPIRED`
- `STATE_CONFLICT`
- `WARNING_ACKNOWLEDGEMENT_OPEN`
- `MODE_NOT_ENABLED`

`reason_code` adalah sumber kebenaran alasan. `context_safe.reason` tidak boleh menjadi pengganti.

## 4. Kompatibilitas repository

### Repository #77

- Menulis tanpa `id`; default harus tersedia.
- Menulis action kanonik `import.*`.
- Menulis `reason_code`.
- Tidak boleh kehilangan `run_id`/`evidence_id`.

### Repository #71 setelah disesuaikan

- Berhenti mengandalkan `reason` di `context_safe`.
- Mengisi `reason_code` untuk enam kode yang relevan.
- Menulis `source_row_id` hanya jika kolom tersedia.
- Tidak mengasumsikan FK batch/source yang sudah dihapus.
- Menyesuaikan fingerprint agar mencerminkan skema final.

## 5. Foreign key

Usulan: `batch_id` dan `source_row_id` **tanpa FK** agar audit tidak terhapus saat batch/source dibersihkan. Ini menjaga sifat audit sebagai catatan historis. Keputusan ini memerlukan konfirmasi PM/schema owner karena PR #71 mengusulkan relasi eksplisit.

## 6. Histori dan migrasi

- Baris audit lama dengan `reason_code NULL` tetap valid.
- Baris lama tanpa `source_row_id` tetap valid.
- `CREATE TABLE IF NOT EXISTS` tidak boleh dipakai untuk menerima bentuk tabel yang berbeda.
- `012` harus memeriksa bentuk aktual dan gagal tegas bila tidak kompatibel.
- Jangan menambah, menghapus, atau mengubah baris audit untuk “merapikan” data.

## 7. Bukti saat ini

- `siris_uji` memiliki 77 baris audit; kenaikan dari 54 berasal dari tes UJI Phase 8 yang append-only.
- Skema hidup memiliki `id` default, `run_id`, `evidence_id`, `context_safe`, `reason_code`, trigger append-only, dan reason allowlist 15 nilai.
- `008` tidak memiliki `source_row_id`; penambahannya adalah kandidat `012`.
- Tidak ada perubahan skema yang dilakukan dalam audit ini.
