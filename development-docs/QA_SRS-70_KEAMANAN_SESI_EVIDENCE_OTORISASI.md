# QA SRS-70: Verifikasi Keamanan Sesi, Evidence, dan Otorisasi

## 1. Identitas

| Butir | Nilai |
|---|---|
| Item Jira | SRS-70, "Memverifikasi keamanan sesi, evidence, dan otorisasi" |
| Cabang | `test/SRS-70-keamanan-sesi-evidence-otorisasi` |
| Basis | `origin/development` pada `19ed06a5eb7d04f32e832d81ae1e0a4cc3801a8d` (sama dengan `origin/develop`, tidak ada selisih) |
| Jenis perubahan | Hanya file tes dan dokumen ini. Tidak ada perubahan kode produksi, SQL, migrasi, `database/`, `.env`, atau Docker. |
| Data | Seluruhnya data **UJI**. Tes unit memakai repository palsu di memori; tes integrasi membuat gudang, akun, dan stock line UJI mandiri per run di database CI. Tidak ada data ACTUAL yang dipakai atau disentuh. |
| Ketergantungan | SRS-70 masih diblokir SRS-67 (gate integrasi). Pekerjaan ini adalah persiapan mandiri sesuai komentar Jira 10247. |

## 2. Acceptance criteria yang diacu

Dari Jira SRS-70: Management tidak memperoleh raw, content, atau storage key; file tidak sah ditolak; denial dan audit terbukti; target NFR yang belum diketahui tidak diberi PASS. Rincian tugas memecahnya menjadi AC-a sampai AC-f:

- AC-a: role Management tidak memperoleh raw, content, atau storage key evidence.
- AC-b: file evidence tidak sah (tipe, ukuran, target) ditolak.
- AC-c: akses tanpa sesi atau dengan sesi tidak sah ditolak.
- AC-d: permintaan mengubah data tanpa token CSRF yang benar ditolak.
- AC-e: akses lintas gudang atau lintas role ditolak.
- AC-f: setiap penolakan menghasilkan audit event yang sesuai tanpa membocorkan data sensitif.

## 3. Tes yang sudah ada (tidak digandakan)

| File | Cakupan yang relevan |
|---|---|
| `apps/api/src/auth/auth.routes.test.ts` | Menolak tanpa sesi, sesi tidak valid, dan sesi kedaluwarsa; role diambil dari sesi server dan penolakan lintas role; revoke sesi lama saat login kedua; CSRF pada logout; origin tidak tepercaya; fail closed saat auth nonaktif. |
| `apps/api/src/auth/auth.service.test.ts` | Sesi opaque; user tidak dikenal atau password salah; sesi invalid, kedaluwarsa, revoked; CSRF terikat ke sesi; logout me-revoke sesi. |
| `apps/api/src/auth/auth.middleware.test.ts` | Aktor dari sesi tepercaya; matriks role per use case; gudang yang diminta harus termasuk penugasan. |
| `apps/api/src/tests/evidence-policy.test.ts` | MIME dan signature, file kosong, batas 5 MiB, mutasi tidak diizinkan, target hilang, gudang lain, ACTUAL, Management, target XOR. |
| `apps/api/src/tests/evidence-structure.test.ts`, `prepare-private-evidence.test.ts`, `private-evidence-storage.test.ts` | Validasi struktur file, persiapan file privat, dan penyimpanan privat. |
| `apps/api/src/tests/audit-repository.test.ts`, `error-log-redaction.test.ts` | Insert-only audit, daftar reason code, redaksi log galat. |
| `tests/integration/domain-commit.postgres.test.ts` | "SRS-28 evidence privat": unggah 201, metadata, content, replay, konflik 409, PURCHASING 403, 413, audit SUCCESS; commit lintas scope oleh Management 404. |
| `tests/integration/import-preview.postgres.test.ts` | Tanpa CSRF 403, origin salah 403, role terlarang 403, gudang salah 403 dengan audit `import.stage`/`import.validate`/`import.cancel` DENIED ACCESS_DENIED. |
| `tests/integration/evidence-cleanup.postgres.test.ts`, `audit-lineage.postgres.test.ts` | Cleanup objek yatim; lineage audit. |

## 4. Tes baru

1. `apps/api/src/tests/srs70-evidence-session-security.test.ts` (unit/route, tanpa database). Memakai `createRequireAuth`, `createRequireCsrf`, `createEvidenceRouter`, dan `PrivateEvidenceStorage` asli; hanya repository sesi dan database yang dipalsukan. Berjalan lokal dan di CI.
2. `tests/integration/srs70-security.postgres.test.ts` (integrasi PostgreSQL, sesi login nyata). Opt-in dengan `SIRIS_RUN_PG_IMPORT_TESTS=true` dan `PRIVATE_STORAGE_ROOT`, sehingga hanya berjalan di CI.

