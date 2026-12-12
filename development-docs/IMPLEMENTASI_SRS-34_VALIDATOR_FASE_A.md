# Implementasi SRS-34 — Validator Bisnis UC-16 Fase A

## Lingkup

Dokumen ini mencatat validator bisnis/reference internal untuk normalized rows UJI pada lima kind: EXPECTED, COMMITMENT, RECEIVING, STOCK, dan COUNT. Implementasi menerima data yang sudah melewati structural adapter, memakai reference snapshot berversi, dan tidak memiliki persistence database, migration, atau adapter PostgreSQL. Selain itu, integrasi UJI workbench menyediakan endpoint internal `/api/v1/uji/*` (model use case dan validasi business pada lima kind) yang hanya dipasang bila `SIRIS_UJI_WORKBENCH_ENABLED=true` dan `NODE_ENV !== 'production'`; UI halaman UJI menggunakan komponen `UjiUseCaseWorkspace` pada route dengan `meta.ucId`. Hasil berstatus kandidat; SRS-34 keseluruhan belum selesai.

## Sumber yang diperiksa

| Sumber | Ref/SHA yang diperiksa | Batas penggunaan |
|---|---|---|
| `08_DATA_CONTRACT_IMPORT_SPECIFICATION.md` | `develop` `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47`; blob `53dd1e4077ad75cbd96b7568235d1cbc416cb8fc` | DOC-08 v0.2.0 PROPOSED; katalog error dan kontrak lima kind |
| `09_API_SPECIFICATION.md` | `develop` `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47`; blob `9f649728572aa8aeeb4714d02149fb9c48a91156` | API-02 mengusulkan `PREVIEW_READY`; belum kontrak runtime final |
| `KONTRAK_SUMBER_SRS-37.md` | `develop` `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47`; blob `acab5282c69d8308d78bbe17207a2ed10f233759` | Kontrak dan fixture `proposed-0.1`; grain/header/source gap dipertahankan |
| `KONTRAK_LINTAS_MODUL_SRS-58.md` | PR #20 HEAD `2a7621357724d8ff86691e152a90ffaadecfda43`; blob `f8bde63d00fea5c89fdc4be0404644ab29dc0067` | Draft; C58-03/04/08 dan source reference tetap OPEN/SOURCE REQUIRED |
| `staging-contract.ts` | PR #27 HEAD `0c3a7f09874245fe32fa9796bf4029ef8ac2007a`; blob `f923f9e28b455536ad0f612a29af629ab308a456` | `mode: UJI`, metadata strict; bukan bagian `develop` saat branch dibuat |
| `fixture-source-adapter.ts` | PR #27 HEAD `0c3a7f09874245fe32fa9796bf4029ef8ac2007a`; blob `c29bc558be3c67cb6c663f3908000e79b0b7c8a5` | Parser fixture UJI dan Zod schema struktural; tidak disalin |
| `preview-service.ts` | PR #54 HEAD `6205dae10d454c755bd489ec0397557689c7d62f`; blob `40aa3a05036a2942c4a12b426a05ca02db83ae3b` | Kandidat preview; expiry/status/fingerprint masih perlu penyelarasan |
| `preview-types.ts` | PR #54 HEAD `6205dae10d454c755bd489ec0397557689c7d62f`; blob `27c4059d4b3cd4b8db79657f48e93440c1c05f4c` | `ValidationIssue` inti: id, severity, code, message, rowNumber, field |
| Lima fixture UJI SRS-37 | `develop` `cf83dc46647dbc6baef2f679bd1a1cc1e84ece47` | Blob EXPECTED `b98c8ed007d7836e557191ee95a585959ab557ed`; COMMITMENT `c23e0ca582ac04d9f4cb534d9ad49fe578aa8256`; RECEIVING `964e6534613985f92a6030a305c9ccd2958cfbc8`; STOCK `13addda2f4a1fdb5915109f16ac5b65c65cc9568`; COUNT `ace891a8f0751d0872fc963a7718beceed906924` |
| Jira SRS-34 | Live issue dan comment 10341 (7 Desember) | Acceptance criteria, dependency dan blocker terbaru |
| Jira SRS-37/38/52/58 | Live issue/comment history | D-02/D-04 serta C58-03/04/08 dan dependency |

PR #27 berbasis branch `integration/adam-20261121`, bukan `develop`; PR #54 berbasis `develop` lama `0ff9e4a`. Keduanya tidak digabungkan. SRS-34 branch dibuat dari `develop` `cf83dc4`.

## Batas structural dan business

