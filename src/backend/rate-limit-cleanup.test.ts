import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import {
  computeJitteredDelayMs,
  RateLimitCleanupScheduler,
  type RateLimitCleanupLogger,
} from './infrastructure/rate-limit-cleanup-scheduler';
import { deriveRateLimitKey } from './infrastructure/rate-limit-key';
import type { PgExecutor } from './repositories/postgres/mappers';
import {
  CLEANUP_DEFAULT_STATEMENT_TIMEOUT_MS,
  PostgresRateLimitRepository,
} from './repositories/postgres/rate-limit.repository';

const TEST_HMAC_SECRET = 'codepath-stage4b14-cleanup-hmac-secret-7a91f4c3e2b08d56';

interface MockRateLimitRow {
  rate_key: string;
  scope: 'login' | 'forgot_password' | 'resend_verification';
  attempts: number;
  window_reset_at: Date;
  blocked_until: Date | null;
  expires_at: Date;
  updated_at: Date;
}

interface CapturedLogs {
  info: string[];
  warn: string[];
  error: string[];
}

function createMemoryLogger(): { logger: RateLimitCleanupLogger; logs: CapturedLogs } {
  const logs: CapturedLogs = { info: [], warn: [], error: [] };
  return {
    logs,
    logger: {
      info: (msg) => logs.info.push(msg),
      warn: (msg) => logs.warn.push(msg),
      error: (msg) => logs.error.push(msg),
    },
  };
}

/**
 * Deterministic PostgreSQL simulator for `auth_rate_limits` cleanup & concurrency testing.
 * Supports:
 * - Transaction-local `set_config('statement_timeout', ..., true)` inspection
 * - `FOR UPDATE SKIP LOCKED` with real per-transaction row lock tracking across parallel workers
 * - Re-check of `t.expires_at < NOW() - retentionGraceMs` during DELETE (concurrent upsert safety)
 * - `SELECT COUNT(*)::int AS total_rows FROM auth_rate_limits`
 */
