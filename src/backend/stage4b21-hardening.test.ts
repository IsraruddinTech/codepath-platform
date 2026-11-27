import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import EventEmitter from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import nodemailer from 'nodemailer';
import {
  closeDatabasePool,
  createPoolConfig,
  PG_POOL_MAX_DEFAULT_DEV,
  PG_POOL_MAX_DEFAULT_PROD,
  PG_POOL_MAX_LIMIT,
  PG_POOL_MAX_MIN,
  resolvePgPoolMax,
} from '../db/index';
import { Database } from './db';
import {
  clearLastSentEmail,
  getLastSentEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './email-service';
import {
  classifyDatabaseError,
  domainHttpError,
  rateLimitUnavailableError,
} from './infrastructure/error-classifier';
import { createGracefulShutdownController } from './infrastructure/graceful-shutdown';
import { createHealthRouter } from './infrastructure/health-routes';
import { PgPoolTelemetry, type PoolLikeStats } from './infrastructure/pg-pool-telemetry';
import {
  csrfProtectionMiddleware,
  getAllowedOrigins,
  parseCsrfAllowedOrigins,
  parseOrigin,
} from './infrastructure/security-middleware';
import {
  logCsrfRejected,
  logPoolSaturation,
  logRateLimitBlocked,
  resetSecurityLogFloodState,
  resetStructuredLogSink,
  sanitizeRouteIdentifier,
  setStructuredLogSink,
} from './infrastructure/structured-logger';
import { createJsonRepositoryBundle } from './repositories/json/index';
import type { RepositoryBundle } from './repositories/interfaces';
import { AuthService, resetAuthRateLimiters } from './services/auth.service';

async function startTempServer(app: express.Express): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function createTempJsonEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codepath-4b21-'));
  const dbFile = path.join(dir, 'test-db.json');
  const db = new Database({
    dataDir: dir,
    dbFile,
    backupDir: path.join(dir, 'backups'),
    isTestIsolated: true,
  });
  const repos = createJsonRepositoryBundle(() => db);
  return {
    db,
    repos,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

afterEach(() => {
  resetStructuredLogSink();
  resetSecurityLogFloodState();
  clearLastSentEmail();
  resetAuthRateLimiters();
});

// =============================================================================
// MODULE A: HEALTH / READINESS & GRACEFUL SHUTDOWN
// =============================================================================
describe('Stage 4B.21 Module A1/A2 — /healthz & /readyz', () => {
  it('GET /healthz returns 200 {"status":"ok"} with Cache-Control: no-store and zero DB calls', async () => {
    let dbCheckCalls = 0;
    const app = express();
    app.use(
      createHealthRouter({
        getDriver: () => 'postgres',
        checkPostgresReady: async () => {
          dbCheckCalls += 1;
          return false;
        },
      })
    );

    const { baseUrl, close } = await startTempServer(app);
    try {
      const res = await fetch(`${baseUrl}/healthz`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const body = await res.json();
      assert.deepEqual(body, { status: 'ok' });
      assert.equal(dbCheckCalls, 0);
    } finally {
      await close();
    }
  });

  it('GET /readyz returns 200 {"status":"ready"} when PG is healthy and caches short burst', async () => {
    let nowMs = 1_000;
    let dbCheckCalls = 0;
    const app = express();
    app.use(
      createHealthRouter({
        getDriver: () => 'postgres',
        checkPostgresReady: async () => {
          dbCheckCalls += 1;
          return true;
        },
        readyCacheTtlMs: 2_000,
        now: () => nowMs,
      })
    );

    const { baseUrl, close } = await startTempServer(app);
    try {
      const [r1, r2, r3] = await Promise.all([
        fetch(`${baseUrl}/readyz`),
        fetch(`${baseUrl}/readyz`),
        fetch(`${baseUrl}/readyz`),
      ]);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 200);
      assert.equal(r1.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await r1.json(), { status: 'ready' });
      assert.equal(dbCheckCalls, 1);

      // Still within 2s TTL
      nowMs += 1_500;
      const r4 = await fetch(`${baseUrl}/readyz`);
      assert.equal(r4.status, 200);
      assert.equal(dbCheckCalls, 1);

      // Past TTL -> re-checks
      nowMs += 1_000;
      const r5 = await fetch(`${baseUrl}/readyz`);
      assert.equal(r5.status, 200);
      assert.equal(dbCheckCalls, 2);
    } finally {
      await close();
    }
  });

  it('GET /readyz returns 503 {"status":"unavailable"} with zero leak on DB failure or timeout', async () => {
    const appFail = express();
    appFail.use(
      createHealthRouter({
        getDriver: () => 'postgres',
        checkPostgresReady: async () => {
          throw new Error('FATAL: password authentication failed for postgres://user:secret@ep-xyz.neon.tech/neondb');
        },
        readyCacheTtlMs: 0,
      })
    );

    const srvFail = await startTempServer(appFail);
    try {
      const res = await fetch(`${srvFail.baseUrl}/readyz`);
      assert.equal(res.status, 503);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const text = await res.text();
      assert.equal(text, '{"status":"unavailable"}');
      assert.ok(!text.includes('neon'));
      assert.ok(!text.includes('FATAL'));
    } finally {
      await srvFail.close();
    }

    const appTimeout = express();
    appTimeout.use(
      createHealthRouter({
        getDriver: () => 'postgres',
        checkPostgresReady: () => new Promise<boolean>(() => {}), // never resolves
        readyTimeoutMs: 120,
        readyCacheTtlMs: 0,
      })
    );
    const srvTimeout = await startTempServer(appTimeout);
    try {
      const start = Date.now();
      const res = await fetch(`${srvTimeout.baseUrl}/readyz`);
      const elapsed = Date.now() - start;
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), { status: 'unavailable' });
      assert.ok(elapsed < 1000, `Expected bounded timeout, took ${elapsed}ms`);
    } finally {
      await srvTimeout.close();
    }
  });

  it('GET /readyz returns 200 {"status":"ready"} in json mode without calling PG check', async () => {
    let pgCalled = false;
    const app = express();
    app.use(
      createHealthRouter({
        getDriver: () => 'json',
        checkPostgresReady: async () => {
          pgCalled = true;
          return false;
        },
      })
    );
    const { baseUrl, close } = await startTempServer(app);
    try {
      const res = await fetch(`${baseUrl}/readyz`);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { status: 'ready' });
      assert.equal(pgCalled, false);
    } finally {
      await close();
    }
  });
});

