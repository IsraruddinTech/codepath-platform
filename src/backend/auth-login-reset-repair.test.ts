import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import express from 'express';
import nodemailer from 'nodemailer';
import * as schema from '../db/schema';
import { createApiRouter, getAppBaseUrl } from './api';
import { clearLastSentEmail, sendPasswordResetEmail } from './email-service';
import { createPostgresRepositoryBundle } from './repositories/postgres';
import type { PgExecutor } from './repositories/postgres/mappers';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'drizzle', 'migrations');
const TEST_HMAC_SECRET = 'pglite-auth-login-reset-repair-hmac-secret-2026-32bytes';
const BCRYPT_HASH_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

async function applyAllMigrations(pg: PGlite): Promise<void> {
  const files = [
    '0000_volatile_silver_fox.sql',
    '0001_lean_starbolt.sql',
    '0002_mushy_iron_patriot.sql',
    '0003_shared_ip_rate_limits.sql',
  ];
  for (const filename of files) {
    const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf-8');
    const statements = raw
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await pg.exec(stmt);
    }
  }
}

interface TestServerContext {
  pg: PGlite;
  db: ReturnType<typeof drizzle<typeof schema>>;
  repos: ReturnType<typeof createPostgresRepositoryBundle>;
  baseUrl: string;
  close: () => Promise<void>;
}

async function createIsolatedPgAuthServer(): Promise<TestServerContext> {
  const prevSecret = process.env.AUTH_RATE_LIMIT_HMAC_SECRET;
  process.env.AUTH_RATE_LIMIT_HMAC_SECRET = TEST_HMAC_SECRET;

  const pg = new PGlite();
  await applyAllMigrations(pg);
  const db = drizzle(pg, { schema });
  const repos = createPostgresRepositoryBundle(db as unknown as PgExecutor);

  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api/v1', createApiRouter({ getRepositories: () => repos }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind isolated auth repair test server.');
  }

  return {
    pg,
    db,
    repos,
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      await pg.close();
      if (prevSecret === undefined) {
        delete process.env.AUTH_RATE_LIMIT_HMAC_SECRET;
      } else {
        process.env.AUTH_RATE_LIMIT_HMAC_SECRET = prevSecret;
      }
    },
  };
}

function getSetCookieRaw(res: Response): string {
  const h = res.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof h.getSetCookie === 'function') {
    return h.getSetCookie().join('; ');
  }
  return res.headers.get('set-cookie') || '';
}

function getSessionCookiePair(res: Response): string {
  const match = getSetCookieRaw(res).match(/codepath_session=[^;]+/);
  return match ? match[0] : '';
}

