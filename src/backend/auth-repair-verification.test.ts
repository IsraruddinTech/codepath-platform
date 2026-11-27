import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { describe, test } from 'node:test';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createApiRouter } from './api';
import { createTestDatabase, resetActiveDatabase, setActiveDatabase } from './db';
import type { RepositoryBundle } from './repositories/interfaces';
import { createJsonRepositoryBundle } from './repositories/json';
import { PostgresRateLimitRepository } from './repositories/postgres/rate-limit.repository';
import type { PgExecutor } from './repositories/postgres/mappers';
import { resetAuthRateLimiters } from './services/auth.service';
import { api, ApiError } from '../lib/api-client';
import {
  extractValidAuthUser,
  getPostAuthRedirectView,
  getRoleDisplayLabel,
  isProtectedView,
  mapAuthErrorMessage,
  validateEmailFormat,
  validateRegisterInput,
} from '../lib/auth-ui-utils';

const TEST_HMAC_SECRET = 'test-hmac-secret-auth-repair-verification-2026-32bytes';
const MIGRATION_0002_SCOPES = new Set(['login', 'forgot_password', 'resend_verification']);
const MIGRATION_0003_SCOPES = new Set([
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

interface RunningServer {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startAuthTestServer(getRepos: () => RepositoryBundle): Promise<RunningServer> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api/v1', createApiRouter({ getRepositories: getRepos }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind test HTTP server.');
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function extractSetCookieHeader(res: Response): string {
  const headersAny = res.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof headersAny.getSetCookie === 'function') {
    return headersAny.getSetCookie().join('; ');
  }
  return res.headers.get('set-cookie') || '';
}

function extractSessionCookiePair(res: Response): string {
  const raw = extractSetCookieHeader(res);
  const match = raw.match(/codepath_session=[^;]+/);
  return match ? match[0] : '';
}

function extractSqlParams(query: unknown): { text: string; params: unknown[] } {
  const chunks = (query as { queryChunks?: unknown[] })?.queryChunks ?? [];
  const textParts: string[] = [];
  const params: unknown[] = [];

  for (const chunk of chunks) {
    if (chunk && typeof chunk === 'object' && 'value' in (chunk as Record<string, unknown>)) {
      const val = (chunk as { value: unknown }).value;
      if (Array.isArray(val)) {
        textParts.push(val.join(''));
      } else {
        textParts.push(String(val));
      }
    } else {
      params.push(chunk);
    }
  }
  return { text: textParts.join(' '), params };
}

function createSimulatedPgRateLimitExecutor(mode: '0002' | '0003' | 'outage'): {
  executor: PgExecutor;
  store: Map<string, { scope: string; attempts: number; windowResetAtMs: number; blockedUntilMs: number | null }>;
} {
  const store = new Map<
    string,
    { scope: string; attempts: number; windowResetAtMs: number; blockedUntilMs: number | null }
  >();

  const executor = {
    async execute(query: unknown) {
      if (mode === 'outage') {
        const err = new Error('connection terminated unexpectedly') as Error & { code?: string };
        err.code = '08006';
        throw err;
      }

      const { text, params } = extractSqlParams(query);
      const allowedScopes = mode === '0002' ? MIGRATION_0002_SCOPES : MIGRATION_0003_SCOPES;
      const nowMs = Date.now();

      if (text.includes('SELECT') && text.includes('MAX(blocked_until)')) {
        let maxBlocked: Date | null = null;
        for (const p of params) {
          if (typeof p === 'string') {
            const entry = store.get(p);
            if (entry?.blockedUntilMs && entry.blockedUntilMs > nowMs) {
              if (!maxBlocked || entry.blockedUntilMs > maxBlocked.getTime()) {
                maxBlocked = new Date(entry.blockedUntilMs);
              }
            }
          }
        }
        return {
          rows: [{ max_blocked_until: maxBlocked, server_now_ms: nowMs }],
        };
      }

      if (text.includes('DELETE FROM auth_rate_limits') && !text.includes('INSERT INTO auth_rate_limits')) {
        for (const p of params) {
          if (typeof p === 'string') {
            store.delete(p);
          }
        }
        return { rows: [] };
      }

      if (text.includes('INSERT INTO auth_rate_limits')) {
        // Locate rate_key and scope in bound params
        const rateKey = params.find(
          (p): p is string => typeof p === 'string' && /^[a-z_]+:[0-9a-f]{64}$/.test(p)
        );
        const scope = params.find(
          (p): p is string => typeof p === 'string' && MIGRATION_0003_SCOPES.has(p)
        );

        if (!rateKey || !scope) {
          throw new Error('Unexpected SQL parameters in simulated executor');
        }

        if (!allowedScopes.has(scope)) {
          const pgErr = new Error(
            `new row for relation "auth_rate_limits" violates check constraint "chk_auth_rate_limits_scope"`
          ) as Error & { code?: string; constraint?: string };
          pgErr.code = '23514';
          pgErr.constraint = 'chk_auth_rate_limits_scope';
          throw pgErr;
        }

        const isFixedWindow = text.includes('AS allowed');
        if (isFixedWindow) {
          const numericParams = params.filter((p): p is number => typeof p === 'number');
          const maxRequests = numericParams[numericParams.length - 1] ?? 30;
          const windowMs = 15 * 60 * 1000;
          const existing = store.get(rateKey);
          const nextAttempts =
            !existing || existing.windowResetAtMs <= nowMs ? 1 : Math.min(existing.attempts + 1, maxRequests + 1);
          const nextResetMs =
            !existing || existing.windowResetAtMs <= nowMs ? nowMs + windowMs : existing.windowResetAtMs;
          store.set(rateKey, {
            scope,
            attempts: nextAttempts,
            windowResetAtMs: nextResetMs,
            blockedUntilMs: null,
          });
          return {
            rows: [
              {
                allowed: nextAttempts <= maxRequests,
                attempts: nextAttempts,
                window_reset_at: new Date(nextResetMs),
                server_now_ms: nowMs,
              },
            ],
          };
        }

        // Failed login lockout path
        const existing = store.get(rateKey);
        const nextAttempts = !existing || existing.windowResetAtMs <= nowMs ? 1 : existing.attempts + 1;
        const blockedUntilMs = nextAttempts >= 5 ? nowMs + 15 * 60 * 1000 : null;
        store.set(rateKey, {
          scope,
          attempts: nextAttempts,
          windowResetAtMs: nowMs + 15 * 60 * 1000,
          blockedUntilMs,
        });
        return {
          rows: [
            {
              attempts: nextAttempts,
              blocked_until: blockedUntilMs ? new Date(blockedUntilMs) : null,
              server_now_ms: nowMs,
            },
          ],
        };
      }

      return { rows: [] };
    },
  } as unknown as PgExecutor;

  return { executor, store };
}

describe('Final Authentication Repair & Verification Suite (Isolated)', () => {
  test('A & B: Authentication, Session Persistence, Logout, Public Registration & Admin Invitation-Only', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();

    const repos = createJsonRepositoryBundle();
    const superAdminPass = 'SuperAdmin#2026!';
    const adminPass = 'AdminSecure#2026!';
    const studentPass = 'StudentLegacy#2026!';

    // Seed SUPER_ADMIN, ADMIN, legacy unverified STUDENT, and INACTIVE user in isolated temp DB
    const existingSuperAdmin = fixture.db.findUserByEmail('admin@codepath.id');
    if (existingSuperAdmin) {
      fixture.db.updateUserProfileCredentials(existingSuperAdmin.id, {
        passwordHash: await bcrypt.hash(superAdminPass, 10),
      });
    } else {
      await repos.users.create({
        name: 'Super Admin CodePath',
        email: 'admin@codepath.id',
        passwordHash: await bcrypt.hash(superAdminPass, 10),
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      });
    }

    await repos.users.create({
      name: 'CMS Admin',
      email: 'cms-admin@codepath.id',
      passwordHash: await bcrypt.hash(adminPass, 10),
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerified: true,
    });

    await repos.users.create({
      name: 'Legacy Student',
      email: 'legacy-student@codepath.id',
      passwordHash: await bcrypt.hash(studentPass, 10),
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerified: false,
    });

    await repos.users.create({
      name: 'Suspended Member',
      email: 'inactive@codepath.id',
      passwordHash: await bcrypt.hash(studentPass, 10),
      role: 'STUDENT',
      status: 'INACTIVE',
      emailVerified: true,
    });

    const srv = await startAuthTestServer(() => repos);

    try {
      // 1. Login SUPER_ADMIN -> 200, HttpOnly cookie, role SUPER_ADMIN, no passwordHash
      const saLogin = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@codepath.id', password: superAdminPass }),
      });
      assert.equal(saLogin.status, 200);
      const saCookieHeader = extractSetCookieHeader(saLogin);
      assert.match(saCookieHeader, /codepath_session=/);
      assert.match(saCookieHeader, /HttpOnly/i);
      assert.match(saCookieHeader, /SameSite=Lax/i);
      const saCookie = extractSessionCookiePair(saLogin);
      const saBody = (await saLogin.json()) as any;
      assert.equal(saBody.success, true);
      assert.equal(saBody.user.role, 'SUPER_ADMIN');
      assert.equal('passwordHash' in saBody.user, false);

      // 2. Session persistence via GET /api/v1/auth/me
      const saMe = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: saCookie },
      });
      assert.equal(saMe.status, 200);
      const saMeBody = (await saMe.json()) as any;
      assert.equal(saMeBody.user.email, 'admin@codepath.id');
      assert.equal(saMeBody.user.role, 'SUPER_ADMIN');

      // 3. Login ADMIN -> 200 + RBAC check (allowed on /admin/analytics, forbidden on /admin/user-activities)
      const adminLogin = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'cms-admin@codepath.id', password: adminPass }),
      });
      assert.equal(adminLogin.status, 200);
      const adminCookie = extractSessionCookiePair(adminLogin);
      const adminBody = (await adminLogin.json()) as any;
      assert.equal(adminBody.user.role, 'ADMIN');

      const adminAnalytics = await fetch(`${srv.baseUrl}/api/v1/admin/analytics`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(adminAnalytics.status, 200);

      const adminActivitiesForbidden = await fetch(`${srv.baseUrl}/api/v1/admin/user-activities`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(adminActivitiesForbidden.status, 403);

      const saActivitiesOk = await fetch(`${srv.baseUrl}/api/v1/admin/user-activities`, {
        headers: { Cookie: saCookie },
      });
      assert.equal(saActivitiesOk.status, 200);

      // 4. Login legacy STUDENT (emailVerified=false) -> 200 & blocked on /admin/analytics (403)
      const studentLogin = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'legacy-student@codepath.id', password: studentPass }),
      });
      assert.equal(studentLogin.status, 200);
      const studentCookie = extractSessionCookiePair(studentLogin);
      const studentBody = (await studentLogin.json()) as any;
      assert.equal(studentBody.user.role, 'STUDENT');

      const studentAdminDenied = await fetch(`${srv.baseUrl}/api/v1/admin/analytics`, {
        headers: { Cookie: studentCookie },
      });
      assert.equal(studentAdminDenied.status, 403);

      // 5. Wrong password -> 401 and NO Set-Cookie
      const wrongPass = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'legacy-student@codepath.id', password: 'WrongPassword#999!' }),
      });
      assert.equal(wrongPass.status, 401);
      assert.equal(extractSetCookieHeader(wrongPass), '');

      // 6. Inactive account -> 403 and NO Set-Cookie
      const inactiveLogin = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'inactive@codepath.id', password: studentPass }),
      });
      assert.equal(inactiveLogin.status, 403);
      assert.equal(extractSetCookieHeader(inactiveLogin), '');

      // 7. Logout deletes session & invalidates /auth/me (and ignores non-Bearer Authorization)
      const logoutRes = await fetch(`${srv.baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: studentCookie,
          Authorization: 'Basic dXNlcjpwYXNz',
        },
      });
      assert.equal(logoutRes.status, 200);
      const afterLogoutMe = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: studentCookie },
      });
      assert.equal(afterLogoutMe.status, 200);
      assert.equal(((await afterLogoutMe.json()) as any).user, null);

      // 8. Public Registration -> STUDENT only (even when attacker sends role='SUPER_ADMIN')
      const pubReg = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Member Baru',
          email: 'member-baru@codepath.id',
          password: 'MemberPass#2026!',
          confirmPassword: 'MemberPass#2026!',
          role: 'SUPER_ADMIN',
        }),
      });
      assert.equal(pubReg.status, 201);
      const pubRegBody = (await pubReg.json()) as any;
      assert.equal(pubRegBody.user.role, 'STUDENT');
      assert.equal(pubRegBody.user.status, 'ACTIVE');
      assert.equal(pubRegBody.requiresEmailVerification, false);
      const regCookie = extractSessionCookiePair(pubReg);
      assert.ok(regCookie.startsWith('codepath_session='));

      // Stored password is a bcrypt hash (never plaintext)
      const savedMember = await repos.users.findByEmail('member-baru@codepath.id');
      assert.ok(savedMember);
      assert.ok(savedMember!.passwordHash.startsWith('$2'));
      assert.notEqual(savedMember!.passwordHash, 'MemberPass#2026!');

      // 9. Duplicate email rejected (409) & invalid inputs rejected (400), no cookie issued
      const dupReg = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Member Duplikat',
          email: 'MEMBER-BARU@codepath.id',
          password: 'MemberPass#2026!',
          confirmPassword: 'MemberPass#2026!',
        }),
      });
      assert.equal(dupReg.status, 409);
      assert.equal(extractSetCookieHeader(dupReg), '');

      const invalidReg = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'A',
          email: 'not-an-email',
          password: '123',
        }),
      });
      assert.equal(invalidReg.status, 400);
      assert.equal(extractSetCookieHeader(invalidReg), '');

      // 10. Invitation-only Admin creation: SUPER_ADMIN invites, invitee activates -> ADMIN
      const invRes = await fetch(`${srv.baseUrl}/api/v1/admin/invitations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: saCookie,
        },
        body: JSON.stringify({
          name: 'Invited Admin',
          email: 'invited-admin@codepath.id',
          role: 'ADMIN',
        }),
      });
      assert.equal(invRes.status, 201);
      const invBody = (await invRes.json()) as any;
      assert.ok(typeof invBody.token === 'string' && invBody.token.length >= 32);

      // Invalid token rejected
      const badAccept = await fetch(`${srv.baseUrl}/api/v1/auth/accept-invitation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: crypto.randomBytes(24).toString('hex'),
          name: 'Fake Admin',
          password: 'AdminPass#2026!',
          confirmPassword: 'AdminPass#2026!',
        }),
      });
      assert.equal(badAccept.status, 404);

      // Valid token accepted -> ADMIN
      const okAccept = await fetch(`${srv.baseUrl}/api/v1/auth/accept-invitation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: invBody.token,
          name: 'Invited Admin',
          password: 'AdminPass#2026!',
          confirmPassword: 'AdminPass#2026!',
        }),
      });
      assert.equal(okAccept.status, 201);
      const okAcceptBody = (await okAccept.json()) as any;
      assert.equal(okAcceptBody.user.role, 'ADMIN');

      // Audit logs captured REGISTER_SUCCESS, REGISTER_FAILED, LOGIN_SUCCESS, LOGIN_FAILED, LOGOUT
      const logs = await repos.audit.getAuditLogs(100);
      const actions = new Set(logs.map((l) => l.action));
      assert.ok(actions.has('LOGIN_SUCCESS'));
      assert.ok(actions.has('LOGIN_FAILED'));
      assert.ok(actions.has('REGISTER_SUCCESS'));
      assert.ok(actions.has('REGISTER_FAILED'));
      assert.ok(actions.has('LOGOUT'));
    } finally {
      await srv.close();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('C: Security — CSRF valid/invalid, login_ip/register_ip/reset_password_ip 429, Migration 0002 fail-closed 503 vs Migration 0003 pass', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();

    const prevPublicUrl = process.env.PUBLIC_APP_URL;
    process.env.PUBLIC_APP_URL = 'https://codepath.example.id';

    const baseRepos = createJsonRepositoryBundle();
    const pg0002 = createSimulatedPgRateLimitExecutor('0002');
    const pg0003 = createSimulatedPgRateLimitExecutor('0003');
    const pgOutage = createSimulatedPgRateLimitExecutor('outage');

    const srv0002 = await startAuthTestServer(() => ({
      ...baseRepos,
      rateLimits: new PostgresRateLimitRepository(pg0002.executor, {
        env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
      }),
    }));
    const srv0003 = await startAuthTestServer(() => ({
      ...baseRepos,
      rateLimits: new PostgresRateLimitRepository(pg0003.executor, {
        env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
      }),
    }));
    const srvOutage = await startAuthTestServer(() => ({
      ...baseRepos,
      rateLimits: new PostgresRateLimitRepository(pgOutage.executor, {
        env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
      }),
    }));

    try {
      // 1. CSRF invalid Origin -> 403 CSRF_ORIGIN_REJECTED
      const csrfBad = await fetch(`${srv0003.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil-attacker.example.com',
        },
        body: JSON.stringify({ email: 'admin@codepath.id', password: 'Password123!' }),
      });
      assert.equal(csrfBad.status, 403);
      assert.equal(((await csrfBad.json()) as any).code, 'CSRF_ORIGIN_REJECTED');

      // 2. CSRF valid Origin passes to rate limiter & auth handler
      const csrfGood = await fetch(`${srv0003.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://codepath.example.id',
        },
        body: JSON.stringify({
          name: 'Migration 0003 Student',
          email: 'mig3-student@codepath.id',
          password: 'Password#2026!',
          confirmPassword: 'Password#2026!',
        }),
      });
      assert.equal(csrfGood.status, 201);

      // 3. Migration 0002 fails closed with 503 RATE_LIMIT_UNAVAILABLE on login_ip, register_ip, reset_password_ip
      for (const path of ['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/reset-password']) {
        const res = await fetch(`${srv0002.baseUrl}${path}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://codepath.example.id',
          },
          body: JSON.stringify({ email: 'a@b.com', password: 'Password123!' }),
        });
        assert.equal(res.status, 503);
        assert.equal(((await res.json()) as any).code, 'RATE_LIMIT_UNAVAILABLE');
        assert.equal(extractSetCookieHeader(res), '');
      }

      // 4. Storage outage fails closed with 503 RATE_LIMIT_UNAVAILABLE
      const outageRes = await fetch(`${srvOutage.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'mig3-student@codepath.id', password: 'Password#2026!' }),
      });
      assert.equal(outageRes.status, 503);
      assert.equal(((await outageRes.json()) as any).code, 'RATE_LIMIT_UNAVAILABLE');

      // 5. Migration 0003 supports login_ip, register_ip, reset_password_ip & enforces 429 + Retry-After
      const okLogin = await fetch(`${srv0003.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://codepath.example.id',
        },
        body: JSON.stringify({ email: 'mig3-student@codepath.id', password: 'Password#2026!' }),
      });
      assert.equal(okLogin.status, 200);

      // Exhaust reset_password_ip (maxRequests: 10) -> 11th returns 429 with Retry-After
      let hit429Reset = false;
      for (let i = 0; i < 12; i++) {
        const res = await fetch(`${srv0003.baseUrl}/api/v1/auth/reset-password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://codepath.example.id',
          },
          body: JSON.stringify({
            token: 'invalid-token',
            password: 'Password#2026!',
            confirmPassword: 'Password#2026!',
          }),
        });
        if (res.status === 429) {
          hit429Reset = true;
          assert.ok(Number(res.headers.get('retry-after')) >= 1);
          assert.equal(((await res.json()) as any).code, 'RATE_LIMIT_EXCEEDED');
          break;
        }
      }
      assert.equal(hit429Reset, true);

      // Exhaust register_ip (maxRequests: 15) -> returns 429
      let hit429Register = false;
      for (let i = 0; i < 16; i++) {
        const res = await fetch(`${srv0003.baseUrl}/api/v1/auth/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://codepath.example.id',
          },
          body: JSON.stringify({ name: 'X', email: 'bad', password: '123' }),
        });
        if (res.status === 429) {
          hit429Register = true;
          break;
        }
      }
      assert.equal(hit429Register, true);

      // Exhaust login_ip (maxRequests: 30) -> returns 429
      let hit429Login = false;
      for (let i = 0; i < 32; i++) {
        const res = await fetch(`${srv0003.baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://codepath.example.id',
          },
          body: JSON.stringify({ email: 'mig3-student@codepath.id', password: 'Password#2026!' }),
        });
        if (res.status === 429) {
          hit429Login = true;
          break;
        }
      }
      assert.equal(hit429Login, true);

      // All persisted rate_keys match Migration 0003 CHECK format & zero PII
      assert.ok(pg0003.store.size >= 3);
      for (const key of pg0003.store.keys()) {
        assert.match(key, MIGRATION_0003_KEY_REGEX);
        assert.equal(key.includes('127.0.0.1'), false);
        assert.equal(key.includes('mig3-student@codepath.id'), false);
      }
    } finally {
      if (prevPublicUrl === undefined) {
        delete process.env.PUBLIC_APP_URL;
      } else {
        process.env.PUBLIC_APP_URL = prevPublicUrl;
      }
      await srv0002.close();
      await srv0003.close();
      await srvOutage.close();
      resetAuthRateLimiters();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('D: Frontend Auth Logic — Validation, Error Classification (401/403/429/503/HTML), ApiClient & Role Redirects', async () => {
    // 1. Form validation
    assert.equal(validateEmailFormat('admin@codepath.id'), true);
    assert.equal(validateEmailFormat('invalid-email'), false);
    assert.equal(
      validateRegisterInput({
        name: 'Budi Santoso',
        email: 'budi@codepath.id',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        agreeTerms: true,
      }),
      null
    );
    assert.ok(
      validateRegisterInput({
        name: 'B',
        email: 'budi@codepath.id',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        agreeTerms: true,
      })
    );
    assert.ok(
      validateRegisterInput({
        name: 'Budi Santoso',
        email: 'budi@codepath.id',
        password: 'Password123!',
        confirmPassword: 'Mismatch123!',
        agreeTerms: true,
      })
    );

    // 2. Role-based redirect & display labels & protected views
    assert.equal(getPostAuthRedirectView({ role: 'SUPER_ADMIN' }), 'admin');
    assert.equal(getPostAuthRedirectView({ role: 'ADMIN' }), 'admin');
    assert.equal(getPostAuthRedirectView({ role: 'STUDENT' }), 'dashboard');
    assert.equal(getPostAuthRedirectView(null), 'landing');
    assert.equal(getRoleDisplayLabel('SUPER_ADMIN'), 'Super Admin');
    assert.equal(getRoleDisplayLabel('ADMIN'), 'Admin');
    assert.equal(getRoleDisplayLabel('STUDENT'), 'Siswa');
    assert.equal(isProtectedView('admin'), true);
    assert.equal(isProtectedView('dashboard'), true);
    assert.equal(isProtectedView('landing'), false);

    // 3. Error classification cleanly distinguishes 401, 403, 429, 503, and HTML proxy responses
    const err401 = mapAuthErrorMessage(new ApiError('Email atau kata sandi tidak sesuai.', 401, 'UNAUTHORIZED'), 'login');
    assert.equal(err401.category, 'unauthorized');
    assert.equal(err401.isServiceUnavailable, false);

    const err403 = mapAuthErrorMessage(new ApiError('Akun Anda dinonaktifkan.', 403, 'FORBIDDEN'), 'login');
    assert.equal(err403.category, 'forbidden');

    const err429 = mapAuthErrorMessage(
      new ApiError('Terlalu banyak percobaan login.', 429, 'RATE_LIMIT_EXCEEDED', 90),
      'login'
    );
    assert.equal(err429.category, 'rate_limited');
    assert.equal(err429.isRateLimited, true);
    assert.equal(err429.retryAfterSeconds, 90);

    const err503 = mapAuthErrorMessage(
      new ApiError('Layanan keamanan autentikasi sementara tidak tersedia.', 503, 'RATE_LIMIT_UNAVAILABLE'),
      'login'
    );
    assert.equal(err503.category, 'service_unavailable');
    assert.equal(err503.isServiceUnavailable, true);
    assert.equal(err503.message.toLowerCase().includes('kata sandi'), false);

    // 4. ApiClient never treats proxy HTML warmup or SPA HTML as valid JSON success
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response('<html><head><title>Starting Server...</title></head><body>Warming up</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'Password123!'),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 503 &&
          err.code === 'PROXY_UPSTREAM_UNAVAILABLE' &&
          err.isHtmlResponse === true
      );

      globalThis.fetch = (async () =>
        new Response('<!doctype html><html><body>SPA index</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'Password123!'),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 502 &&
          err.code === 'PROXY_HTML_RESPONSE' &&
          err.isHtmlResponse === true
      );

      // Valid user extraction
      const validUser = extractValidAuthUser({
        success: true,
        user: { id: 'u1', name: 'Admin', email: 'admin@codepath.id', role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      assert.equal(validUser?.role, 'SUPER_ADMIN');
      assert.equal(extractValidAuthUser({ success: true }), null);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
