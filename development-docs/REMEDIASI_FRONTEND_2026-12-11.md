# Laporan Remediasi Frontend SIRIS — Penutupan dan Serah Terima Governance

Tanggal: 11 Desember 2026
Branch: `feature/adam-sprint4-vertical-integration`
HEAD: `625875cb106c65520f885e814111ef6355555b51` (tidak berubah)
Upstream: `origin/feature/adam-sprint4-vertical-integration` (up to date)
Mode data: UJI (simulasi), bukan ACTUAL
Keputusan penyelesaian: **PARTIAL** — pekerjaan independen selesai, dependency wajib masih terbuka (lihat §15)

> Dokumen ini adalah laporan remediasi milik tim pengembang. Dokumen resmi ber-owner
> (PRD, `design.md`, SRS-36, DOC-09, dan catatan tracking PM) **tidak diubah**; usulan
> perubahan disajikan sebagai rekomendasi di §9 untuk keputusan owner.

## 1. Ringkasan Eksekutif

- Pekerjaan frontend yang **tidak** membutuhkan backend atau keputusan PM sudah selesai dan
  diverifikasi: filter audit yang didukung kontrak, konsistensi token, aksesibilitas yang dapat
  diperbaiki, dan state UI.
- Dua kegagalan integration test SRS-44 **bukan regresi kode**. Akar masalahnya adalah
  **konfigurasi lingkungan**: `DATABASE_URL` lokal menunjuk role superuser, padahal SRS-44
  mewajibkan role runtime non-superuser yang terpisah dari role migrasi. Dengan konfigurasi role
  yang benar, test yang sama **lulus 13/13** (bukti di §5).
- Dependency API berikut masih terbuka dan **tidak** diselesaikan dengan workaround palsu:
  API-09 (riwayat inbound), API-13 (create rekonsiliasi), filter periode metrik, serta filter
  periode dan aktor audit (§6).
- Verifikasi browser **belum dijalankan** karena tooling otomasi tidak tersedia; seluruh hasil
  runtime ditandai **PENDING**, bukan PASS (§10).
- **Tidak** dinyatakan UAT READY: verifikasi browser, dependency API wajib, dan keputusan PM
  belum terpenuhi.

## 2. Ruang Lingkup dan Batas

- Remediasi hanya menyentuh frontend `apps/web`. Backend, database, migrasi, kontrak API, dokumen
  resmi, dan PR #77 tidak diubah.
- Data tetap UJI/fixture; tidak ada integrasi palsu dan tidak ada klaim data operasional ACTUAL.
- Dua berkas API yang termodifikasi di worktree sebelum sesi ini
  (`apps/api/src/modules/imports/import-staging.repository.ts` dan
  `import-staging.repository.test.ts`) adalah pekerjaan lama, **bukan** bagian remediasi ini, dan
  tidak disentuh.
- Tidak ada commit, push, merge, atau perubahan PR.
- Berkas `CMD` dan `Global MD` tidak ditemukan di repositori; dicatat sebagai keterbatasan sumber.

## 3. Rekonsiliasi Keadaan Awal

- Branch aktif dan sinkron dengan upstream; HEAD `625875c`.
- Seluruh perubahan berada di working tree dan belum di-commit.
- Baseline web sebelum sesi lanjutan: 20 berkas, 227 test. Setelah penambahan satu test filter
  `batch_id`: 20 berkas, 228 test.

## 4. Implemented Changes

Perubahan baru pada sesi lanjutan ini:

| Berkas | Perubahan |
| --- | --- |
| `apps/web/src/layouts/AppShell.vue` | `aria-hidden="true"` pada ikon item navigasi aktif dan pemisah `\|` Context Strip. |
| `apps/web/src/pages/AuditEventsPage.vue` | Filter `batch_id` (didukung kontrak), pesan galat `400` spesifik UUID, catatan filter yang akurat (periode/aktor belum didukung). |
| `apps/web/src/pages/inbound/InboundHistoryPage.vue` | Menghapus hex literal `#cbd5e1`; memakai token `var(--color-border-strong)`. |
| `apps/web/src/tests/AuditEventsPage.spec.ts` | +1 test: memastikan `batch_id` dikirim ke API. |

