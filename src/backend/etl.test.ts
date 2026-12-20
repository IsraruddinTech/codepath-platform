import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import {
  mapAndValidateJsonData,
  loadToPostgres,
  runEtl,
  chunkRecords,
  buildCompositeKey,
  computeEndpointFingerprint,
  computeFileSha256,
  verifySourceBackupIntegrity,
  validateLoadTargetConnection,
  validateCoinReconciliation,
  assertCoinReconciliation,
  ETL_LOAD_PLAN,
  EXPECTED_TEST_BRANCH_NAME,
  EXPECTED_TEST_ENDPOINT_FINGERPRINT,
  EXPECTED_PRODUCTION_BRANCH_NAME,
  EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT,
  EtlConflictDivergenceError,
  EtlSourceIntegrityError,
  EtlCoinReconciliationError,
  EtlTargetNotEmptyError,
  EtlDatabaseExecutor,
  EtlTableLoadSpec,
  EtlTransactionContext,
  BatchInsertOutcome,
  VerifySourceIntegrityOptions,
} from '../../scripts/migrate-json-to-pg';
import {
  EXPECTED_STAGING_BRANCH,
  EXPECTED_STAGING_FINGERPRINT,
  EXPECTED_PRODUCTION_BRANCH,
  EXPECTED_PRODUCTION_FINGERPRINT,
  ORDERED_PG_TABLES,
  resolveBackupTargetConfig,
  validateBackupMigrationsAgainstJournal,
  verifyPostgresSnapshotInIsolatedPglite,
  type BundledDdlMigration,
  type DrizzleMigrationRecord,
  type PostgresSnapshotFile,
} from '../../scripts/pg-backup';
import {
  assertSyntheticDatasetOnly,
  createControlledSyntheticDataset,
} from '../../scripts/controlled-load-test';
import {
  Database,
  createTestDatabase,
  setActiveDatabase,
  resetActiveDatabase,
  SourceFrozenError,
  isSourceFrozen,
} from './db';
import { apiRouter } from './api';
import { DatabaseSchema } from './types';

