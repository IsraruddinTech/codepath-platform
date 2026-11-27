import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { sql, inArray, like, or } from 'drizzle-orm';
import { getDb, closeDatabasePool, resolveSslConfig } from '../src/db';
import * as schema from '../src/db/schema';

const WORKSPACE_ROOT = process.cwd();
const DATABASE_JSON_PATH = path.join(WORKSPACE_ROOT, 'data', 'database.json');
const JSON_REGISTRY_PATH = path.join(WORKSPACE_ROOT, 'data', 'backups', 'backup-registry.json');
const PG_REGISTRY_PATH = path.join(WORKSPACE_ROOT, 'data', 'backups', 'postgres', 'pg-backup-registry.json');
const EXPECTED_JSON_SHA256 = '89311034ba2f48a3a735bb056673790f7bbce784dece69e508f952748d121e6a';
const EXPECTED_JSON_BACKUP_ID = 'bkp-1794636299633';
const REHEARSAL_PORT = 3104;
const BASE_URL = `http://127.0.0.1:${REHEARSAL_PORT}`;
const RUN_PREFIX = `phase64-test-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

interface ProcEnvResult {
  DATABASE_URL: string;
  DATABASE_URL_DIRECT?: string;
}

function sha256File(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function loadLiveServerDbEnv(): ProcEnvResult {
  if (process.env.DATABASE_URL?.trim()) {
    return {
      DATABASE_URL: process.env.DATABASE_URL.trim(),
      DATABASE_URL_DIRECT: process.env.DATABASE_URL_DIRECT?.trim(),
    };
  }

  for (const entry of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const cmdline = fs.readFileSync(`/proc/${entry}/cmdline`, 'utf8').replace(/\0/g, ' ').trim();
      if (!cmdline.includes('tsx server.ts')) continue;
      const envBuf = fs.readFileSync(`/proc/${entry}/environ`);
      const envEntries = envBuf.toString('utf8').split('\0');
      const map: Record<string, string> = {};
      for (const kv of envEntries) {
        const idx = kv.indexOf('=');
        if (idx > 0) map[kv.slice(0, idx)] = kv.slice(idx + 1);
      }
      if (map.CODEPATH_FREEZE_SOURCE === 'true' && map.DATABASE_URL?.trim()) {
        return {
          DATABASE_URL: map.DATABASE_URL.trim(),
          DATABASE_URL_DIRECT: map.DATABASE_URL_DIRECT?.trim(),
        };
      }
    } catch {
      // ignore inaccessible processes
    }
  }

  throw new Error('Tidak dapat menemukan DATABASE_URL di environment atau proses server aktif.');
}

interface SpawnResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
}

function spawnChildOneShot(extraEnv: Record<string, string | undefined>, timeoutMs = 15000): Promise<SpawnResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined) env[k] = v;
    }
    delete env.SMTP_HOST;
    delete env.SMTP_USER;
    delete env.SMTP_PASS;
    for (const [k, v] of Object.entries(extraEnv)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }

    const tsxBin = path.join(WORKSPACE_ROOT, 'node_modules', '.bin', 'tsx');
    const child = spawn(tsxBin, ['server.ts'], {
      cwd: WORKSPACE_ROOT,
      env,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    const timer = setTimeout(() => {
      try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL');
      } catch {}
    }, timeoutMs);

    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: code,
        stdout,
        stderr,
        durationMs: Date.now() - start,
      });
    });
  });
}

interface RunningServer {
  proc: ChildProcess;
  stdout: () => string;
  stderr: () => string;
  stop: () => Promise<void>;
}

async function startRehearsalServer(
  extraEnv: Record<string, string | undefined>,
  expectedMarker: string
): Promise<RunningServer> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v;
  }
  delete env.SMTP_HOST;
  delete env.SMTP_USER;
  delete env.SMTP_PASS;
  for (const [k, v] of Object.entries(extraEnv)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }

  const tsxBin = path.join(WORKSPACE_ROOT, 'node_modules', '.bin', 'tsx');
  const proc = spawn(tsxBin, ['server.ts'], {
    cwd: WORKSPACE_ROOT,
    env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  proc.stdout?.on('data', (chunk) => {
    stdout += chunk.toString();
  });
  proc.stderr?.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  await new Promise<void>((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      if (proc.exitCode !== null) {
        reject(new Error(`Server keluar terlalu dini (exit=${proc.exitCode}). stderr=${stderr}`));
        return;
      }
      if (stdout.includes(expectedMarker)) {
        resolve();
        return;
      }
      if (Date.now() - start > 25000) {
        try {
          if (proc.pid) process.kill(-proc.pid, 'SIGKILL');
        } catch {}
        reject(new Error(`Timeout menunggu startup server. stdout=${stdout} stderr=${stderr}`));
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });

  return {
    proc,
    stdout: () => stdout,
    stderr: () => stderr,
    stop: () =>
      new Promise<void>((resolve) => {
        const done = () => setTimeout(resolve, 250);
        if (proc.exitCode !== null) {
          done();
          return;
        }
        const killTimer = setTimeout(() => {
          try {
            if (proc.pid) process.kill(-proc.pid, 'SIGKILL');
          } catch {}
        }, 3000);
        proc.once('exit', () => {
          clearTimeout(killTimer);
          done();
        });
        try {
          if (proc.pid) process.kill(-proc.pid, 'SIGTERM');
          else proc.kill('SIGTERM');
        } catch {
          clearTimeout(killTimer);
          done();
        }
      }),
  };
}

async function apiJson<T = any>(
  pathname: string,
  opts: {
    method?: string;
    body?: unknown;
    cookie?: string;
  } = {}
): Promise<{ status: number; data: T; headers: Headers; setCookies: string[] }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.cookie) headers['Cookie'] = opts.cookie;

  const res = await fetch(`${BASE_URL}${pathname}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const setCookies: string[] =
    typeof (res.headers as any).getSetCookie === 'function'
      ? (res.headers as any).getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  return { status: res.status, data, headers: res.headers, setCookies };
}

