# SPRINT4_BACKEND_REMEDIATION_REPORT

SHA final: `a5b8b9ecc9fa2e376e479178443404092a916e07` pada cabang `fix/phase9-backend-remediation`. Kelima commit Phase 8 dipertahankan utuh: `b6244c2`, `545b062`, `0f9bc1e`, `e3e614e`, `a5b8b9e`. Tidak ada commit backend baru di Phase 9 karena audit terhadap review `6296409312` menunjukkan seluruh acceptance criteria telah dipenuhi oleh kelima commit tersebut.

## BE-01 — POST /imports idempotency

Berkas: `apps/api/src/modules/imports/import-staging.repository.ts`, `apps/api/src/modules/imports/imports.routes.ts`, `apps/api/src/modules/import-validation/fingerprint.ts`.

| Kriteria | Bukti |
| --- | --- |
| `expires_at <= CURRENT_TIMESTAMP` eksplisit | Upsert reservation memakai `WHERE idempotency_records.expires_at <= CURRENT_TIMESTAMP` (`import-staging.repository.ts:138-149`) |
| Record kedaluwarsa tidak memblokir reservasi baru | Upsert mengambil alih baris expired secara atomik; tes `mengambil alih reservation yang sudah kedaluwarsa secara atomik` |
| Canonical JSON | `computeImportStageFingerprint` memakai `stableJson(payload)` (`import-staging.repository.ts:72-87`) |
| Order kunci tidak mengubah fingerprint | Tes `menghitung fingerprint deterministik dari payload staging` dan tes integrasi key-order |
| Otorisasi sebelum replay | `assertTransactionalAuthorization` dipanggil di cabang replay (`import-staging.repository.ts:163-167`) |
| Locking transaksi dipertahankan | `BEGIN`, `FOR UPDATE`, `COMMIT`/`ROLLBACK` tetap pada jalur yang sama |
| Status replay | Route memakai `toApiHistoryState` (`imports.routes.ts:231`) |
| Audit `IDEMPOTENCY_CONFLICT` | `recordAuditEvent` dengan `reasonCode: 'IDEMPOTENCY_CONFLICT'` (`import-staging.repository.ts:245-261`), terdaftar di `011_audit_reason_codes.sql:29` |
| Redaction | `contextSafe` konflik hanya berisi `kind` dan `failure_code`; tidak ada idempotency key |

Tes: 10 kasus di `import-staging.repository.test.ts` (replay cocok, konflik, expired, konkurensi, canonicalisasi, unauthorized, isolasi gudang, rollback, status mapping, audit konflik) plus 2 tes integrasi PostgreSQL pada cabang backend.

## BE-02 — Domain commit

Berkas: `apps/api/src/modules/imports/domain-commit.ts`.

| Kriteria | Bukti |
| --- | --- |
| Cek expiry sebelum writer | Query `SELECT $1::timestamptz <= CURRENT_TIMESTAMP AS expired` dalam transaksi (`domain-commit.ts:93-98`) |
| HTTP 410 `PREVIEW_EXPIRED` | `new AppError(410, 'PREVIEW_EXPIRED', …)` |
| State dan expiry divalidasi dalam transaksi | `findOwnedBatch(..., true)` + pengecekan status, `preview_state`, fingerprint |
| Warning acknowledgement | Query `validation_issues` severity WARNING; 409 `WARNING_ACKNOWLEDGEMENT_OPEN` bila belum diakui |
| Writer tidak dipanggil saat invalid/expired | Tes tracking writer membuktikan `calls === []` |
| Reason code audit | `auditReasonForCommitError` memakai allowlist `AUDIT_REASON_CODES` |
| Redaction | `contextSafe` tidak memiliki `idempotency_key`; tes `expect(String(auditValues[0]?.[8])).not.toContain('idempotency_key')` |
| Rollback | `ROLLBACK` diverifikasi pada tiap jalur gagal |

Keseluruhan lima writer tetap `SOURCE_REQUIRED` (`domain-commit.ts:47-53`). Route commit tidak dipasang dan mode ACTUAL tidak diaktifkan.

Tes: 8 kasus di `domain-commit.test.ts`, termasuk expired, invalid, warning, valid, rollback, dan audit.

## BE-03 — Audit DENIED

Bukti pada `imports.routes.ts`:
- `POST /imports` DENIED memakai `reasonCode: 'ACCESS_DENIED'` (`:244`).
- Security denial pada validasi dan cancellation memakai `batchId: null`, `outcome: 'DENIED'`, `reasonCode: 'ACCESS_DENIED'`, dan `contextSafe` tanpa batch id (`:279-290`, `:366-379`).
- Tes integrasi PostgreSQL memeriksa `reason_code = 'ACCESS_DENIED'` dan tidak membocorkan protected batch id.

## BE-04 — LF line ending

- `.gitattributes` pada SHA backend: `database/migrations/**/*.sql text eol=lf`.
- `git check-attr --source=a5b8b9e eol -- database/migrations/proposed/013_reconcile_idempotency_scope.sql` menghasilkan `eol: lf`.
- `migration-sequence.test.ts:60-74` memeriksa tidak ada byte `0x0d` pada file root maupun proposed dan keberadaan aturan rekursif.
- Checksum 11 file pada checkout lokal sesuai dengan ledger `siris_uji` dan scratch DB.

## Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck`, `npm run lint` | PASS |
| `npm test` | 502 PASS, 2 skipped (tanpa PG) |
| PostgreSQL scratch | 4 file, 21 tes PASS |
| Push ke `origin/fix/phase9-backend-remediation` | berhasil; SHA remote `a5b8b9e…` terverifikasi |
| CI GitHub pada SHA backend | `NOT RUN` saat pemeriksaan |

Status: `BACKEND_REMEDIATION_COMPLETE`; approval Luthfi masih `RE_REVIEW_PENDING`.
