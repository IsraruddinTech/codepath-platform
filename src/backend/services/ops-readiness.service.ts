import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import nodemailer from 'nodemailer';
import { getTableColumns } from 'drizzle-orm';
import {
  createPoolConfig,
  resolveSslConfig,
  sanitizeConnectionStringSslParams,
  sanitizePostgresErrorMessage,
} from '../../db/index';
import { isSourceFrozen } from '../db';
import {
  resolveRateLimitHmacSecrets,
  validateHmacSecret,
} from '../infrastructure/rate-limit-key';
import { getActiveDriver } from '../infrastructure/repository-factory';
import type { DatabaseSchema } from '../types';
import {
  computeFileSha256,
  ETL_LOAD_PLAN,
  EXPECTED_TEST_ENDPOINT_FINGERPRINT,
  mapAndValidateJsonData,
  type MappedDatabaseRecords,
} from '../../../scripts/migrate-json-to-pg';
import {
  createPostgresSnapshot,
  hasVerifiedLogicalBackupForFingerprint,
} from '../../../scripts/pg-backup';

export const EXPECTED_PG_TABLES = [
  'users',
  'learning_paths',
  'achievement_badges',
  'accessory_catalog',
  'reward_configs',
  'sessions',
  'email_verification_tokens',
  'password_reset_tokens',
  'admin_invitations',
  'audit_logs',
  'capybara_profiles',
  'coin_wallets',
  'modules',
  'lessons',
  'coin_transactions',
  'user_accessories',
  'equipped_accessories',
  'user_badges',
  'playground_drafts',
  'lesson_blocks',
  'challenges',
  'challenge_options',
  'challenge_answers',
  'lesson_progress',
  'submissions',
  'quiz_attempts',
  'playground_progress',
  'auth_rate_limits',
] as const;

export interface PostgresTargetProbeResult {
  configured: boolean;
  validUrl: boolean;
  isLocalhost: boolean;
  looksLikePoolerHost: boolean | null;
  tls: {
    rejectUnauthorized: boolean;
    allowUnauthorizedDevDisabled: boolean;
    hasCustomCa: boolean;
    sslQueryParamsStripped: boolean;
  };
  connected: boolean;
  select1Ok: boolean;
  existingPublicTableCount: number | null;
  error?: string;
}

export interface PostgresReadinessSummary {
  pooled: PostgresTargetProbeResult;
  direct: PostgresTargetProbeResult;
  distinctUrls: boolean;
  distinctHosts: boolean;
  tlsEnforcedForBoth: boolean;
  overallOk: boolean;
}

export interface SmtpReadinessSummary {
  configured: boolean;
  hasCustomFrom: boolean;
  portValid: boolean;
  secureTls: boolean;
  verified: boolean;
  error?: string;
}

export interface EnvSecretsReadinessSummary {
  activeDriver: 'json' | 'postgres';
  sourceFrozen: boolean;
  publicAppUrl: {
    configured: boolean;
    validFormat: boolean;
    isHttps: boolean;
    isNotLocalhost: boolean;
  };
  superAdminPassword: {
    configured: boolean;
    meetsMinLength: boolean;
  };
  authRateLimitHmac: {
    primaryConfigured: boolean;
    primaryValid: boolean;
    previousConfigured: boolean;
    previousValidAndDistinct: boolean | null;
    resolvePostgresModeOk: boolean;
    error?: string;
  };
}

export interface EtlDryRunSummary {
  sourceExists: boolean;
  sourceReadable: boolean;
  sourceSha256: string | null;
  sourceBytes: number;
  overallStatus: 'PASS' | 'FAIL';
  totalTables: number;
  totalSourceRecords: number;
  totalValidRecords: number;
  totalErrorRecords: number;
  totalWarnings: number;
  totalFkTested: number;
  totalBrokenFk: number;
  failedTables: string[];
  brokenFkRelations: string[];
  error?: string;
}

export interface ExistingBackupReadOnlySummary {
  backupDirExists: boolean;
  registryExists: boolean;
  existingBackupFilesCount: number;
  registryEntriesCount: number;
  verifiedEntriesCount: number;
  corruptedEntriesCount: number;
  status: 'NONE_YET' | 'VERIFIED' | 'ISSUES_DETECTED';
}

export interface OpsReadinessReport {
  checkedAt: string;
  mode: 'READ_ONLY_PRE_MIGRATION';
  writesPerformed: false;
  environment: EnvSecretsReadinessSummary;
  postgres: PostgresReadinessSummary;
  smtp: SmtpReadinessSummary;
  etlDryRun: EtlDryRunSummary;
  existingBackups: ExistingBackupReadOnlySummary;
  readyForNextStage: boolean;
}

export interface Stage4B1TableRowComparison {
  table: string;
  existsInPg: boolean;
  pgCount: number | null;
  jsonCount: number;
  delta: number | null;
}

export interface Stage4B1EnumItem {
  name: string;
  values: string[];
}

export interface Stage4B1ForeignKeyItem {
  constraintName: string;
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
  onDelete: string;
}

export interface Stage4B1ConstraintItem {
  constraintName: string;
  tableName: string;
  constraintType: 'PRIMARY KEY' | 'UNIQUE' | 'CHECK';
  definition: string;
}

export interface Stage4B1IndexItem {
  tableName: string;
  indexName: string;
  indexDef: string;
}

export interface Stage4B1PostgresInspectionReport {
  checkedAt: string;
  connectionSource: 'DATABASE_URL_DIRECT';
  transactionMode: 'REPEATABLE READ READ ONLY';
  writesPerformed: false;
  select1Ok: boolean;
  sessionContext?: {
    databaseVerified: boolean;
    databaseMatchesUrlPath: boolean | null;
    currentSchema: string | null;
    targetSchemaIsPublic: boolean;
    statementTimeout: string | null;
  };
  tls: {
    rejectUnauthorized: boolean;
    allowUnauthorizedDevDisabled: boolean;
    isLocalhost: boolean;
  };
  fingerprint: {
    algorithm: 'sha256-hostname-prefix-12';
    targetFingerprint: string | null;
    matchesExpectedTestBranch: boolean;
  };
  tables: {
    expectedCount: number;
    foundExpectedCount: number;
    missingTables: string[];
    unexpectedPublicTables: string[];
    totalPgRows: number;
    totalJsonRows: number;
    rowsByTable: Stage4B1TableRowComparison[];
  };
  authRateLimitsAudit?: {
    tableExists: boolean;
    rowCount: number | null;
    columnsCount: number;
    expected7ColumnsPresent: boolean;
    hasPrimaryKey: boolean;
    checkConstraintsCount: number;
    checkConstraintNames: string[];
    indexesCount: number;
    indexNames: string[];
    allIndexesValidAndReady: boolean;
    compliant: boolean;
  };
  drizzleMigrations: {
    exists: boolean;
    schema: 'drizzle' | 'public' | null;
    migrationCount: number;
    entries: Array<{ id: number | string; hash: string; createdAt: string | number | null }>;
  };
  enums: {
    totalEnums: number;
    items: Stage4B1EnumItem[];
  };
  foreignKeys: {
    totalForeignKeys: number;
    items: Stage4B1ForeignKeyItem[];
  };
  constraints: {
    primaryKeysCount: number;
    uniqueConstraintsCount: number;
    checkConstraintsCount: number;
    primaryKeys: Stage4B1ConstraintItem[];
    uniqueConstraints: Stage4B1ConstraintItem[];
    checkConstraints: Stage4B1ConstraintItem[];
  };
  indexes: {
    totalIndexes: number;
    items: Stage4B1IndexItem[];
  };
  databaseState: 'EMPTY' | 'MATCHES_JSON_COUNTS' | 'POPULATED_WITH_DIFFERENCES' | 'ERROR';
  jsonComparison: {
    adminUserUsrAdmin1: {
      existsInPg: boolean;
      role: string | null;
      status: string | null;
      emailVerified: boolean | null;
    } | null;
    potentialConflicts: string[];
    notes: string[];
  };
  error?: string;
}

export type Stage4B2DiffCategory =
  | 'CREDENTIAL_HASH'
  | 'EMAIL_OR_PII'
  | 'TIMESTAMP'
  | 'ROLE_STATUS_FLAGS'
  | 'AUDIT_LOG_DATA'
  | 'FOREIGN_KEY_REF'
  | 'CONTENT_OR_CONFIG'
  | 'PROGRESS_OR_ECONOMY'
  | 'MISSING_IN_PG'
  | 'MISSING_IN_JSON';

export interface Stage4B2DiffDescriptor {
  recordKey: string;
  column: string;
  category: Stage4B2DiffCategory;
  detail: string;
}

export interface Stage4B2TableComparison {
  table: string;
  primaryKeyColumn: string;
  pgCount: number;
  jsonCount: number;
  identicalCount: number;
  differentCount: number;
  pgOnlyCount: number;
  jsonOnlyCount: number;
  pgOnlySampleIds: string[];
  jsonOnlySampleIds: string[];
  differingColumns: string[];
  differingCategories: Stage4B2DiffCategory[];
  sampleDifferentRecordKeys: string[];
  sampleDiffDescriptors: Stage4B2DiffDescriptor[];
}

export interface Stage4B2SemanticValidationReport {
  checkedAt: string;
  stage: '4B.2_SEMANTIC_VALIDATION';
  connectionSource: 'DATABASE_URL_DIRECT';
  transactionMode: 'REPEATABLE READ READ ONLY';
  writesPerformed: false;
  select1Ok: boolean;
  tls: {
    rejectUnauthorized: boolean;
    allowUnauthorizedDevDisabled: boolean;
    isLocalhost: boolean;
  };
  fingerprint: {
    algorithm: 'sha256-hostname-prefix-12';
    targetFingerprint: string | null;
    matchesExpectedTestBranch: boolean;
  };
  overallVerdict: 'IDENTICAL' | 'DIFFERENCES_DETECTED' | 'ERROR';
  summary: {
    totalTablesChecked: number;
    totalJsonRecords: number;
    totalPgRecords: number;
    totalIdenticalRecords: number;
    totalDifferentRecords: number;
    totalPgOnlyRecords: number;
    totalJsonOnlyRecords: number;
    tablesWithDifferences: string[];
    all30FksValidInPg: boolean;
    brokenFkRelationsInPg: number;
    pgIdenticalToJson: boolean;
  };
  differencesByCategory: Record<Stage4B2DiffCategory, number>;
  passwordHashAudit: {
    totalUsersCompared: number;
    matchedCount: number;
    mismatchedCount: number;
    allNonEmptyInPg: boolean;
  };
  timestampAudit: {
    totalTimestampComparisons: number;
    matchedCount: number;
    mismatchedCount: number;
    tablesWithTimestampDiffs: string[];
    synthesizedFallbackInJsonColumns: string[];
  };
  auditLogsAudit: {
    pgCount: number;
    jsonCount: number;
    identicalCount: number;
    differentCount: number;
    pgOnlyCount: number;
    jsonOnlyCount: number;
    differingColumns: string[];
    differingCategories: Stage4B2DiffCategory[];
  };
  superAdminUsrAdmin1: {
    existsInPg: boolean;
    existsInJson: boolean;
    pgRole: string | null;
    jsonRole: string | null;
    pgStatus: string | null;
    jsonStatus: string | null;
    pgEmailVerified: boolean | null;
    jsonEmailVerified: boolean | null;
    rawJsonHadEmailVerifiedProperty: boolean;
    emailMatchesInternally: boolean;
    passwordHashMatchesInternally: boolean;
    timestampsMatch: boolean;
    differingColumns: string[];
    compliant: boolean;
  };
  foreignKeyAudit: {
    totalRelations: number;
    validRelations: number;
    brokenRelations: number;
    brokenItems: Array<{
      relation: string;
      sourceTable: string;
      targetTable: string;
      brokenCount: number;
    }>;
  };
  tableSummaries: Stage4B2TableComparison[];
  error?: string;
}

export interface Stage4B3BcryptMetadata {
  exists: boolean;
  validBcryptFormat: boolean;
  algorithm: string | null;
  versionPrefix: string | null;
  saltRounds: number | null;
  hashLength: number;
  compatibleWithBcryptJsVerifier: boolean;
  matchesConfiguredSuperAdminPasswordEnv: boolean | null;
  matchesLegacyDefaultBootstrapHash: boolean;
  role: string | null;
  status: string | null;
  emailVerified: boolean | null;
  createdAt: string | null;
  updatedAt: string | null;
  lastLoginAt: string | null;
}

export interface Stage4B3AuditLogBootstrapSummary {
  totalAuditLogs: number;
  entries: Array<{
    id: string;
    action: string;
    userId: string | null;
    actorId: string | null;
    createdAt: string | null;
    detailsSummary: string | null;
  }>;
}

export interface Stage4B3CredentialAuditReport {
  checkedAt: string;
  stage: '4B.3_SUPER_ADMIN_CREDENTIAL_AUDIT';
  connectionSource: 'DATABASE_URL_DIRECT';
  transactionMode: 'REPEATABLE READ READ ONLY';
  writesPerformed: false;
  select1Ok: boolean;
  tls: {
    rejectUnauthorized: boolean;
    allowUnauthorizedDevDisabled: boolean;
    isLocalhost: boolean;
  };
  fingerprint: {
    algorithm: 'sha256-hostname-prefix-12';
    targetFingerprint: string | null;
    matchesExpectedTestBranch: boolean;
  };
  hashingSpecification: {
    library: 'bcryptjs';
    expectedAlgorithm: 'bcrypt';
    configuredCostFactorSaltRounds: number;
    acceptedVersionPrefixes: string[];
    expectedHashLength: number;
    verifierFunction: 'bcrypt.compareSync(plaintext, user.passwordHash)';
  };
  superAdminEnvConfig: {
    superAdminPasswordConfigured: boolean;
    bootstrapSuperAdminPasswordConfigured: boolean;
    activeEnvSource: 'SUPER_ADMIN_PASSWORD' | 'BOOTSTRAP_SUPERADMIN_PASSWORD' | 'NONE';
    meetsMinLength: boolean;
  };
  jsonCredentialAudit: Stage4B3BcryptMetadata;
  postgresCredentialAudit: Stage4B3BcryptMetadata;
  crossSourceComparison: {
    hashesByteIdentical: boolean;
    emailsMatchInternally: boolean;
    bothValidBcryptFormat: boolean;
    bothCompatibleWithVerifier: boolean;
    bothMatchConfiguredSuperAdminEnv: boolean | null;
    createdAtDeltaMs: number | null;
    updatedAtDeltaMs: number | null;
  };
  historicalAuditLogs: {
    json: Stage4B3AuditLogBootstrapSummary;
    postgres: Stage4B3AuditLogBootstrapSummary;
  };
  authDriverAndBootstrapAnalysis: {
    activeDriver: 'json' | 'postgres';
    sourceFrozen: boolean;
    loginVerifiesAgainstActiveDriverOnly: true;
    jsonStartupBootstrapBehavior: string;
    postgresStartupBootstrapBehavior: string;
    canPostgresSuperAdminLoginWithConfiguredEnv: boolean | null;
    lockoutRiskOnCutover: 'LOW' | 'HIGH' | 'UNKNOWN';
    probableCauseAnalysis: string[];
    recommendationsWithoutMutation: string[];
  };
  error?: string;
}

export interface MinimalPgClient {
  query: (text: string) => Promise<{ rows: any[] }>;
  release: () => void;
}

export interface MinimalPgPool {
  query: (text: string) => Promise<{ rows: any[] }>;
  connect?: () => Promise<MinimalPgClient>;
  end: () => Promise<void>;
}

export interface MinimalSmtpTransporter {
  verify: () => Promise<unknown>;
  close?: () => void;
}

export interface Stage4B7ColumnInfo {
  columnName: string;
  dataType: string;
  udtName: string;
  characterMaximumLength: number | null;
  isNullable: boolean;
  columnDefault: string | null;
}

export interface Stage4B7ConstraintInfo {
  constraintName: string;
  constraintType: 'PRIMARY KEY' | 'UNIQUE' | 'FOREIGN KEY' | 'CHECK' | string;
  definition: string;
  onDelete: string | null;
}

export interface Stage4B7IndexInfo {
  indexName: string;
  isUnique: boolean;
  isPrimary: boolean;
  isValid: boolean;
  isReady: boolean;
  isLive: boolean;
  accessMethod: string;
  indexDef: string;
}

export interface Stage4B7AdminInvitationIndexReport {
  checkedAt: string;
  stage: '4B.7_ADMIN_INVITATIONS_PARTIAL_UNIQUE_INDEX_AUDIT';
  connectionSource: 'DATABASE_URL_DIRECT';
  transactionMode: 'REPEATABLE READ READ ONLY';
  writesPerformed: false;
  ddlExecuted: false;
  select1Ok: boolean;
  tls: {
    rejectUnauthorized: boolean;
    allowUnauthorizedDevDisabled: boolean;
    isLocalhost: boolean;
  };
  fingerprint: {
    algorithm: 'sha256-hostname-prefix-12';
    targetFingerprint: string | null;
    matchesExpectedTestBranch: boolean;
  };
  targetIndex: {
    indexName: 'uq_admin_invitations_pending_email';
    targetDefinition: string;
    exists: boolean;
    isUnique: boolean | null;
    isValid: boolean | null;
    isReady: boolean | null;
    isLive: boolean | null;
    definitionMatchesExpected: boolean | null;
    actualDefinition: string | null;
  };
  tableExists: boolean;
  columns: Stage4B7ColumnInfo[];
  constraints: Stage4B7ConstraintInfo[];
  indexes: Stage4B7IndexInfo[];
  rowStatistics: {
    totalRows: number;
    pendingCount: number;
    acceptedCount: number;
    revokedCount: number;
    expiredCount: number;
    distinctNormalizedPendingEmails: number;
    duplicateNormalizedPendingGroups: number;
    excessDuplicatePendingRows: number;
    maxPendingGroupSize: number;
    nullOrBlankEmailTotalCount: number;
    nullOrBlankEmailPendingCount: number;
    nonCanonicalEmailFormatTotalCount: number;
    nonCanonicalEmailFormatPendingCount: number;
  };
  codeConsistencyAudit: {
    pgRevokeExpression: string;
    pgCreateNormalizesEmail: boolean;
    jsonRevokeNormalizesEmail: boolean;
    activeRuntimeDriver: 'json' | 'postgres';
    sourceFrozen: boolean;
    invitationWritersInventory: string[];
  };
  readinessAssessment: {
    safeToCreateConcurrently: boolean;
    recommendedAction: 'READY_FOR_CONCURRENT_CREATE' | 'ALREADY_EXISTS_VALID' | 'REQUIRES_PRE_CLEANUP' | 'BLOCKED_OR_ERROR';
    blockingReasons: string[];
    notes: string[];
  };
  error?: string;
}

