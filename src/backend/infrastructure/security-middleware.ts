import type { NextFunction, Request, Response } from 'express';
import { logCsrfRejected } from './structured-logger';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const SESSION_COOKIE_NAME = 'codepath_session';

export function isHttpsRequest(req: Request): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  if (req.secure) return true;
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    const first = forwardedProto.split(',')[0].trim().toLowerCase();
    if (first === 'https') return true;
  }
  return false;
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

  if (isHttpsRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const isProd = process.env.NODE_ENV === 'production';
  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  const cspDirectives = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' ws: wss:",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "frame-src 'self' blob: data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
  next();
}

function isLocalhostHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '[::1]';
}

export function parseOrigin(
  rawUrl: string | undefined,
  options?: {
    requireHttps?: boolean;
    rejectLocalhost?: boolean;
    requireRootOriginOnly?: boolean;
  }
): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Explicitly reject wildcards anywhere in the origin string
  if (trimmed.includes('*')) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    if (options?.requireHttps) {
      if (parsed.protocol !== 'https:') return null;
    } else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || parsed.hostname.includes('*')) return null;
    if (options?.rejectLocalhost && isLocalhostHostname(parsed.hostname)) {
      return null;
    }
    if (options?.requireRootOriginOnly) {
      // Reject non-root path, query string, or fragment (allow single optional trailing slash only)
      if (parsed.search !== '' || parsed.hash !== '') return null;
      if (parsed.pathname !== '/' && parsed.pathname !== '') return null;
      // Reject raw trailing `?` or `#` that URL parser normalizes to empty string
      if (trimmed.includes('?') || trimmed.includes('#')) return null;
    }
    // `parsed.origin` automatically normalizes scheme, hostname, trailing slash, and default ports (:443/:80)
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Parses comma-separated `CSRF_ALLOWED_ORIGINS` strictly.
 * Every entry must be a pure origin URL (no wildcards, no credentials, no non-root path,
 * no query string, no fragment; HTTPS-only and non-localhost in production).
 */
export function parseCsrfAllowedOrigins(
  rawCsv: string | undefined,
  options?: { isProduction?: boolean }
): { validOrigins: Set<string>; rejectedCount: number } {
  const validOrigins = new Set<string>();
  let rejectedCount = 0;

  if (!rawCsv || typeof rawCsv !== 'string' || !rawCsv.trim()) {
    return { validOrigins, rejectedCount };
  }

  const isProd = options?.isProduction ?? process.env.NODE_ENV?.trim().toLowerCase() === 'production';
  const entries = rawCsv.split(',');

  for (const rawEntry of entries) {
    const trimmed = rawEntry.trim();
    if (!trimmed) {
      rejectedCount += 1;
      continue;
    }
    const normalized = parseOrigin(trimmed, {
      requireHttps: isProd,
      rejectLocalhost: isProd,
      requireRootOriginOnly: true,
    });
    if (normalized) {
      validOrigins.add(normalized);
    } else {
      rejectedCount += 1;
    }
  }

  return { validOrigins, rejectedCount };
}

/**
 * Parses a Vercel-injected bare hostname (e.g. `codepath.vercel.app`) into a strict HTTPS origin.
 * Rejects protocols, paths, wildcards, credentials, and localhost/loopback hosts.
 */
