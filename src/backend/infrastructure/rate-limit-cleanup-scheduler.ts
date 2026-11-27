import crypto from 'node:crypto';
import type { IRateLimitRepository, RateLimitCleanupResult } from '../repositories/interfaces';
import {
  CLEANUP_DEFAULT_STATEMENT_TIMEOUT_MS,
  sanitizeRateLimitErrorLog,
} from '../repositories/postgres/rate-limit.repository';
import type { DatabaseDriver } from './repository-factory';

export const DEFAULT_CLEANUP_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_CLEANUP_INITIAL_DELAY_MS = 60 * 1000; // 1 minute base startup delay
export const DEFAULT_CLEANUP_JITTER_RATIO = 0.2; // +/- 20% jitter to avoid multi-instance stampedes
export const DEFAULT_CLEANUP_RETENTION_GRACE_MS = 5 * 60 * 1000; // 5 minutes
export const DEFAULT_CLEANUP_BATCH_SIZE = 500;
export const DEFAULT_CLEANUP_MAX_BATCHES = 20;
export const DEFAULT_CLEANUP_SHUTDOWN_WAIT_MS = 3_000;

export interface RateLimitCleanupMetricsSnapshot {
  cleanup_runs_total: number;
  cleanup_deleted_rows_total: number;
  cleanup_duration_ms: number;
  cleanup_errors_total: number;
  cleanup_last_success_timestamp: string | null;
  auth_rate_limits_table_rows: number | null;
}

export interface RateLimitCleanupRunOutcome {
  status: 'completed' | 'skipped' | 'error';
  reason?: 'non_postgres_driver' | 'in_flight' | 'stopped';
  deletedCount?: number;
  batchesExecuted?: number;
  durationMs: number;
  tableRows?: number | null;
  sanitizedError?: string;
}

export interface RateLimitCleanupLogger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface RateLimitCleanupSchedulerOptions {
  getDriver: () => DatabaseDriver;
  getRateLimitRepository: () => IRateLimitRepository;
  intervalMs?: number;
  initialDelayMs?: number;
  jitterRatio?: number;
  retentionGraceMs?: number;
  batchSize?: number;
  maxBatches?: number;
  statementTimeoutMs?: number;
  shutdownWaitMs?: number;
  allowInTest?: boolean;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  random?: () => number;
  logger?: RateLimitCleanupLogger;
}

function defaultSecureRandom(): number {
  return crypto.randomInt(0, 1_000_000) / 1_000_000;
}

function collectRuntimeSensitiveSecrets(env: NodeJS.ProcessEnv): string[] {
  const keys = [
    'AUTH_RATE_LIMIT_HMAC_SECRET',
    'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS',
    'DATABASE_URL',
    'DATABASE_URL_DIRECT',
    'SMTP_PASS',
  ];
  const secrets: string[] = [];
  for (const key of keys) {
    const val = env[key]?.trim();
    if (val && val.length >= 8) {
      secrets.push(val);
    }
  }
  return secrets;
}

export function computeJitteredDelayMs(
  baseMs: number,
  jitterRatio: number,
  randomFn: () => number = defaultSecureRandom
): number {
  const safeBase = Math.max(10, Math.floor(baseMs));
  const clampedRatio = Math.min(0.5, Math.max(0, jitterRatio));
  if (clampedRatio === 0) {
    return safeBase;
  }
  const r = Math.min(1, Math.max(0, randomFn()));
  const offsetFactor = (r * 2 - 1) * clampedRatio; // [-clampedRatio, +clampedRatio]
  return Math.max(10, Math.round(safeBase * (1 + offsetFactor)));
}

/**
 * Hardened in-process PostgreSQL cleanup scheduler for `auth_rate_limits`.
 *
 * Operational invariants:
 * - Strictly PG-only: refuses to start or execute when active driver is `json`.
 * - Single-flight per instance: never overlaps concurrent runs within the same process.
 * - Multi-instance safe: relies on PostgreSQL `FOR UPDATE SKIP LOCKED`, 500-row batches,
 *   max 20 batches/cycle, transaction-local `statement_timeout`, and randomized jitter.
 * - Non-blocking shutdown: timers are `.unref()`'d and `stop()` clears pending timers
 *   immediately while bounding wait time on any in-flight DB call.
 * - Zero-PII / zero-secret observability: exposes internal metrics snapshot & sanitized logs only.
 */
