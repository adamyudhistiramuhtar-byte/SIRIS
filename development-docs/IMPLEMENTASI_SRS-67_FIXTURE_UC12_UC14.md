# Implementasi SRS-67: Layar UC-12 dan UC-14 dengan Fixture SIMULATED

Status: PROPOSED. Data: SIMULATED, mode UJI. Bukan data backend dan bukan bukti persistence atau integrasi.

## Sumber

| Sumber | Commit | Status |
| --- | --- | --- |
| PR #59, fixture dan DTO layar rekonsiliasi (SRS-86) | `75c5ee3` | Draft |
| PR #60, fixture dan DTO layar metrik persediaan (SRS-32) | `bffb273` | Draft |

Kedua commit digabungkan ke branch ini sebagai kandidat dengan SHA sumber dicatat. Setelah PR tersebut merge ke develop, penggabungan ini tidak perlu diulang. Pada `packages/contracts/src/index.ts` kedua export baru dipertahankan bersama tiga export yang sudah ada.

## Isi

| Berkas | Fungsi |
| --- | --- |
| `apps/web/src/shared/reconciliation/reconciliation-screen.ts` | Pemetaan murni RunDetail ke baris tampilan, label status, pesan penolakan konteks |
| `apps/web/src/shared/inventory-metrics/inventory-metrics-screen.ts` | Pemetaan murni hasil metrik ke kelompok tampilan, teks rasio |
| `apps/web/src/pages/inventory/ReconciliationPage.vue` | Halaman UC-12 (hanya lihat), memakai `ModuleStatusPage` untuk state, role, dan label sumber data |
| `apps/web/src/pages/inventory/InventoryMetricsPage.vue` | Halaman UC-14 (hanya lihat), memakai `ModuleStatusPage` |
| `apps/web/src/router/index.ts` | Route UC-12 dan UC-14 memakai halaman di atas |
| `apps/web/src/tests/*` | Tes pemetaan dan tes halaman (`reconciliation-screen`, `inventory-metrics-screen`, `fixture-screens-pages`) |

## Aturan tampilan yang dijaga

- Label sumber data "SIMULATED, bukan data backend" dan banner data simulasi selalu tampil.
- Tidak ada tombol aksi. Halaman tidak membuat run dan tidak mengubah data.
- UC-12: selisih hanya ada pada status Sesuai dan Selisih; status lain "Tidak dihitung", tidak pernah 0. Fisik 0 yang dihitung adalah angka sah, berbeda dari Belum dihitung. Penolakan konteks menolak seluruh run tanpa baris parsial. Run kosong tampil kosong, bukan error.
- UC-14: AMBIGUOUS_ORDER tidak memilih run terbaru dan tidak menampilkan angka. "Data tidak cukup" bukan 0%, sedangkan percent 0 adalah angka sah. Persen tidak dibulatkan.
- Fixture tidak difilter menurut gudang aktif sesi. Hal ini dinyatakan pada halaman.

## Masih OPEN

- Envelope respons `data`/`meta` (api.ts) dibanding contoh DOC-09 tanpa envelope.
- RunDetail DOC-09 belum memuat konteks run (gudang, mode, cutoff, versi aturan), sehingga konteks itu belum ditampilkan (SRS-58).
- Bentuk hasil metrik belum sama dengan DOC-09 `InventoryMetric` (API-16); pemetaannya menunggu keputusan Adam.
- Aturan pembulatan persen, mekanisme `commit_order`, I-REPEAT dan definisi periode.
- `TRANSACTION_OUTCOME_UNKNOWN`, `METRICS_SOURCE_UNAVAILABLE`, dan `METRICS_SOURCE_INCONSISTENT` belum ada di katalog DOC-08 (PLACEHOLDER).

## Tidak dijalankan (NOT RUN)

Integrasi API, sesi, dan database nyata; otorisasi sisi server; pemeriksaan responsive. Tidak ada pengganti data backend dari fixture.
