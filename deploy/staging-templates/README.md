# Template Deployment Staging SIRIS

Folder ini hanya berisi **template tanpa kredensial**. Jangan menaruh password,
token, private key, dump, atau data operasional di sini. Nilai bertanda
`CHANGE_ME`/`example` wajib diganti oleh operator melalui secret manager atau
environment file di server, bukan di repository.

Status: **belum ada host, domain, TLS, kredensial, atau otorisasi PM**. Selama
kondisi itu belum terpenuhi, SIRIS **belum boleh** disebut "staging deployed"
maupun "staging accepted". Localhost bukan staging.

## Prasyarat yang masih hilang

1. Host/VM staging (spesifikasi CPU/RAM/disk) dan akses SSH terbatas.
2. Domain staging + DNS + sertifikat TLS (bukan wildcard, bukan self-signed
   untuk acceptance).
3. PostgreSQL staging terpisah, role owner migrasi, dan role runtime
   least-privilege `siris_app` (non-superuser).
4. Secret manager / environment file server untuk `DATABASE_URL` runtime dan
   `DATABASE_MIGRATION_URL` (hanya untuk job migrasi).
5. Otorisasi PM untuk memakai data **UJI** di staging, termasuk batas impor dan
   TTL preview staging bila akan menguji alur impor.
6. Backup harian + retensi, monitoring log/health, dan jadwal acceptance.

## Topologi yang diasumsikan

- Nginx menerima HTTPS, menyajikan `apps/web/dist` sebagai SPA, dan
  mem-proxy `/api/` serta `/health` ke API `127.0.0.1:3001`.
- API berjalan sebagai service systemd dengan user non-root `siris`.
- Migrasi dijalankan sebagai job terpisah memakai role owner, **tidak** dari
  service API dan **tidak** memakai role runtime.
- Database staging hanya berisi data **UJI**; data **ACTUAL** tidak boleh
  dimuat tanpa keputusan dan otorisasi terpisah.

## Urutan deployment (ringkas)

1. Siapkan database kosong dan role; simpan kredensial di secret manager.
2. Build artifact dari commit yang sudah lolos CI:
   `npm ci && npm run build`.
3. Salin artifact + `apps/api/dist` + `database/migrations` ke host.
4. Jalankan migrasi dengan `DATABASE_MIGRATION_URL` role owner:
   `node scripts/migrate.mjs`. Pastikan ledger 11 baris dan checksum cocok.
5. Pasang `env.staging.example` sebagai `/etc/siris/api.env` (isi nilai nyata di
   server), lalu jalankan `siris-api.service`.
6. Pasang konfigurasi Nginx, aktifkan TLS, lalu reload Nginx.
7. Verifikasi `/health`, header keamanan, dan smoke test tanpa data ACTUAL.
8. Catat bukti acceptance terpisah; **jangan** menandai accepted sebelum
   penguji independen menjalankan checklist.

## Rollback dan pemulihan

- Rilis disimpan per direktori/symlink (mis. `/opt/siris/releases/<sha>`);
  rollback aplikasi = arahkan symlink ke rilis sebelumnya lalu restart API.
- Migrasi bersifat **forward-only**. Migrasi `011` bersifat aditif (kolom
  nullable, constraint tervalidasi, index); jangan menghapus kolom secara
  destruktif saat rollback aplikasi.
- Untuk insiden data, pulihkan dari backup terverifikasi ke database baru,
  validasi, lalu arahkan koneksi. Jangan menjalankan `DROP`/reset pada database
  staging yang sedang dipakai tanpa persetujuan.
- Simpan bukti hash artifact dan commit SHA pada catatan rilis staging.

## Logging dan monitoring

- API menulis ke stdout/stderr; systemd meneruskan ke journald. Batasi retensi
  dengan `SystemMaxUse` dan jangan mencatat URL database, cookie, atau token.
- Kumpulkan `/health` setiap 30–60 detik; alarm bila gagal 3 kali berturut.
- Pantau `5xx`, `401/403` berlebihan, latensi `/api/v1/imports`, dan disk
  PostgreSQL. Jangan mengirim isi request/response sensitif ke monitoring.
- Simpan log akses Nginx terpisah dengan retensi terbatas; aktifkan rotasi.

## Backup dan restore

- Backup harian dengan `pg_dump --format=custom` dari role owner/backup,
  disimpan terenkripsi di luar host, dan diuji restore berkala.
- Backup sebelum migrasi dan sebelum perubahan konfigurasi besar.
- Restore diuji ke database baru: `pg_restore --clean --if-exists`, lalu
  verifikasi ledger, jumlah tabel, dan constraint sebelum mengalihkan koneksi.
- Jangan menyimpan dump di repository atau folder yang disajikan web server.

## Jaringan dan akses

- PostgreSQL hanya menerima koneksi dari host API dan host operator terbatas;
  jangan membuka port database ke internet.
- API hanya mendengarkan localhost dan diproxy Nginx; tidak diekspos langsung.
- Gunakan firewall, SSH key (bukan password), dan least privilege untuk
  operator. Pisahkan kredensial staging dari production.

## Preflight

Jalankan `bash deploy/staging-templates/preflight.sh` dengan environment staging
yang sudah diisi. Skrip hanya memeriksa keberadaan perintah/variabel dan tidak
mencetak nilai rahasia. Preflight lulus **tidak** berarti staging siap; host,
DNS, TLS, otorisasi PM, dan acceptance tetap wajib.

## Checklist acceptance yang belum boleh dicentang

- [ ] Host, domain, TLS, dan secret sudah tersedia serta diuji.
- [ ] Migrasi dijalankan pada database staging kosong dengan ledger/checksum
      terverifikasi.
- [ ] Runtime memakai `siris_app`, bukan owner/superuser.
- [ ] Smoke test API + web lulus tanpa error 5xx tak terduga.
- [ ] Data hanya **UJI** dan berlabel jelas.
- [ ] Penguji independen mencatat hasil dan otorisasi PM tersedia.
