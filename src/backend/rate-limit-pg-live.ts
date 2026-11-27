import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../db/schema';
import {
  createPoolConfig,
  resolveSslConfig,
  sanitizeConnectionStringSslParams,
  sanitizePostgresErrorMessage,
} from '../db';
import {
  createTestDatabase,
  isSourceFrozen,
  resetActiveDatabase,
  setActiveDatabase,
} from './db';
import { AppError } from './infrastructure/error-classifier';
import {
  deriveRateLimitKey,
  isValidRateLimitKeyFormat,
  validateHmacSecret,
} from './infrastructure/rate-limit-key';
import { getActiveDriver } from './infrastructure/repository-factory';
import type { RepositoryBundle } from './repositories/interfaces';
import { createJsonRepositoryBundle } from './repositories/json';
import type { PgExecutor } from './repositories/postgres/mappers';
import { PostgresRateLimitRepository } from './repositories/postgres/rate-limit.repository';
import { AuthService, resetAuthRateLimiters } from './services/auth.service';
import {
  collectSensitiveMarkers,
  EXPECTED_PG_TABLES,
  sanitizeDiagnosticError,
} from './services/ops-readiness.service';

const EXPECTED_TEST_ENDPOINT_FINGERPRINT = '5f90029e6199';
const BASELINE_27_TABLES = EXPECTED_PG_TABLES.filter((t) => t !== 'auth_rate_limits');

export interface LivePgRateLimitTestReport {
  checkedAt: string;
  stage: '4B.13_LIVE_PG_RATE_LIMIT_TESTS';
  driverUnchanged: boolean;
  activeDriver: 'json' | 'postgres';
  sourceFrozen: boolean;
  targetFingerprint: string;
  matchesExpectedTestBranch: boolean;
  tlsRejectUnauthorized: boolean;
  currentSchema: string | null;
  suiteResults: {
    loginLockoutAndReset: boolean;
    forgotPasswordWindowAndNoExtend: boolean;
    resendVerificationCooldownAndNoShift: boolean;
    concurrencyParallelUpserts: boolean;
    dualSecretRotationWithMoved: boolean;
    expiryResetAndSkipLockedCleanup: boolean;
    checkConstraintScopeRejected23514: boolean;
    checkConstraintAttemptsRejected23514: boolean;
    checkConstraintRateKeyFormatRejected23514: boolean;
    failClosed503RateLimitUnavailable: boolean;
    zeroPiiAndSecretLeakage: boolean;
  };
  trackedTestKeysCount: number;
  cleanup: {
    deletedTrackedRows: number;
    authRateLimitsRowCountAfterCleanup: number;
    baseline27TablesTotalRowsAfter: number;
    baselineIntact1392: boolean;
    cleanupVerified: boolean;
  };
  allPassed: boolean;
  error?: string;
}

function registerMarkers(env: NodeJS.ProcessEnv, extraSecrets: string[]): string[] {
  const markers = new Set<string>(collectSensitiveMarkers(env));
  for (const key of ['AUTH_RATE_LIMIT_HMAC_SECRET', 'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS']) {
    const raw = env[key];
    if (raw && raw.length >= 4) markers.add(raw);
    const trimmed = raw?.trim();
    if (trimmed && trimmed.length >= 4) markers.add(trimmed);
  }
  for (const s of extraSecrets) {
    if (s && s.length >= 4) markers.add(s);
  }
  return Array.from(markers).sort((a, b) => b.length - a.length);
}

