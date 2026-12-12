# FULL VERTICAL DEVELOPMENT BACKLOG

Sumber: Jira project `SRS`, ditarik melalui Atlassian MCP pada 10 Desember 2026.
Paginasi dilanjutkan sampai `isLast=true`; total 108 issue.

- Total Epic: 12
- Total Story: 19
- Total Task: 47
- Total Subtask: 30
- Status: Done 8, In Progress 45, In Review 14, To Do 41

## Hierarki Epic → anak (terverifikasi via JQL `parent = <epic>`)

| Epic | Key | Anak | Status |
|---|---|---|---|
| Fondasi Proyek dan Penyiapan Repository | SRS-4 | 5 | In Progress |
| Autentikasi, Sesi, dan RBAC | SRS-5 | 3 | In Progress |
| Kerangka Impor Bersama dan Validasi | SRS-6 | 5 | In Progress |
| Pengelolaan Impor Supplier Inbound | SRS-7 | 4 | In Progress |
| Exception, Pemberitahuan, dan Riwayat Inbound | SRS-8 | 3 | To Do |
| Metrik Supplier dan Referensi Material WO | SRS-9 | 3 | In Progress |
| Impor Persediaan dan Arsip Bukti | SRS-10 | 4 | To Do |
| Rekonsiliasi dan Analisis Persediaan | SRS-11 | 5 | In Progress |
| Audit, Keterlacakan, dan Keamanan | SRS-12 | 5 | To Do |
| Antarmuka, Integrasi UI, dan Komponen Bersama | SRS-13 | 6 | In Progress |
| Pengujian Perangkat Lunak dan QA | SRS-14 | 14 | In Progress |
| Evaluasi Prototype, Persiapan Deployment, dan Penyerahan | SRS-15 | 9 | To Do |

## Rincian per Epic

### SRS-4 — Fondasi Proyek dan Penyiapan Repository (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-35 | Task | In Progress | Memulihkan sumber baseline dan memetakan kebutuhan asli |
| SRS-40 | Task | Done | Menetapkan tooling, autentikasi, dan lingkungan rilis |
| SRS-41 | Task | Done | Menyiapkan repository, branching, dan CI awal |
| SRS-43 | Task | In Review | Menyiapkan layanan Express dan kontrak error |
| SRS-44 | Task | Done | Menyiapkan migrasi referensi dan pemisahan ACTUAL/UJI |

### SRS-5 — Autentikasi, Sesi, dan RBAC (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-36 | Task | Done | Menetapkan matriks izin peran, aksi, dan gudang |
| SRS-47 | Task | In Progress | Menerapkan autentikasi dan pengelolaan sesi |
| SRS-48 | Task | In Progress | Menerapkan otorisasi peran, gudang, dan objek |

### SRS-6 — Kerangka Impor Bersama dan Validasi (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-34 | Story | To Do | Melengkapi validasi internal untuk lima jenis impor |
| SRS-37 | Task | Done | Menetapkan kontrak sumber dan pemetaan lima jenis impor |
| SRS-50 | Task | In Progress | Membangun staging dan normalisasi sumber |
| SRS-51 | Task | In Progress | Membangun fondasi UC-16 dan preview tervalidasi |
| SRS-52 | Task | In Progress | Membangun commit atomik, pembatalan, dan idempotency |

### SRS-7 — Pengelolaan Impor Supplier Inbound (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-16 | Story | In Progress | Mengimpor referensi inbound melalui alur utuh pertama |
| SRS-17 | Story | To Do | Menyelesaikan impor referensi inbound dan pemulihan proses |
| SRS-18 | Story | In Progress | Mengimpor janji supplier dengan histori INITIAL dan CHANGE |
| SRS-19 | Story | In Review | Mengimpor penerimaan parsial dan penutup yang sah |

### SRS-8 — Exception, Pemberitahuan, dan Riwayat Inbound (To Do)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-20 | Story | In Progress | Memeriksa keterlambatan dan selisih jumlah inbound |
| SRS-21 | Story | To Do | Melihat pemberitahuan inbound di aplikasi |
| SRS-23 | Story | In Review | Menelusuri urutan riwayat inbound |

