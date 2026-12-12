# Laporan Persiapan Staging Sprint 4

Tanggal: 11 Desember 2026
Commit template: `0dc548f`
Commit perbaikan: `fe1eee4`
Status: **`STAGING_PREPARED`** (artefak siap; **belum dideploy atau diterima**)

## 1. Definisi Status

`STAGING_PREPARED` berarti template, runbook, dan prasyarat telah
diidentifikasi. Status ini **bukan** `STAGING_DEPLOYED_PENDING_ACCEPTANCE` dan
**bukan** `SPRINT4_STAGING_ACCEPTED`. Localhost tidak dihitung sebagai staging.

## 2. Artefak

| Artefak | Lokasi | Isi |
| --- | --- | --- |
| Runbook | `deploy/staging-templates/README.md` | Topologi, prasyarat, deploy, rollback, acceptance |
| Environment | `deploy/staging-templates/env.staging.example` | Placeholder tanpa kredensial |
| Nginx | `deploy/staging-templates/nginx-siris.conf.example` | TLS, SPA, reverse proxy, header keamanan |
| Systemd | `deploy/staging-templates/systemd/siris-api.service` | Service non-root, hardening, graceful shutdown |

Tidak ada password, token, private key, dump, atau data operasional di artefak.
Pemindai repositori sempat menandai contoh URL berisi password pada `0dc548f`;
placeholder diganti pada `fe1eee4` dan `repository-checks` kembali sukses.

## 3. Prasyarat yang Belum Ada

1. Host/VM staging dan akses SSH terbatas.
2. Domain staging, DNS, dan sertifikat TLS tepercaya.
3. PostgreSQL staging terpisah dengan role owner dan role runtime `siris_app`.
4. Secret manager/environment file server.
5. Otorisasi PM untuk data UJI, batas impor staging, dan TTL preview staging.
6. Backup, retensi, monitoring, serta jadwal acceptance.

Tanpa butir 1–5, deployment staging tidak boleh dimulai.

## 4. Batasan Penting

### 4.1 Autentikasi UJI pada production-like

`NODE_ENV=production` menolak `SIRIS_UJI_AUTH_ENABLED=true`. Artinya staging
production-like tidak dapat mengaktifkan autentikasi akun UJI. Jika acceptance
memerlukan alur terautentikasi, PM harus memberi keputusan/exception tertulis
atau menyediakan mekanisme identitas yang disetujui. Ini tidak boleh diakali
dengan mengubah kode env tanpa keputusan.

### 4.2 Batas impor

`SIRIS_UJI_IMPORT_MAX_BYTES=0` dan `SIRIS_UJI_PREVIEW_TTL_SECONDS=0`
menonaktifkan operasi terkait. Nilai non-zero untuk staging memerlukan
otorisasi PM dan hanya boleh memakai data UJI.

### 4.3 Data

Staging hanya boleh memuat data **UJI** yang berlabel. Data **ACTUAL** tidak
boleh dimuat tanpa keputusan dan otorisasi terpisah.

## 5. Prosedur Deploy (Ringkas)

1. Siapkan database kosong, role owner, dan role runtime.
2. Build dari commit yang lolos CI: `npm ci && npm run build`.
3. Salin artifact dan `database/migrations` ke host.
4. Jalankan migrasi dengan role owner lewat job terpisah; verifikasi ledger dan
   checksum.
5. Pasang environment file `0600` dari secret manager.
6. Jalankan `siris-api.service`, lalu verifikasi `/health`.
7. Pasang Nginx + TLS, reload, dan jalankan smoke test.
8. Catat bukti; jangan menandai accepted sebelum penguji independen selesai.

## 6. Rollback dan Backup

- Aplikasi: arahkan symlink rilis ke SHA sebelumnya dan restart service.
- Database: migrasi `011` aditif; jangan menghapus kolom secara destruktif.
- Insiden data: pulihkan backup ke database baru, validasi, lalu alihkan
  koneksi. Jangan reset database aktif.
- Simpan hash artifact dan SHA rilis pada catatan staging.

## 7. Matriks Acceptance

| Kriteria | Status |
| --- | --- |
| Host/domain/TLS tersedia | `PENDING` |
| Secret tersedia dan diuji | `PENDING` |
| Migrasi staging + ledger/checksum | `PENDING` |
| Runtime non-superuser | `PENDING` (terbukti di UJI, belum di staging) |
| Smoke test API/web | `PENDING` |
| Data hanya UJI dan berlabel | `PENDING` |
| Penguji independen | `PENDING` |
| Otorisasi PM | `PENDING` |

## 8. Risiko

| Risiko | Tingkat | Mitigasi |
| --- | --- | --- |
| Staging dianggap selesai padahal belum ada | Tinggi | Status eksplisit dan larangan menyebut localhost sebagai staging |
| Auth UJI tidak bisa aktif di production-like | Sedang | Keputusan PM/exception tertulis |
| Batas impor 0 menghalangi uji impor | Sedang | Nilai staging khusus dengan otorisasi |
| Kredensial bocor | Tinggi | Secret manager, file `0600`, pemindai repo |

## 9. Kesimpulan

Persiapan staging selesai pada tingkat artefak dan runbook. Deployment belum
dilakukan karena prasyarat eksternal belum tersedia. Status yang sah adalah
`STAGING_PREPARED`, bukan deployed atau accepted.
