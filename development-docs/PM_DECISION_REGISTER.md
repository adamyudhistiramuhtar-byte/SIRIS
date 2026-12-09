# Register Keputusan Produk — SIRIS

Terakhir diperbarui: 9 Desember 2026 (sesi terakhir)
Branch: `feature/adam-sprint4-vertical-integration`
HEAD sesi terakhir: `1889d81` (sesi ini menambah implementasi API-01 idempotency)

Status keputusan: keputusan PM pada prompt terakhir menjadi baseline kerja.

## Keputusan PM terbaru (baseline kerja terkini)

| ID | Keputusan | Status implementasi | Catatan |
|---|---|---|---|
| PM-001 | Baseline migration diprioritaskan dari PR #71 pada `bbc66f2`. | DECIDED (baseline kerja). | Branch kerja ini mempertahankan rantai kanonik `001`–`009`; migration baru `010` ditulis ulang sebagai forward-only untuk idempotency. |
| PM-002 | Katalog audit canonical `import.*` dari jalur SRS-52/PR #22. | DECIDED (baseline kerja). | Implementasi event stage sekarang memakai `import.stage` via `idempotency_records`; konflik fingerprint -> `IDEMPOTENCY_CONFLICT`. |
| PM-003 | API-01 idempotency untuk `import.stage` disetujui. | APPROVED; implementasi branch sesi ini (backend + frontend + migration 010 + tes). | Kontrak: header `Idempotency-Key`, UUID v4, replay -> HTTP 200, request baru -> HTTP 201, fingerprint beda -> HTTP 409 `IDEMPOTENCY_CONFLICT`. |
| PM-004 | API-04 status database legacy `VALIDATED` dipetahankan; domain/API memakai `PREVIEW_READY`. | DECIDED (baseline kerja). | Mapping `DB VALIDATED` <-> `Domain/API PREVIEW_READY` menjadi acuan. |
| PM-005 | API-05 pembatalan wajib `{ "reason": string }`. | DECIDED (baseline kerja). | Terimplementasi pada branch sesi sebelumnya (`INVALID_CANCELLATION_REQUEST`, audit `context_safe.reason`). |
| PM-006 | Owner-only commit tetap baseline; mode ACTUAL ditolak. | DECIDED (baseline kerja). | Re-check otorisasi transaksional `FOR SHARE` terimplementasi; ACTUAL tetap dinonaktifkan. |
| PM-007 | Preview/reference tetap `SOURCE_REQUIRED`. | DECIDED (baseline kerja). | Layar UC-16 tidak mengubah status ini. |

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
