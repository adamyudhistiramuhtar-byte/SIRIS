# SPRINT4_RE_REVIEW_REQUEST

Permintaan re-review final Fase 9 diajukan kepada reviewer asli dengan SHA dan bukti per domain. File ini adalah catatan resmi; permintaan aktual dilakukan pada GitHub dan statusnya dicatat di bawah.

## 1. SHA final per domain

| Domain | Reviewer | PR | Branch | SHA final |
| --- | --- | --- | --- | --- |
| Backend/API | Luthfi (`Yunaaaaa13`) | #77 | `feature/adam-sprint4-vertical-integration` (di-fast-forward dari `fix/phase9-backend-remediation`) | `a5b8b9ecc9fa2e376e479178443404092a916e07` |
| Frontend | Vassell (`vassellenha`) | #80 | `fix/phase9-frontend-remediation-v2` | `83d4590523e1c02a9531f27a3de3b519a7a10344` |
| Database/DB-001 | Dwi (`dwiraniameru-source`) | #81 | `docs/phase9-db001-remediation-v2` | HEAD PR #81 pada saat permintaan |
| PR #71 non-SQL | Amel | #71 | `feature/SRS-52-commit-idempotency-fase-b` | `3269cf7b8bf63227db9d52a29cf918e778c49f27` (tidak diubah Adam) |

Backend SHA `a5b8b9e…` juga tersedia sebagai cabang `fix/phase9-backend-remediation`. Tidak ada force-push; pembaruan PR #77 berupa fast-forward dari `688af96`.

## 2. Bukti per domain

### Backend — minta Luthfi mereview
- Review asal: `6296409312` (`CHANGES_REQUESTED`, 11 Des 2026 09:43:28Z).
- Perbaikan: BE-01 idempotency expiry/canonical JSON/replay authorization/status mapping/audit conflict; BE-02 `410 PREVIEW_EXPIRED` dan redaksi audit; BE-03 `ACCESS_DENIED` + `batchId: null`; BE-04 `.gitattributes` rekursif.
- Bukti: `development-docs/SPRINT4_BACKEND_REMEDIATION_REPORT.md`; 502 tes PASS (2 skipped tanpa PG), 21/21 tes PostgreSQL scratch PASS.
- Writer tetap lima `SOURCE_REQUIRED`; route commit tidak dipasang; ACTUAL tidak diaktifkan.

### Frontend — minta Vassell mereview
- Review asal: `6297460079` (`CHANGES_REQUESTED`, 11 Des 2026 11:04:20Z) dan komentar lanjutan `7619781515`.
- Perbaikan: FE-01 logout 401 sebagai terminal logout lokal dengan pembersihan sesi/gudang dan redirect; FE-02 fallback Idempotency-Key UUID v4.
- Bukti: `development-docs/SPRINT4_FRONTEND_REMEDIATION_REPORT.md`; 26 tes terfokus PASS; typecheck, lint, dan 502 tes keseluruhan PASS.
- Low finding 3–9 tidak diubah karena reviewer menyatakan non-blocking dan di luar ruang lingkup yang disetujui.

### Database — minta Dwi mereview
- Review asal: `6295986646` (`CHANGES_REQUESTED`, 11 Des 2026 09:10:43Z).
- Bukti: `DB-001_CANONICAL_MIGRATION_MAP_FINAL.md`, `DB-001_ENVIRONMENT_LEDGER_MATRIX.md`, `DB-001_AUDIT_SCHEMA_CONTRACT_FINAL.md`, `DB-001_IDEMPOTENCY_SCHEMA_CONTRACT_FINAL.md`, `DB-001_SCHEMA_OWNER_APPROVAL_PACKAGE.md`.
- Audit read-only selesai; S1/S2/S3/S5 direproduksi; S3 membuktikan silent shape-winner; probe A1/A2 dan B membuktikan ketidakcocokan audit serta gap NULL actor.
- Tidak ada SQL baru yang diterapkan. Keputusan schema owner masih ditunggu.

### PR #71 non-SQL — koordinasi Amel
- Cabang Amel tidak ditimpa. Paket handoff menunggu Amel membuka/memperbarui PR-nya sendiri di cabang terpisah.
- Tidak ada permintaan review database untuk kode Amel sebelum kontrak disetujui Dwi.

## 3. Aturan approval

Review dianggap selesai hanya jika submission GitHub berstatus `APPROVED` pada SHA final di atas. Tidak ada review yang di-dismiss, tidak ada comment thread yang ditandai selesai tanpa perbaikan aktual, dan tidak ada approval verbal/chat yang dihitung.

## 4. Status permintaan aktual

