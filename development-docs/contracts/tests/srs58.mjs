// Jalankan dengan Node 22, Ajv 8 dan ajv-formats 3 di lingkungan validator.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const openapi = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../SRS-58-openapi.proposed-0.1.json'), 'utf8'),
);
const matrix = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../SRS-58-field-matrix.proposed-0.1.json'), 'utf8'),
);
const schemas = openapi.components.schemas;
const ajv = new Ajv({ strict: false });
addFormats(ajv);
ajv.addFormat('binary', true); // OpenAPI memakai format binary pada bagian multipart.
const id = '00000000-0000-4000-8000-000000000001';

test('DOC-09, katalog field, dan snapshot OpenAPI menyajikan kontrak yang sama', () => {
  const doc = fs.readFileSync(path.join(__dirname, '../../09_API_SPECIFICATION.md'), 'utf8');
  const embedded = doc.split('```json\n')[1].split('\n```')[0];
  assert.deepEqual(JSON.parse(embedded), openapi);
  assert.deepEqual(matrix.dto_fields, schemas);
  const methods = Object.values(openapi.paths).flatMap(Object.values);
  assert.equal(methods.length, 22);
  assert.equal(new Set(methods.map((method) => method.operationId)).size, 22);
  assert.equal(new Set(matrix.operations.map((op) => op.id)).size, 22);
  for (const op of matrix.operations) {
    const method = openapi.paths[op.path][op.method.toLowerCase()];
    assert.equal(op.id, method['x-endpoint-id']);
    assert.deepEqual(op.responses, method.responses);
    assert.deepEqual(op.request, method.requestBody ?? null);
  }
});

for (const [schemaName, payload] of Object.entries({
  EvidenceRequest: { file: 'uji' },
  EvidenceMetadata: { evidence_id: id, file_name: 'uji.png', size_bytes: 12, media_type: 'image/png' },
})) {
  const validate = ajv.compile(schemas[schemaName]);
  for (const [label, target, valid] of [
    ['snapshot saja', { stock_snapshot_id: id }, true],
    ['count saja', { count_session_id: id }, true],
    ['sisi lain null', { count_session_id: id, stock_snapshot_id: null }, true],
    ['dua UUID', { stock_snapshot_id: id, count_session_id: id }, false],
    ['dua null', { stock_snapshot_id: null, count_session_id: null }, false],
    ['tanpa target', {}, false],
    ['UUID tidak valid', { stock_snapshot_id: 'bukan-uuid' }, false],
    ['target legacy', { stock_line_id: id }, false],
  ]) {
    test(schemaName + ' D-03 ' + label, () => assert.equal(validate({ ...payload, ...target }), valid));
  }
}

const validateMetric = ajv.compile(schemas.InventoryMetric);
const scope = { run_ids: [id], excluded_count: 0, reason: null };
const variance = { ...scope, metric_code: 'I-VAR', material_id: id, value: '-1.250000' };
const ratio = { ...scope, metric_code: 'I-EXACT', numerator: 1, denominator: 2, value: 50 };
for (const [label, item, valid] of [
  ['I-VAR desimal per material', variance, true],
  ['I-VAR tanpa konteks run', { ...variance, run_ids: [] }, false],
  ['I-VAR menolak denominator', { ...variance, denominator: 1 }, false],
  ['I-VAR menolak floating point', { ...variance, value: -1.25 }, false],
  ['I-EXACT berpasangan', ratio, true],
  ['I-COVER tanpa denominator', { ...ratio, metric_code: 'I-COVER', numerator: 0, denominator: 0, value: null }, true],
  ['denominator nol menolak nol persen', { ...ratio, numerator: 0, denominator: 0, value: 0 }, false],
]) {
  test(label, () => assert.equal(validateMetric(item), valid));
}

test('HTTP 410 untuk preview kedaluwarsa dicatat terpisah dari konflik 409', () => {
  const responses = openapi.paths['/imports/{batch_id}/commit'].post.responses;
  assert.match(responses['410'].description, /PREVIEW_EXPIRED/);
  assert.ok(responses['409']);
});
