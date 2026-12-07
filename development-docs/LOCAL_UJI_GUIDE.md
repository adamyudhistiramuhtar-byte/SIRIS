# Panduan Lokal UJI SIRIS

Panduan ini menjelaskan workbench sintetis UJI pada branch `feature/SRS-34-business-validator`. Pemeriksaan live 8 Desember 2026 mendapati PR #70 Open, non-Draft, dan menargetkan `develop`; PR belum merged. Periksa metadata PR sebelum menggunakan branch atau commit tertentu.

## Prasyarat dan instalasi

- Node.js 22 atau lebih baru; pemeriksaan lokal pada sesi ini menggunakan Node `v24.21.0` dan npm `11.19.0`.
- PostgreSQL tidak diperlukan untuk UJI workbench ini. Dataset dibaca dari fixture UJI di repository dan event audit simulasi disimpan sementara di memori proses API.
- Dari akar repository:

```sh
npm ci
npm run dev:api
```

Buka terminal kedua pada akar repository dan jalankan:

```sh
npm run dev:web
```

Frontend tersedia di `http://localhost:5173`. API tersedia di `http://localhost:3001`; health check di `/health`. Vite meneruskan `/api` ke API lokal. Gunakan prosedur dua terminal di atas. Script root `npm run dev:all` menjalankan script workspace secara serial dan bukan pengganti dua proses development yang berjalan bersamaan.

API workbench ditutup secara default. Untuk mengaktifkannya secara eksplisit pada lingkungan lokal, buat `.env` di akar repository (atau atur environment variable pada proses API) dengan:

```dotenv
NODE_ENV=development
SIRIS_UJI_WORKBENCH_ENABLED=true
```

Tanpa flag `SIRIS_UJI_WORKBENCH_ENABLED=true`, route `/api/v1/uji/*` tidak dipasang. Pada `NODE_ENV=production`, route tetap tidak dipasang walaupun flag bernilai `true`. Jangan menyalin konfigurasi UJI ke environment produksi. Jangan commit `.env`, password, atau credential.

## Database, migration, dan seed

Workbench UJI tidak membaca PostgreSQL. Karena itu migration dan seed tidak perlu dijalankan untuk mencoba halaman ini. Jika lingkungan database lokal yang terpisah diperlukan, gunakan PostgreSQL `siris-pg-uji` sesuai `database/README.md`; migration/seed dijalankan dengan `DATABASE_MIGRATION_URL` dan role migrator:

```sh
for f in database/migrations/*.sql database/seeds/*.sql; do
  psql "$DATABASE_MIGRATION_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

Seeder resmi `database/seeds/001_initial_seed.sql` menyediakan username UJI berikut beserta scope `WH-01`:

| Username seed | Role |
| --- | --- |
| `yudha` | PURCHASING |
| `warehouse_user` | WAREHOUSE |
| `production_user` | PRODUCTION |
| `mgmt_user` | MANAGEMENT |

Hash password pada SQL seed adalah hash dummy. Aplikasi saat ini belum memverifikasi login ke database: layar login hanya simulasi menerima input nonkosong. Jangan menganggap username atau hash seed tersebut sebagai credential login. Untuk mencoba matriks menu, gunakan pemilih **Role demo UJI** di context strip. Pemilih ini mensimulasikan role di frontend dan bukan autentikasi atau otorisasi server production.

## Mencoba use case

1. Jalankan frontend dan API menggunakan dua terminal pada prosedur utama di atas, dengan konfigurasi UJI eksplisit, lalu buka `http://localhost:5173`.
2. Lewati layar masuk simulasi dengan input nonkosong bila halaman login ditampilkan.
3. Pilih role demo yang sesuai. Navigasi mengikuti matriks PURCHASING, WAREHOUSE, PRODUCTION, dan MANAGEMENT. Header `X-SIRIS-UJI-Role` dapat diubah oleh client dan hanya dipakai untuk simulasi UJI. Pemeriksaan role API pada workbench bukan autentikasi atau authorization produksi dan bukan security boundary.
4. Gunakan pencarian baris dan **Lihat detail** untuk memeriksa dataset pada layar.
5. Untuk UC-01, UC-02, UC-03, UC-09, dan UC-10, pilih skenario fixture lalu klik **Jalankan validasi UJI**. Hasil berisi issue bisnis, status, versi, dan fingerprint yang dihitung backend. Diagnostic COMMITMENT dapat menampilkan asal `CURRENT_BATCH` atau `COMMITTED_SNAPSHOT`; keduanya tetap warning PROPOSED dan bukan aturan keunikan final.
6. Pada UC-15, **Reset dataset UJI** menghapus event audit simulasi in-memory. Fixture sumber bersifat tetap. Restart API juga mengosongkan event audit.