export class RateLimitCleanupScheduler {
  private readonly getDriver: () => DatabaseDriver;
  private readonly getRateLimitRepository: () => IRateLimitRepository;
  private readonly intervalMs: number;
  private readonly initialDelayMs: number;
  private readonly jitterRatio: number;
  private readonly retentionGraceMs: number;
  private readonly batchSize: number;
  private readonly maxBatches: number;
  private readonly statementTimeoutMs: number;
  private readonly shutdownWaitMs: number;
  private readonly allowInTest: boolean;
  private readonly env: NodeJS.ProcessEnv;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly logger: RateLimitCleanupLogger;

  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private stopped = false;
  private inFlightPromise: Promise<RateLimitCleanupRunOutcome> | null = null;

  private metrics: RateLimitCleanupMetricsSnapshot = {
    cleanup_runs_total: 0,
    cleanup_deleted_rows_total: 0,
    cleanup_duration_ms: 0,
    cleanup_errors_total: 0,
    cleanup_last_success_timestamp: null,
    auth_rate_limits_table_rows: null,
  };

  constructor(options: RateLimitCleanupSchedulerOptions) {
    this.getDriver = options.getDriver;
    this.getRateLimitRepository = options.getRateLimitRepository;
    this.intervalMs = Math.max(10, Math.floor(options.intervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS));
    this.initialDelayMs = Math.max(
      10,
      Math.floor(options.initialDelayMs ?? DEFAULT_CLEANUP_INITIAL_DELAY_MS)
    );
    this.jitterRatio = Math.min(0.5, Math.max(0, options.jitterRatio ?? DEFAULT_CLEANUP_JITTER_RATIO));
    this.retentionGraceMs = Math.max(
      0,
      Math.floor(options.retentionGraceMs ?? DEFAULT_CLEANUP_RETENTION_GRACE_MS)
    );
    this.batchSize = Math.min(
      DEFAULT_CLEANUP_BATCH_SIZE,
      Math.max(1, Math.floor(options.batchSize ?? DEFAULT_CLEANUP_BATCH_SIZE))
    );
    this.maxBatches = Math.min(
      DEFAULT_CLEANUP_MAX_BATCHES,
      Math.max(1, Math.floor(options.maxBatches ?? DEFAULT_CLEANUP_MAX_BATCHES))
    );
    this.statementTimeoutMs = Math.floor(
      options.statementTimeoutMs ?? CLEANUP_DEFAULT_STATEMENT_TIMEOUT_MS
    );
    this.shutdownWaitMs = Math.max(
      50,
      Math.floor(options.shutdownWaitMs ?? DEFAULT_CLEANUP_SHUTDOWN_WAIT_MS)
    );
    this.allowInTest = options.allowInTest ?? false;
    this.env = options.env ?? process.env;
    this.now = options.now ?? (() => Date.now());
    this.random = options.random ?? defaultSecureRandom;
    this.logger = options.logger ?? {
      info: (msg) => console.info(msg),
      warn: (msg) => console.warn(msg),
      error: (msg) => console.error(msg),
    };
  }

  public isRunning(): boolean {
    return this.running;
  }

  public hasPendingTimer(): boolean {
    return this.timer !== null;
  }

  public getMetricsSnapshot(): RateLimitCleanupMetricsSnapshot {
    return { ...this.metrics };
  }

  public start(): boolean {
    if (this.running) {
      return true;
    }

    // Never run background cleanup scheduler when driver is not PostgreSQL
    if (this.getDriver() !== 'postgres') {
      return false;
    }

    // Never auto-start background timers under NODE_ENV=test unless explicitly requested
    if (this.env.NODE_ENV === 'test' && !this.allowInTest) {
      return false;
    }

    this.stopped = false;
    this.running = true;

    const firstDelay = computeJitteredDelayMs(this.initialDelayMs, this.jitterRatio, this.random);
    this.scheduleNextTick(firstDelay);

    this.logger.info(
      JSON.stringify({
        component: 'CodePathRateLimitCleanup',
        event: 'scheduler_started',
        interval_ms: this.intervalMs,
        initial_delay_ms: firstDelay,
        retention_grace_ms: this.retentionGraceMs,
        batch_size: this.batchSize,
        max_batches: this.maxBatches,
        statement_timeout_ms: this.statementTimeoutMs,
      })
    );

    return true;
  }

  private scheduleNextTick(delayMs: number): void {
    if (this.stopped || !this.running) {
      return;
    }
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    const handle = setTimeout(() => {
      this.timer = null;
      if (this.stopped || !this.running) {
        return;
      }
      void this.runOnce().finally(() => {
        if (!this.stopped && this.running) {
          const nextDelay = computeJitteredDelayMs(this.intervalMs, this.jitterRatio, this.random);
          this.scheduleNextTick(nextDelay);
        }
      });
    }, delayMs);

    // Ensure idle cleanup timer never prevents Node.js process exit
    if (typeof handle.unref === 'function') {
      handle.unref();
    }
    this.timer = handle;
  }

