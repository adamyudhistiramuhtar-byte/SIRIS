# Paket Keputusan PM — Sprint 4 Review Follow-up

- Tanggal: 2026-12-10 13:16 WIB
- Baseline kode: `7ff0e12` pada `feature/adam-sprint4-vertical-integration`
- PR: #77
- Status: **SEMUA ITEM MENUNGGU KEPUTUSAN PM. Tidak ada keputusan baru yang ditetapkan oleh agen.**
- Batas: tidak ada perubahan kode, skema, kontrak, atau pengujian pada Sprint 4.

## Ringkasan

Paket ini merangkum keputusan yang masih terbuka setelah rekonsiliasi live GitHub dan Jira. Item yang sudah diputuskan pada `PM_DECISION_REGISTER.md` tidak diulang sebagai pertanyaan; dokumen ini hanya mencatat implementasi yang belum selaras atau pertanyaan baru dari reviewer.

## PMD-01 — Representasi batch INVALID pada riwayat impor

- **Perilaku saat ini:** validasi menyimpan `status='VALIDATED'` dan `preview_state='INVALID'` untuk hasil tidak valid; `GET /imports/:batchId/preview` mengembalikan `state='INVALID'`; `GET /imports` memetakan hanya status DB sehingga batch INVALID tampil sebagai `PREVIEW_READY`.
- **Sumber:** `apps/api/src/modules/imports/import-preview.service.ts:191`, `apps/api/src/modules/imports/imports.routes.ts:165`, `apps/api/src/modules/imports/batch-status.ts:5-10`.
- **Referensi:** PM-004; DOC-08; catatan reviewer SRS-52 komentar `10390` butir 4.
- **Risiko:** klien dapat membaca riwayat sebagai "siap preview" meskipun preview INVALID. Commit tetap ditahan oleh `domain-commit.ts:75-76`, sehingga bukan risiko penulisan data.
- **Opsi:**
  - A. `GET /imports` memakai `preview_state` untuk menurunkan `INVALID`; tidak mengubah schema.
  - B. Tambah status DB khusus INVALID; butuh migrasi/CHECK.
  - C. Pertahankan mapping sekarang dan dokumentasikan bahwa `PREVIEW_READY` hanya berarti "sudah pernah divalidasi".
- **Rekomendasi:** A, karena konsisten dengan `GET preview`, tanpa migrasi, dan dapat diuji di Sprint 5.
- **Dampak:** `imports.routes.ts`, `batch-status.ts`, tipe `BatchStatus` web, tes riwayat.
- **Memblokir PR #77?** Tidak memblokir secara teknis; perlu keputusan sebelum review frontend/API dinyatakan selesai.

## PMD-02 — Baseline migrasi, tabrakan 004–008, dan ledger

- **Perilaku saat ini:** branch #77 memakai `001`–`010` dengan ledger `siris_schema_migrations`; PR #71 memakai baseline `bbc66f2` dengan nomor 004–008 yang berbeda; `proposed/013` (dulu `proposed/011`) dan `proposed/012` belum diterapkan.
- **Sumber:** `database/migrations/001`–`010`, `scripts/migrate.mjs`, `database/migrations/proposed/013` (dulu `011`), `database/migrations/proposed/012`.
- **Referensi:** PM-001; komentar SRS-52 `10390` butir 1; review #70.
- **Risiko:** drift checksum, migrasi terlewat, `UNIQUE` idempotency hilang, dan kegagalan deploy jika dua jalur dijalankan pada DB yang sama.
- **Opsi:**
  - A. Pertahankan `001`–`010` #77 sebagai kanonik; tulis ulang isi #71 menjadi migrasi forward-only setelah inventaris.
  - B. Jadikan baseline #71 kanonik; rebase #77 dan tulis ulang migrasi.
  - C. Dua ledger terpisah; **ditolak** karena risiko drift.
