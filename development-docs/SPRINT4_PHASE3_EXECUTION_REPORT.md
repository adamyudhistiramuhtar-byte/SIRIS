# Sprint 4 — Phase 3 Execution Report

Tanggal: 12 Desember 2026
Repository: `adamyudhistiramuhtar-byte/SIRIS`
Branch: `feature/adam-sprint4-vertical-integration`

## Status akhir Phase 3

# `SPRINT4_PARTIAL_BLOCKED`

Development yang dapat dikerjakan tanpa keputusan bisnis/sumber sudah diselesaikan dan diverifikasi,
termasuk **browser E2E nyata (11/11 PASS)** dan **bukti runtime least-privilege**. Mandatory
Sprint 4 tetap terblokir oleh keputusan PM/sumber dan otorisasi staging.

## 1. Baseline aktual

| Item | Nilai |
| --- | --- |
| Kode/integration baseline | `2426da8` |
| Tooling E2E commit | `6bffeb4` |
| Whitespace fix commit | `416b5e1` |
| Dokumentasi Phase 3 | commit tip |
| Remote head sebelum push Phase 3 | `2426da8` |
| `develop` / `main` | `cf83dc4` / `3b17306` |
| Worktree | bersih |
| PR #77 | head `2426da8`, 45 commit, 153 file, `mergeable_state=clean`, CI hijau, **0 review** |

Verifikasi state dilakukan sebelum perubahan; tidak ada reset/force push/merge.

## 2. Pekerjaan teknis yang dieksekusi

1. **Browser tooling + E2E nyata.**
   - Menambahkan `playwright-core@1.49.1` (devDependency, pinned) dan `scripts/e2e-smoke.mjs`.
   - Menggunakan **Chrome sistem** (`/Applications/Google Chrome.app`), bukan unduhan browser.
   - Menjalankan 11 skenario lintas 4 peran: login, menu per peran, larangan URL langsung, alur
     UC-01 (staging → validasi → preview → cancel), metrik supplier/persediaan, audit.
   - Hasil: **11 PASS, 0 FAIL**; 0 page error, 0 failed request, 0 respons 5xx.
2. **Runtime least-privilege nyata.**
   - Koneksi `DATABASE_URL` sebagai `siris_app` (`rolsuper=false`).
   - Baca `import_batches` berhasil; `CREATE TABLE` **ditolak** `42501 permission denied for schema public`.
   - Aplikasi berjalan penuh (E2E) tanpa kredensial superuser.
3. **Artefak rilis tunggal.**
   - `npm run build` dari `2426da8`; mencatat digest `apps/web/dist` dan `apps/api/dist` (lihat
     `PR_GOVERNANCE_FINAL_REPORT.md`/`STAGING_DEPLOYMENT_REPORT.md`).
4. **Audit lineage migrasi & kontrak.**
   - Membandingkan rantai `001`–`010` dengan PR #71; menghasilkan `MIGRATION_LINEAGE_REPORT.md`.
   - Memverifikasi API-09/13/14/15 berstatus PROPOSED dan tabel target tidak ada; tidak diimplementasikan
     (lihat `API_DEPENDENCY_COMPLETION_REPORT.md`).
5. **Governance PR.**
   - Refresh 77 PR via GitHub API; PR #77 tetap `REVIEW_PENDING` (tidak di-self-approve).
   - Register PR/branch diperbarui.

## 3. Evidence

| Pemeriksaan | Hasil | Sumber |
| --- | --- | --- |
| Root suite | 487 lulus, 0 gagal, 1 skip | `npm test` |
| SRS-44 | 13/13 | `migrations.test.ts` |
| PG opt-in | 1/1 | `SIRIS_RUN_PG_IMPORT_TESTS=true` |
| Browser E2E | 11/11 PASS | `scripts/e2e-smoke.mjs` |
| Runtime role | `siris_app`, non-superuser | probe DB |
| `CREATE` public | ditolak 42501 | probe DB |
| Typecheck / Lint / Build | lulus | npm |
| Token / repo check | 424 sinkron / findings=0 | npm |
| PR #77 CI | success | GitHub API |

## 4. Yang tetap terblokir (bukan diabaikan)

- API-09 (UC-07), API-13/14/15 (UC-12/13) — kontrak PROPOSED, tabel target belum ada.
- UC-04/05/06/11/13 — sumber/OD/CF belum tersedia.
- DOMAIN-COMMIT + reason code #22 — PMD-11 ditunda; writer fail-closed.
- Migrasi `011`/`012` — tabrakan dengan PR #71; belum diterapkan.
- Review independen PR #77 — 0 review; merge tidak boleh.
- Staging — tidak ada host/secret/otorisasi; tidak dideploy.

## 5. Kesimpulan

Phase 3 menyelesaikan semua pekerjaan teknis yang tidak memerlukan keputusan bisnis atau
infrastruktur eksternal, dan menghasilkan bukti browser serta keamanan runtime yang nyata. Status
tidak dapat dinaikkan menjadi staging-accepted karena gate governance dan sumber masih terbuka.
