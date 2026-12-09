-- SRS-52 / PM decision: scope idempotency key actor-scoped.
-- Forward-only migration baru. Tidak menyentuh 001-009 yang sudah diterapkan.

DO $migration$
DECLARE
    v_constraint record;
BEGIN
    IF to_regclass('idempotency_records') IS NULL THEN
        RAISE EXCEPTION 'SRS-52/010: tabel idempotency_records tidak ditemukan; jalankan migrasi 001 terlebih dahulu.';
    END IF;
    LOCK TABLE idempotency_records IN ACCESS EXCLUSIVE MODE;
    FOR v_constraint IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'idempotency_records'::regclass
          AND contype = 'u'
    LOOP
        EXECUTE format('ALTER TABLE idempotency_records DROP CONSTRAINT %I', v_constraint.conname);
    END LOOP;
END
$migration$;

ALTER TABLE idempotency_records
    ADD CONSTRAINT uq_idempotency_actor_action_key
    UNIQUE (actor_id, action_type, idempotency_key);
