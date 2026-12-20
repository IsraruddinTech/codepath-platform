import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import {
  createPoolConfig,
  sanitizePostgresErrorMessage,
} from '../src/db/index';

export const EXPECTED_STAGING_BRANCH = 'codepath-etl-test';
export const EXPECTED_STAGING_DATABASE = 'neondb';
export const EXPECTED_STAGING_SCHEMA = 'public';
export const EXPECTED_STAGING_FINGERPRINT = '5f90029e6199';

export const EXPECTED_PRODUCTION_BRANCH = 'production';
export const EXPECTED_PRODUCTION_DATABASE = 'neondb';
export const EXPECTED_PRODUCTION_SCHEMA = 'public';
export const EXPECTED_PRODUCTION_FINGERPRINT = '9527d982d8df';

export type PgBackupTarget = 'staging' | 'production';

export interface PgBackupTargetConfig {
  target: PgBackupTarget;
  branch: string;
  database: string;
  schema: string;
  fingerprint: string;
}

export function resolveBackupTargetConfig(target: PgBackupTarget = 'staging'): PgBackupTargetConfig {
  if (target === 'production') {
    return {
      target: 'production',
      branch: EXPECTED_PRODUCTION_BRANCH,
      database: EXPECTED_PRODUCTION_DATABASE,
      schema: EXPECTED_PRODUCTION_SCHEMA,
      fingerprint: EXPECTED_PRODUCTION_FINGERPRINT,
    };
  }
  if (target === 'staging') {
    return {
      target: 'staging',
      branch: EXPECTED_STAGING_BRANCH,
      database: EXPECTED_STAGING_DATABASE,
      schema: EXPECTED_STAGING_SCHEMA,
      fingerprint: EXPECTED_STAGING_FINGERPRINT,
    };
  }
  throw new Error(`[PG Backup] Target backup tidak dikenal: "${String(target)}". Gunakan "staging" atau "production".`);
}

/**
 * All 28 public tables in strict topological Foreign Key insertion order.
 */
export const ORDERED_PG_TABLES = [
  // Level 1: Root entities & standalone tables
  'users',
  'learning_paths',
  'achievement_badges',
  'accessory_catalog',
  'reward_configs',
  'auth_rate_limits',
  // Level 2: User dependents & module tree
  'sessions',
  'email_verification_tokens',
  'password_reset_tokens',
  'admin_invitations',
  'audit_logs',
  'capybara_profiles',
  'coin_wallets',
  'modules',
  // Level 3: Lessons & user assets
  'lessons',
  'coin_transactions',
  'user_accessories',
  'equipped_accessories',
  'user_badges',
  'playground_drafts',
  // Level 4: Blocks & challenges
  'lesson_blocks',
  'challenges',
  // Level 5: Challenge components
  'challenge_options',
  'challenge_answers',
  // Level 6: Progress & submissions
  'lesson_progress',
  'submissions',
  'quiz_attempts',
  'playground_progress',
] as const;

export const PG_BACKUP_DIR = path.resolve(process.cwd(), 'data', 'backups', 'postgres');
export const PG_REGISTRY_FILE = path.join(PG_BACKUP_DIR, 'pg-backup-registry.json');
export const PG_RESTORE_REPORT_FILE = path.join(PG_BACKUP_DIR, 'restore-verification-report.json');

export interface PostgresEnumCatalogEntry {
  name: string;
  values: string[];
}

export interface PostgresColumnCatalogEntry {
  tableName: string;
  columnName: string;
  dataType: string;
  udtName: string;
  isNullable: boolean;
  columnDefault: string | null;
}

export interface PostgresForeignKeyCatalogEntry {
  constraintName: string;
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
  deleteRule: string;
}

export interface PostgresConstraintCatalogEntry {
  constraintName: string;
  tableName: string;
  constraintType: 'PRIMARY KEY' | 'UNIQUE' | 'CHECK';
  definition: string;
}

export interface PostgresIndexCatalogEntry {
  tableName: string;
  indexName: string;
  indexDef: string;
}

export interface DrizzleMigrationRecord {
  id: number;
  hash: string;
  createdAt: string;
}

export interface BundledDdlMigration {
  idx: number;
  tag: string;
  filename: string;
  when: number;
  sha256: string;
  sql: string;
}

export interface PostgresSchemaSnapshot {
  enums: PostgresEnumCatalogEntry[];
  columns: PostgresColumnCatalogEntry[];
  foreignKeys: PostgresForeignKeyCatalogEntry[];
  primaryKeys: PostgresConstraintCatalogEntry[];
  uniqueConstraints: PostgresConstraintCatalogEntry[];
  checkConstraints: PostgresConstraintCatalogEntry[];
  indexes: PostgresIndexCatalogEntry[];
  drizzleMigrations: DrizzleMigrationRecord[];
  ddlMigrations: BundledDdlMigration[];
}

