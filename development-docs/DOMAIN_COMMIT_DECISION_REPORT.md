# Domain Commit Decision Report — Phase 3

Tanggal: 12 Desember 2026
Baseline kode: `2426da8`

## 1. Kesimpulan

Domain commit **tetap nonaktif**. Tidak ada perubahan yang mengaktifkan writer, ACTUAL, atau
menambah reason code. Keputusan PMD-11 masih ditunda; perilaku saat ini adalah fail-closed yang
benar.

## 2. Kondisi implementasi

| Komponen | Kondisi | Bukti |
| --- | --- | --- |
| `domain-commit.ts` | Orkestrasi satu transaksi (lock, recheck, cutoff, audit, rollback) | `apps/api/src/modules/imports/domain-commit.ts` |
| Lima writer (`EXPECTED`, `COMMITMENT`, `RECEIVING`, `STOCK`, `COUNT`) | `SOURCE_REQUIRED` (fail-closed) | `domain-commit.test.ts` (11 tes) |
| Tabel target domain | Tidak ada di migrasi `001`–`010` | `07_DATABASE_DESIGN.md`; migrasi |
| Route commit | Tidak ada | route API |
| Mode ACTUAL | Nonaktif | `001` CHECK + konfigurasi |
| Cutoff lock | Siap dipakai, belum dipanggil writer | `cutoff-lock.ts` |

## 3. Keputusan yang masih diperlukan (PM)

1. Schema/tabel target per kind dan ownership migrasi.
2. DTO commit, aturan duplicate/replay, dan otorisasi final.
3. OD-05/OD-06/CF-04/CF-06 (qty, closing, cutoff) untuk EXPECTED/COMMITMENT/RECEIVING/STOCK/COUNT.
4. Kebijakan retensi idempotency (OD-08).
5. Enam kode penolakan bisnis #22:
   `IDEMPOTENCY_CONFLICT`, `PREVIEW_CHANGED`, `PREVIEW_EXPIRED`, `STATE_CONFLICT`,
   `WARNING_ACKNOWLEDGEMENT_OPEN`, `MODE_NOT_ENABLED` — saat ini sengaja tanpa `reason_code`
   karena tidak ada padanan di allowlist.
6. Review schema owner #22 sebelum mengubah allowlist.

## 4. Yang tidak dilakukan

- Tidak menambah `reason_code` baru secara sepihak.
- Tidak membuat tabel domain atau writer aktif.
- Tidak mengaktifkan ACTUAL.
- Tidak menulis data domain fiktif untuk "menyelesaikan" alur.

## 5. Acceptance criteria untuk aktivasi

- Keputusan PM per kind tercatat dan disetujui.
- Migrasi forward-only target domain disetujui & diuji pada DB isolasi.
- Writer diaktifkan dengan transaksi, idempotency, cutoff, audit, otorisasi; test normal/denied/
  rollback/replay lulus.
- Tidak ada jalur ACTUAL tanpa sumber otoritatif.
