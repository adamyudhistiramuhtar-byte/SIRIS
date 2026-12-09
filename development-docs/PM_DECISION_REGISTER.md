# Register Keputusan Produk — SIRIS

Terakhir diperbarui: 9 Desember 2026 (sesi terakhir)
Branch: `feature/adam-sprint4-vertical-integration`
HEAD sesi terakhir: `080caf3` (implementasi API-01, API-04, API-05, cutoff lock, katalog audit kanonik)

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
