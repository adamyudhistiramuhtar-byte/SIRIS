# API Dependency Completion Report — Phase 3

Tanggal: 12 Desember 2026
Baseline kode: `2426da8`

## 1. Kesimpulan

API-09, API-13, API-14, dan API-15 **tidak diimplementasikan** karena kontraknya masih `PROPOSED`
dan tabel targetnya tidak ada pada migrasi `001`–`010`. Implementasi akan memerlukan keputusan
bisnis/skema yang belum disetujui. Ini keputusan engineering yang disengaja, bukan pekerjaan yang
terlewat.

## 2. Status per API

| API | Endpoint | Status kontrak | Tabel target | Route | Keputusan yang kurang |
| --- | --- | --- | --- | --- | --- |
| API-09 | `GET /inbound/history` | PROPOSED | `inbound_references`, `commitment_events`, `receiving_events` | tidak ada | Kontrak final, sumber event historis, pagination/filter final |
| API-13 | `POST /inventory/reconciliations` | PROPOSED | `reconciliation_runs`, `reconciliation_lines` | tidak ada | D-05/D-06 (skema run/line, latest run) |
| API-14 | `GET /inventory/reconciliations/{run_id}` | PROPOSED | sama | tidak ada | Semantik immutable run, tie-break |
| API-15 | `GET /inventory/reconciliations` | PROPOSED | sama | tidak ada | Filter periode, latest-run, tie-break |

Bukti: `development-docs/09_API_SPECIFICATION.md` L225-340 (Status: "PROPOSED; belum
diimplementasikan"); `IMPLEMENTATION_STATUS.md` L18/L20/L55; tidak ada tabel target di
`database/migrations/001_initial_schema.sql`.

## 3. Mengapa tidak membuat implementasi sementara

- endpoint akan mengembalikan data fiktif atau kosong yang menyamar sebagai fitur selesai;
- skema tabel baru tanpa persetujuan melanggar kontrol migrasi;
- formula I-VAR/latest-run/tie-break tidak boleh dikarang;
- `SOURCE_REQUIRED`/fail-closed adalah perilaku yang benar sampai sumber dan kontrak final.

## 4. Yang tersedia dan terverifikasi

| Kapabilitas | Endpoint | Bukti |
| --- | --- | --- |
| Riwayat batch impor UJI | `GET /imports` | unit + E2E |
| Staging/validasi/preview/cancel | `POST /imports`, `.../validation`, `GET .../preview`, `.../cancellation` | unit + PG opt-in + E2E |
| Metrik supplier | `GET /inbound/metrics` | unit + E2E |
| Metrik persediaan | `GET /inventory/metrics` | unit + E2E |
| Rekonsiliasi baca-saja | `GET /inventory/reconciliation` | unit + E2E |
| Audit | `GET /audit/events` | unit + E2E |

## 5. Celah kontrak yang tercatat

- Filter periode metrik tidak ada di implementasi (`metrics.routes` hanya `warehouse_id`).
- Filter periode/aktor audit tidak ada (aktor belum dimodelkan pada kontrak).
- DOC-09 API-20 menyebut `GET /audit` + `mode/cursor/sort`; implementasi `GET /audit/events` +
  `limit/offset`. Perlu keputusan API owner.

## 6. Rencana setelah keputusan tersedia

1. Finalkan kontrak + skema (forward-only) untuk API-09 dan API-13/14/15.
2. Implementasi endpoint dengan otorisasi, pagination, filter, dan error mapping.
3. Test: normal, empty, invalid filter, unauthorized, multiple runs, duplicate cutoff, tie-break,
   missing source.
4. Ganti data fixture UC-07 dan aktifkan UC-13 hanya setelah endpoint nyata lulus.
