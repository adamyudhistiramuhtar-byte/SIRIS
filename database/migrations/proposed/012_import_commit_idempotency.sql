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
--
-- Deteksi schema drift (review SRS-52 Fase B, 8 Des 2026):
--   * Tabel dicari HANYA di current_schema(), bukan lewat search_path, agar schema
--     uji yang belum lengkap tidak diam-diam memakai tabel di public.
--   * Kolom 001 yang dipakai adapter diperiksa nama DAN tipenya.
--   * UNIQUE global 001 (idempotency_records_idempotency_key_key) wajib ada dengan
--     definisi persis; hilang/berubah = drift, migrasi berhenti.
--   * Saat reapply, kolom request_hash/batch_id wajib nullable tanpa default.
--   * CREATE INDEX IF NOT EXISTS melewati relasi bernama sama apa pun bentuknya,
--     sehingga setiap index diperiksa strukturnya setelah dibuat: tabel, unik/tidak,
--     metode btree, urutan kolom, predicate, tanpa expression/INCLUDE/opsi urutan/
--     opclass atau collation non-default, valid. Index bernama sama tetapi berbeda
--     definisi menghentikan migrasi (IDEMPOTENCY012_INDEX_DRIFT) dan seluruh
--     perubahan blok ini dibatalkan.
-- Kode error konstan: IDEMPOTENCY012_BASE_SCHEMA_MISSING, _UNKNOWN_TABLE_SHAPE,
-- _GLOBAL_UNIQUE_DRIFT, _LEGACY_IMPORT_ROWS_REVIEW_REQUIRED, _INDEX_DRIFT.
-- Baseline PostgreSQL 16.6 (pg_index.indnullsnotdistinct memerlukan PostgreSQL 15+).
-- ============================================================================

DO $idempotency012$
DECLARE
    v_table regclass := to_regclass(format('%I.idempotency_records', current_schema()));
    v_namespace oid;
    v_missing text[];
    v_index record;
BEGIN
    IF v_table IS NULL OR to_regclass(format('%I.import_batches', current_schema())) IS NULL THEN
        RAISE EXCEPTION 'IDEMPOTENCY012_BASE_SCHEMA_MISSING' USING ERRCODE = 'P0001';
    END IF;
    SELECT relnamespace INTO v_namespace FROM pg_class WHERE oid = v_table;

    -- Kolom 001 yang dipakai adapter harus ada dengan tipe persis (DOC-07 §15 / 001).
    SELECT array_agg(expected.name ORDER BY expected.name) INTO v_missing
    FROM (VALUES ('idempotency_key', 'character varying(128)'), ('actor_id', 'uuid'),
                 ('action_type', 'character varying(64)'), ('status', 'character varying(32)'),
                 ('response_payload', 'jsonb'), ('created_at', 'timestamp with time zone'),
                 ('expires_at', 'timestamp with time zone')) AS expected(name, type_name)
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = v_table AND a.attname = expected.name AND a.attnum > 0 AND NOT a.attisdropped
          AND format_type(a.atttypid, a.atttypmod) = expected.type_name
    );
    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'IDEMPOTENCY012_UNKNOWN_TABLE_SHAPE' USING ERRCODE = 'P0001';
    END IF;

    -- UNIQUE global 001 dipertahankan (fail-closed) dan dipakai adapter untuk memetakan 23505.
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        WHERE c.conrelid = v_table AND c.conname = 'idempotency_records_idempotency_key_key'
          AND c.contype = 'u' AND pg_get_constraintdef(c.oid) = 'UNIQUE (idempotency_key)'
    ) THEN
        RAISE EXCEPTION 'IDEMPOTENCY012_GLOBAL_UNIQUE_DRIFT' USING ERRCODE = 'P0001';
    END IF;

    LOCK TABLE idempotency_records IN ACCESS EXCLUSIVE MODE;

    -- Kolom yang sudah ada (reapply) wajib bertipe sama, nullable, tanpa default.
    IF EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = v_table AND a.attnum > 0 AND NOT a.attisdropped
          AND a.attname IN ('request_hash', 'batch_id')
          AND (a.attnotnull OR a.atthasdef
            OR (a.attname = 'request_hash' AND format_type(a.atttypid, a.atttypmod) <> 'character varying(64)')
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

    -- IF NOT EXISTS tidak memeriksa definisi: verifikasi struktur setiap index.
    FOR v_index IN
        SELECT * FROM (VALUES
            ('uq_srs52_idempotency_scope', true, ARRAY['actor_id', 'action_type', 'idempotency_key'], '(actor_id IS NOT NULL)'),
            ('ix_srs52_idempotency_batch', false, ARRAY['batch_id'], NULL::text)
        ) AS expected(name, is_unique, columns, predicate)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_class c
            JOIN pg_index i ON i.indexrelid = c.oid
            JOIN pg_am am ON am.oid = c.relam
            WHERE c.relname = v_index.name AND c.relnamespace = v_namespace AND c.relkind = 'i'
              AND i.indrelid = v_table
              AND i.indisunique = v_index.is_unique
              AND NOT i.indisprimary AND NOT i.indisexclusion AND NOT i.indnullsnotdistinct
              AND i.indisvalid AND i.indisready AND i.indimmediate
              AND am.amname = 'btree'
              AND c.reloptions IS NULL
              AND i.indexprs IS NULL
              AND i.indnatts = cardinality(v_index.columns) AND i.indnkeyatts = cardinality(v_index.columns)
              AND pg_get_expr(i.indpred, i.indrelid) IS NOT DISTINCT FROM v_index.predicate
              AND ARRAY(
                    SELECT a.attname::text
                    FROM unnest(i.indkey::int2[]) WITH ORDINALITY AS k(attnum, ord)
                    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
                    ORDER BY k.ord
                  ) = v_index.columns
              AND NOT EXISTS (SELECT 1 FROM unnest(i.indoption::int2[]) AS o(flag) WHERE o.flag <> 0)
              AND NOT EXISTS (
                    SELECT 1 FROM unnest(i.indclass::oid[]) AS oc(opclass)
                    JOIN pg_opclass op ON op.oid = oc.opclass
                    WHERE NOT op.opcdefault
                  )
              AND NOT EXISTS (
                    SELECT 1
                    FROM unnest(i.indcollation::oid[]) WITH ORDINALITY AS ic(collation_oid, ord)
                    JOIN unnest(i.indkey::int2[]) WITH ORDINALITY AS k(attnum, ord) ON k.ord = ic.ord
                    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
                    WHERE ic.collation_oid <> a.attcollation
                  )
        ) THEN
            RAISE EXCEPTION 'IDEMPOTENCY012_INDEX_DRIFT' USING ERRCODE = 'P0001';
        END IF;
    END LOOP;
END;
$idempotency012$;