function extractCookieValue(setCookies: string[], cookieName: string): string | null {
  for (const sc of setCookies) {
    const match = sc.match(new RegExp(`^${cookieName}=([^;]+)`));
    if (match) return `${cookieName}=${match[1]}`;
  }
  return null;
}

const createdIds = {
  userEmails: new Set<string>(),
  userIds: new Set<string>(),
  pathIds: new Set<string>(),
  moduleIds: new Set<string>(),
  lessonIds: new Set<string>(),
  challengeIds: new Set<string>(),
  accessoryIds: new Set<string>(),
  invitationIds: new Set<string>(),
};

async function cleanupAllSyntheticData(): Promise<void> {
  const db = getDb();
  const emails = Array.from(createdIds.userEmails);
  const matchedUsers = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      or(
        like(schema.users.email, 'phase64-test-%'),
        ...(emails.length > 0 ? [inArray(schema.users.email, emails)] : [])
      )
    );
  for (const u of matchedUsers) createdIds.userIds.add(u.id);
  const userIds = Array.from(createdIds.userIds);

  if (userIds.length > 0) {
    await db.delete(schema.playgroundProgress).where(inArray(schema.playgroundProgress.userId, userIds));
    await db.delete(schema.playgroundDrafts).where(inArray(schema.playgroundDrafts.userId, userIds));
    await db.delete(schema.quizAttempts).where(inArray(schema.quizAttempts.userId, userIds));
    await db.delete(schema.submissions).where(inArray(schema.submissions.userId, userIds));
    await db.delete(schema.lessonProgress).where(inArray(schema.lessonProgress.userId, userIds));
    await db.delete(schema.userBadges).where(inArray(schema.userBadges.userId, userIds));
    await db.delete(schema.equippedAccessories).where(inArray(schema.equippedAccessories.userId, userIds));
    await db.delete(schema.userAccessories).where(inArray(schema.userAccessories.userId, userIds));
    await db.delete(schema.coinTransactions).where(inArray(schema.coinTransactions.userId, userIds));
    await db.delete(schema.coinWallets).where(inArray(schema.coinWallets.userId, userIds));
    await db.delete(schema.capybaraProfiles).where(inArray(schema.capybaraProfiles.userId, userIds));
    await db.delete(schema.passwordResetTokens).where(inArray(schema.passwordResetTokens.userId, userIds));
    await db.delete(schema.emailVerificationTokens).where(inArray(schema.emailVerificationTokens.userId, userIds));
    await db.delete(schema.sessions).where(inArray(schema.sessions.userId, userIds));
  }

  const auditConds = [
    like(schema.auditLogs.userEmail, 'phase64-test-%'),
    like(schema.auditLogs.actorEmail, 'phase64-test-%'),
    like(schema.auditLogs.targetEmail, 'phase64-test-%'),
  ];
  if (userIds.length > 0) {
    auditConds.push(inArray(schema.auditLogs.userId, userIds));
    auditConds.push(inArray(schema.auditLogs.actorId, userIds));
  }
  await db.delete(schema.auditLogs).where(or(...auditConds));

  await db.delete(schema.adminInvitations).where(
    or(
      like(schema.adminInvitations.email, 'phase64-test-%'),
      ...(createdIds.invitationIds.size > 0
        ? [inArray(schema.adminInvitations.id, Array.from(createdIds.invitationIds))]
        : [])
    )
  );

  if (createdIds.challengeIds.size > 0) {
    await db.delete(schema.challenges).where(inArray(schema.challenges.id, Array.from(createdIds.challengeIds)));
  }
  if (createdIds.lessonIds.size > 0) {
    await db.delete(schema.lessons).where(inArray(schema.lessons.id, Array.from(createdIds.lessonIds)));
  }
  if (createdIds.moduleIds.size > 0) {
    await db.delete(schema.modules).where(inArray(schema.modules.id, Array.from(createdIds.moduleIds)));
  }
  await db.delete(schema.learningPaths).where(
    or(
      like(schema.learningPaths.slug, 'phase64-test-%'),
      ...(createdIds.pathIds.size > 0
        ? [inArray(schema.learningPaths.id, Array.from(createdIds.pathIds))]
        : [])
    )
  );
  await db.delete(schema.accessoryCatalog).where(
    or(
      like(schema.accessoryCatalog.assetReference, 'phase64-test-%'),
      ...(createdIds.accessoryIds.size > 0
        ? [inArray(schema.accessoryCatalog.id, Array.from(createdIds.accessoryIds))]
        : [])
    )
  );
  if (userIds.length > 0) {
    await db.delete(schema.users).where(inArray(schema.users.id, userIds));
  }
}

