# Staging Deployment Report — Sprint 4

Tanggal: 12 Desember 2026
Status: **NOT DEPLOYED / PENDING** — tidak ada klaim staging PASS.

## 1. Alasan belum deploy

| Gate | Status | Keterangan |
| --- | --- | --- |
| Approval PR #77 | **BELUM** | 0 review terkirim; 3 reviewer diminta |
| Otorisasi staging PM | **BELUM** | Tidak ada otorisasi staging eksplisit |
| Target hosting + kredensial | **BELUM** | Tidak ada host, secret, atau akun staging di repositori/mesin ini |
| CI pada head final | Lulus (sebelum Phase 3) | success pada `2426da8`; CI tip Phase 3 berjalan setelah push |
| Migrasi diverifikasi | Sebagian | Ledger UJI 10 baris; rekonsiliasi PR #71 masih BLOCKED |
| Critical security issue | Tidak ada P0 | Runtime non-superuser terbukti; audit independen belum |
| Browser E2E | Lulus lokal | 11/11 PASS pada dev lokal, **bukan staging** |

Deploy tanpa gate di atas melanggar release control. Environment disiapkan sebagai runbook dan
artefak, bukan dieksekusi.

## 2. Kandidat rilis

| Field | Nilai |
| --- | --- |
| Branch | `feature/adam-sprint4-vertical-integration` |
| Kode/integration baseline | `2426da8` |
| Tooling E2E | `6bffeb4` |
| Dokumentasi Phase 3 | commit tip |
| Build | `npm run build` (contracts → api → web), lulus |
| Artefak web | `apps/web/dist`, 3 file, digest `1f10eb2d239eb8fcdff8cfc139f2857be1c192040e38f834c445d64d93352e34` |
| Artefak API | `apps/api/dist`, 284 file, digest `d1af914aa5bc40ef1438db2fed67e33216084df573d48d2b8a53bb4bfc45bb19` |
| Ukuran web | JS 215,50 kB (gzip 68,94); CSS 38,89 kB (gzip 7,84) |
| Runtime | Node 22 (CI) / Node 24.21 (lokal) |
| Database | PostgreSQL 18.6 (lokal UJI) |

## 3. Kebutuhan environment staging (template, tanpa secret)

```
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://siris_app:<secret>@<staging-host>:5432/<staging-db>
DATABASE_MIGRATION_URL=postgresql://<migration-owner>:<secret>@<staging-host>:5432/<staging-db>
SIRIS_UJI_AUTH_ENABLED=true
SIRIS_SESSION_COOKIE_SECURE=true
SIRIS_SESSION_TTL_HOURS=<nilai>
SIRIS_UJI_IMPORT_MAX_BYTES=<nilai>
SIRIS_UJI_PREVIEW_TTL_SECONDS=<nilai>
SIRIS_UJI_SEED_ENABLED=<true hanya untuk staging UJI>
ALLOWED_ORIGIN=https://<staging-web-host>
APP_TIMEZONE=Asia/Jakarta
VITE_API_BASE_URL=https://<staging-api-host>/api/v1
LOG_LEVEL=info
```

Secret tidak boleh ditulis ke repositori, log, atau dokumen. Akun UJI staging harus terisolasi.

## 4. Runbook deployment

1. **Pra-deploy:** PR merged/approved, CI hijau pada SHA yang sama, backup `pg_dump` staging.
2. **Database:** `npm run db:migrate` dengan role migrasi; verifikasi ledger dan checksum.
3. **Role runtime:** `npm run db:provision-roles -- --apply` (password via secret manager);
   verifikasi `siris_app` non-superuser dan tanpa `CREATE` pada `public`.
4. **Seed UJI:** hanya bila `SIRIS_UJI_SEED_ENABLED=true`; jangan seed ulang akun yang ada.
5. **Build & rilis:** `npm ci && npm run build`; publikasikan `apps/web/dist` dan API.
6. **Health:** `GET /health` → 200; cek koneksi DB dan migrasi.
7. **Smoke:** login 4 peran, staging→validasi→preview→cancel, metrik, audit, isolasi gudang.
8. **Observasi:** log terstruktur, correlation ID, error rate, latensi; simpan deployment SHA.
9. **Rollback:** redeploy SHA sebelumnya; rollback skema = roll-forward migrasi yang direview;
   restore backup bila perlu. **Jangan** reset database.

## 5. Bukti yang harus diisi saat deploy

- Deployment SHA + timestamp.
- Output migrasi + ledger.
- Health check + smoke test (termasuk `npm run test:e2e` terhadap staging).
- Log/monitoring awal.
- Backup path + restore drill.

Sampai bukti ini ada, status tetap **PENDING**.
