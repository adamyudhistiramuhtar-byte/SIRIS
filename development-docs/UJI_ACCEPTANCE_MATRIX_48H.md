# Matriks Evidence UJI — 7 Desember 2026

Baseline source: `develop@cf83dc46647dbc6baef2f679bd1a1cc1e84ece47`; sesi mengerjakan branch `feature/SRS-34-business-validator`. Perubahan sesi sudah dikomit lokal. Remote PR #70 masih pada HEAD `55e2578`; commit sesi belum ter-push. Status di bawah menunjukkan hanya evidence yang benar-benar tersedia pada sesi ini.

## Use case dan test evidence

| UC | Data/behavior backend UJI | Bukti unit | UI smoke/browser | E2E | Status delivery |
| --- | --- | --- | --- | --- | --- |
| UC-01 EXPECTED | Fixture normalized + validator SRS-34 | PASS happy/negative service | API GET + POST live PASS; UI component API mock PASS | NOT RUN | PARTIAL — structural parser/upload belum terintegrasi |
| UC-02 COMMITMENT | Fixture INITIAL/CHANGE + validator | PASS happy/negative service | Shared page, belum browser smoke khusus | NOT RUN | PARTIAL — structural parser/upload belum terintegrasi |
| UC-03 RECEIVING | Fixture receiving + validator | PASS happy/negative service | Shared page, belum browser smoke khusus | NOT RUN | PARTIAL — structural parser/upload belum terintegrasi |
| UC-04 Exception Inbound | Kandidat synthetic UJI bertanda PROPOSED | PASS model service | NOT RUN | NOT RUN | PARTIAL — aturan exception OPEN |
| UC-05 Pemberitahuan | Empty state; sumber OPEN | PASS model service | NOT RUN | NOT RUN | BLOCKED — kontrak kategori/pemicu OPEN |
| UC-06 Referensi Material WO | Dua referensi sintetis bertanda UJI | PASS model service | NOT RUN | NOT RUN | PARTIAL — bukan data WO aktual |
| UC-07 Riwayat Inbound | EXPECTED + INITIAL/CHANGE fixture dari API | PASS model service | NOT RUN | NOT RUN | PARTIAL — route API backed; browser flow belum dieksekusi |
| UC-08 Metrik Supplier | Supplier-metrics engine + fixture candidate | PASS model service | NOT RUN | NOT RUN | PARTIAL — hasil CANDIDATE UJI, keputusan eligibility OPEN |
| UC-09 STOCK | Saldo string decimal + cutoff + validator | PASS happy/negative service | NOT RUN | NOT RUN | PARTIAL — structural parser/upload belum terintegrasi |
| UC-10 COUNT | Counted zero/null + validator | PASS happy/negative service | NOT RUN | NOT RUN | PARTIAL — structural parser/upload belum terintegrasi |
| UC-11 Evidence | Metadata sintetis, view-only | PASS model service | NOT RUN | NOT RUN | PARTIAL — tidak ada storage/retrieval/file |
| UC-12 Rekonsiliasi | Engine read-only dari STOCK/COUNT | PASS model service | NOT RUN | NOT RUN | PARTIAL — run tidak disimpan; view-only |
| UC-13 Riwayat selisih | Satu contoh simulasi sintetis berlabel | PASS model service | NOT RUN | NOT RUN | PARTIAL — bukan run history persisten |
| UC-14 Metrik persediaan | I-VAR dari engine dan run UJI | PASS model service | NOT RUN | NOT RUN | PARTIAL — latest-run masih OPEN |
| UC-15 Audit proses | Event dari aksi validasi, in-memory | PASS record/sanitization/reset service | NOT RUN | NOT RUN | PARTIAL — bukan audit production |
| UC-16 Business validation | Shared validator lima kind dipanggil endpoint internal UJI | PASS 26 validator tests; PASS lima kind valid+negatif di workbench service | UC-01 live route smoke PASS | NOT RUN | PARTIAL — structural/staging/preview/commit belum terhubung |

## Pemeriksaan yang dieksekusi

- `npx vitest run --project web`: 14 berkas, 198 test PASS.
- `npx vitest run --project api`: 12 berkas PASS, 167 test PASS; satu berkas migrasi DB (13 test) SKIPPED tanpa `DATABASE_MIGRATION_URL`. Connection test mencatat PostgreSQL NOT RUN/BLOCKED karena `DATABASE_URL` tidak dikonfigurasi.
- API HTTP tests untuk workbench: 3/3 PASS setelah diizinkan membuka listener lokal.
- Live local HTTP smoke: `/health` 200; UC-01 dataset 200 dengan 2 baris UJI; validasi negatif EXPECTED 200, INVALID, `MISSING_REFERENCE`; Vite root 200.
- Live local route smoke: GET UC-01 sampai UC-15 seluruhnya 200 dengan role demo sesuai matriks (jumlah baris 0–8 sesuai dataset/sumber aktual per UC).
- Live local import API smoke: POST skenario valid dan negatif untuk EXPECTED, COMMITMENT, RECEIVING, STOCK, COUNT seluruhnya HTTP 200; lima valid berstatus VALID, lima negatif berstatus INVALID. Ini bukan structural/API acceptance/E2E QA.
- Negative role boundary: test HTTP WAREHOUSE membuka UC-01 mendapat 403; header role tetap hanya simulasi dan bukan kontrol akses production.
- `npm run typecheck --workspaces --if-present`, `npm run lint`, `npm run build`: PASS.
- `python3 scripts/check_repository.py --workspace`: 181 berkas diperiksa, 0 temuan.
- `E2E` dan browser automation: NOT RUN. Tidak ada klaim QA Sprint 5.
- PR #70 snapshot: open, non-draft, head `55e2578fae3df874f53cb3d9ade3bcb3ef33fe74`, base `main`, 138 changed files terhadap main, body masih template. CI `Repository & Application CI` pada head itu SUCCESS (run `47706466695`), tetapi bukan approval atau alasan untuk merge. Base update dan convert-to-draft ditolak integrasi dengan 403.

## Batas dan blocker untuk UJI-ready penuh

1. Empat belas screen sebelumnya berasal dari placeholder; branch ini memasang satu UJI workbench interaktif dan sumber backend per UC, tetapi belum memiliki layout/flow domain khusus serta browser smoke independen untuk setiap use case.
2. File upload dan structural validation belum diintegrasikan. Adapter struktural PR #27 tidak berada di `develop`; business validator tidak menggantikan parser/structural adapter. UC-01/02/03/09/10 belum memenuhi definisi UJI-ready penuh.
3. Role dan session saat ini simulasi frontend. API demo membaca role header yang dapat diubah client; ini bukan autentikasi/otorisasi aman. Auth backend dan warehouse assignment perlu disediakan oleh pemilik SRS-47/48.
4. PostgreSQL, persistence, audit durable, preview staging, commit, dan reset DB tidak tersedia pada workbench ini. Event audit hanya tersimpan selama proses berjalan.
5. PR #70 tetap base `main`, non-draft, dan body template; base update serta Draft conversion ditolak GitHub integration HTTP 403. Perubahan sesi ini masih local-only, belum ter-push/terintegrasi di `develop`.