## 5. Tabel kasus

Status FAIL pada kasus `it.fails` berarti perilaku yang diharapkan belum dipenuhi kode produksi; tes itu sendiri tercatat lulus di CI karena memang diharapkan gagal. Kolom "Status" hanya PASS bila kasus benar-benar dijalankan dengan bukti SHA dan nomor run CI. Hasil lokal dicatat sebagai keterangan, bukan sebagai PASS.

| ID | AC | Jenis tes | Kasus | Status | Alasan |
|---|---|---|---|---|---|
| S70-U01 | a | Unit/route | Management 403 pada unggah, metadata, dan content; respons tanpa storage key atau hash | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U02 | a | Unit/route | Metadata untuk pemilik sah hanya berisi 5 kunci publik; content `private, no-store` dan `attachment` | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U03 | b | Unit/route | Tipe `text/plain` 422 INVALID_FILE; lebih dari 5 MiB 413; target bukan UUID 400; target tidak ada 404; tanpa baris, kunci, atau file | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U04 | b | Unit/route | Signature tidak cocok (byte PDF dinyatakan PNG) ditolak tanpa baris, kunci, atau file | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U05 | b | Unit/route (tes biasa sejak `30247dd`) | Signature tidak cocok ditolak 422 `INVALID_FILE`, tanpa sisa, audit FAILURE | PASS | Di cabang perbaikan: run CI #265 pada `30247dd`, lulus. Sebelumnya FAIL (`it.fails`, run #259 pada `d50b588`). TEMUAN SRS70-01 diperbaiki. |
| S70-U06 | c | Unit/route | Tanpa cookie, token tidak dikenal, sesi kedaluwarsa, dan sesi revoked 401 pada metadata, content, dan unggah | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U07 | d | Unit/route | Tanpa header CSRF, header tidak cocok, CSRF milik sesi lain, origin tidak tepercaya 403 tanpa efek | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U08 | e | Unit/route | Gudang B membaca evidence gudang A 404 tanpa bocor; unggah ke gudang lain, ke baris ACTUAL, atau sebagai PURCHASING 403 | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U09 | f | Unit/route | Audit SUCCESS `context_safe` tepat `{evidence_id, stock_line_id}` | PASS | Run CI #259 pada `d50b588`, lulus. |
| S70-U10 | f | Unit/route (tes biasa sejak `30247dd`) | Penolakan unggah lintas gudang dan ke baris ACTUAL menulis audit `evidence.create` DENIED, konteks hanya `stock_line_id` | PASS | Di cabang perbaikan: run CI #265 pada `30247dd`, lulus. Sebelumnya FAIL (`it.fails`, run #259 pada `d50b588`). TEMUAN SRS70-02 diperbaiki. |
| S70-P01 | a, b, c, d, e, f | Integrasi PostgreSQL | Sesi nyata: Management 403, scope WAREHOUSE gudang lain 404/403, file tidak sah, CSRF salah 403, tanpa sesi dan setelah logout 401, tidak ada baris evidence tambahan, audit SUCCESS tanpa kunci privat | PASS | Run CI #259 pada `d50b588`, lulus. Tes PostgreSQL benar-benar berjalan (tidak ter-skip). |
| S70-P02 | e, f | Integrasi PostgreSQL | Unggah import ke gudang lain 403 dengan audit `import.stage` DENIED ACCESS_DENIED, `batch_id` null, `context_safe` hanya `{kind}` | PASS | Run CI #259 pada `d50b588`, lulus. Tes PostgreSQL benar-benar berjalan (tidak ter-skip). |
| S70-P03 | f | Integrasi PostgreSQL (tes biasa sejak `30247dd`) | Penolakan unggah evidence lintas gudang menulis tepat satu audit `evidence.create` DENIED `ACCESS_DENIED`, `batch_id` null, konteks hanya `stock_line_id`, tanpa baris evidence | PASS | Di cabang perbaikan: run CI #265 pada `30247dd`, lulus sebagai tes biasa terhadap PostgreSQL CI. Sebelumnya FAIL (`it.fails`, run #259). TEMUAN SRS70-02 diperbaiki. |

Hasil lokal pada SHA basis `19ed06a` plus file tes ini: `ALLOWED_ORIGIN=http://localhost:5173 npx vitest run --project api --exclude 'tests/integration/**'` menghasilkan 37 file dan 398 tes lulus (termasuk 23 tes baru SRS-70; dua di antaranya `it.fails` yang memang gagal sesuai temuan). `npm run typecheck` dan `npm run lint` lulus. Tes PostgreSQL ter-skip lokal karena opt-in.

## 6. Temuan

