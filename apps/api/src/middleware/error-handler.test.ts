import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { ConflictError } from '../errors/app-error.js';
import { DuplicateImportConflictError } from '../modules/imports/domain-writers.js';
import { errorHandler } from './error-handler.js';

const OLD_BATCH = '30000000-0000-4000-8000-0000000000aa';

function appThrowing(error: Error) {
  const app = express();
  app.get('/conflict', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('Error handler: body 409 duplikasi impor (BR-IMP-04)', () => {
  it('menyertakan duplicate dan existing_batch_id tanpa SQL atau nama constraint', async () => {
    const response = await request(appThrowing(
      new DuplicateImportConflictError('Referensi inbound UJI-IN-1 duplikat dalam satu batch.', OLD_BATCH),
    )).get('/conflict');
    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'STATE_CONFLICT', duplicate: true, existing_batch_id: OLD_BATCH,
    });
    expect(Object.keys(response.body.error).sort())
      .toEqual(['code', 'correlation_id', 'duplicate', 'existing_batch_id', 'message']);
    expect(JSON.stringify(response.body)).not.toMatch(/uq_|INSERT|SELECT|23505/);
  });

  it('tanpa id batch lama hanya mengirim duplicate true', async () => {
    const response = await request(appThrowing(new DuplicateImportConflictError('Duplikat.', null))).get('/conflict');
    expect(response.status).toBe(409);
    expect(response.body.error.duplicate).toBe(true);
    expect(response.body.error).not.toHaveProperty('existing_batch_id');
  });

  it('id yang bukan UUID tidak diteruskan, dan konflik biasa tidak berubah', async () => {
    const forged = Object.assign(new ConflictError('Konflik.', 'STATE_CONFLICT'), {
      duplicate: true, existingBatchId: 'uq_inbound_references_source',
    });
    const forgedResponse = await request(appThrowing(forged)).get('/conflict');
    expect(forgedResponse.body.error.duplicate).toBe(true);
    expect(forgedResponse.body.error).not.toHaveProperty('existing_batch_id');

    const plain = await request(appThrowing(new ConflictError('Konflik.', 'STATE_CONFLICT'))).get('/conflict');
    expect(plain.status).toBe(409);
    expect(plain.body.error).not.toHaveProperty('duplicate');
    expect(plain.body.error).not.toHaveProperty('existing_batch_id');
  });
});
