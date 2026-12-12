-- PMD-11 (dibalik 12 Des 2026): aktivasi 5 domain writer pada mode UJI.
-- Forward-only: migrasi 001-011 tidak diubah. Tabel target mengikuti DOC-07
-- (status PROPOSED) dan hanya menampung data UJI sampai kontrak final.

CREATE TABLE IF NOT EXISTS inbound_references (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('ACTUAL', 'UJI')),
    source_ref VARCHAR(128) NOT NULL,
    material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    uom VARCHAR(32) NOT NULL CHECK (btrim(uom) <> ''),
    requested_date DATE NOT NULL,
    expected_quantity NUMERIC(20,6) NOT NULL CHECK (expected_quantity >= 0),
    source_row_id UUID NOT NULL REFERENCES staging_rows(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_inbound_references_source UNIQUE (warehouse_id, mode, source_ref)
);

CREATE INDEX IF NOT EXISTS idx_inbound_references_scope_date
    ON inbound_references (warehouse_id, mode, requested_date);

CREATE TABLE IF NOT EXISTS commitment_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    inbound_id UUID NOT NULL REFERENCES inbound_references(id) ON DELETE RESTRICT,
    event_ref VARCHAR(128) NOT NULL,
    event_type VARCHAR(16) NOT NULL CHECK (event_type IN ('INITIAL', 'CHANGE')),
    promised_date DATE NOT NULL,
    event_at TIMESTAMPTZ NOT NULL,
    source_row_id UUID NOT NULL REFERENCES staging_rows(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_commitment_events_source UNIQUE (inbound_id, event_ref)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_commitment_events_initial
    ON commitment_events (inbound_id)
    WHERE event_type = 'INITIAL';

CREATE INDEX IF NOT EXISTS idx_commitment_events_inbound_event_at
    ON commitment_events (inbound_id, event_at);

CREATE TABLE IF NOT EXISTS receiving_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    inbound_id UUID NOT NULL REFERENCES inbound_references(id) ON DELETE RESTRICT,
    event_ref VARCHAR(128) NOT NULL,
    received_quantity NUMERIC(20,6) NOT NULL CHECK (received_quantity >= 0),
    uom VARCHAR(32) NOT NULL CHECK (btrim(uom) <> ''),
    received_at TIMESTAMPTZ NOT NULL,
    is_closing BOOLEAN NOT NULL,
    closing_reference VARCHAR(128),
    source_row_id UUID NOT NULL REFERENCES staging_rows(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_receiving_events_source UNIQUE (inbound_id, event_ref),
    CONSTRAINT ck_receiving_closing_reference
        CHECK (NOT is_closing OR closing_reference IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_receiving_events_closing
    ON receiving_events (inbound_id)
    WHERE is_closing;

CREATE INDEX IF NOT EXISTS idx_receiving_events_inbound_received_at
    ON receiving_events (inbound_id, received_at);

CREATE TABLE IF NOT EXISTS stock_snapshots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_id UUID NOT NULL REFERENCES import_batches(id) ON DELETE RESTRICT,
    cutoff_id UUID NOT NULL REFERENCES cutoff_contexts(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_stock_snapshots_batch UNIQUE (batch_id)
);

CREATE TABLE IF NOT EXISTS stock_lines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    snapshot_id UUID NOT NULL REFERENCES stock_snapshots(id) ON DELETE CASCADE,
    material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
    uom VARCHAR(32) NOT NULL CHECK (btrim(uom) <> ''),
    system_quantity NUMERIC(20,6) NOT NULL,
    source_row_id UUID NOT NULL REFERENCES staging_rows(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_stock_lines_material_uom UNIQUE (snapshot_id, material_id, uom)
);

CREATE TABLE IF NOT EXISTS stock_support_rows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    snapshot_id UUID NOT NULL REFERENCES stock_snapshots(id) ON DELETE CASCADE,
    component VARCHAR(64) NOT NULL CHECK (btrim(component) <> ''),
    payload JSONB NOT NULL,
    source_row_id UUID NOT NULL REFERENCES staging_rows(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS count_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_id UUID NOT NULL REFERENCES import_batches(id) ON DELETE RESTRICT,
    cutoff_id UUID NOT NULL REFERENCES cutoff_contexts(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_count_sessions_batch UNIQUE (batch_id)
);

CREATE TABLE IF NOT EXISTS count_lines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES count_sessions(id) ON DELETE CASCADE,
    material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
    uom VARCHAR(32) NOT NULL CHECK (btrim(uom) <> ''),
    is_counted BOOLEAN NOT NULL,
    physical_quantity NUMERIC(20,6),
    source_row_id UUID NOT NULL REFERENCES staging_rows(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_count_lines_material_uom UNIQUE (session_id, material_id, uom),
    CONSTRAINT ck_count_lines_quantity
        CHECK (
            (is_counted AND physical_quantity IS NOT NULL AND physical_quantity >= 0)
            OR (NOT is_counted AND physical_quantity IS NULL)
        )
);
