import type { Request, Response, NextFunction } from 'express';
import type { ApiErrorResponse } from '@siris/contracts';
import { AppError } from '../errors/app-error.js';

/**
 * Log aman untuk error tak terduga. Pesan mentah, SQL, properti error, dan
 * stack tidak dicatat karena dapat memuat nilai sensitif atau storage key.
 * `LOG_LEVEL=debug` tidak mengubah batas kerahasiaan ini.
 */
function logUnexpectedError(correlationId: string): void {
  const safeCorrelationId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    correlationId,
  )
    ? correlationId
    : 'CORRELATION_UNAVAILABLE';
  console.error(`[${safeCorrelationId}] Unhandled Error: INTERNAL_SERVER_ERROR`);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Field tambahan yang aman untuk konflik duplikasi impor (BR-IMP-04): hanya penanda boolean dan
 * UUID batch lama yang sudah disaring cakupan aksesnya oleh penulis domain. Nilai lain diabaikan.
 */
function duplicateConflictFields(err: AppError): { duplicate?: true; existing_batch_id?: string } {
  const candidate = err as AppError & { duplicate?: unknown; existingBatchId?: unknown };
  if (err.statusCode !== 409 || candidate.duplicate !== true) return {};
  const existingBatchId = typeof candidate.existingBatchId === 'string' && UUID_PATTERN.test(candidate.existingBatchId)
    ? candidate.existingBatchId
    : undefined;
  return existingBatchId ? { duplicate: true, existing_batch_id: existingBatchId } : { duplicate: true };
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const correlationId = req.correlationId || '00000000-0000-0000-0000-000000000000';

  if (err instanceof AppError) {
    const error = {
      code: err.code,
      message: err.message,
      details: err.details,
      ...duplicateConflictFields(err),
      correlation_id: correlationId,
    };
    const payload: ApiErrorResponse = { error };
    res.status(err.statusCode).json(payload);
    return;
  }

  // Handle syntax error dari JSON parser Express
  if ('type' in err && (err as { type: string }).type === 'entity.parse.failed') {
    const payload: ApiErrorResponse = {
      error: {
        code: 'INVALID_JSON',
        message: 'Format payload JSON tidak valid.',
        correlation_id: correlationId,
      },
    };
    res.status(400).json(payload);
    return;
  }

  // Error tidak terduga (Internal Server Error)
  logUnexpectedError(correlationId);

  const payload: ApiErrorResponse = {
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Terjadi kesalahan internal pada server.',
      correlation_id: correlationId,
    },
  };

  res.status(500).json(payload);
}