- **Rekomendasi:** A, dengan inventaris read-only per environment dan larangan apply `011/012` sebelum keputusan.
- **Dampak:** migrasi, ledger, checksum, docs migrasi, PR #71.
- **Memblokir PR #77?** Ya untuk merge/deploy; tidak untuk review kode.

## PMD-03 — Allowlist audit untuk enam kode penolakan dan legacy

- **Perilaku saat ini:** penulisan baru memakai `import.*`; pembacaan legacy `IMPORT_*` didukung; tabel audit #77 hanya membatasi panjang action; allowlist reason code #22 belum memuat enam kode SRS-52.
- **Sumber:** `apps/api/src/audit/audit.repository.ts:3-16`, `database/migrations/008_uji_audit_events.sql`, `development-docs/PM_DECISION_REGISTER.md`.
- **Referensi:** PM-002; komentar SRS-52 `10390` butir 2.
- **Risiko:** penolakan bisnis tidak memiliki `reason_code` yang dapat difilter; penambahan CHECK tanpa `NOT VALID` dapat menolak baris legacy.
- **Opsi:**
  - A. Tambah enam kode persis ke allowlist #22 dan pertahankan legacy; migrasi forward-only.
  - B. Simpan enam kode hanya di `context_safe`, bukan `reason_code`.
  - C. Ubah CHECK tanpa kompatibilitas legacy; **ditolak**.
- **Rekomendasi:** A, dengan migrasi forward-only dan verifikasi pada Sprint 5.
- **Dampak:** allowlist audit, migrasi baru, filter audit, docs.
- **Memblokir PR #77?** Ya untuk klaim audit lengkap; tidak untuk merge teknis.

## PMD-04 — Kode error API-05 dan teks reason pada audit

- **Perilaku saat ini:** `reason` wajib 1–500; replay owner mengembalikan 200; non-owner 404; state tidak valid memakai `BATCH_STATE_INVALID`; teks reason disalin ke `context_safe` audit.
- **Sumber:** `apps/api/src/modules/imports/imports.routes.ts:283-360`.
- **Referensi:** PM-005; DOC-09 API-05; komentar SRS-52 `10390` butir 5; permintaan Luthfi agar reason bebas tidak masuk audit/log.
- **Risiko:** nama error tidak konsisten dengan #71 (`STATE_CONFLICT`); teks bebas berpotensi memuat data sensitif.
- **Opsi:**
  - A. Pertahankan `BATCH_STATE_INVALID`; audit menyimpan `reason_code='USER_CANCELLED'` dan bukan teks bebas.
  - B. Seragamkan ke `STATE_CONFLICT`; tetap simpan teks reason.
  - C. Simpan teks reason hanya pada log operational terbatas, bukan audit.