`FixtureSourceAdapter` PR #27 tetap pemilik parser fixture, required/type/date/decimal/enum, dan bentuk COUNT dasar. Modul SRS-34 tidak mengurai CSV/XLSX atau menormalisasi decimal/date. Field allowlist di service hanya menolak field normalized yang belum dikenal agar kontrak baru tidak lolos diam-diam. Pemeriksaan closing dan COUNT diulang sebagai guard batas untuk pemanggil internal; implementasi tidak menggantikan structural adapter.

## Aturan dan status keputusan

| Aturan | Implementasi Fase A | Status |
|---|---|---|
| Semua referensi dicari pada snapshot warehouse/mode yang sama | Resolver mengembalikan MISSING_REFERENCE, WAREHOUSE_MISMATCH, MODE_MISMATCH atau AMBIGUOUS_PAIR; tidak membuat master | PROPOSED dalam DOC-08/SRS-37 |
| EXPECTED source_ref berulang | Diagnostic WARNING nonblocking dengan candidate key `source_ref`; tidak menambah `errorCount` dan tidak mengubah batch menjadi INVALID | SOURCE REQUIRED; grain EXPECTED belum disahkan |
| EXPECTED quantity nol | Tidak diberi aturan bisnis; keputusan CF-06 tetap terbuka | OPEN DECISION |
| COMMITMENT CHANGE tanpa INITIAL | INVALID_FILE pada UJI bila tidak ada INITIAL pada batch atau riwayat committed; tidak menyintesis INITIAL | Aturan perilaku tercatat, error khusus belum tersedia; PROPOSED |
| Urutan COMMITMENT | Membandingkan event_at ber-offset dalam urutan row sumber; tidak menyimpulkan timestamp yang hilang | PROPOSED |
| Duplicate key dalam batch pada COMMITMENT, RECEIVING, STOCK, dan COUNT | Diagnostic WARNING nonblocking membawa candidate key, scope, baris, alasan, dan status keputusan. Tidak menambah `errorCount` atau membuat batch INVALID. | PROPOSED atau SOURCE REQUIRED; tidak menjadi klaim data mitra invalid |
| Duplicate `event_ref` terhadap committed COMMITMENT snapshot | Jika resolver memasok event committed pada inbound/scope yang sama, validator menghasilkan diagnostic WARNING nonblocking terhadap baris batch yang cocok. Pemeriksaan hanya mencakup data yang benar-benar ada dalam snapshot. | PROPOSED; keunikan `event_ref` belum disetujui |
| Duplicate material/UOM pada STOCK | Duplikasi candidate key menjadi diagnostic WARNING. Aturan D-04 yang diterima untuk satu material pada beberapa UOM tetap menghasilkan `AMBIGUOUS_PAIR` ERROR. | Candidate duplicate PROPOSED; multi-UOM D-04 ACCEPTED |
| RECEIVING reference/UOM/closing | Memeriksa EXPECTED committed; UOM mismatch menghasilkan INVALID_FILE; closing tanpa reference menghasilkan INVALID_CLOSING | PROPOSED; bukti closing OD-06 tetap belum diperiksa |
| STOCK/COUNT cutoff UJI | Wajib cutoff_id dalam snapshot scope yang sama dan status SIMULATED | D-02 ACCEPTED untuk UJI; basis/precision cutoff tetap OPEN |
| STOCK material multi-UOM | AMBIGUOUS_PAIR, tidak konversi atau menjumlah saldo | D-04 ACCEPTED |
| COUNT zero/null | Zero dengan is_counted=true dipertahankan; false harus null; tidak ada coercion null→0 | Kontrak DOC-08 PROPOSED; perilaku diwajibkan task ini |
| ACTUAL | Ditolak fail-closed dengan MODE_MISMATCH | Tidak diaktifkan |

Semua code berasal dari katalog DOC-08: INVALID_FILE, MISSING_REFERENCE, DUPLICATE_SOURCE, MODE_MISMATCH, WAREHOUSE_MISMATCH, CUTOFF_MISMATCH, AMBIGUOUS_PAIR, NOT_COUNTED_VALUE, INVALID_CLOSING. Tidak ditambahkan kode publik baru. Ketika catalog belum menyediakan kode spesifik untuk aturan bisnis, validator memakai INVALID_FILE hanya pada konteks UJI dan menandai aturan sebagai PROPOSED/SOURCE REQUIRED.

Severity dan status keputusan adalah dua dimensi terpisah. `decisionStatus` menjelaskan kematangan aturan bisnis; `severity` menentukan apakah temuan memblokir batch. Temuan duplicate dari key PROPOSED/OPEN/SOURCE REQUIRED tetap dipertahankan sebagai WARNING, tidak masuk `errorCount`, dan tidak membuat hasil `INVALID`. Hanya aturan yang didukung keputusan ACCEPTED yang dapat menjadi blocking berdasarkan aturan tersebut. Diagnostic tetap mencantumkan candidate key dan baris yang terdampak agar kontrak dapat ditinjau.

