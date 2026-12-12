# Laporan Eksekusi Phase 5 Sprint 4

Tanggal: 11 Desember 2026
Branch: `feature/adam-sprint4-vertical-integration`
Commit kode terverifikasi: `fe1eee4`
Base PR: `develop` (`cf83dc4`)
PR: #77

## 1. Tujuan

Phase 5 menutup risiko tata kelola migrasi, menyelaraskan bukti PR #77,
menyiapkan paket review independen dan staging, serta menetapkan status release
candidate secara jujur. Phase 5 tidak menambah fitur baru.

Status akhir Sprint 4: **`SPRINT4_PARTIAL_BLOCKED`**.

Alasan: implementasi dan pengujian lulus, tetapi review independen masih 0,
rekonsiliasi PR #71 belum disetujui schema owner, dan staging belum dideploy
maupun diterima.

## 2. Status per Dimensi

| Dimensi | Status | Dasar |
| --- | --- | --- |
| Implementasi PMD-01/03/04/05/06 | `IMPLEMENTED_VERIFIED` | Kode, migrasi `011`, tes unit/integrasi |
| Tata kelola migrasi branch ini | `MIGRATION_GOVERNANCE_VERIFIED` | 001–011 unik, fresh DB, checksum 0 drift |
| Rekonsiliasi PR #71 | `REVIEW_PENDING` | Keputusan schema owner belum ada |
| Review independen PR #77 | `REVIEW_PENDING` | 0 review, 0 komentar review |
| Staging | `STAGING_PREPARED` | Template/runbook ada; belum dideploy |
| Release candidate | Tidak diterbitkan | Gate review/staging belum lulus |

## 3. Pekerjaan yang Dilakukan

### 3.1 Rekonsiliasi keadaan

- HEAD lokal = remote = PR #77 head; worktree bersih sebelum perubahan Phase 5.
- PR #77 saat bukti diambil: `fe1eee4`, 56 commit, 175 file, +16.291/−291,
  `mergeable_state=clean`, 0 review, 0 komentar review.
- Reviewer yang diminta: `Yunaaaaa13`, `vassellenha`, `dwiraniameru-source`.
- CI pada `fe1eee4`: `application-ci` sukses, `repository-checks` sukses.

### 3.2 Audit tabrakan migrasi

Temuan dan koreksi dijelaskan di
`SPRINT4_MIGRATION_COLLISION_AUDIT.md`. Ringkasnya:

- Urutan yang dieksekusi runner tetap deterministik: `001`–`011` unik.
- Versi `011` sempat dipakai dua kali: migrasi root yang diterapkan dan
  `proposed/011` yang tidak diterapkan. Ini ambiguitas tata kelola, bukan
  kegagalan runtime.
- Koreksi forward-only: `proposed/011` diganti nama menjadi `proposed/013`;
  `012` tetap reservasi PR #71. Commit `921624e`.
- Ditambahkan penjaga tes agar folder `proposed/` tidak memakai ulang nomor
  root, unik, dan berada di atas baseline root.
- PR #71 `proposed/012` terbukti tidak kompatibel dengan baseline kanonik `010`
  dan tidak boleh diterapkan tanpa rekonsiliasi schema owner.

### 3.3 Verifikasi database

Database baru terisolasi `siris_phase5_fresh_*` dibuat, dimigrasikan, diuji,
lalu dihapus:

| Pemeriksaan | Hasil |
| --- | --- |
| Migrasi diterapkan | 11/11 (`001`–`011`) |
| Ledger | 11 baris, baris terakhir `011_audit_reason_codes.sql` |
| Tabel public | 13 |
| `reason_code` nullable | Ya |
| Enam kode SRS-52 | 6 baris dapat disimpan dan dibaca |
| Kode tidak sah | Ditolak `23514` |
| Runtime `siris_app` | `super=false` |
| Runtime `CREATE TABLE` | Ditolak `42501` |

Database UJI yang ada diverifikasi tanpa perubahan destruktif:

| Pemeriksaan | Hasil |
| --- | --- |
| Ledger | 11 baris |
| Checksum drift | 0 |
| File migrasi hilang | 0 |
| Audit append-only | Hanya bertambah (24 → 33 saat capture) |
| Baris historis | Tetap ada; `reason_code` historis `NULL` |
| `uq_idempotency_actor_action_key` | `UNIQUE (actor_id, action_type, idempotency_key)` |
| `ck_audit_events_reason_code` | Tervalidasi |

Penambahan baris audit berasal dari pengujian UJI (bukan data ACTUAL) dan tidak
menghapus baris lama.

### 3.4 Pengujian dan build

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | Lulus |
| `npm run lint` | Lulus |
| `npm test` | 492 lulus, 1 skip |
| Suite database | 18/18 lulus (termasuk 13 tes migrasi) |
| PG opt-in import route | 1/1 lulus |
| `npm run build` | Lulus |
| Web digest | 3 file, `180e216704117ee6` |
| API digest | 284 file, `3b02e29ddab80133` |
| Web JS/CSS | 215.568 B / 68.958 B gzip; 38.894 B / 7.835 B gzip |

### 3.5 Staging dan review

- Template staging aman dibuat pada `0dc548f`: environment, Nginx, systemd,
  runbook; tanpa host/domain/kredensial nyata.
- `repository-checks` sempat gagal karena pemindai kredensial menandai contoh
  URL berisi password. Diperbaiki pada `fe1eee4` dengan placeholder secret
  manager; CI kembali hijau.
- Paket review independen disiapkan, tetapi tidak ada review yang dibuat atau
  difabrikasi. Penulisan review tetap memerlukan reviewer manusia.

## 4. Commit Phase 5

| Commit | Isi |
| --- | --- |
| `921624e` | Renumber `proposed/011` → `proposed/013`, penjaga tes, referensi dokumen |
| `0dc548f` | Template staging tanpa kredensial |
| `fe1eee4` | Perbaikan placeholder kredensial; CI hijau |

Commit dokumen ini dibuat setelah `fe1eee4` dan hanya mengubah dokumentasi;
artifact build/migrasi yang diverifikasi tetap berasal dari `fe1eee4`.

## 5. Yang Tidak Dilakukan

- Tidak melakukan merge, tag, release, atau force push.
- Tidak mengubah migrasi yang sudah diterapkan.
- Tidak menerapkan `proposed/013` atau `proposed/012`.
- Tidak menyetujui PR sendiri atau mengarang review.
- Tidak mendeploy staging atau menyentuh production.
- Tidak mereset database atau memuat data ACTUAL.

## 6. Blocker Tersisa

1. PR #77 memiliki 0 review independen.
2. PR #71 memerlukan keputusan/implementasi schema owner; `proposed/012` tidak
   kompatibel dengan kanonik `010`.
3. Staging belum memiliki host, domain/TLS, secret, dan otorisasi PM.
4. PMD-07/08/09/10 terjadwal; PMD-11/12 ditunda.

## 7. Tindak Lanjut

1. Reviewer independen menjalankan checklist di
   `SPRINT4_INDEPENDENT_REVIEW_STATUS.md`.
2. Schema owner memutuskan rekonsiliasi PR #71 dan menulis ulang migrasi
   usulan yang kompatibel.
3. Setelah review dan keputusan migrasi, staging dapat dideploy dan diuji
   acceptance.
4. Release candidate hanya diterbitkan bila gate pada
   `SPRINT4_RELEASE_CANDIDATE_REPORT.md` terpenuhi.
