import type { Role, User } from '../types';

export interface ApiErrorShape {
  message?: string;
  status?: number;
  code?: string;
  retryAfterSeconds?: number;
}

export type AuthErrorCategory =
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'service_unavailable'
  | 'invalid_response'
  | 'network'
  | 'validation'
  | 'unknown';

export interface MappedAuthError {
  message: string;
  isEmailNotVerified: boolean;
  isRateLimited: boolean;
  isServiceUnavailable: boolean;
  retryAfterSeconds?: number;
  category?: AuthErrorCategory;
}

export function isValidUserRole(value: unknown): value is Role {
  return value === 'STUDENT' || value === 'ADMIN' || value === 'SUPER_ADMIN';
}

export function isAdminRole(role: unknown): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function isSuperAdminRole(role: unknown): boolean {
  return role === 'SUPER_ADMIN';
}

export type PostAuthRedirectView = 'admin' | 'dashboard' | 'landing';

export function getPostAuthRedirectView(
  user: Pick<User, 'role'> | null | undefined
): PostAuthRedirectView {
  if (!user || !isValidUserRole(user.role)) {
    return 'landing';
  }
  return isAdminRole(user.role) ? 'admin' : 'dashboard';
}

const PROTECTED_APP_VIEWS = new Set(['dashboard', 'admin', 'profile', 'companion']);

export function isProtectedView(view: string): boolean {
  return PROTECTED_APP_VIEWS.has(view);
}

export function getRoleDisplayLabel(role: unknown): string {
  if (role === 'SUPER_ADMIN') return 'Super Admin';
  if (role === 'ADMIN') return 'Admin';
  return 'Siswa';
}

function normalizeCandidateUser(candidate: unknown): User | null {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return null;
  }

  const record = candidate as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const email = typeof record.email === 'string' ? record.email.trim().toLowerCase() : '';
  const role = record.role;

  if (!id || !email || !isValidUserRole(role)) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const normalized: User = {
    id,
    name:
      typeof record.name === 'string' && record.name.trim().length > 0
        ? record.name.trim()
        : 'Pengguna CodePath',
    email,
    role,
    status: record.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    emailVerified: Boolean(record.emailVerified),
    createdAt: typeof record.createdAt === 'string' && record.createdAt ? record.createdAt : nowIso,
    updatedAt: typeof record.updatedAt === 'string' && record.updatedAt ? record.updatedAt : nowIso,
  };

  if (typeof record.lastLoginAt === 'string' && record.lastLoginAt) {
    normalized.lastLoginAt = record.lastLoginAt;
  }

  return normalized;
}

/**
 * Extracts and validates a normalized User from auth API payloads.
 * Supports `{ user }`, `{ data: { user } }`, or a direct User object.
 * Never returns `undefined` or an incomplete object missing `role`.
 */
export function extractValidAuthUser(payload: unknown): User | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const record = payload as Record<string, unknown>;

  if ('user' in record) {
    return normalizeCandidateUser(record.user);
  }

  if (record.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
    const nested = record.data as Record<string, unknown>;
    if ('user' in nested) {
      return normalizeCandidateUser(nested.user);
    }
    const directNested = normalizeCandidateUser(nested);
    if (directNested) return directNested;
  }

  return normalizeCandidateUser(record);
}

export function isTechnicalRuntimeErrorMessage(message: string): boolean {
  const lower = message.trim().toLowerCase();
  if (!lower) return false;
  return (
    lower.includes('cannot read properties of') ||
    lower.includes('cannot read property') ||
    lower.includes('is not a function') ||
    lower.includes('undefined is not an object') ||
    lower.includes('null is not an object') ||
    lower.includes('unexpected token') ||
    lower.includes('json.parse') ||
    lower.includes('typeerror:') ||
    lower.includes('referenceerror:') ||
    lower.includes('syntaxerror:') ||
    lower.includes('failed to fetch') ||
    lower.includes('fetch failed') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('<!doctype') ||
    lower.includes('<html') ||
    lower.includes('pg check') ||
    lower.includes('check constraint') ||
    lower.includes('postgres') ||
    lower.includes('sqlstate') ||
    lower.includes('relation "')
  );
}

export function parseRetryAfterSeconds(headerValue: string | null | undefined): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;

  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return Number.isFinite(secs) && secs > 0 ? secs : undefined;
  }

  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const diffSeconds = Math.ceil((parsedDate - Date.now()) / 1000);
    return diffSeconds > 0 ? diffSeconds : undefined;
  }

  return undefined;
}

