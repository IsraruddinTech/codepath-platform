import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, test } from 'node:test';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createApiRouter } from './api';
import { createTestDatabase, resetActiveDatabase, setActiveDatabase } from './db';
import { clearLastSentEmail, getLastSentEmail } from './email-service';
import {
  buildUserActivityAuditEntry,
  getDateRangeBoundsUtc,
  parseDeviceSummary,
  parseIsoDateString,
  sanitizeActivityEmail,
  sanitizeActivityIp,
  sanitizeActivityText,
} from './infrastructure/activity-logger';
import { securityHeadersMiddleware } from './infrastructure/security-middleware';
import type { PgExecutor } from './repositories/postgres/mappers';
import { PostgresAuditRepository } from './repositories/postgres/audit.repository';
import { resetAuthRateLimiters } from './services/auth.service';

async function startTestServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', createApiRouter());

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

describe('Pure Unit Tests — Activity Logger & Sanitizers', () => {
  test('parseDeviceSummary extracts clean browser and OS labels safely', () => {
    assert.equal(
      parseDeviceSummary(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      ),
      'Chrome · Windows'
    );
    assert.equal(
      parseDeviceSummary(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
      ),
      'Safari · iPhone'
    );
    assert.equal(
      parseDeviceSummary(
        'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0'
      ),
      'Firefox · Linux'
    );
    assert.equal(
      parseDeviceSummary(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0'
      ),
      'Edge · macOS'
    );
    assert.equal(parseDeviceSummary('curl/8.5.0'), 'cURL');
    assert.equal(parseDeviceSummary(undefined), 'Unknown Device');
    assert.equal(parseDeviceSummary(''), 'Unknown Device');
  });

  test('sanitizers strip control characters, normalize IPv4-mapped IPv6, and enforce strict allowlist', () => {
    assert.equal(sanitizeActivityText('  Budi\r\nInjected\tUser\u0000  ', 120), 'Budi Injected User');
    assert.equal(sanitizeActivityEmail('  USER@Example.COM\r\n'), 'user@example.com');
    assert.equal(sanitizeActivityIp('::ffff:203.0.113.42'), '203.0.113.42');
    assert.equal(sanitizeActivityIp('unknown'), null);

    const entry = buildUserActivityAuditEntry({
      activity: 'LOGIN_FAILED',
      userName: 'Alice\nBob',
      email: 'ALICE@example.com',
      ip: '::ffff:198.51.100.7',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/124.0',
      reason: 'INVALID_CREDENTIALS',
    });

    assert.equal(entry.action, 'LOGIN_FAILED');
    assert.equal(entry.userEmail, 'alice@example.com');
    assert.equal(entry.ip, '198.51.100.7');
    assert.deepEqual(entry.details, {
      category: 'AUTH_ACTIVITY',
      status: 'FAILED',
      userName: 'Alice Bob',
      device: 'Chrome · Windows',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/124.0',
      reason: 'INVALID_CREDENTIALS',
    });
  });

  test('ISO date parser validates calendar dates strictly and computes UTC day bounds', () => {
    assert.ok(parseIsoDateString('2026-11-25'));
    assert.equal(parseIsoDateString('2026-02-30'), null);
    assert.equal(parseIsoDateString('25-11-2026'), null);
    assert.equal(parseIsoDateString('not-a-date'), null);

    const bounds = getDateRangeBoundsUtc('2026-11-25', '2026-11-25');
    assert.equal(bounds.start?.toISOString(), '2026-11-25T00:00:00.000Z');
    assert.equal(bounds.endExclusive?.toISOString(), '2026-11-26T00:00:00.000Z');
  });
});