export function parseVercelHostOrigin(rawHost: string | undefined): string | null {
  if (!rawHost || typeof rawHost !== 'string') return null;
  const trimmed = rawHost.trim();
  if (!trimmed || /[\s/\\@*?#:]/u.test(trimmed)) {
    return null;
  }
  return parseOrigin(`https://${trimmed}`, {
    requireHttps: true,
    rejectLocalhost: true,
    requireRootOriginOnly: true,
  });
}

export function getAllowedOrigins(
  req?: Pick<Request, 'get'>,
  env: NodeJS.ProcessEnv = process.env
): Set<string> {
  const allowed = new Set<string>();
  const isProd = env.NODE_ENV?.trim().toLowerCase() === 'production';

  const envUrls = [env.PUBLIC_APP_URL, env.APP_URL];
  for (const raw of envUrls) {
    const origin = parseOrigin(raw, {
      requireHttps: isProd,
      rejectLocalhost: isProd,
    });
    if (origin) {
      allowed.add(origin);
    }
  }

  const { validOrigins } = parseCsrfAllowedOrigins(env.CSRF_ALLOWED_ORIGINS, {
    isProduction: isProd,
  });
  for (const origin of validOrigins) {
    allowed.add(origin);
  }

  // On Vercel deployments, trust platform-injected deployment/production host env vars
  // (server-side only, never request headers) normalized strictly as HTTPS root origins.
  if (env.VERCEL === '1') {
    const vercelHosts = [
      env.VERCEL_PROJECT_PRODUCTION_URL,
      env.VERCEL_URL,
      env.VERCEL_BRANCH_URL,
    ];
    for (const host of vercelHosts) {
      const origin = parseVercelHostOrigin(host);
      if (origin) {
        allowed.add(origin);
      }
    }
  }

  // In production, never trust X-Forwarded-Host or Host headers to synthesize origins.
  // If trusted environment origin sources yield zero valid HTTPS origins,
  // return an empty allowlist (fail-closed).
  if (isProd) {
    return allowed;
  }

  // In non-production environments (development/test), allow limited loopback origins
  // only when directly requested via Host header (never X-Forwarded-Host or arbitrary hosts).
  const directHost = typeof req?.get === 'function' ? req.get('host')?.trim().toLowerCase() : undefined;
  if (directHost && /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(directHost)) {
    allowed.add(`http://${directHost}`);
    allowed.add(`https://${directHost}`);
  }

  return allowed;
}

/**
 * Defense-in-depth CSRF protection for cookie-authenticated state-changing requests.
 * Rejects cross-origin/cross-site mutations carrying the session cookie with HTTP 403.
 */
export function csrfProtectionMiddleware(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return next();
  }

  const hasSessionCookie = Boolean(req.cookies?.[SESSION_COOKIE_NAME]);
  const hasBearerAuth =
    typeof req.headers.authorization === 'string' &&
    req.headers.authorization.startsWith('Bearer ');

  // Pure Bearer-token requests (no ambient cookie) are immune to classic CSRF
  if (!hasSessionCookie && hasBearerAuth) {
    return next();
  }

  // Always check browser-supplied Origin/Referer/Sec-Fetch-Site when cookie is present
  // (or on auth endpoints even before cookie is issued if cross-site Origin is explicitly sent)
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  const fetchSite =
    typeof req.headers['sec-fetch-site'] === 'string'
      ? req.headers['sec-fetch-site'].trim().toLowerCase()
      : '';

  const isProd = process.env.NODE_ENV?.trim().toLowerCase() === 'production';
  const allowedOrigins = getAllowedOrigins(req);
  const routeId = req.originalUrl || req.path || '/unknown';

  // Fail closed in production when no valid HTTPS trusted origin is configured
  if (isProd && allowedOrigins.size === 0 && (hasSessionCookie || originHeader || refererHeader || fetchSite)) {
    logCsrfRejected({ method, route: routeId, reason: 'empty_production_allowlist' });
    res.status(403).json({
      error: 'Permintaan lintas asal (CSRF) ditolak demi keamanan akun Anda.',
      code: 'CSRF_ORIGIN_REJECTED',
    });
    return;
  }

  if (!originHeader && !refererHeader && !fetchSite) {
    // Non-browser / server-to-server / CLI fetch without browser origin metadata
    return next();
  }

  if (originHeader) {
    if (originHeader.toLowerCase() === 'null') {
      logCsrfRejected({ method, route: routeId, reason: 'null_origin' });
      res.status(403).json({
        error: 'Permintaan lintas asal (CSRF) ditolak demi keamanan akun Anda.',
        code: 'CSRF_ORIGIN_REJECTED',
      });
      return;
    }
    const parsedOrigin = parseOrigin(originHeader, {
      requireHttps: isProd,
      requireRootOriginOnly: true,
    });
    if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
      logCsrfRejected({ method, route: routeId, reason: 'origin_not_allowed' });
      res.status(403).json({
        error: 'Permintaan lintas asal (CSRF) ditolak demi keamanan akun Anda.',
        code: 'CSRF_ORIGIN_REJECTED',
      });
      return;
    }
    return next();
  }

  if (refererHeader) {
    const parsedRefererOrigin = parseOrigin(refererHeader, { requireHttps: isProd });
    if (!parsedRefererOrigin || !allowedOrigins.has(parsedRefererOrigin)) {
      logCsrfRejected({ method, route: routeId, reason: 'referer_not_allowed' });
      res.status(403).json({
        error: 'Permintaan lintas asal (CSRF) ditolak demi keamanan akun Anda.',
        code: 'CSRF_ORIGIN_REJECTED',
      });
      return;
    }
    return next();
  }

  if (fetchSite === 'cross-site') {
    logCsrfRejected({ method, route: routeId, reason: 'cross_site_fetch' });
    res.status(403).json({
      error: 'Permintaan lintas situs (CSRF) ditolak demi keamanan akun Anda.',
      code: 'CSRF_ORIGIN_REJECTED',
    });
    return;
  }

  next();
}
