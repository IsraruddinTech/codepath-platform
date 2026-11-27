import express from 'express';
import cookieParser from 'cookie-parser';
import { apiRouter as defaultApiRouter } from './api';
import { createHealthRouter } from './infrastructure/health-routes';
import { getActiveDriver, type DatabaseDriver } from './infrastructure/repository-factory';
import { securityHeadersMiddleware } from './infrastructure/security-middleware';
import { logApiError } from './infrastructure/structured-logger';
import { sanitizeRateLimitErrorLog } from './repositories/postgres/rate-limit.repository';
import { checkPostgresReadiness } from '../db';

export interface CreateExpressAppOptions {
  apiRouter?: express.Router;
  getDriver?: () => DatabaseDriver;
  checkPostgresReady?: (timeoutMs?: number) => Promise<boolean>;
}

/**
 * Constructs the core CodePath Express application without binding a TCP listener,
 * mounting static/Vite middleware, or starting background timers.
 * Shared cleanly between the long-lived Node server (`server.ts`) and Vercel Serverless (`api/index.mjs`).
 */
export function createExpressApp(options: CreateExpressAppOptions = {}): express.Express {
  const resolveDriver = options.getDriver ?? getActiveDriver;
  const checkReady = options.checkPostgresReady ?? ((timeoutMs?: number) => checkPostgresReadiness(timeoutMs));
  const router = options.apiRouter ?? defaultApiRouter;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Zero-disclosure liveness (/healthz, /api/health, /api/v1/health) and bounded readiness (/readyz)
  // mounted directly before auth, CSRF, and rate-limiter middleware.
  app.use(
    createHealthRouter({
      getDriver: resolveDriver,
      checkPostgresReady: checkReady,
    })
  );

  app.use(securityHeadersMiddleware);

  // Allow larger payloads strictly for Admin CMS lesson authoring; cap all other JSON bodies at 256kb
  app.use(['/api/v1/admin/lessons', '/api/admin/lessons'], express.json({ limit: '1mb' }));
  app.use(express.json({ limit: '256kb' }));
  app.use(
    '/api',
    (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
      const parseErr = err as { type?: string; status?: number; statusCode?: number };
      if (
        parseErr?.type === 'entity.parse.failed' ||
        parseErr?.status === 400 ||
        parseErr?.statusCode === 400
      ) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(400).json({
          error: 'Format data permintaan JSON tidak valid.',
          code: 'INVALID_REQUEST_JSON',
        });
      }
      if (parseErr?.type === 'entity.too.large' || parseErr?.status === 413) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(413).json({
          error: 'Ukuran data permintaan melebihi batas yang diizinkan.',
          code: 'PAYLOAD_TOO_LARGE',
        });
      }
      return next(err);
    }
  );
  app.use(cookieParser());

  // Mount REST API endpoints strictly BEFORE any static/SPA fallback middleware
  app.use('/api/v1', router);
  app.use('/api', router);
  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(404).json({
      error: 'Endpoint API tidak ditemukan.',
      code: 'API_NOT_FOUND',
    });
  });

  // Final safety net for /api/* errors so Express never emits an HTML error page to JSON clients
  app.use(
    '/api',
    (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
      logApiError({
        method: req.method,
        route: req.originalUrl || req.path,
        statusCode: 500,
        errorCode: 'INTERNAL_ERROR',
        reason: sanitizeRateLimitErrorLog(err),
      });
      if (res.headersSent) {
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.status(500).json({
        error: 'Terjadi kesalahan internal server.',
        code: 'INTERNAL_ERROR',
      });
    }
  );

  return app;
}
