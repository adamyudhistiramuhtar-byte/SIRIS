# SPRINT4_FRONTEND_REMEDIATION_REPORT

SHA final untuk re-review: `83d4590523e1c02a9531f27a3de3b519a7a10344` pada cabang `fix/phase9-frontend-remediation-v2`, yaitu cherry-pick dari commit asli `b4f07989a53d1d5f6b23735e0e2f246e611b4ad8` ke atas HEAD PR #77 `a5b8b9e…`. Isi perubahan identik; cabang baru dipakai agar diff PR tidak menampilkan reversible perubahan backend. Tidak ada force-push dan tidak ada cabang Amel yang ditimpa.

## FE-01 — Logout dengan sesi kedaluwarsa

Berkas: `apps/web/src/layouts/AppShell.vue:8,15,120-148`.

Perubahan:
- 401 dari `POST /auth/logout` diperlakukan sebagai terminal logout lokal; session context dihapus melalui `sessionStore.clearAccount()` dan pengguna dialihkan ke `/login`.
- `clearAccount()` menghapus akun, role, daftar gudang, gudang aktif, dan mengembalikan mode ke UJI melalui handler reset yang sudah ada (`session-context.ts:150-154`).
- Kegagalan selain 401 tetap menampilkan pesan dan mempertahankan sesi; 401 unrelated tidak diubah menjadi sukses karena penanganan hanya terjadi di jalur logout tersebut.
- `isLoggingOut` mencegah dua permintaan logout secara bersamaan dari klik ganda, sehingga tidak ada loop pengulangan.
- Perilaku server-side logout dengan sesi aktif tidak diubah: request tetap dikirim lebih dulu.

Bukti tes (`apps/web/src/tests/AppShell.spec.ts`, 5 tes baru):
1. Sesi aktif: `post('/auth/logout')` dipanggil, `router.replace('/login')`, state lokal kosong.
2. Sesi kedaluwarsa 401: logout tetap selesai, tidak ada pesan kegagalan.
3. Endpoint `/auth/session` mengembalikan 401: `restoreAuthenticatedSession()` mengembalikan false dan tidak menyisakan state; logout berikutnya tetap berhasil.
4. Klik ganda bersamaan: `post` hanya dipanggil sekali.
5. Kegagalan 500: sesi dipertahankan, tidak redirect, pesan kegagalan ditampilkan.

Hasil: 13 tes AppShell PASS.

## FE-02 — Idempotency-Key UUID v4

Berkas: `apps/web/src/pages/inbound/UjiInboundImportPage.vue:71-86`. Jalur sumber dikonfirmasi sebelum edit; tidak ada halaman duplikat.

Perubahan:
- `crypto.randomUUID()` tetap diprioritaskan.
- Fallback `getRandomValues` kini membentuk delapan empat empat empat dua belas heksadesimal dengan versi 4 (`bytes[6]`) dan variant RFC 4122 (`bytes[8]`).
- Tanpa secure random, fungsi mengembalikan string kosong dan unggahan dibatalkan; tidak ada timestamp/random concatenation.
- `idempotencyKey` ref tetap dipertahankan selama retry logis sama dan hanya direset oleh `selectFile`/`resetImport` untuk operasi baru.

Bukti tes (`apps/web/src/tests/UjiInboundImportPage.spec.ts`, 4 tes baru):
1. `randomUUID` dipanggil dan kunci cocok dengan UUID v4.
2. Fallback `getRandomValues` menghasilkan `00000000-0000-4000-8000-000000000000` dan lolos regex UUID v4.
3. Retry setelah kegagalan memakai kunci yang sama; `getRandomValues` hanya dipanggil sekali.
4. Reset/submission baru menghasilkan kunci berbeda dan keduanya berformat UUID v4.

Hasil: 13 tes halaman PASS.

## Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npx vitest run` dua file terfokus | 26 PASS |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm test` | 502 PASS, 1 skipped |
| Push ke `origin/fix/phase9-frontend-remediation-v2` | berhasil; SHA remote `83d4590…` terverifikasi |

Temuan Low FE-03 sampai FE-09 tidak diubah karena reviewer menyatakan non-blocking dan perubahan perlu persetujuan ruang lingkup tambahan.
