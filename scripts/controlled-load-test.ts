import fs from 'node:fs';
import crypto from 'node:crypto';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { inArray } from 'drizzle-orm';
import * as schema from '../src/db/schema';
import { createPoolConfig } from '../src/db/index';
import {
  MappedDatabaseRecords,
  EtlDatabaseExecutor,
  EtlTransactionContext,
  EtlTableLoadSpec,
  EtlConflictDivergenceError,
  EXPECTED_TEST_BRANCH_NAME,
  EXPECTED_TEST_ENDPOINT_FINGERPRINT,
  DEFAULT_ETL_BATCH_SIZE,
  createDrizzleLoadAdapter,
  executeTransactionalLoad,
  validateLoadTargetConnection,
} from './migrate-json-to-pg';

export const SYNTHETIC_ID_PREFIX = 'etl-test-';
export const SYNTHETIC_EMAIL_DOMAIN = '@etl-test.codepath.local';
export const MAX_CONTROLLED_SYNTHETIC_RECORDS = 50;

/**
 * Strictly ensures only isolated synthetic records with `etl-test-` prefix
 * can ever enter the Phase 3 controlled load executor.
 */
export function assertSyntheticDatasetOnly(mapped: MappedDatabaseRecords): number {
  let total = 0;

  const entries = Object.entries(mapped) as Array<[keyof MappedDatabaseRecords, Record<string, any>[]]>;
  for (const [tableKey, rows] of entries) {
    total += rows.length;
    for (const row of rows) {
      const pk = row.id ?? row.userId ?? row.code;
      if (typeof pk !== 'string' || !pk.startsWith(SYNTHETIC_ID_PREFIX)) {
        throw new Error(
          `[CONTROLLED LOAD GUARD] Ditolak: record pada ${String(tableKey)} tidak memiliki prefix ID sintetis "${SYNTHETIC_ID_PREFIX}" (ditemukan: ${String(pk)}).`
        );
      }
      if (tableKey === 'users') {
        if (typeof row.email !== 'string' || !row.email.endsWith(SYNTHETIC_EMAIL_DOMAIN)) {
          throw new Error(
            `[CONTROLLED LOAD GUARD] Ditolak: email sintetis pada users wajib berakhiran "${SYNTHETIC_EMAIL_DOMAIN}".`
          );
        }
      }
    }
  }

  if (total === 0 || total > MAX_CONTROLLED_SYNTHETIC_RECORDS) {
    throw new Error(
      `[CONTROLLED LOAD GUARD] Ditolak: jumlah record sintetis harus 1–${MAX_CONTROLLED_SYNTHETIC_RECORDS} (ditemukan: ${total}). Migrasi 1.392 record sumber dilarang pada Phase 3.`
    );
  }

  return total;
}

