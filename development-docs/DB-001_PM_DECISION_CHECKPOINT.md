# DB-001 — PM Decision Checkpoint

Tanggal: 11 Desember 2026
Status: **DB001_PM_APPROVAL_PENDING**
Keputusan: **STOP sebelum SQL**. Tidak ada `012`, `013`, `014`, atau `015` yang dibuat atau dijalankan.

Dokumen ini menyajikan 11 informasi yang diminta sebelum implementasi migrasi. Semua nomor di bawah adalah **kandidat** sampai PM menyetujui.

## 1. Urutan migrasi yang diusulkan

| Nomor | Nama kandidat | Efek |
| --- | --- | --- |
| `001`–`011` | Baseline #77 | Tidak diubah |
| `012` | `audit_lineage_canonical.sql` | Rekonsiliasi bentuk audit: default ID, kolom lineage, action/reason compatibility, fail-closed shape check |
| `013` | `idempotency_actor_guard.sql` | Guard actor baru, verifikasi scope actor+action+key; tanpa UNIQUE global |
| `014` | `import_commit_idempotency.sql` | `request_hash`/`batch_id` bila commit idempotency disetujui |
| `015` | `cutoff_source_alignment.sql` | Nullable cutoff/source alignment bila fitur #71 disetujui |

`014` dan `015` tidak termasuk implementasi Sprint 4 saat ini.

## 2. Efek skema per migrasi

### `012`

- Menambahkan `source_row_id UUID NULL` bila disetujui.
- Menjaga `id` default, `run_id`, `evidence_id`, `reason_code`.
- Menjaga action kanonik dan legacy.
- Menolak bentuk `audit_events` yang tidak kompatibel.
- Tidak menghapus baris historis.
- Tidak memakai `CREATE TABLE IF NOT EXISTS` sebagai penutup konflik.

### `013`

- Menambah constraint actor untuk baris baru.
- Tidak mengubah data lama.
- Tidak memulihkan global UNIQUE.
- Tidak menghapus record idempotency.

### `014` (deferred)

- Menambah `request_hash`, `batch_id`, dan aturan replay commit.
- Bergantung pada `013`.

### `015` (deferred)

- Menyesuaikan cutoff nullable/source files/guards.
- Bergantung pada keputusan PM atas fitur #71.

## 3. Dependency map

```
001 -> 002 -> 003 -> 004 -> 005 -> 006 -> 007 -> 008 -> 009 -> 010 -> 011
                                                                  |        |
                                                                  |        +-> 012 (audit)
                                                                  +----------> 013 (idempotency)
                                                                                |
                                                                                +-> 014 (deferred)
005 + 006 + 007 + 008 + PM decision ----------------------------------------------> 015 (deferred)
```

`012` dan `013` secara logika independen satu sama lain, tetapi keduanya bergantung pada `008`–`011`. Urutan numerik dipilih audit sebelum idempotency.

## 4. Audit schema contract

Ringkasan:

- PK `id UUID` dengan default.
- `reason_code` adalah sumber kebenaran alasan.
- `context_safe` hanya konteks aman.
- `source_row_id`, `batch_id` tanpa FK untuk menjaga audit saat data sumber dibersihkan.
- `run_id`, `evidence_id` dipertahankan.
- Enam kode SRS-52 dan legacy reasons dipertahankan persis.
- Baris historis tidak diubah.
- Fingerprint #71 harus diperbarui secara eksplisit.

Rincian: `DB-001_AUDIT_SCHEMA_CONTRACT.md`.

## 5. Idempotency schema contract

Ringkasan:

- Scope `(actor_id, action_type, idempotency_key)`.
- Tidak ada UNIQUE global.
- Baris baru wajib memiliki actor.
- TTL ditangani di aplikasi dan akan diperkuat oleh constraint.
- Tidak ada penghapusan data.
- Commit idempotency ditunda.

Rincian: `DB-001_IDEMPOTENCY_SCHEMA_CONTRACT.md`.

## 6. Dampak data existing

