# Laporan Rekonsiliasi Jira, Restrukturisasi Sprint 4/5, dan Orkestrasi GitHub SIRIS (6 Desember 2026)

Dokumen ini mencatat hasil audit, perubahan aktual yang terotorisasi, keputusan PR, peta dependensi, serta rencana eksekusi 7 hari terakhir **Sprint 4 (7–13 Desember 2026)** menuju fase **Sprint 5 QA & Stabilisasi (14–19 Desember 2026)**.

> **Batasan Fase Sprint 4:** Seluruh pekerjaan pada Sprint 4 berfokus pada penyelesaian fitur, integrasi modul, *code review*, *merge*, dan kesiapan teknis sebelum *feature freeze* 13 Desember 2026. Pengujian fungsional, API, integrasi, E2E, regresi, keamanan, dan UAT resmi dijalankan pada **Sprint 5**. Hanya *static analysis*, *lint*, *typecheck*, dan *build* yang dijalankan sebagai gerbang teknis CI.

---

## 1. Rekonsiliasi Lifecycle Sprint & Struktur Jira (`SRS`, Board 2)

### 1.1 Verifikasi Tanggal & Lifecycle Sprint

| Sprint | ID | Status Sebelumnya | Status Setelah Rekonsiliasi | `startDate` (UTC) | `endDate` (UTC) | Jendela Waktu WIB |
| --- | --- | --- | --- | --- | --- | --- |
| Sprint 1 | 1 | `closed` | `closed` | `2026-11-08T17:00Z` | `2026-11-15T17:00Z` | 9–16 Nov 2026 |
| Sprint 2 | 2 | `closed` | `closed` | `2026-11-15T18:42Z` | `2026-11-22T16:30Z` | 16–22 Nov 2026 |
| **Sprint 3** | **3** | `active` *(anomali)* | **`closed`** (`2026-12-06T16:03:08Z`) | `2026-11-24T09:42Z` | `2026-11-29T16:30Z` | 24–29 Nov 2026 |
| **Sprint 4** | **4** | `future` *(anomali)* | **`active`** | `2026-11-29T17:00Z` | `2026-12-13T16:30Z` | **30 Nov – 13 Des 2026** *(7 hari terakhir: **7–13 Des 2026**)* |
| **Sprint 5** | **5** | `future` | `future` | `2026-12-13T17:00Z` | `2026-12-19T16:30Z` | **14–19 Des 2026** |

Tanggal Sprint 4 dan Sprint 5 di Jira tidak diubah karena sudah sesuai dengan jadwal WIB (akhir Sprint 4 adalah 13 Des 2026 pukul 23:30 WIB; Sprint 5 dimulai 14 Des 2026).

### 1.2 Audit Hierarki & Pemindahan Issue

- **Total Issue:** 108 (12 Epics `SRS-4`..`SRS-15`, 19 Stories, 47 Tasks, 30 Subtasks).
- **Hierarki Parent-Child:** Seluruh 96 issue non-Epic memiliki *parent* yang valid di Jira (`parent is not EMPTY` = 96, 0 *orphan*).
- **Pemindahan ke Sprint 4 (46 issues Development & Subtask-nya dari Sprint 3):**
  `SRS-16, SRS-18, SRS-24, SRS-25, SRS-26, SRS-27, SRS-29, SRS-30, SRS-32, SRS-34, SRS-35, SRS-38, SRS-39, SRS-42, SRS-43, SRS-47, SRS-48, SRS-49, SRS-50, SRS-51, SRS-52, SRS-53, SRS-54, SRS-58, SRS-79, SRS-82, SRS-83, SRS-84, SRS-86, SRS-87, SRS-90, SRS-91, SRS-93, SRS-94, SRS-95, SRS-96, SRS-97, SRS-99, SRS-103, SRS-104, SRS-106, SRS-107, SRS-108, SRS-109, SRS-110, SRS-111`.
- **Pemindahan ke Sprint 5 (15 issues QA & Subtask Review QA-nya dari Sprint 3/4):**
  `SRS-55, SRS-56, SRS-59, SRS-60, SRS-61, SRS-63, SRS-64, SRS-66, SRS-71, SRS-74, SRS-80, SRS-98, SRS-100, SRS-101, SRS-102`.
- **Catatan Anomali Status Workflow Jira:**
  - `SRS-42`: Saat transisi dari `In Testing` menuju `In Progress` melalui API (`transitionId: 6` / label workflow `In Proogress`), Jira mengarahkan status ke `Done` tanpa transisi keluar dari `Done`. Komentar audit resmi telah ditambahkan pada `SRS-42` bahwa integrasi endpoint bisnis tetap dipantau pada `SRS-62` dan `SRS-67` di Sprint 4, tanpa klaim QA *passed*.
  - `SRS-68`: Tetap berada di Sprint 5 dengan komentar resmi bahwa seluruh eksekusi pengujian fungsional/API/E2E ditahan sampai Sprint 5 dimulai (14 Desember 2026).

