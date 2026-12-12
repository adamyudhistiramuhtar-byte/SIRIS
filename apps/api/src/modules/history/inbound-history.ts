/**
 * SRS-23: Menelusuri urutan riwayat inbound (UC-07).
 *
 * Menyusun timeline dari referensi inbound, histori commitment (INITIAL/CHANGE), dan
 * receiving (parsial/final) dalam urutan sumber, lengkap dengan lineage `source_row_id`.
 * Menyediakan pagination keyset (cursor opaque), filter (gudang, mode, rentang waktu,
 * inbound), serta pemeriksaan akses sebelum query produksi digabungkan.
 *
 * Slice domain terisolasi: tanpa endpoint HTTP dan tanpa migrasi DB. Access guard bersifat
 * lokal karena modul authorizer bersama belum tersedia pada `develop`; kontrak role mengikuti
 * API-09 (PROPOSED: Purchasing, Warehouse).
 *
 * Sumber kontrak:
 * - DOC-09 API-09 `GET /inbound/history` dan skema `InboundHistoryEvent`.
 * - DOC-05 BR-DAT-01, BR-INB-01, BR-INB-02, BR-INB-03, BR-SEC-01.
 * - DOC-07 `inbound_references`, `commitment_events`, `receiving_events`.
 * - DOC-13 PVT-16 (requested date tetap; INITIAL dan CHANGE tersedia).
 */

export type HistoryEventType = 'INITIAL' | 'CHANGE' | 'RECEIVING';
export type HistoryMode = 'ACTUAL' | 'UJI';
export type HistorySort = 'source_asc' | 'source_desc';
export type HistoryRole = 'PURCHASING' | 'WAREHOUSE' | 'PRODUCTION' | 'MANAGEMENT';

export interface InboundReferenceInput {
  inbound_id: string;
  warehouse_id: string;
  mode: HistoryMode;
  source_ref: string;
  requested_date: string;
  expected_quantity: string;
  uom: string;
  source_row_id: string;
}

export interface CommitmentHistoryInput {
  inbound_id: string;
  event_ref: string;
  event_type: 'INITIAL' | 'CHANGE';
  promised_date: string;
  event_at: string;
  source_row_id: string;
}

export interface ReceivingHistoryInput {
  inbound_id: string;
  event_ref: string;
  received_quantity: string;
  received_at: string;
  is_closing: boolean;
  closing_reference: string | null;
  source_row_id: string;
}

/** Bentuk item API-09 (DOC-09 `InboundHistoryEvent`). */
export interface InboundHistoryEvent {
  inbound_id: string;
  event_type: HistoryEventType;
  promised_date?: string;
  received_quantity?: string;
  received_at?: string;
  is_closing?: boolean;
  source_row_id: string;
}

export interface InboundHistoryFilter {
  warehouse_id: string;
  mode: HistoryMode;
  from?: string | null;
  to?: string | null;
  inbound_id?: string | null;
  sort?: HistorySort;
  cursor?: string | null;
  limit?: number | null;
}

export interface HistoryActor {
  accountId: string;
  role: HistoryRole;
  warehouseIds: readonly string[];
  active: boolean;
  sessionRevoked?: boolean;
}

export type HistoryAccessCode =
  | 'ALLOWED'
  | 'DENY_NO_ACTOR'
  | 'DENY_INACTIVE'
  | 'DENY_REVOKED'
  | 'DENY_ROLE'
  | 'DENY_WAREHOUSE'
  | 'DENY_MODE';

export interface HistoryAccessDecision {
  allowed: boolean;
  code: HistoryAccessCode;
}

export interface InboundHistoryDiagnostics {
  total_events: number;
  returned: number;
  /** event_ref yang tidak menunjuk referensi inbound pada scope filter. */
  orphan_event_refs: string[];
}

export interface InboundHistoryPage {
  items: InboundHistoryEvent[];
  next_cursor: string | null;
  diagnostics: InboundHistoryDiagnostics;
}

export interface InboundReferenceSummary {
  inbound_id: string;
  source_ref: string;
  requested_date: string;
  expected_quantity: string;
  uom: string;
}

export class InboundHistoryAccessError extends Error {
  readonly code = 'FORBIDDEN';
  readonly statusCode = 403;

  constructor(readonly decisionCode: HistoryAccessCode) {
    super('Akses riwayat inbound ditolak.');
    this.name = 'InboundHistoryAccessError';
  }
}

export class InvalidInboundHistoryInputError extends Error {
  readonly code = 'INVALID_INBOUND_HISTORY_INPUT';

