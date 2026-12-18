import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

const { Pool } = pg;

// Singleton pool instance for Node.js Express backend
let pool: pg.Pool | null = null;

/**
 * Determines whether the PostgreSQL connection string targets a local loopback host.
 */
function isLocalDatabaseHost(connectionString: string): boolean {
  try {
    const normalized = connectionString.includes('://')
      ? connectionString
      : `postgres://${connectionString}`;
    const hostname = new URL(normalized).hostname.toLowerCase();
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

/**
 * Removes SSL query parameters (sslmode, ssl, uselibpqcompat) from the connection string
 * so node-postgres (`pg`) does not overwrite the explicit `ssl` object configured via
 * `resolveSslConfig` (preventing `sslmode=require` from dropping `ca` / `rejectUnauthorized`
 * or `sslmode=no-verify` / `sslmode=disable` from bypassing TLS verification).
 */
export function sanitizeConnectionStringSslParams(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    parsed.searchParams.delete('sslmode');
    parsed.searchParams.delete('ssl');
    parsed.searchParams.delete('uselibpqcompat');
    return parsed.toString();
  } catch {
    return connectionString;
  }
}

/**
 * Resolves TLS/SSL configuration based on host and environment:
 * - Localhost / 127.0.0.1 / ::1: SSL disabled (`false`).
 * - All non-localhost connections (Neon development, staging, production):
 *   STRICT TLS certificate verification (`{ rejectUnauthorized: true }`) by default.
 * - Custom CA certificate: Supported via `DATABASE_CA_CERT` while keeping `rejectUnauthorized: true`.
 * - Development-only opt-in exception: `DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV=true` (disabled by default),
 *   strictly blocked when `NODE_ENV=production`, `NODE_ENV=staging`, or `isProduction=true`.
 */
export function resolveSslConfig(
  connectionString: string,
  isProduction = process.env.NODE_ENV?.toLowerCase() === 'production'
): boolean | { rejectUnauthorized: boolean; ca?: string } {
  if (isLocalDatabaseHost(connectionString)) {
    return false;
  }

  const nodeEnv = (process.env.NODE_ENV || 'development').toLowerCase();
  const effectiveIsProduction = isProduction || nodeEnv === 'production';
  const isStaging = nodeEnv === 'staging';

  // Opt-in development-only exception (disabled by default; NEVER allowed in production or staging)
  const allowUnauthorizedDev =
    !effectiveIsProduction &&
    !isStaging &&
    process.env.DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV === 'true';

  if (allowUnauthorizedDev) {
    return {
      rejectUnauthorized: false,
    };
  }

  // Default for ALL external PostgreSQL connections (Neon dev, staging, production):
  // Enforce strict TLS certificate verification
  const sslConfig: { rejectUnauthorized: true; ca?: string } = {
    rejectUnauthorized: true,
  };

  const customCa = process.env.DATABASE_CA_CERT?.trim();
  if (customCa) {
    sslConfig.ca = customCa.replace(/\\n/g, '\n');
  }

  return sslConfig;
}

export const PG_POOL_MAX_MIN = 2;
export const PG_POOL_MAX_LIMIT = 20;
export const PG_POOL_MAX_DEFAULT_PROD = 10;
export const PG_POOL_MAX_DEFAULT_DEV = 10;

// Singleton pool instance & idempotent closing guard for Node.js Express backend
let closingPoolPromise: Promise<void> | null = null;

/**
 * Strictly parses and validates `PG_POOL_MAX`.
 * - Empty / undefined -> safe default (10 in production, 10 in development).
 * - Non-empty -> must be an exact base-10 integer string within [2, 20].
 * - Rejects decimals, negative values, non-numeric text, or out-of-range numbers without silent coercion.
 */
export function resolvePgPoolMax(
  env: NodeJS.ProcessEnv = process.env,
  isProduction = env.NODE_ENV?.trim().toLowerCase() === 'production'
): number {
  const raw = env.PG_POOL_MAX;
  if (raw === undefined || raw.trim() === '') {
    return isProduction ? PG_POOL_MAX_DEFAULT_PROD : PG_POOL_MAX_DEFAULT_DEV;
  }

  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      `[Database Config Error] PG_POOL_MAX harus berupa bilangan bulat antara ${PG_POOL_MAX_MIN} dan ${PG_POOL_MAX_LIMIT}.`
    );
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < PG_POOL_MAX_MIN || parsed > PG_POOL_MAX_LIMIT) {
    throw new Error(
      `[Database Config Error] PG_POOL_MAX harus berada dalam rentang ${PG_POOL_MAX_MIN} hingga ${PG_POOL_MAX_LIMIT}.`
    );
  }

  return parsed;
}

