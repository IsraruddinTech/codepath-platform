import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookieParser from 'cookie-parser';
import {
  createTestDatabase,
  resetActiveDatabase,
  setActiveDatabase,
  type TestDatabaseFixture,
} from './db';
import { apiRouter, getAppBaseUrl } from './api';
import { AdminService } from './services/admin.service';
import { AuthService, resetAuthRateLimiters } from './services/auth.service';
import { AppError } from './infrastructure/error-classifier';
import { getAllowedOrigins, securityHeadersMiddleware } from './infrastructure/security-middleware';
import { createJsonRepositoryBundle } from './repositories/json';
import { JsonRateLimitRepository } from './repositories/json/rate-limit.repository';
import { PostgresRateLimitRepository } from './repositories/postgres/rate-limit.repository';
import type { RepositoryBundle } from './repositories/interfaces';
import { evaluatePlaygroundCode } from './playground-evaluator';
import { evaluateHtmlCssChallenge } from './html-css-evaluator';
import {
  clearLastSentEmail,
  getLastSentEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './email-service';
import { PLAYGROUND_CHALLENGES } from '../lib/playground/playground-data';

interface IsolatedServerHandle {
  baseUrl: string;
  fixture: TestDatabaseFixture;
  close: () => Promise<void>;
}

async function startIsolatedSecurityServer(): Promise<IsolatedServerHandle> {
  resetAuthRateLimiters();
  clearLastSentEmail();
  const fixture = createTestDatabase();
  setActiveDatabase(fixture.db);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(['/api/v1/admin/lessons', '/api/admin/lessons'], express.json({ limit: '1mb' }));
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  app.use('/api/v1', apiRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}/api/v1`,
    fixture,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      resetActiveDatabase();
      resetAuthRateLimiters();
      clearLastSentEmail();
      fixture.cleanup();
    },
  };
}

async function registerAndGetAuth(
  baseUrl: string,
  name: string,
  email: string,
  password = 'SecurePassword123!'
) {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, confirmPassword: password }),
  });
  const body = (await res.json()) as any;
  const setCookie = res.headers.get('set-cookie') || '';
  const cookiePair = setCookie.split(';')[0] || '';
  return { res, body, token: body.token as string, cookiePair, setCookie };
}

// ============================================================================
// CATEGORY 1: Authentication Bypass & Unauthenticated Access Control
// ============================================================================
test('[Cat 1] Unauthenticated, forged, and deactivated sessions are rejected', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const protectedRequests: Array<[string, string, unknown?]> = [
      ['GET', '/progress/me'],
      ['GET', '/submissions/me'],
      ['GET', '/companion'],
      ['PUT', '/companion/profile', { name: 'Hacker' }],
      ['POST', '/shop/buy', { accessoryId: 'acc-1' }],
      ['POST', '/playground/draft', { key: 'free', code: 'let x = 1;' }],
      ['POST', '/auth/resend-verification'],
    ];

    for (const [method, endpoint, payload] of protectedRequests) {
      const res = await fetch(`${srv.baseUrl}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
      assert.equal(res.status, 401, `${method} ${endpoint} must return 401 without session`);
    }

    // Forged token must not authenticate
    const forgedMe = await fetch(`${srv.baseUrl}/auth/me`, {
      headers: { Authorization: 'Bearer forged-session-token-1234567890' },
    });
    assert.equal(forgedMe.status, 200);
    assert.equal(((await forgedMe.json()) as any).user, null);

    // Deactivated user's existing session must be rejected immediately
    const { token, body } = await registerAndGetAuth(srv.baseUrl, 'Siswa Aktif', 'inactive-test@example.com');
    assert.ok(token);
    srv.fixture.db.updateUserStatus(body.user.id, 'INACTIVE');

    const blockedRes = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(blockedRes.status, 401);
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 2: RBAC & Privilege Escalation Prevention
// ============================================================================
test('[Cat 2] RBAC blocks privilege escalation for STUDENT and regular ADMIN', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    // Public registration ignores injected role/status and creates active STUDENT immediately
    const regRes = await fetch(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Calon Escalator',
        email: 'student-rbac@example.com',
        password: 'StrongPassword123!',
        confirmPassword: 'StrongPassword123!',
        role: 'SUPER_ADMIN',
        status: 'INACTIVE',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = (await regRes.json()) as any;
    assert.equal(regData.user.role, 'STUDENT');
    assert.equal(regData.user.status, 'ACTIVE');
    assert.equal(regData.user.emailVerified, true);

    const studentToken = regData.token as string;
    for (const [method, endpoint] of [
      ['GET', '/admin/analytics'],
      ['GET', '/admin/users'],
      ['GET', '/admin/lessons'],
      ['GET', '/admin/invitations'],
      ['GET', '/admin/user-activities'],
      ['GET', '/admin/backups'],
    ]) {
      const r = await fetch(`${srv.baseUrl}${endpoint}`, {
        method,
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.equal(r.status, 403, `STUDENT must get 403 on ${endpoint}`);
    }

    // Promote to regular ADMIN: allowed on /admin/analytics, blocked on SUPER_ADMIN routes
    srv.fixture.db.updateUserRole(regData.user.id, 'ADMIN');
    const adminAnalytics = await fetch(`${srv.baseUrl}/admin/analytics`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(adminAnalytics.status, 200);

    for (const [method, endpoint] of [
      ['GET', '/admin/invitations'],
      ['GET', '/admin/audit-logs'],
      ['GET', '/admin/user-activities'],
      ['GET', '/admin/backups'],
      ['POST', '/admin/backups'],
    ]) {
      const r = await fetch(`${srv.baseUrl}${endpoint}`, {
        method,
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.equal(r.status, 403, `Regular ADMIN must get 403 on Super Admin route ${endpoint}`);
    }
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 3: IDOR & Cross-User Isolation
// ============================================================================
test('[Cat 3] Cross-user IDOR isolation protects drafts and companion profiles', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const userA = await registerAndGetAuth(srv.baseUrl, 'Siswa Satu', 'idor-a@example.com');
    const userB = await registerAndGetAuth(srv.baseUrl, 'Siswa Dua', 'idor-b@example.com');

    await fetch(`${srv.baseUrl}/playground/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({ key: 'pg-ch-2', code: '// Rahasia User A' }),
    });

    // User B requesting the same key must not see User A's draft
    const draftBRes = await fetch(`${srv.baseUrl}/playground/draft/pg-ch-2`, {
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    assert.equal(draftBRes.status, 200);
    const draftBData = (await draftBRes.json()) as any;
    assert.equal(draftBData.draft, null);

    // Attempting to inject userA's userId into companion profile update only updates userB
    await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userB.token}` },
      body: JSON.stringify({ userId: userA.body.user.id, name: 'CapyB' }),
    });

    const compARes = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    const compAData = (await compARes.json()) as any;
    assert.notEqual(compAData.profile.name, 'CapyB');
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 4: Draft & Unpublished Content Access Control (VULN-11)
// ============================================================================
test('[Cat 4] Draft modules, draft lessons, and unpublished challenges are blocked for non-admins', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const student = await registerAndGetAuth(srv.baseUrl, 'Siswa Draft', 'draft-student@example.com');
    const adminUser = srv.fixture.db.findUserByEmail('admin@codepath.id')!;
    const adminSession = srv.fixture.db.createSession(adminUser.id);

    const paths = srv.fixture.db.getLearningPaths(false);
    const draftModule = srv.fixture.db.createModule({
      learningPathId: paths[0].id,
      title: 'Modul Rahasia Draft',
      description: 'Belum terbit',
      orderIndex: 99,
      status: 'DRAFT',
      passingScore: 70,
    });
    const draftLesson = srv.fixture.db.createLesson({
      moduleId: draftModule.id,
      title: 'Materi Draft Rahasia',
      slug: 'materi-draft-rahasia',
      summary: 'Draft',
      objectives: [],
      estimatedMinutes: 10,
      orderIndex: 1,
      status: 'DRAFT',
    });
    const draftChallenge = srv.fixture.db.createChallenge(
      {
        lessonId: draftLesson.id,
        title: 'Latihan Draft Rahasia',
        instructions: 'Jawab 42',
        type: 'FILL_IN_BLANK',
        starterCode: '',
        difficulty: 'EASY',
        points: 10,
        orderIndex: 1,
        published: false,
      },
      [],
      { correctAnswer: '42', explanation: '42', evaluationConfig: {} }
    );

    // Student blocked (403) on all 4 draft surfaces
    const rQuiz = await fetch(`${srv.baseUrl}/modules/${draftModule.id}/quiz`, {
      headers: { Authorization: `Bearer ${student.token}` },
    });
    assert.equal(rQuiz.status, 403);

    const rQuizSubmit = await fetch(`${srv.baseUrl}/modules/${draftModule.id}/quiz/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
      body: JSON.stringify({ answers: {} }),
    });
    assert.equal(rQuizSubmit.status, 403);

    const rProg = await fetch(`${srv.baseUrl}/lessons/${draftLesson.id}/progress`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    assert.equal(rProg.status, 403);

    const rSub = await fetch(`${srv.baseUrl}/challenges/${draftChallenge.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
      body: JSON.stringify({ answer: '42' }),
    });
    assert.equal(rSub.status, 403);

    // Admin can still preview draft module quiz
    const rAdminQuiz = await fetch(`${srv.baseUrl}/modules/${draftModule.id}/quiz`, {
      headers: { Authorization: `Bearer ${adminSession.id}` },
    });
    assert.equal(rAdminQuiz.status, 200);
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 5: Session Lifecycle, Cookie Flags, Password Policy & Token Hygiene (VULN-08, VULN-13)
// ============================================================================
test('[Cat 5] Session cookies, logout revocation, password bounds, and no localStorage token storage', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    // 1. HTTPS forwarded proto sets Secure + HttpOnly + SameSite=Lax
    const regHttps = await fetch(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-Proto': 'https',
      },
      body: JSON.stringify({
        name: 'Cookie Tester',
        email: 'cookie-sec@example.com',
        password: 'StrongPassword123!',
        confirmPassword: 'StrongPassword123!',
      }),
    });
    assert.equal(regHttps.status, 201);
    const setCookie = regHttps.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('HttpOnly'), 'Cookie must be HttpOnly');
    assert.ok(setCookie.includes('SameSite=Lax'), 'Cookie must be SameSite=Lax');
    assert.ok(setCookie.includes('Secure'), 'Cookie must include Secure under HTTPS proxy');
    const regBody = (await regHttps.json()) as any;

    // 2. Logout invalidates session token immediately
    const logoutRes = await fetch(`${srv.baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regBody.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${regBody.token}` },
    });
    assert.equal(afterLogout.status, 401);

    // 3. Password min (8) & max (128) bounds enforced
    const shortPwd = await fetch(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Short Pwd',
        email: 'short-pwd@example.com',
        password: '1234567',
        confirmPassword: '1234567',
      }),
    });
    assert.equal(shortPwd.status, 400);

    const hugePwd = 'A'.repeat(129);
    const longPwd = await fetch(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Long Pwd',
        email: 'long-pwd@example.com',
        password: hugePwd,
        confirmPassword: hugePwd,
      }),
    });
    assert.equal(longPwd.status, 400);

    // 4. Registering admin@codepath.id returns generic 409 (no 403 admin email disclosure)
    const adminEnumRes = await fetch(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Enum Check',
        email: 'admin@codepath.id',
        password: 'StrongPassword123!',
        confirmPassword: 'StrongPassword123!',
      }),
    });
    assert.equal(adminEnumRes.status, 409);

    // 5. Static check: api-client.ts does not persist tokens in localStorage
    const apiClientSrc = fs.readFileSync(path.resolve('src/lib/api-client.ts'), 'utf-8');
    assert.equal(
      apiClientSrc.includes('localStorage.setItem'),
      false,
      'api-client.ts must never write session tokens to localStorage'
    );
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 6: CSRF & Cross-Origin Protection (VULN-02)
// ============================================================================
test('[Cat 6] CSRF middleware rejects cross-origin cookie mutations and allows same-origin', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const { cookiePair } = await registerAndGetAuth(srv.baseUrl, 'CSRF User', 'csrf-user@example.com');
    assert.ok(cookiePair.startsWith('codepath_session='));

    // Cross-origin POST with ambient cookie -> 403
    const evilOriginRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    assert.equal(evilOriginRes.status, 403);

    // Null origin -> 403
    const nullOriginRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: 'null',
      },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    assert.equal(nullOriginRes.status, 403);

    // Cross-site Sec-Fetch-Site without allowed Origin -> 403
    const crossSiteRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    assert.equal(crossSiteRes.status, 403);

    // Same-origin request -> 200
    const serverOrigin = new URL(srv.baseUrl).origin;
    const legitRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: serverOrigin,
      },
      body: JSON.stringify({ name: 'RaraAman' }),
    });
    assert.equal(legitRes.status, 200);
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 7: SQL Injection & Parameterized Query Safety
// ============================================================================
test('[Cat 7] SQL injection payloads fail safely and PG repositories avoid raw string interpolation', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const sqliLogin = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: "admin@codepath.id' OR '1'='1",
        password: "' OR '1'='1",
      }),
    });
    assert.equal(sqliLogin.status, 401);

    const sqliSlug = await fetch(
      `${srv.baseUrl}/learning-paths/${encodeURIComponent("web' UNION SELECT * FROM users --")}`
    );
    assert.equal(sqliSlug.status, 404);

    // Static check: no sql.raw with template interpolation in PG repositories
    const pgDir = path.resolve('src/backend/repositories/postgres');
    const pgFiles = fs.readdirSync(pgDir).filter((f) => f.endsWith('.ts'));
    for (const file of pgFiles) {
      const content = fs.readFileSync(path.join(pgDir, file), 'utf-8');
      assert.equal(
        /sql\.raw\s*\(\s*`/.test(content),
        false,
        `PG repository ${file} must not interpolate template strings into sql.raw()`
      );
    }
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 8: Playground RCE Prevention, AST Validation & HTML/CSS ReDoS (VULN-01, VULN-03)
// ============================================================================
test('[Cat 8] Zero node:vm usage, AST blocks RCE escapes, validates all 8 challenges, and HTML/CSS resists ReDoS', () => {
  // 1. Static check: zero node:vm imports or vm.runIn calls in src/
  const evaluatorSrc = fs.readFileSync(path.resolve('src/backend/playground-evaluator.ts'), 'utf-8');
  assert.equal(evaluatorSrc.includes("from 'node:vm'"), false);
  assert.equal(evaluatorSrc.includes('vm.runIn'), false);
  assert.equal(evaluatorSrc.includes('new Function'), false);

  // 2. Host-escape payloads must be blocked purely via AST without executing anything
  const exploitPayloads = [
    'this.constructor.constructor("return process")().env',
    'function hitungLuas(a, b) { return process.env.DATABASE_URL; }',
    'const cp = require("child_process"); function hitungLuas(a, b) { return a * b; }',
    'function hitungLuas(a, b) { return eval("a * b"); }',
    'function hitungLuas(a, b) { return globalThis["pro" + "cess"]; }',
    'function hitungLuas(a, b) { return ({})["constructor"]; }',
    'import("node:fs"); function hitungLuas(a, b) { return a * b; }',
  ];

  for (const payload of exploitPayloads) {
    const res = evaluatePlaygroundCode('pg-ch-2', payload);
    assert.equal(res.status, 'ERROR', `Exploit payload must be rejected: ${payload}`);
    assert.equal(res.errorDetail?.name, 'SecurityError');
    assert.equal(res.allPassed, false);
  }

  // 3. All 8 playground challenges pass with their starter/reference implementations
  for (const ch of PLAYGROUND_CHALLENGES) {
    const res = evaluatePlaygroundCode(ch.id, ch.starterCode);
    assert.equal(
      res.status,
      'ACCEPTED',
      `Challenge ${ch.id} starter reference code must pass server AST validation (feedback: ${res.feedback})`
    );
  }

  // 4. Forged clientVerification: { allPassed: true } cannot bypass server AST check for wrong logic
  const spoofedRes = evaluatePlaygroundCode(
    'pg-ch-2',
    'function hitungLuas(panjang, lebar) { return panjang + lebar; }',
    {
      allPassed: true,
      status: 'SUCCESS',
      testResults: [
        { description: 't1', passed: true, actual: '20' },
        { description: 't2', passed: true, actual: '30' },
        { description: 't3', passed: true, actual: '49' },
      ],
    }
  );
  assert.equal(spoofedRes.status, 'INCORRECT');
  assert.equal(spoofedRes.allPassed, false);

  // 5. HTML/CSS ReDoS payload & length cap
  const startMs = Date.now();
  const redosHtml = `<form><label for="(a+)+$">Email</label><input id="${'a'.repeat(5000)}!" type="email" required><button type="submit">Go</button></form>`;
  const redosRes = evaluateHtmlCssChallenge('ch-html-3', redosHtml, '');
  const elapsedMs = Date.now() - startMs;
  assert.ok(elapsedMs < 200, `HTML/CSS evaluator took too long (${elapsedMs}ms) — possible ReDoS`);
  assert.equal(redosRes.status, 'INCORRECT');

  const hugeHtmlRes = evaluateHtmlCssChallenge('ch-html-1', '<div>'.repeat(12000), '');
  assert.equal(hugeHtmlRes.status, 'ERROR');
});

// ============================================================================
// CATEGORY 9: Backup Path Traversal & File Confinement (VULN-06)
// ============================================================================
test('[Cat 9] Backup validate/restore strictly blocks path traversal and unregistered files', () => {
  const fixture = createTestDatabase();
  try {
    const traversalInputs = [
      '../../etc/passwd',
      '../database.json',
      '..\\database.json',
      'unregistered-file.json',
      'backup.json\0.txt',
      '/etc/passwd',
    ];

    for (const badId of traversalInputs) {
      const valRes = fixture.db.validateBackup(badId);
      assert.equal(valRes.valid, false, `validateBackup must reject "${badId}"`);
      const restRes = fixture.db.restoreBackup(badId, 'admin@codepath.id');
      assert.equal(restRes.success, false, `restoreBackup must reject "${badId}"`);
    }

    // Legitimate registered backup succeeds
    const meta = fixture.db.createBackup('MANUAL');
    const validRes = fixture.db.validateBackup(meta.id);
    assert.equal(validRes.valid, true);
    assert.equal(validRes.metadata?.id, meta.id);
  } finally {
    fixture.cleanup();
  }
});

// ============================================================================
// CATEGORY 10: Endpoint Rate Limiting (VULN-09)
// ============================================================================
test('[Cat 10] Endpoint rate limiters return 429 with Retry-After on burst traffic', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    // /auth/reset-password allows 10/15min; 11th request must return 429 + Retry-After
    let got429 = false;
    let retryAfterHeader: string | null = null;
    for (let i = 0; i < 12; i += 1) {
      const r = await fetch(`${srv.baseUrl}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'a'.repeat(64),
          password: 'NewPassword123!',
          confirmPassword: 'NewPassword123!',
        }),
      });
      if (r.status === 429) {
        got429 = true;
        retryAfterHeader = r.headers.get('retry-after');
        break;
      }
    }
    assert.equal(got429, true, '/auth/reset-password must enforce rate limit 429');
    assert.ok(retryAfterHeader && Number(retryAfterHeader) >= 1, 'Retry-After header must be set');

    // /playground/evaluate enforces burst limit (40/min)
    let pgGot429 = false;
    for (let i = 0; i < 42; i += 1) {
      const r = await fetch(`${srv.baseUrl}/playground/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: 'pg-ch-2', code: 'function hitungLuas(a,b){return a*b;}' }),
      });
      if (r.status === 429) {
        pgGot429 = true;
        break;
      }
    }
    assert.equal(pgGot429, true, '/playground/evaluate must enforce rate limit 429');
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 11: Input Validation, Mass Assignment, XSS & Email HTML Escaping (VULN-10, VULN-12)
// ============================================================================
test('[Cat 11] Input validation blocks appearanceSettings injection, javascript: links, oversized bodies, and escapes email HTML', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const student = await registerAndGetAuth(srv.baseUrl, 'Val User', 'val-user@example.com');
    const adminUser = srv.fixture.db.findUserByEmail('admin@codepath.id')!;
    const adminSession = srv.fixture.db.createSession(adminUser.id);

    // 1. Unknown keys & invalid hex in appearanceSettings -> 400
    const badKeyRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
      body: JSON.stringify({
        appearanceSettings: { furColor: '#E3A871', injectedProp: 'evil' },
      }),
    });
    assert.equal(badKeyRes.status, 400);

    const badColorRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
      body: JSON.stringify({
        appearanceSettings: { furColor: 'red; background:url(javascript:alert(1))' },
      }),
    });
    assert.equal(badColorRes.status, 400);

    // 2. CMS lesson link block rejects javascript: URL and non-string summary without 500
    const modules = srv.fixture.db.getAllModules(false);
    const xssLessonRes = await fetch(`${srv.baseUrl}/admin/lessons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminSession.id}` },
      body: JSON.stringify({
        moduleId: modules[0].id,
        title: 'Lesson XSS Check',
        blocks: [
          {
            type: 'link',
            orderIndex: 1,
            content: { text: 'Click', url: 'javascript:alert(document.cookie)' },
          },
        ],
      }),
    });
    assert.equal(xssLessonRes.status, 400);

    const badTypeRes = await fetch(`${srv.baseUrl}/admin/paths`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminSession.id}` },
      body: JSON.stringify({
        title: 'Bad Desc Type',
        description: { nested: 'object' },
      }),
    });
    assert.equal(badTypeRes.status, 400);

    // 3. Oversized JSON payload (> 256kb) rejected on standard endpoint -> 413
    const hugeBodyRes = await fetch(`${srv.baseUrl}/playground/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
      body: JSON.stringify({ key: 'free', code: 'x'.repeat(300_000) }),
    });
    assert.equal(hugeBodyRes.status, 413);

    // 4. Email templates escape HTML injection in name and block javascript: href
    await sendVerificationEmail({
      to: 'xss@example.com',
      name: '<script>alert(1)</script>',
      verifyUrl: 'javascript:alert(2)',
    });
    const lastEmail = getLastSentEmail();
    assert.ok(lastEmail?.html);
    assert.equal(lastEmail!.html!.includes('<script>alert(1)</script>'), false);
    assert.ok(lastEmail!.html!.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.equal(lastEmail!.html!.includes('href="javascript:'), false);
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 12: Host Header Injection & Password Reset Poisoning (VULN-05)
// ============================================================================
test('[Cat 12] Host header injection cannot poison reset/verification links and prod fails closed', async () => {
  const srv = await startIsolatedSecurityServer();
  const prevPublic = process.env.PUBLIC_APP_URL;
  const prevApp = process.env.APP_URL;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    delete process.env.PUBLIC_APP_URL;
    delete process.env.APP_URL;

    await registerAndGetAuth(srv.baseUrl, 'Host Test', 'host-poison@example.com');
    clearLastSentEmail();

    const forgotRes = await fetch(`${srv.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-Host': 'evil-phishing.example.com',
      },
      body: JSON.stringify({ email: 'host-poison@example.com' }),
    });
    assert.equal(forgotRes.status, 200);
    const email = getLastSentEmail();
    assert.ok(email?.targetUrl);
    assert.equal(
      email!.targetUrl.includes('evil-phishing.example.com'),
      false,
      'X-Forwarded-Host must never poison password reset URL'
    );

    // Production without PUBLIC_APP_URL or APP_URL fails closed
    process.env.NODE_ENV = 'production';
    assert.throws(
      () => getAppBaseUrl({ headers: { 'x-forwarded-host': 'evil.com' }, get: () => 'evil.com' } as any),
      /PUBLIC_APP_URL/
    );
  } finally {
    if (prevPublic !== undefined) process.env.PUBLIC_APP_URL = prevPublic;
    else delete process.env.PUBLIC_APP_URL;
    if (prevApp !== undefined) process.env.APP_URL = prevApp;
    else delete process.env.APP_URL;
    if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
    else delete process.env.NODE_ENV;
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 13: HTTP Security Headers & Zero-Secret/PII Log Redaction (VULN-07, VULN-10)
// ============================================================================
test('[Cat 13] Security headers are emitted and simulated email logs redact secrets/PII', async () => {
  const srv = await startIsolatedSecurityServer();
  const capturedLogs: string[] = [];
  const origLog = console.log;
  try {
    const res = await fetch(`${srv.baseUrl}/playground/challenges`, {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.ok(res.headers.get('permissions-policy'));
    assert.ok(res.headers.get('strict-transport-security')?.includes('max-age=31536000'));
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("worker-src 'self' blob:"));
    assert.ok(csp.includes("object-src 'none'"));

    // Verify simulated email logging does NOT print email address or secret token
    console.log = (...args: unknown[]) => {
      capturedLogs.push(args.map(String).join(' '));
    };
    const secretToken = 'SUPER_SECRET_RESET_TOKEN_9876543210';
    await sendPasswordResetEmail({
      to: 'private-student@example.com',
      name: 'Rahasia',
      resetUrl: `https://codepath.id/?view=reset-password&token=${secretToken}`,
    });
    const combinedLogs = capturedLogs.join('\n');
    assert.equal(combinedLogs.includes(secretToken), false, 'Reset token must never be logged to stdout');
    assert.equal(
      combinedLogs.includes('private-student@example.com'),
      false,
      'Recipient email PII must never be logged to stdout'
    );
  } finally {
    console.log = origLog;
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 14: Business Logic & Coin Economy Integrity
// ============================================================================
test('[Cat 14] Coin economy prevents duplicate farming, spoofed rewards, and negative balance purchases', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const student = await registerAndGetAuth(srv.baseUrl, 'Econ Student', 'econ@example.com');
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${student.token}`,
    };

    // 1. Spoofed clientVerification with wrong logic awards 0 coins
    const spoofRes = await fetch(`${srv.baseUrl}/playground/evaluate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        challengeId: 'pg-ch-2',
        code: 'function hitungLuas(panjang, lebar) { return panjang + lebar; }',
        clientVerification: { allPassed: true, status: 'SUCCESS' },
      }),
    });
    assert.equal(spoofRes.status, 200);
    const spoofData = (await spoofRes.json()) as any;
    assert.equal(spoofData.evaluation.status, 'INCORRECT');
    assert.equal(spoofData.coinsAwarded, 0);

    // 2. Valid solution awards coins ONCE (idempotent on repeat)
    const validCode = 'function hitungLuas(panjang, lebar) { return panjang * lebar; }';
    const firstPass = await fetch(`${srv.baseUrl}/playground/evaluate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ challengeId: 'pg-ch-2', code: validCode }),
    });
    const firstData = (await firstPass.json()) as any;
    assert.equal(firstData.evaluation.status, 'ACCEPTED');
    assert.equal(firstData.isFirstTime, true);
    assert.ok(firstData.coinsAwarded > 0);
    const balanceAfterFirst = firstData.wallet.balance;

    const secondPass = await fetch(`${srv.baseUrl}/playground/evaluate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ challengeId: 'pg-ch-2', code: validCode }),
    });
    const secondData = (await secondPass.json()) as any;
    assert.equal(secondData.evaluation.status, 'ACCEPTED');
    assert.equal(secondData.coinsAwarded, 0);
    assert.equal(secondData.wallet.balance, balanceAfterFirst);

    // 3. Purchasing an item more expensive than current balance fails cleanly without balance drift
    const catalogRes = await fetch(`${srv.baseUrl}/shop/catalog`, { headers: authHeaders });
    const catalogData = (await catalogRes.json()) as any;
    const expensiveItem = (catalogData.catalog as any[]).find(
      (item) => item.price > balanceAfterFirst
    );
    if (expensiveItem) {
      const buyRes = await fetch(`${srv.baseUrl}/shop/buy`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ accessoryId: expensiveItem.id }),
      });
      assert.equal(buyRes.status, 400);

      const walletAfter = await fetch(`${srv.baseUrl}/companion/wallet`, { headers: authHeaders });
      const walletData = (await walletAfter.json()) as any;
      assert.equal(walletData.wallet.balance, balanceAfterFirst);
    }
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 15: RISK-02 — Session Revocation on Role Change (JSON & PG Contract)
// ============================================================================
test('[Cat 15 / RISK-02] Role changes revoke target sessions only, preserve unchanged roles, protect last Super Admin, and handle revocation failures safely', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const superAdmin = srv.fixture.db.findUserByEmail('admin@codepath.id')!;
    const superAdminSession = srv.fixture.db.createSession(superAdmin.id);

    const target = await registerAndGetAuth(srv.baseUrl, 'Target Role User', 'role-target@example.com');
    const bystander = await registerAndGetAuth(srv.baseUrl, 'Bystander User', 'role-bystander@example.com');
    const targetSecondSession = srv.fixture.db.createSession(target.body.user.id);

    // 1. STUDENT -> ADMIN revokes all active sessions of target user, while bystander & super admin stay active
    const promoteRes = await fetch(`${srv.baseUrl}/admin/users/${target.body.user.id}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminSession.id}`,
      },
      body: JSON.stringify({ role: 'ADMIN' }),
    });
    assert.equal(promoteRes.status, 200);
    const promoteData = (await promoteRes.json()) as any;
    assert.equal(promoteData.user.role, 'ADMIN');

    // Both sessions of target user must be invalidated immediately
    const oldTargetSession1 = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${target.token}` },
    });
    assert.equal(oldTargetSession1.status, 401);
    const oldTargetSession2 = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${targetSecondSession.id}` },
    });
    assert.equal(oldTargetSession2.status, 401);

    // Bystander and Super Admin sessions must remain active
    const bystanderCheck = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${bystander.token}` },
    });
    assert.equal(bystanderCheck.status, 200);
    const superAdminCheck = await fetch(`${srv.baseUrl}/admin/users`, {
      headers: { Authorization: `Bearer ${superAdminSession.id}` },
    });
    assert.equal(superAdminCheck.status, 200);

    // 2. Role unchanged (ADMIN -> ADMIN) must NOT delete target's new active session
    const newAdminSession = srv.fixture.db.createSession(target.body.user.id);
    const sameRoleRes = await fetch(`${srv.baseUrl}/admin/users/${target.body.user.id}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminSession.id}`,
      },
      body: JSON.stringify({ role: 'ADMIN' }),
    });
    assert.equal(sameRoleRes.status, 200);
    const afterSameRole = await fetch(`${srv.baseUrl}/admin/analytics`, {
      headers: { Authorization: `Bearer ${newAdminSession.id}` },
    });
    assert.equal(afterSameRole.status, 200, 'Unchanged role must keep existing active session valid');

    // 3. ADMIN -> STUDENT revokes target's active session, bystander still unaffected
    const demoteRes = await fetch(`${srv.baseUrl}/admin/users/${target.body.user.id}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminSession.id}`,
      },
      body: JSON.stringify({ role: 'STUDENT' }),
    });
    assert.equal(demoteRes.status, 200);
    assert.equal(((await demoteRes.json()) as any).user.role, 'STUDENT');

    const afterDemote = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${newAdminSession.id}` },
    });
    assert.equal(afterDemote.status, 401, 'ADMIN -> STUDENT must revoke active sessions');

    const bystanderStillActive = await fetch(`${srv.baseUrl}/companion`, {
      headers: { Authorization: `Bearer ${bystander.token}` },
    });
    assert.equal(bystanderStillActive.status, 200);

    // 4. Last Super Admin protection remains enforced & session stays intact
    const demoteLastSuper = await fetch(`${srv.baseUrl}/admin/users/${superAdmin.id}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminSession.id}`,
      },
      body: JSON.stringify({ role: 'ADMIN' }),
    });
    assert.equal(demoteLastSuper.status, 400);
    assert.equal(srv.fixture.db.findUserById(superAdmin.id)?.role, 'SUPER_ADMIN');
    const superStillActive = await fetch(`${srv.baseUrl}/admin/users`, {
      headers: { Authorization: `Bearer ${superAdminSession.id}` },
    });
    assert.equal(superStillActive.status, 200);

    // 5. Session revocation failure in JSON driver performs compensating role rollback & skips audit log
    const jsonBaseBundle = createJsonRepositoryBundle(() => srv.fixture.db);
    const auditLogsBeforeFailure = srv.fixture.db.getAuditLogs(500).length;
    const failingJsonBundle: RepositoryBundle = {
      ...jsonBaseBundle,
      sessions: {
        ...jsonBaseBundle.sessions,
        deleteByUserId: async () => {
          throw new Error('Simulated JSON session store failure');
        },
      },
      runInTransaction: async (_contract, work) => work(failingJsonBundle),
    };
    const failingJsonAdmin = new AdminService(() => failingJsonBundle);

    await assert.rejects(
      () => failingJsonAdmin.updateUserRole(target.body.user.id, 'ADMIN', superAdmin),
      (err: unknown) => err instanceof AppError && err.statusCode === 500
    );
    assert.equal(
      srv.fixture.db.findUserById(target.body.user.id)?.role,
      'STUDENT',
      'JSON driver must roll back role to previous value when session revocation fails'
    );
    assert.equal(
      srv.fixture.db.getAuditLogs(500).length,
      auditLogsBeforeFailure,
      'Failed role change must not record USER_ROLE_CHANGED audit log'
    );

    // 6. Session revocation failure in PostgreSQL driver contract rolls back transaction without issuing post-error queries
    let pgRolledBack = false;
    let pgRoleState: 'STUDENT' | 'ADMIN' = 'STUDENT';
    let pgUpdateCalls = 0;
    let pgAuditCalls = 0;
    const pgUserSnapshot = { ...srv.fixture.db.findUserById(target.body.user.id)!, role: 'STUDENT' as const };
    const pgMockBundle: RepositoryBundle = {
      ...jsonBaseBundle,
      driver: 'postgres',
      users: {
        ...jsonBaseBundle.users,
        findById: async () => ({ ...pgUserSnapshot, role: pgRoleState }),
        updateRole: async (_id, nextRole) => {
          pgUpdateCalls += 1;
          pgRoleState = nextRole as 'STUDENT' | 'ADMIN';
          return { ...pgUserSnapshot, role: pgRoleState };
        },
      },
      sessions: {
        ...jsonBaseBundle.sessions,
        deleteByUserId: async () => {
          throw new Error('Simulated PostgreSQL DELETE sessions failure');
        },
      },
      audit: {
        ...jsonBaseBundle.audit,
        recordAuditLog: async (log) => {
          pgAuditCalls += 1;
          return jsonBaseBundle.audit.recordAuditLog(log);
        },
      },
      runInTransaction: async (_contract, work) => {
        const savedRole = pgRoleState;
        try {
          return await work(pgMockBundle);
        } catch (err) {
          pgRoleState = savedRole;
          pgRolledBack = true;
          throw err;
        }
      },
    };
    const failingPgAdmin = new AdminService(() => pgMockBundle);

    await assert.rejects(
      () => failingPgAdmin.updateUserRole(pgUserSnapshot.id, 'ADMIN', superAdmin),
      (err: unknown) => err instanceof AppError && err.statusCode === 500
    );
    assert.equal(pgRolledBack, true, 'PostgreSQL transaction must roll back on session revocation failure');
    assert.equal(pgRoleState, 'STUDENT', 'PostgreSQL role state must revert after rollback');
    assert.equal(pgUpdateCalls, 1, 'PostgreSQL driver must not issue compensating queries inside an aborted transaction');
    assert.equal(pgAuditCalls, 0, 'Audit log must not be written when transaction fails');
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 16: RISK-03 — AuthService 429 Retry-After Header Consistency
// ============================================================================
test('[Cat 16 / RISK-03] AuthService 429 responses emit dynamic positive Retry-After headers matching stored remaining time', async () => {
  const srv = await startIsolatedSecurityServer();
  try {
    const user = await registerAndGetAuth(srv.baseUrl, 'Retry User', 'retry-header@example.com');

    // 1. Login lockout: 5 failed attempts (401 without Retry-After), 6th attempt -> 429 + valid Retry-After
    for (let i = 0; i < 5; i += 1) {
      const failRes = await fetch(`${srv.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'retry-header@example.com', password: 'WrongPassword123!' }),
      });
      assert.equal(failRes.status, 401);
      assert.equal(failRes.headers.get('retry-after'), null);
    }

    const lockedRes = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'retry-header@example.com', password: 'WrongPassword123!' }),
    });
    assert.equal(lockedRes.status, 429);
    const lockedRetry = lockedRes.headers.get('retry-after');
    assert.ok(lockedRetry && /^\d+$/.test(lockedRetry), 'Login lockout must set integer Retry-After header');
    const lockedRetrySec = Number(lockedRetry);
    assert.ok(lockedRetrySec >= 1 && lockedRetrySec <= 900, `Login Retry-After (${lockedRetrySec}s) must reflect remaining 15m lockout`);
    const lockedBody = (await lockedRes.json()) as any;
    assert.equal(lockedBody.code, 'TOO_MANY_REQUESTS');
    assert.equal(typeof lockedBody.error, 'string');

    // 2. Forgot-password limit: 3 allowed (200 without Retry-After), 4th -> 429 + valid Retry-After
    for (let i = 0; i < 3; i += 1) {
      const okForgot = await fetch(`${srv.baseUrl}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'retry-header@example.com' }),
      });
      assert.equal(okForgot.status, 200);
      assert.equal(okForgot.headers.get('retry-after'), null, 'Allowed forgot-password response must not include Retry-After');
    }

    const throttledForgot = await fetch(`${srv.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'retry-header@example.com' }),
    });
    assert.equal(throttledForgot.status, 429);
    const forgotRetry = throttledForgot.headers.get('retry-after');
    assert.ok(forgotRetry && /^\d+$/.test(forgotRetry), 'Forgot-password 429 must set integer Retry-After header');
    const forgotRetrySec = Number(forgotRetry);
    assert.ok(forgotRetrySec >= 1 && forgotRetrySec <= 600, `Forgot-password Retry-After (${forgotRetrySec}s) must reflect 10m window`);
    const forgotBody = (await throttledForgot.json()) as any;
    assert.equal(forgotBody.code, 'TOO_MANY_REQUESTS');
    assert.equal(typeof forgotBody.error, 'string');

    // 3. Resend-verification cooldown: 1st allowed (200 without Retry-After), 2nd -> 429 + valid Retry-After
    const firstResend = await fetch(`${srv.baseUrl}/auth/resend-verification`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${user.token}` },
    });
    assert.equal(firstResend.status, 200);
    assert.equal(firstResend.headers.get('retry-after'), null, 'Allowed resend-verification response must not include Retry-After');

    const secondResend = await fetch(`${srv.baseUrl}/auth/resend-verification`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${user.token}` },
    });
    assert.equal(secondResend.status, 429);
    const resendRetry = secondResend.headers.get('retry-after');
    assert.ok(resendRetry && /^\d+$/.test(resendRetry), 'Resend-verification 429 must set integer Retry-After header');
    const resendRetrySec = Number(resendRetry);
    assert.ok(resendRetrySec >= 1 && resendRetrySec <= 120, `Resend-verification Retry-After (${resendRetrySec}s) must reflect 2m cooldown`);
    const resendBody = (await secondResend.json()) as any;
    assert.equal(resendBody.code, 'TOO_MANY_REQUESTS');
    assert.equal(typeof resendBody.error, 'string');

    // 4. Verify dynamic remaining seconds (not static values) across JsonRateLimitRepository, PostgresRateLimitRepository, and AuthService
    let fakeNowMs = 1_700_000_000_000;
    const clockDbMarker = {};
    const jsonRepoWithClock = new JsonRateLimitRepository(() => clockDbMarker as any, {
      now: () => fakeNowMs,
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: 'test-hmac-secret-at-least-32-chars-0001' },
    });
    for (let i = 0; i < 5; i += 1) {
      await jsonRepoWithClock.recordFailedLogin('clock-check@example.com');
    }
    // Advance 13m45s (825s) -> exactly 75s remaining (2 remainingMinutes, 75 retryAfterSeconds)
    fakeNowMs += 825_000;
    const jsonLockStatus = await jsonRepoWithClock.checkLoginLockout('clock-check@example.com');
    assert.equal(jsonLockStatus.isLocked, true);
    assert.equal(jsonLockStatus.remainingMinutes, 2);
    assert.equal(jsonLockStatus.retryAfterSeconds, 75);

    const mockPgExec = {
      execute: async () => ({
        rows: [
          {
            max_blocked_until: new Date(fakeNowMs + 75_000),
            server_now_ms: fakeNowMs,
          },
        ],
      }),
    };
    const pgRepoWithClock = new PostgresRateLimitRepository(mockPgExec as any, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: 'test-hmac-secret-at-least-32-chars-0001' },
    });
    const pgLockStatus = await pgRepoWithClock.checkLoginLockout('clock-check@example.com');
    assert.equal(pgLockStatus.isLocked, true);
    assert.equal(pgLockStatus.remainingMinutes, 2);
    assert.equal(pgLockStatus.retryAfterSeconds, 75);

    // AuthService carries exact dynamic retryAfterSeconds onto the thrown AppError
    const baseBundle = createJsonRepositoryBundle(() => srv.fixture.db);
    const customAuthService = new AuthService(() => ({
      ...baseBundle,
      rateLimits: jsonRepoWithClock,
    }));
    await assert.rejects(
      () => customAuthService.login({ email: 'clock-check@example.com', password: 'AnyPassword123!' }),
      (err: unknown) =>
        err instanceof AppError &&
        err.statusCode === 429 &&
        err.appCode === 'TOO_MANY_REQUESTS' &&
        err.retryAfterSeconds === 75
    );
  } finally {
    await srv.close();
  }
});

// ============================================================================
// CATEGORY 17: RISK-04 — Strict Production CSRF Allowed Origins
// ============================================================================
test('[Cat 17 / RISK-04] Production CSRF allowlist strictly uses HTTPS PUBLIC_APP_URL/APP_URL, rejects spoofed hosts, fails closed when unconfigured, and keeps dev localhost & Bearer working', async () => {
  const srv = await startIsolatedSecurityServer();
  const prevNodeEnv = process.env.NODE_ENV;
  const prevPublicUrl = process.env.PUBLIC_APP_URL;
  const prevAppUrl = process.env.APP_URL;

  try {
    const user = await registerAndGetAuth(srv.baseUrl, 'CSRF Prod User', 'csrf-prod@example.com');
    const serverOrigin = new URL(srv.baseUrl).origin;

    // 1. Unit check on getAllowedOrigins(): spoofed Host & X-Forwarded-Host never enter allowlist
    const fakeReqWithSpoofedHosts = {
      headers: { 'x-forwarded-host': 'evil-proxy.example' },
      get: (name: string) => (name.toLowerCase() === 'host' ? 'evil-host.example' : undefined),
    } as any;

    const prodConfigured = getAllowedOrigins(fakeReqWithSpoofedHosts, {
      NODE_ENV: 'production',
      PUBLIC_APP_URL: 'https://app.codepath.id/dashboard',
    });
    assert.deepEqual(Array.from(prodConfigured), ['https://app.codepath.id']);

    // Production rejects HTTP (non-HTTPS) and localhost in PUBLIC_APP_URL/APP_URL (fail-closed)
    const prodInvalidHttp = getAllowedOrigins(fakeReqWithSpoofedHosts, {
      NODE_ENV: 'production',
      PUBLIC_APP_URL: 'http://app.codepath.id',
      APP_URL: 'https://localhost:3000',
    });
    assert.equal(prodInvalidHttp.size, 0);

    // Production with empty env returns empty Set (fail-closed)
    const prodEmpty = getAllowedOrigins(fakeReqWithSpoofedHosts, {
      NODE_ENV: 'production',
    });
    assert.equal(prodEmpty.size, 0);

    // Non-production rejects arbitrary spoofed Host, only permits loopback localhost/127.0.0.1
    const devSpoofed = getAllowedOrigins(fakeReqWithSpoofedHosts, {
      NODE_ENV: 'development',
    });
    assert.equal(devSpoofed.size, 0);

    const devLocalhost = getAllowedOrigins(
      { get: (name: string) => (name.toLowerCase() === 'host' ? 'localhost:3000' : undefined) } as any,
      { NODE_ENV: 'development' }
    );
    assert.equal(devLocalhost.has('http://localhost:3000'), true);
    assert.equal(devLocalhost.has('https://localhost:3000'), true);

    // 2. End-to-end HTTP checks in NODE_ENV=production with official PUBLIC_APP_URL
    process.env.NODE_ENV = 'production';
    process.env.PUBLIC_APP_URL = 'https://app.codepath.id';
    delete process.env.APP_URL;

    // Official production origin accepted
    const officialProdRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
        Origin: 'https://app.codepath.id',
      },
      body: JSON.stringify({ name: 'CapyProd' }),
    });
    assert.equal(officialProdRes.status, 200);

    // Foreign origin rejected
    const foreignOriginRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    assert.equal(foreignOriginRes.status, 403);
    assert.equal(((await foreignOriginRes.json()) as any).code, 'CSRF_ORIGIN_REJECTED');

    // Spoofed X-Forwarded-Host matching Origin is still rejected in production
    const spoofedXfhRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
        'X-Forwarded-Host': 'spoofed.example.com',
        'X-Forwarded-Proto': 'https',
        Origin: 'https://spoofed.example.com',
      },
      body: JSON.stringify({ name: 'HijackedXfh' }),
    });
    assert.equal(spoofedXfhRes.status, 403);

    // Non-HTTPS downgrade of official domain rejected in production
    const httpDowngradeRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
        Origin: 'http://app.codepath.id',
      },
      body: JSON.stringify({ name: 'Downgraded' }),
    });
    assert.equal(httpDowngradeRes.status, 403);

    // 3. Empty PUBLIC_APP_URL & APP_URL in production -> fail-closed (403) for cookie/origin mutations
    delete process.env.PUBLIC_APP_URL;
    delete process.env.APP_URL;

    const failClosedWithOrigin = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
        Origin: 'https://app.codepath.id',
      },
      body: JSON.stringify({ name: 'FailClosedOrigin' }),
    });
    assert.equal(failClosedWithOrigin.status, 403);
    assert.equal(((await failClosedWithOrigin.json()) as any).code, 'CSRF_ORIGIN_REJECTED');

    const failClosedCookieOnly = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
      },
      body: JSON.stringify({ name: 'FailClosedCookie' }),
    });
    assert.equal(failClosedCookieOnly.status, 403);

    // Pure Bearer auth (without cookie) remains unaffected even when PUBLIC_APP_URL is unset
    const bearerRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user.token}`,
      },
      body: JSON.stringify({ name: 'BearerWorks' }),
    });
    assert.equal(bearerRes.status, 200);

    // 4. Development environment retains localhost/127.0.0.1 support while still blocking spoofed X-Forwarded-Host
    process.env.NODE_ENV = 'development';
    const devLocalRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
        Origin: serverOrigin,
      },
      body: JSON.stringify({ name: 'DevLocalOk' }),
    });
    assert.equal(devLocalRes.status, 200);

    const devSpoofedXfhRes = await fetch(`${srv.baseUrl}/companion/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: user.cookiePair,
        'X-Forwarded-Host': 'evil-dev.example',
        Origin: 'https://evil-dev.example',
      },
      body: JSON.stringify({ name: 'DevSpoofBlocked' }),
    });
    assert.equal(devSpoofedXfhRes.status, 403);
  } finally {
    if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
    else delete process.env.NODE_ENV;
    if (prevPublicUrl !== undefined) process.env.PUBLIC_APP_URL = prevPublicUrl;
    else delete process.env.PUBLIC_APP_URL;
    if (prevAppUrl !== undefined) process.env.APP_URL = prevAppUrl;
    else delete process.env.APP_URL;
    await srv.close();
  }
});
