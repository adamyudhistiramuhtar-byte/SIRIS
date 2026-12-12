# Paket Review Database/Schema — dwiraniameru-source

Tanggal: 11 Desember 2026
Commit kode: `fe1eee4`
Head PR Phase 7: `2c10a37`
Status review: **`CHANGES_REQUESTED`** (review id `6295986646`)
Status rekonsiliasi PR #71: **`SCHEMA_RECONCILIATION_PENDING`**

> Review database sudah masuk. Temuan blocker/high/medium/low dan status
> koreksinya ada di `SPRINT4_INDEPENDENT_REVIEW_CLOSURE.md`. Paket ini tidak
> menggantikan submission GitHub.

## 1. Tujuan

Meminta review independen atas baseline migrasi, migrasi `011`, usulan `013`,
dependensi PR #71, checksum/ledger, kompatibilitas audit, constraint
idempotency, dan strategi forward-only.

## 2. Baseline yang Diterapkan

| Versi | File | Catatan |
| --- | --- | --- |
| 001–003 | `database/migrations/001`–`003` | Baseline kanonik |
| 004 | `004_z_auth_sessions.sql` | Sesi auth |
| 005 | `005_uji_import_preview_persistence.sql` | Preview UJI |
| 006 | `006_uji_source_metadata.sql` | Metadata sumber |
| 007 | `007_uji_validation_version_width.sql` | Lebar versi |
| 008 | `008_uji_audit_events.sql` | Audit, append-only |
| 009 | `009_audit_batch_reference.sql` | Referensi batch |
| 010 | `010_uji_idempotency_stage.sql` | UNIQUE global dihapus; actor+action+key |
| 011 | `011_audit_reason_codes.sql` | `reason_code` nullable, CHECK tervalidasi, index |

Usulan: `database/migrations/proposed/013_reconcile_idempotency_scope.sql`
(tidak dieksekusi runner).

## 3. Titik Periksa

| Area | File/Bukti | Pertanyaan |
| --- | --- | --- |
| Imutabilitas | Semua `001`–`011` | Apakah ada file lama yang berubah? Checksum harus cocok |
| Urutan | `tests/integration/database/migration-sequence.test.ts` | Unik, berurutan, proposed tidak menabrak root |
| Fresh DB | `tests/integration/database/migrations.test.ts` | 11/11 migrasi, 13 tabel |
| Ledger | `siris_schema_migrations` | 11 baris, 0 drift, 0 hilang |
| Audit | `008`, `009`, `011` | Append-only, historis `NULL`, constraint valid |
| Idempotency | `010`, `proposed/013` | Scope actor/action/key dan replay |
| PR #71 | `004`–`008`, `proposed/012` | Tabrakan nomor/skema dan kompatibilitas |
| Runtime | role `siris_app` | Non-superuser, CREATE ditolak `42501` |

## 4. Temuan yang Harus Divalidasi

Temuan review aktual (Phase 7):

1. **Blocker:** rantai #77/#71 tabrakan dua arah; S2/S3/S5 gagal atau
   mempertahankan bentuk audit yang salah secara diam-diam. `008`/`009` tidak
   boleh diedit karena sudah diterapkan.
2. **Tinggi:** `reason_code` vs `context_safe`; fingerprint audit #71 drift.
3. **Sedang:** CI tes migrasi skip — sudah dikoreksi pada `2c10a37`.
4. **Rendah:** UNIQUE actor NULL — dimitigasi di proposal `013`, belum
   diterapkan.
5. **Rendah:** line ending hash — sudah dikoreksi dengan `.gitattributes` dan
   tes.

Temuan internal yang tetap harus divalidasi:

1. `proposed/012` PR #71 mensyaratkan UNIQUE global
   `idempotency_records_idempotency_key_key`; kanonik `010` menghapusnya.
   Penerapan `012` akan gagal `IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT`.
2. PR #71 memakai `004`–`008` dengan nama/skema berbeda dari kanonik.
3. `proposed/013` selaras dengan `010` (actor-scoped) tetapi belum disetujui.
4. Migrasi `011` aditif; tidak ada down migration destruktif.

## 5. Bukti

| Bukti | Hasil |
| --- | --- |
| Fresh DB terisolasi | 11/11 migrasi, 13 tabel, 6 kode alasan, invalid ditolak |
| UJI checksum | 0 drift, 0 file hilang |
| Audit UJI | Hanya bertambah; historis utuh |
| Runtime | `siris_app`, `super=false`, CREATE `42501` |
| CI | `application-ci` dan `repository-checks` sukses |

## 6. Kriteria Penerimaan Review

- [ ] `001`–`011` tidak berubah dan checksum cocok.
- [ ] `011` aman untuk data historis dan constraint tervalidasi.
- [ ] Nomor `012`/`013` tidak ambigu; `proposed/013` tidak dieksekusi.
- [ ] Keputusan tertulis untuk PR #71 `004`–`008` dan `proposed/012`.
- [ ] Tidak ada rencana drop/reset destruktif tanpa backup.
- [ ] Fresh dan upgrade database diuji sebelum promosi.

## 7. Keputusan Schema Owner yang Diminta

Pilih satu:

1. Pertahankan kanonik `010` (actor-scoped) dan tulis ulang `proposed/012`
   menjadi forward-only yang kompatibel; atau
2. Tolak `010`/actor-scoped dan ajukan migrasi kompensasi yang aman; atau
3. Tunda seluruh fitur commit idempotency sampai desain disetujui.

Keputusan harus menyebut dampak data, kompatibilitas replay, dan urutan rilis.
Belum ada keputusan yang diterima; jangan menerapkan migrasi PR #71.
