import { Router } from 'express';
import { createV1Router, type V1RouterOptions } from './v1.routes.js';
import { getHealth } from '../controllers/health.controller.js';

export function createRootRouter(options: V1RouterOptions = {}): Router {
  const rootRouter = Router();

  // Top-level direct health check (untuk liveness/readiness probe)
  rootRouter.get('/health', getHealth);

  // Versioned API routes
  rootRouter.use('/api/v1', createV1Router(options));

  return rootRouter;
}
