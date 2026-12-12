-- PMD-12 (dibalik 12 Des 2026): UC-11 (bukti stok) dan UC-13 (riwayat rekonsiliasi).
-- Forward-only: migrasi 001-012 tidak diubah. Tabel mengikuti DOC-07 dan hanya
-- menerima data UJI sampai skema/izin mutasi bukti disetujui final.

CREATE TABLE IF NOT EXISTS reconciliation_runs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    stock_snapshot_id UUID NOT NULL REFERENCES stock_snapshots(id) ON DELETE RESTRICT,
    count_session_id UUID NOT NULL REFERENCES count_sessions(id) ON DELETE RESTRICT,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    rule_version VARCHAR(64) NOT NULL CHECK (btrim(rule_version) <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reconciliation_runs_created
    ON reconciliation_runs (created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS reconciliation_lines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    run_id UUID NOT NULL REFERENCES reconciliation_runs(id) ON DELETE CASCADE,
    material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
    stock_line_id UUID REFERENCES stock_lines(id) ON DELETE RESTRICT,
    count_line_id UUID REFERENCES count_lines(id) ON DELETE RESTRICT,
    status VARCHAR(32) NOT NULL CHECK (
        status IN ('MATCHED', 'DISCREPANCY', 'COUNT_MISSING', 'NOT_COUNTED', 'STOCK_MISSING', 'UOM_MISMATCH')
    ),
    variance NUMERIC(20,6),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_reconciliation_lines_material UNIQUE (run_id, material_id),
    CONSTRAINT ck_reconciliation_lines_side
        CHECK (stock_line_id IS NOT NULL OR count_line_id IS NOT NULL),
    CONSTRAINT ck_reconciliation_lines_status_value CHECK (
        (
            status IN ('MATCHED', 'DISCREPANCY')
            AND stock_line_id IS NOT NULL
            AND count_line_id IS NOT NULL
            AND variance IS NOT NULL
            AND (
                (status = 'MATCHED' AND variance = 0)
                OR (status = 'DISCREPANCY' AND variance <> 0)
            )
        )
        OR (
            status IN ('COUNT_MISSING', 'NOT_COUNTED', 'STOCK_MISSING', 'UOM_MISMATCH')
            AND variance IS NULL
        )
    )
);

CREATE TABLE IF NOT EXISTS evidence (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    stock_line_id UUID NOT NULL REFERENCES stock_lines(id) ON DELETE RESTRICT,
    file_name TEXT NOT NULL CHECK (btrim(file_name) <> ''),
    media_type TEXT NOT NULL CHECK (media_type IN ('application/pdf', 'image/jpeg', 'image/png')),
    size_bytes BIGINT NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
    file_hash CHAR(64) NOT NULL CHECK (file_hash ~ '^[0-9a-f]{64}$'),
    private_storage_key TEXT NOT NULL CHECK (btrim(private_storage_key) <> ''),
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_evidence_stock_line
    ON evidence (stock_line_id, created_at DESC);