  constructor(readonly field: string, message: string) {
    super(message);
    this.name = 'InvalidInboundHistoryInputError';
  }
}

const TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const ALLOWED_ROLES: readonly HistoryRole[] = ['PURCHASING', 'WAREHOUSE'];
const ALLOWED_MODES: readonly HistoryMode[] = ['UJI'];

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  daysInMonth[1] = isLeapYear ? 29 : 28;
  return day <= daysInMonth[month - 1];
}

/** Epoch ms untuk timestamp ISO 8601 ber-offset (dipakai untuk urutan sumber). */
export function parseHistoryTimestamp(value: string): number | null {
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
  const ms = parseHistoryTimestamp(value);
  if (ms === null) {
    throw new InvalidInboundHistoryInputError(field, `${field} tidak berupa ISO 8601 ber-offset yang sah.`);
  }
  return ms;
}

function requireNonEmpty(value: string, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new InvalidInboundHistoryInputError(field, `${field} wajib berupa string non-kosong.`);
  }
  return value;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

interface TimelineEntry {
  event: InboundHistoryEvent;
  eventRef: string;
  occurredEpochMs: number;
  sortKey: readonly [number, string, string];
}

function compareSortKey(a: readonly [number, string, string], b: readonly [number, string, string]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  const byType = compareStrings(a[1], b[1]);
  if (byType !== 0) return byType;
  return compareStrings(a[2], b[2]);
}

function buildSortKey(entry: TimelineEntry): readonly [number, string, string] {
  return [entry.occurredEpochMs, entry.event.event_type, entry.eventRef];
}

interface CursorPayload {
  v: 1;
  s: HistorySort;
  k: [number, string, string];
}

function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

function decodeCursor(cursor: string, sort: HistorySort): readonly [number, string, string] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidInboundHistoryInputError('cursor', 'cursor tidak dapat dibaca.');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as CursorPayload).v !== 1 ||
    (parsed as CursorPayload).s !== sort ||
    !Array.isArray((parsed as CursorPayload).k) ||
    (parsed as CursorPayload).k.length !== 3 ||
    typeof (parsed as CursorPayload).k[0] !== 'number' ||
    typeof (parsed as CursorPayload).k[1] !== 'string' ||
    typeof (parsed as CursorPayload).k[2] !== 'string'
  ) {
    throw new InvalidInboundHistoryInputError('cursor', 'cursor tidak sesuai format atau arah sort.');
  }
  return (parsed as CursorPayload).k;
}

/** Pemeriksaan akses API-09: role Purchasing/Warehouse, gudang dalam penugasan, mode UJI. */
export function authorizeInboundHistory(actor: HistoryActor | null, filter: InboundHistoryFilter): HistoryAccessDecision {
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

/** Ringkasan referensi inbound; requested_date tidak berubah oleh event janji (BR-INB-01). */
export function getInboundReferenceSummary(reference: InboundReferenceInput): InboundReferenceSummary {
  return {
    inbound_id: requireNonEmpty(reference.inbound_id, 'inbound_id'),
    source_ref: requireNonEmpty(reference.source_ref, 'source_ref'),
    requested_date: requireNonEmpty(reference.requested_date, 'requested_date'),
    expected_quantity: requireNonEmpty(reference.expected_quantity, 'expected_quantity'),
    uom: requireNonEmpty(reference.uom, 'uom'),
  };
}

function toCommitmentEntry(event: CommitmentHistoryInput): TimelineEntry {
  const occurredEpochMs = requireTimestamp(event.event_at, 'commitment_events.event_at');
  const timelineEvent: InboundHistoryEvent = {
    inbound_id: requireNonEmpty(event.inbound_id, 'commitment_events.inbound_id'),
    event_type: event.event_type,
    promised_date: requireNonEmpty(event.promised_date, 'commitment_events.promised_date'),
    source_row_id: requireNonEmpty(event.source_row_id, 'commitment_events.source_row_id'),
  };
  const entry: TimelineEntry = {
    event: timelineEvent,
    eventRef: requireNonEmpty(event.event_ref, 'commitment_events.event_ref'),
    occurredEpochMs,
    sortKey: [occurredEpochMs, timelineEvent.event_type, event.event_ref],
  };
  return entry;
}

function toReceivingEntry(event: ReceivingHistoryInput): TimelineEntry {
  const occurredEpochMs = requireTimestamp(event.received_at, 'receiving_events.received_at');
  const timelineEvent: InboundHistoryEvent = {
    inbound_id: requireNonEmpty(event.inbound_id, 'receiving_events.inbound_id'),
    event_type: 'RECEIVING',
    received_quantity: requireNonEmpty(event.received_quantity, 'receiving_events.received_quantity'),
    received_at: requireNonEmpty(event.received_at, 'receiving_events.received_at'),
    is_closing: event.is_closing === true,
    source_row_id: requireNonEmpty(event.source_row_id, 'receiving_events.source_row_id'),
  };
  const entry: TimelineEntry = {
    event: timelineEvent,
    eventRef: requireNonEmpty(event.event_ref, 'receiving_events.event_ref'),
    occurredEpochMs,
    sortKey: [occurredEpochMs, timelineEvent.event_type, event.event_ref],
  };
  return entry;
}

function clampLimit(limit: number | null | undefined): number {
  if (limit === null || limit === undefined) return DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new InvalidInboundHistoryInputError('limit', 'limit wajib bilangan bulat 1..100.');
  }
  return Math.min(limit, MAX_LIMIT);
}

