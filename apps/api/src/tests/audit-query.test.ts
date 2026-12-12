import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AuditAccessError,
  InvalidAuditQueryInputError,
  AUDIT_OUTCOMES,
  authorizeAuditRead,
  projectAuditEvent,
  queryAuditEvents,
  summarizeAuditOutcomes,
  type AuditActor,
  type AuditEventRecord,
  type AuditQueryFilter,
} from '../modules/audit/audit-query.js';

const fixture = JSON.parse(
  readFileSync(
    new URL('../../../../database/fixtures/uji/audit.proposed-0.1.json', import.meta.url),
    'utf8',
  ),
) as {
  metadata: { warehouse_id: string; warehouse_id_lain: string; mode: string };
  records: AuditEventRecord[];
  expected: {
    scope_ids_source_desc: string[];
    scope_ids_source_asc: string[];
    total_events: number;
    out_of_scope_count: number;
    outcome_summary: { total: number; SUCCESS: number; FAILURE: number; CANCELLED: number; DENIED: number };
    filter_failure_ids: string[];
    filter_correlation_ids: string[];
    filter_action_ids: string[];
    filter_range_ids: string[];
    forbidden_literals: string[];
  };
};

const WH1 = fixture.metadata.warehouse_id;
const WH2 = fixture.metadata.warehouse_id_lain;

const actor = (overrides: Partial<AuditActor> = {}): AuditActor => ({
  accountId: 'u-warehouse-1',
  role: 'WAREHOUSE',
  warehouseIds: [WH1],
  active: true,
  ...overrides,
});

const filter = (overrides: Partial<AuditQueryFilter> = {}): AuditQueryFilter => ({
  warehouse_id: WH1,
  mode: 'UJI',
  ...overrides,
});

const query = (overrides: Partial<AuditQueryFilter> = {}, who: AuditActor | null = actor()) =>
  queryAuditEvents({ actor: who, filter: filter(overrides), records: fixture.records });

describe('SRS-33 fixture audit.proposed-0.1 (UC-15)', () => {
  it('metadata fixture tetap UJI', () => {
    expect(fixture.metadata.mode).toBe('UJI');
    expect(WH1).not.toBe(WH2);
  });

  it('menyusun daftar urutan terbaru dengan scope dan ringkasan outcome', () => {
    const page = query();
    expect(page.items.map((item) => item.id)).toEqual(fixture.expected.scope_ids_source_desc);
    expect(page.diagnostics.total_events).toBe(fixture.expected.total_events);
    expect(page.diagnostics.matched).toBe(fixture.expected.total_events);
    expect(page.diagnostics.out_of_scope_count).toBe(fixture.expected.out_of_scope_count);
    expect(summarizeAuditOutcomes(fixture.records.filter((r) => r.warehouse_id === WH1 && r.mode === 'UJI'))).toEqual(
      fixture.expected.outcome_summary,
    );
    expect(page.next_cursor).toBeNull();
  });

  it('mendukung sort menaik', () => {
    const page = query({ sort: 'source_asc' });
    expect(page.items.map((item) => item.id)).toEqual(fixture.expected.scope_ids_source_asc);
  });

  it('memfilter action, outcome, correlation_id, dan rentang waktu', () => {
    expect(query({ outcome: 'FAILURE' }).items.map((item) => item.id)).toEqual(fixture.expected.filter_failure_ids);
    expect(query({ correlation_id: '00000000-0000-4000-8000-000000000801', sort: 'source_desc' }).items.map((item) => item.id)).toEqual(
      fixture.expected.filter_correlation_ids,
    );
    expect(query({ action: 'import.commit' }).items.map((item) => item.id)).toEqual(fixture.expected.filter_action_ids);
    expect(query({ from: '2026-11-12T09:00:00+07:00', to: '2026-11-12T10:00:00+07:00' }).items.map((item) => item.id)).toEqual(
      fixture.expected.filter_range_ids,
    );
  });

  it('hasil kosong bukan error', () => {
    const page = query({ outcome: 'SUCCESS', action: 'auth.login' });
    expect(page.items).toEqual([]);
    expect(page.next_cursor).toBeNull();
    expect(page.diagnostics.matched).toBe(0);
  });
});

describe('SRS-33 pagination keyset', () => {
  it('menelusuri seluruh halaman tanpa duplikat (menurun)', () => {
    const first = query({ limit: 2 });
    expect(first.items.map((item) => item.id)).toEqual([
      '00000000-0000-4000-8000-000000000706',
      '00000000-0000-4000-8000-000000000705',
    ]);
    const second = query({ limit: 2, cursor: first.next_cursor });
    const third = query({ limit: 2, cursor: second.next_cursor });
    expect(third.next_cursor).toBeNull();
    const all = [...first.items, ...second.items, ...third.items].map((item) => item.id);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(fixture.expected.scope_ids_source_desc);
  });

  it('menelusuri seluruh halaman tanpa duplikat (menaik)', () => {
    const first = query({ sort: 'source_asc', limit: 4 });
    const second = query({ sort: 'source_asc', limit: 4, cursor: first.next_cursor });
    expect(second.next_cursor).toBeNull();
    expect([...first.items, ...second.items].map((item) => item.id)).toEqual(fixture.expected.scope_ids_source_asc);
  });

  it('menolak cursor rusak atau arah sort berbeda', () => {
    expect(() => query({ cursor: 'bukan-cursor' })).toThrow(InvalidAuditQueryInputError);
    const page = query({ limit: 2 });
    expect(() => query({ sort: 'source_asc', cursor: page.next_cursor })).toThrow(InvalidAuditQueryInputError);
  });

  it('menolak limit di luar batas', () => {
    expect(() => query({ limit: 0 })).toThrow(InvalidAuditQueryInputError);
  });
});