Perubahan remediasi sebelumnya yang tetap dipertahankan (tidak diulang): drawer mobile
aksesibel, matriks akses per role, penghapusan route/menu mandiri UC-16, penegakan `viewOnly`
UC-11/UC-12, state loading/empty/error/retry, serta konsistensi token.

Pemindaian ulang tidak menemukan warna mentah, kelas palet Tailwind default, atau ukuran piksel
literal pada halaman (`grep` bersih; hanya token yang tersisa).

## 5. Investigasi Kegagalan Integration SRS-44

### 5.1 Konfigurasi dan sumber kegagalan

- Test: `tests/integration/database/migrations.test.ts` (13 test). Blok runtime-role di-gate
  `describe.skipIf(!runtimeUrl)` dengan `runtimeUrl = process.env.DATABASE_URL`
  (baris 442–468). Blok migrasi di-gate `DATABASE_MIGRATION_URL` (baris 89).
- Konfigurasi vitest: `vitest.config.ts` memasukkan `apps/api/**` dan `tests/integration/**` pada
  project `api`.
- Nilai lingkungan lokal (rahasia disamarkan, hanya atribut non-sensitif):
  - `DATABASE_URL` dan `DATABASE_MIGRATION_URL` **identik**: host `localhost`, port `5432`,
    database `siris_uji`, user `adamyudhistira`.
  - `pg_roles` untuk `current_user`: `rolsuper=true`, `rolcreatedb=true`, `rolcreaterole=true`.
  - `has_schema_privilege(current_user, 'public', 'CREATE') = true`.
  - Tidak ada role `siris_app`/`siris_migrator` pada cluster lokal.
- Rujukan kontrak: `database/README.md` L10–11 (runtime bukan superuser; migrasi DDL terpisah),
  `.env.example` L5/L23–24, `LOCAL_UJI_GUIDE.md` L18–19, dan
  `MATRIKS_INTEGRASI_VERTICAL_SPRINT4_2026-12-08.md` L116 (runtime `siris_app` non-superuser dan
  `siris_migrator` terpisah).

### 5.2 Bukti kegagalan (baseline)

`npx vitest run tests/integration/database/migrations.test.ts` → **11 lulus, 2 gagal**:

1. `tidak memiliki atribut superuser, createdb, atau createrole`
   — diterima `{rolsuper:true, rolcreatedb:true, rolcreaterole:true}`, diharapkan semua `false`.
2. `tidak dapat membuat objek pada schema public`
   — diterima `allowed=true`, diharapkan `false`.

Klasifikasi: **misconfiguration privilege/lingkungan**, bukan regresi kode, bukan state database,
bukan fixture. Berkas test tidak diubah.

### 5.3 Probe terkontrol (tanpa perubahan persisten)

Di dalam satu transaksi: membuat role sementara `NOSUPERUSER NOCREATEDB NOCREATEROLE`,
`SET ROLE`, lalu menjalankan dua query yang sama, kemudian `ROLLBACK`:

- `rolsuper/rolcreatedb/rolcreaterole` = `false` → assertion 1 **WOULD PASS**.
- `has_schema_privilege(current_user,'public','CREATE')` = `false` → assertion 2 **WOULD PASS**.
- Setelah rollback: jumlah role sementara = `0` (bersih).

### 5.4 Eksekusi ulang dengan konfigurasi benar (aman dan netral)

Role runtime sementara `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE` dibuat, `DATABASE_URL`
diarahkan ke role tersebut (database tetap `siris_uji`), lalu **test aktual** dijalankan:

```
Test Files  1 passed (1)
     Tests  13 passed (13)
```

