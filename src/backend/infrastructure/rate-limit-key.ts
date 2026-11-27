import crypto from 'node:crypto';
import { domainHttpError } from './error-classifier';

export type AuthAccountRateLimitScope =
  | 'login'
  | 'forgot_password'
  | 'resend_verification';

export type AuthIpRateLimitScope =
  | 'login_ip'
  | 'register_ip'
  | 'reset_password_ip'
  | 'token_validate_ip'
  | 'accept_invitation_ip';

export type FixedWindowRateLimitScope =
  | 'forgot_password'
  | 'resend_verification'
  | AuthIpRateLimitScope;

export type RateLimitScope = AuthAccountRateLimitScope | AuthIpRateLimitScope;

export const AUTH_IP_RATE_LIMIT_SCOPES: readonly AuthIpRateLimitScope[] = [
  'login_ip',
  'register_ip',
  'reset_password_ip',
  'token_validate_ip',
  'accept_invitation_ip',
] as const;

export const FIXED_WINDOW_RATE_LIMIT_SCOPES: readonly FixedWindowRateLimitScope[] = [
  'forgot_password',
  'resend_verification',
  ...AUTH_IP_RATE_LIMIT_SCOPES,
] as const;

export const ALL_RATE_LIMIT_SCOPES: readonly RateLimitScope[] = [
  'login',
  ...FIXED_WINDOW_RATE_LIMIT_SCOPES,
] as const;

const AUTH_IP_SCOPE_SET = new Set<string>(AUTH_IP_RATE_LIMIT_SCOPES);
const FIXED_WINDOW_SCOPE_SET = new Set<string>(FIXED_WINDOW_RATE_LIMIT_SCOPES);

export function isAuthIpRateLimitScope(scope: string): scope is AuthIpRateLimitScope {
  return AUTH_IP_SCOPE_SET.has(scope);
}

export function isFixedWindowRateLimitScope(scope: string): scope is FixedWindowRateLimitScope {
  return FIXED_WINDOW_SCOPE_SET.has(scope);
}

export const RATE_LIMIT_KEY_REGEX =
  /^(login|forgot_password|resend_verification|login_ip|register_ip|reset_password_ip|token_validate_ip|accept_invitation_ip):[0-9a-f]{64}$/;

export interface ResolvedRateLimitSecrets {
  primarySecret: string;
  previousSecret?: string;
}

export interface DerivedRateLimitKeys {
  scope: RateLimitScope;
  primaryKey: string;
  previousKey?: string;
}

const WEAK_PLACEHOLDER_PATTERNS = [
  /changeme/i,
  /replace[_-]?me/i,
  /placeholder/i,
  /my[_-]?secret/i,
  /your[_-]?secret/i,
  /default[_-]?secret/i,
  /example[_-]?secret/i,
];

