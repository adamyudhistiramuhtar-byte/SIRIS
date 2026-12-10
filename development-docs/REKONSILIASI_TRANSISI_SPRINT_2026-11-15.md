# Rekonsiliasi Sprint 1 dan rencana transisi Sprint 2 — 15 November 2026

Status: **EXECUTION BLOCKED — perencanaan read-only; tidak ada mutasi Jira/GitHub**.
Waktu pembacaan terakhir: 2026-11-15 12:50:05 UTC (UTC; WIB = UTC+07:00).
Sumber: Jira project SRS board 2; seluruh 89 issue (12 Epic, 66 issue berestimasi, 11 subtask); 77 issue non-Epic dibaca link resminya. Ini snapshot evidence, bukan data operasional PT Harina.

## Hasil penutupan dan kontrol

Sprint 1 ID 1 tetap ACTIVE. Close tidak dipanggil: tool manageJiraSprint action=close tidak memiliki parameter tujuan issue belum selesai. Tidak ada browser Jira interaktif dalam sesi untuk memilih Backlog. Instruksi PM mensyaratkan kendali tujuan dan STOP bila tidak tersedia; memindahkan issue keluar sebelum close berisiko mencatat scope removal, sehingga tidak dilakukan.
Tidak ada penolakan permission Jira yang teramati; ini keterbatasan kontrol tool.
Penutupan manual: board 2 → Sprint 1 → Complete sprint → pilih Backlog untuk seluruh issue belum selesai → periksa parent/subtask dan konfirmasikan. Setelah itu baca ulang status CLOSED, completeDate aktual, histori issue dan lokasi Backlog. Jangan backdate. endDate konfigurasi 16 November 00.00 WIB; bila lebih awal, catat early administrative closure atas instruksi PM.
Tidak dapat memastikan anggota tidak memiliki commit lokal belum dipush atau perubahan yang masih disiapkan. Dua pembacaan issue selama sesi identik, tetapi itu bukan konfirmasi aktivitas seluruh anggota.

Board: kolom paling kanan Done, status 10007. Estimasi customfield_10016.
Sprint 1: 25 issue utama + SRS-82/83; 83 SP. Done 3/8 SP (SRS-40/41/45), In Testing 1/2 SP, In Progress 10/32 SP, To Do 11/41 SP. Belum Done 22/75 SP.
Sprint 2 ID 2 tetap FUTURE, 20 issue utama/69 SP ditambah empat subtask; 16 November 09.00–22 November 18.00 WIB.
Sprint 3 ID 3 tetap FUTURE, 21 issue utama/69 SP ditambah lima subtask; 23 November 09.00–29 November 18.00 WIB.
221 = 8 Done + 213 belum Done. Subtask tidak menambah SP.
SRS-82 parent SRS-16; SRS-83 parent SRS-25; status dan lokasi asli dipertahankan.

## Rekomendasi Sprint 2 (belum diterapkan)

Tidak ada komitmen baru yang telah ditulis ke Jira. Keanggotaan Sprint 2 lama 69 SP bukan komitmen tervalidasi.
Kandidat komitmen awal konservatif: SRS-36 (2 SP, Rafif) + SRS-43 (3 SP, Rafif) = 5 SP, dengan syarat review/DoD dan otorisasi merge terpisah. Ini prioritas rencana, bukan jaminan kapasitas atau penyelesaian.
Tidak ada data jam tersedia atau velocity stabil; 8 SP Done Sprint 1 adalah realisasi yang dipengaruhi blocker.
CONDITIONAL, tanpa penambahan otomatis ke sprint: SRS-38, SRS-44, SRS-46; sesudahnya SRS-47/49/54/53/58; lalu SRS-48 dan SRS-50. SRS-58 hanya inventaris/pemetaan field bersumber sebelum kontrak sah; dependency resmi tetap berlaku.
BACKLOG/forecast lanjutan: SRS-51/52 → SRS-16/25 → SRS-55/56; SRS-35/37/39 sesuai sumber/keputusan. Seluruh 20 issue lama Sprint 2 (SRS-17–21,23,26,27,29,30,34,58–66) diseleksi ulang; SRS-58 kandidat conditional, 19 sisanya ditunda karena dependency berantai.
Jika kandidat 5 SP diterapkan dan Sprint 3 asli 69 SP dipertahankan: 8 Done + 5 kandidat komitmen + 69 forecast Sprint 3 + 139 backlog = 221. Conditional adalah bagian dari backlog tersebut, bukan SP tambahan.
Goal usulan sesuai instruksi PM: “Menyelesaikan fondasi backend dan database, menetapkan kontrak UJI yang diperlukan, membuka autentikasi–otorisasi–audit, serta mempersiapkan integrasi pertama inbound dan inventory tanpa melewati dependency.”
Goal lama belum diubah.