export interface PostgresBackupMetadata {
  id: string;
  filename: string;
  createdAt: string;
  pgVersion: string;
  targetBranch: string;
  database: string;
  schema: string;
  targetFingerprint: string;
  sourceTransactionMode: 'REPEATABLE READ READ ONLY';
  sourceWritesPerformed: false;
  ddlExecutedOnSource: false;
  tableCount: number;
  enumCount: number;
  fkCount: number;
  pkCount: number;
  uniqueCount: number;
  checkCount: number;
  indexCount: number;
  appliedMigrationsCount: number;
  totalRows: number;
  rowCounts: Record<string, number>;
  payloadSha256: string;
  schemaSha256: string;
  fileSha256: string;
  checksumSha256: string;
  sizeBytes: number;
  status: 'SUCCESS';
  independentOfJson: true;
}

export interface PostgresSnapshotFile {
  formatVersion: 'codepath-pg-logical-v2';
  metadata: Omit<PostgresBackupMetadata, 'fileSha256' | 'sizeBytes' | 'status'>;
  schema: PostgresSchemaSnapshot;
  tables: Record<string, Record<string, unknown>[]>;
}

export interface IsolatedRestoreComparison {
  checkedAt: string;
  engine: string;
  isolatedFromStaging: true;
  stagingConnectionOpened: false;
  backupFilename: string;
  fileSha256Expected: string;
  fileSha256Actual: string;
  fileSha256Match: boolean;
  payloadSha256Match: boolean;
  schemaSha256Match: boolean;
  ddlMigrationsApplied: string[];
  migrationJournalCompatible: boolean;
  migrationJournalIssues: string[];
  countsComparison: {
    tables: { source: number; restored: number; match: boolean };
    enums: { source: number; restored: number; match: boolean };
    foreignKeys: { source: number; restored: number; match: boolean };
    primaryKeys: { source: number; restored: number; match: boolean };
    uniqueConstraints: { source: number; restored: number; match: boolean };
    checkConstraints: { source: number; restored: number; match: boolean };
    indexes: { source: number; restored: number; match: boolean };
    appliedMigrations: { source: number; restored: number; match: boolean };
    totalRows: { source: number; restored: number; match: boolean };
  };
  tableNamesMatch: boolean;
  missingTablesInRestored: string[];
  unexpectedTablesInRestored: string[];
  perTableComparison: Array<{
    table: string;
    sourceRows: number;
    restoredRows: number;
    match: boolean;
  }>;
  superAdminRestoredValid: boolean;
  allChecksPassed: boolean;
}

