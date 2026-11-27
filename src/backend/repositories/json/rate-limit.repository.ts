import crypto from 'node:crypto';
import type { Database } from '../../db';
import {
  deriveRateLimitKeys,
  isFixedWindowRateLimitScope,
  resolveRateLimitHmacSecrets,
  type FixedWindowRateLimitScope,
  type RateLimitScope,
  type ResolvedRateLimitSecrets,
} from '../../infrastructure/rate-limit-key';
import type {
  FailedLoginRecordResult,
  FixedWindowConsumeOptions,
  FixedWindowConsumeResult,
  ForgotPasswordConsumeResult,
  IRateLimitRepository,
  LoginLockoutStatus,
  RateLimitCleanupResult,
  ResendVerificationConsumeResult,
} from '../interfaces';

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
export const LOGIN_MAX_FAILURES = 5;

export const FORGOT_PASSWORD_WINDOW_MS = 10 * 60 * 1000;
export const FORGOT_PASSWORD_MAX_ATTEMPTS = 3;

export const RESEND_VERIFICATION_COOLDOWN_MS = 2 * 60 * 1000;
export const RESEND_VERIFICATION_MAX_ATTEMPTS = 1;

export const CLEANUP_DEFAULT_RETENTION_GRACE_MS = 5 * 60 * 1000;
export const CLEANUP_MAX_BATCH_SIZE = 500;
export const CLEANUP_MAX_BATCHES_PER_CYCLE = 20;

interface JsonRateLimitRecord {
  rateKey: string;
  scope: RateLimitScope;
  attempts: number;
  windowResetAtMs: number;
  blockedUntilMs: number | null;
  expiresAtMs: number;
  updatedAtMs: number;
}

const EPHEMERAL_JSON_HMAC_SECRET = crypto.randomBytes(32).toString('hex');
const storeByDb = new WeakMap<object, Map<string, JsonRateLimitRecord>>();
const activeStores = new Set<Map<string, JsonRateLimitRecord>>();
const fallbackGlobalStore = new Map<string, JsonRateLimitRecord>();
activeStores.add(fallbackGlobalStore);

export function resetJsonRateLimiters(): void {
  for (const store of activeStores) {
    store.clear();
  }
}

export class JsonRateLimitRepository implements IRateLimitRepository {
  private readonly now: () => number;
  private readonly env?: NodeJS.ProcessEnv;

  constructor(
    private readonly getDb: () => Database,
    options?: {
      now?: () => number;
      env?: NodeJS.ProcessEnv;
    }
  ) {
    this.now = options?.now ?? (() => Date.now());
    this.env = options?.env;
  }

  private getStore(): Map<string, JsonRateLimitRecord> {
    try {
      const db = this.getDb() as unknown as object | undefined;
      if (db && typeof db === 'object') {
        let store = storeByDb.get(db);
        if (!store) {
          store = new Map<string, JsonRateLimitRecord>();
          storeByDb.set(db, store);
          activeStores.add(store);
        }
        return store;
      }
    } catch {
      // Fallback to module store if DB getter unavailable
    }
    return fallbackGlobalStore;
  }

  private resolveSecrets(): ResolvedRateLimitSecrets {
    return resolveRateLimitHmacSecrets({
      driver: 'json',
      env: this.env ?? process.env,
      ephemeralJsonSecret: EPHEMERAL_JSON_HMAC_SECRET,
    });
  }

  private consumePreviousRotationRecord(
    store: Map<string, JsonRateLimitRecord>,
    previousKey: string | undefined,
    nowMs: number,
    requireActiveWindow: boolean
  ): JsonRateLimitRecord | undefined {
    if (!previousKey) return undefined;
    const prev = store.get(previousKey);
    if (!prev) return undefined;
    store.delete(previousKey);
    const active = requireActiveWindow ? prev.windowResetAtMs > nowMs : prev.expiresAtMs > nowMs;
    return active ? prev : undefined;
  }

  async checkLoginLockout(email: string): Promise<LoginLockoutStatus> {
    const secrets = this.resolveSecrets();
    const { primaryKey, previousKey } = deriveRateLimitKeys('login', email, secrets);
    const store = this.getStore();
    const nowMs = this.now();

    let maxBlockedUntilMs: number | null = null;
    for (const key of previousKey ? [primaryKey, previousKey] : [primaryKey]) {
      const rec = store.get(key);
      if (rec && rec.blockedUntilMs !== null && rec.blockedUntilMs > nowMs) {
        if (maxBlockedUntilMs === null || rec.blockedUntilMs > maxBlockedUntilMs) {
          maxBlockedUntilMs = rec.blockedUntilMs;
        }
      }
    }

    if (maxBlockedUntilMs === null) {
      return { isLocked: false };
    }

    const remainingMs = maxBlockedUntilMs - nowMs;
    return {
      isLocked: true,
      remainingMinutes: Math.max(1, Math.ceil(remainingMs / 60000)),
      retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
    };
  }

