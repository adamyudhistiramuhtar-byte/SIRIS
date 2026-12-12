/**
 * SRS-20: Evaluasi exception inbound (UC-04).
 *
 * Membangun fungsi murni yang memisahkan `delivery delay`/`quantity mismatch` final dari
 * `open_overdue` (overdue terbuka), sesuai BR-INB-04: "Exception hanya delivery delay dan
 * quantity mismatch; belum final tidak menghasilkan exception final. Overdue terbuka
 * ditampilkan terpisah dari delivery delay final."
 *
 * Slice domain terisolasi: tanpa endpoint HTTP, tanpa migrasi DB, tanpa dependency lintas
 * modul (parser timestamp lokal agar tetap berdiri sendiri di atas `develop`).
 *
 * Sumber kontrak:
 * - DOC-09 API-06 `GET /inbound/exceptions` dan skema `InboundException`
 *   (`inbound_id`, `is_final`, `final_exceptions[]`, `open_overdue`).
 * - DOC-05 BR-INB-01, BR-INB-03, BR-INB-04.
 * - DOC-07 `inbound_references`, `commitment_events`, `receiving_events`.
 * - DOC-13 PVT-08 (parsial tidak menghasilkan exception final) dan PVT-23 (penutup invalid
 *   berbeda dari overdue terbuka).
 *
 * Batasan eksplisit (OD-06 OPEN): basis tanggal delay, validitas penutup, koreksi receiving,
 * eligibility dan rumus metrik final masih menunggu keputusan. Implementasi ini memakai:
 * - `delivery delay`: tanggal penutup > janji terakhir yang sah (OTD-C, "janji terakhir yang
 *   sah sebelum completion"). Bila tidak ada janji, delay tidak dinilai (fail-closed).
 * - `quantity mismatch`: jumlah diterima kumulatif ≠ `expected_quantity`.
 * - `open_overdue`: tidak final dan `as_of` > `requested_date`.
 * Semua dependensi keputusan tersebut dicatat pada `pending_decisions` di diagnostics.
 */

export type FinalException = 'delivery delay' | 'quantity mismatch';

export type CommitmentEventType = 'INITIAL' | 'CHANGE';

export interface CommitmentEventInput {
  event_ref: string;
  event_type: CommitmentEventType;
  promised_date: string;
  event_at: string;
}

export interface ReceivingEventInput {
  event_ref: string;
  received_quantity: string;
  received_at: string;
  is_closing: boolean;
  closing_reference: string | null;
}

export interface InboundExceptionInput {
  inbound_id: string;
  requested_date: string;
  expected_quantity: string;
  commitment_events: CommitmentEventInput[];
  receiving_events: ReceivingEventInput[];
  /** Tanggal acuan untuk menilai `open_overdue` (bukan bagian dari skema API-06). */
  as_of: string;
}

/** Bentuk response API-06 (DOC-09). */
export interface InboundException {
  inbound_id: string;
  is_final: boolean;
  final_exceptions: FinalException[];
  open_overdue: boolean;
}

export interface InboundExceptionDiagnostics {
  /** Tanggal penutup sah (YYYY-MM-DD, kalender sumber) bila `is_final`. */
  closing_date: string | null;
  /** Janji terakhir yang sah (YYYY-MM-DD) bila ada histori commitment. */
  promised_date: string | null;
  /** Jumlah diterima kumulatif (6 desimal). */
  total_received: string;
  /** event_ref penutup yang tidak sah (is_closing tanpa closing_reference). */
  invalid_closing_refs: string[];
  /** True bila terdapat lebih dari satu penutup sah (fail-closed, tidak dianggap final). */
  ambiguous_closing: boolean;
  /** Keputusan terbuka yang memengaruhi aturan final (mis. OD-06). */
  pending_decisions: string[];
}

export interface InboundExceptionEvaluation extends InboundException {
  diagnostics: InboundExceptionDiagnostics;
}

export class InvalidInboundExceptionInputError extends Error {
  readonly code = 'INVALID_INBOUND_EXCEPTION_INPUT';