## Ownership dan batas file

SRS-49 NOT TRANSFERRED: masih milik Rafif, 3 SP. Tidak ditemukan PR dari pencarian SRS-49, tetapi itu bukan bukti tidak ada coding lokal. SRS-43/44 belum memenuhi DoD, jadi preflight gagal.
Rencana handoff setelah aman: Adam memiliki service/repository audit baru di apps/api, fault-path test terkait, dan dokumentasi SRS-49; path baru ditetapkan saat handoff, bukan dianggap sudah ada. Migration tetap milik Dwi; auth/session tetap Rafif. Integrasi transaction client dan lineage disepakati bersama; jangan mengedit migration 003 atau middleware auth bersamaan. Reviewer independen usulan Rafif, review schema Dwi.
SRS-58 NOT TRANSFERRED karena eksekusi transisi tertahan; masih unassigned, 3 SP. Kandidat owner Adam. Tidak mengubah packages/contracts, API Rafif atau komponen Vassell sebelum kontrak/handoff; persiapan berupa inventaris DTO/UI/API bersumber.
SRS-54 NOT TRANSFERRED; tetap Vassell, 3 SP. Kapasitas Adam belum terbukti dan prioritasnya SRS-49 lalu SRS-58. Pencarian PR tidak membuktikan tidak ada kerja lokal.
Tidak ada handoff Jira yang diposting. Tidak ada perubahan assignee.

## Temuan evidence

PR #19: baseline UJI diterima terbatas; review terakhir meminta koreksi penamaan legacy import_type versus target kind dan penolakan UC-16 untuk Production/Management. ACTUAL tetap OPEN.
PR #14: arah F3-1 UJI tidak menyelesaikan D-01–06, tidak memberi izin cutoff ACTUAL/UOM baru atau implementasi di migration 003. HEAD GitHub terbaru 7eca744; usulan/keputusan belum seluruhnya selesai.
PR #18: Approved pada af574ae, belum merged. Koneksi PostgreSQL evidence owner ada; independent PostgreSQL dan shutdown failure-path NOT RUN.
PR #15: Approved limited scope pada e56d73e (15 November), masih Draft; database CI SKIPPED. F-03, integrasi dan mode lintas domain belum selesai.
PR #17: head 57a3ac1, open, approved terbatas, CI success run 43379926607; 167 tes dilaporkan owner, DB dan integrasi API/router NOT RUN. Komponen presentasi bukan integrasi UC-01/09.
SRS-46 To Do; SRS-56 In Progress; belum ada evidence bahwa seluruh AC/DoD selesai.
SRS-37 PR #13 merged dan approved tetapi Jira In Progress dan gap sumber tetap ada. Jangan mengubah Done karena merge saja.
SRS-42 adapter merged, approved, integrasi backend belum terbukti.
SRS-16/82 simulasi UJI, tidak membuktikan commit database/Erasoft. SRS-25/83 diblok cutoff dan commit/UI. SRS-55 E2E BLOCKED.
SRS-35/39 mempertahankan SOURCE REQUIRED dan keputusan terbuka.
Status Done SRS-40/41/45 adalah fakta Jira; kelengkapan seluruh evidence tidak disahkan ulang. PR #5 tidak mengembalikan formal review pada respons; jangan mengarang approval.

## Review formal dan CI pada HEAD PR

CI success tidak berarti integrasi atau database PASS; run di bawah dipilih berdasarkan HEAD melalui plugin GitHub.