---

## 2. Status GitHub Pull Requests (`adamyudhistiramuhtar-byte/SIRIS`)

Snapshot akhir setelah pembaruan (6 Des 2026):
- **Total PR:** 69
- **Open:** 44 (Draft: 25, Ready: 19)
- **Merged:** 23 (20 sebelumnya + PR #32, #40, #56 hari ini)
- **Closed unmerged:** 2 (PR #25 & #43, keduanya *superseded* dan sudah diadopsi di branch target)
- **Branch `develop` vs `main`:** `ahead_by=53`, `behind_by=0` (release ke `main` ditahan sampai QA Sprint 5 selesai).

### 2.1 Ringkasan Perubahan PR Hari Ini (6 Desember 2026)

| PR | Branch | Aksi yang Dilakukan | Bukti SHA / Review |
| --- | --- | --- | --- |
| **#20** | `docs/SRS-58-contract-matrix` → `develop` | Perbaikan CI Lint failure (`srs58.cjs` → `srs58.mjs` ESM); `lint`, `typecheck`, `build`, `check:repo` PASS | HEAD baru `2a762135`, CI `Repository & Application CI`: **`success`** |
| **#56** | `feature/SRS-67-inbound-history-page` → `develop` | Review independen **APPROVED** oleh Adam, lalu **MERGED** ke `develop` | Review `6211843572`, Merge SHA `1450274e` |
| **#32** | `feature/SRS-56-uji-impor` → `feature/SRS-53-import-wizard` | Review independen **APPROVED** oleh Adam, lalu **MERGED** ke `feature/SRS-53-import-wizard` | Review `6211843654`, Merge SHA `e10b0f54`, CI PR #17 `success` |
| **#40** | `feature/SRS-24-supplier-metrics` → `develop` | Re-review independen **APPROVED** oleh Adam pada `86b937b9` (fix metrik & regresi diverifikasi Dwi), lalu **MERGED** ke `develop` | Review `6211850259`, Merge SHA `cf83dc46` |
| **#25** | `docs/SRS-43-runtime-evidence` → `feature/SRS-43-express-service-error-contract` | **CLOSED (superseded)** — perubahan sudah diadopsi di `4070bbd` pada branch PR #18 | Komentar audit PR #25 |
| **#43** | `fix/SRS-24-metric-boundaries` → `feature/SRS-24-supplier-metrics` | **CLOSED (superseded)** — perubahan sudah diadopsi di `c97341d` & `86b937b` pada PR #40 | Komentar audit PR #43 |
| **#52** | `fix/SRS-50-staging-hardening` → `feature/SRS-50-staging-core` | Komentar koordinasi menjawab 4 poin pertanyaan Dwi & menetapkan urutan merge `#50 → #22 → #52 → #27 → #39` | Komentar PR #52 |
| **#55** | `feature/SRS-25-import-stock-page` → `feature/SRS-53-import-wizard` | Komentar review meminta Vassell rebase terhadap `develop` agar tidak menduplikasi modul #36/#37/#38 | Komentar PR #55 |

### 2.2 Critical Path & Urutan Integrasi Sprint 4 (P0 → P4)

1. **Jalur Fondasi Auth & Express Service (`SRS-43`, `SRS-47`, `SRS-48`, `SRS-51`):**
   - `PR #51` (fix log boundary) → `PR #18` (`feature/SRS-43-express-service-error-contract`) → `develop` (butuh approval nonpenulis setelah #51 masuk).
   - `PR #69` (fix auth scope + test pengecualian `MANAGEMENT` `batch:read`) → `PR #54` (`feature/SRS-47-48-51-auth-preview`) → `develop`.
2. **Jalur Audit, Staging & Paket STOCK (`SRS-49`, `SRS-50`, `SRS-38`, `SRS-26`):**
   - `PR #50` (007 append-only & `Error.cause`) → `PR #22` → `develop` (butuh verifikasi PostgreSQL nonpenulis oleh Dwi).
   - `PR #52` (008 cutoff UJI & guard transaksi, selaraskan `readOwnedStaging` + `cutoff_id`) → `PR #27` → `PR #39` (`work/SRS-26-stock-support`).
   - `PR #26` (`feature/SRS-38-cutoff-time-nullable`) → `develop`.
3. **Jalur Kontrak Lintas Modul (`SRS-58`):**
   - `PR #20` (`2a762135`, CI kini hijau) + `PR #28` → selesaikan 3 poin terbuka (bentuk respons reuse, komposisi `identity_hash`, sumber `commit_order`, serta kesepakatan 409 vs 410 `PREVIEW_EXPIRED` dan `validation_issues.id`) → review nonpenulis → `develop`.
4. **Jalur Inbound & Frontend (`SRS-53`, `SRS-18`, `SRS-16`, `SRS-25`):**
   - `PR #17` (`feature/SRS-53-import-wizard`, CI `success` pada `e10b0f54`): menunggu final `APPROVE` nonpenulis dari Luthfi (`@Yunaaaaa13`) → `develop`.
   - `PR #68` (`fix/SRS-18-event-calendar`, HEAD `446deab1`, review Dwi 48/48 PASS): putuskan opsi `24:00` & `requested_date`, dapatkan formal `APPROVE` nonpenulis → merge ke `PR #58` → `develop`.
   - `PR #55` (`SRS-25` ImportStockPage): rebase setelah `PR #17` masuk `develop`.
   - `PR #11` (`SRS-16` ImportReferencePage) & `PR #53` (`SRS-28` Evidence): sambungkan ke adapter API nyata setelah jalur #18/#54/#22/#27 masuk `develop`.
5. **Jalur Commit Idempotency, COUNT, Rekonsiliasi & Metrik (`SRS-52`, `SRS-27`, `SRS-29..32`):**
   - Dwi (`dwiraniameru-source`) memfinalisasi `PR #46, #47, #48, #49` (saat ini masih Draft) dan PR #59–#67 di Sprint 4 setelah basis Fase B (#50/#22/#52/#27) dan #54 siap.

---

## 3. Sprint 5 QA & Stabilization Backlog (14–19 Desember 2026)

Seluruh 26 issue berikut berada di **Sprint 5** dan ditahan eksekusinya hingga *feature freeze* 13 Desember 2026:
- **Test Execution & Verifikasi Modul:** `SRS-55, SRS-56, SRS-59, SRS-60, SRS-61, SRS-63, SRS-64, SRS-68, SRS-69, SRS-71, SRS-72` (beserta subtask `SRS-100, SRS-102`).
- **Security Verification:** `SRS-66, SRS-70`.
- **UAT, Retest, Evaluasi & Release Candidate:** `SRS-57, SRS-65, SRS-73, SRS-74, SRS-75, SRS-76, SRS-78, SRS-80, SRS-81` (beserta subtask `SRS-98, SRS-101`).

---

## 4. Handoff Tindakan Segera per Anggota Tim (7–13 Desember 2026)

- **Luthfi (`@Yunaaaaa13`):**
  1. Berikan formal `APPROVE` pada **PR #17** (`feature/SRS-53-import-wizard`) agar komponen wizard masuk `develop` dan membuka **PR #55** & **SRS-16**.
  2. Tindak lanjuti **PR #51 → PR #18** (`SRS-43`), **PR #69 → PR #54** (`SRS-47/48/51`), dan **PR #68 → PR #58** (`SRS-18`).
  3. Kerjakan **SRS-19, SRS-20, SRS-23, SRS-33, SRS-77** di Sprint 4.
- **Dwi (`@dwiraniameru-source`):**
  1. Jalankan verifikasi PostgreSQL & berikan formal `APPROVE` untuk **PR #50 → PR #22** dan **PR #52 → PR #27**.
  2. Berikan formal `APPROVE` (atau klarifikasi akhir) pada **PR #68** (`SRS-18`) dan tinjau **PR #20** (`2a762135`, CI kini hijau).
  3. Lanjutkan **PR #46 (`SRS-52`), PR #47 (`SRS-29`), PR #48 (`SRS-27`), PR #49 (`SRS-32`), `SRS-30`, `SRS-31`** menuju `Ready for Review`.
- **Vassell (`@vassellenha`):**
  1. Rebase **PR #55** (`SRS-25` ImportStockPage) terhadap `develop` / `PR #17` terbaru agar diff bersih dan memicu CI.
  2. Lanjutkan integrasi UI **SRS-62**, **SRS-67** (irisan berikutnya), **SRS-21**, **SRS-22** di Sprint 4.
  3. Tindak lanjuti catatan revisi pada **PR #33** (`SRS-80`), **PR #57** (`SRS-79`).
- **Adam (`@adamyudhistiramuhtar-byte`):**
  1. Tutup 3 poin sisa kontrak pada **PR #20 / #28** (`SRS-58`) dan selaraskan **PR #52** (`readOwnedStaging` + `cutoff_id`).
  2. Tambahkan regression test `MANAGEMENT` pada `batch:read` untuk **PR #69** (`SRS-47/48`).
  3. Selesaikan **SRS-34** (validator 5 jenis impor), **SRS-16/17** (`ImportReferencePage.vue` dengan API nyata), dan **SRS-28** (`PR #53` evidence privat).