Setelah selesai role sementara di-`DROP` (jumlah tersisa `0`). **Tidak ada** reset database UJI,
tidak ada perubahan data operasional, dan tidak ada role permanen yang ditinggalkan.

### 5.5 Remediasi yang direkomendasikan untuk owner environment (belum dijalankan permanen)

Perlu persetujuan DB admin. Contoh arah (password diisi melalui secret, jangan ditulis di repo):

```sql
CREATE ROLE siris_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '<secret-migrator>';
CREATE ROLE siris_app      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '<secret-runtime>';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE siris_uji TO siris_migrator, siris_app;
GRANT USAGE ON SCHEMA public TO siris_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO siris_app;
```

Lalu set `DATABASE_URL` → `siris_app` dan `DATABASE_MIGRATION_URL` → `siris_migrator`
(migrasi DDL dijalankan sebagai migrator; aplikasi berjalan sebagai runtime non-superuser).

Kesimpulan §5: kedua kegagalan **lingkungan**, bukan cacat kode; dengan konfigurasi SRS-44 yang
benar, seluruh 13 test lulus.

## 6. API Dependency Matrix

Sumber kontrak: `development-docs/09_API_SPECIFICATION.md` (DOC-09). Implementasi: `apps/api/src`.
Test: `apps/api/src/tests` dan `tests/integration`.

| Dependency | Kontrak DOC-09 | Implementasi backend | Test | Frontend-only? | Verdict |
| --- | --- | --- | --- | --- | --- |
| API-09 `GET /inbound/history` (UC-07) | Status "PROPOSED; belum diimplementasikan" (L225–239) | Tidak ada route; hanya `GET /inbound/metrics` | — (tidak ada) | Tidak | **Backend blocker**; UC-07 tetap fixture klien berlabel UJI |
| API-13 `POST /inventory/reconciliations` (UC-12) | Status "PROPOSED; belum diimplementasikan"; `Idempotency-Key` (L289–303) | Tidak ada route POST | — (tidak ada) | Tidak | **Backend blocker**; UC-12 tetap hanya lihat |
| `GET /inventory/reconciliation` (dipakai UI) | Tidak tercatat di DOC-09 (DOC-09 mendefinisikan API-14/API-15) | Ada (pratinjau hanya baca) `reconciliation.routes.ts` L39 | `reconciliation-routes.test.ts` | Ya (sudah dipakai) | **Gap dokumentasi kontrak**, bukan blocker UI |
| Filter periode metrik (UC-08/UC-14) | `period/from/to` opsional (L248, L344) | Skema ketat `{ warehouse_id }` `.strict()` → `period/from/to` ditolak `400` | `metrics-routes.test.ts` hanya menguji `warehouse_id` | Tidak | **Backend blocker**; tanpa kontrol palsu |
| Filter periode audit (UC-15) | API-20 `from`/`to` opsional (L2417–2434) | `querySchema` `.strict()` tanpa `from/to` → ditolak `400` | Tidak ada test route audit | Tidak | **Backend blocker** |
| Filter aktor audit (UC-15) | API-20 **tidak** mendefinisikan filter aktor (hanya `action`, `outcome`) | Tidak ada | Tidak ada | Tidak | **Butuh keputusan kontrak + backend**, bukan frontend-only |
| Drift kontrak audit | API-20 path `GET /audit`, `mode` wajib, `cursor`/`sort` | Implementasi `GET /audit/events`, `mode` dipaksa `UJI`, memakai `limit`/`offset` | Tidak ada test route audit | Tidak | **Gap kontrak/dokumentasi**; perlu keputusan PM/backend |

Catatan: backend audit route (`apps/api/src/modules/audit/audit.routes.ts`) belum memiliki test
route khusus; yang ada hanya `audit-repository.test.ts` (repository). Ini dicatat sebagai gap
pengujian, bukan diubah dalam remediasi frontend.

## 7. Matriks Role-Permission (SRS-36 §6.2)

Halaman `A` terbuka; item "Belum siap" (`source-required`) tampil non-aktif (`aria-disabled`).
Mode selain UJI selalu ditolak (`canViewPage` mengembalikan `false`).

