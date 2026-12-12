/**
 * SRS-19: Mengimpor penerimaan parsial dan penutup yang sah (UC-03).
 *
 * Slice domain terisolasi (tanpa endpoint HTTP, tanpa migrasi DB, tanpa pipeline UC-16).
 * Sumber kontrak: DOC-08 § Kontrak RECEIVING (PROPOSED), DOC-07 tabel receiving_events,
 * BR-INB-03, fixture database/fixtures/uji/receiving.proposed-0.1.json.
 *
 * Batasan eksplisit:
 * - OD-06 (validitas bukti penutup dan aturan koreksi receiving) masih OPEN. Modul hanya
 *   menegakkan syarat struktural penutup: `closing_reference` wajib non-kosong saat
 *   `is_closing=true`. Modul tidak menilai "kesahihan" bukti penutup menurut OD-06.
 * - Koreksi negatif belum disepakati (BR-INB-03 pengganti), sehingga `received_quantity`
 *   wajib berupa desimal non-negatif.
 * - Setelah penutup (closing) tercatat, event baru pada inbound yang sama ditolak sampai
 *   keputusan koreksi (OD-06) diputuskan.
 * - `uom` tidak dikonversi otomatis; wajib sama dengan referensi inbound yang disepakati.
 */

export interface NormalizedReceivingRow {
  inbound_source_ref: string;
  event_ref: string;
  received_quantity: string;
  uom: string;
  received_at: string;
  is_closing: boolean;
  closing_reference: string | null;
}

export interface ReceivingSourceRow {
  row_number: number;
  raw?: Record<string, unknown>;
  normalized: Record<string, unknown>;
}

export type ReceivingIssueCode =
  | 'INVALID_FILE'
  | 'MISSING_REFERENCE'
  | 'INVALID_CLOSING'
  | 'DUPLICATE_EVENT_REF'
  | 'CONFLICTING_EVENT_REF'
  | 'EVENT_AFTER_CLOSING';

export interface ReceivingValidationIssue {
  code: ReceivingIssueCode;
  message: string;
  row_number?: number;
  field?: keyof NormalizedReceivingRow;
  event_ref?: string;
  inbound_source_ref?: string;
}

export interface ReceivingEventRecord {
  inbound_source_ref: string;
  event_ref: string;
  received_quantity: string;
  uom: string;
  received_at: string;
  received_at_epoch_ms: number;
  is_closing: boolean;
  closing_reference: string | null;
  source_row_number: number;
  recorded_sequence: number;
}

export interface InboundReceivingContext {
  inbound_source_ref: string;
  requested_date: string;
  uom: string;
}

export interface ReceivingHistory {
  inbound_source_ref: string;
  requested_date: string;
  uom: string;
  events: ReceivingEventRecord[];
  closed: boolean;
}

export interface ApplyReceivingResult {
  ok: boolean;
  status: 'APPLIED' | 'IDEMPOTENT' | 'REJECTED';
  history: ReceivingHistory;
  record?: ReceivingEventRecord;
  issues: ReceivingValidationIssue[];
}

export interface ImportReceivingBatchResult {
  ok: boolean;
  histories: ReceivingHistory[];
  applied: ReceivingEventRecord[];
  idempotent: ReceivingEventRecord[];
  issues: ReceivingValidationIssue[];
}

/** Context inbound duplikat (termasuk tabrakan setelah trim) ditolak eksplisit. */
export class DuplicateInboundContextError extends Error {
  readonly code = 'DUPLICATE_INBOUND_CONTEXT';

  constructor(readonly inbound_source_ref: string) {
    super(`Context inbound duplikat untuk inbound_source_ref "${inbound_source_ref}".`);
    this.name = 'DuplicateInboundContextError';
  }
}

const RECEIVING_QUANTITY_RE = /^\d+(?:\.\d{1,6})?$/;
const RECEIVING_DATETIME_OFFSET_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  daysInMonth[1] = isLeapYear ? 29 : 28;
  return day <= daysInMonth[month - 1];
}

/**
 * Parser timestamp receiving (`received_at`). Aturan identik dengan parser event SRS-18
 * (ISO 8601 lengkap dengan detik dan offset/Z; tanggal kalender, jam/menit/detik, dan
 * offset harus valid). Tidak ada timestamp lokal tanpa offset.
 */