function createTempVerifiedSourceFixture(sourceFileToCopy: string): {
  tempDir: string;
  sourceFilePath: string;
  backupDir: string;
  backupRegistryFile: string;
  backupFilePath: string;
  sourceSha256: string;
  sourceIntegrity: VerifySourceIntegrityOptions;
  cleanup: () => void;
} {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codepath-etl-src-'));
  const sourceFilePath = path.join(tempDir, 'database.json');
  const backupDir = path.join(tempDir, 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const content = fs.readFileSync(sourceFileToCopy, 'utf-8');
  fs.writeFileSync(sourceFilePath, content, 'utf-8');
  const sourceSha256 = computeFileSha256(sourceFilePath);

  const backupFilename = 'codepath-backup-test-latest.json';
  const backupFilePath = path.join(backupDir, backupFilename);
  fs.writeFileSync(backupFilePath, content, 'utf-8');

  const backupRegistryFile = path.join(backupDir, 'backup-registry.json');
  fs.writeFileSync(
    backupRegistryFile,
    JSON.stringify(
      [
        {
          id: 'bkp-test-latest',
          filename: backupFilename,
          timestamp: '2026-11-12T20:00:00.000Z',
          checksum: sourceSha256,
          sizeBytes: Buffer.byteLength(content, 'utf-8'),
          triggeredBy: 'MANUAL',
          status: 'SUCCESS',
        },
      ],
      null,
      2
    ),
    'utf-8'
  );

  return {
    tempDir,
    sourceFilePath,
    backupDir,
    backupRegistryFile,
    backupFilePath,
    sourceSha256,
    sourceIntegrity: {
      sourceFilePath,
      backupDir,
      backupRegistryFile,
    },
    cleanup: () => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

function createSyntheticDirectUrl(hostname = 'ep-test-codepath-etl.ap-southeast-1.aws.neon.tech'): string {
  // Build deterministic hostname or match EXPECTED_TEST_ENDPOINT_FINGERPRINT via injected expectedEndpointFingerprint in tests
  return `postgres://testuser:testpass@${hostname}/neondb?sslmode=require`;
}

class InMemoryTransactionalLoadAdapter implements EtlDatabaseExecutor {
  public store: Map<string, Record<string, any>[]> = new Map();
  public failOnTable?: string;
  public failOnBatch?: { table: string; batchNumber: number };
  public corruptCountOnTable?: string;
  public recordedBatches: Array<{ table: string; size: number }> = [];

  constructor() {
    for (const spec of ETL_LOAD_PLAN) {
      this.store.set(spec.tableName, []);
    }
  }

  async runInTransaction<T>(fn: (tx: EtlTransactionContext) => Promise<T>): Promise<T> {
    // Deep clone committed state to staging for atomic rollback simulation
    const staging = new Map<string, Record<string, any>[]>();
    for (const [k, v] of this.store.entries()) {
      staging.set(
        k,
        v.map((row) => ({ ...row }))
      );
    }

    const batchCountsByTable = new Map<string, number>();
    const self = this;
    const tx: EtlTransactionContext = {
      async insertBatchOnConflictDoNothing(
        spec: EtlTableLoadSpec,
        batch: Record<string, any>[]
      ): Promise<BatchInsertOutcome> {
        const nextBatchNum = (batchCountsByTable.get(spec.tableName) || 0) + 1;
        batchCountsByTable.set(spec.tableName, nextBatchNum);
        self.recordedBatches.push({ table: spec.tableName, size: batch.length });

        if (self.failOnTable === spec.tableName) {
          throw new Error(`[Simulated DB Error] Kegagalan insert pada tabel ${spec.tableName}`);
        }
        if (
          self.failOnBatch &&
          self.failOnBatch.table === spec.tableName &&
          self.failOnBatch.batchNumber === nextBatchNum
        ) {
          throw new Error(
            `[Simulated Batch Error] Kegagalan pada batch ke-${nextBatchNum} tabel ${spec.tableName}`
          );
        }

        const tableRows = staging.get(spec.tableName)!;
        const pkCol = spec.primaryKeyColumns[0];
        const insertedRows: Record<string, any>[] = [];
        const conflictedRows: BatchInsertOutcome['conflictedRows'] = [];

        for (const incoming of batch) {
          const incomingPk = String(incoming[pkCol]);
          const pkMatch = tableRows.find((ex) => String(ex[pkCol]) === incomingPk);
          if (pkMatch) {
            conflictedRows.push({
              incoming,
              existing: pkMatch,
              matchedBy: 'PRIMARY_KEY',
            });
            continue;
          }

          let uniqueMatch: Record<string, any> | undefined;
          for (const uqCols of spec.uniqueConstraintColumns) {
            const incKey = buildCompositeKey(incoming, uqCols);
            if (!incKey) continue;
            uniqueMatch = tableRows.find((ex) => buildCompositeKey(ex, uqCols) === incKey);
            if (uniqueMatch) break;
          }

          if (uniqueMatch) {
            conflictedRows.push({
              incoming,
              existing: uniqueMatch,
              matchedBy: 'UNIQUE_INDEX',
            });
            continue;
          }

          const inserted = { ...incoming };
          tableRows.push(inserted);
          insertedRows.push(inserted);
        }

        return { insertedRows, conflictedRows };
      },

      async countRows(spec: EtlTableLoadSpec): Promise<number> {
        const actual = staging.get(spec.tableName)?.length ?? 0;
        if (self.corruptCountOnTable === spec.tableName && actual > 0) {
          return actual - 1;
        }
        return actual;
      },

      async getExistingKeys(spec: EtlTableLoadSpec, keyColumn: string): Promise<Set<string>> {
        const rows = staging.get(spec.tableName) || [];
        return new Set(
          rows
            .map((r) => r[keyColumn])
            .filter((v) => v !== null && v !== undefined)
            .map((v) => String(v))
        );
      },
    };

    const result = await fn(tx);
    // Commit staging only if fn succeeded without throwing
    this.store = staging;
    return result;
  }

  getTotalCommittedRows(): number {
    let total = 0;
    for (const rows of this.store.values()) {
      total += rows.length;
    }
    return total;
  }
}

describe('ETL Pipeline & Mapping Unit Tests', () => {
  const dbPath = path.resolve(process.cwd(), 'data', 'database.json');
  const rawDb: DatabaseSchema = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));

  test('ETL accurately maps all 27 tables with zero errors on production database', () => {
    const { mapped, report } = mapAndValidateJsonData(rawDb);

    assert.equal(report.overallStatus, 'PASS');
    assert.equal(report.totalTables, 27);
    assert.equal(report.summary.totalErrorRecords, 0);
    assert.equal(report.summary.totalBrokenFk, 0);
    assert.ok(report.summary.totalSourceRecords > 0);
    assert.equal(mapped.achievementBadges.length > 0, true);
  });

  test('Preserves bcrypt password hashes unmodified without re-hashing', () => {
    const { mapped } = mapAndValidateJsonData(rawDb);
    const superAdmin = mapped.users.find((u) => u.email === 'admin@codepath.id');

    assert.ok(superAdmin);
    assert.ok(superAdmin.passwordHash.startsWith('$2'));

    // Verify exact character-by-character preservation from source JSON
    const rawAdmin = rawDb.users.find((u) => u.email.toLowerCase() === 'admin@codepath.id');
    assert.equal(superAdmin.passwordHash, rawAdmin?.passwordHash);

    // Verify all mapped users retain exact bcrypt hash without re-hashing
    for (const u of mapped.users) {
      assert.ok(u.passwordHash.startsWith('$2'));
      const rawUser = rawDb.users.find((ru) => ru.id === u.id);
      assert.equal(u.passwordHash, rawUser?.passwordHash);
    }
  });

  test('Normalizes email addresses to lowercase while trimming whitespace', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'mock-norm-1',
          name: 'Case Test',
          email: '  Mock.Student@CodePath.ID  ',
          passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz1234567890',
          role: 'STUDENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      sessions: [],
      emailVerificationTokens: [],
    };

    const { mapped, report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.users.validCount, 1);
    assert.equal(mapped.users[0].email, 'mock.student@codepath.id');
  });

  test('Correctly maps JSONB rich objects without flattening or truncation', () => {
    const { mapped } = mapAndValidateJsonData(rawDb);
    assert.ok(mapped.lessonBlocks.length > 0);

    const firstBlock = mapped.lessonBlocks[0];
    assert.equal(typeof firstBlock.content, 'object');
    assert.ok(firstBlock.content !== null);

    const firstAnswer = mapped.challengeAnswers[0];
    assert.ok(firstAnswer);
    assert.equal(typeof firstAnswer.correctAnswer, 'string');
  });

  test('Correctly handles optional and omitted properties as SQL NULL', () => {
    const { mapped } = mapAndValidateJsonData(rawDb);

    // Audit logs actorId is undefined in source -> mapped to null
    mapped.auditLogs.forEach((log) => {
      assert.equal(log.actorId, null);
    });

    // Nullable explanation in challengeAnswers
    assert.ok(mapped.challengeAnswers.length > 0);
  });

  test('Detects duplicate primary keys and flags errors safely', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'duplicate-user-id',
          name: 'First User',
          email: 'first@test.com',
          passwordHash: '$2b$10$validhashvalidhashvalidhash1',
          role: 'STUDENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'duplicate-user-id',
          name: 'Duplicate User',
          email: 'second@test.com',
          passwordHash: '$2b$10$validhashvalidhashvalidhash2',
          role: 'STUDENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      sessions: [],
      emailVerificationTokens: [],
    };

    const { report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.users.errorCount, 1);
    assert.equal(report.overallStatus, 'FAIL');
    assert.ok(report.tableResults.users.errors[0].includes('Duplicate user id'));
  });

  test('Validates all 30 foreign key relationships with zero broken links on actual data', () => {
    const { report } = mapAndValidateJsonData(rawDb);

    // Must test exactly 30 FK relations
    assert.equal(report.fkResults.length, 30);

    report.fkResults.forEach((fk) => {
      if (fk.totalTested > 0) {
        assert.equal(
          fk.brokenCount,
          0,
          `Broken FK detected in relation ${fk.relation}: ${JSON.stringify(fk.brokenSampleIds)}`
        );
      }
    });
  });

  test('Correctly handles empty strings on optional fields such as starterCode', () => {
    const { mapped } = mapAndValidateJsonData(rawDb);
    const htmlChallenge = mapped.challenges.find((c) => c.id === 'ch-html-les-html-1');
    assert.ok(htmlChallenge);
    assert.equal(htmlChallenge.starterCode, '');
  });

  // =========================================================================
  // REGRESSION TESTS: HARDENED VALIDATION & COMPREHENSIVE DATA INTEGRITY
  // =========================================================================

  test('1. ENUM tidak valid menghasilkan error tanpa silent fallback', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'user-invalid-enum',
          name: 'Invalid Role User',
          email: 'invalid.enum@test.com',
          passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz1234567890',
          role: 'SUPER_HACKER' as any, // Ilegal
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      sessions: [],
      emailVerificationTokens: [],
    };

    const { report, mapped } = mapAndValidateJsonData(mockDb);
    assert.equal(report.overallStatus, 'FAIL');
    assert.equal(report.tableResults.users.errorCount, 1);
    assert.ok(report.tableResults.users.errors[0].includes('SUPER_HACKER'));
    assert.equal(mapped.users.length, 0); // Must NOT be pushed to mapped
  });

  test('2. ENUM valid dipertahankan tanpa perubahan', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'user-enum-student',
          name: 'Student',
          email: 'student@test.com',
          passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz1234567890',
          role: 'STUDENT',
          status: 'ACTIVE',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'user-enum-superadmin',
          name: 'Super Admin',
          email: 'superadmin@test.com',
          passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz1234567890',
          role: 'SUPER_ADMIN',
          status: 'INACTIVE',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      sessions: [],
      emailVerificationTokens: [],
    };

    const { report, mapped } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.users.errorCount, 0);
    assert.equal(mapped.users[0].role, 'STUDENT');
    assert.equal(mapped.users[0].status, 'ACTIVE');
    assert.equal(mapped.users[1].role, 'SUPER_ADMIN');
    assert.equal(mapped.users[1].status, 'INACTIVE');
  });

  test('3. Angka negatif ditolak dan dilaporkan sebagai error (tanpa Math.max)', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      accessoryCatalog: [
        {
          id: 'acc-negative-price',
          name: 'Cheat Hat',
          description: 'A cheat hat for testing',
          category: 'head',
          slot: 'head',
          price: -50, // Ilegal
          assetReference: 'hat.png',
          rarity: 'COMMON',
          isActive: true,
          orderIndex: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      coinWallets: [
        {
          userId: 'usr-negative-wallet',
          balance: -100, // Ilegal
          updatedAt: new Date().toISOString(),
        },
      ],
      coinTransactions: [
        {
          id: 'tx-negative-balance',
          userId: 'usr-negative-wallet',
          transactionType: 'WELCOME_BONUS',
          amount: 50,
          balanceAfter: -50, // Ilegal
          sourceType: 'welcome',
          sourceId: 'sys',
          description: 'negative test',
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const { report, mapped } = mapAndValidateJsonData(mockDb);
    assert.equal(report.overallStatus, 'FAIL');
    assert.equal(report.tableResults.accessory_catalog.errorCount, 1);
    assert.ok(report.tableResults.accessory_catalog.errors[0].includes('non-negatif'));
    assert.equal(report.tableResults.coin_wallets.errorCount, 1);
    assert.ok(report.tableResults.coin_wallets.errors[0].includes('non-negatif'));
    assert.equal(report.tableResults.coin_transactions.errorCount, 1);
    assert.ok(report.tableResults.coin_transactions.errors[0].includes('non-negatif'));

    // Verify none of the negative records were coerced to 0 or pushed
    assert.equal(mapped.accessoryCatalog.length, 0);
    assert.equal(mapped.coinWallets.length, 0);
    assert.equal(mapped.coinTransactions.length, 0);
  });

  test('4. Nilai integer non-negatif yang valid dipertahankan', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      accessoryCatalog: [
        {
          id: 'acc-valid-price',
          name: 'Golden Hat',
          description: 'A valid golden hat',
          category: 'head',
          slot: 'head',
          price: 150,
          assetReference: 'hat.png',
          rarity: 'EPIC',
          isActive: true,
          orderIndex: 2,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      coinWallets: [
        {
          userId: 'usr-valid-wallet',
          balance: 200,
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    const { mapped, report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.accessory_catalog.errorCount, 0);
    assert.equal(mapped.accessoryCatalog[0].price, 150);
    assert.equal(mapped.coinWallets[0].balance, 200);
  });

  test('5. Nilai reward 0 tidak berubah menjadi default', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      rewardConfig: {
        quizCorrectFirstTime: 0,
        moduleCompletionBonus: 0,
        codingChallengeBonus: 0,
        welcomeBonus: 0,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    };

    const { mapped, report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.reward_configs.errorCount, 0);
    assert.equal(mapped.rewardConfigs[0].quizCorrectFirstTime, 0);
    assert.equal(mapped.rewardConfigs[0].moduleCompletionBonus, 0);
    assert.equal(mapped.rewardConfigs[0].codingChallengeBonus, 0);
    assert.equal(mapped.rewardConfigs[0].welcomeBonus, 0);
  });

  test('6. playgroundDrafts.key berhasil dipetakan ke draftKey', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      playgroundDrafts: [
        {
          id: 'draft-test-1',
          userId: 'usr-draft-1',
          key: 'python-variable-lesson',
          code: 'x = 10\nprint(x)',
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    const { mapped, report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.playground_drafts.errorCount, 0);
    assert.equal(mapped.playgroundDrafts.length, 1);
    assert.equal(mapped.playgroundDrafts[0].draftKey, 'python-variable-lesson');
  });

  test('7. Draft key kosong atau tidak valid menghasilkan error', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      playgroundDrafts: [
        {
          id: 'draft-empty-key',
          userId: 'usr-draft-1',
          key: '   ', // Whitespace only
          code: 'print("error")',
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    const { report, mapped } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.playground_drafts.errorCount, 1);
    assert.ok(report.tableResults.playground_drafts.errors[0].includes('draftKey/key'));
    assert.equal(mapped.playgroundDrafts.length, 0);
  });

  test('8. Foreign key audit_logs.actorId diperiksa sebagai FK ke-30', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'user-existing-1',
          name: 'Existing User',
          email: 'existing@codepath.id',
          passwordHash: '$2b$10$validhashvalidhashvalidhash1',
          role: 'ADMIN',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      auditLogs: [
        {
          id: 'log-broken-actor',
          userId: 'user-existing-1',
          actorId: 'non-existent-actor-id', // Broken FK
          action: 'TEST_ACTION',
          details: {},
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const { report } = mapAndValidateJsonData(mockDb);
    const actorFk = report.fkResults.find((fk) => fk.relation === 'audit_actor -> users');
    assert.ok(actorFk);
    assert.equal(actorFk.brokenCount, 1);
    assert.ok(actorFk.brokenSampleIds[0].includes('non-existent-actor-id'));
  });

  test('9. Duplikasi email dengan perbedaan huruf besar/kecil terdeteksi', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'user-email-1',
          name: 'First',
          email: 'Student.Pro@CodePath.ID',
          passwordHash: '$2b$10$validhashvalidhashvalidhash1',
          role: 'STUDENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'user-email-2',
          name: 'Second',
          email: '  student.pro@codepath.id  ', // Same normalized email
          passwordHash: '$2b$10$validhashvalidhashvalidhash2',
          role: 'STUDENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      sessions: [],
      emailVerificationTokens: [],
    };

    const { report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.users.errorCount, 1);
    assert.ok(report.tableResults.users.errors[0].includes('Duplikasi email unik'));
  });

  test('10. Duplikasi slug terdeteksi', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      learningPaths: [
        {
          id: 'lp-slug-1',
          title: 'Path 1',
          slug: 'python-intro',
          description: 'Desc 1',
          language: 'python',
          level: 'Pemula',
          status: 'DRAFT',
          orderIndex: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'lp-slug-2',
          title: 'Path 2',
          slug: 'python-intro', // Duplicate slug
          description: 'Desc 2',
          language: 'python',
          level: 'Pemula',
          status: 'DRAFT',
          orderIndex: 2,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    const { report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.learning_paths.errorCount, 1);
    assert.ok(report.tableResults.learning_paths.errors[0].includes('Duplikasi slug'));
  });

  test('11. Duplikasi composite unique key terdeteksi', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      equippedAccessories: [
        {
          id: 'eq-dup-1',
          userId: 'u1',
          slot: 'head',
          accessoryId: 'hat-1',
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'eq-dup-2',
          userId: 'u1',
          slot: 'head', // Duplicate composite: u1 + head
          accessoryId: 'hat-2',
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    const { report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.equipped_accessories.errorCount, 1);
    assert.ok(
      report.tableResults.equipped_accessories.errors[0].includes('Duplikasi composite')
    );
  });

  test('12. Nilai null pada unique key nullable ditangani sesuai perilaku PostgreSQL', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      coinTransactions: [
        {
          id: 'tx-null-1',
          userId: 'u1',
          transactionType: 'WELCOME_BONUS',
          amount: 50,
          balanceAfter: 50,
          sourceType: 'welcome',
          sourceId: 'sys',
          description: 'first tx',
          idempotencyKey: null as any, // Null 1
          createdAt: new Date().toISOString(),
        },
        {
          id: 'tx-null-2',
          userId: 'u1',
          transactionType: 'WELCOME_BONUS',
          amount: 20,
          balanceAfter: 70,
          sourceType: 'welcome',
          sourceId: 'sys',
          description: 'second tx',
          idempotencyKey: null as any, // Null 2 - allowed in PostgreSQL unique index
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const { report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.coin_transactions.errorCount, 0);
  });

  test('13. Warning fallback tercatat terpisah dari error', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'user-fallback-name',
          name: '', // Empty name triggers fallback
          email: 'fallback@test.com',
          passwordHash: '$2b$10$validhashvalidhashvalidhash1',
          role: 'STUDENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      sessions: [],
      emailVerificationTokens: [],
    };

    const { report, mapped } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.users.errorCount, 0);
    assert.ok(report.tableResults.users.warnings.length > 0);
    assert.ok(
      report.tableResults.users.warnings.some((w) => w.includes('name kosong'))
    );
    assert.equal(mapped.users[0].name, 'Pengguna CodePath');
  });

  test('14. Record valid tetap diproses meskipun record lain gagal validasi', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      users: [
        {
          id: 'user-valid-record',
          name: 'Valid User',
          email: 'valid@test.com',
          passwordHash: '$2b$10$validhashvalidhashvalidhash1',
          role: 'STUDENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'user-broken-record',
          name: 'Broken User',
          email: 'broken@test.com',
          passwordHash: '$2b$10$validhashvalidhashvalidhash2',
          role: 'INVALID_ROLE' as any, // Fails validation
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      sessions: [],
      emailVerificationTokens: [],
    };

    const { report, mapped } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.users.validCount, 1);
    assert.equal(report.tableResults.users.errorCount, 1);
    assert.equal(mapped.users.length, 1);
    assert.equal(mapped.users[0].id, 'user-valid-record');
  });

  // =========================================================================
  // PHASE 1 HARDENING TESTS: NULL GUARD, ROLLBACK, BATCHING, CONFLICTS, IDEMPOTENCY
  // =========================================================================

  test('15. Null guard audit_logs.details mencegah nilai null masuk ke kolom NOT NULL', () => {
    const mockDb: DatabaseSchema = {
      ...rawDb,
      auditLogs: [
        {
          id: 'log-null-details',
          action: 'NULL_DETAILS_TEST',
          details: null as any,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'log-undefined-details',
          action: 'UNDEFINED_DETAILS_TEST',
          details: undefined as any,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'log-string-details',
          action: 'STRING_DETAILS_TEST',
          details: 'string payload' as any,
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const { mapped, report } = mapAndValidateJsonData(mockDb);
    assert.equal(report.tableResults.audit_logs.errorCount, 0);
    assert.equal(mapped.auditLogs.length, 3);

    mapped.auditLogs.forEach((entry) => {
      assert.notEqual(entry.details, null, 'audit_logs.details tidak boleh null');
      assert.equal(typeof entry.details, 'object');
    });
    assert.deepEqual(mapped.auditLogs[0].details, { message: '' });
    assert.deepEqual(mapped.auditLogs[1].details, { message: '' });
    assert.deepEqual(mapped.auditLogs[2].details, { message: 'string payload' });
  });

  test('16. Phase 1 lock mencegah loadToPostgres() menyentuh PostgreSQL fisik tanpa executor test', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: Error) => err.message.includes('[PHASE 1 LOCK]')
      );

      // Also verifies wrong endpoint fingerprint is rejected
      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: EXPECTED_TEST_ENDPOINT_FINGERPRINT,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: Error) => err.message.includes('Endpoint fingerprint tidak cocok')
      );

      // Also verifies localhost SSL disabled is rejected for load target
      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: 'postgres://user:pass@localhost:5432/neondb',
            expectedEndpointFingerprint: computeEndpointFingerprint('postgres://localhost/neondb'),
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: Error) => err.message.includes('rejectUnauthorized: true')
      );
    } finally {
      fixture.cleanup();
    }
  });

  test('17. Batch insert membagi tabel ke batch 100-200 record dan menolak ukuran batch di luar rentang', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();

      // Out-of-range batch sizes must fail
      assert.throws(() => chunkRecords([1, 2, 3], 50), /100–200/);
      assert.throws(() => chunkRecords([1, 2, 3], 250), /100–200/);

      const result = await loadToPostgres(mapped, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });

      assert.equal(result.status, 'COMMITTED');
      assert.equal(result.batchSize, 150);
      assert.equal(result.totalTablesProcessed, 27);
      assert.equal(result.totalInsertedRecords, report.summary.totalValidRecords);

      // Verify batch sizes for multi-batch tables (lesson_blocks=221, challenges=234, challenge_options=580, challenge_answers=234)
      const optionBatches = adapter.recordedBatches
        .filter((b) => b.table === 'challenge_options')
        .map((b) => b.size);
      assert.deepEqual(optionBatches, [150, 150, 150, 130]);

      const challengeBatches = adapter.recordedBatches
        .filter((b) => b.table === 'challenges')
        .map((b) => b.size);
      assert.deepEqual(challengeBatches, [150, 84]);
    } finally {
      fixture.cleanup();
    }
  });

  test('18. Rollback atomik membatalkan seluruh 27 tabel ketika insert gagal di tengah proses', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();
      adapter.failOnTable = 'lesson_blocks'; // Fails in Level 4 after Levels 1-3 executed in staging

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: Error) => err.message.includes('lesson_blocks')
      );

      // Committed store MUST remain completely empty (0 rows, zero partial data)
      assert.equal(adapter.getTotalCommittedRows(), 0);
      assert.equal(adapter.store.get('users')?.length, 0);
      assert.equal(adapter.store.get('modules')?.length, 0);
      assert.equal(adapter.store.get('lessons')?.length, 0);
    } finally {
      fixture.cleanup();
    }
  });

  test('19. Konflik primary key dengan data berbeda terdeteksi dan memicu rollback (tidak diabaikan diam-diam)', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();

      // Pre-populate users with same PK as mapped.users[0] but DIFFERENT name -> silent divergence!
      const existingUser = {
        ...mapped.users[0],
        name: 'Tampered Different Admin Name',
      };
      adapter.store.get('users')!.push(existingUser);

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: any) =>
          err instanceof EtlConflictDivergenceError &&
          err.conflictType === 'PRIMARY_KEY_DIVERGENCE' &&
          err.tableName === 'users'
      );

      // Verify rollback preserved original state without inserting modules/lessons/etc.
      assert.equal(adapter.store.get('users')?.length, 1);
      assert.equal(adapter.store.get('users')?.[0].name, 'Tampered Different Admin Name');
      assert.equal(adapter.store.get('learning_paths')?.length, 0);
    } finally {
      fixture.cleanup();
    }
  });

  test('20. Konflik unique index dengan PK berbeda terdeteksi dan memicu rollback', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();

      // Pre-populate learning_paths with DIFFERENT id PK but SAME slug unique index
      const conflictingLp = {
        ...mapped.learningPaths[0],
        id: 'lp-different-pk-collision',
      };
      adapter.store.get('learning_paths')!.push(conflictingLp);

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: any) =>
          err instanceof EtlConflictDivergenceError &&
          err.conflictType === 'UNIQUE_INDEX_DIVERGENCE' &&
          err.tableName === 'learning_paths'
      );

      // Atomic rollback: users inserted in Level 1 before learning_paths must NOT persist!
      assert.equal(adapter.store.get('users')?.length, 0);
      assert.equal(adapter.store.get('learning_paths')?.length, 1);
      assert.equal(adapter.store.get('modules')?.length, 0);
    } finally {
      fixture.cleanup();
    }
  });

  test('21. Idempotency re-run aman ketika seluruh data identik tanpa duplikasi', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();

      // Run 1: initial load
      const run1 = await loadToPostgres(mapped, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });
      assert.equal(run1.totalInsertedRecords, report.summary.totalValidRecords);
      assert.equal(run1.totalIdempotentSkipped, 0);
      assert.equal(run1.totalFinalPgRecords, report.summary.totalValidRecords);

      // Run 2: idempotent re-run
      const run2 = await loadToPostgres(mapped, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });
      assert.equal(run2.totalInsertedRecords, 0);
      assert.equal(run2.totalIdempotentSkipped, report.summary.totalValidRecords);
      assert.equal(run2.totalFinalPgRecords, report.summary.totalValidRecords);
      assert.equal(adapter.getTotalCommittedRows(), report.summary.totalValidRecords);
    } finally {
      fixture.cleanup();
    }
  });

  test('22. Validasi jumlah record menolak commit jika count database tidak konsisten', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();
      adapter.corruptCountOnTable = 'modules';

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: Error) => err.message.includes('[ETL Count Verification Error]')
      );

      assert.equal(adapter.getTotalCommittedRows(), 0);
    } finally {
      fixture.cleanup();
    }
  });

  test('23. Source JSON /data/database.json tidak berubah sebelum dan sesudah seluruh siklus ETL & LOAD test', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const shaBefore = crypto.createHash('sha256').update(fs.readFileSync(dbPath)).digest('hex');

      const dryRunRes = await runEtl([]);
      assert.equal(dryRunRes.status, 'PASS');
      assert.equal(dryRunRes.blocked, false);

      const adapter = new InMemoryTransactionalLoadAdapter();
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      await loadToPostgres(dryRunRes.mapped, dryRunRes.report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });

      const shaAfter = crypto.createHash('sha256').update(fs.readFileSync(dbPath)).digest('hex');
      assert.equal(shaAfter, shaBefore);
    } finally {
      fixture.cleanup();
    }
  });

  // =========================================================================
  // PHASE 2 REVIEW TESTS: LAST-BATCH ROLLBACK, IDEMPOTENCY KEY, 30-FK VERIFICATION
  // =========================================================================

  test('24. Kegagalan pada batch terakhir tabel multi-batch memicu rollback penuh tanpa partial commit', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();
      // challenge_options memiliki 580 baris -> 4 batch (150, 150, 150, 130). Gagalkan batch ke-4!
      adapter.failOnBatch = { table: 'challenge_options', batchNumber: 4 };

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: Error) => err.message.includes('batch ke-4') && err.message.includes('challenge_options')
      );

      // Seluruh tabel (Level 1-5 termasuk batch 1-3 challenge_options) wajib tetap 0
      assert.equal(adapter.getTotalCommittedRows(), 0);
      assert.equal(adapter.store.get('challenge_options')?.length, 0);
      assert.equal(adapter.store.get('challenges')?.length, 0);

      // Re-run setelah transaksi rollback harus berhasil bersih tanpa sisa konflik
      adapter.failOnBatch = undefined;
      const rerunResult = await loadToPostgres(mapped, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });
      assert.equal(rerunResult.status, 'COMMITTED');
      assert.equal(rerunResult.totalInsertedRecords, report.summary.totalValidRecords);
      assert.equal(rerunResult.fkRelationsVerified, 30);
    } finally {
      fixture.cleanup();
    }
  });

  test('25. Konflik idempotency_key pada coin_transactions memicu UNIQUE_INDEX_DIVERGENCE dan rollback', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();

      // Tambahkan data sintetis coin_wallets + coin_transactions yang rekonsiliatif secara finansial
      const txTime = new Date();
      const mappedWithTx = {
        ...mapped,
        coinWallets: [
          ...mapped.coinWallets,
          {
            userId: mapped.users[0].id,
            balance: 65,
            updatedAt: txTime,
          },
        ],
        coinTransactions: [
          ...mapped.coinTransactions,
          {
            id: 'ctx-synth-1',
            userId: mapped.users[0].id,
            transactionType: 'WELCOME_BONUS' as const,
            amount: 50,
            balanceAfter: 50,
            sourceType: 'welcome' as const,
            sourceId: 'welcome',
            description: 'Welcome bonus',
            idempotencyKey: 'idem-key-shared-001',
            createdAt: txTime,
          },
          {
            id: 'ctx-synth-null-1',
            userId: mapped.users[0].id,
            transactionType: 'ADMIN_ADJUST' as const,
            amount: 10,
            balanceAfter: 60,
            sourceType: 'admin' as const,
            sourceId: 'admin',
            description: 'Null idempotencyKey A',
            idempotencyKey: null,
            createdAt: txTime,
          },
          {
            id: 'ctx-synth-null-2',
            userId: mapped.users[0].id,
            transactionType: 'ADMIN_ADJUST' as const,
            amount: 5,
            balanceAfter: 65,
            sourceType: 'admin' as const,
            sourceId: 'admin',
            description: 'Null idempotencyKey B',
            idempotencyKey: null,
            createdAt: txTime,
          },
        ],
      };

      // Pre-populate store with DIFFERENT PK id but SAME idempotencyKey
      adapter.store.get('coin_transactions')!.push({
        id: 'ctx-existing-other-pk',
        userId: mapped.users[0].id,
        transactionType: 'WELCOME_BONUS',
        amount: 50,
        balanceAfter: 50,
        sourceType: 'welcome',
        sourceId: 'welcome',
        description: 'Existing welcome bonus',
        idempotencyKey: 'idem-key-shared-001',
        createdAt: txTime,
      });

      await assert.rejects(
        () =>
          loadToPostgres(mappedWithTx, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: any) =>
          err instanceof EtlConflictDivergenceError &&
          err.conflictType === 'UNIQUE_INDEX_DIVERGENCE' &&
          err.tableName === 'coin_transactions'
      );
      assert.equal(adapter.store.get('users')?.length, 0);

      // Clear colliding record; two NULL idempotencyKeys must succeed without colliding
      adapter.store.get('coin_transactions')!.length = 0;
      const cleanRes = await loadToPostgres(mappedWithTx, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });
      assert.equal(cleanRes.status, 'COMMITTED');
      assert.equal(adapter.store.get('coin_transactions')?.length, mappedWithTx.coinTransactions.length);
    } finally {
      fixture.cleanup();
    }
  });

  test('26. Pemeriksaan pasca-insert memverifikasi seluruh 30 FK, relasi nullable, dan playground_progress non-FK', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();
      const now = new Date();

      // Valid nullable FKs & standalone playground_progress.challengeId (not in challenges)
      const mappedValidEdgeCases = {
        ...mapped,
        adminInvitations: [
          {
            id: 'inv-null-parent',
            email: 'invited@codepath.id',
            name: 'Invited Admin',
            role: 'ADMIN' as const,
            tokenHash: 'hash-inv-1',
            status: 'PENDING' as const,
            invitedByUserId: null, // Nullable FK
            invitedByName: null,
            invitedByEmail: null,
            expiresAt: now,
            acceptedAt: null,
            revokedAt: null,
            createdAt: now,
          },
        ],
        playgroundProgress: [
          {
            id: 'pgprog-standalone-1',
            userId: mapped.users[0].id,
            challengeId: 'playground-standalone-challenge-not-in-challenges-table',
            code: 'print("ok")',
            completedAt: now,
          },
        ],
      };

      const okRes = await loadToPostgres(mappedValidEdgeCases, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });
      assert.equal(okRes.fkRelationsVerified, 30);
      assert.equal(okRes.fkVerifiedCount, 1563);

      // Broken non-null FK in Level 6 (user_badges.badgeCode -> achievement_badges.code) triggers rollback
      const orphanAdapter = new InMemoryTransactionalLoadAdapter();
      const mappedOrphan = {
        ...mapped,
        userBadges: [
          {
            id: 'ub-orphan-1',
            userId: mapped.users[0].id,
            badgeCode: 'NON_EXISTENT_BADGE_CODE',
            unlockedAt: now,
          },
        ],
      };

      await assert.rejects(
        () =>
          loadToPostgres(mappedOrphan, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: orphanAdapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: Error) => err.message.includes('[ETL FK Error]') && err.message.includes('NON_EXISTENT_BADGE_CODE')
      );
      assert.equal(orphanAdapter.getTotalCommittedRows(), 0);
    } finally {
      fixture.cleanup();
    }
  });

  // =========================================================================
  // PHASE 3 GUARD TEST: CONTROLLED SYNTHETIC EXECUTOR BOUNDARY
  // =========================================================================

  test('27. Guard controlled-load-test menolak 1.392 record sumber nyata dan hanya mengizinkan dataset sintetis etl-test-', () => {
    const { mapped } = mapAndValidateJsonData(rawDb);

    // Real 1.392 records must be strictly rejected
    assert.throws(
      () => assertSyntheticDatasetOnly(mapped),
      (err: Error) => err.message.includes('[CONTROLLED LOAD GUARD]')
    );

    // Valid 12-record synthetic dataset passes
    const synth = createControlledSyntheticDataset('');
    assert.equal(assertSyntheticDatasetOnly(synth), 12);

    // Non-prefixed ID in synthetic dataset is rejected
    const tampered = createControlledSyntheticDataset('');
    tampered.modules[0].id = 'real-looking-module-id';
    assert.throws(
      () => assertSyntheticDatasetOnly(tampered),
      (err: Error) => err.message.includes('[CONTROLLED LOAD GUARD]')
    );
  });

  // =========================================================================
  // PHASE 4.1 SOURCE INTEGRITY HARDENING TESTS (MANDATORY ITEMS 1–10)
  // =========================================================================

  test('28. Bootstrap dengan password environment yang sama tidak mengubah passwordHash maupun database.json', () => {
    const testDb = createTestDatabase();
    const prevSuperPass = process.env.SUPER_ADMIN_PASSWORD;
    const prevBootstrapPass = process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;

    try {
      const secretPass = 'SameSecretPass#2026!';
      const rawBefore = JSON.parse(fs.readFileSync(testDb.tempDbFile, 'utf-8')) as DatabaseSchema;
      const adminBefore = rawBefore.users.find((u) => u.email.toLowerCase() === 'admin@codepath.id')!;
      const knownHash = bcrypt.hashSync(secretPass, 10);
      adminBefore.passwordHash = knownHash;
      adminBefore.updatedAt = '2026-01-01T00:00:00.000Z';
      fs.writeFileSync(testDb.tempDbFile, JSON.stringify(rawBefore, null, 2), 'utf-8');

      const shaBefore = computeFileSha256(testDb.tempDbFile);
      process.env.SUPER_ADMIN_PASSWORD = secretPass;
      delete process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;

      // Reload database twice with same password
      const reloaded1 = new Database({
        dataDir: testDb.tempDir,
        dbFile: testDb.tempDbFile,
        backupDir: testDb.tempBackupDir,
        isTestIsolated: true,
      });
      const reloaded2 = new Database({
        dataDir: testDb.tempDir,
        dbFile: testDb.tempDbFile,
        backupDir: testDb.tempBackupDir,
        isTestIsolated: true,
      });

      assert.equal(reloaded1.findUserByEmail('admin@codepath.id')?.passwordHash, knownHash);
      assert.equal(reloaded2.findUserByEmail('admin@codepath.id')?.passwordHash, knownHash);
      assert.equal(computeFileSha256(testDb.tempDbFile), shaBefore);
    } finally {
      if (prevSuperPass === undefined) delete process.env.SUPER_ADMIN_PASSWORD;
      else process.env.SUPER_ADMIN_PASSWORD = prevSuperPass;
      if (prevBootstrapPass === undefined) delete process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;
      else process.env.BOOTSTRAP_SUPERADMIN_PASSWORD = prevBootstrapPass;
      testDb.cleanup();
    }
  });

  test('29. Bootstrap dengan password environment berbeda memperbarui passwordHash secara valid', () => {
    const testDb = createTestDatabase();
    const prevSuperPass = process.env.SUPER_ADMIN_PASSWORD;
    const prevBootstrapPass = process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;

    try {
      const oldPass = 'OldSecretPass#2026!';
      const newPass = 'NewRotatedSecret#2026!';
      const rawBefore = JSON.parse(fs.readFileSync(testDb.tempDbFile, 'utf-8')) as DatabaseSchema;
      const adminBefore = rawBefore.users.find((u) => u.email.toLowerCase() === 'admin@codepath.id')!;
      const oldHash = bcrypt.hashSync(oldPass, 10);
      adminBefore.passwordHash = oldHash;
      fs.writeFileSync(testDb.tempDbFile, JSON.stringify(rawBefore, null, 2), 'utf-8');

      process.env.SUPER_ADMIN_PASSWORD = newPass;
      delete process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;

      const reloaded = new Database({
        dataDir: testDb.tempDir,
        dbFile: testDb.tempDbFile,
        backupDir: testDb.tempBackupDir,
        isTestIsolated: true,
      });

      const updatedAdmin = reloaded.findUserByEmail('admin@codepath.id')!;
      assert.notEqual(updatedAdmin.passwordHash, oldHash);
      assert.equal(bcrypt.compareSync(newPass, updatedAdmin.passwordHash), true);
      assert.equal(bcrypt.compareSync(oldPass, updatedAdmin.passwordHash), false);

      // Re-instantiating immediately afterward with newPass does NOT re-hash again
      const shaAfterFirstUpdate = computeFileSha256(testDb.tempDbFile);
      const reloadedAgain = new Database({
        dataDir: testDb.tempDir,
        dbFile: testDb.tempDbFile,
        backupDir: testDb.tempBackupDir,
        isTestIsolated: true,
      });
      assert.equal(reloadedAgain.findUserByEmail('admin@codepath.id')?.passwordHash, updatedAdmin.passwordHash);
      assert.equal(computeFileSha256(testDb.tempDbFile), shaAfterFirstUpdate);
    } finally {
      if (prevSuperPass === undefined) delete process.env.SUPER_ADMIN_PASSWORD;
      else process.env.SUPER_ADMIN_PASSWORD = prevSuperPass;
      if (prevBootstrapPass === undefined) delete process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;
      else process.env.BOOTSTRAP_SUPERADMIN_PASSWORD = prevBootstrapPass;
      testDb.cleanup();
    }
  });

  test('30. CODEPATH_FREEZE_SOURCE=true menolak saveDataDirect() dan persistIfAllowed() tanpa mengubah file sumber', () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;

    try {
      const shaBefore = computeFileSha256(testDb.tempDbFile);
      process.env.CODEPATH_FREEZE_SOURCE = 'true';
      assert.equal(isSourceFrozen(), true);

      assert.throws(
        () => (testDb.db as any).saveDataDirect(JSON.parse(fs.readFileSync(testDb.tempDbFile, 'utf-8'))),
        (err: unknown) => err instanceof SourceFrozenError && err.statusCode === 503
      );

      assert.throws(
        () => (testDb.db as any).persistIfAllowed(JSON.parse(fs.readFileSync(testDb.tempDbFile, 'utf-8'))),
        (err: unknown) => err instanceof SourceFrozenError && err.statusCode === 503
      );

      assert.throws(
        () => testDb.db.save(),
        (err: unknown) => err instanceof SourceFrozenError && err.statusCode === 503
      );

      assert.equal(computeFileSha256(testDb.tempDbFile), shaBefore);
    } finally {
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('31. CODEPATH_FREEZE_SOURCE=true menolak seluruh write path CRUD, runWriteTransaction, dan mutasi API dengan HTTP 503', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    let server: ReturnType<express.Express['listen']> | undefined;

    try {
      // Create an active SUPER_ADMIN session BEFORE enabling freeze
      const admin = testDb.db.findUserByEmail('admin@codepath.id')!;
      const session = testDb.db.createSession(admin.id);
      const shaBeforeFreeze = computeFileSha256(testDb.tempDbFile);

      process.env.CODEPATH_FREEZE_SOURCE = 'true';
      setActiveDatabase(testDb.db);

      // 1. Verify CRUD write methods & runWriteTransaction throw SourceFrozenError
      assert.throws(
        () =>
          testDb.db.runWriteTransaction((draft) => {
            draft.users.push({ ...admin, id: 'usr-blocked', email: 'blocked@codepath.id' });
          }),
        SourceFrozenError
      );
      assert.throws(
        () =>
          testDb.db.createUser({
            name: 'Blocked',
            email: 'blocked@codepath.id',
            passwordHash: admin.passwordHash,
            role: 'STUDENT',
          }),
        SourceFrozenError
      );
      assert.throws(
        () =>
          testDb.db.createLearningPath({
            title: 'Blocked Path',
            slug: 'blocked-path',
            description: 'Desc',
            language: 'Python',
            level: 'Pemula',
            orderIndex: 99,
            status: 'DRAFT',
          }),
        SourceFrozenError
      );
      assert.throws(
        () =>
          testDb.db.awardCoins(
            admin.id,
            10,
            'ADMIN_ADJUST',
            'src-1',
            'admin',
            'Blocked coin'
          ),
        SourceFrozenError
      );
      assert.throws(
        () => testDb.db.updateRewardConfig({ welcomeBonus: 999 }),
        SourceFrozenError
      );
      assert.throws(
        () =>
          testDb.db.recordAuditLog({
            userId: admin.id,
            userEmail: admin.email,
            action: 'BLOCKED_AUDIT',
            details: 'Must fail',
          }),
        SourceFrozenError
      );
      assert.throws(
        () => testDb.db.createPasswordResetToken(admin),
        SourceFrozenError
      );

      // Verify in-memory state was NOT dirtied
      assert.equal(testDb.db.findUserByEmail('blocked@codepath.id'), undefined);

      // 2. Verify HTTP API mutating endpoints return 503 maintenance JSON
      const app = express();
      app.use(express.json());
      app.use('/api', apiRouter);
      await new Promise<void>((resolve) => {
        server = app.listen(0, () => resolve());
      });
      const address = server!.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const postRegister = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test', email: 'test@student.id', password: 'password123' }),
      });
      assert.equal(postRegister.status, 503);
      const regBody = (await postRegister.json()) as any;
      assert.equal(regBody.code, 'SOURCE_FROZEN_MAINTENANCE');
      assert.equal(regBody.maintenance, true);

      const postPath = await fetch(`${baseUrl}/api/admin/paths`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.id}`,
        },
        body: JSON.stringify({ title: 'New Frozen Path' }),
      });
      assert.equal(postPath.status, 503);

      const putConfig = await fetch(`${baseUrl}/api/admin/rewards/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.id}`,
        },
        body: JSON.stringify({ welcomeBonus: 500 }),
      });
      assert.equal(putConfig.status, 503);

      const deleteChallenge = await fetch(`${baseUrl}/api/admin/challenges/any-id`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.id}` },
      });
      assert.equal(deleteChallenge.status, 503);

      assert.equal(computeFileSha256(testDb.tempDbFile), shaBeforeFreeze);
    } finally {
      if (server) {
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('32. Operasi read dan endpoint GET tetap berjalan normal saat CODEPATH_FREEZE_SOURCE=true', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    let server: ReturnType<express.Express['listen']> | undefined;

    try {
      const admin = testDb.db.findUserByEmail('admin@codepath.id')!;
      const session = testDb.db.createSession(admin.id);
      const shaBefore = computeFileSha256(testDb.tempDbFile);

      process.env.CODEPATH_FREEZE_SOURCE = 'true';
      setActiveDatabase(testDb.db);

      // Direct DB reads (including companion/reward helpers that normally lazy-init)
      assert.ok(testDb.db.findUserByEmail('admin@codepath.id'));
      assert.ok(testDb.db.getLearningPaths(false).length > 0);
      assert.ok(testDb.db.getRewardConfig().welcomeBonus >= 0);
      const companion = testDb.db.getCompanionFullData(admin.id);
      assert.ok(companion.profile);
      assert.ok(companion.wallet);

      // HTTP GET endpoints
      const app = express();
      app.use(express.json());
      app.use('/api', apiRouter);
      await new Promise<void>((resolve) => {
        server = app.listen(0, () => resolve());
      });
      const address = server!.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const getPaths = await fetch(`${baseUrl}/api/learning-paths`);
      assert.equal(getPaths.status, 200);
      const pathsBody = (await getPaths.json()) as any;
      assert.ok(Array.isArray(pathsBody.paths));

      const getMe = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${session.id}` },
      });
      assert.equal(getMe.status, 200);
      const meBody = (await getMe.json()) as any;
      assert.equal(meBody.user.email, 'admin@codepath.id');

      assert.equal(computeFileSha256(testDb.tempDbFile), shaBefore);
    } finally {
      if (server) {
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('33. Pembuatan backup & validasi tetap berjalan saat frozen, sedangkan restoreBackup dan saveDataDirect(data, true) ditolak tanpa mengubah source', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    let server: ReturnType<express.Express['listen']> | undefined;

    try {
      const admin = testDb.db.findUserByEmail('admin@codepath.id')!;
      const session = testDb.db.createSession(admin.id);

      // Freeze activated
      process.env.CODEPATH_FREEZE_SOURCE = 'true';
      setActiveDatabase(testDb.db);

      const shaSourceBefore = computeFileSha256(testDb.tempDbFile);
      const backupMeta = testDb.db.createBackup('MANUAL', true);
      assert.equal(backupMeta.status, 'SUCCESS');

      const backupFilePath = path.join(testDb.tempBackupDir, backupMeta.filename);
      assert.equal(fs.existsSync(backupFilePath), true);
      assert.equal(computeFileSha256(backupFilePath), shaSourceBefore);
      assert.equal(computeFileSha256(testDb.tempDbFile), shaSourceBefore);

      const validation = testDb.db.validateBackup(backupMeta.id);
      assert.equal(validation.valid, true);

      // Backup creation & validation HTTP endpoints remain accessible while frozen
      const app = express();
      app.use(express.json());
      app.use('/api', apiRouter);
      await new Promise<void>((resolve) => {
        server = app.listen(0, () => resolve());
      });
      const address = server!.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const postBackup = await fetch(`${baseUrl}/api/admin/backups`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.id}` },
      });
      assert.equal(postBackup.status, 201);
      const createdJson = (await postBackup.json()) as any;
      assert.equal(createdJson.backup.status, 'SUCCESS');

      const postValidate = await fetch(`${baseUrl}/api/admin/backups/${backupMeta.id}/validate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.id}` },
      });
      assert.equal(postValidate.status, 200);
      const validateJson = (await postValidate.json()) as any;
      assert.equal(validateJson.valid, true);
      assert.equal(computeFileSha256(testDb.tempDbFile), shaSourceBefore);

      // 1) Direct restoreBackup() MUST be rejected with SourceFrozenError when freeze is active
      assert.throws(
        () => testDb.db.restoreBackup(backupMeta.id, admin.email),
        (err: unknown) => err instanceof SourceFrozenError
      );
      assert.equal(computeFileSha256(testDb.tempDbFile), shaSourceBefore);

      // 2) Calling saveDataDirect(data, true) at runtime MUST NOT bypass Source Freeze
      const currentData = JSON.parse(fs.readFileSync(testDb.tempDbFile, 'utf-8')) as DatabaseSchema;
      assert.throws(
        () => (testDb.db as any).saveDataDirect({ ...currentData, auditLogs: [] }, true),
        (err: unknown) => err instanceof SourceFrozenError
      );
      assert.equal(computeFileSha256(testDb.tempDbFile), shaSourceBefore);

      // 3) POST /api/admin/backups/:id/restore MUST return HTTP 503 SOURCE_FROZEN_MAINTENANCE when frozen
      const postRestoreFrozen = await fetch(`${baseUrl}/api/admin/backups/${backupMeta.id}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.id}` },
      });
      assert.equal(postRestoreFrozen.status, 503);
      const restoreFrozenBody = (await postRestoreFrozen.json()) as any;
      assert.equal(restoreFrozenBody.code, 'SOURCE_FROZEN_MAINTENANCE');
      assert.equal(restoreFrozenBody.maintenance, true);
      assert.equal(computeFileSha256(testDb.tempDbFile), shaSourceBefore);

      // Verify no BACKUP_RESTORED audit log or PRE_RESTORE snapshot was created while frozen
      const sourceAfterRejectedRestore = JSON.parse(fs.readFileSync(testDb.tempDbFile, 'utf-8')) as DatabaseSchema;
      assert.equal(
        (sourceAfterRejectedRestore.auditLogs || []).some((l) => l.action === 'BACKUP_RESTORED'),
        false
      );
      assert.equal(
        testDb.db.listBackups().some((b) => b.triggeredBy === 'PRE_RESTORE'),
        false
      );

      // 4) After explicit unlock (freeze disabled), normal HTTP restore & restoreBackup work as expected
      delete process.env.CODEPATH_FREEZE_SOURCE;
      assert.equal(isSourceFrozen(), false);

      const postRestoreUnlocked = await fetch(`${baseUrl}/api/admin/backups/${backupMeta.id}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.id}` },
      });
      assert.equal(postRestoreUnlocked.status, 200);
      const restoreUnlockedBody = (await postRestoreUnlocked.json()) as any;
      assert.equal(restoreUnlockedBody.success, true);
      assert.ok(restoreUnlockedBody.safetyBackup);

      const restoredDisk = JSON.parse(fs.readFileSync(testDb.tempDbFile, 'utf-8')) as DatabaseSchema;
      assert.equal(
        (restoredDisk.auditLogs || []).some((l) => l.action === 'BACKUP_RESTORED'),
        true
      );
    } finally {
      if (server) {
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('34. loadToPostgres() berhasil jika checksum sumber cocok dengan backup SUCCESS terbaru', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();

      const res = await loadToPostgres(mapped, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        executor: adapter,
        sourceIntegrity: {
          ...fixture.sourceIntegrity,
          expectedSourceSha256: fixture.sourceSha256,
        },
      });

      assert.equal(res.status, 'COMMITTED');
      assert.equal(res.sourceSha256, fixture.sourceSha256);
      assert.equal(res.verifiedBackupFilename, 'codepath-backup-test-latest.json');
      assert.equal(adapter.getTotalCommittedRows(), report.summary.totalValidRecords);
    } finally {
      fixture.cleanup();
    }
  });

  test('35. loadToPostgres() menolak jika checksum sumber berbeda dengan backup terbaru TANPA fallback ke backup lama', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();

      // Scenario A: Older SUCCESS backup MATCHES current source, NEWER SUCCESS backup MISMATCHES -> MUST REJECT (NO FALLBACK!)
      const staleContent = JSON.stringify({ ...rawDb, auditLogs: [{ id: 'diff', action: 'DRIFT', details: {}, createdAt: '2026-11-12T21:00:00Z' }] }, null, 2);
      const staleFilename = 'codepath-backup-newer-mismatch.json';
      fs.writeFileSync(path.join(fixture.backupDir, staleFilename), staleContent, 'utf-8');
      const staleSha = crypto.createHash('sha256').update(Buffer.from(staleContent, 'utf-8')).digest('hex');

      fs.writeFileSync(
        fixture.backupRegistryFile,
        JSON.stringify(
          [
            {
              id: 'bkp-newer-mismatch',
              filename: staleFilename,
              timestamp: '2026-11-12T21:00:00.000Z',
              checksum: staleSha,
              sizeBytes: Buffer.byteLength(staleContent, 'utf-8'),
              triggeredBy: 'MANUAL',
              status: 'SUCCESS',
            },
            {
              id: 'bkp-older-matching',
              filename: 'codepath-backup-test-latest.json',
              timestamp: '2026-11-12T19:00:00.000Z',
              checksum: fixture.sourceSha256,
              sizeBytes: fs.statSync(fixture.backupFilePath).size,
              triggeredBy: 'MANUAL',
              status: 'SUCCESS',
            },
          ],
          null,
          2
        ),
        'utf-8'
      );

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: unknown) =>
          err instanceof EtlSourceIntegrityError &&
          err.reason === 'SOURCE_BACKUP_MISMATCH' &&
          err.message.includes('Fallback ke backup lama dilarang')
      );
      assert.equal(adapter.getTotalCommittedRows(), 0);

      // Scenario B: Newer SUCCESS backup file is missing on disk while older SUCCESS backup matches -> MUST REJECT (NO FALLBACK!)
      fs.writeFileSync(
        fixture.backupRegistryFile,
        JSON.stringify(
          [
            {
              id: 'bkp-newer-missing-file',
              filename: 'missing-latest-backup.json',
              timestamp: '2026-11-12T22:00:00.000Z',
              checksum: fixture.sourceSha256,
              sizeBytes: 100,
              triggeredBy: 'MANUAL',
              status: 'SUCCESS',
            },
            {
              id: 'bkp-older-matching',
              filename: 'codepath-backup-test-latest.json',
              timestamp: '2026-11-12T19:00:00.000Z',
              checksum: fixture.sourceSha256,
              sizeBytes: fs.statSync(fixture.backupFilePath).size,
              triggeredBy: 'MANUAL',
              status: 'SUCCESS',
            },
          ],
          null,
          2
        ),
        'utf-8'
      );

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: unknown) =>
          err instanceof EtlSourceIntegrityError && err.reason === 'BACKUP_FILE_NOT_FOUND'
      );
      assert.equal(adapter.getTotalCommittedRows(), 0);
    } finally {
      fixture.cleanup();
    }
  });

  test('36. loadToPostgres() menolak jika sumber berubah setelah preflight atau selama transaksi ETL dengan rollback penuh', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);

      // Scenario A: Source changes after preflight (expectedSourceSha256 drift)
      const adapterPreflight = new InMemoryTransactionalLoadAdapter();
      const stalePreflightSha = '0'.repeat(64);
      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapterPreflight,
            sourceIntegrity: {
              ...fixture.sourceIntegrity,
              expectedSourceSha256: stalePreflightSha,
            },
          }),
        (err: unknown) =>
          err instanceof EtlSourceIntegrityError && err.reason === 'PREFLIGHT_DRIFT'
      );
      assert.equal(adapterPreflight.getTotalCommittedRows(), 0);

      // Scenario B: Source changes MID-TRANSACTION after staging all batches, prior to commit -> triggers atomic rollback!
      const baseAdapter = new InMemoryTransactionalLoadAdapter();
      const mutatingMidTxExecutor: EtlDatabaseExecutor = {
        async runInTransaction(fn) {
          return baseAdapter.runInTransaction(async (tx) => {
            const wrappedTx: EtlTransactionContext = {
              async insertBatchOnConflictDoNothing(spec, batch) {
                const res = await tx.insertBatchOnConflictDoNothing(spec, batch);
                // Simulate external write mutating source JSON mid-transaction on non-empty table
                if (spec.tableName === 'challenge_options') {
                  fs.appendFileSync(fixture.sourceFilePath, '\n', 'utf-8');
                }
                return res;
              },
              countRows: (spec) => tx.countRows(spec),
              getExistingKeys: (spec, col) => tx.getExistingKeys(spec, col),
            };
            return fn(wrappedTx);
          });
        },
      };

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: mutatingMidTxExecutor,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: unknown) =>
          err instanceof EtlSourceIntegrityError && err.reason === 'MID_TRANSACTION_DRIFT'
      );

      // Atomic rollback guaranteed: ZERO committed rows across all 27 tables
      assert.equal(baseAdapter.getTotalCommittedRows(), 0);
      assert.equal(baseAdapter.store.get('users')?.length, 0);
      assert.equal(baseAdapter.store.get('challenge_options')?.length, 0);

      // Also verify verifySourceBackupIntegrity fails cleanly if registry missing
      fs.unlinkSync(fixture.backupRegistryFile);
      assert.throws(
        () => verifySourceBackupIntegrity(fixture.sourceIntegrity),
        (err: unknown) =>
          err instanceof EtlSourceIntegrityError && err.reason === 'REGISTRY_NOT_FOUND'
      );
    } finally {
      fixture.cleanup();
    }
  });

  test('37. Validasi konstanta & guard fingerprint staging + production serta gatekeeper CLI tetap terkunci', async () => {
    // Pertahankan seluruh konstanta staging lama
    assert.equal(EXPECTED_TEST_BRANCH_NAME, 'codepath-etl-test');
    assert.equal(EXPECTED_TEST_ENDPOINT_FINGERPRINT, '5f90029e6199');
    assert.equal(EXPECTED_STAGING_BRANCH, 'codepath-etl-test');
    assert.equal(EXPECTED_STAGING_FINGERPRINT, '5f90029e6199');

    // Konstanta production baru untuk Neon codepath-production
    assert.equal(EXPECTED_PRODUCTION_BRANCH_NAME, 'production');
    assert.equal(EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT, '9527d982d8df');
    assert.equal(EXPECTED_PRODUCTION_BRANCH, 'production');
    assert.equal(EXPECTED_PRODUCTION_FINGERPRINT, '9527d982d8df');

    // pg-backup resolveBackupTargetConfig mendukung staging & production secara eksplisit
    const stagingCfg = resolveBackupTargetConfig('staging');
    assert.equal(stagingCfg.branch, 'codepath-etl-test');
    assert.equal(stagingCfg.fingerprint, '5f90029e6199');
    assert.equal(stagingCfg.database, 'neondb');
    assert.equal(stagingCfg.schema, 'public');

    const prodCfg = resolveBackupTargetConfig('production');
    assert.equal(prodCfg.branch, 'production');
    assert.equal(prodCfg.fingerprint, '9527d982d8df');
    assert.equal(prodCfg.database, 'neondb');
    assert.equal(prodCfg.schema, 'public');

    assert.throws(
      () => resolveBackupTargetConfig('invalid-target' as unknown as 'staging'),
      /Target backup tidak dikenal/
    );

    // Validasi ketat fingerprint target: URL tak cocok ditolak baik untuk staging maupun production
    const syntheticUrl = createSyntheticDirectUrl('ep-other-random.ap-southeast-1.aws.neon.tech');
    const syntheticFp = computeEndpointFingerprint(syntheticUrl);
    assert.notEqual(syntheticFp, EXPECTED_TEST_ENDPOINT_FINGERPRINT);
    assert.notEqual(syntheticFp, EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT);

    assert.throws(
      () => validateLoadTargetConnection(syntheticUrl, EXPECTED_TEST_ENDPOINT_FINGERPRINT),
      /Endpoint fingerprint tidak cocok.*codepath-etl-test \(5f90029e6199\)/
    );
    assert.throws(
      () => validateLoadTargetConnection(syntheticUrl, EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT),
      /Endpoint fingerprint tidak cocok.*production \(9527d982d8df\)/
    );

    // URL yang cocok dengan target eksplisit lolos dengan TLS rejectUnauthorized: true
    const okTarget = validateLoadTargetConnection(syntheticUrl, syntheticFp);
    assert.equal(okTarget.endpointFingerprint, syntheticFp);
    assert.equal(okTarget.sslRejectUnauthorized, true);

    // Gatekeeper CLI --mode=load tetap terkunci ketat
    const prevExitCode = process.exitCode;
    try {
      const cliResult = await runEtl(['--mode=load']);
      assert.equal(cliResult.blocked, true);
      assert.equal(cliResult.status, 'BLOCKED');
      assert.equal(process.exitCode, 1);
    } finally {
      process.exitCode = prevExitCode;
    }
  });

  test('38. Coin reconciliation guard lulus untuk data/database.json dan memblokir mismatch sebelum transaksi ETL', async () => {
    const { mapped, report } = mapAndValidateJsonData(rawDb);

    // Data nyata data/database.json harus lulus rekonsiliasi Coin (0 mismatch)
    assert.equal(report.overallStatus, 'PASS');
    assert.equal(report.summary.totalCoinMismatches, 0);
    assert.equal(report.coinReconciliation.status, 'PASS');
    assert.equal(report.coinReconciliation.mismatches.length, 0);
    assert.doesNotThrow(() => assertCoinReconciliation(mapped));

    // Skenario A: wallet.balance != SUM(coin_transactions.amount)
    const txTime = new Date();
    const mismatchedWalletMapped = {
      ...mapped,
      coinWallets: [
        ...mapped.coinWallets,
        { userId: 'usr-mismatch-test', balance: 100, updatedAt: txTime },
      ],
      coinTransactions: [
        ...mapped.coinTransactions,
        {
          id: 'ctx-mismatch-1',
          userId: 'usr-mismatch-test',
          transactionType: 'WELCOME_BONUS' as const,
          amount: 50,
          balanceAfter: 50,
          sourceType: 'welcome' as const,
          sourceId: 'welcome',
          description: 'Welcome bonus',
          idempotencyKey: 'idem-mismatch-1',
          createdAt: txTime,
        },
      ],
    };
    const reconA = validateCoinReconciliation(mismatchedWalletMapped);
    assert.equal(reconA.status, 'FAIL');
    assert.equal(reconA.mismatches.length, 1);
    assert.equal(reconA.mismatches[0].userId, 'usr-mismatch-test');
    assert.equal(reconA.mismatches[0].walletBalance, 100);
    assert.equal(reconA.mismatches[0].transactionSum, 50);
    assert.equal(reconA.mismatches[0].transactionCount, 1);

    // loadToPostgres() menolak dengan EtlCoinReconciliationError SEBELUM menyentuh adapter DB
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();
      await assert.rejects(
        () =>
          loadToPostgres(mismatchedWalletMapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            executor: adapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: unknown) =>
          err instanceof EtlCoinReconciliationError && err.mismatches.length === 1
      );
      assert.equal(adapter.getTotalCommittedRows(), 0);
      assert.equal(adapter.recordedBatches.length, 0);

      // Skenario B: transaksi Coin ada namun wallet tidak ditemukan
      const orphanTxMapped = {
        ...mapped,
        coinTransactions: [
          ...mapped.coinTransactions,
          {
            id: 'ctx-orphan-wallet-1',
            userId: 'usr-without-wallet',
            transactionType: 'WELCOME_BONUS' as const,
            amount: 50,
            balanceAfter: 50,
            sourceType: 'welcome' as const,
            sourceId: 'welcome',
            description: 'Orphan tx without wallet',
            idempotencyKey: 'idem-orphan-wallet-1',
            createdAt: txTime,
          },
        ],
      };
      const reconB = validateCoinReconciliation(orphanTxMapped);
      assert.equal(reconB.status, 'FAIL');
      assert.equal(reconB.mismatches.length, 1);
      assert.equal(reconB.mismatches[0].walletBalance, null);
      assert.equal(reconB.mismatches[0].transactionSum, 50);
    } finally {
      fixture.cleanup();
    }
  });

  test('39. Empty target database guard menolak target non-kosong dan lulus pada target kosong', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb);
      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);

      // Target memiliki 1 baris lama pada tabel users -> wajib ditolak oleh requireEmptyTarget: true
      const nonEmptyAdapter = new InMemoryTransactionalLoadAdapter();
      nonEmptyAdapter.store.get('users')!.push({ id: 'usr-preexisting-row' });

      await assert.rejects(
        () =>
          loadToPostgres(mapped, report, {
            connectionString: connUrl,
            expectedEndpointFingerprint: fp,
            batchSize: 150,
            requireEmptyTarget: true,
            executor: nonEmptyAdapter,
            sourceIntegrity: fixture.sourceIntegrity,
          }),
        (err: unknown) =>
          err instanceof EtlTargetNotEmptyError &&
          err.nonEmptyTables.some((t) => t.table === 'users' && t.count === 1)
      );
      // Pastikan tidak ada mutasi apa pun yang masuk ke database target
      assert.equal(nonEmptyAdapter.getTotalCommittedRows(), 1);
      assert.equal(nonEmptyAdapter.recordedBatches.length, 0);

      // Target benar-benar kosong -> lulus dengan requireEmptyTarget: true
      const emptyAdapter = new InMemoryTransactionalLoadAdapter();
      const res = await loadToPostgres(mapped, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        requireEmptyTarget: true,
        executor: emptyAdapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });
      assert.equal(res.status, 'COMMITTED');
      assert.equal(res.totalInsertedRecords, report.summary.totalValidRecords);
      assert.equal(res.totalFinalPgRecords, report.summary.totalValidRecords);
    } finally {
      fixture.cleanup();
    }
  });

  test('40. Validasi integritas backup sumber resmi data/backups/backup-registry.json (read-only)', () => {
    // Verifikasi read-only terhadap sumber data nyata & backup terbaru di repository
    const verified = verifySourceBackupIntegrity();
    assert.equal(verified.sourceSha256, verified.backupSha256);
    assert.equal(verified.sourceSha256.length, 64);
    assert.ok(verified.backupFilename.startsWith('codepath-backup-'));
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'data', 'backups', verified.backupFilename))
    );

    // Verifikasi penolakan jika checksum backup diubah di direktori temp terisolasi
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      fs.appendFileSync(fixture.backupFilePath, '\n', 'utf-8');
      assert.throws(
        () => verifySourceBackupIntegrity(fixture.sourceIntegrity),
        (err: unknown) =>
          err instanceof EtlSourceIntegrityError &&
          (err.reason === 'BACKUP_CHECKSUM_CORRUPT' || err.reason === 'SOURCE_BACKUP_MISMATCH')
      );
    } finally {
      fixture.cleanup();
    }
  });

  test('41. Kompatibilitas 4 migrasi Drizzle (0000–0003) & uji isolated PGlite restore pada pg-backup.ts', async () => {
    const migrationsDir = path.resolve(process.cwd(), 'drizzle', 'migrations');
    const journalPath = path.join(migrationsDir, 'meta', '_journal.json');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
      entries: Array<{ idx: number; when: number; tag: string }>;
    };
    assert.equal(journal.entries.length, 4);
    assert.equal(journal.entries[3].tag, '0003_shared_ip_rate_limits');

    const ddlMigrations: BundledDdlMigration[] = journal.entries.map((entry) => {
      const filename = `${entry.tag}.sql`;
      const sqlContent = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
      const sha256 = crypto.createHash('sha256').update(sqlContent).digest('hex');
      return {
        idx: entry.idx,
        tag: entry.tag,
        filename,
        when: entry.when,
        sha256,
        sql: sqlContent,
      };
    });

    const drizzleMigrations: DrizzleMigrationRecord[] = ddlMigrations.map((m, idx) => ({
      id: idx + 1,
      hash: m.sha256,
      createdAt: String(m.when),
    }));

    // 1. Validasi journal untuk 4 migrasi resmi (termasuk 0003_shared_ip_rate_limits) lulus
    const validCheck = validateBackupMigrationsAgainstJournal(
      ddlMigrations,
      drizzleMigrations,
      4,
      migrationsDir
    );
    assert.equal(validCheck.compatible, true);
    assert.deepEqual(validCheck.issues, []);

    // 2. Tampering pada SQL atau hash wajib ditolak
    const tamperedDdl = ddlMigrations.map((m, idx) =>
      idx === 3 ? { ...m, sql: `${m.sql}\n-- tampered` } : m
    );
    const tamperedCheck = validateBackupMigrationsAgainstJournal(
      tamperedDdl,
      drizzleMigrations,
      4,
      migrationsDir
    );
    assert.equal(tamperedCheck.compatible, false);
    assert.ok(tamperedCheck.issues.length > 0);

    // 3. Uji restore terisolasi penuh pada PGlite in-memory untuk snapshot production 4 migrasi (0 rows, 28 tables)
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codepath-pg-backup-test-'));
    try {
      const tables: Record<string, Record<string, unknown>[]> = {};
      const rowCounts: Record<string, number> = {};
      for (const t of ORDERED_PG_TABLES) {
        tables[t] = [];
        rowCounts[t] = 0;
      }

      const schemaPayload: PostgresSnapshotFile['schema'] = {
        enums: [],
        columns: [],
        foreignKeys: [],
        primaryKeys: [],
        uniqueConstraints: [],
        checkConstraints: [],
        indexes: [],
        drizzleMigrations,
        ddlMigrations,
      };

      const payloadSha256 = crypto.createHash('sha256').update(JSON.stringify(tables)).digest('hex');
      const schemaSha256 = crypto.createHash('sha256').update(JSON.stringify(schemaPayload)).digest('hex');

      const snapshot: PostgresSnapshotFile = {
        formatVersion: 'codepath-pg-logical-v2',
        metadata: {
          id: 'pgbkp-test-prod-4mig',
          filename: 'codepath-pg-backup-test-prod.json',
          createdAt: '2026-12-18T12:30:00.000Z',
          pgVersion: 'PostgreSQL 17',
          targetBranch: EXPECTED_PRODUCTION_BRANCH,
          database: 'neondb',
          schema: 'public',
          targetFingerprint: EXPECTED_PRODUCTION_FINGERPRINT,
          sourceTransactionMode: 'REPEATABLE READ READ ONLY',
          sourceWritesPerformed: false,
          ddlExecutedOnSource: false,
          tableCount: 28,
          enumCount: 16,
          fkCount: 30,
          pkCount: 28,
          uniqueCount: 7,
          checkCount: 6,
          indexCount: 80,
          appliedMigrationsCount: 4,
          totalRows: 0,
          rowCounts,
          payloadSha256,
          schemaSha256,
          checksumSha256: payloadSha256,
          independentOfJson: true,
        },
        schema: schemaPayload,
        tables,
      };

      const snapshotPath = path.join(tempDir, 'codepath-pg-backup-test-prod.json');
      const serialized = JSON.stringify(snapshot, null, 2);
      fs.writeFileSync(snapshotPath, serialized, 'utf8');
      const fileSha256 = crypto.createHash('sha256').update(serialized).digest('hex');
      fs.writeFileSync(`${snapshotPath}.sha256`, `${fileSha256}  codepath-pg-backup-test-prod.json\n`, 'utf8');

      const restoreResult = await verifyPostgresSnapshotInIsolatedPglite(snapshotPath, {
        persistReport: false,
      });
      assert.equal(restoreResult.isolatedFromStaging, true);
      assert.equal(restoreResult.stagingConnectionOpened, false);
      assert.equal(restoreResult.fileSha256Match, true);
      assert.equal(restoreResult.payloadSha256Match, true);
      assert.equal(restoreResult.schemaSha256Match, true);
      assert.equal(restoreResult.migrationJournalCompatible, true);
      assert.deepEqual(restoreResult.migrationJournalIssues, []);
      assert.deepEqual(restoreResult.ddlMigrationsApplied, [
        '0000_volatile_silver_fox',
        '0001_lean_starbolt',
        '0002_mushy_iron_patriot',
        '0003_shared_ip_rate_limits',
      ]);
      assert.equal(restoreResult.countsComparison.tables.restored, 28);
      assert.equal(restoreResult.countsComparison.enums.restored, 16);
      assert.equal(restoreResult.countsComparison.foreignKeys.restored, 30);
      assert.equal(restoreResult.countsComparison.checkConstraints.restored, 6);
      assert.equal(restoreResult.countsComparison.indexes.restored, 80);
      assert.equal(restoreResult.countsComparison.appliedMigrations.restored, 4);
      assert.equal(restoreResult.tableNamesMatch, true);
      assert.equal(restoreResult.superAdminRestoredValid, true);
      assert.equal(restoreResult.allChecksPassed, true);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('42. Kebijakan excludeSessions melewatkan 2 sessions lama tanpa error/warning dan menjaga tabel sessions=0 saat ETL', async () => {
    const fixture = createTempVerifiedSourceFixture(dbPath);
    try {
      const { mapped, report } = mapAndValidateJsonData(rawDb, { excludeSessions: true });
      assert.equal(report.overallStatus, 'PASS');
      assert.equal(report.summary.totalSourceRecords, 1400);
      assert.equal(report.summary.totalValidRecords, 1398);
      assert.equal(report.summary.excludedSessionsCount, 2);
      assert.equal(report.summary.totalErrorRecords, 0);
      assert.equal(report.summary.totalWarnings, 0);
      assert.equal(report.summary.totalBrokenFk, 0);
      assert.equal(report.summary.totalCoinMismatches, 0);
      assert.equal(mapped.sessions.length, 0);
      assert.equal(mapped.users.length, 2);

      const connUrl = createSyntheticDirectUrl();
      const fp = computeEndpointFingerprint(connUrl);
      const adapter = new InMemoryTransactionalLoadAdapter();
      const res = await loadToPostgres(mapped, report, {
        connectionString: connUrl,
        expectedEndpointFingerprint: fp,
        batchSize: 150,
        requireEmptyTarget: true,
        executor: adapter,
        sourceIntegrity: fixture.sourceIntegrity,
      });
      assert.equal(res.status, 'COMMITTED');
      assert.equal(res.totalInsertedRecords, 1398);
      assert.equal(res.totalFinalPgRecords, 1398);
      assert.equal(adapter.store.get('sessions')?.length, 0);
      assert.equal(adapter.store.get('users')?.length, 2);
    } finally {
      fixture.cleanup();
    }
  });
});
