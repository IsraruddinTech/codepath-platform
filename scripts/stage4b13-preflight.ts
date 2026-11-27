import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import {
  createPoolConfig,
  resolveSslConfig,
  sanitizeConnectionStringSslParams,
  sanitizePostgresErrorMessage,
} from '../src/db';
import { isSourceFrozen } from '../src/backend/db';
import {
  resolveRateLimitHmacSecrets,
  validateHmacSecret,
} from '../src/backend/infrastructure/rate-limit-key';
import { getActiveDriver } from '../src/backend/infrastructure/repository-factory';
import {
  collectSensitiveMarkers,
  EXPECTED_PG_TABLES,
  sanitizeDiagnosticError,
} from '../src/backend/services/ops-readiness.service';
import { EXPECTED_TEST_ENDPOINT_FINGERPRINT } from './migrate-json-to-pg';

export interface Stage4B13PreflightReport {
  checkedAt: string;
  stage: '4B.13_PRE_MIGRATION_PREFLIGHT';
  writesPerformed: false;
  ddlExecuted: false;
  runtime: {
    activeDriver: 'json' | 'postgres';
    sourceFrozen: boolean;
  };
  connectionSource: 'DATABASE_URL_DIRECT';
  tls: {
    rejectUnauthorized: boolean;
    allowUnauthorizedDevDisabled: boolean;
    isLocalhost: boolean;
  };
  fingerprint: {
    algorithm: 'sha256-hostname-prefix-12';
    targetFingerprint: string | null;
    expectedFingerprint: string;
    matchesExpectedTestBranch: boolean;
  };
  sessionContext: {
    select1Ok: boolean;
    currentDatabase: string | null;
    currentSchema: string | null;
    targetSchemaIsPublic: boolean;
    statementTimeoutMs: string | null;
  };
  secrets: {
    authRateLimitHmacPrimary: {
      configured: boolean;
      valid: boolean;
      error?: string;
    };
    authRateLimitHmacPrevious: {
      configured: boolean;
      validAndDistinct: boolean | null;
      error?: string;
    };
    resolvePostgresModeOk: boolean;
    secretMarkersRegistered: boolean;
  };
  migrations: {
    journalTags: string[];
    pgAppliedCount: number;
    entries: Array<{
      tag: string;
      when: number;
      sha256: string;
      recordedInDrizzleTable: boolean;
    }>;
  };
  b6IndexCheck: {
    exists: boolean;
    isUnique: boolean;
    isValid: boolean;
    isReady: boolean;
    isLive: boolean;
    indexDef: string | null;
  };
  schemaConflictCheck: {
    authRateLimitsTableExists: boolean;
    conflictingConstraints: string[];
    conflictingIndexes: string[];
    hasConflicts: boolean;
  };
  baselineIntegrity: {
    expectedBaselineTableCount: number;
    foundBaselineTableCount: number;
    missingBaselineTables: string[];
    totalBaselineRows: number;
    matches1392Baseline: boolean;
  };
  overallPreflightPass: boolean;
  blockingReasons: string[];
}

function registerSecretMarkers(env: NodeJS.ProcessEnv): string[] {
  const base = new Set<string>(collectSensitiveMarkers(env));
  for (const key of [
    'AUTH_RATE_LIMIT_HMAC_SECRET',
    'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS',
  ]) {
    const val = env[key]?.trim();
    if (val && val.length >= 4) {
      base.add(val);
    }
    const raw = env[key];
    if (raw && raw.length >= 4) {
      base.add(raw);
    }
  }
  return Array.from(base).sort((a, b) => b.length - a.length);
}

