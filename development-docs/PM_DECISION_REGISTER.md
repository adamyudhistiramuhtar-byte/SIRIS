# Register Keputusan Produk — SIRIS

Terakhir diperbarui: 9 Desember 2026 (sesi terakhir)
Branch: `feature/adam-sprint4-vertical-integration`
HEAD sesi terakhir: `7f8555d` (orkestrasi commit domain fail-closed; ledger checksum; migrasi proposed)

Status keputusan: keputusan PM pada prompt terakhir menjadi baseline kerja.

## Keputusan PM terbaru (baseline kerja terkini)

| ID | Keputusan | Status implementasi | Catatan |
|---|---|---|---|
| PM-001 | Baseline migration diprioritaskan dari PR #71 pada `bbc66f2`. | DECIDED (baseline kerja). | Branch kerja ini mempertahankan rantai kanonik `001`–`009`; migration baru `010` ditulis ulang sebagai forward-only untuk idempotency. |
| PM-002 | Katalog audit canonical `import.*` dari jalur SRS-52/PR #22. | DECIDED; penulisan event diubah ke kanonik pada `080caf3`. | `import.stage`/`import.validate`/`import.cancel` ditulis untuk event baru; event `IMPORT_*` lama tetap dapat dibaca dan difilter. |
| PM-003 | API-01 idempotency untuk `import.stage` disetujui. | APPROVED; implementasi branch sesi ini (backend + frontend + migration 010 + tes). | Kontrak: header `Idempotency-Key`, UUID v4, replay -> HTTP 200, request baru -> HTTP 201, fingerprint beda -> HTTP 409 `IDEMPOTENCY_CONFLICT`. |
| PM-004 | API-04 status database legacy `VALIDATED` dipetahankan; domain/API memakai `PREVIEW_READY`. | DECIDED (baseline kerja). | Mapping `DB VALIDATED` <-> `Domain/API PREVIEW_READY` menjadi acuan. |
| PM-005 | API-05 pembatalan wajib `{ "reason": string }`. | DECIDED (baseline kerja). | Terimplementasi pada branch sesi sebelumnya (`INVALID_CANCELLATION_REQUEST`, audit `context_safe.reason`). |
| PM-006 | Owner-only commit tetap baseline; mode ACTUAL ditolak. | DECIDED (baseline kerja). | Re-check otorisasi transaksional `FOR SHARE` terimplementasi; ACTUAL tetap dinonaktifkan. |
| PM-007 | Preview/reference tetap `SOURCE_REQUIRED`. | DECIDED (baseline kerja). | Layar UC-16 tidak mengubah status ini. |

> **Catatan konflik Phase 7 (11 Desember 2026):** reviewer schema menyatakan
> keputusan PM 9 Desember memakai baseline PR #71 `bbc66f2` dan mewajibkan isi
> #77 ditulis ulang forward-only, sedangkan baris PM-001 di atas masih menyebut
> rantai `001`–`009` sebagai kanonik. Register ini **belum diubah secara
> sepihak**; perbedaan menunggu klarifikasi PM/schema owner dan dicatat pada
> `SPRINT4_PR71_SCHEMA_DECISION.md`.

## Catatan terminologi (perlu klarifikasi PM)

Dokumen `NEXT_TASKS.md` dan `IMPLEMENTATION_STATUS.md` sebelumnya menyebut
"PM-003 (domain commit)", sedangkan register ini menggunakan PM-003 untuk
idempotency API-01 yang sudah disetujui. Kedua hal tidak boleh dibingkai sebagai
satu keputusan. Sebelum ada penegasan PM, keputusan domain commit disebut
**DOMAIN-COMMIT (belum diberi ID final)** dan tidak diimplementasikan.

## Daftar keputusan sebelumnya yang masih terbuka

| ID | Judul | Status |
|---|---|---|
| PM-008 | Bukti stok (UC-11) | OPEN |
| PM-009 | Riwayat rekonsiliasi (UC-13) | OPEN |
| PM-010 | Otorisasi dan cutoff commit | OPEN |