| Aksi | Status |
| --- | --- |
| Push backend ke `feature/adam-sprint4-vertical-integration` | BERHASIL (`688af96` → `a5b8b9e`, fast-forward) |
| Push frontend ke `origin/fix/phase9-frontend-remediation-v2` | BERHASIL, SHA `83d4590523e1c02a9531f27a3de3b519a7a10344` |
| Push docs ke `origin/docs/phase9-db001-remediation-v2` | BERHASIL |
| PR #78/#79 | DITUTUP setelah PR #77 di-fast-forward; diff lama menampilkan reversible perubahan backend |
| PR #80 dibuka untuk frontend | BERHASIL di atas `a5b8b9e…` |
| PR #81 dibuka untuk DB-001 | BERHASIL di atas `a5b8b9e…` |
| Request review Luthfi pada #77 | BERHASIL (`201`), `requested_reviewers` #77 = `Yunaaaaa13` |
| Request review Vassell pada #80 | BERHASIL (`201`), `requested_reviewers` #80 = `vassellenha` |
| Request review Dwi pada #81 | BERHASIL (`201`), `requested_reviewers` #81 = `dwiraniameru-source` |
| Komentar re-review di #77 | BERHASIL (`201`), `issuecomment-7622518137` |
| CI #77 pada `a5b8b9e…` | `repository-checks` SUCCESS, `application-ci` SUCCESS |
| CI #80/#81 | Tidak terpicu karena workflow hanya menjalankan PR ke `develop`/`main`; kedua PR bersasar cabang fitur. Usulan: tambahkan `feature/adam-sprint4-vertical-integration` ke daftar `pull_request.branches`, atau targetkan PR ke `develop` setelah koordinasi |
| Submission `APPROVED` | BELUM ADA; ketiga review asal masih `CHANGES_REQUESTED` |

## 5. Status akhir

`RE_REVIEW_PENDING`, `DB001_PM_APPROVAL_PENDING`, `DB001_SCHEMA_OWNER_APPROVAL_PENDING`, `SPRINT4_PARTIAL_BLOCKED`. Sprint 4 tidak ditutup sampai approval actual, migrasi kanonik disetujui, CI PostgreSQL 16.6 lolos tanpa skip wajib, dan test integrasi/keamanan kritis lolos.

## 6. Pembaruan 12 Desember 2026 — permintaan re-review aktual

Bagian ini menggantikan SHA dan status pada §1, §4, dan §5.

| Domain | Reviewer | PR/head | SHA yang diminta direview | Status |
| --- | --- | --- | --- | --- |
| Backend/API | Luthfi (`Yunaaaaa13`) | #77 | `c925349a72093901ac991f0b3135e66e3b0d4490` | `RE_REVIEW_REQUESTED` |
| Frontend | Vassell (`vassellenha`) | #77 | `c925349a72093901ac991f0b3135e66e3b0d4490` | `RE_REVIEW_REQUESTED` |
| Database/DB-001 | Dwi (`dwiraniameru-source`) | #77 | `c925349a72093901ac991f0b3135e66e3b0d4490` | `DECISION_PENDING` |
| PR #71 non-SQL | Amel | #71 | tidak diubah | `OWNER_PENDING` |

Perubahan sejak permintaan sebelumnya:

- PR #80 dan #81 sudah **merged**; PR #83 juga merged. PR #78/#79 ditutup tanpa
  merge. PR #82 masih draft dan memiliki pekerjaan unik yang tidak diport tanpa
  keputusan.
- PR #77 sekarang berisi guard migrasi `014_audit_schema_guard.sql`,
  `015_idempotency_actor_guard.sql`, serta rencana `proposed/016`. Migrasi
  `014`/`015` sudah diterapkan ke database disposable, bukan `siris_uji`.
- CI PostgreSQL 16.6 kini benar-benar menjalankan tes integrasi, bukan skip.
  Run `48986619380` pada HEAD `c925349`: `repository-checks` dan
  `application-ci` SUCCESS; 63 file test, 660 test lulus, 0 skipped.
- Permintaan re-review untuk Luthfi, Vassell, dan Dwi sudah dikirim ulang pada
  `c925349` (`201 Created`). Komentar bukti ada di issuecomment `7653373020` dan
  `7653421575`.
- Ketiga review asal masih `CHANGES_REQUESTED` pada SHA lama; belum ada
  submission `APPROVED` pada HEAD baru.

Blocker yang tetap terbuka: keputusan schema owner atas lineage `004`–`008`
PR #71, akses Jira, dan review independen. PR #77 belum boleh di-merge dan sprint
belum ditutup.
