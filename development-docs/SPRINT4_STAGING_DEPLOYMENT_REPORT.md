# Laporan Deployment Staging Sprint 4

Tanggal: 11 Desember 2026 (diperbarui Phase 7)
Status: **`STAGING_PREPARED`**
Deployment: **TIDAK DILAKUKAN**
Acceptance: **TIDAK DILAKUKAN**
Review PR #77: **`CHANGES_REQUESTED`**
HEAD PR saat update: `2c10a37`

## 1. Keputusan

Staging tidak dideploy karena prasyarat wajib tidak tersedia: host, domain,
TLS, secret, database staging, dan otorisasi PM. Tidak ada klaim deployment,
source SHA staging, operator, atau timestamp staging.

Localhost dan E2E lokal **bukan** staging.

## 2. Yang Tersedia

| Item | Status |
| --- | --- |
| Template environment | Ada, tanpa kredensial |
| Konfigurasi Nginx | Ada, domain/TLS placeholder |
| Unit systemd | Ada, hardening dasar |
| Runbook deploy/rollback/backup | Ada |
| Preflight script | Ada, read-only, tidak mencetak rahasia |
| Build artifact | Ada secara lokal (`fe1eee4`) |
| Migrasi | `001`–`011` terverifikasi lokal |
| CI | Sukses pada `2c10a37`; tes migrasi berjalan |

## 3. Blocker

| Blocker | Bukti | Dampak |
| --- | --- | --- |
| Host/VM staging | Tidak ada akses | Tidak ada tempat deploy |
| Domain/DNS/TLS | Tidak ada | HTTPS belum ada |
| PostgreSQL staging | Tidak ada | Migrasi/DB staging belum ada |
| Secret manager | Tidak ada | Kredensial tidak boleh dikarang |
| Otorisasi PM | Tidak ada | Deployment tidak sah |
| Review independen | 1 `CHANGES_REQUESTED`, 0 approval | Gate rilis gagal |
| PR #71 | `SCHEMA_RECONCILIATION_PENDING` | Lineage belum disetujui |
| Auth UJI production-like | `NODE_ENV=production` menolak auth UJI | Alur terautentikasi perlu keputusan PM |
| Batas impor | Default 0 | Uji impor staging perlu nilai UJI disetujui |

## 4. Preflight

Perintah:
`bash deploy/staging-templates/preflight.sh`

Hasil lokal dengan environment pengembangan:

```text
OK_COMMAND node
OK_COMMAND npm
OK_COMMAND psql
OK_NODE_VERSION
OK_ENV DATABASE_URL
OK_ENV DATABASE_MIGRATION_URL
OK_ENV ALLOWED_ORIGIN
OK_NODE_ENV production
OK_ALLOWED_ORIGIN_FORMAT
PREFLIGHT_RESULT=PASS
```

Preflight hanya memeriksa perintah/variabel. Preflight PASS **tidak** berarti
staging siap atau diizinkan.

## 5. Rencana Deployment (Belum Dijalankan)

1. Provision host, user `siris`, PostgreSQL, role owner, role `siris_app`.
2. Simpan secret di secret manager; environment file `0600`.
3. Build dari SHA yang lolos review: `npm ci && npm run build`.
4. Jalankan migrasi owner: `node scripts/migrate.mjs`; verifikasi ledger/checksum.
5. Pasang systemd + Nginx + TLS; jalankan API dan web.
6. Verifikasi `/health`, login (jika diizinkan), RBAC, isolasi gudang, impor UJI.
7. Catat bukti dan minta acceptance independen.

## 6. Catatan Deployment yang Akan Diisi

| Field | Nilai |
| --- | --- |
| Source SHA | Belum ada |
| Build identity/digest | Belum ada (lokal: `180e216704117ee6`/`3b02e29ddab80133`) |
| Environment | Belum ada |
| Migration version | Rencana `001`–`011` |
| Deployment timestamp | Belum ada |
| Operator | Belum ada (tidak diotorisasi) |
| Rollback reference | Rencana symlink rilis + backup |
| Host/domain | Belum ada |
| TLS | Belum ada |
| Secret | Belum ada |

## 7. Rollback dan Backup

- Rollback aplikasi: symlink rilis sebelumnya + restart API.
- Migrasi forward-only; `011` aditif.
- Backup sebelum migrasi/perubahan besar; restore diuji ke database baru.
- Jangan reset database staging aktif tanpa persetujuan.
- Jangan memakai kredensial atau data production.

## 8. Catatan Phase 7

Phase 7 tidak mengubah keputusan staging. CI sudah menjalankan tes migrasi pada
PostgreSQL 16.6, tetapi gate review masih `CHANGES_REQUESTED` dan blocker
migrasi #77/#71 belum ditutup. Deployment tetap tidak sah sampai review,
keputusan skema, dan otorisasi staging terpenuhi.

## 9. Keputusan Akhir

Deployment staging **tidak dijalankan**. Status yang sah adalah
`STAGING_PREPARED`; bukan `STAGING_DEPLOYED_PENDING_ACCEPTANCE` dan bukan
`SPRINT4_STAGING_ACCEPTED`.
