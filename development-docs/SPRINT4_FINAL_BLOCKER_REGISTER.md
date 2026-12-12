# Sprint 4 — Final Blocker Register (Phase 3)

Tanggal: 11 Desember 2026 (register historis Phase 3; diperbarui Phase 7)
Baseline kode historis: `2426da8`; tooling: `6bffeb4`
Tip PR Phase 7: `2c10a37`; kode runtime `fe1eee4`

> Angka review pada tabel Phase 3 adalah historis. Status aktual: 1 review
> `CHANGES_REQUESTED` (`dwiraniameru-source`); 0 approval.

Severity: P0 (security/data/integrity), P1 (mandatory UC/core integration), P2 (major), P3 (polish).

## P0 — tidak ada

Tidak ada defect P0 pada baseline: tidak ada secret terlacak, ACTUAL nonaktif, tidak ada operasi
destruktif, runtime non-superuser, dan E2E tidak menemukan 5xx/page error.

## P1 — memblokir staging acceptance

| ID | Blocker | Bukti | Owner | Dependency | Next action | Acceptance criteria |
| --- | --- | --- | --- | --- | --- | --- |
| GOV-001 | PR #77 belum di-approve | GitHub: 1 `CHANGES_REQUESTED`, 0 approval | Reviewer + Adam | Akses tulis/reviewer | Tutup temuan lalu re-review | ≥1 approval berwenang + thread resolved + CI pada SHA merge |
| DB-001 | Tabrakan rantai migrasi `004`–`008` vs PR #71 | Review `6295986646`; S1–S5; `SPRINT4_PR71_SCHEMA_DECISION.md` | Adam + Dwi | PMD-02/06 | Tetapkan satu lineage forward-only | Satu urutan migrasi disetujui; ledger konsisten; tes S1/S3/S5 lulus |
| API-001 | API-09 `GET /inbound/history` belum ada | DOC-09 L225-239 (PROPOSED); tidak ada route | Luthfi | Kontrak final + tabel `inbound_*` | Finalkan kontrak & skema | Endpoint + test; UC-07 data nyata |
| API-002 | API-13/14/15 belum ada | DOC-09 (PROPOSED); tabel `reconciliation_runs/lines` tidak ada | Dwi | D-05/D-06 | Putuskan skema/latest-run | Run/line tersimpan; endpoint + test |
| UC-001 | Sumber UC-04/05/06/11/13 | `IMPLEMENTATION_STATUS.md` L139-142; PMD-12 | Adam/stakeholder | OD-06/CF-06, sumber WO, skema bukti | Tutup keputusan/sumber | Requirement final + implementasi + test |
| DOM-001 | Domain commit + reason code #22 | PMD-11 (ditunda); writer SOURCE_REQUIRED | Adam | Keputusan PM | Aktifkan setelah DTO/schema/allowlist final | Writer + transaksi + test |
| STG-001 | Staging belum dideploy | Tidak ada host/secret/otorisasi | Adam | Infrastruktur + otorisasi | Sediakan gate lalu jalankan runbook | `STAGING_ACCEPTANCE_REPORT.md` PASS |

## P2 — mayor, tidak menghalangi pekerjaan lain

| ID | Blocker | Bukti | Owner | Next action |
| --- | --- | --- | --- | --- |
| CON-001 | Drift kontrak audit `/audit` vs `/audit/events` | DOC-09 API-20; `audit.routes.ts` | API owner | Selaraskan kontrak + test |
| CON-002 | Filter periode metrik/audit & aktor audit | `metrics.routes.ts`, `audit.routes.ts` | Backend + PM | Perluas kontrak bila disetujui |
| DB-002 | `siris_migrator` belum pemilik objek | `DATABASE_RUNTIME_SECURITY_REPORT.md` | Adam/Dwi | Review lalu transfer ownership terencana |
| GOV-002 | `gh` tidak tersedia; tulis API GitHub tidak bisa | environment | Adam | Pasang `gh`/token (`pull_requests:write`/`repo`) untuk deskripsi, review & merge |

## P3 — polishing

- Penyatuan pesan error antarhalaman.
- Fokus/aria tabel & dialog.
- Konsistensi istilah DOC-07/08.

## Sudah diselesaikan pada Phase 2/3

| ID | Item | Bukti |
| --- | --- | --- |
| ENV-001 | Test SRS-44 gagal karena superuser | 13/13 lulus setelah provisioning role |
| DOC-001 | Referensi UC-16 lama | Dokumen tracking dikoreksi |
| E2E-001 | Tidak ada bukti browser | `playwright-core` + 11/11 PASS |
| BLD-001 | Belum ada identitas artefak | Digest web/api dicatat |