- **Rekomendasi:** A untuk kode error (selaras implementasi #77 dan katalog saat ini), dan A untuk audit (redaksi teks bebas) setelah keputusan PM.
- **Dampak:** route cancel, audit, UI error mapping, docs API-05.
- **Memblokir PR #77?** Ya untuk review keamanan; bukan untuk fungsional dasar.

## PMD-05 — Penegakan mode ACTUAL pada cancel/validate/preview

- **Perilaku saat ini:** commit menolak `mode !== 'UJI'`; `findOwnedBatch` tidak memfilter mode; staging selalu menulis `UJI`; DB CHECK mengizinkan `ACTUAL`.
- **Sumber:** `apps/api/src/modules/imports/domain-commit.ts:71`, `apps/api/src/modules/imports/import-staging.repository.ts:298-310`, `database/migrations/001_initial_schema.sql:47`.
- **Referensi:** PM-006.
- **Risiko:** jika baris ACTUAL pernah ada, cancel/validate/preview dapat memprosesnya; saat ini tidak ada jalur API yang membuat ACTUAL.
- **Opsi:**
  - A. Tambah guard eksplisit `mode === 'UJI'` pada cancel/validate/preview dengan `422 MODE_NOT_ENABLED`.
  - B. Filter `mode='UJI'` pada query; ACTUAL menjadi 404.
  - C. Terima sebagai risiko terdokumentasi karena create selalu UJI.
- **Rekomendasi:** A, dengan perluasan tipe yang jujur dan test Sprint 5.
- **Dampak:** route import, repository, tipe, tes.
- **Memblokir PR #77?** Tidak; defense-in-depth untuk Sprint 5.

## PMD-06 — Retensi `validation_issues` saat validasi ulang

- **Perilaku saat ini:** setiap validasi menghapus `validation_issues` batch lalu menulis hasil terbaru; audit validasi tetap tersimpan.
- **Sumber:** `apps/api/src/modules/imports/import-preview.service.ts:172`.
- **Referensi:** komentar SRS-52 `10390` butir 1 (pertanyaan penghapusan data).
- **Risiko:** riwayat temuan per percobaan hilang; audit hanya menyimpan hitungan, bukan detail issue.
- **Opsi:**
  - A. Pertahankan hanya hasil terbaru (perilaku sekarang) dan dokumentasikan.
  - B. Simpan percobaan validasi (kolom attempt/version) — perubahan schema.
  - C. Tulis issue ke audit `context_safe` — berisiko membengkak/data sensitif.
- **Rekomendasi:** A untuk Sprint 4; B dipertimbangkan jika kebutuhan audit detail disetujui.
- **Dampak:** preview service, schema jika B, dokumentasi.
- **Memblokir PR #77?** Tidak.

## PMD-07 — Kode error cutoff STOCK/COUNT tanpa `cutoff_id`

- **Perilaku saat ini:** metadata tanpa cutoff menghasilkan issue `INVALID_FILE` pada `field='cutoff_id'`.
- **Sumber:** `apps/api/src/modules/import-validation/validation-service.ts:197-199`; tes `apps/api/src/tests/import-validation.test.ts:257-260`.
- **Referensi:** review #70 butir 3; disebut keputusan `10152` butir 3 sebagai `INVALID_METADATA`.
- **Risiko:** klasifikasi error tidak konsisten; UI dapat menampilkan kategori berkas padahal masalah ada di metadata.
- **Opsi:**
  - A. Ubah ke `INVALID_METADATA` dan perbarui tes/UI pada Sprint 5.
  - B. Pertahankan `INVALID_FILE` dan dokumentasikan.
- **Rekomendasi:** A jika referensi `INVALID_METADATA` terkonfirmasi sebagai keputusan; perubahan tidak dilakukan sekarang karena tes eksisting mengharapkan `INVALID_FILE` dan Sprint 4 melarang perubahan tes.
- **Dampak:** validator, tes, UI pesan validasi.
- **Memblokir PR #77?** Tidak; perbaikan terkontrol di Sprint 5.

## PMD-08 — Duplikat COUNT: warning vs UNIQUE constraint

- **Perilaku saat ini:** duplikat `material_code+uom` menghasilkan `DUPLICATE_SOURCE` severity WARNING dan tidak memblokir validasi; `proposed/012`/desain 010 memiliki UNIQUE `(session_id, material_id, uom)`.
- **Sumber:** `apps/api/src/modules/import-validation/validation-service.ts:388-395`; `database/migrations/proposed/012`.
- **Referensi:** review #70 butir 4; SRS-52.
- **Risiko:** batch lolos preview tetapi gagal saat commit sebagai `TRANSACTION_FAILED`.
- **Opsi:**
  - A. Jadikan duplikat COUNT error yang memblokir preview.
  - B. Longgarkan UNIQUE atau definisikan dedupe sebelum commit.
  - C. Biarkan warning dan tangani konflik commit.
- **Rekomendasi:** A sebelum writer COUNT diaktifkan.
- **Dampak:** validator, kontrak commit COUNT, tes.
- **Memblokir PR #77?** Tidak untuk preview; ya untuk commit COUNT.

## PMD-09 — API-01 header wajib, expiry replay, dan retensi

- **Perilaku saat ini:** `Idempotency-Key` opsional; tanpa key tetap membuat batch; replay memeriksa status `COMPLETED` dan fingerprint; `expires_at` tidak diperiksa; retensi mengikuti OD-08.
- **Sumber:** `apps/api/src/modules/imports/imports.routes.ts:194-219`, `apps/api/src/modules/imports/import-staging.repository.ts:129-219`.
- **Referensi:** PM-003; DOC-07/09; OD-08; komentar SRS-52 `10390` butir 3.
- **Risiko:** klien lama tanpa key tidak idempoten; replay record kedaluwarsa dapat diterima.
- **Opsi:**
  - A. Wajibkan header pada rilis berikutnya; periksa `expires_at`; tentukan retensi.
  - B. Pertahankan opsional untuk kompatibilitas; dokumentasikan.
- **Rekomendasi:** A untuk Sprint 5 setelah OD-08; bukan perubahan Sprint 4.
- **Dampak:** route stage, frontend, kontrak API, migrasi/retensi.
- **Memblokir PR #77?** Tidak untuk review saat ini.

## PMD-10 — Representasi EXPIRED dan housekeeping

- **Perilaku saat ini:** `410 PREVIEW_EXPIRED` dihitung dari `preview_expires_at`; tidak ada status DB `EXPIRED`; belum ada housekeeping.
- **Sumber:** `apps/api/src/modules/imports/import-preview.service.ts:232-240`; DOC-08; review BE-11.
- **Referensi:** komentar SRS-52 `10390` butir 8.
- **Risiko:** riwayat dapat menampilkan `PREVIEW_READY` untuk preview kedaluwarsa.
- **Opsi:**
  - A. Status turunan API `EXPIRED` tanpa perubahan schema.
  - B. Status DB + migrasi/CHECK.
  - C. Tidak menampilkan status turunan; hanya 410 saat dibuka.
- **Rekomendasi:** A, dengan field derivasi eksplisit dan tes Sprint 5.
- **Dampak:** response preview/history, UI, dokumentasi.
- **Memblokir PR #77?** Tidak.

## PMD-11 — Domain commit dan sumber otoritatif

- **Status:** sudah terdokumentasi lengkap di `PM_DECISION_REGISTER.md`; kelima writer tetap `SOURCE_REQUIRED`.
- **Keputusan yang diminta:** setujui/tunda schema dan aturan per kind (EXPECTED, COMMITMENT, RECEIVING, STOCK, COUNT); jangan aktifkan writer tanpa sumber.
- **Rekomendasi:** tunda; tidak ada perubahan pada paket ini.

## PMD-12 — UC-11 dan UC-13

- **Status:** `PM-008` dan `PM-009` OPEN.
- **Keputusan yang diminta:** sumber bukti stok dan riwayat rekonsiliasi.
- **Rekomendasi:** tetap `SOURCE_BLOCKED` sampai sumber disediakan.

## Urutan Keputusan yang Disarankan

1. PMD-02 (migrasi) — menentukan fondasi semua pekerjaan database.
2. PMD-03 dan PMD-04 (audit/API-05) — menentukan kontrak keamanan dan audit.
3. PMD-01 dan PMD-10 (status preview) — menentukan perilaku UI/API.
4. PMD-05 dan PMD-06 (defense-in-depth/retensi).
5. PMD-07, PMD-08, PMD-09 (validasi/idempotency) sebelum Sprint 5.
6. PMD-11 dan PMD-12 tetap ditunda.

## Batas Verifikasi

- Tidak ada test suite yang dijalankan.
- Semua perilaku di atas dibaca dari kode dan dokumen; status implementasi runtime adalah `PENDING VERIFICATION`.
- Tidak ada perubahan schema, migration, API contract, atau domain writer yang dilakukan.
