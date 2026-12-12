# Traceability Final Keputusan PM Sprint 4

Tanggal: 11 Desember 2026
Commit kode: `fe1eee4`

Dokumen ini menggantikan status pada `SPRINT4_PM_DECISION_TRACEABILITY.md`
untuk akhir Sprint 4. Phase 5 tidak mengubah perilaku fitur; satu-satunya
perubahan implementasi adalah renumbering usulan migrasi yang belum diterapkan.

## 1. Ringkasan Status

| PMD | Ringkasan | Status Final | Bukti Utama |
| --- | --- | --- | --- |
| PMD-01 | Histori batch `INVALID` | `IMPLEMENTED_VERIFIED` | `batch-status.ts:13`, `imports.routes.ts:176`, tes batch-status |
| PMD-02 | Tata kelola migrasi/rekonsiliasi | `IMPLEMENTATION_IN_PROGRESS` | Governance final; PR #71 belum diputuskan |
| PMD-03 | Enam kode alasan SRS-52 | `IMPLEMENTED_VERIFIED` | Migrasi `011`, `audit.repository.ts`, tes audit |
| PMD-04 | Audit pembatalan/redaksi | `IMPLEMENTED_VERIFIED` | `imports.routes.ts:343/367`, tes PG |
| PMD-05 | Guard mode ACTUAL | `IMPLEMENTED_VERIFIED` | `imports.routes.ts:311`, `import-preview.service.ts:122/236` |
| PMD-06 | Retensi isu terbaru | `IMPLEMENTED_VERIFIED` | Service preview, tes regresi |
| PMD-07 | Backlog Sprint 5 | `PM_DECIDED` | Dijadwalkan, belum diimplementasikan |
| PMD-08 | Sebelum COUNT | `PM_DECIDED` | Dijadwalkan, belum diimplementasikan |
| PMD-09 | Rilis berikutnya | `PM_DECIDED` | Dijadwalkan, belum diimplementasikan |
| PMD-10 | Terjadwal | `PM_DECIDED` | Dijadwalkan, belum diimplementasikan |
| PMD-11 | Domain writer ACTUAL | `DEFERRED` | Tetap `SOURCE_REQUIRED`; UC-11/13 `SOURCE_BLOCKED` |
| PMD-12 | Aktivasi ACTUAL | `DEFERRED` | ACTUAL tidak diaktifkan |

## 2. Detail yang Bertujuan Audit

### PMD-01

- `toApiHistoryState` memetakan status internal ke `INVALID` sesuai keputusan.
- Route histori memakai pemetaan tersebut; tidak ada status liar.
- Tes unit dan PG opt-in mencakup histori `INVALID`.

### PMD-02

- Branch ini: `MIGRATION_GOVERNANCE_VERIFIED`.
- Koreksi `proposed/011` → `proposed/013` (commit `921624e`).
- PR #71 masih memerlukan keputusan schema owner; `proposed/012` tidak
  kompatibel dengan kanonik `010`.
- Karena itu PMD-02 belum dapat dinyatakan selesai penuh.

### PMD-03

- Migrasi `011_audit_reason_codes.sql` menambah kolom nullable, CHECK 15 kode
  (9 legacy + 6 SRS-52) yang divalidasi, dan index komposit.
- `audit.repository.ts` memvalidasi kode saat runtime.
- Filter `reason_code` tersedia pada route audit.

### PMD-04

- Pembatalan dan kegagalan menulis audit dengan kode yang disetujui.
- Konteks audit dibatasi agar tidak membocorkan data sensitif.
- Tes PG mencakup pembatalan dan retensi.

### PMD-05

- Validate, preview, dan cancel menolak ACTUAL dengan `422 MODE_NOT_ENABLED`.
- Guard berada di route dan service (defense-in-depth).
- ACTUAL tidak diaktifkan pada environment mana pun.

### PMD-06

- Retensi mempertahankan isu terbaru sesuai keputusan.
- Tes regresi memastikan preview tidak kehilangan isu yang seharusnya tampil.

## 3. Perubahan Phase 5

| Perubahan | Dampak |
| --- | --- |
| Renumber `proposed/011` → `proposed/013` | Tidak ada perilaku runtime; hanya tata kelola |
| Penjaga nomor migrasi | Mencegah tabrakan di masa depan |
| Template staging | Artefak operasional; belum dideploy |
| Dokumen bukti/review/RC | Status dan risiko menjadi eksplisit |

Tidak ada perubahan pada PMD-07 sampai PMD-12.

## 4. Ruang Lingkup yang Tetap Dibatasi

- ACTUAL tetap tidak aktif.
- Domain writer tetap `SOURCE_REQUIRED`.
- UC-11/UC-13 tetap `SOURCE_BLOCKED`.
- Jira tetap read-only; tidak ada transisi status.
- Tidak ada fitur baru di luar 16 use case, 29 FR, dan 14 NFR.

## 5. Kesimpulan

PMD-01, PMD-03, PMD-04, PMD-05, dan PMD-06 terimplementasi dan terverifikasi.
PMD-02 masih dalam proses karena ketergantungan lintas branch. PMD-07–10 tetap
keputusan PM yang terjadwal, dan PMD-11/12 tetap ditunda. Status keseluruhan
Sprint 4 adalah `SPRINT4_PARTIAL_BLOCKED` sampai review dan rekonsiliasi migrasi
selesai.
