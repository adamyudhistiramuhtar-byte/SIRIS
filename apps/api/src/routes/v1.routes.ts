import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { ujiWorkbenchRouter } from '../modules/uji-workbench/uji-workbench.routes.js';

export const v1Router = Router();

// Mount health routes under v1
v1Router.use(healthRouter);
// Dataset sintetis untuk lingkungan UJI. Tidak menyediakan halaman atau route khusus UC-16.
v1Router.use('/uji', ujiWorkbenchRouter);
