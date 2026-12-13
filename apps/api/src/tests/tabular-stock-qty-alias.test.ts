/**
 * SRS-59 (PVT-17, TEMUAN-01): karakterisasi alias kolom QTY pada adapter tabular STOCK.
 *
 * Objek aliases di tabular-source-adapter.ts memetakan QTY AKHIR dan QTY TERSEDIA ke
 * system_quantity yang sama. Tes di file ini HANYA merekam perilaku develop saat ini agar
 * perubahan perilaku terlihat. Tes ini tidak menyatakan perilaku tersebut benar; kebenarannya
 * menunggu keputusan pemilik kontrak impor dan dicatat sebagai temuan di
 * development-docs/QA_SRS-59_ORACLE_INTEGRITAS_IMPOR.md.
 */
import { describe, expect, it } from 'vitest';
import { StageError } from '../modules/imports/staging-contract.js';
import { TabularSourceAdapter } from '../modules/imports/tabular-source-adapter.js';

function parseStockCsv(csv: string) {
  return new TabularSourceAdapter('STOCK').parse(
    Buffer.from(csv, 'utf8'),
    'balance',
    'stok-uji.csv',
    'proposed-0.1',
    { mode: 'UJI' },
  );
}

function stageErrorCode(action: () => unknown): string {
  try {
    action();
    return 'NONE';
  } catch (error) {
    return error instanceof StageError ? error.code : 'NON_STAGE_ERROR';
  }
}

describe('SRS-59 karakterisasi alias QTY pada adapter tabular STOCK (bukan penilaian benar/salah)', () => {
  it('KARAKTERISASI: nilai system_quantity saat kedua kolom ada', () => {
    // Perilaku saat ini: kedua header menjadi system_quantity, header ganda ditolak,
    // sehingga tidak ada nilai system_quantity yang dihasilkan sama sekali.
    const code = stageErrorCode(() => parseStockCsv('material_code,uom,QTY AKHIR,QTY TERSEDIA\nUJI-MAT-01,KG,10,8\n'));

    expect(code).toBe('INVALID_FILE');
  });

  it('KARAKTERISASI: hanya kolom QTY AKHIR dipetakan ke system_quantity', () => {
    const parsed = parseStockCsv('material_code,uom,QTY AKHIR\nUJI-MAT-01,KG,10\n');

    expect(parsed.rows[0]?.normalized).toMatchObject({ system_quantity: '10' });
  });

  it('KARAKTERISASI: hanya kolom QTY TERSEDIA juga dipetakan ke system_quantity', () => {
    const parsed = parseStockCsv('material_code,uom,QTY TERSEDIA\nUJI-MAT-01,KG,8\n');

    expect(parsed.rows[0]?.normalized).toMatchObject({ system_quantity: '8' });
  });
});
