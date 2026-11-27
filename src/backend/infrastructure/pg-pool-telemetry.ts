import type pg from 'pg';
import type { DatabaseDriver } from './repository-factory';
import { logPoolSaturation } from './structured-logger';

export const DEFAULT_POOL_TELEMETRY_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
export const DEFAULT_POOL_SATURATION_DEBOUNCE_MS = 60 * 1000; // 1 minute

export interface PoolLikeStats {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
  options?: { max?: number };
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
  off?: (event: string, listener: (...args: unknown[]) => void) => unknown;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface PgPoolTelemetrySnapshot {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
  maxConnections: number;
  saturated: boolean;
}

export interface PgPoolTelemetryOptions {
  getDriver: () => DatabaseDriver;
  getPool: () => PoolLikeStats | pg.Pool | null;
  getMaxConnections: () => number;
  intervalMs?: number;
  debounceMs?: number;
  env?: NodeJS.ProcessEnv;
  allowInTest?: boolean;
  now?: () => number;
  onSaturation?: (snapshot: PgPoolTelemetrySnapshot) => void;
}

/**
 * Lightweight, lifecycle-aware PostgreSQL connection pool telemetry.
 *
 * Uses a hybrid strategy:
 * - Event-driven check on `pool.on('acquire')` so sudden burst saturation (`waitingCount > 0`
 *   or `idleCount === 0 && totalCount >= max`) is detected immediately without waiting 5 minutes.
 * - Low-frequency 5-minute `.unref()`'d periodic check as a safety net for lingering saturation.
 * - Debounced logging (`debounceMs`, default 60s) to prevent log storms under sustained pressure.
 * - Strictly PG-only and never logs connection strings, hosts, credentials, SQL params, or PII.
 */
export class PgPoolTelemetry {
  private readonly getDriver: () => DatabaseDriver;
  private readonly getPool: () => PoolLikeStats | pg.Pool | null;
  private readonly getMaxConnections: () => number;
  private readonly intervalMs: number;
  private readonly debounceMs: number;
  private readonly env: NodeJS.ProcessEnv;
  private readonly allowInTest: boolean;
  private readonly now: () => number;
  private readonly onSaturation: (snapshot: PgPoolTelemetrySnapshot) => void;

  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private lastSaturationLogMs: number | null = null;
  private attachedPool: PoolLikeStats | null = null;
  private readonly acquireListener = () => {
    this.checkNow();
  };

  constructor(options: PgPoolTelemetryOptions) {
    this.getDriver = options.getDriver;
    this.getPool = options.getPool;
    this.getMaxConnections = options.getMaxConnections;
    this.intervalMs = Math.max(
      50,
      Math.floor(options.intervalMs ?? DEFAULT_POOL_TELEMETRY_INTERVAL_MS)
    );
    this.debounceMs = Math.max(
      0,
      Math.floor(options.debounceMs ?? DEFAULT_POOL_SATURATION_DEBOUNCE_MS)
    );
    this.env = options.env ?? process.env;
    this.allowInTest = options.allowInTest ?? false;
    this.now = options.now ?? (() => Date.now());
    this.onSaturation =
      options.onSaturation ??
      ((snap) =>
        logPoolSaturation({
          totalCount: snap.totalCount,
          idleCount: snap.idleCount,
          waitingCount: snap.waitingCount,
          maxConnections: snap.maxConnections,
          now: this.now,
        }));
  }

  public isRunning(): boolean {
    return this.running;
  }

  public hasActiveTimer(): boolean {
    return this.timer !== null;
  }

  public start(): boolean {
    if (this.running) {
      return true;
    }

    if (this.getDriver() !== 'postgres') {
      return false;
    }

    if (this.env.NODE_ENV === 'test' && !this.allowInTest) {
      return false;
    }

    this.running = true;
    this.attachAcquireListenerIfAvailable();

    const handle = setInterval(() => {
      if (!this.running) return;
      this.attachAcquireListenerIfAvailable();
      this.checkNow();
    }, this.intervalMs);

    if (typeof handle.unref === 'function') {
      handle.unref();
    }
    this.timer = handle;

    return true;
  }

  private attachAcquireListenerIfAvailable(): void {
    const pool = this.getPool() as PoolLikeStats | null;
    if (!pool || pool === this.attachedPool) {
      return;
    }
    this.detachAcquireListener();
    if (typeof pool.on === 'function') {
      pool.on('acquire', this.acquireListener);
      this.attachedPool = pool;
    }
  }

  private detachAcquireListener(): void {
    if (!this.attachedPool) return;
    const pool = this.attachedPool;
    this.attachedPool = null;
    if (typeof pool.off === 'function') {
      pool.off('acquire', this.acquireListener);
    } else if (typeof pool.removeListener === 'function') {
      pool.removeListener('acquire', this.acquireListener);
    }
  }

  public readSnapshot(): PgPoolTelemetrySnapshot | null {
    if (this.getDriver() !== 'postgres') {
      return null;
    }
    const pool = this.getPool() as PoolLikeStats | null;
    if (!pool) {
      return null;
    }

    const totalCount = Number.isFinite(pool.totalCount) ? Math.max(0, pool.totalCount) : 0;
    const idleCount = Number.isFinite(pool.idleCount) ? Math.max(0, pool.idleCount) : 0;
    const waitingCount = Number.isFinite(pool.waitingCount) ? Math.max(0, pool.waitingCount) : 0;
    const configuredMax = this.getMaxConnections();
    const poolOptMax = typeof pool.options?.max === 'number' ? pool.options.max : configuredMax;
    const maxConnections = Math.max(1, Math.floor(poolOptMax || configuredMax));

    const saturated =
      waitingCount > 0 || (idleCount === 0 && totalCount >= maxConnections);

    return {
      totalCount,
      idleCount,
      waitingCount,
      maxConnections,
      saturated,
    };
  }

  public checkNow(): { checked: boolean; saturated: boolean; logged: boolean } {
    const snapshot = this.readSnapshot();
    if (!snapshot) {
      return { checked: false, saturated: false, logged: false };
    }

    if (!snapshot.saturated) {
      return { checked: true, saturated: false, logged: false };
    }

    const nowMs = this.now();
    if (
      this.lastSaturationLogMs !== null &&
      nowMs - this.lastSaturationLogMs < this.debounceMs
    ) {
      return { checked: true, saturated: true, logged: false };
    }

    this.lastSaturationLogMs = nowMs;
    this.onSaturation(snapshot);
    return { checked: true, saturated: true, logged: true };
  }

  public stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.detachAcquireListener();
  }
}
