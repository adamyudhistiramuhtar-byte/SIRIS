# Handoff Sprint 5 — SIRIS

Tanggal penyusunan: 13 Desember 2026 (Sprint 4, feature freeze)
Disusun oleh: rekonsiliasi Sprint 4 (engineering, integrasi, repository, Jira)
Status keseluruhan: **SPRINT4_PARTIAL — carry-over ke Sprint 5**

> Dokumen ini adalah paket serah terima kerja, bukan klaim bahwa QA/UAT sudah
> dijalankan. Selama Sprint 4 (sampai 13 Desember 2026) seluruh aktivitas
> pengujian **DILARANG** dijalankan. QA dimulai Sprint 5 (14 Desember 2026).
> Semua status pengujian di bawah adalah **NOT RUN** kecuali dinyatakan lain
> dan dibuktikan pada versi yang sama.

---

## 1. Baseline repository dan commit

| Item | Nilai |
| --- | --- |
| Remote | `https://github.com/adamyudhistiramuhtar-byte/SIRIS` |
| Base branch PR #86 | `develop` @ `19ed06a5eb7d04f32e832d81ae1e0a4cc3801a8d` |
| Branch kerja aktif | `feature/adam-sprint4-final-completion` |
| HEAD PR #86 (terpublikasi) | `320250c52e5007ac5a85db7595e89a6b1f9d7c84` |
| HEAD lokal tip sesi ini | `git log -1` (komit fungsi terakhir `6e5e343`; komit berikutnya hanya dokumen) |
| PR #77 (merged) | head `614f103db518bcad8f8d38c511fe832ae40f6406` |
| Working tree | bersih; seluruh perubahan sesi ini dikomit lokal |

Komit lokal sesi ini (belum dipush), berurutan:

| SHA | Ringkasan |
| --- | --- |
| `da79105` | fix(web) — status terminal, idempotensi commit, recovery, L1/L2, tes M1/M2 (NOT RUN) |
| `a8541b2` | docs(SRS-79) — DOC-18 v0.3.0 + `SPRINT5_HANDOFF.md` |
| `544efcd` | docs(SRS-67) — pemetaan UC/rute/role/status pada DOC-18 |
| `54b9de7` | fix(web) — affordance commit `selesai (COMMITTED)` + asersi tes (NOT RUN) |
| `6530ef6` | docs(SRS-79) — backlog Sprint 5 §22 dan temuan audit |
| `6e5e343` | feat(web)/docs — kelengkapan UI (UC-04 Beranda, salinan UC-12, pencarian daftar) + DOC-18 v0.3.1 & handoff |

SHA tip otoritatif adalah `git log -1` pada branch. Semua komit **belum
dipush**; push memicu workflow pengujian otomatis sehingga ditahan sampai
larangan testing Sprint 4 berakhir.

## 2. Branch yang masih aktif

- `feature/adam-sprint4-final-completion` — PR #86 (open, CHANGES_REQUESTED).
- `docs/SRS-79-manual-pengguna-draf` — PR #57 (open, draf manual per UC, usang).
- `develop` — baseline; PR #85 (`19ed06a`) dan PR #77 sudah merged.
- Sejumlah branch fixture/test/review (`feature/SRS-31-*`, `SRS-86-*`,
  `SRS-91-*`, `SRS-59-*`, `SRS-52-*`, `SRS-32-*`, `SRS-26-*`, dst.) masih
  memiliki PR terbuka atau belum diputuskan; lihat bagian 3.

## 3. PR Open, Merged, Closed (ringkas)

Merged/terkait:
- PR #77 — Sprint 4 vertical integration; MERGED (2 Medium frontend selesai di
  `83d4590`; M1 commit/idempotency tetap terbuka).
- PR #85 — backend final; MERGED ke `develop` (`19ed06a`).
- PR #57 — draf manual per UC; **OPEN**, kandidat superseded (lihat bagian 5).