| ID | Ringkasan | Bukti | Dampak | Tindak lanjut |
|---|---|---|---|---|
| SRS70-01 | Unggah evidence dengan signature tidak cocok (misalnya byte PDF dengan tipe `image/png`) dijawab 500 INTERNAL_SERVER_ERROR, bukan 4xx. `preparePrivateEvidence` melempar `Error` biasa sehingga tidak dipetakan ke AppError. | S70-U05 (`it.fails`). Penolakan tetap terjadi: tidak ada baris, kunci, atau file yang tersisa (S70-U04). | Klien tidak mendapat kode galat yang bisa ditindaklanjuti; galat tercatat sebagai kesalahan server. | Diperbaiki di cabang `fix/SRS-70-evidence-4xx-dan-audit-penolakan` (PR #94, bertumpuk di #92), commit `30247dd`, run CI #265 lulus. Penerimaan perbaikan diputuskan Adam. |
| SRS70-02 | Route evidence tidak menulis audit untuk penolakan apa pun (role, gudang, mode ACTUAL, file tidak sah). Audit hanya ditulis untuk unggah sukses. Route import sudah menulis audit DENIED. | S70-U10 dan S70-P03 (`it.fails`). | AC "denial dan audit terbukti" belum terpenuhi untuk evidence. | Diperbaiki di cabang `fix/SRS-70-evidence-4xx-dan-audit-penolakan` (PR #94), commit `30247dd`, run CI #265 lulus: lintas gudang DENIED `ACCESS_DENIED`, baris ACTUAL DENIED `MODE_NOT_ENABLED`, isi file tidak sah FAILURE `INVALID_FILE`. Penolakan karena role terjadi sebelum target dibaca dan belum diaudit. Penerimaan perbaikan diputuskan Adam. |

## 7. Tidak dicakup

- **Target NFR yang belum diketahui** tidak diberi PASS. Dokumen ini tidak menetapkan atau menilai angka target seperti durasi sesi, batas percobaan login, waktu respons, atau kebijakan retensi audit. Selama target NFR terkait belum ditetapkan di SRS final, statusnya TIDAK TERVERIFIKASI.
- **Tes sesi penuh end-to-end** (browser, cookie lintas halaman, alur login sampai unggah evidence lewat antarmuka) membutuhkan gate integrasi SRS-67 dan belum dijalankan. Tes PostgreSQL di sini memakai sesi login nyata lewat API, bukan lewat antarmuka.
- Aturan bisnis UC-04, UC-05, dan UC-06 tidak diuji karena belum ada acuan final; tidak ada aturan yang dikarang.
- Penolakan lintas gudang untuk endpoint selain evidence dan import tidak ditambah di sini karena sudah dicakup tes yang ada (bagian 3).
- Tidak ada pengujian terhadap data ACTUAL, staging, `siris-pg-uji`, atau `siris_uji`.
- `POST /evidence/cleanup` dapat dijalankan oleh role UC-11 mana pun dan bekerja global; perilaku ini tidak dinilai karena di luar AC SRS-70 dan sudah dicakup `evidence-cleanup.postgres.test.ts`.

## 8. Bukti CI

| Butir | Nilai |
|---|---|
| Workflow | `repository-checks.yml`, dijalankan manual (`workflow_dispatch`) karena workflow belum terpicu otomatis untuk PR dengan base `development` |
| Run | #259 (ID 49102652217) |
| SHA | `d50b5883862319b614e0039d95437f195418d24b` |
| Hasil | Sukses. Job `repository-checks` dan `application-ci` lulus. Lint, typecheck, dan build lulus. |
| Tes | 75 file, 700 tes lulus, tanpa skip. `srs70-evidence-session-security.test.ts` 23 tes; `srs70-security.postgres.test.ts` 3 tes, berjalan terhadap PostgreSQL CI. |

Bukti CI cabang perbaikan:

| Butir | Nilai |
|---|---|
| Cabang | `fix/SRS-70-evidence-4xx-dan-audit-penolakan` (PR #94, Draft, base cabang PR #92) |
| Run | #265 (ID 49117427710), `workflow_dispatch` |
| SHA | `30247dd` |
| Hasil | Sukses. Job `repository-checks` dan `application-ci` lulus. 75 file dan 701 tes lulus. |
| Tes SRS-70 | `srs70-evidence-session-security.test.ts` 24 tes; `srs70-security.postgres.test.ts` 3 tes, semuanya tes biasa (tanpa `it.fails`) dan berjalan terhadap PostgreSQL CI. |

Pada cabang perbaikan, S70-P03 lulus sebagai tes biasa, sehingga keraguan di run #259 (apakah kegagalan `it.fails` terjadi pada assertion audit atau persiapan data) tidak lagi relevan.
