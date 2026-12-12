# Implementasi Autentikasi UJI — Catatan Teknis

Status: auth UJI dan route staging/preview berjalan pada branch `feature/adam-sprint4-vertical-integration`; perlu independent security review. Catatan ini merekam kontrak implementasi, bukan mengubah status rekomendasi autentikasi pada DOC-06/DOC-09 menjadi keputusan produksi.

## Kontrak runtime

Base path: `/api/v1`.

| Method | Path | Fungsi | Syarat |
|---|---|---|---|
| POST | `/auth/login` | Verifikasi username/password UJI dan membuat sesi | Auth UJI opt-in; Origin harus allowlisted bila dikirim. Kredensial gagal mencabut sesi lama yang dikirim dan menghapus cookie sesi/CSRF |
| GET | `/auth/session` | Membaca actor dari sesi server | Cookie sesi valid dan belum kedaluwarsa |
| POST | `/auth/logout` | Mencabut sesi | Cookie sesi, cookie CSRF dan `X-CSRF-Token` harus cocok; Origin allowlist |

Respons sukses login/session mengikuti `ApiResponse<AuthSessionResponse>`. Role dan daftar gudang berasal dari query server-side `users`/`user_warehouses`; client tidak dapat mengirim role atau warehouse assignment sebagai authority. Cookie session menyimpan token acak opaque ber-entropy 256 bit dengan atribut HttpOnly, SameSite Strict, dan Secure sesuai konfigurasi. Database hanya menyimpan SHA-256 token dan CSRF hash. Password UJI menggunakan scrypt dengan salt acak.

Environment default mematikan auth. Untuk UJI lokal, operator mengaktifkan `SIRIS_UJI_AUTH_ENABLED=true`, mengonfigurasi origin, database, dan Secure-cookie sesuai HTTP/TLS. `NODE_ENV=production` menolak auth UJI. Wildcard origin ditolak saat credentialed CORS digunakan. Seeder akun memerlukan opt-in tambahan dan password dari environment; tidak ada credential bawaan.

## Batas otorisasi

Middleware menyediakan pemeriksaan sesi tepercaya, matriks role untuk UC-01–15, assignment gudang, Origin dan CSRF. Route staging/preview impor dipasang di balik middleware server-side dan membatasi kind berdasarkan role, warehouse assignment, serta ownership batch. Route lain belum otomatis terlindungi hanya karena middleware tersedia. UC-16 tetap tidak masuk matriks publik.

UC-11 dan UC-12 tidak diberi handler mutasi. Mode runtime yang dikembalikan hanya `UJI`; ACTUAL tidak diaktifkan.

## Bukti dan keterbatasan

Unit/API tests menguji login, actor role dari repository, invalid/expired/revoked session, kredensial gagal pada account switch, CSRF, Origin, logout, serta deny-by-default role/gudang. Route auth terisolasi menggunakan repository test-only; tes integrasi UC-01 terpisah menggunakan empat akun sintetis dan PostgreSQL UJI nyata.

Pada 9 Desember 2026, `SIRIS_RUN_PG_IMPORT_TESTS=true npm test` lulus 409 tes (termasuk 13 migration tests dan satu UC-01 PostgreSQL integration test). Uji HTTP runtime lokal membuktikan login Purchasing, restore sesi, upload/staging, validasi, dan persisted-preview read-back. Browser E2E, security review independen, audit append-only, dan UAT belum dijalankan. Bukti ini tidak menyatakan seluruh use case terintegrasi atau siap produksi.
