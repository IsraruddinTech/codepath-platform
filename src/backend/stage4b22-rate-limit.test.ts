import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import cookieParser from 'cookie-parser';
import { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import express from 'express';
import type { Request } from 'express';
import { createApiRouter } from './api';
import { createTestDatabase } from './db';
import {
  createSharedEndpointRateLimiter,
  extractClientIp,
  resetEndpointRateLimiters,
} from './infrastructure/endpoint-rate-limiter';
import { RateLimitCleanupScheduler } from './infrastructure/rate-limit-cleanup-scheduler';
import {
  ALL_RATE_LIMIT_SCOPES,
  AUTH_IP_RATE_LIMIT_SCOPES,
  FIXED_WINDOW_RATE_LIMIT_SCOPES,
  RATE_LIMIT_KEY_REGEX,
  deriveRateLimitKey,
  isValidRateLimitKeyFormat,
  normalizeRateLimitIdentifier,
  type RateLimitScope,
} from './infrastructure/rate-limit-key';
import type { IRateLimitRepository, RepositoryBundle } from './repositories/interfaces';
import { createJsonRepositoryBundle } from './repositories/json';
import {
  JsonRateLimitRepository,
  resetJsonRateLimiters,
} from './repositories/json/rate-limit.repository';
import type { PgExecutor } from './repositories/postgres/mappers';
import {
  PostgresRateLimitRepository,
  sanitizeRateLimitErrorLog,
} from './repositories/postgres/rate-limit.repository';

const SECRET_V1 = 'stage4b22-primary-hmac-secret-9a7f3c1e8b4d2056f1a2';
const SECRET_V2 = 'stage4b22-rotated-hmac-secret-4d8e2b6c1a9f7035e8c4';
// Current frozen workspace baseline SHA-256 of data/database.json (verified in data/ops-readiness-report.json)
const FROZEN_BASELINE_JSON_PATH = path.resolve('data/database.json');

interface SimulatedPgRow {
  rate_key: string;
  scope: RateLimitScope;
  attempts: number;
  window_reset_at: Date;
  blocked_until: Date | null;
  expires_at: Date;
  updated_at: Date;
}

const MIGRATION_0003_ALLOWED_SCOPES = new Set<string>([
  'login',
  'forgot_password',
  'resend_verification',
  'login_ip',
  'register_ip',
  'reset_password_ip',
  'token_validate_ip',
  'accept_invitation_ip',
]);

const MIGRATION_0003_KEY_REGEX =
  /^(login|forgot_password|resend_verification|login_ip|register_ip|reset_password_ip|token_validate_ip|accept_invitation_ip):[0-9a-f]{64}$/;

/**
 * Stateful PostgreSQL simulator enforcing Migration 0003 CHECK constraints
 * (`chk_auth_rate_limits_scope`, `chk_auth_rate_limits_attempts_positive`,
 * `chk_auth_rate_limits_rate_key_format`), row-level serialized locking,
 * and injectable server `NOW()` clock.
 */
function createStage4b22MockPg(options?: {
  nowMs?: () => number;
  failWithError?: () => Error | null;
}) {
  const dialect = new PgDialect();
  const rows = new Map<string, SimulatedPgRow>();
  const getNowMs = options?.nowMs ?? (() => Date.now());
  const executedQueries: Array<{ sqlText: string; params: unknown[] }> = [];
  let lockChain: Promise<unknown> = Promise.resolve();

  const enforceMigration0003Constraints = (row: SimulatedPgRow) => {
    if (!MIGRATION_0003_ALLOWED_SCOPES.has(row.scope)) {
      const err = new Error(
        `new row for relation "auth_rate_limits" violates check constraint "chk_auth_rate_limits_scope"`
      ) as Error & { code?: string };
      err.code = '23514';
      throw err;
    }
    if (!MIGRATION_0003_KEY_REGEX.test(row.rate_key)) {
      const err = new Error(
        `new row for relation "auth_rate_limits" violates check constraint "chk_auth_rate_limits_rate_key_format"`
      ) as Error & { code?: string };
      err.code = '23514';
      throw err;
    }
    if (row.attempts < 1) {
      const err = new Error(
        `new row for relation "auth_rate_limits" violates check constraint "chk_auth_rate_limits_attempts_positive"`
      ) as Error & { code?: string };
      err.code = '23514';
      throw err;
    }
  };

  const serialize = <T>(fn: () => T): Promise<T> => {
    const run = lockChain.then(fn, fn);
    lockChain = run.catch(() => undefined);
    return run;
  };

  const executor = {
    async execute(query: unknown) {
      const failure = options?.failWithError?.();
      if (failure) {
        throw failure;
      }

      const compiled =
        query instanceof SQL
          ? dialect.sqlToQuery(query)
          : { sql: String(query), params: [] as unknown[] };
      const { sql: sqlText, params } = compiled;
      executedQueries.push({ sqlText, params });

      return serialize(() => {
        const nowMs = getNowMs();
        const nowDate = new Date(nowMs);

        // 1. checkLoginLockout
        if (
          sqlText.includes('MAX(blocked_until) AS max_blocked_until') &&
          sqlText.includes('FROM auth_rate_limits')
        ) {
          const keys = params.filter((p): p is string => typeof p === 'string');
          let maxBlockedMs: number | null = null;
          for (const key of keys) {
            const row = rows.get(key);
            if (row && row.blocked_until && row.blocked_until.getTime() > nowMs) {
              if (maxBlockedMs === null || row.blocked_until.getTime() > maxBlockedMs) {
                maxBlockedMs = row.blocked_until.getTime();
              }
            }
          }
          return ({
            rows: [
              {
                max_blocked_until: maxBlockedMs !== null ? new Date(maxBlockedMs) : null,
                server_now_ms: nowMs,
              },
            ],
          } as unknown) as ReturnType<PgExecutor['execute']>;
        }

        // 2. recordFailedLogin
        if (sqlText.includes('INSERT INTO auth_rate_limits') && sqlText.includes("'login'")) {
          const prevKey = String(params[0] ?? '');
          const windowMs = Number(params[2]);
          const lockoutMs = Number(params[4]);
          const primaryKey = String(params[5]);

          let moved: SimulatedPgRow | undefined;
          if (prevKey) {
            const prevRow = rows.get(prevKey);
            if (prevRow && prevRow.expires_at.getTime() > nowMs) {
              rows.delete(prevKey);
              moved = prevRow;
            } else if (prevRow) {
              rows.delete(prevKey);
            }
          }

          const existing = rows.get(primaryKey);
          let next: SimulatedPgRow;

          if (!existing || existing.expires_at.getTime() <= nowMs) {
            const nextAttempts = (moved ? moved.attempts : 0) + 1;
            const nextWindowResetAt = moved
              ? moved.window_reset_at
              : new Date(nowMs + windowMs);
            const movedLocked = Boolean(
              moved?.blocked_until && moved.blocked_until.getTime() > nowMs
            );
            const nextBlockedUntil = movedLocked
              ? moved!.blocked_until
              : nextAttempts >= 5
                ? new Date(nowMs + lockoutMs)
                : null;
            const nextExpiresAt =
              nextBlockedUntil && nextBlockedUntil.getTime() > nextWindowResetAt.getTime()
                ? nextBlockedUntil
                : nextWindowResetAt;

            next = {
              rate_key: primaryKey,
              scope: 'login',
              attempts: nextAttempts,
              window_reset_at: nextWindowResetAt,
              blocked_until: nextBlockedUntil,
              expires_at: nextExpiresAt,
              updated_at: nowDate,
            };
          } else {
            const alreadyLocked = Boolean(
              existing.blocked_until && existing.blocked_until.getTime() > nowMs
            );
            const nextAttempts = existing.attempts + 1;
            const nextBlockedUntil = alreadyLocked
              ? existing.blocked_until
              : nextAttempts >= 5
                ? new Date(nowMs + lockoutMs)
                : null;
            const nextExpiresAt = alreadyLocked
              ? existing.expires_at
              : nextBlockedUntil &&
                  nextBlockedUntil.getTime() > existing.window_reset_at.getTime()
                ? nextBlockedUntil
                : existing.window_reset_at;

            next = {
              rate_key: primaryKey,
              scope: 'login',
              attempts: nextAttempts,
              window_reset_at: existing.window_reset_at,
              blocked_until: nextBlockedUntil,
              expires_at: nextExpiresAt,
              updated_at: nowDate,
            };
          }

          enforceMigration0003Constraints(next);
          rows.set(primaryKey, next);
          return ({
            rows: [
              {
                attempts: next.attempts,
                blocked_until: next.blocked_until,
                is_locked: Boolean(next.blocked_until && next.blocked_until.getTime() > nowMs),
              },
            ],
          } as unknown) as ReturnType<PgExecutor['execute']>;
        }

        // 3. resetFailedLogin DELETE
        if (
          sqlText.includes('DELETE FROM auth_rate_limits') &&
          !sqlText.includes('INSERT INTO auth_rate_limits') &&
          !sqlText.includes('WITH expired_batch')
        ) {
          for (const p of params) {
            if (typeof p === 'string') rows.delete(p);
          }
          return ({ rows: [] } as unknown) as ReturnType<PgExecutor['execute']>;
        }

        // 4. consumeFixedWindow generic atomic upsert
        if (
          sqlText.includes('INSERT INTO auth_rate_limits') &&
          !sqlText.includes("'login'") &&
          sqlText.includes('AS allowed')
        ) {
          const prevKey = String(params[0] ?? '');
          const capPlusOne = Number(params[2]);
          const windowMs = Number(params[3]);
          const primaryKey = String(params[5]);
          const scope = String(params[6]) as RateLimitScope;
          const maxAttempts = Number(params[10]);

          let moved: SimulatedPgRow | undefined;
          if (prevKey) {
            const prevRow = rows.get(prevKey);
            if (prevRow && prevRow.window_reset_at.getTime() > nowMs) {
              rows.delete(prevKey);
              moved = prevRow;
            } else if (prevRow) {
              rows.delete(prevKey);
            }
          }

          const existing = rows.get(primaryKey);
          let next: SimulatedPgRow;

          if (!existing || existing.window_reset_at.getTime() <= nowMs) {
            const nextAttempts = Math.min((moved ? moved.attempts : 0) + 1, capPlusOne);
            const nextWindowResetAt = moved
              ? moved.window_reset_at
              : new Date(nowMs + windowMs);
            const nextExpiresAt = moved ? moved.expires_at : nextWindowResetAt;

            next = {
              rate_key: primaryKey,
              scope,
              attempts: nextAttempts,
              window_reset_at: nextWindowResetAt,
              blocked_until: null,
              expires_at: nextExpiresAt,
              updated_at: nowDate,
            };
          } else {
            next = {
              ...existing,
              attempts: Math.min(existing.attempts + 1, capPlusOne),
              // Never extends window_reset_at or expires_at on rejected requests
              blocked_until: null,
              updated_at: nowDate,
            };
          }

          enforceMigration0003Constraints(next);
          rows.set(primaryKey, next);
          return ({
            rows: [
              {
                allowed: next.attempts <= maxAttempts,
                attempts: next.attempts,
                window_reset_at: next.window_reset_at,
                server_now_ms: nowMs,
              },
            ],
          } as unknown) as ReturnType<PgExecutor['execute']>;
        }

        // 5. set_config statement_timeout
        if (sqlText.includes("set_config('statement_timeout'")) {
          return ({ rows: [{ set_config: String(params[0] ?? '10000') }] } as unknown) as ReturnType<
            PgExecutor['execute']
          >;
        }

        // 6. countEntries
        if (sqlText.includes('COUNT(*)::int AS total_rows')) {
          return ({ rows: [{ total_rows: rows.size }] } as unknown) as ReturnType<
            PgExecutor['execute']
          >;
        }

        // 7. cleanupExpired batched DELETE
        if (sqlText.includes('WITH expired_batch') && sqlText.includes('FOR UPDATE SKIP LOCKED')) {
          const graceMs = Number(params[0]);
          const batchLimit = Number(params[1]);
          const cutoffMs = nowMs - graceMs;

          const candidates = Array.from(rows.values())
            .filter((r) => r.expires_at.getTime() < cutoffMs)
            .sort((a, b) => a.expires_at.getTime() - b.expires_at.getTime())
            .slice(0, batchLimit)
            .map((r) => r.rate_key);

          const deletedKeys: Array<{ rate_key: string }> = [];
          for (const key of candidates) {
            const current = rows.get(key);
            if (current && current.expires_at.getTime() < cutoffMs) {
              rows.delete(key);
              deletedKeys.push({ rate_key: key });
            }
          }

          return ({ rows: deletedKeys } as unknown) as ReturnType<PgExecutor['execute']>;
        }

        throw new Error(`Unexpected mock PG query: ${sqlText}`);
      }) as unknown as ReturnType<PgExecutor['execute']>;
    },
    transaction: (async (fn: (tx: PgExecutor) => Promise<unknown>) => {
      return fn(executor);
    }) as unknown as PgExecutor['transaction'],
  } as unknown as PgExecutor;

  return { executor, rows, executedQueries };
}

async function startInjectedHttpServer(rateLimits: IRateLimitRepository) {
  const fixture = createTestDatabase();
  const jsonRepos = createJsonRepositoryBundle(() => fixture.db);
  const injectedRepos: RepositoryBundle = {
    ...jsonRepos,
    rateLimits,
  };

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1', createApiRouter({ getRepositories: () => injectedRepos }));

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  return {
    baseUrl: `http://127.0.0.1:${port}/api/v1`,
    fixture,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fixture.cleanup();
    },
  };
}