describe('Stage 4B.21 Module A3 — Graceful Shutdown Controller', () => {
  it('handles normal SIGTERM cleanly, idempotently on repeated signals, and closes DB pool once', async () => {
    const events: string[] = [];
    let stopSchedulerCalls = 0;
    let stopTelemetryCalls = 0;
    let serverCloseCalls = 0;
    let closeIdleCalls = 0;
    let closeAllCalls = 0;
    let dbCloseCalls = 0;
    const exitCodes: number[] = [];

    const controller = createGracefulShutdownController({
      server: {
        close(cb?: (err?: Error) => void) {
          serverCloseCalls += 1;
          events.push('server.close');
          setTimeout(() => cb?.(), 10);
        },
        closeIdleConnections() {
          closeIdleCalls += 1;
          events.push('server.closeIdleConnections');
        },
        closeAllConnections() {
          closeAllCalls += 1;
          events.push('server.closeAllConnections');
        },
      },
      stopCleanupScheduler: () => {
        stopSchedulerCalls += 1;
        events.push('stopCleanupScheduler');
      },
      stopPoolTelemetry: () => {
        stopTelemetryCalls += 1;
        events.push('stopPoolTelemetry');
      },
      closeDatabasePool: async () => {
        dbCloseCalls += 1;
        events.push('closeDatabasePool');
      },
      hardTimeoutMs: 500,
      onExit: (code) => {
        exitCodes.push(code);
        events.push(`exit:${code}`);
      },
    });

    setStructuredLogSink(() => {});
    const [r1, r2, r3] = await Promise.all([
      controller.shutdown('SIGTERM'),
      controller.shutdown('SIGINT'),
      controller.shutdown('SIGTERM'),
    ]);

    assert.equal(controller.isShuttingDown(), true);
    assert.deepEqual(r1, { forcedTimeout: false, exitCode: 0 });
    assert.deepEqual(r2, { forcedTimeout: false, exitCode: 0 });
    assert.deepEqual(r3, { forcedTimeout: false, exitCode: 0 });
    assert.equal(stopSchedulerCalls, 1);
    assert.equal(stopTelemetryCalls, 1);
    assert.equal(serverCloseCalls, 1);
    assert.equal(closeIdleCalls, 1);
    assert.equal(closeAllCalls, 0);
    assert.equal(dbCloseCalls, 1);
    assert.deepEqual(exitCodes, [0]);
    assert.ok(events.indexOf('stopCleanupScheduler') < events.indexOf('server.close'));
    assert.ok(events.indexOf('server.close') < events.indexOf('closeDatabasePool'));
    assert.ok(events.indexOf('closeDatabasePool') < events.indexOf('exit:0'));
  });

  it('triggers hard-timeout fallback when server.close hangs, calling closeAllConnections and closing DB pool once', async () => {
    let closeAllCalls = 0;
    let dbCloseCalls = 0;
    const exitCodes: number[] = [];

    const controller = createGracefulShutdownController({
      server: {
        close() {
          // Simulates hanging keep-alive / slow request that never invokes callback
        },
        closeIdleConnections() {},
        closeAllConnections() {
          closeAllCalls += 1;
        },
      },
      stopCleanupScheduler: () => {},
      stopPoolTelemetry: () => {},
      closeDatabasePool: async () => {
        dbCloseCalls += 1;
      },
      hardTimeoutMs: 80,
      onExit: (code) => exitCodes.push(code),
    });

    setStructuredLogSink(() => {});
    const result = await controller.shutdown('SIGTERM');
    assert.deepEqual(result, { forcedTimeout: true, exitCode: 0 });
    assert.equal(closeAllCalls, 1);
    assert.equal(dbCloseCalls, 1);
    assert.deepEqual(exitCodes, [0]);

    // Safe no-op when pool was never created
    await closeDatabasePool();
  });
});

