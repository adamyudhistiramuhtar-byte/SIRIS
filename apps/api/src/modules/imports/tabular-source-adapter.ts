import { inflateRawSync } from 'node:zlib';
import { StageError, type ImportKind, type NormalizedSourceRow } from './staging-contract.js';
import { normalizedRowSchemas } from './fixture-source-adapter.js';

export interface ParsedTabular {
  kind: ImportKind;
  source_adapter_version: string;
  contract_version: string;
  metadata: Record<string, unknown>;
  rows: NormalizedSourceRow[];
}

/** Header CANDIDATE UJI: nama field normalized dan alias sumber yang sudah diketahui. */
const aliases: Record<string, string> = {
  'QTY AKHIR': 'system_quantity',
  'QTY TERSEDIA': 'system_quantity',
};

const requiredColumns: Record<ImportKind, readonly string[]> = {
  EXPECTED: ['source_ref', 'material_code', 'supplier_code', 'uom', 'requested_date', 'expected_quantity'],
  COMMITMENT: ['inbound_source_ref', 'event_ref', 'event_type', 'promised_date', 'event_at'],
  RECEIVING: ['inbound_source_ref', 'event_ref', 'received_quantity', 'uom', 'received_at', 'is_closing', 'closing_reference'],
  STOCK: ['material_code', 'uom', 'system_quantity'],
  COUNT: ['material_code', 'uom', 'is_counted', 'physical_quantity'],
};

function decodeXml(value: string): string {
  return value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&');
}

const MAX_ZIP_ENTRIES = 100;
const MAX_ENTRY_UNCOMPRESSED_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 32 * 1024 * 1024;
const MAX_TABULAR_ROWS = Number(process.env.IMPORT_MAX_ROWS ?? 10_000);
const MAX_TABULAR_COLUMNS = Number(process.env.IMPORT_MAX_COLUMNS ?? 100);

function parseCsv(bytes: Buffer): string[][] {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  if (text.includes('\0')) throw new StageError('INVALID_FILE');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') { field += '"'; index += 1; }
        else quoted = false;
      } else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
      if (row.length > MAX_TABULAR_COLUMNS) throw new StageError('INVALID_FILE');
    } else if (char === '\n') {
      row.push(field);
      if (row.length > MAX_TABULAR_COLUMNS) throw new StageError('INVALID_FILE');
      rows.push(row);
      if (rows.length > MAX_TABULAR_ROWS + 1) throw new StageError('INVALID_FILE');
      row = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  if (quoted) throw new StageError('INVALID_FILE');
  if (field || row.length) {
    row.push(field);
    if (row.length > MAX_TABULAR_COLUMNS) throw new StageError('INVALID_FILE');
    rows.push(row);
    if (rows.length > MAX_TABULAR_ROWS + 1) throw new StageError('INVALID_FILE');
  }
  return rows.filter((item) => item.some((cell) => cell.trim() !== ''));
}

