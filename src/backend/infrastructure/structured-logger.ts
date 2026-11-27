export type StructuredLogSeverity = 'INFO' | 'WARNING' | 'ERROR';

export interface StructuredLogEntry {
  severity: StructuredLogSeverity;
  component: string;
  event: string;
  timestamp: string;
  [key: string]: unknown;
}

export type StructuredLogSink = (severity: StructuredLogSeverity, jsonLine: string) => void;

const defaultLogSink: StructuredLogSink = (severity, jsonLine) => {
  if (severity === 'ERROR') {
    console.error(jsonLine);
  } else if (severity === 'WARNING') {
    console.warn(jsonLine);
  } else {
    console.info(jsonLine);
  }
};

let activeLogSink: StructuredLogSink = defaultLogSink;

export function setStructuredLogSink(sink: StructuredLogSink | null): void {
  activeLogSink = sink ?? defaultLogSink;
}

export function resetStructuredLogSink(): void {
  activeLogSink = defaultLogSink;
}

export function emitStructuredLog(
  severity: StructuredLogSeverity,
  component: string,
  event: string,
  fields: Record<string, unknown> = {},
  now: () => number = () => Date.now()
): StructuredLogEntry {
  const entry: StructuredLogEntry = {
    severity,
    component,
    event,
    ...fields,
    timestamp: new Date(now()).toISOString(),
  };

  try {
    activeLogSink(severity, JSON.stringify(entry));
  } catch {
    // Never allow logging failures to crash request processing
  }

  return entry;
}

/**
 * Produces a safe, sanitized route identifier without query strings, fragments,
 * dynamic UUID/numeric/token segments, or control characters.
 */
export function sanitizeRouteIdentifier(rawPath: string | undefined): string {
  if (!rawPath || typeof rawPath !== 'string') {
    return '/unknown';
  }
  const withoutQuery = rawPath.split('?')[0].split('#')[0];
  const cleaned = withoutQuery
    .replace(/[\r\n\t\0]/g, '')
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:uuid')
    .replace(/\/[0-9a-f]{24,}(?=\/|$)/gi, '/:token')
    .replace(/\/\d+(?=\/|$)/g, '/:id')
    .slice(0, 120);

  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

export type CsrfRejectionReason =
  | 'empty_production_allowlist'
  | 'null_origin'
  | 'origin_not_allowed'
  | 'referer_not_allowed'
  | 'cross_site_fetch';

// Log-flood protection: per-key debounce/burst limiter so attack floods do not spam Cloud Logging
interface FloodWindowState {
  windowStartMs: number;
  emittedInWindow: number;
  suppressedInWindow: number;
}

const DEFAULT_FLOOD_WINDOW_MS = 60_000;
const DEFAULT_MAX_LOGS_PER_WINDOW = 20;
const MAX_FLOOD_BUCKETS = 200;

const floodStates = new Map<string, FloodWindowState>();

export function resetSecurityLogFloodState(): void {
  floodStates.clear();
}

function checkFloodGate(
  bucketKey: string,
  nowMs: number,
  windowMs = DEFAULT_FLOOD_WINDOW_MS,
  maxLogs = DEFAULT_MAX_LOGS_PER_WINDOW
): { allow: boolean; suppressedBefore: number } {
  if (floodStates.size >= MAX_FLOOD_BUCKETS && !floodStates.has(bucketKey)) {
    const oldest = floodStates.keys().next().value;
    if (oldest) floodStates.delete(oldest);
  }

  const state = floodStates.get(bucketKey);
  if (!state || nowMs - state.windowStartMs >= windowMs) {
    const prevSuppressed = state?.suppressedInWindow ?? 0;
    floodStates.set(bucketKey, {
      windowStartMs: nowMs,
      emittedInWindow: 1,
      suppressedInWindow: 0,
    });
    return { allow: true, suppressedBefore: prevSuppressed };
  }

  if (state.emittedInWindow < maxLogs) {
    state.emittedInWindow += 1;
    return { allow: true, suppressedBefore: 0 };
  }

  state.suppressedInWindow += 1;
  return { allow: false, suppressedBefore: 0 };
}

export function logCsrfRejected(input: {
  method?: string;
  route?: string;
  reason: CsrfRejectionReason;
  now?: () => number;
}): boolean {
  const nowFn = input.now ?? (() => Date.now());
  const method = (input.method || 'UNKNOWN').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12) || 'UNKNOWN';
  const route = sanitizeRouteIdentifier(input.route);
  const gate = checkFloodGate(`csrf:${input.reason}:${route}`, nowFn());
  if (!gate.allow) {
    return false;
  }

  emitStructuredLog(
    'WARNING',
    'CodePathSecurity',
    'csrf_rejected',
    {
      method,
      route,
      reason: input.reason,
      ...(gate.suppressedBefore > 0 ? { suppressed_in_previous_window: gate.suppressedBefore } : {}),
    },
    nowFn
  );
  return true;
}

export function logRateLimitBlocked(input: {
  scope: string;
  retryAfterSeconds: number;
  now?: () => number;
}): boolean {
  const nowFn = input.now ?? (() => Date.now());
  const safeScope =
    String(input.scope || 'unknown')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 40) || 'unknown';
  const retryAfterSeconds = Math.max(
    1,
    Number.isFinite(input.retryAfterSeconds) ? Math.ceil(input.retryAfterSeconds) : 1
  );

  const gate = checkFloodGate(`rl:${safeScope}`, nowFn());
  if (!gate.allow) {
    return false;
  }

  emitStructuredLog(
    'WARNING',
    'CodePathRateLimit',
    'rate_limit_blocked',
    {
      scope: safeScope,
      retry_after_seconds: retryAfterSeconds,
      ...(gate.suppressedBefore > 0 ? { suppressed_in_previous_window: gate.suppressedBefore } : {}),
    },
    nowFn
  );
  return true;
}

export function logPoolSaturation(input: {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
  maxConnections: number;
  now?: () => number;
}): void {
  emitStructuredLog(
    'WARNING',
    'CodePathPgPool',
    'pool_saturation',
    {
      total_count: Math.max(0, Math.floor(input.totalCount)),
      idle_count: Math.max(0, Math.floor(input.idleCount)),
      waiting_count: Math.max(0, Math.floor(input.waitingCount)),
      max_connections: Math.max(0, Math.floor(input.maxConnections)),
    },
    input.now
  );
}

export function logApiError(input: {
  method?: string;
  route?: string;
  statusCode: number;
  errorCode?: string;
  reason?: string;
  now?: () => number;
}): void {
  const method = (input.method || 'UNKNOWN').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12) || 'UNKNOWN';
  const route = sanitizeRouteIdentifier(input.route);
  const statusCode = Number.isFinite(input.statusCode) ? Math.floor(input.statusCode) : 500;
  const safeErrorCode = input.errorCode
    ? String(input.errorCode).replace(/[^A-Z0-9_]/gi, '').slice(0, 60)
    : undefined;
  const safeReason = input.reason
    ? String(input.reason).replace(/[\r\n\t\0]/g, ' ').trim().slice(0, 240)
    : undefined;

  emitStructuredLog(
    statusCode >= 500 ? 'ERROR' : 'WARNING',
    'CodePathApi',
    'api_request_error',
    {
      method,
      route,
      status_code: statusCode,
      ...(safeErrorCode ? { error_code: safeErrorCode } : {}),
      ...(safeReason ? { reason: safeReason } : {}),
    },
    input.now
  );
}
