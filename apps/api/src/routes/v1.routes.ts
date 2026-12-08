import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { authRouter } from '../auth/auth.routes.js';
import { importsRouter } from '../modules/imports/imports.routes.js';
import { auditRouter } from '../modules/audit/audit.routes.js';

export const v1Router = Router();

// Mount health routes under v1
v1Router.use(healthRouter);
v1Router.use(authRouter);
v1Router.use(importsRouter);
v1Router.use(auditRouter);
