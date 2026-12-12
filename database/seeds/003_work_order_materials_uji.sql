-- Data UJI SINTETIS untuk SRS-22. Bukan data operasional mitra. Aman di-reapply.
INSERT INTO work_order_materials
    (warehouse_id, work_order_ref, material_id, required_quantity, uom, data_status)
SELECT w.id, 'UJI-WO-001', m.id, '4.000000', 'KG', 'UJI'
FROM warehouses w CROSS JOIN materials m
WHERE w.code = 'WH-01' AND m.mode = 'UJI' AND m.code = 'UJI-MAT-01'
ON CONFLICT (warehouse_id, work_order_ref, material_id, uom) DO NOTHING;

INSERT INTO work_order_materials
    (warehouse_id, work_order_ref, material_id, required_quantity, uom, data_status)
SELECT w.id, 'UJI-WO-002', m.id, '1.500000', 'L', 'UJI'
FROM warehouses w CROSS JOIN materials m
WHERE w.code = 'WH-01' AND m.mode = 'UJI' AND m.code = 'UJI-MAT-02'
ON CONFLICT (warehouse_id, work_order_ref, material_id, uom) DO NOTHING;