  async recordFailedLogin(email: string): Promise<FailedLoginRecordResult> {
    const secrets = this.resolveSecrets();
    const { primaryKey, previousKey } = deriveRateLimitKeys('login', email, secrets);
    const store = this.getStore();
    const nowMs = this.now();

    const moved = this.consumePreviousRotationRecord(store, previousKey, nowMs, false);
    const existing = store.get(primaryKey);

    let next: JsonRateLimitRecord;
    if (!existing || existing.expiresAtMs <= nowMs) {
      if (moved) {
        const nextAttempts = moved.attempts + 1;
        const alreadyLocked = moved.blockedUntilMs !== null && moved.blockedUntilMs > nowMs;
        const blockedUntilMs = alreadyLocked
          ? moved.blockedUntilMs
          : nextAttempts >= LOGIN_MAX_FAILURES
            ? nowMs + LOGIN_LOCKOUT_MS
            : null;
        const expiresAtMs =
          blockedUntilMs !== null
            ? Math.max(moved.windowResetAtMs, blockedUntilMs)
            : moved.windowResetAtMs;
        next = {
          rateKey: primaryKey,
          scope: 'login',
          attempts: nextAttempts,
          windowResetAtMs: moved.windowResetAtMs,
          blockedUntilMs,
          expiresAtMs,
          updatedAtMs: nowMs,
        };
      } else {
        const windowResetAtMs = nowMs + LOGIN_WINDOW_MS;
        next = {
          rateKey: primaryKey,
          scope: 'login',
          attempts: 1,
          windowResetAtMs,
          blockedUntilMs: null,
          expiresAtMs: windowResetAtMs,
          updatedAtMs: nowMs,
        };
      }
    } else if (existing.blockedUntilMs !== null && existing.blockedUntilMs > nowMs) {
      next = {
        ...existing,
        attempts: existing.attempts + 1,
        updatedAtMs: nowMs,
      };
    } else {
      const nextAttempts = existing.attempts + 1;
      const blockedUntilMs =
        nextAttempts >= LOGIN_MAX_FAILURES ? nowMs + LOGIN_LOCKOUT_MS : null;
      const expiresAtMs =
        blockedUntilMs !== null
          ? Math.max(existing.windowResetAtMs, blockedUntilMs)
          : existing.windowResetAtMs;
      next = {
        ...existing,
        attempts: nextAttempts,
        blockedUntilMs,
        expiresAtMs,
        updatedAtMs: nowMs,
      };
    }

    store.set(primaryKey, next);
    return {
      attempts: next.attempts,
      isLocked: next.blockedUntilMs !== null && next.blockedUntilMs > nowMs,
      ...(next.blockedUntilMs !== null
        ? { blockedUntil: new Date(next.blockedUntilMs).toISOString() }
        : {}),
    };
  }

  async resetFailedLogin(email: string): Promise<void> {
    const secrets = this.resolveSecrets();
    const { primaryKey, previousKey } = deriveRateLimitKeys('login', email, secrets);
    const store = this.getStore();
    store.delete(primaryKey);
    if (previousKey) {
      store.delete(previousKey);
    }
  }

