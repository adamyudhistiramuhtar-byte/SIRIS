# Matriks Evidence UJI — Snapshot Remediasi SRS-34

Dokumen ini memisahkan status kode yang dapat dicoba dari acceptance bisnis dan verifikasi browser/database yang belum dilakukan. PR #70 pada snapshot audit sebelum remediation berstatus **Open, Draft**, dengan base `develop` dan 26 changed files. Angka 26 adalah snapshot sebelum file remediasi ini ditambahkan; jumlah file PR akan berubah setelah commit baru. PR tidak dinyatakan merged.

## Status use case

Status di bawah merupakan klasifikasi evidence pada workbench, bukan klaim bahwa use case memenuhi seluruh acceptance criteria proyek.

| UC | Evidence implementasi yang tersedia | Unit/service test | HTTP/API test | Browser interaction | Database integration | Business-flow acceptance | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UC-01 EXPECTED | Fixture normalized UJI dan validator internal; structural parser/upload belum terhubung | PASS | PASS untuk route dataset/validasi pada snapshot sebelumnya | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-02 COMMITMENT | Fixture INITIAL/CHANGE dan validator internal | PASS | PASS pada service; route khusus belum diverifikasi terpisah | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-03 RECEIVING | Fixture penerimaan dan validator internal | PASS | PASS pada service; route khusus belum diverifikasi terpisah | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-04 Exception Inbound | Kandidat sintetis bertanda PROPOSED | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-05 Pemberitahuan | Empty state; sumber, kategori, dan pemicu masih OPEN | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | BLOCKED |
| UC-06 Referensi Material WO | Referensi sintetis berlabel UJI, bukan data WO aktual | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-07 Riwayat Inbound | EXPECTED dan event INITIAL/CHANGE dimuat melalui API workbench | PASS model/service | PASS snapshot sebelumnya | Route-level component/API mock regression tersedia; browser nyata NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-08 Metrik Supplier | Hasil candidate dari fixture UJI; definisi/eligibility OPEN | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-09 Impor Stok | Saldo decimal string dan cutoff UJI, tanpa agregasi movement | PASS | PASS pada service; route khusus belum diverifikasi terpisah | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-10 Hitung Fisik | Fixture counted zero/null dan validator internal | PASS | PASS pada service; route khusus belum diverifikasi terpisah | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-11 Bukti Kartu Stok | Metadata sintetis, view-only; tidak ada upload/download/retrieval | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-12 Rekonsiliasi | Contoh read-only dari STOCK/COUNT; tidak commit | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-13 Riwayat Selisih | Contoh simulasi sintetis berlabel, bukan riwayat persisten | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-14 Metrik Persediaan | I-VAR candidate UJI dengan keterbatasan yang dicatat | PASS model/service | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-15 Audit Proses | Audit simulasi in-memory dengan reset | PASS record/sanitization/reset | PASS route tests untuk guard/reset pada remediation | NOT RUN | NOT RUN | NOT RUN | PARTIAL |
| UC-16 Validasi Internal | Business validator lima kind dipanggil internal workbench; tidak ada layar publik | PASS validator/service tests | PASS pada API service; new environment-guard tests included in remediation | NOT RUN | NOT RUN | NOT RUN | PARTIAL |

## Snapshot pemeriksaan dan remediation

- Baseline implementasi PR #70 yang diaudit: branch `feature/SRS-34-business-validator`, PR target `develop`, status Draft. SHA final remediation tidak dicatat di dokumen snapshot ini agar dokumen tidak menjadi stale setelah commit; gunakan laporan sesi untuk commit dan evidence yang tepat.
- Sebelum remediation, audit terhadap PR mencatat 26 changed files. Jumlah tersebut tidak termasuk perubahan remediation.
- Evidence lama yang tersedia pada baseline sebelum remediation: web 198 PASS; API 167 PASS dengan 13 migration tests skipped; typecheck, lint, dan build PASS. CI lama tidak membuktikan hasil pada commit remediation.
- Pada verifikasi remediation: API suite **179 PASS**, 13 migration tests **SKIPPED** karena database migrasi tidak dikonfigurasi; web suite **197 PASS**. Typecheck, lint, build, repository check (182 file, 0 temuan), dan `git diff --check` **PASS**. HTTP route tests termasuk dalam API suite yang berjalan dengan izin loopback.
- Route UJI kini dirancang fail-closed: default nonaktif; harus diaktifkan secara eksplisit; tetap nonaktif pada production. Header role hanya simulasi dan bukan autentikasi/authorization production.
- PostgreSQL integration: **NOT RUN**. Browser E2E: **NOT RUN**. Business-flow acceptance: **NOT RUN**.
- ACTUAL tetap tidak diaktifkan. UC-11 dan UC-12 tetap view-only. UC-16 tetap validator internal tanpa layar publik.

## Blocker dan batas klaim

1. Structural adapter/file upload PR #27, preview/persistence, dan commit flow belum menjadi bukti integrasi penuh di `develop`; validator Fase A hanya memproses normalized fixture UJI.
2. Header role workbench adalah kontrol demo yang dapat diubah client. Integrasi autentikasi dan authorization production belum dibuktikan.
3. PostgreSQL, persistence preview/audit, dan full business workflow belum diverifikasi.
4. Keputusan PROPOSED, OPEN, dan SOURCE REQUIRED tetap demikian. Duplicate dari candidate key tersebut adalah diagnostic nonblocking; bukti resolver lintas batch terbatas pada snapshot yang benar-benar disediakan.
5. UC-05 tetap BLOCKED karena sumber, kategori, dan pemicu notifikasi belum ditetapkan.
6. Tidak ada klaim seluruh UC UJI-ready, SRS-34 selesai, QA formal lulus, atau release-ready.

## Hasil aktual setelah remediation

Lengkapi bagian ini hanya berdasarkan hasil pemeriksaan pada commit remediation. Jangan menyalin CI atau hasil test baseline lama seolah-olah dijalankan pada HEAD baru.

| Pemeriksaan | Status | Evidence/commit |
| --- | --- | --- |
| API suite, termasuk validator dan HTTP environment guard | PASS — 179; 13 migration tests SKIPPED | Laporan eksekusi remediation; loopback diizinkan |
| Web suite, termasuk reset/loading dan route-level UC-07 | PASS — 197 | Laporan eksekusi remediation |
| Typecheck, lint, build, repository check, diff check | PASS; repository check 182 file / 0 temuan | Laporan eksekusi remediation |
| PostgreSQL integration | NOT RUN | Environment/DB integration tidak dijalankan pada task ini |
| Browser E2E | NOT RUN | Tidak ada browser E2E yang dijalankan pada task ini |
| Independent review | PENDING | Belum ada review independen pada HEAD remediation |