## Catatan implementasi yang sedang berjalan tanpa menuntut keputusan PM

- Re-check otorisasi transaksional (`FOR SHARE`) sudah diterapkan pada staging create/validation/cancellation.
- Redaksi log error dan siklus sesi login sukses/kegagalan sudah diterapkan.
- Body pembatalan wajib `{ reason }` dan tercatat pada `context_safe`.
- Layar validasi UC-16 (`/imports/validation`) kini tersedia, berbasis endpoint staging UJI yang sudah ada, dan tidak menawarkan commit.
- Idempotency API-01 (`import.stage`) kini terimplementasi pada backend (migration `010_uji_idempotency_stage.sql`, idempotency-aware `createBatch`, `IDEMPOTENCY_CONFLICT`) dan frontend (key UUID v4 + header `Idempotency-Key`, conflict handling). Tes terfokus lulus.

Semua keputusan PM baru pada prompt terakhir menjadi baseline kerja. Kekurangan keputusan PM yang masih memblokir integrasi domain commit, bukti stok, dan riwayat rekonsiliasi tetap harus disampaikan secara eksplisit sebelum implementasi tersebut dianggap final.

## Persiapan keputusan DOMAIN-COMMIT (rekomendasi untuk PM)

Bukti dari DOC-07/DOC-08/DOC-09 dan migrasi `001`–`010`:

- Tabel target (`stock_snapshots`, `stock_lines`, `stock_support_rows`,
  `count_sessions`, `count_lines`, `inbound_references`, `commitment_events`,
  `receiving_events`) **hanya PROPOSED** di `07_DATABASE_DESIGN.md` dan **tidak
  dibuat** oleh migrasi mana pun. Menulis ke sana hari ini berarti membuat
  schema dan aturan bisnis baru tanpa dasar.
- Kolom yang boleh ditulis masih PROPOSED, termasuk `committed_at` yang tidak
  ada di `import_batches`. DTO commit (`preview_fingerprint`,
  `acknowledged_warnings`, `committed_count`) juga PROPOSED
  (`09_API_SPECIFICATION.md:3153-3193`).
- Ownership: `created_by` sebagai owner, pengecekan ulang peran/gudang/mode di
  dalam transaksi, non-owner 404 dan audit `DENIED` (PM-006,
  `MATRIK_PERMUTASI_SRS-36.md:316,321-338`).
- Boundary transaksi: kunci batch + reservation idempotency, cek fingerprint,
  cek cutoff `FOR SHARE`, tulis domain + lineage + audit, tandai COMMITTED,
  simpan respons idempotency dalam satu transaksi; rollback dan audit FAILURE
  di transaksi terpisah (`07_DATABASE_DESIGN.md:575-579`,
  `08_DATA_CONTRACT_IMPORT_SPECIFICATION.md:169-173`).
- Cutoff: `cutoff-lock.ts` sudah tersedia(`FOR SHARE`, warehouse/mode/status
  SIMULATED), tetapi belum dipanggil writer mana pun karena writer belum ada.
- Audit: aksi kanonik `import.commit` sesuai katalog #22; histori `IMPORT_*`
  dipertahankan.
- Replay: state `COMMITTED` + retry identik mengembalikan hasil lama; key sama
  dengan payload beda 409; rollback juga membatalkan reservation.

Opsi: (A) tunda writer sampai kontrak dan schema disetujui — **rekomendasi**;
(B) migrasi forward-only `011+` membuat tabel PROPOSED lalu writer — berisiko
karena CF/OD masih terbuka; (C) hanya menandai `COMMITTED` tanpa baris domain —
ditolak karena melanggar BR-IMP-03/04; (D) memakai skema baseline PR #71 —
butuh rekonsiliasi nomor/DDL terlebih dahulu.

