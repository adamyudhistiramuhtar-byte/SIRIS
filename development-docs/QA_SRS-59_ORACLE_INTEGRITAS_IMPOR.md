# Persiapan QA SRS-59: Oracle dan Fixture Integritas Lima Impor

Status: PROPOSED. Data: SIMULATED, mode UJI. Basis: develop `19ed06a` (diperbarui 13 Desember 2026; versi awal 26 November 2026 berbasis `0ff9e4a`, cabang PR #62 `437f56f`).

Dokumen ini menyiapkan oracle dan matriks kasus untuk DOC-13 PVT-01/02/03/04/11/12/15/17/22. **Hasil PASS dan FAIL hanya ada untuk PVT yang tercantum di tabel "Eksekusi PVT di PostgreSQL"**, dari run CI #256 (SHA `28a7b84`). Kasus lain tetap NOT RUN. Di luar itu, PVT-17 langkah 2 dijalankan di engine tanpa database dan hanya mencakup sebagian kasus.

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

Semua pemeriksaan di atas dijalankan lokal tanpa database (Node v24.18.0, 13 Desember 2026). CI pada cabang ini: workflow `repository-checks.yml` tidak terpicu otomatis untuk PR #90 (base `test/SRS-59-oracle-develop`), karena pemicunya hanya PR ke `develop`, `main`, dan `feature/adam-sprint4-vertical-integration`. Workflow lalu dijalankan manual (`workflow_dispatch`) atas izin pemilik cabang: **run #256** pada SHA `28a7b84`, job `repository-checks` success dan `application-ci` success (705 tes pass, termasuk 6 tes `srs59-pvt.postgres.test.ts` yang berjalan, bukan dilewati). Baris di atas yang menyebut "dijalankan lokal" tetap berlaku untuk pemeriksaan non-database.

## Eksekusi PVT di PostgreSQL

Berkas `tests/integration/srs59-pvt.postgres.test.ts` (opt-in `SIRIS_RUN_PG_IMPORT_TESTS=true`) menjalankan skenario berikut terhadap PostgreSQL dan menilai observasinya dengan fungsi judge* di `integrity-oracle.ts`. Verdict di bawah disalin dari baris log `SRS59-PVT` pada run #256 (SHA `28a7b84`). Tes merekam perilaku nyata develop; verdict FAIL oracle adalah data untuk keputusan, bukan tes yang gagal.

| PVT | Jenis | Observasi di run #256 | Verdict oracle |
| --- | --- | --- | --- |
| PVT-03 | EXPECTED | Kontrak BR-IMP-04 (klarifikasi 13 Des 2026, disampaikan Adam kepada Amel, menunggu konfirmasi tertulis): batch kedua identik ditolak 409 `STATE_CONFLICT` dengan body `duplicate: true` dan `existing_batch_id` batch pertama (hanya bila dalam cakupan akses pemanggil), domain tidak bertambah, batch tetap VALIDATED, audit FAILURE | Run #263 pada `e8fd0b5`: **PASS**. Batch kedua ditolak 409 `STATE_CONFLICT`, tidak ada domain bertambah, body memuat `duplicate: true` dan `existing_batch_id` batch pertama (batch pertama dalam cakupan akses pemanggil). Sebelumnya run #256: FAIL ("batch identik tidak dikenali sebagai hasil lama") |
| PVT-03 | COMMITMENT | Sama seperti EXPECTED | Run #263 pada `e8fd0b5`: **PASS**, sama seperti EXPECTED. Sebelumnya run #256: FAIL |
| PVT-03 | RECEIVING | Batch kedua identik ditolak 409 `STATE_CONFLICT`, domain tidak bertambah, batch tetap VALIDATED, audit FAILURE | Run #263 pada `e8fd0b5`: **FAIL** ("batch identik tidak dikenali sebagai hasil lama"). Batch kedua tetap ditolak 409 `STATE_CONFLICT` tanpa domain bertambah, tetapi ditolak lebih dulu oleh pengecekan "inbound sudah ditutup" (OD-06) sebelum INSERT, sehingga jalur duplikasi tidak tercapai dan body tidak memuat penanda duplikasi. Perilaku itu tidak diubah. Sebelumnya run #256: FAIL |
| PVT-04 | EXPECTED | TTL 5 detik lewat env: commit sebelum TTL 200; commit setelah TTL 410 `PREVIEW_EXPIRED` tanpa domain, batch tetap VALIDATED | **FAIL**: "tidak ada percobaan tepat pada batas TTL". Syarat ini tidak dapat dibuat dari luar karena jam yang dipakai jam database; syarat sebelum/sesudah TTL terpenuhi. Batas tepat TTL dicatat NOT RUN. Klasifikasi: sebelum TTL 200 dan sesudah TTL 410 tanpa domain; FAIL hanya karena syarat percobaan tepat di batas TTL tidak dapat dibuat (jam database), keterbatasan uji bukan kegagalan perilaku |
| PVT-11 | EXPECTED | Fault setelah INSERT pertama: domain tidak bertambah, batch tetap VALIDATED, audit FAILURE, tanpa SUCCESS | **PASS** (run #256, `28a7b84`) |
| PVT-11 | COMMITMENT | Sama | **PASS** (run #256, `28a7b84`) |
| PVT-11 | RECEIVING | Sama | **PASS** (run #256, `28a7b84`) |
| PVT-11 | STOCK | Sama | **PASS** (run #256, `28a7b84`) |
| PVT-11 | COUNT | Sama | **PASS** (run #256, `28a7b84`) |
| PVT-12 | EXPECTED | Dua commit bersamaan dengan key sama: satu hasil; retry menerima batch yang sama; payload berubah 409 `IDEMPOTENCY_CONFLICT`; satu audit SUCCESS | **PASS** (run #256, `28a7b84`) |
| PVT-15 | EXPECTED | Fingerprint tidak cocok: 409 `PREVIEW_CHANGED`, tanpa domain | **PASS** (run #256, `28a7b84`) untuk varian fingerprint tidak cocok; varian perubahan metadata batch NOT RUN |
| PVT-22 | EXPECTED | MANAGEMENT tanpa assignment, PURCHASING gudang lain (commit dan baca preview), WAREHOUSE bukan pemilik: semua 403/404, tanpa kebocoran penanda, tanpa domain | **PASS** (run #256, `28a7b84`) |

Catatan cakupan PVT-11: fault disuntikkan lewat parameter `writers` di `commitDomainBatch`, sehingga status HTTP dipetakan dari error yang dilempar (500, `TRANSACTION_FAILED`), bukan dibaca dari respons HTTP.

Kasus yang tidak dicakup tes ini dan alasannya:

| Kasus | Alasan |
| --- | --- |
| PVT-01, PVT-02 | Tidak termasuk lingkup tugas eksekusi ini |
| PVT-03 STOCK dan COUNT | NOT RUN: tetap SOURCE REQUIRED dan BLOCKED (lihat tabel PVT-03 per jenis) |
| PVT-04, PVT-12, PVT-15, PVT-22 untuk COMMITMENT, RECEIVING, STOCK, COUNT | NOT RUN: belum ditulis; alur commit sama, tetapi tidak dijalankan |
| PVT-04 percobaan tepat pada batas TTL | NOT RUN: jam yang dipakai adalah jam database |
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
| EXPECTED | Validasi: `DUPLICATE_SOURCE` WARNING untuk duplikat dalam satu file. Commit: UNIQUE `uq_inbound_references_source` (012) menolak batch kedua sebagai 409 `STATE_CONFLICT` | PASS (Run #263 pada `e8fd0b5`) |
| COMMITMENT | Validasi: `DUPLICATE_SOURCE` WARNING tidak memblokir, `diagnosticOrigin` `CURRENT_BATCH` dan `COMMITTED_SNAPSHOT` (`validation-service.ts`). Commit: UNIQUE `uq_commitment_events_source` (012) → 409 `STATE_CONFLICT` | PASS (Run #263 pada `e8fd0b5`) |
| RECEIVING | Validasi: `DUPLICATE_SOURCE` WARNING untuk duplikat dalam satu file. Commit: UNIQUE `uq_receiving_events_source` (012) → 409 `STATE_CONFLICT` | FAIL (Run #263 pada `e8fd0b5`): ditolak lebih dulu oleh pengecekan inbound sudah ditutup (OD-06), jalur duplikasi tidak tercapai |
| STOCK | Hanya duplikat dalam satu file; UNIQUE `stock_snapshots` per batch | NOT RUN. SOURCE REQUIRED: sah tidaknya beberapa snapshot per cutoff masih OPEN DECISION (OD-05/OD-06, dokumen SRS-38 §8) |
| COUNT | Hanya duplikat dalam satu file; UNIQUE `count_sessions` per batch | NOT RUN. BLOCKED: PMD-08 (business key COUNT belum disetujui) |

Untuk EXPECTED, COMMITMENT, dan RECEIVING, kode yang diharapkan matriks (`DUPLICATE_SOURCE`) berbeda dari perilaku develop (`STATE_CONFLICT` saat commit). Klarifikasi BR-IMP-04 (13 Des 2026) menetapkan kode tetap `STATE_CONFLICT` dengan penanda `duplicate: true` dan `existing_batch_id`. Ekspektasi `DUPLICATE_SOURCE` di fixture `database/fixtures/uji/srs59-integrity-cases.proposed-0.1.json` sudah usang; fixture tidak diubah di cabang ini dan akan diselaraskan nanti setelah ada izin mengubah fixture. Cakupan akses untuk `existing_batch_id` mengikuti otorisasi batch di repo (`findOwnedBatch`): batch lama dibuat oleh aktor yang sama, gudangnya termasuk penugasan aktor, dan jenisnya sama.

## Lingkup usulan "dinyatakan selesai" untuk Sprint 5

| Kategori | Kasus |
| --- | --- |
| Dijalankan untuk lima jenis (run #256) | PVT-11 |
| Dijalankan hanya untuk EXPECTED (run #256) | PVT-04, PVT-12, PVT-15 (varian fingerprint), PVT-22 |
| Dijalankan ulang setelah kontrak BR-IMP-04 (run #263 pada `e8fd0b5`) | PVT-03 EXPECTED dan COMMITMENT PASS; PVT-03 RECEIVING FAIL (OD-06) |
| NOT RUN | PVT-01, PVT-02, PVT-17 (langkah 2 hanya dijalankan di engine tanpa database); PVT-04, PVT-12, PVT-15, PVT-22 untuk COMMITMENT, RECEIVING, STOCK, COUNT |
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
