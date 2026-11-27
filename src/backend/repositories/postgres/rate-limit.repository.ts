import { sql } from 'drizzle-orm';
import { sanitizePostgresErrorMessage } from '../../../db';
import { AppError, rateLimitUnavailableError } from '../../infrastructure/error-classifier';
import {
  deriveRateLimitKeys,
  isFixedWindowRateLimitScope,
  resolveRateLimitHmacSecrets,
  type FixedWindowRateLimitScope,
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
import type { PgExecutor } from './mappers';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;

const FORGOT_PASSWORD_WINDOW_MS = 10 * 60 * 1000;
const FORGOT_PASSWORD_MAX_ATTEMPTS = 3;

const RESEND_VERIFICATION_COOLDOWN_MS = 2 * 60 * 1000;
const RESEND_VERIFICATION_MAX_ATTEMPTS = 1;

const CLEANUP_DEFAULT_RETENTION_GRACE_MS = 5 * 60 * 1000;
const CLEANUP_MAX_BATCH_SIZE = 500;
const CLEANUP_MAX_BATCHES_PER_CYCLE = 20;
export const CLEANUP_DEFAULT_STATEMENT_TIMEOUT_MS = 10_000;
const CLEANUP_MIN_STATEMENT_TIMEOUT_MS = 1_000;
const CLEANUP_MAX_STATEMENT_TIMEOUT_MS = 30_000;

function resolveStatementTimeoutMs(raw?: number): number {
  const candidate = Number.isFinite(raw) ? Math.floor(Number(raw)) : CLEANUP_DEFAULT_STATEMENT_TIMEOUT_MS;
  return Math.min(
    CLEANUP_MAX_STATEMENT_TIMEOUT_MS,
    Math.max(CLEANUP_MIN_STATEMENT_TIMEOUT_MS, candidate)
  );
}

export function sanitizeRateLimitErrorLog(err: unknown, extraSecrets: string[] = []): string {
  const base = sanitizePostgresErrorMessage(err);
  let cleaned = base
    .replace(
      /\b(login|forgot_password|resend_verification|login_ip|register_ip|reset_password_ip|token_validate_ip|accept_invitation_ip):[0-9a-f]{64}\b/gi,
      '$1:[REDACTED]'
    )
    .replace(/\b([a-z0-9_]+):[0-9a-f]{64}\b/gi, '$1:[REDACTED]')
    .replace(/\b[0-9a-f]{64}\b/gi, '[HEX64_REDACTED]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL_REDACTED]')
    .replace(/::ffff:(?:\d{1,3}\.){3}\d{1,3}\b/gi, '[IP_REDACTED]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP_REDACTED]')
    .replace(/\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b/gi, '[IP_REDACTED]')
    .replace(
      /(^|[\s([{"'=:,])((?:[0-9a-f]{1,4}:){0,6}:(?::?[0-9a-f]{1,4}){1,7}|(?:[0-9a-f]{1,4}:){1,7}:|::)(?=$|[\s)\]}"',;/%])/gi,
      '$1[IP_REDACTED]'
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(
      /\b(password|passwd|secret|token|authorization|cookie|api[_-]?key|session[_-]?id|identifier)\s*[:=]\s*[^\s,;]+/gi,
      '$1=[REDACTED]'
    );

  for (const secret of extraSecrets) {
    if (secret && secret.length >= 8 && cleaned.includes(secret)) {
      cleaned = cleaned.split(secret).join('[SECRET_REDACTED]');
    }
  }
  return cleaned;
}

function toMs(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  const parsed = new Date(String(value)).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export class PostgresRateLimitRepository implements IRateLimitRepository {
  private readonly env?: NodeJS.ProcessEnv;

  constructor(
    private readonly db: PgExecutor,
    options?: {
      env?: NodeJS.ProcessEnv;
      validateOnInit?: boolean;
    }
  ) {
    this.env = options?.env;
    if (options?.validateOnInit !== false) {
      // Fail-fast on initialization when PostgreSQL driver lacks a valid HMAC secret
      this.resolveSecrets();
    }
  }

  private resolveSecrets(): ResolvedRateLimitSecrets {
    return resolveRateLimitHmacSecrets({
      driver: 'postgres',
      env: this.env ?? process.env,
    });
  }

  private failClosed(err: unknown): never {
    if (err instanceof AppError && err.statusCode < 500) {
      throw err;
    }
    if (err instanceof AppError && err.appCode === 'RATE_LIMIT_UNAVAILABLE') {
      throw err;
    }
    console.error(
      '[PostgresRateLimitRepository] Fail-closed (503 RATE_LIMIT_UNAVAILABLE):',
      sanitizeRateLimitErrorLog(err)
    );
    throw rateLimitUnavailableError(undefined, err);
  }

  async checkLoginLockout(email: string): Promise<LoginLockoutStatus> {
    try {
      const secrets = this.resolveSecrets();
      const { primaryKey, previousKey } = deriveRateLimitKeys('login', email, secrets);

      const res = previousKey
        ? await this.db.execute(sql`
            SELECT
              MAX(blocked_until) AS max_blocked_until,
              (EXTRACT(EPOCH FROM NOW()) * 1000)::double precision AS server_now_ms
            FROM auth_rate_limits
            WHERE rate_key IN (${primaryKey}, ${previousKey})
              AND blocked_until IS NOT NULL
              AND blocked_until > NOW()
          `)
        : await this.db.execute(sql`
            SELECT
              MAX(blocked_until) AS max_blocked_until,
              (EXTRACT(EPOCH FROM NOW()) * 1000)::double precision AS server_now_ms
            FROM auth_rate_limits
            WHERE rate_key = ${primaryKey}
              AND blocked_until IS NOT NULL
              AND blocked_until > NOW()
          `);

      const row = res.rows?.[0] as
        | { max_blocked_until?: unknown; server_now_ms?: unknown }
        | undefined;

      if (!row || !row.max_blocked_until) {
        return { isLocked: false };
      }

      const blockedUntilMs = toMs(row.max_blocked_until);
      const serverNowMs = Number(row.server_now_ms) || Date.now();
      if (blockedUntilMs <= serverNowMs) {
        return { isLocked: false };
      }

      const remainingMs = blockedUntilMs - serverNowMs;
      return {
        isLocked: true,
        remainingMinutes: Math.max(1, Math.ceil(remainingMs / 60000)),
        retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
      };
    } catch (err) {
      this.failClosed(err);
    }
  }

  async recordFailedLogin(email: string): Promise<FailedLoginRecordResult> {
    try {
      const secrets = this.resolveSecrets();
      const { primaryKey, previousKey } = deriveRateLimitKeys('login', email, secrets);
      const prevKeyParam = previousKey ?? '';

      const res = await this.db.execute(sql`
        WITH moved AS (
          DELETE FROM auth_rate_limits
          WHERE ${prevKeyParam} <> ''
            AND rate_key = ${prevKeyParam}
            AND expires_at > NOW()
          RETURNING attempts, window_reset_at, blocked_until, expires_at
        ),
        seed AS (
          SELECT
            COALESCE((SELECT attempts FROM moved), 0) + 1 AS next_attempts,
            COALESCE(
              (SELECT window_reset_at FROM moved),
              NOW() + (${String(LOGIN_WINDOW_MS)} || ' milliseconds')::interval
            ) AS next_window_reset_at,
            CASE
              WHEN EXISTS (SELECT 1 FROM moved WHERE blocked_until IS NOT NULL AND blocked_until > NOW())
                THEN (SELECT blocked_until FROM moved LIMIT 1)
              WHEN COALESCE((SELECT attempts FROM moved), 0) + 1 >= ${LOGIN_MAX_FAILURES}
                THEN NOW() + (${String(LOGIN_LOCKOUT_MS)} || ' milliseconds')::interval
              ELSE NULL
            END AS next_blocked_until
        )
        INSERT INTO auth_rate_limits (
          rate_key,
          scope,
          attempts,
          window_reset_at,
          blocked_until,
          expires_at,
          updated_at
        )
        SELECT
          ${primaryKey},
          'login',
          seed.next_attempts,
          seed.next_window_reset_at,
          seed.next_blocked_until,
          CASE
            WHEN seed.next_blocked_until IS NOT NULL
              THEN GREATEST(seed.next_window_reset_at, seed.next_blocked_until)
            ELSE seed.next_window_reset_at
          END,
          NOW()
        FROM seed
        ON CONFLICT (rate_key) DO UPDATE SET
          attempts = CASE
            WHEN auth_rate_limits.expires_at <= NOW() THEN 1
            ELSE auth_rate_limits.attempts + 1
          END,
          window_reset_at = CASE
            WHEN auth_rate_limits.expires_at <= NOW()
              THEN NOW() + (${String(LOGIN_WINDOW_MS)} || ' milliseconds')::interval
            ELSE auth_rate_limits.window_reset_at
          END,
          blocked_until = CASE
            WHEN auth_rate_limits.expires_at <= NOW() THEN NULL
            WHEN auth_rate_limits.blocked_until IS NOT NULL AND auth_rate_limits.blocked_until > NOW()
              THEN auth_rate_limits.blocked_until
            WHEN auth_rate_limits.attempts + 1 >= ${LOGIN_MAX_FAILURES}
              THEN NOW() + (${String(LOGIN_LOCKOUT_MS)} || ' milliseconds')::interval
            ELSE NULL
          END,
          expires_at = CASE
            WHEN auth_rate_limits.expires_at <= NOW()
              THEN NOW() + (${String(LOGIN_WINDOW_MS)} || ' milliseconds')::interval
            WHEN auth_rate_limits.blocked_until IS NOT NULL AND auth_rate_limits.blocked_until > NOW()
              THEN auth_rate_limits.expires_at
            WHEN auth_rate_limits.attempts + 1 >= ${LOGIN_MAX_FAILURES}
              THEN GREATEST(
                auth_rate_limits.window_reset_at,
                NOW() + (${String(LOGIN_LOCKOUT_MS)} || ' milliseconds')::interval
              )
            ELSE auth_rate_limits.window_reset_at
          END,
          updated_at = NOW()
        RETURNING
          attempts,
          blocked_until,
          (blocked_until IS NOT NULL AND blocked_until > NOW()) AS is_locked
      `);

      const row = res.rows?.[0] as
        | { attempts?: unknown; blocked_until?: unknown; is_locked?: unknown }
        | undefined;
      if (!row) {
        throw new Error('Empty result from recordFailedLogin upsert.');
      }

      return {
        attempts: Number(row.attempts ?? 1),
        isLocked: Boolean(row.is_locked),
        ...(row.blocked_until ? { blockedUntil: new Date(toMs(row.blocked_until)).toISOString() } : {}),
      };
    } catch (err) {
      this.failClosed(err);
    }
  }

  async resetFailedLogin(email: string): Promise<void> {
    try {
      const secrets = this.resolveSecrets();
      const { primaryKey, previousKey } = deriveRateLimitKeys('login', email, secrets);

      if (previousKey) {
        await this.db.execute(sql`
          DELETE FROM auth_rate_limits
          WHERE rate_key IN (${primaryKey}, ${previousKey})
        `);
      } else {
        await this.db.execute(sql`
          DELETE FROM auth_rate_limits
          WHERE rate_key = ${primaryKey}
        `);
      }
    } catch (err) {
      this.failClosed(err);
    }
  }

  async consumeFixedWindow(
    scope: FixedWindowRateLimitScope,
    identifier: string,
    options: FixedWindowConsumeOptions
  ): Promise<FixedWindowConsumeResult> {
    try {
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
      const prevKeyParam = previousKey ?? '';
      const capPlusOne = maxRequests + 1;

      const res = await this.db.execute(sql`
        WITH moved AS (
          DELETE FROM auth_rate_limits
          WHERE ${prevKeyParam} <> ''
            AND rate_key = ${prevKeyParam}
            AND window_reset_at > NOW()
          RETURNING attempts, window_reset_at, expires_at
        ),
        seed AS (
          SELECT
            LEAST(COALESCE((SELECT attempts FROM moved), 0) + 1, ${capPlusOne}) AS next_attempts,
            COALESCE(
              (SELECT window_reset_at FROM moved),
              NOW() + (${String(windowMs)} || ' milliseconds')::interval
            ) AS next_window_reset_at,
            COALESCE(
              (SELECT expires_at FROM moved),
              NOW() + (${String(windowMs)} || ' milliseconds')::interval
            ) AS next_expires_at
        )
        INSERT INTO auth_rate_limits (
          rate_key,
          scope,
          attempts,
          window_reset_at,
          blocked_until,
          expires_at,
          updated_at
        )
        SELECT
          ${primaryKey},
          ${scope},
          seed.next_attempts,
          seed.next_window_reset_at,
          NULL,
          seed.next_expires_at,
          NOW()
        FROM seed
        ON CONFLICT (rate_key) DO UPDATE SET
          attempts = CASE
            WHEN auth_rate_limits.window_reset_at <= NOW() THEN 1
            ELSE LEAST(auth_rate_limits.attempts + 1, ${capPlusOne})
          END,
          window_reset_at = CASE
            WHEN auth_rate_limits.window_reset_at <= NOW()
              THEN NOW() + (${String(windowMs)} || ' milliseconds')::interval
            ELSE auth_rate_limits.window_reset_at
          END,
          expires_at = CASE
            WHEN auth_rate_limits.window_reset_at <= NOW()
              THEN NOW() + (${String(windowMs)} || ' milliseconds')::interval
            ELSE auth_rate_limits.expires_at
          END,
          blocked_until = NULL,
          updated_at = NOW()
        RETURNING
          (attempts <= ${maxRequests}) AS allowed,
          attempts,
          window_reset_at,
          (EXTRACT(EPOCH FROM NOW()) * 1000)::double precision AS server_now_ms
      `);

      const row = res.rows?.[0] as
        | {
            allowed?: unknown;
            attempts?: unknown;
            window_reset_at?: unknown;
            server_now_ms?: unknown;
          }
        | undefined;
      if (!row) {
        throw new Error(`Empty result from consumeFixedWindow(${scope}) upsert.`);
      }

      const allowed = Boolean(row.allowed);
      const attempts = Number(row.attempts ?? 1);
      const remaining = allowed ? Math.max(0, maxRequests - attempts) : 0;
      const windowResetAtMs = toMs(row.window_reset_at);
      const serverNowMs = Number(row.server_now_ms) || Date.now();
      const retryAfterSeconds = allowed
        ? undefined
        : Math.max(1, Math.ceil((windowResetAtMs - serverNowMs) / 1000));

      return {
        allowed,
        attempts,
        maxRequests,
        remaining,
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
        windowResetAt: new Date(windowResetAtMs).toISOString(),
      };
    } catch (err) {
      this.failClosed(err);
    }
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
    try {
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
      const statementTimeoutMs = resolveStatementTimeoutMs(options?.statementTimeoutMs);

      let deletedCount = 0;
      let batchesExecuted = 0;

      while (batchesExecuted < maxBatches) {
        // Wrap each batch in a short transaction with transaction-local statement_timeout
        // so timeouts never leak onto pooled PgBouncer/Neon connections.
        const res = await this.db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT set_config('statement_timeout', ${String(statementTimeoutMs)}, true)`
          );
          return tx.execute(sql`
            WITH expired_batch AS (
              SELECT rate_key
              FROM auth_rate_limits
              WHERE expires_at < NOW() - (${String(retentionGraceMs)} || ' milliseconds')::interval
              ORDER BY expires_at ASC
              LIMIT ${batchSize}
              FOR UPDATE SKIP LOCKED
            )
            DELETE FROM auth_rate_limits t
            USING expired_batch b
            WHERE t.rate_key = b.rate_key
              AND t.expires_at < NOW() - (${String(retentionGraceMs)} || ' milliseconds')::interval
            RETURNING t.rate_key
          `);
        });

        const batchDeleted = res.rows?.length ?? 0;
        batchesExecuted += 1;
        deletedCount += batchDeleted;

        if (batchDeleted < batchSize) {
          break;
        }
      }

      return { deletedCount, batchesExecuted };
    } catch (err) {
      this.failClosed(err);
    }
  }

  async countEntries(options?: { statementTimeoutMs?: number }): Promise<number> {
    try {
      const statementTimeoutMs = resolveStatementTimeoutMs(options?.statementTimeoutMs);
      const res = await this.db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('statement_timeout', ${String(statementTimeoutMs)}, true)`
        );
        return tx.execute(sql`SELECT COUNT(*)::int AS total_rows FROM auth_rate_limits`);
      });
      const row = res.rows?.[0] as { total_rows?: unknown } | undefined;
      const parsed = Number(row?.total_rows ?? 0);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch (err) {
      this.failClosed(err);
    }
  }
}
