# Kontrak Staging dan Preview Persisten UC-01

Tanggal pemeriksaan: 8 Desember 2026. Implementasi ini berada pada branch kerja `feature/adam-sprint4-vertical-integration` dan belum diintegrasikan ke `develop`.

## Status dan cakupan

Dokumen ini menjelaskan implementasi API UJI untuk menerima fixture normalized, menyimpan staging di PostgreSQL, menjalankan validator bisnis internal, menyimpan hasil preview, dan membaca ulang preview melalui sesi terautentikasi. Kontrak DOC-08 dan DOC-09 tetap berstatus PROPOSED. Implementasi ini tidak mengaktifkan ACTUAL, tidak menyediakan layar UC-16, dan tidak menyediakan endpoint commit.

Hanya fixture JSON sintetis `proposed-0.1` yang didukung. Parser CSV/XLSX mitra, header asli, locale, dan konversi UOM tidak didukung karena sumbernya belum tersedia. File fixture menyimpan metadata gudang sintetis yang tidak sama dengan identitas gudang seed pada setiap lingkungan. Karena itu, `metadata.warehouse_id` pada permintaan menentukan gudang target dan diverifikasi terhadap assignment sesi server; nilai gudang pada metadata fixture disimpan terpisah sebagai `source_metadata` dan tidak digunakan untuk otorisasi.

## Endpoint

Semua endpoint berada di `/api/v1`. Actor dan role berasal dari cookie sesi yang diverifikasi backend. Permintaan POST memerlukan cookie CSRF, header `X-CSRF-Token`, dan Origin yang diizinkan. Header role, query parameter, localStorage, dan body tidak dipakai sebagai identitas.

| Endpoint | Fungsi | Akses |
|---|---|---|
| `POST /imports` | Mengurai fixture, memvalidasi struktur, menormalisasi dan menyimpan batch serta baris staging secara atomik | UC-01 EXPECTED/Purchasing; UC-02 COMMITMENT/Purchasing; UC-03 RECEIVING/Warehouse; UC-09 STOCK/Warehouse; UC-10 COUNT/Warehouse |
| `POST /imports/{batch_id}/validation` | Membaca batch milik actor, membaca snapshot referensi UJI, menjalankan UC-16 secara internal, dan menyimpan issue, state baris, fingerprint, serta expiry | Role dan assignment sesuai jenis batch, pemilik batch saja |
| `GET /imports/{batch_id}/preview` | Membaca ulang preview tersimpan setelah memeriksa owner, gudang, state, expiry, dan fingerprint terbaru | Role dan assignment sesuai jenis batch, pemilik batch saja |
| `GET /imports?kind=...&warehouse_id=...` | Membaca paling banyak 50 batch UJI milik actor untuk kind/gudang yang diminta tanpa membuka payload file | Role/use case sesuai kind, gudang assignment, actor pemilik |

Tidak ada route untuk `/imports/{batch_id}/commit`. Batch tetap `STAGED`; validasi tidak mengubah state menjadi domain commit.

## DTO ringkas

`POST /imports` menggunakan `multipart/form-data`:

- `metadata`: JSON ketat berisi `kind`, `warehouse_id`, `mode: "UJI"`, `contract_version: "proposed-0.1"`, `source_name`, `source_reference`, serta `cutoff_id` untuk STOCK/COUNT.
- `file`: satu file JSON fixture UJI yang sesuai `kind` dan versi kontrak.

Respons sukses adalah `201` dengan `data.batch_id`, `kind`, `warehouse_id`, `mode`, `status: "STAGED"`, `contract_version`, `source_adapter_version`, `source_hash`, dan `row_count`.

`POST /imports/{batch_id}/validation` tidak menerima aturan bisnis dari client. Respons memuat `status`, jumlah error/warning, issue terurut, baris normalized, fingerprint, versi validator, hash snapshot referensi, expiry, dan `commit_enabled: false`.

`GET /imports/{batch_id}/preview` mengembalikan payload persisted yang sama hanya jika staging dan snapshot referensi masih cocok. Perubahan fingerprint menghasilkan `409 PREVIEW_STALE`; expiry menghasilkan `410 PREVIEW_EXPIRED`; resource yang tidak dimiliki actor tidak dibocorkan dan menghasilkan `404`.

