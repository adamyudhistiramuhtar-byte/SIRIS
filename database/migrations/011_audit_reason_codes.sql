-- PMD-03 / SRS-52: allowlist reason_code audit yang dapat difilter.
-- Forward-only dan kompatibel dengan baris historis: kolom baru nullable sehingga
-- seluruh baris lama tetap valid tanpa ditolak CHECK. Baseline 001-010 tidak diubah.
-- Enam kode bisnis SRS-52 diambil persis dari SERAH_TERIMA PERSISTENCE SRS-52.

ALTER TABLE audit_events
    ADD COLUMN IF NOT EXISTS reason_code TEXT;

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_audit_events_reason_code'
          AND conrelid = 'audit_events'::regclass
    ) THEN
        ALTER TABLE audit_events
            ADD CONSTRAINT ck_audit_events_reason_code
            CHECK (
                reason_code IS NULL OR reason_code IN (
                    'TRANSACTION_FAILED',
                    'ACCESS_DENIED',
                    'USER_CANCELLED',
                    'DATABASE_UNAVAILABLE',
                    'INVALID_METADATA',
                    'INVALID_FILE',
                    'LIMIT_EXCEEDED',
                    'SOURCE_REQUIRED',
                    'CUTOFF_UNVERIFIED',
                    'IDEMPOTENCY_CONFLICT',
                    'PREVIEW_CHANGED',
                    'PREVIEW_EXPIRED',
                    'STATE_CONFLICT',
                    'WARNING_ACKNOWLEDGEMENT_OPEN',
                    'MODE_NOT_ENABLED'
                )
            ) NOT VALID;
    END IF;
END
$migration$;

ALTER TABLE audit_events
    VALIDATE CONSTRAINT ck_audit_events_reason_code;

CREATE INDEX IF NOT EXISTS idx_audit_events_reason_created
    ON audit_events (warehouse_id, reason_code, created_at DESC, id DESC)
    WHERE reason_code IS NOT NULL;