export async function runLivePostgresRateLimitTests(options?: {
  env?: NodeJS.ProcessEnv;
  persistReport?: boolean;
  reportPath?: string;
}): Promise<LivePgRateLimitTestReport> {
  const env = options?.env ?? process.env;
  const directRaw = env.DATABASE_URL_DIRECT?.trim() || '';
  const activeDriver = getActiveDriver();
  const sourceFrozen = isSourceFrozen();
  const driverUnchanged = activeDriver === 'json' && !sourceFrozen;

  if (!directRaw) {
    throw new Error('DATABASE_URL_DIRECT belum dikonfigurasi untuk pengujian PG live.');
  }

  const parsed = new URL(directRaw);
  const hostnameLower = parsed.hostname.toLowerCase();
  const isLocalhost =
    hostnameLower === 'localhost' ||
    hostnameLower === '127.0.0.1' ||
    hostnameLower === '::1' ||
    hostnameLower === '[::1]';
  const targetFingerprint = crypto
    .createHash('sha256')
    .update(hostnameLower)
    .digest('hex')
    .slice(0, 12);
  const matchesExpectedTestBranch = targetFingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT;

  if (!matchesExpectedTestBranch) {
    throw new Error(
      `ABORTED: Target fingerprint (${targetFingerprint}) tidak cocok dengan codepath-etl-test (${EXPECTED_TEST_ENDPOINT_FINGERPRINT}).`
    );
  }

  const sslResolved = resolveSslConfig(directRaw, env.NODE_ENV?.toLowerCase() === 'production');
  const tlsRejectUnauthorized =
    typeof sslResolved === 'object' && sslResolved !== null
      ? sslResolved.rejectUnauthorized === true
      : false;
  if (!isLocalhost && (!tlsRejectUnauthorized || env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV === 'true')) {
    throw new Error('ABORTED: TLS rejectUnauthorized=true wajib aktif untuk live PG test.');
  }

  const primarySecret = validateHmacSecret(
    env.AUTH_RATE_LIMIT_HMAC_SECRET,
    'AUTH_RATE_LIMIT_HMAC_SECRET'
  );
  // Ephemeral synthetic test secret solely for verifying dual-secret rotation in live SQL
  const rotatedSyntheticSecret = `codepath-4b13-rot-${crypto.randomBytes(24).toString('hex')}`;
  const markers = registerMarkers(env, [rotatedSyntheticSecret]);

  const baseConfig = createPoolConfig(directRaw, false);
  const pool = new pg.Pool({
    ...baseConfig,
    connectionString: sanitizeConnectionStringSslParams(directRaw),
    max: 10,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: true,
  });

  const db = drizzle(pool, { schema });
  const runTag = `stage4b13-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const trackedKeys = new Set<string>();

  const track = (
    scope: 'login' | 'forgot_password' | 'resend_verification',
    identifier: string
  ) => {
    trackedKeys.add(deriveRateLimitKey(scope, identifier, primarySecret));
    trackedKeys.add(deriveRateLimitKey(scope, identifier, rotatedSyntheticSecret));
  };

  const suiteResults: LivePgRateLimitTestReport['suiteResults'] = {
    loginLockoutAndReset: false,
    forgotPasswordWindowAndNoExtend: false,
    resendVerificationCooldownAndNoShift: false,
    concurrencyParallelUpserts: false,
    dualSecretRotationWithMoved: false,
    expiryResetAndSkipLockedCleanup: false,
    checkConstraintScopeRejected23514: false,
    checkConstraintAttemptsRejected23514: false,
    checkConstraintRateKeyFormatRejected23514: false,
    failClosed503RateLimitUnavailable: false,
    zeroPiiAndSecretLeakage: false,
  };

  let currentSchema: string | null = null;
  let deletedTrackedRows = 0;
  let authRateLimitsRowCountAfterCleanup = -1;
  let baseline27TablesTotalRowsAfter = 0;
  let testError: string | undefined;

  try {
    // Verify schema & clean initial state
    const ctxRes = await pool.query(
      "SELECT current_schema() AS schema_name, (SELECT COUNT(*)::int FROM public.auth_rate_limits) AS arl_cnt"
    );
    currentSchema = ctxRes.rows[0]?.schema_name ? String(ctxRes.rows[0].schema_name) : null;
    assert.equal(currentSchema, 'public');
    assert.equal(Number(ctxRes.rows[0]?.arl_cnt ?? -1), 0, 'auth_rate_limits wajib kosong sebelum uji live');

    const repoPrimary = new PostgresRateLimitRepository(db, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: primarySecret },
    });

    // 1. Login lockout (5 failures -> 401/lock, 6th -> 429 even w/ valid password) & reset on success
    {
      const email = `${runTag}-login@example.invalid`;
      track('login', email);

      const fixture = createTestDatabase();
      setActiveDatabase(fixture.db);
      resetAuthRateLimiters();
      try {
        const jsonRepos = createJsonRepositoryBundle(() => fixture.db);
        const hybridRepos: RepositoryBundle = {
          ...jsonRepos,
          rateLimits: repoPrimary,
        };
        const authService = new AuthService(() => hybridRepos);
        const liveReg = await authService.registerStudent({
          name: 'Stage 4B13 Synthetic Student',
          email,
          password: 'ValidSyntheticPass123!',
          confirmPassword: 'ValidSyntheticPass123!',
          baseUrl: 'http://localhost:3000',
        });
        await hybridRepos.users.setEmailVerified(liveReg.user.id, true);

        assert.equal((await repoPrimary.checkLoginLockout(email)).isLocked, false);

        for (let i = 1; i <= 5; i++) {
          await assert.rejects(
            () => authService.login({ email, password: 'WrongPassword!' }),
            (err: unknown) => err instanceof AppError && err.statusCode === 401
          );
        }

        const lockAfter5 = await repoPrimary.checkLoginLockout(`  ${email.toUpperCase()}  `);
        assert.equal(lockAfter5.isLocked, true);
        assert.ok((lockAfter5.remainingMinutes ?? 0) >= 1);

        // 6th attempt even with valid password must throw 429
        await assert.rejects(
          () => authService.login({ email, password: 'ValidSyntheticPass123!' }),
          (err: unknown) => err instanceof AppError && err.statusCode === 429
        );

        // Direct reset clears PG row and allows login again
        await repoPrimary.resetFailedLogin(email);
        assert.equal((await repoPrimary.checkLoginLockout(email)).isLocked, false);

        const okLogin = await authService.login({
          email,
          password: 'ValidSyntheticPass123!',
        });
        assert.ok(okLogin.token);

        // Confirm row was deleted from PG on successful login
        const key = deriveRateLimitKey('login', email, primarySecret);
        const rowCheck = await pool.query(
          'SELECT COUNT(*)::int AS cnt FROM public.auth_rate_limits WHERE rate_key = $1',
          [key]
        );
        assert.equal(Number(rowCheck.rows[0]?.cnt ?? -1), 0);

        suiteResults.loginLockoutAndReset = true;
      } finally {
        resetAuthRateLimiters();
        resetActiveDatabase();
        fixture.cleanup();
      }
    }

    // 2. Forgot password: 3 allowed in 10m, 4th blocked without extending window_reset_at / expires_at
    {
      const email = `${runTag}-fp@example.invalid`;
      track('forgot_password', email);
      const key = deriveRateLimitKey('forgot_password', email, primarySecret);

      const r1 = await repoPrimary.consumeForgotPasswordAttempt(email);
      const r2 = await repoPrimary.consumeForgotPasswordAttempt(` ${email.toUpperCase()} `);
      const r3 = await repoPrimary.consumeForgotPasswordAttempt(email);
      assert.equal(r1.allowed, true);
      assert.equal(r2.allowed, true);
      assert.equal(r3.allowed, true);
      assert.equal(r3.attempts, 3);

      const beforeRow = await pool.query(
        'SELECT window_reset_at, expires_at FROM public.auth_rate_limits WHERE rate_key = $1',
        [key]
      );
      const resetBefore = new Date(beforeRow.rows[0].window_reset_at).getTime();
      const expiresBefore = new Date(beforeRow.rows[0].expires_at).getTime();

      const r4 = await repoPrimary.consumeForgotPasswordAttempt(email);
      assert.equal(r4.allowed, false);
      assert.equal(r4.attempts, 4);
      assert.ok((r4.retryAfterSeconds ?? 0) >= 1);

      const afterRow = await pool.query(
        'SELECT window_reset_at, expires_at FROM public.auth_rate_limits WHERE rate_key = $1',
        [key]
      );
      assert.equal(new Date(afterRow.rows[0].window_reset_at).getTime(), resetBefore);
      assert.equal(new Date(afterRow.rows[0].expires_at).getTime(), expiresBefore);

      suiteResults.forgotPasswordWindowAndNoExtend = true;
    }

    // 3. Resend verification: 1 allowed in 2m, 2nd blocked without shifting cooldown
    {
      const userId = `${runTag}-usr-rv`;
      track('resend_verification', userId);
      const key = deriveRateLimitKey('resend_verification', userId, primarySecret);

      const rv1 = await repoPrimary.consumeResendVerificationCooldown(userId);
      assert.equal(rv1.allowed, true);

      const beforeRow = await pool.query(
        'SELECT window_reset_at, expires_at FROM public.auth_rate_limits WHERE rate_key = $1',
        [key]
      );
      const resetBefore = new Date(beforeRow.rows[0].window_reset_at).getTime();
      const expiresBefore = new Date(beforeRow.rows[0].expires_at).getTime();

      const rv2 = await repoPrimary.consumeResendVerificationCooldown(`  ${userId}  `);
      assert.equal(rv2.allowed, false);
      assert.ok((rv2.waitSeconds ?? 0) >= 1);

      const afterRow = await pool.query(
        'SELECT window_reset_at, expires_at FROM public.auth_rate_limits WHERE rate_key = $1',
        [key]
      );
      assert.equal(new Date(afterRow.rows[0].window_reset_at).getTime(), resetBefore);
      assert.equal(new Date(afterRow.rows[0].expires_at).getTime(), expiresBefore);

      suiteResults.resendVerificationCooldownAndNoShift = true;
    }

    // 4. Concurrency parallel upsert under real PostgreSQL row locks / ON CONFLICT
    {
      const concFpEmail = `${runTag}-conc-fp@example.invalid`;
      const concRvId = `${runTag}-conc-rv`;
      const concLoginEmail = `${runTag}-conc-login@example.invalid`;
      track('forgot_password', concFpEmail);
      track('resend_verification', concRvId);
      track('login', concLoginEmail);

      const fpBatch = await Promise.all(
        Array.from({ length: 10 }, () => repoPrimary.consumeForgotPasswordAttempt(concFpEmail))
      );
      assert.equal(fpBatch.filter((r) => r.allowed).length, 3);
      assert.equal(fpBatch.filter((r) => !r.allowed).length, 7);

      const rvBatch = await Promise.all(
        Array.from({ length: 10 }, () => repoPrimary.consumeResendVerificationCooldown(concRvId))
      );
      assert.equal(rvBatch.filter((r) => r.allowed).length, 1);
      assert.equal(rvBatch.filter((r) => !r.allowed).length, 9);

      const loginBatch = await Promise.all(
        Array.from({ length: 5 }, () => repoPrimary.recordFailedLogin(concLoginEmail))
      );
      const attemptsSorted = loginBatch.map((r) => r.attempts).sort((a, b) => a - b);
      assert.deepEqual(attemptsSorted, [1, 2, 3, 4, 5]);
      assert.equal(loginBatch.filter((r) => r.isLocked).length, 1);

      suiteResults.concurrencyParallelUpserts = true;
    }

    // 5. Dual-secret HMAC rotation (`WITH moved` CTE atomically migrates previous -> primary)
    {
      const rotLoginEmail = `${runTag}-rot-login@example.invalid`;
      const rotFpEmail = `${runTag}-rot-fp@example.invalid`;
      track('login', rotLoginEmail);
      track('forgot_password', rotFpEmail);

      const repoRotated = new PostgresRateLimitRepository(db, {
        env: {
          AUTH_RATE_LIMIT_HMAC_SECRET: rotatedSyntheticSecret,
          AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS: primarySecret,
        },
      });

      // Record 4 login failures + 2 forgot password attempts under primarySecret
      for (let i = 1; i <= 4; i++) {
        await repoPrimary.recordFailedLogin(rotLoginEmail);
      }
      await repoPrimary.consumeForgotPasswordAttempt(rotFpEmail);
      await repoPrimary.consumeForgotPasswordAttempt(rotFpEmail);

      // 5th failure under rotated secret migrates row atomically & immediately triggers lockout
      const fifth = await repoRotated.recordFailedLogin(rotLoginEmail);
      assert.equal(fifth.attempts, 5);
      assert.equal(fifth.isLocked, true);
      assert.equal((await repoRotated.checkLoginLockout(rotLoginEmail)).isLocked, true);

      const oldLoginKey = deriveRateLimitKey('login', rotLoginEmail, primarySecret);
      const newLoginKey = deriveRateLimitKey('login', rotLoginEmail, rotatedSyntheticSecret);
      const oldLoginCheck = await pool.query(
        'SELECT COUNT(*)::int AS cnt FROM public.auth_rate_limits WHERE rate_key = $1',
        [oldLoginKey]
      );
      const newLoginCheck = await pool.query(
        'SELECT attempts FROM public.auth_rate_limits WHERE rate_key = $1',
        [newLoginKey]
      );
      assert.equal(Number(oldLoginCheck.rows[0]?.cnt ?? -1), 0);
      assert.equal(Number(newLoginCheck.rows[0]?.attempts ?? -1), 5);

      // Forgot password carry-over: 3rd allowed, 4th denied, old key deleted
      const fp3 = await repoRotated.consumeForgotPasswordAttempt(rotFpEmail);
      const fp4 = await repoRotated.consumeForgotPasswordAttempt(rotFpEmail);
      assert.equal(fp3.allowed, true);
      assert.equal(fp3.attempts, 3);
      assert.equal(fp4.allowed, false);

      const oldFpKey = deriveRateLimitKey('forgot_password', rotFpEmail, primarySecret);
      const newFpKey = deriveRateLimitKey('forgot_password', rotFpEmail, rotatedSyntheticSecret);
      const oldFpCheck = await pool.query(
        'SELECT COUNT(*)::int AS cnt FROM public.auth_rate_limits WHERE rate_key = $1',
        [oldFpKey]
      );
      const newFpCheck = await pool.query(
        'SELECT attempts FROM public.auth_rate_limits WHERE rate_key = $1',
        [newFpKey]
      );
      assert.equal(Number(oldFpCheck.rows[0]?.cnt ?? -1), 0);
      assert.equal(Number(newFpCheck.rows[0]?.attempts ?? -1), 4);

      suiteResults.dualSecretRotationWithMoved = true;
    }

    // 6. Expiry reset on expired row & FOR UPDATE SKIP LOCKED batched cleanup
    {
      // 6a: Expired login row resets back to attempts=1, isLocked=false
      const expLoginEmail = `${runTag}-exp-login@example.invalid`;
      track('login', expLoginEmail);
      const expLoginKey = deriveRateLimitKey('login', expLoginEmail, primarySecret);
      await pool.query(
        `INSERT INTO public.auth_rate_limits (rate_key, scope, attempts, window_reset_at, blocked_until, expires_at)
         VALUES ($1, 'login', 5, NOW() - interval '2 minutes', NOW() - interval '1 minute', NOW() - interval '1 minute')`,
        [expLoginKey]
      );
      assert.equal((await repoPrimary.checkLoginLockout(expLoginEmail)).isLocked, false);
      const afterExpFail = await repoPrimary.recordFailedLogin(expLoginEmail);
      assert.equal(afterExpFail.attempts, 1);
      assert.equal(afterExpFail.isLocked, false);

      // 6b: Cleanup deletes only rows older than 5-minute retention grace while keeping grace/active rows
      const oldExpiredKeys: string[] = [];
      for (let i = 0; i < 5; i++) {
        const id = `${runTag}-cleanup-old-${i}@example.invalid`;
        track('login', id);
        const k = deriveRateLimitKey('login', id, primarySecret);
        oldExpiredKeys.push(k);
        await pool.query(
          `INSERT INTO public.auth_rate_limits (rate_key, scope, attempts, window_reset_at, blocked_until, expires_at)
           VALUES ($1, 'login', 2, NOW() - interval '7 minutes', NULL, NOW() - interval '7 minutes')`,
          [k]
        );
      }
      const withinGraceId = `${runTag}-cleanup-grace@example.invalid`;
      track('login', withinGraceId);
      const withinGraceKey = deriveRateLimitKey('login', withinGraceId, primarySecret);
      await pool.query(
        `INSERT INTO public.auth_rate_limits (rate_key, scope, attempts, window_reset_at, blocked_until, expires_at)
         VALUES ($1, 'login', 2, NOW() - interval '2 minutes', NULL, NOW() - interval '2 minutes')`,
        [withinGraceKey]
      );

      const cleanupRes = await repoPrimary.cleanupExpired({
        retentionGraceMs: 5 * 60 * 1000,
        batchSize: 2,
        maxBatches: 10,
      });
      assert.ok(cleanupRes.deletedCount >= 5);
      assert.ok(cleanupRes.batchesExecuted >= 3);

      const remainingOld = await pool.query(
        'SELECT COUNT(*)::int AS cnt FROM public.auth_rate_limits WHERE rate_key = ANY($1)',
        [oldExpiredKeys]
      );
      assert.equal(Number(remainingOld.rows[0]?.cnt ?? -1), 0);

      const remainingGrace = await pool.query(
        'SELECT COUNT(*)::int AS cnt FROM public.auth_rate_limits WHERE rate_key = $1',
        [withinGraceKey]
      );
      assert.equal(Number(remainingGrace.rows[0]?.cnt ?? -1), 1);

      suiteResults.expiryResetAndSkipLockedCleanup = true;
    }

    // 7. Physical PG CHECK constraints (SQLSTATE 23514)
    {
      const validDigest = crypto.randomBytes(32).toString('hex');
      const scopeTestKey = `login:${validDigest}`;
      trackedKeys.add(scopeTestKey);
      let scopeErr: { code?: string; constraint?: string } | null = null;
      try {
        await pool.query(
          `INSERT INTO public.auth_rate_limits (rate_key, scope, attempts, window_reset_at, expires_at)
           VALUES ($1, 'invalid_scope', 1, NOW() + interval '5 minutes', NOW() + interval '5 minutes')`,
          [scopeTestKey]
        );
      } catch (err) {
        scopeErr = err as { code?: string; constraint?: string };
      }
      assert.equal(scopeErr?.code, '23514');
      assert.equal(scopeErr?.constraint, 'chk_auth_rate_limits_scope');
      suiteResults.checkConstraintScopeRejected23514 = true;

      const attemptsTestKey = `login:${crypto.randomBytes(32).toString('hex')}`;
      trackedKeys.add(attemptsTestKey);
      let attemptsErr: { code?: string; constraint?: string } | null = null;
      try {
        await pool.query(
          `INSERT INTO public.auth_rate_limits (rate_key, scope, attempts, window_reset_at, expires_at)
           VALUES ($1, 'login', 0, NOW() + interval '5 minutes', NOW() + interval '5 minutes')`,
          [attemptsTestKey]
        );
      } catch (err) {
        attemptsErr = err as { code?: string; constraint?: string };
      }
      assert.equal(attemptsErr?.code, '23514');
      assert.equal(attemptsErr?.constraint, 'chk_auth_rate_limits_attempts_positive');
      suiteResults.checkConstraintAttemptsRejected23514 = true;

      const rawEmailKey = `login:${runTag}-raw@example.invalid`;
      trackedKeys.add(rawEmailKey);
      let keyFormatErr: { code?: string; constraint?: string } | null = null;
      try {
        await pool.query(
          `INSERT INTO public.auth_rate_limits (rate_key, scope, attempts, window_reset_at, expires_at)
           VALUES ($1, 'login', 1, NOW() + interval '5 minutes', NOW() + interval '5 minutes')`,
          [rawEmailKey]
        );
      } catch (err) {
        keyFormatErr = err as { code?: string; constraint?: string };
      }
      assert.equal(keyFormatErr?.code, '23514');
      assert.equal(keyFormatErr?.constraint, 'chk_auth_rate_limits_rate_key_format');
      suiteResults.checkConstraintRateKeyFormatRejected23514 = true;
    }

    // 8. Fail-closed 503 RATE_LIMIT_UNAVAILABLE when PG fails
    {
      const brokenDb = {
        execute: async () => {
          const e = new Error('simulated connection terminated unexpectedly') as Error & {
            code?: string;
          };
          e.code = '57P01';
          throw e;
        },
      } as unknown as PgExecutor;
      const failRepo = new PostgresRateLimitRepository(brokenDb, {
        env: { AUTH_RATE_LIMIT_HMAC_SECRET: primarySecret },
      });
      await assert.rejects(
        () => failRepo.checkLoginLockout(`${runTag}-failclosed@example.invalid`),
        (err: unknown) =>
          err instanceof AppError &&
          err.statusCode === 503 &&
          err.appCode === 'RATE_LIMIT_UNAVAILABLE'
      );
      suiteResults.failClosed503RateLimitUnavailable = true;
    }

    // 9. Zero-PII & zero-secret leakage across all live rows written in public.auth_rate_limits
    {
      const rowsRes = await pool.query('SELECT rate_key, scope FROM public.auth_rate_limits');
      const rawSerialized = JSON.stringify(rowsRes.rows);
      assert.ok(rowsRes.rows.length > 0);
      for (const r of rowsRes.rows as Array<{ rate_key: string }>) {
        assert.ok(isValidRateLimitKeyFormat(r.rate_key));
      }
      assert.equal(rawSerialized.includes(runTag), false);
      assert.equal(rawSerialized.includes('example.invalid'), false);
      assert.equal(rawSerialized.includes(primarySecret), false);
      assert.equal(rawSerialized.includes(rotatedSyntheticSecret), false);
      suiteResults.zeroPiiAndSecretLeakage = true;
    }
  } catch (err) {
    testError = sanitizeDiagnosticError(err, markers);
  } finally {
    // Deterministic cleanup of ONLY tracked synthetic rate_keys
    const keyList = Array.from(trackedKeys);
    if (keyList.length > 0) {
      const delRes = await pool
        .query('DELETE FROM public.auth_rate_limits WHERE rate_key = ANY($1)', [keyList])
        .catch(() => ({ rowCount: 0 }));
      deletedTrackedRows = Number(delRes.rowCount ?? 0);
    }

    try {
      const arlCntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM public.auth_rate_limits');
      authRateLimitsRowCountAfterCleanup = Number(arlCntRes.rows[0]?.cnt ?? -1);

      let totalBaseline = 0;
      for (const tbl of BASELINE_27_TABLES) {
        const cRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM "public"."${tbl}"`);
        totalBaseline += Number(cRes.rows[0]?.cnt ?? 0);
      }
      baseline27TablesTotalRowsAfter = totalBaseline;
    } catch (cleanupErr) {
      testError = testError ?? sanitizePostgresErrorMessage(cleanupErr);
    }

    await pool.end().catch(() => undefined);
  }

  const baselineIntact1392 = baseline27TablesTotalRowsAfter === 1392;
  const cleanupVerified =
    authRateLimitsRowCountAfterCleanup === 0 && baselineIntact1392;
  const allSuitesOk = Object.values(suiteResults).every(Boolean);
  const allPassed =
    !testError &&
    driverUnchanged &&
    matchesExpectedTestBranch &&
    (isLocalhost || tlsRejectUnauthorized) &&
    currentSchema === 'public' &&
    allSuitesOk &&
    cleanupVerified;

  const report: LivePgRateLimitTestReport = {
    checkedAt: new Date().toISOString(),
    stage: '4B.13_LIVE_PG_RATE_LIMIT_TESTS',
    driverUnchanged,
    activeDriver,
    sourceFrozen,
    targetFingerprint,
    matchesExpectedTestBranch,
    tlsRejectUnauthorized: isLocalhost || tlsRejectUnauthorized,
    currentSchema,
    suiteResults,
    trackedTestKeysCount: trackedKeys.size,
    cleanup: {
      deletedTrackedRows,
      authRateLimitsRowCountAfterCleanup,
      baseline27TablesTotalRowsAfter,
      baselineIntact1392,
      cleanupVerified,
    },
    allPassed,
    ...(testError ? { error: testError } : {}),
  };

  if (options?.persistReport) {
    const outPath =
      options.reportPath ??
      path.resolve(process.cwd(), 'data', 'pg-stage4b13-live-test-report.json');
    let serialized = JSON.stringify(report, null, 2);
    for (const marker of markers) {
      if (marker && serialized.includes(marker)) {
        serialized = serialized.split(marker).join('[REDACTED]');
      }
    }
    const tmpPath = `${outPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, serialized, 'utf-8');
    fs.renameSync(tmpPath, outPath);
  }

  console.info(
    `[CodePath Stage4B13 LiveTest] passed=${allPassed} arl_rows_after=${authRateLimitsRowCountAfterCleanup} baseline_rows=${baseline27TablesTotalRowsAfter} deleted_keys=${deletedTrackedRows}`
  );

  return report;
}
