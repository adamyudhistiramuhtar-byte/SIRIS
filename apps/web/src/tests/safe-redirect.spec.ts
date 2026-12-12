import { describe, expect, it } from 'vitest';
import { safeInternalRedirect } from '../shared/navigation/safe-redirect';

describe('safeInternalRedirect', () => {
  it('mempertahankan path internal absolut', () => {
    expect(safeInternalRedirect('/inbound/history?tab=1')).toBe('/inbound/history?tab=1');
    expect(safeInternalRedirect('/')).toBe('/');
  });

  it('menolak URL eksternal dan protocol-relative', () => {
    expect(safeInternalRedirect('https://evil.example')).toBe('/');
    expect(safeInternalRedirect('//evil.example')).toBe('/');
    expect(safeInternalRedirect('/\\evil.example')).toBe('/');
  });

  it('menolak traversal, backslash, dan karakter kontrol', () => {
    expect(safeInternalRedirect('/../secret')).toBe('/');
    expect(safeInternalRedirect('/a/../b')).toBe('/');
    expect(safeInternalRedirect('/a\\b')).toBe('/');
    expect(safeInternalRedirect('/a\nb')).toBe('/');
  });

  it('mengembalikan fallback untuk nilai bukan string atau kosong', () => {
    expect(safeInternalRedirect(undefined)).toBe('/');
    expect(safeInternalRedirect(42)).toBe('/');
    expect(safeInternalRedirect('   ')).toBe('/');
    expect(safeInternalRedirect('inbound')).toBe('/');
  });
});