async function runIntegrityAudit() {
  const db = getDb();
  const audit = await db.transaction(
    async (tx) => {
      await tx.execute(sql`SET TRANSACTION READ ONLY`);
      const tablesRes = await tx.execute(
        sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
      );
      const tableCounts: Array<{ table: string; rows: number }> = [];
      let totalRows = 0;
      for (const row of tablesRes.rows as Array<{ tablename: string }>) {
        const cRes = await tx.execute(sql.raw(`SELECT COUNT(*)::int AS c FROM "public"."${row.tablename}"`));
        const rows = Number((cRes.rows[0] as { c: number }).c);
        tableCounts.push({ table: row.tablename, rows });
        totalRows += rows;
      }

      const enumRes = await tx.execute(
        sql`SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typtype = 'e' AND n.nspname = 'public' ORDER BY t.typname`
      );

      const fkMetaRes = await tx.execute(sql`
        SELECT
          tc.constraint_name,
          tc.table_name AS child_table,
          kcu.column_name AS child_column,
          ccu.table_name AS parent_table,
          ccu.column_name AS parent_column
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu
          ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
        ORDER BY tc.table_name, tc.constraint_name
      `);

      const fkChecks: Array<{ constraint: string; relation: string; orphanCount: number }> = [];
      let totalOrphans = 0;
      for (const fk of fkMetaRes.rows as Array<{
        constraint_name: string;
        child_table: string;
        child_column: string;
        parent_table: string;
        parent_column: string;
      }>) {
        const orphanRes = await tx.execute(
          sql.raw(
            `SELECT COUNT(*)::int AS c FROM "public"."${fk.child_table}" c LEFT JOIN "public"."${fk.parent_table}" p ON c."${fk.child_column}" = p."${fk.parent_column}" WHERE c."${fk.child_column}" IS NOT NULL AND p."${fk.parent_column}" IS NULL`
          )
        );
        const orphanCount = Number((orphanRes.rows[0] as { c: number }).c);
        totalOrphans += orphanCount;
        fkChecks.push({
          constraint: fk.constraint_name,
          relation: `${fk.child_table}.${fk.child_column} -> ${fk.parent_table}.${fk.parent_column}`,
          orphanCount,
        });
      }

      const residueUsers = await tx.execute(
        sql`SELECT COUNT(*)::int AS c FROM users WHERE email LIKE 'phase64-test-%' OR email LIKE 'phase63-test-%'`
      );
      const residuePaths = await tx.execute(
        sql`SELECT COUNT(*)::int AS c FROM learning_paths WHERE slug LIKE 'phase64-test-%' OR slug LIKE 'phase63-test-%'`
      );
      const residueAudit = await tx.execute(
        sql`SELECT COUNT(*)::int AS c FROM audit_logs WHERE user_email LIKE 'phase64-test-%' OR actor_email LIKE 'phase64-test-%' OR user_email LIKE 'phase63-test-%'`
      );

      const nonNegRes = await tx.execute(sql`
        SELECT
          (SELECT COUNT(*)::int FROM coin_wallets WHERE balance < 0) AS neg_wallets,
          (SELECT COUNT(*)::int FROM accessory_catalog WHERE price < 0) AS neg_prices,
          (SELECT COUNT(*)::int FROM reward_configs WHERE quiz_correct_first_time < 0 OR lesson_completed < 0 OR module_quiz_passed < 0) AS neg_rewards
      `);

      const uniqueEmailRes = await tx.execute(sql`
        SELECT COUNT(*)::int AS dupes FROM (
          SELECT LOWER(email) FROM users GROUP BY LOWER(email) HAVING COUNT(*) > 1
        ) t
      `);

      const jsonbCheckRes = await tx.execute(sql`
        SELECT
          (SELECT COUNT(*)::int FROM lessons WHERE jsonb_typeof(objectives) <> 'array') AS bad_objectives,
          (SELECT COUNT(*)::int FROM lesson_blocks WHERE jsonb_typeof(content) <> 'object') AS bad_block_content,
          (SELECT COUNT(*)::int FROM challenge_answers WHERE jsonb_typeof(evaluation_config) <> 'object') AS bad_eval_cfg
      `);

      const dbMetaRes = await tx.execute(
        sql`SELECT current_database() AS db_name, current_schema() AS schema_name, split_part(version(), ' ', 2) AS pg_version`
      );

      return {
        dbMeta: dbMetaRes.rows[0],
        tableCount: tableCounts.length,
        totalRows,
        tableCounts,
        enumCount: enumRes.rows.length,
        fkCount: fkChecks.length,
        totalOrphans,
        residueUsers: Number((residueUsers.rows[0] as any).c),
        residuePaths: Number((residuePaths.rows[0] as any).c),
        residueAudit: Number((residueAudit.rows[0] as any).c),
        nonNeg: nonNegRes.rows[0],
        uniqueEmailDupes: Number((uniqueEmailRes.rows[0] as any).dupes),
        jsonbCheck: jsonbCheckRes.rows[0],
      };
    }
  );
  return audit;
}