// =============================================================================
// MODULE B: CONFIGURABLE PG_POOL_MAX
// =============================================================================
describe('Stage 4B.21 Module B — PG_POOL_MAX Configuration & Validation', () => {
  it('defaults to 10 in production and development when unset or empty', () => {
    assert.equal(resolvePgPoolMax({ NODE_ENV: 'production' }, true), PG_POOL_MAX_DEFAULT_PROD);
    assert.equal(resolvePgPoolMax({ NODE_ENV: 'development' }, false), PG_POOL_MAX_DEFAULT_DEV);
    assert.equal(resolvePgPoolMax({ PG_POOL_MAX: '   ' }, true), 10);
    assert.equal(PG_POOL_MAX_MIN, 2);
    assert.equal(PG_POOL_MAX_LIMIT, 20);
  });

  it('accepts valid integer values from 2 through 20', () => {
    assert.equal(resolvePgPoolMax({ PG_POOL_MAX: '2' }, true), 2);
    assert.equal(resolvePgPoolMax({ PG_POOL_MAX: '10' }, true), 10);
    assert.equal(resolvePgPoolMax({ PG_POOL_MAX: '20' }, true), 20);
    assert.equal(resolvePgPoolMax({ PG_POOL_MAX: ' 14 ' }, false), 14);
  });

  it('rejects out-of-range, negative, decimal, and non-numeric values without silent coercion', () => {
    const invalidValues = ['0', '1', '21', '100', '-5', '3.5', '10.0', 'abc', '10px', 'NaN', 'Infinity'];
    for (const val of invalidValues) {
      assert.throws(
        () => resolvePgPoolMax({ PG_POOL_MAX: val }, true),
        /PG_POOL_MAX/,
        `Expected PG_POOL_MAX="${val}" to throw`
      );
    }
  });

  it('propagates PG_POOL_MAX into createPoolConfig while preserving strict TLS', () => {
    const cfg = createPoolConfig(
      'postgres://u:secretpass@ep-cool-pooler.us-east-2.aws.neon.tech/neondb?sslmode=disable',
      true,
      { NODE_ENV: 'production', PG_POOL_MAX: '7' }
    );
    assert.equal(cfg.max, 7);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: true });
    assert.ok(!String(cfg.connectionString).includes('sslmode='));
  });
});