export function validateEmailFormat(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function validateRegisterInput(input: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  agreeTerms: boolean;
}): string | null {
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    return 'Nama lengkap minimal terdiri dari 2 karakter.';
  }
  if (trimmedName.length > 100) {
    return 'Nama lengkap maksimal 100 karakter.';
  }
  if (!validateEmailFormat(input.email)) {
    return 'Harap masukkan alamat email yang valid.';
  }
  if (input.password.length < 8) {
    return 'Kata sandi minimal harus 8 karakter.';
  }
  if (input.password.length > 128) {
    return 'Kata sandi maksimal 128 karakter.';
  }
  if (input.password !== input.confirmPassword) {
    return 'Konfirmasi kata sandi tidak cocok.';
  }
  if (!input.agreeTerms) {
    return 'Anda harus menyetujui Ketentuan Penggunaan CodePath untuk mendaftar.';
  }
  return null;
}

export function extractVerificationToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (trimmed.includes('token=')) {
    try {
      const queryIdx = trimmed.indexOf('?');
      const search = queryIdx > -1 ? trimmed.substring(queryIdx) : `?${trimmed}`;
      const params = new URLSearchParams(search);
      const extracted = params.get('token');
      if (extracted) return extracted.trim();
    } catch {
      // Fallback to raw trimmed string
    }
  }

  const pathMatch = trimmed.match(/\/verify-email\/([a-zA-Z0-9_-]+)/);
  if (pathMatch && pathMatch[1]) {
    return pathMatch[1].trim();
  }

  return trimmed;
}

export function formatCooldownDuration(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  if (safe >= 60) {
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    return rem > 0 ? `${mins} menit ${rem} detik` : `${mins} menit`;
  }
  return `${safe} detik`;
}