## Persistensi dan batas referensi

Migration `005_uji_import_preview_persistence.sql` menambah metadata sumber/kontrak/validator, hash, status preview, expiry, dan fingerprint. Migration `006_uji_source_metadata.sql` menyimpan metadata fixture terpisah dari konteks target. Migration `007_uji_validation_version_width.sql` menampung identitas validator yang menunjuk SHA penuh. Ketiganya telah diterapkan pada database lokal `siris_uji` setelah migrasi 001–004.

Migrations 001–004 hanya menyediakan master material dan supplier global per mode serta konteks cutoff. Kolom UOM material tidak tersedia dan tabel inbound committed belum ada. Snapshot adapter karena itu hanya membaca kode material/supplier mode UJI dan cutoff untuk gudang/mode batch; daftar expected/commitment committed kosong karena tabel sumbernya belum ada. Tidak ada reference revision bisnis yang dikarang: response selalu menyatakan `reference_revision: null` dan `reference_revision_status: "SOURCE REQUIRED"`. UOM yang tidak dapat dibandingkan tetap menghasilkan diagnostic `SOURCE REQUIRED` dari validator.

`reference_snapshot_hash` adalah hash teknis isi snapshot yang benar-benar dibaca, bukan revision number yang disetujui. Preview diperiksa ulang terhadap hash dan fingerprint pada read-back.

`audit_event_status` masih `SOURCE REQUIRED`: migrasi ini belum menulis event ke audit append-only. Metadata actor, warehouse, source hash, dan timestamp tersedia pada batch, tetapi itu belum menggantikan audit event.

## Konfigurasi UJI lokal

Nilai default `SIRIS_UJI_IMPORT_MAX_BYTES=0` dan `SIRIS_UJI_PREVIEW_TTL_SECONDS=0` menonaktifkan operasi masing-masing sampai operator mengatur konfigurasi UJI. Contoh konfigurasi kerja lokal saat implementasi ini: batas unggah 10 MiB dan expiry 1.800 detik. Batas unggah adalah pengaman operasional, bukan keputusan bisnis DOC-08; expiry 30 menit tetap PROPOSED. Production menolak autentikasi UJI yang menjadi prasyarat route ini.

## Handoff frontend (Vassell)

1. Pilih gudang dari daftar assignment yang dikirim `/auth/session`; jangan mengambil gudang dari role/header client atau mempercayai `warehouse_id` fixture.
2. Pilih fixture UJI yang dilabeli UJI dan kirim metadata serta file ke `POST /imports`.
3. Setelah `201`, tampilkan state “Staging UJI tersimpan” dengan `batch_id`. Ini bukan hasil business validation dan bukan commit.
4. Panggil `POST /imports/{batch_id}/validation` dengan session cookie, CSRF cookie/header, dan Origin. Tampilkan loading, error envelope, `error_count`, `warning_count`, serta issue per baris.
5. Baca ulang dari `GET /imports/{batch_id}/preview`; tampilkan state `VALID`/`INVALID` sebagai hasil kontrak PROPOSED, reference status SOURCE REQUIRED, expiry, dan `commit_enabled: false`.
6. Jangan menampilkan tombol commit. Warning UOM, source/header, reference revision, dan audit event belum memberikan dasar commit.

## Implementasi antarmuka pada branch feature

Pada `feature/adam-sprint4-vertical-integration`, route UC-01, UC-02, UC-03, UC-09, dan UC-10 memakai `UjiInboundImportPage.vue` dengan kind yang ditentukan route. Halaman menerima normalized JSON fixture `proposed-0.1`, mengambil warehouse target dari sesi frontend yang dipulihkan (backend tetap memeriksa assignment tepercaya), mengirim fixture ke endpoint staging, lalu meminta validasi dan membaca ulang preview tersimpan. STOCK/COUNT meneruskan cutoff yang berasal dari fixture; backend memeriksa kesesuaiannya. Halaman menampilkan error/warning, baris normalized, expiry, status audit yang tercatat, riwayat batch persisten milik actor, serta aksi pembatalan dengan konfirmasi; tidak ada aksi commit atau riwayat bisnis.

