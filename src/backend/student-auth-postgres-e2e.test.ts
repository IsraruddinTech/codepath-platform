import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import { drizzle } from 'drizzle-orm/pglite';
import express from 'express';
import * as schema from '../db/schema';
import { createApiRouter } from './api';
import { createPostgresRepositoryBundle } from './repositories/postgres';
import type { PgExecutor } from './repositories/postgres/mappers';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'drizzle', 'migrations');
const TEST_HMAC_SECRET = 'pglite-isolated-student-auth-e2e-hmac-secret-2026-32bytes';

async function applySqlMigration(pg: PGlite, filename: string): Promise<void> {
  const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf-8');
  const statements = raw
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    await pg.exec(stmt);
  }
}

async function startServerWithPgRepos(
  pg: PGlite
): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
  repos: ReturnType<typeof createPostgresRepositoryBundle>;
}> {
  const prevSecret = process.env.AUTH_RATE_LIMIT_HMAC_SECRET;
  process.env.AUTH_RATE_LIMIT_HMAC_SECRET = TEST_HMAC_SECRET;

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
    throw new Error('Failed to bind PGlite E2E test HTTP server.');
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    repos,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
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

describe('Isolated Real-PostgreSQL (PGlite) STUDENT/ADMIN/SUPER_ADMIN Auth & Dashboard E2E', () => {
  test('Pre-0003 schema fails closed (503 RATE_LIMIT_UNAVAILABLE) for STUDENT login & register; Post-0003 passes full PostgreSQL lifecycle & RBAC', async () => {
    const pg = new PGlite();

    try {
      // 1. Apply exact Neon staging schema (Migrations 0000, 0001, 0002 — WITHOUT 0003)
      await applySqlMigration(pg, '0000_volatile_silver_fox.sql');
      await applySqlMigration(pg, '0001_lean_starbolt.sql');
      await applySqlMigration(pg, '0002_mushy_iron_patriot.sql');

      const { baseUrl, close, repos } = await startServerWithPgRepos(pg);
      try {
        // Seed SUPER_ADMIN, ADMIN, and INACTIVE STUDENT directly in isolated PGlite
        const superAdminPass = 'SuperAdminPg#2026!';
        const adminPass = 'AdminPg#2026!';
        const inactivePass = 'InactivePg#2026!';

        await repos.users.create({
          name: 'Super Admin PG',
          email: 'admin@codepath.id',
          passwordHash: await bcrypt.hash(superAdminPass, 10),
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
          emailVerified: true,
        });

        await repos.users.create({
          name: 'Admin PG',
          email: 'editor@codepath.id',
          passwordHash: await bcrypt.hash(adminPass, 10),
          role: 'ADMIN',
          status: 'ACTIVE',
          emailVerified: true,
        });

        const inactiveStudent = await repos.users.create({
          name: 'Inactive Student PG',
          email: 'inactive.student@codepath.id',
          passwordHash: await bcrypt.hash(inactivePass, 10),
          role: 'STUDENT',
          status: 'INACTIVE',
          emailVerified: true,
        });

        // --- A. Pre-Migration 0003 exact reproduction (matches live Neon staging) ---
        const preLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({ email: 'admin@codepath.id', password: superAdminPass }),
        });
        assert.equal(preLogin.status, 503);
        const preLoginJson = (await preLogin.json()) as { code?: string };
        assert.equal(preLoginJson.code, 'RATE_LIMIT_UNAVAILABLE');

        const preRegister = await fetch(`${baseUrl}/api/v1/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({
            name: 'Siswa Baru',
            email: 'siswa.baru@codepath.id',
            password: 'StudentPassword#2026',
            confirmPassword: 'StudentPassword#2026',
          }),
        });
        assert.equal(preRegister.status, 503);
        const preRegisterJson = (await preRegister.json()) as { code?: string };
        assert.equal(preRegisterJson.code, 'RATE_LIMIT_UNAVAILABLE');

        // --- B. Apply Migration 0003 strictly inside isolated in-memory PGlite ---
        await applySqlMigration(pg, '0003_shared_ip_rate_limits.sql');

        // 1. Public STUDENT registration with role spoofing attempt -> forced to STUDENT
        const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({
            name: 'Budi Siswa',
            email: 'budi.siswa@codepath.id',
            password: 'StudentPassword#2026',
            confirmPassword: 'StudentPassword#2026',
            role: 'SUPER_ADMIN',
          }),
        });
        assert.equal(regRes.status, 201);
        const regBody = (await regRes.json()) as {
          success: boolean;
          user: { id: string; email: string; role: string; status: string; passwordHash?: string };
          token: string;
        };
        assert.equal(regBody.success, true);
        assert.equal(regBody.user.role, 'STUDENT', 'Public register must enforce STUDENT role');
        assert.equal(regBody.user.status, 'ACTIVE');
        assert.equal(regBody.user.passwordHash, undefined, 'passwordHash must never leak');
        const regSetCookie = getSetCookieRaw(regRes);
        assert.match(regSetCookie, /HttpOnly/i);
        assert.match(regSetCookie, /SameSite=Lax/i);

        // 2. Valid STUDENT login (case-insensitive & trimmed email)
        const studentLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({
            email: '  BUDI.SISWA@CODEPATH.ID  ',
            password: 'StudentPassword#2026',
          }),
        });
        assert.equal(studentLoginRes.status, 200);
        const studentLoginBody = (await studentLoginRes.json()) as {
          success: boolean;
          user: { id: string; email: string; role: string; passwordHash?: string };
          token: string;
        };
        assert.equal(studentLoginBody.success, true);
        assert.equal(studentLoginBody.user.role, 'STUDENT');
        assert.equal(studentLoginBody.user.email, 'budi.siswa@codepath.id');
        assert.equal(studentLoginBody.user.passwordHash, undefined);
        const studentCookie = getSessionCookiePair(studentLoginRes);
        assert.ok(studentCookie.startsWith('codepath_session='));

        // 3. Session persistence via /api/v1/auth/me (page refresh)
        const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
          headers: { Cookie: studentCookie },
        });
        assert.equal(meRes.status, 200);
        const meBody = (await meRes.json()) as { success: boolean; user: { id: string; role: string } | null };
        assert.equal(meBody.success, true);
        assert.equal(meBody.user?.id, studentLoginBody.user.id);
        assert.equal(meBody.user?.role, 'STUDENT');

        // 4. All StudentDashboard & Navbar & CompanionContext PostgreSQL endpoints for STUDENT
        const studentEndpoints = [
          '/api/v1/learning-paths',
          '/api/v1/progress/me',
          '/api/v1/submissions/me',
          '/api/v1/badges/me',
          '/api/v1/companion',
          '/api/v1/companion/wallet',
          '/api/v1/shop/catalog',
        ];
        for (const ep of studentEndpoints) {
          const epRes = await fetch(`${baseUrl}${ep}`, {
            headers: { Cookie: studentCookie },
          });
          assert.equal(epRes.status, 200, `Expected 200 for STUDENT endpoint ${ep}, got ${epRes.status}`);
        }

        // 5. RBAC: STUDENT denied on all Admin & Super Admin endpoints (403)
        const adminEndpoints = [
          '/api/v1/admin/users',
          '/api/v1/admin/analytics',
          '/api/v1/admin/invitations',
          '/api/v1/admin/audit-logs',
          '/api/v1/admin/user-activities',
        ];
        for (const ep of adminEndpoints) {
          const epRes = await fetch(`${baseUrl}${ep}`, {
            headers: { Cookie: studentCookie },
          });
          assert.equal(epRes.status, 403, `Expected 403 for STUDENT accessing ${ep}`);
        }

        // 6. CSRF rejection when STUDENT session cookie is paired with untrusted Origin
        const csrfRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
          method: 'POST',
          headers: { Cookie: studentCookie, Origin: 'https://evil.example' },
        });
        assert.equal(csrfRes.status, 403);
        const csrfBody = (await csrfRes.json()) as { code?: string };
        assert.equal(csrfBody.code, 'CSRF_ORIGIN_REJECTED');

        // 7. Logout revokes session in PostgreSQL and clears cookie
        const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
          method: 'POST',
          headers: { Cookie: studentCookie, Origin: baseUrl },
        });
        assert.equal(logoutRes.status, 200);
        const afterLogoutMe = await fetch(`${baseUrl}/api/v1/auth/me`, {
          headers: { Cookie: studentCookie },
        });
        const afterLogoutBody = (await afterLogoutMe.json()) as { user: unknown };
        assert.equal(afterLogoutBody.user, null, 'Revoked session must not authenticate after logout');

        // 8. Wrong password (401) & Unregistered email (401)
        const wrongPassRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({ email: 'budi.siswa@codepath.id', password: 'WrongPassword#999' }),
        });
        assert.equal(wrongPassRes.status, 401);

        const unknownEmailRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({ email: 'tidak.terdaftar@codepath.id', password: 'AnyPassword#123' }),
        });
        assert.equal(unknownEmailRes.status, 401);

        // 9. INACTIVE STUDENT blocked (403)
        const inactiveRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({ email: inactiveStudent.email, password: inactivePass }),
        });
        assert.equal(inactiveRes.status, 403);

        // 10. ADMIN login (200) + RBAC (allowed /admin/analytics, denied /admin/audit-logs)
        const adminLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({ email: 'editor@codepath.id', password: adminPass }),
        });
        assert.equal(adminLoginRes.status, 200);
        const adminCookie = getSessionCookiePair(adminLoginRes);
        const adminAnalyticsRes = await fetch(`${baseUrl}/api/v1/admin/analytics`, {
          headers: { Cookie: adminCookie },
        });
        assert.equal(adminAnalyticsRes.status, 200);
        const adminAuditRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
          headers: { Cookie: adminCookie },
        });
        assert.equal(adminAuditRes.status, 403);

        // 11. SUPER_ADMIN login (200) + full access
        const saLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({ email: 'admin@codepath.id', password: superAdminPass }),
        });
        assert.equal(saLoginRes.status, 200);
        const saCookie = getSessionCookiePair(saLoginRes);
        const saUsersRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
          headers: { Cookie: saCookie },
        });
        assert.equal(saUsersRes.status, 200);
        const saActivitiesRes = await fetch(`${baseUrl}/api/v1/admin/user-activities`, {
          headers: { Cookie: saCookie },
        });
        assert.equal(saActivitiesRes.status, 200);
        const saActivities = (await saActivitiesRes.json()) as {
          activities?: Array<{ activity: string }>;
          items?: Array<{ activity: string }>;
        };
        const activityRows = saActivities.activities ?? saActivities.items ?? [];
        const recordedTypes = new Set(activityRows.map((i) => i.activity));
        assert.ok(recordedTypes.has('REGISTER_SUCCESS'));
        assert.ok(recordedTypes.has('LOGIN_SUCCESS'));
        assert.ok(recordedTypes.has('LOGIN_FAILED'));
        assert.ok(recordedTypes.has('LOGOUT'));

        // 12. Real PostgreSQL account lockout rate limiting (5 failures -> 6th returns 429)
        for (let i = 0; i < 5; i += 1) {
          const failRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: baseUrl },
            body: JSON.stringify({ email: 'lockout.target@codepath.id', password: 'BadPassword#1' }),
          });
          assert.equal(failRes.status, 401);
        }
        const lockedRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({ email: 'lockout.target@codepath.id', password: 'BadPassword#1' }),
        });
        assert.equal(lockedRes.status, 429);
        assert.ok(lockedRes.headers.get('retry-after'), '429 response must include Retry-After header');
      } finally {
        await close();
      }
    } finally {
      await pg.close();
    }
  });
});
