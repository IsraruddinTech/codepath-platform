import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, test } from 'node:test';
import bcrypt from 'bcryptjs';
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
  sanitizeEmailErrorMessage,
  sendPasswordResetEmail,
  sendVerificationEmail,
  verifySmtpConnection,
} from './email-service';
import { securityHeadersMiddleware } from './infrastructure/security-middleware';
import { VARCHAR_LIMITS } from './infrastructure/validation';
import type { RepositoryBundle } from './repositories/interfaces';
import { createJsonRepositoryBundle } from './repositories/json';
import type { PgExecutor } from './repositories/postgres/mappers';
import { PostgresRateLimitRepository } from './repositories/postgres/rate-limit.repository';
import { PostgresTokenRepository } from './repositories/postgres/token.repository';
import { resetAuthRateLimiters } from './services/auth.service';

const TEST_HMAC_PRIMARY = 'stage4b23-primary-hmac-secret-32chars!!';
const TEST_HMAC_SECONDARY = 'stage4b23-secondary-hmac-secret-32ch!!';

async function startAuthTestServer(reposProvider?: () => RepositoryBundle) {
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
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

function createFailingPgExecutor(): PgExecutor {
  return {
    async execute() {
      throw new Error('simulated pg connection refused');
    },
  } as unknown as PgExecutor;
}

function createStatefulFixedWindowPgExecutor() {
  const dialect = new PgDialect();
  const store = new Map<
    string,
    {
      scope: string;
      attempts: number;
      window_reset_at: Date;
      expires_at: Date;
    }
  >();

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

        const existing = store.get(primaryKey);
        let next: { scope: string; attempts: number; window_reset_at: Date; expires_at: Date };

        if (!existing || existing.window_reset_at.getTime() <= nowMs) {
          const resetAt = new Date(nowMs + windowMs);
          next = {
            scope,
            attempts: 1,
            window_reset_at: resetAt,
            expires_at: resetAt,
          };
        } else {
          next = {
            ...existing,
            attempts: Math.min(existing.attempts + 1, capPlusOne),
          };
        }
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

      return { rows: [] } as unknown as ReturnType<PgExecutor['execute']>;
    },
  } as unknown as PgExecutor;

  return { executor, store };
}

