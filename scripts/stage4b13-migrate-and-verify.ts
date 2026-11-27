import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from '../src/db/schema';
import {
  createPoolConfig,
  resolveSslConfig,
  sanitizeConnectionStringSslParams,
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

export interface Stage4B13MigrationReport {
  checkedAt: string;
  stage: '4B.13_MIGRATION_AND_POST_VERIFY';
  driverUnchanged: boolean;
  activeDriver: 'json' | 'postgres';
  sourceFrozen: boolean;
  connectionSource: 'DATABASE_URL_DIRECT';
  tls: {
    rejectUnauthorized: boolean;
    allowUnauthorizedDevDisabled: boolean;
    isLocalhost: boolean;
  };
  fingerprint: {
    targetFingerprint: string | null;
    expectedFingerprint: string;
    matchesExpectedTestBranch: boolean;
  };
  sessionContext: {
    select1Ok: boolean;
    currentDatabase: string | null;
    currentSchema: string | null;
    targetSchemaIsPublic: boolean;
    statementTimeout: string | null;
  };
  secrets: {
    primaryConfigured: boolean;
    primaryValid: boolean;
    previousConfigured: boolean;
    resolvePostgresModeOk: boolean;
  };
  migrationExecution: {
    attempted: boolean;
    migrationsBeforeCount: number;
    migrationsAfterCount: number;
    newlyAppliedCount: number;
    recordedEntries: Array<{ id: unknown; hash: string; createdAt: string | null }>;
    journalEntriesCount: number;
    allJournalHashesRecorded: boolean;
  };
  postVerification: {
    publicBaseTableCount: number;
    expectedAll28TablesPresent: boolean;
    missingFrom28: string[];
    authRateLimitsExists: boolean;
    columns: Array<{
      columnName: string;
      dataType: string;
      udtName: string;
      characterMaximumLength: number | null;
      isNullable: boolean;
      columnDefault: string | null;
    }>;
    exact7ColumnsMatch: boolean;
    constraints: Array<{
      constraintName: string;
      constraintType: string;
      definition: string;
    }>;
    hasExpected1PkAnd3Checks: boolean;
    indexes: Array<{
      indexName: string;
      isUnique: boolean;
      isPrimary: boolean;
      isValid: boolean;
      isReady: boolean;
      isLive: boolean;
      indexDef: string;
    }>;
    hasExpected3ValidIndexes: boolean;
    b6IndexStillValid: boolean;
    baseline27TablesTotalRows: number;
    authRateLimitsRowCount: number;
    baseline1392Untouched: boolean;
  };
  allVerified: boolean;
  errors: string[];
}

const BASELINE_27_TABLES = EXPECTED_PG_TABLES.filter(
  (t) => t !== 'auth_rate_limits'
);

const EXPECTED_7_COLUMNS = [
  'rate_key',
  'scope',
  'attempts',
  'window_reset_at',
  'blocked_until',
  'expires_at',
  'updated_at',
];

const EXPECTED_3_CHECK_NAMES = [
  'chk_auth_rate_limits_scope',
  'chk_auth_rate_limits_attempts_positive',
  'chk_auth_rate_limits_rate_key_format',
];

const EXPECTED_3_INDEX_NAMES = [
  'auth_rate_limits_pkey',
  'idx_auth_rate_limits_expires_at',
  'idx_auth_rate_limits_scope_expires_at',
];

function registerSecretMarkers(env: NodeJS.ProcessEnv): string[] {
  const base = new Set<string>(collectSensitiveMarkers(env));
  for (const key of [
    'AUTH_RATE_LIMIT_HMAC_SECRET',
    'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS',
  ]) {
    const val = env[key]?.trim();
    if (val && val.length >= 4) base.add(val);
    const raw = env[key];
    if (raw && raw.length >= 4) base.add(raw);
  }
  return Array.from(base).sort((a, b) => b.length - a.length);
}

export async function runStage4B13MigrateAndVerify(
  env: NodeJS.ProcessEnv = process.env
): Promise<Stage4B13MigrationReport> {
  const markers = registerSecretMarkers(env);
  const errors: string[] = [];
  const activeDriver = getActiveDriver();
  const sourceFrozen = isSourceFrozen();
  const driverUnchanged = activeDriver === 'json' && !sourceFrozen;

  if (!driverUnchanged) {
    errors.push(
      `Driver/freeze guard gagal: activeDriver=${activeDriver}, sourceFrozen=${sourceFrozen}.`
    );
  }

  // Secret validation without printing any value
  const primaryRaw = env.AUTH_RATE_LIMIT_HMAC_SECRET;
  const primaryConfigured = typeof primaryRaw === 'string' && primaryRaw.trim().length > 0;
  let primaryValid = false;
  let resolvePostgresModeOk = false;
  const prevConfigured =
    typeof env.AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS === 'string' &&
    env.AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS.trim().length > 0;

  try {
    validateHmacSecret(primaryRaw, 'AUTH_RATE_LIMIT_HMAC_SECRET');
    primaryValid = true;
    resolveRateLimitHmacSecrets({ driver: 'postgres', env });
    resolvePostgresModeOk = true;
  } catch (err) {
    errors.push(sanitizeDiagnosticError(err, markers));
  }

  // Direct URL, TLS & Fingerprint check BEFORE touching any DDL/migration
  const directRaw = env.DATABASE_URL_DIRECT?.trim() || '';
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
    errors.push('DATABASE_URL_DIRECT tidak tersedia atau tidak valid.');
  }
  if (!isLocalhost && (!rejectUnauthorized || !allowUnauthorizedDevDisabled)) {
    errors.push('TLS rejectUnauthorized=true wajib aktif.');
  }
  if (!matchesExpectedTestBranch) {
    errors.push(
      `ABORTED: Fingerprint (${targetFingerprint}) tidak cocok dengan target codepath-etl-test (${EXPECTED_TEST_ENDPOINT_FINGERPRINT}).`
    );
  }

  const migrationsDir = path.resolve(process.cwd(), 'drizzle', 'migrations');
  const journalPath = path.join(migrationsDir, 'meta', '_journal.json');
  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf-8')) as {
    entries: Array<{ idx: number; tag: string; when: number }>;
  };

  let select1Ok = false;
  let currentDatabase: string | null = null;
  let currentSchema: string | null = null;
  let statementTimeout: string | null = null;
  let attempted = false;
  let migrationsBeforeCount = 0;
  let migrationsAfterCount = 0;
  let recordedEntries: Array<{ id: unknown; hash: string; createdAt: string | null }> = [];
  let publicBaseTableCount = 0;
  let existingTablesSet = new Set<string>();
  let columns: Stage4B13MigrationReport['postVerification']['columns'] = [];
  let constraints: Stage4B13MigrationReport['postVerification']['constraints'] = [];
  let indexes: Stage4B13MigrationReport['postVerification']['indexes'] = [];
  let b6IndexStillValid = false;
  let baseline27TablesTotalRows = 0;
  let authRateLimitsRowCount = -1;

  if (errors.length === 0) {
    const poolConfig = createPoolConfig(directRaw);
    const pool = new pg.Pool({
      ...poolConfig,
      connectionString: sanitizeConnectionStringSslParams(directRaw),
      max: 2,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 10000,
      allowExitOnIdle: true,
    });

    try {
      // Pre-migration live session verification
      const preClient = await pool.connect();
      try {
        await preClient.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        await preClient.query("SET LOCAL statement_timeout = '10000'");
        const ctxRes = await preClient.query(
          "SELECT 1 AS ok, current_database() AS db_name, current_schema() AS schema_name, current_setting('statement_timeout') AS stmt_timeout"
        );
        const ctxRow = ctxRes.rows[0] as Record<string, unknown> | undefined;
        select1Ok = Number(ctxRow?.ok) === 1;
        currentDatabase = ctxRow?.db_name ? String(ctxRow.db_name) : null;
        currentSchema = ctxRow?.schema_name ? String(ctxRow.schema_name) : null;
        statementTimeout = ctxRow?.stmt_timeout ? String(ctxRow.stmt_timeout) : null;

        const preMigRes = await preClient.query(
          'SELECT id, hash, created_at FROM "drizzle"."__drizzle_migrations" ORDER BY id ASC'
        );
        migrationsBeforeCount = preMigRes.rows.length;
        await preClient.query('COMMIT');
      } catch (err) {
        await preClient.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        preClient.release();
      }

      if (!select1Ok || currentSchema !== 'public') {
        errors.push(
          `Pre-migration context check gagal: select1Ok=${select1Ok}, currentSchema=${currentSchema}.`
        );
      } else {
        // Execute Drizzle migrations in journal order (0001_lean_starbolt, 0002_mushy_iron_patriot)
        // Strict no-auto-rollback rule: on error, catch & persist failure state without DROP TABLE.
        attempted = true;
        const drizzleDb = drizzle(pool, { schema });
        await migrate(drizzleDb, { migrationsFolder: migrationsDir });
      }

      // Post-migration verification inside REPEATABLE READ READ ONLY
      const verifyClient = await pool.connect();
      try {
        await verifyClient.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        await verifyClient.query("SET LOCAL statement_timeout = '10000'");

        const migRes = await verifyClient.query(
          'SELECT id, hash, created_at FROM "drizzle"."__drizzle_migrations" ORDER BY id ASC'
        );
        migrationsAfterCount = migRes.rows.length;
        recordedEntries = (migRes.rows as Array<Record<string, unknown>>).map((r) => ({
          id: r.id,
          hash: String(r.hash ?? ''),
          createdAt: r.created_at !== null && r.created_at !== undefined ? String(r.created_at) : null,
        }));

        const tblRes = await verifyClient.query(
          "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"
        );
        existingTablesSet = new Set(
          (tblRes.rows as Array<{ table_name: unknown }>).map((r) => String(r.table_name))
        );
        publicBaseTableCount = existingTablesSet.size;

        if (existingTablesSet.has('auth_rate_limits')) {
          const colRes = await verifyClient.query(`
            SELECT
              column_name,
              data_type,
              udt_name,
              character_maximum_length,
              is_nullable,
              column_default
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'auth_rate_limits'
            ORDER BY ordinal_position ASC
          `);
          columns = (colRes.rows as Array<Record<string, unknown>>).map((r) => ({
            columnName: String(r.column_name),
            dataType: String(r.data_type),
            udtName: String(r.udt_name),
            characterMaximumLength:
              r.character_maximum_length === null || r.character_maximum_length === undefined
                ? null
                : Number(r.character_maximum_length),
            isNullable: String(r.is_nullable).toUpperCase() === 'YES',
            columnDefault:
              r.column_default !== null && r.column_default !== undefined
                ? String(r.column_default)
                : null,
          }));

          const conRes = await verifyClient.query(`
            SELECT
              c.conname AS constraint_name,
              CASE c.contype
                WHEN 'p' THEN 'PRIMARY KEY'
                WHEN 'u' THEN 'UNIQUE'
                WHEN 'c' THEN 'CHECK'
                ELSE c.contype::text
              END AS constraint_type,
              pg_get_constraintdef(c.oid) AS definition
            FROM pg_constraint c
            JOIN pg_class rel ON rel.oid = c.conrelid
            JOIN pg_namespace n ON n.oid = rel.relnamespace
            WHERE n.nspname = 'public' AND rel.relname = 'auth_rate_limits'
            ORDER BY c.contype, c.conname
          `);
          constraints = (conRes.rows as Array<Record<string, unknown>>).map((r) => ({
            constraintName: String(r.constraint_name),
            constraintType: String(r.constraint_type),
            definition: String(r.definition),
          }));

          const idxRes = await verifyClient.query(`
            SELECT
              idx_cls.relname AS index_name,
              pi.indisunique AS is_unique,
              pi.indisprimary AS is_primary,
              pi.indisvalid AS is_valid,
              pi.indisready AS is_ready,
              pi.indislive AS is_live,
              pg_get_indexdef(idx_cls.oid) AS index_def
            FROM pg_index pi
            JOIN pg_class tbl_cls ON tbl_cls.oid = pi.indrelid
            JOIN pg_namespace tbl_ns ON tbl_ns.oid = tbl_cls.relnamespace
            JOIN pg_class idx_cls ON idx_cls.oid = pi.indexrelid
            WHERE tbl_ns.nspname = 'public' AND tbl_cls.relname = 'auth_rate_limits'
            ORDER BY idx_cls.relname ASC
          `);
          indexes = (idxRes.rows as Array<Record<string, unknown>>).map((r) => ({
            indexName: String(r.index_name),
            isUnique: Boolean(r.is_unique),
            isPrimary: Boolean(r.is_primary),
            isValid: Boolean(r.is_valid),
            isReady: Boolean(r.is_ready),
            isLive: Boolean(r.is_live),
            indexDef: String(r.index_def),
          }));

          const arlCnt = await verifyClient.query(
            'SELECT COUNT(*)::int AS cnt FROM "public"."auth_rate_limits"'
          );
          authRateLimitsRowCount = Number(arlCnt.rows[0]?.cnt ?? -1);
        }

        // Verify B.6 partial unique index remains intact & valid
        const b6Res = await verifyClient.query(`
          SELECT pi.indisunique, pi.indisvalid, pi.indisready, pi.indislive
          FROM pg_index pi
          JOIN pg_class tbl_cls ON tbl_cls.oid = pi.indrelid
          JOIN pg_namespace tbl_ns ON tbl_ns.oid = tbl_cls.relnamespace
          JOIN pg_class idx_cls ON idx_cls.oid = pi.indexrelid
          WHERE tbl_ns.nspname = 'public'
            AND tbl_cls.relname = 'admin_invitations'
            AND idx_cls.relname = 'uq_admin_invitations_pending_email'
        `);
        const b6Row = b6Res.rows[0] as Record<string, unknown> | undefined;
        b6IndexStillValid = Boolean(
          b6Row &&
            b6Row.indisunique &&
            b6Row.indisvalid &&
            b6Row.indisready &&
            b6Row.indislive
        );

        // Verify baseline 27 tables preserve exact 1,392 rows
        for (const tbl of BASELINE_27_TABLES) {
          if (existingTablesSet.has(tbl)) {
            const cRes = await verifyClient.query(`SELECT COUNT(*)::int AS cnt FROM "public"."${tbl}"`);
            baseline27TablesTotalRows += Number(cRes.rows[0]?.cnt ?? 0);
          }
        }

        await verifyClient.query('COMMIT');
      } catch (err) {
        await verifyClient.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        verifyClient.release();
      }
    } catch (err) {
      errors.push(sanitizeDiagnosticError(err, markers));
    } finally {
      await pool.end().catch(() => undefined);
    }
  }

  const all28Tables = [...BASELINE_27_TABLES, 'auth_rate_limits'];
  const missingFrom28 = all28Tables.filter((t) => !existingTablesSet.has(t));
  const authRateLimitsExists = existingTablesSet.has('auth_rate_limits');
  const exact7ColumnsMatch =
    columns.length === 7 &&
    EXPECTED_7_COLUMNS.every((colName, idx) => columns[idx]?.columnName === colName);
  const pkConstraints = constraints.filter((c) => c.constraintType === 'PRIMARY KEY');
  const checkConstraints = constraints.filter((c) => c.constraintType === 'CHECK');
  const hasExpected1PkAnd3Checks =
    pkConstraints.length === 1 &&
    pkConstraints[0]?.constraintName === 'auth_rate_limits_pkey' &&
    checkConstraints.length === 3 &&
    EXPECTED_3_CHECK_NAMES.every((name) =>
      checkConstraints.some((c) => c.constraintName === name)
    );
  const hasExpected3ValidIndexes =
    indexes.length === 3 &&
    EXPECTED_3_INDEX_NAMES.every((idxName) =>
      indexes.some(
        (idx) => idx.indexName === idxName && idx.isValid && idx.isReady && idx.isLive
      )
    );
  const baseline1392Untouched =
    missingFrom28.length === 0 &&
    baseline27TablesTotalRows === 1392 &&
    authRateLimitsRowCount === 0;

  const journalWhenSet = new Set(journal.entries.map((e) => String(e.when)));
  const recordedCreatedAtSet = new Set(
    recordedEntries.map((r) => r.createdAt).filter((v): v is string => Boolean(v))
  );
  const allJournalHashesRecorded =
    recordedEntries.length >= journal.entries.length &&
    Array.from(journalWhenSet).every((w) => recordedCreatedAtSet.has(w));

  const allVerified =
    errors.length === 0 &&
    driverUnchanged &&
    matchesExpectedTestBranch &&
    (isLocalhost || (rejectUnauthorized && allowUnauthorizedDevDisabled)) &&
    select1Ok &&
    currentSchema === 'public' &&
    primaryValid &&
    resolvePostgresModeOk &&
    allJournalHashesRecorded &&
    publicBaseTableCount === 28 &&
    missingFrom28.length === 0 &&
    authRateLimitsExists &&
    exact7ColumnsMatch &&
    hasExpected1PkAnd3Checks &&
    hasExpected3ValidIndexes &&
    b6IndexStillValid &&
    baseline1392Untouched;

  const report: Stage4B13MigrationReport = {
    checkedAt: new Date().toISOString(),
    stage: '4B.13_MIGRATION_AND_POST_VERIFY',
    driverUnchanged,
    activeDriver,
    sourceFrozen,
    connectionSource: 'DATABASE_URL_DIRECT',
    tls: {
      rejectUnauthorized,
      allowUnauthorizedDevDisabled,
      isLocalhost,
    },
    fingerprint: {
      targetFingerprint,
      expectedFingerprint: EXPECTED_TEST_ENDPOINT_FINGERPRINT,
      matchesExpectedTestBranch,
    },
    sessionContext: {
      select1Ok,
      currentDatabase,
      currentSchema,
      targetSchemaIsPublic: currentSchema === 'public',
      statementTimeout,
    },
    secrets: {
      primaryConfigured,
      primaryValid,
      previousConfigured: prevConfigured,
      resolvePostgresModeOk,
    },
    migrationExecution: {
      attempted,
      migrationsBeforeCount,
      migrationsAfterCount,
      newlyAppliedCount: Math.max(0, migrationsAfterCount - migrationsBeforeCount),
      recordedEntries,
      journalEntriesCount: journal.entries.length,
      allJournalHashesRecorded,
    },
    postVerification: {
      publicBaseTableCount,
      expectedAll28TablesPresent: missingFrom28.length === 0,
      missingFrom28,
      authRateLimitsExists,
      columns,
      exact7ColumnsMatch,
      constraints,
      hasExpected1PkAnd3Checks,
      indexes,
      hasExpected3ValidIndexes,
      b6IndexStillValid,
      baseline27TablesTotalRows,
      authRateLimitsRowCount,
      baseline1392Untouched,
    },
    allVerified,
    errors,
  };

  let serialized = JSON.stringify(report, null, 2);
  for (const marker of markers) {
    if (marker && serialized.includes(marker)) {
      serialized = serialized.split(marker).join('[REDACTED]');
    }
  }

  const outPath = path.resolve(process.cwd(), 'data', 'pg-stage4b13-migration-report.json');
  const tmpPath = `${outPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, serialized, 'utf-8');
  fs.renameSync(tmpPath, outPath);

  console.info(
    `[CodePath Stage4B13 Migration] verified=${allVerified} migrations=${migrationsBeforeCount}->${migrationsAfterCount} tables=${publicBaseTableCount}/28 arl_rows=${authRateLimitsRowCount} baseline_rows=${baseline27TablesTotalRows} b6_valid=${b6IndexStillValid}`
  );

  return report;
}