// =============================================================================
// MODULE C: MULTI-ORIGIN CSRF_ALLOWED_ORIGINS & STRICT CSRF MIDDLEWARE
// =============================================================================
describe('Stage 4B.21 Module C — Multi-Origin CSRF_ALLOWED_ORIGINS Validation', () => {
  it('parses valid comma-separated HTTPS origins and normalizes trailing slashes & default ports', () => {
    const { validOrigins, rejectedCount } = parseCsrfAllowedOrigins(
      ' https://codepath.id/ , https://www.codepath.id:443 , https://App.CodePath.ID:8443/ ',
      { isProduction: true }
    );
    assert.equal(rejectedCount, 0);
    assert.deepEqual([...validOrigins].sort(), [
      'https://app.codepath.id:8443',
      'https://codepath.id',
      'https://www.codepath.id',
    ]);
  });

  it('rejects http, localhost, wildcards, credentials, non-root paths, queries, fragments, and malformed entries in prod', () => {
    const badEntries = [
      'http://codepath.id',
      'https://localhost:3000',
      'https://127.0.0.1:3000',
      'https://[::1]:3000',
      '*',
      'https://*.codepath.id',
      'https://user:pass@codepath.id',
      'https://codepath.id/admin',
      'https://codepath.id/?foo=bar',
      'https://codepath.id?',
      'https://codepath.id/#hash',
      'https://codepath.id#',
      'ftp://codepath.id',
      'not-a-url',
      '',
    ];
    const { validOrigins, rejectedCount } = parseCsrfAllowedOrigins(badEntries.join(','), {
      isProduction: true,
    });
    assert.equal(validOrigins.size, 0);
    assert.equal(rejectedCount, badEntries.length);
  });

  it('allows http and localhost origins in non-production environments', () => {
    const { validOrigins, rejectedCount } = parseCsrfAllowedOrigins(
      'http://localhost:3000/,http://127.0.0.1:5173',
      { isProduction: false }
    );
    assert.equal(rejectedCount, 0);
    assert.deepEqual([...validOrigins].sort(), [
      'http://127.0.0.1:5173',
      'http://localhost:3000',
    ]);
  });

  it('merges PUBLIC_APP_URL, APP_URL, and CSRF_ALLOWED_ORIGINS cleanly and fails closed when empty in prod', () => {
    const merged = getAllowedOrigins(undefined, {
      NODE_ENV: 'production',
      PUBLIC_APP_URL: 'https://codepath.id/',
      APP_URL: 'https://codepath-svc.run.app',
      CSRF_ALLOWED_ORIGINS: 'https://www.codepath.id,http://insecure.example.com,https://evil.com/path',
    });
    assert.deepEqual([...merged].sort(), [
      'https://codepath-svc.run.app',
      'https://codepath.id',
      'https://www.codepath.id',
    ]);

    const emptyProd = getAllowedOrigins(
      { get: () => 'localhost:3000' } as unknown as express.Request,
      {
        NODE_ENV: 'production',
        PUBLIC_APP_URL: 'http://localhost:3000',
        APP_URL: '',
        CSRF_ALLOWED_ORIGINS: 'https://*.codepath.id,http://example.com',
      }
    );
    assert.equal(emptyProd.size, 0);
    assert.equal(parseOrigin('https://codepath.id/sub', { requireRootOriginOnly: true }), null);
  });

  it('enforces multi-origin CSRF in production HTTP requests while preserving pure Bearer auth', async () => {
    const savedEnv = {
      NODE_ENV: process.env.NODE_ENV,
      PUBLIC_APP_URL: process.env.PUBLIC_APP_URL,
      APP_URL: process.env.APP_URL,
      CSRF_ALLOWED_ORIGINS: process.env.CSRF_ALLOWED_ORIGINS,
    };

    const capturedLogs: string[] = [];
    setStructuredLogSink((_sev, line) => capturedLogs.push(line));

    const app = express();
    app.use(cookieParser());
    app.use(csrfProtectionMiddleware);
    app.post('/api/test-mutation', (_req, res) => res.status(200).json({ ok: true }));

    const { baseUrl, close } = await startTempServer(app);
    try {
      process.env.NODE_ENV = 'production';
      process.env.PUBLIC_APP_URL = 'https://codepath.id';
      process.env.APP_URL = '';
      process.env.CSRF_ALLOWED_ORIGINS = 'https://www.codepath.id,https://staging.codepath.id';

      // Allowed secondary origin from CSRF_ALLOWED_ORIGINS
      const okRes = await fetch(`${baseUrl}/api/test-mutation`, {
        method: 'POST',
        headers: {
          Cookie: 'codepath_session=secret-session-cookie-value',
          Origin: 'https://www.codepath.id',
        },
      });
      assert.equal(okRes.status, 200);

      // Disallowed origin -> 403 + zero-PII structured log
      const badRes = await fetch(`${baseUrl}/api/test-mutation`, {
        method: 'POST',
        headers: {
          Cookie: 'codepath_session=secret-session-cookie-value',
          Origin: 'https://attacker.example',
        },
      });
      assert.equal(badRes.status, 403);
      const badJson = await badRes.json();
      assert.equal(badJson.code, 'CSRF_ORIGIN_REJECTED');

      // Origin: null -> 403
      const nullOriginRes = await fetch(`${baseUrl}/api/test-mutation`, {
        method: 'POST',
        headers: {
          Cookie: 'codepath_session=secret-session-cookie-value',
          Origin: 'null',
        },
      });
      assert.equal(nullOriginRes.status, 403);

      // Pure Bearer token without cookie -> allowed even with cross-origin header
      const bearerRes = await fetch(`${baseUrl}/api/test-mutation`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer demo-token-123',
          Origin: 'https://external-client.example',
        },
      });
      assert.equal(bearerRes.status, 200);

      // Empty production allowlist -> fail-closed 403
      process.env.PUBLIC_APP_URL = '';
      process.env.CSRF_ALLOWED_ORIGINS = '';
      const failClosedRes = await fetch(`${baseUrl}/api/test-mutation`, {
        method: 'POST',
        headers: {
          Cookie: 'codepath_session=secret-session-cookie-value',
          Origin: 'https://codepath.id',
        },
      });
      assert.equal(failClosedRes.status, 403);

      // Verify structured security logs contain zero cookies, tokens, or raw origins
      assert.ok(capturedLogs.length >= 3);
      for (const line of capturedLogs) {
        const parsed = JSON.parse(line);
        assert.equal(parsed.component, 'CodePathSecurity');
        assert.equal(parsed.event, 'csrf_rejected');
        assert.equal(parsed.severity, 'WARNING');
        assert.ok(!line.includes('secret-session-cookie-value'));
        assert.ok(!line.includes('attacker.example'));
      }
    } finally {
      process.env.NODE_ENV = savedEnv.NODE_ENV;
      if (savedEnv.PUBLIC_APP_URL === undefined) delete process.env.PUBLIC_APP_URL;
      else process.env.PUBLIC_APP_URL = savedEnv.PUBLIC_APP_URL;
      if (savedEnv.APP_URL === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = savedEnv.APP_URL;
      if (savedEnv.CSRF_ALLOWED_ORIGINS === undefined) delete process.env.CSRF_ALLOWED_ORIGINS;
      else process.env.CSRF_ALLOWED_ORIGINS = savedEnv.CSRF_ALLOWED_ORIGINS;
      await close();
    }
  });
});

