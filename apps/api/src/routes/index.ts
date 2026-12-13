import { Router } from 'express';
import { v1Router } from './v1.routes.js';
import { getHealth, getReadiness } from '../controllers/health.controller.js';

export const rootRouter = Router();

// Top-level direct health check (untuk liveness/readiness probe)
rootRouter.get('/health', getHealth);
rootRouter.get('/health/ready', getReadiness);

// Versioned API routes
rootRouter.use('/api/v1', v1Router);
