import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getTableColumns } from 'drizzle-orm';
import {
  EXPECTED_PG_TABLES,
  OpsReadinessService,
  MinimalPgClient,
  MinimalPgPool,
  MinimalSmtpTransporter,
  runInternalStartupReadinessCheck,
} from './services/ops-readiness.service';
import {
  ETL_LOAD_PLAN,
  mapAndValidateJsonData,
} from '../../scripts/migrate-json-to-pg';
import type { DatabaseSchema } from './types';

function createTempDataFixture(): {
  tempDir: string;
  sourceFilePath: string;
  reportFilePath: string;
  initialSourceSha256: string;
  cleanup: () => void;
} {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codepath-ops-readiness-'));
  const realDbPath = path.resolve(process.cwd(), 'data', 'database.json');
  const sourceFilePath = path.join(tempDir, 'database.json');
  const reportFilePath = path.join(tempDir, 'ops-readiness-report.json');

  const raw = fs.readFileSync(realDbPath, 'utf-8');
  fs.writeFileSync(sourceFilePath, raw, 'utf-8');
  const initialSourceSha256 = crypto.createHash('sha256').update(raw, 'utf-8').digest('hex');

  return {
    tempDir,
    sourceFilePath,
    reportFilePath,
    initialSourceSha256,
    cleanup: () => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

describe('OpsReadinessService — Security, Zero-Secret Leakage & Read-Only Verification', () => {
  test('never leaks Secrets, hosts, passwords, or URLs in report JSON even when probes succeed', async () => {
    const fixture = createTempDataFixture();
    try {
      const secretPooled = 'postgres://super_secret_user:UltraSecretPgPass123!@ep-hidden-pooler.ap-southeast-1.aws.neon.tech/codepath_prod?sslmode=require';
      const secretDirect = 'postgres://super_secret_user:UltraSecretPgPass123!@ep-hidden.ap-southeast-1.aws.neon.tech/codepath_prod?sslmode=require';
      const secretPublicUrl = 'https://secret-preview.codepath.internal:8443/app';
      const secretAdminPass = 'VerySecretAdminPass#2026!';
      const secretSmtpHost = 'smtp.secret-relay.internal';
      const secretSmtpUser = 'mailer-secret@codepath.internal';
      const secretSmtpPass = 'SmtpSecretPass999!';
      const secretSmtpFrom = '"CodePath Secret" <mailer-secret@codepath.internal>';
      const secretHmacPrimary = 'Stage4B13PrimaryHmacSecret!9f4e2a8c1b7d6035';
      const secretHmacPrevious = 'Stage4B13PreviousHmacSecret!3c8a71e5d2904b6f';

      let pgPoolEndedCount = 0;
      let smtpClosedCount = 0;
      let smtpSendMailCalled = false;

      const queriesExecuted: string[] = [];

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL: secretPooled,
          DATABASE_URL_DIRECT: secretDirect,
          PUBLIC_APP_URL: secretPublicUrl,
          SUPER_ADMIN_PASSWORD: secretAdminPass,
          SMTP_HOST: secretSmtpHost,
          SMTP_PORT: '465',
          SMTP_USER: secretSmtpUser,
          SMTP_PASS: secretSmtpPass,
          SMTP_FROM: secretSmtpFrom,
          AUTH_RATE_LIMIT_HMAC_SECRET: secretHmacPrimary,
          AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS: secretHmacPrevious,
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        createPgPool: (): MinimalPgPool => ({
          query: async (sqlText: string) => {
            queriesExecuted.push(sqlText);
            if (sqlText.includes('SELECT 1')) {
              return { rows: [{ ok: 1 }] };
            }
            return { rows: [{ table_count: EXPECTED_PG_TABLES.length }] };
          },
          end: async () => {
            pgPoolEndedCount += 1;
          },
        }),
        createSmtpTransporter: (): MinimalSmtpTransporter & { sendMail?: () => Promise<void> } => ({
          verify: async () => true,
          close: () => {
            smtpClosedCount += 1;
          },
          sendMail: async () => {
            smtpSendMailCalled = true;
          },
        }),
      });

      const report = await service.runReadinessCheck({ persistReport: true });

      assert.equal(report.mode, 'READ_ONLY_PRE_MIGRATION');
      assert.equal(report.writesPerformed, false);
      assert.equal(report.environment.activeDriver, 'json');
      assert.equal(report.environment.sourceFrozen, false);
      assert.equal(report.environment.publicAppUrl.configured, true);
      assert.equal(report.environment.publicAppUrl.isHttps, true);
      assert.equal(report.environment.superAdminPassword.configured, true);
      assert.equal(report.environment.superAdminPassword.meetsMinLength, true);
      assert.equal(report.environment.authRateLimitHmac.primaryConfigured, true);
      assert.equal(report.environment.authRateLimitHmac.primaryValid, true);
      assert.equal(report.environment.authRateLimitHmac.previousConfigured, true);
      assert.equal(report.environment.authRateLimitHmac.previousValidAndDistinct, true);
      assert.equal(report.environment.authRateLimitHmac.resolvePostgresModeOk, true);

      assert.equal(report.postgres.overallOk, true);
      assert.equal(report.postgres.distinctUrls, true);
      assert.equal(report.postgres.distinctHosts, true);
      assert.equal(report.postgres.tlsEnforcedForBoth, true);
      assert.equal(report.postgres.pooled.select1Ok, true);
      assert.equal(report.postgres.direct.select1Ok, true);
      assert.equal(report.postgres.pooled.tls.rejectUnauthorized, true);
      assert.equal(report.postgres.direct.tls.rejectUnauthorized, true);
      assert.equal(report.postgres.pooled.looksLikePoolerHost, true);
      assert.equal(report.postgres.direct.looksLikePoolerHost, false);

      assert.equal(report.smtp.configured, true);
      assert.equal(report.smtp.verified, true);
      assert.equal(report.smtp.secureTls, true);
      assert.equal(smtpSendMailCalled, false, 'SMTP verify must never call sendMail');

      assert.equal(report.etlDryRun.overallStatus, 'PASS');
      assert.equal(report.etlDryRun.totalErrorRecords, 0);
      assert.equal(report.etlDryRun.totalBrokenFk, 0);
      assert.equal(report.readyForNextStage, true);
      assert.equal(EXPECTED_PG_TABLES.length, 28);
      assert.equal(ETL_LOAD_PLAN.length, 27);
      assert.ok(EXPECTED_PG_TABLES.includes('auth_rate_limits'));

      // Verify all temporary pools/transporters were properly closed
      assert.equal(pgPoolEndedCount, 2);
      assert.equal(smtpClosedCount, 1);

      // Verify only read-only SQL queries ran
      assert.ok(queriesExecuted.every((q) => !/\b(INSERT|UPDATE|DELETE|ALTER|CREATE|DROP|TRUNCATE)\b/i.test(q)));

      // Verify source database.json was not mutated
      const finalSourceSha = crypto
        .createHash('sha256')
        .update(fs.readFileSync(fixture.sourceFilePath, 'utf-8'), 'utf-8')
        .digest('hex');
      assert.equal(finalSourceSha, fixture.initialSourceSha256);

      // Verify persisted report JSON contains zero secrets or hostnames
      const persistedText = fs.readFileSync(fixture.reportFilePath, 'utf-8');
      const reportText = JSON.stringify(report) + '\n' + persistedText;
      for (const secretFragment of [
        secretPooled,
        secretDirect,
        secretPublicUrl,
        secretAdminPass,
        secretSmtpHost,
        secretSmtpUser,
        secretSmtpPass,
        secretSmtpFrom,
        secretHmacPrimary,
        secretHmacPrevious,
        'UltraSecretPgPass123!',
        'ep-hidden-pooler',
        'ep-hidden.ap-southeast-1',
        'secret-preview.codepath.internal',
        'super_secret_user',
      ]) {
        assert.equal(
          reportText.includes(secretFragment),
          false,
          `Secret fragment leaked in readiness report: ${secretFragment}`
        );
      }
    } finally {
      fixture.cleanup();
    }
  });

  test('sanitizes error messages and still closes connections when PG & SMTP probes fail', async () => {
    const fixture = createTempDataFixture();
    try {
      const secretPooled = 'postgres://dbadmin:LeakedPass987!@db.internal-secret.neon.tech/mydb?sslmode=require';
      const secretDirect = 'postgres://dbadmin:LeakedPass987!@db-direct.internal-secret.neon.tech/mydb?sslmode=require';
      const secretSmtpHost = 'mail.secret-provider.local';
      const secretSmtpUser = 'apikey-secret-user';
      const secretSmtpPass = 'SG.SuperSecretTokenXYZ';

      let pgPoolEndedCount = 0;
      let smtpClosedCount = 0;

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL: secretPooled,
          DATABASE_URL_DIRECT: secretDirect,
          PUBLIC_APP_URL: 'http://insecure-example.com',
          SUPER_ADMIN_PASSWORD: 'short',
          SMTP_HOST: secretSmtpHost,
          SMTP_PORT: '587',
          SMTP_USER: secretSmtpUser,
          SMTP_PASS: secretSmtpPass,
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        createPgPool: (): MinimalPgPool => ({
          query: async () => {
            throw new Error(
              `Connection failed for ${secretPooled} on host db.internal-secret.neon.tech`
            );
          },
          end: async () => {
            pgPoolEndedCount += 1;
          },
        }),
        createSmtpTransporter: (): MinimalSmtpTransporter => ({
          verify: async () => {
            throw new Error(
              `Invalid login at ${secretSmtpHost} for ${secretSmtpUser} with ${secretSmtpPass}`
            );
          },
          close: () => {
            smtpClosedCount += 1;
          },
        }),
      });

      const report = await service.runReadinessCheck({ persistReport: true });

      assert.equal(report.postgres.overallOk, false);
      assert.equal(report.smtp.verified, false);
      assert.equal(report.environment.publicAppUrl.isHttps, false);
      assert.equal(report.environment.superAdminPassword.meetsMinLength, false);
      assert.equal(report.readyForNextStage, false);

      assert.equal(pgPoolEndedCount, 2, 'Pool must be closed even on query error');
      assert.equal(smtpClosedCount, 1, 'Transporter must be closed even on verify error');

      const serialized = fs.readFileSync(fixture.reportFilePath, 'utf-8');
      for (const secretFragment of [
        'LeakedPass987!',
        'db.internal-secret.neon.tech',
        secretSmtpHost,
        secretSmtpUser,
        secretSmtpPass,
        'insecure-example.com',
        'postgres://dbadmin',
      ]) {
        assert.equal(
          serialized.includes(secretFragment),
          false,
          `Error sanitizer failed to strip: ${secretFragment}`
        );
      }
    } finally {
      fixture.cleanup();
    }
  });

  test('detects TLS bypass flag DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV=true as not ready', async () => {
    const fixture = createTempDataFixture();
    try {
      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL: 'postgres://u:p@ep-a-pooler.aws.neon.tech/db',
          DATABASE_URL_DIRECT: 'postgres://u:p@ep-a.aws.neon.tech/db',
          DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV: 'true',
          PUBLIC_APP_URL: 'https://app.codepath.id',
          SUPER_ADMIN_PASSWORD: 'StrongPassword#2026',
          SMTP_HOST: 'smtp.example.org',
          SMTP_PORT: '587',
          SMTP_USER: 'user@example.org',
          SMTP_PASS: 'pass1234',
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        createPgPool: () => ({
          query: async (sqlText: string) =>
            sqlText.includes('SELECT 1') ? { rows: [{ ok: 1 }] } : { rows: [{ table_count: 0 }] },
          end: async () => undefined,
        }),
        createSmtpTransporter: () => ({
          verify: async () => true,
          close: () => undefined,
        }),
      });

      const report = await service.runReadinessCheck({ persistReport: false });
      assert.equal(report.postgres.tlsEnforcedForBoth, false);
      assert.equal(report.postgres.overallOk, false);
      assert.equal(report.readyForNextStage, false);
    } finally {
      fixture.cleanup();
    }
  });

  test('inspects existing backups read-only without creating or modifying backup files', async () => {
    const fixture = createTempDataFixture();
    try {
      const backupDir = path.join(fixture.tempDir, 'backups');
      fs.mkdirSync(backupDir, { recursive: true });
      const rawDb = fs.readFileSync(fixture.sourceFilePath, 'utf-8');
      const sha = crypto.createHash('sha256').update(rawDb, 'utf-8').digest('hex');
      const bkpFile = path.join(backupDir, 'codepath-backup-existing.json');
      fs.writeFileSync(bkpFile, rawDb, 'utf-8');
      fs.writeFileSync(
        path.join(backupDir, 'backup-registry.json'),
        JSON.stringify([{ id: 'bkp-1', filename: 'codepath-backup-existing.json', checksum: sha }]),
        'utf-8'
      );

      const service = new OpsReadinessService({
        env: { NODE_ENV: 'test' },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
      });

      const summary = service.inspectExistingBackupsReadOnly();
      assert.equal(summary.status, 'VERIFIED');
      assert.equal(summary.verifiedEntriesCount, 1);
      assert.equal(summary.corruptedEntriesCount, 0);
      assert.equal(fs.readdirSync(backupDir).length, 2, 'Must not add or delete backup files');
    } finally {
      fixture.cleanup();
    }
  });

  test('marks readyForNextStage false when AUTH_RATE_LIMIT_HMAC_SECRET is missing, weak, or identical to PREVIOUS without leaking secret value', async () => {
    const fixture = createTempDataFixture();
    try {
      const strongPrimary = 'StrongPrimaryHmacSecretValue#994411223344';
      const weakSecret = 'changeme-secret-placeholder-1234567890';
      const baseEnv = {
        NODE_ENV: 'development',
        DATABASE_URL: 'postgres://u:p@ep-a-pooler.aws.neon.tech/db',
        DATABASE_URL_DIRECT: 'postgres://u:p@ep-a.aws.neon.tech/db',
        PUBLIC_APP_URL: 'https://app.codepath.id',
        SUPER_ADMIN_PASSWORD: 'StrongPassword#2026',
        SMTP_HOST: 'smtp.example.org',
        SMTP_PORT: '587',
        SMTP_USER: 'user@example.org',
        SMTP_PASS: 'pass1234',
      };
      const makeService = (extraEnv: Record<string, string | undefined>) =>
        new OpsReadinessService({
          env: { ...baseEnv, ...extraEnv },
          dataDir: fixture.tempDir,
          sourceFilePath: fixture.sourceFilePath,
          reportFilePath: fixture.reportFilePath,
          createPgPool: () => ({
            query: async (sqlText: string) =>
              sqlText.includes('SELECT 1')
                ? { rows: [{ ok: 1 }] }
                : { rows: [{ table_count: EXPECTED_PG_TABLES.length }] },
            end: async () => undefined,
          }),
          createSmtpTransporter: () => ({
            verify: async () => true,
            close: () => undefined,
          }),
        });

      const missingReport = await makeService({}).runReadinessCheck({ persistReport: false });
      assert.equal(missingReport.environment.authRateLimitHmac.primaryConfigured, false);
      assert.equal(missingReport.environment.authRateLimitHmac.resolvePostgresModeOk, false);
      assert.equal(missingReport.readyForNextStage, false);

      const weakReport = await makeService({
        AUTH_RATE_LIMIT_HMAC_SECRET: weakSecret,
      }).runReadinessCheck({ persistReport: false });
      assert.equal(weakReport.environment.authRateLimitHmac.primaryConfigured, true);
      assert.equal(weakReport.environment.authRateLimitHmac.primaryValid, false);
      assert.equal(weakReport.readyForNextStage, false);
      assert.equal(JSON.stringify(weakReport).includes(weakSecret), false);

      const identicalPrevReport = await makeService({
        AUTH_RATE_LIMIT_HMAC_SECRET: strongPrimary,
        AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS: strongPrimary,
      }).runReadinessCheck({ persistReport: false });
      assert.equal(identicalPrevReport.environment.authRateLimitHmac.primaryValid, true);
      assert.equal(
        identicalPrevReport.environment.authRateLimitHmac.previousValidAndDistinct,
        false
      );
      assert.equal(
        identicalPrevReport.environment.authRateLimitHmac.resolvePostgresModeOk,
        false
      );
      assert.equal(identicalPrevReport.readyForNextStage, false);
      assert.equal(JSON.stringify(identicalPrevReport).includes(strongPrimary), false);
    } finally {
      fixture.cleanup();
    }
  });
});

