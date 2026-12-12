# Fondasi Database SIRIS

Dokumentasi ini menjelaskan konfigurasi, strategi migrasi, dan seed untuk database PostgreSQL SIRIS (Capstone Project Kelompok 42).

## 1. Konfigurasi Lingkungan

Konfigurasi koneksi database dikelola melalui variabel lingkungan pada berkas `.env` lokal (tidak di-commit):

```env
DATABASE_URL=            # role runtime: hanya SELECT/INSERT/UPDATE/DELETE, bukan superuser
DATABASE_MIGRATION_URL=  # role migrasi: pemilik schema, menjalankan DDL, bukan superuser
```

Pemisahan role (SRS-44, mengikuti SRS40-ADR-03 yang masih PROPOSED):

| Role | Atribut | Kegunaan |
| --- | --- | --- |
| `siris_migrator` | LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE; pemilik database dan schema `public` | Menjalankan migrasi dan seed |
| `siris_app` | LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE; tanpa hak CREATE di `public` | Runtime aplikasi |

Hak `siris_app` atas tabel baru diberikan melalui `ALTER DEFAULT PRIVILEGES FOR ROLE siris_migrator`, sehingga tabel yang dibuat migrasi otomatis dapat dibaca/ditulis runtime tanpa memberi hak DDL. Versi PostgreSQL proyek belum diputuskan (OD-07); lingkungan UJI lokal memakai 16.6 sebagai usulan.

## 2. Struktur Direktori

```text
database/
├── migrations/          # Skrip migrasi DDL berurutan (001_initial_schema.sql, dst.)
├── seeds/               # Data referensi UJI; akun dibuat dari env lokal, bukan hash fixture
├── fixtures/            # Dataset JSON sintetis UJI untuk pengujian otomatis
└── README.md            # Panduan konfigurasi dan inisialisasi database
```

## 3. Strategi Migrasi

Migrasi PostgreSQL menggunakan file SQL standar yang dieksekusi secara berurutan:

1. **Idempotensi**: Setiap pernyataan DDL menggunakan klausa `IF NOT EXISTS` atau pengecekan constraint. `IF NOT EXISTS` tidak mengoreksi tabel yang sudah ada dengan struktur berbeda; perubahan struktur memerlukan migrasi baru yang direview.
2. **Migrasi yang sudah dipublikasikan tidak diubah.** Karena tidak ada bukti bahwa migrasi di `develop` belum pernah dijalankan di lingkungan mana pun, perubahan schema selalu dibuat sebagai migrasi baru yang dapat meng-upgrade schema lama, bukan dengan menyunting file lama.
3. **Keterlacakan**: Penamaan file menggunakan format penomoran 3 digit dan dijalankan berurutan:
   - `001_initial_schema.sql` — identitas, gudang, cutoff (ditahan, lihat F-03), staging dan idempotency awal. Isi sama dengan versi `develop`.
   - `002_reference_masters.sql` — `materials` dan `suppliers` terpisah menurut mode ACTUAL/UJI.
   - `003_import_batches_kind.sql` — upgrade `import_batches.import_type` ke `kind` (keputusan F-01). Atomik dan fail-closed: kondisi lama di-upgrade, kondisi sudah ter-upgrade tidak diubah, kondisi lain dihentikan tanpa perubahan. Kondisi lama/ter-upgrade hanya diterima bila kolomnya `VARCHAR(32) NOT NULL` dengan tepat satu CHECK satu-kolom yang tervalidasi dan definisinya sama dengan acuan; CHECK gabungan atau tambahan menghentikan migrasi. Tidak men-drop tabel.
   - `004_z_auth_sessions.sql` — tabel sesi server-side dengan token hash dan indeks sesi aktif.
   - `005_uji_import_preview_persistence.sql` — metadata hash/fingerprint dan hasil preview persisten.
   - `006_uji_source_metadata.sql` — memisahkan metadata fixture dari target gudang sesi.
   - `007_uji_validation_version_width.sql` — menyimpan identitas versi validator lengkap.
   - `008_uji_audit_events.sql` — event UJI append-only untuk staging, validasi, dan pembatalan impor.
   - `009_audit_batch_reference.sql` — mempertahankan referensi UUID batch tanpa foreign key yang dapat memutasi audit saat data batch UJI dibersihkan.
4. **Inventarisasi sebelum upgrade.** Runner menyimpan nama file yang telah diterapkan di `siris_schema_migrations`. Pada database yang sudah berisi sebelum runner digunakan, periksa ledger dan schema terlebih dahulu dengan role migrasi:
   ```sql
   -- Kolom jenis impor yang ada (import_type = schema lama, kind = schema baru)
   SELECT attname FROM pg_attribute
   WHERE attrelid = 'import_batches'::regclass AND attname IN ('import_type', 'kind') AND NOT attisdropped;
   -- Jumlah batch per jenis (ganti kind dengan import_type pada schema lama)
   SELECT kind, count(*) FROM import_batches GROUP BY kind;
   -- CHECK constraint yang terpasang
   SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
   WHERE conrelid = 'import_batches'::regclass AND contype = 'c';
   ```
   Lakukan backup sebelum upgrade pada database selain UJI lokal. Migrasi 003 juga mencetak inventaris sebelum dan sesudah upgrade sebagai NOTICE.