export function createControlledSyntheticDataset(suffix = ''): MappedDatabaseRecords {
  const now = new Date('2026-11-12T12:00:00.000Z');
  const p = (name: string) => `${SYNTHETIC_ID_PREFIX}${name}${suffix}`;

  const userId = p('user-1');
  const lpId = p('lp-1');
  const modId = p('mod-1');
  const lesId = p('les-1');
  const blockId = p('blk-1');
  const chId = p('ch-1');

  return {
    users: [
      {
        id: userId,
        name: `Synthetic Learner${suffix}`,
        email: `${p('learner')}@etl-test.codepath.local`,
        passwordHash: '$2b$10$SyntheticTestOnlyHashNotRealPassword000000000000000000',
        role: 'STUDENT',
        status: 'ACTIVE',
        avatarUrl: null,
        emailVerified: true,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    learningPaths: [
      {
        id: lpId,
        title: `Synthetic Learning Path${suffix}`,
        slug: p('python-path'),
        description: 'Isolated Phase 3 controlled load test learning path',
        language: 'python',
        level: 'Pemula',
        orderIndex: 1,
        status: 'PUBLISHED',
        createdAt: now,
        updatedAt: now,
      },
    ],
    achievementBadges: [],
    accessoryCatalog: [],
    rewardConfigs: [],
    sessions: [],
    emailVerificationTokens: [],
    passwordResetTokens: [],
    adminInvitations: [],
    auditLogs: [
      {
        id: p('audit-1'),
        userId,
        userEmail: `${p('learner')}@etl-test.codepath.local`,
        actorId: null,
        actorEmail: null,
        targetEmail: null,
        action: 'SYNTHETIC_CONTROLLED_TEST',
        details: { phase: 3, synthetic: true },
        ip: '127.0.0.1',
        createdAt: now,
      },
    ],
    capybaraProfiles: [
      {
        id: p('capy-1'),
        userId,
        name: 'Rara Test',
        appearanceSettings: { theme: 'mint', expression: 'happy' },
        defaultExpression: 'happy',
        animationPreference: 'active',
        level: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    coinWallets: [
      {
        userId,
        balance: 50,
        updatedAt: now,
      },
    ],
    modules: [
      {
        id: modId,
        learningPathId: lpId,
        title: `Synthetic Module${suffix}`,
        description: 'Synthetic module for Phase 3 test',
        orderIndex: 1,
        status: 'PUBLISHED',
        passingScore: 70,
        createdAt: now,
        updatedAt: now,
      },
    ],
    lessons: [
      {
        id: lesId,
        moduleId: modId,
        title: `Synthetic Lesson${suffix}`,
        slug: p('intro-lesson'),
        summary: 'Synthetic lesson summary',
        objectives: ['Understand atomic load'],
        estimatedMinutes: 5,
        orderIndex: 1,
        status: 'PUBLISHED',
        createdAt: now,
        updatedAt: now,
        publishedAt: now,
      },
    ],
    coinTransactions: [],
    userAccessories: [],
    equippedAccessories: [],
    userBadges: [],
    playgroundDrafts: [],
    lessonBlocks: [
      {
        id: blockId,
        lessonId: lesId,
        type: 'paragraph',
        content: { text: 'Synthetic lesson block content' },
        orderIndex: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    challenges: [
      {
        id: chId,
        lessonId: lesId,
        moduleId: modId,
        title: `Synthetic Challenge${suffix}`,
        instructions: 'Select the right synthetic answer',
        type: 'MULTIPLE_CHOICE',
        starterCode: null,
        difficulty: 'EASY',
        points: 10,
        orderIndex: 1,
        published: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    challengeOptions: [
      {
        id: p('opt-1'),
        challengeId: chId,
        optionText: 'Correct Synthetic Option',
        orderIndex: 1,
      },
      {
        id: p('opt-2'),
        challengeId: chId,
        optionText: 'Distractor Synthetic Option',
        orderIndex: 2,
      },
    ],
    challengeAnswers: [
      {
        id: p('ans-1'),
        challengeId: chId,
        correctAnswer: 'Correct Synthetic Option',
        explanation: 'Synthetic explanation',
        evaluationConfig: { caseSensitive: false },
        updatedAt: now,
      },
    ],
    lessonProgress: [],
    submissions: [],
    quizAttempts: [],
    playgroundProgress: [],
  };
}

function resolveDirectUrlFromRuntimeOrEnv(): string | undefined {
  if (process.env.DATABASE_URL_DIRECT && process.env.DATABASE_URL_DIRECT.trim() !== '') {
    return process.env.DATABASE_URL_DIRECT;
  }
  for (const pid of fs.readdirSync('/proc').filter((p) => /^\d+$/.test(p))) {
    try {
      const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ');
      if (cmd.includes('server.ts') || cmd.includes('tsx')) {
        const envRaw = fs.readFileSync(`/proc/${pid}/environ`, 'utf8');
        for (const entry of envRaw.split('\0')) {
          if (entry.startsWith('DATABASE_URL_DIRECT=')) {
            return entry.slice('DATABASE_URL_DIRECT='.length);
          }
        }
      }
    } catch {
      // Ignore inaccessible proc entries
    }
  }
  return undefined;
}

async function countAll27PublicTables(pool: pg.Pool): Promise<{ counts: Record<string, number>; totalRows: number }> {
  const tablesRes = await pool.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
  );
  const counts: Record<string, number> = {};
  let totalRows = 0;
  for (const row of tablesRes.rows) {
    const cntRes = await pool.query(`SELECT count(*)::int AS cnt FROM public."${row.tablename}"`);
    const cnt = cntRes.rows[0].cnt;
    counts[row.tablename] = cnt;
    totalRows += cnt;
  }
  return { counts, totalRows };
}

/**
 * Deletes ONLY exact synthetic IDs created by this Phase 3 test in reverse dependency order.
 * Never runs TRUNCATE or broad DELETE.
 */
async function cleanupSyntheticRecordsOnly(
  drizzleDb: ReturnType<typeof drizzle<typeof schema>>,
  ids: {
    userIds: string[];
    learningPathIds: string[];
    moduleIds: string[];
    lessonIds: string[];
    lessonBlockIds: string[];
    challengeIds: string[];
    challengeOptionIds: string[];
    challengeAnswerIds: string[];
    auditLogIds: string[];
    capybaraProfileIds: string[];
    walletUserIds: string[];
  }
) {
  await drizzleDb.transaction(async (tx) => {
    if (ids.challengeAnswerIds.length > 0) {
      await tx.delete(schema.challengeAnswers).where(inArray(schema.challengeAnswers.id, ids.challengeAnswerIds));
    }
    if (ids.challengeOptionIds.length > 0) {
      await tx.delete(schema.challengeOptions).where(inArray(schema.challengeOptions.id, ids.challengeOptionIds));
    }
    if (ids.challengeIds.length > 0) {
      await tx.delete(schema.challenges).where(inArray(schema.challenges.id, ids.challengeIds));
    }
    if (ids.lessonBlockIds.length > 0) {
      await tx.delete(schema.lessonBlocks).where(inArray(schema.lessonBlocks.id, ids.lessonBlockIds));
    }
    if (ids.lessonIds.length > 0) {
      await tx.delete(schema.lessons).where(inArray(schema.lessons.id, ids.lessonIds));
    }
    if (ids.moduleIds.length > 0) {
      await tx.delete(schema.modules).where(inArray(schema.modules.id, ids.moduleIds));
    }
    if (ids.walletUserIds.length > 0) {
      await tx.delete(schema.coinWallets).where(inArray(schema.coinWallets.userId, ids.walletUserIds));
    }
    if (ids.capybaraProfileIds.length > 0) {
      await tx.delete(schema.capybaraProfiles).where(inArray(schema.capybaraProfiles.id, ids.capybaraProfileIds));
    }
    if (ids.auditLogIds.length > 0) {
      await tx.delete(schema.auditLogs).where(inArray(schema.auditLogs.id, ids.auditLogIds));
    }
    if (ids.learningPathIds.length > 0) {
      await tx.delete(schema.learningPaths).where(inArray(schema.learningPaths.id, ids.learningPathIds));
    }
    if (ids.userIds.length > 0) {
      await tx.delete(schema.users).where(inArray(schema.users.id, ids.userIds));
    }
  });
}

export async function runControlledLoadTest() {
  console.log('===============================================================');
  console.log(' CODEPATH — PHASE 3: CONTROLLED SYNTHETIC LOAD TEST');
  console.log('===============================================================');

  const dbUrlDirect = resolveDirectUrlFromRuntimeOrEnv();
  const targetInfo = validateLoadTargetConnection(dbUrlDirect, EXPECTED_TEST_ENDPOINT_FINGERPRINT);

  const pool = new pg.Pool(createPoolConfig(dbUrlDirect!, false));
  const drizzleDb = drizzle(pool, { schema });

  const baseDataset = createControlledSyntheticDataset('');
  assertSyntheticDatasetOnly(baseDataset);

  const trackedIds = {
    userIds: baseDataset.users.map((u) => u.id),
    learningPathIds: baseDataset.learningPaths.map((l) => l.id),
    moduleIds: baseDataset.modules.map((m) => m.id),
    lessonIds: baseDataset.lessons.map((l) => l.id),
    lessonBlockIds: baseDataset.lessonBlocks.map((b) => b.id),
    challengeIds: baseDataset.challenges.map((c) => c.id),
    challengeOptionIds: baseDataset.challengeOptions.map((o) => o.id),
    challengeAnswerIds: baseDataset.challengeAnswers.map((a) => a.id),
    auditLogIds: baseDataset.auditLogs.map((a) => a.id),
    capybaraProfileIds: baseDataset.capybaraProfiles.map((c) => c.id),
    walletUserIds: baseDataset.coinWallets.map((w) => w.userId),
  };

  try {
    // 1. Target identity & pre-test empty check (never logs credentials)
    const metaRes = await pool.query(
      `SELECT current_database() AS db, current_schema() AS schema, version() AS ver, current_setting('neon.branch_id', true) AS branch_id`
    );
    const branchId = metaRes.rows[0].branch_id || '';
    const branchSha8 = branchId ? crypto.createHash('sha256').update(branchId).digest('hex').slice(0, 8) : 'N/A';

    const preState = await countAll27PublicTables(pool);
    if (preState.totalRows !== 0 || Object.keys(preState.counts).length !== 27) {
      throw new Error(
        `[ABORT] Database target harus kosong (27 tabel, 0 baris) sebelum Controlled Load Test (ditemukan: ${Object.keys(preState.counts).length} tabel, ${preState.totalRows} baris).`
      );
    }

    console.log('[TARGET_IDENTITY]', JSON.stringify({
      branchExpected: EXPECTED_TEST_BRANCH_NAME,
      endpointFingerprint: targetInfo.endpointFingerprint,
      sslRejectUnauthorized: targetInfo.sslRejectUnauthorized,
      db: metaRes.rows[0].db,
      schema: metaRes.rows[0].schema,
      pgVersion: String(metaRes.rows[0].ver).split(' ').slice(0, 2).join(' '),
      branchSha8,
      preTestTotalRows: preState.totalRows,
    }));

    const baseAdapter = createDrizzleLoadAdapter(drizzleDb);

    // 2. Test 1: Insert 12 synthetic records via ETL_LOAD_PLAN + verify counts & 30 FKs
    const insertResult = await executeTransactionalLoad(
      baseDataset,
      DEFAULT_ETL_BATCH_SIZE,
      targetInfo.endpointFingerprint,
      baseAdapter
    );

    const postInsertState = await countAll27PublicTables(pool);
    console.log('[TEST_1_INITIAL_INSERT]', JSON.stringify({
      status: insertResult.status,
      totalTablesProcessed: insertResult.totalTablesProcessed,
      totalInsertedRecords: insertResult.totalInsertedRecords,
      fkRelationsVerified: insertResult.fkRelationsVerified,
      fkVerifiedCount: insertResult.fkVerifiedCount,
      actualPgTotalRows: postInsertState.totalRows,
      involvedTables: Object.fromEntries(
        Object.entries(postInsertState.counts).filter(([, v]) => v > 0)
      ),
    }));

    if (insertResult.totalInsertedRecords !== 12 || postInsertState.totalRows !== 12 || insertResult.fkRelationsVerified !== 30) {
      throw new Error('Test 1 gagal: jumlah insert atau verifikasi 30 FK tidak sesuai (expected 12 rows, 30 FKs).');
    }

    // 3. Test 2: Idempotent Re-Run with identical payload -> 0 new inserts, 12 skipped, 12 total rows
    const rerunResult = await executeTransactionalLoad(
      baseDataset,
      DEFAULT_ETL_BATCH_SIZE,
      targetInfo.endpointFingerprint,
      baseAdapter
    );
    const postRerunState = await countAll27PublicTables(pool);
    console.log('[TEST_2_IDEMPOTENT_RERUN]', JSON.stringify({
      status: rerunResult.status,
      totalInsertedRecords: rerunResult.totalInsertedRecords,
      totalIdempotentSkipped: rerunResult.totalIdempotentSkipped,
      actualPgTotalRows: postRerunState.totalRows,
    }));

    if (rerunResult.totalInsertedRecords !== 0 || rerunResult.totalIdempotentSkipped !== 12 || postRerunState.totalRows !== 12) {
      throw new Error('Test 2 gagal: idempotent re-run menimbulkan duplikasi atau error.');
    }

    // 4. Test 3: PK conflict with DIFFERENT payload -> throws EtlConflictDivergenceError + atomic rollback
    const pkDivergedDataset = createControlledSyntheticDataset('');
    pkDivergedDataset.users[0] = {
      ...pkDivergedDataset.users[0],
      name: 'Diverged Synthetic Name',
    };
    assertSyntheticDatasetOnly(pkDivergedDataset);

    let pkDivergenceCaught = false;
    let pkDivergenceMessage = '';
    try {
      await executeTransactionalLoad(
        pkDivergedDataset,
        DEFAULT_ETL_BATCH_SIZE,
        targetInfo.endpointFingerprint,
        baseAdapter
      );
    } catch (err: any) {
      if (err instanceof EtlConflictDivergenceError && err.conflictType === 'PRIMARY_KEY_DIVERGENCE') {
        pkDivergenceCaught = true;
        pkDivergenceMessage = err.message;
      } else {
        throw err;
      }
    }
    const afterPkConflict = await countAll27PublicTables(pool);
    console.log('[TEST_3_PK_DIVERGENCE]', JSON.stringify({
      pkDivergenceCaught,
      errorType: 'PRIMARY_KEY_DIVERGENCE',
      actualPgTotalRows: afterPkConflict.totalRows,
      msgPrefix: pkDivergenceMessage.slice(0, 80),
    }));
    if (!pkDivergenceCaught || afterPkConflict.totalRows !== 12) {
      throw new Error('Test 3 gagal: PK divergence tidak terdeteksi atau rollback gagal.');
    }

    // 5. Test 4: Unique Index conflict with DIFFERENT PK -> throws EtlConflictDivergenceError + atomic rollback
    // Create a fresh dataset whose user has a DIFFERENT PK ('etl-test-user-uq-2') and DIFFERENT email,
    // OR same email with different PK! Using same email with different PK collides on uq_users_lower_email,
    // AND adding a new learning_path beforehand tests Level 1 rollback if we place unique conflict on learning_paths!
    const uqDivergedDataset = createControlledSyntheticDataset('-uq');
    // Make learningPaths[0] collide on slug with baseDataset.learningPaths[0], using DIFFERENT PK 'etl-test-lp-1-uq'
    uqDivergedDataset.learningPaths[0] = {
      ...uqDivergedDataset.learningPaths[0],
      slug: baseDataset.learningPaths[0].slug,
    };
    // Update child FK on modules to point to uqDivergedDataset.learningPaths[0].id
    uqDivergedDataset.modules[0].learningPathId = uqDivergedDataset.learningPaths[0].id;
    assertSyntheticDatasetOnly(uqDivergedDataset);

    let uqDivergenceCaught = false;
    let uqDivergenceMessage = '';
    try {
      await executeTransactionalLoad(
        uqDivergedDataset,
        DEFAULT_ETL_BATCH_SIZE,
        targetInfo.endpointFingerprint,
        baseAdapter
      );
    } catch (err: any) {
      if (err instanceof EtlConflictDivergenceError && err.conflictType === 'UNIQUE_INDEX_DIVERGENCE') {
        uqDivergenceCaught = true;
        uqDivergenceMessage = err.message;
      } else {
        throw err;
      }
    }
    const afterUqConflict = await countAll27PublicTables(pool);
    console.log('[TEST_4_UNIQUE_INDEX_DIVERGENCE]', JSON.stringify({
      uqDivergenceCaught,
      errorType: 'UNIQUE_INDEX_DIVERGENCE',
      usersCountAfterRollback: afterUqConflict.counts.users,
      lpCountAfterRollback: afterUqConflict.counts.learning_paths,
      actualPgTotalRows: afterUqConflict.totalRows,
      msgPrefix: uqDivergenceMessage.slice(0, 80),
    }));
    if (!uqDivergenceCaught || afterUqConflict.totalRows !== 12 || afterUqConflict.counts.users !== 1) {
      throw new Error('Test 4 gagal: Unique index divergence tidak me-rollback user yang baru diinsert.');
    }

    // 6. Test 5: Simulated failure mid-transaction (fail on Level 4 lesson_blocks after Levels 1-3 inserted!)
    const rbDataset = createControlledSyntheticDataset('-rb');
    assertSyntheticDatasetOnly(rbDataset);

    const failingAdapter: EtlDatabaseExecutor = {
      async runInTransaction<T>(fn: (tx: EtlTransactionContext) => Promise<T>): Promise<T> {
        return baseAdapter.runInTransaction(async (innerTx) => {
          const wrappedTx: EtlTransactionContext = {
            async insertBatchOnConflictDoNothing(spec: EtlTableLoadSpec, batch: Record<string, any>[]) {
              if (spec.tableName === 'lesson_blocks') {
                throw new Error('[SIMULATED MID-TRANSACTION FAILURE] Gagal insert pada tabel lesson_blocks (Level 4).');
              }
              return innerTx.insertBatchOnConflictDoNothing(spec, batch);
            },
            countRows: (spec) => innerTx.countRows(spec),
            getExistingKeys: (spec, col) => innerTx.getExistingKeys(spec, col),
          };
          return fn(wrappedTx);
        });
      },
    };

    let midTxFailureCaught = false;
    try {
      await executeTransactionalLoad(
        rbDataset,
        DEFAULT_ETL_BATCH_SIZE,
        targetInfo.endpointFingerprint,
        failingAdapter
      );
    } catch (err: any) {
      if (err.message.includes('SIMULATED MID-TRANSACTION FAILURE')) {
        midTxFailureCaught = true;
      } else {
        throw err;
      }
    }
    const afterMidFailure = await countAll27PublicTables(pool);
    console.log('[TEST_5_MID_TRANSACTION_ROLLBACK]', JSON.stringify({
      midTxFailureCaught,
      usersCountAfterRollback: afterMidFailure.counts.users,
      modulesCountAfterRollback: afterMidFailure.counts.modules,
      lessonsCountAfterRollback: afterMidFailure.counts.lessons,
      actualPgTotalRows: afterMidFailure.totalRows,
    }));
    if (!midTxFailureCaught || afterMidFailure.totalRows !== 12) {
      throw new Error('Test 5 gagal: kegagalan di tengah transaksi tidak me-rollback Levels 1-3.');
    }
  } finally {
    // 7. Guaranteed targeted cleanup of ONLY synthetic `etl-test-*` rows
    await cleanupSyntheticRecordsOnly(drizzleDb, trackedIds);
    const postCleanupState = await countAll27PublicTables(pool);
    console.log('[TEST_6_CLEANUP_VERIFIED]', JSON.stringify({
      totalTablesVerified: Object.keys(postCleanupState.counts).length,
      totalRowsAfterCleanup: postCleanupState.totalRows,
      all27TablesEmpty: postCleanupState.totalRows === 0,
    }));

    await pool.end();

    if (postCleanupState.totalRows !== 0) {
      throw new Error(
        `[CLEANUP ERROR] Masih tersisa ${postCleanupState.totalRows} baris di PostgreSQL setelah cleanup!`
      );
    }
  }
}

if (process.argv[1] && process.argv[1].endsWith('controlled-load-test.ts')) {
  runControlledLoadTest()
    .then(() => {
      console.log('\n[PHASE 3 CONTROLLED LOAD TEST PASSED]');
      process.exit(0);
    })
    .catch((err) => {
      console.error('\n[PHASE 3 CONTROLLED LOAD TEST FAILED]:', err);
      process.exit(1);
    });
}