| Role | Halaman terlihat (aktif) | Item "Belum siap" | Aksi diizinkan |
| --- | --- | --- | --- |
| PURCHASING | Beranda, UC-01, UC-02, UC-07, UC-08 | UC-04, UC-05, UC-06 | import/validate/cancel pada UC-01, UC-02 |
| WAREHOUSE | Beranda, UC-03, UC-07, UC-09, UC-10, UC-12, UC-14, UC-15 | UC-04, UC-05, UC-11, UC-13 | import/validate/cancel pada UC-03, UC-09, UC-10 |
| PRODUCTION | Beranda | UC-06 | Tidak ada aksi impor |
| MANAGEMENT | Beranda, UC-08, UC-14 | UC-13 | Tidak ada aksi impor |

Pembatasan global: `commit`, `run_reconciliation`, `upload_evidence`, `download_evidence` ditolak
untuk semua role (PM butir D; belum ada keputusan/endpoint). UC-11/UC-12 hanya lihat. Direct URL
ke route di luar `PAGE_ACCESS` dialihkan ke `/akses-ditolak` oleh `access-guard.ts`.

## 8. Matriks Penyelesaian Use Case

| UC | Status | Keterangan |
| --- | --- | --- |
| UC-01 | Aktif UJI | Impor referensi inbound via API staging nyata. |
| UC-02 | Aktif UJI | Impor janji supplier via API staging bersama. |
| UC-03 | Aktif UJI | Impor penerimaan via API staging bersama. |
| UC-04 | Terblokir sumber | Menu non-aktif; placeholder; tidak ada API/sumber. |
| UC-05 | Terblokir sumber | Menu non-aktif; placeholder; tidak ada API/sumber. |
| UC-06 | Terblokir sumber | Menu non-aktif; placeholder; tidak ada API/sumber. |
| UC-07 | Parsial (backend) | Fixture klien berlabel UJI; API-09 belum diimplementasikan. |
| UC-08 | Parsial | Metrik dari API UJI; filter periode belum didukung backend. |
| UC-09 | Aktif UJI | Impor stok, validasi, preview, cancel. |
| UC-10 | Aktif UJI | Impor hitung fisik, validasi, preview, cancel. |
| UC-11 | Hanya lihat | Upload/download bukti belum disetujui/tersedia. |
| UC-12 | Parsial hanya lihat | `GET /inventory/reconciliation`; API-13 `POST` belum ada. |
| UC-13 | Terblokir sumber | Menu non-aktif; placeholder; tidak ada API. |
| UC-14 | Parsial | Hanya I-VAR; filter periode/run belum didukung backend. |
| UC-15 | Parsial | Filter `batch_id/action/outcome/correlation_id`; periode & aktor belum. |
| UC-16 | Internal | Tidak ada route/menu/halaman mandiri; validasi via API-02 pada alur impor. |

## 9. Documentation Discrepancy Report — UC-16

Konteks: halaman `apps/web/src/pages/ImportValidationPage.vue` dan test-nya **dihapus di working
tree** (belum di-commit; HEAD `625875c` masih memuat berkas tersebut). Penghapusan konsisten dengan
PRD/`design.md`/SRS-36. Dokumen tracking di bawah masih menggambarkan keberadaan layar sehingga
**stale** terhadap kondisi worktree. Tidak ada dokumen resmi yang diubah.

