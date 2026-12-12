# Panduan Menjalankan SIRIS UJI Lokal

Panduan ini menjelaskan jalur lokal pada branch takeover. Akun UJI menggunakan session cookie dan identity PostgreSQL. Role header tidak digunakan sebagai autentikasi. UC-16 tetap internal. ACTUAL tidak diaktifkan.

## Prasyarat

- Node.js 22 dan npm yang mendukung workspace.
- PostgreSQL 15 atau lebih baru.
- Database lokal UJI yang terisolasi; jangan memakai kredensial atau data operasional mitra.
- Dependency repository telah dipasang dengan `npm install`.

Runtime mesin pelaksana saat implementasi: Node.js 24.21.0 dan npm 11.19.0. Repository belum mematok versi runtime; cocokkan kembali pada mesin lokal dengan `node --version`, `npm --version`, dan `psql --version`.

## Environment

Salin `.env.example` menjadi `.env` lokal dan isi tanpa commit file tersebut:

- `DATABASE_URL`: role runtime PostgreSQL yang tidak menjalankan DDL.
- `DATABASE_MIGRATION_URL`: role migrasi untuk perintah DDL.
- `ALLOWED_ORIGIN=http://localhost:5173` untuk frontend lokal.
- `SIRIS_UJI_AUTH_ENABLED=true` hanya pada environment UJI non-production.
- `SIRIS_UJI_WORKBENCH_ENABLED=false` default; set `true` hanya pada environment UJI non-production untuk memasang endpoint internal `/api/v1/uji/*`. Pada `NODE_ENV=production`, endpoint tetap tidak dipasang walaupun flag bernilai `true`.
- `SIRIS_SESSION_COOKIE_SECURE=false` hanya untuk HTTP localhost; gunakan HTTPS dan `true` di lingkungan TLS.
- `SIRIS_SESSION_TTL_HOURS=8`.
- Isi username dengan prefix `uji_` dan password minimal 12 karakter untuk keempat role. Gunakan password unik dan simpan di `.env` lokal.
- `SIRIS_UJI_SEED_ENABLED=true` hanya saat membuat akun, lalu kembalikan ke `false`.

Konfigurasi UJI ditolak pada `NODE_ENV=production`. Jika auth tidak diaktifkan, login mengembalikan status nonaktif dan tidak membuat sesi.

## Database, migration, dan akun UJI

1. Buat database serta role runtime dan migrasi sesuai [panduan database](../database/README.md).
2. Jalankan migration terurut memakai role migrasi: `npm run db:migrate`.
3. Isi empat variabel username/password UJI di `.env`, lalu sementara set `SIRIS_UJI_SEED_ENABLED=true` dan `SIRIS_UJI_AUTH_ENABLED=true`.
4. Jalankan `npm run db:seed:uji-users`. Skrip menetapkan role dari kode server dan menautkan akun ke gudang sintetis WH-01; role tidak dapat dipilih dari browser.
5. Kembalikan `SIRIS_UJI_SEED_ENABLED=false`.

Seeder tidak mencetak password dan tidak menerima username tanpa prefix `uji_`. Password hash memakai scrypt dengan salt acak. Kredensial tidak dicantumkan dalam dokumen atau Git.

## Menjalankan aplikasi

Gunakan dua terminal dari root repository:

1. API: `npm run dev:api` — URL `http://localhost:3001`; health `http://localhost:3001/health`.
2. Web: `npm run dev:web` — URL `http://localhost:5173`.

Vite meneruskan `/api` ke API lokal. Pastikan `ALLOWED_ORIGIN` sama persis dengan origin web.

## Batas kemampuan saat ini

- Login, logout, pemulihan sesi, cookie session, dan middleware role/gudang tersedia sebagai fondasi kode. Keberhasilan runtime memerlukan PostgreSQL, migration, akun UJI, dan env opt-in di atas.
- Endpoint internal `/api/v1/uji/*` menyediakan model use case UJI dan validasi business pada lima kind impor (EXPECTED, COMMITMENT, RECEIVING, STOCK, COUNT) serta event audit simulasi; route UJI di frontend memakai komponen `UjiUseCaseWorkspace` pada route dengan `meta.ucId`. Endpoint ini adalah simulasi UJI, bukan endpoint produksi.
- Route bisnis UC-01 sampai UC-15 belum seluruhnya terintegrasi; halaman tanpa API menampilkan status integrasi belum tersedia. Halaman tersebut bukan simulasi alur bisnis.
- UC-07 masih menampilkan fixture browser UJI yang terlabel; fixture bukan data backend.
- UC-11 dan UC-12 tetap view-only.
- UC-16 tidak memiliki route atau halaman publik.
- UC-01 belum membuktikan upload, preview, commit, persistence, audit, dan history sebagai satu vertical flow.
- Browser E2E, PostgreSQL integration, dan acceptance bisnis harus dilaporkan NOT RUN sebelum benar-benar dieksekusi.
