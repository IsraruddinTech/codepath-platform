import express, { type Request, type Response, type Router } from 'express';
import type { DatabaseDriver } from './repository-factory';

export const DEFAULT_READYZ_TIMEOUT_MS = 2_000;
export const DEFAULT_READYZ_CACHE_TTL_MS = 2_000;

export interface HealthRoutesOptions {
  getDriver: () => DatabaseDriver;
  checkPostgresReady: (timeoutMs: number) => Promise<boolean>;
  readyTimeoutMs?: number;
  readyCacheTtlMs?: number;
  now?: () => number;
}

/**
 * Zero-disclosure health & readiness routes mounted directly on Express `app`
 * BEFORE authentication, CSRF, and rate-limiter middleware.
 *
 * - `GET /healthz`: Liveness only — no DB query, always 200 `{"status":"ok"}`.
 * - `GET /readyz`: Readiness — bounded `SELECT 1` (max 2s) in PostgreSQL mode with
 *   short 2s coalesced cache to prevent probe-burst amplification; returns strictly
 *   `{"status":"ready"}` (200) or `{"status":"unavailable"}` (503) with zero internal details.
 */
export function createHealthRouter(options: HealthRoutesOptions): Router {
  const router = express.Router();
  const readyTimeoutMs = Math.min(
    DEFAULT_READYZ_TIMEOUT_MS,
    Math.max(100, Math.floor(options.readyTimeoutMs ?? DEFAULT_READYZ_TIMEOUT_MS))
  );
  const readyCacheTtlMs = Math.max(0, Math.floor(options.readyCacheTtlMs ?? DEFAULT_READYZ_CACHE_TTL_MS));
  const now = options.now ?? (() => Date.now());

  let cachedReady: { ok: boolean; expiresAtMs: number } | null = null;
  let inFlightReadyCheck: Promise<boolean> | null = null;

  router.get('/healthz', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({ status: 'ok' });
  });

  const handleApiHealth = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({
      status: 'ok',
      service: 'codepath-api',
      backend: 'express',
      timestamp: new Date(now()).toISOString(),
    });
  };

  router.get('/api/health', handleApiHealth);
  router.get('/api/v1/health', handleApiHealth);

  router.get('/readyz', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    const driver = options.getDriver();
    if (driver !== 'postgres') {
      res.status(200).json({ status: 'ready' });
      return;
    }

    const currentMs = now();
    if (cachedReady && currentMs < cachedReady.expiresAtMs) {
      if (cachedReady.ok) {
        res.status(200).json({ status: 'ready' });
      } else {
        res.status(503).json({ status: 'unavailable' });
      }
      return;
    }

    if (!inFlightReadyCheck) {
      inFlightReadyCheck = (async () => {
        let timeoutHandle: NodeJS.Timeout | null = null;
        try {
          const ok = await Promise.race<boolean>([
            options.checkPostgresReady(readyTimeoutMs),
            new Promise<boolean>((resolve) => {
              timeoutHandle = setTimeout(() => resolve(false), readyTimeoutMs);
              if (typeof timeoutHandle.unref === 'function') timeoutHandle.unref();
            }),
          ]);
          cachedReady = { ok: Boolean(ok), expiresAtMs: now() + readyCacheTtlMs };
          return Boolean(ok);
        } catch {
          cachedReady = { ok: false, expiresAtMs: now() + readyCacheTtlMs };
          return false;
        } finally {
          if (timeoutHandle) {
            clearTimeout(timeoutHandle);
          }
          inFlightReadyCheck = null;
        }
      })();
    }

    const isReady = await inFlightReadyCheck;
    if (isReady) {
      res.status(200).json({ status: 'ready' });
    } else {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  return router;
}
