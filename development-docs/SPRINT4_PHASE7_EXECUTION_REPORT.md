# Laporan Eksekusi Phase 7 Sprint 4

Tanggal: 11 Desember 2026
Branch: `feature/adam-sprint4-vertical-integration`
HEAD kode/CI Phase 7: `2c10a37` (dokumen Phase 7 ditambahkan setelahnya)
PR: #77
Status akhir: **`SPRINT4_PARTIAL_BLOCKED`**

## 1. Tujuan

Phase 7 berfokus pada penutupan review independen, tindak lanjut temuan
database/schema, sinkronisasi bukti PR, dan penentuan status staging. Fokus
utama adalah temuan `CHANGES_REQUESTED` dari schema owner pada PR #77.

## 2. Baseline dan Hasil

| Item | Nilai |
| --- | --- |
| HEAD saat mulai | `151de4e` |
| HEAD setelah koreksi CI | `2c10a37` |
| Kode runtime terverifikasi | `fe1eee4` |
| PR | #77, open, bukan draft, `mergeable_state=clean` |
| Commit PR | 60 |
| File berubah | 197 |
| Review submission | 1 — `CHANGES_REQUESTED` |
| Komentar review inline | 0 |
| Reviewer diminta tersisa | `Yunaaaaa13`, `vassellenha` |
| CI pada `2c10a37` | `application-ci` sukses; `repository-checks` sukses |
| Staging | `STAGING_PREPARED` — tidak dideploy |
| Acceptance | Tidak dijalankan |

Review database dikirim oleh `dwiraniameru-source` pada
`2026-12-11T09:10:43Z`, review id `6295986646`, dengan `commit_id` `151de4e`.
Isi review menyatakan yang direview adalah `f761d07`; ketidaksesuaian SHA ini
dicatat, bukan disembunyikan.

## 3. Temuan Review dan Disposisi

