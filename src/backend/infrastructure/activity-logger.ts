import type { AuditLog } from '../types';

export const AUTH_ACTIVITY_TYPES = [
  'REGISTER_SUCCESS',
  'REGISTER_FAILED',
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'LOGOUT',
] as const;

export type AuthActivityType = (typeof AUTH_ACTIVITY_TYPES)[number];
export type AuthActivityStatus = 'SUCCESS' | 'FAILED';

export type AuthActivityReason =
  | 'VALIDATION_ERROR'
  | 'DUPLICATE_EMAIL'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_INACTIVE'
  | 'ACCOUNT_LOCKED';

export interface UserActivityRecord {
  id: string;
  userId: string | null;
  userName: string | null;
  email: string | null;
  activity: AuthActivityType;
  status: AuthActivityStatus;
  ip: string | null;
  device: string;
  userAgent: string | null;
  reason?: string | null;
  createdAt: string;
}

export interface UserActivitySummary {
  totalRegisteredUsers: number;
  registrationsToday: number;
  successfulLoginsToday: number;
  failedLoginsToday: number;
}

export interface UserActivityQueryParams {
  search?: string;
  activity?: AuthActivityType;
  status?: AuthActivityStatus;
  dateFrom?: string;
  dateTo?: string;
  limit: number;
  offset: number;
}

export interface UserActivityQueryResult {
  items: UserActivityRecord[];
  total: number;
  summary: UserActivitySummary;
}

const AUTH_ACTIVITY_TYPE_SET = new Set<string>(AUTH_ACTIVITY_TYPES);
const VALID_REASON_SET = new Set<string>([
  'VALIDATION_ERROR',
  'DUPLICATE_EMAIL',
  'INVALID_CREDENTIALS',
  'ACCOUNT_INACTIVE',
  'ACCOUNT_LOCKED',
]);

export function isAuthActivityType(value: unknown): value is AuthActivityType {
  return typeof value === 'string' && AUTH_ACTIVITY_TYPE_SET.has(value);
}

export function isAuthActivityStatus(value: unknown): value is AuthActivityStatus {
  return value === 'SUCCESS' || value === 'FAILED';
}

export function deriveActivityStatus(activity: AuthActivityType): AuthActivityStatus {
  return activity === 'REGISTER_FAILED' || activity === 'LOGIN_FAILED' ? 'FAILED' : 'SUCCESS';
}

/**
 * Strips control characters (including CR/LF/NUL for log-injection safety),
 * trims whitespace, and clamps length.
 */
export function sanitizeActivityText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

export function sanitizeActivityEmail(value: unknown): string | null {
  const cleaned = sanitizeActivityText(value, 255);
  return cleaned ? cleaned.toLowerCase() : null;
}

export function sanitizeActivityIp(value: unknown): string | null {
  const cleaned = sanitizeActivityText(value, 64);
  if (!cleaned) return null;
  const normalized = cleaned.replace(/^::ffff:/i, '').trim();
  if (!normalized || normalized.toLowerCase() === 'unknown') return null;
  return normalized.length > 45 ? normalized.slice(0, 45) : normalized;
}

/**
 * Lightweight, ReDoS-safe User-Agent summary parser returning friendly labels
 * like "Chrome · Windows", "Safari · iPhone", or "Unknown Device".
 */
export function parseDeviceSummary(userAgent: string | null | undefined): string {
  const ua = sanitizeActivityText(userAgent, 256);
  if (!ua) return 'Unknown Device';

  let browser = 'Browser';
  if (ua.includes('Edg/') || ua.includes('Edge/')) {
    browser = 'Edge';
  } else if (ua.includes('OPR/') || ua.includes('Opera')) {
    browser = 'Opera';
  } else if (ua.includes('Firefox/')) {
    browser = 'Firefox';
  } else if (ua.includes('Chrome/') || ua.includes('CriOS/')) {
    browser = 'Chrome';
  } else if (ua.includes('Safari/')) {
    browser = 'Safari';
  } else if (/curl\//i.test(ua)) {
    browser = 'cURL';
  } else if (/node|undici|axios|postman/i.test(ua)) {
    browser = 'API Client';
  }

  let os = '';
  if (ua.includes('iPhone')) {
    os = 'iPhone';
  } else if (ua.includes('iPad')) {
    os = 'iPad';
  } else if (ua.includes('Android')) {
    os = 'Android';
  } else if (ua.includes('Windows')) {
    os = 'Windows';
  } else if (ua.includes('Macintosh') || ua.includes('Mac OS X')) {
    os = 'macOS';
  } else if (ua.includes('CrOS')) {
    os = 'ChromeOS';
  } else if (ua.includes('Linux')) {
    os = 'Linux';
  }

  if (browser === 'Browser' && !os) {
    return 'Unknown Device';
  }
  return os ? `${browser} · ${os}` : browser;
}

