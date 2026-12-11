# Keputusan Skema PR #71 — Phase 7

Tanggal: 11 Desember 2026
PR #77 head: `2c10a37`
PR #71 head: `3269cf7`
Status: **`SCHEMA_RECONCILIATION_PENDING`**

## 1. Keputusan yang Dicatat

Keputusan teknis yang dapat diambil tanpa mengarang persetujuan schema owner:

1. Migrasi PR #71 `004`–`008` **ditolak apa adanya** untuk rantai Sprint 4.
2. `proposed/012` PR #71 **ditolak apa adanya** karena mensyaratkan UNIQUE
   global yang sudah dihapus kanonik `010`.
3. Tidak ada merge, rebase, cherry-pick, atau penerapan migrasi PR #71 pada
   Phase 7.
4. Penggantian harus **forward-only** dan tidak boleh mengubah migrasi yang
   sudah diterapkan (`001`–`011`).
5. Keputusan akhir tetap milik schema owner. Dokumen ini adalah rekomendasi
   teknis dan catatan status, bukan approval.

Status: **`DEFERRED_PENDING_SCHEMA_OWNER`** untuk fitur PR #71; rantai Sprint 4
tetap `SCHEMA_RECONCILIATION_PENDING`.

## 2. Mengapa Ditolak Apa Adanya

| Konflik | Bukti |
| --- | --- |
| Nomor dobel | PR #71 memakai `004`–`008`; kanonik memakai nomor sama untuk objek berbeda |
| Baseline berbeda | PR #71 bercabang dari `0ff9e4a`; kanonik `cf83dc4` |
| Audit | #77 `008` memakai `CREATE TABLE IF NOT EXISTS`; saat #71 sudah membuat `audit_events`, bentuk #71 dipertahankan diam-diam |
| FK batch | #77 `009` melepas FK batch; #71 meninggalkan `fk_srs49_batch_scope` ON DELETE RESTRICT |
| Reason code | #77 memakai kolom `reason_code`; #71 memakai `context_safe`; fingerprint #71 drift |
| Idempotency | `proposed/012` membutuhkan UNIQUE global; kanonik `010` actor-scoped |
| Cutoff | #71 `005` membuat `cutoff_time` nullable; kanonik masih `NOT NULL` |
| Staging sources | #71 `006` menambah objek yang tumpang tindih dengan kanonik `005` |

## 3. Rantai yang Disepakati (Rekomendasi)

Rekomendasi urutan untuk dibawa ke schema owner:

1. **Pertahankan kanonik `001`–`011`** sebagai satu-satunya ledger Sprint 4.
2. **Jangan memakai ulang `004`–`008`** dari PR #71.
3. Tulis ulang fitur PR #71 sebagai migrasi baru setelah kanonik, dengan nomor
   yang disepakati dan tidak menabrak reservasi `012`/`013`.
4. Untuk audit:
   - Tetapkan satu lokasi kanonik `reason_code` (bukan dua representasi).
   - Buat migrasi rekonsiliasi yang **gagal tegas** bila bentuk `audit_events`
     tidak sesuai; jangan mengandalkan `IF NOT EXISTS`.
   - Perbarui fingerprint PR #71 secara eksplisit.
5. Untuk idempotency:
   - Pertahankan scope actor+action+key dari `010`.
   - `proposed/013` dapat menjadi dasar, termasuk penjaga actor baru, tetapi
     belum boleh diterapkan tanpa persetujuan.
6. Untuk cutoff/staging sources:
   - Pisahkan keputusan PM/schema; jangan menggabungkan ke PR #77.

Urutan nomor final harus disetujui schema owner. Guard root saat ini mensyaratkan
`001..N` tanpa celah; karena itu `012`/`013` tidak boleh dipakai sepihak.

## 4. Kriteria Penerimaan Blocker

Blocker hanya dapat ditutup bila seluruh kriteria berikut terpenuhi:

- [ ] Schema owner menuliskan satu rantai migrasi gabungan yang disepakati.
- [ ] Tidak ada prefiks dobel; urutan eksekusi jelas.
- [ ] `008` tidak lagi menerima bentuk audit lain secara diam-diam; ada
      kegagalan tegas atau rekonsiliasi eksplisit.
- [ ] Tes otomatis membuktikan S1, S3, dan urutan gabungan lolos.
- [ ] INSERT dari kedua repository audit berhasil pada bentuk kanonik.
- [ ] Fingerprint PR #71 diperbarui/disepakati.
- [ ] Tes upgrade dari #71 berjalan di CI.
- [ ] Tidak ada perubahan pada migrasi yang sudah diterapkan tanpa mekanisme
      forward-only yang disetujui.

## 5. Tes yang Wajib Ada Sebelum Promosi

| Tes | Tujuan |
| --- | --- |
| S1 | Kanonik murni `001`–`011` |
| S3 | Kanonik + migrasi pengganti #71 |
| S5 | Urutan gabungan yang disepakati, tanpa prefiks dobel |
| Audit #77 | INSERT tanpa `id` berhasil |
| Audit #71 | INSERT dengan bentuk #71 berhasil atau gagal tegas sesuai keputusan |
| Reason code | `reason_code` kanonik tetap valid; fingerprint tidak drift |
| Idempotency | Actor-scoped replay; tidak ada baris baru dengan actor NULL |
| Upgrade | Ledger lama tidak reset; checksum tidak drift |

## 6. Konflik Register PM

`PM_DECISION_REGISTER.md:13` masih menyebut rantai `001`–`009` sebagai kanonik.
Reviewer menyatakan keputusan PM 9 Desember memakai baseline `bbc66f2` dan
mewajibkan isi #77 ditulis ulang forward-only. Phase 7 **tidak mengubah**
register tersebut secara sepihak; perbedaan ini dicatat sebagai temuan yang
memerlukan klarifikasi PM/schema owner.

## 7. Yang Tidak Dilakukan

- Tidak mengedit `008`, `009`, `010`, atau `011` yang sudah diterapkan.
- Tidak menerapkan `proposed/012` atau `proposed/013`.
- Tidak mengubah branch PR #71.
- Tidak mengklaim schema owner menyetujui salah satu opsi.
- Tidak menjadikan tes lokal sebagai bukti upgrade produksi.

## 8. Kesimpulan

Keputusan yang sah saat ini adalah **menolak PR #71 apa adanya dan menunda
fitur lanjutannya** sampai ada rantai forward-only yang disetujui schema owner.
Status tetap `SCHEMA_RECONCILIATION_PENDING`; PR #77 tidak boleh di-merge
sebelum blocker ini ditutup.