| Severity | Temuan | Disposisi Phase 7 |
| --- | --- | --- |
| Blocker | Rantai migrasi #77 dan #71 tabrakan dua arah; `008`/`009` tidak menolak bentuk audit #71 secara eksplisit; `PM_DECISION_REGISTER.md:13` masih menyebut rantai lama | **Terbuka**. Tidak ada perubahan migrasi yang sudah diterapkan. Perlu keputusan schema owner atas satu rantai gabungan dan penggantian forward-only. |
| Tinggi | `reason_code` (#77) vs `context_safe` (#71); fingerprint audit #71 drift bila 011/008 diterapkan | **Terbuka**. Memerlukan lokasi kanonik yang disepakati dan pembaruan fingerprint di PR #71. Tidak ada perubahan sepihak pada PR #71. |
| Sedang | CI tidak menjalankan tes migrasi | **Dikoreksi dan diverifikasi**. `application-ci` memakai PostgreSQL 16.6, role runtime non-superuser, dan mewajibkan tes migrasi berjalan. |
| Rendah | UNIQUE idempotency tidak menegakkan apa pun saat `actor_id NULL` | **Mitigasi proposal**. `010` yang sudah diterapkan tidak diubah; `proposed/013` ditambah penjaga `CHECK (actor_id IS NOT NULL) NOT VALID` untuk baris baru. Belum diterapkan; validasi historis menunggu schema owner. |
| Rendah | `content_hash` sensitif line ending | **Dikoreksi dan diverifikasi**. Aturan `.gitattributes` dan tes LF ditambahkan; CI sukses. |

Rincian bukti review dan status per temuan ada di
`SPRINT4_INDEPENDENT_REVIEW_CLOSURE.md`. Keputusan skema ada di
`SPRINT4_PR71_SCHEMA_DECISION.md`.

## 4. Koreksi yang Dijalankan

### 4.1 CI migrasi

- `.github/workflows/repository-checks.yml` menambahkan service
  `postgres:16.6`, `DATABASE_URL`, `DATABASE_MIGRATION_URL`,
  `SIRIS_REQUIRE_MIGRATION_TESTS=true`, dan langkah `psql`.
- Role runtime `siris_app` dibuat non-superuser, tanpa `CREATEDB`/`CREATEROLE`.
- Ekstensi `uuid-ossp` disiapkan karena runner bersih belum memilikinya.
- Tes migrasi tidak lagi skip; kegagalan awal `uuid_generate_v4()` diperbaiki
  sebagai prasyarat lingkungan, bukan dengan mengubah migrasi `001`.
- CI pada `2c10a37`: `application-ci` sukses, `repository-checks` sukses.

### 4.2 Line ending

- `.gitattributes` menambahkan `database/migrations/*.sql text eol=lf`.
- `migration-sequence.test.ts` memeriksa aturan tersebut dan memastikan tidak
  ada CR pada migrasi root maupun proposed.
- Hasil tes database: **18/18 lulus**.

### 4.3 Proposal idempotency

- `proposed/013_reconcile_idempotency_scope.sql` tetap **tidak dieksekusi**.
- Ditambahkan penjaga forward-only `ck_idempotency_actor_required` dengan
  `NOT VALID` agar baris baru wajib memiliki `actor_id` tanpa memvalidasi baris
  historis secara sepihak.
- Uji sintaks proposal dalam transaksi yang di-`ROLLBACK` lulus.
- Ini bukan pengganti perbaikan `010`; `010` tetap immutable.

## 5. Bukti Verifikasi

| Pemeriksaan | Hasil | Lingkungan |
| --- | --- | --- |
| Typecheck | Lulus | Lokal |
| Lint | Lulus | Lokal |
| `npm test` | 493 lulus, 1 skip | Lokal |
| Suite database | 18/18 | Lokal |
| Migrasi root | 11/11 | Fresh DB historis Phase 5 |
| UJI ledger | 11 baris, 0 drift, 0 hilang | Lokal |
| Runtime | `siris_app`, non-superuser, CREATE `42501` | Lokal |
| Build | Lulus | Lokal |
| Web digest | `180e216704117ee6` | Lokal |
| API digest | `3b02e29ddab80133` | Lokal |
| E2E lokal | 11/11, 0 pageerror/failedReq/5xx | Lokal, data UJI |
| CI | Sukses pada `2c10a37` | GitHub Actions |

Catatan: `npm test` naik dari 492 menjadi 493 lulus karena satu tes LF baru.
Di CI, tes migrasi yang sebelumnya skip kini benar-benar dijalankan dengan
`SIRIS_REQUIRE_MIGRATION_TESTS=true`. Satu tes PG opt-in import tetap skip
secara sengaja.

## 6. PR #77 dan Review

- PR belum di-merge; tidak ada approval yang diklaim.
- Deskripsi PR **belum diperbarui** karena tidak ada `gh`/token tulis.
- Re-review **belum diminta** karena alasan akses yang sama.
- Konten deskripsi siap salin ada di `SPRINT4_PR77_FINAL_DESCRIPTION.md`.
- Pihak yang dapat menutup review harus memiliki akses tulis PR (fine-grained
  `pull_requests:write` atau classic `repo`), atau menjalankan `gh auth login`.
- Status review tetap `CHANGES_REQUESTED` sampai reviewer mengirim ulang review
  pada SHA kode terbaru.

## 7. Staging

- Tidak ada host, domain/DNS/TLS, secret, database staging, atau otorisasi PM.
- Tidak ada CLI cloud/container yang tersedia; hanya `ssh`.
- `preflight.sh` lulus dengan environment lokal, tetapi itu bukan bukti staging.
- `NODE_ENV=production` menolak `SIRIS_UJI_AUTH_ENABLED=true`; batas impor
  default 0. Keduanya memerlukan keputusan PM untuk acceptance staging.
- Deployment dan acceptance **tidak dijalankan**. Status tetap
  `STAGING_PREPARED`; E2E lokal bukan acceptance staging.

## 8. Blocker yang Tersisa

1. Blocker migrasi #77/#71 belum diselesaikan; `008`/`009` sudah diterapkan dan
   tidak boleh diedit. Penggantian harus forward-only dan disepakati schema
   owner.
2. Temuan tinggi `reason_code`/`context_safe` dan fingerprint audit belum
   diselesaikan bersama PR #71.
3. Review masih `CHANGES_REQUESTED`; belum ada approval pada SHA terbaru.
4. Tidak ada akses tulis GitHub untuk memperbarui deskripsi atau meminta
   re-review.
5. Staging belum tersedia dan belum diotorisasi.
6. `PM_DECISION_REGISTER.md:13` masih menyebut rantai lama; perbedaan dengan
   pernyataan reviewer belum diklarifikasi PM/schema owner.

## 9. Kesimpulan

Phase 7 menutup dua temuan rendah (CI migrasi dan line ending), memberi mitigasi
proposal untuk temuan idempotency, dan memverifikasi CI pada `2c10a37`. Namun
blocker migrasi dan temuan tinggi tidak dapat ditutup tanpa keputusan schema
owner dan perubahan forward-only yang disepakati. Sprint 4 tetap
**`SPRINT4_PARTIAL_BLOCKED`**.
