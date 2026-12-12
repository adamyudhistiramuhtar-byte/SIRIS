# Repository Final Baseline — SIRIS

Tanggal: 12 Desember 2026

## 1. Identitas baseline

| Item | Nilai |
| --- | --- |
| Remote | `https://github.com/adamyudhistiramuhtar-byte/SIRIS.git` |
| Branch kerja | `feature/adam-sprint4-vertical-integration` |
| **Kode/integration baseline** | **`017a8b1`** |
| Remote head terverifikasi | `017a8b1` (setelah push 6 commit pengambilalihan) |
| Base branch PR #77 | `develop` = `cf83dc4` |
| `main` | `3b17306` (tidak diubah) |
| Worktree | bersih (setelah commit dokumentasi Phase 2) |
| Node / npm | v24.21.0 / 11.19.0 (CI Node 22) |
| PostgreSQL | 18.6 (UJI lokal) |

Dokumentasi Phase 2 adalah commit tip di atas `017a8b1` dan hanya menambah berkas
`development-docs/` + perbaikan skrip provisi; tidak mengubah kode aplikasi.

## 2. Commit pengambilalihan (di remote)

| SHA | Conventional | Isi |
| --- | --- | --- |
| `e6efb80` | fix(imports) | reservasi idempotency hanya saat baris baru |
| `710bd29` | feat(web) | akses peran, a11y, state UJI, hapus halaman UC-16 |
| `61973bf` | docs | koreksi status UC-16 + arsip rekonsiliasi |
| `5416015` | chore(repo) | `.gitignore *.bundle` + klien MCP Jira |
| `8379625` | feat(db) | alat provisi role SRS-44 |
| `017a8b1` | docs | branch register + paket serah terima |

## 3. Register

- Branch: `BRANCH_FINAL_REGISTER.md` (99 remote; 44 merged, 24 ready, 27 draft/stacked, 4 kandidat).
- PR: `PR_FINAL_REGISTER.md` (77 total; 52 open, 23 merged, 2 closed-unmerged; 27 draft).
- Jira: 108 issue (45 In Progress, 41 To Do, 14 In Review, 8 Done) per verifikasi live 12 Des.

## 4. Status PR #77 (live)

- Head `017a8b1`, base `develop`, open, bukan draft, belum merged.
- 43 commit, 141 file, `mergeable_state=clean`.
- CI: `application-ci` success, `repository-checks` success.
- Review: 0 terkirim; diminta Yunaaaaa13, vassellenha, dwiranameru-source.
- Disposisi: `REVIEW_PENDING` — tidak di-approve/merge oleh agent.

## 5. Pemeriksaan baseline

| Pemeriksaan | Hasil |
| --- | --- |
| `git status` | bersih |
| `git diff --check` | bersih |
| `npm run check:repo` | findings=0 |
| `npm run tokens:check` | 424 sinkron |
| Root suite | 487 lulus, 0 gagal, 1 skip |
| SRS-44 | 13/13 lulus |
| PG opt-in | 1/1 lulus |
| Typecheck / Lint / Build | Lulus |

## 6. Cara memverifikasi ulang

```bash
git fetch origin
git rev-parse origin/feature/adam-sprint4-vertical-integration   # 017a8b1
git status -sb
npm ci
npm run check:repo && npm run lint && npm run typecheck
npm test
npx vitest run tests/integration/database/migrations.test.ts
SIRIS_RUN_PG_IMPORT_TESTS=true npx vitest run tests/integration/import-preview.postgres.test.ts
```

Prasyarat: role `siris_app`/`siris_migrator` sudah diprovision dan `DATABASE_URL` memakai
`siris_app` (lihat `DB_ROLE_PROVISIONING_SRS-44.md`).

## 7. Catatan keamanan

- Tidak ada secret, `.env`, bundle, atau artefak DB yang terlacak.
- `.env` lokal diubah ke runtime least-privilege; nilainya tidak didokumentasikan.
- `*.bundle`, `*.zip` diabaikan (berkas lokal dipertahankan).
