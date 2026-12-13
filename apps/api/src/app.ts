import express, { type Application } from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { correlationIdMiddleware } from './middleware/correlation-id.js';
import { requestLogger } from './middleware/request-logger.js';
import { errorHandler } from './middleware/error-handler.js';
import { rootRouter } from './routes/index.js';
import { NotFoundError } from './errors/app-error.js';

export function createApp(): Application {
  const app: Application = express();

  app.disable('x-powered-by');

  // Trust proxy jika di balik reverse proxy / load balancer
  app.set('trust proxy', 1);

  // Security & tracing middlewares
  app.use(correlationIdMiddleware);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(requestLogger);

  // CORS configuration
  app.use(
    cors({
      origin:
        env.ALLOWED_ORIGIN === '*' ? true : env.ALLOWED_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-ID', 'X-CSRF-Token'],
      exposedHeaders: ['X-Correlation-ID'],
    }),
  );

  // Parsers
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Routes
  app.use(rootRouter);

  // 404 handler untuk route yang tidak ditemukan
  app.use((req, _res, next) => {
    next(new NotFoundError(`Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`));
  });

  // Centralized Error handler
  app.use(errorHandler);

  return app;
}

export const app = createApp();
