# Status Review Independen PR #77

Tanggal: 11 Desember 2026 (diperbarui Phase 7)
Commit yang diminta direview: `fe1eee4`
Status: **`SUPERSEDED`** — lihat `SPRINT4_INDEPENDENT_REVIEW_CLOSURE.md`

> Status aktual: 1 review `CHANGES_REQUESTED` dari `dwiraniameru-source`
> (review id `6295986646`); 0 approval. Isi "0 review" di bawah adalah catatan
> historis sebelum review masuk.

## 1. Keadaan Review

| Item | Nilai |
| --- | --- |
| PR | #77 |
| State | Open, bukan draft |
| Head | `2c10a37` (Phase 7) |
| Base | `develop` (`cf83dc4`) |
| Mergeable | `clean` |
| Commit | 60 |
| File berubah | 197 |
| Review independen | **1 — `CHANGES_REQUESTED`** |
| Komentar review | **0** |
| Reviewer diminta tersisa | `Yunaaaaa13`, `vassellenha` |
| `application-ci` | Sukses pada `2c10a37` |
| `repository-checks` | Sukses pada `2c10a37` |

Tidak ada approval yang dibuat, dikarang, atau diasumsikan. Penulis tidak boleh
menghitung dirinya sebagai reviewer independen.

## 2. Konteks Review

- Review database sudah masuk dengan status `CHANGES_REQUESTED`; review
  backend/frontend belum masuk.
- Review GitHub memerlukan akun reviewer manusia dengan akses tulis.
- Lingkungan otomasi saat ini tidak memiliki token tulis; API hanya dapat
  membaca, sehingga deskripsi/re-review belum dapat diperbarui dari sini.
- Approval tidak boleh dikarang; status mengikuti submission GitHub.

## 3. Paket Review

Reviewer diminta memeriksa:

1. Perilaku PMD-01: histori batch `INVALID` dan pemetaan status API.
2. PMD-03/04: allowlist enam kode alasan, migrasi `011`, redaksi audit.
3. PMD-05: penolakan `422 MODE_NOT_ENABLED` pada validate/preview/cancel.
4. PMD-06: retensi isu terbaru dan tidak ada regresi preview.
5. Migrasi: `001`–`011`, `proposed/013`, dan ketidakcocokan PR #71.
6. Keamanan: role runtime non-superuser, tidak ada data ACTUAL, tidak ada
   kredensial di repo.
7. Tes: unit, integrasi database, PG opt-in, E2E, build.
8. Dokumen: traceability PMD, governance, staging, release readiness.

## 4. Checklist Reviewer

- [ ] Kode sesuai keputusan PM dan tidak menambah ruang lingkup.
- [ ] Tidak ada perubahan pada migrasi yang sudah diterapkan.
- [ ] Nomor migrasi unik; `proposed/013` tidak dieksekusi.
- [ ] `011` aditif dan historis audit tetap utuh.
- [ ] Enam kode alasan sesuai SRS-52; kode lain ditolak.
- [ ] Tidak ada jalur yang mengaktifkan ACTUAL tanpa keputusan.
- [ ] Tidak ada kredensial/rahasia baru di repo.
- [ ] Tes relevan lulus dan bukti dapat direproduksi.
- [ ] Risiko PR #71 dipahami dan tidak dianggap selesai.
- [ ] Dokumen menyatakan status apa adanya, tanpa klaim staging/approval palsu.

## 4a. Temuan Review Aktual

| Temuan | Severity | Status |
| --- | --- | --- |
| Rantai migrasi #77/#71 tabrakan dua arah | Blocker | Terbuka; menunggu schema owner |
| `reason_code` vs `context_safe`; fingerprint drift | Tinggi | Terbuka; perlu koordinasi PR #71 |
| CI tes migrasi skip | Sedang | Dikoreksi; CI `2c10a37` sukses |
| UNIQUE actor NULL | Rendah | Dimitigasi di proposal `013`; belum diterapkan |
| Line ending hash | Rendah | Selesai; `.gitattributes` + tes |

## 5. Cara Mengirim Review

1. Buka PR #77 di GitHub.
2. Pilih `Files changed`, lalu `Review changes`.
3. Berikan komentar pada file/baris yang relevan.
4. Pilih `Approve`, `Comment`, atau `Request changes`.
5. Jika `Request changes`, buat daftar tindakan yang harus ditutup.

Review harus menyebut SHA yang dinilai. Approval pada SHA lama tidak otomatis
berlaku untuk SHA baru bila ada perubahan kode.

## 6. Pertanyaan Terbuka untuk Reviewer

1. Apakah `011` cukup aman sebagai migrasi aditif tanpa down migration?
2. Apakah enam kode alasan sudah tepat dan tidak tumpang tindih dengan kode
   legacy?
3. Apakah `proposed/013` sebaiknya dipertahankan atau digabung ke usulan PR #71
   setelah keputusan schema owner?
4. Apakah penolakan ACTUAL sudah cukup defense-in-depth?
5. Apakah bukti E2E dan PG opt-in dapat diterima sebagai verifikasi Sprint 4?

## 7. Kriteria Keluar

Review dianggap selesai bila:

- Minimal satu reviewer independen yang berwenang menyetujui SHA kode terbaru.
- Semua komentar `Request changes` ditutup.
- Tidak ada konflik dengan `develop`.
- CI hijau pada SHA yang disetujui.
- Schema owner menyetujui atau menolak rencana migrasi PR #71 secara tertulis.

Selama kriteria itu belum terpenuhi, status tetap `CHANGES_REQUESTED` dan
Sprint 4 tetap `SPRINT4_PARTIAL_BLOCKED`.