function zipEntries(bytes: Buffer): Map<string, Buffer> {
  if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) {
    throw new StageError('INVALID_FILE');
  }
  let eocd = -1;
  for (let index = bytes.length - 22; index >= 0; index -= 1) {
    if (bytes.readUInt32LE(index) === 0x06054b50) { eocd = index; break; }
  }
  if (eocd < 0) throw new StageError('INVALID_FILE');
  const count = bytes.readUInt16LE(eocd + 10);
  if (count === 0 || count > MAX_ZIP_ENTRIES) throw new StageError('INVALID_FILE');
  let pointer = bytes.readUInt32LE(eocd + 16);
  let totalSize = 0;
  const entries = new Map<string, Buffer>();
  for (let item = 0; item < count; item += 1) {
    if (pointer + 46 > bytes.length || bytes.readUInt32LE(pointer) !== 0x02014b50) throw new StageError('INVALID_FILE');
    const method = bytes.readUInt16LE(pointer + 10);
    const compressedSize = bytes.readUInt32LE(pointer + 20);
    const uncompressedSize = bytes.readUInt32LE(pointer + 24);
    if (uncompressedSize > MAX_ENTRY_UNCOMPRESSED_BYTES) throw new StageError('INVALID_FILE');
    const nameLength = bytes.readUInt16LE(pointer + 28);
    const extraLength = bytes.readUInt16LE(pointer + 30);
    const commentLength = bytes.readUInt16LE(pointer + 32);
    const localOffset = bytes.readUInt32LE(pointer + 42);
    const name = bytes.subarray(pointer + 46, pointer + 46 + nameLength).toString('utf8');
    if (localOffset + 30 > bytes.length || bytes.readUInt32LE(localOffset) !== 0x04034b50) throw new StageError('INVALID_FILE');
    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    if (start + compressedSize > bytes.length) throw new StageError('INVALID_FILE');
    const raw = bytes.subarray(start, start + compressedSize);
    let content: Buffer;
    try {
      content = method === 8
        ? inflateRawSync(raw, { maxOutputLength: MAX_ENTRY_UNCOMPRESSED_BYTES })
        : method === 0
          ? Buffer.from(raw)
          : Buffer.alloc(0);
    } catch {
      throw new StageError('INVALID_FILE');
    }
    if (method !== 0 && method !== 8) throw new StageError('INVALID_FILE');
    totalSize += content.length;
    if (totalSize > MAX_TOTAL_UNCOMPRESSED_BYTES) throw new StageError('INVALID_FILE');
    entries.set(name, content);
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function columnIndex(reference: string): number {
  const letters = (reference.match(/^[A-Z]+/) ?? [''])[0];
  let index = 0;
  for (const char of letters) index = index * 26 + (char.charCodeAt(0) - 64);
  return index - 1;
}

function parseXlsx(bytes: Buffer): string[][] {
  const entries = zipEntries(bytes);
  const shared = entries.get('xl/sharedStrings.xml')?.toString('utf8') ?? '';
  const strings = [...shared.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) =>
    decodeXml([...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((item) => item[1]).join('')),
  );
  const sheet = entries.get('xl/worksheets/sheet1.xml');
  if (!sheet) throw new StageError('INVALID_FILE');
  const rows: string[][] = [];
  for (const rowMatch of sheet.toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    let nextColumn = 0;
    for (const cell of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g)) {
      const attrs = cell[1] ?? cell[3] ?? '';
      const body = cell[2] ?? '';
      const reference = (attrs.match(/r="([A-Z]+\d+)"/) ?? [])[1] ?? '';
      const index = reference ? columnIndex(reference) : nextColumn;
      nextColumn = index + 1;
      const type = (attrs.match(/t="([^"]+)"/) ?? [])[1] ?? 'n';
      let value = '';
      if (type === 'inlineStr') value = decodeXml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((item) => item[1]).join(''));
      else {
        const raw = (body.match(/<v>([\s\S]*?)<\/v>/) ?? [])[1] ?? '';
        value = type === 's' ? (strings[Number(raw)] ?? '') : decodeXml(raw);
      }
      cells[index] = value;
    }
    while (cells.length && (cells[cells.length - 1] ?? '') === '') cells.pop();
    rows.push(cells.map((cell) => cell ?? ''));
  }
  return rows.filter((item) => item.some((cell) => cell.trim() !== ''));
}

function booleanOf(value: string): boolean | null {
  const normalized = value.trim().toUpperCase();
  if (['TRUE', '1', 'YA', 'YES'].includes(normalized)) return true;
  if (['FALSE', '0', 'TIDAK', 'NO'].includes(normalized)) return false;
  return null;
}

function cellValue(column: string, value: string): unknown {
  if (['is_closing', 'is_counted'].includes(column)) {
    const parsed = booleanOf(value);
    if (parsed === null) throw new StageError('INVALID_FILE');
    return parsed;
  }
  if (column === 'closing_reference' || column === 'physical_quantity') {
    return value.trim() === '' || value.trim().toUpperCase() === 'NULL' ? null : value.trim();
  }
  return value.trim();
}

/** Adapter CANDIDATE UJI untuk berkas CSV UTF-8 dan XLSX (sheet pertama). */
export class TabularSourceAdapter {
  readonly version = 'uji-tabular/candidate-0.1';
  constructor(readonly kind: ImportKind) {}

  parse(bytes: Buffer, component: string, fileName: string, contractVersion: string, metadata: Record<string, unknown>): ParsedTabular {
    const lower = fileName.toLowerCase();
    let table: string[][];
    if (lower.endsWith('.csv')) table = parseCsv(bytes);
    else if (lower.endsWith('.xlsx')) {
      if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) throw new StageError('INVALID_FILE');
      table = parseXlsx(bytes);
    } else throw new StageError('INVALID_FILE');
    const header = table[0]?.map((item) => aliases[item.trim()] ?? item.trim()) ?? [];
    const expected = requiredColumns[this.kind];
    const missing = expected.filter((column) => !header.includes(column));
    if (missing.length > 0 || new Set(header).size !== header.length) throw new StageError('INVALID_FILE');
    const rows = table.slice(1).map((cells, index): NormalizedSourceRow => {
      const normalized: Record<string, unknown> = {};
      for (const column of header) normalized[column] = cellValue(column, cells[header.indexOf(column)] ?? '');
      const parsed = normalizedRowSchemas[this.kind].safeParse(normalized);
      if (!parsed.success) throw new StageError('INVALID_FILE');
      return { row_number: index + 1, component, raw: { header, cells }, normalized: parsed.data };
    });
    if (rows.length === 0) throw new StageError('INVALID_FILE');
    return {
      kind: this.kind,
      source_adapter_version: this.version,
      contract_version: contractVersion,
      metadata: { ...metadata, source_adapter_version: this.version, data_status: 'CANDIDATE' },
      rows,
    };
  }
}
