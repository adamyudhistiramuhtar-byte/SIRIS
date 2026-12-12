# Database Runtime Security Report — Phase 3

Tanggal: 12 Desember 2026
Baseline kode: `2426da8`

## 1. Kesimpulan

Aplikasi berjalan dengan role runtime **non-superuser** (`siris_app`) dan **tidak memiliki** hak
`CREATE` pada skema `public`. Least-privilege runtime **terbukti**, bukan hanya diklaim. Migrasi
masih dijalankan role owner karena `siris_migrator` belum menjadi pemilik objek — ini tercatat
sebagai gap P2, bukan blocker runtime.

## 2. Verifikasi aktual

| Pemeriksaan | Hasil |
| --- | --- |
| `current_user` pada `DATABASE_URL` | `siris_app` |
| `rolsuper` | `false` |
| Baca `import_batches` | berhasil (4 baris) |
| `CREATE TABLE _siris_privilege_probe` | **ditolak** `42501 permission denied for schema public` |
| Aplikasi start + E2E | berhasil tanpa kredensial superuser |

Tidak ada password/secret yang dicetak ke log atau laporan.

## 3. Role & privilege

| Role | Atribut | Hak |
| --- | --- | --- |
| `adamyudhistira` (owner) | superuser lokal | owner objek; menjalankan migrasi |
| `siris_app` | non-superuser | `CONNECT`, `USAGE` schema, `SELECT/INSERT/UPDATE/DELETE` tabel aplikasi |
| `siris_migrator` | non-superuser | belum pemilik objek; `CREATE` belum ada |

Provisioning dijalankan lewat `scripts/provision-db-roles.mjs --apply` (idempoten). Bukti terbaru:
`DB_ROLE_PROVISIONING_SRS-44.md`.

## 4. Gap dan risiko

| ID | Gap | Dampak | Mitigasi | Status |
| --- | --- | --- | --- | --- |
| DB-002 | `siris_migrator` belum owner objek | Migrasi DDL belum bisa dijalankan role ini | Transfer ownership bertahap + review | Terbuka (P2) |
| DB-003 | `DATABASE_MIGRATION_URL` masih owner di lokal | DDL memakai superuser lokal | Terima untuk dev; staging pakai role migrator terpisah | Tercatat |
| DB-004 | Staging credential belum ada | Tidak bisa uji runtime staging | Sediakan secret manager | Terbuka (P1) |

## 5. Rekomendasi

1. Di staging, pisahkan `DATABASE_URL` (runtime) dan `DATABASE_MIGRATION_URL` (DDL).
2. Transfer ownership objek ke `siris_migrator` setelah review, lalu cabut ketergantungan owner.
3. Verifikasi `has_schema_privilege(current_user,'public','CREATE')=false` sebagai gate deployment.
4. Rotasi kredensial sebelum staging.

## 6. Bukti perintah (ringkas)

```text
RUNTIME_USER {"u":"siris_app","super":false}
CREATE_DENIED 42501 permission denied for schema public
```