describe('OpsReadinessService — Stage 4B.1 Read-Only Live PostgreSQL Inspection', () => {
  test('executes inside REPEATABLE READ READ ONLY transaction, inspects metadata/fingerprint accurately, closes pool/client, and leaks zero secrets', async () => {
    const fixture = createTempDataFixture();
    const stage4b1ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b1-report.json');
    try {
      const secretDirect =
        'postgres://stage4_user:Stage4SecretPass!@ep-test-codepath-etl.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
      const executedQueries: string[] = [];
      let releasedCount = 0;
      let endedCount = 0;

      const mockClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          executedQueries.push(sqlText);
          if (sqlText.startsWith('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')) {
            return { rows: [] };
          }
          if (sqlText.startsWith("SET LOCAL statement_timeout")) {
            return { rows: [] };
          }
          if (sqlText === 'COMMIT' || sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          if (sqlText.includes('SELECT 1 AS ok')) {
            return {
              rows: [
                {
                  ok: 1,
                  db_name: 'neondb',
                  schema_name: 'public',
                  stmt_timeout: '10s',
                },
              ],
            };
          }
          if (sqlText.includes("FROM information_schema.tables WHERE table_schema = 'public'")) {
            return { rows: EXPECTED_PG_TABLES.map((table_name) => ({ table_name })) };
          }
          if (sqlText.includes('SELECT COUNT(*)::int AS cnt FROM "public"."')) {
            return { rows: [{ cnt: 0 }] };
          }
          if (sqlText.includes("table_name = '__drizzle_migrations'")) {
            return { rows: [{ table_schema: 'drizzle' }] };
          }
          if (sqlText.includes('__drizzle_migrations')) {
            return {
              rows: [
                { id: 1, hash: '0000_volatile_silver_fox', created_at: '1794301672835' },
                { id: 2, hash: '0001_lean_starbolt', created_at: '1795421655357' },
                { id: 3, hash: '0002_mushy_iron_patriot', created_at: '1795422245701' },
              ],
            };
          }
          if (sqlText.includes("table_name = 'auth_rate_limits'") && sqlText.includes('information_schema.columns')) {
            return {
              rows: [
                { column_name: 'rate_key' },
                { column_name: 'scope' },
                { column_name: 'attempts' },
                { column_name: 'window_reset_at' },
                { column_name: 'blocked_until' },
                { column_name: 'expires_at' },
                { column_name: 'updated_at' },
              ],
            };
          }
          if (sqlText.includes('FROM pg_index pi') && sqlText.includes("tbl_cls.relname = 'auth_rate_limits'")) {
            return {
              rows: [
                { index_name: 'auth_rate_limits_pkey', is_valid: true, is_ready: true, is_live: true },
                { index_name: 'idx_auth_rate_limits_expires_at', is_valid: true, is_ready: true, is_live: true },
                { index_name: 'idx_auth_rate_limits_scope_expires_at', is_valid: true, is_ready: true, is_live: true },
              ],
            };
          }
          if (sqlText.includes('FROM pg_type t')) {
            return {
              rows: [
                { enum_name: 'user_role', enum_value: 'STUDENT' },
                { enum_name: 'user_role', enum_value: 'ADMIN' },
                { enum_name: 'user_role', enum_value: 'SUPER_ADMIN' },
              ],
            };
          }
          if (sqlText.includes("c.contype = 'f'")) {
            return {
              rows: [
                {
                  constraint_name: 'sessions_user_id_users_id_fk',
                  source_table: 'sessions',
                  source_column: 'user_id',
                  target_table: 'users',
                  target_column: 'id',
                  on_delete: 'CASCADE',
                },
              ],
            };
          }
          if (sqlText.includes("c.contype IN ('p', 'u', 'c')")) {
            return {
              rows: [
                {
                  constraint_name: 'users_pkey',
                  table_name: 'users',
                  constraint_type: 'PRIMARY KEY',
                  definition: 'PRIMARY KEY (id)',
                },
                {
                  constraint_name: 'auth_rate_limits_pkey',
                  table_name: 'auth_rate_limits',
                  constraint_type: 'PRIMARY KEY',
                  definition: 'PRIMARY KEY (rate_key)',
                },
                {
                  constraint_name: 'learning_paths_slug_unique',
                  table_name: 'learning_paths',
                  constraint_type: 'UNIQUE',
                  definition: 'UNIQUE (slug)',
                },
                {
                  constraint_name: 'chk_acc_price_non_negative',
                  table_name: 'accessory_catalog',
                  constraint_type: 'CHECK',
                  definition: 'CHECK ((price >= 0))',
                },
                {
                  constraint_name: 'chk_auth_rate_limits_scope',
                  table_name: 'auth_rate_limits',
                  constraint_type: 'CHECK',
                  definition: "CHECK ((scope IN ('login', 'forgot_password', 'resend_verification')))",
                },
                {
                  constraint_name: 'chk_auth_rate_limits_attempts_positive',
                  table_name: 'auth_rate_limits',
                  constraint_type: 'CHECK',
                  definition: 'CHECK ((attempts >= 1))',
                },
                {
                  constraint_name: 'chk_auth_rate_limits_rate_key_format',
                  table_name: 'auth_rate_limits',
                  constraint_type: 'CHECK',
                  definition: "CHECK ((rate_key ~ '^(login|forgot_password|resend_verification):[0-9a-f]{64}$'))",
                },
              ],
            };
          }
          if (sqlText.includes('FROM pg_indexes')) {
            return {
              rows: [
                {
                  table_name: 'users',
                  index_name: 'uq_users_lower_email',
                  index_def: 'CREATE UNIQUE INDEX uq_users_lower_email ON public.users USING btree (lower(TRIM(BOTH FROM email)))',
                },
                {
                  table_name: 'auth_rate_limits',
                  index_name: 'auth_rate_limits_pkey',
                  index_def: 'CREATE UNIQUE INDEX auth_rate_limits_pkey ON public.auth_rate_limits USING btree (rate_key)',
                },
                {
                  table_name: 'auth_rate_limits',
                  index_name: 'idx_auth_rate_limits_expires_at',
                  index_def: 'CREATE INDEX idx_auth_rate_limits_expires_at ON public.auth_rate_limits USING btree (expires_at)',
                },
                {
                  table_name: 'auth_rate_limits',
                  index_name: 'idx_auth_rate_limits_scope_expires_at',
                  index_def: 'CREATE INDEX idx_auth_rate_limits_scope_expires_at ON public.auth_rate_limits USING btree (scope, expires_at)',
                },
              ],
            };
          }
          return { rows: [] };
        },
        release: () => {
          releasedCount += 1;
        },
      };

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_DIRECT: secretDirect,
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b1ReportFilePath,
        createPgPool: () => ({
          query: async () => ({ rows: [] }),
          connect: async () => mockClient,
          end: async () => {
            endedCount += 1;
          },
        }),
      });

      const report = await service.inspectPostgresStage4B1({ persistReport: true });

      assert.equal(report.transactionMode, 'REPEATABLE READ READ ONLY');
      assert.equal(report.writesPerformed, false);
      assert.equal(report.select1Ok, true);
      assert.equal(report.sessionContext?.databaseVerified, true);
      assert.equal(report.sessionContext?.databaseMatchesUrlPath, true);
      assert.equal(report.sessionContext?.currentSchema, 'public');
      assert.equal(report.sessionContext?.targetSchemaIsPublic, true);
      assert.equal(report.sessionContext?.statementTimeout, '10s');
      assert.equal(report.tls.rejectUnauthorized, true);
      assert.equal(report.tables.expectedCount, 28);
      assert.equal(report.tables.foundExpectedCount, 28);
      assert.equal(report.tables.totalPgRows, 0);
      assert.equal(report.tables.totalJsonRows, 1400);
      assert.equal(report.databaseState, 'EMPTY');
      assert.equal(report.authRateLimitsAudit?.compliant, true);
      assert.equal(report.authRateLimitsAudit?.expected7ColumnsPresent, true);
      assert.equal(report.authRateLimitsAudit?.hasPrimaryKey, true);
      assert.equal(report.authRateLimitsAudit?.checkConstraintsCount, 3);
      assert.equal(report.authRateLimitsAudit?.indexesCount, 3);
      assert.equal(report.authRateLimitsAudit?.allIndexesValidAndReady, true);
      assert.equal(report.drizzleMigrations.exists, true);
      assert.equal(report.drizzleMigrations.schema, 'drizzle');
      assert.equal(report.drizzleMigrations.migrationCount, 3);
      assert.equal(report.enums.totalEnums, 1);
      assert.deepEqual(report.enums.items[0].values, ['STUDENT', 'ADMIN', 'SUPER_ADMIN']);
      assert.equal(report.foreignKeys.totalForeignKeys, 1);
      assert.equal(report.foreignKeys.items[0].onDelete, 'CASCADE');
      assert.equal(report.constraints.primaryKeysCount, 2);
      assert.equal(report.constraints.uniqueConstraintsCount, 1);
      assert.equal(report.constraints.checkConstraintsCount, 4);
      assert.equal(report.indexes.totalIndexes, 4);

      // Fingerprint check: SHA-256 prefix 12 of synthetic hostname without exposing hostname
      const expectedSyntheticFp = crypto
        .createHash('sha256')
        .update('ep-test-codepath-etl.ap-southeast-1.aws.neon.tech')
        .digest('hex')
        .slice(0, 12);
      assert.equal(report.fingerprint.algorithm, 'sha256-hostname-prefix-12');
      assert.equal(report.fingerprint.targetFingerprint, expectedSyntheticFp);
      assert.equal(report.fingerprint.matchesExpectedTestBranch, false);

      // Transaction lifecycle & resource cleanup
      assert.equal(
        executedQueries[0],
        'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
      );
      assert.equal(executedQueries[1], "SET LOCAL statement_timeout = '10000'");
      assert.equal(executedQueries[executedQueries.length - 1], 'COMMIT');
      assert.equal(releasedCount, 1);
      assert.equal(endedCount, 1);

      // Ensure zero write/DDL queries & zero sensitive column queries
      const allSql = executedQueries.join('\n');
      assert.equal(/\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|CREATE|DROP|GRANT)\b/i.test(allSql), false);
      assert.equal(/\b(password_hash|token_hash|email_verification_tokens\s+\*)\b/i.test(allSql), false);

      // Verify zero secret leakage in persisted JSON file
      const persisted = fs.readFileSync(stage4b1ReportFilePath, 'utf-8');
      for (const secretFragment of [
        secretDirect,
        'stage4_user',
        'Stage4SecretPass!',
        'ep-test-codepath-etl.ap-southeast-1.aws.neon.tech',
        'neondb',
      ]) {
        assert.equal(
          persisted.includes(secretFragment),
          false,
          `Stage 4B.1 report leaked sensitive value: ${secretFragment}`
        );
      }
    } finally {
      fixture.cleanup();
    }
  });

  test('rolls back READ ONLY transaction, closes client/pool, redacts errors, and never crashes startup on DB failure', async () => {
    const fixture = createTempDataFixture();
    const stage4b1ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b1-report.json');
    const stage4b2ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b2-report.json');
    const stage4b3ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b3-report.json');
    const stage4b7ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b7-report.json');
    try {
      const secretDirect =
        'postgres://prod_user:TopSecretPass99!@ep-prod-hidden.ap-southeast-1.aws.neon.tech/codepath?sslmode=require';
      const executedQueries: string[] = [];
      let releasedCount = 0;
      let endedCount = 0;

      const failingClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          executedQueries.push(sqlText);
          if (sqlText.startsWith('BEGIN TRANSACTION')) {
            return { rows: [] };
          }
          if (sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          throw new Error(
            `Query failed on ${secretDirect} (host ep-prod-hidden.ap-southeast-1.aws.neon.tech)`
          );
        },
        release: () => {
          releasedCount += 1;
        },
      };

      const report = await runInternalStartupReadinessCheck({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL: secretDirect,
          DATABASE_URL_DIRECT: secretDirect,
          PUBLIC_APP_URL: 'https://codepath.example.id',
          SUPER_ADMIN_PASSWORD: 'StrongAdminPassword!',
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b1ReportFilePath,
        stage4b2ReportFilePath,
        stage4b3ReportFilePath,
        stage4b7ReportFilePath,
        createPgPool: () => ({
          query: async () => {
            throw new Error(`Probe failed for ${secretDirect}`);
          },
          connect: async () => failingClient,
          end: async () => {
            endedCount += 1;
          },
        }),
        createSmtpTransporter: () => ({
          verify: async () => true,
          close: () => undefined,
        }),
      });

      assert.ok(report !== null);
      assert.ok(executedQueries.includes('ROLLBACK'), 'Active transaction must ROLLBACK on error');
      assert.equal(releasedCount, 4, 'Client must be released on failure for Stage 4B.1, 4B.2, 4B.3 & 4B.7');
      assert.ok(endedCount >= 1, 'Pool must be ended on failure');

      const persisted = fs.readFileSync(stage4b1ReportFilePath, 'utf-8');
      const parsed = JSON.parse(persisted);
      assert.equal(parsed.databaseState, 'ERROR');
      assert.equal(parsed.writesPerformed, false);
      const persisted4b2 = fs.readFileSync(stage4b2ReportFilePath, 'utf-8');
      const parsed4b2 = JSON.parse(persisted4b2);
      assert.equal(parsed4b2.overallVerdict, 'ERROR');
      assert.equal(parsed4b2.writesPerformed, false);
      const persisted4b3 = fs.readFileSync(stage4b3ReportFilePath, 'utf-8');
      const parsed4b3 = JSON.parse(persisted4b3);
      assert.equal(parsed4b3.writesPerformed, false);
      assert.ok(parsed4b3.error);
      const persisted4b7 = fs.readFileSync(stage4b7ReportFilePath, 'utf-8');
      const parsed4b7 = JSON.parse(persisted4b7);
      assert.equal(parsed4b7.writesPerformed, false);
      assert.equal(parsed4b7.ddlExecuted, false);
      assert.ok(parsed4b7.error);
      for (const secretFragment of [
        'prod_user',
        'TopSecretPass99!',
        'ep-prod-hidden.ap-southeast-1.aws.neon.tech',
        'postgres://prod_user',
        'StrongAdminPassword!',
      ]) {
        assert.equal(
          persisted.includes(secretFragment),
          false,
          `Error report leaked secret fragment: ${secretFragment}`
        );
        assert.equal(
          persisted4b2.includes(secretFragment),
          false,
          `Stage 4B.2 error report leaked secret fragment: ${secretFragment}`
        );
        assert.equal(
          persisted4b3.includes(secretFragment),
          false,
          `Stage 4B.3 error report leaked secret fragment: ${secretFragment}`
        );
        assert.equal(
          persisted4b7.includes(secretFragment),
          false,
          `Stage 4B.7 error report leaked secret fragment: ${secretFragment}`
        );
      }
    } finally {
      fixture.cleanup();
    }
  });
});

