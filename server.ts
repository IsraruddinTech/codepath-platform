import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { apiRouter } from './src/backend/api';
import { createGracefulShutdownController } from './src/backend/infrastructure/graceful-shutdown';
import { createHealthRouter } from './src/backend/infrastructure/health-routes';
import { PgPoolTelemetry } from './src/backend/infrastructure/pg-pool-telemetry';
import {
  getActiveDriver,
  getRepositories,
  shouldRunInternalStartupDiagnostics,
  verifyRuntimeDatabaseStartup,
} from './src/backend/infrastructure/repository-factory';
import { createRateLimitCleanupScheduler } from './src/backend/infrastructure/rate-limit-cleanup-scheduler';
import { runInternalStartupReadinessCheck } from './src/backend/services/ops-readiness.service';
import { securityHeadersMiddleware } from './src/backend/infrastructure/security-middleware';
import {
  checkPostgresReadiness,
  closeDatabasePool,
  getActiveDatabasePool,
  resolvePgPoolMax,
  sanitizePostgresErrorMessage,
} from './src/db';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const { driver } = await verifyRuntimeDatabaseStartup();

  const cleanupScheduler = createRateLimitCleanupScheduler({
    getDriver: () => getActiveDriver(),
    getRateLimitRepository: () => getRepositories().rateLimits,
  });

  const poolTelemetry = new PgPoolTelemetry({
    getDriver: () => getActiveDriver(),
    getPool: () => getActiveDatabasePool(),
    getMaxConnections: () => resolvePgPoolMax(process.env),
  });

function resolveListenConfig(): { port: number; host: string } {
  const args = process.argv.slice(2);
  let cliPort: number | undefined;
  let cliHost: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number.parseInt(args[i + 1], 10);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
        cliPort = parsed;
      }
      i += 1;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number.parseInt(arg.slice('--port='.length), 10);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
        cliPort = parsed;
      }
    } else if (arg === '--host' && args[i + 1]) {
      cliHost = args[i + 1].trim();
      i += 1;
    } else if (arg.startsWith('--host=')) {
      cliHost = arg.slice('--host='.length).trim();
    }
  }

  const envPort = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : undefined;
  const nginxPort = process.env.NGINX_PORT ? Number.parseInt(process.env.NGINX_PORT, 10) : undefined;
  const defaultAppPort = process.env.DEFAULT_APP_PORT
    ? Number.parseInt(process.env.DEFAULT_APP_PORT, 10)
    : 3000;
  const fallbackPort =
    Number.isFinite(defaultAppPort) && defaultAppPort > 0 && defaultAppPort <= 65535
      ? defaultAppPort
      : 3000;
  const effectiveEnvPort =
    envPort && Number.isFinite(envPort) && envPort > 0 && envPort <= 65535 && envPort !== nginxPort
      ? envPort
      : undefined;
  const port = cliPort ?? effectiveEnvPort ?? fallbackPort;
  const host = cliHost || '0.0.0.0';

  return { port, host };
}

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const { port: PORT, host: HOST } = resolveListenConfig();

  // Zero-disclosure liveness (/healthz, /api/health, /api/v1/health) and bounded readiness (/readyz)
  // mounted directly before auth, CSRF, and rate-limiter middleware.
  app.use(
    createHealthRouter({
      getDriver: () => getActiveDriver(),
      checkPostgresReady: (timeoutMs) => checkPostgresReadiness(timeoutMs),
    })
  );

  app.use(securityHeadersMiddleware);
  // Allow larger payloads strictly for Admin CMS lesson authoring; cap all other JSON bodies at 256kb
  app.use(['/api/v1/admin/lessons', '/api/admin/lessons'], express.json({ limit: '1mb' }));
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    const parseErr = err as { type?: string; status?: number; statusCode?: number };
    if (parseErr?.type === 'entity.parse.failed' || parseErr?.status === 400 || parseErr?.statusCode === 400) {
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
  });
  app.use(cookieParser());

  // Mount REST API endpoints strictly BEFORE any static/SPA fallback middleware
  app.use('/api/v1', apiRouter);
  app.use('/api', apiRouter);
  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(404).json({
      error: 'Endpoint API tidak ditemukan.',
      code: 'API_NOT_FOUND',
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(404).json({
          error: 'Endpoint API tidak ditemukan.',
          code: 'API_NOT_FOUND',
        });
      }
      return res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    // Serve public assets (mascot images, etc.)
    app.use(express.static(path.resolve(__dirname, 'public')));

    // Development mode with Vite middleware (mounted strictly after /api/* routes)
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`[CodePath] Server is live on http://${HOST}:${PORT} (driver=${driver})`);
    // Strictly PG-only: never starts on JSON driver
    if (driver === 'postgres') {
      cleanupScheduler.start();
      poolTelemetry.start();
    }
    const shouldRunDiagnostics = shouldRunInternalStartupDiagnostics(process.env);
    if (shouldRunDiagnostics) {
      setImmediate(() => {
        void runInternalStartupReadinessCheck().catch((err) => {
          console.warn(
            '[CodePath OpsReadiness] Diagnostik internal gagal diselesaikan tanpa mengganggu server:',
            sanitizePostgresErrorMessage(err)
          );
        });
      });
    }
  });

  const shutdownController = createGracefulShutdownController({
    server,
    stopCleanupScheduler: () => cleanupScheduler.stop(),
    stopPoolTelemetry: () => poolTelemetry.stop(),
    closeDatabasePool,
  });

  process.once('SIGTERM', () => {
    void shutdownController.shutdown('SIGTERM');
  });
  process.once('SIGINT', () => {
    void shutdownController.shutdown('SIGINT');
  });
}

startServer().catch(async (err) => {
  console.error('[CodePath] Error starting server:', sanitizePostgresErrorMessage(err));
  await closeDatabasePool().catch(() => undefined);
  process.exit(1);
});
