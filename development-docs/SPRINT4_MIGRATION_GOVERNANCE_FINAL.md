# Tata Kelola Migrasi Final Sprint 4

Tanggal: 11 Desember 2026
Commit kode: `fe1eee4`
Status branch ini: **`MIGRATION_GOVERNANCE_VERIFIED`**
Status rekonsiliasi lintas branch: **`REVIEW_PENDING`**

Dokumen ini melengkapi `SPRINT4_MIGRATION_GOVERNANCE_REPORT.md` dan
`SPRINT4_MIGRATION_COLLISION_AUDIT.md`.

## 1. Prinsip Wajib

1. Migrasi yang sudah diterapkan bersifat **immutable**. Perbaikan dilakukan
   dengan migrasi baru bernomor lebih tinggi, bukan dengan mengubah file lama.
2. Nomor versi harus unik pada seluruh kandidat promosi, termasuk folder
   `proposed/`, dan tidak boleh menabrak nomor root yang sudah diterapkan.
3. Nomor `012` direservasi untuk PR #71. Usulan branch ini memakai `013`.
4. Setiap migrasi harus idempoten secara operasional, forward-only, dan tidak
   menghapus data tanpa keputusan eksplisit.
5. Migrasi dijalankan oleh role owner melalui job terpisah, bukan oleh service
   API dan bukan oleh role runtime `siris_app`.
6. Runtime wajib memakai role non-superuser dengan hak minimum.
7. Setiap penerapan wajib menghasilkan ledger dan checksum yang cocok.
8. Fresh database dan database upgrade wajib diuji sebelum promosi.
9. Tidak ada migrasi ke production tanpa otorisasi PM dan schema owner.
10. Perubahan lineage lintas branch memerlukan persetujuan schema owner; tidak
    boleh ada renumbering sepihak pada branch orang lain.

## 2. Baseline yang Diterapkan

| Versi | File | Catatan |
| --- | --- | --- |
| 001 | `001_initial_schema.sql` | Baseline |
| 002 | `002_reference_masters.sql` | Master referensi |
| 003 | `003_import_batches_kind.sql` | Jenis batch |
| 004 | `004_z_auth_sessions.sql` | Sesi autentikasi |
| 005 | `005_uji_import_preview_persistence.sql` | Preview UJI |
| 006 | `006_uji_source_metadata.sql` | Metadata sumber |
| 007 | `007_uji_validation_version_width.sql` | Lebar versi validasi |
| 008 | `008_uji_audit_events.sql` | Audit |
| 009 | `009_audit_batch_reference.sql` | Referensi batch audit |
| 010 | `010_uji_idempotency_stage.sql` | Idempotency stage, UNIQUE global dihapus |
| 011 | `011_audit_reason_codes.sql` | `reason_code` aditif, CHECK tervalidasi, index |

Usulan yang tidak diterapkan:

| Versi | File | Status |
| --- | --- | --- |
| 012 | PR #71 `proposed/012_import_commit_idempotency.sql` | Tidak kompatibel dengan 010; dilarang diterapkan |
| 013 | `proposed/013_reconcile_idempotency_scope.sql` | Usulan; menunggu keputusan |

## 3. Kontrol Teknis

| Kontrol | Implementasi | Bukti |
| --- | --- | --- |
| Nomor root unik dan berurutan | `migration-sequence.test.ts` | 4/4 lulus |
| Nomor proposed unik, di atas root, tidak menabrak root | `migration-sequence.test.ts` | Lulus setelah renumber |
| Fresh/upgrade migration | `migrations.test.ts` | 13/13 lulus |
| Ledger dan checksum | `scripts/migrate.mjs` | 0 drift, 0 file hilang |
| Runtime least privilege | Role `siris_app` | `super=false`, CREATE ditolak `42501` |
| Audit append-only | Trigger/constraint | Hanya bertambah, historis utuh |
| Constraint alasan | `ck_audit_events_reason_code` | Tervalidasi |
| CI | `application-ci`, `repository-checks` | Sukses pada `fe1eee4` |

## 4. Alur Promosi

1. Usulan berada di `proposed/` dan tidak dieksekusi runner.
2. Schema owner meninjau dampak skema, data, dan kompatibilitas lintas branch.
3. PM menyetujui ruang lingkup dan urutan rilis.
4. Usulan dipindahkan ke root dengan nomor baru yang belum terpakai.
5. Fresh database diuji; database salinan upgrade diuji.
6. Ledger/checksum diverifikasi; rollback plan dicatat.
7. Review independen dan CI lulus pada SHA yang sama.
8. Baru setelah itu migrasi boleh diterapkan di staging, lalu production
   sesuai otorisasi.

## 5. Rollback dan Insiden

- Rollback aplikasi dilakukan dengan mengarahkan rilis ke artifact sebelumnya.
- Migrasi `011` aditif; rollback aplikasi tidak memerlukan penghapusan kolom.
- Penghapusan kolom/index/constraint secara destruktif memerlukan keputusan
  terpisah dan backup terverifikasi.
- Jika checksum drift terdeteksi, hentikan promosi, audit file/ledger, dan
  jangan menimpa riwayat.
- Pemulihan data dilakukan ke database baru dari backup, bukan dengan reset
  database aktif.

## 6. Risiko Residual

| Risiko | Tingkat | Mitigasi |
| --- | --- | --- |
| PR #71 `004`–`008` divergen | Tinggi | Keputusan schema owner; jangan merge apa adanya |
| PR #71 `012` tidak kompatibel dengan `010` | Tinggi | Tulis ulang setelah keputusan skema |
| `proposed/013` belum disetujui | Sedang | Tetap di `proposed/`, tidak dieksekusi |
| Staging belum ada | Tinggi | Siapkan infra sebelum acceptance |
| Review 0 | Tinggi | Reviewer independen wajib meninjau |

## 7. Kesimpulan

Tata kelola migrasi **branch ini** terverifikasi: tidak ada duplikasi pada
migrasi yang dieksekusi, checksum utuh, fresh database lulus, dan penomoran
usulan telah dikoreksi. Tata kelola **lintas branch** belum selesai karena
PR #71 memerlukan keputusan schema owner. Karena itu status keseluruhan tetap
`SPRINT4_PARTIAL_BLOCKED`.