| Dokumen | Lokasi | Isi saat ini (ringkas) | Status vs worktree | Perubahan yang diusulkan (exact) | Owner / keputusan |
| --- | --- | --- | --- | --- | --- |
| `NEXT_TASKS.md` | L7–9 | "Layar validasi UC-16 (`ImportValidationPage.vue`) + route `/imports/validation`, navigasi, matriks akses, tes. Status: selesai pada `1889d81`." | **Stale** (berkas/route sudah dihapus) | Ganti menjadi: "UC-16 bukan layar/route/menu; validasi dijalankan internal via alur impor berizin (API-02 `POST /imports/{batch_id}/validation` + `GET /imports/{batch_id}/preview`). Tidak ada `ImportValidationPage.vue` maupun route `/imports/validation`." | PM / maintainer NEXT_TASKS — setujui koreksi |
| `IMPLEMENTATION_STATUS.md` | L23 | UC-16 memakai `ImportValidationPage.vue` (`/imports/validation`), `ImportValidationPage.spec.ts` | **Stale** | Ganti sel menjadi: "UC-16 — Validasi impor (fungsi internal) — `modules/imports/*`, `modules/import-validation/*` (API-02) — internal via ImportWizard; tanpa halaman/route/menu — `import-validation.test.ts`" | PM / maintainer status — setujui koreksi |
| `IMPLEMENTATION_STATUS.md` | L138 | "PARTIAL — Layar validasi UJI `/imports/validation` berbasis endpoint nyata" | **Stale** | Ganti menjadi: "PARTIAL — Validasi internal melalui alur impor (API-02); tanpa layar/route/menu mandiri; commit dinonaktifkan." | PM / maintainer status — setujui koreksi |
| `UC_REQUIREMENT_TRACEABILITY.md` | L28 | Route `/imports/validation`; `pages/ImportValidationPage.vue`; `ImportValidationPage.spec.ts` | **Stale** | Route → "— (internal; via alur impor)"; UI → "— (ValidationReport dalam ImportWizard)"; test → `import-validation.test.ts`; pertahankan status `VERTICAL_SLICE_PARTIAL`. | PM / owner traceability — setujui koreksi |
| `03_PRODUCT_REQUIREMENTS_DOCUMENT.md` (PRD) | L407–425, esp. L423 | Actor "Internal"; Acceptance "…tidak ada navigasi UC-16." | **Aligned** (mendukung penghapusan) | Tidak ada perubahan. | PM — konfirmasi tidak ada perubahan |
| `design.md` | L232, L1529 | "UC-16 tidak mempunyai route atau menu." / "UC-16 tidak menjadi menu." | **Aligned** | Tidak ada perubahan. | Design owner — konfirmasi |
| `MATRIK_PERMUTASI_SRS-36.md` | L231, L236–238, L362–363, L433, L494 | UC-16 fungsi internal bersama, bukan menu; PRODUCTION/MANAGEMENT tanpa akses. | **Aligned** | Tidak ada perubahan. | PM / SRS-36 owner — konfirmasi |
| `09_API_SPECIFICATION.md` (API-02) | L75, L113–118 | API-02 menjalankan UC-16 internal dari alur impor. | **Aligned** | Tidak ada perubahan. Implementasi nyata: `imports.routes.ts` L242 (`POST /imports/:batchId/validation`), L366 (`GET /imports/:batchId/preview`). | API owner — konfirmasi |

Keputusan owner yang dibutuhkan (ringkas): **PM menyetujui** koreksi tiga dokumen tracking di atas
agar selaras dengan PRD/`design.md`/SRS-36, **atau** menetapkan bahwa UC-16 kembali menjadi layar
mandiri (yang akan bertentangan dengan PRD L423 dan `design.md` L232/L1529). Hingga keputusan
diberikan, dokumen tracking tetap tidak diubah.

## 10. Verifikasi Browser dan Manual (PENDING)

### 10.1 Ketersediaan tooling

Diperiksa ulang: tidak ada `playwright`, `cypress`, `puppeteer`, `selenium`, atau `webdriver` pada
`package.json` (root/workspace), `node_modules`, maupun berkas konfigurasi. **Tidak tersedia** →
tidak ada hasil browser yang dikarang; seluruh baris di bawah berstatus **PENDING**.

### 10.2 Checklist eksekusi manual per role dan route

Kolom Hasil wajib diisi penguji (PASS/FAIL) beserta bukti (screenshot/log), bukan diisi sekarang.

