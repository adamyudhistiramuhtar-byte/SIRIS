# Paket Review Frontend — vassellenha

Tanggal: 11 Desember 2026
Commit kode: `fe1eee4` (dokumen: `2c10a37`)
Status review: **BELUM ADA REVIEW**

> Catatan Phase 7: review database sudah `CHANGES_REQUESTED`; review frontend
> masih diminta. CI sukses pada `2c10a37`; staging belum dideploy.

## 1. Tujuan

Meminta review independen atas AppShell, navigasi berbasis role, pemilih gudang,
alur impor UJI, penyajian error API, state loading/kosong, aksesibilitas,
responsivitas, dan bukti E2E browser.

## 2. File dan Titik Periksa

| Area | File | Titik periksa |
| --- | --- | --- |
| Shell | `apps/web/src/layouts/AppShell.vue` | Navigasi role (`:21`), gudang (`:24`–`:30`), menu mobile (`:152`–`:160`), `aria-*` (`:188`–`:257`), error alert (`:408`–`:415`) |
| Navigasi | `apps/web/src/shared/access/navigation.ts` | Filter menu (`:81`–`:85`) |
| Matriks akses | `apps/web/src/shared/access/access-matrix.ts` | Halaman per role (`:56`), `canViewPage` (`:96`–`:107`), aksi (`:120`–`:129`) |
| Guard | `apps/web/src/router/access-guard.ts` | Redirect login (`:15`–`:16`), penolakan (`:20`), re-evaluasi role/mode (`:33`) |
| Routing | `apps/web/src/router/index.ts` | Meta role dan use case |
| Klien API | `apps/web/src/shared/api/client.ts` | Credential, abort, error (`:145`–`:197`) |
| Impor UJI | `apps/web/src/pages/inbound/UjiInboundImportPage.vue` | Aksi (`:127`–`:141`), error (`:213`–`:218`), state |
| Audit | `apps/web/src/pages/AuditEventsPage.vue` | Filter, state, akses |
| Riwayat | `apps/web/src/pages/inbound/InboundHistoryPage.vue` | Status `INVALID`, pagination |

## 3. Requirement dan Keputusan

- UC-01/UC-16: alur impor dan validasi UJI.
- SRS-16/SRS-34/SRS-53: layar impor dan alur bersama.
- PMD-01: tampilan histori `INVALID`.
- PMD-05: ACTUAL tidak ditawarkan sebagai jalur aktif.
- PMD-06: tampilan isu terbaru.
- Role: Purchasing, Warehouse, Production, Management.

## 4. Risiko yang Diminta Dinilai

| Risiko | Pertanyaan |
| --- | --- |
| Menu bocor | Apakah menu/route menyembunyikan use case yang tidak diizinkan? |
| Guard | Apakah akses langsung URL ditolak dan diarahkan dengan aman? |
| Gudang | Apakah pergantian gudang me-remount data dan tidak mencampur konteks? |
| Error | Apakah 401/403/404/422/5xx disajikan jelas tanpa membocorkan detail? |
| State | Apakah loading, kosong, sukses, dan gagal konsisten? |
| A11y | Apakah label, fokus, kontras, dan dialog mobile memadai? |
| Responsif | Apakah tabel/aksi tetap dapat dipakai di layar kecil? |
| Replay | Apakah UI tidak mendorong unggah ulang otomatis saat hasil tidak pasti? |

## 5. Bukti

| Bukti | Hasil |
| --- | --- |
| Vitest web | Termasuk dalam 492 lulus |
| Role/akses | `role-access.spec.ts`, `cross-role-warehouse.spec.ts`, `access-guard.spec.ts` |
| Kontras | `a11y-contrast.spec.ts` |
| E2E browser | 11/11 lulus (Chrome sistem, lokal) |
| Build | 3 file web, digest `180e216704117ee6`; JS 215.568 B |

## 6. Kriteria Penerimaan Review

- [ ] Menu dan route sesuai matriks role.
- [ ] Guard menolak akses langsung tanpa membocorkan data.
- [ ] Pergantian gudang tidak mencampur data.
- [ ] Error API dipetakan ke pesan yang aman dan dapat ditindaklanjuti.
- [ ] State loading/kosong/gagal terlihat dan dapat diuji.
- [ ] Tidak ada pelanggaran aksesibilitas kritis.
- [ ] E2E tidak menghasilkan `pageerror`/5xx baru.

## 7. Batasan

E2E dijalankan terhadap localhost dengan data UJI, bukan staging. Review ini
tidak menyatakan staging accepted.