| Use case | Role yang dapat membuka | Interaksi UJI dan batas |
| --- | --- | --- |
| UC-01 EXPECTED | PURCHASING | Pilih skenario valid/negatif, jalankan business validation; structural parser belum tersedia di develop. |
| UC-02 COMMITMENT | PURCHASING | Jalankan validasi event INITIAL/CHANGE atau kasus negatif; INITIAL tidak disintesis. |
| UC-03 RECEIVING | WAREHOUSE | Jalankan validasi referensi/UOM/closing dan duplicate. |
| UC-04 Exception Inbound | PURCHASING, WAREHOUSE | Cari kandidat UJI; aturan exception berstatus PROPOSED, tidak menghitung delay/mismatch. |
| UC-05 Pemberitahuan Inbound | PURCHASING, WAREHOUSE | State kosong yang nyata; sumber/kategori/pemicu notifikasi masih OPEN. |
| UC-06 Referensi Material WO | PURCHASING, PRODUCTION | Cari baris beridentitas sintetis; bukan WO aktual. |
| UC-07 Riwayat Inbound | PURCHASING, WAREHOUSE | Lihat fixture EXPECTED dan event INITIAL/CHANGE; aturan urutan masih OPEN. |
| UC-08 Metrik Supplier | PURCHASING, MANAGEMENT | Engine metrik menghitung fixture `supplier_metrics.uji-0.1`; hasil CANDIDATE UJI, bukan operasional. |
| UC-09 Impor Stok | WAREHOUSE | Lihat saldo string decimal/cutoff dan jalankan business validation; movement tidak dijumlahkan. |
| UC-10 Hitung Fisik | WAREHOUSE | Periksa nilai nol vs null dan jalankan business validation. |
| UC-11 Bukti Kartu Stok | WAREHOUSE | Metadata sintetis view-only; tidak ada upload, download, file privat, atau retrieval. |
| UC-12 Rekonsiliasi Stok | WAREHOUSE | Engine menghasilkan contoh read-only dari STOCK/COUNT; tidak commit dan tidak menyimpan domain run. |
| UC-13 Riwayat Selisih | WAREHOUSE, MANAGEMENT | Satu contoh run simulasi sintetis; bukan riwayat run tersimpan. |
| UC-14 Metrik Persediaan | WAREHOUSE, MANAGEMENT | I-VAR dari hasil engine sintetis; versi/run dicantumkan dan limit latest-run tetap OPEN. |
| UC-15 Audit Proses | WAREHOUSE | Event audit sintetis tercipta saat validasi import; pencarian dan reset; data in-memory. |

UC-16 tidak memiliki route atau menu. Lima layar impor memanggil business validator internal pada service API UJI. Structural validation belum dijalankan karena `FixtureSourceAdapter` PR #27 belum berada pada develop; layanan ini tidak mengklaim validasi file CSV/XLSX.

## Batas lingkungan

- Semua respons workbench memakai data sintetis UJI. ACTUAL tidak diterima.
- Role/session di frontend saat ini demo; header role dapat dipalsukan oleh client. Workbench bukan sistem autentikasi atau authorization produksi dan tidak boleh diekspos di environment non-UJI. Autentikasi nyata serta otorisasi berbasis session backend belum terhubung.
- Service UJI tidak menggunakan PostgreSQL. Audit hanya in-memory dan hilang saat restart.
- UC-11 dan UC-12 tetap view-only.
- Keputusan PROPOSED/OPEN dan sumber yang SOURCE REQUIRED tetap diberi label; tidak dipromosikan menjadi aturan diterima.
- Tidak ada parser header mitra, endpoint upload, commit domain, atau persistensi preview.

## Pemeriksaan yang tersedia

```sh
npm run typecheck --workspaces --if-present
npm run lint
npm run build
npx vitest run apps/api/src/tests/uji-workbench.test.ts apps/api/src/tests/import-validation.test.ts apps/web/src/tests/UjiUseCaseWorkspace.spec.ts
```

Hasil eksekusi dan batasan aktual harus dicatat pada laporan UJI terpisah. Build/test tidak menggantikan smoke test browser, autentikasi backend, PostgreSQL integration, atau QA formal.
