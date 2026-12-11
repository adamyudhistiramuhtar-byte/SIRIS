# Sprint 4 — Release Readiness Report

Tanggal: 12 Desember 2026
Baseline kode: `ae7dadd`
Verdict: **NOT RELEASE READY** (evidence-backed).

> Status Phase 5 terbaru: lihat `SPRINT4_RELEASE_CANDIDATE_REPORT.md`
> (RC belum diterbitkan; `SPRINT4_PARTIAL_BLOCKED`).

## 1. Gate readiness

| Gate | Status | Bukti |
| --- | --- | --- |
| Implementasi PMD-01/03/04/05/06 | PASS | unit + PG route test |
| Typecheck / lint / build | PASS | `npm run typecheck`, `npm run lint`, `npm run build` |
| Suite otomatis | PASS | 490 lulus, 0 gagal, 1 skip |
| PostgreSQL route test (opt-in) | PASS | 1/1 |
| Migrasi kanonik + `011` | PASS (UJI) | ledger 11 baris, checksum, constraint tervalidasi |
| Rekonsiliasi PR #71 | BLOCKED | menunggu review schema owner |
| Review independen PR #77 | BLOCKED | 0 review |
| CI pada head | PASS | `application-ci` + `repository-checks` success `ae7dadd` |
| Runtime least-privilege | PASS | `siris_app`, non-superuser, `CREATE` ditolak |
| Staging deployment | BLOCKED | tidak ada host/secret/otorisasi |
| PMD-07/08/09/10 | SCHEDULED | backlog/desain siap |
| PMD-11/12 | DEFERRED | fail-closed / source-blocked |

## 2. Bukti teknis

| Item | Nilai |
| --- | --- |
| Suite | 490 pass, 0 fail, 1 skip |
| SRS-44 migrations | 13/13 |
| PG import route | 1/1 |
| Reason code DB probe | 6 tercatat & terquery; invalid `23514` |
| Build web | JS 215,57 kB (gzip 68,96); CSS 38,89 kB (gzip 7,84) |
| Audit historis | 24 baris, `reason_code=NULL`, tidak berubah |

## 3. Blocker menuju staging

1. **Review independen** — PR #77 belum memiliki review/approval.
2. **Rekonsiliasi migrasi PR #71** — lineage harus disetujui schema owner; `proposed/012`
   belum boleh diterapkan.
3. **Staging** — host, secret, dan otorisasi PM belum tersedia.
4. **Scope terjadwal** — PMD-07 (Sprint 5), PMD-08 (pra-COUNT), PMD-09 (rilis berikut),
   PMD-10 (dijadwalkan) belum diimplementasikan.
5. **Scope deferred** — PMD-11/12 tetap `SOURCE_REQUIRED`/`SOURCE_BLOCKED`.

## 4. Kondisi untuk naik ke staging

- PR #77 mendapat approval yang diperlukan dan CI hijau pada SHA merge.
- Schema owner menyetujui `011` + rencana rekonsiliasi PR #71.
- Staging host/secret/otorisasi tersedia; jalankan `STAGING_DEPLOYMENT_REPORT.md` §4.
- `npm run test:e2e` dijalankan terhadap URL staging dan lulus.
- Migration ledger staging diverifikasi; backup/restore drill tersedia.

## 5. Pernyataan status

Sprint 4 **belum siap rilis/staging**. Implementasi PMD yang disetujui untuk Sprint 4
terverifikasi secara lokal, tetapi gate review independen, rekonsiliasi migrasi, dan staging
belum terpenuhi. Tidak ada klaim staging PASS, approval, atau merge.
