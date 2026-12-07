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
| UI import | PR #17 open, target `develop`, komponen wizard terisolasi | Vassell/kontributor PR | Review serta pasang route/page melalui integrasi yang tidak menggandakan komponen; pastikan wizard mengirim request ke API nyata. |
| History API | PR #74 open, target `develop`, 3 file berubah | Kontributor PR #74 | Tinjau service domain dan sediakan endpoint setelah auth/warehouse scope aktif; pindahkan sumber data UC-07 dari fixture browser ke API. |
| API inbound lainnya | PR #72/#73/#75 open, target `develop` | Pemilik PR masing-masing | Review kontrak dan implementasi domain; belum ada bukti route/auth/persistence lengkap. |

## Keputusan integrasi sesi ini

Belum ada vertical business flow yang dapat dipasang dengan aman pada `develop`: seluruh endpoint bisnis belum tersedia, dan tidak ada autentikasi/otorisasi backend runtime. Menambahkan route tanpa middleware tersebut akan membuka data bisnis dengan kontrol akses palsu; menambahkan store fixture server-side tanpa session dan repository yang disepakati akan menciptakan jalur runtime kedua yang tidak konsisten. Karena itu sesi ini tidak menambahkan UI simulasi lain, endpoint publik tanpa otorisasi, atau backend mock yang dapat disalahartikan sebagai integrasi.

Ini bukan klaim bahwa implementasi paralel harus berhenti. Implementasi komponen/service terisolasi tetap dapat berjalan pada branch pemiliknya sesuai Jira. Handoff untuk integrasi runtime adalah: (1) session middleware nyata, (2) actor tepercaya dan authorization adapter, (3) staging/repository yang konsisten, lalu (4) vertical flow UC-01 dari upload hingga preview/history. Sebelum seluruh gate tersebut tersedia, status user-facing use case tidak boleh dinaikkan menjadi COMPLETE atau READY FOR SPRINT 5 QA.

## Verifikasi dan batas

- Baseline GitHub `develop`: `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47`.
- CI `push` pada baseline: GitHub Actions run `47674142544`, conclusion `success`.
- Combined commit status saat diperiksa tidak menampilkan status checks (`statuses: []`); run Actions di atas adalah evidence CI yang ditemukan.
- PR #17, #54, #70, #72, #73, #74, dan #75 terverifikasi open, base `develop`, non-draft, dan mergeable pada saat audit. Status tersebut tidak berarti review/acceptance selesai.
- Tidak ada perubahan kode atau test yang dilakukan pada sesi ini; karenanya tidak ada klaim PASS baru.
- Browser E2E, PostgreSQL integration, dan business-flow acceptance: **NOT RUN** pada audit ini.
