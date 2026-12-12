-- Audit trail untuk operasi UJI. Event bisnis hanya ditambah, tidak diperbarui/dihapus.
CREATE TABLE IF NOT EXISTS audit_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE RESTRICT,
    mode TEXT CHECK (mode IS NULL OR mode IN ('ACTUAL', 'UJI')),
    batch_id UUID REFERENCES import_batches(id) ON DELETE SET NULL,
    run_id UUID,
    evidence_id UUID,
    action TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 64),
    outcome TEXT NOT NULL CHECK (outcome IN ('SUCCESS', 'FAILURE', 'CANCELLED', 'DENIED')),
    correlation_id UUID NOT NULL,
    context_safe JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(context_safe) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_events_warehouse_created
    ON audit_events (warehouse_id, mode, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_batch_created
    ON audit_events (batch_id, created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION siris_reject_audit_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'audit_events is append-only' USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events_append_only ON audit_events;
CREATE TRIGGER trg_audit_events_append_only
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION siris_reject_audit_mutation();

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'siris_app') THEN
        GRANT SELECT, INSERT ON TABLE audit_events TO siris_app;
    END IF;
END;
$$;
