-- ============================================================================
-- SIRIS Database Test Seed: 001_initial_seed.sql
-- PERINGATAN: Seluruh data pada file ini adalah DATA UJI SINTETIS untuk keperluan pengujian.
-- DILARANG memasukkan data operasional aktual mitra ke dalam berkas seed ini.
-- ============================================================================

-- Seed Gudang UJI
INSERT INTO warehouses (id, code, name, description, is_active)
VALUES
    ('00000000-0000-0000-0000-000000000001', 'WH-01', 'Gudang Bahan Baku (UJI)', 'Gudang penyimpanan material utama untuk simulasi', TRUE),
    ('00000000-0000-0000-0000-000000000002', 'WH-02', 'Gudang Kemasan (UJI)', 'Gudang penyimpanan packaging untuk simulasi', TRUE)
ON CONFLICT (code) DO NOTHING;

-- Akun tidak disimpan sebagai password/hash fixture. Buat melalui
-- scripts/seed-uji-accounts.mjs dengan secret UJI dari environment lokal.