// =============================================================================
// MODULE D: STRUCTURED ZERO-PII SECURITY LOGGING & FLOOD PROTECTION
// =============================================================================
describe('Stage 4B.21 Module D — Structured Security Logs & Flood Protection', () => {
  it('sanitizes routes (strips query, UUID, tokens, numeric IDs) and enforces zero-PII JSON format', () => {
    assert.equal(
      sanitizeRouteIdentifier('/api/admin/users/550e8400-e29b-41d4-a716-446655440000/12345?token=secret123#frag'),
      '/api/admin/users/:uuid/:id'
    );
    assert.equal(
      sanitizeRouteIdentifier('/api/auth/reset/abcdef0123456789abcdef0123456789'),
      '/api/auth/reset/:token'
    );

    const lines: string[] = [];
    setStructuredLogSink((_sev, line) => lines.push(line));

    logCsrfRejected({
      method: 'post',
      route: '/api/auth/login?email=user@example.com',
      reason: 'origin_not_allowed',
    });
    logRateLimitBlocked({ scope: 'login', retryAfterSeconds: 42.3 });
    logPoolSaturation({ totalCount: 10, idleCount: 0, waitingCount: 3, maxConnections: 10 });

    assert.equal(lines.length, 3);
    const csrfEntry = JSON.parse(lines[0]);
    assert.equal(csrfEntry.event, 'csrf_rejected');
    assert.equal(csrfEntry.method, 'POST');
    assert.equal(csrfEntry.route, '/api/auth/login');
    assert.ok(!lines[0].includes('user@example.com'));

    const rlEntry = JSON.parse(lines[1]);
    assert.equal(rlEntry.event, 'rate_limit_blocked');
    assert.equal(rlEntry.scope, 'login');
    assert.equal(rlEntry.retry_after_seconds, 43);

    const poolEntry = JSON.parse(lines[2]);
    assert.equal(poolEntry.event, 'pool_saturation');
    assert.equal(poolEntry.waiting_count, 3);
    assert.equal(poolEntry.max_connections, 10);
  });

  it('caps burst security logs per 60s window and reports suppressed count on next window', () => {
    let nowMs = 10_000;
    const lines: string[] = [];
    setStructuredLogSink((_sev, line) => lines.push(line));

    let emitted = 0;
    for (let i = 0; i < 30; i += 1) {
      if (logRateLimitBlocked({ scope: 'login', retryAfterSeconds: 60, now: () => nowMs })) {
        emitted += 1;
      }
    }
    assert.equal(emitted, 20);
    assert.equal(lines.length, 20);

    // Advance past 60s window
    nowMs += 61_000;
    const allowedAfterWindow = logRateLimitBlocked({
      scope: 'login',
      retryAfterSeconds: 60,
      now: () => nowMs,
    });
    assert.equal(allowedAfterWindow, true);
    const resumedEntry = JSON.parse(lines[lines.length - 1]);
    assert.equal(resumedEntry.suppressed_in_previous_window, 10);
  });
});

// =============================================================================
// MODULE E: POSTGRESQL POOL TELEMETRY
// =============================================================================
describe('Stage 4B.21 Module E — PgPoolTelemetry', () => {
  it('stays inactive in json mode and NODE_ENV=test by default, and prevents duplicate timers', () => {
    const fakePool = Object.assign(new EventEmitter(), {
      totalCount: 1,
      idleCount: 1,
      waitingCount: 0,
      options: { max: 10 },
    }) as unknown as PoolLikeStats;

    const jsonTelemetry = new PgPoolTelemetry({
      getDriver: () => 'json',
      getPool: () => fakePool,
      getMaxConnections: () => 10,
      allowInTest: true,
    });
    assert.equal(jsonTelemetry.start(), false);
    assert.equal(jsonTelemetry.isRunning(), false);
    assert.equal(jsonTelemetry.hasActiveTimer(), false);

    const testEnvTelemetry = new PgPoolTelemetry({
      getDriver: () => 'postgres',
      getPool: () => fakePool,
      getMaxConnections: () => 10,
      env: { NODE_ENV: 'test' },
    });
    assert.equal(testEnvTelemetry.start(), false);

    const pgTelemetry = new PgPoolTelemetry({
      getDriver: () => 'postgres',
      getPool: () => fakePool,
      getMaxConnections: () => 10,
      intervalMs: 60_000,
      allowInTest: true,
    });
    assert.equal(pgTelemetry.start(), true);
    assert.equal(pgTelemetry.start(), true); // idempotent
    assert.equal(pgTelemetry.hasActiveTimer(), true);
    assert.equal((fakePool as unknown as EventEmitter).listenerCount('acquire'), 1);

    pgTelemetry.stop();
    assert.equal(pgTelemetry.isRunning(), false);
    assert.equal(pgTelemetry.hasActiveTimer(), false);
    assert.equal((fakePool as unknown as EventEmitter).listenerCount('acquire'), 0);
  });

  it('detects saturation via acquire hook & checkNow, debounces logs, and ignores healthy pool', () => {
    let nowMs = 5_000;
    const saturationEvents: Array<{ waitingCount: number; totalCount: number }> = [];
    const emitter = new EventEmitter();
    const fakePool = Object.assign(emitter, {
      totalCount: 4,
      idleCount: 2,
      waitingCount: 0,
      options: { max: 10 },
    });

    const telemetry = new PgPoolTelemetry({
      getDriver: () => 'postgres',
      getPool: () => fakePool as unknown as PoolLikeStats,
      getMaxConnections: () => 10,
      intervalMs: 60_000,
      debounceMs: 60_000,
      allowInTest: true,
      now: () => nowMs,
      onSaturation: (snap) => {
        saturationEvents.push({ waitingCount: snap.waitingCount, totalCount: snap.totalCount });
      },
    });

    telemetry.start();
    try {
      // Healthy pool -> no saturation
      emitter.emit('acquire');
      assert.equal(saturationEvents.length, 0);

      // Exhausted pool (idleCount === 0 && totalCount >= max) -> triggers once
      fakePool.totalCount = 10;
      fakePool.idleCount = 0;
      fakePool.waitingCount = 2;
      emitter.emit('acquire');
      assert.equal(saturationEvents.length, 1);
      assert.deepEqual(saturationEvents[0], { waitingCount: 2, totalCount: 10 });

      // Debounced within 60s
      nowMs += 30_000;
      const debounced = telemetry.checkNow();
      assert.equal(debounced.saturated, true);
      assert.equal(debounced.logged, false);
      assert.equal(saturationEvents.length, 1);

      // Fires again after debounce window
      nowMs += 31_000;
      const reEmitted = telemetry.checkNow();
      assert.equal(reEmitted.logged, true);
      assert.equal(saturationEvents.length, 2);
    } finally {
      telemetry.stop();
    }
  });
});