| Objek | Kondisi | Dampak |
| --- | --- | --- |
| Ledger `siris_uji` | 11 baris, 0 mismatch | Tidak diubah |
| `audit_events` | 77 baris UJI, termasuk 23 baris audit tes Phase 8 | Tidak diubah; baris lama tetap NULL untuk kolom baru |
| `idempotency_records` | 5 baris, 0 NULL actor, 2 expired | Tidak dihapus; guard hanya untuk baris baru |
| `import_batches` | 5 baris UJI | Tidak diubah |
| Migrasi terpakai | `001`–`011` | Tidak diedit |

## 7. Kompatibilitas environment

- `siris_uji`: siap untuk kandidat `012`/`013` setelah PM menyetujui dan test disposable lulus.
- `adamyudhistira`, `postgres`: bukan lingkungan SIRIS.
- Port 55432: **NOT VERIFIED**, autentikasi diperlukan.
- Amel, Luthfi, Vassell, shared: **NOT VERIFIED**; jangan menganggap kompatibel.
- CI `postgres:16.6` tersedia untuk HEAD `688af96`, tetapi HEAD remediasi lokal belum di-CI.

## 8. Perubahan yang dibutuhkan di PR #77

1. Tambahkan `012`/`013` hanya setelah persetujuan.
2. Pastikan repository audit menulis bentuk kanonik final.
3. Pastikan repository idempotency memakai canonical fingerprint dan TTL.
4. Sertakan tes insert/read dari repository #77 dan adapter #71.
5. Perbarui dokumentasi dan evidence CI.

## 9. Perubahan yang dibutuhkan di PR #71

1. Jangan gabungkan `004`–`008` apa adanya.
2. Tulis ulang perubahan audit dan cutoff sebagai forward-only.
3. Hapus asumsi UNIQUE global pada `012`.
4. Sesuaikan `reason_code`, action, default ID, dan source lineage.
5. Perbarui fingerprint audit terhadap skema final.
6. Sertakan S1, S3, S4, S5 dan bukti insert/read.
7. Koordinasikan perubahan dengan owner PR; phase ini tidak menyentuh PR #71.

## 10. Cakupan pengujian yang disyaratkan

| Pengujian | Status saat ini |
| --- | --- |
| S1 instalasi bersih `001`–`011` | PASS lokal, 13/13 migrasi |
| S2 #71 versi revisi | NOT RUN, menunggu SQL dan PM |
| S3 upgrade shape lama ke kanonik | NOT RUN, menunggu SQL dan PM |
| S4 insert/read dua repository | NOT RUN untuk adapter #71 |
| S5 urutan nama file gabungan | NOT RUN, menunggu SQL dan PM |
| Actor NULL / expired | Analisis selesai; constraint belum diterapkan |
| Audit konflik dan TTL | PASS lokal via tes API |
| PostgreSQL 16.6 CI pada HEAD baru | NOT RUN |

## 11. Risiko dan recovery

| Risiko | Mitigasi |
| --- | --- |
| Salah nomor menyebabkan gap/duplikasi | PM menyetujui nomor sebelum file dibuat; tes urutan file |
| Shape audit lama diterima diam-diam | `012` gagal tegas, bukan `IF NOT EXISTS` |
| Constraint actor gagal karena data NULL | Audit seluruh data; `NOT VALID` sebelum VALIDATE |
| Hilangnya baris idempotency | Tidak ada DELETE; perubahan forward-only |
| Ledger drift | Hash file diverifikasi; file terpakai tidak diedit |
| Environment tim berbeda | Inventory per environment; tidak ada generalisasi |
| Rollback tidak bisa memulihkan perubahan permanen | Jalankan dulu pada disposable DB; ambil backup environment sebelum apply; gunakan migrasi korektif forward-only, bukan edit histori |

## Keputusan yang diminta PM

- [ ] Setujui `001`–`011` sebagai baseline kanonik final.
- [ ] Setujui atau ubah nomor `012`/`013`.
- [ ] Putuskan FK `source_row_id`/`batch_id`.
- [ ] Putuskan apakah `UNIQUE NULLS NOT DISTINCT` diperlukan.
- [ ] Putuskan apakah `014` commit idempotency dan `015` cutoff/source termasuk Sprint 4.
- [ ] Tunjuk owner implementasi PR #71.
- [ ] Beri izin pembuatan SQL setelah keputusan ini.

**Tidak ada SQL yang boleh ditulis atau dijalankan sebelum checklist disetujui.**