async function main() {
  const report: Record<string, unknown> = {
    startedAt: new Date().toISOString(),
    prefix: RUN_PREFIX,
  };

  const liveEnv = loadLiveServerDbEnv();
  process.env.DATABASE_URL = liveEnv.DATABASE_URL;
  if (liveEnv.DATABASE_URL_DIRECT) process.env.DATABASE_URL_DIRECT = liveEnv.DATABASE_URL_DIRECT;

  // Pre-clean any stray synthetic residue
  await cleanupAllSyntheticData();
  const initialJsonHash = sha256File(DATABASE_JSON_PATH);
  assert.equal(initialJsonHash, EXPECTED_JSON_SHA256, 'Initial database.json SHA-256 mismatch!');
  report.initialJsonSha256 = initialJsonHash;

  // Health & baseline TLS/pool check
  const sslCfg = resolveSslConfig(liveEnv.DATABASE_URL);
  assert.deepEqual(sslCfg, { rejectUnauthorized: true }, 'Hosted Neon PG must enforce strict TLS');
  const pingRes = await getDb().execute(sql`SELECT current_database() AS db_name, current_schema() AS schema_name, split_part(version(), ' ', 2) AS pg_version`);
  report.pgHealth = { ok: true, tlsRejectUnauthorized: true, meta: pingRes.rows[0] };

  // =========================================================================
  // STEP 1 (SECTION H): JSON BASELINE CHILD SERVER ON PORT 3104
  // =========================================================================
  console.log('[Phase 6.4] Step 1: Booting JSON Baseline Rehearsal Server on port', REHEARSAL_PORT);
  const jsonServer = await startRehearsalServer(
    {
      PORT: String(REHEARSAL_PORT),
      CODEPATH_DB_DRIVER: 'json',
      CODEPATH_FREEZE_SOURCE: 'true',
      DATABASE_URL: liveEnv.DATABASE_URL,
      DATABASE_URL_DIRECT: liveEnv.DATABASE_URL_DIRECT,
    },
    '(driver=json)'
  );
  try {
    const pathsRes = await apiJson('/api/learning-paths');
    assert.equal(pathsRes.status, 200);
    assert.ok(Array.isArray(pathsRes.data?.paths) && pathsRes.data.paths.length > 0);

    const frozenWriteRes = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: 'x@example.invalid', password: 'secret' },
    });
    assert.equal(frozenWriteRes.status, 503);
    assert.equal(frozenWriteRes.data?.code, 'SOURCE_FROZEN_MAINTENANCE');

    report.step1JsonBaseline = {
      status: 'PASS',
      driverBannerFound: true,
      getLearningPathsStatus: pathsRes.status,
      pathsCount: pathsRes.data.paths.length,
      postLoginFrozenStatus: frozenWriteRes.status,
      postLoginFrozenCode: frozenWriteRes.data?.code,
    };
  } finally {
    await jsonServer.stop();
  }

  // =========================================================================
  // STEP 2 (SECTIONS D & H): PG FAILURE MODES (EXPLICIT FAIL, ZERO FALLBACK)
  // =========================================================================
  console.log('[Phase 6.4] Step 2: Verifying Fail-Explicit on Missing & Invalid DATABASE_URL');
  const missingUrlFail = await spawnChildOneShot({
    PORT: String(REHEARSAL_PORT),
    CODEPATH_DB_DRIVER: 'postgres',
    CODEPATH_FREEZE_SOURCE: 'true',
    DATABASE_URL: undefined,
    DATABASE_URL_DIRECT: undefined,
  });
  assert.notEqual(missingUrlFail.exitCode, 0, 'Missing DATABASE_URL must abort with non-zero exit');
  assert.equal(missingUrlFail.stdout.includes('Server is live'), false);
  assert.equal(missingUrlFail.stdout.includes('(driver=json)'), false);

  const secretProbe = 'SuperSecretPassPhase64NoLeak';
  const invalidUrlFail = await spawnChildOneShot({
    PORT: String(REHEARSAL_PORT),
    CODEPATH_DB_DRIVER: 'postgres',
    CODEPATH_FREEZE_SOURCE: 'true',
    DATABASE_URL: `postgresql://baduser:${secretProbe}@127.0.0.1:59999/neondb?sslmode=require`,
    DATABASE_URL_DIRECT: undefined,
  });
  assert.notEqual(invalidUrlFail.exitCode, 0, 'Unreachable PG URL must abort with non-zero exit');
  assert.equal(invalidUrlFail.stdout.includes('Server is live'), false);
  assert.equal(invalidUrlFail.stdout.includes('(driver=json)'), false);
  assert.equal(invalidUrlFail.stderr.includes(secretProbe), false, 'Password leaked in stderr!');
  assert.equal(invalidUrlFail.stdout.includes(secretProbe), false, 'Password leaked in stdout!');

  report.step2FailExplicit = {
    status: 'PASS',
    missingDatabaseUrl: {
      exitCode: missingUrlFail.exitCode,
      noJsonFallback: true,
      noLiveListen: true,
    },
    unreachableDatabaseUrl: {
      exitCode: invalidUrlFail.exitCode,
      noJsonFallback: true,
      noLiveListen: true,
      secretMasked: true,
    },
  };

  // =========================================================================
  // STEP 3 (SECTIONS D, E, G, H): LIVE PG CHILD SERVER + FULL E2E WORKFLOWS
  // =========================================================================
  console.log('[Phase 6.4] Step 3: Booting PG Rehearsal Server on port', REHEARSAL_PORT);
  const pgServer = await startRehearsalServer(
    {
      PORT: String(REHEARSAL_PORT),
      CODEPATH_DB_DRIVER: 'postgres',
      CODEPATH_FREEZE_SOURCE: 'true',
      DATABASE_URL: liveEnv.DATABASE_URL,
      DATABASE_URL_DIRECT: liveEnv.DATABASE_URL_DIRECT,
    },
    '(driver=postgres)'
  );

  try {
    // -----------------------------------------------------------------------
    // 3A. STUDENT WORKFLOW (15 STEPS + SECURITY & COOKIE & RATE LIMIT AUDIT)
    // -----------------------------------------------------------------------
    const studentEmail = `${RUN_PREFIX}-student@example.invalid`;
    createdIds.userEmails.add(studentEmail);
    const initialPass = 'StudentPass#64';
    const updatedPass = 'StudentUpdated#64';

    // 1. Register
    const regRes = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Phase 64 Student',
        email: studentEmail,
        password: initialPass,
        confirmPassword: initialPass,
      },
    });
    assert.equal(regRes.status, 201);
    const studentUserId = regRes.data.user.id as string;
    createdIds.userIds.add(studentUserId);

    const sessionCookie = extractCookieValue(regRes.setCookies, 'codepath_session');
    assert.ok(sessionCookie, 'Set-Cookie codepath_session harus dikirim saat register');
    const rawCookieHeader = regRes.setCookies.find((c) => c.startsWith('codepath_session=')) || '';
    assert.ok(rawCookieHeader.includes('HttpOnly'), 'Cookie harus HttpOnly');
    assert.ok(rawCookieHeader.includes('SameSite=Lax'), 'Cookie harus SameSite=Lax');

    // 2. Email verification + resend verification + rate limit
    const db = getDb();
    const rawVerifyToken = crypto.randomBytes(24).toString('hex');
    const verifyHash = crypto.createHash('sha256').update(rawVerifyToken).digest('hex');
    await db.insert(schema.emailVerificationTokens).values({
      id: `evt-${crypto.randomUUID()}`,
      userId: studentUserId,
      userEmail: studentEmail,
      tokenHash: verifyHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const verifyRes = await apiJson('/api/auth/verify-email', {
      method: 'POST',
      body: { token: rawVerifyToken },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data?.user?.emailVerified, true);

    // Replay verification token -> must fail (single-use)
    const verifyReplayRes = await apiJson('/api/auth/verify-email', {
      method: 'POST',
      body: { token: rawVerifyToken },
    });
    assert.equal(verifyReplayRes.status, 400);

    // 3. Forgot password anti-enumeration + rate limit + single-use reset
    const fpExisting = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: studentEmail },
    });
    const fpNonExisting = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: `${RUN_PREFIX}-nonexistent@example.invalid` },
    });
    assert.equal(fpExisting.status, 200);
    assert.equal(fpNonExisting.status, 200);
    assert.equal(fpExisting.data.message, fpNonExisting.data.message, 'Anti-enumeration message mismatch');

    // Hit 3 limit -> 4th should be 429
    await apiJson('/api/auth/forgot-password', { method: 'POST', body: { email: studentEmail } });
    await apiJson('/api/auth/forgot-password', { method: 'POST', body: { email: studentEmail } });
    const fpRateLimited = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: studentEmail },
    });
    assert.equal(fpRateLimited.status, 429);

    const rawResetToken = crypto.randomBytes(24).toString('hex');
    const resetHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
    await db.insert(schema.passwordResetTokens).values({
      id: `prt-${crypto.randomUUID()}`,
      userId: studentUserId,
      userEmail: studentEmail,
      tokenHash: resetHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    const validateResetRes = await apiJson(`/api/auth/reset-password/validate?token=${rawResetToken}`);
    assert.equal(validateResetRes.status, 200);
    assert.equal(validateResetRes.data.valid, true);

    const resetPassRes = await apiJson('/api/auth/reset-password', {
      method: 'POST',
      body: { token: rawResetToken, password: updatedPass, confirmPassword: updatedPass },
    });
    assert.equal(resetPassRes.status, 200);

    // Reuse reset token -> fail
    const resetReplayRes = await apiJson('/api/auth/reset-password', {
      method: 'POST',
      body: { token: rawResetToken, password: updatedPass, confirmPassword: updatedPass },
    });
    assert.equal(resetReplayRes.status, 400);

    // Brute force lockout check on separate synthetic account
    const bruteEmail = `${RUN_PREFIX}-brute@example.invalid`;
    createdIds.userEmails.add(bruteEmail);
    const bruteReg = await apiJson('/api/auth/register', {
      method: 'POST',
      body: { name: 'Brute Test', email: bruteEmail, password: 'ValidPassword1', confirmPassword: 'ValidPassword1' },
    });
    assert.equal(bruteReg.status, 201);
    createdIds.userIds.add(bruteReg.data.user.id);
    for (let i = 0; i < 5; i++) {
      const bad = await apiJson('/api/auth/login', {
        method: 'POST',
        body: { email: bruteEmail, password: 'WrongPassword' },
      });
      assert.equal(bad.status, 401);
    }
    const lockedLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: bruteEmail, password: 'WrongPassword' },
    });
    assert.equal(lockedLogin.status, 429);

    // 4. Student Login with updated password
    const loginRes = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: studentEmail, password: updatedPass },
    });
    assert.equal(loginRes.status, 200);
    const studentCookie = extractCookieValue(loginRes.setCookies, 'codepath_session')!;
    assert.ok(studentCookie);
    assert.equal(loginRes.data.user.passwordHash, undefined);

    const meRes = await apiJson('/api/auth/me', { cookie: studentCookie });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.emailVerified, true);

    // 5. Browse Paths -> Module -> Lesson -> Challenge (no correctAnswer leakage)
    const lpRes = await apiJson('/api/learning-paths', { cookie: studentCookie });
    assert.equal(lpRes.status, 200);
    const firstPath = lpRes.data.paths[0];
    const lpDetailRes = await apiJson(`/api/learning-paths/${firstPath.slug}`, { cookie: studentCookie });
    assert.equal(lpDetailRes.status, 200);

    // Find a module with both a lesson challenge & module quiz questions
    const quizRow = (
      await db.execute(sql`
        SELECT m.id AS module_id, c.id AS challenge_id, ca.correct_answer, c.lesson_id
        FROM modules m
        JOIN lessons l ON l.module_id = m.id AND l.status = 'PUBLISHED'
        JOIN challenges c ON c.lesson_id = l.id AND c.published = true
        JOIN challenge_answers ca ON ca.challenge_id = c.id
        WHERE m.status = 'PUBLISHED'
          AND EXISTS (SELECT 1 FROM challenges mq WHERE mq.module_id = m.id AND mq.published = true)
        LIMIT 1
      `)
    ).rows[0] as { module_id: string; challenge_id: string; correct_answer: string; lesson_id: string };
    assert.ok(quizRow, 'Harus ada modul terpublikasi dengan challenge dan kuis');

    const modRes = await apiJson(`/api/modules/${quizRow.module_id}`, { cookie: studentCookie });
    assert.equal(modRes.status, 200);

    const lessonRes = await apiJson(`/api/lessons/${quizRow.lesson_id}`, { cookie: studentCookie });
    assert.equal(lessonRes.status, 200);

    const chPubRes = await apiJson(`/api/challenges/${quizRow.challenge_id}`, { cookie: studentCookie });
    assert.equal(chPubRes.status, 200);
    assert.equal(chPubRes.data.challenge.answer, undefined, 'Public challenge must not leak answer');
    assert.equal(chPubRes.data.challenge.correctAnswer, undefined);

    // 6. Submit Challenge Answer
    const chSubRes = await apiJson(`/api/challenges/${quizRow.challenge_id}/submit`, {
      method: 'POST',
      cookie: studentCookie,
      body: { answer: quizRow.correct_answer },
    });
    assert.equal(chSubRes.status, 200);
    assert.equal(chSubRes.data.evaluation.status, 'ACCEPTED');
    assert.ok(chSubRes.data.coinsEarned > 0);

    const subsMeRes = await apiJson('/api/submissions/me', { cookie: studentCookie });
    assert.equal(subsMeRes.status, 200);
    assert.ok(subsMeRes.data.submissions.length >= 1);

    // 7. Submit Module Quiz
    const quizPubRes = await apiJson(`/api/modules/${quizRow.module_id}/quiz`, { cookie: studentCookie });
    assert.equal(quizPubRes.status, 200);
    assert.ok(quizPubRes.data.questions.length > 0);
    const quizQIds = quizPubRes.data.questions.map((q: any) => q.id) as string[];
    const quizAnswersRows = await db
      .select()
      .from(schema.challengeAnswers)
      .where(inArray(schema.challengeAnswers.challengeId, quizQIds));
    const answersMap: Record<string, string> = {};
    for (const r of quizAnswersRows) answersMap[r.challengeId] = r.correctAnswer;

    const quizSubRes = await apiJson(`/api/modules/${quizRow.module_id}/quiz/submit`, {
      method: 'POST',
      cookie: studentCookie,
      body: { answers: answersMap },
    });
    assert.equal(quizSubRes.status, 200);
    assert.equal(quizSubRes.data.passed, true);
    assert.equal(quizSubRes.data.score, 100);

    const attemptsMe = await apiJson('/api/quiz-attempts/me', { cookie: studentCookie });
    assert.equal(attemptsMe.status, 200);
    assert.ok(attemptsMe.data.attempts.length >= 1);

    const badgesMe = await apiJson('/api/badges/me', { cookie: studentCookie });
    assert.equal(badgesMe.status, 200);
    assert.ok(Array.isArray(badgesMe.data.badges));

    // 8. Check Coin Wallet & Transactions
    const walletRes = await apiJson('/api/companion/wallet', { cookie: studentCookie });
    assert.equal(walletRes.status, 200);
    const balanceBeforeBuy = walletRes.data.wallet.balance as number;
    assert.ok(balanceBeforeBuy > 0, `Wallet balance must be > 0, got ${balanceBeforeBuy}`);

    const txRes = await apiJson('/api/companion/transactions', { cookie: studentCookie });
    assert.equal(txRes.status, 200);
    assert.ok(txRes.data.transactions.length >= 2);

    // 9. Browse Shop & Buy Accessory
    const catalogRes = await apiJson('/api/shop/catalog', { cookie: studentCookie });
    assert.equal(catalogRes.status, 200);
    const affordableItem = (catalogRes.data.catalog as any[]).find(
      (item) => item.isActive && !item.isOwned && item.price > 0 && item.price <= balanceBeforeBuy
    );
    assert.ok(affordableItem, `Harus ada item shop dengan harga <= ${balanceBeforeBuy}`);

    const buyRes = await apiJson('/api/shop/buy', {
      method: 'POST',
      cookie: studentCookie,
      body: { accessoryId: affordableItem.id },
    });
    assert.equal(buyRes.status, 200);
    assert.equal(buyRes.data.wallet.balance, balanceBeforeBuy - affordableItem.price);

    // 10. Check Inventory + Equip + Unequip
    const invRes = await apiJson('/api/companion/inventory', { cookie: studentCookie });
    assert.equal(invRes.status, 200);
    assert.ok(invRes.data.inventory.some((u: any) => u.accessoryId === affordableItem.id));

    const equipRes = await apiJson('/api/companion/equip', {
      method: 'POST',
      cookie: studentCookie,
      body: { accessoryId: affordableItem.id },
    });
    assert.equal(equipRes.status, 200);
    assert.equal(equipRes.data.equipped[affordableItem.slot]?.id, affordableItem.id);

    const unequipRes = await apiJson('/api/companion/unequip', {
      method: 'POST',
      cookie: studentCookie,
      body: { slot: affordableItem.slot },
    });
    assert.equal(unequipRes.status, 200);
    assert.equal(unequipRes.data.equipped[affordableItem.slot], null);

    // 11. Companion 'Rara' + Appearance Update + Enum validation + Reset
    const compRes = await apiJson('/api/companion', { cookie: studentCookie });
    assert.equal(compRes.status, 200);
    assert.equal(compRes.data.profile.name, 'Rara');

    const updateCompRes = await apiJson('/api/companion/profile', {
      method: 'PUT',
      cookie: studentCookie,
      body: {
        name: 'Rara Phase64',
        defaultExpression: 'excited',
        animationPreference: 'minimal',
      },
    });
    assert.equal(updateCompRes.status, 200);
    assert.equal(updateCompRes.data.profile.name, 'Rara Phase64');

    const badEnumRes = await apiJson('/api/companion/profile', {
      method: 'PUT',
      cookie: studentCookie,
      body: { defaultExpression: 'INVALID_MOOD_64' },
    });
    assert.equal(badEnumRes.status, 400);

    const resetAppRes = await apiJson('/api/companion/appearance/reset', {
      method: 'POST',
      cookie: studentCookie,
    });
    assert.equal(resetAppRes.status, 200);

    // 12. Update Lesson Progress
    const progRes = await apiJson(`/api/lessons/${quizRow.lesson_id}/progress`, {
      method: 'PUT',
      cookie: studentCookie,
      body: { status: 'COMPLETED' },
    });
    assert.equal(progRes.status, 200);
    assert.equal(progRes.data.progress.status, 'COMPLETED');

    const progMeRes = await apiJson('/api/progress/me', { cookie: studentCookie });
    assert.equal(progMeRes.status, 200);
    assert.ok(progMeRes.data.completedLessonsCount >= 1);

    // 13. Student RBAC negative check (Admin routes -> 403)
    const studentTryAdmin = await apiJson('/api/admin/analytics', { cookie: studentCookie });
    assert.equal(studentTryAdmin.status, 403);
    const studentTryAudit = await apiJson('/api/admin/audit-logs', { cookie: studentCookie });
    assert.equal(studentTryAudit.status, 403);

    // 14. Logout + Verify Session Invalidated
    const logoutRes = await apiJson('/api/auth/logout', { method: 'POST', cookie: studentCookie });
    assert.equal(logoutRes.status, 200);
    const meAfterLogout = await apiJson('/api/auth/me', { cookie: studentCookie });
    assert.equal(meAfterLogout.data.user, null);
    const compAfterLogout = await apiJson('/api/companion', { cookie: studentCookie });
    assert.equal(compAfterLogout.status, 401);

    report.studentWorkflow = {
      status: 'PASS',
      stepsVerified: 15,
      cookieFlags: { httpOnly: true, sameSiteLax: true },
      bruteForceLockout429: true,
      forgotPasswordAntiEnumeration: true,
      forgotPasswordRateLimit429: true,
      singleUseTokens: true,
      challengeCoinsEarned: chSubRes.data.coinsEarned,
      quizPassed100: true,
      shopPurchasedAccessory: affordableItem.name,
      companionDefaultName: 'Rara',
      invalidEnum400: true,
      sessionClearedOnLogout: true,
    };

    // -----------------------------------------------------------------------
    // 3B. ADMIN CMS & SUPER ADMIN RBAC WORKFLOWS
    // -----------------------------------------------------------------------
    const adminEmail = `${RUN_PREFIX}-admin@example.invalid`;
    const superEmail = `${RUN_PREFIX}-super@example.invalid`;
    createdIds.userEmails.add(adminEmail);
    createdIds.userEmails.add(superEmail);
    const adminPass = 'AdminPass#64';
    const adminHash = bcrypt.hashSync(adminPass, bcrypt.genSaltSync(10));
    const adminId = `user-${crypto.randomUUID()}`;
    const superId = `user-${crypto.randomUUID()}`;
    createdIds.userIds.add(adminId);
    createdIds.userIds.add(superId);

    await db.insert(schema.users).values([
      {
        id: adminId,
        name: 'Phase 64 Admin',
        email: adminEmail,
        passwordHash: adminHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      },
      {
        id: superId,
        name: 'Phase 64 SuperAdmin',
        email: superEmail,
        passwordHash: adminHash,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      },
    ]);

    const adminLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: adminEmail, password: adminPass },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = extractCookieValue(adminLogin.setCookies, 'codepath_session')!;

    // Admin analytics & user list
    const analyticsRes = await apiJson('/api/admin/analytics', { cookie: adminCookie });
    assert.equal(analyticsRes.status, 200);
    assert.ok(analyticsRes.data.analytics);

    // Admin CMS CRUD: Path -> Module -> Lesson -> Publish -> Archive -> Challenge -> Shop Item
    const pathSlug = `${RUN_PREFIX}-path`;
    const createPathRes = await apiJson('/api/admin/paths', {
      method: 'POST',
      cookie: adminCookie,
      body: { title: 'Phase 64 Test Path', slug: pathSlug, language: 'Python', level: 'Pemula' },
    });
    assert.equal(createPathRes.status, 201);
    const synthPathId = createPathRes.data.path.id as string;
    createdIds.pathIds.add(synthPathId);

    const patchPathRes = await apiJson(`/api/admin/paths/${synthPathId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'PUBLISHED' },
    });
    assert.equal(patchPathRes.status, 200);

    const createModRes = await apiJson('/api/admin/modules', {
      method: 'POST',
      cookie: adminCookie,
      body: { learningPathId: synthPathId, title: 'Phase 64 Test Module', passingScore: 70 },
    });
    assert.equal(createModRes.status, 201);
    const synthModId = createModRes.data.module.id as string;
    createdIds.moduleIds.add(synthModId);

    const createLessonRes = await apiJson('/api/admin/lessons', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        moduleId: synthModId,
        title: 'Phase 64 Test Lesson',
        slug: `${RUN_PREFIX}-lesson`,
        blocks: [{ type: 'TEXT', orderIndex: 1, content: { body: 'Halo Phase 6.4' } }],
      },
    });
    assert.equal(createLessonRes.status, 201);
    const synthLessonId = createLessonRes.data.lesson.id as string;
    createdIds.lessonIds.add(synthLessonId);

    const pubLessonRes = await apiJson(`/api/admin/lessons/${synthLessonId}/publish`, {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(pubLessonRes.status, 200);

    const archLessonRes = await apiJson(`/api/admin/lessons/${synthLessonId}/archive`, {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(archLessonRes.status, 200);

    const createChRes = await apiJson('/api/admin/challenges', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        lessonId: synthLessonId,
        title: 'Phase 64 Quiz Item',
        instructions: 'Pilih A',
        type: 'MULTIPLE_CHOICE',
        options: ['A', 'B'],
        answer: { correctAnswer: 'A', explanation: 'Karena A' },
      },
    });
    assert.equal(createChRes.status, 201);
    const synthChId = createChRes.data.challenge.id as string;
    createdIds.challengeIds.add(synthChId);

    const delChRes = await apiJson(`/api/admin/challenges/${synthChId}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(delChRes.status, 200);

    const createItemRes = await apiJson('/api/admin/shop/catalog', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Topi Phase 64',
        category: 'Headgear',
        slot: 'head',
        price: 50,
        assetReference: `${RUN_PREFIX}-asset`,
        rarity: 'COMMON',
      },
    });
    assert.equal(createItemRes.status, 201);
    const synthAccId = createItemRes.data.accessory.id as string;
    createdIds.accessoryIds.add(synthAccId);

    const patchItemRes = await apiJson(`/api/admin/shop/catalog/${synthAccId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { price: 75 },
    });
    assert.equal(patchItemRes.status, 200);

    const delItemRes = await apiJson(`/api/admin/shop/catalog/${synthAccId}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(delItemRes.status, 200);

    // Admin RBAC negative checks against SuperAdmin routes
    assert.equal((await apiJson('/api/admin/audit-logs', { cookie: adminCookie })).status, 403);
    assert.equal((await apiJson('/api/admin/invitations', { cookie: adminCookie })).status, 403);
    assert.equal((await apiJson('/api/admin/backups', { cookie: adminCookie })).status, 403);

    // SuperAdmin Login + Audit Logs + Invitations + Backup Isolation
    const superLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: superEmail, password: adminPass },
    });
    assert.equal(superLogin.status, 200);
    const superCookie = extractCookieValue(superLogin.setCookies, 'codepath_session')!;

    const auditLogsRes = await apiJson('/api/admin/audit-logs', { cookie: superCookie });
    assert.equal(auditLogsRes.status, 200);
    assert.ok(Array.isArray(auditLogsRes.data.logs) && auditLogsRes.data.logs.length > 0);

    const createInvRes = await apiJson('/api/admin/invitations', {
      method: 'POST',
      cookie: superCookie,
      body: { email: `${RUN_PREFIX}-invited@example.invalid`, name: 'Invited 64', role: 'ADMIN' },
    });
    assert.equal(createInvRes.status, 201);
    createdIds.invitationIds.add(createInvRes.data.invitation.id);

    const revokeInvRes = await apiJson(`/api/admin/invitations/${createInvRes.data.invitation.id}/revoke`, {
      method: 'POST',
      cookie: superCookie,
    });
    assert.equal(revokeInvRes.status, 200);

    const pgListBackups = await apiJson('/api/admin/backups', { cookie: superCookie });
    assert.equal(pgListBackups.status, 200);
    assert.deepEqual(pgListBackups.data.backups, [], 'PG mode must never list/read JSON backups');

    const pgCreateBackup = await apiJson('/api/admin/backups', {
      method: 'POST',
      cookie: superCookie,
    });
    assert.equal(pgCreateBackup.status, 501, 'PG mode must reject JSON backup creation with 501');

    // Verify ZERO dual-write to database.json while PG server ran
    const midPgJsonHash = sha256File(DATABASE_JSON_PATH);
    assert.equal(midPgJsonHash, EXPECTED_JSON_SHA256, 'database.json mutated during PG writes!');

    report.adminAndSuperAdminWorkflow = {
      status: 'PASS',
      adminCmsCrud: true,
      rbacStudentDeniedAdmin403: true,
      rbacAdminDeniedSuperAdmin403: true,
      superAdminAuditLogs200: true,
      superAdminInvitationLifecycle: true,
      superAdminJsonBackupIsolation200EmptyAnd501: true,
      zeroDualWriteToJsonVerified: true,
    };
  } finally {
    await pgServer.stop();
  }

  // Cleanup all synthetic test rows from Neon PG
  console.log('[Phase 6.4] Cleaning up synthetic phase64-test-* rows from Neon PostgreSQL');
  await cleanupAllSyntheticData();

  // =========================================================================
  // STEP 4 (SECTION H): ROLLBACK REHEARSAL TO JSON
  // =========================================================================
  console.log('[Phase 6.4] Step 4: Booting Rollback Rehearsal Server (driver=json) on port', REHEARSAL_PORT);
  const rollbackServer = await startRehearsalServer(
    {
      PORT: String(REHEARSAL_PORT),
      CODEPATH_DB_DRIVER: 'json',
      CODEPATH_FREEZE_SOURCE: 'true',
      DATABASE_URL: liveEnv.DATABASE_URL,
      DATABASE_URL_DIRECT: liveEnv.DATABASE_URL_DIRECT,
    },
    '(driver=json)'
  );
  try {
    const pathsRes = await apiJson('/api/learning-paths');
    assert.equal(pathsRes.status, 200);
    assert.ok(pathsRes.data.paths.length > 0);

    const freezeCheck = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: 'rollback@example.invalid', password: 'test' },
    });
    assert.equal(freezeCheck.status, 503);
    assert.equal(freezeCheck.data?.code, 'SOURCE_FROZEN_MAINTENANCE');

    report.step4RollbackToJson = {
      status: 'PASS',
      driverBannerFound: true,
      getLearningPathsStatus: pathsRes.status,
      postLoginFrozenStatus: freezeCheck.status,
      postLoginFrozenCode: freezeCheck.data?.code,
    };
  } finally {
    await rollbackServer.stop();
  }

  // =========================================================================
  // SECTION I: POST-REHEARSAL INTEGRITY AUDIT (NEON + JSON + BACKUPS)
  // =========================================================================
  console.log('[Phase 6.4] Section I: Running Post-Rehearsal SQL & Checksum Integrity Audit');
  const pgAudit = await runIntegrityAudit();
  assert.equal(pgAudit.tableCount, 27);
  assert.equal(pgAudit.enumCount, 16);
  assert.equal(pgAudit.fkCount, 30);
  assert.equal(pgAudit.totalRows, 1392, `Expected 1392 rows, found ${pgAudit.totalRows}`);
  assert.equal(pgAudit.totalOrphans, 0, 'Found orphan FK rows!');
  assert.equal(pgAudit.residueUsers, 0);
  assert.equal(pgAudit.residuePaths, 0);
  assert.equal(pgAudit.residueAudit, 0);
  assert.equal(pgAudit.uniqueEmailDupes, 0);

  const finalJsonHash = sha256File(DATABASE_JSON_PATH);
  assert.equal(finalJsonHash, EXPECTED_JSON_SHA256);

  const jsonRegistryRaw = JSON.parse(fs.readFileSync(JSON_REGISTRY_PATH, 'utf8'));
  const jsonEntries = Array.isArray(jsonRegistryRaw) ? jsonRegistryRaw : jsonRegistryRaw.backups || [];
  const targetJsonBackup = jsonEntries.find((b: any) => b.id === EXPECTED_JSON_BACKUP_ID);
  assert.ok(targetJsonBackup && targetJsonBackup.status === 'SUCCESS');

  const pgRegistryRaw = JSON.parse(fs.readFileSync(PG_REGISTRY_PATH, 'utf8'));
  const pgEntries = Array.isArray(pgRegistryRaw) ? pgRegistryRaw : pgRegistryRaw.snapshots || [];
  const latestPgBackup = pgEntries[pgEntries.length - 1];
  assert.ok(latestPgBackup && latestPgBackup.status === 'SUCCESS');

  report.sectionIIntegrityAudit = {
    pg: pgAudit,
    json: {
      path: '/data/database.json',
      sha256: finalJsonHash,
      matchesExpected: finalJsonHash === EXPECTED_JSON_SHA256,
      backupId: targetJsonBackup.id,
      backupStatus: targetJsonBackup.status,
    },
    pgSnapshot: {
      id: latestPgBackup.id,
      status: latestPgBackup.status,
      totalRows: latestPgBackup.totalRows,
      tableCount: latestPgBackup.tableCount,
      checksumSha256: latestPgBackup.checksumSha256,
      independentOfJson: latestPgBackup.independentOfJson,
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((err) => {
    console.error('[Phase 6.4 Rehearsal Failed]:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanupAllSyntheticData().catch(() => {});
    await closeDatabasePool();
  });