  constructor(readonly field: string, message: string) {
    super(message);
    this.name = 'InvalidInboundExceptionInputError';
  }
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;
const DECIMAL_RE = /^\d+(?:\.(\d{1,6}))?$/;
const MICRO = 1_000_000n;

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  daysInMonth[1] = isLeapYear ? 29 : 28;
  return day <= daysInMonth[month - 1];
}

function parseDateOnly(value: string): DateParts | null {
  const match = DATE_ONLY_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
}

function compareDateOnly(a: DateParts, b: DateParts): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function formatDateParts(parts: DateParts): string {
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

/** Tanggal kalender literal pada timestamp (dalam zona waktu sumbernya, bukan UTC). */
function timestampCalendarDate(value: string): DateParts | null {
  const match = TIMESTAMP_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (!isValidCalendarDate(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const tz = match[8];
  if (tz !== 'Z') {
    const tzHour = Number(match[10]);
    const tzMinute = Number(match[11]);
    if (tzHour > 14 || tzMinute > 59) return null;
    if (tzHour === 14 && tzMinute !== 0) return null;
  }
  return { year, month, day };
}

/** Epoch ms untuk mengurutkan event berdasarkan `event_at` (dengan offset). */
function timestampEpochMs(value: string): number | null {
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

/** Desimal non-negatif presisi 6 → integer micro (BigInt) agar perbandingan eksak. */
function parseDecimalMicros(value: string): bigint | null {
  const match = DECIMAL_RE.exec(value);
  if (!match) return null;
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * MICRO + BigInt(fraction.padEnd(6, '0'));
}

function formatMicros(micros: bigint): string {
  const negative = micros < 0n;
  const abs = negative ? -micros : micros;
  const whole = abs / MICRO;
  const frac = abs % MICRO;
  return `${negative ? '-' : ''}${whole}.${frac.toString().padStart(6, '0')}`;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function requireDateOnly(value: string, field: string): DateParts {
  const parsed = parseDateOnly(value);
  if (!parsed) {
    throw new InvalidInboundExceptionInputError(field, `${field} tidak berupa tanggal YYYY-MM-DD yang sah.`);
  }
  return parsed;
}

function requireMicros(value: string, field: string): bigint {
  const parsed = parseDecimalMicros(value);
  if (parsed === null) {
    throw new InvalidInboundExceptionInputError(field, `${field} tidak berupa desimal non-negatif presisi 6 yang sah.`);
  }
  return parsed;
}

function requireTimestampCalendarDate(value: string, field: string): DateParts {
  const parsed = timestampCalendarDate(value);
  if (!parsed) {
    throw new InvalidInboundExceptionInputError(field, `${field} tidak berupa ISO 8601 ber-offset yang sah.`);
  }
  return parsed;
}

/** Janji terakhir yang sah: event terbaru menurut `event_at`; tie-break `event_ref` terbesar. */
function latestCommitment(input: InboundExceptionInput): CommitmentEventInput | null {
  let best: { event: CommitmentEventInput; ms: number } | null = null;
  for (const event of input.commitment_events) {
    const ms = timestampEpochMs(event.event_at);
    if (ms === null) {
      throw new InvalidInboundExceptionInputError(
        'commitment_events.event_at',
        `event_at commitment ${event.event_ref} tidak berupa ISO 8601 ber-offset yang sah.`,
      );
    }
    if (
      !best ||
      ms > best.ms ||
      (ms === best.ms && compareStrings(event.event_ref, best.event.event_ref) > 0)
    ) {
      best = { event, ms };
    }
  }
  return best?.event ?? null;
}

/**
 * Evaluasi exception inbound pada satu baris inbound.
 *
 * - `is_final` hanya bila ada tepat satu penutup sah (`is_closing=true` dengan
 *   `closing_reference` non-kosong) dan tidak ada percobaan penutup tidak sah.
 * - Bila tidak final: `final_exceptions` kosong dan `open_overdue` dinilai terhadap
 *   `requested_date` (BR-INB-01 immutable).
 * - Bila final: `delivery delay` bila tanggal penutup > janji terakhir; `quantity mismatch`
 *   bila jumlah diterima kumulatif ≠ `expected_quantity`.
 */
export function evaluateInboundException(input: InboundExceptionInput): InboundExceptionEvaluation {
  const requestedDate = requireDateOnly(input.requested_date, 'requested_date');
  const asOf = requireDateOnly(input.as_of, 'as_of');
  const expectedMicros = requireMicros(input.expected_quantity, 'expected_quantity');

  const promise = latestCommitment(input);
  let promisedDate: DateParts | null = null;
  if (promise) {
    promisedDate = requireDateOnly(promise.promised_date, 'commitment_events.promised_date');
  }

  const closingEvents = input.receiving_events.filter((event) => event.is_closing);
  const invalidClosings = closingEvents.filter((event) => !isNonEmptyString(event.closing_reference));
  const validClosings = closingEvents.filter((event) => isNonEmptyString(event.closing_reference));
  const ambiguousClosing = validClosings.length > 1;
  const isFinal = validClosings.length === 1 && invalidClosings.length === 0 && !ambiguousClosing;

  let totalMicros = 0n;
  for (const event of input.receiving_events) {
    totalMicros += requireMicros(event.received_quantity, `receiving_events[${event.event_ref}].received_quantity`);
  }

  const diagnostics: InboundExceptionDiagnostics = {
    closing_date: null,
    promised_date: promise?.promised_date ?? null,
    total_received: formatMicros(totalMicros),
    invalid_closing_refs: invalidClosings.map((event) => event.event_ref),
    ambiguous_closing: ambiguousClosing,
    pending_decisions: ['OD-06'],
  };

  if (!isFinal) {
    return {
      inbound_id: input.inbound_id,
      is_final: false,
      final_exceptions: [],
      open_overdue: compareDateOnly(asOf, requestedDate) > 0,
      diagnostics,
    };
  }

  const closing = validClosings[0];
  const closingDate = requireTimestampCalendarDate(closing.received_at, 'receiving_events.received_at');
  diagnostics.closing_date = formatDateParts(closingDate);

  const finalExceptions: FinalException[] = [];
  if (promisedDate && compareDateOnly(closingDate, promisedDate) > 0) {
    finalExceptions.push('delivery delay');
  }
  if (totalMicros !== expectedMicros) {
    finalExceptions.push('quantity mismatch');
  }

  return {
    inbound_id: input.inbound_id,
    is_final: true,
    final_exceptions: finalExceptions,
    open_overdue: false,
    diagnostics,
  };
}

/** Evaluasi batch; hasil mengikuti urutan input (tidak menghitung ganda). */
export function evaluateInboundExceptions(inputs: InboundExceptionInput[]): InboundExceptionEvaluation[] {
  return inputs.map((input) => evaluateInboundException(input));
}

/** Proyeksi bentuk response API-06 (tanpa diagnostics). */
export function projectInboundException(evaluation: InboundExceptionEvaluation): InboundException {
  return {
    inbound_id: evaluation.inbound_id,
    is_final: evaluation.is_final,
    final_exceptions: [...evaluation.final_exceptions],
    open_overdue: evaluation.open_overdue,
  };
}

export interface InboundExceptionSummary {
  total: number;
  final: number;
  open: number;
  /** inbound_id unik per kategori; satu inbound boleh masuk dua kategori final (AC-11). */
  delivery_delay: string[];
  quantity_mismatch: string[];
  open_overdue: string[];
}

/** Ringkasan per kategori dengan hitungan inbound unik (AC-11; tanpa penjumlahan menyesatkan). */
export function summarizeInboundExceptions(evaluations: InboundExceptionEvaluation[]): InboundExceptionSummary {
  const deliveryDelay: string[] = [];
  const quantityMismatch: string[] = [];
  const openOverdue: string[] = [];
  let final = 0;
  let open = 0;

  for (const evaluation of evaluations) {
    if (evaluation.is_final) final += 1;
    else open += 1;
    if (evaluation.final_exceptions.includes('delivery delay')) deliveryDelay.push(evaluation.inbound_id);
    if (evaluation.final_exceptions.includes('quantity mismatch')) quantityMismatch.push(evaluation.inbound_id);
    if (evaluation.open_overdue) openOverdue.push(evaluation.inbound_id);
  }

  return {
    total: evaluations.length,
    final,
    open,
    delivery_delay: deliveryDelay,
    quantity_mismatch: quantityMismatch,
    open_overdue: openOverdue,
  };
}