Enam penolakan bisnis SRS-52 (`IDEMPOTENCY_CONFLICT`, `PREVIEW_CHANGED`,
`PREVIEW_EXPIRED`, `STATE_CONFLICT`, `WARNING_ACKNOWLEDGEMENT_OPEN`,
`MODE_NOT_ENABLED`) pada sumber #22 sengaja **tanpa `reason_code`** karena
tidak ada padanan tepat di allowlist. Menambahnya sebagai reason code baru
memerlukan keputusan perubahan allowlist #22; tidak saya lakukan sepihak.

## Paket keputusan DOMAIN-COMMIT per kind (disiapkan, belum diputuskan)

Matriks lengkap ada di `IMPLEMENTATION_STATUS.md`. Ringkasan: kelima kind
(EXPECTED/COMMITMENT/RECEIVING/STOCK/COUNT) memiliki tabel target PROPOSED yang
**tidak dibuat** migrasi `001`–`010`; business key dan field sudah dispesifikasi
di DOC-07/DOC-08 tetapi CF/OD masih terbuka. Rekomendasi: **fail-closed** untuk
semua kind — tidak ada writer, tidak ada penandaan COMMITTED tanpa baris domain
yang benar-benar tersimpan, dan tidak ada `proposed/012` yang diterapkan otomatis.
Cutoff `FOR SHARE`, audit `import.commit`, owner-only, dan replay identik sudah
siap sebagai boundary tetapi tidak diaktifkan sebelum keputusan PM.

## Keputusan terfokus yang masih diperlukan per kind (DOMAIN-COMMIT)

| Kind | Pertanyaan tepat untuk PM | Opsi | Rekomendasi | Konsekuensi teknis | Sumber |
|---|---|---|---|---|---|
| EXPECTED | Apakah `inbound_references` dan aturan kuantitas `expected_quantity >=0` vs `>0` disetujui? | (1) setujui CF-06 + tabel DOC-07; (2) tunda | Tunda | Tanpa keputusan, writer `SOURCE_REQUIRED`; tidak ada duplikat `source_ref` yang dibuat | `07_DATABASE_DESIGN.md:315-336,602`; `08_DATA_CONTRACT_IMPORT_SPECIFICATION.md:77-86`; `00_MASTER_DOCUMENTATION_INDEX.md:229` |
| COMMITMENT | Apakah urutan event INITIAL/CHANGE, `recorded_at`, dan `inbound_id` wajib disetujui? | (1) setujui skema + aturan urutan; (2) tunda | Tunda | Tidak ada event CHANGE sintetis; `inbound_references` harus benar-benar COMMITTED lebih dulu | `07_DATABASE_DESIGN.md:338-356,603`; `08_DATA_CONTRACT_IMPORT_SPECIFICATION.md:90-98` |
| RECEIVING | Apakah aturan closing OD-06 dan koreksi negatif disetujui? | (1) setujui OD-06; (2) tunda | Tunda | `is_closing` tidak boleh dibuat tanpa bukti; tidak ada mutasi pasca-closing | `07_DATABASE_DESIGN.md:358-377`; `08_DATA_CONTRACT_IMPORT_SPECIFICATION.md:102-112`; `NEXT_TASKS.md:40` |
| STOCK | Apakah `stock_snapshots`/`stock_lines`/`stock_support_rows`, presisi, multi-UOM, dan CF-04 disetujui? | (1) migrasi forward-only `011+` + writer; (2) tunda | Tunda | `cutoff-lock` siap tetapi tidak boleh menulis; `system_quantity` hanya dari QTY AKHIR | `07_DATABASE_DESIGN.md:400-451,600-604`; `08_DATA_CONTRACT_IMPORT_SPECIFICATION.md:116-124`; `MIGRASI_DATABASE_SRS-44.md:72` |
| COUNT | Apakah SRS-27 `count_sessions`/`count_lines`, `LockedBatch.cutoff_id`, dan duplikat material+UOM disetujui? | (1) setujui kontrak SRS-27 + nomor migrasi akhir; (2) tunda | Tunda | Tidak ada count line tanpa `is_counted` eksplisit; tidak ada `010` reserved yang dipakai sepihak | `07_DATABASE_DESIGN.md:453-487`; `SRS-27` ref `origin/feature/SRS-27-count-commit-writer`; `PM_DECISION_REGISTER.md:27` |

