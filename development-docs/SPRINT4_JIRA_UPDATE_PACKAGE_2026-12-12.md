# Paket Update Jira — PR #77 per 12 Desember 2026

Dokumen ini disiapkan untuk diterapkan oleh PM melalui koneksi Jira yang sudah
terautentikasi. Agen lokal **tidak memiliki** CLI Jira, environment
`ATLASSIAN_*`/`JIRA_*`, item keychain, atau MCP Atlassian yang dapat dipakai;
karena itu tidak ada perubahan Jira yang dilakukan dari sesi ini. Ini bukan
klaim bahwa Jira tidak tersedia bagi PM.

## 1. Bukti acuan

| Item | Nilai |
|---|---|
| Code HEAD | `49673abc30a81d73794bf93adb6bde0333c875b0` |
| PR | #77, open, mergeable=true, `mergeable_state=clean`; tiga review `CHANGES_REQUESTED`, bukan izin merge |
| CI | Run `48986843902`, SUCCESS |
| Test | 63 file / 660 test, 0 skipped; PostgreSQL dieksekusi |
| Review | Dwi, Luthfi, Vassell masih `CHANGES_REQUESTED` pada SHA lama |
| DB lineage | Guard 014/015 aktif; keputusan schema owner **OPEN** |
| Jira access | Tidak ada koneksi terautentikasi di environment lokal |

## 2. Aturan penerapan

- Baca komentar existing sebelum menambah; jangan duplikasi komentar.
- Jangan mengubah assignee, parent, sprint, atau acceptance criteria.
- Jangan memindahkan issue ke Done hanya karena CI hijau.
- Jangan menutup SRS-52 sebelum schema owner menyetujui lineage migrasi.
- Jika komentar existing sudah memuat sebagian bukti, tambahkan **hanya**
  perubahan terbaru (HEAD, run CI, status review, blocker).

## 3. Komentar yang disarankan

### SRS-19 — Receiving parsial/penutup

Status yang disarankan: tetap **In Progress/In Review** sesuai Jira saat ini.
Komentar:

> Pembaruan PR #77 pada code HEAD `49673ab`: implementasi receiving parsial dan
> penutup tetap tersedia (`apps/api/src/modules/receiving/receiving-events.ts`;
> commit `2a56b67`). Tes `receiving-import.test.ts` 11/11 lulus; alur commit
> domain PostgreSQL mencakup RECEIVING dan lulus pada CI run `48986843902`
> (63 file/660 tes, PostgreSQL dieksekusi). Review independen PR #77 belum
> selesai, sehingga status belum diubah ke Done. Aturan closing OD-06 dan data
> mitra final tetap menjadi batas acceptance.

### SRS-20 — Evaluasi exception inbound

Status yang disarankan: tetap **In Progress**.
Komentar:

> Pembaruan PR #77 pada code HEAD `49673ab`: endpoint
> `GET /api/v1/inbound/exceptions` dan halaman `/inbound/exceptions` tersedia
> (commit `f0a5918`, UI `3282b1e`). Tes `inbound-exception.test.ts` dan
> `InboundExceptionsPage.spec.ts` lulus; CI `48986843902` sukses dengan 660 tes
> dan PostgreSQL dieksekusi. Review independen PR #77 belum selesai. Aturan
> delay/mismatch yang bergantung pada sumber operasional tetap `SOURCE_BLOCKED`;
> tidak ada klaim Done.

### SRS-23 — Riwayat inbound

Status yang disarankan: tetap **In Review/In Progress** sesuai Jira saat ini.
Komentar:

> Pembaruan PR #77 pada code HEAD `49673ab`: timeline riwayat inbound
> (`modules/history/inbound-history.ts`, commit `dda0738`) dan API-09 terhubung
> ke halaman; 17 tes riwayat lulus. CI `48986843902` sukses (63 file/660 tes)
> dan alur PostgreSQL membaca riwayat dari tabel domain. Review independen
> PR #77 belum selesai; status tidak dinaikkan ke Done.

### SRS-29 — Rekonsiliasi

Status yang disarankan: tetap **In Progress**.
Komentar:

> Pembaruan PR #77 pada code HEAD `49673ab`: `POST/GET /inventory/reconciliations`
> dan halaman rekonsiliasi tersedia (commit `621df74`; migrasi `013`). Tes UI
> rekonsiliasi lulus dan PostgreSQL E2E membaca run/line tersimpan; CI
> `48986843902` sukses (63 file/660 tes). Review independen PR #77 belum selesai.
> Keputusan D-05/D-06 dan data sumber final tetap tercatat sebagai batas.