function buildSnakeCasePgRowsFromMapped(
  mapped: ReturnType<typeof mapAndValidateJsonData>['mapped']
): Map<string, Record<string, any>[]> {
  const result = new Map<string, Record<string, any>[]>();
  for (const spec of ETL_LOAD_PLAN) {
    const cols = getTableColumns(spec.drizzleTable) as Record<string, { name: string }>;
    const jsRows = (mapped[spec.mappedKey] || []) as Record<string, any>[];
    const pgRows = jsRows.map((row) => {
      const dbRow: Record<string, any> = {};
      for (const [jsKey, colDef] of Object.entries(cols)) {
        dbRow[colDef.name] = row[jsKey] ?? null;
      }
      return dbRow;
    });
    result.set(spec.tableName, pgRows);
  }
  return result;
}

describe('OpsReadinessService — Stage 4B.2 Read-Only Semantic PG vs JSON Validation', () => {
  test('confirms 100% semantic parity across all 27 tables, 30 FKs, password_hash, timestamps, audit_logs, and usr-admin-1 with zero secret/PII leakage', async () => {
    const fixture = createTempDataFixture();
    const stage4b2ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b2-report.json');
    try {
      const rawJson = JSON.parse(fs.readFileSync(fixture.sourceFilePath, 'utf-8')) as DatabaseSchema;
      const { mapped } = mapAndValidateJsonData(rawJson);
      const pgTableData = buildSnakeCasePgRowsFromMapped(mapped);

      const secretDirect =
        'postgres://stage4_ro:Stage4B2SecretPass!@ep-test-branch.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
      const executedQueries: string[] = [];
      let releasedCount = 0;
      let endedCount = 0;

      const mockClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          executedQueries.push(sqlText);
          if (sqlText.startsWith('BEGIN TRANSACTION') || sqlText === 'COMMIT' || sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          if (sqlText.includes('SELECT 1 AS ok')) {
            return { rows: [{ ok: 1 }] };
          }
          const match = sqlText.match(/FROM "public"\."([^"]+)"/);
          if (match) {
            const tableName = match[1];
            return { rows: pgTableData.get(tableName) || [] };
          }
          return { rows: [] };
        },
        release: () => {
          releasedCount += 1;
        },
      };

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_DIRECT: secretDirect,
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b2ReportFilePath,
        createPgPool: () => ({
          query: async () => ({ rows: [] }),
          connect: async () => mockClient,
          end: async () => {
            endedCount += 1;
          },
        }),
      });

      const report = await service.inspectPostgresStage4B2Semantic({ persistReport: true });

      assert.equal(report.stage, '4B.2_SEMANTIC_VALIDATION');
      assert.equal(report.transactionMode, 'REPEATABLE READ READ ONLY');
      assert.equal(report.writesPerformed, false);
      assert.equal(report.select1Ok, true);
      assert.equal(report.overallVerdict, 'IDENTICAL');
      assert.equal(report.summary.pgIdenticalToJson, true);
      assert.equal(report.summary.totalTablesChecked, 27);
      assert.equal(report.summary.totalIdenticalRecords, report.summary.totalJsonRecords);
      assert.equal(report.summary.totalDifferentRecords, 0);
      assert.equal(report.summary.totalPgOnlyRecords, 0);
      assert.equal(report.summary.totalJsonOnlyRecords, 0);
      assert.equal(report.summary.all30FksValidInPg, true);
      assert.equal(report.passwordHashAudit.matchedCount, mapped.users.length);
      assert.equal(report.passwordHashAudit.mismatchedCount, 0);
      assert.equal(report.superAdminUsrAdmin1.compliant, true);
      assert.equal(report.superAdminUsrAdmin1.emailMatchesInternally, true);
      assert.equal(report.superAdminUsrAdmin1.passwordHashMatchesInternally, true);
      assert.equal(report.auditLogsAudit.identicalCount, mapped.auditLogs.length);
      assert.equal(report.auditLogsAudit.differentCount, 0);

      assert.equal(
        executedQueries[0],
        'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
      );
      assert.equal(executedQueries[executedQueries.length - 1], 'COMMIT');
      assert.equal(releasedCount, 1);
      assert.equal(endedCount, 1);

      const allSql = executedQueries.join('\n');
      assert.equal(/\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|CREATE|DROP|GRANT)\b/i.test(allSql), false);

      // Verify zero leakage of credentials, emails, or hashes in persisted report
      const persisted = fs.readFileSync(stage4b2ReportFilePath, 'utf-8');
      for (const user of rawJson.users || []) {
        assert.equal(persisted.includes(user.email), false, 'Stage 4B.2 report leaked user email');
        assert.equal(persisted.includes(user.passwordHash), false, 'Stage 4B.2 report leaked passwordHash');
      }
      assert.equal(persisted.includes('Stage4B2SecretPass!'), false);
      assert.equal(persisted.includes('ep-test-branch.ap-southeast-1.aws.neon.tech'), false);
    } finally {
      fixture.cleanup();
    }
  });

  test('detects password_hash, timestamp, and PG-only record divergences by category without auto-fixing or leaking sensitive values', async () => {
    const fixture = createTempDataFixture();
    const stage4b2ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b2-report.json');
    try {
      const rawJson = JSON.parse(fs.readFileSync(fixture.sourceFilePath, 'utf-8')) as DatabaseSchema;
      const { mapped } = mapAndValidateJsonData(rawJson);
      const pgTableData = buildSnakeCasePgRowsFromMapped(mapped);

      // Inject controlled divergence in PG fixture ONLY:
      // 1) Mutate usr-admin-1 password_hash and updated_at
      const pgUsers = pgTableData.get('users')!;
      pgUsers[0] = {
        ...pgUsers[0],
        password_hash: '$2b$12$divergentFakeSecretHashDoNotLeakValue1234567890',
        updated_at: new Date('2026-11-20T09:00:00.000Z'),
      };
      // 2) Add an extra PG-only row in learning_paths
      const pgLp = pgTableData.get('learning_paths')!;
      pgLp.push({
        ...pgLp[0],
        id: 'lp-pg-only-extra',
        slug: 'pg-only-extra',
      });

      const mockClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          if (sqlText.startsWith('BEGIN TRANSACTION') || sqlText === 'COMMIT' || sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          if (sqlText.includes('SELECT 1 AS ok')) {
            return { rows: [{ ok: 1 }] };
          }
          const match = sqlText.match(/FROM "public"\."([^"]+)"/);
          if (match) {
            return { rows: pgTableData.get(match[1]) || [] };
          }
          return { rows: [] };
        },
        release: () => undefined,
      };

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_DIRECT:
            'postgres://ro_user:DivergentSecret!@ep-test.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b2ReportFilePath,
        createPgPool: () => ({
          query: async () => ({ rows: [] }),
          connect: async () => mockClient,
          end: async () => undefined,
        }),
      });

      const report = await service.inspectPostgresStage4B2Semantic({ persistReport: true });

      assert.equal(report.overallVerdict, 'DIFFERENCES_DETECTED');
      assert.equal(report.summary.pgIdenticalToJson, false);
      assert.equal(report.summary.totalDifferentRecords, 1);
      assert.equal(report.summary.totalPgOnlyRecords, 1);
      assert.equal(report.summary.totalJsonOnlyRecords, 0);
      assert.deepEqual(report.summary.tablesWithDifferences, ['users', 'learning_paths']);
      assert.equal(report.differencesByCategory.CREDENTIAL_HASH, 1);
      assert.equal(report.differencesByCategory.TIMESTAMP, 1);
      assert.equal(report.differencesByCategory.MISSING_IN_JSON, 1);
      assert.equal(report.passwordHashAudit.mismatchedCount, 1);
      assert.equal(report.superAdminUsrAdmin1.passwordHashMatchesInternally, false);

      const persisted = fs.readFileSync(stage4b2ReportFilePath, 'utf-8');
      assert.equal(
        persisted.includes('divergentFakeSecretHashDoNotLeakValue1234567890'),
        false,
        'Must never leak diverging password hash into Stage 4B.2 report'
      );
    } finally {
      fixture.cleanup();
    }
  });
});