export function parseReceivedAt(value: string): number | null {
  const match = RECEIVING_DATETIME_OFFSET_RE.exec(value);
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
  const epochMs = utcBaseMs - offsetMinutes * 60_000;

  const localMs = epochMs + offsetMinutes * 60_000;
  const local = new Date(localMs);
  if (
    local.getUTCFullYear() !== year ||
    local.getUTCMonth() !== month - 1 ||
    local.getUTCDate() !== day ||
    local.getUTCHours() !== hour ||
    local.getUTCMinutes() !== minute ||
    local.getUTCSeconds() !== second ||
    local.getUTCMilliseconds() !== millis
  ) {
    return null;
  }

  return epochMs;
}

function issue(
  code: ReceivingIssueCode,
  message: string,
  extra: Partial<ReceivingValidationIssue> = {},
): ReceivingValidationIssue {
  return { code, message, ...extra };
}

/**
 * Validasi bentuk normalized DOC-08 § Kontrak RECEIVING.
 *
 * `received_at` wajib ISO 8601 lengkap dengan detik dan offset/Z sesuai contoh kontrak
 * (`2026-11-11T09:00:00+07:00`). Penutup (`is_closing=true`) wajib memiliki
 * `closing_reference` non-kosong. Akumulasi parsial tidak menutup inbound; itu tidak
 * ditentukan di sini agar aturan closing jelas di store.
 */
export function validateNormalizedReceivingRow(
  rowNumber: number,
  raw: unknown,
): { ok: true; value: NormalizedReceivingRow } | { ok: false; issues: ReceivingValidationIssue[] } {
  if (!isRecord(raw)) {
    return {
      ok: false,
      issues: [issue('INVALID_FILE', 'Baris receiving harus berupa objek normalized.', { row_number: rowNumber })],
    };
  }

  const issues: ReceivingValidationIssue[] = [];
  const inboundSourceRef = typeof raw.inbound_source_ref === 'string' ? raw.inbound_source_ref.trim() : '';
  const eventRef = typeof raw.event_ref === 'string' ? raw.event_ref.trim() : '';
  const receivedQuantity =
    typeof raw.received_quantity === 'string' ? raw.received_quantity.trim() : '';
  const uom = typeof raw.uom === 'string' ? raw.uom.trim() : '';
  const receivedAt = typeof raw.received_at === 'string' ? raw.received_at.trim() : '';
  const isClosing = typeof raw.is_closing === 'boolean' ? raw.is_closing : false;
  const closingReference = typeof raw.closing_reference === 'string' ? raw.closing_reference.trim() : '';

  if (inboundSourceRef === '') {
    issues.push(
      issue('INVALID_FILE', 'inbound_source_ref wajib berupa string non-kosong.', {
        row_number: rowNumber,
        field: 'inbound_source_ref',
      }),
    );
  }
  if (eventRef === '') {
    issues.push(
      issue('INVALID_FILE', 'event_ref wajib berupa string non-kosong.', {
        row_number: rowNumber,
        field: 'event_ref',
      }),
    );
  }
  if (typeof raw.received_quantity !== 'string' || !RECEIVING_QUANTITY_RE.test(receivedQuantity)) {
    issues.push(
      issue('INVALID_FILE', 'received_quantity wajib berupa desimal non-negatif (mis. "4.000000").', {
        row_number: rowNumber,
        field: 'received_quantity',
      }),
    );
  }
  if (uom === '') {
    issues.push(
      issue('INVALID_FILE', 'uom wajib berupa string non-kosong.', {
        row_number: rowNumber,
        field: 'uom',
      }),
    );
  }
  if (typeof raw.received_at !== 'string' || parseReceivedAt(receivedAt) === null) {
    issues.push(
      issue(
        'INVALID_FILE',
        'received_at wajib ISO 8601 dengan offset zona waktu atau Z; timestamp lokal tanpa offset ditolak.',
        { row_number: rowNumber, field: 'received_at' },
      ),
    );
  }
  if (typeof raw.is_closing !== 'boolean') {
    issues.push(
      issue('INVALID_FILE', 'is_closing wajib boolean eksplisit.', {
        row_number: rowNumber,
        field: 'is_closing',
      }),
    );
  }
  if (isClosing && closingReference === '') {
    issues.push(
      issue(
        'INVALID_CLOSING',
        'Penutup wajib memiliki closing_reference yang valid; penutup tanpa bukti tidak sah.',
        {
          row_number: rowNumber,
          field: 'closing_reference',
          inbound_source_ref: inboundSourceRef === '' ? undefined : inboundSourceRef,
          event_ref: eventRef === '' ? undefined : eventRef,
        },
      ),
    );
  }

  if (issues.length > 0) return { ok: false, issues };

  const closingReferenceValue = isClosing ? closingReference : null;

  return {
    ok: true,
    value: {
      inbound_source_ref: inboundSourceRef,
      event_ref: eventRef,
      received_quantity: receivedQuantity,
      uom,
      received_at: receivedAt,
      is_closing: isClosing,
      closing_reference: closingReferenceValue,
    },
  };
}

