# Provisi Role Database Runtime dan Migrasi (SRS-44)

Tanggal: 11 Desember 2026
Status: **APPLIED dan terverifikasi pada database UJI lokal `siris_uji` (12 Des 2026)**
Alat: `scripts/provision-db-roles.mjs` (`npm run db:provision-roles`)

## 1. Tujuan

SRS-44 memisahkan **role migrasi (DDL)** dari **role runtime non-superuser**. Lingkungan lokal
saat ini memakai satu role superuser (`adamyudhistira`) untuk keduanya, sehingga dua test integrasi
SRS-44 gagal (lihat `REMEDIASI_FRONTEND_2026-12-11.md` §5). Alat ini menyiapkan:

- `siris_migrator` — role DDL, bukan superuser, boleh `CREATE` pada schema `public`.
- `siris_app` — role runtime, bukan superuser, hanya `SELECT/INSERT/UPDATE/DELETE` dan sequence;
  **tidak** boleh `CREATE` pada `public`.

Alat bersifat **idempoten**, **tanpa reset database**, **tanpa seed ulang**, dan **tidak pernah
mencetak password**.

## 2. Keamanan dan batas

- `--apply` hanya berjalan bila `SIRIS_CONFIRM_DB_ROLE_PROVISION=yes`.
- Password dibaca dari environment, tidak ditulis ke repositori atau log.
- Tidak ada `DROP`, `TRUNCATE`, `DELETE`, atau reset data.
- Bila dijalankan tanpa `--apply`, alat hanya mencetak rencana (DRY-RUN) dan melakukan verifikasi
  baca-saja.
- `REVOKE CREATE ON SCHEMA public FROM PUBLIC` adalah perubahan hak akses yang disengaja; review
  owner environment wajib sebelum APPLY pada database bersama.

## 3. Variabel lingkungan

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_MIGRATION_URL` | Ya | Koneksi role DDL/owner untuk menjalankan `GRANT`/`CREATE ROLE`. |
| `SIRIS_RUNTIME_DB_PASSWORD` | Ya untuk `--apply` | Password `siris_app`; tidak dicetak. |
| `SIRIS_MIGRATOR_DB_PASSWORD` | Ya untuk `--apply` | Password `siris_migrator`; tidak dicetak. |
| `SIRIS_CONFIRM_DB_ROLE_PROVISION=yes` | Ya untuk `--apply` | Konfirmasi eksplisit. |
| `SIRIS_RUNTIME_ROLE` / `SIRIS_MIGRATOR_ROLE` | Tidak | Override nama role (default `siris_app` / `siris_migrator`). |

Setelah provisi, `.env` runtime harus memakai:

```
DATABASE_URL=postgresql://siris_app:<secret>@<host>:5432/<db>
DATABASE_MIGRATION_URL=postgresql://siris_migrator:<secret>@<host>:5432/<db>
```

## 4. Prosedur

1. DRY-RUN (aman, baca-saja):

   ```bash
   npm run db:provision-roles
   ```

2. APPLY (setelah otorisasi owner environment):

   ```bash
   SIRIS_CONFIRM_DB_ROLE_PROVISION=yes \
   SIRIS_RUNTIME_DB_PASSWORD='<secret>' \
   SIRIS_MIGRATOR_DB_PASSWORD='<secret>' \
   npm run db:provision-roles -- --apply
   ```

3. Verifikasi: alat mencetak atribut `pg_roles` dan hasil
   `has_schema_privilege('siris_app','public','CREATE')` yang harus `false`.

4. Jalankan test integrasi SRS-44 dengan `DATABASE_URL` menunjuk `siris_app` dan
   `DATABASE_MIGRATION_URL` menunjuk `siris_migrator`.

## 5. Bukti DRY-RUN (11 Desember 2026)

```
Mode: DRY-RUN | database: siris_uji | runtime: siris_app | migrator: siris_migrator
PLAN: CREATE ROLE ... NOSUPERUSER NOCREATEDB NOCREATEROLE ...
PLAN: GRANT CONNECT ... / GRANT USAGE ... / GRANT CREATE (migrator)
PLAN: REVOKE CREATE ON SCHEMA public FROM PUBLIC
PLAN: GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES ...
VERIFY siris_app: belum dibuat (dry-run; jalankan --apply setelah otorisasi)
```

Catatan: pada uji terkontrol sebelumnya (role sementara + transaksi di-ROLLBACK), dua assertion
SRS-44 terbukti lulus di bawah role non-superuser, dan `migrations.test.ts` lulus 13/13 saat
`DATABASE_URL` memakai role runtime non-superuser sementara. Lihat
`REMEDIASI_FRONTEND_2026-12-11.md` §5.

## 5.1 Bukti APPLY (12 Desember 2026)

Perbaikan bug ditemukan saat APPLY pertama: `format($1, $2)` tanpa cast membuat PostgreSQL gagal
menentukan tipe parameter (`could not determine data type of parameter $2`). Diperbaiki menjadi
`format($1::text, $2::text, ...)`; DRY-RUN tidak mengeksekusi SQL sehingga bug ini baru terlihat
saat APPLY. Setelah perbaikan, APPLY berhasil:

```
APPLIED: CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD <redacted>   (x2)
APPLIED: GRANT CONNECT ... / GRANT USAGE ... / GRANT CREATE (migrator)
APPLIED: REVOKE CREATE ON SCHEMA public FROM PUBLIC
APPLIED: REVOKE CREATE ON SCHEMA public FROM %I
APPLIED: GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES ...
APPLIED: GRANT USAGE, SELECT ON ALL SEQUENCES ...
VERIFY roles:
  {"rolname":"siris_app","rolsuper":false,"rolcreatedb":false,"rolcreaterole":false,"rolcanlogin":true}
  {"rolname":"siris_migrator","rolsuper":false,"rolcreatedb":false,"rolcreaterole":false,"rolcanlogin":true}
VERIFY siris_app CREATE on public: false
SELESAI: role runtime dan migrasi siap.
```

Verifikasi independen terhadap database:

- `has_schema_privilege('siris_app','public','CREATE') = false`, `USAGE = true`,
  `has_database_privilege('siris_app', current_database(), 'CONNECT') = true`.
- `DATABASE_URL` lokal diubah ke `siris_app` (password tidak dicatat); `DATABASE_MIGRATION_URL`
  tetap memakai owner karena objek `public` masih dimiliki `adamyudhistira`.
- `tests/integration/database/migrations.test.ts` → **13/13 lulus**.
- Suite penuh → **487 lulus, 0 gagal, 1 skip** (skip adalah opt-in E2E terpisah).
- `SIRIS_RUN_PG_IMPORT_TESTS=true` → **1/1 lulus** (staging + persisted preview UC-01).

Batas: role `siris_migrator` belum menjadi pemilik objek `public`; migrasi DDL dijalankan dengan
koneksi owner. Transfer ownership ke `siris_migrator` belum dilakukan karena berdampak pada seluruh
objek dan memerlukan review schema owner. Tidak ada reset database atau seed ulang.

## 6. Rollback

Bila provisi harus dibatalkan (hanya dengan otorisasi owner), role dapat dihapus **setelah**
memastikan tidak memiliki objek dan tidak dipakai:

```sql
DROP ROLE IF EXISTS siris_app;
DROP ROLE IF EXISTS siris_migrator;
```

Ini tidak menyentuh data tabel. Jangan melakukan reset database atau seed ulang sebagai rollback.
