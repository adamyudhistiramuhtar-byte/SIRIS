# Browser E2E Report — Phase 3

Tanggal: 12 Desember 2026
Tooling commit: `6bffeb4`; baseline kode: `2426da8`

## 1. Ringkasan

Browser E2E nyata dibuat dan dijalankan memakai **Chrome sistem** melalui `playwright-core`,
tanpa mengunduh browser. Hasil: **11 PASS, 0 FAIL** pada server dev lokal. Tidak ada page error,
request gagal, atau respons 5xx selama alur.

## 2. Tooling

| Item | Nilai |
| --- | --- |
| Library | `playwright-core@1.49.1` (devDependency, pinned) |
| Browser | Chrome sistem (`/Applications/Google Chrome.app`) |
| Skrip | `scripts/e2e-smoke.mjs` |
| Perintah | `npm run test:e2e` (`node --env-file-if-exists=.env scripts/e2e-smoke.mjs`) |
| Bukti JSON | `/tmp/siris-e2e-results.json` |

Skrip menyalakan/menggunakan server yang sudah berjalan (`API :3001`, web `:5173`), login per
peran, menavigasi, memeriksa penolakan URL, menjalankan UC-01, lalu menutup browser.

## 3. Skenario dan hasil

| # | Skenario | Hasil |
| --- | --- | --- |
| 1 | Login Purchasing | PASS |
| 2 | Login Warehouse | PASS |
| 3 | Login Production | PASS |
| 4 | Login Management | PASS |
| 5 | Navigasi menu sesuai peran | PASS |
| 6 | Pengguna Purchasing → `/inventory/import-stock` | PASS (diizinkan) |
| 7 | Warehouse → `/inbound/import-reference` | PASS (ditolak) |
| 8 | Production → `/inventory/reconcile` | PASS (ditolak) |
| 9 | Management → `/inbound/import-reference` & `/audit` | PASS (ditolak) |
| 10 | UC-01: staging → validasi → preview → cancel | PASS |
| 11 | Metrik supplier + persediaan + audit | PASS |

## 4. Diagnostik

| Metrik | Nilai | Catatan |
| --- | --- | --- |
| pass | 11 | — |
| fail | 0 | — |
| pageerror | 0 | — |
| failedRequests | 0 | — |
| http5xx | 0 | — |
| console errors | 5 | 401 `/auth/session` pra-login + 404 favicon (expected) |

## 5. Keterbatasan

- Dijalankan pada lingkungan dev lokal, **bukan staging**.
- Browser headless; tidak ada screenshot; bukti berupa assertion dan JSON.
- Data UJI bergantung seed lokal; hasil deterministik untuk alur yang diuji.
- Tidak menguji beban, aksesibilitas penuh, atau browser selain Chrome.

## 6. Cara menjalankan ulang

```bash
# terminal 1: API
npm run dev:api
# terminal 2: web
npm run dev:web
# terminal 3: E2E
npm run test:e2e
```
