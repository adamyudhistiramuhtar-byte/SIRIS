# Daftar Tugas Berikutnya — SIRIS

Terakhir diperbarui: 9 Desember 2026

## Tugas independen yang sedang dikerjakan

1. UC-16 bukan layar/route/menu; validasi dijalankan internal melalui alur impor berizin
   (API-02 `POST /imports/{batch_id}/validation` + `GET /imports/{batch_id}/preview`). Tidak ada
   `ImportValidationPage.vue` maupun route `/imports/validation`. Status: diselaraskan dengan
   acceptance PRD "tidak ada navigasi UC-16", `design.md` L232/L1529, dan MATRIK SRS-36 §6.2.
2. API-01 idempotency `import.stage` (migration `010`, backend idempotency-aware staging,
   frontend key UUID v4 + conflict handling, tes). Status: **selesai pada sesi terakhir ini**.

## Tugas yang menunggu keputusan PM

1. Domain commit API-04 (DOMAIN-COMMIT, belum diberi ID final) — menunggu kontrak dan schema target.
2. Katalog aksi audit kanonik `import.*` dan enam kode penolakan bisnis #22.

## Tugas selesai pada sesi terakhir

- API-04 status mapping PM-004: `batch-status.ts`, validasi menulis `VALIDATED`,
  API mengekspos `PREVIEW_READY`, frontend dan tes diselaraskan.
- API-05 alignment PM-005: reason wajib, replay 200, COMMITTED 409, non-owner 404
  + audit `DENIED` tanpa referensi batch, race check `BATCH_STATE_CHANGED`.

## Tugas lanjutan yang tidak terblokir

- Katalog audit kanonik `import.*` untuk writer selesai (`080caf3`); histori
  `IMPORT_*` tetap dibaca. Enam kode penolakan #22 tidak dijadikan `reason_code`
  tanpa perubahan allowlist.
- Inventory migration berbasis git/SQL selesai dan dicatat; verifikasi ledger
  environment tetap BLOCKED.

- Hubungkan `cutoff-lock.ts` ke commit writer setelah PM-003 menetapkan DTO dan
  aturan commit; jalankan tes cutoff transaksional dengan PostgreSQL.
- Verifikasi inventory migration per environment (BLOCKED: tidak ada koneksi
  PostgreSQL pada sesi ini).

## Tugas bisnis yang menunggu dependensi

1. UC-04 (OD-06/CF-06), UC-05 (prioritas notifikasi), UC-06 (sumber WO), UC-11 (skema bukti),
   UC-13 (D-05/D-06).

## Catatan eksekusi terakhir (`6edf3fd`)

- Selesai: boundary cutoff dengan tes (writer memakai client transaksi sama,
  tidak dipanggil saat mismatch, rollback saat gagal); filter audit legacy
  `IMPORT_*` teruji di UI; matriks keputusan domain commit per kind disiapkan.
- Menunggu PM: ID final untuk DOMAIN-COMMIT, schema target (CF/OD), DTO commit,
  replay/double-commit, otorisasi final, allowlist reason code #22, dan
  rekonsiliasi nomor migrasi.
- Menunggu environment: `DATABASE_MIGRATION_URL` / `SIRIS_RUN_PG_IMPORT_TESTS`
  untuk verifikasi transaksi dan ledger migrasi per environment.

## Eksekusi terakhir (`7f8555d`)

- Selesai: orkestrasi commit domain satu transaksi dengan writer fail-closed
  untuk lima kind; cutoff lock terintegrasi di boundary; ledger migrasi
  memiliki SHA-256 + drift check; proposal `011` disiapkan (tidak diterapkan).
- Menunggu PM: lima keputusan per-kind (lihat `PM_DECISION_REGISTER.md`),
  allowlist reason code #22, penomoran migrasi final, dan review owner schema.
- Menunggu environment: PostgreSQL UJI disposable untuk 9 skenario transaksi;
  saat ini NOT RUN dan tidak boleh diklaim PASS.

## Eksekusi 10 Desember 2026 (`4cf7df6`)

- Selesai: pemilih gudang aktif, penanganan 401 global, sanitasi redirect login,
  resume batch dari riwayat impor, konsistensi filter audit legacy.
- Berikutnya (tidak butuh keputusan bisnis): satukan pemetaan pesan error antar
  halaman, tambah uji komponen untuk state sesi kedaluwarsa, dan audit aksesibilitas
  tabel/dialog.
- Tetap menunggu: lima keputusan per-kind, allowlist #22, nomor migrasi final,
  review schema owner, dan PostgreSQL UJI disposable (NOT RUN).

## Eksekusi lanjutan (`56bfad1`)

- Selesai: integrasi `StockBalancePreview` ke UC-09 dan `cutoff_id` pada preview.
- Berikutnya: QA visual cutoff/jam, review kontrak preview DOC-08, dan pemetaan
  pesan error bersama. Commit domain tetap menunggu keputusan per-kind.
