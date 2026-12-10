# Database Verification Report — Sprint 4

Tanggal: 12 Desember 2026
Environment: PostgreSQL **18.6** (Postgres.app, aarch64-apple-darwin), host `localhost:5432`,
database **`siris_uji`** (UJI, 12 MB). Bukan database produksi.
Metode: baca-saja + provisioning role non-destruktif; **tidak ada reset, drop data, atau seed ulang.**

## 1. Migration ledger

Tabel `public.siris_schema_migrations` (`filename`, `applied_at`, `content_hash`):

| # | Filename | Applied at | content_hash (12 char) |
| --- | --- | --- | --- |
| 001 | `001_initial_schema.sql` | 2026-12-10T06:40:30Z | `848195fff1a1` |
| 002 | `002_reference_masters.sql` | 2026-12-10T06:40:30Z | `da88ec593f51` |
| 003 | `003_import_batches_kind.sql` | 2026-12-10T06:40:30Z | `52c6a10b3bec` |
| 004 | `004_z_auth_sessions.sql` | 2026-12-10T06:40:30Z | `28aa504700e3` |
| 005 | `005_uji_import_preview_persistence.sql` | 2026-12-10T06:40:30Z | `9537e14b0416` |
| 006 | `006_uji_source_metadata.sql` | 2026-12-10T06:40:30Z | `f3087f16737d` |
| 007 | `007_uji_validation_version_width.sql` | 2026-12-10T06:40:30Z | `82d78fa47b89` |
| 008 | `008_uji_audit_events.sql` | 2026-12-10T06:40:30Z | `c0dbb5d482ca` |
| 009 | `009_audit_batch_reference.sql` | 2026-12-10T06:40:30Z | `b27490a6eef1` |
| 010 | `010_uji_idempotency_stage.sql` | 2026-12-10T06:40:30Z | `6da6a59a92f2` |

- Urutan `001`–`010` lengkap, tanpa celah, tanpa duplikat.
- `database/migrations/proposed/` (termasuk `011`/`012`) **tidak** diterapkan; runner hanya membaca
  folder `migrations`.
- `scripts/migrate.mjs` menyimpan SHA-256 dan fail-closed pada content drift; ledger di atas adalah
  bukti checksum per file.

## 2. Struktur dan integritas

| Metrik | Nilai |
| --- | --- |
| Tabel `public` | 13 |
| Primary key | 13 |
| Foreign key | 14 |
| Unique constraint | 7 |
| Check constraint | 20 |
| Not-null constraint | 78 |
| Index | 27 |

Tabel: `audit_events`, `auth_sessions`, `cutoff_contexts`, `idempotency_records`,
`import_batches`, `materials`, `siris_schema_migrations`, `staging_rows`, `suppliers`,
`user_warehouses`, `users`, `validation_issues`, `warehouses`.

## 3. Least-privilege role (SRS-44) — APPLIED dan terverifikasi

Provisioning dijalankan dengan `scripts/provision-db-roles.mjs --apply` (password tidak dicatat).

| Role | rolsuper | rolcreatedb | rolcreaterole | rolcanlogin |
| --- | --- | --- | --- | --- |
| `siris_app` | false | false | false | true |
| `siris_migrator` | false | false | false | true |

Hak runtime `siris_app`:

| Privilege | Nilai |
| --- | --- |
| `CREATE` on schema `public` | **false** |
| `USAGE` on schema `public` | true |
| `CONNECT` on database | true |
| DML semua tabel + sequence | granted |
| `CREATE ON SCHEMA public FROM PUBLIC` | **revoked** |

`DATABASE_URL` lokal kini memakai `siris_app`; `DATABASE_MIGRATION_URL` tetap memakai owner.
Verifikasi: `migrations.test.ts` SRS-44 **13/13 lulus**; suite penuh **487 lulus, 0 gagal**.

## 4. Kepemilikan objek (batas yang jujur)

Seluruh 13 tabel dimiliki `adamyudhistira`. `siris_migrator` **belum** menjadi pemilik objek,
sehingga DDL roda dengan koneksi owner. Transfer ownership ke `siris_migrator` belum dilakukan
karena menyentuh semua objek dan memerlukan review schema owner. Ini tidak menghalangi uji runtime
least-privilege, tetapi berarti pemisahan role DDL belum penuh.

## 5. Migrasi vs PR #71 (BLOCKED)

Tabrakan nomor/nama migrasi `004`–`008` dan ketergantungan `proposed/012` terhadap UNIQUE global
yang dihapus `010` masih terbuka. **Tidak ada migrasi `011`/`012` yang diterapkan.** Keputusan
penomoran/ownership migrasi adalah keputusan PM (lihat `DEFECT_AND_BLOCKER_REGISTER.md` DB-001).

## 6. Data ACTUAL vs UJI

| Tabel | Baris | Sifat |
| --- | --- | --- |
| `users` | 4 | akun UJI |
| `warehouses` | 2 | gudang UJI |
| `import_batches` | 2 | batch UJI |
| `audit_events` | 18 | jejak UJI |

Mode ACTUAL dan writer domain tetap nonaktif. Tidak ada data operasional mitra.

## 7. Backup, restore, dan rollback

- Tidak ada bukti backup otomatis yang tersedia pada sesi ini; **jangan** mengklaim backup PASS.
- Prosedur: backup `pg_dump` sebelum deploy staging; restore diuji pada database terpisah; rollback
  aplikasi = redeploy SHA sebelumnya; rollback skema = roll-forward migrasi yang direview (tanpa
  reset). Detail di `STAGING_DEPLOYMENT_REPORT.md`.
- Tidak ada operasi destruktif yang dijalankan.

## 8. Kesimpulan

Status database: **VERIFIED untuk UJI lokal dan least-privilege runtime**; **BLOCKED untuk
rekonsiliasi migrasi lintas branch dan ownership migrator**. Bukti test: 13/13 SRS-44, 1/1 opt-in
PostgreSQL.