  async consumeFixedWindow(
    scope: FixedWindowRateLimitScope,
    identifier: string,
    options: FixedWindowConsumeOptions
  ): Promise<FixedWindowConsumeResult> {
    if (!isFixedWindowRateLimitScope(scope)) {
      throw new Error(`[RateLimit Security] Scope fixed-window tidak diizinkan: ${String(scope)}`);
    }
    const maxRequests = Math.floor(Number(options?.maxRequests));
    const windowMs = Math.floor(Number(options?.windowMs));
    if (!Number.isFinite(maxRequests) || maxRequests < 1) {
      throw new Error('[RateLimit Security] maxRequests harus bilangan bulat >= 1.');
    }
    if (!Number.isFinite(windowMs) || windowMs < 1000) {
      throw new Error('[RateLimit Security] windowMs harus bilangan bulat >= 1000.');
    }

    const secrets = this.resolveSecrets();
    const { primaryKey, previousKey } = deriveRateLimitKeys(scope, identifier, secrets);
    const store = this.getStore();
    const nowMs = this.now();
    const capPlusOne = maxRequests + 1;

    const moved = this.consumePreviousRotationRecord(store, previousKey, nowMs, true);
    const existing = store.get(primaryKey);

    let next: JsonRateLimitRecord;
    if (!existing || existing.windowResetAtMs <= nowMs) {
      if (moved) {
        const nextAttempts = Math.min(moved.attempts + 1, capPlusOne);
        next = {
          rateKey: primaryKey,
          scope,
          attempts: nextAttempts,
          windowResetAtMs: moved.windowResetAtMs,
          blockedUntilMs: null,
          expiresAtMs: moved.expiresAtMs,
          updatedAtMs: nowMs,
        };
      } else {
        const windowResetAtMs = nowMs + windowMs;
        next = {
          rateKey: primaryKey,
          scope,
          attempts: 1,
          windowResetAtMs,
          blockedUntilMs: null,
          expiresAtMs: windowResetAtMs,
          updatedAtMs: nowMs,
        };
      }
    } else {
      const nextAttempts = Math.min(existing.attempts + 1, capPlusOne);
      next = {
        ...existing,
        attempts: nextAttempts,
        // Never extend windowResetAtMs or expiresAtMs on rejected or retry requests
        updatedAtMs: nowMs,
      };
    }

    store.set(primaryKey, next);
    const allowed = next.attempts <= maxRequests;
    const remaining = allowed ? Math.max(0, maxRequests - next.attempts) : 0;
    const retryAfterSeconds = allowed
      ? undefined
      : Math.max(1, Math.ceil((next.windowResetAtMs - nowMs) / 1000));

    return {
      allowed,
      attempts: next.attempts,
      maxRequests,
      remaining,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      windowResetAt: new Date(next.windowResetAtMs).toISOString(),
    };
  }

  async consumeForgotPasswordAttempt(email: string): Promise<ForgotPasswordConsumeResult> {
    const res = await this.consumeFixedWindow('forgot_password', email, {
      maxRequests: FORGOT_PASSWORD_MAX_ATTEMPTS,
      windowMs: FORGOT_PASSWORD_WINDOW_MS,
    });
    return {
      allowed: res.allowed,
      attempts: res.attempts,
      ...(res.retryAfterSeconds !== undefined ? { retryAfterSeconds: res.retryAfterSeconds } : {}),
      windowResetAt: res.windowResetAt,
    };
  }

  async consumeResendVerificationCooldown(
    userId: string
  ): Promise<ResendVerificationConsumeResult> {
    const res = await this.consumeFixedWindow('resend_verification', userId, {
      maxRequests: RESEND_VERIFICATION_MAX_ATTEMPTS,
      windowMs: RESEND_VERIFICATION_COOLDOWN_MS,
    });
    return {
      allowed: res.allowed,
      ...(res.retryAfterSeconds !== undefined ? { waitSeconds: res.retryAfterSeconds } : {}),
      windowResetAt: res.windowResetAt,
    };
  }

  async cleanupExpired(options?: {
    retentionGraceMs?: number;
    batchSize?: number;
    maxBatches?: number;
    statementTimeoutMs?: number;
  }): Promise<RateLimitCleanupResult> {
    const retentionGraceMs = Math.max(
      0,
      Number.isFinite(options?.retentionGraceMs)
        ? Number(options?.retentionGraceMs)
        : CLEANUP_DEFAULT_RETENTION_GRACE_MS
    );
    const batchSize = Math.min(
      CLEANUP_MAX_BATCH_SIZE,
      Math.max(1, Math.floor(Number(options?.batchSize ?? CLEANUP_MAX_BATCH_SIZE)))
    );
    const maxBatches = Math.min(
      CLEANUP_MAX_BATCHES_PER_CYCLE,
      Math.max(1, Math.floor(Number(options?.maxBatches ?? CLEANUP_MAX_BATCHES_PER_CYCLE)))
    );

    const store = this.getStore();
    const cutoffMs = this.now() - retentionGraceMs;

    let deletedCount = 0;
    let batchesExecuted = 0;

    while (batchesExecuted < maxBatches) {
      const expiredEntries = Array.from(store.values())
        .filter((r) => r.expiresAtMs < cutoffMs)
        .sort((a, b) => a.expiresAtMs - b.expiresAtMs)
        .slice(0, batchSize);

      batchesExecuted += 1;
      for (const entry of expiredEntries) {
        const latest = store.get(entry.rateKey);
        if (latest && latest.expiresAtMs < cutoffMs) {
          store.delete(entry.rateKey);
          deletedCount += 1;
        }
      }

      if (expiredEntries.length < batchSize) {
        break;
      }
    }

    return { deletedCount, batchesExecuted };
  }

  async countEntries(): Promise<number> {
    return this.getStore().size;
  }
}
