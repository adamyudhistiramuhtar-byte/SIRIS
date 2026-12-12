-- Forward-only hardening untuk temuan review idempotency actor_id NULL.
-- 010 yang sudah diterapkan tidak diubah. Constraint baru memakai NOT VALID agar
-- baris historis tidak ditolak; VALIDATE menunggu inventaris data schema owner.

DO $actor_guard$
BEGIN
    IF to_regclass('idempotency_records') IS NULL THEN
        RAISE EXCEPTION 'IDEMPOTENCY_ACTOR_GUARD_TABLE_MISSING' USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'idempotency_records'::regclass
          AND conname = 'ck_idempotency_actor_required'
    ) THEN
        ALTER TABLE idempotency_records
            ADD CONSTRAINT ck_idempotency_actor_required
            CHECK (actor_id IS NOT NULL) NOT VALID;
    END IF;
END
$actor_guard$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_idempotency_actor_action_key_partial
    ON idempotency_records (actor_id, action_type, idempotency_key)
    WHERE actor_id IS NOT NULL;
