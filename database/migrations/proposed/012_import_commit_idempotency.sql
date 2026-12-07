-- ============================================================================
-- SIRIS Migration (PROPOSED): 012_import_commit_idempotency.sql
-- Issue: SRS-52 Fase B. Status: PROPOSED — BELUM DISETUJUI, BELUM DITERAPKAN.
--
-- File ini sengaja berada di database/migrations/proposed/ sehingga tidak dibaca
-- runner/harness (hanya membaca database/migrations/NNN_*.sql). Dipindahkan ke
-- database/migrations/ hanya setelah review schema Adam/Luthfi.
-- Nomor 012 = reservasi Adam (komentar Jira SRS-38 nomor 10153 butir 5, SRS-52 nomor 10159).
--
-- Arah perubahan mengikuti komentar Jira SRS-52 nomor 10215 butir 5:
-- pertahankan data 001 dan ajukan perubahan ADDITIVE dengan scope actor/operation/key
-- serta request hash. Akibatnya:
--   * Tabel idempotency_records dari 001 dipertahankan; tidak ada kolom/constraint 001
--     yang di-drop atau di-rename. UNIQUE global idempotency_key dari 001 TETAP ADA,
--     sehingga key yang sama dari aktor berbeda tetap ditolak (fail-closed). Melepas
--     UNIQUE global adalah usulan lanjutan yang memerlukan inventaris data lama.
--   * Kolom baru request_hash dan batch_id nullable di level tabel agar baris lama
--     action_type lain tidak perlu diisi nilai karangan; untuk action_type
--     'import.commit' semua kolom wajib lewat CHECK.
--   * 'import.cancel' tidak diberi aturan karena idempotency cancel masih OPEN (10215 butir 4).
--   * Baris lama 'import.commit' tidak memiliki sumber request_hash; migrasi berhenti
--     atomik dan meminta review data, tidak mengarang hash (pola 008).
--
-- Konkurensi (10215 butir 9): record hanya ditulis untuk hasil sukses di transaksi yang
-- sama dengan domain. Penulis paralel diserialkan oleh SELECT ... FOR UPDATE pada
-- import_batches dan oleh unique index scope; lihat
-- development-docs/KONTRAK_SCHEMA_012_IDEMPOTENCY_SRS-52.md §4 dan §8.
--
-- Seluruh isi berada dalam satu blok DO sehingga atomik. Aman diulang: constraint
-- bernama di-drop lalu dibuat ulang, kolom/index memakai IF NOT EXISTS dengan
-- pemeriksaan bentuk.
-- ============================================================================

DO $idempotency012$
DECLARE
    v_table regclass := to_regclass('idempotency_records');
    v_missing text[];
BEGIN
    IF v_table IS NULL OR to_regclass('import_batches') IS NULL THEN
        RAISE EXCEPTION 'IDEMPOTENCY012_BASE_SCHEMA_MISSING' USING ERRCODE = 'P0001';
    END IF;

    -- Bentuk kolom 001 yang dipakai adapter harus persis ada.
    SELECT array_agg(expected.name ORDER BY expected.name) INTO v_missing
    FROM (VALUES ('idempotency_key'), ('actor_id'), ('action_type'), ('status'),
                 ('response_payload'), ('created_at'), ('expires_at')) AS expected(name)
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = v_table AND a.attname = expected.name AND a.attnum > 0 AND NOT a.attisdropped
    );
    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'IDEMPOTENCY012_UNKNOWN_TABLE_SHAPE' USING ERRCODE = 'P0001';
    END IF;

    LOCK TABLE idempotency_records IN ACCESS EXCLUSIVE MODE;

    -- Kolom yang sudah ada (reapply) wajib bertipe sama; bentuk lain dihentikan.
    IF EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = v_table AND a.attnum > 0 AND NOT a.attisdropped
          AND ((a.attname = 'request_hash' AND format_type(a.atttypid, a.atttypmod) <> 'character varying(64)')
            OR (a.attname = 'batch_id' AND format_type(a.atttypid, a.atttypmod) <> 'uuid'))
    ) THEN
        RAISE EXCEPTION 'IDEMPOTENCY012_UNKNOWN_TABLE_SHAPE' USING ERRCODE = 'P0001';
    END IF;

    ALTER TABLE idempotency_records ADD COLUMN IF NOT EXISTS request_hash VARCHAR(64);
    ALTER TABLE idempotency_records ADD COLUMN IF NOT EXISTS batch_id UUID;

    -- Baris import.commit lama tanpa request_hash tidak punya sumber hash: berhenti.
    IF EXISTS (
        SELECT 1 FROM idempotency_records
        WHERE action_type = 'import.commit' AND (request_hash IS NULL OR batch_id IS NULL)
    ) THEN
        RAISE EXCEPTION 'IDEMPOTENCY012_LEGACY_IMPORT_ROWS_REVIEW_REQUIRED' USING ERRCODE = 'P0001';
    END IF;

    ALTER TABLE idempotency_records DROP CONSTRAINT IF EXISTS fk_srs52_idempotency_batch;
    ALTER TABLE idempotency_records ADD CONSTRAINT fk_srs52_idempotency_batch
        FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE RESTRICT;

    ALTER TABLE idempotency_records DROP CONSTRAINT IF EXISTS ck_srs52_request_hash_format;
    ALTER TABLE idempotency_records ADD CONSTRAINT ck_srs52_request_hash_format
        CHECK (request_hash IS NULL OR request_hash ~ '^[0-9a-f]{64}$');

    ALTER TABLE idempotency_records DROP CONSTRAINT IF EXISTS ck_srs52_import_commit_record;
    ALTER TABLE idempotency_records ADD CONSTRAINT ck_srs52_import_commit_record CHECK (
        action_type <> 'import.commit' OR (
            actor_id IS NOT NULL
            AND request_hash IS NOT NULL
            AND batch_id IS NOT NULL
            AND status = 'SUCCEEDED'
            AND response_payload IS NOT NULL
            AND jsonb_typeof(response_payload) = 'object'
        )
    );

    -- Scope DOC-07 §15. Partial agar baris lama tanpa actor tidak ditolak.
    CREATE UNIQUE INDEX IF NOT EXISTS uq_srs52_idempotency_scope
        ON idempotency_records (actor_id, action_type, idempotency_key)
        WHERE actor_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS ix_srs52_idempotency_batch ON idempotency_records (batch_id);
END;
$idempotency012$;
