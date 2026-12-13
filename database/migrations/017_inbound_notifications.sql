-- SIRIS Migration 017: notifikasi inbound turunan evaluasi exception (SRS-21).
-- Data UJI/CANDIDATE; bukan data operasional ACTUAL. Migrasi historis tidak diubah.
CREATE TABLE IF NOT EXISTS inbound_notifications (
    notification_id VARCHAR(40) PRIMARY KEY,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    inbound_id UUID NOT NULL REFERENCES inbound_references(id) ON DELETE CASCADE,
    category VARCHAR(32) NOT NULL CHECK (btrim(category) <> ''),
    severity VARCHAR(8) NOT NULL CHECK (severity IN ('FINAL', 'OPEN')),
    message TEXT NOT NULL,
    status VARCHAR(8) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'READ')),
    as_of DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_inbound_notifications_scope
    ON inbound_notifications (warehouse_id, as_of, created_at DESC);
