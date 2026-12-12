# DB-001 — Kontrak Skema Idempotency (Kandidat)

Tanggal: 11 Desember 2026
Status: **DB001_AUDIT_COMPLETE / DB001_PM_APPROVAL_PENDING**
Sifat: rekomendasi read-only; tidak ada constraint atau migrasi yang dijalankan.

## 1. Kondisi aktual

Migrasi `010_uji_idempotency_stage.sql`:

1. Mengunci `idempotency_records`.
2. Menghapus **semua** constraint `UNIQUE` pada tabel.
3. Menambahkan `UNIQUE (actor_id, action_type, idempotency_key)`.

Konsekuensi:

- Key global tidak lagi unik; scope adalah actor + action + key.
- `actor_id` masih nullable dan dapat melemahkan uniqueness.
- `012_import_commit_idempotency.sql` dari #71 mengasumsikan constraint global yang sudah dihapus.
- Data lokal: 5 baris, 0 actor NULL, 2 kedaluwarsa.

## 2. Kontrak yang diusulkan

| Concern | Keputusan |
| --- | --- |
| Scope | `actor_id + action_type + idempotency_key` |
| Key global | Tidak dipulihkan |
| Actor baru | Non-null; enforce melalui `CHECK ... NOT VALID` lalu validasi sesuai data |
| Record kedaluwarsa | Diambil alih oleh request baru dengan transaksi/UPSERT atomik |
| Record aktif | Request bersaing tidak boleh membuat batch kedua |
| Replay | Otorisasi diperiksa sebelum hasil dikembalikan |
| Payload | Fingerprint canonical; objek setara dengan urutan key berbeda = hash sama |
| Audit | Konflik menulis `IDEMPOTENCY_CONFLICT`; key mentah tidak masuk context |
| Retensi | Tidak ada penghapusan data pada tahap ini |
| Commit idempotency | `request_hash`/`batch_id` ditunda ke `014` setelah persetujuan |

## 3. `actor_id` NULL

Jangan langsung menambah constraint. Urutan yang benar:

1. Audit seluruh environment.
2. Pastikan tidak ada baris NULL yang harus dipertahankan sebagai bukti.
3. Tambahkan `CHECK (actor_id IS NOT NULL) NOT VALID`.
4. Validasi setelah data aman.
5. Evaluasi `UNIQUE NULLS NOT DISTINCT` hanya bila diperlukan.

`UNIQUE NULLS NOT DISTINCT` tidak boleh dipakai untuk menutupi data yang belum diaudit.

## 4. Kandidat `013`

Efek minimal:

- Guard actor untuk baris baru.
- Verifikasi nama/definisi constraint actor+action+key.
- Tidak membuat ulang UNIQUE global.
- Tidak menghapus baris.
- Tidak mengubah record yang masih aktif.

`proposed/013` yang ada belum disetujui dan tidak boleh dijalankan hanya karena sudah tersedia.

## 5. Dampak `012` #71

`012` lama tidak dapat dipakai karena:

- Memerlukan constraint unik global.
- Menambah `batch_id` tanpa memeriksa skema/retensi.
- Tidak memisahkan replay authorization dari hasil replay.

Bila commit idempotency tetap dibutuhkan, tulis ulang sebagai `014` setelah scope `013` stabil.

## 6. Bukti kode

Commit `b6244c2`:

- TTL takeover atomik.
- Fingerprint canonical.
- Otorisasi sebelum replay.
- Status replay memakai `toApiHistoryState`.
- Audit konflik tanpa key sensitif.

Tes: `import-staging.repository.test.ts` dan tes PostgreSQL opt-in UC-01.
