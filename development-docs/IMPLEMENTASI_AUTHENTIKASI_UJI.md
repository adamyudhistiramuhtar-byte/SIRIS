# Implementasi Autentikasi UJI — Catatan Teknis

Status: implementasi pada branch `feature/adam-sprint4-vertical-integration`; perlu independent security review dan PostgreSQL integration. Catatan ini merekam kontrak implementasi, bukan mengubah status rekomendasi autentikasi pada DOC-06/DOC-09 menjadi keputusan produksi.

## Kontrak runtime

Base path: `/api/v1`.

| Method | Path | Fungsi | Syarat |
|---|---|---|---|
| POST | `/auth/login` | Verifikasi username/password UJI dan membuat sesi | Auth UJI opt-in; Origin harus allowlisted bila dikirim |
| GET | `/auth/session` | Membaca actor dari sesi server | Cookie sesi valid dan belum kedaluwarsa |
| POST | `/auth/logout` | Mencabut sesi | Cookie sesi, cookie CSRF dan `X-CSRF-Token` harus cocok; Origin allowlist |

Respons sukses login/session mengikuti `ApiResponse<AuthSessionResponse>`. Role dan daftar gudang berasal dari query server-side `users`/`user_warehouses`; client tidak dapat mengirim role atau warehouse assignment sebagai authority. Cookie session menyimpan token acak opaque ber-entropy 256 bit dengan atribut HttpOnly, SameSite Strict, dan Secure sesuai konfigurasi. Database hanya menyimpan SHA-256 token dan CSRF hash. Password UJI menggunakan scrypt dengan salt acak.

Environment default mematikan auth. Untuk UJI lokal, operator mengaktifkan `SIRIS_UJI_AUTH_ENABLED=true`, mengonfigurasi origin, database, dan Secure-cookie sesuai HTTP/TLS. `NODE_ENV=production` menolak auth UJI. Wildcard origin ditolak saat credentialed CORS digunakan. Seeder akun memerlukan opt-in tambahan dan password dari environment; tidak ada credential bawaan.

## Batas otorisasi

Middleware menyediakan pemeriksaan sesi tepercaya, matriks role untuk UC-01–15, assignment gudang, Origin dan CSRF. UC-16 tetap tidak masuk matriks publik. Saat ini belum ada business route yang dipasang; keberadaan middleware bukan bukti bahwa UC bisnis telah terotorisasi atau berjalan. Route bisnis baru harus dipasang di balik middleware server-side tersebut dan melakukan scope object/warehouse pada query repository.

UC-11 dan UC-12 tidak diberi handler mutasi. Mode runtime yang dikembalikan hanya `UJI`; ACTUAL tidak diaktifkan.

## Bukti dan keterbatasan

Unit/API tests menguji login, actor role dari repository, invalid/expired/revoked session, CSRF, Origin, logout, deny-by-default role dan gudang. Uji tersebut memakai repository test-only. PostgreSQL migration, persistence runtime, browser login, security review independen, dan business flow tetap NOT RUN sampai environment DB dan reviewer tersedia.
