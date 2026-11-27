import { sql } from 'drizzle-orm';
import { getDb, sanitizePostgresErrorMessage } from '../../db';
import type { Database } from '../db';
import type { RepositoryBundle } from '../repositories/interfaces';
import { createJsonRepositoryBundle } from '../repositories/json';
import { createPostgresRepositoryBundle } from '../repositories/postgres';

export type DatabaseDriver = 'json' | 'postgres';

let warnedVercelJsonDriver = false;

export function getActiveDriver(env: NodeJS.ProcessEnv = process.env): DatabaseDriver {
  const explicitRaw = env.CODEPATH_DB_DRIVER?.trim().toLowerCase() || '';
  if (explicitRaw === '') {
    // On Vercel serverless, the local filesystem is read-only. If DATABASE_URL is configured
    // and CODEPATH_DB_DRIVER was omitted, select PostgreSQL automatically instead of crashing on EROFS.
    if (env.VERCEL === '1' && Boolean(env.DATABASE_URL?.trim())) {
      return 'postgres';
    }
    return 'json';
  }
  if (explicitRaw === 'json') {
    return 'json';
  }
  if (explicitRaw === 'postgres') {
    return 'postgres';
  }
  throw new Error(
    `[Repository Factory] Driver database '${explicitRaw}' tidak dikenal. Driver yang didukung: json, postgres.`
  );
}

let cachedBundle: RepositoryBundle | null = null;

export function createRepositories(customDb?: () => Database): RepositoryBundle {
  const driver = getActiveDriver();
  if (driver === 'postgres') {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl) {
      throw new Error(
        '[Repository Factory] CODEPATH_DB_DRIVER=postgres aktif tetapi DATABASE_URL tidak dikonfigurasi. Koneksi gagal tanpa fallback ke JSON.'
      );
    }
    try {
      return createPostgresRepositoryBundle(() => getDb());
    } catch (err) {
      throw new Error(
        `[Repository Factory] Gagal menginisialisasi PostgreSQL Repository Adapter: ${sanitizePostgresErrorMessage(err)}`
      );
    }
  }
  if (process.env.VERCEL === '1' && process.env.NODE_ENV === 'production' && !warnedVercelJsonDriver) {
    warnedVercelJsonDriver = true;
    console.error(
      '[Repository Factory] Vercel production berjalan dengan driver JSON (read-only filesystem). Setel CODEPATH_DB_DRIVER=postgres, DATABASE_URL, dan AUTH_RATE_LIMIT_HMAC_SECRET di Vercel Environment Variables.'
    );
  }
  return createJsonRepositoryBundle(customDb);
}

/**
 * Returns active RepositoryBundle configured by CODEPATH_DB_DRIVER.
 * Uses dynamic getters so test fixtures calling setActiveDatabase() work seamlessly in json mode
 * and Drizzle/Pool configuration applies when CODEPATH_DB_DRIVER=postgres.
 */
export function getRepositories(): RepositoryBundle {
  const driver = getActiveDriver();
  if (!cachedBundle || cachedBundle.driver !== driver) {
    cachedBundle = createRepositories();
  }
  return cachedBundle;
}

export function resetRepositoriesCache(): void {
  cachedBundle = null;
}

/**
 * Verifies active database driver readiness during Express server startup.
 * Fails fast without falling back to JSON when CODEPATH_DB_DRIVER=postgres cannot connect.
 */
export async function verifyRuntimeDatabaseStartup(): Promise<{ driver: DatabaseDriver }> {
  const bundle = getRepositories();
  if (bundle.driver === 'postgres') {
    try {
      await getDb().execute(sql`SELECT 1`);
    } catch (err) {
      throw new Error(
        `[PostgreSQL Startup Check Failed] Tidak dapat terhubung ke PostgreSQL tanpa fallback ke JSON: ${sanitizePostgresErrorMessage(err)}`
      );
    }
  } else {
    // Ensure JSON metadata is readable during JSON mode boot
    await bundle.curriculum.getLearningPaths(false);
  }
  return { driver: bundle.driver };
}

/**
 * Guards internal startup diagnostics so production never executes them automatically
 * unless explicitly opted in via CODEPATH_INTERNAL_READINESS=true.
 */
export function shouldRunInternalStartupDiagnostics(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (env.NODE_ENV === 'test') {
    return false;
  }
  if (env.NODE_ENV === 'production') {
    return env.CODEPATH_INTERNAL_READINESS === 'true';
  }
  return true;
}