function createCleanupPgSimulator(options?: {
  nowMs?: () => number;
  batchDelayMs?: number;
  onBeforeDelete?: (rows: Map<string, MockRateLimitRow>, lockedKeys: string[]) => void;
}) {
  const dialect = new PgDialect();
  const rows = new Map<string, MockRateLimitRow>();
  const lockedRowKeys = new Set<string>();
  const getNowMs = options?.nowMs ?? (() => Date.now());
  const executedQueries: Array<{ sqlText: string; params: unknown[] }> = [];
  const statementTimeoutsObserved: number[] = [];

  const createTxExecutor = (): PgExecutor => {
    const txLockedKeys = new Set<string>();
    const tx = {
      async execute(query: unknown) {
        const compiled =
          query instanceof SQL
            ? dialect.sqlToQuery(query)
            : { sql: String(query), params: [] as unknown[] };
        const sqlText = compiled.sql;
        const params = compiled.params;
        executedQueries.push({ sqlText, params });

        if (sqlText.includes("set_config('statement_timeout'")) {
          statementTimeoutsObserved.push(Number(params[0]));
          return ({ rows: [{ set_config: String(params[0]) }] } as unknown) as ReturnType<
            PgExecutor['execute']
          >;
        }

        if (sqlText.includes('COUNT(*)::int AS total_rows') && sqlText.includes('FROM auth_rate_limits')) {
          return ({ rows: [{ total_rows: rows.size }] } as unknown) as ReturnType<
            PgExecutor['execute']
          >;
        }

        if (sqlText.includes('WITH expired_batch') && sqlText.includes('FOR UPDATE SKIP LOCKED')) {
          const graceMs = Number(params[0]);
          const batchLimit = Number(params[1]);
          const cutoffMs = getNowMs() - graceMs;

          // Select up to batchLimit expired rows that are NOT currently locked by another worker
          const candidates = Array.from(rows.values())
            .filter((r) => r.expires_at.getTime() < cutoffMs && !lockedRowKeys.has(r.rate_key))
            .sort((a, b) => a.expires_at.getTime() - b.expires_at.getTime())
            .slice(0, batchLimit)
            .map((r) => r.rate_key);

          for (const key of candidates) {
            lockedRowKeys.add(key);
            txLockedKeys.add(key);
          }

          // Optional async yield to allow a second worker to overlap and test SKIP LOCKED
          if (options?.batchDelayMs && options.batchDelayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, options.batchDelayMs));
          }

          if (options?.onBeforeDelete) {
            options.onBeforeDelete(rows, candidates);
          }

          const deleteCutoffMs = getNowMs() - graceMs;
          const deletedKeys: Array<{ rate_key: string }> = [];
          for (const key of candidates) {
            const latest = rows.get(key);
            if (latest && latest.expires_at.getTime() < deleteCutoffMs) {
              rows.delete(key);
              deletedKeys.push({ rate_key: key });
            }
          }

          return ({ rows: deletedKeys } as unknown) as ReturnType<PgExecutor['execute']>;
        }

        throw new Error(`Unexpected cleanup simulator SQL: ${sqlText}`);
      },
      select: () => {
        throw new Error('select not expected');
      },
      insert: () => {
        throw new Error('insert not expected');
      },
      update: () => {
        throw new Error('update not expected');
      },
      delete: () => {
        throw new Error('delete not expected');
      },
      transaction: async () => {
        throw new Error('nested transaction not expected');
      },
    } as unknown as PgExecutor;

    return Object.assign(tx, {
      releaseLocks: () => {
        for (const k of txLockedKeys) {
          lockedRowKeys.delete(k);
        }
        txLockedKeys.clear();
      },
    });
  };

  const executor = {
    async execute(query: Parameters<PgExecutor['execute']>[0]) {
      const tx = createTxExecutor() as PgExecutor & { releaseLocks: () => void };
      try {
        return await tx.execute(query);
      } finally {
        tx.releaseLocks();
      }
    },
    select: () => {
      throw new Error('select not expected');
    },
    insert: () => {
      throw new Error('insert not expected');
    },
    update: () => {
      throw new Error('update not expected');
    },
    delete: () => {
      throw new Error('delete not expected');
    },
    transaction: (async (fn: (tx: PgExecutor) => Promise<unknown>) => {
      const tx = createTxExecutor() as PgExecutor & { releaseLocks: () => void };
      try {
        return await fn(tx);
      } finally {
        tx.releaseLocks();
      }
    }) as unknown as PgExecutor['transaction'],
  } as unknown as PgExecutor;

  const seedExpiredRows = (count: number, expiresOffsetMs: number, prefix = 'expired') => {
    const baseNow = getNowMs();
    for (let i = 0; i < count; i++) {
      const key = deriveRateLimitKey('login', `${prefix}-${i}@example.com`, TEST_HMAC_SECRET);
      const exp = new Date(baseNow + expiresOffsetMs - i);
      rows.set(key, {
        rate_key: key,
        scope: 'login',
        attempts: 1,
        window_reset_at: exp,
        blocked_until: null,
        expires_at: exp,
        updated_at: exp,
      });
    }
  };

  return {
    executor,
    rows,
    executedQueries,
    statementTimeoutsObserved,
    seedExpiredRows,
  };
}

