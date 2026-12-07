/**
 * SRS-33: Query interface penelusuran audit proses (UC-15, API-20).
 *
 * Menyediakan filter, pagination keyset, proyeksi aman per role/gudang, dan ringkasan
 * outcome untuk membaca `audit_events`. Slice domain terisolasi: tanpa endpoint HTTP
 * dan tanpa migrasi DB. Access guard bersifat lokal karena modul authorizer bersama
 * belum tersedia pada `develop`.
 *
 * Sumber kontrak:
 * - DOC-09 API-20 `GET /audit` dan skema `AuditEvent`.
 * - DOC-07 tabel `audit_events` (append-only; `context_safe` tanpa secret/raw/storage key).
 * - DOC-05 BR-IMP-04, BR-DAT-01, BR-AUD-01, BR-SEC-01.
 * - DOC-10 SCR-15 (kolom: id, action, outcome, mode, correlation_id, created_at bila tersedia).
 * - DOC-13 PVT-05 (penolakan akses raw/audit), PVT-21, PVT-22 (scope gudang).
 * - DOC-03 UC-15 N1–N5.
 *
 * Batasan eksplisit:
 * - Izin baca audit mengikuti API-20 PROPOSED (Warehouse) dan matriks DOC-05: Management,
 *   Purchasing, dan Production ditolak (UC-15 hanya untuk Warehouse).
 * - Mode hanya UJI: izin ACTUAL belum disetujui.
 * - Pemetaan FAILED → FAILURE/DENIED (CF-07) masih NEEDS REVIEW. Filter outcome hanya menerima
 *   enum baku; nilai lain ditolak sebagai input tidak sah.
 * - `context_safe`, `actor_id`, `batch_id`, `run_id`, `evidence_id` tidak pernah masuk proyeksi.
 */

export type AuditOutcome = 'SUCCESS' | 'FAILURE' | 'CANCELLED' | 'DENIED';
export type AuditMode = 'ACTUAL' | 'UJI';
export type AuditSort = 'source_asc' | 'source_desc';
export type AuditActorRole = 'WAREHOUSE' | 'PURCHASING' | 'PRODUCTION' | 'MANAGEMENT';

export const AUDIT_OUTCOMES: readonly AuditOutcome[] = ['SUCCESS', 'FAILURE', 'CANCELLED', 'DENIED'] as const;

/** Bentuk baris sumber `audit_events` yang perlu ditelusuri. */
export interface AuditEventRecord {
  id: string;
  warehouse_id: string | null;
  mode: AuditMode | null;
  action: string;
  outcome: AuditOutcome;
  correlation_id: string;
  created_at: string;
  /** Kolom yang wajib tidak bocor: disediakan agar redaksi teruji, bukan dikirim. */
  actor_id?: string | null;
  batch_id?: string | null;
  run_id?: string | null;
  evidence_id?: string | null;
  context_safe?: Record<string, unknown>;
}

/** Bentuk response API-20 (`AuditEvent`). */
export interface AuditEvent {
  id: string;
  action: string;
  outcome: AuditOutcome;
  mode: AuditMode | null;
  correlation_id: string;
  created_at?: string;
}

export interface AuditQueryFilter {
  warehouse_id: string;
  mode: AuditMode;
  from?: string | null;
  to?: string | null;
  action?: string | null;
  outcome?: AuditOutcome | null;
  correlation_id?: string | null;
  sort?: AuditSort;
  cursor?: string | null;
  limit?: number | null;
}

export interface AuditActor {
  accountId: string;
  role: AuditActorRole;
  warehouseIds: readonly string[];
  active: boolean;
  sessionRevoked?: boolean;
}

export type AuditAccessCode =
  | 'ALLOWED'
  | 'DENY_NO_ACTOR'
  | 'DENY_INACTIVE'
  | 'DENY_REVOKED'
  | 'DENY_ROLE'
  | 'DENY_WAREHOUSE'
  | 'DENY_MODE';

export interface AuditAccessDecision {
  allowed: boolean;
  code: AuditAccessCode;
}

export interface AuditQueryDiagnostics {
  /** Jumlah event dalam scope gudang dan mode sebelum filter. */
  total_events: number;
  /** Jumlah event yang cocok dengan filter. */
  matched: number;
  /** Jumlah event yang dikembalikan pada halaman ini. */
  returned: number;
  /** Event di luar scope gudang/mode; jumlahnya saja, tanpa identitas (anti bocor). */
  out_of_scope_count: number;
  /** Keputusan terbuka yang memengaruhi aturan audit. */
  pending_decisions: string[];
}

export interface AuditQueryPage {
  items: AuditEvent[];
  next_cursor: string | null;
  diagnostics: AuditQueryDiagnostics;
}

export interface AuditOutcomeSummary {
  total: number;
  SUCCESS: number;
  FAILURE: number;
  CANCELLED: number;
  DENIED: number;
}

