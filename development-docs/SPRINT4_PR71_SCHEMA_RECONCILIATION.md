# Rekonsiliasi Skema PR #71

Tanggal: 11 Desember 2026
PR #71 head: `3269cf7`
Branch: `feature/SRS-52-commit-idempotency-fase-b`
Base PR #71: `feature/SRS-52-commit-idempotency`
Merge-base dengan `develop`: `0ff9e4a`
Status: **`SCHEMA_RECONCILIATION_PENDING`**

## 1. Keputusan

PR #71 **tidak digabungkan dan migrasinya tidak diterapkan**. Tidak ada
perubahan sepihak pada branch tersebut. Keputusan schema owner belum diterima;
dokumen ini mencatat analisis dan opsi, bukan persetujuan.

## 2. Mengapa Tidak Bisa Digabung Apa Adanya

| Konflik | Detail |
| --- | --- |
| Nomor migrasi | PR #71 memakai `004`–`008`; kanonik memakai nomor yang sama untuk objek berbeda |
| Baseline | PR #71 bercabang dari `0ff9e4a`; kanonik sekarang `cf83dc4` |
| Idempotency | `proposed/012` mensyaratkan UNIQUE global `idempotency_records_idempotency_key_key`; kanonik `010` menghapusnya dan memakai `uq_idempotency_actor_action_key` |
| Audit | PR #71 `004` menambah FK batch/row dan trigger TRUNCATE; kanonik `009` sengaja melepas FK batch agar event tetap ada saat batch dibersihkan |
| Cutoff | PR #71 `005` membuat `cutoff_time` nullable; kanonik masih `NOT NULL` |
| Staging sources | PR #71 `006` menambah `import_source_files` dan constraint; kanonik `005` sudah menambah metadata sumber dan `normalized_payload` |

`proposed/012` akan gagal pada kanonik dengan
`IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT` sebelum sempat menerapkan perubahan.

## 3. Bagian PR #71 yang Masih Relevan

| Bagian | Relevansi | Keputusan |
| --- | --- | --- |
| `import-commit/*` (SRS-52 Fase B) | Layanan commit/replay/cancel lengkap dengan request hash dan adapter PostgreSQL | Diperlukan untuk API-04/05 masa depan, tetapi di luar Sprint 4 dan bergantung pada skema |
| `proposed/012` | Dukungan idempotency commit | Harus ditulis ulang agar kompatibel dengan `010` atau `010` harus ditinjau ulang |
| `004_audit_lineage` | Hardening audit/lineage | Sebagian tumpang tindih dengan `008`/`009`; perlu keputusan semantik |
| `005_cutoff_time_nullable` + `008_cutoff_uji_guards` | Representasi cutoff UJI/ACTUAL | Perlu keputusan PM/schema; belum disetujui |
| `006_import_staging_sources` | Provenance file sumber | Sebagian duplikat `005`; `import_source_files` perlu evaluasi |
| `007_audit_append_only_hardening` | Trigger TRUNCATE | Kandidat hardening terpisah |
| Error handler, shutdown, logger, env | Perbaikan runtime non-skema | Dapat dipertimbangkan sebagai PR terpisah, bukan lewat merge buta |
| E2E/harness/docs | Bukti tambahan | Tidak menggantikan bukti staging Sprint 4 |

## 4. Opsi Rekonsiliasi

### Opsi A — Pertahankan kanonik `010` (disarankan untuk analisis)

- Tulis ulang migrasi commit idempotency sebagai versi baru (`014+`) yang:
  memakai `uq_idempotency_actor_action_key`, menambah `request_hash`/`batch_id`
  secara aditif, dan tidak mensyaratkan UNIQUE global.
- Port `import-commit/*` di PR terpisah setelah migrasi disetujui.
- Uji fresh + upgrade + replay + konkurensi.
- Kelebihan: menjaga riwayat `010`; replay actor-scoped.
- Risiko: key yang sama dari aktor berbeda diizinkan; perlu keputusan bisnis.

### Opsi B — Tinjau ulang `010`

- Jika PM/schema owner memutuskan UNIQUE global wajib, ajukan migrasi
  kompensasi forward-only dan inventaris data lama.
- Tidak boleh menghapus/mengubah `010` yang sudah diterapkan.
- Risiko: mengubah kontrak idempotency yang sudah diuji.

### Opsi C — Tunda

- Pertahankan status `DEFERRED` untuk commit idempotency sampai Sprint 5.
- Tidak ada migrasi baru; PR #71 tetap terbuka tanpa merge.
- Risiko: pekerjaan PR #71 menua terhadap `develop`.

## 5. Yang Diminta dari Schema Owner

1. Pilih Opsi A, B, atau C secara tertulis.
2. Tetapkan apakah `004`–`008` PR #71 diganti dengan migrasi baru di atas
   kanonik.
3. Tetapkan semantik audit: FK batch dipertahankan atau dilepas seperti `009`.
4. Tetapkan apakah `cutoff_time` boleh nullable dan status UJI `SIMULATED`.
5. Setujui rencana tes fresh/upgrade dan replay sebelum migrasi dipromosikan.

## 6. Bukti yang Sudah Ada

| Bukti | Hasil |
| --- | --- |
| Migrasi kanonik | 11/11 diterapkan pada fresh DB |
| Checksum UJI | 0 drift, 0 file hilang |
| Runtime | `siris_app`, CREATE ditolak `42501` |
| `proposed/012` | Terbukti mensyaratkan UNIQUE global yang tidak ada |
| Guard nomor | 4/4 lulus |

## 7. Keterbatasan

- Tidak ada otorisasi untuk mengubah branch PR #71.
- Tidak ada keputusan schema owner yang dapat difabrikasi.
- Analisis kode PR #71 bersifat statis; migrasinya tidak dijalankan.

## 8. Kesimpulan

PR #71 mengandung fungsi masa depan yang relevan, tetapi tidak dapat
digabungkan atau diterapkan pada baseline sekarang. Status tetap
`SCHEMA_RECONCILIATION_PENDING`; Sprint 4 tetap `SPRINT4_PARTIAL_BLOCKED`.