describe('Stage 4B.14: PostgreSQL Cleanup Scheduler & Operational Reliability', () => {
  test('1. Cleanup saat tabel kosong -> 0 dihapus, 1 batch, metrik lengkap & statement_timeout 10s diterapkan', async () => {
    let nowMs = Date.UTC(2026, 10, 23, 18, 0, 0);
    const sim = createCleanupPgSimulator({ nowMs: () => nowMs });
    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger, logs } = createMemoryLogger();

    const scheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      now: () => {
        nowMs += 5;
        return nowMs;
      },
      logger,
      allowInTest: true,
    });

    const outcome = await scheduler.runOnce();
    assert.equal(outcome.status, 'completed');
    assert.equal(outcome.deletedCount, 0);
    assert.equal(outcome.batchesExecuted, 1);
    assert.equal(outcome.tableRows, 0);

    const metrics = scheduler.getMetricsSnapshot();
    assert.equal(metrics.cleanup_runs_total, 1);
    assert.equal(metrics.cleanup_deleted_rows_total, 0);
    assert.equal(metrics.cleanup_errors_total, 0);
    assert.ok(metrics.cleanup_duration_ms >= 0);
    assert.ok(metrics.cleanup_last_success_timestamp !== null);
    assert.equal(metrics.auth_rate_limits_table_rows, 0);

    // Verify transaction-local statement_timeout was set for both cleanup batch and row count
    assert.ok(sim.statementTimeoutsObserved.length >= 2);
    assert.ok(
      sim.statementTimeoutsObserved.every((t) => t === CLEANUP_DEFAULT_STATEMENT_TIMEOUT_MS)
    );
    assert.equal(logs.info.length, 1);
    assert.equal(logs.error.length, 0);
  });

  test('2. Cleanup saat terdapat record expired -> menghapus semua record melewati grace period & memperbarui metrik', async () => {
    const nowMs = Date.UTC(2026, 10, 23, 18, 10, 0);
    const sim = createCleanupPgSimulator({ nowMs: () => nowMs });
    // Expired 10 minutes ago (past 5m grace)
    sim.seedExpiredRows(45, -10 * 60 * 1000, 'old');
    // Still active (expires in +10m)
    sim.seedExpiredRows(5, +10 * 60 * 1000, 'active');

    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger } = createMemoryLogger();
    const scheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      now: () => nowMs,
      logger,
      allowInTest: true,
    });

    const outcome = await scheduler.runOnce();
    assert.equal(outcome.status, 'completed');
    assert.equal(outcome.deletedCount, 45);
    assert.equal(outcome.batchesExecuted, 1);
    assert.equal(outcome.tableRows, 5);
    assert.equal(sim.rows.size, 5);

    const metrics = scheduler.getMetricsSnapshot();
    assert.equal(metrics.cleanup_runs_total, 1);
    assert.equal(metrics.cleanup_deleted_rows_total, 45);
    assert.equal(metrics.auth_rate_limits_table_rows, 5);
  });

  test('3. Record dalam 5-minute retention grace tetap dipertahankan (tidak terhapus)', async () => {
    const nowMs = Date.UTC(2026, 10, 23, 18, 20, 0);
    const sim = createCleanupPgSimulator({ nowMs: () => nowMs });
    // Expired 4m 59s ago (inside 5m grace -> MUST survive)
    sim.seedExpiredRows(10, -(4 * 60 * 1000 + 59 * 1000), 'inside-grace');
    // Expired 5m 01s ago (outside 5m grace -> MUST be deleted)
    sim.seedExpiredRows(7, -(5 * 60 * 1000 + 1000), 'past-grace');

    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger } = createMemoryLogger();
    const scheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      now: () => nowMs,
      logger,
      allowInTest: true,
    });

    const outcome = await scheduler.runOnce();
    assert.equal(outcome.status, 'completed');
    assert.equal(outcome.deletedCount, 7);
    assert.equal(outcome.tableRows, 10);
    assert.equal(sim.rows.size, 10);
  });

  test('4. Batas batch size 500 baris diterapkan ketat (1.250 baris -> 3 batch: 500 + 500 + 250)', async () => {
    const nowMs = Date.UTC(2026, 10, 23, 18, 30, 0);
    const sim = createCleanupPgSimulator({ nowMs: () => nowMs });
    sim.seedExpiredRows(1250, -10 * 60 * 1000, 'batch-cap');

    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger } = createMemoryLogger();
    const scheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      batchSize: 5000, // Deliberately oversize -> must clamp to 500
      now: () => nowMs,
      logger,
      allowInTest: true,
    });

    const outcome = await scheduler.runOnce();
    assert.equal(outcome.status, 'completed');
    assert.equal(outcome.deletedCount, 1250);
    assert.equal(outcome.batchesExecuted, 3);
    assert.equal(sim.rows.size, 0);

    const deleteQueries = sim.executedQueries.filter((q) =>
      q.sqlText.includes('FOR UPDATE SKIP LOCKED')
    );
    assert.equal(deleteQueries.length, 3);
    for (const q of deleteQueries) {
      assert.equal(q.params[1], 500);
    }
  });

  test('5. Batas maksimal 20 batch per siklus diterapkan ketat (10.500 baris -> 10.000 dihapus di siklus 1, 500 sisanya di siklus 2)', async () => {
    const nowMs = Date.UTC(2026, 10, 23, 18, 40, 0);
    const sim = createCleanupPgSimulator({ nowMs: () => nowMs });
    sim.seedExpiredRows(10_500, -15 * 60 * 1000, 'max-batch');

    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger } = createMemoryLogger();
    const scheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      maxBatches: 99, // Deliberately oversize -> must clamp to 20
      now: () => nowMs,
      logger,
      allowInTest: true,
    });

    const cycle1 = await scheduler.runOnce();
    assert.equal(cycle1.status, 'completed');
    assert.equal(cycle1.batchesExecuted, 20);
    assert.equal(cycle1.deletedCount, 10_000);
    assert.equal(cycle1.tableRows, 500);
    assert.equal(sim.rows.size, 500);

    const cycle2 = await scheduler.runOnce();
    assert.equal(cycle2.status, 'completed');
    assert.equal(cycle2.batchesExecuted, 2); // 500 full batch + 0 confirming empty
    assert.equal(cycle2.deletedCount, 500);
    assert.equal(cycle2.tableRows, 0);
    assert.equal(sim.rows.size, 0);

    const metrics = scheduler.getMetricsSnapshot();
    assert.equal(metrics.cleanup_runs_total, 2);
    assert.equal(metrics.cleanup_deleted_rows_total, 10_500);
  });

  test('6. Concurrent cleanup workers (FOR UPDATE SKIP LOCKED) + single-flight guard dalam satu instance', async () => {
    const nowMs = Date.UTC(2026, 10, 23, 18, 50, 0);
    const sim = createCleanupPgSimulator({ nowMs: () => nowMs, batchDelayMs: 15 });
    sim.seedExpiredRows(1_200, -10 * 60 * 1000, 'multi-worker');

    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger } = createMemoryLogger();

    // Two distinct Cloud Run container instances running simultaneously against the same PG table
    const workerA = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      now: () => nowMs,
      logger,
      allowInTest: true,
    });
    const workerB = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      now: () => nowMs,
      logger,
      allowInTest: true,
    });

    // Also test single-flight overlap inside workerA
    const [resA1, resAOverlap, resB] = await Promise.all([
      workerA.runOnce(),
      workerA.runOnce(),
      workerB.runOnce(),
    ]);

    assert.equal(resAOverlap.status, 'skipped');
    assert.equal(resAOverlap.reason, 'in_flight');
    assert.equal(resA1.status, 'completed');
    assert.equal(resB.status, 'completed');

    // Combined deletions across both workers must equal exact total rows with zero double-deletes
    assert.equal((resA1.deletedCount ?? 0) + (resB.deletedCount ?? 0), 1_200);
    assert.ok((resA1.deletedCount ?? 0) > 0);
    assert.ok((resB.deletedCount ?? 0) > 0);
    assert.equal(sim.rows.size, 0);
  });

  test('7. Concurrent upsert saat cleanup berjalan: baris yang diperpanjang expires_at TIDAK terhapus', async () => {
    const nowMs = Date.UTC(2026, 10, 23, 19, 0, 0);
    const racedKey = deriveRateLimitKey('login', 'concurrent-upsert@example.com', TEST_HMAC_SECRET);

    const sim = createCleanupPgSimulator({
      nowMs: () => nowMs,
      onBeforeDelete: (rows, lockedKeys) => {
        if (lockedKeys.includes(racedKey)) {
          const r = rows.get(racedKey);
          if (r) {
            // Simulate concurrent login failure extending expires_at by +15 minutes
            r.expires_at = new Date(nowMs + 15 * 60 * 1000);
            r.attempts = 2;
          }
        }
      },
    });

    sim.seedExpiredRows(4, -10 * 60 * 1000, 'normal-exp');
    sim.rows.set(racedKey, {
      rate_key: racedKey,
      scope: 'login',
      attempts: 1,
      window_reset_at: new Date(nowMs - 10 * 60 * 1000),
      blocked_until: null,
      expires_at: new Date(nowMs - 10 * 60 * 1000),
      updated_at: new Date(nowMs - 10 * 60 * 1000),
    });

    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger } = createMemoryLogger();
    const scheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      now: () => nowMs,
      logger,
      allowInTest: true,
    });

    const outcome = await scheduler.runOnce();
    assert.equal(outcome.status, 'completed');
    assert.equal(outcome.deletedCount, 4);
    assert.equal(sim.rows.has(racedKey), true);
    assert.equal(sim.rows.size, 1);
  });

  test('8. PostgreSQL tidak tersedia: error terisolasi, metrik error bertambah, server tidak crash, log bebas PII/secret', async () => {
    const leakedKey = deriveRateLimitKey('login', 'admin.secret@codepath.id', TEST_HMAC_SECRET);
    const fakeSecretEnv = {
      AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET,
      DATABASE_URL: 'postgresql://neondb_owner:SuperSecretPass99@ep-test.neon.tech/neondb',
    };

    const failingExecutor = {
      execute: async () => {
        throw new Error('PG down');
      },
      select: () => {
        throw new Error('PG down');
      },
      insert: () => {
        throw new Error('PG down');
      },
      update: () => {
        throw new Error('PG down');
      },
      delete: () => {
        throw new Error('PG down');
      },
      transaction: async () => {
        throw new Error(
          `connection refused postgresql://neondb_owner:SuperSecretPass99@ep-test.neon.tech/neondb user=admin.secret@codepath.id ip=10.24.8.15 key=${leakedKey} secret=${TEST_HMAC_SECRET}`
        );
      },
    } as unknown as PgExecutor;

    const repo = new PostgresRateLimitRepository(failingExecutor, { env: fakeSecretEnv });
    const { logger, logs } = createMemoryLogger();
    const origConsoleError = console.error;
    const repoConsoleErrors: string[] = [];
    console.error = (...args: unknown[]) => {
      repoConsoleErrors.push(args.map(String).join(' '));
    };

    try {
      const scheduler = new RateLimitCleanupScheduler({
        getDriver: () => 'postgres',
        getRateLimitRepository: () => repo,
        env: fakeSecretEnv,
        logger,
        allowInTest: true,
      });

      // Must resolve cleanly without throwing unhandled rejection
      const outcome = await scheduler.runOnce();
      assert.equal(outcome.status, 'error');

      const metrics = scheduler.getMetricsSnapshot();
      assert.equal(metrics.cleanup_runs_total, 1);
      assert.equal(metrics.cleanup_errors_total, 1);
      assert.equal(metrics.cleanup_deleted_rows_total, 0);
      assert.equal(metrics.cleanup_last_success_timestamp, null);

      const allLogOutput = [...logs.error, ...repoConsoleErrors, outcome.sanitizedError ?? ''].join(
        '\n'
      );
      assert.ok(!allLogOutput.includes('SuperSecretPass99'), 'DB password must be redacted');
      assert.ok(!allLogOutput.includes('ep-test.neon.tech'), 'DB host/URI must be redacted');
      assert.ok(!allLogOutput.includes('admin.secret@codepath.id'), 'Email must be redacted');
      assert.ok(!allLogOutput.includes('10.24.8.15'), 'IP address must be redacted');
      assert.ok(!allLogOutput.includes(leakedKey), 'rate_key must be redacted');
      assert.ok(!allLogOutput.includes(TEST_HMAC_SECRET), 'HMAC secret must be redacted');
    } finally {
      console.error = origConsoleError;
    }
  });

  test('9. Driver JSON tidak pernah memulai atau mengeksekusi cleanup scheduler', async () => {
    let cleanupCalled = 0;
    const fakeRepo = {
      cleanupExpired: async () => {
        cleanupCalled += 1;
        return { deletedCount: 0, batchesExecuted: 0 };
      },
      countEntries: async () => 0,
    } as unknown as PostgresRateLimitRepository;

    const { logger, logs } = createMemoryLogger();
    const scheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'json',
      getRateLimitRepository: () => fakeRepo,
      logger,
      allowInTest: true,
    });

    assert.equal(scheduler.start(), false);
    assert.equal(scheduler.isRunning(), false);
    assert.equal(scheduler.hasPendingTimer(), false);

    const outcome = await scheduler.runOnce();
    assert.equal(outcome.status, 'skipped');
    assert.equal(outcome.reason, 'non_postgres_driver');
    assert.equal(cleanupCalled, 0);
    assert.equal(logs.info.length, 0);
    assert.equal(scheduler.getMetricsSnapshot().cleanup_runs_total, 0);
  });

  test('10. Graceful shutdown tidak terblokir (timer.unref(), stop() membersihkan timer & bounded wait saat DB lambat)', async () => {
    // Part A: Idle scheduled timer clears cleanly on stop() and computes jitter within bounds
    const jitterMin = computeJitteredDelayMs(1000, 0.2, () => 0);
    const jitterMax = computeJitteredDelayMs(1000, 0.2, () => 1);
    assert.equal(jitterMin, 800);
    assert.equal(jitterMax, 1200);

    const sim = createCleanupPgSimulator();
    const repo = new PostgresRateLimitRepository(sim.executor, {
      env: { AUTH_RATE_LIMIT_HMAC_SECRET: TEST_HMAC_SECRET },
    });
    const { logger } = createMemoryLogger();

    const idleScheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => repo,
      initialDelayMs: 60_000,
      intervalMs: 60_000,
      logger,
      allowInTest: true,
    });

    assert.equal(idleScheduler.start(), true);
    assert.equal(idleScheduler.isRunning(), true);
    assert.equal(idleScheduler.hasPendingTimer(), true);

    const stopStart = Date.now();
    await idleScheduler.stop();
    assert.equal(idleScheduler.isRunning(), false);
    assert.equal(idleScheduler.hasPendingTimer(), false);
    assert.ok(Date.now() - stopStart < 200, 'Idle stop() must resolve immediately');

    // Subsequent runOnce() after stop() is skipped
    const afterStop = await idleScheduler.runOnce();
    assert.equal(afterStop.status, 'skipped');
    assert.equal(afterStop.reason, 'stopped');

    // Part B: Hung DB query during in-flight cleanup does NOT block stop() past shutdownWaitMs
    const releaseRef: { fn?: () => void } = {};
    const hungRepo = {
      cleanupExpired: () =>
        new Promise((resolve) => {
          releaseRef.fn = () => resolve({ deletedCount: 0, batchesExecuted: 1 });
        }),
      countEntries: async () => 0,
    } as unknown as PostgresRateLimitRepository;

    const hungScheduler = new RateLimitCleanupScheduler({
      getDriver: () => 'postgres',
      getRateLimitRepository: () => hungRepo,
      shutdownWaitMs: 60,
      logger,
      allowInTest: true,
    });

    const inFlight = hungScheduler.runOnce();
    const hungStopStart = Date.now();
    await hungScheduler.stop();
    const elapsedMs = Date.now() - hungStopStart;
    assert.ok(elapsedMs < 500, `stop() must not hang on stuck DB query (took ${elapsedMs}ms)`);

    // Clean up unresolved promise so node:test exits cleanly
    releaseRef.fn?.();
    await inFlight;

    // Part C: Verify server.ts wires cleanupScheduler strictly for postgres & stops it in gracefulShutdown,
    // and exposes ZERO public diagnostic endpoints
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
    assert.match(serverSrc, /if\s*\(\s*driver\s*===\s*'postgres'\s*\)\s*\{\s*cleanupScheduler\.start\(\);/);
    assert.match(serverSrc, /cleanupScheduler\.stop\(\)/);
    assert.equal(/\/api\/.*cleanup|\/metrics|\/diagnostics/i.test(serverSrc), false);
  });
});
