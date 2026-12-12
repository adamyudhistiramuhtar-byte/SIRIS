# DB-001 — Inventaris Lingkungan Database

Tanggal: 11 Desember 2026
Status: **DB001_AUDIT_COMPLETE**
Sifat: read-only. Tidak ada reset, drop, truncate, reseed, edit ledger, atau apply migration.

## 1. Lingkungan yang diperiksa

| Lingkungan | Akses | Identitas | Status |
| --- | --- | --- | --- |
| Adam `siris_uji` | Tersedia | PostgreSQL 18.6 (Postgres.app), database `siris_uji`, role runtime `siris_app`, owner database `adamyudhistira` | **VERIFIED** |
| Adam database default `adamyudhistira` | Tersedia | PostgreSQL 18.6 | Bukan lingkungan SIRIS; tabel Prisma (`Agent`, `Workflow`, dll.), tanpa ledger SIRIS |
| Adam database `postgres` | Tersedia | PostgreSQL 18.6 | Tidak memiliki skema aplikasi |
| Klaster `/private/tmp/siris-pg-uji-2b044f4-data` | Port 55432 aktif | Autentikasi diperlukan | **NOT VERIFIED** |
| Amel `siris-pg-uji` | Tidak ada kredensial/endpoint terverifikasi | — | **NOT VERIFIED** |
| Luthfi lokal | Tidak ada kredensial/endpoint | — | **NOT VERIFIED** |
| Vassell lokal | Tidak ada kredensial/endpoint | — | **NOT VERIFIED** |
| Shared database | Tidak disediakan | — | **NOT VERIFIED** |

Status lingkungan lain tidak boleh disimpulkan dari `siris_uji`.

## 2. `siris_uji` — bukti ledger

| Pemeriksaan | Hasil |
| --- | --- |
| Versi server | `18.6 (Postgres.app)` |
| Database / role saat query | `siris_uji` / `siris_app` |
| Tabel ledger | `public.siris_schema_migrations(filename, applied_at, content_hash)` |
| Baris ledger | 11 |
| File migrasi root | 11 |
| Mismatch hash | 0 |
| File terakhir | `011_audit_reason_codes.sql` |
| Waktu terakhir | `2026-12-11T06:34:53.610Z` |
| `001`–`010` | Diterapkan `2026-12-10` |
| `011` | Diterapkan `2026-12-11` |

Daftar hash ada di `DB-001_CANONICAL_MIGRATION_MAP.md`. Tidak ada baris ledger yang ditambah, dihapus, atau diedit.

## 3. `siris_uji` — bentuk skema relevan

### Audit

- `audit_events.id UUID PRIMARY KEY DEFAULT uuid_generate_v4()`.
- Memiliki `actor_id`, `warehouse_id`, `mode`, `batch_id`, `run_id`, `evidence_id`, `context_safe`, `reason_code`.
- Tidak memiliki FK batch; constraint lama sudah dihapus oleh `009`.
- Trigger append-only menolak UPDATE/DELETE.
- `reason_code` memiliki allowlist 15 nilai dari `011`.
- Tidak memiliki `source_row_id` pada skema hidup saat ini.

### Idempotency

- `idempotency_records` memiliki `idempotency_key`, `actor_id`, `action_type`, `status`, `response_payload`, `created_at`, `expires_at`.
- Satu UNIQUE aktif: `(actor_id, action_type, idempotency_key)`.
- Tidak ada UNIQUE global.
- `actor_id` masih nullable pada level skema.

## 4. Hitungan data setelah remediasi

| Tabel | Jumlah | Catatan |
| --- | --- | --- |
| `audit_events` | 77 | 54 pada audit Stage 1; 23 baris append-only baru berasal dari tes UJI Phase 8 |
| `idempotency_records` | 5 | 0 actor NULL; 2 expired |
| `import_batches` | 5 | Seluruhnya data UJI; batch sementara tes dihapus, auditnya tetap ada |
| `siris_schema_migrations` | 11 | Tidak berubah |

Tes PostgreSQL Phase 8 membuat batch UJI sementara lalu menghapusnya. Karena `audit_events` bersifat append-only, baris audit hasil tes tidak dihapus dan tidak boleh disajikan sebagai data operasional mitra.

## 5. Metode verifikasi

- Katalog PostgreSQL dan query agregat read-only.
- Perhitungan SHA-256 file migrasi dengan Node.js, dibandingkan dengan `content_hash`.
- `SHOW server_version`, `current_database()`, `current_user`.
- Pengujian lalu lintas aplikasi hanya pada `siris_uji` melalui tes UJI yang sudah ada.
- Tidak ada koneksi/operasi pada Amel, Luthfi, Vassell, shared database, atau klaster port 55432.

## 6. Keterbatasan

- PostgreSQL 18.6 lokal bukan PostgreSQL 16.6 pada CI.
- Tidak ada backup verification atau restore drill pada lingkungan mana pun.
- Status izin role runtime di luar `siris_uji` tidak diverifikasi.
- Tidak ada bukti bahwa lingkungan tim lain memakai baseline migrasi yang sama.