function withinRange(ms: number, fromMs: number | null, toMs: number | null): boolean {
  if (fromMs !== null && ms < fromMs) return false;
  if (toMs !== null && ms > toMs) return false;
  return true;
}

/**
 * Membaca satu halaman riwayat inbound.
 *
 * Urutan sumber ditentukan `event_at` (commitment) dan `received_at` (receiving). Cursor
 * bersifat opaque dan keyset, sehingga penambahan event baru tidak menggeser halaman lama.
 */
export function queryInboundHistory(input: {
  actor: HistoryActor | null;
  filter: InboundHistoryFilter;
  references: InboundReferenceInput[];
  commitment_events: CommitmentHistoryInput[];
  receiving_events: ReceivingHistoryInput[];
}): InboundHistoryPage {
  const decision = authorizeInboundHistory(input.actor, input.filter);
  if (!decision.allowed) throw new InboundHistoryAccessError(decision.code);

  const sort: HistorySort = input.filter.sort ?? 'source_desc';
  const limit = clampLimit(input.filter.limit);
  const fromMs = input.filter.from ? requireTimestamp(input.filter.from, 'from') : null;
  const toMs = input.filter.to ? requireTimestamp(input.filter.to, 'to') : null;

  const allReferenceIds = new Set(input.references.map((reference) => reference.inbound_id));
  const scopedReferenceIds = new Set(
    input.references
      .filter(
        (reference) =>
          reference.warehouse_id === input.filter.warehouse_id && reference.mode === input.filter.mode,
      )
      .map((reference) => reference.inbound_id),
  );

  const orphanEventRefs: string[] = [];
  const entries: TimelineEntry[] = [];

  for (const event of input.commitment_events) {
    if (!allReferenceIds.has(event.inbound_id)) {
      orphanEventRefs.push(event.event_ref);
      continue;
    }
    if (!scopedReferenceIds.has(event.inbound_id)) continue;
    entries.push(toCommitmentEntry(event));
  }
  for (const event of input.receiving_events) {
    if (!allReferenceIds.has(event.inbound_id)) {
      orphanEventRefs.push(event.event_ref);
      continue;
    }
    if (!scopedReferenceIds.has(event.inbound_id)) continue;
    entries.push(toReceivingEntry(event));
  }

  const filtered = entries
    .filter((entry) => (input.filter.inbound_id ? entry.event.inbound_id === input.filter.inbound_id : true))
    .filter((entry) => withinRange(entry.occurredEpochMs, fromMs, toMs))
    .sort((a, b) => compareSortKey(buildSortKey(a), buildSortKey(b)));

  const ordered = sort === 'source_asc' ? filtered : [...filtered].reverse();

  let page = ordered;
  if (input.filter.cursor) {
    const cursorKey = decodeCursor(input.filter.cursor, sort);
    page = ordered.filter((entry) => {
      const comparison = compareSortKey(buildSortKey(entry), cursorKey);
      return sort === 'source_asc' ? comparison > 0 : comparison < 0;
    });
  }

  const slice = page.slice(0, limit);
  const hasMore = page.length > limit;
  const nextCursor =
    hasMore && slice.length > 0
      ? encodeCursor({ v: 1, s: sort, k: [...buildSortKey(slice[slice.length - 1])] })
      : null;

  return {
    items: slice.map((entry) => ({ ...entry.event })),
    next_cursor: nextCursor,
    diagnostics: {
      total_events: entries.length,
      returned: slice.length,
      orphan_event_refs: orphanEventRefs,
    },
  };
}
