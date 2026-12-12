-- Forward-only guard: hentikan instalasi yang mempertahankan bentuk audit_events
-- asing (mis. lineage PR #71) secara diam-diam. Tidak mengubah tabel; hanya
-- memverifikasi kontrak kanonik 008-011 sebelum migrasi berikutnya berjalan.

DO $audit_guard$
DECLARE
    v_missing text[];
    v_id_default text;
BEGIN
    IF to_regclass('audit_events') IS NULL THEN
        RAISE EXCEPTION 'AUDIT_GUARD_TABLE_MISSING' USING ERRCODE = 'P0001';
    END IF;

    SELECT array_agg(expected.name ORDER BY expected.name) INTO v_missing
    FROM (VALUES
        ('id', 'uuid', true),
        ('actor_id', 'uuid', false),
        ('warehouse_id', 'uuid', false),
        ('mode', 'text', false),
        ('batch_id', 'uuid', false),
        ('run_id', 'uuid', false),
        ('evidence_id', 'uuid', false),
        ('action', 'text', true),
        ('outcome', 'text', true),
        ('correlation_id', 'uuid', true),
        ('context_safe', 'jsonb', true),
        ('created_at', 'timestamp with time zone', true),
        ('reason_code', 'text', false)
    ) AS expected(name, type_name, required)
    WHERE NOT EXISTS (
        SELECT 1
        FROM pg_attribute a
        WHERE a.attrelid = 'audit_events'::regclass
          AND a.attname = expected.name
          AND a.attnum > 0
          AND NOT a.attisdropped
          AND format_type(a.atttypid, a.atttypmod) = expected.type_name
          AND (NOT expected.required OR a.attnotnull)
    );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'AUDIT_GUARD_CANONICAL_COLUMNS_MISSING: %', array_to_string(v_missing, ', ')
            USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'audit_events'::regclass
          AND attname = 'source_row_id'
          AND attnum > 0
          AND NOT attisdropped
    ) THEN
        RAISE EXCEPTION 'AUDIT_GUARD_FOREIGN_LINEAGE: source_row_id bukan bagian kontrak 008-011'
            USING ERRCODE = 'P0001';
    END IF;

    SELECT pg_get_expr(d.adbin, d.adrelid) INTO v_id_default
    FROM pg_attrdef d
    JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
    WHERE d.adrelid = 'audit_events'::regclass AND a.attname = 'id';

    IF v_id_default IS NULL OR v_id_default NOT LIKE '%uuid_generate_v4%' THEN
        RAISE EXCEPTION 'AUDIT_GUARD_ID_DEFAULT_MISMATCH: %', coalesce(v_id_default, '<none>')
            USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'audit_events'::regclass
          AND tgname = 'trg_audit_events_append_only'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'AUDIT_GUARD_APPEND_ONLY_TRIGGER_MISSING' USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'audit_events'::regclass
          AND conname = 'audit_events_batch_id_fkey'
    ) THEN
        RAISE EXCEPTION 'AUDIT_GUARD_BATCH_FK_STILL_PRESENT' USING ERRCODE = 'P0001';
    END IF;
END
$audit_guard$;