export function scrubAuthTokenFromUrl(currentHref: string): string | null {
  try {
    const url = new URL(currentHref);
    let changed = false;

    if (url.searchParams.has('token')) {
      url.searchParams.delete('token');
      changed = true;
    }

    if (/^\/(verify-email|reset-password)\/[^/]+/.test(url.pathname)) {
      const basePath = url.pathname.startsWith('/verify-email/') ? '/verify-email' : '/reset-password';
      url.pathname = basePath;
      changed = true;
    }

    return changed ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch {
    return null;
  }
}

export function mapAuthErrorMessage(
  err: unknown,
  context: 'login' | 'register' | 'forgot' | 'resend' | 'verify' | 'reset'
): MappedAuthError {
  const shape = (err && typeof err === 'object' ? err : {}) as ApiErrorShape;
  const status = typeof shape.status === 'number' ? shape.status : undefined;
  const code = typeof shape.code === 'string' ? shape.code : undefined;
  const retryAfterSeconds =
    typeof shape.retryAfterSeconds === 'number' && shape.retryAfterSeconds > 0
      ? shape.retryAfterSeconds
      : undefined;
  const rawMessage = typeof shape.message === 'string' ? shape.message.trim() : '';

  const safeRawMessage =
    rawMessage && !isTechnicalRuntimeErrorMessage(rawMessage) ? rawMessage : '';

  // Network / connectivity failure (status 0, NETWORK_ERROR, or raw fetch rejection)
  if (
    status === 0 ||
    code === 'NETWORK_ERROR' ||
    rawMessage.toLowerCase().includes('failed to fetch') ||
    rawMessage.toLowerCase().includes('fetch failed') ||
    rawMessage.toLowerCase().includes('networkerror') ||
    rawMessage.toLowerCase().includes('load failed')
  ) {
    return {
      message: 'Server tidak dapat dijangkau. Periksa koneksi internet Anda lalu coba lagi.',
      isEmailNotVerified: false,
      isRateLimited: false,
      isServiceUnavailable: true,
      category: 'network',
    };
  }

  if (status === 403 && code === 'EMAIL_NOT_VERIFIED') {
    return {
      message:
        safeRawMessage ||
        'Email akun Anda belum diverifikasi. Silakan periksa kotak masuk atau kirim ulang tautan verifikasi.',
      isEmailNotVerified: true,
      isRateLimited: false,
      isServiceUnavailable: false,
      category: 'forbidden',
    };
  }

  if (status === 429 || code === 'RATE_LIMIT_EXCEEDED' || code === 'TOO_MANY_REQUESTS') {
    const waitText = retryAfterSeconds
      ? ` Silakan coba lagi dalam ${formatCooldownDuration(retryAfterSeconds)}.`
      : ' Silakan tunggu beberapa saat sebelum mencoba kembali.';
    return {
      message: safeRawMessage
        ? safeRawMessage.includes('detik') || safeRawMessage.includes('menit')
          ? safeRawMessage
          : `${safeRawMessage}${waitText}`
        : `Terlalu banyak percobaan login.${waitText}`,
      isEmailNotVerified: false,
      isRateLimited: true,
      isServiceUnavailable: false,
      retryAfterSeconds,
      category: 'rate_limited',
    };
  }

  // 503 Service Unavailable (including fail-closed RATE_LIMIT_UNAVAILABLE / DATABASE_UNAVAILABLE
  // and reverse-proxy 503 warmup interception) — must NEVER be misclassified as INVALID_SERVER_RESPONSE.
  if (
    status === 503 ||
    code === 'SMTP_NOT_CONFIGURED' ||
    code === 'RATE_LIMIT_UNAVAILABLE' ||
    code === 'SERVICE_UNAVAILABLE' ||
    code === 'PROXY_UPSTREAM_UNAVAILABLE' ||
    code === 'DATABASE_UNAVAILABLE' ||
    code === 'SOURCE_FROZEN_MAINTENANCE'
  ) {
    return {
      message:
        safeRawMessage ||
        'Layanan autentikasi sementara tidak tersedia. Silakan coba beberapa saat lagi.',
      isEmailNotVerified: false,
      isRateLimited: false,
      isServiceUnavailable: true,
      retryAfterSeconds,
      category: 'service_unavailable',
    };
  }

  // 404 / 405 API routing misconfiguration (e.g. static deployment without serverless /api handler)
  if (
    code === 'API_ENDPOINT_UNAVAILABLE' ||
    code === 'METHOD_NOT_ALLOWED' ||
    code === 'API_NOT_FOUND' ||
    status === 405 ||
    (status === 404 && (context === 'login' || context === 'register'))
  ) {
    return {
      message:
        safeRawMessage ||
        'Layanan API autentikasi tidak ditemukan di server. Pastikan backend API sudah aktif dan terkonfigurasi.',
      isEmailNotVerified: false,
      isRateLimited: false,
      isServiceUnavailable: true,
      category: 'service_unavailable',
    };
  }

  // 502 / Proxy HTML / Invalid JSON / Invalid auth payload contract
  if (
    status === 502 ||
    code === 'PROXY_HTML_RESPONSE' ||
    code === 'INVALID_SERVER_RESPONSE' ||
    code === 'BAD_GATEWAY'
  ) {
    return {
      message:
        code === 'PROXY_HTML_RESPONSE'
          ? 'Respons server tidak valid: server mengembalikan halaman HTML bukan data autentikasi JSON. Silakan muat ulang halaman atau periksa konfigurasi server API.'
          : 'Respons autentikasi dari server tidak valid. Silakan muat ulang halaman dan coba lagi.',
      isEmailNotVerified: false,
      isRateLimited: false,
      isServiceUnavailable: true,
      category: 'invalid_response',
    };
  }

  if (status === 401 || code === 'UNAUTHORIZED') {
    return {
      message:
        safeRawMessage ||
        (context === 'login'
          ? 'Email atau kata sandi salah. Silakan periksa kembali.'
          : 'Sesi autentikasi tidak valid atau telah berakhir. Silakan masuk kembali.'),
      isEmailNotVerified: false,
      isRateLimited: false,
      isServiceUnavailable: false,
      category: 'unauthorized',
    };
  }

  if (status === 403 || code === 'FORBIDDEN' || code === 'CSRF_ORIGIN_REJECTED') {
    return {
      message:
        safeRawMessage || 'Akun tidak aktif atau akses ditolak.',
      isEmailNotVerified: false,
      isRateLimited: false,
      isServiceUnavailable: false,
      category: 'forbidden',
    };
  }

  if (context === 'verify') {
    const lower = rawMessage.toLowerCase();
    if (lower.includes('kedaluwarsa') || lower.includes('expired')) {
      return {
        message: 'Tautan verifikasi email ini telah kedaluwarsa (berlaku 24 jam). Silakan minta tautan verifikasi baru di bawah ini.',
        isEmailNotVerified: false,
        isRateLimited: false,
        isServiceUnavailable: false,
        category: 'validation',
      };
    }
    if (lower.includes('digunakan') || lower.includes('used')) {
      return {
        message: 'Tautan verifikasi ini sudah pernah digunakan sebelumnya. Jika akun Anda sudah terverifikasi, silakan langsung masuk.',
        isEmailNotVerified: false,
        isRateLimited: false,
        isServiceUnavailable: false,
        category: 'validation',
      };
    }
  }

  const fallbackByContext: Record<typeof context, string> = {
    login: 'Gagal masuk ke akun. Silakan periksa kembali email dan kata sandi Anda.',
    register: 'Gagal mendaftarkan akun. Silakan periksa kembali data yang dimasukkan.',
    forgot: 'Gagal memproses permintaan pemulihan kata sandi. Silakan coba lagi.',
    resend: 'Gagal mengirim ulang email verifikasi. Silakan coba lagi beberapa saat.',
    verify: 'Tautan verifikasi tidak valid atau telah kedaluwarsa.',
    reset: 'Gagal menyetel ulang kata sandi. Silakan periksa kembali tautan pemulihan Anda.',
  };

  const safeDisplayMessage = safeRawMessage || fallbackByContext[context];

  return {
    message: safeDisplayMessage,
    isEmailNotVerified: false,
    isRateLimited: false,
    isServiceUnavailable: false,
    category: status === 400 || status === 409 ? 'validation' : 'unknown',
  };
}