function cloneHistory(history: ReceivingHistory): ReceivingHistory {
  return {
    inbound_source_ref: history.inbound_source_ref,
    requested_date: history.requested_date,
    uom: history.uom,
    events: history.events.map((event) => ({ ...event })),
    closed: history.closed,
  };
}

function sameReceivingPayload(a: ReceivingEventRecord, b: NormalizedReceivingRow): boolean {
  return (
    a.inbound_source_ref === b.inbound_source_ref &&
    a.event_ref === b.event_ref &&
    a.received_quantity === b.received_quantity &&
    a.uom === b.uom &&
    a.received_at === b.received_at &&
    a.is_closing === b.is_closing &&
    a.closing_reference === b.closing_reference
  );
}

/**
 * Store append-only untuk slice receiving (tanpa persistence produksi).
 *
 * Konsep "final": inbound ditutup (`closed=true`) hanya pada event dengan
 * `is_closing=true` yang lolos validasi penutup. Akumulasi parsial (`is_closing=false`)
 * tidak menutup inbound.
 */
export class ReceivingHistoryStore {
  private readonly histories = new Map<string, ReceivingHistory>();
  private sequence = 0;

  constructor(inboundContexts: InboundReceivingContext[] = []) {
    for (const context of inboundContexts) {
      const ref = context.inbound_source_ref.trim();
      if (this.histories.has(ref)) {
        throw new DuplicateInboundContextError(ref);
      }
      this.histories.set(ref, {
        inbound_source_ref: ref,
        requested_date: context.requested_date,
        uom: context.uom.trim(),
        events: [],
        closed: false,
      });
    }
  }

  getHistory(inboundSourceRef: string): ReceivingHistory | undefined {
    const history = this.histories.get(inboundSourceRef);
    return history ? cloneHistory(history) : undefined;
  }

  getAllHistories(): ReceivingHistory[] {
    return [...this.histories.values()].map(cloneHistory);
  }

  isClosed(inboundSourceRef: string): boolean {
    const history = this.histories.get(inboundSourceRef);
    return history?.closed ?? false;
  }