export interface OpsReadinessDependencies {
  env?: NodeJS.ProcessEnv;
  dataDir?: string;
  sourceFilePath?: string;
  reportFilePath?: string;
  stage4b1ReportFilePath?: string;
  stage4b2ReportFilePath?: string;
  stage4b3ReportFilePath?: string;
  stage4b7ReportFilePath?: string;
  createPgPool?: (connectionString: string) => MinimalPgPool;
  createSmtpTransporter?: (config: {
    host: string;
    port: number;
    secure: boolean;
    auth: { user: string; pass: string };
  }) => MinimalSmtpTransporter;
}

function tryParseUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export function collectSensitiveMarkers(env: NodeJS.ProcessEnv): string[] {
  const markers = new Set<string>();
  const rawKeys = [
    'DATABASE_URL',
    'DATABASE_URL_DIRECT',
    'PUBLIC_APP_URL',
    'APP_URL',
    'SUPER_ADMIN_PASSWORD',
    'SMTP_HOST',
    'SMTP_USER',
    'SMTP_PASS',
    'SMTP_FROM',
    'DATABASE_CA_CERT',
    'GEMINI_API_KEY',
    'AUTH_RATE_LIMIT_HMAC_SECRET',
    'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS',
  ];

  for (const key of rawKeys) {
    const raw = env[key];
    if (raw && raw.length >= 4) {
      markers.add(raw);
    }
    const val = raw?.trim();
    if (!val) continue;
    if (val.length >= 4) {
      markers.add(val);
    }

    const parsed = tryParseUrl(val);
    if (parsed) {
      if (parsed.origin && parsed.origin !== 'null') {
        markers.add(parsed.origin);
      }
      if (parsed.hostname && parsed.hostname.length >= 4) {
        markers.add(parsed.hostname);
      }
      if (parsed.username && parsed.username.length >= 3) {
        markers.add(decodeURIComponent(parsed.username));
      }
      if (parsed.password && parsed.password.length >= 3) {
        markers.add(decodeURIComponent(parsed.password));
      }
    }

    const emailMatches = val.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
    if (emailMatches) {
      for (const email of emailMatches) {
        markers.add(email);
      }
    }
  }

  return Array.from(markers).sort((a, b) => b.length - a.length);
}