### SRS-32 — Metrik persediaan/supplier

Status yang disarankan: tetap **In Progress**.
Komentar:

> Pembaruan PR #77 pada code HEAD `49673ab`: metrik supplier dan inventory
> dihitung dari tabel domain (`41d17af`), dengan `source_status=DB_DOMAIN`.
> Tes metrik 25+6+4 lulus dan PostgreSQL E2E membaca data domain; CI
> `48986843902` sukses (63 file/660 tes). Review independen PR #77 belum selesai;
> metrik belum boleh dinyatakan Done tanpa acceptance review.

### SRS-52 — Idempotency/commit dan lineage migrasi

Status yang disarankan: tetap **In Progress**; **jangan Done**.
Komentar:

> Pembaruan PR #77 pada code HEAD `49673ab`: remediasi idempotency staging,
> expiry reservation commit, audit `IDEMPOTENCY_CONFLICT`/`PREVIEW_EXPIRED`,
> dan guard migrasi `014`/`015` sudah masuk. CI `48986843902` sukses: 63 file,
> 660 tes, 0 skipped, PostgreSQL dieksekusi (import-preview 2, domain-commit 4).
> Destructive DB suite 37/37 dan PG import/domain 6/6 lulus lokal.
>
> Blocker belum ditutup: PR #71 memakai prefiks `004`–`008` yang sama dan bentuk
> `audit_events`/`cutoff`/`staging`/idempotency berbeda. Skenario S3 sekarang
> gagal tegas di guard `014` (bukan silent winner), tetapi combined lineage
> belum lolos. Schema owner diminta memilih Opsi A/B/C dan menetapkan nomor
> final pada `DB-001_SCHEMA_OWNER_APPROVAL_PACKAGE.md` §7. PR #77 belum boleh
> di-merge; tiga review masih `CHANGES_REQUESTED`.

### SRS-53 — Komponen/alur impor bersama

Status yang disarankan: tetap **In Review**.
Komentar:

> Pembaruan PR #77 pada code HEAD `49673ab`: halaman staging/validasi UJI
> terhubung ke API dan memakai pola alur impor. Perbaikan frontend logout-401
> dan fallback Idempotency-Key UUID v4 berasal dari commit `b4f0798`/`83d4590`
> (PR #80, merge `e54b0b4`), dengan tes regresi fokus lulus. CI `48986843902`
> sukses (63 file/660 tes). Komponen bersama penuh dari PR #17 belum masuk
> `develop`; review frontend PR #77 juga belum selesai, jadi tidak ada klaim
> Done.

## 4. Isu non-Done dan hubungan yang harus dijaga

Snapshot Jira terakhir yang tercatat (10 Desember 2026): 12 Epic, 19 Story,
47 Task, 30 Subtask. Jangan mengubah hierarki tanpa membaca Jira live.
Hubungan yang sudah tercatat di dokumen:

- SRS-19 → Epic SRS-7.
- SRS-20 → Epic SRS-8.
- SRS-23 → Epic SRS-8.
- SRS-52 → Epic SRS-6.
- SRS-29 → Epic SRS-11.
- SRS-32 → Epic SRS-11.
- SRS-53 → Epic SRS-13.
- SRS-16 → Epic SRS-7.
- SRS-24 → Epic SRS-9.
- SRS-25 → Epic SRS-10.

Matriks lengkap 108 issue ada di `FULL_VERTICAL_DEVELOPMENT_BACKLOG.md`
(snapshot 10 Desember 2026). Jangan memindahkan parent, assignee, atau status
tanpa membaca Jira live. SRS-34 masih To Do pada snapshot meskipun kode validasi
ada; jangan ubah tanpa review dan verifikasi Sprint 5.

## 5. Remaining blockers yang harus dicantumkan

- Tiga review GitHub PR #77 masih `CHANGES_REQUESTED` pada SHA lama; re-review
  sudah diminta pada HEAD terbaru.
- Schema owner belum memilih jalur lineage PR #71; execution SQL BLOCKED.
- SRS-21 `SOURCE_BLOCKED`, SRS-22 `SOURCE REQUIRED`.
- UAT/staging/feedback stakeholder belum ada; jangan klaim.
- Jira lokal tidak dapat diperbarui dari sesi ini.