  public async runOnce(): Promise<RateLimitCleanupRunOutcome> {
    if (this.stopped) {
      return { status: 'skipped', reason: 'stopped', durationMs: 0 };
    }

    if (this.getDriver() !== 'postgres') {
      return { status: 'skipped', reason: 'non_postgres_driver', durationMs: 0 };
    }

    if (this.inFlightPromise) {
      return { status: 'skipped', reason: 'in_flight', durationMs: 0 };
    }

    const work = this.executeCycle();
    this.inFlightPromise = work;
    try {
      return await work;
    } finally {
      if (this.inFlightPromise === work) {
        this.inFlightPromise = null;
      }
    }
  }

  private async executeCycle(): Promise<RateLimitCleanupRunOutcome> {
    const startedAtMs = this.now();
    this.metrics.cleanup_runs_total += 1;

    try {
      const repo = this.getRateLimitRepository();
      const result: RateLimitCleanupResult = await repo.cleanupExpired({
        retentionGraceMs: this.retentionGraceMs,
        batchSize: this.batchSize,
        maxBatches: this.maxBatches,
        statementTimeoutMs: this.statementTimeoutMs,
      });

      let tableRows: number | null = this.metrics.auth_rate_limits_table_rows;
      try {
        tableRows = await repo.countEntries({
          statementTimeoutMs: this.statementTimeoutMs,
        });
      } catch (countErr) {
        // Row count metric failure should not discard a successful cleanup batch,
        // but we log it sanitized and keep the last known count (or null).
        const sanitizedCountErr = sanitizeRateLimitErrorLog(
          countErr,
          collectRuntimeSensitiveSecrets(this.env)
        );
        this.logger.warn(
          JSON.stringify({
            component: 'CodePathRateLimitCleanup',
            event: 'table_row_count_warning',
            error: sanitizedCountErr,
          })
        );
      }

      const finishedAtMs = this.now();
      const durationMs = Math.max(0, finishedAtMs - startedAtMs);

      this.metrics.cleanup_deleted_rows_total += result.deletedCount;
      this.metrics.cleanup_duration_ms = durationMs;
      this.metrics.cleanup_last_success_timestamp = new Date(finishedAtMs).toISOString();
      this.metrics.auth_rate_limits_table_rows = tableRows;

      this.logger.info(
        JSON.stringify({
          component: 'CodePathRateLimitCleanup',
          event: 'cleanup_completed',
          batch_deleted_rows: result.deletedCount,
          batches_executed: result.batchesExecuted,
          ...this.metrics,
        })
      );

      return {
        status: 'completed',
        deletedCount: result.deletedCount,
        batchesExecuted: result.batchesExecuted,
        durationMs,
        tableRows,
      };
    } catch (err) {
      const finishedAtMs = this.now();
      const durationMs = Math.max(0, finishedAtMs - startedAtMs);
      const sanitizedError = sanitizeRateLimitErrorLog(
        err,
        collectRuntimeSensitiveSecrets(this.env)
      );

      this.metrics.cleanup_errors_total += 1;
      this.metrics.cleanup_duration_ms = durationMs;

      this.logger.error(
        JSON.stringify({
          component: 'CodePathRateLimitCleanup',
          event: 'cleanup_failed',
          error: sanitizedError,
          ...this.metrics,
        })
      );

      return {
        status: 'error',
        durationMs,
        sanitizedError,
      };
    }
  }

  public async stop(): Promise<void> {
    this.stopped = true;
    this.running = false;

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    const pending = this.inFlightPromise;
    if (!pending) {
      return;
    }

    // Bounded wait so a hung DB query never blocks process shutdown
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const guardTimer = setTimeout(done, this.shutdownWaitMs);
      pending
        .catch(() => undefined)
        .finally(() => {
          clearTimeout(guardTimer);
          done();
        });
    });
  }
}

let activeCleanupScheduler: RateLimitCleanupScheduler | null = null;

export function createRateLimitCleanupScheduler(
  options: RateLimitCleanupSchedulerOptions
): RateLimitCleanupScheduler {
  activeCleanupScheduler = new RateLimitCleanupScheduler(options);
  return activeCleanupScheduler;
}

export function getActiveRateLimitCleanupScheduler(): RateLimitCleanupScheduler | null {
  return activeCleanupScheduler;
}
