# FULL VERTICAL DEVELOPMENT BASELINE

Dokumen ini mencatat hasil rekonsiliasi aktual sebelum implementasi siklus ini.
Semua nilai di bawah diverifikasi dari repository lokal pada 10 Desember 2026.

## Repository dan branch

| Item | Nilai aktual |
|---|---|
| Working directory | `/Users/adamyudhistira/SEMESTER 7/CAPSTONE/SIRIS` |
| Remote | `https://github.com/adamyudhistiramuhtar-byte/SIRIS.git` |
| Branch aktif | `feature/adam-sprint4-vertical-integration` |
| Local HEAD saat rekonsiliasi | `ad185741dd7890f84cc3b1045a5f58aa8641800f` (`ad18574`) |
| Remote feature HEAD | `f57b2c16528bef224dafe8c5fd9e0ed65de5ce48` (`f57b2c1`) |
| `origin/develop` | `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47` (`cf83dc4`) |
| Divergensi vs remote feature | ahead 18 / behind 0 (belum di-push) |
| Divergensi vs `origin/develop` | ahead 27 / behind 0 |

## Perubahan lokal yang dipertahankan

Empat berkas untracked lama tidak diubah atau dihapus:

- `development-docs/LAPORAN_REKONSILIASI_SPRINT4_DAN_ORCHESTRATION_2026-12-06.md`
- `development-docs/REKONSILIASI_TRANSISI_SPRINT_2026-11-15.md`
- `scripts/jira-mcp-client.mjs`
- `siris-staging-recovery-20261125.bundle`

## PR yang relevan

| PR | Fokus | Status observasi |
|---|---|---|
| #77 | UC-01 staging/preview frontend-backend | open, belum merge |
| #71 | SRS-52 PostgreSQL persistence/idempotency Phase B | draft, belum merge |
| PR lain | Lihat Jira subtask `pr-review` (SRS-93 s.d. SRS-111) | belum direkonsiliasi ke branch ini |

## Baseline verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `npx vitest run` (seluruh suite) | 45 file lulus, 2 file di-skip; 460 tes lulus, 14 di-skip |
| `npm run typecheck --workspace=@siris/web` | PASS sebelum perubahan siklus |
| Typecheck API | PASS sebelum perubahan siklus |
| PostgreSQL runtime | NOT RUN — tidak ada `DATABASE_MIGRATION_URL`/Docker/`pg_isready` |

## Batas

- Commit lokal `ad18574` **belum** ada di GitHub sampai branch di-push.
- Snapshot ini tidak membuktikan state database environment mana pun.
- Perubahan siklus implementasi dicatat pada commit lanjutan, bukan di dokumen ini.