describe('Email Verification Removal & User Activity Monitoring E2E Suite', () => {
  test('Covers all 11 auth, legacy-login, activity logging, RBAC, filtering, secret-hygiene & forgot-password requirements', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    clearLastSentEmail();

    const srv = await startTestServer();
    try {
      const superAdminBefore = fixture.db.findUserByEmail('admin@codepath.id');
      assert.ok(superAdminBefore, 'Existing SUPER_ADMIN account must exist');
      assert.equal(superAdminBefore.role, 'SUPER_ADMIN');

      // Seed a regular ADMIN account & a legacy unverified STUDENT (emailVerified: false)
      const adminPassword = 'RegularAdminPass#2026';
      const regularAdmin = fixture.db.createUser({
        name: 'Regular Admin',
        email: 'regular.admin@codepath.id',
        passwordHash: await bcrypt.hash(adminPassword, 10),
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      });

      const legacyPassword = 'LegacyStudentPass#2026';
      const legacyUser = fixture.db.createUser({
        name: 'Legacy Unverified Siswa',
        email: 'legacy.unverified@example.com',
        passwordHash: await bcrypt.hash(legacyPassword, 10),
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: false,
      });

      const inactivePassword = 'InactiveUserPass#2026';
      fixture.db.createUser({
        name: 'Inactive Siswa',
        email: 'inactive.siswa@example.com',
        passwordHash: await bcrypt.hash(inactivePassword, 10),
        role: 'STUDENT',
        status: 'INACTIVE',
        emailVerified: true,
      });

      // ------------------------------------------------------------------
      // 1. Invalid registration -> 400 & records REGISTER_FAILED
      // ------------------------------------------------------------------
      const badRegRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Firefox/125.0',
          'X-Forwarded-For': '203.0.113.10',
        },
        body: JSON.stringify({
          name: 'Valid Name',
          email: 'invalid-email-format',
          password: 'WeakPassword#2026',
          confirmPassword: 'WeakPassword#2026',
        }),
      });
      assert.equal(badRegRes.status, 400);

      // ------------------------------------------------------------------
      // 2. Valid public registration -> immediately ACTIVE, emailVerified=true,
      //    no verification email sent, role locked to STUDENT, logs REGISTER_SUCCESS
      // ------------------------------------------------------------------
      const studentPassword = 'MySuperSecretPassword#991';
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
          'X-Forwarded-For': '203.0.113.11',
        },
        body: JSON.stringify({
          name: 'Dina Maharani',
          email: 'Dina.Maharani@Example.COM',
          password: studentPassword,
          confirmPassword: studentPassword,
          role: 'SUPER_ADMIN',
          status: 'INACTIVE',
        }),
      });
      assert.equal(regRes.status, 201);
      const regBody = (await regRes.json()) as any;
      assert.equal(regBody.user.role, 'STUDENT');
      assert.equal(regBody.user.status, 'ACTIVE');
      assert.equal(regBody.user.emailVerified, true);
      assert.equal(regBody.requiresEmailVerification, false);
      assert.ok(regBody.token, 'Session token issued on immediate active registration');
      assert.equal(getLastSentEmail(), null, 'No verification email should be sent on registration');

      // ------------------------------------------------------------------
      // 3. Duplicate email rejected (409) & records REGISTER_FAILED
      // ------------------------------------------------------------------
      const dupPassword = 'AnotherSecretPassword#772';
      const dupRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) Safari/605.1.15',
          'X-Forwarded-For': '203.0.113.12',
        },
        body: JSON.stringify({
          name: 'Dina Duplikat',
          email: 'dina.maharani@example.com',
          password: dupPassword,
          confirmPassword: dupPassword,
        }),
      });
      assert.equal(dupRes.status, 409);

      // ------------------------------------------------------------------
      // 4. Logout newly registered user -> records LOGOUT
      // ------------------------------------------------------------------
      const studentLogoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${regBody.token}`,
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
          'X-Forwarded-For': '203.0.113.11',
        },
      });
      assert.equal(studentLogoutRes.status, 200);

      // Confirm session token was revoked
      const postLogoutMe = await fetch(`${srv.baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${regBody.token}` },
      });
      assert.equal(((await postLogoutMe.json()) as any).user, null);

      // ------------------------------------------------------------------
      // 5. Newly registered user logs in immediately WITHOUT email verification
      // ------------------------------------------------------------------
      const studentLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Safari/604.1',
          'X-Forwarded-For': '203.0.113.13',
        },
        body: JSON.stringify({
          email: 'dina.maharani@example.com',
          password: studentPassword,
        }),
      });
      assert.equal(studentLoginRes.status, 200);
      const studentLoginBody = (await studentLoginRes.json()) as any;
      const studentSessionToken = studentLoginBody.token as string;
      assert.ok(studentSessionToken);

      // ------------------------------------------------------------------
      // 6. Legacy user with emailVerified = false MUST be able to login
      // ------------------------------------------------------------------
      assert.equal(legacyUser.emailVerified, false);
      const legacyLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Firefox/125.0',
          'X-Forwarded-For': '203.0.113.14',
        },
        body: JSON.stringify({
          email: 'legacy.unverified@example.com',
          password: legacyPassword,
        }),
      });
      assert.equal(legacyLoginRes.status, 200);
      const legacyLoginBody = (await legacyLoginRes.json()) as any;
      assert.equal(legacyLoginBody.user.email, 'legacy.unverified@example.com');

      // ------------------------------------------------------------------
      // 7. Failed login attempts (wrong password, unknown email, inactive user)
      //    record LOGIN_FAILED and keep 401 responses generic
      // ------------------------------------------------------------------
      const wrongPassVal = 'WrongSecretGuess#884';
      const wrongPassRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'curl/8.5.0',
          'X-Forwarded-For': '203.0.113.15',
        },
        body: JSON.stringify({
          email: 'dina.maharani@example.com',
          password: wrongPassVal,
        }),
      });
      assert.equal(wrongPassRes.status, 401);
      const wrongPassJson = (await wrongPassRes.json()) as any;

      const unknownEmailRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'curl/8.5.0',
          'X-Forwarded-For': '203.0.113.16',
        },
        body: JSON.stringify({
          email: 'nobody.here@example.com',
          password: wrongPassVal,
        }),
      });
      assert.equal(unknownEmailRes.status, 401);
      const unknownEmailJson = (await unknownEmailRes.json()) as any;
      assert.equal(
        wrongPassJson.error,
        unknownEmailJson.error,
        'Unknown email and wrong password must return identical generic message'
      );

      const inactiveLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.17',
        },
        body: JSON.stringify({
          email: 'inactive.siswa@example.com',
          password: inactivePassword,
        }),
      });
      assert.equal(inactiveLoginRes.status, 403);

      // ------------------------------------------------------------------
      // 8 & 9. RBAC check on GET /api/admin/user-activities
      // ------------------------------------------------------------------
      // Unauthenticated -> 403 (requireSuperAdmin guard)
      const unauthRes = await fetch(`${srv.baseUrl}/api/admin/user-activities`);
      assert.equal(unauthRes.status, 403);

      // STUDENT -> 403
      const studentActRes = await fetch(`${srv.baseUrl}/api/admin/user-activities`, {
        headers: { Authorization: `Bearer ${studentSessionToken}` },
      });
      assert.equal(studentActRes.status, 403);

      // Regular ADMIN -> 403
      const adminLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.18' },
        body: JSON.stringify({
          email: regularAdmin.email,
          password: adminPassword,
        }),
      });
      assert.equal(adminLoginRes.status, 200);
      const adminToken = ((await adminLoginRes.json()) as any).token as string;

      const regularAdminActRes = await fetch(`${srv.baseUrl}/api/admin/user-activities`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(regularAdminActRes.status, 403);

      // ------------------------------------------------------------------
      // 10. SUPER_ADMIN gets 200 with accurate KPIs, filters, search, sorting & pagination
      // ------------------------------------------------------------------
      // Create a valid SUPER_ADMIN session directly via DB (without altering SUPER_ADMIN password/data)
      const superAdminSession = fixture.db.createSession(superAdminBefore.id);

      const superActRes = await fetch(`${srv.baseUrl}/api/admin/user-activities?limit=5&page=1`, {
        headers: { Authorization: `Bearer ${superAdminSession.id}` },
      });
      assert.equal(superActRes.status, 200);
      const superActBody = (await superActRes.json()) as any;

      assert.ok(Array.isArray(superActBody.activities));
      assert.equal(superActBody.activities.length, 5);
      assert.ok(superActBody.pagination.total >= 9);
      assert.equal(superActBody.pagination.page, 1);
      assert.equal(superActBody.pagination.hasMore, true);
      assert.ok(superActBody.pagination.totalPages >= 2);

      // Verify newest-first ordering
      for (let i = 1; i < superActBody.activities.length; i++) {
        const prevTs = new Date(superActBody.activities[i - 1].createdAt).getTime();
        const currTs = new Date(superActBody.activities[i].createdAt).getTime();
        assert.ok(prevTs >= currTs, 'Activities must be sorted newest-first');
      }

      // Verify KPI summary counts
      assert.equal(superActBody.summary.totalRegisteredUsers, fixture.db.getAllUsers().length);
      assert.equal(superActBody.summary.registrationsToday, 1);
      assert.equal(superActBody.summary.successfulLoginsToday, 3); // Dina + Legacy + Regular Admin
      assert.equal(superActBody.summary.failedLoginsToday, 3); // wrong pass + unknown email + inactive

      // Verify all 5 event types exist in full list
      const allActRes = await fetch(`${srv.baseUrl}/api/admin/user-activities?limit=50`, {
        headers: { Authorization: `Bearer ${superAdminSession.id}` },
      });
      const allActBody = (await allActRes.json()) as any;
      const recordedTypes = new Set(allActBody.activities.map((a: any) => a.activity));
      assert.ok(recordedTypes.has('REGISTER_SUCCESS'));
      assert.ok(recordedTypes.has('REGISTER_FAILED'));
      assert.ok(recordedTypes.has('LOGIN_SUCCESS'));
      assert.ok(recordedTypes.has('LOGIN_FAILED'));
      assert.ok(recordedTypes.has('LOGOUT'));

      // Verify device & IP captured accurately on Dina's LOGIN_SUCCESS
      const dinaLogin = allActBody.activities.find(
        (a: any) => a.activity === 'LOGIN_SUCCESS' && a.email === 'dina.maharani@example.com'
      );
      assert.ok(dinaLogin);
      assert.equal(dinaLogin.userName, 'Dina Maharani');
      assert.equal(dinaLogin.status, 'SUCCESS');
      assert.equal(dinaLogin.device, 'Safari · iPhone');
      assert.equal(dinaLogin.ip, '203.0.113.13');

      // Filter by search (name)
      const searchRes = await fetch(
        `${srv.baseUrl}/api/admin/user-activities?search=${encodeURIComponent('Legacy Unverified')}`,
        { headers: { Authorization: `Bearer ${superAdminSession.id}` } }
      );
      const searchBody = (await searchRes.json()) as any;
      assert.equal(searchBody.activities.length, 1);
      assert.equal(searchBody.activities[0].email, 'legacy.unverified@example.com');

      // Filter by activity + status
      const filterRes = await fetch(
        `${srv.baseUrl}/api/admin/user-activities?activity=LOGIN_FAILED&status=FAILED`,
        { headers: { Authorization: `Bearer ${superAdminSession.id}` } }
      );
      const filterBody = (await filterRes.json()) as any;
      assert.equal(filterBody.activities.length, 3);
      assert.ok(filterBody.activities.every((a: any) => a.activity === 'LOGIN_FAILED' && a.status === 'FAILED'));

      // Filter by date (today vs future date)
      const todayIso = new Date().toISOString().slice(0, 10);
      const todayRes = await fetch(
        `${srv.baseUrl}/api/admin/user-activities?dateFrom=${todayIso}&dateTo=${todayIso}`,
        { headers: { Authorization: `Bearer ${superAdminSession.id}` } }
      );
      const todayBody = (await todayRes.json()) as any;
      assert.ok(todayBody.activities.length >= 9);

      const futureRes = await fetch(
        `${srv.baseUrl}/api/admin/user-activities?dateFrom=2099-01-01&dateTo=2099-01-02`,
        { headers: { Authorization: `Bearer ${superAdminSession.id}` } }
      );
      const futureBody = (await futureRes.json()) as any;
      assert.equal(futureBody.activities.length, 0);

      // Invalid filter values return 400
      const invalidActivityRes = await fetch(
        `${srv.baseUrl}/api/admin/user-activities?activity=DROP_TABLE`,
        { headers: { Authorization: `Bearer ${superAdminSession.id}` } }
      );
      assert.equal(invalidActivityRes.status, 400);

      const invalidDateRes = await fetch(
        `${srv.baseUrl}/api/admin/user-activities?dateFrom=2026-02-30`,
        { headers: { Authorization: `Bearer ${superAdminSession.id}` } }
      );
      assert.equal(invalidDateRes.status, 400);

      // ------------------------------------------------------------------
      // Forgot Password flow remains fully operational
      // ------------------------------------------------------------------
      clearLastSentEmail();
      const forgotRes = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.19' },
        body: JSON.stringify({ email: 'dina.maharani@example.com' }),
      });
      assert.equal(forgotRes.status, 200);
      const resetEmail = getLastSentEmail();
      assert.ok(resetEmail && resetEmail.type === 'PASSWORD_RESET');
      const resetToken = new URL(resetEmail.targetUrl).searchParams.get('token')!;
      assert.ok(resetToken && resetToken.length >= 32);

      const newResetPass = 'FreshResetPass#2026';
      const resetRes = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.19' },
        body: JSON.stringify({
          token: resetToken,
          password: newResetPass,
          confirmPassword: newResetPass,
        }),
      });
      assert.equal(resetRes.status, 200);

      // Login with new reset password succeeds
      const postResetLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.20' },
        body: JSON.stringify({
          email: 'dina.maharani@example.com',
          password: newResetPass,
        }),
      });
      assert.equal(postResetLogin.status, 200);

      // ------------------------------------------------------------------
      // 11. Zero secret leakage in stored audit_logs AND API response
      // ------------------------------------------------------------------
      const finalActRes = await fetch(`${srv.baseUrl}/api/admin/user-activities?limit=100`, {
        headers: { Authorization: `Bearer ${superAdminSession.id}` },
      });
      const finalActRaw = await finalActRes.text();
      const allStoredLogsRaw = JSON.stringify(fixture.db.getAuditLogs(2000));

      const forbiddenSecrets = [
        studentPassword,
        dupPassword,
        wrongPassVal,
        legacyPassword,
        adminPassword,
        inactivePassword,
        newResetPass,
        regBody.token,
        studentSessionToken,
        adminToken,
        superAdminSession.id,
        resetToken,
        'codepath_session',
        '$2b$10$',
        '$2a$10$',
      ];

      for (const secret of forbiddenSecrets) {
        assert.equal(
          finalActRaw.includes(secret),
          false,
          `API response must NEVER leak sensitive secret: ${secret.slice(0, 8)}...`
        );
        assert.equal(
          allStoredLogsRaw.includes(secret),
          false,
          `Stored audit_logs must NEVER contain sensitive secret: ${secret.slice(0, 8)}...`
        );
      }

      // Existing SUPER_ADMIN account completely unchanged
      const superAdminAfter = fixture.db.findUserByEmail('admin@codepath.id');
      assert.ok(superAdminAfter);
      assert.equal(superAdminAfter.id, superAdminBefore.id);
      assert.equal(superAdminAfter.role, 'SUPER_ADMIN');
      assert.equal(superAdminAfter.passwordHash, superAdminBefore.passwordHash);
    } finally {
      await srv.close();
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('PostgresAuditRepository.getUserActivities queries audit_logs + users cleanly and maps summary & items', async () => {
    const now = new Date();
    let callIndex = 0;

    // Minimal chainable Drizzle-compatible stub matching the 4 parallel select() calls in getUserActivities
    const createSelectChain = (result: unknown) => {
      const chain: Record<string, any> = {
        from() {
          return chain;
        },
        where() {
          return chain;
        },
        orderBy() {
          return chain;
        },
        limit() {
          return chain;
        },
        offset() {
          return chain;
        },
        groupBy() {
          return chain;
        },
        then(resolve: (val: unknown) => unknown, reject?: (err: unknown) => unknown) {
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return chain;
    };

    const mockResponses = [
      [{ cnt: 2 }], // filtered count
      [
        {
          id: 'log-pg-2',
          userId: 'usr-1',
          userEmail: 'dina@example.com',
          actorId: null,
          actorEmail: null,
          targetEmail: null,
          action: 'LOGIN_SUCCESS',
          details: {
            category: 'AUTH_ACTIVITY',
            status: 'SUCCESS',
            userName: 'Dina',
            device: 'Chrome · Windows',
            userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/124.0',
          },
          ip: '203.0.113.55',
          createdAt: now,
        },
        {
          id: 'log-pg-1',
          userId: null,
          userEmail: 'attacker@example.com',
          actorId: null,
          actorEmail: null,
          targetEmail: null,
          action: 'LOGIN_FAILED',
          details: {
            category: 'AUTH_ACTIVITY',
            status: 'FAILED',
            userName: null,
            device: 'cURL',
            userAgent: 'curl/8.5.0',
            reason: 'INVALID_CREDENTIALS',
          },
          ip: '198.51.100.9',
          createdAt: new Date(now.getTime() - 5000),
        },
      ], // rows
      [{ cnt: 42 }], // total users
      [
        { action: 'REGISTER_SUCCESS', cnt: 3 },
        { action: 'LOGIN_SUCCESS', cnt: 11 },
        { action: 'LOGIN_FAILED', cnt: 4 },
      ], // today groupBy
    ];

    const fakePg = {
      select() {
        const res = mockResponses[callIndex++];
        return createSelectChain(res);
      },
    } as unknown as PgExecutor;

    const repo = new PostgresAuditRepository(fakePg);
    const result = await repo.getUserActivities({
      search: 'dina',
      activity: 'LOGIN_SUCCESS',
      status: 'SUCCESS',
      dateFrom: '2026-11-25',
      dateTo: '2026-11-25',
      limit: 20,
      offset: 0,
    });

    assert.equal(callIndex, 4);
    assert.equal(result.total, 2);
    assert.equal(result.items.length, 2);
    assert.equal(result.items[0].activity, 'LOGIN_SUCCESS');
    assert.equal(result.items[0].userName, 'Dina');
    assert.equal(result.items[0].device, 'Chrome · Windows');
    assert.equal(result.items[1].status, 'FAILED');
    assert.equal(result.items[1].reason, 'INVALID_CREDENTIALS');
    assert.deepEqual(result.summary, {
      totalRegisteredUsers: 42,
      registrationsToday: 3,
      successfulLoginsToday: 11,
      failedLoginsToday: 4,
    });
  });
});