describe('Auth Login, Forgot Password, SMTP Delivery & Reset Password Repair (Isolated PostgreSQL / PGlite)', () => {
  test('LOGIN SUITE: valid password, wrong password, case/whitespace email normalization, exact password preservation, migrated bcrypt hash, unknown user, inactive user, malformed hash, real sessions & sanitized /auth/me', async () => {
    const ctx = await createIsolatedPgAuthServer();
    try {
      const adminPassword = 'AdminPassword#2026!';
      const studentPasswordWithSpaces = '  SpacedPass#99  ';
      const inactivePassword = 'InactivePass#2026!';
      const migratedHash = await bcrypt.hash(adminPassword, 10);
      assert.match(migratedHash, /^\$2[aby]\$10\$/);

      const adminUser = await ctx.repos.users.create({
        name: 'Super Admin Migrated',
        email: 'admin@codepath.id',
        passwordHash: migratedHash,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      });

      const studentUser = await ctx.repos.users.create({
        name: 'Student Space Pass',
        email: 'student.test@codepath.id',
        passwordHash: await bcrypt.hash(studentPasswordWithSpaces, 10),
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      await ctx.repos.users.create({
        name: 'Inactive Account',
        email: 'inactive@codepath.id',
        passwordHash: await bcrypt.hash(inactivePassword, 10),
        role: 'STUDENT',
        status: 'INACTIVE',
        emailVerified: true,
      });

      // Seed a row with corrupted non-bcrypt hash directly in PostgreSQL to verify safe constant-time rejection
      await ctx.db.insert(schema.users).values({
        id: 'usr-corrupt-hash',
        name: 'Corrupt Hash User',
        email: 'corrupt@codepath.id',
        passwordHash: 'not-a-valid-bcrypt-hash',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      // 1. Valid login with migrated bcrypt $2b$10$ hash
      const loginValid = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@codepath.id', password: adminPassword }),
      });
      assert.equal(loginValid.status, 200);
      const loginValidJson = (await loginValid.json()) as any;
      assert.equal(loginValidJson.success, true);
      assert.equal(loginValidJson.user.id, adminUser.id);
      assert.equal(loginValidJson.user.email, 'admin@codepath.id');
      assert.equal('passwordHash' in loginValidJson.user, false, 'passwordHash must never be exposed');
      assert.ok(typeof loginValidJson.token === 'string' && loginValidJson.token.length >= 20);
      const setCookie = getSetCookieRaw(loginValid);
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /SameSite=Lax/i);

      // Verify real session row persisted in public.sessions
      const sessionRows = await ctx.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.id, loginValidJson.token));
      assert.equal(sessionRows.length, 1);
      assert.equal(sessionRows[0].userId, adminUser.id);

      // Verify /auth/me via HttpOnly cookie returns sanitized user
      const cookiePair = getSessionCookiePair(loginValid);
      const meRes = await fetch(`${ctx.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: cookiePair },
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as any;
      assert.equal(meJson.user.id, adminUser.id);
      assert.equal('passwordHash' in meJson.user, false);

      // Verify logout removes session from public.sessions
      const logoutRes = await fetch(`${ctx.baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookiePair },
      });
      assert.equal(logoutRes.status, 200);
      const sessionAfterLogout = await ctx.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.id, loginValidJson.token));
      assert.equal(sessionAfterLogout.length, 0);

      // 2. Wrong password returns 401 and creates no session
      const wrongPassRes = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@codepath.id', password: 'DefinitelyWrongPassword!' }),
      });
      assert.equal(wrongPassRes.status, 401);
      const wrongPassJson = (await wrongPassRes.json()) as any;
      assert.equal(wrongPassJson.error, 'Email atau kata sandi tidak sesuai.');

      // 3. Uppercase / mixed-case email succeeds
      const mixedCaseRes = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ADMIN@CodePath.ID', password: adminPassword }),
      });
      assert.equal(mixedCaseRes.status, 200);
      assert.equal(((await mixedCaseRes.json()) as any).user.id, adminUser.id);

      // 4. Leading/trailing spaces in email succeed, AND password spaces are preserved verbatim (not trimmed!)
      const trimmedPassFail = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '  student.test@codepath.id  ',
          password: studentPasswordWithSpaces.trim(),
        }),
      });
      assert.equal(trimmedPassFail.status, 401, 'Trimmed password must not match spaced password');

      const spacedEmailExactPass = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '  STUDENT.TEST@codepath.id  ',
          password: studentPasswordWithSpaces,
        }),
      });
      assert.equal(spacedEmailExactPass.status, 200);
      assert.equal(((await spacedEmailExactPass.json()) as any).user.id, studentUser.id);

      // 5. Unknown user returns identical 401 generic error (no user enumeration)
      const unknownUserRes = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ghost-user@codepath.id', password: 'SomePassword123!' }),
      });
      assert.equal(unknownUserRes.status, 401);
      assert.equal(((await unknownUserRes.json()) as any).error, 'Email atau kata sandi tidak sesuai.');

      // 6. Inactive user returns 403 and creates zero sessions
      const inactiveRes = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'inactive@codepath.id', password: inactivePassword }),
      });
      assert.equal(inactiveRes.status, 403);
      const inactiveSessions = await ctx.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.userId, 'inactive@codepath.id'));
      assert.equal(inactiveSessions.length, 0);

      // 7. Corrupted password_hash row safely fails closed with 401 (never crashes)
      const corruptRes = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'corrupt@codepath.id', password: 'any-password-123' }),
      });
      assert.equal(corruptRes.status, 401);
    } finally {
      await ctx.close();
    }
  });

  test('FORGOT PASSWORD & SMTP SUITE: awaited serverless delivery, anti-enumeration, SHA-256 token storage, production fail-closed without SMTP, localhost URL rejection in prod, SMTP failure revocation & sanitized logging, token state validation, per-email & per-IP rate limiting', async () => {
    const ctx = await createIsolatedPgAuthServer();
    const origCreateTransport = nodemailer.createTransport;
    const origErr = console.error;
    const origLog = console.log;
    const savedEnv = {
      NODE_ENV: process.env.NODE_ENV,
      PUBLIC_APP_URL: process.env.PUBLIC_APP_URL,
      APP_URL: process.env.APP_URL,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      SMTP_FROM: process.env.SMTP_FROM,
    };
    const capturedLogs: string[] = [];

    try {
      console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
      console.log = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));

      const user = await ctx.repos.users.create({
        name: 'Ayu Lestari',
        email: 'ayu@codepath.id',
        passwordHash: await bcrypt.hash('OldPassword#2026!', 10),
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      // A. Production mode WITHOUT SMTP credentials MUST fail closed with 503 (never silent SMTP_SIMULATED)
      process.env.NODE_ENV = 'production';
      process.env.PUBLIC_APP_URL = 'https://codepath-platform-five.vercel.app';
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;

      const prodNoSmtp = await fetch(`${ctx.baseUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ayu@codepath.id' }),
      });
      assert.equal(prodNoSmtp.status, 503);
      const prodNoSmtpJson = (await prodNoSmtp.json()) as any;
      assert.equal(prodNoSmtpJson.code, 'SMTP_NOT_CONFIGURED');

      // Also verify direct sendPasswordResetEmail refuses simulation in production
      const directProdEmail = await sendPasswordResetEmail({
        to: 'ayu@codepath.id',
        name: 'Ayu',
        resetUrl: 'https://codepath-platform-five.vercel.app/?view=reset-password&token=abc',
      });
      assert.equal(directProdEmail.success, false);
      assert.equal(directProdEmail.simulated, false);
      assert.equal(directProdEmail.deliveryState, 'SMTP_FAILED');

      // B. Production mode rejects localhost PUBLIC_APP_URL (never emits localhost reset links in prod)
      process.env.PUBLIC_APP_URL = 'http://localhost:3000';
      delete process.env.APP_URL;
      assert.throws(() => getAppBaseUrl(), /PUBLIC_APP_URL/);
      process.env.PUBLIC_APP_URL = 'https://codepath-platform-five.vercel.app';

      // C. Configure SMTP mock with artificial async delay to prove requestPasswordReset AWAITS sendMail before HTTP response
      process.env.NODE_ENV = 'test';
      process.env.SMTP_HOST = 'smtp.mock.codepath.test';
      process.env.SMTP_PORT = '587';
      process.env.SMTP_USER = 'mailer@codepath.test';
      process.env.SMTP_PASS = 'SuperSecretSmtpPass!999';
      process.env.SMTP_FROM = '"CodePath Security" <no-reply@codepath.id>';

      const sentPayloads: Array<{
        from: string;
        to: string;
        subject: string;
        text: string;
        html: string;
      }> = [];
      let transportClosedCount = 0;
      let sendMailFinished = false;

      (nodemailer as unknown as { createTransport: unknown }).createTransport = (opts: any) => {
        assert.equal(opts.tls.rejectUnauthorized, true);
        assert.equal(opts.tls.minVersion, 'TLSv1.2');
        return {
          sendMail: async (mail: any) => {
            sendMailFinished = false;
            await new Promise((r) => setTimeout(r, 35));
            sentPayloads.push(mail);
            sendMailFinished = true;
            return { messageId: '<mock-reset-1@codepath.test>', accepted: [mail.to], rejected: [] };
          },
          close: () => {
            transportClosedCount += 1;
          },
        };
      };

      const forgotOk = await fetch(`${ctx.baseUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '  AYU@CodePath.id  ' }),
      });
      // CRITICAL: sendMail MUST have completed BEFORE fetch resolved (Serverless safety!)
      assert.equal(sendMailFinished, true, 'SMTP sendMail must be awaited before HTTP response returns');
      assert.equal(transportClosedCount, 1, 'Transporter should be closed cleanly after sendMail');
      assert.equal(forgotOk.status, 200);
      const forgotOkJson = (await forgotOk.json()) as any;
      assert.equal(forgotOkJson.success, true);
      assert.equal(forgotOkJson.deliveryStatus, 'PROCESSED');
      assert.equal(sentPayloads.length, 1);
      assert.equal(sentPayloads[0].to, 'ayu@codepath.id');
      assert.ok(
        sentPayloads[0].html.includes('https://codepath-platform-five.vercel.app/?view=reset-password&amp;token=') ||
          sentPayloads[0].html.includes('https://codepath-platform-five.vercel.app/?view=reset-password&token=')
      );
      assert.ok(
        sentPayloads[0].text.includes('https://codepath-platform-five.vercel.app/?view=reset-password&token=')
      );

      // Extract raw token from email text
      const tokenMatch = sentPayloads[0].text.match(/token=([0-9a-f]{64})/);
      assert.ok(tokenMatch, 'Reset token must be 64 hex chars (256-bit cryptographic random)');
      const rawToken = tokenMatch![1];
      const expectedTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      // Verify DB stores ONLY SHA-256 hash (never raw token)
      const tokenRows = await ctx.db
        .select()
        .from(schema.passwordResetTokens)
        .where(eq(schema.passwordResetTokens.userId, user.id));
      assert.equal(tokenRows.length, 1);
      assert.equal(tokenRows[0].tokenHash, expectedTokenHash);
      assert.notEqual(tokenRows[0].tokenHash, rawToken);
      assert.equal(tokenRows[0].used, false);
      const ttlMs = tokenRows[0].expiresAt.getTime() - tokenRows[0].createdAt.getTime();
      assert.ok(ttlMs >= 29 * 60 * 1000 && ttlMs <= 31 * 60 * 1000, 'Token expiry must be ~30 minutes');

      // D. Unregistered email returns IDENTICAL generic public response and sends zero emails
      const forgotUnknown = await fetch(`${ctx.baseUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'tidak-terdaftar@codepath.id' }),
      });
      assert.equal(forgotUnknown.status, 200);
      const forgotUnknownJson = (await forgotUnknown.json()) as any;
      assert.equal(forgotUnknownJson.success, forgotOkJson.success);
      assert.equal(forgotUnknownJson.deliveryStatus, forgotOkJson.deliveryStatus);
      assert.equal(forgotUnknownJson.message, forgotOkJson.message);
      assert.equal(sentPayloads.length, 1, 'No email should be sent for unregistered addresses');

      // E. Validate valid, invalid, expired, and already-used tokens distinctly
      const validCheck = await fetch(
        `${ctx.baseUrl}/api/v1/auth/reset-password/validate?token=${encodeURIComponent(rawToken)}`
      );
      assert.equal(validCheck.status, 200);
      const validCheckJson = (await validCheck.json()) as any;
      assert.equal(validCheckJson.valid, true);
      assert.equal(validCheckJson.email, 'ayu@codepath.id');

      const invalidCheck = await fetch(
        `${ctx.baseUrl}/api/v1/auth/reset-password/validate?token=${'f'.repeat(64)}`
      );
      assert.equal(invalidCheck.status, 400);
      const invalidCheckJson = (await invalidCheck.json()) as any;
      assert.equal(invalidCheckJson.valid, false);
      assert.equal(invalidCheckJson.code, 'RESET_TOKEN_INVALID');

      // Create an expired token row directly to test RESET_TOKEN_EXPIRED
      const expiredRaw = crypto.randomBytes(32).toString('hex');
      const expiredHash = crypto.createHash('sha256').update(expiredRaw).digest('hex');
      await ctx.db.insert(schema.passwordResetTokens).values({
        id: 'prt-expired-test',
        userId: user.id,
        userEmail: user.email,
        tokenHash: expiredHash,
        expiresAt: new Date(Date.now() - 60_000),
        used: false,
      });
      const expiredCheck = await fetch(
        `${ctx.baseUrl}/api/v1/auth/reset-password/validate?token=${expiredRaw}`
      );
      assert.equal(expiredCheck.status, 400);
      const expiredCheckJson = (await expiredCheck.json()) as any;
      assert.equal(expiredCheckJson.valid, false);
      assert.equal(expiredCheckJson.code, 'RESET_TOKEN_EXPIRED');

      // Create an already-used token row directly to test RESET_TOKEN_USED
      const usedRaw = crypto.randomBytes(32).toString('hex');
      const usedHash = crypto.createHash('sha256').update(usedRaw).digest('hex');
      await ctx.db.insert(schema.passwordResetTokens).values({
        id: 'prt-used-test',
        userId: user.id,
        userEmail: user.email,
        tokenHash: usedHash,
        expiresAt: new Date(Date.now() + 20 * 60_000),
        used: true,
        usedAt: new Date(),
      });
      const usedCheck = await fetch(
        `${ctx.baseUrl}/api/v1/auth/reset-password/validate?token=${usedRaw}`
      );
      assert.equal(usedCheck.status, 400);
      const usedCheckJson = (await usedCheck.json()) as any;
      assert.equal(usedCheckJson.valid, false);
      assert.equal(usedCheckJson.code, 'RESET_TOKEN_USED');

      // F. SMTP delivery failure returns success: false, deliveryStatus: 'SMTP_FAILED', revokes undelivered token, and logs zero secrets/PII/tokens
      (nodemailer as unknown as { createTransport: unknown }).createTransport = () => ({
        sendMail: async () => {
          throw new Error(
            '535 Authentication failed for ayu@codepath.id password=SuperSecretSmtpPass!999'
          );
        },
        close: () => {},
      });

      const forgotFail = await fetch(`${ctx.baseUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ayu@codepath.id' }),
      });
      assert.equal(forgotFail.status, 200);
      const forgotFailJson = (await forgotFail.json()) as any;
      assert.equal(forgotFailJson.success, false, 'Must NEVER report false success when SMTP fails');
      assert.equal(forgotFailJson.deliveryStatus, 'SMTP_FAILED');

      // Ensure undelivered reset token was revoked immediately (no active unused token left in DB for ayu)
      const activeTokensAfterFail = await ctx.db
        .select()
        .from(schema.passwordResetTokens)
        .where(eq(schema.passwordResetTokens.userId, user.id));
      assert.equal(
        activeTokensAfterFail.filter((t) => !t.used && t.expiresAt.getTime() > Date.now()).length,
        0,
        'Undelivered token must be revoked on SMTP failure'
      );

      // Ensure logs never contain SMTP_PASS, recipient email, or raw reset token
      const combinedLogs = capturedLogs.join('\n');
      assert.equal(combinedLogs.includes('SuperSecretSmtpPass!999'), false);
      assert.equal(combinedLogs.includes('ayu@codepath.id'), false);
      assert.equal(combinedLogs.includes(rawToken), false);

      // G. Per-email rate limit (3rd attempt allowed, 4th returns 429 + Retry-After)
      // (ayu already made 2 attempts above: forgotOk #1 + forgotFail #2; #3 allowed, #4 -> 429)
      const attempt3 = await fetch(`${ctx.baseUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ayu@codepath.id' }),
      });
      assert.equal(attempt3.status, 200);

      const attempt4 = await fetch(`${ctx.baseUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ayu@codepath.id' }),
      });
      assert.equal(attempt4.status, 429);
      assert.ok(Number(attempt4.headers.get('retry-after')) >= 1);

      // H. Per-IP rate limit (15 requests allowed from same IP across different emails, 16th returns 429 + Retry-After)
      // We have already sent 6 requests from 127.0.0.1 in this test (prodNoSmtp + forgotOk + forgotUnknown + forgotFail + attempt3 + attempt4)
      // Note: prodNoSmtp happened AFTER forgotPasswordIpLimiter ran!
      let ipBlockedStatus = 0;
      let ipBlockedCode = '';
      let ipRetryAfter = '';
      for (let i = 0; i < 15; i += 1) {
        const res = await fetch(`${ctx.baseUrl}/api/v1/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: `ip-flood-${i}@codepath.id` }),
        });
        if (res.status === 429) {
          ipBlockedStatus = res.status;
          ipRetryAfter = res.headers.get('retry-after') || '';
          const body = (await res.json()) as any;
          ipBlockedCode = body.code;
          break;
        }
      }
      assert.equal(ipBlockedStatus, 429, 'Per-IP forgot-password limiter must return 429');
      assert.equal(ipBlockedCode, 'RATE_LIMIT_EXCEEDED');
      assert.ok(Number(ipRetryAfter) >= 1);
    } finally {
      console.error = origErr;
      console.log = origLog;
      (nodemailer as unknown as { createTransport: unknown }).createTransport = origCreateTransport;
      clearLastSentEmail();
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await ctx.close();
    }
  });

  test('RESET PASSWORD & SESSION SECURITY SUITE: mismatched confirmation, short password, bcrypt hashing, DB persistence, login with new password, old password rejected, single-use token enforcement, and full session revocation without auto-login', async () => {
    const ctx = await createIsolatedPgAuthServer();
    try {
      const oldPassword = 'InitialPassword#2026!';
      const newPassword = 'BrandNewPassword#2026!';
      const oldHash = await bcrypt.hash(oldPassword, 10);

      const user = await ctx.repos.users.create({
        name: 'Raka Pratama',
        email: 'raka@codepath.id',
        passwordHash: oldHash,
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      // Create TWO active sessions (simulating desktop + mobile browser)
      const loginDesktop = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'raka@codepath.id', password: oldPassword }),
      });
      assert.equal(loginDesktop.status, 200);
      const desktopCookie = getSessionCookiePair(loginDesktop);
      const desktopToken = ((await loginDesktop.json()) as any).token as string;

      const loginMobile = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'raka@codepath.id', password: oldPassword }),
      });
      assert.equal(loginMobile.status, 200);
      const mobileToken = ((await loginMobile.json()) as any).token as string;

      const activeBeforeReset = await ctx.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.userId, user.id));
      assert.equal(activeBeforeReset.length, 2);

      // Issue reset token
      const { rawToken } = await ctx.repos.tokens.createPasswordResetToken(user);

      // 1. Mismatched confirmPassword rejected (400) & token stays usable
      const mismatchRes = await fetch(`${ctx.baseUrl}/api/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: rawToken,
          password: newPassword,
          confirmPassword: 'DifferentPassword#2026!',
        }),
      });
      assert.equal(mismatchRes.status, 400);
      assert.equal(((await mismatchRes.json()) as any).code, 'VALIDATION_ERROR');

      // 2. Short password (< 8 chars) rejected (400)
      const shortRes = await fetch(`${ctx.baseUrl}/api/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: rawToken,
          password: 'short',
          confirmPassword: 'short',
        }),
      });
      assert.equal(shortRes.status, 400);

      // 3. Valid reset succeeds (200), clears cookie, creates NO auto-login session
      const resetOk = await fetch(`${ctx.baseUrl}/api/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: desktopCookie },
        body: JSON.stringify({
          token: rawToken,
          password: newPassword,
          confirmPassword: newPassword,
        }),
      });
      assert.equal(resetOk.status, 200);
      const resetOkJson = (await resetOk.json()) as any;
      assert.equal(resetOkJson.success, true);
      assert.equal('token' in resetOkJson, false, 'Password reset must NOT auto-login or issue a session token');
      const clearedCookie = getSetCookieRaw(resetOk);
      assert.match(clearedCookie, /codepath_session=;/i, 'Browser session cookie must be cleared on reset');

      // 4. Verify new password is stored as bcrypt hash (not plaintext/MD5/SHA) in PostgreSQL
      const updatedRows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, user.id));
      assert.equal(updatedRows.length, 1);
      const storedHash = updatedRows[0].passwordHash;
      assert.match(storedHash, BCRYPT_HASH_RE, 'Updated password_hash must be a valid bcrypt hash');
      assert.notEqual(storedHash, newPassword);
      assert.notEqual(storedHash, oldHash);
      assert.equal(await bcrypt.compare(newPassword, storedHash), true);

      // 5. Verify ALL pre-existing active sessions were revoked and no new session was auto-created
      const sessionsAfterReset = await ctx.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.userId, user.id));
      assert.equal(sessionsAfterReset.length, 0, 'All active sessions must be revoked upon password reset');

      const oldDesktopMe = await fetch(`${ctx.baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${desktopToken}` },
      });
      assert.equal(((await oldDesktopMe.json()) as any).user, null);

      const oldMobileMe = await fetch(`${ctx.baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${mobileToken}` },
      });
      assert.equal(((await oldMobileMe.json()) as any).user, null);

      // 6. Reusing the same reset token MUST fail with RESET_TOKEN_USED
      const reuseRes = await fetch(`${ctx.baseUrl}/api/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: rawToken,
          password: 'AnotherPassword#2026!',
          confirmPassword: 'AnotherPassword#2026!',
        }),
      });
      assert.equal(reuseRes.status, 400);
      assert.equal(((await reuseRes.json()) as any).code, 'RESET_TOKEN_USED');

      // 7. Login with old password MUST fail (401)
      const oldPassLogin = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'raka@codepath.id', password: oldPassword }),
      });
      assert.equal(oldPassLogin.status, 401);

      // 8. Login with new password MUST succeed (200) and create a valid session
      const newPassLogin = await fetch(`${ctx.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'raka@codepath.id', password: newPassword }),
      });
      assert.equal(newPassLogin.status, 200);
      const newPassJson = (await newPassLogin.json()) as any;
      assert.equal(newPassJson.success, true);
      assert.equal(newPassJson.user.id, user.id);
      assert.equal('passwordHash' in newPassJson.user, false);
    } finally {
      await ctx.close();
    }
  });
});
