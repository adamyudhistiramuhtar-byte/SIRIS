/**
 * Tes pengurai blok OpenAPI DOC-09 pada doc09-schema.ts.
 * Memastikan akhir baris CRLF (checkout Windows dengan autocrlf) diterima
 * dan hasil parse untuk berkas LF tidak berubah.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDoc09OpenApi } from './doc09-schema.js';

const DOC09_URL = new URL('../../../../../development-docs/09_API_SPECIFICATION.md', import.meta.url);
/** Pola sebelum perbaikan CRLF, dipakai sebagai acuan regresi untuk berkas LF. */
const LEGACY_LF_JSON_BLOCK = /```json\n([\s\S]*?)\n```/;

const FIXTURE_LF = [
  '# DOC-09 mini',
  '',
  '```json',
  '{',
  '  "paths": { "/x": { "get": { "x-endpoint-id": "API-00" } } },',
  '  "components": { "schemas": { "Contoh": { "type": "string", "enum": ["A", "B"] } } }',
  '}',
  '```',
  '',
  '```json',
  '{ "bukan": "blok pertama" }',
  '```',
  '',
].join('\n');

describe('parseDoc09OpenApi', () => {
  it('mengurai blok ```json pertama dari fixture LF', () => {
    const openapi = parseDoc09OpenApi(FIXTURE_LF);
    expect(openapi.components.schemas).toEqual({ Contoh: { type: 'string', enum: ['A', 'B'] } });
    expect(openapi.paths['/x'].get['x-endpoint-id']).toBe('API-00');
  });

  it('menerima fixture CRLF dengan hasil yang sama persis dengan LF', () => {
    const fixtureCrlf = FIXTURE_LF.replace(/\n/g, '\r\n');
    expect(fixtureCrlf).toContain('```json\r\n');
    expect(parseDoc09OpenApi(fixtureCrlf)).toEqual(parseDoc09OpenApi(FIXTURE_LF));
  });

  it('tetap melempar DOC09_OPENAPI_NOT_FOUND bila tidak ada blok json', () => {
    expect(() => parseDoc09OpenApi('# tanpa blok\r\n')).toThrow('DOC09_OPENAPI_NOT_FOUND');
  });

  it('hasil parse DOC-09 asli (LF) sama dengan pola lama', () => {
    const text = readFileSync(DOC09_URL, 'utf8');
    // Pola lama hanya menerima LF; normalisasi agar acuan tetap valid pada checkout CRLF.
    const legacy = LEGACY_LF_JSON_BLOCK.exec(text.replace(/\r\n/g, '\n'));
    expect(legacy).not.toBeNull();
    expect(parseDoc09OpenApi(text)).toEqual(JSON.parse(legacy![1]));
  });
});