// =============================================================================
// MODULE F: ASYNC BCRYPT & TRANSACTION SAFETY
// =============================================================================
describe('Stage 4B.21 Module F — Async bcrypt & Hashing Outside DB Transactions', () => {
  it('has zero synchronous bcrypt calls (hashSync/compareSync/genSaltSync) in production request-path modules', () => {
    const prodRequestFiles = [
      'src/backend/services/auth.service.ts',
      'src/backend/services/admin.service.ts',
      'src/backend/repositories/postgres/token.repository.ts',
      'src/backend/repositories/json/token.repository.ts',
      'src/backend/api.ts',
    ];
    for (const relPath of prodRequestFiles) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      assert.equal(
        /\b(?:hashSync|compareSync|genSaltSync)\b/.test(content),
        false,
        `Unexpected sync bcrypt call found in ${relPath}`
      );
    }
  });

  it('uses a valid static cost-10 dummy bcrypt hash for non-existent user login timing protection', async () => {
    const authContent = fs.readFileSync(
      path.resolve(process.cwd(), 'src/backend/services/auth.service.ts'),
      'utf8'
    );
    const match = authContent.match(/DUMMY_PASSWORD_HASH\s*=\s*'([^']+)'/);
    assert.ok(match && match[1], 'Expected static DUMMY_PASSWORD_HASH constant');
    assert.equal(match[1].length, 60);
    assert.ok(match[1].startsWith('$2b$10$'));
    assert.equal(await bcrypt.compare('wrong-password-123', match[1]), false);
  });

  it('executes bcrypt.hash OUTSIDE DB transactions for resetPassword & acceptInvitation and preserves single-use safety', async () => {
    const { db, repos, cleanup } = createTempJsonEnv();
    try {
      const order: string[] = [];
      let txDepth = 0;

      // Wrap repos to assert bcrypt.hash happens strictly when txDepth === 0
      const origHash = bcrypt.hash.bind(bcrypt);
      let hashCallsDuringTx = 0;
      let totalHashCalls = 0;
      const wrappedRepos: RepositoryBundle = {
        ...repos,
        async runInTransaction(contract, work) {
          order.push(`tx_start:${contract}`);
          txDepth += 1;
          try {
            return await repos.runInTransaction(contract, work);
          } finally {
            txDepth -= 1;
            order.push(`tx_end:${contract}`);
          }
        },
      };

      const mutableBcrypt = bcrypt as unknown as { hash: typeof bcrypt.hash };
      const savedHash = mutableBcrypt.hash;
      mutableBcrypt.hash = (async (s: string, salt: number | string) => {
        totalHashCalls += 1;
        order.push(`bcrypt_hash:txDepth=${txDepth}`);
        if (txDepth > 0) hashCallsDuringTx += 1;
        return origHash(s, salt);
      }) as typeof bcrypt.hash;

      try {
        const auth = new AuthService(() => wrappedRepos);

        // 1. Register + login + unknown user login
        const reg = await auth.registerStudent({
          name: 'Budi Async',
          email: 'budi.async@example.com',
          password: 'Password123!',
          confirmPassword: 'Password123!',
          baseUrl: 'https://codepath.id',
        });
        assert.equal(reg.user.role, 'STUDENT');
        await repos.users.setEmailVerified(reg.user.id, true);

        const loginOk = await auth.login({
          email: 'budi.async@example.com',
          password: 'Password123!',
        });
        assert.equal(loginOk.user.email, 'budi.async@example.com');

        await assert.rejects(
          () => auth.login({ email: 'nobody.exists@example.com', password: 'Password123!' }),
          (err: { statusCode?: number }) => err?.statusCode === 401
        );

        // 2. Password reset: invalid token fails BEFORE bcrypt.hash
        const hashCountBeforeInvalid = totalHashCalls;
        await assert.rejects(
          () =>
            auth.resetPassword({
              token: 'f'.repeat(64),
              password: 'NewPassword123!',
              confirmPassword: 'NewPassword123!',
            }),
          (err: { statusCode?: number }) => err?.statusCode === 400
        );
        assert.equal(totalHashCalls, hashCountBeforeInvalid, 'Invalid reset token must not spend bcrypt CPU');

        // Valid reset token: hashes outside transaction, succeeds once, second reuse fails
        const createdUser = db.findUserByEmail('budi.async@example.com');
        assert.ok(createdUser);
        const { rawToken } = db.createPasswordResetToken(createdUser);

        order.length = 0;
        const resetRes = await auth.resetPassword({
          token: rawToken,
          password: 'NewPassword456!',
          confirmPassword: 'NewPassword456!',
        });
        assert.equal(resetRes.success, true);
        assert.equal(hashCallsDuringTx, 0, 'bcrypt.hash must NEVER execute inside a DB transaction');
        assert.ok(
          order.indexOf('bcrypt_hash:txDepth=0') < order.indexOf('tx_start:PASSWORD_RESET_SINGLE_USE')
        );

        // Replay of used single-use token rejected
        await assert.rejects(
          () =>
            auth.resetPassword({
              token: rawToken,
              password: 'AnotherPassword789!',
              confirmPassword: 'AnotherPassword789!',
            }),
          (err: { statusCode?: number }) => err?.statusCode === 400
        );

        // New password works for login
        const relogin = await auth.login({
          email: 'budi.async@example.com',
          password: 'NewPassword456!',
        });
        assert.equal(relogin.user.email, 'budi.async@example.com');

        // 3. Admin invitation acceptance: hashes outside transaction
        const rawInvToken = crypto.randomBytes(32).toString('hex');
        const invTokenHash = crypto.createHash('sha256').update(rawInvToken).digest('hex');
        db.createAdminInvitation({
          email: 'new.admin@example.com',
          name: 'Admin Async',
          role: 'ADMIN',
          tokenHash: invTokenHash,
          invitedByUserId: 'system',
          expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        });

        order.length = 0;
        const invRes = await auth.acceptInvitation({
          token: rawInvToken,
          name: 'Admin Async',
          password: 'AdminPassword123!',
          confirmPassword: 'AdminPassword123!',
        });
        assert.equal(invRes.statusCode, 201);
        assert.equal(invRes.user.role, 'ADMIN');
        assert.equal(hashCallsDuringTx, 0);
        assert.ok(
          order.indexOf('bcrypt_hash:txDepth=0') < order.indexOf('tx_start:ADMIN_INVITATION_ACCEPTANCE')
        );
      } finally {
        mutableBcrypt.hash = savedHash;
      }
    } finally {
      cleanup();
    }
  });
});

