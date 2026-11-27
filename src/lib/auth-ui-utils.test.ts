import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractValidAuthUser,
  extractVerificationToken,
  formatCooldownDuration,
  isAdminRole,
  isSuperAdminRole,
  isTechnicalRuntimeErrorMessage,
  isValidUserRole,
  mapAuthErrorMessage,
  parseRetryAfterSeconds,
  scrubAuthTokenFromUrl,
  validateEmailFormat,
  validateRegisterInput,
} from './auth-ui-utils';

test('parseRetryAfterSeconds parses integer seconds and rejects invalid values', () => {
  assert.equal(parseRetryAfterSeconds('60'), 60);
  assert.equal(parseRetryAfterSeconds(' 120 '), 120);
  assert.equal(parseRetryAfterSeconds('0'), undefined);
  assert.equal(parseRetryAfterSeconds('-5'), undefined);
  assert.equal(parseRetryAfterSeconds(null), undefined);
  assert.equal(parseRetryAfterSeconds(''), undefined);
});

test('validateEmailFormat accepts standard emails and rejects invalid formats', () => {
  assert.equal(validateEmailFormat('siswa@codepath.id'), true);
  assert.equal(validateEmailFormat('  user.name+1@example.co.id '), true);
  assert.equal(validateEmailFormat('not-an-email'), false);
  assert.equal(validateEmailFormat(''), false);
});

test('validateRegisterInput enforces name, email, password, confirmation, and terms', () => {
  assert.match(
    validateRegisterInput({
      name: 'A',
      email: 'a@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      agreeTerms: true,
    }) || '',
    /minimal/i
  );

  assert.match(
    validateRegisterInput({
      name: 'Budi',
      email: 'budi-invalid',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      agreeTerms: true,
    }) || '',
    /email/i
  );

  assert.match(
    validateRegisterInput({
      name: 'Budi',
      email: 'budi@example.com',
      password: 'short',
      confirmPassword: 'short',
      agreeTerms: true,
    }) || '',
    /8 karakter/i
  );

  assert.match(
    validateRegisterInput({
      name: 'Budi',
      email: 'budi@example.com',
      password: 'Password123!',
      confirmPassword: 'Different123!',
      agreeTerms: true,
    }) || '',
    /tidak cocok/i
  );

  assert.match(
    validateRegisterInput({
      name: 'Budi',
      email: 'budi@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      agreeTerms: false,
    }) || '',
    /menyetujui/i
  );

  assert.equal(
    validateRegisterInput({
      name: 'Budi Santoso',
      email: 'budi@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      agreeTerms: true,
    }),
    null
  );
});

test('extractVerificationToken extracts raw token from bare string, query URL, and path URL', () => {
  const sampleToken = 'a'.repeat(64);
  assert.equal(extractVerificationToken(sampleToken), sampleToken);
  assert.equal(
    extractVerificationToken(`https://app.codepath.id/verify-email?token=${sampleToken}`),
    sampleToken
  );
  assert.equal(
    extractVerificationToken(`https://app.codepath.id/verify-email/${sampleToken}`),
    sampleToken
  );
});

test('scrubAuthTokenFromUrl removes sensitive token query params and path segments', () => {
  const token = 'b'.repeat(64);
  assert.equal(
    scrubAuthTokenFromUrl(`https://app.codepath.id/?view=verify-email&token=${token}`),
    '/?view=verify-email'
  );
  assert.equal(
    scrubAuthTokenFromUrl(`https://app.codepath.id/verify-email/${token}`),
    '/verify-email'
  );
  assert.equal(
    scrubAuthTokenFromUrl(`https://app.codepath.id/reset-password/${token}`),
    '/reset-password'
  );
  assert.equal(scrubAuthTokenFromUrl('https://app.codepath.id/?view=verify-email'), null);
});

test('mapAuthErrorMessage handles 401, 403 EMAIL_NOT_VERIFIED, 429 Retry-After, and 503 cleanly', () => {
  const unverified = mapAuthErrorMessage(
    { status: 403, code: 'EMAIL_NOT_VERIFIED', message: 'Email belum diverifikasi.' },
    'login'
  );
  assert.equal(unverified.isEmailNotVerified, true);
  assert.equal(unverified.isRateLimited, false);

  const limited = mapAuthErrorMessage(
    { status: 429, retryAfterSeconds: 45, message: 'Terlalu banyak percobaan.' },
    'login'
  );
  assert.equal(limited.isRateLimited, true);
  assert.equal(limited.retryAfterSeconds, 45);
  assert.match(limited.message, /45 detik/);

  const unavailable = mapAuthErrorMessage(
    { status: 503, code: 'RATE_LIMIT_UNAVAILABLE', message: 'Internal pg check constraint error' },
    'login'
  );
  assert.equal(unavailable.isServiceUnavailable, true);
  assert.equal(unavailable.message.includes('pg check'), false);

  const invalidCreds = mapAuthErrorMessage({ status: 401, message: 'Email atau kata sandi salah' }, 'login');
  assert.equal(invalidCreds.isEmailNotVerified, false);
  assert.match(invalidCreds.message, /salah/i);
});