Enam kode penolakan bisnis #22 sudah diambil persis dari
`origin/feature/SRS-52-commit-idempotency-fase-b:development-docs/SERAH_TERIMA_PERSISTENCE_SRS-52.md:211-214`
yaitu `IDEMPOTENCY_CONFLICT`, `PREVIEW_CHANGED`, `PREVIEW_EXPIRED`,
`STATE_CONFLICT`, `WARNING_ACKNOWLEDGEMENT_OPEN`, `MODE_NOT_ENABLED`. Sumber
yang sama menyatakan kode-kode ini sengaja **tanpa `reason_code`** karena tidak
ada padanan di allowlist #22. Review independen dari schema owner #22 masih
diperlukan sebelum allowlist diubah; tidak ada kode baru yang saya tambahkan.

## Keputusan PM 12 Desember 2026 (deadline code complete)

Keputusan pada prompt PM tanggal 12 Desember 2026 menjadi baseline kerja dan
tidak ditanyakan ulang:

| ID | Keputusan | Status implementasi |
|---|---|---|
| PMD-11 (dibalik) | Aktifkan 5 domain writer + route commit, mode UJI. | `IMPLEMENTED_PENDING_PG`: writer `EXPECTED/COMMITMENT/RECEIVING/STOCK/COUNT` di `domain-writers.ts`, route `POST /imports/{batchId}/commit`, migrasi `012`. |
| PMD-12 (dibalik) | UC-11 dan UC-13 dikerjakan hari ini. | `IMPLEMENTED_PENDING_PG`: migrasi `013` (run/line rekonsiliasi + evidence), API-13/14/15; unggah evidence belum dibuat. |
| Kontrak PROPOSED DOC-09 | Dianggap final untuk sprint ini. | `DECIDED`; implementasi mengikuti DOC-09 API-04/09/13/14/15. |
| PMD-07/08 | Diterapkan sekarang. | `IMPLEMENTED_PENDING_PG`: cutoff STOCK/COUNT memakai `CUTOFF_UNVERIFIED`; duplikat COUNT ditolak `STATE_CONFLICT`. |
| Sumber belum ada (mis. WO) | Fixture UJI berlabel `CANDIDATE`. | `DECIDED`; UC-06 tetap `SOURCE_REQUIRED` tanpa data karangan. |
| ACTUAL | Tetap nonaktif. | `DECIDED`; seluruh route baru menolak ACTUAL `422 MODE_NOT_ENABLED`. |
| Baseline requirement | 16 UC / 29 FR / 14 NFR tidak berubah. | `DECIDED`; tidak ada requirement baru. |

Batas verifikasi: seluruh status di atas **belum** diverifikasi PostgreSQL pada
sesi ini (`SIRIS_RUN_DESTRUCTIVE_MIGRATION_TESTS`/DB tidak tersedia). Bukti yang
ada adalah unit test, typecheck, lint, dan build.

## Catatan siklus implementasi 10 Desember 2026

Tidak ada keputusan PM baru yang ditetapkan pada siklus ini. Pekerjaan yang
dilakukan hanya integrasi teknis yang tidak mengubah aturan bisnis:

- Pemilih gudang aktif memakai assignment sesi yang sudah ada (`user_warehouses`).
- Sanitasi redirect login dan penanganan 401 tidak mengubah matriks izin.
- Resume batch hanya membaca ulang batch milik akun pada gudang aktif.
- Filter audit legacy `IMPORT_COMMITTED` hanya menampilkan nilai historis.

Keputusan per-kind dan allowlist #22 pada bagian sebelumnya tetap terbuka.