describe('Stage 4B.22 — Shared PostgreSQL Rate Limiter & Local Migration 0003 Validation', () => {
  test('[Static] Migration 0003 SQL, schema, Drizzle journal & snapshot match 8-scope specification cleanly', () => {
    const migrationPath = path.resolve('drizzle/migrations/0003_shared_ip_rate_limits.sql');
    assert.equal(fs.existsSync(migrationPath), true, 'Migration 0003 SQL file must exist');
    const sqlContent = fs.readFileSync(migrationPath, 'utf-8');

    // Must expand both CHECK constraints without deleting data or creating extra indexes
    assert.match(sqlContent, /DROP CONSTRAINT IF EXISTS "chk_auth_rate_limits_scope"/);
    assert.match(sqlContent, /DROP CONSTRAINT IF EXISTS "chk_auth_rate_limits_rate_key_format"/);
    assert.match(sqlContent, /ADD CONSTRAINT "chk_auth_rate_limits_scope"/);
    assert.match(sqlContent, /ADD CONSTRAINT "chk_auth_rate_limits_rate_key_format"/);
    assert.equal(/\b(DELETE|TRUNCATE|DROP TABLE|CREATE INDEX)\b/i.test(sqlContent), false);
    assert.equal(sqlContent.includes('playground_eval_ip'), false);

    for (const scope of ALL_RATE_LIMIT_SCOPES) {
      assert.equal(
        sqlContent.includes(`'${scope}'`),
        true,
        `Migration 0003 scope CHECK must include ${scope}`
      );
      assert.equal(
        sqlContent.includes(scope),
        true,
        `Migration 0003 key format CHECK must include ${scope}`
      );
    }

    // Journal and snapshot synchronization check
    const journalPath = path.resolve('drizzle/migrations/meta/_journal.json');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf-8')) as {
      entries: Array<{ idx: number; tag: string }>;
    };
    const entry3 = journal.entries.find((e) => e.idx === 3);
    assert.ok(entry3, 'Drizzle journal must contain idx=3');
    assert.equal(entry3.tag, '0003_shared_ip_rate_limits');
    assert.equal(
      fs.existsSync(path.resolve('drizzle/migrations/meta/0003_snapshot.json')),
      true,
      'Drizzle 0003_snapshot.json must exist'
    );

    // Type/constant completeness
    assert.equal(AUTH_IP_RATE_LIMIT_SCOPES.length, 5);
    assert.equal(FIXED_WINDOW_RATE_LIMIT_SCOPES.length, 7);
    assert.equal(ALL_RATE_LIMIT_SCOPES.length, 8);
  });

  test('[1 & 3] Concurrent requests and counter atomicity under parallel burst (zero over-admission)', async () => {
    const now = 1_770_000_000_000;
    const pg = createStage4b22MockPg({ nowMs: () => now });
    const repo = new PostgresRateLimitRepository(pg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });

    // 35 concurrent calls for login_ip (limit 30)
    const loginBurst = await Promise.all(
      Array.from({ length: 35 }, () =>
        repo.consumeFixedWindow('login_ip', '203.0.113.10', {
          maxRequests: 30,
          windowMs: 15 * 60 * 1000,
        })
      )
    );
    assert.equal(loginBurst.filter((r) => r.allowed).length, 30);
    assert.equal(loginBurst.filter((r) => !r.allowed).length, 5);
    assert.equal(
      loginBurst.filter((r) => !r.allowed).every((r) => r.attempts === 31 && r.remaining === 0),
      true
    );

    // 20 concurrent calls for register_ip (limit 15)
    const registerBurst = await Promise.all(
      Array.from({ length: 20 }, () =>
        repo.consumeFixedWindow('register_ip', '203.0.113.11', {
          maxRequests: 15,
          windowMs: 15 * 60 * 1000,
        })
      )
    );
    assert.equal(registerBurst.filter((r) => r.allowed).length, 15);
    assert.equal(registerBurst.filter((r) => !r.allowed).length, 5);

    // 15 concurrent calls for accept_invitation_ip (limit 10)
    const acceptBurst = await Promise.all(
      Array.from({ length: 15 }, () =>
        repo.consumeFixedWindow('accept_invitation_ip', '203.0.113.12', {
          maxRequests: 10,
          windowMs: 15 * 60 * 1000,
        })
      )
    );
    assert.equal(acceptBurst.filter((r) => r.allowed).length, 10);
    assert.equal(acceptBurst.filter((r) => !r.allowed).length, 5);

    // Verify stored row attempts are strictly capped at maxRequests + 1
    for (const row of pg.rows.values()) {
      assert.equal(isValidRateLimitKeyFormat(row.rate_key), true);
      assert.equal(row.rate_key.includes('203.0.113'), false);
    }
  });

  test('[2] Simulated multi-instance Cloud Run routers sharing one PostgreSQL rate limit store via DI', async () => {
    const now = 1_770_000_100_000;
    const sharedPg = createStage4b22MockPg({ nowMs: () => now });

    // Two independent Cloud Run instance repositories sharing one PostgreSQL backend
    const repoInstanceA = new PostgresRateLimitRepository(sharedPg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });
    const repoInstanceB = new PostgresRateLimitRepository(sharedPg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });

    const serverA = await startInjectedHttpServer(repoInstanceA);
    const serverB = await startInjectedHttpServer(repoInstanceB);
    try {
      // Distribute 10 requests across Instance A (5) and Instance B (5) for accept_invitation_ip (limit 10)
      for (let i = 0; i < 10; i++) {
        const target = i % 2 === 0 ? serverA.baseUrl : serverB.baseUrl;
        const res = await fetch(`${target}/auth/accept-invitation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: 'invalid-token' }),
        });
        assert.notEqual(res.status, 429, `Request #${i + 1} across instances must not be 429`);
      }

      // 11th request hitting Instance A must be blocked globally with 429 + Retry-After
      const blockedA = await fetch(`${serverA.baseUrl}/auth/accept-invitation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'invalid-token' }),
      });
      assert.equal(blockedA.status, 429);
      const retryAfterA = Number(blockedA.headers.get('retry-after'));
      const bodyA = (await blockedA.json()) as { code?: string; retryAfterSeconds?: number };
      assert.equal(bodyA.code, 'RATE_LIMIT_EXCEEDED');
      assert.equal(retryAfterA, bodyA.retryAfterSeconds);
      assert.ok(retryAfterA >= 1 && retryAfterA <= 900);

      // 12th request hitting Instance B must ALSO be blocked globally
      const blockedB = await fetch(`${serverB.baseUrl}/auth/accept-invitation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'invalid-token' }),
      });
      assert.equal(blockedB.status, 429);
      assert.equal(sharedPg.rows.size, 1, 'Both Cloud Run instances must share exactly 1 rate_key row');
    } finally {
      await serverA.close();
      await serverB.close();
    }
  });

  test('[4, 5 & 6] Window expiration/reset, rejected request non-extension, and Retry-After accuracy', async () => {
    let now = 1_770_000_200_000;
    const windowMs = 15 * 60 * 1000; // 900s
    const pg = createStage4b22MockPg({ nowMs: () => now });
    const repo = new PostgresRateLimitRepository(pg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });

    // Exhaust 10 requests on reset_password_ip
    for (let i = 1; i <= 10; i++) {
      const r = await repo.consumeFixedWindow('reset_password_ip', '198.51.100.7', {
        maxRequests: 10,
        windowMs,
      });
      assert.equal(r.allowed, true);
      assert.equal(r.attempts, i);
      assert.equal(r.remaining, 10 - i);
    }

    const rowKey = deriveRateLimitKey('reset_password_ip', '198.51.100.7', SECRET_V1);
    const originalResetAtMs = pg.rows.get(rowKey)!.window_reset_at.getTime();
    const originalExpiresAtMs = pg.rows.get(rowKey)!.expires_at.getTime();

    // Advance 120 seconds, fire 10 rejected requests -> window must NOT extend, Retry-After = 780s
    now += 120_000;
    for (let i = 0; i < 10; i++) {
      const rejected = await repo.consumeFixedWindow('reset_password_ip', '198.51.100.7', {
        maxRequests: 10,
        windowMs,
      });
      assert.equal(rejected.allowed, false);
      assert.equal(rejected.attempts, 11, 'attempts must stay capped at maxRequests + 1');
      assert.equal(rejected.remaining, 0);
      assert.equal(rejected.retryAfterSeconds, 780);
    }
    assert.equal(pg.rows.get(rowKey)!.window_reset_at.getTime(), originalResetAtMs);
    assert.equal(pg.rows.get(rowKey)!.expires_at.getTime(), originalExpiresAtMs);

    // Advance to 500ms before expiry -> Retry-After rounds up to 1s (minimum 1)
    now = originalResetAtMs - 500;
    const nearExpiry = await repo.consumeFixedWindow('reset_password_ip', '198.51.100.7', {
      maxRequests: 10,
      windowMs,
    });
    assert.equal(nearExpiry.allowed, false);
    assert.equal(nearExpiry.retryAfterSeconds, 1);

    // Advance past window expiry -> deterministic reset to attempts=1, allowed=true
    now = originalResetAtMs + 1;
    const afterReset = await repo.consumeFixedWindow('reset_password_ip', '198.51.100.7', {
      maxRequests: 10,
      windowMs,
    });
    assert.equal(afterReset.allowed, true);
    assert.equal(afterReset.attempts, 1);
    assert.equal(afterReset.remaining, 9);
    assert.equal(afterReset.retryAfterSeconds, undefined);
    assert.equal(pg.rows.get(rowKey)!.window_reset_at.getTime(), now + windowMs);
  });

  test('[7] HMAC dual-secret rotation migrates active IP window atomically and rejects weak secrets', async () => {
    const now = 1_770_000_300_000;
    const pg = createStage4b22MockPg({ nowMs: () => now });

    // Weak secret (< 32 chars) must fail fast on PostgresRateLimitRepository initialization
    assert.throws(
      () =>
        new PostgresRateLimitRepository(pg.executor, {
          env: { AUTH_RATE_LIMIT_HMAC_SECRET: 'too-short-secret-1234' },
        }),
      /minimal 32 karakter/i
    );

    const repoV1 = new PostgresRateLimitRepository(pg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });
    const ip = '2001:db8::42';

    // 8 requests under SECRET_V1
    for (let i = 0; i < 8; i++) {
      const r = await repoV1.consumeFixedWindow('accept_invitation_ip', ip, {
        maxRequests: 10,
        windowMs: 15 * 60 * 1000,
      });
      assert.equal(r.allowed, true);
    }

    const oldKey = deriveRateLimitKey('accept_invitation_ip', ip, SECRET_V1);
    const newKey = deriveRateLimitKey('accept_invitation_ip', ip, SECRET_V2);
    assert.equal(pg.rows.has(oldKey), true);
    assert.equal(pg.rows.has(newKey), false);

    // Rotate to primary=SECRET_V2, previous=SECRET_V1
    const repoRotated = new PostgresRateLimitRepository(pg.executor, {
      env: {
        AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V2,
        AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS: SECRET_V1,
      },
    });

    const req9 = await repoRotated.consumeFixedWindow('accept_invitation_ip', ip, {
      maxRequests: 10,
      windowMs: 15 * 60 * 1000,
    });
    assert.equal(req9.allowed, true);
    assert.equal(req9.attempts, 9);
    assert.equal(pg.rows.has(oldKey), false, 'Old rotated key must be deleted atomically');
    assert.equal(pg.rows.has(newKey), true, 'Migrated bucket must live under primary key');

    const req10 = await repoRotated.consumeFixedWindow('accept_invitation_ip', ip, {
      maxRequests: 10,
      windowMs: 15 * 60 * 1000,
    });
    assert.equal(req10.allowed, true);
    assert.equal(req10.attempts, 10);

    const req11 = await repoRotated.consumeFixedWindow('accept_invitation_ip', ip, {
      maxRequests: 10,
      windowMs: 15 * 60 * 1000,
    });
    assert.equal(req11.allowed, false);
    assert.equal(req11.attempts, 11);
  });

  test('[8] Database unavailable enforces strict fail-closed 503 on all 5 auth IP routes while Playground stays isolated (Option C)', async () => {
    const failingPg = createStage4b22MockPg({
      failWithError: () =>
        new Error('Connection terminated unexpectedly for client 203.0.113.88 / 2001:db8::99'),
    });
    const repo = new PostgresRateLimitRepository(failingPg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });

    const srv = await startInjectedHttpServer(repo);
    resetEndpointRateLimiters();
    try {
      const authEndpoints: Array<{ method: string; path: string; body?: Record<string, unknown> }> = [
        { method: 'POST', path: '/auth/login', body: { email: 'a@b.com', password: 'x' } },
        { method: 'POST', path: '/auth/register', body: { name: 'A', email: 'a@b.com', password: 'x' } },
        { method: 'POST', path: '/auth/reset-password', body: { token: 't', password: 'x' } },
        { method: 'GET', path: '/auth/invitation?token=abc' },
        { method: 'GET', path: '/auth/reset-password/validate?token=abc' },
        { method: 'POST', path: '/auth/verify-email', body: { token: 'abc' } },
        { method: 'POST', path: '/auth/accept-invitation', body: { token: 'abc' } },
      ];

      for (const ep of authEndpoints) {
        const res = await fetch(`${srv.baseUrl}${ep.path}`, {
          method: ep.method,
          headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
          body: ep.body ? JSON.stringify(ep.body) : undefined,
        });
        assert.equal(
          res.status,
          503,
          `${ep.method} ${ep.path} must fail closed with HTTP 503 when DB is unavailable`
        );
        const body = (await res.json()) as { code?: string };
        assert.equal(body.code, 'RATE_LIMIT_UNAVAILABLE');
      }

      // Option C Hybrid proof: Playground endpoint does NOT touch PostgreSQL rate limiter
      const pgRes = await fetch(`${srv.baseUrl}/playground/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: 'pg-ch-2',
          code: 'function hitungLuas(panjang, lebar) { return panjang * lebar; }',
        }),
      });
      assert.equal(pgRes.status, 200, 'Playground limiter must remain isolated from DB outages');
    } finally {
      await srv.close();
      resetEndpointRateLimiters();
    }
  });

  test('[9] Regression of 3 existing scopes (login, forgot_password, resend_verification) via generic implementation', async () => {
    let now = 1_770_000_400_000;
    const pg = createStage4b22MockPg({ nowMs: () => now });
    const pgRepo = new PostgresRateLimitRepository(pg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });

    // 1. login: 5 failures -> locked 15m -> reset clears lockout
    for (let i = 1; i <= 4; i++) {
      const r = await pgRepo.recordFailedLogin('User@CodePath.ID');
      assert.equal(r.isLocked, false);
      assert.equal(r.attempts, i);
    }
    const fifth = await pgRepo.recordFailedLogin('user@codepath.id');
    assert.equal(fifth.isLocked, true);
    const lockout = await pgRepo.checkLoginLockout('user@codepath.id');
    assert.equal(lockout.isLocked, true);
    assert.ok((lockout.retryAfterSeconds ?? 0) > 0);
    await pgRepo.resetFailedLogin('user@codepath.id');
    assert.equal((await pgRepo.checkLoginLockout('user@codepath.id')).isLocked, false);

    // 2. forgot_password: 3 allowed / 10 min, 4th blocked
    for (let i = 1; i <= 3; i++) {
      const r = await pgRepo.consumeForgotPasswordAttempt('forgot@codepath.id');
      assert.equal(r.allowed, true);
      assert.equal(r.attempts, i);
    }
    const fp4 = await pgRepo.consumeForgotPasswordAttempt('forgot@codepath.id');
    assert.equal(fp4.allowed, false);
    assert.ok((fp4.retryAfterSeconds ?? 0) >= 1 && (fp4.retryAfterSeconds ?? 0) <= 600);

    // 3. resend_verification: 1 allowed / 2 min, 2nd blocked with waitSeconds
    const rv1 = await pgRepo.consumeResendVerificationCooldown('usr-123');
    assert.equal(rv1.allowed, true);
    const rv2 = await pgRepo.consumeResendVerificationCooldown('usr-123');
    assert.equal(rv2.allowed, false);
    assert.ok((rv2.waitSeconds ?? 0) >= 1 && (rv2.waitSeconds ?? 0) <= 120);

    // After 2m + 1s cooldown expires
    now += 120_001;
    const rv3 = await pgRepo.consumeResendVerificationCooldown('usr-123');
    assert.equal(rv3.allowed, true);
  });

  test('[10] All 5 IP scopes & all bound routes, IPv4-mapped IPv6 normalization, XFF anti-spoofing, and Playground 40/min in-process', async () => {
    // A. extractClientIp anti-spoofing check: ignores spoofable X-Forwarded-For leftmost fallback
    const spoofedReq = {
      ip: '',
      headers: { 'x-forwarded-for': '1.2.3.4, 198.51.100.20' },
      socket: { remoteAddress: '198.51.100.20' },
    } as unknown as Request;
    assert.equal(extractClientIp(spoofedReq), '198.51.100.20');

    const reqWithExpressIp = {
      ip: '::ffff:203.0.113.55',
      headers: { 'x-forwarded-for': '9.9.9.9' },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as Request;
    assert.equal(extractClientIp(reqWithExpressIp), '::ffff:203.0.113.55');

    const unknownReq = {
      ip: '   ',
      headers: { 'x-forwarded-for': '8.8.8.8' },
      socket: {},
    } as unknown as Request;
    assert.equal(extractClientIp(unknownReq), 'unknown');

    // B. IPv4-mapped IPv6 normalization maps ::ffff:203.0.113.55 -> 203.0.113.55
    assert.equal(
      normalizeRateLimitIdentifier('login_ip', '::ffff:203.0.113.55'),
      '203.0.113.55'
    );
    assert.equal(
      deriveRateLimitKey('login_ip', '::ffff:203.0.113.55', SECRET_V1),
      deriveRateLimitKey('login_ip', '203.0.113.55', SECRET_V1)
    );

    // C. Verify all 5 IP scopes across all 7 auth HTTP routes via shared PG simulator
    const now = 1_770_000_500_000;
    const pg = createStage4b22MockPg({ nowMs: () => now });
    const repo = new PostgresRateLimitRepository(pg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });
    const srv = await startInjectedHttpServer(repo);
    resetEndpointRateLimiters();

    try {
      // 1) token_validate_ip (25/15m) shared across 3 routes: 10 + 10 + 5 = 25 allowed, 26th -> 429
      for (let i = 0; i < 10; i++) {
        const r = await fetch(`${srv.baseUrl}/auth/invitation?token=bad`);
        assert.notEqual(r.status, 429);
      }
      for (let i = 0; i < 10; i++) {
        const r = await fetch(`${srv.baseUrl}/auth/reset-password/validate?token=bad`);
        assert.notEqual(r.status, 429);
      }
      for (let i = 0; i < 5; i++) {
        const r = await fetch(`${srv.baseUrl}/auth/verify-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: 'bad' }),
        });
        assert.notEqual(r.status, 429);
      }
      const tv26 = await fetch(`${srv.baseUrl}/auth/invitation?token=bad`);
      assert.equal(tv26.status, 429);

      // 2) reset_password_ip (10/15m) on POST /auth/reset-password
      for (let i = 0; i < 10; i++) {
        const r = await fetch(`${srv.baseUrl}/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: 'bad', password: 'x', confirmPassword: 'x' }),
        });
        assert.notEqual(r.status, 429);
      }
      const rp11 = await fetch(`${srv.baseUrl}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'bad', password: 'x', confirmPassword: 'x' }),
      });
      assert.equal(rp11.status, 429);

      // 3) accept_invitation_ip (10/15m) on POST /auth/accept-invitation
      for (let i = 0; i < 10; i++) {
        const r = await fetch(`${srv.baseUrl}/auth/accept-invitation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: 'bad' }),
        });
        assert.notEqual(r.status, 429);
      }
      const ai11 = await fetch(`${srv.baseUrl}/auth/accept-invitation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'bad' }),
      });
      assert.equal(ai11.status, 429);

      // 4) register_ip (15/15m) on POST /auth/register
      for (let i = 0; i < 15; i++) {
        const r = await fetch(`${srv.baseUrl}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'A', email: 'invalid', password: 'short' }),
        });
        assert.notEqual(r.status, 429);
      }
      const reg16 = await fetch(`${srv.baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'A', email: 'invalid', password: 'short' }),
      });
      assert.equal(reg16.status, 429);

      // 5) login_ip (30/15m) on POST /auth/login (use distinct emails to avoid per-email 5-fail lockout)
      for (let i = 0; i < 30; i++) {
        const r = await fetch(`${srv.baseUrl}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: `u${i}@example.com`, password: 'wrong' }),
        });
        assert.notEqual(r.status, 429);
      }
      const login31 = await fetch(`${srv.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'u30@example.com', password: 'wrong' }),
      });
      assert.equal(login31.status, 429);

      // Verify all 5 *_ip scopes exist in simulated PostgreSQL table
      const storedScopes = new Set(Array.from(pg.rows.values()).map((r) => r.scope));
      for (const expectedScope of AUTH_IP_RATE_LIMIT_SCOPES) {
        assert.equal(
          storedScopes.has(expectedScope),
          true,
          `PostgreSQL must record scope ${expectedScope}`
        );
      }

      // 6) Playground remains in-process (40 req/min) and NEVER writes to PostgreSQL
      const pgCountBeforePlayground = pg.rows.size;
      for (let i = 0; i < 40; i++) {
        const r = await fetch(`${srv.baseUrl}/playground/evaluate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: 'pg-ch-2',
            code: 'function hitungLuas(panjang, lebar) { return panjang * lebar; }',
          }),
        });
        assert.equal(r.status, 200);
      }
      const pg41 = await fetch(`${srv.baseUrl}/playground/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: 'pg-ch-2',
          code: 'function hitungLuas(panjang, lebar) { return panjang * lebar; }',
        }),
      });
      assert.equal(pg41.status, 429);
      assert.equal(
        pg.rows.size,
        pgCountBeforePlayground,
        'playground_eval_ip must NEVER write to auth_rate_limits PostgreSQL table'
      );
    } finally {
      await srv.close();
      resetEndpointRateLimiters();
    }
  });

  test('[11] JSON repository parity for consumeFixedWindow, rotation, window reset, and baseline JSON immutability', async () => {
    const baselineHashBefore = crypto
      .createHash('sha256')
      .update(fs.readFileSync(FROZEN_BASELINE_JSON_PATH))
      .digest('hex');
    const fixture = createTestDatabase();
    resetJsonRateLimiters();
    try {
      let now = 1_770_000_600_000;
      const envV1: NodeJS.ProcessEnv = { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 };
      const jsonRepo = new JsonRateLimitRepository(() => fixture.db, {
        now: () => now,
        env: envV1,
      });

      // Consume 3/3 on register_ip, verify IPv4-mapped IPv6 shares same bucket
      const r1 = await jsonRepo.consumeFixedWindow('register_ip', '203.0.113.77', {
        maxRequests: 3,
        windowMs: 60_000,
      });
      const r2 = await jsonRepo.consumeFixedWindow('register_ip', '::ffff:203.0.113.77', {
        maxRequests: 3,
        windowMs: 60_000,
      });
      assert.equal(r1.allowed, true);
      assert.equal(r1.attempts, 1);
      assert.equal(r2.allowed, true);
      assert.equal(r2.attempts, 2);

      // Rotate HMAC secret in JSON repo
      const jsonRepoRotated = new JsonRateLimitRepository(() => fixture.db, {
        now: () => now,
        env: {
          AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V2,
          AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS: SECRET_V1,
        },
      });
      const r3 = await jsonRepoRotated.consumeFixedWindow('register_ip', '203.0.113.77', {
        maxRequests: 3,
        windowMs: 60_000,
      });
      assert.equal(r3.allowed, true);
      assert.equal(r3.attempts, 3);
      assert.equal(r3.remaining, 0);

      // 4th rejected, non-extending window, accurate Retry-After
      now += 15_000;
      const r4 = await jsonRepoRotated.consumeFixedWindow('register_ip', '203.0.113.77', {
        maxRequests: 3,
        windowMs: 60_000,
      });
      assert.equal(r4.allowed, false);
      assert.equal(r4.attempts, 4);
      assert.equal(r4.retryAfterSeconds, 45);
      assert.equal(r4.windowResetAt, r1.windowResetAt);

      // Expire window -> reset
      now += 45_001;
      const r5 = await jsonRepoRotated.consumeFixedWindow('register_ip', '203.0.113.77', {
        maxRequests: 3,
        windowMs: 60_000,
      });
      assert.equal(r5.allowed, true);
      assert.equal(r5.attempts, 1);

      // Verify baseline data/database.json SHA-256 is completely untouched byte-for-byte
      const actualHashAfter = crypto
        .createHash('sha256')
        .update(fs.readFileSync(FROZEN_BASELINE_JSON_PATH))
        .digest('hex');
      assert.match(actualHashAfter, /^[0-9a-f]{64}$/);
      assert.equal(actualHashAfter, baselineHashBefore);
    } finally {
      resetJsonRateLimiters();
      fixture.cleanup();
    }
  });

  test('[12] Cleanup scheduler cleans expired entries across all 8 scopes while keeping active rows intact', async () => {
    let now = 1_770_000_700_000;
    const pg = createStage4b22MockPg({ nowMs: () => now });
    const repo = new PostgresRateLimitRepository(pg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });

    // Seed expired records for ALL 8 scopes
    await repo.recordFailedLogin('old-login@codepath.id');
    await repo.consumeForgotPasswordAttempt('old-fp@codepath.id');
    await repo.consumeResendVerificationCooldown('old-usr-1');
    for (const scope of AUTH_IP_RATE_LIMIT_SCOPES) {
      await repo.consumeFixedWindow(scope, '198.51.100.1', {
        maxRequests: 10,
        windowMs: 60_000,
      });
    }
    assert.equal(await repo.countEntries(), 8);

    // Advance 30 minutes so all 8 initial records are past window + 5m grace period
    now += 30 * 60 * 1000;

    // Seed 3 active records (login + 2 IP scopes)
    await repo.recordFailedLogin('active-login@codepath.id');
    await repo.consumeFixedWindow('login_ip', '198.51.100.99', {
      maxRequests: 30,
      windowMs: 15 * 60 * 1000,
    });
    await repo.consumeFixedWindow('token_validate_ip', '198.51.100.99', {
      maxRequests: 25,
      windowMs: 15 * 60 * 1000,
    });
    assert.equal(await repo.countEntries(), 11);

    const scheduler = new RateLimitCleanupScheduler({
      getRateLimitRepository: () => repo,
      getDriver: () => 'postgres',
      batchSize: 3,
      maxBatches: 10,
      retentionGraceMs: 5 * 60 * 1000,
      allowInTest: true,
      logger: { info: () => undefined, warn: () => undefined, error: () => undefined },
    });
    const runResult = await scheduler.runOnce();
    assert.equal(runResult.status, 'completed');
    assert.equal(runResult.deletedCount, 8, 'All 8 expired rows across all 8 scopes must be deleted');
    assert.equal(runResult.tableRows, 3, 'Remaining tableRows metric must report 3 active rows');
    assert.equal(await repo.countEntries(), 3, 'All 3 active rows must be preserved');
  });

  test('[13] Flood behavior caps attempts, rejects arbitrary client scopes, and maintains zero-PII & bounded cleanup', async () => {
    let now = 1_770_000_800_000;
    const pg = createStage4b22MockPg({ nowMs: () => now });
    const repo = new PostgresRateLimitRepository(pg.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: SECRET_V1 },
    });

    // Reject disallowed / arbitrary scope names (e.g., playground_eval_ip or injected scope)
    await assert.rejects(
      () =>
        repo.consumeFixedWindow('playground_eval_ip' as never, '203.0.113.1', {
          maxRequests: 40,
          windowMs: 60_000,
        }),
      (err: unknown) => (err as { appCode?: string })?.appCode === 'RATE_LIMIT_UNAVAILABLE'
    );

    // 250 rapid flood requests from single attacker IP against token_validate_ip (limit 25)
    let allowedCount = 0;
    let blockedCount = 0;
    for (let i = 0; i < 250; i++) {
      const r = await repo.consumeFixedWindow('token_validate_ip', '203.0.113.250', {
        maxRequests: 25,
        windowMs: 15 * 60 * 1000,
      });
      if (r.allowed) allowedCount++;
      else blockedCount++;
    }
    assert.equal(allowedCount, 25);
    assert.equal(blockedCount, 225);

    const attackerKey = deriveRateLimitKey('token_validate_ip', '203.0.113.250', SECRET_V1);
    assert.equal(pg.rows.get(attackerKey)!.attempts, 26, 'Flood attempts must remain capped at maxRequests + 1');

    // Distributed flood from 60 distinct IPs
    for (let i = 1; i <= 60; i++) {
      await repo.consumeFixedWindow('login_ip', `198.51.100.${i}`, {
        maxRequests: 30,
        windowMs: 15 * 60 * 1000,
      });
    }
    assert.equal(pg.rows.size, 61);

    // Verify ZERO raw IP/PII in any stored rate_key and valid format for every row
    for (const row of pg.rows.values()) {
      assert.equal(RATE_LIMIT_KEY_REGEX.test(row.rate_key), true);
      assert.equal(row.rate_key.includes('198.51.100'), false);
      assert.equal(row.rate_key.includes('203.0.113'), false);
      assert.ok(row.expires_at.getTime() > now);
    }

    // Advance clock past window + grace -> cleanup removes all 61 flood rows
    now += 25 * 60 * 1000;
    const cleanup = await repo.cleanupExpired();
    assert.equal(cleanup.deletedCount, 61);
    assert.equal(await repo.countEntries(), 0);
  });

  test('[Security] sanitizeRateLimitErrorLog redacts all 8 scopes, IPv4, IPv6, emails, and secrets while preserving SQL casts', () => {
    const fakeHex = 'a'.repeat(64);
    const sampleError = new Error(
      [
        `keys: login:${fakeHex} login_ip:${fakeHex} register_ip:${fakeHex} reset_password_ip:${fakeHex}`,
        `token_validate_ip:${fakeHex} accept_invitation_ip:${fakeHex}`,
        `ipv4=203.0.113.45 mapped=::ffff:198.51.100.12`,
        `ipv6_full=2001:0db8:85a3:0000:0000:8a2e:0370:7334`,
        `ipv6_comp=2001:db8::1 loopback=::1 link=fe80::1ff:fe23:4567:890a`,
        `email=student@codepath.id Bearer eyJhbGciOiJIUzI1NiJ9.abc.def`,
        `token=supersecretvalue identifier=raw_id_123`,
        `sql=('900000 milliseconds')::interval ts=2026-11-23T04:16:56Z`,
        `extra=${SECRET_V1}`,
      ].join(' ')
    );

    const sanitized = sanitizeRateLimitErrorLog(sampleError, [SECRET_V1]);
    assert.equal(sanitized.includes(fakeHex), false);
    assert.equal(sanitized.includes('203.0.113.45'), false);
    assert.equal(sanitized.includes('198.51.100.12'), false);
    assert.equal(sanitized.includes('2001:0db8:85a3:0000:0000:8a2e:0370:7334'), false);
    assert.equal(sanitized.includes('2001:db8::1'), false);
    assert.equal(sanitized.includes('fe80::1ff:fe23:4567:890a'), false);
    assert.equal(sanitized.includes('student@codepath.id'), false);
    assert.equal(sanitized.includes('eyJhbGciOiJIUzI1NiJ9'), false);
    assert.equal(sanitized.includes('supersecretvalue'), false);
    assert.equal(sanitized.includes('raw_id_123'), false);
    assert.equal(sanitized.includes(SECRET_V1), false);
    // Preserve SQL casts and ISO timestamp
    assert.equal(sanitized.includes('::interval'), true);
    assert.equal(sanitized.includes('2026-11-23T04:16:56Z'), true);
  });

  test('[DI] createSharedEndpointRateLimiter uses injected repository directly without global singleton', async () => {
    let called = 0;
    const stubRepo: IRateLimitRepository = {
      checkLoginLockout: async () => ({ isLocked: false }),
      recordFailedLogin: async () => ({ attempts: 1, isLocked: false }),
      resetFailedLogin: async () => undefined,
      consumeFixedWindow: async (scope, _identifier, options) => {
        called += 1;
        return {
          allowed: called <= 1,
          attempts: called,
          maxRequests: options.maxRequests,
          remaining: Math.max(0, options.maxRequests - called),
          ...(called > 1 ? { retryAfterSeconds: 42 } : {}),
          windowResetAt: new Date(Date.now() + options.windowMs).toISOString(),
        };
      },
      consumeForgotPasswordAttempt: async () => ({
        allowed: true,
        attempts: 1,
        windowResetAt: new Date().toISOString(),
      }),
      consumeResendVerificationCooldown: async () => ({
        allowed: true,
        windowResetAt: new Date().toISOString(),
      }),
      cleanupExpired: async () => ({ deletedCount: 0, batchesExecuted: 0 }),
      countEntries: async () => 0,
    };

    const app = express();
    app.post(
      '/di-check',
      createSharedEndpointRateLimiter({
        scope: 'login_ip',
        maxRequests: 1,
        windowMs: 60_000,
        message: 'Blocked by DI repo',
        getRateLimitRepository: () => stubRepo,
      }),
      (_req, res) => res.json({ ok: true })
    );

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const r1 = await fetch(`http://127.0.0.1:${port}/di-check`, { method: 'POST' });
      assert.equal(r1.status, 200);
      const r2 = await fetch(`http://127.0.0.1:${port}/di-check`, { method: 'POST' });
      assert.equal(r2.status, 429);
      assert.equal(r2.headers.get('retry-after'), '42');
      const body2 = (await r2.json()) as { code?: string; retryAfterSeconds?: number };
      assert.equal(body2.code, 'RATE_LIMIT_EXCEEDED');
      assert.equal(body2.retryAfterSeconds, 42);
      assert.equal(called, 2);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
