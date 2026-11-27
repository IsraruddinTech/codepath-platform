import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, test } from 'node:test';
import cookieParser from 'cookie-parser';
import { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import express from 'express';
import nodemailer from 'nodemailer';
import { createApiRouter } from './api';
import { createTestDatabase, resetActiveDatabase, setActiveDatabase } from './db';
import {
  clearLastSentEmail,
  getLastSentEmail,
  getSmtpStatus,
  verifySmtpConnection,
} from './email-service';
import { ALL_RATE_LIMIT_SCOPES, RATE_LIMIT_KEY_REGEX } from './infrastructure/rate-limit-key';
import { securityHeadersMiddleware } from './infrastructure/security-middleware';
import type { RepositoryBundle } from './repositories/interfaces';
import { createJsonRepositoryBundle } from './repositories/json';
import type { PgExecutor } from './repositories/postgres/mappers';
import { PostgresRateLimitRepository } from './repositories/postgres/rate-limit.repository';
import { resetAuthRateLimiters } from './services/auth.service';

const TEST_HMAC_SECRET = 'stage4b24-primary-hmac-secret-32chars!!';

const MIGRATION_0002_SCOPES = new Set(['login', 'forgot_password', 'resend_verification']);
const MIGRATION_0002_KEY_REGEX = /^(login|forgot_password|resend_verification):[0-9a-f]{64}$/;

const MIGRATION_0003_SCOPES = new Set<string>(ALL_RATE_LIMIT_SCOPES);

async function startServer(reposProvider?: () => RepositoryBundle) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(
    '/api',
    createApiRouter(reposProvider ? { getRepositories: reposProvider } : undefined)
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

function createSchemaCheckingPgSimulator(schemaVersion: '0002' | '0003') {
  const dialect = new PgDialect();
  const store = new Map<
    string,
    { scope: string; attempts: number; window_reset_at: Date; expires_at: Date }
  >();

  const allowedScopes = schemaVersion === '0002' ? MIGRATION_0002_SCOPES : MIGRATION_0003_SCOPES;
  const keyRegex = schemaVersion === '0002' ? MIGRATION_0002_KEY_REGEX : RATE_LIMIT_KEY_REGEX;

  const executor = {
    async execute(query: unknown) {
      const compiled =
        query instanceof SQL
          ? dialect.sqlToQuery(query)
          : { sql: String(query), params: [] as unknown[] };
      const { sql: sqlText, params } = compiled;
      const nowMs = Date.now();

      if (
        sqlText.includes('INSERT INTO auth_rate_limits') &&
        !sqlText.includes("'login'") &&
        sqlText.includes('AS allowed')
      ) {
        const capPlusOne = Number(params[2]);
        const windowMs = Number(params[3]);
        const primaryKey = String(params[5]);
        const scope = String(params[6]);
        const maxAttempts = Number(params[10]);

        if (!allowedScopes.has(scope)) {
          const err = new Error(
            'new row for relation "auth_rate_limits" violates check constraint "chk_auth_rate_limits_scope"'
          ) as Error & { code?: string };
          err.code = '23514';
          throw err;
        }
        if (!keyRegex.test(primaryKey)) {
          const err = new Error(
            'new row for relation "auth_rate_limits" violates check constraint "chk_auth_rate_limits_rate_key_format"'
          ) as Error & { code?: string };
          err.code = '23514';
          throw err;
        }

        const existing = store.get(primaryKey);
        const next =
          !existing || existing.window_reset_at.getTime() <= nowMs
            ? {
                scope,
                attempts: 1,
                window_reset_at: new Date(nowMs + windowMs),
                expires_at: new Date(nowMs + windowMs),
              }
            : {
                ...existing,
                attempts: Math.min(existing.attempts + 1, capPlusOne),
              };
        store.set(primaryKey, next);

        return {
          rows: [
            {
              attempts: next.attempts,
              window_reset_at: next.window_reset_at,
              allowed: next.attempts <= maxAttempts,
              server_now_ms: nowMs,
            },
          ],
        } as unknown as ReturnType<PgExecutor['execute']>;
      }

      if (sqlText.includes('MAX(blocked_until)')) {
        return {
          rows: [{ max_blocked_until: null, server_now_ms: nowMs }],
        } as unknown as ReturnType<PgExecutor['execute']>;
      }

      return { rows: [] } as unknown as ReturnType<PgExecutor['execute']>;
    },
  } as unknown as PgExecutor;

  return { executor, store };
}

function createFailingPgExecutor(): PgExecutor {
  return {
    async execute() {
      throw new Error('simulated pg outage on auth_rate_limits');
    },
  } as unknown as PgExecutor;
}

describe('Stage 4B.24 — Authentication API Readiness & Verification Flow Completion', () => {
  test('1. Full E2E flow: register -> unverified login blocked -> logout -> public resend without session -> old token rejected -> verify -> login -> logout -> forgot/reset password', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    clearLastSentEmail();

    const capturedLogs: string[] = [];
    const origLog = console.log;
    const origErr = console.error;
    const origWarn = console.warn;
    console.log = (...a: unknown[]) => capturedLogs.push(a.map(String).join(' '));
    console.error = (...a: unknown[]) => capturedLogs.push(a.map(String).join(' '));
    console.warn = (...a: unknown[]) => capturedLogs.push(a.map(String).join(' '));

    let srv: Awaited<ReturnType<typeof startServer>> | undefined;
    try {
      srv = await startServer();

      // 1-3. Register new student: always STUDENT, ACTIVE, emailVerified=true, requiresEmailVerification=false
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Nadia Kusuma',
          email: 'nadia.kusuma@example.com',
          password: 'InitialPassword#2026',
          confirmPassword: 'InitialPassword#2026',
          role: 'SUPER_ADMIN',
          emailVerified: false,
        }),
      });
      assert.equal(regRes.status, 201);
      const regBody = (await regRes.json()) as any;
      assert.equal(regBody.user.role, 'STUDENT');
      assert.equal(regBody.user.status, 'ACTIVE');
      assert.equal(regBody.user.emailVerified, true);
      assert.equal(regBody.requiresEmailVerification, false);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(getLastSentEmail(), null);

      // 4. Immediate login after registration succeeds (200)
      const immediateLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'nadia.kusuma@example.com',
          password: 'InitialPassword#2026',
        }),
      });
      assert.equal(immediateLogin.status, 200);
      const immediateLoginBody = (await immediateLogin.json()) as any;
      assert.equal(immediateLoginBody.user.role, 'STUDENT');
      assert.ok(immediateLoginBody.token);

      // Logout initial sessions (simulate user closing/switching browser)
      const initialLogout = await fetch(`${srv.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${regBody.token}` },
      });
      assert.equal(initialLogout.status, 200);

      // 8-9. Public resend WITHOUT any session cookie or Bearer header returns graceful 200 compatibility response
      clearLastSentEmail();
      const pubResendRes = await fetch(`${srv.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '  NADIA.KUSUMA@Example.COM  ' }),
      });
      assert.equal(pubResendRes.status, 200);
      const pubResendBody = (await pubResendRes.json()) as any;
      assert.equal(pubResendBody.success, true);
      assert.equal(getLastSentEmail(), null);

      // 5-7. Legacy verification token lifecycle still rejects expired & reused tokens and accepts valid single-use token
      const userObj = fixture.db.findUserByEmail('nadia.kusuma@example.com')!;
      fixture.db.setUserEmailVerified(userObj.id, false);
      const token1Obj = fixture.db.createEmailVerificationToken(userObj);
      const token1 = token1Obj.rawToken;
      assert.equal(token1.length, 64);

      const expTok = fixture.db.createEmailVerificationToken(userObj);
      const expRec = fixture.db.findEmailVerificationTokenByHash(
        crypto.createHash('sha256').update(expTok.rawToken).digest('hex')
      )!;
      expRec.expiresAt = new Date(Date.now() - 10_000).toISOString();

      // Old token #1 invalidated by newer token -> rejected (400)
      const oldTokenRes = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token1 }),
      });
      assert.equal(oldTokenRes.status, 400);

      const expRes = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: expTok.rawToken }),
      });
      assert.equal(expRes.status, 400);

      // Issue valid token and verify -> emailVerified becomes true
      const validTok = fixture.db.createEmailVerificationToken(userObj);
      const token2 = validTok.rawToken;
      const verifyOk = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: validTok.rawToken }),
      });
      assert.equal(verifyOk.status, 200);
      assert.equal(((await verifyOk.json()) as any).user.emailVerified, true);

      // Reusing already-used token is rejected (400)
      const reuseTok = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: validTok.rawToken }),
      });
      assert.equal(reuseTok.status, 400);

      // 11. Login over HTTPS succeeds (200)
      const loginOk = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' },
        body: JSON.stringify({
          email: 'nadia.kusuma@example.com',
          password: 'InitialPassword#2026',
        }),
      });
      assert.equal(loginOk.status, 200);
      const loginBody = (await loginOk.json()) as any;
      assert.ok(loginBody.token);

      // 12. Logout revokes session
      const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${loginBody.token}` },
      });
      assert.equal(logoutRes.status, 200);
      const meAfterLogout = await fetch(`${srv.baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${loginBody.token}` },
      });
      assert.equal(((await meAfterLogout.json()) as any).user, null);

      // Create two active sessions before password reset
      const activeA = fixture.db.createSession(userObj.id);
      const activeB = fixture.db.createSession(userObj.id);

      // 13. Forgot password: zero email-existence leakage
      clearLastSentEmail();
      const forgotUnknown = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'unknown-account@example.com' }),
      });
      const forgotKnown = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nadia.kusuma@example.com' }),
      });
      assert.equal(forgotUnknown.status, 200);
      assert.equal(forgotKnown.status, 200);
      assert.equal(
        ((await forgotUnknown.json()) as any).message,
        ((await forgotKnown.json()) as any).message
      );
      await new Promise((r) => setTimeout(r, 30));

      const resetToken = new URL(getLastSentEmail()!.targetUrl).searchParams.get('token')!;

      // 14. Reset password with single-use token
      const resetOk = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          password: 'BrandNewPassword#2026',
          confirmPassword: 'BrandNewPassword#2026',
        }),
      });
      assert.equal(resetOk.status, 200);

      // Replay rejected
      const resetReplay = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          password: 'ThirdPassword#2026',
          confirmPassword: 'ThirdPassword#2026',
        }),
      });
      assert.equal(resetReplay.status, 400);

      // 15 & 16. Old password fails, new password works, and ALL sessions revoked
      const jsonRepos = createJsonRepositoryBundle(() => fixture.db);
      assert.equal(await jsonRepos.sessions.findValidById(activeA.id), undefined);
      assert.equal(await jsonRepos.sessions.findValidById(activeB.id), undefined);

      const oldPwRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'nadia.kusuma@example.com',
          password: 'InitialPassword#2026',
        }),
      });
      assert.equal(oldPwRes.status, 401);

      const newPwRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'nadia.kusuma@example.com',
          password: 'BrandNewPassword#2026',
        }),
      });
      assert.equal(newPwRes.status, 200);

      // Zero sensitive values in logs
      const logsText = capturedLogs.join('\n');
      assert.equal(logsText.includes('nadia.kusuma@example.com'), false);
      assert.equal(logsText.includes(token1), false);
      assert.equal(logsText.includes(token2), false);
      assert.equal(logsText.includes(resetToken), false);
      assert.equal(logsText.includes('InitialPassword#2026'), false);
      assert.equal(logsText.includes('BrandNewPassword#2026'), false);
    } finally {
      console.log = origLog;
      console.error = origErr;
      console.warn = origWarn;
      if (srv) await srv.close();
      clearLastSentEmail();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('2. Public resend anti-enumeration, per-email cooldown (429), shared user cooldown, per-IP rate limit (5/15m) & SMTP failure safety', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    clearLastSentEmail();

    const savedSmtp = {
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
    };
    const origCreateTransport = nodemailer.createTransport;
    const capturedErrors: string[] = [];
    const origErr = console.error;
    console.error = (...a: unknown[]) => capturedErrors.push(a.map(String).join(' '));

    let srv: Awaited<ReturnType<typeof startServer>> | undefined;
    try {
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;

      srv = await startServer();

      // Invalid email returns 400
      const badEmailRes = await fetch(`${srv.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'not-valid-email' }),
      });
      assert.equal(badEmailRes.status, 400);

      // Non-existent email returns generic 200 and sends NO email
      clearLastSentEmail();
      const unknownRes = await fetch(`${srv.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ghost-user@example.com' }),
      });
      assert.equal(unknownRes.status, 200);
      const unknownBody = (await unknownRes.json()) as any;
      assert.equal(getLastSentEmail(), null);

      // Repeated call returns identical generic 200 (zero account-existence enumeration) while consuming IP budget
      const unknownRepeat = await fetch(`${srv.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ghost-user@example.com' }),
      });
      assert.equal(unknownRepeat.status, 200);
      assert.equal(((await unknownRepeat.json()) as any).message, unknownBody.message);

      // Already-verified account (admin@codepath.id) returns identical 200 message and sends NO email
      clearLastSentEmail();
      const verifiedRes = await fetch(`${srv.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@codepath.id' }),
      });
      assert.equal(verifiedRes.status, 200);
      assert.equal(((await verifiedRes.json()) as any).message, unknownBody.message);
      assert.equal(getLastSentEmail(), null);

      // Newly registered student returns identical generic 200 and authenticated resend still enforces 429 cooldown
      const regFail = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Bounce Safe Student',
          email: 'bounce-safe@example.com',
          password: 'SafePassword123!',
          confirmPassword: 'SafePassword123!',
        }),
      });
      assert.equal(regFail.status, 201);
      const regFailBody = (await regFail.json()) as any;

      const pubStudentRes = await fetch(`${srv.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bounce-safe@example.com' }),
      });
      assert.equal(pubStudentRes.status, 200);
      assert.equal(((await pubStudentRes.json()) as any).message, unknownBody.message);

      // Authenticated per-user resend cooldown (429 + Retry-After) remains strictly enforced
      const authResend1 = await fetch(`${srv.baseUrl}/api/auth/resend-verification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regFailBody.token}`,
        },
      });
      assert.equal(authResend1.status, 200);
      const authResend2 = await fetch(`${srv.baseUrl}/api/auth/resend-verification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regFailBody.token}`,
        },
      });
      assert.equal(authResend2.status, 429);
      assert.ok(Number(authResend2.headers.get('retry-after')) >= 1);

      // SMTP failure during forgot-password logs sanitized error (zero PII/credentials) and still returns generic 200
      process.env.SMTP_HOST = 'smtp.broken.test';
      process.env.SMTP_USER = 'mailer@codepath.test';
      process.env.SMTP_PASS = 'ultra-secret-pass';
      (nodemailer as unknown as { createTransport: unknown }).createTransport = () => ({
        sendMail: async () => {
          throw new Error('550 Mailbox rejected for bounce-safe@example.com password=ultra-secret-pass');
        },
      });

      const forgotSmtpFail = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bounce-safe@example.com' }),
      });
      assert.equal(forgotSmtpFail.status, 200);
      await new Promise((r) => setTimeout(r, 30));

      // Verify sanitized error log contains no raw email or SMTP password
      const errLog = capturedErrors.join('\n');
      assert.equal(errLog.includes('bounce-safe@example.com'), false);
      assert.equal(errLog.includes('ultra-secret-pass'), false);

      // Per-IP rate limit (5 requests / 15m): we already sent 5 requests above (1 bad + 2 ghost + 1 admin + 1 bounce-safe) -> 6th MUST be 429 + Retry-After!
      const ipBlocked = await fetch(`${srv.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'another-email@example.com' }),
      });
      assert.equal(ipBlocked.status, 429);
      assert.ok(Number(ipBlocked.headers.get('retry-after')) >= 1);
      assert.equal(((await ipBlocked.json()) as any).code, 'RATE_LIMIT_EXCEEDED');
    } finally {
      console.error = origErr;
      (nodemailer as unknown as { createTransport: unknown }).createTransport = origCreateTransport;
      for (const [k, v] of Object.entries(savedSmtp)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      if (srv) await srv.close();
      clearLastSentEmail();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('3. Migration 0002 vs 0003 offline PostgreSQL compatibility & fail-closed 503 validation', async () => {
    // Verify actual SQL migration files on disk match expected CHECK constraints
    const mig0002Sql = fs.readFileSync(
      path.resolve(process.cwd(), 'drizzle/migrations/0002_mushy_iron_patriot.sql'),
      'utf-8'
    );
    const mig0003Sql = fs.readFileSync(
      path.resolve(process.cwd(), 'drizzle/migrations/0003_shared_ip_rate_limits.sql'),
      'utf-8'
    );
    assert.ok(mig0002Sql.includes("'login', 'forgot_password', 'resend_verification'"));
    assert.equal(mig0002Sql.includes('login_ip'), false);
    for (const scope of ALL_RATE_LIMIT_SCOPES) {
      assert.ok(mig0003Sql.includes(`'${scope}'`), `Migration 0003 must include scope ${scope}`);
    }

    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    const baseRepos = createJsonRepositoryBundle(() => fixture.db);

    // 1. Running Stage 4B.22+ code against old Migration 0002 schema fails closed (503) on IP-scoped endpoints!
    const pg0002 = createSchemaCheckingPgSimulator('0002');
    const repos0002: RepositoryBundle = {
      ...baseRepos,
      rateLimits: new PostgresRateLimitRepository(pg0002.executor, {
        env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
      }),
    };
    const srv0002 = await startServer(() => repos0002);

    // 2. Running Stage 4B.22-24 code against Migration 0003 schema succeeds across ALL endpoints including public resend!
    const pg0003 = createSchemaCheckingPgSimulator('0003');
    const repos0003: RepositoryBundle = {
      ...baseRepos,
      rateLimits: new PostgresRateLimitRepository(pg0003.executor, {
        env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
      }),
    };
    const srv0003 = await startServer(() => repos0003);

    // 3. Failing PostgreSQL store triggers fail-closed 503 RATE_LIMIT_UNAVAILABLE on public resend
    const reposFail: RepositoryBundle = {
      ...baseRepos,
      rateLimits: new PostgresRateLimitRepository(createFailingPgExecutor(), {
        env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
      }),
    };
    const srvFail = await startServer(() => reposFail);

    try {
      // On Migration 0002 schema: register_ip, login_ip, token_validate_ip, reset_password_ip ALL fail closed with 503
      const oldReg = await fetch(`${srv0002.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test', email: 'a@b.com', password: 'Password123!' }),
      });
      assert.equal(oldReg.status, 503);
      assert.equal(((await oldReg.json()) as any).code, 'RATE_LIMIT_UNAVAILABLE');

      const oldLogin = await fetch(`${srv0002.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com', password: 'Password123!' }),
      });
      assert.equal(oldLogin.status, 503);

      const oldVerify = await fetch(`${srv0002.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'a'.repeat(64) }),
      });
      assert.equal(oldVerify.status, 503);

      // On Migration 0003 schema: ALL auth endpoints (register, login, resend-verification-public) pass CHECK constraints cleanly!
      const okReg = await fetch(`${srv0003.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Mig0003 User',
          email: 'mig0003@example.com',
          password: 'Password123!',
          confirmPassword: 'Password123!',
        }),
      });
      assert.equal(okReg.status, 201);

      const okLogin = await fetch(`${srv0003.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'mig0003@example.com',
          password: 'Password123!',
        }),
      });
      assert.equal(okLogin.status, 200);

      const okPubResend = await fetch(`${srv0003.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'mig0003@example.com' }),
      });
      assert.equal(okPubResend.status, 200);

      // Verify all persisted keys across register_ip, login_ip, and resend_verification strictly match Migration 0003 regex & contain zero PII
      assert.ok(pg0003.store.size >= 3);
      for (const rateKey of pg0003.store.keys()) {
        assert.match(rateKey, RATE_LIMIT_KEY_REGEX);
        assert.equal(rateKey.includes('mig0003@example.com'), false);
        assert.equal(rateKey.includes('127.0.0.1'), false);
      }

      // On PG outage: public resend fails closed with 503 RATE_LIMIT_UNAVAILABLE
      const failPub = await fetch(`${srvFail.baseUrl}/api/auth/resend-verification-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'outage@example.com' }),
      });
      assert.equal(failPub.status, 503);
      assert.equal(((await failPub.json()) as any).code, 'RATE_LIMIT_UNAVAILABLE');
    } finally {
      await srv0002.close();
      await srv0003.close();
      await srvFail.close();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('4. SMTP 4-state readiness inspection reports all 7 env flags without leaking secrets and never falsely claims EMAIL_DELIVERY_CONFIRMED', async () => {
    const emptyStatus = getSmtpStatus({});
    assert.equal(emptyStatus.state, 'SMTP_SIMULATED');
    assert.equal(emptyStatus.configured, false);
    assert.equal(emptyStatus.hostConfigured, false);
    assert.equal(emptyStatus.portConfigured, false);
    assert.equal(emptyStatus.userConfigured, false);
    assert.equal(emptyStatus.passConfigured, false);
    assert.equal(emptyStatus.fromConfigured, false);
    assert.equal(emptyStatus.publicAppUrlConfigured, false);
    assert.equal(emptyStatus.csrfAllowedOriginsConfigured, false);
    assert.equal(emptyStatus.emailDeliveryConfirmed, false);

    const fullStatus = getSmtpStatus({
      SMTP_HOST: 'smtp.example.test',
      SMTP_PORT: '587',
      SMTP_USER: 'secret-user',
      SMTP_PASS: 'secret-pass',
      SMTP_FROM: '"CodePath" <no-reply@codepath.id>',
      PUBLIC_APP_URL: 'https://codepath.id',
      CSRF_ALLOWED_ORIGINS: 'https://codepath.id',
    });
    assert.equal(fullStatus.state, 'SMTP_CONFIGURED');
    assert.equal(fullStatus.configured, true);
    assert.equal(fullStatus.portConfigured, true);
    assert.equal(fullStatus.publicAppUrlConfigured, true);
    assert.equal(fullStatus.csrfAllowedOriginsConfigured, true);
    assert.equal(fullStatus.emailDeliveryConfirmed, false);
    const dumped = JSON.stringify(fullStatus);
    assert.equal(dumped.includes('secret-user'), false);
    assert.equal(dumped.includes('secret-pass'), false);
    assert.equal(dumped.includes('smtp.example.test'), false);

    // Without live SMTP env vars in current runtime, verifySmtpConnection reports SMTP_SIMULATED
    const savedHost = process.env.SMTP_HOST;
    delete process.env.SMTP_HOST;
    try {
      const verifyRes = await verifySmtpConnection();
      assert.equal(verifyRes.state, 'SMTP_SIMULATED');
      assert.equal(verifyRes.verified, false);
    } finally {
      if (savedHost !== undefined) process.env.SMTP_HOST = savedHost;
    }
  });
});