Komponen dan API adapter test memverifikasi route UC-01, metadata semua lima kind, urutan stage → validate → GET persisted preview, dan state commit nonaktif. Ini bukan browser E2E atau bukti UAT. File yang dipilih hanya dibaca di browser untuk memperoleh metadata fixture; parsing dan validasi keseluruhan tetap dilakukan backend. Upload/preview untuk kind selain EXPECTED belum dibuktikan dengan browser acceptance runtime.

## Handoff review (Luthfi)

Mohon review independen pada source SHA validator `b3253627b6ac63d80b18485f7d4167bd10cd3f99` dan integrasi ini, terutama sesi/CSRF/Origin, role-kind, owner-only read-back, warehouse assignment, pesan error yang tidak membocorkan source/SQL, snapshot consistency, transaction boundary, fingerprint freshness, dan metadata gudang fixture versus gudang target. Periksa juga bahwa autentikasi UJI tetap disabled-by-default serta ditolak di production.

## SRS-52 / PR #71

PR #71 masih Draft dan bertumpu pada branch staging yang belum berada di `develop`. Migration `012_import_commit_idempotency.sql` masih berada di direktori `proposed/` dan tidak diterapkan. Adapter PR tersebut tidak diintegrasikan. PR menyatakan tes adapter/PostgreSQL baru belum dijalankan; `PreviewReader`, reference revision, dan `DomainCommitWriter` masih belum tersedia. Commit tetap tertutup sampai dependency tersebut, kebijakan warning, idempotency, audit, dan history mendapat keputusan serta evidence independen.

## Pembaruan implementasi 9 Desember 2026

Branch feature menambahkan pencatatan event UJI untuk `IMPORT_STAGED`, `IMPORT_VALIDATED`, dan `IMPORT_CANCELLED`. Event ditulis pada transaksi operasi terkait dan tabel menolak `UPDATE`/`DELETE`. Migration `008_uji_audit_events.sql` membuat tabel; migration `009_audit_batch_reference.sql` menghapus FK batch yang dapat memutasi event saat batch UJI lokal dibersihkan. Identitas UUID batch tetap tersimpan sebagai referensi audit. Ini bukan keseluruhan audit proses: event kegagalan, commit domain, rekonsiliasi, dan riwayat bisnis belum tersedia.

Endpoint tambahan:

| Endpoint | Fungsi | Akses |
|---|---|---|
| `POST /imports/{batch_id}/cancellation` | Membatalkan batch UJI berstatus STAGED secara atomik, menghapus state preview, dan mencatat event pembatalan. Permintaan ulang oleh pemilik mengembalikan hasil CANCELLED. | Sesi server tepercaya, CSRF/Origin, role untuk kind, gudang assignment, dan pemilik batch |
| `GET /audit/events?warehouse_id=...` | Membaca maksimal 100 event UJI per halaman; filter batch, jenis event, hasil, dan correlation ID. Respons hanya memproyeksikan metadata aman, bukan file sumber. | Sesi server tepercaya, UC-15 (Warehouse), gudang assignment |

Halaman UC-15 kini membaca API audit ini, memfilter aksi/hasil/correlation ID, dan menampilkan halaman berikutnya. Event failure/denied belum diproduksi oleh operasi impor yang tersedia, sehingga filter tersebut dapat mengembalikan hasil kosong. UI impor menyediakan aksi pembatalan dengan konfirmasi dan tabel riwayat batch milik actor. Riwayat ini bukan history inbound domain. `audit_event_status: RECORDED` berarti event validasi tersimpan; label tersebut tidak menyatakan seluruh kebutuhan audit UC-15 selesai. Preview tetap tidak dapat di-commit dan reference revision tetap `SOURCE REQUIRED`.

Pemeriksaan development terfokus pada branch ini: tes web halaman impor/audit 9 PASS; tes PostgreSQL staging-preview-audit-pembatalan 1 PASS; tes migrasi PostgreSQL 13 PASS; tes health/bridge API 8 PASS; typecheck, lint, dan build PASS. Pemeriksaan ini bukan browser E2E atau business-flow UAT. PostgreSQL memakai database UJI lokal terisolasi. Commit, domain writer, reference revision, audit seluruh domain, dan business history tetap belum tersedia.