## Snapshot, fingerprint, dan handoff preview

Repository merupakan interface baca berversi; default resolver murni membaca snapshot yang diinjeksi. Fingerprint SHA-256 deterministik mencakup batch, kind, warehouse, mode, cutoff, contract version, source hash, metadata, normalized rows, validation version, snapshot version, serta isi referensi terurut kanonis. Tidak memakai timestamp asumsi. Ganti salah satu dependency ini membuat fingerprint berubah.

Status `VALID`/`INVALID`, identitas issue deterministik, dan fingerprint diberi `PROPOSED`; semuanya tidak menjadi komitmen API. C58-03 masih OPEN untuk pemetaan ke `PREVIEW_READY`; C58-04 masih OPEN untuk identitas warning dan acknowledgment. Core fields issue kompatibel dengan kandidat SRS-51, sedangkan `affectedRowNumbers`, `businessKey`, `scopeKey`, `reason`, `decisionStatus`, dan `component` adalah diagnostik internal Fase A. Adapter integrasi harus memproyeksikan field yang disepakati dan tidak memakai ID warning untuk commit sebelum C58-04 diputuskan.

## Batas yang tersisa

- Header, locale decimal, grain EXPECTED, UOM/master mapping, sumber RECEIVING, limit impor, dan komponen dukungan STOCK masih SOURCE REQUIRED.
- C58-03 status preview, C58-04 warning identity, C58-05 replay/expiry, dan C58-08 source mapping tetap OPEN/SOURCE REQUIRED.
- Snapshot repository belum memiliki adapter PostgreSQL; validator tidak menyimpan `validation_issues`.
- Snapshot committed yang dapat dipakai untuk duplicate lintas batch hanya seandal isi yang disediakan reference resolver. Pada UJI workbench saat ini, fixture COMMITMENT yang sedang divalidasi sengaja tidak digunakan kembali sebagai riwayat committed; belum ada dataset riwayat terpisah. Karena itu, belum ada jaminan cakupan duplicate lintas seluruh batch atau seluruh database.
- Duplicate `event_ref` lintas batch tetap diagnostic kandidat, bukan penolakan final. Sumber yang membuktikan cakupan uniqueness dan aturan business key belum disetujui.
- Tidak ada preview transaction, session/RBAC integration produksi, persistence, atau commit flow. Endpoint `/api/v1/uji/*` adalah internal simulasi UJI, bukan endpoint bisnis produksi.
- SRS-34 tetap To Do sampai workflow/Jira diperbarui terpisah dengan evidence; implementasi belum berarti acceptance SRS-34 penuh.

## Validasi yang dieksekusi

## Investigasi P2 — identity collision lintas sumber diagnostic

**Hasil: REPRODUCED dan diperbaiki.** Dengan dua baris COMMITMENT yang memiliki pasangan `(inbound_source_ref, event_ref)` sama, serta pasangan itu ada dalam committed snapshot scope yang sama, service menghasilkan dua finding: duplicate current batch dan conflict committed snapshot. Sebelum perbaikan, keduanya memiliki semua field identity sama karena origin tidak disertakan; test service memperlihatkan dua finding dengan satu `issue.id`. Karena UI menggunakan `:key="issue.id"`, ini berisiko menjadi duplicate Vue key. `warningCount` saat itu tetap menghitung dua objek finding, tetapi tidak dapat membedakan asalnya.

Perbaikan menambahkan diagnostic origin deterministik `CURRENT_BATCH` dan `COMMITTED_SNAPSHOT` pada identity dan hasil finding. Kedua warning tetap terpisah karena berasal dari dua sumber evidence; masing-masing mempertahankan severity WARNING dan status keputusan PROPOSED. `warningCount` tetap dua dan selaras dengan dua baris yang dirender. Origin adalah metadata diagnostic internal Fase A, bukan keputusan business rule atau klaim kontrak publik SRS-51. Input sama menghasilkan IDs sama; kedua origin menghasilkan IDs berbeda.

Regression service-level menjalankan overlap kedua jalur, memeriksa dua ID unik dan deterministik, dua warning, `errorCount` nol, serta status batch VALID. Regression web memeriksa kedua baris dan origin tampil tanpa key collision.

Pada verifikasi terbaru setelah P2, unit test `apps/api/src/tests/import-validation.test.ts` memiliki **32/32 PASS**, API suite **180 PASS / 13 migration tests SKIPPED**, dan web suite **198 PASS**. Typecheck, lint, build, `git diff --check`, dan repository check **183 file / 0 temuan** PASS. Hasil GitHub Actions pada commit baru dicatat di laporan sesi setelah push. PostgreSQL integration, browser E2E, dan business-flow acceptance tidak dijalankan; hasil tersebut bukan bagian dari unit/API suite.