export function createPoolConfig(
  connectionString: string,
  isProduction = process.env.NODE_ENV?.toLowerCase() === 'production',
  env: NodeJS.ProcessEnv = process.env
): pg.PoolConfig {
  const maxConnections = resolvePgPoolMax(env, isProduction);
  return {
    connectionString: sanitizeConnectionStringSslParams(connectionString),
    // Configurable connection pooling for Cloud Run & Express backend
    max: maxConnections,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    // Require strict TLS for hosted PostgreSQL (Neon, Cloud SQL, Supabase, AWS RDS)
    ssl: resolveSslConfig(connectionString, isProduction),
  };
}

export function sanitizePostgresErrorMessage(err: unknown): string {
  const redact = (value: string) =>
    value.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[REDACTED]');
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown database error');
  const cause = err instanceof Error ? (err as { cause?: unknown }).cause : undefined;
  if (cause) {
    const causeMsg = cause instanceof Error ? cause.message : String(cause);
    if (causeMsg && !raw.includes(causeMsg)) {
      return redact(`${raw} (${causeMsg})`);
    }
  }
  return redact(raw);
}

export function getActiveDatabasePool(): pg.Pool | null {
  return pool;
}

export function getDatabasePool(): pg.Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL?.trim();

    if (!connectionString) {
      throw new Error(
        '[Database Error] Variabel lingkungan DATABASE_URL belum dikonfigurasi. Harap tentukan connection string PostgreSQL.'
      );
    }

    const isProduction = process.env.NODE_ENV?.toLowerCase() === 'production';

    pool = new Pool(createPoolConfig(connectionString, isProduction, process.env));

    pool.on('error', (err) => {
      console.error('[PostgreSQL Pool Unexpected Error]:', sanitizePostgresErrorMessage(err));
    });
  }

  return pool;
}

export async function checkPostgresReadiness(timeoutMs = 2000): Promise<boolean> {
  let activePool = getActiveDatabasePool();
  if (!activePool && process.env.DATABASE_URL?.trim()) {
    try {
      activePool = getDatabasePool();
    } catch {
      return false;
    }
  }
  if (!activePool) {
    return false;
  }

  const boundedTimeoutMs = Math.min(2000, Math.max(100, Math.floor(timeoutMs)));
  let client: pg.PoolClient | null = null;
  try {
    client = await activePool.connect();
    await client.query('BEGIN READ ONLY');
    await client.query(`SELECT set_config('statement_timeout', $1, true)`, [String(boundedTimeoutMs)]);
    const res = await client.query('SELECT 1 AS ok');
    await client.query('COMMIT');
    return Number((res.rows?.[0] as { ok?: unknown } | undefined)?.ok) === 1;
  } catch {
    if (client) {
      await client.query('ROLLBACK').catch(() => undefined);
    }
    return false;
  } finally {
    client?.release();
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (closingPoolPromise) {
    return closingPoolPromise;
  }
  if (!pool) {
    return;
  }
  const current = pool;
  pool = null;
  closingPoolPromise = current
    .end()
    .catch((err) => {
      console.error('[PostgreSQL Pool Close Error]:', sanitizePostgresErrorMessage(err));
    })
    .finally(() => {
      closingPoolPromise = null;
    });
  return closingPoolPromise;
}

export function getDb() {
  const activePool = getDatabasePool();
  return drizzle(activePool, { schema });
}

// Export schema and drizzle client helper
export { schema };
export type AppDatabase = ReturnType<typeof getDb>;
