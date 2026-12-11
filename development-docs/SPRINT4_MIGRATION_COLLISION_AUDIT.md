# Audit Tabrakan Migrasi Sprint 4

Tanggal: 11 Desember 2026
Branch: `feature/adam-sprint4-vertical-integration`
Commit koreksi: `921624e`

## 1. Ruang Lingkup

Audit mencakup:

- Migrasi root yang dieksekusi `scripts/migrate.mjs`: `database/migrations/`.
- Migrasi usulan yang tidak dieksekusi: `database/migrations/proposed/`.
- Migrasi pada branch PR #71:
  `feature/SRS-52-commit-idempotency-fase-b` (`3269cf7`).
- Ledger `siris_schema_migrations` dan checksum pada database UJI.
- Penjaga tes urutan/penomoran migrasi.

## 2. Aturan Runner

`scripts/migrate.mjs` hanya membaca berkas top-level dengan pola
`^\d{3}_.+\.sql$`. Folder `proposed/` dan `recovery/` tidak dieksekusi. Setiap
migrasi dijalankan dalam transaksi dengan advisory lock, dicatat di ledger
berdasarkan nama file, dan diverifikasi checksum-nya.

Konsekuensi: tabrakan nomor pada folder `proposed/` tidak menyebabkan kegagalan
runtime, tetapi tetap merupakan risiko tata kelola saat migrasi dipromosikan.

## 3. Inventaris

### 3.1 Branch ini

| Versi | File root | Status |
| --- | --- | --- |
| 001–010 | Baseline kanonik | Diterapkan |
| 011 | `011_audit_reason_codes.sql` | Diterapkan |
| 012 | Tidak ada di branch ini | Reservasi PR #71 |
| 013 | `proposed/013_reconcile_idempotency_scope.sql` | Usulan, tidak diterapkan |

### 3.2 PR #71

| Versi | File | Status |
| --- | --- | --- |
| 004–008 | Nama/skema berbeda dari kanonik | Diterapkan di branch PR #71 |
| 012 | `proposed/012_import_commit_idempotency.sql` | Usulan, tidak diterapkan |

`001`–`003` identik dengan kanonik. Divergensi dimulai pada `004`.

## 4. Temuan

### F1 — Urutan eksekusi branch ini deterministik (rendah)

Tidak ada duplikasi pada himpunan yang dieksekusi: `001`–`011` unik dan
berurutan. Fresh database berhasil menerapkan 11 migrasi dan ledger berisi 11
baris.

### F2 — Versi 011 dipakai dua kali (sedang, telah dikoreksi)

`proposed/011_reconcile_idempotency_scope.sql` memakai versi yang sama dengan
migrasi root `011_audit_reason_codes.sql`. File usulan tidak dieksekusi, tetapi
penomoran ganda menyulitkan promosi dan audit.

Koreksi forward-only: file usulan diganti nama menjadi
`proposed/013_reconcile_idempotency_scope.sql`; nomor `012` tetap direservasi
untuk PR #71. Tidak ada migrasi yang sudah diterapkan yang diubah. Commit
`921624e`.

### F3 — Tabrakan nomor dan skema dengan PR #71 (tinggi)

PR #71 memakai `004`–`008` dengan nama/skema berbeda dari kanonik `004`–`008`.
Branch tersebut tidak dapat digabungkan apa adanya tanpa rekonsiliasi schema
owner. Ini bukan tabrakan pada database yang sedang berjalan, tetapi tabrakan
pada lineage migrasi antar-branch.

### F4 — Ketidakcocokan semantik `proposed/012` (tinggi)

`proposed/012_import_commit_idempotency.sql` mensyaratkan UNIQUE global
`idempotency_records_idempotency_key_key` masih ada. Baseline kanonik `010`
justru menghapus UNIQUE global tersebut dan menambahkan
`uq_idempotency_actor_action_key (actor_id, action_type, idempotency_key)`.

Akibatnya, penerapan `proposed/012` pada baseline kanonik akan gagal dengan
`IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT`. Migrasi tersebut tidak boleh diterapkan
sebelum ditulis ulang dan disetujui schema owner.

Sebaliknya, `proposed/013` mensyaratkan `uq_idempotency_actor_action_key` ada
dan UNIQUE global tidak ada, sehingga selaras dengan kanonik `010`, tetapi
belum disetujui PM/schema owner dan tetap tidak diterapkan.

### F5 — Referensi dokumen (rendah, telah dikoreksi)

Referensi `proposed/011` diperbarui menjadi `proposed/013` pada dokumen
handoff, status implementasi, lineage, governance, paket keputusan, dan backlog
Sprint 5. Nomor lama dicatat sebagai nama historis.

## 5. Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| Fresh DB: migrasi | 11/11 |
| Fresh DB: ledger | 11 baris |
| Fresh DB: tabel | 13 |
| Fresh DB: enam kode alasan | 6 dapat disimpan/dibaca |
| Fresh DB: kode tidak sah | Ditolak `23514` |
| Fresh DB: runtime non-superuser | `siris_app`, `super=false` |
| Fresh DB: runtime CREATE | Ditolak `42501` |
| UJI: checksum drift | 0 |
| UJI: file hilang | 0 |
| UJI: audit append-only | Hanya bertambah |
| Guard root | 4/4 tes lulus |
| Suite database | 18/18 lulus |

## 6. Keputusan

1. Branch ini: lineage `001`–`011` dinyatakan konsisten dan terverifikasi.
2. `proposed/013` tetap usulan; tidak diterapkan.
3. `proposed/012` PR #71 tidak boleh diterapkan sampai ditulis ulang.
4. Rekonsiliasi `004`–`008` PR #71 diserahkan kepada schema owner; tidak ada
   perubahan sepihak pada branch tersebut.
5. Semua promosi migrasi ke depan wajib lulus penjaga nomor, fresh DB, dan
   checksum.

## 7. Keterbatasan

- Audit tidak menguji branch PR #71 pada database terpisah karena kepemilikan
  skema berada pada schema owner dan migrasinya diketahui tidak kompatibel.
- Audit tidak dapat menyetujui atau menggabungkan PR.
- Ledger UJI dapat bertambah karena pengujian; pertambahan tidak menghapus
  baris historis.
