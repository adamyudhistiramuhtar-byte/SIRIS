# Register Keputusan Produk — SIRIS

Terakhir diperbarui: 9 Desember 2026
Branch: `feature/adam-sprint4-vertical-integration`
Status keputusan: **perlu konfirmasi Adam (Product Owner) sebelum finalisasi implementasi**

Dokumen ini mempertahankan keputusan PM yang belum diambil. Semua keputusan di bawah ini
merupakan keputusan yang diperlukan oleh arsitektur atau kontrak yang belum disepakati;
keputusan bernilai PM wajib diberikan oleh Adam sebelum implementasi tersebut dianggap final.

## Daftar keputusan

| ID | Judul | Terkait | Status saat ini |
|---|---|---|---|
| PM-001 | Migrasi dan baseline skema audit | SRS-44/SRS-49/PR #71 | **OPEN** — migrasi kanonik 001–009 dipertahankan pada branch ini; keputusan audit baseline perlu Adam |
| PM-002 | API-01 request key / idempotency | SRS-52/PR #17 | **OPEN** — mitigasi sementara PR #17 dipertahankan; kontrak permanen menunggu persetujuan Adam |
| PM-003 | API-04 domain commit | SRS-52/PR #71 | **OPEN** — domain writer commit dan tabel target belum ada pada migrasi aktif |
| PM-004 | API-05 pembatalan dan reason | DOC-09/SRS-52 | **OPEN** — `{ reason }` kini diterima pada implementation branch ini; perilaku repeat cancellation perlu konfirmasi PM |
| PM-005 | Siklus hidup batch (STAGED vs VALIDATED) | DOC-08/DOC-09/SRS-52 | **OPEN** — implementation branch mempertahankan `STAGED`; `VALIDATED` belum dipakai sebagai status operasi pada flow aktif |
| PM-006 | Dependensi UC-04/UC-05 | OD-06/CF-06 | **OPEN** — aturan delay/mismatch dan prioritas notifikasi belum final |
| PM-007 | Sumber referensi Work Order | SRS-34/UC-06 | **OPEN** — sumber materi WO belum tersedia |
| PM-008 | Bukti stok (UC-11) | DOC-07/SRS-52 | **OPEN** — skema, penyimpanan, dan izin bukti belum disetujui |
| PM-009 | Riwayat rekonsiliasi (UC-13) | D-05/D-06 | **OPEN** — persistensi run/line dan kebijakan latest run belum diputuskan |
| PM-010 | Otorisasi dan cutoff commit | SRS-36/SRS-47/48 | **OPEN** — kebijakan owner-only, re-check `FOR SHARE`, dan cutoff re-check pada commit perlu keputusan final |

## Catatan implementasi yang sedang berjalan tanpa menuntut keputusan PM

- Re-check otorisasi transaksional (`FOR SHARE`) sudah diterapkan pada staging
  create/validation/cancellation pada `apps/api/src/modules/imports/*`.
- Redaksi log error dan siklus sesi login sukses/kegagalan sudah diterapkan.
- Body pembatalan wajib `{ reason }` dan tercatat pada `context_safe`.
- Layar validasi UC-16 (`/imports/validation`) kini tersedia, berbasis endpoint
  staging UJI yang sudah ada, dan tidak menawarkan commit.

Semua item di atas tetap membutuhkan persetujuan Adam sebelum menjadi baseline final.