test('formatCooldownDuration formats seconds and minutes cleanly', () => {
  assert.equal(formatCooldownDuration(45), '45 detik');
  assert.equal(formatCooldownDuration(60), '1 menit');
  assert.equal(formatCooldownDuration(95), '1 menit 35 detik');
});

test('extractValidAuthUser safely normalizes valid payloads and rejects undefined/malformed responses', () => {
  const validSuperAdmin = extractValidAuthUser({
    success: true,
    user: {
      id: 'usr-admin-1',
      name: 'Super Admin CodePath',
      email: 'ADMIN@CodePath.id',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      emailVerified: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  });
  assert.ok(validSuperAdmin);
  assert.equal(validSuperAdmin.role, 'SUPER_ADMIN');
  assert.equal(validSuperAdmin.email, 'admin@codepath.id');
  assert.equal(validSuperAdmin.status, 'ACTIVE');

  // Nested { data: { user } } envelope compatibility
  const nestedAdmin = extractValidAuthUser({
    data: {
      user: {
        id: 'usr-admin-2',
        name: 'Admin Konten',
        email: 'editor@codepath.id',
        role: 'ADMIN',
      },
    },
  });
  assert.ok(nestedAdmin);
  assert.equal(nestedAdmin.role, 'ADMIN');
  assert.equal(nestedAdmin.status, 'ACTIVE');

  // Malformed / missing user / invalid role payloads must return null (never undefined)
  assert.equal(extractValidAuthUser(undefined), null);
  assert.equal(extractValidAuthUser(null), null);
  assert.equal(extractValidAuthUser({}), null);
  assert.equal(extractValidAuthUser({ user: undefined }), null);
  assert.equal(extractValidAuthUser({ user: null }), null);
  assert.equal(extractValidAuthUser({ user: { id: 'u1', email: 'a@b.com' } }), null);
  assert.equal(extractValidAuthUser({ user: { id: 'u1', email: 'a@b.com', role: 'HACKER' } }), null);

  assert.equal(isValidUserRole('STUDENT'), true);
  assert.equal(isValidUserRole('ADMIN'), true);
  assert.equal(isValidUserRole('SUPER_ADMIN'), true);
  assert.equal(isValidUserRole('OWNER'), false);
  assert.equal(isAdminRole('ADMIN'), true);
  assert.equal(isAdminRole('SUPER_ADMIN'), true);
  assert.equal(isAdminRole('STUDENT'), false);
  assert.equal(isSuperAdminRole('SUPER_ADMIN'), true);
  assert.equal(isSuperAdminRole('ADMIN'), false);
});

test('mapAuthErrorMessage cleanly distinguishes 401, 403, 429, 502, 503, HTML proxy, and network errors', () => {
  assert.equal(
    isTechnicalRuntimeErrorMessage("Cannot read properties of undefined (reading 'role')"),
    true
  );

  const typeErrMapped = mapAuthErrorMessage(
    new TypeError("Cannot read properties of undefined (reading 'role')"),
    'login'
  );
  assert.equal(typeErrMapped.message.includes('Cannot read properties'), false);
  assert.match(typeErrMapped.message, /Gagal masuk ke akun/i);

  // 401 Unauthorized
  const err401 = mapAuthErrorMessage({ status: 401, code: 'UNAUTHORIZED' }, 'login');
  assert.equal(err401.category, 'unauthorized');
  assert.equal(err401.isServiceUnavailable, false);
  assert.match(err401.message, /Email atau kata sandi salah/i);

  // 403 Inactive account / Forbidden
  const err403 = mapAuthErrorMessage(
    { status: 403, code: 'FORBIDDEN', message: 'Akun Anda dinonaktifkan oleh Administrator.' },
    'login'
  );
  assert.equal(err403.category, 'forbidden');
  assert.equal(err403.isServiceUnavailable, false);
  assert.match(err403.message, /dinonaktifkan/i);

  // 429 Rate Limit
  const err429 = mapAuthErrorMessage(
    { status: 429, code: 'RATE_LIMIT_EXCEEDED', retryAfterSeconds: 90, message: 'Terlalu banyak percobaan login.' },
    'login'
  );
  assert.equal(err429.category, 'rate_limited');
  assert.equal(err429.isRateLimited, true);
  assert.equal(err429.retryAfterSeconds, 90);
  assert.match(err429.message, /1 menit 30 detik/i);

  // 503 RATE_LIMIT_UNAVAILABLE must NEVER be misclassified as INVALID_SERVER_RESPONSE
  const err503Safe = mapAuthErrorMessage(
    {
      status: 503,
      code: 'RATE_LIMIT_UNAVAILABLE',
      message: 'Layanan keamanan autentikasi sementara tidak tersedia. Silakan coba beberapa saat lagi.',
    },
    'login'
  );
  assert.equal(err503Safe.category, 'service_unavailable');
  assert.equal(err503Safe.isServiceUnavailable, true);
  assert.equal(err503Safe.message.includes('tidak valid'), false);
  assert.match(err503Safe.message, /sementara tidak tersedia/i);

  // 503 with unsafe technical text must hide SQL details
  const err503Unsafe = mapAuthErrorMessage(
    {
      status: 503,
      code: 'RATE_LIMIT_UNAVAILABLE',
      message: 'relation "auth_rate_limits" violates check constraint',
    },
    'login'
  );
  assert.equal(err503Unsafe.category, 'service_unavailable');
  assert.equal(err503Unsafe.message.includes('constraint'), false);
  assert.match(err503Unsafe.message, /Layanan autentikasi sementara tidak tersedia/i);

  // 502 / INVALID_SERVER_RESPONSE
  const invalidPayloadMapped = mapAuthErrorMessage(
    { status: 502, code: 'INVALID_SERVER_RESPONSE', message: 'Malformed JSON' },
    'login'
  );
  assert.equal(invalidPayloadMapped.category, 'invalid_response');
  assert.equal(invalidPayloadMapped.isServiceUnavailable, true);
  assert.match(invalidPayloadMapped.message, /Respons autentikasi dari server tidak valid/i);

  // 502 PROXY_HTML_RESPONSE (HTML SPA fallback / proxy error)
  const htmlProxyMapped = mapAuthErrorMessage(
    { status: 502, code: 'PROXY_HTML_RESPONSE', message: 'HTML returned' },
    'login'
  );
  assert.equal(htmlProxyMapped.category, 'invalid_response');
  assert.equal(htmlProxyMapped.isServiceUnavailable, true);
  assert.match(htmlProxyMapped.message, /HTML/i);

  // 502 BAD_GATEWAY without explicit INVALID_SERVER_RESPONSE code
  const badGatewayMapped = mapAuthErrorMessage({ status: 502, code: 'BAD_GATEWAY' }, 'login');
  assert.equal(badGatewayMapped.category, 'invalid_response');
  assert.match(badGatewayMapped.message, /Respons autentikasi dari server tidak valid/i);

  // 503 PROXY_UPSTREAM_UNAVAILABLE (Cloud Run nginx intercepting Express 503 with warmup HTML)
  const warmupProxyMapped = mapAuthErrorMessage(
    {
      status: 503,
      code: 'PROXY_UPSTREAM_UNAVAILABLE',
      message: 'Layanan autentikasi sementara tidak tersedia (respons 503 backend dicegat oleh reverse proxy). Silakan coba beberapa saat lagi.',
    },
    'login'
  );
  assert.equal(warmupProxyMapped.category, 'service_unavailable');
  assert.equal(warmupProxyMapped.isServiceUnavailable, true);
  assert.match(warmupProxyMapped.message, /sementara tidak tersedia/i);

  // Network error (status 0 / NETWORK_ERROR / TypeError: Failed to fetch)
  const networkMapped = mapAuthErrorMessage({ status: 0, code: 'NETWORK_ERROR' }, 'login');
  assert.equal(networkMapped.category, 'network');
  assert.equal(networkMapped.isServiceUnavailable, true);
  assert.match(networkMapped.message, /Server tidak dapat dijangkau/i);

  const rawFetchErr = mapAuthErrorMessage(new TypeError('Failed to fetch'), 'login');
  assert.equal(rawFetchErr.category, 'network');
  assert.match(rawFetchErr.message, /Server tidak dapat dijangkau/i);
});