// =============================================================================
// MODULE G: EMAIL SERVICE MEMORY & TOKEN PROTECTION
// =============================================================================
describe('Stage 4B.21 Module G — Email Service lastSentEmail Guard', () => {
  it('stores lastSentEmail ONLY in NODE_ENV=test and never retains or returns it in development/production', async () => {
    const saved = {
      NODE_ENV: process.env.NODE_ENV,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
    };
    const origCreateTransport = nodemailer.createTransport;

    try {
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;

      // 1. NODE_ENV=test (simulated mode)
      process.env.NODE_ENV = 'test';
      const resetTest = await sendPasswordResetEmail({
        to: 'student@example.com',
        name: 'Student',
        resetUrl: 'https://codepath.id/?view=reset-password&token=test-reset-token-123',
      });
      assert.equal(resetTest.success, true);
      assert.equal(resetTest.simulated, true);
      assert.equal(getLastSentEmail()?.type, 'PASSWORD_RESET');

      const verifyTest = await sendVerificationEmail({
        to: 'student@example.com',
        name: 'Student',
        verifyUrl: 'https://codepath.id/?view=verify-email&token=test-verify-token-456',
      });
      assert.equal(verifyTest.success, true);
      assert.equal(getLastSentEmail()?.type, 'EMAIL_VERIFICATION');

      // Even if populated during test, reading under production returns null
      process.env.NODE_ENV = 'production';
      assert.equal(getLastSentEmail(), null);

      // 2. NODE_ENV=development (simulated) -> must not retain in memory
      process.env.NODE_ENV = 'development';
      await sendPasswordResetEmail({
        to: 'dev@example.com',
        name: 'Dev',
        resetUrl: 'https://codepath.id/?view=reset-password&token=dev-secret-token',
      });
      assert.equal(getLastSentEmail(), null);
      process.env.NODE_ENV = 'test';
      assert.equal(getLastSentEmail(), null, 'Development send must not store token in memory');

      // 3. NODE_ENV=production with mocked SMTP success & SMTP failure -> never retains in memory
      process.env.NODE_ENV = 'production';
      process.env.SMTP_HOST = 'smtp.mock.local';
      process.env.SMTP_USER = 'mock-user';
      process.env.SMTP_PASS = 'mock-pass';

      (nodemailer as unknown as { createTransport: unknown }).createTransport = () => ({
        sendMail: async () => ({ messageId: 'msg-ok-1' }),
      });

      const smtpOk = await sendVerificationEmail({
        to: 'prod@example.com',
        name: 'Prod User',
        verifyUrl: 'https://codepath.id/?view=verify-email&token=prod-secret-verify-token',
      });
      assert.equal(smtpOk.success, true);
      assert.equal(smtpOk.simulated, false);
      assert.equal(getLastSentEmail(), null);

      (nodemailer as unknown as { createTransport: unknown }).createTransport = () => ({
        sendMail: async () => {
          throw new Error('SMTP connection timeout');
        },
      });

      const smtpFail = await sendPasswordResetEmail({
        to: 'prod@example.com',
        name: 'Prod User',
        resetUrl: 'https://codepath.id/?view=reset-password&token=prod-secret-reset-token',
      });
      assert.equal(smtpFail.success, false);
      assert.equal(smtpFail.simulated, false);
      assert.equal(getLastSentEmail(), null);

      // Confirm nothing leaked into memory even when switching back to test
      process.env.NODE_ENV = 'test';
      assert.equal(getLastSentEmail(), null);
    } finally {
      (nodemailer as unknown as { createTransport: unknown }).createTransport = origCreateTransport;
      process.env.NODE_ENV = saved.NODE_ENV;
      if (saved.SMTP_HOST === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = saved.SMTP_HOST;
      if (saved.SMTP_USER === undefined) delete process.env.SMTP_USER;
      else process.env.SMTP_USER = saved.SMTP_USER;
      if (saved.SMTP_PASS === undefined) delete process.env.SMTP_PASS;
      else process.env.SMTP_PASS = saved.SMTP_PASS;
    }
  });
});

// =============================================================================
// MODULE H: .env.example COMPLETENESS & ZERO-SECRET AUDIT
// =============================================================================
describe('Stage 4B.21 Module H — .env.example Hardening Audit', () => {
  it('documents all 17 required environment variables without any real secrets', () => {
    const content = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
    const requiredVars = [
      'NODE_ENV',
      'PORT',
      'CODEPATH_DB_DRIVER',
      'CODEPATH_FREEZE_SOURCE',
      'DATABASE_URL',
      'DATABASE_URL_DIRECT',
      'PG_POOL_MAX',
      'PUBLIC_APP_URL',
      'APP_URL',
      'CSRF_ALLOWED_ORIGINS',
      'AUTH_RATE_LIMIT_HMAC_SECRET',
      'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS',
      'SMTP_HOST',
      'SMTP_PORT',
      'SMTP_USER',
      'SMTP_PASS',
      'SMTP_FROM',
    ];
    for (const varName of requiredVars) {
      assert.ok(
        new RegExp(`^${varName}=`, 'm').test(content),
        `Missing variable ${varName} in .env.example`
      );
    }

    // Zero real secrets check
    assert.ok(!/npg_[A-Za-z0-9]+/.test(content), 'Real Neon password pattern detected');
    assert.ok(!/ep-[a-z0-9-]+-[a-z0-9]+\.[a-z0-9-]+\.aws\.neon\.tech/.test(content), 'Real Neon host detected');
    assert.ok(!/re_[A-Za-z0-9]{20,}/.test(content), 'Real Resend API key pattern detected');
  });
});

// =============================================================================
// MODULE I: ERROR HANDLING RESILIENCE
// =============================================================================
describe('Stage 4B.21 Module I — Database & Rate Limit Error Classification Resilience', () => {
  it('classifies PostgreSQL timeouts and connection failures into clean 503 DATABASE_UNAVAILABLE', () => {
    const cases: unknown[] = [
      { code: '57014', message: 'canceling statement due to statement timeout' },
      { code: '53300', message: 'sorry, too many clients already' },
      { code: '08001', message: 'unable to connect' },
      { code: '08006', message: 'connection failure' },
      { code: 'ETIMEDOUT', message: 'connect ETIMEDOUT' },
      { code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' },
      { code: 'ECONNRESET', message: 'read ECONNRESET' },
      new Error('timeout exceeded when trying to connect'),
      new Error('Connection terminated unexpectedly'),
    ];

    for (const err of cases) {
      const classified = classifyDatabaseError(err);
      assert.ok(classified, `Expected error to be classified: ${JSON.stringify(err)}`);
      assert.equal(classified.statusCode, 503);
      assert.equal(classified.appCode, 'DATABASE_UNAVAILABLE');
      assert.ok(!classified.message.includes('ETIMEDOUT'));
      assert.ok(!classified.message.includes('57014'));
    }
  });

  it('preserves 429 TOO_MANY_REQUESTS Retry-After metadata and 503 RATE_LIMIT_UNAVAILABLE fail-closed contract', () => {
    const rlErr = domainHttpError(429, 'Terlalu banyak permintaan.', 'TOO_MANY_REQUESTS', {
      retryAfterSeconds: 12.1,
      rateLimitScope: 'login',
    });
    assert.equal(rlErr.statusCode, 429);
    assert.equal(rlErr.appCode, 'TOO_MANY_REQUESTS');
    assert.equal(rlErr.retryAfterSeconds, 13);
    assert.equal(rlErr.rateLimitScope, 'login');

    const unavail = rateLimitUnavailableError();
    assert.equal(unavail.statusCode, 503);
    assert.equal(unavail.appCode, 'RATE_LIMIT_UNAVAILABLE');
  });
});
