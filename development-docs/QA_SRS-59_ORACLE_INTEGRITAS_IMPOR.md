# Persiapan QA SRS-59: Oracle dan Fixture Integritas Lima Impor

Status: PROPOSED. Data: SIMULATED, mode UJI. Basis: develop `19ed06a` (diperbarui 13 Desember 2026; versi awal 26 November 2026 berbasis `0ff9e4a`, cabang PR #62 `437f56f`).

Dokumen ini menyiapkan oracle dan matriks kasus untuk DOC-13 PVT-01/02/03/04/11/12/15/17/22. **Tidak ada kasus PVT yang ditandai PASS.** Eksekusi PVT dijadwalkan pada Sprint 5, sesuai sprint tiket SRS-59. Satu-satunya eksekusi PVT sejauh ini adalah PVT-17 langkah 2, dan itu hanya sebagian kasus.

## Berkas

| Berkas | Fungsi |
| --- | --- |
| `tests/integration/imports/integrity-oracle.ts` | Fungsi penilai observasi per PVT (PASS/FAIL beserta alasan), murni tanpa akses modul domain |
| `tests/integration/imports/integrity-oracle.spec.ts` | Integritas matriks, uji oracle, dan eksekusi PVT-17 langkah 2 |
| `database/fixtures/uji/srs59-integrity-cases.proposed-0.1.json` | Matriks 9 PVT × 5 jenis impor: rujukan negative case, kode yang diharapkan, status, target di develop, dan penghalang |
| `apps/api/src/tests/tabular-stock-qty-alias.test.ts` | Tes karakterisasi alias QTY pada adapter tabular STOCK (TEMUAN-01); merekam perilaku, bukan menilai benar |

## Arti status di matriks

| Status | Arti |
| --- | --- |
| NOT RUN | Target sudah ada di develop `19ed06a`; eksekusi dijadwalkan Sprint 5 |
| EXECUTABLE_NOW | Dapat dijalankan tanpa database dan sudah dijalankan di spec |
| SOURCE REQUIRED | Aturan atau sumber yang dibutuhkan belum ada |
| BLOCKED | Ada penghalang tercatat yang harus diselesaikan dulu |

## Hasil yang benar-benar dijalankan

| Pemeriksaan | Hasil | Catatan |
| --- | --- | --- |
| Integritas matriks (9 tes) | PASS | Rujukan `case_id` ada di fixture develop, kode dari katalog DOC-08, tidak ada status PASS/FAIL di matriks, setiap kasus NOT RUN menyebut target |
| Uji oracle (9 tes) | PASS | Membuktikan oracle membedakan observasi benar dan salah. **Bukan eksekusi PVT.** |
| PVT-17 langkah 2: rekonsiliasi engine dengan QTY AKHIR 10, movement +3 tidak dijumlahkan, COUNT 10 | PASS untuk langkah 2 saja | `system_quantity` 10.000000, MATCHED, variance 0.000000. Langkah 1 NOT RUN dan langkah 3 BLOCKED, sehingga PVT-17 secara keseluruhan **belum PASS** |
| Karakterisasi alias QTY (3 tes) | Perilaku terekam | Lihat TEMUAN-01; bukan PASS |

Semua pemeriksaan di atas dijalankan lokal tanpa database (Node v24.18.0, 13 Desember 2026). CI pada cabang ini: NOT RUN. Cabang `fix/SRS-59-support-invalid-dan-pvt` sudah di-push dengan PR #90 (Draft, base `test/SRS-59-oracle-develop`), tetapi workflow `repository-checks.yml` hanya terpicu untuk PR ke `develop`, `main`, dan `feature/adam-sprint4-vertical-integration` serta push ke `develop`/`main`. Selama 15 menit pemantauan setelah PR dibuat (cek tiap 60 detik), tidak ada run untuk cabang ini.

## Eksekusi PVT di PostgreSQL

Berkas `tests/integration/srs59-pvt.postgres.test.ts` (opt-in `SIRIS_RUN_PG_IMPORT_TESTS=true`) menjalankan skenario berikut terhadap PostgreSQL dan menilai observasinya dengan fungsi judge* di `integrity-oracle.ts`. Verdict oracle dicetak ke log dengan awalan `SRS59-PVT`. Status di bawah hanya boleh menjadi PASS bila ada nomor run CI dan SHA; sampai saat ini belum ada run, jadi semuanya NOT RUN.

| PVT | Jenis | Skenario di tes | Status |
| --- | --- | --- | --- |
| PVT-03 | EXPECTED, COMMITMENT, RECEIVING | Batch kedua identik di-commit; diharapkan 409 `STATE_CONFLICT`, domain tidak bertambah, audit FAILURE. Tes juga merekam bahwa oracle memberi FAIL dengan alasan "batch identik tidak dikenali sebagai hasil lama" karena matriks meminta `DUPLICATE_SOURCE` | NOT RUN (belum ada run CI) |
| PVT-04 | EXPECTED | TTL 5 detik diatur lewat env di dalam tes; commit sebelum TTL berhasil, commit setelah TTL 410 `PREVIEW_EXPIRED` tanpa domain | NOT RUN (belum ada run CI). Syarat "tepat pada batas TTL" tidak dapat dibuat karena jam yang dipakai adalah jam database |
| PVT-11 | EXPECTED, COMMITMENT, RECEIVING, STOCK, COUNT | Fault tepat setelah INSERT pertama lewat parameter `writers` di `commitDomainBatch`; domain tidak bertambah, batch tetap VALIDATED, audit FAILURE | NOT RUN (belum ada run CI) |
| PVT-12 | EXPECTED | Dua commit bersamaan dengan key sama, retry dengan key sama, dan payload berubah dengan key sama (409 `IDEMPOTENCY_CONFLICT`) | NOT RUN (belum ada run CI) |
| PVT-15 | EXPECTED | Fingerprint preview yang tidak cocok ditolak 409 `PREVIEW_CHANGED` tanpa domain | NOT RUN (belum ada run CI) |
| PVT-22 | EXPECTED | MANAGEMENT tanpa assignment, PURCHASING gudang lain, dan WAREHOUSE bukan pemilik batch ditolak 403/404 tanpa efek dan tanpa kebocoran data | NOT RUN (belum ada run CI) |

Kasus yang tidak dicakup tes ini dan alasannya:

| Kasus | Alasan |
| --- | --- |
| PVT-01, PVT-02 | Tidak termasuk lingkup tugas eksekusi ini |
| PVT-03 STOCK dan COUNT | Tetap SOURCE REQUIRED dan BLOCKED (lihat tabel PVT-03 per jenis) |
| PVT-04, PVT-12, PVT-15, PVT-22 untuk COMMITMENT, RECEIVING, STOCK, COUNT | Belum ditulis; alur commit sama, tetapi tidak dijalankan |
| PVT-15 perubahan metadata batch setelah validasi | API tidak menyediakan jalur mengubah metadata batch setelah validasi; yang diuji adalah fingerprint yang tidak cocok |
| PVT-17 langkah 1 dan 3 | Status tetap seperti tabel target; tidak dikerjakan di cabang ini |

Matriks `database/fixtures/uji/srs59-integrity-cases.proposed-0.1.json` tidak diubah pada cabang ini karena aturan tugas melarang menyentuh `database/`. Statusnya tetap seperti sebelumnya.

## Target per PVT di develop `19ed06a`

| PVT | Target |
| --- | --- |
| PVT-01 File invalid | `POST /imports` (`imports.routes.ts`) dan `tabular-source-adapter.ts` |
| PVT-02 Missing reference | `validation-service.ts` (lookup referensi). COUNT: SOURCE REQUIRED |
| PVT-03 Duplicate import | Per jenis, lihat tabel berikutnya |
| PVT-04 Expired preview | `domain-commit.ts` 410 `PREVIEW_EXPIRED`; `import-preview.service.ts`. TTL dari konfigurasi `SIRIS_UJI_PREVIEW_TTL_SECONDS` (`env.ts`) |
| PVT-11 Rollback | `commitDomainBatch` (`domain-commit.ts`, writer dapat diinjeksi) dan `idempotency_records` |
| PVT-12 Idempotency/konkurensi | `commitDomainBatch`: advisory lock dan `idempotency_records` |
| PVT-15 Metadata tampering | `domain-commit.ts` `PREVIEW_CHANGED` bila fingerprint berbeda. Apakah fingerprint memuat actor dan revisi referensi belum diverifikasi |
| PVT-17 QTY AKHIR | Langkah 1: `writeStock` (`domain-writers.ts`) dan alias adapter (TEMUAN-01). Langkah 2: engine. Langkah 3: BLOCKED |
| PVT-22 Warehouse scope | `findOwnedBatch` dan `assertTransactionalAuthorization` (`import-staging.repository.ts`) |

### PVT-03 per jenis

| Jenis | Perilaku develop (dari pembacaan kode) | Status |
| --- | --- | --- |
| EXPECTED | Validasi: `DUPLICATE_SOURCE` WARNING untuk duplikat dalam satu file. Commit: UNIQUE `uq_inbound_references_source` (012) menolak batch kedua sebagai 409 `STATE_CONFLICT` | NOT RUN |
| COMMITMENT | Validasi: `DUPLICATE_SOURCE` WARNING tidak memblokir, `diagnosticOrigin` `CURRENT_BATCH` dan `COMMITTED_SNAPSHOT` (`validation-service.ts`). Commit: UNIQUE `uq_commitment_events_source` (012) → 409 `STATE_CONFLICT` | NOT RUN |
| RECEIVING | Validasi: `DUPLICATE_SOURCE` WARNING untuk duplikat dalam satu file. Commit: UNIQUE `uq_receiving_events_source` (012) → 409 `STATE_CONFLICT` | NOT RUN |
| STOCK | Hanya duplikat dalam satu file; UNIQUE `stock_snapshots` per batch | SOURCE REQUIRED: sah tidaknya beberapa snapshot per cutoff masih OPEN DECISION (OD-05/OD-06, dokumen SRS-38 §8) |
| COUNT | Hanya duplikat dalam satu file; UNIQUE `count_sessions` per batch | BLOCKED: PMD-08 (business key COUNT belum disetujui) |

Untuk EXPECTED, COMMITMENT, dan RECEIVING, kode yang diharapkan matriks (`DUPLICATE_SOURCE`) berbeda dari perilaku develop (`STATE_CONFLICT` saat commit). Selisih ini dicatat untuk keputusan dan tidak diubah di sini.

## Lingkup usulan "dinyatakan selesai" untuk Sprint 5

| Kategori | Kasus |
| --- | --- |
| Dijalankan untuk lima jenis | PVT-01, PVT-04, PVT-11, PVT-12, PVT-15, PVT-22 |
| Dijalankan untuk empat jenis | PVT-02 (EXPECTED, COMMITMENT, RECEIVING, STOCK) |
| Dijalankan, selisih ekspektasi dicatat | PVT-03 EXPECTED, COMMITMENT, RECEIVING |
| Dijalankan sebagian | PVT-17 langkah 1 dan 2 |
| SOURCE REQUIRED | PVT-02 COUNT; PVT-03 STOCK |
| BLOCKED | PVT-03 COUNT (PMD-08); PVT-17 langkah 3 |
| Di luar lingkup | Semua kasus ACTUAL (PMD-05; PMD-11) |

Kasus yang dijalankan boleh menghasilkan FAIL. Sesuai DoD SRS-59, FAIL dicatat dan ditindaklanjuti, bukan disembunyikan.

## Temuan pada kode develop (tidak diubah)

Temuan berikut adalah hasil pembacaan kode dan tes karakterisasi. Ini bukan keputusan dan bukan perbaikan; keputusan berada pada pemilik kontrak impor.

| ID | Lokasi | Isi | Dampak |
| --- | --- | --- | --- |
| TEMUAN-01 | `apps/api/src/modules/imports/tabular-source-adapter.ts:14-17` (objek `aliases`) dan `:162-165` (cek header ganda) | QTY AKHIR dan QTY TERSEDIA sama-sama dipetakan ke `system_quantity`. Tes karakterisasi merekam bahwa file STOCK yang memuat kedua kolom ditolak `INVALID_FILE` karena header ganda; file dengan salah satu kolom saja diterima | PVT-17 mensyaratkan saldo dari QTY AKHIR. File yang memuat QTY TERSEDIA saja akan dibaca sebagai saldo. Perilaku yang benar belum diputuskan |
| TEMUAN-02 | `apps/api/src/modules/imports/domain-writers.ts:218-226` (loop support rows di `writeStock`, baris lewati di `:220`) | Komponen support dengan nama kosong atau lebih dari 64 karakter dilewati tanpa galat | AC SRS-59 meminta optional support invalid menggagalkan paket; perilaku develop tidak menggagalkan paket. Ditangani di cabang `fix/SRS-59-support-invalid-dan-pvt` (PR #90): `writeStock` melempar 422 `INVALID_METADATA`; keputusan sementara, bisa dibalik, menunggu review |

## Temuan pada fixture develop (tidak diubah)

| Rujukan | Isi develop | Seharusnya | Catatan |
| --- | --- | --- | --- |
| `stock:UJI-STK-NEG-03` (metadata tanpa `cutoff_id`) | INVALID_FILE | INVALID_METADATA (PMD-07, efektif Sprint 5) | Implementasi PMD-07 belum ada di develop; oracle perlu mengikuti perubahan ini saat PMD-07 diterapkan |
| `commitment:UJI-COM-NEG-01` (CHANGE tanpa INITIAL) | INVALID_FILE | Belum diputuskan | Writer develop menolak dengan 409 `STATE_CONFLICT` saat commit (`domain-writers.ts`, `writeCommitment`); kode di katalog DOC-08 belum diputuskan |

## Cara memakai oracle nanti

Tes integrasi mengumpulkan observasi nyata (respons API, hitungan tabel sebelum/sesudah, outcome audit), lalu memanggil fungsi `judge*` yang sesuai. Hasil PASS/FAIL dicatat di DOC-13 beserta build, dataset, dan evidence. Oracle tidak menggantikan eksekusi.