| PR | HEAD | Status | Review formal terakhir yang ditemukan | CI HEAD |
| --- | --- | --- | --- | --- |
| [#3](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/3) | 0a2f418 | OPEN DRAFT | Tidak ada formal review pada respons | 42770560705: success |
| [#5](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/5) | 6dc2e8d | MERGED | Tidak ada formal review pada respons | 42827953768: success |
| [#7](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/7) | 60ca3b0 | OPEN DRAFT | Tidak ada formal review pada respons | 42824305793: success |
| [#8](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/8) | 485c8d1 | OPEN DRAFT | Tidak ada formal review pada respons | 42824325309: success |
| [#10](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/10) | 93d1eef | MERGED | APPROVED 2026-11-11T23:00:45Z | 43023059745: success |
| [#11](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/11) | 757f12c | OPEN DRAFT | Tidak ada formal review pada respons | 43218050670: success |
| [#12](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/12) | 97ab59e | MERGED | APPROVED 2026-11-11T12:39:16Z | 43018936285: success |
| [#13](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/13) | 09652fe | MERGED | APPROVED 2026-11-12T11:56:57Z | 43212207320: success |
| [#14](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/14) | 7eca744 | OPEN DRAFT | CHANGES_REQUESTED 2026-11-12T11:34:41Z | 43709024006: success |
| [#15](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/15) | e56d73e | OPEN DRAFT | APPROVED 2026-11-15T10:40:02Z | 43357510342: success |
| [#18](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/18) | af574ae | OPEN | APPROVED 2026-11-14T19:27:54Z | 43631431414: success |
| [#19](https://github.com/adamyudhistiramuhtar-byte/SIRIS/pull/19) | 36ae8b5 | OPEN DRAFT | CHANGES_REQUESTED 2026-11-15T10:39:25Z | 43635529572: success |


## Urutan topologis issue utama belum Done

Tidak ditemukan siklus pada link Blocks. Lapisan menunjukkan dependency struktural, bukan readiness bisnis, kapasitas, atau izin eksekusi. Sumber/keputusan dan DoD tetap gate.

1. SRS-35, SRS-36, SRS-37, SRS-38, SRS-39, SRS-42, SRS-43
2. SRS-44, SRS-46, SRS-58
3. SRS-47, SRS-49, SRS-53, SRS-54
4. SRS-48
5. SRS-50
6. SRS-51
7. SRS-52
8. SRS-16, SRS-25, SRS-27, SRS-34
9. SRS-17, SRS-18, SRS-19, SRS-26, SRS-55, SRS-56
10. SRS-20, SRS-22, SRS-23, SRS-28, SRS-29, SRS-57, SRS-59
11. SRS-21, SRS-24, SRS-30
12. SRS-31, SRS-32, SRS-33, SRS-60, SRS-61, SRS-62, SRS-77
13. SRS-63, SRS-64, SRS-65, SRS-66, SRS-67, SRS-78
14. SRS-69, SRS-70, SRS-71, SRS-74
15. SRS-68
16. SRS-73, SRS-75
17. SRS-76, SRS-79
18. SRS-72
19. SRS-80
20. SRS-81

## Urutan operasional 16–22 November (usulan)

16–17 November: Adam memeriksa koreksi PR #19 dan keputusan UJI OD-07/F3-1 serta kontrak SRS-42/58 sesuai kewenangan. OD-07 belum ditetapkan oleh laporan ini. Rafif finalisasi fondasi; Dwi finalisasi prerequisite DB; Vassell menyiapkan routing berdasarkan baseline UJI sambil mempertahankan gate SRS-36.
18–19 November: checkpoint SRS-43/44/36, auth/session, audit, DTO dan ImportWizard. SRS-49/54 baru dimulai setelah prerequisite tersedia. SRS-48 setelah SRS-47; SRS-50 setelah SRS-48/49. Tidak menjalankan seluruh urutan serentak.
20–22 November: verifikasi hasil integrasi yang benar-benar tersedia; SRS-51/52 dan UC-01/09 hanya ditarik setelah dependency siap. SRS-55/56 tidak dinyatakan lulus dari unit/simulasi.

## Risiko delivery dan mutasi

AT RISK: 213 SP belum Done dengan dua minggu tersisa, tanpa bukti kapasitas untuk menyelesaikan seluruhnya. Target 29 November untuk semua 16 UC belum dapat dijanjikan. Prioritaskan fondasi dan vertical slice UJI; issue lain tetap terlacak dan estimasi tidak dihapus. Jangan menumpuk carry-over ke Sprint 3 yang sudah 69 SP. Scope/deadline perlu keputusan PM bila bukti checkpoint tidak mendukung.
Mutasi Jira/GitHub: NIHIL. Tidak ada sprint ditutup, issue dipindahkan, assignment/goal/status/link/estimasi diubah. Tidak ada coding, merge, push, start sprint atau keputusan ACTUAL.
Pembacaan ulang 89 issue identik dengan snapshot awal selama sesi. Histori perubahan lengkap tiap issue tidak diaudit; tidak ada perpindahan yang dilakukan.

## Inventaris lengkap snapshot

| Issue | Ringkasan | Status | Owner | SP | Sprint | Parent | Diblokir oleh (link resmi) | Kesiapan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [SRS-4](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-4) | Fondasi Proyek dan Penyiapan Repository | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-5](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-5) | Autentikasi, Sesi, dan RBAC | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-6](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-6) | Kerangka Impor Bersama dan Validasi | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-7](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-7) | Pengelolaan Impor Supplier Inbound | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-8](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-8) | Exception, Pemberitahuan, dan Riwayat Inbound | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-9](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-9) | Metrik Supplier dan Referensi Material WO | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-10](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-10) | Impor Persediaan dan Arsip Bukti | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-11](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-11) | Rekonsiliasi dan Analisis Persediaan | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-12](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-12) | Audit, Keterlacakan, dan Keamanan | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-13](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-13) | Antarmuka, Integrasi UI, dan Komponen Bersama | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-14](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-14) | Pengujian Perangkat Lunak dan QA | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-15](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-15) | Evaluasi Prototype, Persiapan Deployment, dan Penyerahan | To Do | UNASSIGNED | — | Backlog | — | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-16](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-16) | Mengimpor referensi inbound melalui alur utuh pertama | In Progress | Adam Yudhistira Muhtar | 5 | 1 | SRS-7 | SRS-52, SRS-53 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-17](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-17) | Menyelesaikan impor referensi inbound dan pemulihan proses | To Do | UNASSIGNED | 3 | 2 | SRS-7 | SRS-16, SRS-34 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-18](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-18) | Mengimpor janji supplier dengan histori INITIAL dan CHANGE | To Do | UNASSIGNED | 5 | 2 | SRS-7 | SRS-16, SRS-58 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-19](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-19) | Mengimpor penerimaan parsial dan penutup yang sah | To Do | UNASSIGNED | 5 | 2 | SRS-7 | SRS-16, SRS-58 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-20](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-20) | Memeriksa keterlambatan dan selisih jumlah inbound | To Do | UNASSIGNED | 5 | 2 | SRS-8 | SRS-17, SRS-18, SRS-19 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-21](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-21) | Melihat pemberitahuan inbound di aplikasi | To Do | UNASSIGNED | 3 | 2 | SRS-8 | SRS-20 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-22](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-22) | Membaca referensi material WO beserta sumbernya | To Do | UNASSIGNED | 3 | 3 | SRS-9 | SRS-26 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-23](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-23) | Menelusuri urutan riwayat inbound | To Do | UNASSIGNED | 3 | 2 | SRS-8 | SRS-17, SRS-18, SRS-19 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-24](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-24) | Melihat enam metrik supplier yang dapat ditelusuri | To Do | UNASSIGNED | 8 | 3 | SRS-9 | SRS-20, SRS-23 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-25](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-25) | Mengimpor saldo stok dasar dari QTY AKHIR | To Do | Vassell Enha Atthayya | 5 | 1 | SRS-10 | SRS-38, SRS-52, SRS-53 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-26](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-26) | Menyelesaikan impor stok dan komponen dukungan | To Do | UNASSIGNED | 3 | 2 | SRS-10 | SRS-25, SRS-34 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-27](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-27) | Mengimpor hitung fisik dengan nol dan belum dihitung terpisah | To Do | UNASSIGNED | 5 | 2 | SRS-10 | SRS-52, SRS-58 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-28](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-28) | Mengarsipkan dan membaca bukti kartu stok secara privat | To Do | UNASSIGNED | 5 | 3 | SRS-10 | SRS-26, SRS-27 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-29](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-29) | Menjalankan rekonsiliasi dengan status pasangan yang benar | To Do | UNASSIGNED | 5 | 2 | SRS-11 | SRS-26, SRS-27 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-30](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-30) | Menjaga keamanan konteks, retry, dan versi hasil rekonsiliasi | To Do | UNASSIGNED | 5 | 2 | SRS-11 | SRS-29 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-31](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-31) | Menelusuri riwayat hasil selisih stok | To Do | UNASSIGNED | 3 | 3 | SRS-11 | SRS-30 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-32](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-32) | Melihat metrik persediaan dari pasangan yang valid | To Do | UNASSIGNED | 5 | 3 | SRS-11 | SRS-30 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-33](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-33) | Menelusuri audit proses sesuai izin | To Do | UNASSIGNED | 3 | 3 | SRS-12 | SRS-30, SRS-28 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-34](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-34) | Melengkapi validasi internal untuk lima jenis impor | To Do | UNASSIGNED | 3 | 2 | SRS-6 | SRS-52, SRS-58 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-35](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-35) | Memulihkan sumber baseline dan memetakan kebutuhan asli | In Progress | Adam Yudhistira Muhtar | 3 | 1 | SRS-4 | — | SOURCE REQUIRED |
| [SRS-36](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-36) | Menetapkan matriks izin peran, aksi, dan gudang | In Progress | MUHAMMAD LUTHFI RAFIF | 2 | 1 | SRS-5 | — | PENDING REVIEW / INTEGRATION |
| [SRS-37](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-37) | Menetapkan kontrak sumber dan pemetaan lima jenis impor | In Progress | dwira niameru | 3 | 1 | SRS-6 | — | SOURCE REQUIRED |
| [SRS-38](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-38) | Menyelesaikan konflik cutoff, evidence, dan identitas hasil | In Progress | dwira niameru | 3 | 1 | SRS-11 | — | PENDING PM DECISION / SOURCE REQUIRED |
| [SRS-39](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-39) | Menetapkan finalisasi inbound dan definisi metrik | In Progress | Adam Yudhistira Muhtar | 3 | 1 | SRS-9 | — | PENDING PM DECISION / SOURCE REQUIRED |
| [SRS-40](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-40) | Menetapkan tooling, autentikasi, dan lingkungan rilis | Done | Adam Yudhistira Muhtar | 2 | 1 | SRS-4 | — | DONE tercatat Jira; tidak disahkan ulang |
| [SRS-41](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-41) | Menyiapkan repository, branching, dan CI awal | Done | Adam Yudhistira Muhtar | 3 | 1 | SRS-4 | SRS-40 | DONE tercatat Jira; tidak disahkan ulang |
| [SRS-42](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-42) | Menyiapkan aplikasi Vue 3 dan adapter API | In Testing | Adam Yudhistira Muhtar | 2 | 1 | SRS-13 | SRS-41 | PARTIALLY READY: pemeriksaan adapter; integrasi belum tersedia |
| [SRS-43](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-43) | Menyiapkan layanan Express dan kontrak error | In Progress | MUHAMMAD LUTHFI RAFIF | 3 | 1 | SRS-4 | SRS-41 | PENDING REVIEW / INTEGRATION |
| [SRS-44](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-44) | Menyiapkan migrasi referensi dan pemisahan ACTUAL/UJI | In Progress | dwira niameru | 5 | 1 | SRS-4 | SRS-37, SRS-41 | PENDING REVIEW / INTEGRATION |
| [SRS-45](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-45) | Menerapkan token dan komponen dasar antarmuka | Done | Vassell Enha Atthayya | 3 | 1 | SRS-13 | SRS-42 | DONE tercatat Jira; tidak disahkan ulang |
| [SRS-46](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-46) | Membangun layout, konteks, dan routing berbasis peran | To Do | Vassell Enha Atthayya | 3 | 1 | SRS-13 | SRS-36, SRS-45 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-47](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-47) | Menerapkan autentikasi dan pengelolaan sesi | To Do | MUHAMMAD LUTHFI RAFIF | 5 | 1 | SRS-5 | SRS-36, SRS-43, SRS-44 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-48](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-48) | Menerapkan otorisasi peran, gudang, dan objek | To Do | MUHAMMAD LUTHFI RAFIF | 3 | 1 | SRS-5 | SRS-47 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-49](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-49) | Membangun audit dasar dan referensi lineage | To Do | MUHAMMAD LUTHFI RAFIF | 3 | 1 | SRS-12 | SRS-43, SRS-44 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-50](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-50) | Membangun staging dan normalisasi sumber | To Do | dwira niameru | 5 | 1 | SRS-6 | SRS-48, SRS-49 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-51](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-51) | Membangun fondasi UC-16 dan preview tervalidasi | To Do | MUHAMMAD LUTHFI RAFIF | 5 | 1 | SRS-6 | SRS-50 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-52](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-52) | Membangun commit atomik, pembatalan, dan idempotency | To Do | dwira niameru | 5 | 1 | SRS-6 | SRS-51 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-53](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-53) | Membangun komponen alur impor bersama | In Progress | Vassell Enha Atthayya | 3 | 1 | SRS-13 | SRS-46 | PARTIALLY READY: komponen presentasi; integrasi BLOCKED |
| [SRS-54](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-54) | Menyiapkan test harness dan fixture lintas peran | To Do | Vassell Enha Atthayya | 3 | 1 | SRS-14 | SRS-43, SRS-44 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-55](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-55) | Memverifikasi fondasi dan alur impor pertama | To Do | Adam Yudhistira Muhtar | 3 | 1 | SRS-14 | SRS-54, SRS-16, SRS-25 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-56](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-56) | Menguji rendering, routing, dan komponen impor | In Progress | Vassell Enha Atthayya | 2 | 1 | SRS-14 | SRS-54, SRS-16, SRS-25 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-57](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-57) | Mencatat evaluasi IT-01 dan perbaikan yang disetujui | To Do | Vassell Enha Atthayya | 1 | 1 | SRS-15 | SRS-55, SRS-56 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-58](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-58) | Menyelaraskan DTO, status UI, dan lineage lintas modul | To Do | UNASSIGNED | 3 | 2 | SRS-12 | SRS-36, SRS-37, SRS-38, SRS-39, SRS-43 | PARTIALLY READY: inventaris kontrak; finalisasi BLOCKED |
| [SRS-59](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-59) | Menguji integritas lima impor dan konteks data | To Do | UNASSIGNED | 3 | 2 | SRS-14 | SRS-17, SRS-18, SRS-19, SRS-26, SRS-27, SRS-54 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-60](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-60) | Menguji alur inbound parsial, final, dan exception | To Do | UNASSIGNED | 3 | 2 | SRS-14 | SRS-21, SRS-23, SRS-54 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-61](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-61) | Menguji rekonsiliasi dan transaksi hasil | To Do | UNASSIGNED | 3 | 2 | SRS-14 | SRS-30, SRS-54 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-62](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-62) | Mengintegrasikan layar operasional inti dengan API | To Do | UNASSIGNED | 5 | 2 | SRS-13 | SRS-21, SRS-23, SRS-30 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-63](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-63) | Menguji izin lintas peran dan gudang pada modul inti | To Do | UNASSIGNED | 2 | 2 | SRS-14 | SRS-62, SRS-54 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-64](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-64) | Menjalankan regression fondasi Sprint 1 | To Do | UNASSIGNED | 2 | 2 | SRS-14 | SRS-59, SRS-60, SRS-61, SRS-62 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-65](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-65) | Mencatat evaluasi IT-02 dan IT-03 | To Do | UNASSIGNED | 1 | 2 | SRS-15 | SRS-60, SRS-61, SRS-62 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-66](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-66) | Meninjau keamanan input, query, dan file impor | To Do | UNASSIGNED | 2 | 2 | SRS-12 | SRS-59, SRS-62 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-67](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-67) | Menyelesaikan integrasi seluruh layar dan navigasi | To Do | UNASSIGNED | 5 | 3 | SRS-13 | SRS-62, SRS-22, SRS-24, SRS-31, SRS-32, SRS-33 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-68](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-68) | Menjalankan pengujian fungsional, API, dan E2E menyeluruh | To Do | UNASSIGNED | 5 | 3 | SRS-14 | SRS-35, SRS-67, SRS-74 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-69](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-69) | Memverifikasi sepuluh metrik dan sumber hasil | To Do | UNASSIGNED | 3 | 3 | SRS-14 | SRS-67 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-70](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-70) | Memverifikasi keamanan sesi, evidence, dan otorisasi | To Do | UNASSIGNED | 3 | 3 | SRS-14 | SRS-67 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-71](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-71) | Memeriksa responsive UI, aksesibilitas, dan seluruh state | To Do | UNASSIGNED | 3 | 3 | SRS-14 | SRS-67 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-72](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-72) | Menjalankan regression akhir pada release candidate | To Do | UNASSIGNED | 3 | 3 | SRS-14 | SRS-76 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-73](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-73) | Mencatat evaluasi IT-04 dan IT-05 | To Do | UNASSIGNED | 1 | 3 | SRS-15 | SRS-68, SRS-69, SRS-70, SRS-71 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-74](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-74) | Menyiapkan skrip, peserta, dan lingkungan UAT | To Do | UNASSIGNED | 2 | 3 | SRS-15 | SRS-65 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-75](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-75) | Memfasilitasi UAT dan mencatat keputusan aktual | To Do | UNASSIGNED | 2 | 3 | SRS-15 | SRS-68, SRS-69, SRS-70, SRS-71 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-76](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-76) | Menjalankan retest untuk perbaikan defect terverifikasi | To Do | UNASSIGNED | 2 | 3 | SRS-14 | SRS-75 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-77](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-77) | Menyiapkan lingkungan deployment dan latihan pemulihan | To Do | UNASSIGNED | 5 | 3 | SRS-15 | SRS-28, SRS-30 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-78](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-78) | Memperbarui panduan deployment dan operasional | To Do | UNASSIGNED | 2 | 3 | SRS-15 | SRS-77 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-79](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-79) | Memperbarui manual pengguna dan paket penyerahan | To Do | UNASSIGNED | 2 | 3 | SRS-15 | SRS-75 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-80](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-80) | Memperbarui traceability dan laporan hasil pengujian | To Do | UNASSIGNED | 2 | 3 | SRS-12 | SRS-72 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-81](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-81) | Menyiapkan release candidate untuk ditinjau | To Do | UNASSIGNED | 2 | 3 | SRS-15 | SRS-73, SRS-78, SRS-79, SRS-80 | BLOCKED BY TECHNICAL DEPENDENCY |
| [SRS-82](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-82) | Menghubungkan layar referensi inbound dengan alur impor | In Progress | Adam Yudhistira Muhtar | — | 1 | SRS-16 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-83](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-83) | Menyajikan preview saldo dan cutoff pada impor stok | To Do | Vassell Enha Atthayya | — | 1 | SRS-25 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-84](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-84) | Memverifikasi constraint event janji dan sumber baris | To Do | UNASSIGNED | — | 2 | SRS-18 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-85](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-85) | Menguji batas penerimaan parsial dan penutup invalid | To Do | UNASSIGNED | — | 2 | SRS-19 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-86](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-86) | Membangun pemilihan sumber dan tabel hasil rekonsiliasi | To Do | UNASSIGNED | — | 2 | SRS-29 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-87](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-87) | Menguji konkurensi dan replay hasil rekonsiliasi | To Do | UNASSIGNED | — | 2 | SRS-30 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-88](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-88) | Menghubungkan pemilihan target evidence dan pesan batas file | To Do | UNASSIGNED | — | 3 | SRS-28 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-89](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-89) | Memeriksa integritas target evidence dan cleanup objek | To Do | UNASSIGNED | — | 3 | SRS-28 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-90](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-90) | Menyusun oracle metrik supplier per grain | To Do | UNASSIGNED | — | 3 | SRS-24 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-91](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-91) | Menguji I-REPEAT pada dua cutoff dan run terbaru | To Do | UNASSIGNED | — | 3 | SRS-32 | — | PARTIALLY READY: perlu bukti kontrak |
| [SRS-92](https://adamyudhistiramuhtar.atlassian.net/browse/SRS-92) | Melakukan restore database dan file privat pada lingkungan uji | To Do | UNASSIGNED | — | 3 | SRS-77 | — | PARTIALLY READY: perlu bukti kontrak |

