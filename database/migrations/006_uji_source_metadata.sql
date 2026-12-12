-- Simpan metadata source fixture secara terpisah dari metadata target batch.
-- Khususnya, warehouse pada fixture adalah anotasi sintetis; target scope berasal
-- dari request yang telah diverifikasi terhadap assignment actor server-side.
ALTER TABLE import_batches
    ADD COLUMN IF NOT EXISTS source_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
