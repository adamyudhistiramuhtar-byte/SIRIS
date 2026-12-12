import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { env } from '../../apps/api/src/config/env.js';
import { closeDbPool, getDbPool } from '../../apps/api/src/shared/db/pool.js';
import { TabularSourceAdapter } from '../../apps/api/src/modules/imports/tabular-source-adapter.js';

const enabled = process.env.SIRIS_RUN_PG_IMPORT_TESTS === 'true';
const app = createApp();

function csv(rows: string[][]): Buffer {
  return Buffer.from(rows.map((row) => row.map((cell) => (`"${cell.replace(/"/g, '""')}"`)).join(',')).join('\n') + '\n', 'utf8');
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let k = 0; k < 8; k += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value >>> 0;
  }
  return table;
})();
function crc32(bytes: Buffer): number {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}
function zip(files: Array<[string, Buffer]>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const crc = crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(content.length, 18); local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, content);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8); central.writeUInt16LE(0, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(content.length, 20); central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(nameBytes.length, 28); central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + content.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

function xlsx(rows: string[][]): Buffer {
  const strings: string[] = [];
  const shared = rows.flat().map((value) => {
    const index = strings.push(value) - 1;
    return `<c t="s"><v>${index}</v></c>`;
  });
  const sheetRows = rows.map((row, index) =>
    `<row r="${index + 1}">${row.map((_, column) => shared[index * row.length + column]).join('')}</row>`,
  ).join('');
  return zip([
    ['xl/sharedStrings.xml', Buffer.from(`<sst>${strings.map((value) => `<si><t>${value}</t></si>`).join('')}</sst>`, 'utf8')],
    ['xl/worksheets/sheet1.xml', Buffer.from(`<worksheet><sheetData>${sheetRows}</sheetData></worksheet>`, 'utf8')],
  ]);
}

async function login(): Promise<{ cookie: string; csrf: string }> {
  const response = await request(app).post('/api/v1/auth/login')
    .set('Origin', env.ALLOWED_ORIGIN)
    .send({
      username: process.env.SIRIS_UJI_PURCHASING_USERNAME,
      password: process.env.SIRIS_UJI_PURCHASING_PASSWORD,
    });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  const cookies = response.headers['set-cookie'] as unknown as string[];
  const cookie = cookies.map((item) => item.split(';')[0]).join('; ');
  const csrf = decodeURIComponent(cookie.match(/(?:^|;\s*)siris_csrf=([^;]+)/)?.[1] ?? '');
  return { cookie, csrf };
}

describe.skipIf(!enabled)('Unggah CSV/XLSX UJI dengan validasi tipe, ukuran, dan kolom (PostgreSQL)', () => {
  it('menerima CSV EXPECTED dan menyimpan staging pada database', async () => {
    const pool = getDbPool();
    const warehouse = await pool.query<{ id: string }>(
      `SELECT w.id::text AS id FROM warehouses w
       JOIN user_warehouses uw ON uw.warehouse_id=w.id
       JOIN users u ON u.id=uw.user_id
       WHERE u.username=$1 ORDER BY w.created_at LIMIT 1`, [process.env.SIRIS_UJI_PURCHASING_USERNAME],
    );
    const warehouseId = warehouse.rows[0].id;
    const { cookie, csrf } = await login();
    const metadata = {
      kind: 'EXPECTED', warehouse_id: warehouseId, mode: 'UJI', contract_version: 'proposed-0.1',
      source_name: 'uji-expected.csv', source_reference: `UJI-CSV-${randomUUID().slice(0, 8)}`,
    };
    const content = csv([
      ['source_ref', 'material_code', 'supplier_code', 'uom', 'requested_date', 'expected_quantity'],
      ['UJI-IN-CSV-001', 'UJI-MAT-01', 'UJI-SUP-01', 'KG', '2026-11-10', '10.000000'],
      ['UJI-IN-CSV-002', 'UJI-MAT-02', 'UJI-SUP-01', 'KG', '2026-11-11', '2.000000'],
    ]);
    const response = await request(app).post('/api/v1/imports')
      .set('Cookie', cookie).set('X-CSRF-Token', csrf).set('Origin', env.ALLOWED_ORIGIN)
      .set('Idempotency-Key', randomUUID())
      .field('metadata', JSON.stringify(metadata))
      .attach('file', content, { filename: 'uji-expected.csv', contentType: 'text/csv' });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(response.body.data).toMatchObject({ kind: 'EXPECTED', status: 'STAGED', row_count: 2, source_adapter_version: 'uji-tabular/candidate-0.1' });
    const rows = await pool.query("SELECT row_number FROM staging_rows WHERE batch_id=$1 ORDER BY row_number", [response.body.data.batch_id]);
    expect(rows.rows).toHaveLength(2);
    await closeDbPool();
  }, 30_000);

  it('menolak ekstensi tidak dikenal dan kolom wajib yang hilang', async () => {
    const { cookie, csrf } = await login();
    const pool = getDbPool();
    const warehouse = await pool.query<{ id: string }>(
      `SELECT w.id::text AS id FROM warehouses w
       JOIN user_warehouses uw ON uw.warehouse_id=w.id
       JOIN users u ON u.id=uw.user_id
       WHERE u.username=$1 ORDER BY w.created_at LIMIT 1`, [process.env.SIRIS_UJI_PURCHASING_USERNAME],
    );
    const metadata = {
      kind: 'EXPECTED', warehouse_id: warehouse.rows[0].id, mode: 'UJI', contract_version: 'proposed-0.1',
      source_name: 'uji.txt', source_reference: 'UJI-TXT-001',
    };
    const badType = await request(app).post('/api/v1/imports')
      .set('Cookie', cookie).set('X-CSRF-Token', csrf).set('Origin', env.ALLOWED_ORIGIN)
      .field('metadata', JSON.stringify(metadata))
      .attach('file', Buffer.from('source_ref\nabc\n'), { filename: 'uji.txt', contentType: 'text/plain' });
    expect(badType.status).toBe(400);
    expect(badType.body.error.code).toBe('INVALID_FILE_TYPE');

    const missingColumns = await request(app).post('/api/v1/imports')
      .set('Cookie', cookie).set('X-CSRF-Token', csrf).set('Origin', env.ALLOWED_ORIGIN)
      .field('metadata', JSON.stringify({ ...metadata, source_name: 'uji.csv' }))
      .attach('file', csv([['source_ref'], ['UJI-IN-001']]), { filename: 'uji.csv', contentType: 'text/csv' });
    expect(missingColumns.status, JSON.stringify(missingColumns.body)).toBe(422);
    expect(missingColumns.body.error.code).toBe('INVALID_FILE');
    await closeDbPool();
  }, 30_000);

  it('menolak berkas yang melebihi batas ukuran operasional UJI', async () => {
    const { cookie, csrf } = await login();
    const pool = getDbPool();
    const warehouse = await pool.query<{ id: string }>(
      `SELECT w.id::text AS id FROM warehouses w
       JOIN user_warehouses uw ON uw.warehouse_id=w.id
       JOIN users u ON u.id=uw.user_id
       WHERE u.username=$1 ORDER BY w.created_at LIMIT 1`, [process.env.SIRIS_UJI_PURCHASING_USERNAME],
    );
    const metadata = {
      kind: 'EXPECTED', warehouse_id: warehouse.rows[0].id, mode: 'UJI', contract_version: 'proposed-0.1',
      source_name: 'uji-besar.csv', source_reference: 'UJI-BESAR-001',
    };
    const oversized = Buffer.concat([
      Buffer.from('source_ref,material_code,supplier_code,uom,requested_date,expected_quantity\n', 'utf8'),
      Buffer.alloc(env.SIRIS_UJI_IMPORT_MAX_BYTES + 1, 0x61),
    ]);
    const response = await request(app).post('/api/v1/imports')
      .set('Cookie', cookie).set('X-CSRF-Token', csrf).set('Origin', env.ALLOWED_ORIGIN)
      .field('metadata', JSON.stringify(metadata))
      .attach('file', oversized, { filename: 'uji-besar.csv', contentType: 'text/csv' });
    expect(response.status, JSON.stringify(response.body)).toBe(413);
    await closeDbPool();
  }, 30_000);

  it('menerima XLSX sheet pertama untuk STOCK dengan alias QTY AKHIR', async () => {
    const parsed = new TabularSourceAdapter('STOCK').parse(
      xlsx([['material_code', 'uom', 'QTY AKHIR'], ['UJI-MAT-01', 'KG', '12.500000']]),
      'balance', 'uji-stock.xlsx', 'proposed-0.1', { kind: 'STOCK', warehouse_id: 'x', mode: 'UJI',
        source_name: 'uji-stock.xlsx', source_reference: 'UJI-XLSX-001', contract_version: 'proposed-0.1' },
    );
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].normalized).toMatchObject({ system_quantity: '12.500000', material_code: 'UJI-MAT-01' });
    const bad = (() => {
      try {
        new TabularSourceAdapter('STOCK').parse(
          xlsx([['material_code', 'uom', 'unknown'], ['UJI-MAT-01', 'KG', '12']]),
          'balance', 'uji-stock.xlsx', 'proposed-0.1', { kind: 'STOCK', warehouse_id: 'x', mode: 'UJI',
            source_name: 'uji-stock.xlsx', source_reference: 'UJI-XLSX-002', contract_version: 'proposed-0.1' },
        );
        return null;
      } catch (error) { return error as Error; }
    })();
    expect(bad).toBeInstanceOf(Error);
    await closeDbPool();
  });
});