  apply(rowNumber: number, row: NormalizedReceivingRow): ApplyReceivingResult {
    const validated = validateNormalizedReceivingRow(rowNumber, row);
    if (!validated.ok) {
      const rawInboundRef = isRecord(row) ? row.inbound_source_ref : undefined;
      return {
        ok: false,
        status: 'REJECTED',
        history: {
          inbound_source_ref: typeof rawInboundRef === 'string' ? rawInboundRef.trim() : '',
          requested_date: '',
          uom: '',
          events: [],
          closed: false,
        },
        issues: validated.issues,
      };
    }

    const normalized = validated.value;
    const history = this.histories.get(normalized.inbound_source_ref);
    if (!history) {
      return {
        ok: false,
        status: 'REJECTED',
        history: {
          inbound_source_ref: normalized.inbound_source_ref,
          requested_date: '',
          uom: '',
          events: [],
          closed: false,
        },
        issues: [
          issue(
            'MISSING_REFERENCE',
            'inbound_source_ref belum memiliki referensi inbound committed pada scope ini.',
            { row_number: rowNumber, field: 'inbound_source_ref', inbound_source_ref: normalized.inbound_source_ref, event_ref: normalized.event_ref },
          ),
        ],
      };
    }

    const existing = history.events.find((event) => event.event_ref === normalized.event_ref);
    if (existing) {
      if (sameReceivingPayload(existing, normalized)) {
        return {
          ok: true,
          status: 'IDEMPOTENT',
          history: cloneHistory(history),
          record: { ...existing },
          issues: [],
        };
      }
      return {
        ok: false,
        status: 'REJECTED',
        history: cloneHistory(history),
        issues: [
          issue(
            'CONFLICTING_EVENT_REF',
            'event_ref sudah ada dengan payload berbeda untuk inbound yang sama.',
            { row_number: rowNumber, field: 'event_ref', inbound_source_ref: normalized.inbound_source_ref, event_ref: normalized.event_ref },
          ),
        ],
      };
    }

    if (history.closed) {
      return {
        ok: false,
        status: 'REJECTED',
        history: cloneHistory(history),
        issues: [
          issue(
            'EVENT_AFTER_CLOSING',
            'Event baru ditolak karena inbound sudah ditutup (is_closing); keputusan koreksi menunggu OD-06.',
            { row_number: rowNumber, field: 'event_ref', inbound_source_ref: normalized.inbound_source_ref, event_ref: normalized.event_ref },
          ),
        ],
      };
    }

    if (normalized.uom !== history.uom) {
      return {
        ok: false,
        status: 'REJECTED',
        history: cloneHistory(history),
        issues: [
          issue(
            'INVALID_FILE',
            'uom receiving tidak sama dengan referensi inbound; nilai tidak boleh dikonversi otomatis.',
            { row_number: rowNumber, field: 'uom', inbound_source_ref: normalized.inbound_source_ref, event_ref: normalized.event_ref },
          ),
        ],
      };
    }

    const eventAtEpochMs = parseReceivedAt(normalized.received_at);
    if (eventAtEpochMs === null) {
      return {
        ok: false,
        status: 'REJECTED',
        history: cloneHistory(history),
        issues: [
          issue('INVALID_FILE', 'received_at tidak valid; timestamp lokal tanpa offset ditolak.', {
            row_number: rowNumber,
            field: 'received_at',
            inbound_source_ref: normalized.inbound_source_ref,
            event_ref: normalized.event_ref,
          }),
        ],
      };
    }

    const record: ReceivingEventRecord = {
      inbound_source_ref: normalized.inbound_source_ref,
      event_ref: normalized.event_ref,
      received_quantity: normalized.received_quantity,
      uom: normalized.uom,
      received_at: normalized.received_at,
      received_at_epoch_ms: eventAtEpochMs,
      is_closing: normalized.is_closing,
      closing_reference: normalized.closing_reference,
      source_row_number: rowNumber,
      recorded_sequence: ++this.sequence,
    };

    if (normalized.is_closing) history.closed = true;

    history.events.push(record);

    return {
      ok: true,
      status: 'APPLIED',
      history: cloneHistory(history),
      record: { ...record },
      issues: [],
    };
  }
}

/**
 * Memproses baris secara berurutan (non-atomic). Baris invalid dicatat sebagai issue dan
 * dilewati; baris valid sebelumnya tetap applied. `ok` hanya berarti "tidak ada issue".
 */
export function importReceivingRows(
  inboundContexts: InboundReceivingContext[],
  rows: ReceivingSourceRow[],
): ImportReceivingBatchResult {
  const store = new ReceivingHistoryStore(inboundContexts);
  const applied: ReceivingEventRecord[] = [];
  const idempotent: ReceivingEventRecord[] = [];
  const issues: ReceivingValidationIssue[] = [];

  for (const sourceRow of rows) {
    const validated = validateNormalizedReceivingRow(sourceRow.row_number, sourceRow.normalized);
    if (!validated.ok) {
      issues.push(...validated.issues);
      continue;
    }

    const result = store.apply(sourceRow.row_number, validated.value);
    if (result.status === 'APPLIED' && result.record) applied.push(result.record);
    if (result.status === 'IDEMPOTENT' && result.record) idempotent.push(result.record);
    if (result.status === 'REJECTED') issues.push(...result.issues);
  }

  return {
    ok: issues.length === 0,
    histories: store.getAllHistories(),
    applied,
    idempotent,
    issues,
  };
}
