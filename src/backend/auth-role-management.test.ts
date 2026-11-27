import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, test } from 'node:test';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import { api, ApiError } from '../lib/api-client';
import { createApiRouter } from './api';
import { createTestDatabase, resetActiveDatabase, setActiveDatabase } from './db';
import { createHealthRouter } from './infrastructure/health-routes';
import { securityHeadersMiddleware } from './infrastructure/security-middleware';
import { JsonUserRepository } from './repositories/json/user.repository';
import { mapUserRow } from './repositories/postgres/mappers';
import { sanitizeUser } from './repositories/types';
import { resetAuthRateLimiters } from './services/auth.service';

async function startTestServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api/v1', createApiRouter());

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

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/codepath_session=([^;]+)/);
  assert.ok(match && match[1], 'Response must issue codepath_session HttpOnly cookie');
  assert.match(setCookie, /HttpOnly/i, 'Session cookie must be HttpOnly');
  return `codepath_session=${match[1]}`;
}

describe('Comprehensive Authentication, Session & RBAC Suite (18 Scenarios)', () => {
  test('Scenarios 1–16: End-to-end Register, Login, Session, Logout, Legacy Account, and Strict RBAC', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();

    // Known test credentials in isolated in-memory test DB only (never touches production DB)
    const superAdminPass = 'SuperAdminTest#2026!';
    const superAdmin = fixture.db.findUserByEmail('admin@codepath.id');
    assert.ok(superAdmin, 'Bootstrap Super Admin admin@codepath.id must exist');
    assert.equal(superAdmin.role, 'SUPER_ADMIN');
    assert.equal(superAdmin.status, 'ACTIVE');
    fixture.db.updateUserProfileCredentials(superAdmin.id, {
      passwordHash: bcrypt.hashSync(superAdminPass, 10),
    });

    // Create a Regular ADMIN via DB fixture (equivalent to invitation acceptance)
    const adminPass = 'RegularAdmin#2026!';
    const regularAdmin = fixture.db.createUser({
      name: 'Admin Konten Uji',
      email: 'editor.uji@codepath.id',
      passwordHash: bcrypt.hashSync(adminPass, 10),
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerified: true,
    });

    // Create an INACTIVE account
    const inactivePass = 'InactiveUser#2026!';
    fixture.db.createUser({
      name: 'Akun Nonaktif',
      email: 'nonaktif@codepath.id',
      passwordHash: bcrypt.hashSync(inactivePass, 10),
      role: 'STUDENT',
      status: 'INACTIVE',
      emailVerified: true,
    });

    // Create a legacy account with emailVerified = false
    const legacyPass = 'LegacyPass#2026!';
    fixture.db.createUser({
      name: 'Siswa Legacy',
      email: 'legacy.unverified@codepath.id',
      passwordHash: bcrypt.hashSync(legacyPass, 10),
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerified: false,
    });

    const srv = await startTestServer();
    try {
      const headersJson = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CodePath-SPA',
      };

      // 1. Register Student berhasil
      const regRes = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          name: 'Siti Siswa',
          email: 'siti.siswa@example.com',
          password: 'StudentPass#2026',
          confirmPassword: 'StudentPass#2026',
        }),
      });
      assert.equal(regRes.status, 201);
      const regCookie = extractSessionCookie(regRes);
      const regBody = (await regRes.json()) as any;
      assert.equal(regBody.success, true);
      assert.equal(regBody.requiresEmailVerification, false);
      assert.ok(regBody.user);
      assert.equal(regBody.user.role, 'STUDENT');
      assert.equal(regBody.user.status, 'ACTIVE');
      assert.equal(regBody.user.emailVerified, true);
      assert.equal('passwordHash' in regBody.user, false);

      // 2. Register dengan email duplikat ditolak (case-insensitive)
      const dupRes = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          name: 'Siti Duplikat',
          email: 'SITI.SISWA@EXAMPLE.COM',
          password: 'StudentPass#2026',
          confirmPassword: 'StudentPass#2026',
        }),
      });
      assert.equal(dupRes.status, 409);

      // 3. Register tidak bisa memilih role ADMIN via manipulasi body
      const escAdminRes = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          name: 'Mencoba Admin',
          email: 'try.admin@example.com',
          password: 'StudentPass#2026',
          confirmPassword: 'StudentPass#2026',
          role: 'ADMIN',
        }),
      });
      assert.equal(escAdminRes.status, 201);
      const escAdminBody = (await escAdminRes.json()) as any;
      assert.equal(escAdminBody.user.role, 'STUDENT');

      // 4. Register tidak bisa memilih role SUPER_ADMIN via manipulasi body
      const escSuperRes = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          name: 'Mencoba Super Admin',
          email: 'try.super@example.com',
          password: 'StudentPass#2026',
          confirmPassword: 'StudentPass#2026',
          role: 'SUPER_ADMIN',
        }),
      });
      assert.equal(escSuperRes.status, 201);
      const escSuperBody = (await escSuperRes.json()) as any;
      assert.equal(escSuperBody.user.role, 'STUDENT');

      // 5. Login Student berhasil
      const studentLoginRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          email: 'siti.siswa@example.com',
          password: 'StudentPass#2026',
        }),
      });
      assert.equal(studentLoginRes.status, 200);
      const studentCookie = extractSessionCookie(studentLoginRes);
      const studentLoginBody = (await studentLoginRes.json()) as any;
      assert.equal(studentLoginBody.success, true);
      assert.equal(studentLoginBody.user.role, 'STUDENT');
      assert.equal(studentLoginBody.user.status, 'ACTIVE');
      assert.equal('passwordHash' in studentLoginBody.user, false);

      // 6. Login Admin berhasil
      const adminLoginRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          email: regularAdmin.email,
          password: adminPass,
        }),
      });
      assert.equal(adminLoginRes.status, 200);
      const adminCookie = extractSessionCookie(adminLoginRes);
      const adminLoginBody = (await adminLoginRes.json()) as any;
      assert.equal(adminLoginBody.success, true);
      assert.equal(adminLoginBody.user.role, 'ADMIN');
      assert.equal(adminLoginBody.user.status, 'ACTIVE');

      // 7. Login Super Admin (admin@codepath.id) berhasil
      const superLoginRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          email: 'admin@codepath.id',
          password: superAdminPass,
        }),
      });
      assert.equal(superLoginRes.status, 200);
      const superCookie = extractSessionCookie(superLoginRes);
      const superLoginBody = (await superLoginRes.json()) as any;
      assert.equal(superLoginBody.success, true);
      assert.equal(superLoginBody.user.email, 'admin@codepath.id');
      assert.equal(superLoginBody.user.role, 'SUPER_ADMIN');
      assert.equal(superLoginBody.user.status, 'ACTIVE');
      assert.equal('passwordHash' in superLoginBody.user, false);

      // 8. Login dengan password salah ditolak (401)
      const wrongPassRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          email: 'admin@codepath.id',
          password: 'WrongPassword#999',
        }),
      });
      assert.equal(wrongPassRes.status, 401);

      // 9. Login dengan akun INACTIVE ditolak (403)
      const inactiveRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          email: 'nonaktif@codepath.id',
          password: inactivePass,
        }),
      });
      assert.equal(inactiveRes.status, 403);

      // 10 & 15. Session tetap aktif setelah refresh & /auth/me mengembalikan role yang tepat
      const studentMeRes = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: studentCookie },
      });
      assert.equal(studentMeRes.status, 200);
      const studentMeBody = (await studentMeRes.json()) as any;
      assert.equal(studentMeBody.success, true);
      assert.equal(studentMeBody.user.role, 'STUDENT');
      assert.equal(studentMeBody.user.status, 'ACTIVE');

      const adminMeRes = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: adminCookie },
      });
      const adminMeBody = (await adminMeRes.json()) as any;
      assert.equal(adminMeBody.success, true);
      assert.equal(adminMeBody.user.role, 'ADMIN');

      const superMeRes = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: superCookie },
      });
      const superMeBody = (await superMeRes.json()) as any;
      assert.equal(superMeBody.success, true);
      assert.equal(superMeBody.user.email, 'admin@codepath.id');
      assert.equal(superMeBody.user.role, 'SUPER_ADMIN');
      assert.equal('passwordHash' in superMeBody.user, false);

      // 11. Logout menghapus session
      const logoutRes = await fetch(`${srv.baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          ...headersJson,
          Cookie: regCookie,
        },
      });
      assert.equal(logoutRes.status, 200);
      const logoutBody = (await logoutRes.json()) as any;
      assert.equal(logoutBody.success, true);

      const postLogoutMeRes = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: regCookie },
      });
      const postLogoutMeBody = (await postLogoutMeRes.json()) as any;
      assert.equal(postLogoutMeBody.success, true);
      assert.equal(postLogoutMeBody.user, null);

      // 12. Student tidak bisa mengakses endpoint Admin
      const studentAdminRes = await fetch(`${srv.baseUrl}/api/v1/admin/analytics`, {
        headers: { Cookie: studentCookie },
      });
      assert.equal(studentAdminRes.status, 403);

      const studentUsersRes = await fetch(`${srv.baseUrl}/api/v1/admin/users`, {
        headers: { Cookie: studentCookie },
      });
      assert.equal(studentUsersRes.status, 403);

      // 13. Admin tidak bisa mengakses endpoint Super Admin (User Activity & Admin Management)
      const adminActivityRes = await fetch(`${srv.baseUrl}/api/v1/admin/user-activities`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(adminActivityRes.status, 403);

      const adminInvitesRes = await fetch(`${srv.baseUrl}/api/v1/admin/invitations`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(adminInvitesRes.status, 403);

      // 14. Super Admin bisa mengakses User Activity
      const superActivityRes = await fetch(`${srv.baseUrl}/api/v1/admin/user-activities`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(superActivityRes.status, 200);
      const superActivityBody = (await superActivityRes.json()) as any;
      assert.ok(Array.isArray(superActivityBody.activities));
      assert.ok(superActivityBody.summary);

      // 16. Akun lama email_verified = false tetap bisa login tanpa hambatan
      const legacyLoginRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: headersJson,
        body: JSON.stringify({
          email: 'legacy.unverified@codepath.id',
          password: legacyPass,
        }),
      });
      assert.equal(legacyLoginRes.status, 200);
      const legacyLoginBody = (await legacyLoginRes.json()) as any;
      assert.equal(legacyLoginBody.success, true);
      assert.equal(legacyLoginBody.user.role, 'STUDENT');
      assert.equal(legacyLoginBody.user.status, 'ACTIVE');
      assert.equal(legacyLoginBody.user.emailVerified, false);
    } finally {
      await srv.close();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('Scenario 17: Frontend ApiClient distinguishes HTML proxy, malformed JSON, 503 RATE_LIMIT_UNAVAILABLE, 429, 502, and network errors', async () => {
    const originalFetch = globalThis.fetch;
    try {
      // Case A: 200 OK HTML SPA fallback from proxy instead of JSON
      globalThis.fetch = (async () =>
        new Response('<!doctype html><html><head><title>CodePath</title></head><body><div id="root"></div></body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 502);
          assert.equal(err.code, 'PROXY_HTML_RESPONSE');
          assert.equal(err.isHtmlResponse, true);
          assert.equal(err.message.includes("reading 'role'"), false);
          return true;
        }
      );

      // Case A2: 200 OK nginx warmup HTML intercepting upstream 503 (<title>Starting Server...</title>)
      globalThis.fetch = (async () =>
        new Response('<!doctype html><html lang="en"><head><title>Starting Server...</title></head><body></body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 503);
          assert.equal(err.code, 'PROXY_UPSTREAM_UNAVAILABLE');
          assert.equal(err.isHtmlResponse, true);
          return true;
        }
      );

      // Case B: 200 OK malformed/corrupted JSON
      globalThis.fetch = (async () =>
        new Response('{"success":true,"user":', {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 502);
          assert.equal(err.code, 'INVALID_SERVER_RESPONSE');
          assert.equal(err.isHtmlResponse, false);
          return true;
        }
      );

      // Case C: 200 OK JSON missing `user`
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ success: true, token: 'tok-without-user' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 502);
          assert.equal(err.code, 'INVALID_SERVER_RESPONSE');
          assert.equal(api.getToken(), null, 'Token must be cleared if user payload is missing');
          return true;
        }
      );

      // Case D: 503 RATE_LIMIT_UNAVAILABLE JSON must stay status 503 and code RATE_LIMIT_UNAVAILABLE (NEVER INVALID_SERVER_RESPONSE)
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            error: 'Layanan keamanan autentikasi sementara tidak tersedia. Silakan coba beberapa saat lagi.',
            code: 'RATE_LIMIT_UNAVAILABLE',
          }),
          {
            status: 503,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          }
        )) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 503);
          assert.equal(err.code, 'RATE_LIMIT_UNAVAILABLE');
          assert.notEqual(err.code, 'INVALID_SERVER_RESPONSE');
          assert.match(err.message, /sementara tidak tersedia/i);
          return true;
        }
      );

      // Case E: 503 HTML page from reverse proxy stays status 503 SERVICE_UNAVAILABLE (never dumps raw HTML)
      globalThis.fetch = (async () =>
        new Response('<html><body><h1>503 Service Unavailable</h1></body></html>', {
          status: 503,
          headers: { 'Content-Type': 'text/html' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 503);
          assert.equal(err.code, 'SERVICE_UNAVAILABLE');
          assert.equal(err.isHtmlResponse, true);
          assert.equal(err.message.includes('<html>'), false);
          return true;
        }
      );

      // Case F: 502 HTML page from reverse proxy maps to 502 BAD_GATEWAY
      globalThis.fetch = (async () =>
        new Response('<html><body>502 Bad Gateway</body></html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        })) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 502);
          assert.equal(err.code, 'BAD_GATEWAY');
          assert.equal(err.isHtmlResponse, true);
          return true;
        }
      );

      // Case G: 429 Rate Limit preserves retryAfterSeconds from JSON body even when proxy strips Retry-After header
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            error: 'Terlalu banyak percobaan login dari alamat IP ini.',
            code: 'RATE_LIMIT_EXCEEDED',
            retryAfterSeconds: 120,
          }),
          {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          }
        )) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 429);
          assert.equal(err.code, 'RATE_LIMIT_EXCEEDED');
          assert.equal(err.retryAfterSeconds, 120);
          return true;
        }
      );

      // Case H: Network failure wraps raw TypeError cleanly into ApiError(0, NETWORK_ERROR)
      globalThis.fetch = (async () => {
        throw new TypeError('Failed to fetch');
      }) as typeof fetch;

      await assert.rejects(
        () => api.login('admin@codepath.id', 'anything'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 0);
          assert.equal(err.code, 'NETWORK_ERROR');
          assert.match(err.message, /tidak dapat dijangkau/i);
          return true;
        }
      );

      // Case I: /auth/me returns { user: null } -> strictly returns null, never undefined
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ success: true, user: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;

      const meResult = await api.getMe();
      assert.equal(meResult, null);
    } finally {
      globalThis.fetch = originalFetch;
      api.setToken(null);
    }
  });

  test('Scenario 19: Backend fail-closed 503 RATE_LIMIT_UNAVAILABLE returns JSON 503 and never issues session cookie', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();

    const app = express();
    app.set('trust proxy', 1);
    app.use(securityHeadersMiddleware);
    app.use(express.json({ limit: '1mb' }));
    app.use(cookieParser());
    app.use(
      '/api/v1',
      createApiRouter({
        getRepositories: () => {
          const base = {
            driver: 'json' as const,
            users: new JsonUserRepository(() => fixture.db),
            rateLimits: {
              async checkLoginLockout() {
                throw new Error('simulated check constraint violation on login_ip');
              },
              async recordFailedLogin() {
                throw new Error('simulated check constraint violation');
              },
              async resetFailedLogin() {},
              async consumeFixedWindow() {
                throw new Error('simulated check constraint violation on login_ip');
              },
              async consumeForgotPasswordAttempt() {
                throw new Error('simulated check constraint violation');
              },
              async consumeResendVerificationCooldown() {
                throw new Error('simulated check constraint violation');
              },
              async cleanupExpired() {
                return { deletedCount: 0, batchesExecuted: 0 };
              },
              async countEntries() {
                return 0;
              },
            },
          };
          return base as any;
        },
      })
    );

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'CodePath-SPA',
        },
        body: JSON.stringify({
          email: 'admin@codepath.id',
          password: 'AnyPassword123!',
        }),
      });
      assert.equal(res.status, 503);
      assert.match(res.headers.get('content-type') || '', /application\/json/i);
      assert.equal(res.headers.get('set-cookie'), null, '503 fail-closed must never issue a session cookie');
      const body = (await res.json()) as any;
      assert.equal(body.code, 'RATE_LIMIT_UNAVAILABLE');
      assert.equal(typeof body.error, 'string');
      assert.equal(body.error.includes('constraint'), false, 'Internal SQL/constraint error must never leak');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('Scenario 20: GET /api/health and /api/v1/health return zero-disclosure Express JSON before SPA fallback', async () => {
    const app = express();
    app.use(
      createHealthRouter({
        getDriver: () => 'json',
        checkPostgresReady: async () => true,
      })
    );
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Endpoint API tidak ditemukan.', code: 'API_NOT_FOUND' });
    });
    app.get('*', (_req, res) => {
      res.status(200).type('html').send('<!doctype html><html><body>SPA</body></html>');
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      for (const path of ['/api/health', '/api/v1/health']) {
        const res = await fetch(`${baseUrl}${path}`);
        assert.equal(res.status, 200);
        assert.match(res.headers.get('content-type') || '', /application\/json/i);
        assert.equal(res.headers.get('cache-control'), 'no-store');
        const body = (await res.json()) as Record<string, unknown>;
        assert.equal(body.status, 'ok');
        assert.equal(body.service, 'codepath-api');
        assert.equal(body.backend, 'express');
        assert.equal(typeof body.timestamp, 'string');
        const serialized = JSON.stringify(body).toLowerCase();
        assert.equal(serialized.includes('password'), false);
        assert.equal(serialized.includes('postgres://'), false);
        assert.equal(serialized.includes('token'), false);
      }

      const unknownApi = await fetch(`${baseUrl}/api/v1/non-existent`);
      assert.equal(unknownApi.status, 404);
      assert.match(unknownApi.headers.get('content-type') || '', /application\/json/i);
      const unknownBody = (await unknownApi.json()) as Record<string, unknown>;
      assert.equal(unknownBody.code, 'API_NOT_FOUND');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  test('Scenario 18: JSON and PostgreSQL user mappers produce identical normalized PublicUser contract', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    try {
      const jsonRepo = new JsonUserRepository(() => fixture.db);
      const createdJsonUser = await jsonRepo.create({
        name: 'Konsistensi Uji',
        email: 'konsistensi@codepath.id',
        passwordHash: bcrypt.hashSync('Password123!', 10),
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      });

      const pgMappedUser = mapUserRow({
        id: createdJsonUser.id,
        name: createdJsonUser.name,
        email: createdJsonUser.email,
        passwordHash: createdJsonUser.passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
        avatarUrl: null,
        lastLoginAt: null,
        createdAt: new Date(createdJsonUser.createdAt),
        updatedAt: new Date(createdJsonUser.updatedAt),
      });

      const jsonPublic = sanitizeUser(createdJsonUser);
      const pgPublic = sanitizeUser(pgMappedUser);

      assert.deepEqual(jsonPublic, pgPublic);
      assert.deepEqual(Object.keys(jsonPublic).sort(), [
        'createdAt',
        'email',
        'emailVerified',
        'id',
        'name',
        'role',
        'status',
        'updatedAt',
      ]);
      assert.equal('passwordHash' in jsonPublic, false);
    } finally {
      resetActiveDatabase();
      fixture.cleanup();
    }
  });
});