5. **Migration runner lokal** tersedia melalui `npm run db:migrate`; ia memerlukan `DATABASE_MIGRATION_URL`, menjalankan file SQL berurutan, dan mencatatnya secara transaksional di `siris_schema_migrations`. Review hasil migrasi pertama sebelum dipakai pada database lama. Untuk eksekusi manual alternatif:
   ```bash
   for f in database/migrations/*.sql; do
     psql "$DATABASE_MIGRATION_URL" -v ON_ERROR_STOP=1 -f "$f"
   done
   ```
   Tanpa `psql` lokal, jalankan di dalam container UJI (lihat bagian 6):
   ```bash
   for f in database/migrations/*.sql; do
     docker exec -i siris-pg-uji psql -X -v ON_ERROR_STOP=1 -U siris_migrator -d siris_uji < "$f"
   done
   ```
6. **Pengujian migrasi**: `npm run test:integration` menjalankan `tests/integration/database/migrations.test.ts`. Setiap skenario berjalan pada schema sementara di dalam transaksi yang di-ROLLBACK: instalasi bersih dan reapply, upgrade dari 001 lama berisi data (pemetaan nilai, FK, reapply), serta penolakan kondisi parsial/tidak dikenal (termasuk CHECK `kind` yang salah dan CHECK gabungan pada schema lama) tanpa perubahan data. Satu skenario penolakan dijalankan tanpa transaksi luar (autocommit) pada schema `srs44_commit_*` yang dihapus di akhir test. Tanpa `DATABASE_MIGRATION_URL` test ini berstatus *skipped*, bukan PASS.

## 4. Strategi Seed (Data Uji)

- Seluruh data seed berlabel **UJI** (Simulasi).
- **DILARANG KERAS** memasukkan data transaksi operasional riil atau data mitra (PT Harina Chemicals Industry) ke dalam direktori seed atau repositori publik.
- `001_initial_seed.sql` hanya menyiapkan gudang sintetis. `002_reference_masters_uji.sql` menyiapkan referensi UJI dan perlu direview/dijalankan terpisah dengan role migrasi.
- Akun login UJI tidak memiliki password atau hash bawaan di Git. Buat akun dari environment lokal dengan `SIRIS_UJI_AUTH_ENABLED=true`, `SIRIS_UJI_SEED_ENABLED=true`, username `uji_` dan password minimal 12 karakter, lalu jalankan `npm run db:seed:uji-users`. Role ditetapkan skrip server-side.
- `002_reference_masters_uji.sql` hanya berisi material/supplier `mode = 'UJI'` dengan kode yang selaras dengan fixture kontrak SRS-37.

## 5. Status Ketersediaan Database Runtime

- Bila instance PostgreSQL belum aktif di lingkungan lokal atau CI, pengujian integrasi database ditandai sebagai **BLOCKED** atau **NOT RUN**, bukan PASS.
- Backend API SIRIS dirancang dengan *lazy connection pooling* sehingga server Express tetap dapat melakukan bootstrap dan melayani endpoint kesehatan (`/health`) meskipun database belum terhubung.

## 6. Lingkungan PostgreSQL UJI Lokal (Docker)

Disiapkan untuk SRS-44; kredensial hanya berada di berkas lokal yang diabaikan Git (`.env`, `.env.pg-uji`).

| Komponen | Nilai |
| --- | --- |
| Image | `postgres:16.6` |
| Container | `siris-pg-uji`, port `127.0.0.1:55432` |
| Volume | `siris-pg-uji-data` |
| Database | `siris_uji` (pemilik `siris_migrator`) |

Ringkasan penyiapan: buat `.env.pg-uji` berisi `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `SIRIS_MIGRATOR_PASSWORD`, `SIRIS_APP_PASSWORD` dengan nilai acak; jalankan container dengan `--env-file .env.pg-uji`; buat kedua role dan database melalui `psql` di dalam container memakai `\getenv` agar password tidak muncul di argumen perintah; isi `DATABASE_URL` dan `DATABASE_MIGRATION_URL` di `.env`. Koneksi lokal di dalam container memakai autentikasi `trust` bawaan image; koneksi dari host memakai password. Konfigurasi ini hanya untuk UJI lokal, bukan produksi.

Menghapus lingkungan UJI (menghapus seluruh data UJI):

```bash
docker rm -f siris-pg-uji && docker volume rm siris-pg-uji-data
```
