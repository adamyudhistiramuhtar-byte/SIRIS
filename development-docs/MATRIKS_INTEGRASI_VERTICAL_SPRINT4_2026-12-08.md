# Matriks Integrasi Vertikal Sprint 4 — 8 Desember 2026

## Tujuan dan batas bukti

Dokumen ini mencatat kondisi repository `develop` pada SHA `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47` dan dependency live yang diperiksa pada 8 Desember 2026. Status `COMPLETE` hanya diberikan bila alur UI, API, otorisasi, persistence, dan hasil bisnis dapat ditelusuri bersama. Unit test atau komponen terisolasi tidak cukup untuk menyatakan alur selesai.

Pemeriksaan dilakukan pada isolated clone `/private/tmp/siris-srs34`, branch kerja `feature/adam-sprint4-vertical-integration`. Working tree utama tidak diubah. Tidak ada mutasi Jira, push, perubahan PR, merge, atau perubahan status issue pada sesi ini.

## Ringkasan fondasi aktual

- `apps/api/src/routes/v1.routes.ts` hanya memasang health route; endpoint bisnis belum dipasang.
- `apps/web/src/router/index.ts` memiliki route UC-01 sampai UC-15. UC-01–06, UC-08–15 masih menggunakan `PlaceholderPage.vue`; UC-07 menggunakan halaman khusus.
- `InboundHistoryPage.vue` membaca EXPECTED dan COMMITMENT fixture langsung dari frontend. Teks halaman sendiri menyatakan belum terhubung ke API.
- `apps/web/src/shared/session/session-context.ts` memakai konteks UJI sementara di sisi klien dan menyatakan bukan autentikasi.
- Tidak ditemukan middleware autentikasi/otorisasi runtime di `apps/api/src`; matriks akses frontend hanya menyaring menu/route dan tidak dapat menjadi kontrol backend.
- Modul supplier metrics dan reconciliation adalah fungsi domain yang terisolasi. Modul tersebut belum menjadi endpoint bisnis yang dipanggil dari UI.
- PR #54 menyediakan kontrak session/authorizer/preview terisolasi dan secara eksplisit tidak mengklaim runtime authentication, endpoint HTTP, persistence, atau integrasi staging.
- `develop` hanya memiliki migration 001–003. `cutoff_contexts` sudah dibuat migration 001. Migration audit 004 dan staging 006 hanya tersedia pada ancestry kandidat PR #27; staging 006 tetap perlu audit dependency dan urutan sebelum dipilih.

## Matriks implementasi use case