function computeShannonEntropy(value: string): number {
  if (!value.length) return 0;
  const counts = new Map<string, number>();
  for (const ch of value) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  const len = value.length;
  for (const count of counts.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function isRepeatingPattern(value: string): boolean {
  for (let period = 1; period <= 8; period++) {
    if (period >= value.length) break;
    const chunk = value.slice(0, period);
    const repeated = chunk.repeat(Math.ceil(value.length / period)).slice(0, value.length);
    if (repeated === value) {
      return true;
    }
  }
  return false;
}

function isSequentialString(value: string): boolean {
  const lower = value.toLowerCase();
  const sequences = [
    '01234567890123456789',
    '98765432109876543210',
    'abcdefghijklmnopqrstuvwxyz',
    'zyxwvutsrqponmlkjihgfedcba',
  ];
  for (const seq of sequences) {
    if (seq.includes(lower)) {
      return true;
    }
    for (let i = 0; i <= seq.length - 10; i++) {
      if (lower.includes(seq.slice(i, i + 10))) {
        return true;
      }
    }
  }
  return false;
}

export function validateHmacSecret(
  secret: string | undefined | null,
  envVarName = 'AUTH_RATE_LIMIT_HMAC_SECRET'
): string {
  if (typeof secret !== 'string' || secret.length === 0 || secret.trim().length === 0) {
    throw new Error(
      `[RateLimit Security] ${envVarName} wajib dikonfigurasi dan tidak boleh kosong.`
    );
  }

  if (secret !== secret.trim()) {
    throw new Error(
      `[RateLimit Security] ${envVarName} tidak boleh diawali atau diakhiri spasi.`
    );
  }

  if (secret.length < 32) {
    throw new Error(
      `[RateLimit Security] ${envVarName} wajib memiliki panjang minimal 32 karakter.`
    );
  }

  for (const pattern of WEAK_PLACEHOLDER_PATTERNS) {
    if (pattern.test(secret)) {
      throw new Error(
        `[RateLimit Security] ${envVarName} tidak boleh menggunakan nilai placeholder atau default lemah.`
      );
    }
  }

  const distinctChars = new Set(secret).size;
  const entropy = computeShannonEntropy(secret);

  if (
    distinctChars < 8 ||
    entropy < 2.8 ||
    isRepeatingPattern(secret) ||
    isSequentialString(secret)
  ) {
    throw new Error(
      `[RateLimit Security] ${envVarName} harus memiliki entropi tinggi (bukan pola berulang atau berurutan).`
    );
  }

  return secret;
}

export function resolveRateLimitHmacSecrets(options: {
  driver: 'json' | 'postgres';
  env?: NodeJS.ProcessEnv;
  ephemeralJsonSecret?: string;
}): ResolvedRateLimitSecrets {
  const env = options.env ?? process.env;
  const rawPrimary = env.AUTH_RATE_LIMIT_HMAC_SECRET;
  const rawPrevious = env.AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS;

  let primarySecret: string;
  if (options.driver === 'postgres') {
    primarySecret = validateHmacSecret(rawPrimary, 'AUTH_RATE_LIMIT_HMAC_SECRET');
  } else {
    // In JSON mode, if AUTH_RATE_LIMIT_HMAC_SECRET is explicitly supplied, validate it strictly.
    // If omitted in local JSON preview/test before Secrets are configured, use a process-ephemeral CSPRNG key
    // (never unkeyed hash, never persisted on disk, never hardcoded literal).
    if (rawPrimary !== undefined && rawPrimary !== '') {
      primarySecret = validateHmacSecret(rawPrimary, 'AUTH_RATE_LIMIT_HMAC_SECRET');
    } else if (options.ephemeralJsonSecret) {
      primarySecret = validateHmacSecret(options.ephemeralJsonSecret, 'EPHEMERAL_JSON_HMAC_SECRET');
    } else {
      throw new Error(
        '[RateLimit Security] AUTH_RATE_LIMIT_HMAC_SECRET atau kunci CSPRNG proses tidak tersedia.'
      );
    }
  }

  let previousSecret: string | undefined;
  if (rawPrevious !== undefined && rawPrevious.trim() !== '') {
    previousSecret = validateHmacSecret(rawPrevious, 'AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS');
    if (previousSecret === primarySecret) {
      throw new Error(
        '[RateLimit Security] AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS tidak boleh sama dengan AUTH_RATE_LIMIT_HMAC_SECRET.'
      );
    }
  }

  return { primarySecret, previousSecret };
}

export function normalizeRateLimitIdentifier(scope: RateLimitScope, rawIdentifier: string): string {
  if (typeof rawIdentifier !== 'string') {
    throw domainHttpError(400, 'Identifier rate limit tidak valid.');
  }

  let normalized: string;
  if (scope === 'resend_verification') {
    normalized = rawIdentifier.trim();
  } else if (isAuthIpRateLimitScope(scope)) {
    normalized = rawIdentifier.trim().toLowerCase().replace(/^::ffff:/i, '');
  } else {
    normalized = rawIdentifier.trim().toLowerCase();
  }

  if (!normalized || /[\r\n\0]/.test(normalized)) {
    throw domainHttpError(400, 'Identifier rate limit tidak boleh kosong.');
  }

  return normalized;
}

export function isValidRateLimitKeyFormat(rateKey: string): boolean {
  return typeof rateKey === 'string' && RATE_LIMIT_KEY_REGEX.test(rateKey);
}

export function deriveRateLimitKey(
  scope: RateLimitScope,
  rawIdentifier: string,
  secret: string
): string {
  const validSecret = validateHmacSecret(secret, 'HMAC_SECRET');
  const normalizedIdentifier = normalizeRateLimitIdentifier(scope, rawIdentifier);
  const digest = crypto
    .createHmac('sha256', validSecret)
    .update(`${scope}:${normalizedIdentifier}`, 'utf8')
    .digest('hex');

  const rateKey = `${scope}:${digest}`;
  if (!isValidRateLimitKeyFormat(rateKey)) {
    throw new Error('[RateLimit Security] Format rate_key hasil derivasi tidak valid.');
  }
  return rateKey;
}

export function deriveRateLimitKeys(
  scope: RateLimitScope,
  rawIdentifier: string,
  secrets: ResolvedRateLimitSecrets
): DerivedRateLimitKeys {
  const primaryKey = deriveRateLimitKey(scope, rawIdentifier, secrets.primarySecret);
  const previousKey = secrets.previousSecret
    ? deriveRateLimitKey(scope, rawIdentifier, secrets.previousSecret)
    : undefined;

  return {
    scope,
    primaryKey,
    ...(previousKey && previousKey !== primaryKey ? { previousKey } : {}),
  };
}