export async function runStage4B13PreflightReadOnly(
  env: NodeJS.ProcessEnv = process.env
): Promise<Stage4B13PreflightReport> {
  const markers = registerSecretMarkers(env);
  const directRaw = env.DATABASE_URL_DIRECT?.trim() || '';
  const blockingReasons: string[] = [];

  const activeDriver = getActiveDriver();
  const sourceFrozen = isSourceFrozen();

  // Check HMAC Secrets strictly in memory without ever printing or persisting values
  const primaryRaw = env.AUTH_RATE_LIMIT_HMAC_SECRET;
  const primaryConfigured = typeof primaryRaw === 'string' && primaryRaw.trim().length > 0;
  let primaryValid = false;
  let primaryErr: string | undefined;
  try {
    validateHmacSecret(primaryRaw, 'AUTH_RATE_LIMIT_HMAC_SECRET');
    primaryValid = true;
  } catch (err) {
    primaryErr = sanitizeDiagnosticError(err, markers);
    blockingReasons.push(primaryErr);
  }

  const prevRaw = env.AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS;
  const prevConfigured = typeof prevRaw === 'string' && prevRaw.trim().length > 0;
  let prevValidAndDistinct: boolean | null = null;
  let prevErr: string | undefined;
  let resolvePostgresModeOk = false;

  try {
    resolveRateLimitHmacSecrets({ driver: 'postgres', env });
    resolvePostgresModeOk = true;
    if (prevConfigured) {
      prevValidAndDistinct = true;
    }
  } catch (err) {
    const msg = sanitizeDiagnosticError(err, markers);
    if (prevConfigured) {
      prevValidAndDistinct = false;
      prevErr = msg;
    }
    if (!blockingReasons.includes(msg)) {
      blockingReasons.push(msg);
    }
  }

  // Parse DATABASE_URL_DIRECT & inspect TLS / Fingerprint
  let parsedUrl: URL | null = null;
  try {
    if (directRaw) parsedUrl = new URL(directRaw);
  } catch {
    parsedUrl = null;
  }

  const hostnameLower = parsedUrl?.hostname.toLowerCase() ?? '';
  const isLocalhost =
    hostnameLower === 'localhost' ||
    hostnameLower === '127.0.0.1' ||
    hostnameLower === '::1' ||
    hostnameLower === '[::1]';

  const targetFingerprint =
    parsedUrl && hostnameLower
      ? crypto.createHash('sha256').update(hostnameLower).digest('hex').slice(0, 12)
      : null;
  const matchesExpectedTestBranch =
    targetFingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT;

  const sslResolved = directRaw
    ? resolveSslConfig(directRaw, env.NODE_ENV?.toLowerCase() === 'production')
    : false;
  const rejectUnauthorized =
    typeof sslResolved === 'object' && sslResolved !== null
      ? sslResolved.rejectUnauthorized === true
      : false;
  const allowUnauthorizedDevDisabled =
    env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true';

  if (!directRaw || !parsedUrl) {
    blockingReasons.push('DATABASE_URL_DIRECT tidak tersedia atau tidak valid.');
  }
  if (!isLocalhost && (!rejectUnauthorized || !allowUnauthorizedDevDisabled)) {
    blockingReasons.push('TLS rejectUnauthorized=true wajib aktif untuk koneksi non-localhost.');
  }
  if (!matchesExpectedTestBranch) {
    blockingReasons.push(
      `Fingerprint (${targetFingerprint}) tidak cocok dengan target codepath-etl-test (${EXPECTED_TEST_ENDPOINT_FINGERPRINT}).`
    );
  }

  // Read Drizzle migration journal & compute file hashes locally (read-only)
  const migrationsDir = path.resolve(process.cwd(), 'drizzle', 'migrations');
  const journalPath = path.join(migrationsDir, 'meta', '_journal.json');
  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf-8')) as {
    entries: Array<{ idx: number; tag: string; when: number }>;
  };

  const journalMeta = journal.entries.map((entry) => {
    const sqlPath = path.join(migrationsDir, `${entry.tag}.sql`);
    const content = fs.readFileSync(sqlPath, 'utf-8');
    const sha256 = crypto.createHash('sha256').update(content).digest('hex');
    return {
      tag: entry.tag,
      when: entry.when,
      sha256,
    };
  });

  let select1Ok = false;
  let currentDatabase: string | null = null;
  let currentSchema: string | null = null;
  let statementTimeoutMs: string | null = null;
  let pgAppliedCount = 0;
  const recordedHashes = new Set<string>();
  const recordedCreatedAts = new Set<string>();

  const b6IndexCheck = {
    exists: false,
    isUnique: false,
    isValid: false,
    isReady: false,
    isLive: false,
    indexDef: null as string | null,
  };

  const schemaConflictCheck = {
    authRateLimitsTableExists: false,
    conflictingConstraints: [] as string[],
    conflictingIndexes: [] as string[],
    hasConflicts: false,
  };

  const foundBaselineTables: string[] = [];
  let totalBaselineRows = 0;

  if (directRaw && parsedUrl && (isLocalhost || rejectUnauthorized)) {
    const poolConfig = createPoolConfig(directRaw);
    const pool = new pg.Pool({
      ...poolConfig,
      connectionString: sanitizeConnectionStringSslParams(directRaw),
      max: 1,
      idleTimeoutMillis: 2000,
      connectionTimeoutMillis: 5000,
      allowExitOnIdle: true,
    });

    let client: pg.PoolClient | null = null;
    let txActive = false;
    try {
      client = await pool.connect();
      await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      txActive = true;
      await client.query("SET LOCAL statement_timeout = '10000'");

      const ctxRes = await client.query(
        'SELECT 1 AS ok, current_database() AS db_name, current_schema() AS schema_name, current_setting(\'statement_timeout\') AS stmt_timeout'
      );
      const ctxRow = ctxRes.rows[0] as
        | { ok?: unknown; db_name?: unknown; schema_name?: unknown; stmt_timeout?: unknown }
        | undefined;
      select1Ok = Number(ctxRow?.ok) === 1;
      currentDatabase = ctxRow?.db_name ? String(ctxRow.db_name) : null;
      currentSchema = ctxRow?.schema_name ? String(ctxRow.schema_name) : null;
      statementTimeoutMs = ctxRow?.stmt_timeout ? String(ctxRow.stmt_timeout) : null;

      // Drizzle migrations table
      const migRes = await client.query(
        'SELECT id, hash, created_at FROM "drizzle"."__drizzle_migrations" ORDER BY id ASC'
      );
      pgAppliedCount = migRes.rows.length;
      for (const r of migRes.rows as Array<{ hash?: unknown; created_at?: unknown }>) {
        if (r.hash) recordedHashes.add(String(r.hash));
        if (r.created_at !== null && r.created_at !== undefined) {
          recordedCreatedAts.add(String(r.created_at));
        }
      }

      // Check B.6 partial unique index
      const b6Res = await client.query(`
        SELECT
          pi.indisunique AS is_unique,
          pi.indisvalid AS is_valid,
          pi.indisready AS is_ready,
          pi.indislive AS is_live,
          pg_get_indexdef(idx_cls.oid) AS index_def
        FROM pg_index pi
        JOIN pg_class tbl_cls ON tbl_cls.oid = pi.indrelid
        JOIN pg_namespace tbl_ns ON tbl_ns.oid = tbl_cls.relnamespace
        JOIN pg_class idx_cls ON idx_cls.oid = pi.indexrelid
        WHERE tbl_ns.nspname = 'public'
          AND tbl_cls.relname = 'admin_invitations'
          AND idx_cls.relname = 'uq_admin_invitations_pending_email'
      `);
      if (b6Res.rows[0]) {
        const b6Row = b6Res.rows[0] as Record<string, unknown>;
        b6IndexCheck.exists = true;
        b6IndexCheck.isUnique = Boolean(b6Row.is_unique);
        b6IndexCheck.isValid = Boolean(b6Row.is_valid);
        b6IndexCheck.isReady = Boolean(b6Row.is_ready);
        b6IndexCheck.isLive = Boolean(b6Row.is_live);
        b6IndexCheck.indexDef = b6Row.index_def ? String(b6Row.index_def) : null;
      }

      // Check schema conflicts for auth_rate_limits
      const arlTblRes = await client.query(
        "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'auth_rate_limits') AS exists_flag"
      );
      schemaConflictCheck.authRateLimitsTableExists = Boolean(arlTblRes.rows[0]?.exists_flag);

      const arlConRes = await client.query(`
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_namespace n ON n.oid = c.connamespace
        WHERE n.nspname = 'public'
          AND c.conname IN (
            'auth_rate_limits_pkey',
            'chk_auth_rate_limits_scope',
            'chk_auth_rate_limits_attempts_positive',
            'chk_auth_rate_limits_rate_key_format'
          )
        ORDER BY c.conname ASC
      `);
      schemaConflictCheck.conflictingConstraints = arlConRes.rows.map((r: { conname: unknown }) =>
        String(r.conname)
      );

      const arlIdxRes = await client.query(`
        SELECT indexname
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND (
            tablename = 'auth_rate_limits'
            OR indexname IN (
              'auth_rate_limits_pkey',
              'idx_auth_rate_limits_expires_at',
              'idx_auth_rate_limits_scope_expires_at'
            )
          )
        ORDER BY indexname ASC
      `);
      schemaConflictCheck.conflictingIndexes = arlIdxRes.rows.map((r: { indexname: unknown }) =>
        String(r.indexname)
      );
      schemaConflictCheck.hasConflicts =
        schemaConflictCheck.authRateLimitsTableExists ||
        schemaConflictCheck.conflictingConstraints.length > 0 ||
        schemaConflictCheck.conflictingIndexes.length > 0;

      // Baseline 27 tables + 1,392 total rows
      const tblRes = await client.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"
      );
      const existingSet = new Set(tblRes.rows.map((r: { table_name: unknown }) => String(r.table_name)));

      for (const tbl of EXPECTED_PG_TABLES) {
        if (existingSet.has(tbl)) {
          foundBaselineTables.push(tbl);
          const cntRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM "public"."${tbl}"`);
          totalBaselineRows += Number(cntRes.rows[0]?.cnt ?? 0);
        }
      }

      await client.query('COMMIT');
      txActive = false;
    } catch (err) {
      if (client && txActive) {
        await client.query('ROLLBACK').catch(() => undefined);
      }
      blockingReasons.push(sanitizeDiagnosticError(err, markers));
    } finally {
      if (client) client.release();
      await pool.end().catch(() => undefined);
    }
  }

  const missingBaselineTables = EXPECTED_PG_TABLES.filter(
    (t) => !foundBaselineTables.includes(t)
  );
  const targetSchemaIsPublic = currentSchema === 'public';
  const matches1392Baseline =
    missingBaselineTables.length === 0 && totalBaselineRows === 1392;

  if (!select1Ok) blockingReasons.push('SELECT 1 pada DATABASE_URL_DIRECT gagal.');
  if (!targetSchemaIsPublic) blockingReasons.push(`current_schema() adalah '${currentSchema}', bukan 'public'.`);
  if (!b6IndexCheck.exists || !b6IndexCheck.isValid || !b6IndexCheck.isReady) {
    blockingReasons.push('Index B.6 uq_admin_invitations_pending_email belum valid/ready.');
  }
  if (schemaConflictCheck.hasConflicts) {
    blockingReasons.push('Ditemukan objek auth_rate_limits yang sudah ada/konflik di schema public.');
  }
  if (!matches1392Baseline) {
    blockingReasons.push(
      `Baseline mismatch: tables=${foundBaselineTables.length}/27, rows=${totalBaselineRows}/1392.`
    );
  }

  const migrationEntries = journalMeta.map((m) => ({
    tag: m.tag,
    when: m.when,
    sha256: m.sha256,
    recordedInDrizzleTable:
      recordedHashes.has(m.sha256) || recordedCreatedAts.has(String(m.when)),
  }));

  const report: Stage4B13PreflightReport = {
    checkedAt: new Date().toISOString(),
    stage: '4B.13_PRE_MIGRATION_PREFLIGHT',
    writesPerformed: false,
    ddlExecuted: false,
    runtime: {
      activeDriver,
      sourceFrozen,
    },
    connectionSource: 'DATABASE_URL_DIRECT',
    tls: {
      rejectUnauthorized,
      allowUnauthorizedDevDisabled,
      isLocalhost,
    },
    fingerprint: {
      algorithm: 'sha256-hostname-prefix-12',
      targetFingerprint,
      expectedFingerprint: EXPECTED_TEST_ENDPOINT_FINGERPRINT,
      matchesExpectedTestBranch,
    },
    sessionContext: {
      select1Ok,
      currentDatabase,
      currentSchema,
      targetSchemaIsPublic,
      statementTimeoutMs,
    },
    secrets: {
      authRateLimitHmacPrimary: {
        configured: primaryConfigured,
        valid: primaryValid,
        ...(primaryErr ? { error: primaryErr } : {}),
      },
      authRateLimitHmacPrevious: {
        configured: prevConfigured,
        validAndDistinct: prevValidAndDistinct,
        ...(prevErr ? { error: prevErr } : {}),
      },
      resolvePostgresModeOk,
      secretMarkersRegistered: markers.length > 0,
    },
    migrations: {
      journalTags: journalMeta.map((m) => m.tag),
      pgAppliedCount,
      entries: migrationEntries,
    },
    b6IndexCheck,
    schemaConflictCheck,
    baselineIntegrity: {
      expectedBaselineTableCount: EXPECTED_PG_TABLES.length,
      foundBaselineTableCount: foundBaselineTables.length,
      missingBaselineTables,
      totalBaselineRows,
      matches1392Baseline,
    },
    overallPreflightPass: blockingReasons.length === 0,
    blockingReasons,
  };

  let serialized = JSON.stringify(report, null, 2);
  for (const marker of markers) {
    if (marker && serialized.includes(marker)) {
      serialized = serialized.split(marker).join('[REDACTED]');
    }
  }

  const outPath = path.resolve(process.cwd(), 'data', 'pg-stage4b13-preflight-report.json');
  const tmpPath = `${outPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, serialized, 'utf-8');
  fs.renameSync(tmpPath, outPath);

  console.info(
    `[CodePath Stage4B13 Preflight] pass=${report.overallPreflightPass} db=${currentDatabase} schema=${currentSchema} fingerprint_match=${matchesExpectedTestBranch} hmac_configured=${primaryConfigured} hmac_valid=${primaryValid} b6_valid=${b6IndexCheck.isValid} conflicts=${schemaConflictCheck.hasConflicts} baseline=${foundBaselineTables.length}/27:${totalBaselineRows}`
  );

  return report;
}