describe('OpsReadinessService — Stage 4B.3 Read-Only Super Admin Credential Audit', () => {
  test('detects valid bcrypt $2b$10$ hashes with different salts yet matching SUPER_ADMIN_PASSWORD (LOW lockout risk) and leaks zero hashes/salts/secrets', async () => {
    const fixture = createTempDataFixture();
    const stage4b3ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b3-report.json');
    try {
      const secretPassword = 'Stage4B3TestAdminPassword#2026';
      const jsonHash = bcrypt.hashSync(secretPassword, 10);
      const pgHash = bcrypt.hashSync(secretPassword, 10);
      assert.notEqual(jsonHash, pgHash, 'Distinct bcrypt salts must produce distinct hashes');

      const rawJson = JSON.parse(fs.readFileSync(fixture.sourceFilePath, 'utf-8')) as DatabaseSchema;
      const adminIdx = rawJson.users.findIndex((u) => u.id === 'usr-admin-1');
      assert.ok(adminIdx >= 0);
      const adminEmail = rawJson.users[adminIdx].email;
      rawJson.users[adminIdx] = {
        ...rawJson.users[adminIdx],
        passwordHash: jsonHash,
        createdAt: '2026-11-20T07:00:00.000Z',
        updatedAt: '2026-11-20T07:00:00.000Z',
      };
      fs.writeFileSync(fixture.sourceFilePath, JSON.stringify(rawJson, null, 2), 'utf-8');

      const secretDirect =
        'postgres://ro_audit:AuditSecret4B3!@ep-test-audit.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
      const executedQueries: string[] = [];
      let releasedCount = 0;
      let endedCount = 0;

      const mockClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          executedQueries.push(sqlText);
          if (sqlText.startsWith('BEGIN TRANSACTION') || sqlText === 'COMMIT' || sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          if (sqlText.includes('SELECT 1 AS ok')) {
            return { rows: [{ ok: 1 }] };
          }
          if (sqlText.includes('FROM "public"."users"')) {
            return {
              rows: [
                {
                  id: 'usr-admin-1',
                  email: adminEmail,
                  password_hash: pgHash,
                  role: 'SUPER_ADMIN',
                  status: 'ACTIVE',
                  email_verified: true,
                  created_at: new Date('2026-11-14T06:00:00.000Z'),
                  updated_at: new Date('2026-11-14T06:00:00.000Z'),
                  last_login_at: null,
                },
              ],
            };
          }
          if (sqlText.includes('FROM "public"."audit_logs"')) {
            return {
              rows: [
                {
                  id: 'audit-pg-boot-1',
                  user_id: 'usr-admin-1',
                  actor_id: 'usr-admin-1',
                  action: 'BOOTSTRAP_SUPERADMIN',
                  details: { message: 'Seeded initial Super Admin' },
                  created_at: new Date('2026-11-14T06:00:00.000Z'),
                },
              ],
            };
          }
          return { rows: [] };
        },
        release: () => {
          releasedCount += 1;
        },
      };

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_DIRECT: secretDirect,
          SUPER_ADMIN_PASSWORD: secretPassword,
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b3ReportFilePath,
        createPgPool: () => ({
          query: async () => ({ rows: [] }),
          connect: async () => mockClient,
          end: async () => {
            endedCount += 1;
          },
        }),
      });

      const report = await service.inspectSuperAdminCredentialsStage4B3({ persistReport: true });

      assert.equal(report.stage, '4B.3_SUPER_ADMIN_CREDENTIAL_AUDIT');
      assert.equal(report.transactionMode, 'REPEATABLE READ READ ONLY');
      assert.equal(report.writesPerformed, false);
      assert.equal(report.select1Ok, true);
      assert.equal(report.hashingSpecification.library, 'bcryptjs');
      assert.equal(report.hashingSpecification.configuredCostFactorSaltRounds, 10);

      assert.equal(report.jsonCredentialAudit.validBcryptFormat, true);
      assert.equal(report.jsonCredentialAudit.versionPrefix, '$2b$');
      assert.equal(report.jsonCredentialAudit.saltRounds, 10);
      assert.equal(report.jsonCredentialAudit.hashLength, 60);
      assert.equal(report.jsonCredentialAudit.compatibleWithBcryptJsVerifier, true);
      assert.equal(report.jsonCredentialAudit.matchesConfiguredSuperAdminPasswordEnv, true);

      assert.equal(report.postgresCredentialAudit.validBcryptFormat, true);
      assert.equal(report.postgresCredentialAudit.versionPrefix, '$2b$');
      assert.equal(report.postgresCredentialAudit.saltRounds, 10);
      assert.equal(report.postgresCredentialAudit.hashLength, 60);
      assert.equal(report.postgresCredentialAudit.compatibleWithBcryptJsVerifier, true);
      assert.equal(report.postgresCredentialAudit.matchesConfiguredSuperAdminPasswordEnv, true);

      assert.equal(report.crossSourceComparison.hashesByteIdentical, false);
      assert.equal(report.crossSourceComparison.emailsMatchInternally, true);
      assert.equal(report.crossSourceComparison.bothValidBcryptFormat, true);
      assert.equal(report.crossSourceComparison.bothCompatibleWithVerifier, true);
      assert.equal(report.crossSourceComparison.bothMatchConfiguredSuperAdminEnv, true);

      assert.equal(report.authDriverAndBootstrapAnalysis.canPostgresSuperAdminLoginWithConfiguredEnv, true);
      assert.equal(report.authDriverAndBootstrapAnalysis.lockoutRiskOnCutover, 'LOW');
      assert.equal(report.historicalAuditLogs.postgres.entries[0]?.action, 'BOOTSTRAP_SUPERADMIN');

      assert.equal(executedQueries[0], 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      assert.equal(executedQueries[executedQueries.length - 1], 'COMMIT');
      assert.equal(releasedCount, 1);
      assert.equal(endedCount, 1);
      assert.equal(/\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|CREATE|DROP|GRANT)\b/i.test(executedQueries.join('\n')), false);

      const persisted = fs.readFileSync(stage4b3ReportFilePath, 'utf-8');
      for (const secretFragment of [
        secretPassword,
        secretDirect,
        'AuditSecret4B3!',
        'ep-test-audit.ap-southeast-1.aws.neon.tech',
        adminEmail,
        jsonHash,
        jsonHash.slice(0, 29),
        jsonHash.slice(29),
        pgHash,
        pgHash.slice(0, 29),
        pgHash.slice(29),
      ]) {
        assert.equal(
          persisted.includes(secretFragment),
          false,
          `Stage 4B.3 report leaked sensitive fragment: ${secretFragment}`
        );
      }
    } finally {
      fixture.cleanup();
    }
  });

  test('flags HIGH lockout risk when PostgreSQL password_hash does not match SUPER_ADMIN_PASSWORD (e.g. legacy bootstrap hash)', async () => {
    const fixture = createTempDataFixture();
    const stage4b3ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b3-report.json');
    try {
      const secretPassword = 'CurrentEnvSuperAdminPassword#2026';
      const jsonHash = bcrypt.hashSync(secretPassword, 10);
      const legacyBootstrapHash = '$2b$10$7OcXdN0VXHcnF4VGT/JJYOpoGdWOdV/bS8ETfNhx/.HEc.AhabHRC';

      const rawJson = JSON.parse(fs.readFileSync(fixture.sourceFilePath, 'utf-8')) as DatabaseSchema;
      const adminIdx = rawJson.users.findIndex((u) => u.id === 'usr-admin-1');
      const adminEmail = rawJson.users[adminIdx].email;
      rawJson.users[adminIdx] = {
        ...rawJson.users[adminIdx],
        passwordHash: jsonHash,
      };
      fs.writeFileSync(fixture.sourceFilePath, JSON.stringify(rawJson, null, 2), 'utf-8');

      const mockClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          if (sqlText.startsWith('BEGIN TRANSACTION') || sqlText === 'COMMIT' || sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          if (sqlText.includes('SELECT 1 AS ok')) {
            return { rows: [{ ok: 1 }] };
          }
          if (sqlText.includes('FROM "public"."users"')) {
            return {
              rows: [
                {
                  id: 'usr-admin-1',
                  email: adminEmail,
                  password_hash: legacyBootstrapHash,
                  role: 'SUPER_ADMIN',
                  status: 'ACTIVE',
                  email_verified: true,
                  created_at: new Date('2026-11-14T06:00:00.000Z'),
                  updated_at: new Date('2026-11-14T06:00:00.000Z'),
                  last_login_at: null,
                },
              ],
            };
          }
          return { rows: [] };
        },
        release: () => undefined,
      };

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_DIRECT:
            'postgres://ro_audit:PassMismatch!@ep-test-audit.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
          SUPER_ADMIN_PASSWORD: secretPassword,
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b3ReportFilePath,
        createPgPool: () => ({
          query: async () => ({ rows: [] }),
          connect: async () => mockClient,
          end: async () => undefined,
        }),
      });

      const report = await service.inspectSuperAdminCredentialsStage4B3({ persistReport: true });

      assert.equal(report.jsonCredentialAudit.matchesConfiguredSuperAdminPasswordEnv, true);
      assert.equal(report.postgresCredentialAudit.matchesConfiguredSuperAdminPasswordEnv, false);
      assert.equal(report.postgresCredentialAudit.matchesLegacyDefaultBootstrapHash, true);
      assert.equal(report.crossSourceComparison.bothMatchConfiguredSuperAdminEnv, false);
      assert.equal(report.authDriverAndBootstrapAnalysis.canPostgresSuperAdminLoginWithConfiguredEnv, false);
      assert.equal(report.authDriverAndBootstrapAnalysis.lockoutRiskOnCutover, 'HIGH');
      assert.ok(
        report.authDriverAndBootstrapAnalysis.probableCauseAnalysis.some((line) =>
          line.includes('fallback bootstrap default')
        )
      );

      const persisted = fs.readFileSync(stage4b3ReportFilePath, 'utf-8');
      for (const fragment of [
        secretPassword,
        legacyBootstrapHash,
        legacyBootstrapHash.slice(0, 29),
        legacyBootstrapHash.slice(29),
        jsonHash,
        adminEmail,
      ]) {
        assert.equal(persisted.includes(fragment), false);
      }
    } finally {
      fixture.cleanup();
    }
  });
});

