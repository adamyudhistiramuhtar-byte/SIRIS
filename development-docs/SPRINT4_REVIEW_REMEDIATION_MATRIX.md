# SPRINT4_REVIEW_REMEDIATION_MATRIX

Matriks ini memetakan setiap temuan review ke bukti implementasi Phase 9. Status `COMPLETE` berarti kode dan tes tersedia pada SHA yang tercantum, bukan berarti review GitHub sudah `APPROVED`.

| ID | Sumber | Temuan | Status | Bukti |
| --- | --- | --- | --- | --- |
| BE-01 | Review `6296409312` butir 1 | Idempotency `POST /imports`: expiry, canonical JSON, autorisasi sebelum replay, `toApiHistoryState`, audit konflik | COMPLETE | `fix/phase9-backend-remediation` `a5b8b9e`; `import-staging.repository.ts:138-188,229-261`; `fingerprint.ts` `stableJson`; `import-staging.repository.test.ts` 10 kasus; `import-preview.postgres.test.ts` 2 tes |
| BE-02 | Review `6296409312` butir 2 | `commitDomainBatch`: cek `preview_expires_at`, 410 `PREVIEW_EXPIRED`, acknowledgement, redaksi audit | COMPLETE | `domain-commit.ts:87-108,127-143`; `domain-commit.test.ts` 8 kasus; lima writer tetap `SOURCE_REQUIRED` |
| BE-03 | Review `6296409312` butir 3 | Audit DENIED: `reasonCode: ACCESS_DENIED`, `batchId: null` saat security denial | COMPLETE | `imports.routes.ts` cabang DENIED; `0f9bc1e`; tes integrasi PostgreSQL |
| BE-04 | Review `6296409312` butir 4 + review Dwi | `.gitattributes` recursive untuk `proposed/` | COMPLETE | `e3e614e`; `git check-attr --source=a5b8b9e` menghasilkan `eol: lf` untuk `proposed/013`; `migration-sequence.test.ts:60-74` |
| DB-001 Blocker | Review `6295986646` | Tabrakan rantai `004`–`008`, bentuk `audit_events`, FK, legacy action | AUDIT COMPLETE; APPROVAL PENDING | `DB-001_CANONICAL_MIGRATION_MAP_FINAL.md`; skenario S1/S2/S3/S5 |
| DB-001 reason code | Review `6295986646` | `reason_code` #77 vs `context_safe` #71 | AUDIT COMPLETE; APPROVAL PENDING | `DB-001_AUDIT_SCHEMA_CONTRACT_FINAL.md`; probe A1/A2 |
| DB-001 CI | Review `6295986646` | Tes migrasi tidak jalan di CI | PR #77 PASS; PR #78/#79 NOT TRIGGERED | `.github/workflows/repository-checks.yml` service `postgres:16.6`, `SIRIS_REQUIRE_MIGRATION_TESTS=true`; 21/21 tes lolos lokal pada 18.6; usulan trigger cabang fitur tercatat di `SPRINT4_RE_REVIEW_REQUEST.md` |
| DB-001 UNIQUE NULL | Review `6295986646` | `actor_id NULL` tidak ditegakkan | GAP CONFIRMED; fix pending approval | Probe B: dua baris duplikat masuk; constraint hanya `uq_idempotency_actor_action_key` |
| DB-001 checksum | Review `6295986646` | CRLF mengubah SHA-256 | MITIGATED on backend SHA | `.gitattributes` recursive; checksum 11 file LF tercatat; CRLF checkout simulation NOT RUN |
| FE-01 | Review `6297460079` temuan 1 | Logout saat sesi kedaluwarsa | COMPLETE | `b4f0798`; `AppShell.vue:120-148`; 5 tes logout |
| FE-02 | Review `6297460079` temuan 2 | Fallback Idempotency-Key bukan UUID v4 | COMPLETE | `b4f0798`; `UjiInboundImportPage.vue:71-86`; 4 tes kunci |
| FE Low 3–9 | Review `6297460079` | Non-blocking: restore session, gudang tersimpan, error message, dll. | NOT IN SCOPE | Reviewer menyatakan tidak memblokir; tidak diubah tanpa persetujuan ruang lingkup |
| PR #71 non-SQL | PMD-01/04/05/06/08 | Cancellation, authorization, cutoff, preview, adapter | COORDINATION PENDING | Cabang Amel `3269cf7…` tidak ditimpa; paket handoff pada `DB-001_SCHEMA_OWNER_APPROVAL_PACKAGE.md` |

## Status approval

| Reviewer | Domain | Review Terakhir | Re-review |
| --- | --- | --- | --- |
| Luthfi (`Yunaaaaa13`) | Backend/API | `CHANGES_REQUESTED` `6296409312` | PENDING |
| Dwi (`dwiraniameru-source`) | Database | `CHANGES_REQUESTED` `6295986646` | PENDING |
| Vassell (`vassellenha`) | Frontend | `CHANGES_REQUESTED` `6297460079` + komentar `7619781515` | PENDING |

Tidak ada review `APPROVED` yang tercatat pada SHA Phase 9.
