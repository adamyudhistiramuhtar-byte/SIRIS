# Frontend–Backend Integration Report — Phase 3

Tanggal: 12 Desember 2026
Baseline kode: `2426da8`; E2E commit: `6bffeb4`

## 1. Kesimpulan

Integrasi frontend–backend untuk jalur Sprint 4 **berfungsi end-to-end** pada lingkungan lokal
dengan data UJI: login 4 peran, navigasi berbasis matriks akses, penolakan URL langsung, alur
UC-01 (staging → validasi → preview → cancel), metrik, dan audit. Dibuktikan oleh browser E2E
nyata 11/11 PASS dan suite 487 lulus.

## 2. Peta layar → endpoint

| Layar | Endpoint utama | Status |
| --- | --- | --- |
| Login | `POST /auth/login`, `GET /auth/session`, `POST /auth/logout` | Terintegrasi |
| Beranda per peran | data ringkas + navigasi | Terintegrasi |
| Import stok (Purchasing) | `POST /imports`, `.../validation`, `GET .../preview`, `.../cancellation` | Terintegrasi (UJI) |
| Riwayat import | `GET /imports` | Terintegrasi |
| Import reference | `GET /imports` (read-only) | Terintegrasi |
| Metrik supplier | `GET /inbound/metrics` | Terintegrasi |
| Metrik persediaan | `GET /inventory/metrics` | Terintegrasi |
| Rekonsiliasi | `GET /inventory/reconciliation` | Terintegrasi (read-only) |
| Audit | `GET /audit/events` | Terintegrasi |
| Inventory reference | `GET /imports` | Terintegrasi (read-only) |

## 3. Otorisasi dua lapis

- **Frontend:** `shared/access/access-matrix.ts`, `navigation.ts`, `router/access-guard.ts`
  menyembunyikan menu dan memblokir URL langsung; diuji unit + E2E.
- **Backend:** route guard per peran; E2E memastikan penolakan tidak hanya kosmetik.

## 4. Bukti E2E (ringkas)

| Skenario | Hasil |
| --- | --- |
| Login 4 peran (Purchasing/Warehouse/Production/Management) | PASS |
| Navigasi sesuai peran | PASS |
| URL langsung terlarang → ditolak | PASS (4 peran) |
| UC-01 staging + validasi + preview + cancel | PASS |
| Metrik supplier/persediaan | PASS |
| Audit | PASS |
| Diagnostik | 0 page error, 0 failed request, 0 respons 5xx |

Detail: `BROWSER_E2E_REPORT.md`.

## 5. Keterbatasan

- Dijalankan pada server dev lokal (`:5173`/`:3001`), **bukan staging**.
- Tidak ada screenshot tersimpan (pengujian headless); bukti berupa assertion + JSON hasil.
- Beberapa halaman masih menampilkan empty state bila data UJI tidak ada; bukan kegagalan.
- Filter periode metrik/audit dan aktor audit belum tersedia di kontrak.

## 6. Status

`LOCAL_E2E_VERIFIED`, `STAGING_NOT_VERIFIED`.
