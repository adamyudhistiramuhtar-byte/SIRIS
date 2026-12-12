# Paket Review Backend/API — Yunaaaaa13

Tanggal: 11 Desember 2026
Commit kode: `fe1eee4` (dokumen: `2c10a37`)
Status review: **BELUM ADA REVIEW** (paket ini tidak menggantikan review GitHub)

> Catatan Phase 7: review database sudah `CHANGES_REQUESTED`; review backend
> masih diminta. CI sukses pada `2c10a37` dengan tes migrasi berjalan.
Base: `develop` (`cf83dc4`)

## 1. Tujuan

Meminta review independen atas autentikasi, otorisasi, isolasi gudang,
idempotency, pembatalan, audit, cutoff, dan pembatasan domain writer. Reviewer
tidak diminta menyetujui staging atau production.

## 2. File dan Titik Periksa

| Area | File | Titik periksa |
| --- | --- | --- |
| Sesi | `apps/api/src/auth/auth.service.ts` | Pembuatan/verifikasi token, hash CSRF, masa berlaku (`:19`–`:61`) |
| Middleware | `apps/api/src/auth/auth.middleware.ts` | Origin (`:39`–`:45`), role (`:70`–`:73`), use case (`:96`–`:103`), gudang (`:114`–`:118`), CSRF (`:130`–`:136`) |
| Route auth | `apps/api/src/auth/auth.routes.ts` | Login/logout, cookie, CSRF (`:39`, `:73`, `:125`–`:127`) |
| Isolasi gudang | `apps/api/src/modules/imports/imports.routes.ts` | Aktor dan assignment (`:95`–`:102`), metadata (`:77`–`:83`) |
| Idempotency | `apps/api/src/modules/imports/imports.routes.ts` | Header/validasi (`:205`–`:228`), replay |
| Commit domain | `apps/api/src/modules/imports/domain-commit.ts` | Mode (`:71`), writer (`:91`), audit, idempotency (`:96`–`:113`) |
| Cutoff | `apps/api/src/modules/imports/cutoff-lock.ts` | Lock, status, kecocokan gudang (`:20`–`:29`) |
| Pembatalan | `apps/api/src/modules/imports/imports.routes.ts` | Guard mode (`:311`), audit sukses/gagal (`:343`, `:367`) |
| Audit | `apps/api/src/audit/audit.repository.ts`, `apps/api/src/modules/audit/audit.routes.ts` | Allowlist, insert, filter |
| Migrasi | `database/migrations/010_uji_idempotency_stage.sql`, `011_audit_reason_codes.sql` | Scope idempotency, reason code |

## 3. Requirement dan Keputusan

- SRS-43: keamanan sesi, origin, CSRF, redaksi log.
- SRS-47/SRS-48: siklus sesi dan otorisasi transaksional.
- SRS-49: audit lineage.
- SRS-50/SRS-53: staging dan alur impor bersama.
- SRS-52: idempotency dan replay.
- PMD-01: histori `INVALID`.
- PMD-03/PMD-04: reason code dan audit pembatalan.
- PMD-05: ACTUAL ditolak `MODE_NOT_ENABLED`.
- PMD-06: retensi isu terbaru.
- PMD-11/PMD-12: domain writer dan ACTUAL tetap ditunda.

## 4. Risiko yang Diminta Dinilai

| Risiko | Pertanyaan review |
| --- | --- |
| Bypass otorisasi | Apakah semua mutasi memeriksa sesi, role, gudang, dan CSRF? |
| TOCTOU | Apakah otorisasi diulang di transaksi yang sama dengan penulisan? |
| Replay | Apakah replay idempotency hanya mengembalikan hasil sukses dan tidak menulis ulang domain? |
| Kebocoran audit | Apakah `context_safe` tidak memuat data sensitif? |
| Cutoff | Apakah cutoff ACTUAL dapat lolos sebagai UJI? |
| Domain writer | Apakah kind tanpa writer selalu gagal `SOURCE_REQUIRED`? |
| Error | Apakah error tidak membocorkan SQL/rahasia? |

## 5. Bukti Tes

| Bukti | Hasil |
| --- | --- |
| `npm test` | 492 lulus, 1 skip |
| Auth/CSRF/role tests | Termasuk dalam suite API |
| PG opt-in import route | 1/1 lulus |
| E2E browser | 11/11 lulus (lokal, bukan staging) |
| CI `application-ci` | Sukses pada `fe1eee4` |

## 6. Kriteria Penerimaan Review

- [ ] Tidak ada jalur mutasi tanpa sesi/CSRF/origin yang sah.
- [ ] Role dan gudang diperiksa di route dan transaksi.
- [ ] Idempotency tidak menghasilkan penulisan ganda.
- [ ] Pembatalan dan kegagalan tercatat dengan reason code yang tepat.
- [ ] ACTUAL tidak dapat diaktifkan lewat input biasa.
- [ ] Domain writer yang tidak tersedia gagal tertutup.
- [ ] Temuan `Request changes` memiliki tes regresi.

## 7. Cara Menilai

Gunakan GitHub PR #77, `Files changed`, lalu review pada SHA `fe1eee4` atau SHA
kode terbaru. Cantumkan file/baris dan severity. Jangan menyetujui staging atau
production melalui review ini.