Open yang perlu perhatian:
- **#86** `feature/adam-sprint4-final-completion -> develop` — CHANGES_REQUESTED,
  mergeState BLOCKED. Review Vassel di `320250c`: M1 (blocking, sudah diperbaiki
  lokal `da79105`), M2 (blocking, tes baru sudah ditulis lokal `da79105`), L1/L2
  (sudah ditangani lokal), plus catatan migrasi `017` menunggu approval schema
  owner (Dwi).
- #57 `docs/SRS-79-manual-pengguna-draf -> develop` — REVIEW_REQUIRED; draf
  snapshot 2026-11-26 sudah tidak sesuai implementasi (mayoritas UC masih
  dilabeli PLACEHOLDER). Jangan merge apa adanya.
- PR fixture/DTO/test pendukung: #59, #60, #61, #62, #63, #64, #65, #66, #67
  (sebagian base bukan `develop`). Status REVIEW_REQUIRED/BLOCKED; perlu
  keputusan PM/lintas-PR.
- PR lama lain (#3, #6, #7, #8, #9, #11, #14, #17, #23, #26, #28, #33, #34,
  #35, #44, #45) tidak disentuh dalam sesi ini; sebagian sudah tidak relevan
  atau menunggu keputusan.

## 4. Jira carry-over (project SRS)

Tidak ada status yang diubah menjadi Done dalam sesi ini. Ringkasan issue aktif
Sprint 4 (JQL `sprint in openSprints()`):

| Issue | Ringkasan | Status | Owner | Carry-over |
| --- | --- | --- | --- | --- |
| SRS-62 | Integrasi layar operasional inti dengan API | In Progress | Vassell | Ya |
| SRS-67 | Integrasi seluruh layar dan navigasi | In Progress | Vassell | Ya |
| SRS-79 | Manual pengguna dan paket penyerahan | In Progress | Vassell | Ya |
| SRS-26 | Impor stok dan komponen dukungan | In Review | Vassell | Ya |
| SRS-30 | Keamanan konteks, retry, versi rekonsiliasi | In Progress | Dwi | Ya |
| SRS-35 | Sumber baseline dan kebutuhan asli | In Progress | Adam | Ya |
| SRS-38 | Konflik cutoff, evidence, identitas | In Progress | Dwi | Ya |
| SRS-39 | Finalisasi inbound dan definisi metrik | In Progress | Adam | Ya |
| SRS-43 | Layanan Express dan kontrak error | In Review | Luthfi | Ya |
| SRS-54 | Test harness dan fixture lintas peran | In Progress | Adam | Ya |
| SRS-58 | DTO, status UI, lineage lintas modul | In Progress | Adam | Ya |
| SRS-77 | Deployment dan latihan pemulihan | To Do | Luthfi | Ya |

DoD yang menahan Done untuk SRS-62/67/79: review nonpenulis, QA pada versi yang
sama (NOT RUN), PR merged sesuai workflow, dan (untuk SRS-79) reviewer
nonpenulis menyelesaikan review.

## 5. Temuan review yang belum selesai

### PR #86 (Vassel, HEAD `320250c`)
- **M1 (blocking)** — commit batch UJI masih bisa diklik setelah COMMITTED; key
  baru setiap klik; preview tidak dikosongkan. **Status: IMPLEMENTED lokal
  (`da79105`)**; belum dipush, belum review ulang, tes **NOT RUN**.
- **M2 (blocking)** — kode baru (metadata CSV/XLSX, `checkRecovery`,
  `recoverBatch`, guard `historyRequestId`) belum punya tes. **Status:
  IMPLEMENTED lokal** (tes ditulis, **NOT RUN**).
- **L1/L2 (low)** — key recovery per klik dan galat cutoff prematur. **Status:
  IMPLEMENTED lokal**.
- **Migrasi `017_inbound_notifications.sql`** — perlu approval schema owner
  (Dwi) sebelum merge. **Status: BLOCKED (eksternal)**; migrasi additive,
  `CREATE TABLE IF NOT EXISTS`, tidak mengubah migrasi historis.

### PR #77 (review lama, sebagian non-blocking)
- Medium logout 401 dan fallback UUID v4: **selesai** (`83d4590`), jangan revert.
- Low: `client.ts` getBlob 401 tidak memanggil unauthorized handler; key baru
  per klik di `EvidenceArchivePage`/`ReconciliationPreviewPage`; pagination
  riwayat berhenti di 500; teks kosong masih menyebut fixture; `revokeObjectURL`
  prematur. **Status: DEFERRED** (non-blocking, Sprint 5).

### Review database PR #77 (Dwi) — masih relevan
- Blocker rantai migrasi #77/#71, `reason_code` vs `context_safe`, CI tidak
  menjalankan tes migrasi, UNIQUE idempotency saat `actor_id` NULL,
  `content_hash` sensitif line ending. **Status: DEFERRED/BLOCKED** pada
  keputusan schema owner dan rekonsiliasi #71.

### Temuan audit sesi ini (baru)
- **DO-1 (access-matrix, pra-ada)** — `canPerformAction` mengembalikan `true`
  untuk `run_reconciliation` (UC-12) serta `upload_evidence`/`download_evidence`
  (UC-11), sedangkan komentar pada berkas yang sama menyatakan aksi tersebut
  belum diberikan. Komentar kini diselaraskan dengan perilaku yang sudah
  terkirim (PMD-11/12 dibalik, `PM_DECISION_REGISTER.md`); **perilaku tidak
  diubah**. Terdapat konflik register: `SPRINT4_PM_DECISION_REGISTER_FINAL.md`
  masih mencatat PMD-11/12 DEFERRED. **Status: IMPLEMENTED lokal (komentar);
  konsolidasi register = BLOCKED menunggu PM.**
- **DO-2 (PR #57)** — konten unik draf yang belum ada di DOC-18 v0.3.0: matriks
  izin role→UC (§3), tabel status per UC beserta PR/SHA (§4), dan known issues
  K-1..K-9 (§7). Tabel UC/rute/role/status DOC-18 sudah mencakup §4. Pertahankan
  matriks role→UC dan known issues ke DOC-18 sebelum menutup PR #57; keputusan
  PM wajib tercatat. **Status: OPEN — Sprint 5.**

## 6. Database migration baseline

- Kanonik: `database/migrations/001`–`017` (top-level, dibaca `scripts/migrate.mjs`).
- `017_inbound_notifications.sql` — ditambahkan PR #86, **additive**, menunggu
  approval schema owner.
- `database/migrations/proposed/018_reconcile_idempotency_scope.sql` — **PROPOSED,
  TIDAK DITERAPKAN** (di luar top-level). Catatan: komentar internal masih
  menyebut nomor lama `016`; selaraskan saat disahkan.
- `.gitattributes` sudah menetapkan `database/migrations/**/*.sql text eol=lf`
  (termasuk folder `proposed/`), menutup temuan CRLF lintas platform.
- Larangan: jangan menerapkan `proposed/018`, jangan mengedit `001`–`016`, jangan
  mengubah baseline secara sepihak.

## 7. Source dan contract yang masih PROPOSED

- `status_contract_status: 'PROPOSED'` dan `fingerprint_status: 'PROPOSED'`
  pada `import-preview.service.ts`.
- `reference_revision_status: 'SOURCE REQUIRED'` pada preview.
- Keputusan terbuka: reference revision, eligible metrics, cutoff lanjutan
  (CF/OD), allowlist `reason_code` #22, DTO commit final.
- Katalog audit kanonik `import.*` sudah tersedia; enam kode penolakan #22 belum
  dijadikan `reason_code` tanpa perubahan allowlist.

## 8. API yang belum tersedia / belum disetujui

- Integrasi langsung Erasoft (database/API) dan writeback: **tidak ada** (batas
  sistem).
- Endpoint mode ACTUAL: **tidak ada**; `MODE_NOT_ENABLED` untuk non-UJI.
- `run_reconciliation`, `upload_evidence`, `download_evidence`: belum diberikan
  sebagai aksi UI yang disetujui (lihat `access-matrix.ts`).

## 9. Endpoint yang masih UJI

Semua endpoint operasional saat ini berjalan pada mode **UJI** dan data
**CANDIDATE**:
- `POST /api/v1/imports`, `POST /imports/:batchId/validation`,
  `GET /imports/:batchId/preview`, `POST /imports/:batchId/commit`,
  `POST /imports/:batchId/cancellation`, `GET/POST /imports/:batchId/recovery`,
  `GET /imports`.
- `GET /inbound/notifications`, `GET /materials/work-orders`,
  `GET /inventory/reconciliations`, endpoint metrik, evidence, audit.

## 10. SOURCE_REQUIRED / fail-closed

- Writer domain `EXPECTED/COMMITMENT/RECEIVING/STOCK/COUNT` memakai tabel
  `012_uji_domain_commit_tables.sql`. Bila writer tidak tersedia,
  `commitDomainBatch` gagal tertutup `422 SOURCE_REQUIRED`.
- `reference_revision_status: SOURCE REQUIRED` pada preview adalah penanda
  eksplisit, bukan sukses simulasi.
- Jangan mengaktifkan domain writer atau menandai `available` tanpa sumber
  otoritatif dan persetujuan.

## 11. Test suite yang harus dijalankan (Sprint 5)

Backend (unit/service): `apps/api/src/**/*.test.ts` (auth, imports, recovery,
batch-status, domain-commit/writers, audit, notification, reconciliation,
metrics, work-order, evidence).
Frontend (component): `apps/web/src/tests/*.spec.ts`, termasuk tambahan baru di
`UjiInboundImportPage.spec.ts` (M1/M2).
Integrasi PostgreSQL: `tests/integration/**.postgres.test.ts` dan
`tests/integration/database/*.test.ts`.
Smoke: `scripts/e2e-smoke.mjs` (`npm run test:e2e`), `npm run check:repo`.

Perintah: `npm run test:unit`, `npm run test:integration`, `npm run test:e2e`,
`npm run lint`, `npm run typecheck`, `npm run check:repo`.

## 12. PostgreSQL integration testing

- Butuh `DATABASE_MIGRATION_URL`/koneksi PostgreSQL 16.6; tes migrasi memakai
  `describe.skipIf`.
- Wajib membuktikan: 001–017 bersih pada role migrator non-superuser; skenario
  upgrade dari #71; INSERT kedua repository audit; migrasi `017` additive.
- Status: **NOT RUN** pada sesi ini (larangan testing Sprint 4).

## 13. Browser E2E

- Cakupan: login/sesi, navigasi role, impor CSV/XLSX, validasi, preview, commit,
  pemulihan (unknown/409), riwayat, exception, notifikasi, metrik, evidence,
  rekonsiliasi, audit.
- Butuh backend + PostgreSQL aktif.
- Status: **NOT RUN**.

## 14. Regression

- Fokus: alur stage → validate → preview → commit → audit; idempoten stage dan
  commit; cutoff STOCK/COUNT; navigasi UC-04/05/06/11/13; `AppShell` role/warehouse.
- Status: **NOT RUN**.

## 15. Security

- Verifikasi: otorisasi per role/gudang/objek, CSRF, idempoten, fail-closed,
  tidak ada kebocoran detail server ke UI, audit `DENIED` tanpa referensi batch,
  role runtime non-superuser.
- Status: **NOT RUN**.

## 16. UAT

- Belum ada UAT. Manual (`DOC-18` v0.3.0) belum divalidasi pengguna dan tidak
  memakai mockup sebagai bukti.
- Status: **NOT RUN / belum diterima**.

## 17. Release candidate readiness

- RC: **belum layak**. Blocker: review independen PR #86 belum approve, approval
  schema owner migrasi `017`, QA/UAT belum dijalankan, PR #71/migrasi belum
  direkonsiliasi, staging belum diterima.
- RC baru dapat dipertimbangkan setelah QA Sprint 5 lulus pada versi yang sama.

## 18. Acceptance criteria dan evidence yang dibutuhkan

### SRS-62 (In Progress)
- AC: endpoint nyata; tanpa sukses simulasi; filter/empty/error/loading/offline/
  permission; pemulihan unknown outcome; kontrak API/DB/UI konsisten;
  dokumentasi+traceability; review independen; integrasi terverifikasi.
- Evidence dibutuhkan: PR #86 (setelah M1/M2), hasil unit+integration+E2E
  **NOT RUN→PASS** pada satu SHA, review nonpenulis, approval PM.
- Next: push `da79105` (Sprint 5), minta review ulang Vassel, jalankan QA.

### SRS-67 (In Progress)
- AC: 17 layar memakai kontrak; route/role/field terverifikasi; tanpa data demo
  sebagai ACTUAL.
- Klasifikasi status layar (ringkas): UC-01/02/03/09/10 AVAILABLE (import UJI,
  CSV/XLSX, cutoff); UC-04/07/08/11/12/14/15 AVAILABLE (halaman nyata + endpoint);
  UC-05/06/13 AVAILABLE via `ApiBackedListPage` + endpoint nyata; UC-16 internal
  (bukan route). Semua data UJI/CANDIDATE.
- Evidence dibutuhkan: verifikasi route/role per UC + E2E **NOT RUN**.
- Next: QA Sprint 5 + review.

### SRS-79 (In Progress)
- AC: manual tidak memakai mockup sebagai bukti; versi, known issues, batas
  sistem, keputusan UAT tercatat.
- Aksi sesi ini: `DOC-18` dinaikkan ke v0.3.0, koreksi pernyataan ketersediaan
  aplikasi, riwayat revisi, tetap DRAFT (belum tervalidasi UAT).
- PR #57: **jangan merge apa adanya** (snapshot usang). Kandidat superseded
  hanya setelah konten unik dipertahankan di DOC-18 dan keputusan dicatat.
- Evidence dibutuhkan: review nonpenulis (SRS-106 masih To Do), tangkapan layar
  dari build yang benar dijalankan.

---

## 19. Perubahan pada sesi ini

- `apps/web/src/pages/inbound/UjiInboundImportPage.vue` — M1/L1/L2 + affordance
  commit `selesai (COMMITTED)`.
- `apps/web/src/tests/UjiInboundImportPage.spec.ts` — tes M1/M2 (**NOT RUN**).
- `apps/web/src/pages/HomePage.vue` + `apps/web/src/tests/HomePage.spec.ts` —
  UC-04 (exception inbound) kini ditautkan pada Beranda karena halaman/endpoint
  nyata sudah tersedia; asersi "placeholder" lama diperbarui.
- `apps/web/src/shared/access/access-matrix.ts` — komentar DO-1 diselaraskan
  dengan perilaku (PMD-11/12 dibalik); perilaku akses tidak diubah.
- `apps/web/src/pages/inventory/ReconciliationPreviewPage.vue` — salinan
  diselaraskan: pratinjau + eksekusi tersimpan (UJI), bukan "hanya lihat".
- `apps/web/src/pages/ApiBackedListPage.vue` — daftar UC-05/UC-06/UC-13 diberi
  pencarian, hitungan baris, dan muat ulang; tetap baca dari API.
- `development-docs/18_USER_MANUAL_HANDOVER.md` — v0.3.1 (kelengkapan UI).
- `development-docs/SPRINT5_HANDOFF.md` — dokumen ini.
- Pemeriksaan statis: `eslint` (exit 0), `vue-tsc --noEmit` web (exit 0), dan
  `check:repo` (0 findings) **dijalankan**; ini bukan pengujian perilaku.
- Commit lokal: `da79105`, `a8541b2`, `544efcd`, `54b9de7`, `6530ef6`,
  `6e5e343`. **Belum dipush.**

## 20. Blocker eksternal yang tidak dapat diselesaikan sepihak

1. Approval schema owner (Dwi) untuk migrasi `017` dan keputusan `proposed/018`.
2. Review independen/approval PR #86 (bukan self-approval, tanpa admin bypass).
3. Keputusan PM untuk PR #57 (superseded/tidak) dan PR fixture #59–#67.
4. Otorisasi staging dan data UJI untuk QA/UAT Sprint 5.
5. Rekonsiliasi rantai migrasi #77/#71 dan `reason_code`.

## 21. Perintah/langkah berikutnya (Sprint 5)

1. Push seluruh komit lokal (`da79105` … `6e5e343`) ke
   `feature/adam-sprint4-final-completion`; minta re-review Vassel (M1/M2) dan
   approval schema owner untuk `017`.
2. Jalankan seluruh suite (unit, integration PostgreSQL, E2E, lint, typecheck,
   check:repo) pada SHA final; catat PASS/FAIL/SKIPPED/NOT RUN apa adanya.
3. Verifikasi E2E alur commit + pemulihan unknown/409.
4. Rekonsiliasi PR #57 ke DOC-18 dan tutup hanya bila aman dan tercatat.
5. Perbarui Jira SRS-62/67/79 dengan evidence SHA+hasil QA; Done hanya setelah
   DoD (review, QA, merge) terpenuhi.

## 22. Backlog Sprint 5 (owner, dependensi, AC, evidence, next action)

| No | Backlog | Owner | Dependensi | Acceptance criteria | Evidence | Next action |
| --- | --- | --- | --- | --- | --- | --- |
| B-1 | Push komit lokal + penyempurnaan ke PR #86 | Adam | Sprint 5 mulai | Branch terbarui, CI berjalan | SHA terpublikasi | `git push`, minta re-review |
| B-2 | Re-review dan approval M1/M2 PR #86 | Vassel | B-1 | Reviewer nonpenulis menyetujui | Catatan review | Minta review |
| B-3 | Approval migrasi `017` | Dwi | Audit skema | 017 additive, FK/index sah | Catatan approval | Kirim pertanyaan skema |
| B-4 | Jalankan migrasi 001–017 pada role non-superuser | Dwi/Luthfi | Staging PG | Suite migrasi lulus | Log/CI Sprint 5 | Eksekusi |
| B-5 | QA unit/integration/E2E/regression/security | QA | B-1, staging | Semua PASS pada SHA sama | Log hasil | Eksekusi, catat apa adanya |
| B-6 | Selaraskan nama `proposed/018` (komentar `016`→`018`) | Dwi | B-3 | Komentar internal konsisten | Diff | Sahkan/rename |
| B-7 | Rekonsiliasi rantai migrasi #77/#71 & `reason_code` | Dwi/Luthfi | Keputusan schema | Tidak ada konflik rantai | Catatan review | Putuskan |
| B-8 | Keputusan PR #57; pindahkan matriks role→UC & K-1..K-9 ke DOC-18 | PM (Vassell/Adam) | DOC-18 | Keputusan tercatat | Komentar PR | Putuskan & tutup bila aman |
| B-9 | Konsolidasikan register PMD-11/12 yang bertentangan (DO-1) | PM (Vassell/Adam) | Keputusan PM | Satu register final; komentar & matriks akses konsisten | Catatan keputusan PM | Angkat ke PM |
| B-10 | Triase PR fixture #59–#67 | PM | — | Tiap PR diputuskan/tercatat | Status PR | Triase |
| B-11 | Validasi DOC-18 ke UAT + tangkapan layar build nyata | Vassell | B-5 | Screenshot dari build dijalankan | Lampiran | Eksekusi |
| B-12 | Perbarui Jira SRS-62/67/79 + SRS-106 | Adam | B-2, B-5 | DoD terpenuhi | Evidence Jira | Perbarui |

Catatan: seluruh QA pada tabel ini masih **NOT RUN** sampai Sprint 5 dimulai
pada 14 Desember 2026; jangan menandai Done sebelum evidence pada SHA yang sama
tersedia.
