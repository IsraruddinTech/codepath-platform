import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { FixedWindowRateLimitScope, IRateLimitRepository } from '../repositories/interfaces';
import { sanitizeRateLimitErrorLog } from '../repositories/postgres/rate-limit.repository';
import { AppError } from './error-classifier';
import { logRateLimitBlocked } from './structured-logger';

interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

interface EndpointRateLimitOptions {
  scope: string;
  windowMs: number;
  maxRequests: number;
  message: string;
  keyExtractor?: (req: Request) => string;
}

export interface SharedEndpointRateLimitOptions {
  scope: FixedWindowRateLimitScope;
  windowMs: number;
  maxRequests: number;
  message: string;
  getRateLimitRepository: () => IRateLimitRepository;
  keyExtractor?: (req: Request) => string;
}

const MAX_BUCKETS = 10_000;
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32);

const buckets = new Map<string, RateLimitBucket>();

function getHmacKey(): Buffer | string {
  const configured = process.env.AUTH_RATE_LIMIT_HMAC_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

function hashScopedKey(scope: string, rawIdentifier: string): string {
  const normalized = rawIdentifier.trim().toLowerCase() || 'unknown';
  const digest = crypto
    .createHmac('sha256', getHmacKey())
    .update(`${scope}:${normalized}`)
    .digest('hex');
  return `${scope}:${digest}`;
}

/**
 * Extracts client IP strictly from Express `req.ip` (governed by `trust proxy`)
 * then `req.socket.remoteAddress`, with controlled fallback `'unknown'`.
 * Never reads raw leftmost `X-Forwarded-For` header directly (prevents client IP spoofing).
 */
export function extractClientIp(req: Request): string {
  if (typeof req.ip === 'string') {
    const trimmed = req.ip.trim();
    if (trimmed && !/[\r\n\0]/.test(trimmed)) {
      return trimmed;
    }
  }
  const remoteAddress = req.socket?.remoteAddress;
  if (typeof remoteAddress === 'string') {
    const trimmed = remoteAddress.trim();
    if (trimmed && !/[\r\n\0]/.test(trimmed)) {
      return trimmed;
    }
  }
  return 'unknown';
}

function pruneExpiredBuckets(nowMs: number): void {
  if (buckets.size < MAX_BUCKETS * 0.8) return;
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAtMs <= nowMs) {
      buckets.delete(key);
    }
  }
  // If still above capacity under sustained flood, evict oldest entries
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

export function resetEndpointRateLimiters(): void {
  buckets.clear();
}

/**
 * In-process fixed-window rate limiter retained intentionally for high-burst non-auth
 * endpoints (e.g., playground_eval_ip under Option C Hybrid architecture) to avoid
 * PostgreSQL write amplification.
 */
export function createEndpointRateLimiter(options: EndpointRateLimitOptions): RequestHandler {
  const { scope, windowMs, maxRequests, message, keyExtractor } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    const nowMs = Date.now();
    pruneExpiredBuckets(nowMs);

    const identifier = keyExtractor ? keyExtractor(req) : extractClientIp(req);
    const key = hashScopedKey(scope, identifier);
    const existing = buckets.get(key);

    if (!existing || existing.resetAtMs <= nowMs) {
      buckets.set(key, { count: 1, resetAtMs: nowMs + windowMs });
      return next();
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
      logRateLimitBlocked({ scope, retryAfterSeconds: retryAfterSec });
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message,
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSeconds: retryAfterSec,
      });
    }

    existing.count += 1;
    buckets.set(key, existing);
    return next();
  };
}

/**
 * Shared repository-backed fixed-window IP rate limiter for authentication endpoints.
 * Uses dependency-injected `IRateLimitRepository` (PostgreSQL in production / JSON in local mode).
 * Enforces strict fail-closed HTTP 503 (`RATE_LIMIT_UNAVAILABLE`) on storage or secret errors.
 */
export function createSharedEndpointRateLimiter(
  options: SharedEndpointRateLimitOptions
): RequestHandler {
  const { scope, windowMs, maxRequests, message, getRateLimitRepository, keyExtractor } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawIdentifier = keyExtractor ? keyExtractor(req) : extractClientIp(req);
      const identifier =
        typeof rawIdentifier === 'string' &&
        rawIdentifier.trim().length > 0 &&
        !/[\r\n\0]/.test(rawIdentifier)
          ? rawIdentifier.trim()
          : 'unknown';

      const repo = getRateLimitRepository();
      const result = await repo.consumeFixedWindow(scope, identifier, {
        maxRequests,
        windowMs,
      });

      if (!result.allowed) {
        const retryAfterSec = Math.max(1, Math.ceil(result.retryAfterSeconds ?? 1));
        logRateLimitBlocked({ scope, retryAfterSeconds: retryAfterSec });
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({
          error: message,
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfterSeconds: retryAfterSec,
        });
      }

      return next();
    } catch (err) {
      console.error(
        `[SharedEndpointRateLimiter] Fail-closed (503 RATE_LIMIT_UNAVAILABLE) scope=${scope}:`,
        sanitizeRateLimitErrorLog(err)
      );
      return res.status(503).json({
        error:
          err instanceof AppError && err.appCode === 'RATE_LIMIT_UNAVAILABLE'
            ? err.message
            : 'Layanan pembatasan akses autentikasi sementara tidak tersedia. Silakan coba lagi sebentar lagi.',
        code: 'RATE_LIMIT_UNAVAILABLE',
      });
    }
  };
}