describe('OpsReadinessService — Stage 4B.7 Admin Invitations Partial Unique Index Readiness Audit', () => {
  test('inspects admin_invitations read-only, confirms readiness when missing & 0 duplicates, and never executes DDL or leaks secrets', async () => {
    const fixture = createTempDataFixture();
    const stage4b7ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b7-report.json');
    try {
      // Synthetic endpoint hostname hashed to match EXPECTED_TEST_ENDPOINT_FINGERPRINT isn't needed for logic test;
      // we validate fingerprint matching separately or test matching logic.
      const secretDirect =
        'postgres://stage4b7_ro:Secret4B7Pass!@ep-test-codepath.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
      const executedQueries: string[] = [];
      let releasedCount = 0;
      let endedCount = 0;

      const mockClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          executedQueries.push(sqlText);
          if (sqlText.startsWith('BEGIN TRANSACTION') || sqlText === 'COMMIT' || sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          if (sqlText.includes('SELECT 1 AS ok')) {
            return { rows: [{ ok: 1 }] };
          }
          if (sqlText.includes('AS table_exists')) {
            return { rows: [{ table_exists: true }] };
          }
          if (sqlText.includes('FROM information_schema.columns')) {
            return {
              rows: [
                {
                  column_name: 'id',
                  data_type: 'character varying',
                  udt_name: 'varchar',
                  character_maximum_length: 64,
                  is_nullable: 'NO',
                  column_default: null,
                },
                {
                  column_name: 'email',
                  data_type: 'character varying',
                  udt_name: 'varchar',
                  character_maximum_length: 255,
                  is_nullable: 'NO',
                  column_default: null,
                },
                {
                  column_name: 'status',
                  data_type: 'USER-DEFINED',
                  udt_name: 'invitation_status',
                  character_maximum_length: null,
                  is_nullable: 'NO',
                  column_default: "'PENDING'::invitation_status",
                },
              ],
            };
          }
          if (sqlText.includes('FROM pg_constraint c')) {
            return {
              rows: [
                {
                  constraint_name: 'admin_invitations_pkey',
                  constraint_type: 'PRIMARY KEY',
                  definition: 'PRIMARY KEY (id)',
                  on_delete: null,
                },
                {
                  constraint_name: 'admin_invitations_token_hash_unique',
                  constraint_type: 'UNIQUE',
                  definition: 'UNIQUE (token_hash)',
                  on_delete: null,
                },
              ],
            };
          }
          if (sqlText.includes('FROM pg_index pi')) {
            return {
              rows: [
                {
                  index_name: 'admin_invitations_pkey',
                  is_unique: true,
                  is_primary: true,
                  is_valid: true,
                  is_ready: true,
                  is_live: true,
                  access_method: 'btree',
                  index_def: 'CREATE UNIQUE INDEX admin_invitations_pkey ON public.admin_invitations USING btree (id)',
                },
                {
                  index_name: 'idx_inv_status',
                  is_unique: false,
                  is_primary: false,
                  is_valid: true,
                  is_ready: true,
                  is_live: true,
                  access_method: 'btree',
                  index_def: 'CREATE INDEX idx_inv_status ON public.admin_invitations USING btree (status)',
                },
              ],
            };
          }
          if (sqlText.includes('AS pending_count')) {
            return {
              rows: [
                {
                  total_rows: 0,
                  pending_count: 0,
                  accepted_count: 0,
                  revoked_count: 0,
                  expired_count: 0,
                  distinct_normalized_pending_emails: 0,
                  null_or_blank_email_total_count: 0,
                  null_or_blank_email_pending_count: 0,
                  non_canonical_total_count: 0,
                  non_canonical_pending_count: 0,
                },
              ],
            };
          }
          if (sqlText.includes('AS duplicate_groups')) {
            return {
              rows: [{ duplicate_groups: 0, excess_duplicate_rows: 0, max_group_size: 0 }],
            };
          }
          return { rows: [] };
        },
        release: () => {
          releasedCount += 1;
        },
      };

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_DIRECT: secretDirect,
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b7ReportFilePath,
        createPgPool: () => ({
          query: async () => ({ rows: [] }),
          connect: async () => mockClient,
          end: async () => {
            endedCount += 1;
          },
        }),
      });

      const report = await service.inspectAdminInvitationsIndexStage4B7({ persistReport: true });

      assert.equal(report.stage, '4B.7_ADMIN_INVITATIONS_PARTIAL_UNIQUE_INDEX_AUDIT');
      assert.equal(report.transactionMode, 'REPEATABLE READ READ ONLY');
      assert.equal(report.writesPerformed, false);
      assert.equal(report.ddlExecuted, false);
      assert.equal(report.select1Ok, true);
      assert.equal(report.tls.rejectUnauthorized, true);
      assert.equal(report.tableExists, true);
      assert.equal(report.columns.length, 3);
      assert.equal(report.constraints.length, 2);
      assert.equal(report.indexes.length, 2);
      assert.equal(report.targetIndex.exists, false);
      assert.equal(report.rowStatistics.pendingCount, 0);
      assert.equal(report.rowStatistics.duplicateNormalizedPendingGroups, 0);
      assert.equal(report.readinessAssessment.recommendedAction, 'BLOCKED_OR_ERROR');
      // Because synthetic hostname fingerprint differs from 5f90029e6199, verify that reason explicitly
      assert.ok(
        report.readinessAssessment.blockingReasons.some((r) => r.includes('Fingerprint endpoint'))
      );

      assert.equal(executedQueries[0], 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      assert.equal(executedQueries[executedQueries.length - 1], 'COMMIT');
      assert.equal(releasedCount, 1);
      assert.equal(endedCount, 1);
      assert.equal(
        /\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|CREATE|DROP|GRANT)\b/i.test(executedQueries.join('\n')),
        false,
        'Stage 4B.7 must NEVER execute write or DDL statements'
      );

      const persisted = fs.readFileSync(stage4b7ReportFilePath, 'utf-8');
      for (const secret of [secretDirect, 'Secret4B7Pass!', 'ep-test-codepath.ap-southeast-1.aws.neon.tech']) {
        assert.equal(persisted.includes(secret), false);
      }
    } finally {
      fixture.cleanup();
    }
  });

  test('flags REQUIRES_PRE_CLEANUP when duplicate normalized PENDING emails or blank emails exist', async () => {
    const fixture = createTempDataFixture();
    const stage4b7ReportFilePath = path.join(fixture.tempDir, 'pg-stage4b7-report.json');
    try {
      const mockClient: MinimalPgClient = {
        query: async (sqlText: string) => {
          if (sqlText.startsWith('BEGIN TRANSACTION') || sqlText === 'COMMIT' || sqlText === 'ROLLBACK') {
            return { rows: [] };
          }
          if (sqlText.includes('SELECT 1 AS ok')) return { rows: [{ ok: 1 }] };
          if (sqlText.includes('AS table_exists')) return { rows: [{ table_exists: true }] };
          if (sqlText.includes('FROM information_schema.columns')) return { rows: [] };
          if (sqlText.includes('FROM pg_constraint c')) return { rows: [] };
          if (sqlText.includes('FROM pg_index pi')) return { rows: [] };
          if (sqlText.includes('AS pending_count')) {
            return {
              rows: [
                {
                  total_rows: 3,
                  pending_count: 3,
                  accepted_count: 0,
                  revoked_count: 0,
                  expired_count: 0,
                  distinct_normalized_pending_emails: 2,
                  null_or_blank_email_total_count: 0,
                  null_or_blank_email_pending_count: 0,
                  non_canonical_total_count: 1,
                  non_canonical_pending_count: 1,
                },
              ],
            };
          }
          if (sqlText.includes('AS duplicate_groups')) {
            return {
              rows: [{ duplicate_groups: 1, excess_duplicate_rows: 1, max_group_size: 2 }],
            };
          }
          return { rows: [] };
        },
        release: () => undefined,
      };

      const service = new OpsReadinessService({
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_DIRECT:
            'postgres://ro:Pass123!@ep-test.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
        },
        dataDir: fixture.tempDir,
        sourceFilePath: fixture.sourceFilePath,
        reportFilePath: fixture.reportFilePath,
        stage4b7ReportFilePath,
        createPgPool: () => ({
          query: async () => ({ rows: [] }),
          connect: async () => mockClient,
          end: async () => undefined,
        }),
      });

      const report = await service.inspectAdminInvitationsIndexStage4B7({ persistReport: true });
      assert.equal(report.readinessAssessment.safeToCreateConcurrently, false);
      assert.equal(report.readinessAssessment.recommendedAction, 'REQUIRES_PRE_CLEANUP');
      assert.equal(report.rowStatistics.duplicateNormalizedPendingGroups, 1);
      assert.equal(report.rowStatistics.excessDuplicatePendingRows, 1);
      assert.equal(report.rowStatistics.nonCanonicalEmailFormatPendingCount, 1);
    } finally {
      fixture.cleanup();
    }
  });
});




