-- Simpan identitas validator yang menunjuk SHA sumber lengkap.
ALTER TABLE import_batches
    ALTER COLUMN validation_version TYPE VARCHAR(128);