function stableChecksum(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function computeBufferSha256(content: Buffer | string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function computeHostnameFingerprint(connectionString: string): string {
  const parsed = new URL(connectionString);
  return crypto
    .createHash('sha256')
    .update(parsed.hostname.trim().toLowerCase())
    .digest('hex')
    .slice(0, 12);
}

function writeFileAtomically(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function loadAppliedDdlMigrations(appliedCount: number): BundledDdlMigration[] {
  const migrationsDir = path.resolve(process.cwd(), 'drizzle', 'migrations');
  const journalPath = path.join(migrationsDir, 'meta', '_journal.json');
  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
    entries: Array<{ idx: number; when: number; tag: string }>;
  };

  const selectedEntries = journal.entries.slice(0, appliedCount);
  return selectedEntries.map((entry) => {
    const filename = `${entry.tag}.sql`;
    const fullPath = path.join(migrationsDir, filename);
    const sql = fs.readFileSync(fullPath, 'utf8');
    return {
      idx: entry.idx,
      tag: entry.tag,
      filename,
      when: entry.when,
      sha256: computeBufferSha256(sql),
      sql,
    };
  });
}

export function validateBackupMigrationsAgainstJournal(
  ddlMigrations: readonly BundledDdlMigration[],
  drizzleMigrations: readonly DrizzleMigrationRecord[],
  appliedMigrationsCount: number,
  migrationsDir = path.resolve(process.cwd(), 'drizzle', 'migrations')
): { compatible: boolean; issues: string[] } {
  const issues: string[] = [];
  const journalPath = path.join(migrationsDir, 'meta', '_journal.json');

  if (!fs.existsSync(journalPath)) {
    return { compatible: false, issues: [`Journal migrasi tidak ditemukan di ${journalPath}`] };
  }

  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
    entries: Array<{ idx: number; when: number; tag: string }>;
  };

  if (appliedMigrationsCount <= 0) {
    issues.push(`appliedMigrationsCount harus > 0 (ditemukan: ${appliedMigrationsCount})`);
  }
  if (ddlMigrations.length !== appliedMigrationsCount) {
    issues.push(
      `Jumlah ddlMigrations (${ddlMigrations.length}) tidak cocok dengan metadata.appliedMigrationsCount (${appliedMigrationsCount}).`
    );
  }
  if (drizzleMigrations.length !== appliedMigrationsCount) {
    issues.push(
      `Jumlah drizzleMigrations (${drizzleMigrations.length}) tidak cocok dengan metadata.appliedMigrationsCount (${appliedMigrationsCount}).`
    );
  }
  if (appliedMigrationsCount > journal.entries.length) {
    issues.push(
      `appliedMigrationsCount (${appliedMigrationsCount}) melebihi jumlah entri di _journal.json (${journal.entries.length}).`
    );
  }

  const checkLen = Math.min(ddlMigrations.length, drizzleMigrations.length, journal.entries.length);
  for (let i = 0; i < checkLen; i++) {
    const bundled = ddlMigrations[i];
    const dbRec = drizzleMigrations[i];
    const journalEntry = journal.entries[i];

    if (bundled.idx !== journalEntry.idx || bundled.tag !== journalEntry.tag) {
      issues.push(
        `Urutan/tag migrasi indeks ${i} tidak cocok (backup=${bundled.idx}:${bundled.tag}, journal=${journalEntry.idx}:${journalEntry.tag}).`
      );
    }
    if (bundled.when !== journalEntry.when) {
      issues.push(
        `Timestamp 'when' migrasi ${bundled.tag} tidak cocok dengan journal (backup=${bundled.when}, journal=${journalEntry.when}).`
      );
    }

    const actualBundledSha = computeBufferSha256(bundled.sql);
    if (actualBundledSha !== bundled.sha256) {
      issues.push(`SHA-256 SQL internal korup untuk ${bundled.filename}.`);
    }

    const repoSqlPath = path.join(migrationsDir, `${journalEntry.tag}.sql`);
    if (!fs.existsSync(repoSqlPath)) {
      issues.push(`File SQL migrasi resmi tidak ditemukan di repository: ${journalEntry.tag}.sql.`);
    } else {
      const repoSqlSha = computeBufferSha256(fs.readFileSync(repoSqlPath, 'utf8'));
      if (actualBundledSha !== repoSqlSha) {
        issues.push(
          `SHA-256 SQL backup untuk ${bundled.tag} tidak cocok dengan file migrasi resmi repository.`
        );
      }
      if (dbRec.hash !== repoSqlSha) {
        issues.push(
          `Hash drizzle.__drizzle_migrations untuk ${bundled.tag} tidak cocok dengan SHA-256 SQL resmi repository.`
        );
      }
    }

    if (String(dbRec.createdAt) !== String(journalEntry.when)) {
      issues.push(
        `created_at drizzle.__drizzle_migrations untuk ${bundled.tag} (${dbRec.createdAt}) tidak cocok dengan journal (${journalEntry.when}).`
      );
    }
  }

  return { compatible: issues.length === 0, issues };
}

export function hasVerifiedLogicalBackupForFingerprint(
  fingerprint: string = EXPECTED_STAGING_FINGERPRINT
): boolean {
  if (!fs.existsSync(PG_REGISTRY_FILE)) return false;
  try {
    const parsed = JSON.parse(fs.readFileSync(PG_REGISTRY_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return false;
    return parsed.some((entry: Partial<PostgresBackupMetadata>) => {
      if (
        entry.status !== 'SUCCESS' ||
        entry.targetFingerprint !== fingerprint ||
        entry.tableCount !== ORDERED_PG_TABLES.length ||
        !entry.filename ||
        !entry.fileSha256
      ) {
        return false;
      }
      const candidatePath = path.join(PG_BACKUP_DIR, entry.filename);
      return fs.existsSync(candidatePath);
    });
  } catch {
    return false;
  }
}

/**
 * Creates a strictly READ-ONLY point-in-time logical PostgreSQL backup covering
 * ALL 28 public tables, full schema catalog metadata, and applied Drizzle DDL migrations.
 *
 * Executes ZERO DDL and ZERO DML on the source database (enforced by PostgreSQL
 * via `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`).
 */
export async function createPostgresSnapshot(options?: {
  env?: NodeJS.ProcessEnv;
  target?: PgBackupTarget;
  expectedFingerprint?: string;
  targetBranch?: string;
}): Promise<{
  metadata: PostgresBackupMetadata;
  filePath: string;
  sha256FilePath: string;
  metaFilePath: string;
}> {
  const env = options?.env ?? process.env;
  const targetConfig = resolveBackupTargetConfig(options?.target ?? 'staging');
  const expectedFingerprint = options?.expectedFingerprint ?? targetConfig.fingerprint;
  const targetBranch = options?.targetBranch ?? targetConfig.branch;
  const directUrl = env.DATABASE_URL_DIRECT?.trim();
  const connectionString = directUrl || env.DATABASE_URL?.trim();

  if (!connectionString) {
    throw new Error('[PG Backup] DATABASE_URL_DIRECT / DATABASE_URL tidak tersedia di lingkungan proses.');
  }

  const targetFingerprint = computeHostnameFingerprint(connectionString);
  if (targetFingerprint !== expectedFingerprint) {
    throw new Error(
      `[PG Backup] Fingerprint target tidak cocok (${targetConfig.target}/${targetBranch}): actual=${targetFingerprint}, expected=${expectedFingerprint}. Operasi dihentikan.`
    );
  }

  fs.mkdirSync(PG_BACKUP_DIR, { recursive: true });
  const basePoolConfig = createPoolConfig(connectionString, true, env);
  const poolConfig: pg.PoolConfig = {
    ...basePoolConfig,
    max: 1,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 10_000,
  };
  const pool = new pg.Pool(poolConfig);
  const client = await pool.connect();
  let txActive = false;

  try {
    // Strictly enforced read-only snapshot transaction across all 28 tables and pg_catalog
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    txActive = true;
    await client.query("SET LOCAL statement_timeout = '15s'");

    const ctxRes = await client.query<{
      db_name: string;
      schema_name: string;
      version: string;
    }>(`
      SELECT
        current_database() AS db_name,
        current_schema() AS schema_name,
        version() AS version
    `);
    const ctx = ctxRes.rows[0];
    if (!ctx || ctx.db_name !== targetConfig.database || ctx.schema_name !== targetConfig.schema) {
      throw new Error(
        `[PG Backup] Target database/schema tidak sesuai: db=${ctx?.db_name}, schema=${ctx?.schema_name}.`
      );
    }
    const pgVersion = ctx.version.split(' on ')[0] || 'PostgreSQL';

    // Verify exact 28 public tables exist
    const publicTablesRes = await client.query<{ tablename: string }>(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);
    const actualTableSet = new Set(publicTablesRes.rows.map((r) => r.tablename));
    const missingTables = ORDERED_PG_TABLES.filter((t) => !actualTableSet.has(t));
    const unexpectedTables = publicTablesRes.rows
      .map((r) => r.tablename)
      .filter((t) => !(ORDERED_PG_TABLES as readonly string[]).includes(t));

    if (missingTables.length > 0 || unexpectedTables.length > 0) {
      throw new Error(
        `[PG Backup] Ketidaksesuaian daftar tabel public. Missing=[${missingTables.join(',')}], Unexpected=[${unexpectedTables.join(',')}].`
      );
    }

    // Export schema catalog metadata (enums, columns, FKs, PKs, uniques, checks, indexes, drizzle migrations)
    const enumsRes = await client.query<{ name: string; values: string[] }>(`
      SELECT
        t.typname AS name,
        array_agg(e.enumlabel ORDER BY e.enumsortorder) AS values
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE t.typtype = 'e' AND n.nspname = 'public'
      GROUP BY t.typname
      ORDER BY t.typname
    `);

    const colsRes = await client.query<{
      table_name: string;
      column_name: string;
      data_type: string;
      udt_name: string;
      is_nullable: string;
      column_default: string | null;
    }>(`
      SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position
    `);

    const fkRes = await client.query<{
      constraint_name: string;
      source_table: string;
      source_column: string;
      target_table: string;
      target_column: string;
      delete_rule: string;
    }>(`
      SELECT
        tc.constraint_name,
        tc.table_name AS source_table,
        kcu.column_name AS source_column,
        ccu.table_name AS target_table,
        ccu.column_name AS target_column,
        rc.delete_rule
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
      JOIN information_schema.referential_constraints rc
        ON rc.constraint_name = tc.constraint_name AND rc.constraint_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
      ORDER BY tc.constraint_name
    `);

    const constraintsRes = await client.query<{
      constraint_name: string;
      table_name: string;
      contype: string;
      definition: string;
    }>(`
      SELECT
        c.conname AS constraint_name,
        rel.relname AS table_name,
        c.contype,
        pg_get_constraintdef(c.oid) AS definition
      FROM pg_constraint c
      JOIN pg_class rel ON rel.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = rel.relnamespace
      WHERE n.nspname = 'public' AND c.contype IN ('p', 'u', 'c')
      ORDER BY c.contype, c.conname
    `);

    const indexesRes = await client.query<{
      table_name: string;
      index_name: string;
      index_def: string;
    }>(`
      SELECT tablename AS table_name, indexname AS index_name, indexdef AS index_def
      FROM pg_indexes
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname
    `);

    const migrationsRes = await client.query<{
      id: number;
      hash: string;
      created_at: string;
    }>(`
      SELECT id, hash, created_at::text AS created_at
      FROM "drizzle"."__drizzle_migrations"
      ORDER BY id ASC
    `);

    const primaryKeys: PostgresConstraintCatalogEntry[] = [];
    const uniqueConstraints: PostgresConstraintCatalogEntry[] = [];
    const checkConstraints: PostgresConstraintCatalogEntry[] = [];
    for (const row of constraintsRes.rows) {
      if (row.contype === 'p') {
        primaryKeys.push({
          constraintName: row.constraint_name,
          tableName: row.table_name,
          constraintType: 'PRIMARY KEY',
          definition: row.definition,
        });
      } else if (row.contype === 'u') {
        uniqueConstraints.push({
          constraintName: row.constraint_name,
          tableName: row.table_name,
          constraintType: 'UNIQUE',
          definition: row.definition,
        });
      } else if (row.contype === 'c') {
        checkConstraints.push({
          constraintName: row.constraint_name,
          tableName: row.table_name,
          constraintType: 'CHECK',
          definition: row.definition,
        });
      }
    }

    const drizzleMigrations: DrizzleMigrationRecord[] = migrationsRes.rows.map((r) => ({
      id: Number(r.id),
      hash: r.hash,
      createdAt: r.created_at,
    }));

    const ddlMigrations = loadAppliedDdlMigrations(drizzleMigrations.length);

    // Export all 28 tables inside the same consistent REPEATABLE READ READ ONLY snapshot
    const tablesData: Record<string, Record<string, unknown>[]> = {};
    const rowCounts: Record<string, number> = {};
    let totalRows = 0;

    for (const table of ORDERED_PG_TABLES) {
      const res = await client.query<Record<string, unknown>>(
        `SELECT * FROM "public"."${table}"`
      );
      tablesData[table] = res.rows;
      rowCounts[table] = res.rows.length;
      totalRows += res.rows.length;
    }

    await client.query('COMMIT');
    txActive = false;

    const schemaSnapshot: PostgresSchemaSnapshot = {
      enums: enumsRes.rows.map((e) => ({ name: e.name, values: e.values })),
      columns: colsRes.rows.map((c) => ({
        tableName: c.table_name,
        columnName: c.column_name,
        dataType: c.data_type,
        udtName: c.udt_name,
        isNullable: c.is_nullable === 'YES',
        columnDefault: c.column_default,
      })),
      foreignKeys: fkRes.rows.map((fk) => ({
        constraintName: fk.constraint_name,
        sourceTable: fk.source_table,
        sourceColumn: fk.source_column,
        targetTable: fk.target_table,
        targetColumn: fk.target_column,
        deleteRule: fk.delete_rule,
      })),
      primaryKeys,
      uniqueConstraints,
      checkConstraints,
      indexes: indexesRes.rows.map((idx) => ({
        tableName: idx.table_name,
        indexName: idx.index_name,
        indexDef: idx.index_def,
      })),
      drizzleMigrations,
      ddlMigrations,
    };

    const payloadSha256 = stableChecksum(tablesData);
    const schemaSha256 = stableChecksum(schemaSnapshot);
    const createdAt = new Date().toISOString();
    const id = `pgbkp-${Date.now()}`;
    const safeTs = createdAt.replace(/[:.]/g, '-');
    const shortHash = payloadSha256.slice(0, 8);
    const filename = `codepath-pg-logical-backup-${safeTs}-${shortHash}.json`;
    const filePath = path.join(PG_BACKUP_DIR, filename);
    const sha256FilePath = `${filePath}.sha256`;
    const metaFilePath = `${filePath}.meta.json`;

    const snapshot: PostgresSnapshotFile = {
      formatVersion: 'codepath-pg-logical-v2',
      metadata: {
        id,
        filename,
        createdAt,
        pgVersion,
        targetBranch,
        database: ctx.db_name,
        schema: ctx.schema_name,
        targetFingerprint,
        sourceTransactionMode: 'REPEATABLE READ READ ONLY',
        sourceWritesPerformed: false,
        ddlExecutedOnSource: false,
        tableCount: ORDERED_PG_TABLES.length,
        enumCount: schemaSnapshot.enums.length,
        fkCount: schemaSnapshot.foreignKeys.length,
        pkCount: schemaSnapshot.primaryKeys.length,
        uniqueCount: schemaSnapshot.uniqueConstraints.length,
        checkCount: schemaSnapshot.checkConstraints.length,
        indexCount: schemaSnapshot.indexes.length,
        appliedMigrationsCount: schemaSnapshot.drizzleMigrations.length,
        totalRows,
        rowCounts,
        payloadSha256,
        schemaSha256,
        checksumSha256: payloadSha256,
        independentOfJson: true,
      },
      schema: schemaSnapshot,
      tables: tablesData,
    };

    const rawJson = JSON.stringify(snapshot, null, 2);
    writeFileAtomically(filePath, rawJson);
    const fileBytes = fs.readFileSync(filePath);
    const fileSha256 = computeBufferSha256(fileBytes);
    const sizeBytes = fileBytes.byteLength;

    writeFileAtomically(sha256FilePath, `${fileSha256}  ${filename}\n`);

    const fullMeta: PostgresBackupMetadata = {
      ...snapshot.metadata,
      fileSha256,
      sizeBytes,
      status: 'SUCCESS',
    };
    writeFileAtomically(metaFilePath, JSON.stringify(fullMeta, null, 2));

    let registry: PostgresBackupMetadata[] = [];
    if (fs.existsSync(PG_REGISTRY_FILE)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(PG_REGISTRY_FILE, 'utf8'));
        if (Array.isArray(parsed)) registry = parsed;
      } catch {
        registry = [];
      }
    }
    registry.push(fullMeta);
    writeFileAtomically(PG_REGISTRY_FILE, JSON.stringify(registry, null, 2));

    return { metadata: fullMeta, filePath, sha256FilePath, metaFilePath };
  } catch (err) {
    if (txActive) {
      await client.query('ROLLBACK').catch(() => undefined);
    }
    throw new Error(`[PG Backup] Gagal membuat snapshot read-only: ${sanitizePostgresErrorMessage(err)}`);
  } finally {
    client.release();
    await pool.end().catch(() => undefined);
  }
}

/**
 * Verifies backup integrity (file SHA-256, payload SHA-256, schema SHA-256) and executes
 * a full PostgreSQL restore test inside a 100% ISOLATED in-memory PGlite PostgreSQL engine.
 *
 * NEVER connects to Neon staging and NEVER executes DDL/DML on any external database.
 */
export async function verifyPostgresSnapshotInIsolatedPglite(
  filePath: string,
  options?: { persistReport?: boolean }
): Promise<IsolatedRestoreComparison> {
  const resolvedPath = path.resolve(filePath);
  const sha256Path = `${resolvedPath}.sha256`;
  const metaPath = `${resolvedPath}.meta.json`;

  const fileBytes = fs.readFileSync(resolvedPath);
  const fileSha256Actual = computeBufferSha256(fileBytes);

  let fileSha256Expected = fileSha256Actual;
  if (fs.existsSync(sha256Path)) {
    fileSha256Expected = fs.readFileSync(sha256Path, 'utf8').trim().split(/\s+/)[0] || '';
  } else if (fs.existsSync(metaPath)) {
    const metaFile = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<PostgresBackupMetadata>;
    fileSha256Expected = metaFile.fileSha256 || '';
  }

  const parsed = JSON.parse(fileBytes.toString('utf8')) as PostgresSnapshotFile;
  if (parsed.formatVersion !== 'codepath-pg-logical-v2' || !parsed.schema || !parsed.tables) {
    throw new Error('[PG Isolated Restore] Format berkas backup bukan codepath-pg-logical-v2 yang lengkap.');
  }

  const fileSha256Match = fileSha256Actual === fileSha256Expected;
  const payloadSha256Match = stableChecksum(parsed.tables) === parsed.metadata.payloadSha256;
  const schemaSha256Match = stableChecksum(parsed.schema) === parsed.metadata.schemaSha256;

  if (!fileSha256Match || !payloadSha256Match || !schemaSha256Match) {
    throw new Error(
      `[PG Isolated Restore] Verifikasi checksum gagal (file=${fileSha256Match}, payload=${payloadSha256Match}, schema=${schemaSha256Match}).`
    );
  }

  // Validate bundled DDL migrations and drizzle.__drizzle_migrations against official _journal.json
  const ddlMigrationsApplied: string[] = [];
  const journalValidation = validateBackupMigrationsAgainstJournal(
    parsed.schema.ddlMigrations,
    parsed.schema.drizzleMigrations,
    parsed.metadata.appliedMigrationsCount
  );
  const migrationJournalCompatible = journalValidation.compatible;
  const migrationJournalIssues = journalValidation.issues;

  // Spin up a completely isolated local in-memory PostgreSQL engine (zero network/staging access)
  const pglite = new PGlite();

  try {
    const versionRes = await pglite.query<{ version: string }>('SELECT version()');
    const engine = `PGlite (${versionRes.rows[0]?.version.split(' on ')[0] || 'PostgreSQL WASM'})`;

    // 1. Apply bundled SQL DDL migrations (0000, 0001, 0002)
    for (const mig of parsed.schema.ddlMigrations) {
      if (computeBufferSha256(mig.sql) !== mig.sha256) {
        throw new Error(`[PG Isolated Restore] SHA-256 SQL DDL mismatch untuk ${mig.filename}`);
      }
      const statements = mig.sql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const stmt of statements) {
        await pglite.exec(stmt);
      }
      ddlMigrationsApplied.push(mig.tag);
    }

    // 2. Restore drizzle.__drizzle_migrations tracking table
    await pglite.exec(`
      CREATE SCHEMA IF NOT EXISTS "drizzle";
      CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      );
    `);
    for (const m of parsed.schema.drizzleMigrations) {
      await pglite.query(
        'INSERT INTO "drizzle"."__drizzle_migrations" (id, hash, created_at) VALUES ($1, $2, $3)',
        [m.id, m.hash, m.createdAt]
      );
    }

    // 3. Build column map from backed-up catalog metadata
    const colsByTable = new Map<string, PostgresColumnCatalogEntry[]>();
    for (const col of parsed.schema.columns) {
      if (!colsByTable.has(col.tableName)) colsByTable.set(col.tableName, []);
      colsByTable.get(col.tableName)!.push(col);
    }

    // 4. Insert ALL rows across ALL 28 tables in FK topological order (FKs enforced live by Postgres!)
    for (const table of ORDERED_PG_TABLES) {
      const rows = parsed.tables[table] || [];
      const tableCols = colsByTable.get(table) || [];
      if (rows.length === 0 || tableCols.length === 0) continue;

      const colListSql = tableCols.map((c) => `"${c.columnName}"`).join(', ');
      const batchSize = 50;
      for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize);
        const params: unknown[] = [];
        const valueTuples: string[] = [];

        for (const row of chunk) {
          const placeholders: string[] = [];
          for (const colMeta of tableCols) {
            const rawVal = row[colMeta.columnName];
            if (colMeta.dataType === 'jsonb' && rawVal !== null && rawVal !== undefined) {
              params.push(JSON.stringify(rawVal));
              placeholders.push(`$${params.length}::jsonb`);
            } else {
              params.push(rawVal ?? null);
              placeholders.push(`$${params.length}`);
            }
          }
          valueTuples.push(`(${placeholders.join(', ')})`);
        }

        await pglite.query(
          `INSERT INTO "public"."${table}" (${colListSql}) VALUES ${valueTuples.join(', ')}`,
          params
        );
      }
    }

    // 5. Inspect restored catalog & row counts in isolated PGlite
    const restoredTablesRes = await pglite.query<{ tablename: string }>(`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
    `);
    const restoredTableNames = restoredTablesRes.rows.map((r) => r.tablename);
    const restoredTableSet = new Set(restoredTableNames);
    const missingTablesInRestored = ORDERED_PG_TABLES.filter((t) => !restoredTableSet.has(t));
    const unexpectedTablesInRestored = restoredTableNames.filter(
      (t) => !(ORDERED_PG_TABLES as readonly string[]).includes(t)
    );

    const restoredMetaRes = await pglite.query<{
      enum_cnt: number;
      fk_cnt: number;
      pk_cnt: number;
      uq_cnt: number;
      chk_cnt: number;
      idx_cnt: number;
      mig_cnt: number;
    }>(`
      SELECT
        (SELECT COUNT(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typtype = 'e' AND n.nspname = 'public') AS enum_cnt,
        (SELECT COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public') AS fk_cnt,
        (SELECT COUNT(*)::int FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND c.contype = 'p') AS pk_cnt,
        (SELECT COUNT(*)::int FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND c.contype = 'u') AS uq_cnt,
        (SELECT COUNT(*)::int FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND c.contype = 'c') AS chk_cnt,
        (SELECT COUNT(*)::int FROM pg_indexes WHERE schemaname = 'public') AS idx_cnt,
        (SELECT COUNT(*)::int FROM "drizzle"."__drizzle_migrations") AS mig_cnt
    `);
    const rm = restoredMetaRes.rows[0];

    let restoredTotalRows = 0;
    const perTableComparison: IsolatedRestoreComparison['perTableComparison'] = [];
    for (const table of ORDERED_PG_TABLES) {
      const cntRes = await pglite.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM "public"."${table}"`
      );
      const restoredRows = cntRes.rows[0]?.cnt ?? 0;
      const sourceRows = parsed.metadata.rowCounts[table] ?? 0;
      restoredTotalRows += restoredRows;
      perTableComparison.push({
        table,
        sourceRows,
        restoredRows,
        match: sourceRows === restoredRows,
      });
    }

    const adminCheckRes = await pglite.query<{
      id: string;
      role: string;
      status: string;
      email_verified: boolean;
      has_bcrypt: boolean;
    }>(`
      SELECT
        id,
        role::text AS role,
        status::text AS status,
        email_verified,
        (password_hash ~ '^\\$2[aby]\\$10\\$') AS has_bcrypt
      FROM "public"."users"
      WHERE id = 'usr-admin-1'
    `);
    const adminRow = adminCheckRes.rows[0];
    const expectedUsersCount = parsed.metadata.rowCounts.users ?? 0;
    const superAdminRestoredValid =
      expectedUsersCount === 0
        ? true
        : Boolean(
            adminRow &&
              adminRow.role === 'SUPER_ADMIN' &&
              adminRow.status === 'ACTIVE' &&
              adminRow.email_verified === true &&
              adminRow.has_bcrypt === true
          );

    const countsComparison = {
      tables: {
        source: parsed.metadata.tableCount,
        restored: restoredTableNames.length,
        match: parsed.metadata.tableCount === restoredTableNames.length,
      },
      enums: {
        source: parsed.metadata.enumCount,
        restored: rm.enum_cnt,
        match: parsed.metadata.enumCount === rm.enum_cnt,
      },
      foreignKeys: {
        source: parsed.metadata.fkCount,
        restored: rm.fk_cnt,
        match: parsed.metadata.fkCount === rm.fk_cnt,
      },
      primaryKeys: {
        source: parsed.metadata.pkCount,
        restored: rm.pk_cnt,
        match: parsed.metadata.pkCount === rm.pk_cnt,
      },
      uniqueConstraints: {
        source: parsed.metadata.uniqueCount,
        restored: rm.uq_cnt,
        match: parsed.metadata.uniqueCount === rm.uq_cnt,
      },
      checkConstraints: {
        source: parsed.metadata.checkCount,
        restored: rm.chk_cnt,
        match: parsed.metadata.checkCount === rm.chk_cnt,
      },
      indexes: {
        source: parsed.metadata.indexCount,
        restored: rm.idx_cnt,
        match: parsed.metadata.indexCount === rm.idx_cnt,
      },
      appliedMigrations: {
        source: parsed.metadata.appliedMigrationsCount,
        restored: rm.mig_cnt,
        match: parsed.metadata.appliedMigrationsCount === rm.mig_cnt,
      },
      totalRows: {
        source: parsed.metadata.totalRows,
        restored: restoredTotalRows,
        match: parsed.metadata.totalRows === restoredTotalRows,
      },
    };

    const tableNamesMatch =
      missingTablesInRestored.length === 0 && unexpectedTablesInRestored.length === 0;
    const allPerTableMatch = perTableComparison.every((t) => t.match);
    const allCountsMatch = Object.values(countsComparison).every((c) => c.match);

    const report: IsolatedRestoreComparison = {
      checkedAt: new Date().toISOString(),
      engine,
      isolatedFromStaging: true,
      stagingConnectionOpened: false,
      backupFilename: parsed.metadata.filename,
      fileSha256Expected,
      fileSha256Actual,
      fileSha256Match,
      payloadSha256Match,
      schemaSha256Match,
      ddlMigrationsApplied,
      migrationJournalCompatible,
      migrationJournalIssues,
      countsComparison,
      tableNamesMatch,
      missingTablesInRestored,
      unexpectedTablesInRestored,
      perTableComparison,
      superAdminRestoredValid,
      allChecksPassed:
        fileSha256Match &&
        payloadSha256Match &&
        schemaSha256Match &&
        migrationJournalCompatible &&
        tableNamesMatch &&
        allPerTableMatch &&
        allCountsMatch &&
        superAdminRestoredValid,
    };

    if (options?.persistReport !== false) {
      writeFileAtomically(PG_RESTORE_REPORT_FILE, JSON.stringify(report, null, 2));
    }

    if (!report.allChecksPassed) {
      throw new Error('[PG Isolated Restore] Perbandingan struktur atau data hasil restore tidak cocok 100%.');
    }

    return report;
  } finally {
    await pglite.close().catch(() => undefined);
  }
}

async function runCli() {
  const modeArg =
    process.argv.find((a) => a.startsWith('--mode='))?.split('=')[1] || 'verify-latest';
  const targetArg = (
    process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || 'staging'
  ) as PgBackupTarget;
  // Validate target eagerly before attempting any operation
  resolveBackupTargetConfig(targetArg);

  if (modeArg === 'backup-readonly') {
    const result = await createPostgresSnapshot({ target: targetArg });
    console.log(JSON.stringify({ status: 'SUCCESS', mode: modeArg, target: targetArg, ...result }, null, 2));
  } else if (modeArg === 'backup-and-verify') {
    const result = await createPostgresSnapshot({ target: targetArg });
    const verify = await verifyPostgresSnapshotInIsolatedPglite(result.filePath);
    console.log(
      JSON.stringify(
        {
          status: 'SUCCESS',
          mode: modeArg,
          target: targetArg,
          metadata: result.metadata,
          isolatedRestoreVerification: verify,
        },
        null,
        2
      )
    );
  } else if (modeArg === 'verify' || modeArg === 'verify-latest') {
    let targetFile = process.argv.find((a) => a.startsWith('--file='))?.split('=')[1];
    if (!targetFile && modeArg === 'verify-latest') {
      const registry = JSON.parse(
        fs.readFileSync(PG_REGISTRY_FILE, 'utf8')
      ) as PostgresBackupMetadata[];
      const latest = registry.at(-1);
      if (!latest?.filename) {
        throw new Error('Tidak ada entri backup di pg-backup-registry.json.');
      }
      targetFile = path.join(PG_BACKUP_DIR, latest.filename);
    }
    if (!targetFile) {
      throw new Error('Argumen --file=<path> wajib diisi untuk --mode=verify.');
    }
    const verify = await verifyPostgresSnapshotInIsolatedPglite(path.resolve(targetFile));
    console.log(
      JSON.stringify(
        {
          status: 'SUCCESS',
          mode: modeArg,
          isolatedRestoreVerification: verify,
        },
        null,
        2
      )
    );
  } else {
    throw new Error(
      `Mode '${modeArg}' tidak dikenal. Gunakan backup-readonly, backup-and-verify, verify, atau verify-latest.`
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((err) => {
    console.error('[PG Backup Error]:', sanitizePostgresErrorMessage(err));
    process.exit(1);
  });
}