| UC | UI | API | Service/domain | Database/storage | Authorization runtime | Actual flow | Status dan evidence |
|---|---|---|---|---|---|---|---|
| UC-01 Inbound reference import | Placeholder | Tidak ada | Kandidat wizard berada di PR #17; belum di develop | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **BLOCKED** — SRS-16 mensyaratkan runtime session/authorization dan import pipeline. |
| UC-02 Supplier commitment import | Placeholder | Tidak ada | Tidak ada service runtime | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PLACEHOLDER** |
| UC-03 Receiving import | Placeholder | Tidak ada | Tidak ada service runtime | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PLACEHOLDER** |
| UC-04 Inbound exceptions | Placeholder | Tidak ada | Kandidat domain PR #73 belum di develop | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **BLOCKED** — sumber/aturan exception masih memerlukan integrasi dan validasi pemilik. |
| UC-05 Inbound notices | Placeholder | Tidak ada | Tidak ada service runtime terpasang | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PLACEHOLDER** |
| UC-06 WO material reference | Placeholder | Tidak ada | Tidak ada service runtime terpasang | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PLACEHOLDER** |
| UC-07 Inbound history | Halaman tersedia; fixture dibaca di browser | Route bisnis tidak ada | Fungsi pembentuk riwayat di sisi web; domain API kandidat PR #74 belum di develop | Fixture UJI statis | Hanya route guard client-side | Data dapat dibaca dari fixture, bukan API | **UI ONLY** — implementasi halaman secara eksplisit menyatakan belum terhubung ke API. |
| UC-08 Supplier metrics | Placeholder | Tidak ada | Fungsi metrik kandidat tersedia di `apps/api/src/features/supplier-metrics`; DTO masih CANDIDATE | Tidak ada repository/runtime adapter | Tidak tersedia | Tidak dapat dibuka/dijalankan | **PARTIAL** — service domain saja, layar dan endpoint belum ada. |
| UC-09 Stock import | Placeholder | Tidak ada | Belum ada flow runtime | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PLACEHOLDER** |
| UC-10 Physical count import | Placeholder | Tidak ada | Kontrak/count calculation terisolasi tersedia; belum terpasang sebagai flow | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PARTIAL** — kontrak domain tidak membuktikan UI/API flow. |
| UC-11 Stock evidence archive | Placeholder | Tidak ada | Tidak ada service read runtime | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PLACEHOLDER** — batas view-only belum diuji pada halaman karena belum ada halaman fungsional. |
| UC-12 Stock reconciliation | Placeholder | Tidak ada | Engine rekonsiliasi terisolasi tersedia | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PARTIAL** — engine belum terhubung ke UI/repository; UC harus tetap view-only. |
| UC-13 Variance history | Placeholder | Tidak ada | Tidak ada service runtime terpasang | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PLACEHOLDER** |
| UC-14 Inventory metrics | Placeholder | Tidak ada | Kalkulasi I-VAR terisolasi tersedia | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **PARTIAL** — kalkulasi tidak memiliki endpoint, run source, atau layar. |
| UC-15 Process audit | Placeholder | Tidak ada | Kandidat domain audit PR #75 belum di develop | Belum tersambung | Tidak tersedia | Tidak dapat dijalankan | **BLOCKED** — service/API dan layar terintegrasi belum tersedia. |
| UC-16 Internal validator | Tidak ada public screen (sesuai batas) | Tidak dipasang pada route publik | Implementasi kandidat di PR #70, belum ada pada develop | Tidak ada persistence/runtime wiring | Belum ada runtime authorizer | Tidak dipanggil dari alur import develop | **BLOCKED** — kandidat belum terintegrasi ke import/staging/preview runtime. |

## Dependency dan handoff

| Area | Kondisi live | Pemilik menurut Jira / PR | Tindakan integrasi yang diperlukan |
|---|---|---|---|
| Session dan autentikasi runtime | Fondasi PR #54 terisolasi; Jira SRS-47 `In Progress` | Luthfi | Selesaikan keputusan session dan pasang middleware/runtime session yang nyata. Jangan gunakan role client/header sebagai pengganti. |
| Role, warehouse, dan object authorization runtime | Authorizer PR #54 terisolasi; Jira SRS-48 `In Progress` | Luthfi | Hubungkan actor dari session tepercaya ke middleware/API; deny-by-default tetap berlaku. |
| Staging dan normalized source | Belum ada endpoint bisnis di develop; Jira SRS-50 `In Progress` | Adam | Selesaikan adapter `StageAuthorizer`/`readOwnedStaging`, normalizer, serta route hanya setelah otorisasi tersedia. |
| Atomic commit/idempotency | Jira SRS-52 `In Progress`; tidak terpasang ke develop | Dwi | Selesaikan persistence transaksi, rollback, retry dan evidence pada PostgreSQL UJI; UC-11/12 bukan mutasi. |
| UI import | PR #17 open, head `e10b0f5497ccf744247f16da8c3746fba2d32a21`, base SHA `28b85013184750a67e8a7ef816a68ed4c068d454` | Vassell/kontributor PR | Review serta pasang route/page melalui integrasi yang tidak menggandakan komponen; pastikan wizard mengirim request ke API nyata. Base PR belum sama dengan baseline develop sesi ini. |
| History API | PR #74 open, target `develop`, 3 file berubah | Kontributor PR #74 | Tinjau service domain dan sediakan endpoint setelah auth/warehouse scope aktif; pindahkan sumber data UC-07 dari fixture browser ke API. |
| API inbound lainnya | PR #72/#73/#75 open, target `develop` | Pemilik PR masing-masing | Review kontrak dan implementasi domain; belum ada bukti route/auth/persistence lengkap. |

## Keputusan integrasi sesi ini

Belum ada vertical business flow yang dapat dipasang dengan aman pada `develop`: seluruh endpoint bisnis belum tersedia, dan tidak ada autentikasi/otorisasi backend runtime. Menambahkan route tanpa middleware tersebut akan membuka data bisnis dengan kontrol akses palsu; menambahkan store fixture server-side tanpa session dan repository yang disepakati akan menciptakan jalur runtime kedua yang tidak konsisten. Karena itu sesi ini tidak menambahkan UI simulasi lain, endpoint publik tanpa otorisasi, atau backend mock yang dapat disalahartikan sebagai integrasi.