export class AuditAccessError extends Error {
  readonly code = 'FORBIDDEN';
  readonly statusCode = 403;

  constructor(readonly decisionCode: AuditAccessCode) {
    super('Akses penelusuran audit ditolak.');
    this.name = 'AuditAccessError';
  }
}

export class InvalidAuditQueryInputError extends Error {
  readonly code = 'INVALID_AUDIT_QUERY_INPUT';

  constructor(readonly field: string, message: string) {
    super(message);
    this.name = 'InvalidAuditQueryInputError';
  }
}

const TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const ALLOWED_ROLES: readonly AuditActorRole[] = ['WAREHOUSE'];
const ALLOWED_MODES: readonly AuditMode[] = ['UJI'];

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  daysInMonth[1] = isLeapYear ? 29 : 28;
  return day <= daysInMonth[month - 1];
}

/** Epoch ms untuk timestamp ISO 8601 ber-offset (dipakai untuk urutan sumber). */
export function parseAuditTimestamp(value: string): number | null {
  const match = TIMESTAMP_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fraction = match[7] ?? '0';
  const tz = match[8];
  const tzSign = match[9];
  const tzHour = match[10] === undefined ? 0 : Number(match[10]);
  const tzMinute = match[11] === undefined ? 0 : Number(match[11]);

  if (!isValidCalendarDate(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  if (tz !== 'Z') {
    if (tzHour > 14 || tzMinute > 59) return null;
    if (tzHour === 14 && tzMinute !== 0) return null;
  } else if (tzSign !== undefined) {
    return null;
  }

  const millis = Number(fraction.padEnd(3, '0'));
  const utcBaseMs = Date.UTC(year, month - 1, day, hour, minute, second, millis);
  if (Number.isNaN(utcBaseMs)) return null;
  const offsetMinutes = tz === 'Z' ? 0 : (tzSign === '-' ? -1 : 1) * (tzHour * 60 + tzMinute);
  return utcBaseMs - offsetMinutes * 60_000;
}

function requireTimestamp(value: string, field: string): number {
  const ms = parseAuditTimestamp(value);
  if (ms === null) {
    throw new InvalidAuditQueryInputError(field, `${field} tidak berupa ISO 8601 ber-offset yang sah.`);
  }
  return ms;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function clampLimit(limit: number | null | undefined): number {
  if (limit === null || limit === undefined) return DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new InvalidAuditQueryInputError('limit', 'limit wajib bilangan bulat 1..100.');
  }
  return Math.min(limit, MAX_LIMIT);
}

function requireNonEmpty(value: string | null | undefined, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new InvalidAuditQueryInputError(field, `${field} wajib berupa string non-kosong.`);
  }
  return value;
}

/** Pemeriksaan akses API-20: role Warehouse, gudang dalam penugasan, mode UJI. */
export function authorizeAuditRead(actor: AuditActor | null, filter: AuditQueryFilter): AuditAccessDecision {
  if (!actor) return { allowed: false, code: 'DENY_NO_ACTOR' };
  if (!actor.active) return { allowed: false, code: 'DENY_INACTIVE' };
  if (actor.sessionRevoked) return { allowed: false, code: 'DENY_REVOKED' };
  if (!ALLOWED_ROLES.includes(actor.role)) return { allowed: false, code: 'DENY_ROLE' };
  if (!ALLOWED_MODES.includes(filter.mode)) return { allowed: false, code: 'DENY_MODE' };
  if (!filter.warehouse_id || !actor.warehouseIds.includes(filter.warehouse_id)) {
    return { allowed: false, code: 'DENY_WAREHOUSE' };
  }
  return { allowed: true, code: 'ALLOWED' };
}

/**
 * Proyeksi aman ke bentuk response API-20.
 * Hanya enam field kontrak yang dikirim; field lain (termasuk `context_safe`,
 * `actor_id`, dan referensi operasi) tidak ikut.
 */
export function projectAuditEvent(record: AuditEventRecord): AuditEvent {
  const projected: AuditEvent = {
    id: requireNonEmpty(record.id, 'id'),
    action: requireNonEmpty(record.action, 'action'),
    outcome: record.outcome,
    mode: record.mode,
    correlation_id: requireNonEmpty(record.correlation_id, 'correlation_id'),
  };
  if (typeof record.created_at === 'string' && parseAuditTimestamp(record.created_at) !== null) {
    projected.created_at = record.created_at;
  }
  return projected;
}

/** Ringkasan outcome untuk satu set event (tanpa mengecualikan outcome apa pun). */
export function summarizeAuditOutcomes(records: readonly AuditEventRecord[]): AuditOutcomeSummary {
  const summary: AuditOutcomeSummary = { total: records.length, SUCCESS: 0, FAILURE: 0, CANCELLED: 0, DENIED: 0 };
  for (const record of records) {
    if (!AUDIT_OUTCOMES.includes(record.outcome)) {
      throw new InvalidAuditQueryInputError('outcome', `outcome ${record.outcome} bukan enum baku.`);
    }
    summary[record.outcome] += 1;
  }
  return summary;
}

interface CursorPayload {
  v: 1;
  s: AuditSort;
  k: [number, string];
}

function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

function decodeCursor(cursor: string, sort: AuditSort): readonly [number, string] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidAuditQueryInputError('cursor', 'cursor tidak dapat dibaca.');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as CursorPayload).v !== 1 ||
    (parsed as CursorPayload).s !== sort ||
    !Array.isArray((parsed as CursorPayload).k) ||
    (parsed as CursorPayload).k.length !== 2 ||
    typeof (parsed as CursorPayload).k[0] !== 'number' ||
    typeof (parsed as CursorPayload).k[1] !== 'string'
  ) {
    throw new InvalidAuditQueryInputError('cursor', 'cursor tidak sesuai format atau arah sort.');
  }
  return (parsed as CursorPayload).k;
}