export function sanitizeDiagnosticError(err: unknown, sensitiveMarkers: string[]): string {
  let msg = sanitizePostgresErrorMessage(err);
  msg = msg.replace(/smtps?:\/\/[^\s'"]+/gi, 'smtp://[REDACTED]');
  msg = msg.replace(/https?:\/\/[^\s'"]+/gi, 'https://[REDACTED]');
  msg = msg.replace(/([A-Z0-9._%+-]+)@([A-Z0-9.-]+\.[A-Z]{2,})/gi, '[REDACTED_EMAIL]');

  for (const marker of sensitiveMarkers) {
    if (!marker) continue;
    if (msg.includes(marker)) {
      msg = msg.split(marker).join('[REDACTED]');
    }
  }

  return msg.slice(0, 240);
}

function defaultCreatePgPool(connectionString: string): MinimalPgPool {
  const baseConfig = createPoolConfig(connectionString);
  return new pg.Pool({
    ...baseConfig,
    max: 1,
    idleTimeoutMillis: 2000,
    connectionTimeoutMillis: 5000,
    allowExitOnIdle: true,
  });
}

function defaultCreateSmtpTransporter(config: {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
}): MinimalSmtpTransporter {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.auth,
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 6000,
  });
}

function inspectTlsConfig(
  connectionString: string,
  env: NodeJS.ProcessEnv
): PostgresTargetProbeResult['tls'] {
  const parsed = tryParseUrl(connectionString);
  const hostname = parsed?.hostname.toLowerCase() ?? '';
  const isLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]';

  const originalAllowUnsafe = process.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV;
  const originalCaCert = process.env.DATABASE_CA_CERT;
  try {
    if (env !== process.env) {
      if (env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== undefined) {
        process.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV = env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV;
      } else {
        delete process.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV;
      }
      if (env.DATABASE_CA_CERT !== undefined) {
        process.env.DATABASE_CA_CERT = env.DATABASE_CA_CERT;
      } else {
        delete process.env.DATABASE_CA_CERT;
      }
    }

    const ssl = resolveSslConfig(connectionString, env.NODE_ENV?.toLowerCase() === 'production');
    const sanitizedStr = sanitizeConnectionStringSslParams(connectionString);
    const sanitizedParsed = tryParseUrl(sanitizedStr);
    const hasResidualSslParams = Boolean(
      sanitizedParsed &&
        (sanitizedParsed.searchParams.has('sslmode') ||
          sanitizedParsed.searchParams.has('ssl') ||
          sanitizedParsed.searchParams.has('uselibpqcompat'))
    );

    const rejectUnauthorized =
      typeof ssl === 'object' && ssl !== null ? ssl.rejectUnauthorized === true : false;

    return {
      rejectUnauthorized: isLocal ? false : rejectUnauthorized,
      allowUnauthorizedDevDisabled: env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true',
      hasCustomCa: Boolean(env.DATABASE_CA_CERT?.trim()),
      sslQueryParamsStripped: !hasResidualSslParams,
    };
  } finally {
    if (env !== process.env) {
      if (originalAllowUnsafe !== undefined) {
        process.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV = originalAllowUnsafe;
      } else {
        delete process.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV;
      }
      if (originalCaCert !== undefined) {
        process.env.DATABASE_CA_CERT = originalCaCert;
      } else {
        delete process.env.DATABASE_CA_CERT;
      }
    }
  }
}

async function probePostgresTarget(
  rawConnectionString: string | undefined,
  env: NodeJS.ProcessEnv,
  sensitiveMarkers: string[],
  createPool: (connStr: string) => MinimalPgPool
): Promise<PostgresTargetProbeResult> {
  const trimmed = rawConnectionString?.trim();
  if (!trimmed) {
    return {
      configured: false,
      validUrl: false,
      isLocalhost: false,
      looksLikePoolerHost: null,
      tls: {
        rejectUnauthorized: false,
        allowUnauthorizedDevDisabled: env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true',
        hasCustomCa: Boolean(env.DATABASE_CA_CERT?.trim()),
        sslQueryParamsStripped: true,
      },
      connected: false,
      select1Ok: false,
      existingPublicTableCount: null,
      error: 'Variabel koneksi PostgreSQL belum dikonfigurasi.',
    };
  }

  const parsed = tryParseUrl(trimmed);
  if (!parsed || !/^postgres(ql)?:$/i.test(parsed.protocol)) {
    return {
      configured: true,
      validUrl: false,
      isLocalhost: false,
      looksLikePoolerHost: null,
      tls: {
        rejectUnauthorized: false,
        allowUnauthorizedDevDisabled: env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true',
        hasCustomCa: Boolean(env.DATABASE_CA_CERT?.trim()),
        sslQueryParamsStripped: true,
      },
      connected: false,
      select1Ok: false,
      existingPublicTableCount: null,
      error: 'Format URL PostgreSQL tidak valid.',
    };
  }

  const hostLower = parsed.hostname.toLowerCase();
  const isLocalhost =
    hostLower === 'localhost' ||
    hostLower === '127.0.0.1' ||
    hostLower === '::1' ||
    hostLower === '[::1]';
  const looksLikePoolerHost = hostLower.includes('-pooler');
  const tls = inspectTlsConfig(trimmed, env);

  let pool: MinimalPgPool | null = null;
  try {
    pool = createPool(trimmed);
    const ping = await pool.query('SELECT 1 AS ok');
    const select1Ok = Number(ping?.rows?.[0]?.ok) === 1;

    const tableRes = await pool.query(
      "SELECT COUNT(*)::int AS table_count FROM information_schema.tables WHERE table_schema = 'public'"
    );
    const existingPublicTableCount =
      typeof tableRes?.rows?.[0]?.table_count === 'number'
        ? tableRes.rows[0].table_count
        : Number(tableRes?.rows?.[0]?.table_count ?? 0);

    return {
      configured: true,
      validUrl: true,
      isLocalhost,
      looksLikePoolerHost,
      tls,
      connected: select1Ok,
      select1Ok,
      existingPublicTableCount: Number.isFinite(existingPublicTableCount)
        ? existingPublicTableCount
        : null,
    };
  } catch (err) {
    return {
      configured: true,
      validUrl: true,
      isLocalhost,
      looksLikePoolerHost,
      tls,
      connected: false,
      select1Ok: false,
      existingPublicTableCount: null,
      error: sanitizeDiagnosticError(err, sensitiveMarkers),
    };
  } finally {
    if (pool) {
      await pool.end().catch(() => undefined);
    }
  }
}

export class OpsReadinessService {
  private readonly env: NodeJS.ProcessEnv;
  private readonly dataDir: string;
  private readonly sourceFilePath: string;
  private readonly reportFilePath: string;
  private readonly stage4b1ReportFilePath: string;
  private readonly stage4b2ReportFilePath: string;
  private readonly stage4b3ReportFilePath: string;
  private readonly stage4b7ReportFilePath: string;
  private readonly createPgPool: (connStr: string) => MinimalPgPool;
  private readonly createSmtpTransporter: (config: {
    host: string;
    port: number;
    secure: boolean;
    auth: { user: string; pass: string };
  }) => MinimalSmtpTransporter;

  constructor(deps: OpsReadinessDependencies = {}) {
    this.env = deps.env ?? process.env;
    this.dataDir = deps.dataDir ?? path.resolve(process.cwd(), 'data');
    this.sourceFilePath = deps.sourceFilePath ?? path.join(this.dataDir, 'database.json');
    this.reportFilePath = deps.reportFilePath ?? path.join(this.dataDir, 'ops-readiness-report.json');
    this.stage4b1ReportFilePath =
      deps.stage4b1ReportFilePath ?? path.join(this.dataDir, 'pg-stage4b1-report.json');
    this.stage4b2ReportFilePath =
      deps.stage4b2ReportFilePath ?? path.join(this.dataDir, 'pg-stage4b2-report.json');
    this.stage4b3ReportFilePath =
      deps.stage4b3ReportFilePath ?? path.join(this.dataDir, 'pg-stage4b3-report.json');
    this.stage4b7ReportFilePath =
      deps.stage4b7ReportFilePath ?? path.join(this.dataDir, 'pg-stage4b7-report.json');
    this.createPgPool = deps.createPgPool ?? defaultCreatePgPool;
    this.createSmtpTransporter = deps.createSmtpTransporter ?? defaultCreateSmtpTransporter;
  }

  public validateEnvironmentSecrets(): EnvSecretsReadinessSummary {
    const rawPublicUrl = this.env.PUBLIC_APP_URL?.trim() || '';
    const parsedUrl = rawPublicUrl ? tryParseUrl(rawPublicUrl) : null;
    const isHttps = parsedUrl ? parsedUrl.protocol === 'https:' : false;
    const hostname = parsedUrl?.hostname.toLowerCase() ?? '';
    const isLocal =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]';

    const rawSuperAdminPassword = this.env.SUPER_ADMIN_PASSWORD?.trim() || '';

    const originalDriver = process.env.CODEPATH_DB_DRIVER;
    const originalFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    let activeDriver: 'json' | 'postgres' = 'json';
    let sourceFrozen = false;
    try {
      if (this.env !== process.env) {
        if (this.env.CODEPATH_DB_DRIVER !== undefined) {
          process.env.CODEPATH_DB_DRIVER = this.env.CODEPATH_DB_DRIVER;
        } else {
          delete process.env.CODEPATH_DB_DRIVER;
        }
        if (this.env.CODEPATH_FREEZE_SOURCE !== undefined) {
          process.env.CODEPATH_FREEZE_SOURCE = this.env.CODEPATH_FREEZE_SOURCE;
        } else {
          delete process.env.CODEPATH_FREEZE_SOURCE;
        }
      }
      activeDriver = getActiveDriver();
      sourceFrozen = isSourceFrozen();
    } finally {
      if (this.env !== process.env) {
        if (originalDriver !== undefined) {
          process.env.CODEPATH_DB_DRIVER = originalDriver;
        } else {
          delete process.env.CODEPATH_DB_DRIVER;
        }
        if (originalFreeze !== undefined) {
          process.env.CODEPATH_FREEZE_SOURCE = originalFreeze;
        } else {
          delete process.env.CODEPATH_FREEZE_SOURCE;
        }
      }
    }

    const sensitiveMarkers = collectSensitiveMarkers(this.env);
    const rawPrimaryHmac = this.env.AUTH_RATE_LIMIT_HMAC_SECRET;
    const rawPreviousHmac = this.env.AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS;
    const primaryConfigured =
      typeof rawPrimaryHmac === 'string' && rawPrimaryHmac.trim().length > 0;
    const previousConfigured =
      typeof rawPreviousHmac === 'string' && rawPreviousHmac.trim().length > 0;

    let primaryValid = false;
    let previousValidAndDistinct: boolean | null = null;
    let resolvePostgresModeOk = false;
    let hmacError: string | undefined;

    try {
      validateHmacSecret(rawPrimaryHmac, 'AUTH_RATE_LIMIT_HMAC_SECRET');
      primaryValid = true;
    } catch (err) {
      hmacError = sanitizeDiagnosticError(err, sensitiveMarkers);
    }

    if (previousConfigured) {
      try {
        const validPrev = validateHmacSecret(
          rawPreviousHmac,
          'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS'
        );
        if (primaryValid && validPrev === rawPrimaryHmac) {
          previousValidAndDistinct = false;
          hmacError =
            hmacError ??
            'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS tidak boleh sama dengan AUTH_RATE_LIMIT_HMAC_SECRET.';
        } else {
          previousValidAndDistinct = true;
        }
      } catch (err) {
        previousValidAndDistinct = false;
        hmacError = hmacError ?? sanitizeDiagnosticError(err, sensitiveMarkers);
      }
    }

    try {
      resolveRateLimitHmacSecrets({ driver: 'postgres', env: this.env });
      resolvePostgresModeOk = true;
    } catch (err) {
      resolvePostgresModeOk = false;
      hmacError = hmacError ?? sanitizeDiagnosticError(err, sensitiveMarkers);
    }

    return {
      activeDriver,
      sourceFrozen,
      publicAppUrl: {
        configured: Boolean(rawPublicUrl),
        validFormat: Boolean(parsedUrl),
        isHttps,
        isNotLocalhost: Boolean(parsedUrl) && !isLocal,
      },
      superAdminPassword: {
        configured: Boolean(rawSuperAdminPassword),
        meetsMinLength: rawSuperAdminPassword.length >= 8,
      },
      authRateLimitHmac: {
        primaryConfigured,
        primaryValid,
        previousConfigured,
        previousValidAndDistinct,
        resolvePostgresModeOk,
        ...(hmacError ? { error: hmacError } : {}),
      },
    };
  }

  public async checkPostgresReadiness(
    sensitiveMarkers: string[]
  ): Promise<PostgresReadinessSummary> {
    const pooledRaw = this.env.DATABASE_URL?.trim();
    const directRaw = this.env.DATABASE_URL_DIRECT?.trim();

    const [pooled, direct] = await Promise.all([
      probePostgresTarget(pooledRaw, this.env, sensitiveMarkers, this.createPgPool),
      probePostgresTarget(directRaw, this.env, sensitiveMarkers, this.createPgPool),
    ]);

    const pooledUrl = pooledRaw ? tryParseUrl(pooledRaw) : null;
    const directUrl = directRaw ? tryParseUrl(directRaw) : null;

    const distinctUrls = Boolean(pooledRaw && directRaw && pooledRaw !== directRaw);
    const distinctHosts = Boolean(
      pooledUrl && directUrl && pooledUrl.hostname.toLowerCase() !== directUrl.hostname.toLowerCase()
    );

    const tlsEnforcedForBoth =
      (pooled.isLocalhost || pooled.tls.rejectUnauthorized) &&
      (direct.isLocalhost || direct.tls.rejectUnauthorized) &&
      pooled.tls.allowUnauthorizedDevDisabled &&
      direct.tls.allowUnauthorizedDevDisabled;

    const overallOk =
      pooled.configured &&
      direct.configured &&
      pooled.select1Ok &&
      direct.select1Ok &&
      distinctUrls &&
      tlsEnforcedForBoth;

    return {
      pooled,
      direct,
      distinctUrls,
      distinctHosts,
      tlsEnforcedForBoth,
      overallOk,
    };
  }

  public async checkSmtpReadiness(sensitiveMarkers: string[]): Promise<SmtpReadinessSummary> {
    const host = this.env.SMTP_HOST?.trim() || '';
    const user = this.env.SMTP_USER?.trim() || '';
    const pass = this.env.SMTP_PASS?.trim() || '';
    const rawPort = this.env.SMTP_PORT?.trim() || '';
    const port = rawPort ? Number.parseInt(rawPort, 10) : 587;
    const portValid = Number.isInteger(port) && port > 0 && port <= 65535;
    const secureTls = port === 465;
    const configured = Boolean(host && user && pass);
    const hasCustomFrom = Boolean(this.env.SMTP_FROM?.trim());

    if (!configured || !portValid) {
      return {
        configured,
        hasCustomFrom,
        portValid,
        secureTls,
        verified: false,
        error: !configured
          ? 'Konfigurasi SMTP belum lengkap.'
          : 'Port SMTP tidak valid.',
      };
    }

    let transporter: MinimalSmtpTransporter | null = null;
    try {
      transporter = this.createSmtpTransporter({
        host,
        port,
        secure: secureTls,
        auth: { user, pass },
      });
      await transporter.verify();
      return {
        configured: true,
        hasCustomFrom,
        portValid: true,
        secureTls,
        verified: true,
      };
    } catch (err) {
      return {
        configured: true,
        hasCustomFrom,
        portValid: true,
        secureTls,
        verified: false,
        error: sanitizeDiagnosticError(err, sensitiveMarkers),
      };
    } finally {
      if (transporter && typeof transporter.close === 'function') {
        try {
          transporter.close();
        } catch {
          // ignore close errors
        }
      }
    }
  }

  public runEtlDryRunReadOnly(sensitiveMarkers: string[]): EtlDryRunSummary {
    if (!fs.existsSync(this.sourceFilePath)) {
      return {
        sourceExists: false,
        sourceReadable: false,
        sourceSha256: null,
        sourceBytes: 0,
        overallStatus: 'FAIL',
        totalTables: 0,
        totalSourceRecords: 0,
        totalValidRecords: 0,
        totalErrorRecords: 0,
        totalWarnings: 0,
        totalFkTested: 0,
        totalBrokenFk: 0,
        failedTables: [],
        brokenFkRelations: [],
        error: 'Berkas sumber data JSON tidak ditemukan.',
      };
    }

    try {
      const raw = fs.readFileSync(this.sourceFilePath, 'utf-8');
      const sourceSha256 = computeFileSha256(this.sourceFilePath);
      const sourceBytes = Buffer.byteLength(raw, 'utf-8');
      const parsedJson = JSON.parse(raw) as DatabaseSchema;

      const { report } = mapAndValidateJsonData(parsedJson);
      const failedTables = Object.values(report.tableResults)
        .filter((t) => t.errorCount > 0)
        .map((t) => t.table);
      const brokenFkRelations = report.fkResults
        .filter((fk) => fk.brokenCount > 0)
        .map((fk) => fk.relation);

      return {
        sourceExists: true,
        sourceReadable: true,
        sourceSha256,
        sourceBytes,
        overallStatus: report.overallStatus,
        totalTables: report.totalTables,
        totalSourceRecords: report.summary.totalSourceRecords,
        totalValidRecords: report.summary.totalValidRecords,
        totalErrorRecords: report.summary.totalErrorRecords,
        totalWarnings: report.summary.totalWarnings,
        totalFkTested: report.summary.totalFkTested,
        totalBrokenFk: report.summary.totalBrokenFk,
        failedTables,
        brokenFkRelations,
      };
    } catch (err) {
      return {
        sourceExists: true,
        sourceReadable: false,
        sourceSha256: null,
        sourceBytes: 0,
        overallStatus: 'FAIL',
        totalTables: 0,
        totalSourceRecords: 0,
        totalValidRecords: 0,
        totalErrorRecords: 0,
        totalWarnings: 0,
        totalFkTested: 0,
        totalBrokenFk: 0,
        failedTables: [],
        brokenFkRelations: [],
        error: sanitizeDiagnosticError(err, sensitiveMarkers),
      };
    }
  }

  public inspectExistingBackupsReadOnly(): ExistingBackupReadOnlySummary {
    const backupDir = path.join(this.dataDir, 'backups');
    const registryFile = path.join(backupDir, 'backup-registry.json');

    const backupDirExists = fs.existsSync(backupDir);
    const registryExists = fs.existsSync(registryFile);

    let existingBackupFilesCount = 0;
    if (backupDirExists) {
      try {
        existingBackupFilesCount = fs
          .readdirSync(backupDir)
          .filter((name) => name.endsWith('.json') && name !== 'backup-registry.json').length;
      } catch {
        existingBackupFilesCount = 0;
      }
    }

    let registry: Array<{ filename?: string; checksum?: string }> = [];
    if (registryExists) {
      try {
        const parsed = JSON.parse(fs.readFileSync(registryFile, 'utf-8'));
        if (Array.isArray(parsed)) {
          registry = parsed;
        }
      } catch {
        return {
          backupDirExists,
          registryExists,
          existingBackupFilesCount,
          registryEntriesCount: 0,
          verifiedEntriesCount: 0,
          corruptedEntriesCount: 1,
          status: 'ISSUES_DETECTED',
        };
      }
    }

    let verifiedEntriesCount = 0;
    let corruptedEntriesCount = 0;
    for (const entry of registry) {
      if (!entry.filename) {
        corruptedEntriesCount += 1;
        continue;
      }
      const target = path.join(backupDir, path.basename(entry.filename));
      if (!fs.existsSync(target)) {
        corruptedEntriesCount += 1;
        continue;
      }
      try {
        const raw = fs.readFileSync(target, 'utf-8');
        const actualSha = crypto.createHash('sha256').update(raw).digest('hex');
        if (entry.checksum && entry.checksum !== actualSha) {
          corruptedEntriesCount += 1;
          continue;
        }
        const parsed = JSON.parse(raw);
        if (!parsed.users || !parsed.learningPaths || !parsed.lessons) {
          corruptedEntriesCount += 1;
          continue;
        }
        verifiedEntriesCount += 1;
      } catch {
        corruptedEntriesCount += 1;
      }
    }

    const status: ExistingBackupReadOnlySummary['status'] =
      corruptedEntriesCount > 0
        ? 'ISSUES_DETECTED'
        : registry.length === 0 && existingBackupFilesCount === 0
          ? 'NONE_YET'
          : 'VERIFIED';

    return {
      backupDirExists,
      registryExists,
      existingBackupFilesCount,
      registryEntriesCount: registry.length,
      verifiedEntriesCount,
      corruptedEntriesCount,
      status,
    };
  }

  public async runReadinessCheck(options?: { persistReport?: boolean }): Promise<OpsReadinessReport> {
    const sensitiveMarkers = collectSensitiveMarkers(this.env);
    const environment = this.validateEnvironmentSecrets();
    const [postgres, smtp] = await Promise.all([
      this.checkPostgresReadiness(sensitiveMarkers),
      this.checkSmtpReadiness(sensitiveMarkers),
    ]);
    const etlDryRun = this.runEtlDryRunReadOnly(sensitiveMarkers);
    const existingBackups = this.inspectExistingBackupsReadOnly();

    const readyForNextStage =
      environment.activeDriver === 'json' &&
      !environment.sourceFrozen &&
      environment.publicAppUrl.configured &&
      environment.publicAppUrl.isHttps &&
      environment.superAdminPassword.configured &&
      environment.superAdminPassword.meetsMinLength &&
      environment.authRateLimitHmac.resolvePostgresModeOk &&
      postgres.overallOk &&
      smtp.verified &&
      etlDryRun.overallStatus === 'PASS';

    const report: OpsReadinessReport = {
      checkedAt: new Date().toISOString(),
      mode: 'READ_ONLY_PRE_MIGRATION',
      writesPerformed: false,
      environment,
      postgres,
      smtp,
      etlDryRun,
      existingBackups,
      readyForNextStage,
    };

    if (options?.persistReport !== false) {
      this.persistReportAtomically(report, sensitiveMarkers);
    }

    return report;
  }

  public async inspectPostgresStage4B1(options?: {
    persistReport?: boolean;
  }): Promise<Stage4B1PostgresInspectionReport> {
    const sensitiveMarkers = collectSensitiveMarkers(this.env);
    const directRaw = this.env.DATABASE_URL_DIRECT?.trim() || '';
    const parsedUrl = directRaw ? tryParseUrl(directRaw) : null;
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
      targetFingerprint !== null && targetFingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT;

    // Load expected JSON counts strictly read-only
    const jsonCountsByTable = new Map<string, number>();
    let totalJsonRows = 0;
    try {
      if (fs.existsSync(this.sourceFilePath)) {
        const parsedJson = JSON.parse(fs.readFileSync(this.sourceFilePath, 'utf-8')) as DatabaseSchema;
        const { report } = mapAndValidateJsonData(parsedJson);
        for (const tbl of EXPECTED_PG_TABLES) {
          const count = report.tableResults[tbl]?.validCount ?? 0;
          jsonCountsByTable.set(tbl, count);
          totalJsonRows += count;
        }
      }
    } catch {
      for (const tbl of EXPECTED_PG_TABLES) {
        jsonCountsByTable.set(tbl, 0);
      }
    }

    const tls = directRaw
      ? inspectTlsConfig(directRaw, this.env)
      : {
          rejectUnauthorized: false,
          allowUnauthorizedDevDisabled: this.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true',
          hasCustomCa: Boolean(this.env.DATABASE_CA_CERT?.trim()),
          sslQueryParamsStripped: true,
        };

    const emptyErrorReport = (message: string): Stage4B1PostgresInspectionReport => ({
      checkedAt: new Date().toISOString(),
      connectionSource: 'DATABASE_URL_DIRECT',
      transactionMode: 'REPEATABLE READ READ ONLY',
      writesPerformed: false,
      select1Ok: false,
      tls: {
        rejectUnauthorized: tls.rejectUnauthorized,
        allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
        isLocalhost,
      },
      fingerprint: {
        algorithm: 'sha256-hostname-prefix-12',
        targetFingerprint,
        matchesExpectedTestBranch,
      },
      tables: {
        expectedCount: EXPECTED_PG_TABLES.length,
        foundExpectedCount: 0,
        missingTables: [...EXPECTED_PG_TABLES],
        unexpectedPublicTables: [],
        totalPgRows: 0,
        totalJsonRows,
        rowsByTable: EXPECTED_PG_TABLES.map((t) => ({
          table: t,
          existsInPg: false,
          pgCount: null,
          jsonCount: jsonCountsByTable.get(t) ?? 0,
          delta: null,
        })),
      },
      drizzleMigrations: {
        exists: false,
        schema: null,
        migrationCount: 0,
        entries: [],
      },
      enums: { totalEnums: 0, items: [] },
      foreignKeys: { totalForeignKeys: 0, items: [] },
      constraints: {
        primaryKeysCount: 0,
        uniqueConstraintsCount: 0,
        checkConstraintsCount: 0,
        primaryKeys: [],
        uniqueConstraints: [],
        checkConstraints: [],
      },
      indexes: { totalIndexes: 0, items: [] },
      databaseState: 'ERROR',
      jsonComparison: {
        adminUserUsrAdmin1: null,
        potentialConflicts: [message],
        notes: [],
      },
      error: message,
    });

    if (!directRaw || !parsedUrl || !/^postgres(ql)?:$/i.test(parsedUrl.protocol)) {
      const errReport = emptyErrorReport('DATABASE_URL_DIRECT belum dikonfigurasi atau tidak valid.');
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(this.stage4b1ReportFilePath, errReport, sensitiveMarkers);
      }
      return errReport;
    }

    if (!isLocalhost && (!tls.rejectUnauthorized || !tls.allowUnauthorizedDevDisabled)) {
      const errReport = emptyErrorReport(
        'Konfigurasi TLS wajib menggunakan rejectUnauthorized: true.'
      );
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(this.stage4b1ReportFilePath, errReport, sensitiveMarkers);
      }
      return errReport;
    }

    let pool: MinimalPgPool | null = null;
    try {
      pool = this.createPgPool(directRaw);
      const client: MinimalPgClient =
        typeof pool.connect === 'function'
          ? await pool.connect()
          : {
              query: (text: string) => pool!.query(text),
              release: () => undefined,
            };

      let txActive = false;
      try {
        await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        txActive = true;
        await client.query("SET LOCAL statement_timeout = '10000'");

        const pingRes = await client.query(
          "SELECT 1 AS ok, current_database() AS db_name, current_schema() AS schema_name, current_setting('statement_timeout') AS stmt_timeout"
        );
        const pingRow = pingRes?.rows?.[0] as
          | { ok?: unknown; db_name?: unknown; schema_name?: unknown; stmt_timeout?: unknown }
          | undefined;
        const select1Ok = Number(pingRow?.ok) === 1;
        const currentDatabase = pingRow?.db_name ? String(pingRow.db_name) : null;
        const currentSchema = pingRow?.schema_name ? String(pingRow.schema_name) : null;
        const statementTimeout = pingRow?.stmt_timeout ? String(pingRow.stmt_timeout) : null;
        const urlDbName = parsedUrl?.pathname?.replace(/^\/+/, '').trim() || null;
        const sessionContext: Stage4B1PostgresInspectionReport['sessionContext'] = {
          databaseVerified: Boolean(currentDatabase),
          databaseMatchesUrlPath:
            urlDbName && currentDatabase ? currentDatabase === urlDbName : null,
          currentSchema,
          targetSchemaIsPublic: currentSchema === null ? true : currentSchema === 'public',
          statementTimeout,
        };

        const tblRes = await client.query(
          "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"
        );
        const publicTableSet = new Set<string>(
          (tblRes?.rows || []).map((r: any) => String(r.table_name))
        );
        const allowlistSet = new Set<string>(EXPECTED_PG_TABLES);
        const missingTables = EXPECTED_PG_TABLES.filter((t) => !publicTableSet.has(t));
        const unexpectedPublicTables = Array.from(publicTableSet).filter(
          (t) => !allowlistSet.has(t) && t !== '__drizzle_migrations'
        );

        const rowsByTable: Stage4B1TableRowComparison[] = [];
        let totalPgRows = 0;
        for (const table of EXPECTED_PG_TABLES) {
          const existsInPg = publicTableSet.has(table);
          const jsonCount = jsonCountsByTable.get(table) ?? 0;
          if (!existsInPg) {
            rowsByTable.push({
              table,
              existsInPg: false,
              pgCount: null,
              jsonCount,
              delta: null,
            });
            continue;
          }
          const cntRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM "public"."${table}"`);
          const pgCount = Number(cntRes?.rows?.[0]?.cnt ?? 0);
          totalPgRows += pgCount;
          rowsByTable.push({
            table,
            existsInPg: true,
            pgCount,
            jsonCount,
            delta: pgCount - jsonCount,
          });
        }

        // Check __drizzle_migrations in 'drizzle' or 'public'
        const migTblRes = await client.query(
          "SELECT table_schema FROM information_schema.tables WHERE table_name = '__drizzle_migrations' AND table_schema IN ('drizzle', 'public') ORDER BY CASE table_schema WHEN 'drizzle' THEN 0 ELSE 1 END LIMIT 1"
        );
        const migSchemaRaw = migTblRes?.rows?.[0]?.table_schema;
        const migSchema: 'drizzle' | 'public' | null =
          migSchemaRaw === 'drizzle' || migSchemaRaw === 'public' ? migSchemaRaw : null;

        let drizzleMigrations: Stage4B1PostgresInspectionReport['drizzleMigrations'] = {
          exists: false,
          schema: null,
          migrationCount: 0,
          entries: [],
        };
        if (migSchema) {
          const migRowsRes = await client.query(
            `SELECT id, hash, created_at FROM "${migSchema}"."__drizzle_migrations" ORDER BY id ASC`
          );
          const entries = (migRowsRes?.rows || []).map((r: any) => ({
            id: r.id,
            hash: String(r.hash ?? ''),
            createdAt: r.created_at ?? null,
          }));
          drizzleMigrations = {
            exists: true,
            schema: migSchema,
            migrationCount: entries.length,
            entries,
          };
        }

        // 16 ENUMs + values
        const enumRes = await client.query(`
          SELECT t.typname AS enum_name, e.enumlabel AS enum_value
          FROM pg_type t
          JOIN pg_enum e ON t.oid = e.enumtypid
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE n.nspname = 'public' AND t.typtype = 'e'
          ORDER BY t.typname, e.enumsortorder
        `);
        const enumMap = new Map<string, string[]>();
        for (const row of enumRes?.rows || []) {
          const name = String(row.enum_name);
          const val = String(row.enum_value);
          if (!enumMap.has(name)) {
            enumMap.set(name, []);
          }
          enumMap.get(name)!.push(val);
        }
        const enumItems: Stage4B1EnumItem[] = Array.from(enumMap.entries()).map(([name, values]) => ({
          name,
          values,
        }));

        // 30 Foreign Keys + ON DELETE rules
        const fkRes = await client.query(`
          SELECT
            c.conname AS constraint_name,
            rel.relname AS source_table,
            att.attname AS source_column,
            frel.relname AS target_table,
            fatt.attname AS target_column,
            CASE c.confdeltype
              WHEN 'a' THEN 'NO ACTION'
              WHEN 'r' THEN 'RESTRICT'
              WHEN 'c' THEN 'CASCADE'
              WHEN 'n' THEN 'SET NULL'
              WHEN 'd' THEN 'SET DEFAULT'
              ELSE c.confdeltype::text
            END AS on_delete
          FROM pg_constraint c
          JOIN pg_class rel ON rel.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = rel.relnamespace
          JOIN pg_class frel ON frel.oid = c.confrelid
          JOIN unnest(c.conkey) WITH ORDINALITY AS ck(attnum, ord) ON true
          JOIN pg_attribute att ON att.attrelid = c.conrelid AND att.attnum = ck.attnum
          JOIN unnest(c.confkey) WITH ORDINALITY AS fk(attnum, ord) ON fk.ord = ck.ord
          JOIN pg_attribute fatt ON fatt.attrelid = c.confrelid AND fatt.attnum = fk.attnum
          WHERE n.nspname = 'public' AND c.contype = 'f'
          ORDER BY rel.relname, c.conname
        `);
        const fkItems: Stage4B1ForeignKeyItem[] = (fkRes?.rows || []).map((r: any) => ({
          constraintName: String(r.constraint_name),
          sourceTable: String(r.source_table),
          sourceColumn: String(r.source_column),
          targetTable: String(r.target_table),
          targetColumn: String(r.target_column),
          onDelete: String(r.on_delete),
        }));

        // PK, UNIQUE, CHECK constraints
        const conRes = await client.query(`
          SELECT
            c.conname AS constraint_name,
            rel.relname AS table_name,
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
          WHERE n.nspname = 'public' AND c.contype IN ('p', 'u', 'c')
          ORDER BY rel.relname, c.contype, c.conname
        `);
        const primaryKeys: Stage4B1ConstraintItem[] = [];
        const uniqueConstraints: Stage4B1ConstraintItem[] = [];
        const checkConstraints: Stage4B1ConstraintItem[] = [];
        for (const r of conRes?.rows || []) {
          const item: Stage4B1ConstraintItem = {
            constraintName: String(r.constraint_name),
            tableName: String(r.table_name),
            constraintType: r.constraint_type,
            definition: String(r.definition),
          };
          if (item.constraintType === 'PRIMARY KEY') primaryKeys.push(item);
          else if (item.constraintType === 'UNIQUE') uniqueConstraints.push(item);
          else if (item.constraintType === 'CHECK') checkConstraints.push(item);
        }

        // Indexes
        const idxRes = await client.query(`
          SELECT tablename AS table_name, indexname AS index_name, indexdef AS index_def
          FROM pg_indexes
          WHERE schemaname = 'public'
          ORDER BY tablename, indexname
        `);
        const indexItems: Stage4B1IndexItem[] = (idxRes?.rows || []).map((r: any) => ({
          tableName: String(r.table_name),
          indexName: String(r.index_name),
          indexDef: String(r.index_def),
        }));

        // Safe non-secret comparison (NEVER select password_hash, email, or tokens)
        let adminUserUsrAdmin1: Stage4B1PostgresInspectionReport['jsonComparison']['adminUserUsrAdmin1'] =
          null;
        const usersRowCount = rowsByTable.find((r) => r.table === 'users')?.pgCount ?? 0;
        if (publicTableSet.has('users') && usersRowCount > 0) {
          const adminRes = await client.query(
            'SELECT id, role::text AS role, status::text AS status, email_verified FROM "public"."users" WHERE id = \'usr-admin-1\' LIMIT 1'
          );
          const row = adminRes?.rows?.[0];
          adminUserUsrAdmin1 = row
            ? {
                existsInPg: true,
                role: String(row.role ?? ''),
                status: String(row.status ?? ''),
                emailVerified: Boolean(row.email_verified),
              }
            : {
                existsInPg: false,
                role: null,
                status: null,
                emailVerified: null,
              };
        }

        // Inspect auth_rate_limits structure & index validity/readiness
        let authRateLimitsColsCount = 0;
        let expected7ColumnsPresent = false;
        let arlAllIndexesValidAndReady = false;
        if (publicTableSet.has('auth_rate_limits')) {
          const arlColsRes = await client.query(`
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'auth_rate_limits'
            ORDER BY ordinal_position ASC
          `);
          const colNames = (arlColsRes?.rows || []).map((r: any) => String(r.column_name));
          authRateLimitsColsCount = colNames.length;
          expected7ColumnsPresent = [
            'rate_key',
            'scope',
            'attempts',
            'window_reset_at',
            'blocked_until',
            'expires_at',
            'updated_at',
          ].every((c) => colNames.includes(c));

          const arlIdxStateRes = await client.query(`
            SELECT
              idx_cls.relname AS index_name,
              pi.indisvalid AS is_valid,
              pi.indisready AS is_ready,
              pi.indislive AS is_live
            FROM pg_index pi
            JOIN pg_class tbl_cls ON tbl_cls.oid = pi.indrelid
            JOIN pg_namespace tbl_ns ON tbl_ns.oid = tbl_cls.relnamespace
            JOIN pg_class idx_cls ON idx_cls.oid = pi.indexrelid
            WHERE tbl_ns.nspname = 'public' AND tbl_cls.relname = 'auth_rate_limits'
          `);
          const arlIdxRows = (arlIdxStateRes?.rows || []) as Array<{
            index_name?: unknown;
            is_valid?: unknown;
            is_ready?: unknown;
            is_live?: unknown;
          }>;
          const arlIdxStateMap = new Map(
            arlIdxRows.map((r) => [
              String(r.index_name ?? ''),
              Boolean(r.is_valid) && Boolean(r.is_ready) && Boolean(r.is_live),
            ])
          );
          arlAllIndexesValidAndReady = [
            'auth_rate_limits_pkey',
            'idx_auth_rate_limits_expires_at',
            'idx_auth_rate_limits_scope_expires_at',
          ].every((idxName) => arlIdxStateMap.get(idxName) === true);
        }

        const arlPrimaryKeys = primaryKeys.filter((c) => c.tableName === 'auth_rate_limits');
        const arlChecks = checkConstraints.filter((c) => c.tableName === 'auth_rate_limits');
        const arlCheckNames = arlChecks.map((c) => c.constraintName);
        const arlIndexes = indexItems.filter((i) => i.tableName === 'auth_rate_limits');
        const arlIndexNames = arlIndexes.map((i) => i.indexName);
        const arlRowCount = rowsByTable.find((r) => r.table === 'auth_rate_limits')?.pgCount ?? null;
        const expectedArlCheckNames = [
          'chk_auth_rate_limits_scope',
          'chk_auth_rate_limits_attempts_positive',
          'chk_auth_rate_limits_rate_key_format',
        ];
        const expectedArlIdxNames = [
          'auth_rate_limits_pkey',
          'idx_auth_rate_limits_expires_at',
          'idx_auth_rate_limits_scope_expires_at',
        ];
        const arlHasPrimaryKey = arlPrimaryKeys.some(
          (c) => c.constraintName === 'auth_rate_limits_pkey'
        );
        const arlHasAllChecks =
          arlChecks.length === 3 &&
          expectedArlCheckNames.every((name) => arlCheckNames.includes(name));
        const arlHasAllIndexes =
          arlIndexes.length === 3 &&
          expectedArlIdxNames.every((name) => arlIndexNames.includes(name));

        const authRateLimitsAudit: Stage4B1PostgresInspectionReport['authRateLimitsAudit'] = {
          tableExists: publicTableSet.has('auth_rate_limits'),
          rowCount: arlRowCount,
          columnsCount: authRateLimitsColsCount,
          expected7ColumnsPresent,
          hasPrimaryKey: arlHasPrimaryKey,
          checkConstraintsCount: arlChecks.length,
          checkConstraintNames: arlCheckNames,
          indexesCount: arlIndexes.length,
          indexNames: arlIndexNames,
          allIndexesValidAndReady: arlAllIndexesValidAndReady,
          compliant:
            publicTableSet.has('auth_rate_limits') &&
            expected7ColumnsPresent &&
            arlHasPrimaryKey &&
            arlHasAllChecks &&
            arlHasAllIndexes &&
            arlAllIndexesValidAndReady,
        };

        await client.query('COMMIT');
        txActive = false;

        const allDeltasZero = rowsByTable.every((r) => r.delta === 0);
        const databaseState: Stage4B1PostgresInspectionReport['databaseState'] =
          totalPgRows === 0
            ? 'EMPTY'
            : allDeltasZero
              ? 'MATCHES_JSON_COUNTS'
              : 'POPULATED_WITH_DIFFERENCES';

        const potentialConflicts: string[] = [];
        const notes: string[] = [];

        if (!matchesExpectedTestBranch) {
          potentialConflicts.push(
            `Fingerprint endpoint target (${targetFingerprint}) berbeda dari EXPECTED_TEST_ENDPOINT_FINGERPRINT (${EXPECTED_TEST_ENDPOINT_FINGERPRINT}) pada gatekeeper ETL.`
          );
        }
        if (sessionContext.currentSchema && !sessionContext.targetSchemaIsPublic) {
          potentialConflicts.push(
            `current_schema() adalah '${sessionContext.currentSchema}', bukan 'public'.`
          );
        }
        if (missingTables.length > 0) {
          potentialConflicts.push(`Tabel hilang di schema public: ${missingTables.join(', ')}.`);
        }
        if (!drizzleMigrations.exists || drizzleMigrations.migrationCount === 0) {
          notes.push(
            'Tabel __drizzle_migrations belum ditemukan atau kosong di schema drizzle/public meskipun tabel schema sudah ada.'
          );
        }
        if (databaseState === 'EMPTY') {
          notes.push(
            `Database target kosong (0 baris pada seluruh ${EXPECTED_PG_TABLES.length} tabel); siap untuk pengisian awal 1.392 record.`
          );
        } else {
          const nonZeroTables = rowsByTable
            .filter((r) => (r.pgCount ?? 0) > 0)
            .map((r) => `${r.table}(pg=${r.pgCount},json=${r.jsonCount})`);
          notes.push(`Tabel sudah terisi pada target PG: ${nonZeroTables.join(', ')}.`);
          if (databaseState === 'POPULATED_WITH_DIFFERENCES') {
            potentialConflicts.push(
              'Jumlah baris PG berbeda dari JSON sumber; ETL strict conflict check dapat memicu EtlConflictDivergenceError jika ada baris bertabrakan dengan isi berbeda.'
            );
          } else {
            potentialConflicts.push(
              'PG sudah memiliki jumlah baris sama dengan JSON; jika kolom seperti password_hash atau timestamp berbeda dari data/database.json, loadToPostgres() akan memicu EtlConflictDivergenceError dan rollback.'
            );
          }
        }

        const report: Stage4B1PostgresInspectionReport = {
          checkedAt: new Date().toISOString(),
          connectionSource: 'DATABASE_URL_DIRECT',
          transactionMode: 'REPEATABLE READ READ ONLY',
          writesPerformed: false,
          select1Ok,
          sessionContext,
          tls: {
            rejectUnauthorized: tls.rejectUnauthorized,
            allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
            isLocalhost,
          },
          fingerprint: {
            algorithm: 'sha256-hostname-prefix-12',
            targetFingerprint,
            matchesExpectedTestBranch,
          },
          tables: {
            expectedCount: EXPECTED_PG_TABLES.length,
            foundExpectedCount: EXPECTED_PG_TABLES.length - missingTables.length,
            missingTables,
            unexpectedPublicTables,
            totalPgRows,
            totalJsonRows,
            rowsByTable,
          },
          authRateLimitsAudit,
          drizzleMigrations,
          enums: {
            totalEnums: enumItems.length,
            items: enumItems,
          },
          foreignKeys: {
            totalForeignKeys: fkItems.length,
            items: fkItems,
          },
          constraints: {
            primaryKeysCount: primaryKeys.length,
            uniqueConstraintsCount: uniqueConstraints.length,
            checkConstraintsCount: checkConstraints.length,
            primaryKeys,
            uniqueConstraints,
            checkConstraints,
          },
          indexes: {
            totalIndexes: indexItems.length,
            items: indexItems,
          },
          databaseState,
          jsonComparison: {
            adminUserUsrAdmin1,
            potentialConflicts,
            notes,
          },
        };

        if (options?.persistReport !== false) {
          this.persistReportToPathAtomically(this.stage4b1ReportFilePath, report, sensitiveMarkers);
        }

        return report;
      } catch (err) {
        if (txActive) {
          await client.query('ROLLBACK').catch(() => undefined);
        }
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      const sanitizedErr = sanitizeDiagnosticError(err, sensitiveMarkers);
      const errReport = emptyErrorReport(sanitizedErr);
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(this.stage4b1ReportFilePath, errReport, sensitiveMarkers);
      }
      return errReport;
    } finally {
      if (pool) {
        await pool.end().catch(() => undefined);
      }
    }
  }

  public async inspectPostgresStage4B2Semantic(options?: {
    persistReport?: boolean;
  }): Promise<Stage4B2SemanticValidationReport> {
    const envMarkers = collectSensitiveMarkers(this.env);
    const runtimeSensitiveMarkers = new Set<string>(envMarkers);
    const registerSensitiveValue = (val: unknown) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.length >= 4) {
          runtimeSensitiveMarkers.add(trimmed);
        }
      }
    };

    const directRaw = this.env.DATABASE_URL_DIRECT?.trim() || '';
    const parsedUrl = directRaw ? tryParseUrl(directRaw) : null;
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
      targetFingerprint !== null && targetFingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT;

    const tls = directRaw
      ? inspectTlsConfig(directRaw, this.env)
      : {
          rejectUnauthorized: false,
          allowUnauthorizedDevDisabled: this.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true',
          hasCustomCa: Boolean(this.env.DATABASE_CA_CERT?.trim()),
          sslQueryParamsStripped: true,
        };

    const initCategoryCounts = (): Record<Stage4B2DiffCategory, number> => ({
      CREDENTIAL_HASH: 0,
      EMAIL_OR_PII: 0,
      TIMESTAMP: 0,
      ROLE_STATUS_FLAGS: 0,
      AUDIT_LOG_DATA: 0,
      FOREIGN_KEY_REF: 0,
      CONTENT_OR_CONFIG: 0,
      PROGRESS_OR_ECONOMY: 0,
      MISSING_IN_PG: 0,
      MISSING_IN_JSON: 0,
    });

    const emptyErrorReport = (message: string): Stage4B2SemanticValidationReport => ({
      checkedAt: new Date().toISOString(),
      stage: '4B.2_SEMANTIC_VALIDATION',
      connectionSource: 'DATABASE_URL_DIRECT',
      transactionMode: 'REPEATABLE READ READ ONLY',
      writesPerformed: false,
      select1Ok: false,
      tls: {
        rejectUnauthorized: tls.rejectUnauthorized,
        allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
        isLocalhost,
      },
      fingerprint: {
        algorithm: 'sha256-hostname-prefix-12',
        targetFingerprint,
        matchesExpectedTestBranch,
      },
      overallVerdict: 'ERROR',
      summary: {
        totalTablesChecked: 0,
        totalJsonRecords: 0,
        totalPgRecords: 0,
        totalIdenticalRecords: 0,
        totalDifferentRecords: 0,
        totalPgOnlyRecords: 0,
        totalJsonOnlyRecords: 0,
        tablesWithDifferences: [],
        all30FksValidInPg: false,
        brokenFkRelationsInPg: 0,
        pgIdenticalToJson: false,
      },
      differencesByCategory: initCategoryCounts(),
      passwordHashAudit: {
        totalUsersCompared: 0,
        matchedCount: 0,
        mismatchedCount: 0,
        allNonEmptyInPg: false,
      },
      timestampAudit: {
        totalTimestampComparisons: 0,
        matchedCount: 0,
        mismatchedCount: 0,
        tablesWithTimestampDiffs: [],
        synthesizedFallbackInJsonColumns: [],
      },
      auditLogsAudit: {
        pgCount: 0,
        jsonCount: 0,
        identicalCount: 0,
        differentCount: 0,
        pgOnlyCount: 0,
        jsonOnlyCount: 0,
        differingColumns: [],
        differingCategories: [],
      },
      superAdminUsrAdmin1: {
        existsInPg: false,
        existsInJson: false,
        pgRole: null,
        jsonRole: null,
        pgStatus: null,
        jsonStatus: null,
        pgEmailVerified: null,
        jsonEmailVerified: null,
        rawJsonHadEmailVerifiedProperty: false,
        emailMatchesInternally: false,
        passwordHashMatchesInternally: false,
        timestampsMatch: false,
        differingColumns: [],
        compliant: false,
      },
      foreignKeyAudit: {
        totalRelations: 30,
        validRelations: 0,
        brokenRelations: 0,
        brokenItems: [],
      },
      tableSummaries: [],
      error: message,
    });

    if (!fs.existsSync(this.sourceFilePath)) {
      const errReport = emptyErrorReport('Berkas sumber data/database.json tidak ditemukan.');
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b2ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    let rawJson: DatabaseSchema;
    let mappedJson: MappedDatabaseRecords;
    const synthesizedFallbackInJsonColumns = new Set<string>();
    let rawJsonHadEmailVerifiedForAdmin1 = false;
    try {
      rawJson = JSON.parse(fs.readFileSync(this.sourceFilePath, 'utf-8')) as DatabaseSchema;
      const adminRaw = (rawJson.users || []).find((u) => u.id === 'usr-admin-1') as any;
      rawJsonHadEmailVerifiedForAdmin1 =
        Boolean(adminRaw) && adminRaw.emailVerified !== undefined;

      // Detect raw JSON missing timestamp properties that mapAndValidateJsonData synthesizes with new Date()
      if (!rawJson.rewardConfig || !(rawJson.rewardConfig as any).updatedAt) {
        synthesizedFallbackInJsonColumns.add('reward_configs.updatedAt');
      }
      for (const u of rawJson.users || []) {
        registerSensitiveValue(u.email);
        registerSensitiveValue(u.passwordHash);
        if (!u.createdAt) synthesizedFallbackInJsonColumns.add('users.createdAt');
        if (!u.updatedAt) synthesizedFallbackInJsonColumns.add('users.updatedAt');
      }
      for (const a of rawJson.auditLogs || []) {
        registerSensitiveValue(a.userEmail);
        registerSensitiveValue(a.actorEmail);
        registerSensitiveValue(a.targetEmail);
        registerSensitiveValue(a.ip);
      }

      const dry = mapAndValidateJsonData(rawJson);
      mappedJson = dry.mapped;
    } catch (err) {
      const errReport = emptyErrorReport(
        sanitizeDiagnosticError(err, Array.from(runtimeSensitiveMarkers))
      );
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b2ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    if (!directRaw || !parsedUrl || !/^postgres(ql)?:$/i.test(parsedUrl.protocol)) {
      const errReport = emptyErrorReport('DATABASE_URL_DIRECT belum dikonfigurasi atau tidak valid.');
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b2ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    if (!isLocalhost && (!tls.rejectUnauthorized || !tls.allowUnauthorizedDevDisabled)) {
      const errReport = emptyErrorReport(
        'Konfigurasi TLS wajib menggunakan rejectUnauthorized: true.'
      );
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b2ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    const TIMESTAMP_COLS = new Set([
      'createdAt',
      'updatedAt',
      'lastLoginAt',
      'publishedAt',
      'expiresAt',
      'usedAt',
      'acceptedAt',
      'revokedAt',
      'purchasedAt',
      'unlockedAt',
      'completedAt',
      'submittedAt',
    ]);
    const CREDENTIAL_HASH_COLS = new Set(['passwordHash', 'tokenHash']);
    const PII_COLS = new Set([
      'email',
      'userEmail',
      'actorEmail',
      'targetEmail',
      'invitedByEmail',
      'ip',
    ]);
    const ROLE_STATUS_FLAG_COLS = new Set([
      'role',
      'status',
      'emailVerified',
      'published',
      'isActive',
      'used',
      'passed',
    ]);
    const FK_COLS = new Set([
      'userId',
      'actorId',
      'invitedByUserId',
      'learningPathId',
      'moduleId',
      'lessonId',
      'challengeId',
      'accessoryId',
      'badgeCode',
    ]);
    const PROGRESS_ECONOMY_COLS = new Set([
      'balance',
      'amount',
      'balanceAfter',
      'transactionType',
      'sourceType',
      'sourceId',
      'idempotencyKey',
      'score',
      'feedback',
      'answer',
      'answers',
      'totalQuestions',
      'correctAnswersCount',
      'scorePercentage',
      'code',
      'draftKey',
      'level',
      'appearanceSettings',
      'defaultExpression',
      'animationPreference',
    ]);

    const classifyDiffColumn = (tableName: string, colName: string): Stage4B2DiffCategory => {
      if (CREDENTIAL_HASH_COLS.has(colName)) return 'CREDENTIAL_HASH';
      if (PII_COLS.has(colName)) return 'EMAIL_OR_PII';
      if (TIMESTAMP_COLS.has(colName)) return 'TIMESTAMP';
      if (ROLE_STATUS_FLAG_COLS.has(colName)) return 'ROLE_STATUS_FLAGS';
      if (FK_COLS.has(colName)) return 'FOREIGN_KEY_REF';
      if (tableName === 'audit_logs' && (colName === 'action' || colName === 'details')) {
        return 'AUDIT_LOG_DATA';
      }
      if (PROGRESS_ECONOMY_COLS.has(colName)) return 'PROGRESS_OR_ECONOMY';
      return 'CONTENT_OR_CONFIG';
    };

    const canonicalizeValue = (val: unknown, isTimestamp: boolean, isNumericScale2: boolean): unknown => {
      if (val === undefined || val === null) {
        return null;
      }
      if (isTimestamp) {
        if (val instanceof Date) {
          return Number.isNaN(val.getTime()) ? null : val.getTime();
        }
        if (typeof val === 'string' || typeof val === 'number') {
          const parsedMs = new Date(val).getTime();
          return Number.isNaN(parsedMs) ? String(val) : parsedMs;
        }
      }
      if (isNumericScale2) {
        const num = Number(val);
        return Number.isFinite(num) ? num.toFixed(2) : String(val);
      }
      if (val instanceof Date) {
        return val.toISOString();
      }
      if (Array.isArray(val)) {
        return val.map((item) => canonicalizeValue(item, false, false));
      }
      if (typeof val === 'object') {
        const sorted: Record<string, unknown> = {};
        for (const k of Object.keys(val as Record<string, unknown>).sort()) {
          sorted[k] = canonicalizeValue((val as Record<string, unknown>)[k], false, false);
        }
        return sorted;
      }
      return val;
    };

    let pool: MinimalPgPool | null = null;
    try {
      pool = this.createPgPool(directRaw);
      const client: MinimalPgClient =
        typeof pool.connect === 'function'
          ? await pool.connect()
          : {
              query: (text: string) => pool!.query(text),
              release: () => undefined,
            };

      let txActive = false;
      const pgRowsByTable = new Map<string, Record<string, any>[]>();
      let select1Ok = false;

      try {
        await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        txActive = true;

        const pingRes = await client.query('SELECT 1 AS ok');
        select1Ok = Number(pingRes?.rows?.[0]?.ok) === 1;

        for (const spec of ETL_LOAD_PLAN) {
          const cols = getTableColumns(spec.drizzleTable) as Record<
            string,
            { name: string; dataType?: string; columnType?: string }
          >;
          const selectList = Object.values(cols)
            .map((c) => `"${c.name}"`)
            .join(', ');
          const pkJsKey = spec.primaryKeyColumns[0];
          const pkDbName = cols[pkJsKey]?.name ?? pkJsKey;

          const res = await client.query(
            `SELECT ${selectList} FROM "public"."${spec.tableName}" ORDER BY "${pkDbName}" ASC`
          );

          const normalizedRows = (res?.rows || []).map((rawRow: Record<string, any>) => {
            const obj: Record<string, any> = {};
            for (const [jsKey, colDef] of Object.entries(cols)) {
              const rawVal = rawRow[colDef.name] !== undefined ? rawRow[colDef.name] : rawRow[jsKey];
              obj[jsKey] = rawVal === undefined ? null : rawVal;
              if (CREDENTIAL_HASH_COLS.has(jsKey) || PII_COLS.has(jsKey)) {
                registerSensitiveValue(obj[jsKey]);
              }
            }
            return obj;
          });

          pgRowsByTable.set(spec.tableName, normalizedRows);
        }

        await client.query('COMMIT');
        txActive = false;
      } catch (err) {
        if (txActive) {
          await client.query('ROLLBACK').catch(() => undefined);
        }
        throw err;
      } finally {
        client.release();
      }

      // Perform strictly in-memory semantic comparison across all 27 tables
      const differencesByCategory = initCategoryCounts();
      const tableSummaries: Stage4B2TableComparison[] = [];
      const tablesWithDifferences: string[] = [];

      let totalJsonRecords = 0;
      let totalPgRecords = 0;
      let totalIdenticalRecords = 0;
      let totalDifferentRecords = 0;
      let totalPgOnlyRecords = 0;
      let totalJsonOnlyRecords = 0;

      let totalTimestampComparisons = 0;
      let timestampMatchedCount = 0;
      let timestampMismatchedCount = 0;
      const tablesWithTimestampDiffsSet = new Set<string>();

      let usersCompared = 0;
      let passwordHashMatched = 0;
      let passwordHashMismatched = 0;
      let allPasswordHashNonEmptyInPg = true;

      let auditLogsAudit: Stage4B2SemanticValidationReport['auditLogsAudit'] = {
        pgCount: 0,
        jsonCount: 0,
        identicalCount: 0,
        differentCount: 0,
        pgOnlyCount: 0,
        jsonOnlyCount: 0,
        differingColumns: [],
        differingCategories: [],
      };

      for (const spec of ETL_LOAD_PLAN) {
        const cols = getTableColumns(spec.drizzleTable) as Record<
          string,
          { name: string; dataType?: string; columnType?: string }
        >;
        const pkJsKey = spec.primaryKeyColumns[0];
        const jsonRows = (mappedJson[spec.mappedKey] || []) as Record<string, any>[];
        const pgRows = pgRowsByTable.get(spec.tableName) || [];

        const jsonByPk = new Map<string, Record<string, any>>();
        for (const r of jsonRows) {
          jsonByPk.set(String(r[pkJsKey]), r);
        }
        const pgByPk = new Map<string, Record<string, any>>();
        for (const r of pgRows) {
          pgByPk.set(String(r[pkJsKey]), r);
        }

        const allKeys = new Set<string>([...jsonByPk.keys(), ...pgByPk.keys()]);
        let identicalCount = 0;
        let differentCount = 0;
        let pgOnlyCount = 0;
        let jsonOnlyCount = 0;
        const pgOnlySampleIds: string[] = [];
        const jsonOnlySampleIds: string[] = [];
        const differingColsSet = new Set<string>();
        const differingCatsSet = new Set<Stage4B2DiffCategory>();
        const sampleDifferentRecordKeys: string[] = [];
        const sampleDiffDescriptors: Stage4B2DiffDescriptor[] = [];

        const colEntries = Object.entries(cols);

        for (const key of Array.from(allKeys).sort()) {
          const jRow = jsonByPk.get(key);
          const pRow = pgByPk.get(key);

          if (!jRow && pRow) {
            pgOnlyCount += 1;
            differencesByCategory.MISSING_IN_JSON += 1;
            differingCatsSet.add('MISSING_IN_JSON');
            if (pgOnlySampleIds.length < 10) pgOnlySampleIds.push(key);
            continue;
          }
          if (jRow && !pRow) {
            jsonOnlyCount += 1;
            differencesByCategory.MISSING_IN_PG += 1;
            differingCatsSet.add('MISSING_IN_PG');
            if (jsonOnlySampleIds.length < 10) jsonOnlySampleIds.push(key);
            continue;
          }
          if (!jRow || !pRow) continue;

          if (spec.tableName === 'users') {
            usersCompared += 1;
            const pgHash = pRow.passwordHash;
            const jsonHash = jRow.passwordHash;
            if (typeof pgHash !== 'string' || pgHash.trim().length < 20) {
              allPasswordHashNonEmptyInPg = false;
            }
            if (pgHash === jsonHash) {
              passwordHashMatched += 1;
            } else {
              passwordHashMismatched += 1;
            }
          }

          let rowDiffers = false;
          for (const [jsKey] of colEntries) {
            const isTs = TIMESTAMP_COLS.has(jsKey);
            const isNumeric2 = spec.tableName === 'quiz_attempts' && jsKey === 'scorePercentage';

            const normJson = canonicalizeValue(jRow[jsKey], isTs, isNumeric2);
            const normPg = canonicalizeValue(pRow[jsKey], isTs, isNumeric2);

            const equal = JSON.stringify(normJson) === JSON.stringify(normPg);

            if (isTs) {
              totalTimestampComparisons += 1;
              if (equal) {
                timestampMatchedCount += 1;
              } else {
                timestampMismatchedCount += 1;
                tablesWithTimestampDiffsSet.add(spec.tableName);
              }
            }

            if (!equal) {
              rowDiffers = true;
              const category = classifyDiffColumn(spec.tableName, jsKey);
              differencesByCategory[category] += 1;
              differingColsSet.add(jsKey);
              differingCatsSet.add(category);

              if (sampleDiffDescriptors.length < 20) {
                let detail = 'nilai kolom berbeda';
                if (category === 'CREDENTIAL_HASH' || category === 'EMAIL_OR_PII') {
                  detail = 'nilai sensitif berbeda secara internal [REDACTED]';
                } else if (category === 'TIMESTAMP') {
                  if (typeof normJson === 'number' && typeof normPg === 'number') {
                    detail = `selisih timestamp ${Math.abs(normPg - normJson)} ms`;
                  } else {
                    detail = `nullability timestamp berbeda (pg=${normPg === null ? 'null' : 'set'}, json=${normJson === null ? 'null' : 'set'})`;
                  }
                } else if (spec.tableName === 'challenge_answers' && jsKey === 'correctAnswer') {
                  detail = 'kunci jawaban berbeda [REDACTED]';
                } else if (typeof normJson === 'object' || typeof normPg === 'object') {
                  detail = 'struktur atau isi objek JSONB berbeda';
                } else {
                  detail = `nilai non-sensitif berbeda (${jsKey})`;
                }
                sampleDiffDescriptors.push({
                  recordKey: key,
                  column: jsKey,
                  category,
                  detail,
                });
              }
            }
          }

          if (rowDiffers) {
            differentCount += 1;
            if (sampleDifferentRecordKeys.length < 10) {
              sampleDifferentRecordKeys.push(key);
            }
          } else {
            identicalCount += 1;
          }
        }

        totalJsonRecords += jsonRows.length;
        totalPgRecords += pgRows.length;
        totalIdenticalRecords += identicalCount;
        totalDifferentRecords += differentCount;
        totalPgOnlyRecords += pgOnlyCount;
        totalJsonOnlyRecords += jsonOnlyCount;

        if (differentCount > 0 || pgOnlyCount > 0 || jsonOnlyCount > 0) {
          tablesWithDifferences.push(spec.tableName);
        }

        const differingColumns = Array.from(differingColsSet).sort();
        const differingCategories = Array.from(differingCatsSet).sort();

        tableSummaries.push({
          table: spec.tableName,
          primaryKeyColumn: pkJsKey,
          pgCount: pgRows.length,
          jsonCount: jsonRows.length,
          identicalCount,
          differentCount,
          pgOnlyCount,
          jsonOnlyCount,
          pgOnlySampleIds,
          jsonOnlySampleIds,
          differingColumns,
          differingCategories,
          sampleDifferentRecordKeys,
          sampleDiffDescriptors,
        });

        if (spec.tableName === 'audit_logs') {
          auditLogsAudit = {
            pgCount: pgRows.length,
            jsonCount: jsonRows.length,
            identicalCount,
            differentCount,
            pgOnlyCount,
            jsonOnlyCount,
            differingColumns,
            differingCategories,
          };
        }
      }

      // Check all 30 Foreign Key constraints inside live PG dataset
      const pkSetByTable = new Map<string, Set<string>>();
      for (const tbl of [
        'users',
        'learning_paths',
        'modules',
        'lessons',
        'challenges',
        'accessory_catalog',
        'achievement_badges',
      ]) {
        const pkCol = tbl === 'achievement_badges' ? 'code' : 'id';
        const rows = pgRowsByTable.get(tbl) || [];
        pkSetByTable.set(tbl, new Set(rows.map((r) => String(r[pkCol]))));
      }

      const fkSpecs: Array<{
        relation: string;
        sourceTable: string;
        targetTable: string;
        sourceProp: string;
        nullable: boolean;
      }> = [
        { relation: 'sessions -> users', sourceTable: 'sessions', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'email_verification_tokens -> users', sourceTable: 'email_verification_tokens', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'password_reset_tokens -> users', sourceTable: 'password_reset_tokens', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'admin_invitations -> users', sourceTable: 'admin_invitations', targetTable: 'users', sourceProp: 'invitedByUserId', nullable: true },
        { relation: 'audit_logs.user_id -> users', sourceTable: 'audit_logs', targetTable: 'users', sourceProp: 'userId', nullable: true },
        { relation: 'audit_logs.actor_id -> users', sourceTable: 'audit_logs', targetTable: 'users', sourceProp: 'actorId', nullable: true },
        { relation: 'capybara_profiles -> users', sourceTable: 'capybara_profiles', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'coin_wallets -> users', sourceTable: 'coin_wallets', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'coin_transactions -> users', sourceTable: 'coin_transactions', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'modules -> learning_paths', sourceTable: 'modules', targetTable: 'learning_paths', sourceProp: 'learningPathId', nullable: false },
        { relation: 'lessons -> modules', sourceTable: 'lessons', targetTable: 'modules', sourceProp: 'moduleId', nullable: false },
        { relation: 'lesson_blocks -> lessons', sourceTable: 'lesson_blocks', targetTable: 'lessons', sourceProp: 'lessonId', nullable: false },
        { relation: 'challenges.lesson_id -> lessons', sourceTable: 'challenges', targetTable: 'lessons', sourceProp: 'lessonId', nullable: true },
        { relation: 'challenges.module_id -> modules', sourceTable: 'challenges', targetTable: 'modules', sourceProp: 'moduleId', nullable: true },
        { relation: 'challenge_options -> challenges', sourceTable: 'challenge_options', targetTable: 'challenges', sourceProp: 'challengeId', nullable: false },
        { relation: 'challenge_answers -> challenges', sourceTable: 'challenge_answers', targetTable: 'challenges', sourceProp: 'challengeId', nullable: false },
        { relation: 'user_accessories -> users', sourceTable: 'user_accessories', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'user_accessories -> accessory_catalog', sourceTable: 'user_accessories', targetTable: 'accessory_catalog', sourceProp: 'accessoryId', nullable: false },
        { relation: 'equipped_accessories -> users', sourceTable: 'equipped_accessories', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'equipped_accessories -> accessory_catalog', sourceTable: 'equipped_accessories', targetTable: 'accessory_catalog', sourceProp: 'accessoryId', nullable: false },
        { relation: 'user_badges -> users', sourceTable: 'user_badges', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'user_badges -> achievement_badges', sourceTable: 'user_badges', targetTable: 'achievement_badges', sourceProp: 'badgeCode', nullable: false },
        { relation: 'playground_drafts -> users', sourceTable: 'playground_drafts', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'lesson_progress -> users', sourceTable: 'lesson_progress', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'lesson_progress -> lessons', sourceTable: 'lesson_progress', targetTable: 'lessons', sourceProp: 'lessonId', nullable: false },
        { relation: 'submissions -> users', sourceTable: 'submissions', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'submissions -> challenges', sourceTable: 'submissions', targetTable: 'challenges', sourceProp: 'challengeId', nullable: false },
        { relation: 'quiz_attempts -> users', sourceTable: 'quiz_attempts', targetTable: 'users', sourceProp: 'userId', nullable: false },
        { relation: 'quiz_attempts -> modules', sourceTable: 'quiz_attempts', targetTable: 'modules', sourceProp: 'moduleId', nullable: false },
        { relation: 'playground_progress -> users', sourceTable: 'playground_progress', targetTable: 'users', sourceProp: 'userId', nullable: false },
      ];

      const brokenFkItems: Stage4B2SemanticValidationReport['foreignKeyAudit']['brokenItems'] = [];
      for (const fk of fkSpecs) {
        const rows = pgRowsByTable.get(fk.sourceTable) || [];
        const targetSet = pkSetByTable.get(fk.targetTable) || new Set<string>();
        let brokenCount = 0;
        for (const r of rows) {
          const val = r[fk.sourceProp];
          if (val === null || val === undefined) {
            if (!fk.nullable) brokenCount += 1;
          } else if (!targetSet.has(String(val))) {
            brokenCount += 1;
          }
        }
        if (brokenCount > 0) {
          brokenFkItems.push({
            relation: fk.relation,
            sourceTable: fk.sourceTable,
            targetTable: fk.targetTable,
            brokenCount,
          });
        }
      }

      // Inspect Super Admin usr-admin-1
      const pgAdmin = (pgRowsByTable.get('users') || []).find((u) => u.id === 'usr-admin-1') || null;
      const jsonAdmin = mappedJson.users.find((u) => u.id === 'usr-admin-1') || null;
      const adminDiffCols: string[] = [];
      let adminTimestampsMatch = false;
      if (pgAdmin && jsonAdmin) {
        for (const colKey of Object.keys(jsonAdmin)) {
          const isTs = TIMESTAMP_COLS.has(colKey);
          const eq =
            JSON.stringify(canonicalizeValue((jsonAdmin as any)[colKey], isTs, false)) ===
            JSON.stringify(canonicalizeValue(pgAdmin[colKey], isTs, false));
          if (!eq) {
            adminDiffCols.push(colKey);
          }
        }
        adminTimestampsMatch =
          !adminDiffCols.includes('createdAt') &&
          !adminDiffCols.includes('updatedAt') &&
          !adminDiffCols.includes('lastLoginAt');
      }

      const superAdminUsrAdmin1: Stage4B2SemanticValidationReport['superAdminUsrAdmin1'] = {
        existsInPg: Boolean(pgAdmin),
        existsInJson: Boolean(jsonAdmin),
        pgRole: pgAdmin ? String(pgAdmin.role ?? '') : null,
        jsonRole: jsonAdmin ? String(jsonAdmin.role) : null,
        pgStatus: pgAdmin ? String(pgAdmin.status ?? '') : null,
        jsonStatus: jsonAdmin ? String(jsonAdmin.status) : null,
        pgEmailVerified: pgAdmin ? Boolean(pgAdmin.emailVerified) : null,
        jsonEmailVerified: jsonAdmin ? Boolean(jsonAdmin.emailVerified) : null,
        rawJsonHadEmailVerifiedProperty: rawJsonHadEmailVerifiedForAdmin1,
        emailMatchesInternally: Boolean(
          pgAdmin && jsonAdmin && String(pgAdmin.email).trim().toLowerCase() === jsonAdmin.email
        ),
        passwordHashMatchesInternally: Boolean(
          pgAdmin && jsonAdmin && pgAdmin.passwordHash === jsonAdmin.passwordHash
        ),
        timestampsMatch: adminTimestampsMatch,
        differingColumns: adminDiffCols,
        compliant: Boolean(
          pgAdmin &&
            pgAdmin.role === 'SUPER_ADMIN' &&
            pgAdmin.status === 'ACTIVE' &&
            Boolean(pgAdmin.emailVerified) === true
        ),
      };

      const pgIdenticalToJson =
        totalDifferentRecords === 0 &&
        totalPgOnlyRecords === 0 &&
        totalJsonOnlyRecords === 0 &&
        brokenFkItems.length === 0;

      const report: Stage4B2SemanticValidationReport = {
        checkedAt: new Date().toISOString(),
        stage: '4B.2_SEMANTIC_VALIDATION',
        connectionSource: 'DATABASE_URL_DIRECT',
        transactionMode: 'REPEATABLE READ READ ONLY',
        writesPerformed: false,
        select1Ok,
        tls: {
          rejectUnauthorized: tls.rejectUnauthorized,
          allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
          isLocalhost,
        },
        fingerprint: {
          algorithm: 'sha256-hostname-prefix-12',
          targetFingerprint,
          matchesExpectedTestBranch,
        },
        overallVerdict: pgIdenticalToJson ? 'IDENTICAL' : 'DIFFERENCES_DETECTED',
        summary: {
          totalTablesChecked: ETL_LOAD_PLAN.length,
          totalJsonRecords,
          totalPgRecords,
          totalIdenticalRecords,
          totalDifferentRecords,
          totalPgOnlyRecords,
          totalJsonOnlyRecords,
          tablesWithDifferences,
          all30FksValidInPg: brokenFkItems.length === 0,
          brokenFkRelationsInPg: brokenFkItems.length,
          pgIdenticalToJson,
        },
        differencesByCategory,
        passwordHashAudit: {
          totalUsersCompared: usersCompared,
          matchedCount: passwordHashMatched,
          mismatchedCount: passwordHashMismatched,
          allNonEmptyInPg: allPasswordHashNonEmptyInPg,
        },
        timestampAudit: {
          totalTimestampComparisons,
          matchedCount: timestampMatchedCount,
          mismatchedCount: timestampMismatchedCount,
          tablesWithTimestampDiffs: Array.from(tablesWithTimestampDiffsSet).sort(),
          synthesizedFallbackInJsonColumns: Array.from(synthesizedFallbackInJsonColumns).sort(),
        },
        auditLogsAudit,
        superAdminUsrAdmin1,
        foreignKeyAudit: {
          totalRelations: fkSpecs.length,
          validRelations: fkSpecs.length - brokenFkItems.length,
          brokenRelations: brokenFkItems.length,
          brokenItems: brokenFkItems,
        },
        tableSummaries,
      };

      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b2ReportFilePath,
          report,
          Array.from(runtimeSensitiveMarkers)
        );
      }

      return report;
    } catch (err) {
      const sanitizedErr = sanitizeDiagnosticError(err, Array.from(runtimeSensitiveMarkers));
      const errReport = emptyErrorReport(sanitizedErr);
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b2ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    } finally {
      if (pool) {
        await pool.end().catch(() => undefined);
      }
    }
  }

  public async inspectSuperAdminCredentialsStage4B3(options?: {
    persistReport?: boolean;
  }): Promise<Stage4B3CredentialAuditReport> {
    const envMarkers = collectSensitiveMarkers(this.env);
    const runtimeSensitiveMarkers = new Set<string>(envMarkers);
    const registerSensitive = (val: unknown) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.length >= 4) {
          runtimeSensitiveMarkers.add(trimmed);
          if (trimmed.startsWith('$2') && trimmed.length >= 29) {
            // Also guard salt portion (first 29 chars) and checksum portion (last 31 chars)
            runtimeSensitiveMarkers.add(trimmed.slice(0, 29));
            runtimeSensitiveMarkers.add(trimmed.slice(29));
          }
        }
      }
    };

    const LEGACY_BOOTSTRAP_HASH_IN_CODE =
      '$2b$10$7OcXdN0VXHcnF4VGT/JJYOpoGdWOdV/bS8ETfNhx/.HEc.AhabHRC';
    registerSensitive(LEGACY_BOOTSTRAP_HASH_IN_CODE);

    const directRaw = this.env.DATABASE_URL_DIRECT?.trim() || '';
    const parsedUrl = directRaw ? tryParseUrl(directRaw) : null;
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
      targetFingerprint !== null && targetFingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT;

    const tls = directRaw
      ? inspectTlsConfig(directRaw, this.env)
      : {
          rejectUnauthorized: false,
          allowUnauthorizedDevDisabled: this.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true',
          hasCustomCa: Boolean(this.env.DATABASE_CA_CERT?.trim()),
          sslQueryParamsStripped: true,
        };

    const primaryEnvPass = this.env.SUPER_ADMIN_PASSWORD?.trim() || '';
    const fallbackEnvPass = this.env.BOOTSTRAP_SUPERADMIN_PASSWORD?.trim() || '';
    const activeEnvPassword = primaryEnvPass || fallbackEnvPass;
    registerSensitive(primaryEnvPass);
    registerSensitive(fallbackEnvPass);

    const envSnapshot = this.validateEnvironmentSecrets();
    const superAdminEnvConfig: Stage4B3CredentialAuditReport['superAdminEnvConfig'] = {
      superAdminPasswordConfigured: Boolean(primaryEnvPass),
      bootstrapSuperAdminPasswordConfigured: Boolean(fallbackEnvPass),
      activeEnvSource: primaryEnvPass
        ? 'SUPER_ADMIN_PASSWORD'
        : fallbackEnvPass
          ? 'BOOTSTRAP_SUPERADMIN_PASSWORD'
          : 'NONE',
      meetsMinLength: activeEnvPassword.length >= 8,
    };

    const emptyMeta = (): Stage4B3BcryptMetadata => ({
      exists: false,
      validBcryptFormat: false,
      algorithm: null,
      versionPrefix: null,
      saltRounds: null,
      hashLength: 0,
      compatibleWithBcryptJsVerifier: false,
      matchesConfiguredSuperAdminPasswordEnv: null,
      matchesLegacyDefaultBootstrapHash: false,
      role: null,
      status: null,
      emailVerified: null,
      createdAt: null,
      updatedAt: null,
      lastLoginAt: null,
    });

    const inspectBcryptHash = (
      record: {
        passwordHash?: string | null;
        role?: string | null;
        status?: string | null;
        emailVerified?: boolean | null;
        createdAt?: string | Date | null;
        updatedAt?: string | Date | null;
        lastLoginAt?: string | Date | null;
      } | null
    ): Stage4B3BcryptMetadata => {
      if (!record) return emptyMeta();
      const rawHash = typeof record.passwordHash === 'string' ? record.passwordHash : '';
      registerSensitive(rawHash);

      const bcryptMatch = rawHash.match(/^\$(2[aby])\$(\d{2})\$[./A-Za-z0-9]{53}$/);
      let parsedRounds: number | null = null;
      let verifierCompatible = false;
      let matchesEnv: boolean | null = null;

      if (bcryptMatch) {
        try {
          parsedRounds = bcrypt.getRounds(rawHash);
          // Test verifier invocation safely without password guessing
          bcrypt.compareSync('__stage4b3_verifier_probe__', rawHash);
          verifierCompatible = true;
          if (activeEnvPassword) {
            matchesEnv = bcrypt.compareSync(activeEnvPassword, rawHash);
          }
        } catch {
          verifierCompatible = false;
        }
      }

      const toIsoOrNull = (v: string | Date | null | undefined): string | null => {
        if (!v) return null;
        const d = v instanceof Date ? v : new Date(v);
        return Number.isNaN(d.getTime()) ? null : d.toISOString();
      };

      return {
        exists: true,
        validBcryptFormat: Boolean(bcryptMatch) && rawHash.length === 60,
        algorithm: bcryptMatch ? 'bcrypt' : null,
        versionPrefix: bcryptMatch ? `$${bcryptMatch[1]}$` : null,
        saltRounds: parsedRounds,
        hashLength: rawHash.length,
        compatibleWithBcryptJsVerifier: verifierCompatible,
        matchesConfiguredSuperAdminPasswordEnv: matchesEnv,
        matchesLegacyDefaultBootstrapHash: rawHash === LEGACY_BOOTSTRAP_HASH_IN_CODE,
        role: record.role ?? null,
        status: record.status ?? null,
        emailVerified: record.emailVerified ?? null,
        createdAt: toIsoOrNull(record.createdAt),
        updatedAt: toIsoOrNull(record.updatedAt),
        lastLoginAt: toIsoOrNull(record.lastLoginAt),
      };
    };

    const sanitizeDetailsSummary = (details: unknown): string | null => {
      if (details === null || details === undefined) return null;
      if (typeof details === 'string') return details.slice(0, 180);
      if (typeof details === 'object') {
        const obj = details as Record<string, unknown>;
        if (typeof obj.message === 'string') return obj.message.slice(0, 180);
        return `keys:[${Object.keys(obj).sort().join(',')}]`;
      }
      return String(details).slice(0, 180);
    };

    const emptyErrorReport = (message: string): Stage4B3CredentialAuditReport => ({
      checkedAt: new Date().toISOString(),
      stage: '4B.3_SUPER_ADMIN_CREDENTIAL_AUDIT',
      connectionSource: 'DATABASE_URL_DIRECT',
      transactionMode: 'REPEATABLE READ READ ONLY',
      writesPerformed: false,
      select1Ok: false,
      tls: {
        rejectUnauthorized: tls.rejectUnauthorized,
        allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
        isLocalhost,
      },
      fingerprint: {
        algorithm: 'sha256-hostname-prefix-12',
        targetFingerprint,
        matchesExpectedTestBranch,
      },
      hashingSpecification: {
        library: 'bcryptjs',
        expectedAlgorithm: 'bcrypt',
        configuredCostFactorSaltRounds: 10,
        acceptedVersionPrefixes: ['$2a$', '$2b$', '$2y$'],
        expectedHashLength: 60,
        verifierFunction: 'bcrypt.compareSync(plaintext, user.passwordHash)',
      },
      superAdminEnvConfig,
      jsonCredentialAudit: emptyMeta(),
      postgresCredentialAudit: emptyMeta(),
      crossSourceComparison: {
        hashesByteIdentical: false,
        emailsMatchInternally: false,
        bothValidBcryptFormat: false,
        bothCompatibleWithVerifier: false,
        bothMatchConfiguredSuperAdminEnv: null,
        createdAtDeltaMs: null,
        updatedAtDeltaMs: null,
      },
      historicalAuditLogs: {
        json: { totalAuditLogs: 0, entries: [] },
        postgres: { totalAuditLogs: 0, entries: [] },
      },
      authDriverAndBootstrapAnalysis: {
        activeDriver: envSnapshot.activeDriver,
        sourceFrozen: envSnapshot.sourceFrozen,
        loginVerifiesAgainstActiveDriverOnly: true,
        jsonStartupBootstrapBehavior:
          'Database.loadOrInit() menyinkronkan usr-admin-1.passwordHash terhadap SUPER_ADMIN_PASSWORD jika belum cocok saat CODEPATH_FREEZE_SOURCE=false.',
        postgresStartupBootstrapBehavior:
          'verifyRuntimeDatabaseStartup() hanya menjalankan SELECT 1 di mode postgres; tidak menjalankan bootstrap/sinkronisasi password ke tabel users.',
        canPostgresSuperAdminLoginWithConfiguredEnv: null,
        lockoutRiskOnCutover: 'UNKNOWN',
        probableCauseAnalysis: [message],
        recommendationsWithoutMutation: [],
      },
      error: message,
    });

    if (!fs.existsSync(this.sourceFilePath)) {
      const errReport = emptyErrorReport('Berkas sumber data/database.json tidak ditemukan.');
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b3ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    let rawJson: DatabaseSchema;
    try {
      rawJson = JSON.parse(fs.readFileSync(this.sourceFilePath, 'utf-8')) as DatabaseSchema;
    } catch (err) {
      const errReport = emptyErrorReport(
        sanitizeDiagnosticError(err, Array.from(runtimeSensitiveMarkers))
      );
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b3ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    const jsonAdminRaw = (rawJson.users || []).find((u) => u.id === 'usr-admin-1') || null;
    if (jsonAdminRaw) {
      registerSensitive(jsonAdminRaw.email);
      registerSensitive(jsonAdminRaw.passwordHash);
    }
    const jsonMeta = inspectBcryptHash(
      jsonAdminRaw
        ? {
            passwordHash: jsonAdminRaw.passwordHash,
            role: jsonAdminRaw.role,
            status: jsonAdminRaw.status || 'ACTIVE',
            emailVerified:
              (jsonAdminRaw as any).emailVerified !== undefined
                ? Boolean((jsonAdminRaw as any).emailVerified)
                : true,
            createdAt: jsonAdminRaw.createdAt,
            updatedAt: jsonAdminRaw.updatedAt,
            lastLoginAt: (jsonAdminRaw as any).lastLoginAt ?? null,
          }
        : null
    );

    const jsonAuditSummary: Stage4B3AuditLogBootstrapSummary = {
      totalAuditLogs: (rawJson.auditLogs || []).length,
      entries: (rawJson.auditLogs || []).slice(0, 20).map((log) => {
        registerSensitive(log.userEmail);
        registerSensitive(log.actorEmail);
        registerSensitive(log.targetEmail);
        registerSensitive(log.ip);
        return {
          id: log.id,
          action: log.action,
          userId: log.userId ?? null,
          actorId: (log as any).actorId ?? null,
          createdAt: log.createdAt ? new Date(log.createdAt).toISOString() : null,
          detailsSummary: sanitizeDetailsSummary(log.details),
        };
      }),
    };

    if (!directRaw || !parsedUrl || !/^postgres(ql)?:$/i.test(parsedUrl.protocol)) {
      const errReport = emptyErrorReport('DATABASE_URL_DIRECT belum dikonfigurasi atau tidak valid.');
      errReport.jsonCredentialAudit = jsonMeta;
      errReport.historicalAuditLogs.json = jsonAuditSummary;
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b3ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    if (!isLocalhost && (!tls.rejectUnauthorized || !tls.allowUnauthorizedDevDisabled)) {
      const errReport = emptyErrorReport(
        'Konfigurasi TLS wajib menggunakan rejectUnauthorized: true.'
      );
      errReport.jsonCredentialAudit = jsonMeta;
      errReport.historicalAuditLogs.json = jsonAuditSummary;
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b3ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    }

    let pool: MinimalPgPool | null = null;
    try {
      pool = this.createPgPool(directRaw);
      const client: MinimalPgClient =
        typeof pool.connect === 'function'
          ? await pool.connect()
          : {
              query: (text: string) => pool!.query(text),
              release: () => undefined,
            };

      let txActive = false;
      let select1Ok = false;
      let pgAdminRow: Record<string, any> | null = null;
      let pgAuditRows: Record<string, any>[] = [];

      try {
        await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        txActive = true;

        const pingRes = await client.query('SELECT 1 AS ok');
        select1Ok = Number(pingRes?.rows?.[0]?.ok) === 1;

        const adminRes = await client.query(
          `SELECT id, email, password_hash, role::text AS role, status::text AS status, email_verified, created_at, updated_at, last_login_at
           FROM "public"."users"
           WHERE id = 'usr-admin-1'
           LIMIT 1`
        );
        pgAdminRow = adminRes?.rows?.[0] || null;

        const auditRes = await client.query(
          `SELECT id, user_id, actor_id, action, details, created_at
           FROM "public"."audit_logs"
           ORDER BY created_at ASC
           LIMIT 20`
        );
        pgAuditRows = auditRes?.rows || [];

        await client.query('COMMIT');
        txActive = false;
      } catch (err) {
        if (txActive) {
          await client.query('ROLLBACK').catch(() => undefined);
        }
        throw err;
      } finally {
        client.release();
      }

      if (pgAdminRow) {
        registerSensitive(pgAdminRow.email);
        registerSensitive(pgAdminRow.password_hash);
      }

      const pgMeta = inspectBcryptHash(
        pgAdminRow
          ? {
              passwordHash: pgAdminRow.password_hash,
              role: String(pgAdminRow.role ?? ''),
              status: String(pgAdminRow.status ?? ''),
              emailVerified: Boolean(pgAdminRow.email_verified),
              createdAt: pgAdminRow.created_at,
              updatedAt: pgAdminRow.updated_at,
              lastLoginAt: pgAdminRow.last_login_at,
            }
          : null
      );

      const pgAuditSummary: Stage4B3AuditLogBootstrapSummary = {
        totalAuditLogs: pgAuditRows.length,
        entries: pgAuditRows.map((row) => ({
          id: String(row.id),
          action: String(row.action),
          userId: row.user_id ?? null,
          actorId: row.actor_id ?? null,
          createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
          detailsSummary: sanitizeDetailsSummary(row.details),
        })),
      };

      const hashesByteIdentical = Boolean(
        jsonAdminRaw?.passwordHash &&
          pgAdminRow?.password_hash &&
          jsonAdminRaw.passwordHash === pgAdminRow.password_hash
      );
      const emailsMatchInternally = Boolean(
        jsonAdminRaw?.email &&
          pgAdminRow?.email &&
          String(jsonAdminRaw.email).trim().toLowerCase() ===
            String(pgAdminRow.email).trim().toLowerCase()
      );

      const parseMs = (iso: string | null): number | null => {
        if (!iso) return null;
        const ms = new Date(iso).getTime();
        return Number.isNaN(ms) ? null : ms;
      };
      const jsonCreatedMs = parseMs(jsonMeta.createdAt);
      const pgCreatedMs = parseMs(pgMeta.createdAt);
      const jsonUpdatedMs = parseMs(jsonMeta.updatedAt);
      const pgUpdatedMs = parseMs(pgMeta.updatedAt);

      const createdAtDeltaMs =
        jsonCreatedMs !== null && pgCreatedMs !== null ? Math.abs(jsonCreatedMs - pgCreatedMs) : null;
      const updatedAtDeltaMs =
        jsonUpdatedMs !== null && pgUpdatedMs !== null ? Math.abs(jsonUpdatedMs - pgUpdatedMs) : null;

      const bothMatchEnv: boolean | null =
        jsonMeta.matchesConfiguredSuperAdminPasswordEnv !== null &&
        pgMeta.matchesConfiguredSuperAdminPasswordEnv !== null
          ? jsonMeta.matchesConfiguredSuperAdminPasswordEnv &&
            pgMeta.matchesConfiguredSuperAdminPasswordEnv
          : null;

      const canPgLoginWithEnv = pgMeta.matchesConfiguredSuperAdminPasswordEnv;
      const lockoutRisk: 'LOW' | 'HIGH' | 'UNKNOWN' =
        !pgMeta.exists ||
        !pgMeta.validBcryptFormat ||
        !pgMeta.compatibleWithBcryptJsVerifier ||
        pgMeta.status !== 'ACTIVE' ||
        canPgLoginWithEnv === false
          ? 'HIGH'
          : canPgLoginWithEnv === true
            ? 'LOW'
            : 'UNKNOWN';

      const probableCauses: string[] = [];
      if (jsonMeta.validBcryptFormat && pgMeta.validBcryptFormat) {
        if (!hashesByteIdentical && bothMatchEnv === true) {
          probableCauses.push(
            'Kedua hash berasal dari password SUPER_ADMIN_PASSWORD yang SAMA, namun dihasilkan pada proses inisialisasi/seeding terpisah dengan salt acak bcrypt 10 rounds yang berbeda.'
          );
        } else if (pgMeta.matchesConfiguredSuperAdminPasswordEnv === false && jsonMeta.matchesConfiguredSuperAdminPasswordEnv === true) {
          probableCauses.push(
            'Hash JSON telah disinkronkan ke SUPER_ADMIN_PASSWORD terbaru saat bootstrap JSON (Database.loadOrInit), sedangkan hash PostgreSQL masih berasal dari snapshot/seed sebelumnya dengan kata sandi berbeda (atau hash default bootstrap).'
          );
        } else if (pgMeta.matchesConfiguredSuperAdminPasswordEnv === true && jsonMeta.matchesConfiguredSuperAdminPasswordEnv === false) {
          probableCauses.push(
            'Hash PostgreSQL cocok dengan SUPER_ADMIN_PASSWORD saat ini, sedangkan hash JSON belum cocok.'
          );
        } else if (pgMeta.matchesConfiguredSuperAdminPasswordEnv === false && jsonMeta.matchesConfiguredSuperAdminPasswordEnv === false) {
          probableCauses.push(
            'Baik hash JSON maupun PostgreSQL saat ini tidak cocok dengan nilai SUPER_ADMIN_PASSWORD pada environment (kemungkinan pernah di-reset manual via CLI/UI atau memakai hash lain).'
          );
        }
      }
      if (pgMeta.matchesLegacyDefaultBootstrapHash) {
        probableCauses.push(
          'Hash di PostgreSQL identik dengan konstanta fallback bootstrap default di src/backend/db.ts.'
        );
      }
      if (jsonMeta.matchesLegacyDefaultBootstrapHash) {
        probableCauses.push(
          'Hash di JSON identik dengan konstanta fallback bootstrap default di src/backend/db.ts.'
        );
      }
      if (createdAtDeltaMs !== null && createdAtDeltaMs > 0) {
        probableCauses.push(
          `Selisih waktu pembuatan akun usr-admin-1 sebesar ${createdAtDeltaMs} ms (~${(createdAtDeltaMs / 86400000).toFixed(2)} hari) sejalan dengan inisialisasi terpisah pada tabel audit_logs (BOOTSTRAP_SUPERADMIN).`
        );
      }

      const recommendations: string[] = [];
      if (canPgLoginWithEnv === true) {
        recommendations.push(
          'Akun Super Admin PostgreSQL sudah valid dan dapat login memakai SUPER_ADMIN_PASSWORD saat ini meski salt hash-nya berbeda dengan JSON.'
        );
        recommendations.push(
          'Untuk penyelarasan bersih sebelum cutover penuh, pertimbangkan sinkronisasi/reload data atau mempertahankan PG apa adanya setelah verifikasi kesiapan PostgreSQL.'
        );
      } else if (canPgLoginWithEnv === false) {
        recommendations.push(
          'RISIKO TINGGI: Login Super Admin di PostgreSQL dengan SUPER_ADMIN_PASSWORD saat ini akan gagal (401 -> lockout 429 setelah 5 kali percobaan). Jangan lakukan cutover sebelum menyelaraskan password_hash atau mengisi ulang PG dari sumber JSON terverifikasi.'
        );
      } else {
        recommendations.push(
          'SUPER_ADMIN_PASSWORD belum terbaca saat pemeriksaan; pastikan secret tersedia sebelum verifikasi akhir.'
        );
      }
      recommendations.push(
        'Catatan penting: mode PostgreSQL (verifyRuntimeDatabaseStartup) tidak memiliki auto-sync SUPER_ADMIN_PASSWORD saat startup seperti Database.loadOrInit() di mode JSON.'
      );

      const report: Stage4B3CredentialAuditReport = {
        checkedAt: new Date().toISOString(),
        stage: '4B.3_SUPER_ADMIN_CREDENTIAL_AUDIT',
        connectionSource: 'DATABASE_URL_DIRECT',
        transactionMode: 'REPEATABLE READ READ ONLY',
        writesPerformed: false,
        select1Ok,
        tls: {
          rejectUnauthorized: tls.rejectUnauthorized,
          allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
          isLocalhost,
        },
        fingerprint: {
          algorithm: 'sha256-hostname-prefix-12',
          targetFingerprint,
          matchesExpectedTestBranch,
        },
        hashingSpecification: {
          library: 'bcryptjs',
          expectedAlgorithm: 'bcrypt',
          configuredCostFactorSaltRounds: 10,
          acceptedVersionPrefixes: ['$2a$', '$2b$', '$2y$'],
          expectedHashLength: 60,
          verifierFunction: 'bcrypt.compareSync(plaintext, user.passwordHash)',
        },
        superAdminEnvConfig,
        jsonCredentialAudit: jsonMeta,
        postgresCredentialAudit: pgMeta,
        crossSourceComparison: {
          hashesByteIdentical,
          emailsMatchInternally,
          bothValidBcryptFormat: jsonMeta.validBcryptFormat && pgMeta.validBcryptFormat,
          bothCompatibleWithVerifier:
            jsonMeta.compatibleWithBcryptJsVerifier && pgMeta.compatibleWithBcryptJsVerifier,
          bothMatchConfiguredSuperAdminEnv: bothMatchEnv,
          createdAtDeltaMs,
          updatedAtDeltaMs,
        },
        historicalAuditLogs: {
          json: jsonAuditSummary,
          postgres: pgAuditSummary,
        },
        authDriverAndBootstrapAnalysis: {
          activeDriver: envSnapshot.activeDriver,
          sourceFrozen: envSnapshot.sourceFrozen,
          loginVerifiesAgainstActiveDriverOnly: true,
          jsonStartupBootstrapBehavior:
            'Database.loadOrInit() menyinkronkan usr-admin-1.passwordHash terhadap SUPER_ADMIN_PASSWORD jika belum cocok saat CODEPATH_FREEZE_SOURCE=false.',
          postgresStartupBootstrapBehavior:
            'verifyRuntimeDatabaseStartup() hanya menjalankan SELECT 1 di mode postgres; tidak menjalankan bootstrap/sinkronisasi password ke tabel users.',
          canPostgresSuperAdminLoginWithConfiguredEnv: canPgLoginWithEnv,
          lockoutRiskOnCutover: lockoutRisk,
          probableCauseAnalysis: probableCauses,
          recommendationsWithoutMutation: recommendations,
        },
      };

      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b3ReportFilePath,
          report,
          Array.from(runtimeSensitiveMarkers)
        );
      }

      return report;
    } catch (err) {
      const sanitizedErr = sanitizeDiagnosticError(err, Array.from(runtimeSensitiveMarkers));
      const errReport = emptyErrorReport(sanitizedErr);
      errReport.jsonCredentialAudit = jsonMeta;
      errReport.historicalAuditLogs.json = jsonAuditSummary;
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b3ReportFilePath,
          errReport,
          Array.from(runtimeSensitiveMarkers)
        );
      }
      return errReport;
    } finally {
      if (pool) {
        await pool.end().catch(() => undefined);
      }
    }
  }

  public async inspectAdminInvitationsIndexStage4B7(options?: {
    persistReport?: boolean;
  }): Promise<Stage4B7AdminInvitationIndexReport> {
    const sensitiveMarkers = collectSensitiveMarkers(this.env);
    const directRaw = this.env.DATABASE_URL_DIRECT?.trim() || '';
    const parsedUrl = directRaw ? tryParseUrl(directRaw) : null;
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
      targetFingerprint !== null && targetFingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT;

    const tls = directRaw
      ? inspectTlsConfig(directRaw, this.env)
      : {
          rejectUnauthorized: false,
          allowUnauthorizedDevDisabled: this.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV !== 'true',
          hasCustomCa: Boolean(this.env.DATABASE_CA_CERT?.trim()),
          sslQueryParamsStripped: true,
        };

    const envSnapshot = this.validateEnvironmentSecrets();
    const targetDefinition =
      "CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_admin_invitations_pending_email ON admin_invitations (LOWER(TRIM(email))) WHERE status = 'PENDING'";

    const codeConsistencyAudit: Stage4B7AdminInvitationIndexReport['codeConsistencyAudit'] = {
      pgRevokeExpression: 'LOWER(TRIM(admin_invitations.email)) = normalized AND status = PENDING',
      pgCreateNormalizesEmail: true,
      jsonRevokeNormalizesEmail: true,
      activeRuntimeDriver: envSnapshot.activeDriver,
      sourceFrozen: envSnapshot.sourceFrozen,
      invitationWritersInventory: [
        'POST /api/admin/invitations (requireSuperAdmin) -> AdminService.createAdminInvitation -> repos.tokens.revokePendingAdminInvitationsByEmail + createAdminInvitation',
        'POST /api/auth/invitations/accept (public token) -> AuthService.acceptInvitation -> repos.tokens.acceptAdminInvitation (mengubah PENDING -> ACCEPTED)',
        'POST /api/admin/invitations/:id/revoke (requireSuperAdmin) -> AdminService.revokeAdminInvitation -> repos.tokens.revokeAdminInvitation (mengubah PENDING -> REVOKED)',
      ],
    };

    const emptyErrorReport = (message: string): Stage4B7AdminInvitationIndexReport => ({
      checkedAt: new Date().toISOString(),
      stage: '4B.7_ADMIN_INVITATIONS_PARTIAL_UNIQUE_INDEX_AUDIT',
      connectionSource: 'DATABASE_URL_DIRECT',
      transactionMode: 'REPEATABLE READ READ ONLY',
      writesPerformed: false,
      ddlExecuted: false,
      select1Ok: false,
      tls: {
        rejectUnauthorized: tls.rejectUnauthorized,
        allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
        isLocalhost,
      },
      fingerprint: {
        algorithm: 'sha256-hostname-prefix-12',
        targetFingerprint,
        matchesExpectedTestBranch,
      },
      targetIndex: {
        indexName: 'uq_admin_invitations_pending_email',
        targetDefinition,
        exists: false,
        isUnique: null,
        isValid: null,
        isReady: null,
        isLive: null,
        definitionMatchesExpected: null,
        actualDefinition: null,
      },
      tableExists: false,
      columns: [],
      constraints: [],
      indexes: [],
      rowStatistics: {
        totalRows: 0,
        pendingCount: 0,
        acceptedCount: 0,
        revokedCount: 0,
        expiredCount: 0,
        distinctNormalizedPendingEmails: 0,
        duplicateNormalizedPendingGroups: 0,
        excessDuplicatePendingRows: 0,
        maxPendingGroupSize: 0,
        nullOrBlankEmailTotalCount: 0,
        nullOrBlankEmailPendingCount: 0,
        nonCanonicalEmailFormatTotalCount: 0,
        nonCanonicalEmailFormatPendingCount: 0,
      },
      codeConsistencyAudit,
      readinessAssessment: {
        safeToCreateConcurrently: false,
        recommendedAction: 'BLOCKED_OR_ERROR',
        blockingReasons: [message],
        notes: [],
      },
      error: message,
    });

    if (!directRaw || !parsedUrl || !/^postgres(ql)?:$/i.test(parsedUrl.protocol)) {
      const errReport = emptyErrorReport('DATABASE_URL_DIRECT belum dikonfigurasi atau tidak valid.');
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(this.stage4b7ReportFilePath, errReport, sensitiveMarkers);
      }
      return errReport;
    }

    if (!isLocalhost && (!tls.rejectUnauthorized || !tls.allowUnauthorizedDevDisabled)) {
      const errReport = emptyErrorReport(
        'Konfigurasi TLS wajib menggunakan rejectUnauthorized: true.'
      );
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(this.stage4b7ReportFilePath, errReport, sensitiveMarkers);
      }
      return errReport;
    }

    let pool: MinimalPgPool | null = null;
    try {
      pool = this.createPgPool(directRaw);
      const client: MinimalPgClient =
        typeof pool.connect === 'function'
          ? await pool.connect()
          : {
              query: (text: string) => pool!.query(text),
              release: () => undefined,
            };

      let txActive = false;
      try {
        await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        txActive = true;

        const pingRes = await client.query('SELECT 1 AS ok');
        const select1Ok = Number(pingRes?.rows?.[0]?.ok) === 1;

        const tblRes = await client.query(
          "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_invitations') AS table_exists"
        );
        const tableExists = Boolean(tblRes?.rows?.[0]?.table_exists);

        let columns: Stage4B7ColumnInfo[] = [];
        let constraints: Stage4B7ConstraintInfo[] = [];
        let indexes: Stage4B7IndexInfo[] = [];
        const rowStatistics: Stage4B7AdminInvitationIndexReport['rowStatistics'] = {
          totalRows: 0,
          pendingCount: 0,
          acceptedCount: 0,
          revokedCount: 0,
          expiredCount: 0,
          distinctNormalizedPendingEmails: 0,
          duplicateNormalizedPendingGroups: 0,
          excessDuplicatePendingRows: 0,
          maxPendingGroupSize: 0,
          nullOrBlankEmailTotalCount: 0,
          nullOrBlankEmailPendingCount: 0,
          nonCanonicalEmailFormatTotalCount: 0,
          nonCanonicalEmailFormatPendingCount: 0,
        };

        if (tableExists) {
          const colRes = await client.query(`
            SELECT
              column_name,
              data_type,
              udt_name,
              character_maximum_length,
              is_nullable,
              column_default
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'admin_invitations'
            ORDER BY ordinal_position ASC
          `);
          columns = (colRes?.rows || []).map((r: any) => ({
            columnName: String(r.column_name),
            dataType: String(r.data_type),
            udtName: String(r.udt_name),
            characterMaximumLength:
              r.character_maximum_length === null || r.character_maximum_length === undefined
                ? null
                : Number(r.character_maximum_length),
            isNullable: String(r.is_nullable).toUpperCase() === 'YES',
            columnDefault: r.column_default !== null && r.column_default !== undefined ? String(r.column_default) : null,
          }));

          const conRes = await client.query(`
            SELECT
              c.conname AS constraint_name,
              CASE c.contype
                WHEN 'p' THEN 'PRIMARY KEY'
                WHEN 'u' THEN 'UNIQUE'
                WHEN 'f' THEN 'FOREIGN KEY'
                WHEN 'c' THEN 'CHECK'
                ELSE c.contype::text
              END AS constraint_type,
              pg_get_constraintdef(c.oid) AS definition,
              CASE WHEN c.contype = 'f' THEN
                CASE c.confdeltype
                  WHEN 'a' THEN 'NO ACTION'
                  WHEN 'r' THEN 'RESTRICT'
                  WHEN 'c' THEN 'CASCADE'
                  WHEN 'n' THEN 'SET NULL'
                  WHEN 'd' THEN 'SET DEFAULT'
                  ELSE c.confdeltype::text
                END
              ELSE NULL
              END AS on_delete
            FROM pg_constraint c
            JOIN pg_class rel ON rel.oid = c.conrelid
            JOIN pg_namespace n ON n.oid = rel.relnamespace
            WHERE n.nspname = 'public' AND rel.relname = 'admin_invitations'
            ORDER BY c.contype, c.conname
          `);
          constraints = (conRes?.rows || []).map((r: any) => ({
            constraintName: String(r.constraint_name),
            constraintType: String(r.constraint_type),
            definition: String(r.definition),
            onDelete: r.on_delete ? String(r.on_delete) : null,
          }));

          const idxRes = await client.query(`
            SELECT
              idx_cls.relname AS index_name,
              pi.indisunique AS is_unique,
              pi.indisprimary AS is_primary,
              pi.indisvalid AS is_valid,
              pi.indisready AS is_ready,
              pi.indislive AS is_live,
              am.amname AS access_method,
              pg_get_indexdef(idx_cls.oid) AS index_def
            FROM pg_index pi
            JOIN pg_class tbl_cls ON tbl_cls.oid = pi.indrelid
            JOIN pg_namespace tbl_ns ON tbl_ns.oid = tbl_cls.relnamespace
            JOIN pg_class idx_cls ON idx_cls.oid = pi.indexrelid
            JOIN pg_am am ON am.oid = idx_cls.relam
            WHERE tbl_ns.nspname = 'public' AND tbl_cls.relname = 'admin_invitations'
            ORDER BY idx_cls.relname ASC
          `);
          indexes = (idxRes?.rows || []).map((r: any) => ({
            indexName: String(r.index_name),
            isUnique: Boolean(r.is_unique),
            isPrimary: Boolean(r.is_primary),
            isValid: Boolean(r.is_valid),
            isReady: Boolean(r.is_ready),
            isLive: Boolean(r.is_live),
            accessMethod: String(r.access_method),
            indexDef: String(r.index_def),
          }));

          const statsRes = await client.query(`
            SELECT
              COUNT(*)::int AS total_rows,
              COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_count,
              COUNT(*) FILTER (WHERE status = 'ACCEPTED')::int AS accepted_count,
              COUNT(*) FILTER (WHERE status = 'REVOKED')::int AS revoked_count,
              COUNT(*) FILTER (WHERE status = 'EXPIRED')::int AS expired_count,
              COUNT(DISTINCT LOWER(TRIM(email))) FILTER (WHERE status = 'PENDING')::int AS distinct_normalized_pending_emails,
              COUNT(*) FILTER (WHERE email IS NULL OR LENGTH(TRIM(email)) = 0)::int AS null_or_blank_email_total_count,
              COUNT(*) FILTER (WHERE status = 'PENDING' AND (email IS NULL OR LENGTH(TRIM(email)) = 0))::int AS null_or_blank_email_pending_count,
              COUNT(*) FILTER (WHERE email IS NOT NULL AND email <> LOWER(TRIM(email)))::int AS non_canonical_total_count,
              COUNT(*) FILTER (WHERE status = 'PENDING' AND email IS NOT NULL AND email <> LOWER(TRIM(email)))::int AS non_canonical_pending_count
            FROM "public"."admin_invitations"
          `);
          const statsRow = statsRes?.rows?.[0] || {};
          rowStatistics.totalRows = Number(statsRow.total_rows ?? 0);
          rowStatistics.pendingCount = Number(statsRow.pending_count ?? 0);
          rowStatistics.acceptedCount = Number(statsRow.accepted_count ?? 0);
          rowStatistics.revokedCount = Number(statsRow.revoked_count ?? 0);
          rowStatistics.expiredCount = Number(statsRow.expired_count ?? 0);
          rowStatistics.distinctNormalizedPendingEmails = Number(
            statsRow.distinct_normalized_pending_emails ?? 0
          );
          rowStatistics.nullOrBlankEmailTotalCount = Number(
            statsRow.null_or_blank_email_total_count ?? 0
          );
          rowStatistics.nullOrBlankEmailPendingCount = Number(
            statsRow.null_or_blank_email_pending_count ?? 0
          );
          rowStatistics.nonCanonicalEmailFormatTotalCount = Number(
            statsRow.non_canonical_total_count ?? 0
          );
          rowStatistics.nonCanonicalEmailFormatPendingCount = Number(
            statsRow.non_canonical_pending_count ?? 0
          );

          const dupRes = await client.query(`
            SELECT
              COUNT(*)::int AS duplicate_groups,
              COALESCE(SUM(cnt - 1), 0)::int AS excess_duplicate_rows,
              COALESCE(MAX(cnt), 0)::int AS max_group_size
            FROM (
              SELECT LOWER(TRIM(email)) AS norm_email, COUNT(*)::int AS cnt
              FROM "public"."admin_invitations"
              WHERE status = 'PENDING'
              GROUP BY LOWER(TRIM(email))
              HAVING COUNT(*) > 1
            ) dup
          `);
          const dupRow = dupRes?.rows?.[0] || {};
          rowStatistics.duplicateNormalizedPendingGroups = Number(dupRow.duplicate_groups ?? 0);
          rowStatistics.excessDuplicatePendingRows = Number(dupRow.excess_duplicate_rows ?? 0);
          rowStatistics.maxPendingGroupSize = Number(dupRow.max_group_size ?? 0);
        }

        await client.query('COMMIT');
        txActive = false;

        const targetIdx = indexes.find(
          (idx) => idx.indexName === 'uq_admin_invitations_pending_email'
        );
        const normalizedDef = targetIdx
          ? targetIdx.indexDef.toLowerCase().replace(/\s+/g, ' ')
          : null;
        const definitionMatchesExpected = normalizedDef
          ? normalizedDef.includes('unique index uq_admin_invitations_pending_email') &&
            normalizedDef.includes('on public.admin_invitations') &&
            normalizedDef.includes('lower(') &&
            (normalizedDef.includes('btrim(') || normalizedDef.includes('trim(both from')) &&
            normalizedDef.includes('where') &&
            normalizedDef.includes("status = 'pending'")
          : null;

        const blockingReasons: string[] = [];
        const notes: string[] = [];

        if (!select1Ok) {
          blockingReasons.push('SELECT 1 gagal.');
        }
        if (!matchesExpectedTestBranch) {
          blockingReasons.push(
            `Fingerprint endpoint (${targetFingerprint}) tidak cocok dengan target codepath-etl-test (${EXPECTED_TEST_ENDPOINT_FINGERPRINT}).`
          );
        }
        if (!tableExists) {
          blockingReasons.push('Tabel public.admin_invitations tidak ditemukan.');
        }
        if (rowStatistics.duplicateNormalizedPendingGroups > 0) {
          blockingReasons.push(
            `Ditemukan ${rowStatistics.duplicateNormalizedPendingGroups} grup duplikasi LOWER(TRIM(email)) berstatus PENDING (${rowStatistics.excessDuplicatePendingRows} baris berlebih).`
          );
        }
        if (rowStatistics.nullOrBlankEmailPendingCount > 0) {
          blockingReasons.push(
            `Ditemukan ${rowStatistics.nullOrBlankEmailPendingCount} baris PENDING dengan email NULL/kosong/spasi.`
          );
        }
        if (targetIdx && (!targetIdx.isValid || !targetIdx.isReady || !definitionMatchesExpected)) {
          blockingReasons.push(
            `Index uq_admin_invitations_pending_email sudah ada namun statusnya invalid/unready/definisi tidak sesuai (valid=${targetIdx.isValid}, ready=${targetIdx.isReady}).`
          );
        }

        let recommendedAction: Stage4B7AdminInvitationIndexReport['readinessAssessment']['recommendedAction'];
        if (blockingReasons.length > 0) {
          recommendedAction =
            rowStatistics.duplicateNormalizedPendingGroups > 0 ||
            rowStatistics.nullOrBlankEmailPendingCount > 0
              ? 'REQUIRES_PRE_CLEANUP'
              : 'BLOCKED_OR_ERROR';
        } else if (targetIdx && targetIdx.isValid && targetIdx.isReady && definitionMatchesExpected) {
          recommendedAction = 'ALREADY_EXISTS_VALID';
          notes.push('Index uq_admin_invitations_pending_email sudah ada, valid, dan siap.');
        } else {
          recommendedAction = 'READY_FOR_CONCURRENT_CREATE';
          notes.push(
            'Tabel public.admin_invitations siap menerima CREATE UNIQUE INDEX CONCURRENTLY uq_admin_invitations_pending_email tanpa risiko duplikasi.'
          );
        }

        if (rowStatistics.totalRows === 0) {
          notes.push(
            'Tabel admin_invitations saat ini memiliki 0 baris sehingga pembangunan index CONCURRENTLY akan selesai hampir seketika tanpa kunci tulis (ShareLock) panjang.'
          );
        }
        if (envSnapshot.activeDriver === 'json') {
          notes.push(
            'Runtime aplikasi saat ini masih memakai driver JSON (CODEPATH_DB_DRIVER=json), sehingga tidak ada traffic penulisan runtime ke tabel PG admin_invitations selama pembangunan index.'
          );
        }
        notes.push(
          'CREATE UNIQUE INDEX CONCURRENTLY wajib dieksekusi di luar blok transaksi (autocommit) melalui koneksi langsung DATABASE_URL_DIRECT (bukan pooler).'
        );

        const safeToCreateConcurrently =
          blockingReasons.length === 0 &&
          (recommendedAction === 'READY_FOR_CONCURRENT_CREATE' ||
            recommendedAction === 'ALREADY_EXISTS_VALID');

        const report: Stage4B7AdminInvitationIndexReport = {
          checkedAt: new Date().toISOString(),
          stage: '4B.7_ADMIN_INVITATIONS_PARTIAL_UNIQUE_INDEX_AUDIT',
          connectionSource: 'DATABASE_URL_DIRECT',
          transactionMode: 'REPEATABLE READ READ ONLY',
          writesPerformed: false,
          ddlExecuted: false,
          select1Ok,
          tls: {
            rejectUnauthorized: tls.rejectUnauthorized,
            allowUnauthorizedDevDisabled: tls.allowUnauthorizedDevDisabled,
            isLocalhost,
          },
          fingerprint: {
            algorithm: 'sha256-hostname-prefix-12',
            targetFingerprint,
            matchesExpectedTestBranch,
          },
          targetIndex: {
            indexName: 'uq_admin_invitations_pending_email',
            targetDefinition,
            exists: Boolean(targetIdx),
            isUnique: targetIdx ? targetIdx.isUnique : null,
            isValid: targetIdx ? targetIdx.isValid : null,
            isReady: targetIdx ? targetIdx.isReady : null,
            isLive: targetIdx ? targetIdx.isLive : null,
            definitionMatchesExpected,
            actualDefinition: targetIdx ? targetIdx.indexDef : null,
          },
          tableExists,
          columns,
          constraints,
          indexes,
          rowStatistics,
          codeConsistencyAudit,
          readinessAssessment: {
            safeToCreateConcurrently,
            recommendedAction,
            blockingReasons,
            notes,
          },
        };

        if (options?.persistReport !== false) {
          this.persistReportToPathAtomically(
            this.stage4b7ReportFilePath,
            report,
            sensitiveMarkers
          );
        }

        return report;
      } catch (err) {
        if (txActive) {
          await client.query('ROLLBACK').catch(() => undefined);
        }
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      const sanitizedErr = sanitizeDiagnosticError(err, sensitiveMarkers);
      const errReport = emptyErrorReport(sanitizedErr);
      if (options?.persistReport !== false) {
        this.persistReportToPathAtomically(
          this.stage4b7ReportFilePath,
          errReport,
          sensitiveMarkers
        );
      }
      return errReport;
    } finally {
      if (pool) {
        await pool.end().catch(() => undefined);
      }
    }
  }

  private persistReportAtomically(report: OpsReadinessReport, sensitiveMarkers: string[]): void {
    this.persistReportToPathAtomically(this.reportFilePath, report, sensitiveMarkers);
  }

  private persistReportToPathAtomically(
    filePath: string,
    payload: unknown,
    sensitiveMarkers: string[]
  ): void {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const sortedMarkers = Array.from(new Set(sensitiveMarkers))
      .filter((m) => Boolean(m))
      .sort((a, b) => b.length - a.length);

    let serialized = JSON.stringify(payload, null, 2);
    for (const marker of sortedMarkers) {
      if (serialized.includes(marker)) {
        serialized = serialized.split(marker).join('[REDACTED]');
      }
    }

    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, serialized, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  }
}

let startupReadinessStarted = false;

export async function runInternalStartupReadinessCheck(
  deps?: OpsReadinessDependencies
): Promise<OpsReadinessReport | null> {
  if (startupReadinessStarted && !deps) {
    return null;
  }
  if (!deps) {
    startupReadinessStarted = true;
  }

  const service = new OpsReadinessService(deps);
  const report = await service.runReadinessCheck({ persistReport: true });

  console.info(
    `[CodePath OpsReadiness] mode=${report.mode} driver=${report.environment.activeDriver} pg_pooled=${report.postgres.pooled.select1Ok} pg_direct=${report.postgres.direct.select1Ok} tls_ok=${report.postgres.tlsEnforcedForBoth} hmac_ok=${report.environment.authRateLimitHmac.resolvePostgresModeOk} smtp_ok=${report.smtp.verified} https_ok=${report.environment.publicAppUrl.isHttps} dry_run=${report.etlDryRun.overallStatus} ready=${report.readyForNextStage}`
  );

  try {
    const stage4b1 = await service.inspectPostgresStage4B1({ persistReport: true });
    console.info(
      `[CodePath Stage4B1] state=${stage4b1.databaseState} tables=${stage4b1.tables.foundExpectedCount}/${stage4b1.tables.expectedCount} pg_rows=${stage4b1.tables.totalPgRows} enums=${stage4b1.enums.totalEnums} fks=${stage4b1.foreignKeys.totalForeignKeys} migrations=${stage4b1.drizzleMigrations.migrationCount} arl_ok=${stage4b1.authRateLimitsAudit?.compliant ?? false} fingerprint_match=${stage4b1.fingerprint.matchesExpectedTestBranch}`
    );
  } catch (err) {
    console.warn(
      '[CodePath Stage4B1] Inspeksi read-only gagal diselesaikan tanpa mengganggu server:',
      sanitizeDiagnosticError(err, collectSensitiveMarkers(deps?.env ?? process.env))
    );
  }

  try {
    const stage4b2 = await service.inspectPostgresStage4B2Semantic({ persistReport: true });
    console.info(
      `[CodePath Stage4B2] verdict=${stage4b2.overallVerdict} identical=${stage4b2.summary.totalIdenticalRecords} different=${stage4b2.summary.totalDifferentRecords} pg_only=${stage4b2.summary.totalPgOnlyRecords} json_only=${stage4b2.summary.totalJsonOnlyRecords} fk_broken=${stage4b2.summary.brokenFkRelationsInPg} admin_ok=${stage4b2.superAdminUsrAdmin1.compliant}`
    );
  } catch (err) {
    console.warn(
      '[CodePath Stage4B2] Validasi semantik read-only gagal diselesaikan tanpa mengganggu server:',
      sanitizeDiagnosticError(err, collectSensitiveMarkers(deps?.env ?? process.env))
    );
  }

  try {
    const stage4b3 = await service.inspectSuperAdminCredentialsStage4B3({ persistReport: true });
    console.info(
      `[CodePath Stage4B3] pg_valid=${stage4b3.postgresCredentialAudit.validBcryptFormat} json_valid=${stage4b3.jsonCredentialAudit.validBcryptFormat} pg_matches_env=${stage4b3.postgresCredentialAudit.matchesConfiguredSuperAdminPasswordEnv} json_matches_env=${stage4b3.jsonCredentialAudit.matchesConfiguredSuperAdminPasswordEnv} lockout_risk=${stage4b3.authDriverAndBootstrapAnalysis.lockoutRiskOnCutover}`
    );
  } catch (err) {
    console.warn(
      '[CodePath Stage4B3] Audit kredensial Super Admin gagal diselesaikan tanpa mengganggu server:',
      sanitizeDiagnosticError(err, collectSensitiveMarkers(deps?.env ?? process.env))
    );
  }

  try {
    const stage4b7 = await service.inspectAdminInvitationsIndexStage4B7({ persistReport: true });
    console.info(
      `[CodePath Stage4B7] table_exists=${stage4b7.tableExists} target_idx_exists=${stage4b7.targetIndex.exists} pending=${stage4b7.rowStatistics.pendingCount} dup_groups=${stage4b7.rowStatistics.duplicateNormalizedPendingGroups} safe_concurrent=${stage4b7.readinessAssessment.safeToCreateConcurrently} action=${stage4b7.readinessAssessment.recommendedAction}`
    );
  } catch (err) {
    console.warn(
      '[CodePath Stage4B7] Audit read-only partial unique index admin_invitations gagal tanpa mengganggu server:',
      sanitizeDiagnosticError(err, collectSensitiveMarkers(deps?.env ?? process.env))
    );
  }

  // Strictly read-only (REPEATABLE READ READ ONLY), one-shot logical PostgreSQL backup
  // covering all 28 tables + schema catalog + applied DDL migrations for target 5f90029e6199.
  if (
    !deps &&
    report.environment.activeDriver === 'postgres' &&
    report.postgres.direct.select1Ok &&
    !hasVerifiedLogicalBackupForFingerprint()
  ) {
    try {
      const bkp = await createPostgresSnapshot();
      console.info(
        `[CodePath PGBackup] read_only_snapshot=OK file=${bkp.metadata.filename} tables=${bkp.metadata.tableCount} rows=${bkp.metadata.totalRows} fks=${bkp.metadata.fkCount} sha256=${bkp.metadata.fileSha256}`
      );
    } catch (err) {
      console.warn(
        '[CodePath PGBackup] Snapshot logis read-only gagal diselesaikan tanpa mengganggu server:',
        sanitizeDiagnosticError(err, collectSensitiveMarkers(process.env))
      );
    }
  }

  return report;
}
