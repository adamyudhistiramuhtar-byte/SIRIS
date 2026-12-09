-- PROPOSED / TIDAK DITERAPKAN — forward-only reconciliation untuk API-01.
-- File ini sengaja berada di folder proposed/: scripts/migrate.mjs hanya
-- membaca berkas top-level ^\d{3}_.+\.sql, sehingga tidak dijalankan otomatis.
-- Tidak mengubah 001-010, tidak menghapus data, tidak mereset database.
--
-- Tujuan: menyelaraskan konsekuensi 010 (scope actor+action+key) dengan
-- asumsi proposed/012 PR #71 (partial index) tanpa mengembalikan UNIQUE global
-- dari 001 yang sudah dihapus 010 dan bertentangan dengan kontrak API-01.

DO $reconcile$
BEGIN
    IF to_regclass('idempotency_records') IS NULL THEN
        RAISE EXCEPTION '011: tabel idempotency_records tidak ditemukan.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'idempotency_records'::regclass
          AND conname = 'uq_idempotency_actor_action_key'
          AND contype = 'u'
    ) THEN
        RAISE EXCEPTION '011: constraint uq_idempotency_actor_action_key (dari 010) belum ada.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'idempotency_records'::regclass
          AND contype = 'u'
          AND conname = 'idempotency_records_idempotency_key_key'
    ) THEN
        RAISE EXCEPTION '011: UNIQUE global 001 masih ada; kontrak API-01 mensyaratkan scope actor+action.';
    END IF;
END
$reconcile$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_idempotency_actor_action_key_partial
    ON idempotency_records (actor_id, action_type, idempotency_key)
    WHERE actor_id IS NOT NULL;

-- Catatan untuk PM/schema owner #22: proposed/012 tidak boleh diterapkan apa adanya.
-- Perlu ditulis ulang: hilangkan keharusan UNIQUE global, selaraskan status
-- COMPLETED/IN_PROGRESS dengan SUCCEEDED, dan tambahkan request_hash/batch_id
-- melalui migrasi forward-only terpisah setelah keputusan.