describe('SRS-33 akses dan scope (BR-SEC-01, PVT-05, PVT-22)', () => {
  it('mengizinkan Warehouse pada gudang yang ditugaskan', () => {
    expect(authorizeAuditRead(actor(), filter())).toEqual({ allowed: true, code: 'ALLOWED' });
  });

  it('menolak Management, Purchasing, dan Production', () => {
    expect(authorizeAuditRead(actor({ role: 'MANAGEMENT' }), filter())).toEqual({ allowed: false, code: 'DENY_ROLE' });
    expect(authorizeAuditRead(actor({ role: 'PURCHASING' }), filter())).toEqual({ allowed: false, code: 'DENY_ROLE' });
    expect(authorizeAuditRead(actor({ role: 'PRODUCTION' }), filter())).toEqual({ allowed: false, code: 'DENY_ROLE' });
    expect(() => query({}, actor({ role: 'MANAGEMENT' }))).toThrow(AuditAccessError);
  });

  it('menolak gudang di luar penugasan, mode ACTUAL, dan aktor tidak sah', () => {
    expect(authorizeAuditRead(actor({ warehouseIds: [WH2] }), filter())).toEqual({ allowed: false, code: 'DENY_WAREHOUSE' });
    expect(authorizeAuditRead(actor(), filter({ mode: 'ACTUAL' }))).toEqual({ allowed: false, code: 'DENY_MODE' });
    expect(authorizeAuditRead(null, filter())).toEqual({ allowed: false, code: 'DENY_NO_ACTOR' });
    expect(authorizeAuditRead(actor({ active: false }), filter())).toEqual({ allowed: false, code: 'DENY_INACTIVE' });
    expect(authorizeAuditRead(actor({ sessionRevoked: true }), filter())).toEqual({ allowed: false, code: 'DENY_REVOKED' });
  });

  it('tidak membocorkan event gudang lain atau ACTUAL dalam hasil', () => {
    const page = query();
    const ids = new Set(page.items.map((item) => item.id));
    expect(ids.has('00000000-0000-4000-8000-000000000707')).toBe(false);
    expect(ids.has('00000000-0000-4000-8000-000000000708')).toBe(false);
    expect(ids.has('00000000-0000-4000-8000-000000000709')).toBe(false);
    expect(page.diagnostics.out_of_scope_count).toBe(3);
  });
});

describe('SRS-33 proyeksi aman (BR-AUD-01, BR-IMP-04)', () => {
  it('proyeksi hanya memuat field aman kontrak API-20', () => {
    const projected = projectAuditEvent(fixture.records[0]);
    expect(Object.keys(projected).sort()).toEqual(['action', 'correlation_id', 'created_at', 'id', 'mode', 'outcome']);
  });

  it('tidak ada field privat/storage/raw/secret pada payload halaman', () => {
    const page = query();
    const serialized = JSON.stringify(page);
    for (const forbidden of fixture.expected.forbidden_literals) {
      expect(serialized).not.toContain(forbidden);
    }
    expect(serialized).not.toContain('context_safe');
    expect(serialized).not.toContain('storage_key');
    expect(serialized).not.toContain('raw_payload');
    expect(serialized).not.toContain('session_token');
    expect(serialized).not.toContain('actor_id');
    expect(serialized).not.toContain('batch_id');
    expect(serialized).not.toContain('run_id');
    expect(serialized).not.toContain('evidence_id');
  });

  it('created_at tidak sah tidak ikut diproyeksikan', () => {
    const projected = projectAuditEvent({ ...fixture.records[0], created_at: 'bukan-waktu' });
    expect(Object.keys(projected).sort()).toEqual(['action', 'correlation_id', 'id', 'mode', 'outcome']);
  });
});

describe('SRS-33 validasi input', () => {
  it('menolak outcome yang bukan enum baku (CF-07 masih NEEDS REVIEW)', () => {
    expect(AUDIT_OUTCOMES).toEqual(['SUCCESS', 'FAILURE', 'CANCELLED', 'DENIED']);
    expect(() => query({ outcome: 'FAILED' as never })).toThrow(InvalidAuditQueryInputError);
  });

  it('menolak rentang waktu terbalik dan timestamp tidak sah', () => {
    expect(() => query({ from: '2026-11-13T00:00:00Z', to: '2026-11-12T00:00:00Z' })).toThrow(InvalidAuditQueryInputError);
    expect(() => query({ from: 'bukan-waktu' })).toThrow(InvalidAuditQueryInputError);
  });
});