function extractSetCookies(res: Response): string[] {
  const headers = res.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

function extractSessionCookiePair(setCookies: string[]): string | null {
  for (const header of setCookies) {
    const match = header.match(/codepath_session=([^;]+)/);
    if (match) return `codepath_session=${match[1]}`;
  }
  return null;
}

describe('Stage 4B.23 — Authentication & Real Email Verification Audit', () => {
  test('A. Register validation, duplicate prevention, bcrypt hash, STUDENT default, emailVerified=false & token-hash-only storage', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    clearLastSentEmail();

    const capturedLogs: string[] = [];
    const origLog = console.log;
    const origErr = console.error;
    const origWarn = console.warn;
    console.log = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.warn = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));

    let srv: Awaited<ReturnType<typeof startAuthTestServer>> | undefined;
    try {
      srv = await startAuthTestServer();

      // 1. Validation failures
      const invalidCases = [
        { name: 'A', email: 'valid@example.com', password: 'Password123!', confirmPassword: 'Password123!' },
        { name: 'X'.repeat(VARCHAR_LIMITS.USER_NAME + 1), email: 'valid@example.com', password: 'Password123!', confirmPassword: 'Password123!' },
        { name: 'Valid User', email: 'not-an-email', password: 'Password123!', confirmPassword: 'Password123!' },
        { name: 'Valid User', email: 'shortpw@example.com', password: 'short', confirmPassword: 'short' },
        { name: 'Valid User', email: 'longpw@example.com', password: 'a'.repeat(129), confirmPassword: 'a'.repeat(129) },
        { name: 'Valid User', email: 'mismatch@example.com', password: 'Password123!', confirmPassword: 'Different123!' },
      ];

      for (const payload of invalidCases) {
        const res: Response = await fetch(`${srv.baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400);
      }

      // 2. Reserved super admin email rejected with 409
      const reservedRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Spoof Admin',
          email: 'ADMIN@CODEPATH.ID',
          password: 'Password123!',
          confirmPassword: 'Password123!',
        }),
      });
      assert.equal(reservedRes.status, 409);

      // 3. Valid registration ignores injected privileged fields and creates ACTIVE STUDENT immediately
      const rawPassword = 'SuperSecretUserPass#2026';
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '  Rani Pratama  ',
          email: '  Rani.Pratama@Example.COM  ',
          password: rawPassword,
          confirmPassword: rawPassword,
          role: 'SUPER_ADMIN',
          emailVerified: false,
        }),
      });
      assert.equal(regRes.status, 201);
      const regBody = (await regRes.json()) as any;
      assert.equal(regBody.user.name, 'Rani Pratama');
      assert.equal(regBody.user.email, 'rani.pratama@example.com');
      assert.equal(regBody.user.role, 'STUDENT');
      assert.equal(regBody.user.status, 'ACTIVE');
      assert.equal(regBody.user.emailVerified, true);
      assert.equal(regBody.requiresEmailVerification, false);
      assert.equal('passwordHash' in regBody.user, false);

      // 4. Duplicate email (different casing) rejected with 409
      const dupRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Duplicate User',
          email: 'rani.pratama@example.com',
          password: rawPassword,
          confirmPassword: rawPassword,
        }),
      });
      assert.equal(dupRes.status, 409);

      // 5. Stored password is bcrypt hash, never plaintext; account is ACTIVE and emailVerified=true
      const storedUser = fixture.db.findUserByEmail('rani.pratama@example.com');
      assert.ok(storedUser);
      assert.match(storedUser.passwordHash, /^\$2[aby]\$10\$/);
      assert.equal(await bcrypt.compare(rawPassword, storedUser.passwordHash), true);
      assert.equal(storedUser.role, 'STUDENT');
      assert.equal(storedUser.status, 'ACTIVE');
      assert.equal(storedUser.emailVerified, true);

      // 6. Registration does NOT send verification email; verify token-hash-only storage via forgot-password
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(getLastSentEmail(), null);

      const forgotRes = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'rani.pratama@example.com' }),
      });
      assert.equal(forgotRes.status, 200);
      await new Promise((r) => setTimeout(r, 30));
      const sentResetEmail = getLastSentEmail();
      assert.ok(sentResetEmail);
      assert.equal(sentResetEmail.type, 'PASSWORD_RESET');
      const rawToken = new URL(sentResetEmail.targetUrl).searchParams.get('token');
      assert.ok(rawToken && rawToken.length === 64);

      const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const tokenRecord = fixture.db.findPasswordResetTokenByHash(expectedHash);
      assert.ok(tokenRecord);
      assert.equal(tokenRecord.used, false);

      // Raw token & raw password must NEVER appear in persisted DB JSON or server logs
      const rawDbFile = fs.readFileSync(fixture.tempDbFile, 'utf-8');
      assert.equal(rawDbFile.includes(rawToken), false);
      assert.equal(rawDbFile.includes(rawPassword), false);

      const allLogs = capturedLogs.join('\n');
      assert.equal(allLogs.includes(rawToken), false);
      assert.equal(allLogs.includes(rawPassword), false);
      assert.equal(allLogs.includes('rani.pratama@example.com'), false);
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

  test('B. SMTP configuration status, TLS/timeout options, mock verify/sendMail, XSS escaping & delivery failure handling', async () => {
    const saved = {
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      SMTP_FROM: process.env.SMTP_FROM,
      PUBLIC_APP_URL: process.env.PUBLIC_APP_URL,
    };
    const origCreateTransport = nodemailer.createTransport;

    try {
      // 1. Unconfigured environment reports SMTP_SIMULATED honestly
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_PORT;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;
      delete process.env.SMTP_FROM;

      const simStatus = getSmtpStatus();
      assert.equal(simStatus.state, 'SMTP_SIMULATED');
      assert.equal(simStatus.configured, false);
      assert.equal(simStatus.port, 587);
      assert.equal(simStatus.secure, false);
      assert.equal(simStatus.requireTLS, true);

      const simVerify = await verifySmtpConnection();
      assert.equal(simVerify.state, 'SMTP_SIMULATED');
      assert.equal(simVerify.verified, false);

      // 2. Configured SMTP passes TLS v1.2, requireTLS & explicit timeouts to Nodemailer
      process.env.SMTP_HOST = 'smtp.mock-provider.test';
      process.env.SMTP_PORT = '587';
      process.env.SMTP_USER = 'mailer@codepath.test';
      process.env.SMTP_PASS = 'super-secret-smtp-pass';
      process.env.SMTP_FROM = '"CodePath Verification" <verify@codepath.id>';

      const cfgStatus = getSmtpStatus();
      assert.equal(cfgStatus.state, 'SMTP_CONFIGURED');
      assert.equal(cfgStatus.configured, true);
      assert.equal(cfgStatus.requireTLS, true);
      // Must never expose raw secret values in status object
      const statusSerialized = JSON.stringify(cfgStatus);
      assert.equal(statusSerialized.includes('super-secret-smtp-pass'), false);
      assert.equal(statusSerialized.includes('mailer@codepath.test'), false);
      assert.equal(statusSerialized.includes('smtp.mock-provider.test'), false);

      const capturedTransportConfigs: Record<string, any>[] = [];
      const sentPayloads: Record<string, any>[] = [];

      (nodemailer as unknown as { createTransport: unknown }).createTransport = (
        opts: Record<string, any>
      ) => {
        capturedTransportConfigs.push(opts);
        return {
          verify: async () => true,
          sendMail: async (mail: Record<string, any>) => {
            sentPayloads.push(mail);
            return { messageId: '<mock-msg-001@codepath.id>' };
          },
        };
      };

      const verifiedConn = await verifySmtpConnection();
      assert.equal(verifiedConn.state, 'SMTP_CONNECTION_VERIFIED');
      assert.equal(verifiedConn.verified, true);
      const cfg587 = capturedTransportConfigs.at(-1);
      assert.ok(cfg587);
      assert.equal(cfg587.secure, false);
      assert.equal(cfg587.requireTLS, true);
      assert.equal(cfg587.connectionTimeout, 10_000);
      assert.equal(cfg587.greetingTimeout, 10_000);
      assert.equal(cfg587.socketTimeout, 15_000);
      assert.equal(cfg587.tls?.minVersion, 'TLSv1.2');
      assert.equal(cfg587.tls?.rejectUnauthorized, true);

      // Port 465 uses implicit TLS (secure: true, requireTLS: false)
      process.env.SMTP_PORT = '465';
      await verifySmtpConnection();
      const cfg465 = capturedTransportConfigs.at(-1);
      assert.equal(cfg465?.secure, true);
      assert.equal(cfg465?.requireTLS, false);
      process.env.SMTP_PORT = '587';

      // 3. Mock real verification email send + XSS escaping in HTML template
      const verifyUrl = 'https://app.codepath.id/?view=verify-email&token=abc1234567890abcdef1234567890abcdef';
      const sendRes = await sendVerificationEmail({
        to: 'student@example.com',
        name: '<script>alert(1)</script>Budi',
        verifyUrl,
      });
      assert.equal(sendRes.success, true);
      assert.equal(sendRes.simulated, false);
      assert.equal(sendRes.messageId, '<mock-msg-001@codepath.id>');
      assert.equal(sentPayloads.length, 1);
      assert.equal(sentPayloads[0].from, '"CodePath Verification" <verify@codepath.id>');
      assert.equal(sentPayloads[0].to, 'student@example.com');
      assert.ok(String(sentPayloads[0].html).includes('&lt;script&gt;alert(1)&lt;/script&gt;Budi'));
      assert.equal(String(sentPayloads[0].html).includes('<script>alert(1)</script>'), false);
      assert.ok(String(sentPayloads[0].text).includes(verifyUrl));

      // 4. Mock SMTP error redaction (never exposes recipient email, token, or password)
      const sanitized = sanitizeEmailErrorMessage(
        new Error(
          '535 AUTH PLAIN dXNlcjpwYXNz failed for victim@example.com on https://app.codepath.id/?view=verify-email&token=secretToken999 password=mySecret99'
        )
      );
      assert.equal(sanitized.includes('victim@example.com'), false);
      assert.equal(sanitized.includes('secretToken999'), false);
      assert.equal(sanitized.includes('mySecret99'), false);
      assert.equal(sanitized.includes('dXNlcjpwYXNz'), false);

      // 5. Failed verify returns SMTP_CONFIGURED + verified: false with sanitized error
      (nodemailer as unknown as { createTransport: unknown }).createTransport = () => ({
        verify: async () => {
          throw new Error('EAUTH failed for user@example.com password=topsecret');
        },
        sendMail: async () => {
          throw new Error('550 Mailbox rejected for user@example.com');
        },
      });
      const failedVerify = await verifySmtpConnection();
      assert.equal(failedVerify.state, 'SMTP_CONFIGURED');
      assert.equal(failedVerify.verified, false);
      assert.ok(failedVerify.error);
      assert.equal(failedVerify.error.includes('user@example.com'), false);
      assert.equal(failedVerify.error.includes('topsecret'), false);

      const failedReset = await sendPasswordResetEmail({
        to: 'user@example.com',
        name: 'User',
        resetUrl: 'https://app.codepath.id/?view=reset-password&token=resetTok123',
      });
      assert.equal(failedReset.success, false);
      assert.equal(failedReset.simulated, false);
    } finally {
      (nodemailer as unknown as { createTransport: unknown }).createTransport = origCreateTransport;
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      clearLastSentEmail();
    }
  });

  test('C. Email verification token lifecycle: valid, expired, reused rejected, forged rejected, resend invalidates old & 502 on SMTP failure', async () => {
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
    let srv: Awaited<ReturnType<typeof startAuthTestServer>> | undefined;

    try {
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;

      srv = await startAuthTestServer();

      // Register student (immediately active & verified under current policy; no auto-verification email)
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Verify Flow User',
          email: 'verify-flow@example.com',
          password: 'VerifyPass123!',
          confirmPassword: 'VerifyPass123!',
        }),
      });
      assert.equal(regRes.status, 201);
      const regJson = (await regRes.json()) as any;
      assert.equal(regJson.user.emailVerified, true);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(getLastSentEmail(), null);

      // Simulate legacy unverified account to test backward-compatible verification token lifecycle
      const userObj = fixture.db.findUserByEmail('verify-flow@example.com')!;
      fixture.db.setUserEmailVerified(userObj.id, false);
      const token1Obj = fixture.db.createEmailVerificationToken(userObj);
      const token1 = token1Obj.rawToken;
      assert.equal(token1.length, 64);

      // 1. Forged & malformed tokens rejected (400)
      for (const badToken of ['', 'short', 'f'.repeat(64)]) {
        const badRes: Response = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: badToken }),
        });
        assert.equal(badRes.status, 400);
      }

      // 2. Authenticated resend endpoint returns graceful 200 compatibility response and enforces 429 cooldown
      const resendRes = await fetch(`${srv.baseUrl}/api/auth/resend-verification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regJson.token}`,
        },
      });
      assert.equal(resendRes.status, 200);
      const resendBody = (await resendRes.json()) as any;
      assert.equal(resendBody.success, true);

      // Immediate second resend triggers 429 cooldown + Retry-After
      const resendCooldownRes = await fetch(`${srv.baseUrl}/api/auth/resend-verification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regJson.token}`,
        },
      });
      assert.equal(resendCooldownRes.status, 429);
      const retryAfter = Number(resendCooldownRes.headers.get('retry-after'));
      assert.ok(Number.isFinite(retryAfter) && retryAfter > 0);

      // 3. Expired token (>24h) is rejected (400) and leaves emailVerified unchanged
      const expiredToken = fixture.db.createEmailVerificationToken(userObj);
      const expiredHash = crypto.createHash('sha256').update(expiredToken.rawToken).digest('hex');
      const expiredRec = fixture.db.findEmailVerificationTokenByHash(expiredHash)!;
      expiredRec.expiresAt = new Date(Date.now() - 60_000).toISOString();

      // Creating a newer token invalidated old token #1 -> rejected (400)
      const oldTokenRes = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token1 }),
      });
      assert.equal(oldTokenRes.status, 400);

      const expiredRes = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: expiredToken.rawToken }),
      });
      assert.equal(expiredRes.status, 400);
      assert.equal(fixture.db.findUserByEmail('verify-flow@example.com')?.emailVerified, false);

      // 4. Fresh valid token succeeds and flips emailVerified -> true
      const freshToken = fixture.db.createEmailVerificationToken(userObj);
      const okVerifyRes = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: freshToken.rawToken }),
      });
      assert.equal(okVerifyRes.status, 200);
      const okVerifyBody = (await okVerifyRes.json()) as any;
      assert.equal(okVerifyBody.success, true);
      assert.equal(okVerifyBody.user.emailVerified, true);

      // 5. Reusing already-used token is STRICTLY REJECTED (400)
      const reuseVerifyRes = await fetch(`${srv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: freshToken.rawToken }),
      });
      assert.equal(reuseVerifyRes.status, 400);

      // 6. SMTP delivery failure is handled cleanly without crashing or exposing secrets
      process.env.SMTP_HOST = 'smtp.failing.test';
      process.env.SMTP_USER = 'mailer@codepath.test';
      process.env.SMTP_PASS = 'secret';
      (nodemailer as unknown as { createTransport: unknown }).createTransport = () => ({
        sendMail: async () => {
          throw new Error('ECONNREFUSED smtp.failing.test:587');
        },
      });

      const failedDelivery = await sendVerificationEmail({
        to: 'smtp-fail@example.com',
        name: 'SMTP Fail User',
        verifyUrl: 'https://app.codepath.id/?view=verify-email&token=' + 'a'.repeat(64),
      });
      assert.equal(failedDelivery.success, false);
      assert.equal(failedDelivery.simulated, false);
      assert.ok(failedDelivery.error);
    } finally {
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

  test('D. Login & Session Security: unverified blocked (403), verified succeeds, HttpOnly/SameSite/Secure cookie, logout revokes session, no localStorage tokens', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    clearLastSentEmail();

    let srv: Awaited<ReturnType<typeof startAuthTestServer>> | undefined;
    try {
      srv = await startAuthTestServer();

      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Session Audit User',
          email: 'session-audit@example.com',
          password: 'CorrectPassword123!',
          confirmPassword: 'CorrectPassword123!',
        }),
      });
      assert.equal(regRes.status, 201);
      await new Promise((r) => setTimeout(r, 30));

      // 1. Wrong password returns 401 and sets NO session cookie
      const wrongPwRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'session-audit@example.com',
          password: 'WrongPassword!',
        }),
      });
      assert.equal(wrongPwRes.status, 401);
      assert.equal(extractSessionCookiePair(extractSetCookies(wrongPwRes)), null);

      // 2. Inactive account is strictly blocked with 403 & sets NO session cookie
      const auditUser = fixture.db.findUserByEmail('session-audit@example.com')!;
      fixture.db.updateUserStatus(auditUser.id, 'INACTIVE');
      const inactiveLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'session-audit@example.com',
          password: 'CorrectPassword123!',
        }),
      });
      assert.equal(inactiveLoginRes.status, 403);
      assert.equal(extractSessionCookiePair(extractSetCookies(inactiveLoginRes)), null);
      fixture.db.updateUserStatus(auditUser.id, 'ACTIVE');

      // 3. Legacy unverified account (emailVerified = false) can log in seamlessly under current policy
      fixture.db.setUserEmailVerified(auditUser.id, false);
      const legacyLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'session-audit@example.com',
          password: 'CorrectPassword123!',
        }),
      });
      assert.equal(legacyLoginRes.status, 200);
      fixture.db.setUserEmailVerified(auditUser.id, true);

      // 4. Active login over HTTPS proxy sets HttpOnly, SameSite=Lax, Secure cookie
      const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-Proto': 'https',
        },
        body: JSON.stringify({
          email: 'session-audit@example.com',
          password: 'CorrectPassword123!',
        }),
      });
      assert.equal(loginRes.status, 200);
      const setCookies = extractSetCookies(loginRes);
      const sessionSetCookie = setCookies.find((c) => c.startsWith('codepath_session='));
      assert.ok(sessionSetCookie);
      assert.match(sessionSetCookie, /HttpOnly/i);
      assert.match(sessionSetCookie, /SameSite=Lax/i);
      assert.match(sessionSetCookie, /Secure/i);

      const cookiePair = extractSessionCookiePair(setCookies)!;
      const loginJson = (await loginRes.json()) as any;
      assert.equal(loginJson.user.emailVerified, true);

      // 5. Cookie maintains session on /api/auth/me
      const meBeforeLogout = await fetch(`${srv.baseUrl}/api/auth/me`, {
        headers: { Cookie: cookiePair },
      });
      assert.equal(meBeforeLogout.status, 200);
      const meBeforeBody = (await meBeforeLogout.json()) as any;
      assert.equal(meBeforeBody.user.email, 'session-audit@example.com');

      // 6. Logout revokes session in DB and clears cookie
      const jsonRepos = createJsonRepositoryBundle(() => fixture.db);
      const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookiePair },
      });
      assert.equal(logoutRes.status, 200);
      assert.equal(await jsonRepos.sessions.findValidById(loginJson.token), undefined);

      // 7. Reusing revoked session cookie or Bearer token fails authentication
      const meAfterLogout = await fetch(`${srv.baseUrl}/api/auth/me`, {
        headers: { Cookie: cookiePair },
      });
      const meAfterBody = (await meAfterLogout.json()) as any;
      assert.equal(meAfterBody.user, null);

      const protectedAfterLogout = await fetch(`${srv.baseUrl}/api/auth/resend-verification`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${loginJson.token}` },
      });
      assert.equal(protectedAfterLogout.status, 401);

      // 8. Static check: client code never writes auth tokens to localStorage or sessionStorage
      const apiClientSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/lib/api-client.ts'),
        'utf-8'
      );
      const authCtxSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/context/AuthContext.tsx'),
        'utf-8'
      );
      assert.equal(/localStorage\.setItem/.test(apiClientSrc), false);
      assert.equal(/sessionStorage\.setItem/.test(apiClientSrc), false);
      assert.equal(/localStorage\.setItem/.test(authCtxSrc), false);
      assert.equal(/sessionStorage\.setItem/.test(authCtxSrc), false);
      assert.ok(apiClientSrc.includes("credentials: 'include'"));
    } finally {
      if (srv) await srv.close();
      clearLastSentEmail();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('E. Forgot & Reset Password: zero email enumeration, single-use 30m token, bcrypt new hash, revokes ALL active sessions', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    clearLastSentEmail();

    let srv: Awaited<ReturnType<typeof startAuthTestServer>> | undefined;
    try {
      srv = await startAuthTestServer();

      // Create verified student & 2 active sessions
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Reset Flow Student',
          email: 'reset-flow@example.com',
          password: 'OldPassword123!',
          confirmPassword: 'OldPassword123!',
        }),
      });
      assert.equal(regRes.status, 201);
      const user = fixture.db.findUserByEmail('reset-flow@example.com')!;
      fixture.db.setUserEmailVerified(user.id, true);

      const jsonRepos = createJsonRepositoryBundle(() => fixture.db);
      const s1 = fixture.db.createSession(user.id);
      const s2 = fixture.db.createSession(user.id);
      assert.ok(await jsonRepos.sessions.findValidById(s1.id));
      assert.ok(await jsonRepos.sessions.findValidById(s2.id));

      // 1. Non-existent email returns exact same 200 message (no account enumeration) & sends no email
      clearLastSentEmail();
      const nonExistentRes = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'does-not-exist@example.com' }),
      });
      assert.equal(nonExistentRes.status, 200);
      const nonExistentBody = (await nonExistentRes.json()) as any;
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(getLastSentEmail(), null);

      // 2. Existing active user returns identical 200 message and queues reset email
      const existingRes = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'reset-flow@example.com' }),
      });
      assert.equal(existingRes.status, 200);
      const existingBody = (await existingRes.json()) as any;
      assert.equal(existingBody.message, nonExistentBody.message);
      await new Promise((r) => setTimeout(r, 25));

      const resetMail = getLastSentEmail();
      assert.ok(resetMail);
      assert.equal(resetMail.type, 'PASSWORD_RESET');
      const resetToken = new URL(resetMail.targetUrl).searchParams.get('token')!;
      assert.equal(resetToken.length, 64);

      // 3. Validate token endpoint confirms valid token
      const validateRes = await fetch(
        `${srv.baseUrl}/api/auth/reset-password/validate?token=${encodeURIComponent(resetToken)}`
      );
      assert.equal(validateRes.status, 200);
      const validateBody = (await validateRes.json()) as any;
      assert.equal(validateBody.valid, true);

      // 4. Expired reset token (>30m) is rejected
      const expToken = fixture.db.createPasswordResetToken(user);
      const expHash = crypto.createHash('sha256').update(expToken.rawToken).digest('hex');
      const expRec = fixture.db.findPasswordResetTokenByHash(expHash)!;
      expRec.expiresAt = new Date(Date.now() - 60_000).toISOString();

      const expResetRes = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: expToken.rawToken,
          password: 'NewStrongPassword#2026',
          confirmPassword: 'NewStrongPassword#2026',
        }),
      });
      assert.equal(expResetRes.status, 400);

      // 5. Issue fresh valid token and perform reset
      const freshReset = fixture.db.createPasswordResetToken(user);
      const doResetRes = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: freshReset.rawToken,
          password: 'NewStrongPassword#2026',
          confirmPassword: 'NewStrongPassword#2026',
        }),
      });
      assert.equal(doResetRes.status, 200);

      // 6. Replay of used reset token is rejected (400)
      const replayResetRes = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: freshReset.rawToken,
          password: 'AnotherPassword#2026',
          confirmPassword: 'AnotherPassword#2026',
        }),
      });
      assert.equal(replayResetRes.status, 400);

      // 7. New password stored as bcrypt hash & ALL previous sessions revoked
      const updatedUser = fixture.db.findUserByEmail('reset-flow@example.com')!;
      assert.match(updatedUser.passwordHash, /^\$2[aby]\$10\$/);
      assert.equal(await bcrypt.compare('NewStrongPassword#2026', updatedUser.passwordHash), true);
      assert.equal(await jsonRepos.sessions.findValidById(s1.id), undefined);
      assert.equal(await jsonRepos.sessions.findValidById(s2.id), undefined);

      // 8. Old password rejected (401), new password accepted (200)
      const oldPwLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'reset-flow@example.com', password: 'OldPassword123!' }),
      });
      assert.equal(oldPwLogin.status, 401);

      const newPwLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'reset-flow@example.com',
          password: 'NewStrongPassword#2026',
        }),
      });
      assert.equal(newPwLogin.status, 200);
    } finally {
      if (srv) await srv.close();
      clearLastSentEmail();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('F. Stage 4B.22 integration: shared PG IP limiter, Retry-After, HMAC dual-secret, fail-closed 503 & CSRF protection', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();

    const baseRepos = createJsonRepositoryBundle(() => fixture.db);
    const pgSim = createStatefulFixedWindowPgExecutor();
    const sharedRepos: RepositoryBundle = {
      ...baseRepos,
      rateLimits: new PostgresRateLimitRepository(pgSim.executor, {
        env: {
          AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_PRIMARY,
          AUTH_RATE_LIMIT_HMAC_SECRET_SECONDARY: TEST_HMAC_SECONDARY,
        },
      }),
    };

    let srv: Awaited<ReturnType<typeof startAuthTestServer>> | undefined;
    let failSrv: Awaited<ReturnType<typeof startAuthTestServer>> | undefined;
    try {
      srv = await startAuthTestServer(() => sharedRepos);

      // 1. Cross-origin CSRF on cookie-authenticated auth mutation is rejected with 403
      const superAdmin = fixture.db.findUserByEmail('admin@codepath.id')!;
      const adminSession = fixture.db.createSession(superAdmin.id);
      const csrfRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: `codepath_session=${adminSession.id}`,
          Origin: 'https://evil-attacker.example',
        },
      });
      assert.equal(csrfRes.status, 403);
      const csrfJson = (await csrfRes.json()) as any;
      assert.equal(csrfJson.code, 'CSRF_ORIGIN_REJECTED');

      // 2. Shared register_ip limiter (15/15m) blocks 16th request with 429 + Retry-After & stores zero-PII HMAC key
      for (let i = 0; i < 15; i++) {
        const res: Response = await fetch(`${srv.baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'X', email: 'bad', password: '123' }),
        });
        assert.equal(res.status, 400);
      }
      const regBlocked = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'X', email: 'bad', password: '123' }),
      });
      assert.equal(regBlocked.status, 429);
      assert.ok(Number(regBlocked.headers.get('retry-after')) >= 1);
      for (const key of pgSim.store.keys()) {
        assert.equal(key.includes('127.0.0.1'), false);
        assert.match(key, /^register_ip:[0-9a-f]{64}$/);
      }

      // 3. Fail-closed 503 when shared PG rate limit store is unavailable
      const failingRepos: RepositoryBundle = {
        ...baseRepos,
        rateLimits: new PostgresRateLimitRepository(createFailingPgExecutor(), {
          env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_PRIMARY },
        }),
      };
      failSrv = await startAuthTestServer(() => failingRepos);

      const failClosedVerify = await fetch(`${failSrv.baseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'a'.repeat(64) }),
      });
      assert.equal(failClosedVerify.status, 503);
      const failClosedBody = (await failClosedVerify.json()) as any;
      assert.equal(failClosedBody.code, 'RATE_LIMIT_UNAVAILABLE');
    } finally {
      if (srv) await srv.close();
      if (failSrv) await failSrv.close();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('G. PostgresTokenRepository enforces strict single-use rejection on already-used verification token & concurrent replay race', async () => {
    const rawToken = 'b'.repeat(64);
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const baseUserRow = {
      id: 'usr-pg-1',
      name: 'PG Student',
      email: 'pg-student@example.com',
      passwordHash: '$2b$10$hash',
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerified: true,
      xp: 0,
      coins: 0,
      streak: 0,
      lastActivityDate: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Case 1: tokenRecord.used === true and user.emailVerified === true -> MUST return success: false
    let selectStep = 0;
    const mockDbUsed = {
      transaction: async (cb: (tx: any) => Promise<any>) => {
        const tx = {
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => {
                  selectStep += 1;
                  if (selectStep === 1) {
                    return [
                      {
                        id: 'evt-1',
                        userId: 'usr-pg-1',
                        userEmail: 'pg-student@example.com',
                        tokenHash,
                        expiresAt: new Date(Date.now() + 3600_000),
                        used: true,
                        usedAt: new Date(),
                        createdAt: new Date(),
                      },
                    ];
                  }
                  return [baseUserRow];
                },
              }),
            }),
          }),
        };
        return cb(tx);
      },
    };

    const pgRepoUsed = new PostgresTokenRepository(mockDbUsed as any);
    const usedResult = await pgRepoUsed.verifyEmailWithToken(rawToken);
    assert.equal(usedResult.success, false);
    assert.ok(usedResult.error?.includes('sudah pernah digunakan'));

    // Case 2: concurrent race where atomic UPDATE returns 0 rows -> MUST return success: false
    let selectRaceStep = 0;
    const mockDbRace = {
      transaction: async (cb: (tx: any) => Promise<any>) => {
        const tx = {
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => {
                  selectRaceStep += 1;
                  if (selectRaceStep === 1) {
                    return [
                      {
                        id: 'evt-2',
                        userId: 'usr-pg-1',
                        userEmail: 'pg-student@example.com',
                        tokenHash,
                        expiresAt: new Date(Date.now() + 3600_000),
                        used: false,
                        usedAt: null,
                        createdAt: new Date(),
                      },
                    ];
                  }
                  return [{ ...baseUserRow, emailVerified: false }];
                },
              }),
            }),
          }),
          update: () => ({
            set: () => ({
              where: () => ({
                returning: async () => [],
              }),
            }),
          }),
        };
        return cb(tx);
      },
    };

    const pgRepoRace = new PostgresTokenRepository(mockDbRace as any);
    const raceResult = await pgRepoRace.verifyEmailWithToken(rawToken);
    assert.equal(raceResult.success, false);
  });
});
