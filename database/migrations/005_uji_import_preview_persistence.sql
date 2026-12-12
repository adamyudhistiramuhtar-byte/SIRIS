-- Persistensi staging dan preview impor UJI.
-- Tidak menyediakan commit/domain writer dan tidak menetapkan reference revision.
-- Sumber cutoff/reference tetap harus berasal dari tabel dan kontrak yang tersedia.

ALTER TABLE import_batches
    ADD COLUMN IF NOT EXISTS source_hash CHAR(64),
    ADD COLUMN IF NOT EXISTS contract_version VARCHAR(64),
    ADD COLUMN IF NOT EXISTS source_adapter_version VARCHAR(64),
    ADD COLUMN IF NOT EXISTS source_reference VARCHAR(128),
    ADD COLUMN IF NOT EXISTS source_timezone VARCHAR(64),
    ADD COLUMN IF NOT EXISTS cutoff_id UUID REFERENCES cutoff_contexts(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS validation_version VARCHAR(128),
    ADD COLUMN IF NOT EXISTS preview_state VARCHAR(16),
    ADD COLUMN IF NOT EXISTS reference_snapshot_hash CHAR(64),
    ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ;

DO $migration$
DECLARE
    v_constraint record;
BEGIN
    FOR v_constraint IN
        SELECT * FROM (VALUES
            ('ck_import_batches_source_hash', 'source_hash'),
            ('ck_import_batches_reference_snapshot_hash', 'reference_snapshot_hash'),
            ('ck_import_batches_preview_state', 'preview_state')
        ) AS expected(name, column_name)
    LOOP
        IF EXISTS (
            SELECT 1 FROM pg_constraint c
            WHERE c.conrelid = 'import_batches'::regclass AND c.conname = v_constraint.name
        ) THEN
            IF NOT EXISTS (
                SELECT 1 FROM pg_constraint c
                WHERE c.conrelid = 'import_batches'::regclass
                  AND c.conname = v_constraint.name AND c.convalidated
                  AND pg_get_constraintdef(c.oid) ILIKE '%' || v_constraint.column_name || ' IS NULL%'
                  AND (
                    (v_constraint.name = 'ck_import_batches_preview_state'
                      AND pg_get_constraintdef(c.oid) ILIKE '%VALID%' AND pg_get_constraintdef(c.oid) ILIKE '%INVALID%')
                    OR (v_constraint.name <> 'ck_import_batches_preview_state'
                      AND pg_get_constraintdef(c.oid) LIKE '%^[0-9a-f]{64}$%')
                  )
            ) THEN
                RAISE EXCEPTION 'SRS-50/005: constraint % memiliki bentuk yang tidak dikenal.', v_constraint.name;
            END IF;
        ELSIF v_constraint.name = 'ck_import_batches_source_hash' THEN
            ALTER TABLE import_batches ADD CONSTRAINT ck_import_batches_source_hash
                CHECK (source_hash IS NULL OR source_hash ~ '^[0-9a-f]{64}$');
        ELSIF v_constraint.name = 'ck_import_batches_reference_snapshot_hash' THEN
            ALTER TABLE import_batches ADD CONSTRAINT ck_import_batches_reference_snapshot_hash
                CHECK (reference_snapshot_hash IS NULL OR reference_snapshot_hash ~ '^[0-9a-f]{64}$');
        ELSE
            ALTER TABLE import_batches ADD CONSTRAINT ck_import_batches_preview_state
                CHECK (preview_state IS NULL OR preview_state IN ('VALID', 'INVALID'));
        END IF;
    END LOOP;
END
$migration$;

ALTER TABLE staging_rows
    ADD COLUMN IF NOT EXISTS component VARCHAR(64) NOT NULL DEFAULT 'file',
    ADD COLUMN IF NOT EXISTS normalized_payload JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS uq_staging_rows_batch_component_row
    ON staging_rows(batch_id, component, row_number);

ALTER TABLE validation_issues
    ADD COLUMN IF NOT EXISTS issue_key VARCHAR(128),
    ADD COLUMN IF NOT EXISTS issue_payload JSONB,
    ADD COLUMN IF NOT EXISTS ordinal INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS uq_validation_issues_batch_issue_key
    ON validation_issues(batch_id, issue_key)
    WHERE issue_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_import_batches_owner_warehouse_created
    ON import_batches(created_by, warehouse_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_import_batches_preview_expiry
    ON import_batches(preview_expires_at)
    WHERE preview_fingerprint IS NOT NULL;