function compareKey(a: readonly [number, string], b: readonly [number, string]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  return compareStrings(a[1], b[1]);
}

/**
 * Membaca satu halaman event audit.
 *
 * Scope dijaga di backend (BR-SEC-01): hanya event dengan gudang dan mode yang sama
 * dengan filter yang diizinkan; event lain tidak dikirim dan tidak diungkap identitasnya.
 * Urutan sumber mengikuti `created_at` (terbaru sebagai default); cursor keyset.
 */
export function queryAuditEvents(input: {
  actor: AuditActor | null;
  filter: AuditQueryFilter;
  records: readonly AuditEventRecord[];
}): AuditQueryPage {
  const decision = authorizeAuditRead(input.actor, input.filter);
  if (!decision.allowed) throw new AuditAccessError(decision.code);

  const filter = input.filter;
  requireNonEmpty(filter.warehouse_id, 'warehouse_id');
  const sort: AuditSort = filter.sort ?? 'source_desc';
  const limit = clampLimit(filter.limit);
  const fromMs = filter.from ? requireTimestamp(filter.from, 'from') : null;
  const toMs = filter.to ? requireTimestamp(filter.to, 'to') : null;
  if (fromMs !== null && toMs !== null && fromMs > toMs) {
    throw new InvalidAuditQueryInputError('from', 'rentang waktu tidak valid: from lebih besar dari to.');
  }
  if (filter.outcome !== null && filter.outcome !== undefined && !AUDIT_OUTCOMES.includes(filter.outcome)) {
    throw new InvalidAuditQueryInputError('outcome', 'outcome bukan enum SUCCESS/FAILURE/CANCELLED/DENIED.');
  }
  const actionFilter = filter.action ?? null;
  if (actionFilter !== null) requireNonEmpty(actionFilter, 'action');
  const correlationFilter = filter.correlation_id ?? null;
  if (correlationFilter !== null) requireNonEmpty(correlationFilter, 'correlation_id');

  let totalEvents = 0;
  let outOfScope = 0;
  const matched: { record: AuditEventRecord; ms: number }[] = [];

  for (const record of input.records) {
    const inScope = record.warehouse_id === filter.warehouse_id && record.mode === filter.mode;
    if (!inScope) {
      outOfScope += 1;
      continue;
    }
    totalEvents += 1;
    if (filter.outcome && record.outcome !== filter.outcome) continue;
    if (actionFilter && record.action !== actionFilter) continue;
    if (correlationFilter && record.correlation_id !== correlationFilter) continue;
    const ms = requireTimestamp(record.created_at, 'created_at');
    if (fromMs !== null && ms < fromMs) continue;
    if (toMs !== null && ms > toMs) continue;
    matched.push({ record, ms });
  }

  const ordered = matched
    .map(({ record, ms }) => ({ record, ms, key: [ms, record.id] as readonly [number, string] }))
    .sort((a, b) => compareKey(a.key, b.key));
  const sequence = sort === 'source_asc' ? ordered : [...ordered].reverse();

  let page = sequence;
  if (filter.cursor) {
    const cursorKey = decodeCursor(filter.cursor, sort);
    page = sequence.filter((entry) => {
      const comparison = compareKey(entry.key, cursorKey);
      return sort === 'source_asc' ? comparison > 0 : comparison < 0;
    });
  }

  const slice = page.slice(0, limit);
  const hasMore = page.length > limit;
  const nextCursor =
    hasMore && slice.length > 0
      ? encodeCursor({ v: 1, s: sort, k: [...slice[slice.length - 1].key] })
      : null;

  return {
    items: slice.map((entry) => projectAuditEvent(entry.record)),
    next_cursor: nextCursor,
    diagnostics: {
      total_events: totalEvents,
      matched: matched.length,
      returned: slice.length,
      out_of_scope_count: outOfScope,
      pending_decisions: ['CF-07'],
    },
  };
}
