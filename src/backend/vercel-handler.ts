import type { IncomingMessage, ServerResponse } from 'node:http';
import type express from 'express';
import { createExpressApp } from './app';
import { logApiError } from './infrastructure/structured-logger';
import { sanitizeRateLimitErrorLog } from './repositories/postgres/rate-limit.repository';

let cachedApp: express.Express | null = null;

function getOrCreateApp(): express.Express {
  if (!cachedApp) {
    cachedApp = createExpressApp();
  }
  return cachedApp;
}

export function resetVercelHandlerAppCache(): void {
  cachedApp = null;
}

/**
 * Vercel Serverless Function entrypoint for all CodePath API routes (`/api/*`, `/healthz`, `/readyz`).
 * Never calls `app.listen()` or spawns background intervals; reuses the Express app and PG pool across warm invocations.
 */
export default function vercelHandler(req: IncomingMessage, res: ServerResponse): void {
  try {
    const app = getOrCreateApp();
    app(req as express.Request, res as express.Response);
  } catch (err) {
    logApiError({
      method: req.method,
      route: req.url,
      statusCode: 503,
      errorCode: 'SERVERLESS_INIT_FAILED',
      reason: sanitizeRateLimitErrorLog(err),
    });

    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: 'Layanan backend sementara tidak tersedia. Silakan coba beberapa saat lagi.',
          code: 'SERVICE_UNAVAILABLE',
        })
      );
    }
  }
}
