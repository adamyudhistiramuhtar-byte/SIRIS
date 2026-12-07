import { Router, type Request, type Response, type NextFunction } from 'express';
import type { ApiResponse } from '@siris/contracts';
import { BadRequestError, ForbiddenError, NotFoundError, ValidationError } from '../../errors/app-error.js';
import { importKinds, type ImportKind } from '../import-validation/types.js';
import { createUjiWorkbenchService, type WorkbenchRole } from './uji-workbench.service.js';

const validRoles = new Set<WorkbenchRole>(['PURCHASING', 'WAREHOUSE', 'PRODUCTION', 'MANAGEMENT']);
const useCaseByKind: Record<ImportKind, string> = {
  EXPECTED: 'UC-01', COMMITMENT: 'UC-02', RECEIVING: 'UC-03', STOCK: 'UC-09', COUNT: 'UC-10',
};
const service = createUjiWorkbenchService();

function context(req: Request): { role: WorkbenchRole; mode: 'UJI' } {
  const role = req.header('x-siris-uji-role') as WorkbenchRole | undefined;
  const mode = req.header('x-siris-uji-mode');
  if (!role || !validRoles.has(role) || mode !== 'UJI') throw new ForbiddenError('Workbench hanya menerima konteks role simulasi dan mode UJI.');
  return { role, mode: 'UJI' };
}

function send<T>(req: Request, res: Response, data: T, status = 200): void {
  const body: ApiResponse<T> = { data, meta: { correlation_id: req.correlationId, timestamp: new Date().toISOString() } };
  res.status(status).json(body);
}

function handle(handler: (req: Request, res: Response) => Promise<void> | void) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const ujiWorkbenchRouter = Router();

ujiWorkbenchRouter.get('/workbench/:ucId', handle((req, res) => {
  const { role } = context(req);
  const ucId = String(req.params.ucId).toUpperCase();
  if (!/^UC-(0[1-9]|1[0-5])$/.test(ucId)) throw new NotFoundError('Use case tidak tersedia pada UJI workbench.');
  if (!service.canAccess(role, ucId)) throw new ForbiddenError('Role simulasi tidak memiliki akses ke use case ini.');
  send(req, res, service.model(ucId));
}));

ujiWorkbenchRouter.post('/imports/:kind/validate', handle(async (req, res) => {
  const { role } = context(req);
  const kind = String(req.params.kind).toUpperCase() as ImportKind;
  if (!(importKinds as readonly string[]).includes(kind)) throw new NotFoundError('Jenis impor UJI tidak tersedia.');
  if (!service.canAccess(role, useCaseByKind[kind])) throw new ForbiddenError('Role simulasi tidak memiliki akses ke jenis impor ini.');
  const scenario = req.body?.scenario;
  if (scenario !== 'valid' && scenario !== 'negative') {
    throw new BadRequestError('Scenario harus bernilai valid atau negative.');
  }
  const negativeCaseId = typeof req.body?.negativeCaseId === 'string' ? req.body.negativeCaseId : undefined;
  const result = await service.validateImport(kind, scenario, role, negativeCaseId);
  send(req, res, result);
}));

ujiWorkbenchRouter.post('/workbench/reset', handle((req, res) => {
  const { role } = context(req);
  if (!service.canAccess(role, 'UC-15')) throw new ForbiddenError('Hanya role simulasi yang dapat membuka UC-15 yang boleh mereset event audit UJI.');
  if (req.body?.confirmation !== 'RESET_UJI') throw new ValidationError('Konfirmasi reset UJI tidak sesuai.');
  send(req, res, service.reset());
}));