Ini bukan klaim bahwa implementasi paralel harus berhenti. Implementasi komponen/service terisolasi tetap dapat berjalan pada branch pemiliknya sesuai Jira. Handoff untuk integrasi runtime adalah: (1) session middleware nyata, (2) actor tepercaya dan authorization adapter, (3) staging/repository yang konsisten, lalu (4) vertical flow UC-01 dari upload hingga preview/history. Sebelum seluruh gate tersebut tersedia, status user-facing use case tidak boleh dinaikkan menjadi COMPLETE atau READY FOR SPRINT 5 QA.

## Implementasi paralel SRS-50 — pembaruan sesi

Pada branch kerja terpisah berbasis `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47`, dua source file staging dipilih secara eksplisit dari commit `5223bd3ef7df79768e25e35d1810eef58fbdb1b4` (candidate PR #27): `staging-contract.ts` dan `fixture-source-adapter.ts`. Branch PR #27 tidak di-cherry-pick secara keseluruhan. PR #27 live masih berbasis `integration/adam-20261121` (`17e0a1a…`) dan diff-nya menghapus modul yang tersedia di baseline develop; branch tersebut tidak aman untuk digabung utuh.

Ditambahkan `validation-bridge.ts` sebagai orkestrator internal tanpa route atau persistence. Bridge memeriksa scope batch UJI dan memerlukan resolver eksplisit untuk memetakan versi source adapter ke normalized contract version; hasil dan error validator diteruskan tanpa membuat success palsu. Resolver belum dihubungkan ke implementasi SRS-34 pada PR #70.

**Contract gap ditemukan:** source adapter memakai versi `uji-fixture/proposed-0.1`, sedangkan validator kandidat PR #70 menerima normalized `contractVersion: proposed-0.1`. Kandidat staging menyimpan satu `contract_version` untuk memilih adapter. Sebelum integrasi runtime, SRS-50/SRS-34/SRS-58 perlu menyetujui mapping kedua versi ini dan memastikan identitas adapter tetap dapat ditelusuri. Bridge menolak jika mapping tidak diinjeksi; tidak ada mapping default.

| Tahap pipeline | Status | Batas |
|---|---|---|
| Parse fixture JSON dan structural validation | **IMPLEMENTED** | Hanya UJI `proposed-0.1`; bukan parser CSV/XLSX mitra. |
| Normalisasi row | **IMPLEMENTED** | Decimal tetap string; COUNT null berbeda dari nol. |
| Mapping staged rows ke validator | **PARTIAL / READY FOR INTEGRATION** | Bridge internal siap, tetapi memerlukan resolver versi dan service #70 terintegrasi. |
| Business validation | **BLOCKED** | Implementasi validator masih PR #70, belum ada di develop. |
| Persistence/staging DB | **BLOCKED** | Kandidat memerlukan migration audit 004 dan staging 006; migration 006 bergantung pada `cutoff_contexts` yang belum tersedia di develop. |
| Preview/API/authorization runtime | **BLOCKED** | Tidak ada route bisnis/auth middleware di develop; PR #54 belum runtime. |
| Commit, audit, history | **BLOCKED** | Memerlukan SRS-52, integrasi database, dan otorisasi runtime. |

Tes unit parser/bridge: 14 PASS. Tes mencakup lima fixture UJI, unknown field, row-number duplicate, component mismatch, decimal/null handling, penolakan ACTUAL, mapping versi eksplisit, fail-closed saat mapping hilang, dan propagasi error validator. Validator spy hanya digunakan pada unit boundary; bukan bukti validator runtime SRS-34.

## Verifikasi dan batas

- Baseline GitHub `develop`: `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47`.
- CI `push` pada baseline: GitHub Actions run `47674142544`, conclusion `success`.
- Combined commit status saat diperiksa tidak menampilkan status checks (`statuses: []`); run Actions di atas adalah evidence CI yang ditemukan.
- PR #17, #27, #50, #52, #54, #70, #71, #72, #73, #74, dan #75 live masih open. #27, #50, #52, dan #71 stacked pada branch kandidat; #54 memakai base SHA lama `0ff9e4a…`, #17 base SHA `28b8501…`, sedangkan #70 dan #72–75 memakai baseline develop `cf83dc4…`. Mergeable tidak berarti sudah direview atau aman diintegrasikan.
- CI PR #70 pada HEAD `b3253627b6ac63d80b18485f7d4167bd10cd3f99`: run `47893056683`, success. PR tersebut tetap terpisah dari branch kerja ini.
- File pada branch kerja: `staging-contract.ts`, `fixture-source-adapter.ts`, `fixture-source-adapter.test.ts`, `validation-bridge.ts`, dan `validation-bridge.test.ts`; pipeline ini belum dipasang ke route API.
- API tests: **143 PASS, 0 FAIL**; workspace typecheck, lint, build, dan repository check **PASS**; repository check setelah semua lima file baru ditambahkan ke index: 172 file, 0 findings. `git diff --check` **PASS**.
- PostgreSQL integration, browser E2E, dan business-flow acceptance: **NOT RUN**. Full web test suite tidak dijalankan karena perubahan sesi ini hanya menyentuh API internal.

## Pembaruan technical takeover — 8 Desember 2026

Perubahan lokal setelah snapshot audit di atas menutup sebagian fondasi teknis, tetapi tidak menyelesaikan vertical business flow:

- API memiliki endpoint `/api/v1/auth/login`, `/auth/session`, dan `/auth/logout` yang hanya aktif bila `SIRIS_UJI_AUTH_ENABLED=true` dan `NODE_ENV` bukan production.
- Password diverifikasi dengan scrypt; token sesi acak hanya disimpan sebagai SHA-256 di tabel `auth_sessions`. Actor, role, serta assignment gudang dimuat dari PostgreSQL. Cookie sesi HttpOnly, SameSite Strict; logout memerlukan CSRF double-submit dan Origin allowlist.
- Middleware backend `requireRole`, `requireUseCaseAccess`, dan `requireAssignedWarehouse` tersedia sebagai batas untuk route bisnis berikutnya. Saat ini belum ada route bisnis yang dipasang, sehingga login tidak membuktikan business API authorization end-to-end.
- `004_z_auth_sessions.sql`, migration runner, dan seeder akun empat role UJI disiapkan. Seeder mewajibkan opt-in terpisah, username `uji_`, password dari environment, dan tidak mencetak kredensial.
- Browser dimulai tanpa identitas dan melakukan pemulihan sesi dari API. Login tidak lagi memakai kredensial bawaan atau sukses simulasi. Route UC-01–15 tanpa endpoint menampilkan keterangan integrasi belum tersedia, bukan wireframe/aksi palsu. UC-16 tetap internal.
- UC-11 dan UC-12 tetap tanpa aksi mutasi; ACTUAL tidak diaktifkan.

Validasi aktual setelah perubahan: seluruh unit/API/web suite terakhir **356 PASS**; typecheck, build, dan lint **PASS**. API development server dan Vite berhasil dijalankan; `GET /health` dan `GET /` masing-masing mengembalikan HTTP 200. Permintaan HMR `/socket.io/*` pada API dicatat sebagai 404 dan bukan bagian dari alur aplikasi.

Integrasi PostgreSQL, migration execution, runtime login memakai DB, browser interaction automation, dan UC-01 sampai history masih **NOT RUN/BLOCKED pada snapshot tersebut**. Addendum berikut mencatat pemeriksaan runtime yang kemudian berhasil; pernyataan lama dipertahankan sebagai histori.

## Addendum runtime UJI — 8 Desember 2026, 16.50 WIB

Addendum ini memperbarui status runtime pada baseline yang sama; tabel awal tetap menjadi snapshot audit sebelumnya. Semua layanan dan data berikut berada di cluster UJI lokal terisolasi di `/private/tmp`, bukan database bersama atau production.

### Perubahan implementasi

- `apps/api/src/config/env.ts` kini menemukan `.env` repository dari lokasi modul. Ini diperlukan karena npm menjalankan workspace API dengan current working directory `apps/api`; sebelumnya konfigurasi root tidak terbaca dan `/auth/login` menjawab `AUTH_DISABLED` walaupun opt-in lokal sudah aktif.
- Default auth tetap nonaktif, production menolak auth UJI, dan `.env` tetap tidak dilacak Git.

### Database dan session runtime

- PostgreSQL 18.6 lokal, database `siris_uji`, terikat ke loopback, runtime role `siris_app` non-superuser dan role migrasi `siris_migrator` terpisah.
- Migration runner berhasil menerapkan `001_initial_schema.sql`, `002_reference_masters.sql`, `003_import_batches_kind.sql`, dan `004_z_auth_sessions.sql`.
- Seed sintetis dijalankan: 2 warehouse, 3 material UJI, 2 supplier UJI, serta 4 akun untuk role PURCHASING, WAREHOUSE, PRODUCTION, MANAGEMENT; semua mendapat assignment WH-01. Password dibaca dari `.env` lokal dan tidak dicetak. Seeder dinonaktifkan kembali setelah setup.
- Pemeriksaan runtime melakukan 36 assertion: login tiap role, role dan assignment hasil lookup DB, pemulihan sesi, cookie CSRF/session, logout, revocation, cookie invalid, password salah, origin tidak tepercaya, CSRF hilang, dan session expiry. Semuanya **PASS**. Token dan password tidak dicetak.
- Middleware/API test suite juga lulus. Route bisnis UC belum dipasang; karena itu hasil runtime ini membuktikan authentication/session, bukan otorisasi business endpoint end-to-end.

### Browser dan modul

- Headless Chrome mengisi dan mengirim form login Purchasing melalui UI, lalu menavigasi 22 kombinasi role-use-case yang diizinkan dan 4 kombinasi role-use-case terlarang. Login dan seluruh pemeriksaan route **PASS**.
- Semua UC-01–UC-15 tampil melalui route dan role matrix. Halaman selain UC-07 menyatakan API/alur bisnis belum tersedia; keberhasilan render tidak dihitung sebagai business-flow acceptance.
- UC-11 dan UC-12 diuji pada browser: label hanya lihat tampil dan tidak ada tombol aksi bisnis pada konten halaman. UC-16 tidak memiliki route publik; sesi mengembalikan mode UJI. ACTUAL tidak diaktifkan.
- UC-01 tetap **PARTIAL**: parser fixture UJI dan bridge internal tersedia, tetapi business validator #70 belum terhubung; preview belum persisten; source reference revision, domain writer, commit, audit, dan history belum dirangkai menjadi satu alur.

### Verifikasi setelah koreksi konfigurasi

| Pemeriksaan | Hasil aktual |
|---|---|
| `npm test -- --reporter=dot` tanpa izin koneksi lokal | 11 gagal karena sandbox `EPERM` pada koneksi PostgreSQL/bind loopback; 347 PASS dan 13 SKIPPED. Ini batas izin eksekusi, bukan hasil kode setelah tes dijalankan dengan akses yang sesuai. |
| `npm test -- --reporter=dot` dengan izin koneksi lokal | 29 file PASS; 372 test PASS, 0 FAIL. PostgreSQL terdeteksi aktif. |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm run build` | PASS (contracts, API, web) |
| `npm run check:repo` | PASS, 188 file terlacak, 0 temuan |
| PostgreSQL 18.6 / migration 001–004 / akun UJI | PASS pada cluster lokal terisolasi |
| Browser Chrome login dan route matrix | PASS, 22 diizinkan dan 4 ditolak |
| UC-01 business-flow dan business API | NOT RUN / belum tersedia |

### PR #71 dan batas integrasi

Pemeriksaan live PR #71: Open, Draft, base `feature/SRS-52-commit-idempotency` pada `6cf5bbf63e36e697e65759285434be084bcbecbc`, head `c66bff99d96db9e6f16d1cf75d1ab5ff657dc06b`; belum merged dan belum memiliki review maupun review thread. PR mencakup stacked dependency dan migration 012 berstatus PROPOSED. Adapter Fase B tidak disalin ke branch ini: dependensi schema/audit/staging kandidat belum menjadi bagian branch kerja dan test adapter/PostgreSQL PR #71 belum dijalankan. Commit route tetap tidak dipasang.

Kondisi setelah addendum: authentication UJI lokal **INTEGRATED**; route seluruh 15 modul **RENDERED, alur bisnis PARTIAL/BLOCKED**; business authorization belum dapat diuji pada endpoint bisnis karena endpoint tersebut belum tersedia; integrasi UC-01 end-to-end **BLOCKED** oleh preview persistence/reference source/domain writer serta integrasi validator.
