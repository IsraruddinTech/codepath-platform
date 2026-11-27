import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createApiRouter, getAppBaseUrl } from './api';
import { createExpressApp } from './app';
import { createTestDatabase, resetActiveDatabase, setActiveDatabase } from './db';
import { classifyDatabaseError } from './infrastructure/error-classifier';
import { getActiveDriver } from './infrastructure/repository-factory';
import {
  getAllowedOrigins,
  parseVercelHostOrigin,
} from './infrastructure/security-middleware';
import {
  resetStructuredLogSink,
  setStructuredLogSink,
} from './infrastructure/structured-logger';
import { createJsonRepositoryBundle } from './repositories/json';
import { resetAuthRateLimiters } from './services/auth.service';
import vercelHandler, { resetVercelHandlerAppCache } from './vercel-handler';
import { ApiError } from '../lib/api-client';
import { mapAuthErrorMessage } from '../lib/auth-ui-utils';

function extractCookiePair(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(/codepath_session=([^;]+)/);
  return match ? `codepath_session=${match[1]}` : '';
}

async function startHandlerServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void
) {
  const server = http.createServer(handler);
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

describe('Vercel Production Login Readiness & Error Handling', () => {
  test('1. vercel.json routes /api, /api/*, /healthz, /readyz to /api/index and SPA fallback never intercepts API routes', () => {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf-8');
    const config = JSON.parse(raw) as {
      framework?: string;
      outputDirectory?: string;
      buildCommand?: string;
      rewrites?: Array<{ source: string; destination: string }>;
    };

    assert.equal(config.framework, 'vite');
    assert.equal(config.outputDirectory, 'dist');
    assert.equal(config.buildCommand, 'npm run build');
    assert.ok(Array.isArray(config.rewrites));
    assert.ok(
      config.rewrites.some((r) => r.source === '/api' && r.destination === '/api/index'),
      'vercel.json must rewrite exact /api to /api/index serverless function'
    );
    assert.ok(
      config.rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api/index'),
      'vercel.json must rewrite /api/(.*) to /api/index serverless function'
    );
    assert.ok(
      config.rewrites.some((r) => r.source === '/healthz' && r.destination === '/api/index'),
      'vercel.json must rewrite /healthz to /api/index'
    );
    assert.ok(
      config.rewrites.some((r) => r.source === '/readyz' && r.destination === '/api/index'),
      'vercel.json must rewrite /readyz to /api/index'
    );

    const apiIndex = config.rewrites.findIndex((r) => r.source === '/api/(.*)');
    const spaIndex = config.rewrites.findIndex((r) => r.destination === '/index.html');
    assert.ok(spaIndex > apiIndex && apiIndex >= 0, 'SPA fallback rewrite must come after API rewrites');

    const spaRegex = new RegExp(`^${config.rewrites[spaIndex].source}$`);
    assert.equal(spaRegex.test('/api/v1/health'), false, 'SPA rewrite must not match /api/v1/health');
    assert.equal(spaRegex.test('/api/v1/auth/login'), false, 'SPA rewrite must not match /api/v1/auth/login');
    assert.equal(spaRegex.test('/api/v1/auth/register'), false, 'SPA rewrite must not match /api/v1/auth/register');
    assert.equal(spaRegex.test('/healthz'), false, 'SPA rewrite must not match /healthz');
    assert.equal(spaRegex.test('/readyz'), false, 'SPA rewrite must not match /readyz');
    assert.equal(spaRegex.test('/dashboard'), true, 'SPA rewrite must match frontend deep-link /dashboard');
    assert.equal(spaRegex.test('/tracks/web-dev'), true, 'SPA rewrite must match frontend deep-link /tracks/web-dev');
  });

  test('2. Vercel CSRF origin allowlist trusts Vercel HTTPS host env vars and stays fail-closed for untrusted origins', () => {
    assert.equal(
      parseVercelHostOrigin('codepath-prod.vercel.app'),
      'https://codepath-prod.vercel.app'
    );
    assert.equal(parseVercelHostOrigin('localhost:3000'), null);
    assert.equal(parseVercelHostOrigin('*.vercel.app'), null);
    assert.equal(parseVercelHostOrigin('https://evil.com/path'), null);

    const vercelOrigins = getAllowedOrigins(undefined, {
      NODE_ENV: 'production',
      VERCEL: '1',
      VERCEL_PROJECT_PRODUCTION_URL: 'codepath.vercel.app',
      VERCEL_URL: 'codepath-git-main-team.vercel.app',
    });
    assert.equal(vercelOrigins.has('https://codepath.vercel.app'), true);
    assert.equal(vercelOrigins.has('https://codepath-git-main-team.vercel.app'), true);
    assert.equal(vercelOrigins.has('https://evil.example.com'), false);

    // Without VERCEL=1, Vercel host env vars are ignored and empty production config stays fail-closed
    const nonVercelProd = getAllowedOrigins(undefined, {
      NODE_ENV: 'production',
      VERCEL_URL: 'codepath.vercel.app',
    });
    assert.equal(nonVercelProd.size, 0);

    // getAppBaseUrl falls back to Vercel production host in production when PUBLIC_APP_URL is unset
    const prevEnv = {
      NODE_ENV: process.env.NODE_ENV,
      VERCEL: process.env.VERCEL,
      VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
      PUBLIC_APP_URL: process.env.PUBLIC_APP_URL,
      APP_URL: process.env.APP_URL,
    };
    try {
      process.env.NODE_ENV = 'production';
      process.env.VERCEL = '1';
      process.env.VERCEL_PROJECT_PRODUCTION_URL = 'codepath.vercel.app';
      delete process.env.PUBLIC_APP_URL;
      delete process.env.APP_URL;
      assert.equal(getAppBaseUrl(), 'https://codepath.vercel.app');
    } finally {
      for (const [key, val] of Object.entries(prevEnv)) {
        if (val === undefined) delete process.env[key];
        else process.env[key] = val;
      }
    }
  });

  test('3. getActiveDriver selects postgres automatically on Vercel when DATABASE_URL is configured and CODEPATH_DB_DRIVER is unset', () => {
    assert.equal(
      getActiveDriver({
        VERCEL: '1',
        DATABASE_URL: 'postgres://user:pass@host.neon.tech/db',
      }),
      'postgres'
    );
    // Local/test default remains json when VERCEL is not set
    assert.equal(
      getActiveDriver({
        DATABASE_URL: 'postgres://user:pass@host.neon.tech/db',
      }),
      'json'
    );
    // Explicit override is always respected
    assert.equal(
      getActiveDriver({
        VERCEL: '1',
        CODEPATH_DB_DRIVER: 'json',
        DATABASE_URL: 'postgres://user:pass@host.neon.tech/db',
      }),
      'json'
    );
  });

  test('4. Shared Express app handles end-to-end login, HttpOnly cookie session, /auth/me, CSRF on Vercel origin, and logout', async () => {
    const fixture = createTestDatabase();
    const prevEnv = {
      NODE_ENV: process.env.NODE_ENV,
      VERCEL: process.env.VERCEL,
      VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    };
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    resetVercelHandlerAppCache();

    const repos = createJsonRepositoryBundle(() => fixture.db);
    const app = createExpressApp({
      apiRouter: createApiRouter({ getRepositories: () => repos }),
      getDriver: () => 'json',
    });
    const srv = await startHandlerServer(app);

    try {
      process.env.NODE_ENV = 'production';
      process.env.VERCEL = '1';
      process.env.VERCEL_PROJECT_PRODUCTION_URL = 'codepath-live.vercel.app';

      // Register a fresh student in isolated test DB
      const regRes = await fetch(`${srv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://codepath-live.vercel.app',
          'X-Forwarded-Proto': 'https',
        },
        body: JSON.stringify({
          name: 'Rara Tester',
          email: 'rara.vercel@example.com',
          password: 'PasswordKuat123!',
          confirmPassword: 'PasswordKuat123!',
          agreeTerms: true,
        }),
      });
      assert.equal(regRes.status, 201);

      // Validation error -> 400 JSON
      const emptyRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://codepath-live.vercel.app',
          'X-Forwarded-Proto': 'https',
        },
        body: JSON.stringify({ email: '', password: '' }),
      });
      assert.equal(emptyRes.status, 400);
      const emptyBody = (await emptyRes.json()) as { error?: string };
      assert.match(emptyBody.error || '', /wajib diisi/i);

      // Wrong password -> 401 JSON
      const wrongRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://codepath-live.vercel.app',
          'X-Forwarded-Proto': 'https',
        },
        body: JSON.stringify({
          email: 'rara.vercel@example.com',
          password: 'WrongPassword999!',
        }),
      });
      assert.equal(wrongRes.status, 401);
      const wrongBody = (await wrongRes.json()) as { error?: string };
      assert.match(wrongBody.error || '', /tidak sesuai/i);

      // Cross-site evil origin -> 403 CSRF_ORIGIN_REJECTED
      const evilRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://attacker.evil.example',
          'X-Forwarded-Proto': 'https',
        },
        body: JSON.stringify({
          email: 'rara.vercel@example.com',
          password: 'PasswordKuat123!',
        }),
      });
      assert.equal(evilRes.status, 403);
      const evilBody = (await evilRes.json()) as { code?: string };
      assert.equal(evilBody.code, 'CSRF_ORIGIN_REJECTED');

      // Valid login from trusted Vercel HTTPS origin -> 200 JSON + Secure HttpOnly SameSite=Lax Path=/ cookie
      const loginRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://codepath-live.vercel.app',
          'X-Forwarded-Proto': 'https',
        },
        body: JSON.stringify({
          email: 'rara.vercel@example.com',
          password: 'PasswordKuat123!',
        }),
      });
      assert.equal(loginRes.status, 200);
      const setCookie = loginRes.headers.get('set-cookie') || '';
      assert.match(setCookie, /codepath_session=/);
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /SameSite=Lax/i);
      assert.match(setCookie, /Secure/i);
      assert.match(setCookie, /Path=\//i);

      const cookiePair = extractCookiePair(loginRes);
      assert.ok(cookiePair.startsWith('codepath_session='));

      // /api/v1/auth/me recognizes logged-in session via cookie
      const meRes = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: cookiePair },
      });
      assert.equal(meRes.status, 200);
      const meBody = (await meRes.json()) as { user?: { email?: string; role?: string } | null };
      assert.equal(meBody.user?.email, 'rara.vercel@example.com');
      assert.equal(meBody.user?.role, 'STUDENT');

      // Logout revokes session & clears cookie
      const logoutRes = await fetch(`${srv.baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: cookiePair,
          Origin: 'https://codepath-live.vercel.app',
          'X-Forwarded-Proto': 'https',
        },
      });
      assert.equal(logoutRes.status, 200);

      const meAfterLogout = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: cookiePair },
      });
      const meAfterBody = (await meAfterLogout.json()) as { user?: unknown };
      assert.equal(meAfterBody.user, null);
    } finally {
      await srv.close();
      for (const [key, val] of Object.entries(prevEnv)) {
        if (val === undefined) delete process.env[key];
        else process.env[key] = val;
      }
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('5. Database/EROFS/config errors classify as 503 DATABASE_UNAVAILABLE and emit sanitized logs without secrets', async () => {
    const erofsErr = Object.assign(new Error('EROFS: read-only file system, open data/database.json'), {
      code: 'EROFS',
    });
    const classifiedErofs = classifyDatabaseError(erofsErr);
    assert.equal(classifiedErofs?.statusCode, 503);
    assert.equal(classifiedErofs?.appCode, 'DATABASE_UNAVAILABLE');

    const missingDbUrlErr = new Error(
      '[Repository Factory] CODEPATH_DB_DRIVER=postgres aktif tetapi DATABASE_URL tidak dikonfigurasi.'
    );
    const classifiedDb = classifyDatabaseError(missingDbUrlErr);
    assert.equal(classifiedDb?.statusCode, 503);
    assert.equal(classifiedDb?.appCode, 'DATABASE_UNAVAILABLE');

    // Verify structured API error log redacts PostgreSQL credentials and never exposes passwords
    const captured: string[] = [];
    setStructuredLogSink((_sev, line) => captured.push(line));
    const apiErrApp = createExpressApp({
      apiRouter: createApiRouter({
        getRepositories: () => {
          throw new Error(
            'connect ECONNREFUSED postgres://admin:SuperSecretPass99@db.neon.tech/codepath'
          );
        },
      }),
    });
    const srv = await startHandlerServer(apiErrApp);
    try {
      const res = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'user@example.com', password: 'MyRawPassword123!' }),
      });
      assert.equal(res.status, 503);
      const body = (await res.json()) as { error?: string; code?: string };
      assert.equal(body.code, 'RATE_LIMIT_UNAVAILABLE');
      const allLogs = captured.join('\n');
      assert.equal(allLogs.includes('SuperSecretPass99'), false, 'DB password must never leak in logs');
      assert.equal(allLogs.includes('MyRawPassword123!'), false, 'User password must never leak in logs');
    } finally {
      await srv.close();
      resetStructuredLogSink();
    }
  });

  test('6. Frontend error mapping distinguishes 404/405 HTML routing failures from vague "Permintaan tidak dapat diproses."', () => {
    const err404Html = new ApiError(
      'Endpoint API autentikasi tidak ditemukan di server. Pastikan backend API sudah aktif dan routing /api terkonfigurasi.',
      404,
      'API_ENDPOINT_UNAVAILABLE',
      undefined,
      'text/html',
      true
    );
    const mapped404 = mapAuthErrorMessage(err404Html, 'login');
    assert.equal(mapped404.isServiceUnavailable, true);
    assert.equal(mapped404.category, 'service_unavailable');
    assert.doesNotMatch(mapped404.message, /^Permintaan tidak dapat diproses\.$/);

    const err405 = new ApiError(
      'Metode permintaan API tidak diizinkan oleh server. Pastikan routing backend API (/api/*) sudah aktif.',
      405,
      'METHOD_NOT_ALLOWED',
      undefined,
      'text/plain',
      false
    );
    const mapped405 = mapAuthErrorMessage(err405, 'login');
    assert.equal(mapped405.isServiceUnavailable, true);
    assert.equal(mapped405.category, 'service_unavailable');
    assert.doesNotMatch(mapped405.message, /^Permintaan tidak dapat diproses\.$/);

    // Real 401 invalid credentials still maps cleanly
    const mapped401 = mapAuthErrorMessage(
      new ApiError('Email atau kata sandi tidak sesuai.', 401, 'UNAUTHORIZED'),
      'login'
    );
    assert.equal(mapped401.category, 'unauthorized');
    assert.equal(mapped401.message, 'Email atau kata sandi tidak sesuai.');
  });

  test('7. Vercel serverless handler and built api/index.js respond cleanly to health, auth, and unknown API routes without app.listen()', async () => {
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);
    resetAuthRateLimiters();
    resetVercelHandlerAppCache();

    const srv = await startHandlerServer(vercelHandler);
    try {
      const healthRes = await fetch(`${srv.baseUrl}/api/v1/health`);
      assert.equal(healthRes.status, 200);
      const healthJson = (await healthRes.json()) as { status?: string; service?: string };
      assert.equal(healthJson.status, 'ok');
      assert.equal(healthJson.service, 'codepath-api');

      const loginValidationRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '', password: '' }),
      });
      assert.equal(loginValidationRes.status, 400);
      const loginJson = (await loginValidationRes.json()) as { error?: string };
      assert.match(loginJson.error || '', /wajib diisi/i);
    } finally {
      await srv.close();
      resetActiveDatabase();
      fixture.cleanup();
    }

    // Verify built Vercel serverless entrypoint `api/index.js` exists and legacy `api/index.mjs` is gone
    const builtApiPath = path.resolve(process.cwd(), 'api/index.js');
    const legacyApiPath = path.resolve(process.cwd(), 'api/index.mjs');
    assert.equal(fs.existsSync(builtApiPath), true, 'Built Vercel function api/index.js must exist');
    assert.equal(fs.existsSync(legacyApiPath), false, 'Legacy api/index.mjs must not linger');

    const bundleSource = fs.readFileSync(builtApiPath, 'utf-8');
    assert.equal(/\.listen\s*\(/.test(bundleSource), false, 'api/index.js must never call app.listen()');
    assert.equal(
      /from\s+["']\.\.?\//.test(bundleSource),
      false,
      'api/index.js must be self-contained with zero relative imports'
    );

    const mod = (await import(`${pathToFileURL(builtApiPath).href}?t=${Date.now()}`)) as {
      default?: (req: http.IncomingMessage, res: http.ServerResponse) => void;
    };
    assert.equal(typeof mod.default, 'function', 'api/index.js must export a default handler function');
    const bundleSrv = await startHandlerServer(mod.default!);
    try {
      // Health & readiness probes
      const v1Health = await fetch(`${bundleSrv.baseUrl}/api/v1/health`);
      assert.equal(v1Health.status, 200);
      const v1HealthBody = (await v1Health.json()) as { status?: string; service?: string };
      assert.equal(v1HealthBody.status, 'ok');
      assert.equal(v1HealthBody.service, 'codepath-api');

      const apiHealth = await fetch(`${bundleSrv.baseUrl}/api/health`);
      assert.equal(apiHealth.status, 200);

      const healthz = await fetch(`${bundleSrv.baseUrl}/healthz`);
      assert.equal(healthz.status, 200);
      assert.equal(((await healthz.json()) as { status?: string }).status, 'ok');

      const readyz = await fetch(`${bundleSrv.baseUrl}/readyz`);
      assert.equal(readyz.status, 200);
      assert.equal(((await readyz.json()) as { status?: string }).status, 'ready');

      // Auth routes wired in serverless bundle (validation / unauthenticated checks — zero DB mutation)
      const reg400 = await fetch(`${bundleSrv.baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '', email: '', password: '', confirmPassword: '' }),
      });
      assert.equal(reg400.status, 400);
      assert.match(reg400.headers.get('content-type') || '', /application\/json/i);

      const login400 = await fetch(`${bundleSrv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '', password: '' }),
      });
      assert.equal(login400.status, 400);
      assert.match(login400.headers.get('content-type') || '', /application\/json/i);

      const meRes = await fetch(`${bundleSrv.baseUrl}/api/v1/auth/me`);
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as { success?: boolean; user?: unknown };
      assert.equal(meJson.success, true);
      assert.equal(meJson.user, null);

      const logoutRes = await fetch(`${bundleSrv.baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
      });
      assert.equal(logoutRes.status, 200);
      const logoutJson = (await logoutRes.json()) as { success?: boolean };
      assert.equal(logoutJson.success, true);

      // Unmatched API route returns structured Express JSON 404 (never HTML SPA)
      const unknownApi = await fetch(`${bundleSrv.baseUrl}/api/v1/nonexistent-endpoint`);
      assert.equal(unknownApi.status, 404);
      const unknownJson = (await unknownApi.json()) as { code?: string };
      assert.equal(unknownJson.code, 'API_NOT_FOUND');
    } finally {
      await bundleSrv.close();
    }
  });
});