export interface BuildUserActivityInput {
  activity: AuthActivityType;
  userId?: string | null;
  userName?: string | null;
  email?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  reason?: AuthActivityReason;
}

/**
 * Strictly allowlists fields persisted to `audit_logs`.
 * Passwords, cookies, session tokens, verification tokens, and reset tokens
 * are never accepted or serialized.
 */
export function buildUserActivityAuditEntry(
  input: BuildUserActivityInput
): Omit<AuditLog, 'id' | 'createdAt'> {
  const status = deriveActivityStatus(input.activity);
  const safeUserId =
    typeof input.userId === 'string' && input.userId.trim() && input.userId !== 'system'
      ? sanitizeActivityText(input.userId, 64) ?? undefined
      : undefined;
  const safeEmail = sanitizeActivityEmail(input.email) ?? undefined;
  const safeName = sanitizeActivityText(input.userName, 120);
  const safeIp = sanitizeActivityIp(input.ip) ?? undefined;
  const safeUserAgent = sanitizeActivityText(input.userAgent, 256);
  const device = parseDeviceSummary(safeUserAgent);
  const safeReason =
    input.reason && VALID_REASON_SET.has(input.reason) ? input.reason : undefined;

  const details: Record<string, unknown> = {
    category: 'AUTH_ACTIVITY',
    status,
    userName: safeName,
    device,
    userAgent: safeUserAgent,
  };

  if (safeReason) {
    details.reason = safeReason;
  }

  return {
    userId: safeUserId,
    userEmail: safeEmail,
    action: input.activity,
    details,
    ip: safeIp,
  };
}

export function mapAuditLogToUserActivity(log: AuditLog): UserActivityRecord {
  const activity: AuthActivityType = isAuthActivityType(log.action)
    ? log.action
    : 'LOGIN_SUCCESS';
  const detailsObj =
    log.details && typeof log.details === 'object' && !Array.isArray(log.details)
      ? (log.details as Record<string, unknown>)
      : {};

  const status: AuthActivityStatus = isAuthActivityStatus(detailsObj.status)
    ? detailsObj.status
    : deriveActivityStatus(activity);

  const userName = sanitizeActivityText(detailsObj.userName, 120);
  const userAgent = sanitizeActivityText(detailsObj.userAgent, 256);
  const device =
    sanitizeActivityText(detailsObj.device, 80) || parseDeviceSummary(userAgent);
  const reason = sanitizeActivityText(detailsObj.reason, 64);

  return {
    id: log.id,
    userId: log.userId ?? null,
    userName,
    email: sanitizeActivityEmail(log.userEmail ?? log.targetEmail),
    activity,
    status,
    ip: sanitizeActivityIp(log.ip),
    device,
    userAgent,
    reason,
    createdAt: log.createdAt,
  };
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDateString(value: string): Date | null {
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function getDateRangeBoundsUtc(
  dateFrom?: string,
  dateTo?: string
): { start?: Date; endExclusive?: Date } {
  const start = dateFrom ? parseIsoDateString(dateFrom) ?? undefined : undefined;
  let endExclusive: Date | undefined;
  if (dateTo) {
    const endStart = parseIsoDateString(dateTo);
    if (endStart) {
      endExclusive = new Date(endStart.getTime() + 24 * 60 * 60 * 1000);
    }
  }
  return { start, endExclusive };
}

export function getStartOfTodayUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