| # | Role | Route / UC | Langkah / yang diperiksa | Ekspektasi | Hasil |
| --- | --- | --- | --- | --- | --- |
| 1 | Semua | `/login` | Login valid 4 akun UJI; logout | Masuk ke Beranda sesuai role; logout menghapus sesi | PENDING |
| 2 | Semua | `/login` | Submit kosong/salah; sesi kedaluwarsa | `role="alert"`, `aria-invalid`, pesan sesi berakhir | PENDING |
| 3 | PURCHASING | Sidebar | Daftar menu | Beranda, UC-01, UC-02, UC-07, UC-08 aktif; UC-04/05/06 non-aktif | PENDING |
| 4 | WAREHOUSE | Sidebar | Daftar menu | Beranda, UC-03, UC-07, UC-09, UC-10, UC-12, UC-14, UC-15 aktif; UC-04/05/11/13 non-aktif | PENDING |
| 5 | PRODUCTION | Sidebar | Daftar menu | Beranda; UC-06 non-aktif | PENDING |
| 6 | MANAGEMENT | Sidebar | Daftar menu | Beranda, UC-08, UC-14 aktif; UC-13 non-aktif | PENDING |
| 7 | PURCHASING | `/inbound/import-reference`, `/inbound/import-commitment` | Form impor, validasi, preview | Aksi tersedia; state loading/error/empty tampil | PENDING |
| 8 | WAREHOUSE | `/inventory/import-stock`, `/inventory/import-count`, `/inbound/import-receiving` | Form, validasi, preview, cancel | Aksi tersedia; tidak ada commit | PENDING |
| 9 | WAREHOUSE | `/inventory/reconcile` (UC-12) | Muat pratinjau | Hanya baca; tidak ada tombol eksekusi/commit | PENDING |
| 10 | WAREHOUSE | `/inventory/evidence` (UC-11) | Buka halaman | Hanya lihat; upload/download tidak tersedia | PENDING |
| 11 | PURCHASING | `/inbound/history` (UC-07) | Buka halaman | Fixture UJI berlabel; tidak ada klaim API nyata | PENDING |
| 12 | PURCHASING/MANAGEMENT | `/inbound/metrics` (UC-08) | Muat metrik | Data UJI; tanpa filter periode | PENDING |
| 13 | WAREHOUSE/MANAGEMENT | `/inventory/metrics` (UC-14) | Muat metrik | Data UJI; tanpa filter periode/run | PENDING |
| 14 | WAREHOUSE | `/audit` (UC-15) | Filter `batch_id`, action, outcome, correlation | Filter didukung bekerja; periode/aktor tidak ada | PENDING |
| 15 | Lintas role | Direct URL di luar izin (mis. MANAGEMENT → `/inventory/import-stock`) | Navigasi langsung | Dialihkan ke `/akses-ditolak` tanpa bocor path | PENDING |
| 16 | Lintas role | `/imports/validation` (UC-16 lama) | Navigasi langsung | 404 / tidak dikenal (route tidak ada) | PENDING |
| 17 | Lintas role | `/tidak-ada` | 404 | Fokus pindah ke judul; tautan lewati-ke-konten | PENDING |
| 18 | Semua | Mobile `<1024px` | Buka drawer | Fokus ke tombol tutup; Escape menutup & fokus kembali; Tab terperangkap; backdrop menutup | PENDING |
| 19 | Semua | Responsif 320/768/1280 px | Layout | Tidak overflow horizontal; tabel dapat dibaca | PENDING |
| 20 | Semua | Console & Network | Aksi utama | Tidak ada error konsol / request tak terduga | PENDING |

Catatan: jangan mencatat password, cookie, token, atau kredensial di laporan.

## 11. Verifikasi Aksesibilitas

Terverifikasi secara statis/unit (bukan runtime AT):

- Drawer mobile: fokus ke tombol tutup saat dibuka, Escape menutup dan mengembalikan fokus,
  Tab/Shift+Tab terperangkap, `role="dialog"` + `aria-modal`, header/main `inert`.
