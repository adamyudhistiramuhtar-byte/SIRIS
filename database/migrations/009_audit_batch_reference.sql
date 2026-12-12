-- Pertahankan event append-only ketika batch UJI dibersihkan pada environment lokal.
-- Identitas batch tetap tercatat sebagai referensi UUID, tanpa FK yang memutasi event.
ALTER TABLE audit_events
    DROP CONSTRAINT IF EXISTS audit_events_batch_id_fkey;