### SRS-9 — Metrik Supplier dan Referensi Material WO (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-22 | Story | To Do | Membaca referensi material WO beserta sumbernya |
| SRS-24 | Story | In Progress | Melihat enam metrik supplier yang dapat ditelusuri |
| SRS-39 | Task | In Progress | Menetapkan finalisasi inbound dan definisi metrik |

### SRS-10 — Impor Persediaan dan Arsip Bukti (To Do)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-25 | Story | In Review | Mengimpor saldo stok dasar dari QTY AKHIR |
| SRS-26 | Story | In Review | Menyelesaikan impor stok dan komponen dukungan |
| SRS-27 | Story | In Progress | Mengimpor hitung fisik dengan nol dan belum dihitung terpisah |
| SRS-28 | Story | In Progress | Mengarsipkan dan membaca bukti kartu stok secara privat |

### SRS-11 — Rekonsiliasi dan Analisis Persediaan (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-29 | Story | In Progress | Menjalankan rekonsiliasi dengan status pasangan yang benar |
| SRS-30 | Story | In Progress | Menjaga keamanan konteks, retry, dan versi hasil rekonsiliasi |
| SRS-31 | Story | In Progress | Menelusuri riwayat hasil selisih stok |
| SRS-32 | Story | In Progress | Melihat metrik persediaan dari pasangan yang valid |
| SRS-38 | Task | In Progress | Menyelesaikan konflik cutoff, evidence, dan identitas hasil |

### SRS-12 — Audit, Keterlacakan, dan Keamanan (To Do)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-33 | Story | In Review | Menelusuri audit proses sesuai izin |
| SRS-49 | Task | In Progress | Membangun audit dasar dan referensi lineage |
| SRS-58 | Task | In Progress | Menyelaraskan DTO, status UI, dan lineage lintas modul |
| SRS-66 | Task | In Progress | Meninjau keamanan input, query, dan file impor |
| SRS-80 | Task | In Review | Memperbarui traceability dan laporan hasil pengujian |

### SRS-13 — Antarmuka, Integrasi UI, dan Komponen Bersama (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-42 | Task | Done | Menyiapkan aplikasi Vue 3 dan adapter API |
| SRS-45 | Task | Done | Menerapkan token dan komponen dasar antarmuka |
| SRS-46 | Task | Done | Membangun layout, konteks, dan routing berbasis peran |
| SRS-53 | Task | In Review | Membangun komponen alur impor bersama |
| SRS-62 | Task | In Progress | Mengintegrasikan layar operasional inti dengan API |
| SRS-67 | Task | In Progress | Menyelesaikan integrasi seluruh layar dan navigasi |

### SRS-14 — Pengujian Perangkat Lunak dan QA (In Progress)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-54 | Task | In Progress | Menyiapkan test harness dan fixture lintas peran |
| SRS-55 | Task | In Progress | Memverifikasi fondasi dan alur impor pertama |
| SRS-56 | Task | In Review | Menguji rendering, routing, dan komponen impor |
| SRS-59 | Task | In Progress | Menguji integritas lima impor dan konteks data |
| SRS-60 | Task | In Review | Menguji alur inbound parsial, final, dan exception |
| SRS-61 | Task | In Progress | Menguji rekonsiliasi dan transaksi hasil |
| SRS-63 | Task | In Review | Menguji izin lintas peran dan gudang pada modul inti |
| SRS-64 | Task | In Progress | Menjalankan regression fondasi Sprint 1 |
| SRS-68 | Task | In Progress | Menjalankan pengujian fungsional, API, dan E2E menyeluruh |
| SRS-69 | Task | To Do | Memverifikasi sepuluh metrik dan sumber hasil |
| SRS-70 | Task | To Do | Memverifikasi keamanan sesi, evidence, dan otorisasi |
| SRS-71 | Task | In Review | Memeriksa responsive UI, aksesibilitas, dan seluruh state |
| SRS-72 | Task | To Do | Menjalankan regression akhir pada release candidate |
| SRS-76 | Task | To Do | Menjalankan retest untuk perbaikan defect terverifikasi |

### SRS-15 — Evaluasi Prototype, Persiapan Deployment, dan Penyerahan (To Do)