- Login: error `role="alert"`, `aria-invalid`, `aria-describedby`, tombol tampil/sembunyi sandi
  bernama dan `aria-pressed`.
- Heading: satu `<h1>` dari AppShell; judul konten `<h2>`; tabel memakai `scope="col"` dan
  `<caption>`.
- Ikon dekoratif (termasuk item navigasi aktif dan pemisah Context Strip) `aria-hidden`.
- Halaman 404 memindahkan fokus ke judul; tautan lewati-ke-konten tersedia.
- Kontras pasangan warna diuji via `a11y-contrast.spec.ts` (7 test lulus).

**PENDING:** verifikasi runtime dengan screen reader/AT nyata dan keyboard pada browser aktual
(karena tooling browser tidak tersedia).

## 12. Regression Penuh (baseline vs hasil aktual)

| Pemeriksaan | Perintah | Baseline | Hasil aktual |
| --- | --- | --- | --- |
| Frontend (web project) | `npx vitest run --project web` | 20 berkas / 228 test | **20 berkas / 228 lulus** |
| Root test | `npm test` | 488 test (485 lulus, 2 gagal, 1 skip) | **485 lulus, 2 gagal, 1 skip** (48 berkas: 46 lulus, 1 gagal, 1 skip) |
| Unit (apps/) | `npm run test:unit` | — | Mencakup web/API unit; seluruhnya lulus |
| Integration | `npm run test:integration` | 18 test (15 lulus, 2 gagal, 1 skip) | **15 lulus, 2 gagal, 1 skip** |
| Integration (konfigurasi SRS-44 benar) | role runtime non-superuser sementara | 2 gagal | **13/13 lulus** (`migrations.test.ts`) |
| Typecheck | `npm run typecheck` | Lulus | **Lulus** |
| ESLint | `npm run lint` | Lulus | **Lulus** |
| Production build | `npm run build` | JS 215,50 kB / CSS 38,89 kB | **Lulus**; JS 215,50 kB (gzip 68,94 kB), CSS 38,89 kB (gzip 7,84 kB) |
| Token check | `npm run tokens:check` | 424 token | **424 token sinkron** |
| Whitespace | `git diff --check` | Bersih | **Bersih** |

Catatan: 2 kegagalan root test adalah dua assertion runtime-role SRS-44 (§5); 1 skip adalah
`tests/integration/import-preview.postgres.test.ts` karena `SIRIS_RUN_PG_IMPORT_TESTS` tidak
diaktifkan (test ini menulis staging UJI, sehingga sengaja tidak dijalankan).

## 13. Remaining Blockers

1. **Backend:** API-09 `GET /inbound/history` belum diimplementasikan → UC-07 fixture klien.
2. **Backend/PM:** API-13 `POST /inventory/reconciliations` belum diimplementasikan → UC-12 hanya
   lihat; `GET /inventory/reconciliation` belum tercatat di DOC-09.
3. **Backend:** filter periode metrik (UC-08/UC-14) belum ada pada kontrak implementasi (`.strict()`
   `{warehouse_id}`).
4. **Backend/PM:** filter periode dan aktor audit (UC-15); aktor belum ada di kontrak API-20.
5. **PM/backend:** drift kontrak audit (`GET /audit` vs `/audit/events`, `mode`, `cursor/sort` vs
   `offset/limit`) dan tidak ada test route audit.
6. **Sumber:** UC-04/05/06/11/13 belum memiliki sumber/API; menu non-aktif.
7. **PM (dokumentasi):** koreksi `NEXT_TASKS.md`, `IMPLEMENTATION_STATUS.md`,
   `UC_REQUIREMENT_TRACEABILITY.md` (§9).
8. **Tooling:** tidak ada browser automation → verifikasi browser/AT PENDING (§10, §11).
9. **Lingkungan:** `DATABASE_URL` lokal = superuser (`adamyudhistira`); role `siris_app`/
   `siris_migrator` belum diprovision di cluster lokal (§5).

