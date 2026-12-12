# Bukti Final PR #77

Tanggal: 11 Desember 2026
Commit kode terverifikasi: `fe1eee4`
Commit dokumentasi ini dibuat setelah commit kode tersebut.

> Catatan Phase 7: metadata GitHub di bawah adalah historis. Tip PR terbaru
> `2c10a37`, 60 commit/197 file, 1 review `CHANGES_REQUESTED`, 0 approval. Bukti
> tes terbaru: 493 lulus/1 skip; CI sukses pada `2c10a37`.

## 1. Metadata PR

| Item | Nilai |
| --- | --- |
| Repository | `adamyudhistiramuhtar-byte/SIRIS` |
| PR | #77 |
| Judul | Sprint 4 vertical integration |
| State | Open, bukan draft |
| Head | `fe1eee4` |
| Base | `develop` (`cf83dc4`) |
| Mergeable | `clean` |
| Commit | 56 |
| File berubah | 175 |
| Baris | +16.291 / −291 |
| Review | 0 |
| Komentar review | 0 |
| Reviewer diminta | `Yunaaaaa13`, `vassellenha`, `dwiraniameru-source` |
| `application-ci` | Sukses |
| `repository-checks` | Sukses |

## 2. Bukti Build

Dibangun dari `fe1eee4` dengan `npm run build`:

| Artifact | File | Ukuran | Gzip | Digest |
| --- | --- | --- | --- | --- |
| Web | 3 file | — | — | `180e216704117ee6` |
| API | 284 file | — | — | `3b02e29ddab80133` |
| Web JS | `assets/index-CVTxaAFn.js` | 215.568 B | 68.958 B | — |
| Web CSS | `assets/index-80kQGDJU.css` | 38.894 B | 7.835 B | — |
| Web HTML | `index.html` | 800 B | 466 B | — |

Digest dihitung dengan SHA-256 atas nama file relatif dan isi biner, diurutkan.
API `dist` memuat file tes hasil kompilasi TypeScript; jumlah 284 file konsisten
dengan konfigurasi build saat ini.

## 3. Bukti Tes

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | Lulus |
| `npm run lint` | Lulus |
| `npm test` | 492 lulus, 1 skip |
| Suite database | 18/18 lulus |
| `migrations.test.ts` | 13/13 lulus |
| `migration-sequence.test.ts` | 4/4 lulus |
| PG opt-in import route | 1/1 lulus |
| E2E browser (Phase 3) | 11/11 lulus, 0 pageerror/5xx |

## 4. Bukti Migrasi

- Fresh database terisolasi: 11/11 migrasi diterapkan, ledger 11 baris, 13 tabel.
- Enam kode alasan SRS-52 dapat disimpan/dibaca; kode tidak sah ditolak.
- UJI: checksum drift 0, file hilang 0, audit append-only.
- `proposed/013` tidak diterapkan; `proposed/012` PR #71 dilarang diterapkan.

## 5. Indeks Bukti

| Bukti | Lokasi |
| --- | --- |
| Eksekusi Phase 5 | `SPRINT4_PHASE5_EXECUTION_REPORT.md` |
| Audit tabrakan migrasi | `SPRINT4_MIGRATION_COLLISION_AUDIT.md` |
| Tata kelola migrasi final | `SPRINT4_MIGRATION_GOVERNANCE_FINAL.md` |
| Traceability PMD | `SPRINT4_PM_DECISION_TRACEABILITY_FINAL.md` |
| Review independen | `SPRINT4_INDEPENDENT_REVIEW_STATUS.md` |
| Staging | `SPRINT4_STAGING_PREPARATION_REPORT.md` |
| Release candidate | `SPRINT4_RELEASE_CANDIDATE_REPORT.md` |
| E2E Phase 3 | `BROWSER_E2E_REPORT.md`, `/tmp/siris-e2e-results.json` |
| Runtime DB | `DATABASE_RUNTIME_SECURITY_REPORT.md` |

## 6. Keterbatasan

1. Deskripsi PR tidak dapat diperbarui dari lingkungan ini karena tidak ada
   token tulis. Maintainer harus memperbarui deskripsi secara manual memakai
   ringkasan di bawah.
2. Angka PR diambil dari GitHub REST tanpa autentikasi; kuota baca terbatas.
3. Commit dokumentasi setelah `fe1eee4` mengubah dokumen, bukan artifact
   runtime. Build/migrasi yang dinilai tetap `fe1eee4`.
4. Tidak ada review independen; dokumen ini tidak mengklaim sebaliknya.

## 7. Ringkasan untuk Deskripsi PR

```text
Sprint 4 vertical integration (PMD-01, PMD-03/04/05/06).
Verifikasi kode: fe1eee4.
CI: application-ci dan repository-checks sukses.
Tes: 492 lulus, 1 skip; database 18/18; PG opt-in 1/1; E2E 11/11.
Migrasi: 001-011 diterapkan, checksum 0 drift, fresh DB lulus.
Usulan: proposed/013 (tidak diterapkan); PR #71 proposed/012 tidak kompatibel
dengan kanonik 010 dan menunggu schema owner.
Status: REVIEW_PENDING / SPRINT4_PARTIAL_BLOCKED. Belum staging/production.
```
