-- SIRIS Migration 016: referensi material work order (SRS-22).
-- Migrasi 001-015 kanonik tidak diubah. Seluruh data melalui seed berlabel UJI.
CREATE TABLE IF NOT EXISTS work_order_materials (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    work_order_ref VARCHAR(128) NOT NULL CHECK (btrim(work_order_ref) <> ''),
    material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
    required_quantity NUMERIC(20,6) NOT NULL CHECK (required_quantity >= 0),
    uom VARCHAR(32) NOT NULL CHECK (btrim(uom) <> ''),
    data_status VARCHAR(16) NOT NULL CHECK (data_status IN ('UJI', 'ACTUAL')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_work_order_material UNIQUE (warehouse_id, work_order_ref, material_id, uom)
);

CREATE INDEX IF NOT EXISTS idx_work_order_material_scope
    ON work_order_materials (warehouse_id, work_order_ref);