| Key | Tipe | Status | Ringkasan |
|---|---|---|---|
| SRS-57 | Task | To Do | Mencatat evaluasi IT-01 dan perbaikan yang disetujui |
| SRS-65 | Task | To Do | Mencatat evaluasi IT-02 dan IT-03 |
| SRS-73 | Task | To Do | Mencatat evaluasi IT-04 dan IT-05 |
| SRS-74 | Task | In Review | Menyiapkan skrip, peserta, dan lingkungan UAT |
| SRS-75 | Task | To Do | Memfasilitasi UAT dan mencatat keputusan aktual |
| SRS-77 | Task | To Do | Menyiapkan lingkungan deployment dan latihan pemulihan |
| SRS-78 | Task | To Do | Memperbarui panduan deployment dan operasional |
| SRS-79 | Task | In Progress | Memperbarui manual pengguna dan paket penyerahan |
| SRS-81 | Task | To Do | Menyiapkan release candidate untuk ditinjau |

## Subtask review / verifikasi (parent tidak terekspos pada query massal)

- `SRS-82` In Progress: Menghubungkan layar referensi inbound dengan alur impor
- `SRS-83` In Review: Menyajikan preview saldo dan cutoff pada impor stok
- `SRS-84` To Do: Memverifikasi constraint event janji dan sumber baris
- `SRS-85` To Do: Menguji batas penerimaan parsial dan penutup invalid
- `SRS-86` In Progress: Membangun pemilihan sumber dan tabel hasil rekonsiliasi
- `SRS-87` In Progress: Menguji konkurensi dan replay hasil rekonsiliasi
- `SRS-88` To Do: Menghubungkan pemilihan target evidence dan pesan batas file
- `SRS-89` To Do: Memeriksa integritas target evidence dan cleanup objek
- `SRS-90` To Do: Menyusun oracle metrik supplier per grain
- `SRS-91` In Progress: Menguji I-REPEAT pada dua cutoff dan run terbaru
- `SRS-92` To Do: Melakukan restore database dan file privat pada lingkungan uji
- `SRS-93` To Do: Review PR #47 (SRS-29)
- `SRS-94` To Do: Review PR #46 (SRS-52)
- `SRS-95` To Do: Review PR #14 (SRS-38)
- `SRS-96` To Do: Review remediation dan verifikasi post-push PR #54
- `SRS-97` To Do: Remediasi temuan independent review PR #18 (SRS-43)
- `SRS-98` To Do: Review PR #33 (SRS-80)
- `SRS-99` To Do: Review PR #17 (SRS-53)
- `SRS-100` To Do: Review PR #32 (SRS-56)
- `SRS-101` To Do: Review PR #34 (SRS-74)
- `SRS-102` To Do: Review PR #35 (SRS-60)
- `SRS-103` To Do: Review PR #39 (SRS-26)
- `SRS-104` To Do: Review PR #55 (SRS-25)
- `SRS-105` In Progress: Review PR #56 (SRS-67)
- `SRS-106` To Do: Review PR #57 (SRS-79)
- `SRS-107` In Progress: Review PR implementasi SRS-47 — Autentikasi dan pengelolaan sesi
- `SRS-108` In Progress: Review PR implementasi SRS-48 — Otorisasi peran, gudang, dan objek
- `SRS-109` To Do: Review PR implementasi SRS-51 — Fondasi UC-16 dan preview tervalidasi
- `SRS-110` To Do: Review PR implementasi SRS-18 — Histori INITIAL dan CHANGE supplier
- `SRS-111` To Do: Review PR implementasi SRS-24 — Enam metrik supplier

## Disposisi implementasi

Lihat `IMPLEMENTATION_STATUS.md` dan `UC_REQUIREMENT_TRACEABILITY.md` untuk status per UC. Ringkas:
- Dapat segera dikerjakan tanpa keputusan bisnis baru: perbaikan integrasi sesi/gudang, konsistensi error, navigasi, resume batch, pengujian.
- SOURCE_BLOCKED: UC-04, UC-05, UC-06, UC-11, UC-13.
- Commit domain (EXPECTED/COMMITMENT/RECEIVING/STOCK/COUNT) tetap `SOURCE_REQUIRED`.
- QA/UAT/deployment tetap gate terpisah; Jira tidak dipindah ke Done tanpa bukti.