## 14. Exact Owner Decisions Required

1. **PM / maintainer tracking:** setujui koreksi exact pada `NEXT_TASKS.md` L7–9,
   `IMPLEMENTATION_STATUS.md` L23 & L138, dan `UC_REQUIREMENT_TRACEABILITY.md` L28 (§9), **atau**
   putuskan UC-16 kembali menjadi layar mandiri (bertentangan dengan PRD L423).
2. **PM/API owner:** putuskan filter **periode** dan **aktor** audit serta filter **periode**
   metrik: setujui perluasan kontrak + implementasi backend, atau tetap tanpa filter.
3. **PM/API owner:** putuskan status API-09 (riwayat inbound) dan API-13 (create rekonsiliasi):
   jadwalkan implementasi backend atau nyatakan di luar cakupan UJI.
4. **PM/API owner:** putuskan rekonsiliasi drift audit (`/audit` vs `/audit/events`, parameter)
   dan penambahan `GET /inventory/reconciliation` ke DOC-09.
5. **DB admin/environment owner:** setujui provisioning `siris_app` (runtime, non-superuser) dan
   `siris_migrator` (DDL) di lingkungan UJI, lalu set `DATABASE_URL`/`DATABASE_MIGRATION_URL`
   (§5.5). **Tanpa** reset database UJI.
6. **QA/tooling owner:** sediakan browser automation **atau** jadwalkan eksekusi checklist manual
   §10 dan catat hasil PASS/FAIL.

## 15. Keadaan Git dan Ringkasan Diff

- Branch: `feature/adam-sprint4-vertical-integration`; HEAD `625875c`; sinkron dengan upstream.
- **Tidak ada** `commit`, `push`, `merge`, atau perubahan PR. Tidak ada berkas ter-stage
  (`git diff --cached` kosong).
- Ringkasan diff tracked (26 berkas; +818 / −920):
  - Frontend: `AppShell.vue`, `main.ts`, `AuditEventsPage.vue`, `ForbiddenPage.vue`, `HomePage.vue`,
    `IntegrationStatusPage.vue`, `LoginPage.vue`, `InboundHistoryPage.vue`,
    `SupplierMetricsPage.vue`, `UjiInboundImportPage.vue`, `InventoryMetricsPage.vue`,
    `ReconciliationPreviewPage.vue`, `router/index.ts`, `access-matrix.ts`, `navigation.ts`, dan
    berkas test terkait.
  - Penghapusan (working tree): `apps/web/src/pages/ImportValidationPage.vue` (−494),
    `apps/web/src/tests/ImportValidationPage.spec.ts` (−101).
  - Pekerjaan API lama (tidak disentuh): `import-staging.repository.ts`,
    `import-staging.repository.test.ts`.
- Untracked (belum di-stage): `apps/web/src/pages/NotFoundPage.vue`,
  `apps/web/src/tests/LoginPage.spec.ts`, `development-docs/REMEDIASI_FRONTEND_2026-12-11.md`
  (laporan ini), dua dokumen rekonsiliasi lain, `scripts/jira-mcp-client.mjs`, dan
  `siris-staging-recovery-20261125.bundle`.

## 16. Keputusan Penyelesaian

**PARTIAL.**

- Pekerjaan independen frontend selesai dan diverifikasi; kegagalan integration SRS-44 terbukti
  sebagai masalah lingkungan, bukan regresi, dan lulus 13/13 dengan konfigurasi role yang benar.
- Penyelesaian penuh **tertahan** oleh: verifikasi browser/AT (PENDING), dependency API wajib
  (API-09, API-13, filter periode/aktor), dan keputusan PM atas dokumentasi UC-16 serta kontrak.
- **Tidak** dinyatakan **UAT READY** selama butir-butir tersebut belum terpenuhi.
- Berhenti di sini untuk independent review; tidak ada perubahan Git lebih lanjut.
