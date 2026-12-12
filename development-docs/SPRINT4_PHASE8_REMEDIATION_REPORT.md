# Sprint 4 — Phase 8 Remediation Report

Tanggal: 11 Desember 2026
Status keseluruhan: **DB001_PM_APPROVAL_PENDING**
Status backend: **BACKEND_REMEDIATION_COMPLETE**
Status audit DB: **DB001_AUDIT_COMPLETE**
Status review: **REVIEW_REVALIDATION_PENDING**
Keputusan merge/staging: **SPRINT4_PARTIAL_BLOCKED / NO-GO**

## 1. Batas dan hasil rekonsiliasi

Pekerjaan dimulai dari `688af9691a3a9833e421ca0d9968cf35e7009241`. Tidak ada merge, deploy staging, aktivasi domain writer, atau aktivasi ACTUAL.

| Item | Bukti |
| --- | --- |
| PR #77 pada saat rekonsiliasi | Head `688af96`; 62 commit; 201 file; `mergeable_state=clean` |
| PR #77 review | 2 `CHANGES_REQUESTED`, 0 approval |
| PR #71 | Draft; head `3269cf7`; base `6cf5bbf`; 43 commit; 0 review |
| `develop` | `cf83dc4` |
| CI PR #77 `688af96` | `repository-checks` dan `application-ci` sukses, run `48756233924` |
| Review backend aktual | `Yunaaaaa13`, review `6296409312`, `688af96` |
| Review database aktual | `dwiraniameru-source`, review `6295986646`, `commit_id=151de4e`, isi meninjau `f761d07` |

Mandat menyebut Luthfi (backend/API) dan Amel (database/migration). Pada GitHub, review backend aktual tercatat atas akun `Yunaaaaa13`, sedangkan review database tercatat atas `dwiraniameru-source`. Dokumen pemetaan memakai label mandat, tetapi selalu mencantumkan akun, review ID, dan SHA aktual. Tidak ada klaim bahwa Luthfi atau Amel mengirim review GitHub pada SHA yang tidak tercatat.

PR #77 di GitHub masih berada di `688af96`. Empat commit remediasi Phase 8 masih lokal dan **belum dipush**; CI untuk HEAD baru **NOT RUN**.

## 2. Workstream A — remediasi backend/API

| Finding | Perubahan utama | Commit | Tes |
| --- | --- | --- | --- |
| BE-01 idempotency staging | TTL takeover atomik, canonical JSON, otorisasi sebelum replay, status riwayat replay, audit konflik | `b6244c2` | 10 tes repository + 1 tes PostgreSQL route |
| BE-02 `commitDomainBatch` | `PREVIEW_EXPIRED` 410, warning acknowledgement, reason code, hapus key sensitif | `545b062` | 15 tes domain commit |
| BE-03 audit `DENIED` | `ACCESS_DENIED` pada staging; `batchId: null` untuk security denial validasi | `0f9bc1e` | 2 tes PostgreSQL route |
| BE-04 line ending | `.gitattributes` mencakup `database/migrations/**/*.sql` | `e3e614e` | 5 tes urutan migrasi; `git check-attr` |

Detail:

- `computeImportStageFingerprint` memakai `stableJson` dari implementasi fingerprint yang sudah ada, sehingga urutan key metadata tidak mengubah hash.
- Reservation kedaluwarsa diambil alih melalui `ON CONFLICT ... DO UPDATE ... WHERE expires_at <= CURRENT_TIMESTAMP`; request bersaing yang belum kedaluwarsa tetap mendapat `OUTCOME_UNKNOWN`.
- Otorisasi transaksional diperiksa setelah row idempotency dikunci dan sebelum hasil replay dikembalikan.
- Replay memakai status dan `preview_state` aktual; dengan begitu preview `INVALID` tidak tampil `PREVIEW_READY`.
- `IDEMPOTENCY_CONFLICT` diaudit setelah rollback, tanpa key atau payload mentah.
- Commit domain memeriksa waktu kedaluwarsa dengan `CURRENT_TIMESTAMP` di dalam transaksi yang sama, memeriksa warning sebelum writer, dan tidak lagi menulis `idempotency_key` ke `context_safe`.
- Lima writer tetap `SOURCE_REQUIRED`; route commit tetap tidak dipasang.

## 3. Workstream B — audit DB read-only

Tidak ada SQL `012`–`015` yang dibuat dan tidak ada migrasi yang dijalankan.

Keputusan yang masih menunggu PM:

1. Rantai `001`–`011` dipertahankan.
2. Kandidat `012` audit lineage/reconciliation.
3. Kandidat `013` idempotency actor guard.
4. `014` commit idempotency ditunda.
5. `015` cutoff/source alignment ditunda.

Rincian ada di `DB-001_PM_DECISION_CHECKPOINT.md`.

## 4. Hasil pengujian

| Pemeriksaan | Hasil | Status |
| --- | --- | --- |
| `npx vitest run` fokus API | 35/35 lulus | PASS |
| `npm test` | 502 lulus, 2 opt-in PostgreSQL skip | PASS |
| `tests/integration/database/migrations.test.ts` | 13/13 lulus | PASS |
| `tests/integration/import-preview.postgres.test.ts` dengan `SIRIS_RUN_PG_IMPORT_TESTS=true` | 2/2 lulus | PASS |
| `npm run typecheck` | contracts, API, web lulus | PASS |
| `npm run lint` | lulus | PASS |
| `npm run build` | contracts, API, web lulus | PASS |
| `git diff --check` | bersih | PASS |
| CI pada HEAD remediasi baru | belum dipush | NOT RUN |

Lingkungan PostgreSQL lokal adalah 18.6, bukan 16.6. CI workflow sudah menyediakan PostgreSQL 16.6, tetapi belum dijalankan untuk commit lokal `e3e614e`.

## 5. Status GitHub dan batas bukti

- PR description belum diperbarui; tidak ada token GitHub write pada sesi ini.
- Re-review belum diminta melalui GitHub.
- PR #77 masih `CHANGES_REQUESTED`; tidak ada APPROVED baru.
- Vassell frontend gate tetap terpisah dan belum diperbarui.
- PR #71 tidak disentuh.
- `siris_uji` tidak direset, di-drop, di-truncate, di-reseed, dan ledger tidak diedit.
- Tes PostgreSQL membuat batch UJI sementara lalu menghapusnya; audit append-only dari tes tetap tersimpan dan menambah hitungan audit.

## 6. Kesimpulan

Backend remediation selesai dan terverifikasi lokal. Audit DB selesai pada tingkat bukti read-only. Sprint 4 tetap **NO-GO** sampai review database disetujui, urutan migrasi disetujui PM, PostgreSQL CI berjalan pada HEAD baru, dan re-review independen selesai.
