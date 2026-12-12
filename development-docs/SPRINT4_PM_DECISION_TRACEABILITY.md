# Sprint 4 — PM Decision Traceability

Tanggal: 12 Desember 2026
Baseline kode: `ae7dadd`

## Matriks keterlacakan

| PMD | Requirement / UC | API | Code | Migration | Test | Status |
| --- | --- | --- | --- | --- | --- | --- |
| PMD-01 | API-04, UC-01 | `GET /imports` | `batch-status.ts:13`; `imports.routes.ts:176`; `UjiInboundImportPage.vue` | — | `batch-status.test.ts:18`; PG `:201` | `IMPLEMENTED_VERIFIED` |
| PMD-02 | SRS-44 | — | `scripts/migrate.mjs`; migrasi | `001`–`011` | `migrations.test.ts` 13/13 | `IMPLEMENTATION_IN_PROGRESS` |
| PMD-03 | SRS-52, #22, UC-15 | `GET /audit/events` | `audit.repository.ts:26`; `audit.routes.ts:14` | `011_audit_reason_codes.sql` | `audit-repository.test.ts`; probe DB | `IMPLEMENTED_VERIFIED` |
| PMD-04 | API-05, SRS-52 | `POST .../cancellation` | `imports.routes.ts:343,367` | via `011` | PG `:279` | `IMPLEMENTED_VERIFIED` |
| PMD-05 | PM-006, UC-01/02/03 | validate/preview/cancel | `import-preview.service.ts:122,236`; `imports.routes.ts:311` | — | PG `:211` | `IMPLEMENTED_VERIFIED` |
| PMD-06 | SRS-52 butir 1 | validate/preview | `import-preview.service.ts:172` | — | PG `:191` | `IMPLEMENTED_VERIFIED` |
| PMD-07 | DOC-08, SRS-27 | validasi cutoff | — | — | — | `PM_DECIDED` (Sprint 5) |
| PMD-08 | SRS-27 | validasi COUNT | — | — | — | `PM_DECIDED` (pra-aktivasi) |
| PMD-09 | SRS-52/OD-08 | kontrak idempotency | — | — | — | `PM_DECIDED` (rilis berikut) |
| PMD-10 | API-04 | riwayat/preview | — | — | — | `PM_DECIDED` (dijadwalkan) |
| PMD-11 | DOMAIN-COMMIT | — | `domain-commit.ts` (fail-closed) | — | `domain-commit.test.ts` | `DEFERRED` |
| PMD-12 | UC-11/UC-13 | — | — | — | — | `DEFERRED` |

## Backlog PMD-07 (Sprint 5)

1. Verifikasi rujukan otoritatif `INVALID_METADATA` untuk cutoff STOCK/COUNT.
2. Ubah validator: cutoff hilang → `INVALID_METADATA`; bukan `INVALID_FILE`.
3. Perbarui kontrak API + pemetaan UI + pesan.
4. Tes: cutoff hilang STOCK, cutoff hilang COUNT, cutoff valid, regresi INVALID_FILE.
5. Acceptance: missing cutoff tidak diklasifikasikan INVALID_FILE.

## Backlog PMD-08 (sebelum aktivasi COUNT)

1. Kunci bisnis COUNT: material + UOM dalam batch.
2. Deteksi duplikat → validation error blocking.
3. Pastikan duplikat tidak dapat mencapai domain commit.
4. Tes: duplikat, non-duplikat, duplikat lintas komponen.
5. COUNT writer tetap `SOURCE_REQUIRED` sampai keputusan domain.

## Backlog PMD-09 (rilis berikutnya)

1. Wajibkan `Idempotency-Key` pada versi kontrak API berikutnya.
2. Periksa expiry sebelum replay; tolak key kedaluwarsa.
3. Tetapkan retensi sesuai OD-08.
4. Pertahankan validasi fingerprint replay.
5. Tes: key hilang, expired, replay cocok, payload konflik, konkurensi.
6. Jangan memutus kontrak Sprint 4 tanpa rencana kompatibilitas.

## Backlog PMD-10 (dijadwalkan)

1. Turunkan `EXPIRED` dari `preview_expires_at` + TTL (tanpa state DB/CHECK).
2. Selaraskan `GET /imports` dan `GET .../preview`.
3. Kembalikan `PREVIEW_EXPIRED` yang disetujui untuk preview kedaluwarsa.
4. Perluas tipe API (mis. `ApiBatchState` + `EXPIRED`).
5. Tes: aktif, kedaluwarsa, INVALID, cancelled, preview hilang.
6. Jangan mengubah skema.

## Catatan

- PMD-01 dan PMD-10 berbagi area riwayat; PMD-01 hanya menangani INVALID. Status EXPIRED pada
  riwayat **belum** diimplementasikan dan tetap tugas PMD-10.
- Tidak ada requirement yang diubah untuk menyesuaikan implementasi.
