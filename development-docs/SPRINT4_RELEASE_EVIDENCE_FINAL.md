# Bukti Rilis Final Sprint 4

Tanggal: 11 Desember 2026
Baseline Phase 6: `f761d07`
Kode terverifikasi: `fe1eee4`
Base: `develop` (`cf83dc4`)

> Catatan Phase 7: angka pada dokumen ini adalah bukti Phase 6. Tes terbaru
> menjadi 493 lulus/1 skip dan CI sukses pada `2c10a37`; lihat addendum di
> bawah. Review aktual adalah 1 `CHANGES_REQUESTED`, bukan 0.

## 1. Prinsip

Bukti historis tidak ditimpa. Hasil Phase 6 dijalankan ulang dan dicatat
terpisah. Tidak ada hasil lokal yang disajikan sebagai staging atau production.

## 2. Ringkasan Eksekusi Phase 6

| Pemeriksaan | Hasil | Waktu/Sifat |
| --- | --- | --- |
| `npm run typecheck` | Lulus | Lokal, Phase 6 |
| `npm run lint` | Lulus | Lokal, Phase 6 |
| `npm test` | 492 lulus, 1 skip | Lokal, Phase 6 |
| Suite database | 18/18 | Lokal, Phase 6 |
| `migrations.test.ts` | 13/13 | Lokal, Phase 6 |
| `migration-sequence.test.ts` | 4/4 | Lokal, Phase 6 |
| PG opt-in import route | 1/1 | Lokal, Phase 6 |
| `npm run build` | Lulus | Lokal, Phase 6 |
| E2E browser | 11/11 | Lokal, Phase 6 |
| UJI ledger | 11 baris, 0 drift, 0 hilang | Lokal, Phase 6 |
| Audit UJI | 42 baris, 8 ber-`reason_code`, hanya bertambah | Lokal, Phase 6 |
| Runtime role | `siris_app`, `super=false` | Lokal, Phase 6 |
| Runtime CREATE | Ditolak `42501` | Lokal, Phase 6 |
| CI | Sukses | Remote, `f761d07` |

## 3. Build

| Artifact | File | Ukuran | Gzip | Digest |
| --- | --- | --- | --- | --- |
| Web | 3 file | — | — | `180e216704117ee6` |
| API | 284 file | — | — | `3b02e29ddab80133` |
| JS | `assets/index-CVTxaAFn.js` | 215.568 B | 68.958 B | — |
| CSS | `assets/index-80kQGDJU.css` | 38.894 B | 7.835 B | — |
| HTML | `index.html` | 800 B | 466 B | — |

Digest stabil dibanding Phase 5 (`180e216704117ee6`,
`3b02e29ddab80133`), konsisten dengan tidak adanya perubahan source setelah
`fe1eee4`.

## 4. E2E Browser

- Perintah: `npm run test:e2e`.
- Lingkungan: localhost (`http://localhost:5173`), Chrome sistem, data UJI.
- Hasil: 11 PASS, 0 FAIL.
- Diagnostik: 5 console error (401 sebelum login dan favicon 404), 0 pageerror,
  0 failed request, 0 HTTP 5xx.
- Cakupan: login empat role, menu/penolakan akses, UC-01 staging + validasi +
  preview + cancel, metrik supplier, metrik persediaan, audit.
- Batas: **bukan staging**; tidak membuktikan TLS, domain, database staging,
  atau acceptance.

## 5. Migrasi

- Fresh database **tidak dibuat ulang** pada Phase 6 karena tidak ada perubahan
  migrasi setelah Phase 5; hasil Phase 5 tetap berlaku.
- UJI: ledger 11 baris, checksum drift 0, file hilang 0.
- `011` tetap aditif; baris audit historis tidak berubah.
- `proposed/013` tidak diterapkan; PR #71 `proposed/012` dilarang diterapkan.
- Audit bertambah dari 24 (Phase 3) menjadi 42 (Phase 6) karena pengujian UJI;
  tidak ada penghapusan baris.

## 6. CI Remote

| Check | SHA | Hasil |
| --- | --- | --- |
| `application-ci` | `f761d07` | Sukses |
| `repository-checks` | `f761d07` | Sukses |

CI tidak menjalankan staging, tidak memakai kredensial production, dan tidak
menggantikan review manusia.

## 7. Perbedaan Bukti Historis dan Terbaru

| Kategori | Historis | Phase 6 |
| --- | --- | --- |
| Tes | 490 (Phase 4), 492 (Phase 5) | 492 lulus, 1 skip |
| E2E | 11/11 (Phase 3, 04.29) | 11/11 (Phase 6, dijalankan ulang) |
| Fresh DB | Phase 5 | Tidak diulang (tidak ada perubahan) |
| Checksum | Phase 5 | Diverifikasi ulang, 0 drift |
| CI | `fe1eee4` | `f761d07` |
| Review | 0 | 0 |
| Staging | Belum | Belum |

## 8. Addendum Phase 7

| Pemeriksaan | Hasil | Sifat |
| --- | --- | --- |
| `npm test` | 493 lulus, 1 skip | Lokal, Phase 7 |
| Suite database | 18/18 | Lokal, Phase 7 |
| `migration-sequence.test.ts` | 5/5 | Lokal, Phase 7 |
| CI migrasi | Berjalan, tidak skip | Remote, `2c10a37` |
| CI lengkap | `application-ci` + `repository-checks` sukses | Remote, `2c10a37` |
| Line ending | LF + tes | Lokal/CI |
| Review | 1 `CHANGES_REQUESTED`, 0 approval | GitHub |

Koreksi CI/line ending tidak menutup blocker migrasi #77/#71 atau temuan
`reason_code`/fingerprint. Staging tetap tidak dijalankan.

## 9. Kesimpulan

Bukti teknis konsisten dan dapat direproduksi secara lokal serta di CI. Namun
bukti ini belum memenuhi gate review independen, rekonsiliasi skema PR #71, dan
staging acceptance. Status tetap **`SPRINT4_PARTIAL_BLOCKED`**.
