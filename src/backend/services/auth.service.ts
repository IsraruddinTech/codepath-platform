import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sanitizePostgresErrorMessage } from '../../db/index';
import {
  getSmtpStatus,
  sanitizeEmailErrorMessage,
  sendPasswordResetEmail,
} from '../email-service';
import {
  buildUserActivityAuditEntry,
  type BuildUserActivityInput,
} from '../infrastructure/activity-logger';
import { resetEndpointRateLimiters } from '../infrastructure/endpoint-rate-limiter';
import { domainHttpError } from '../infrastructure/error-classifier';
import { VARCHAR_LIMITS } from '../infrastructure/validation';
import type { RepositoryBundle } from '../repositories/interfaces';
import { resetJsonRateLimiters } from '../repositories/json/rate-limit.repository';
import {
  isValidRole,
  sanitizeUser,
  type PublicUser,
  type Role,
  type User,
} from '../repositories/types';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const BCRYPT_SALT_ROUNDS = 10;
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
// Precomputed valid bcrypt cost-10 hash for constant-time comparison when account does not exist
// (static valid hash avoids even synchronous startup hashing while preserving exact bcrypt work factor)
const DUMMY_PASSWORD_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export function resetAuthRateLimiters(): void {
  resetJsonRateLimiters();
  resetEndpointRateLimiters();
}

export function isAdminOrSuperAdmin(
  user?: Pick<User, 'role' | 'status'> | null
): boolean {
  if (!user) return false;
  if (user.status === 'INACTIVE') return false;
  return user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
}

export class AuthService {
  constructor(private readonly getRepos: () => RepositoryBundle) {}

  async authenticateSession(sessionId: string): Promise<User | undefined> {
    const repos = this.getRepos();
    const session = await repos.sessions.findValidById(sessionId);
    if (!session) return undefined;
    const user = await repos.users.findById(session.userId);
    if (!user || user.status === 'INACTIVE' || !isValidRole(user.role)) return undefined;
    return user;
  }

  private async recordAuthActivitySafe(input: BuildUserActivityInput): Promise<void> {
    try {
      await this.getRepos().audit.recordAuditLog(buildUserActivityAuditEntry(input));
    } catch (err) {
      console.warn(
        '[AuthService] Gagal mencatat aktivitas autentikasi (non-blocking):',
        sanitizePostgresErrorMessage(err)
      );
    }
  }

  async registerStudent(input: {
    name?: unknown;
    email?: unknown;
    password?: unknown;
    confirmPassword?: unknown;
    baseUrl?: string;
    ip?: string;
    userAgent?: string;
  }): Promise<{
    success: true;
    user: PublicUser;
    token: string;
    requiresEmailVerification: boolean;
    message: string;
  }> {
    const { name, email, password, confirmPassword, ip, userAgent } = input;
    const rawName = typeof name === 'string' ? name : undefined;
    const rawEmail = typeof email === 'string' ? email : undefined;

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: rawEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, 'Nama lengkap wajib diisi minimal 2 karakter.');
    }
    if (name.trim().length > VARCHAR_LIMITS.USER_NAME) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: rawEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, `Nama lengkap maksimal ${VARCHAR_LIMITS.USER_NAME} karakter.`);
    }

    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: rawEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, 'Format alamat email tidak valid.');
    }

    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.length > VARCHAR_LIMITS.USER_EMAIL) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, `Alamat email maksimal ${VARCHAR_LIMITS.USER_EMAIL} karakter.`);
    }
    if (cleanEmail === 'admin@codepath.id') {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'DUPLICATE_EMAIL',
      });
      throw domainHttpError(409, 'Email ini sudah terdaftar. Silakan masuk ke akun kamu.');
    }

    if (!password || typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, `Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`);
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, `Kata sandi maksimal ${MAX_PASSWORD_LENGTH} karakter.`);
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, 'Konfirmasi kata sandi tidak cocok.');
    }

    const repos = this.getRepos();
    const existing = await repos.users.findByEmail(cleanEmail);
    if (existing) {
      await this.recordAuthActivitySafe({
        activity: 'REGISTER_FAILED',
        userName: rawName,
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'DUPLICATE_EMAIL',
      });
      throw domainHttpError(409, 'Email ini sudah terdaftar. Silakan masuk ke akun kamu.');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const assignedRole: Role = 'STUDENT';

    // New public registrations are immediately active (no email verification gate).
    // emailVerified is set to true for backward compatibility with existing schema/records.
    const newUser = await repos.users.create({
      name: name.trim(),
      email: cleanEmail,
      passwordHash,
      role: assignedRole,
      status: 'ACTIVE',
      emailVerified: true,
    });

    await this.recordAuthActivitySafe({
      activity: 'REGISTER_SUCCESS',
      userId: newUser.id,
      userName: newUser.name,
      email: newUser.email,
      ip,
      userAgent,
    });

    const session = await repos.sessions.create(newUser.id);
    return {
      success: true,
      user: sanitizeUser(newUser),
      token: session.id,
      requiresEmailVerification: false,
      message: 'Pendaftaran akun berhasil! Akun Anda langsung aktif dan siap digunakan.',
    };
  }

  async login(input: {
    email?: unknown;
    password?: unknown;
    ip?: string;
    userAgent?: string;
  }): Promise<{ success: true; user: PublicUser; token: string; message: string }> {
    const { email, password, ip, userAgent } = input;
    const rawEmail = typeof email === 'string' ? email : undefined;

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      await this.recordAuthActivitySafe({
        activity: 'LOGIN_FAILED',
        email: rawEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, 'Email dan kata sandi wajib diisi.');
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      await this.recordAuthActivitySafe({
        activity: 'LOGIN_FAILED',
        email: rawEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, `Kata sandi maksimal ${MAX_PASSWORD_LENGTH} karakter.`);
    }

    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.length > VARCHAR_LIMITS.USER_EMAIL) {
      await this.recordAuthActivitySafe({
        activity: 'LOGIN_FAILED',
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'VALIDATION_ERROR',
      });
      throw domainHttpError(400, `Alamat email maksimal ${VARCHAR_LIMITS.USER_EMAIL} karakter.`);
    }
    const repos = this.getRepos();

    // Shared lockout pre-check before password verification.
    const lockCheck = await repos.rateLimits.checkLoginLockout(cleanEmail);
    if (lockCheck.isLocked) {
      const retryAfterSeconds =
        typeof lockCheck.retryAfterSeconds === 'number' &&
        Number.isFinite(lockCheck.retryAfterSeconds) &&
        lockCheck.retryAfterSeconds > 0
          ? Math.max(1, Math.ceil(lockCheck.retryAfterSeconds))
          : Math.max(1, Math.ceil((lockCheck.remainingMinutes ?? 1) * 60));
      await this.recordAuthActivitySafe({
        activity: 'LOGIN_FAILED',
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'ACCOUNT_LOCKED',
      });
      throw domainHttpError(
        429,
        `Terlalu banyak percobaan login yang gagal. Akun dikunci sementara selama ${lockCheck.remainingMinutes} menit demi keamanan.`,
        'TOO_MANY_REQUESTS',
        { retryAfterSeconds, rateLimitScope: 'login' }
      );
    }

    const user = await repos.users.findByEmail(cleanEmail);
    if (!user) {
      // Constant-time async bcrypt work factor guard to prevent user-existence timing oracle
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
      await repos.rateLimits.recordFailedLogin(cleanEmail);
      await this.recordAuthActivitySafe({
        activity: 'LOGIN_FAILED',
        email: cleanEmail,
        ip,
        userAgent,
        reason: 'INVALID_CREDENTIALS',
      });
      throw domainHttpError(401, 'Email atau kata sandi tidak sesuai.');
    }

    const hasValidBcryptHash =
      typeof user.passwordHash === 'string' && BCRYPT_HASH_PATTERN.test(user.passwordHash);
    const isMatch = hasValidBcryptHash
      ? await bcrypt.compare(password, user.passwordHash)
      : (await bcrypt.compare(password, DUMMY_PASSWORD_HASH), false);
    if (!isMatch) {
      await repos.rateLimits.recordFailedLogin(cleanEmail);
      await this.recordAuthActivitySafe({
        activity: 'LOGIN_FAILED',
        userId: user.id,
        userName: user.name,
        email: user.email,
        ip,
        userAgent,
        reason: 'INVALID_CREDENTIALS',
      });
      throw domainHttpError(401, 'Email atau kata sandi tidak sesuai.');
    }

    if (user.status === 'INACTIVE') {
      await this.recordAuthActivitySafe({
        activity: 'LOGIN_FAILED',
        userId: user.id,
        userName: user.name,
        email: user.email,
        ip,
        userAgent,
        reason: 'ACCOUNT_INACTIVE',
      });
      throw domainHttpError(
        403,
        'Akun Anda dinonaktifkan oleh Administrator. Hubungi bantuan@codepath.id untuk memulihkan akses.'
      );
    }

    if (!isValidRole(user.role)) {
      throw domainHttpError(
        500,
        'Konfigurasi peran akun tidak valid. Silakan hubungi Super Administrator.'
      );
    }

    // Legacy accounts with emailVerified = false are allowed to log in seamlessly
    // now that mandatory email verification has been disabled.
    await repos.rateLimits.resetFailedLogin(cleanEmail);

    let loggedUser = user;
    try {
      await repos.users.updateLastLogin(user.id);
      loggedUser = { ...user, lastLoginAt: new Date().toISOString() };
    } catch (err) {
      console.warn(
        '[AuthService] Gagal memperbarui lastLoginAt (non-blocking):',
        sanitizePostgresErrorMessage(err)
      );
    }

    await this.recordAuthActivitySafe({
      activity: 'LOGIN_SUCCESS',
      userId: user.id,
      userName: user.name,
      email: user.email,
      ip,
      userAgent,
    });

    const session = await repos.sessions.create(user.id);
    return {
      success: true,
      user: sanitizeUser(loggedUser),
      token: session.id,
      message: 'Login berhasil.',
    };
  }

  async logout(
    input?:
      | string
      | {
          sessionId?: string;
          user?: User;
          ip?: string;
          userAgent?: string;
        }
  ): Promise<void> {
    const params = typeof input === 'string' ? { sessionId: input } : input || {};
    const { sessionId, ip, userAgent } = params;
    let resolvedUser = params.user;

    const repos = this.getRepos();
    if (!resolvedUser && sessionId) {
      try {
        const session = await repos.sessions.findValidById(sessionId);
        if (session) {
          resolvedUser = await repos.users.findById(session.userId);
        }
      } catch {
        // Non-blocking lookup before session teardown
      }
    }

    if (sessionId) {
      await repos.sessions.deleteById(sessionId);
    }

    if (resolvedUser) {
      await this.recordAuthActivitySafe({
        activity: 'LOGOUT',
        userId: resolvedUser.id,
        userName: resolvedUser.name,
        email: resolvedUser.email,
        ip,
        userAgent,
      });
    }
  }

  async validateInvitationToken(token?: unknown) {
    if (!token || typeof token !== 'string' || token.length < 32) {
      throw domainHttpError(400, 'Format token undangan tidak valid.');
    }

    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
    const invitation = await this.getRepos().tokens.findAdminInvitationByTokenHash(tokenHash);

    if (!invitation) {
      throw domainHttpError(404, 'Tautan undangan tidak ditemukan atau tidak valid.');
    }
    if (invitation.status === 'ACCEPTED') {
      throw domainHttpError(410, 'Tautan undangan ini sudah pernah digunakan untuk membuat akun.');
    }
    if (invitation.status === 'REVOKED') {
      throw domainHttpError(403, 'Tautan undangan ini telah dicabut oleh Super Administrator.');
    }
    if (
      new Date(invitation.expiresAt).getTime() < Date.now() ||
      invitation.status === 'EXPIRED'
    ) {
      throw domainHttpError(
        410,
        'Tautan undangan ini telah kedaluwarsa (masa berlaku 24 jam). Hubungi Super Admin untuk meminta undangan baru.'
      );
    }

    const invitationSummary = {
      id: invitation.id,
      email: invitation.email,
      name: invitation.name,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
    };

    return {
      valid: true,
      email: invitation.email,
      name: invitation.name,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      invitation: invitationSummary,
    };
  }

  async acceptInvitation(input: {
    token?: unknown;
    name?: unknown;
    password?: unknown;
    confirmPassword?: unknown;
    ip?: string;
  }): Promise<{
    success: true;
    statusCode: number;
    user: PublicUser;
    token: string;
    message: string;
  }> {
    const { token, name, password, confirmPassword, ip } = input;
    if (!token || typeof token !== 'string' || !token.trim()) {
      throw domainHttpError(400, 'Token undangan diperlukan.');
    }
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      throw domainHttpError(400, 'Nama lengkap wajib diisi minimal 2 karakter.');
    }
    const cleanName = name.trim();
    if (cleanName.length > VARCHAR_LIMITS.USER_NAME) {
      throw domainHttpError(400, `Nama lengkap maksimal ${VARCHAR_LIMITS.USER_NAME} karakter.`);
    }
    if (!password || typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      throw domainHttpError(
        400,
        `Kata sandi admin minimal ${MIN_PASSWORD_LENGTH} karakter untuk standar keamanan.`
      );
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      throw domainHttpError(400, `Kata sandi maksimal ${MAX_PASSWORD_LENGTH} karakter.`);
    }
    if (password !== confirmPassword) {
      throw domainHttpError(400, 'Konfirmasi kata sandi tidak cocok.');
    }

    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');

    // Fast-fail pre-check before spending async bcrypt CPU outside DB transaction
    const preCheckInvitation = await this.getRepos().tokens.findAdminInvitationByTokenHash(tokenHash);
    if (!preCheckInvitation) {
      throw domainHttpError(404, 'Tautan undangan tidak ditemukan.');
    }
    if (
      preCheckInvitation.status !== 'PENDING' ||
      new Date(preCheckInvitation.expiresAt).getTime() < Date.now()
    ) {
      throw domainHttpError(
        409,
        'Tautan undangan ini sudah pernah digunakan, dicabut, atau kedaluwarsa.'
      );
    }

    // Hash password asynchronously OUTSIDE the DB transaction to avoid holding row locks
    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    return this.getRepos().runInTransaction('ADMIN_INVITATION_ACCEPTANCE', async (repos) => {
      const invitation = await repos.tokens.findAdminInvitationByTokenHash(tokenHash);
      if (!invitation) {
        throw domainHttpError(404, 'Tautan undangan tidak ditemukan.');
      }

      if (
        invitation.status !== 'PENDING' ||
        new Date(invitation.expiresAt).getTime() < Date.now()
      ) {
        throw domainHttpError(
          409,
          'Tautan undangan ini sudah pernah digunakan, dicabut, atau kedaluwarsa.'
        );
      }

      // Claim invitation atomically inside the transaction before creating/updating user or session
      const claimed = await repos.tokens.acceptAdminInvitation(invitation.id);
      if (!claimed) {
        throw domainHttpError(
          409,
          'Tautan undangan ini sudah diterima atau tidak lagi tersedia.'
        );
      }

      const existingUser = await repos.users.findByEmail(invitation.email);

      if (existingUser) {
        const updatedUser =
          (await repos.users.updateProfileCredentials(existingUser.id, {
            role: invitation.role,
            status: 'ACTIVE',
            passwordHash,
            name: cleanName,
          })) || existingUser;

        await repos.audit.recordAuditLog({
          userId: updatedUser.id,
          userEmail: updatedUser.email,
          action: 'ACCEPT_ADMIN_INVITATION',
          details: `Pengguna berhasil meningkatkan role ke ${invitation.role} via undangan.`,
          ip,
        });

        const session = await repos.sessions.create(updatedUser.id);
        return {
          success: true,
          statusCode: 200,
          user: sanitizeUser(updatedUser),
          token: session.id,
          message: 'Akun Administrator berhasil diaktifkan.',
        };
      }

      const newAdmin = await repos.users.create({
        name: cleanName,
        email: invitation.email.toLowerCase(),
        passwordHash,
        role: invitation.role,
        status: 'ACTIVE',
        emailVerified: true,
      });

      await repos.audit.recordAuditLog({
        userId: newAdmin.id,
        userEmail: newAdmin.email,
        action: 'ACCEPT_ADMIN_INVITATION',
        details: `Admin baru mendaftar dengan role ${invitation.role} via undangan resmi.`,
        ip,
      });

      const session = await repos.sessions.create(newAdmin.id);
      return {
        success: true,
        statusCode: 201,
        user: sanitizeUser(newAdmin),
        token: session.id,
        message: 'Akun Administrator berhasil dibuat! Selamat bertugas.',
      };
    });
  }

  async requestPasswordReset(input: {
    email?: unknown;
    baseUrl: string;
  }): Promise<{
    success: boolean;
    message: string;
    error?: string;
    simulated?: boolean;
    deliveryStatus: 'PROCESSED' | 'SMTP_SIMULATED' | 'SMTP_FAILED';
  }> {
    const { email, baseUrl } = input;
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw domainHttpError(400, 'Format alamat email tidak valid.');
    }

    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.length > VARCHAR_LIMITS.USER_EMAIL) {
      throw domainHttpError(400, `Alamat email maksimal ${VARCHAR_LIMITS.USER_EMAIL} karakter.`);
    }

    const isProduction = process.env.NODE_ENV?.trim().toLowerCase() === 'production';
    const smtpStatus = getSmtpStatus();
    if (isProduction && !smtpStatus.configured) {
      console.error(
        '[AuthService] Password reset blocked: SMTP credentials are not configured in production.'
      );
      throw domainHttpError(
        503,
        'Layanan email pemulihan kata sandi belum dikonfigurasi pada server ini. Silakan hubungi administrator CodePath.',
        'SMTP_NOT_CONFIGURED'
      );
    }

    const repos = this.getRepos();
    const rateResult = await repos.rateLimits.consumeForgotPasswordAttempt(cleanEmail);
    if (!rateResult.allowed) {
      const retryAfterSeconds =
        typeof rateResult.retryAfterSeconds === 'number' &&
        Number.isFinite(rateResult.retryAfterSeconds) &&
        rateResult.retryAfterSeconds > 0
          ? Math.max(1, Math.ceil(rateResult.retryAfterSeconds))
          : 1;
      throw domainHttpError(
        429,
        'Terlalu banyak permintaan reset kata sandi untuk email ini. Harap tunggu beberapa saat sebelum mencoba kembali.',
        'TOO_MANY_REQUESTS',
        { retryAfterSeconds, rateLimitScope: 'forgot_password' }
      );
    }

    const user = await repos.users.findByEmail(cleanEmail);
    if (user && user.status !== 'INACTIVE') {
      const { rawToken, record } = await repos.tokens.createPasswordResetToken(user);
      const resetUrl = `${baseUrl}/?view=reset-password&token=${rawToken}`;
      let emailResult: Awaited<ReturnType<typeof sendPasswordResetEmail>>;
      try {
        // Must await delivery before returning HTTP response so Vercel Serverless does not freeze/kill SMTP I/O.
        emailResult = await sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl,
        });
      } catch (err) {
        console.error(
          '[API] Failed to deliver password reset email:',
          sanitizeEmailErrorMessage(err)
        );
        emailResult = {
          success: false,
          simulated: false,
          deliveryState: 'SMTP_FAILED',
          error: 'SMTP delivery failed',
        };
      }

      if (!emailResult.success) {
        console.error(
          '[API] Password reset email delivery failed:',
          sanitizeEmailErrorMessage(emailResult.error || 'SMTP delivery failed')
        );
        try {
          await repos.tokens.revokePasswordResetToken(record.id);
        } catch (revokeErr) {
          console.warn(
            '[AuthService] Gagal mencabut token reset yang gagal terkirim (non-blocking):',
            sanitizePostgresErrorMessage(revokeErr)
          );
        }
        const failMessage =
          'Pengiriman email pemulihan kata sandi gagal melalui layanan SMTP. Silakan coba beberapa saat lagi atau hubungi administrator.';
        return {
          success: false,
          deliveryStatus: 'SMTP_FAILED',
          error: failMessage,
          message: failMessage,
        };
      }
    }

    const genericMessage =
      'Jika alamat email terdaftar di sistem CodePath, instruksi dan tautan pemulihan kata sandi telah dikirimkan ke kotak masuk email Anda.';

    if (!smtpStatus.configured) {
      return {
        success: true,
        simulated: true,
        deliveryStatus: 'SMTP_SIMULATED',
        message: genericMessage,
      };
    }

    return {
      success: true,
      deliveryStatus: 'PROCESSED',
      message: genericMessage,
    };
  }

  async validatePasswordResetToken(token?: unknown): Promise<{ valid: boolean; email?: string }> {
    if (!token || typeof token !== 'string' || token.trim().length < 32) {
      throw domainHttpError(
        400,
        'Format tautan pemulihan kata sandi tidak valid. Silakan ajukan permohonan baru.',
        'RESET_TOKEN_INVALID'
      );
    }

    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
    const tokenRecord = await this.getRepos().tokens.findPasswordResetTokenByHash(tokenHash);
    if (!tokenRecord) {
      throw domainHttpError(
        400,
        'Tautan reset kata sandi tidak valid atau tidak ditemukan. Silakan ajukan permohonan baru.',
        'RESET_TOKEN_INVALID'
      );
    }

    if (tokenRecord.used) {
      throw domainHttpError(
        400,
        'Tautan reset kata sandi ini sudah pernah digunakan atau telah digantikan oleh permintaan baru. Silakan ajukan tautan pemulihan baru.',
        'RESET_TOKEN_USED'
      );
    }

    if (new Date(tokenRecord.expiresAt).getTime() <= Date.now()) {
      throw domainHttpError(
        400,
        'Tautan reset kata sandi telah kedaluwarsa (masa berlaku 30 menit). Silakan ajukan tautan pemulihan baru.',
        'RESET_TOKEN_EXPIRED'
      );
    }

    return {
      valid: true,
      email: tokenRecord.userEmail,
    };
  }

  async resetPassword(input: {
    token?: unknown;
    password?: unknown;
    confirmPassword?: unknown;
  }): Promise<{ success: boolean; message: string }> {
    const { token, password, confirmPassword } = input;
    if (!token || typeof token !== 'string' || token.trim().length < 32) {
      throw domainHttpError(400, 'Token reset kata sandi tidak valid.', 'RESET_TOKEN_INVALID');
    }
    if (!password || typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      throw domainHttpError(
        400,
        `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter demi standar keamanan.`,
        'VALIDATION_ERROR'
      );
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      throw domainHttpError(
        400,
        `Kata sandi baru maksimal ${MAX_PASSWORD_LENGTH} karakter.`,
        'VALIDATION_ERROR'
      );
    }
    if (password !== confirmPassword) {
      throw domainHttpError(400, 'Konfirmasi kata sandi baru tidak cocok.', 'VALIDATION_ERROR');
    }

    const cleanToken = token.trim();
    const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');

    // Fast-fail pre-check outside transaction so invalid/used/expired tokens do not spend bcrypt CPU
    const preCheck = await this.getRepos().tokens.findPasswordResetTokenByHash(tokenHash);
    if (!preCheck) {
      throw domainHttpError(
        400,
        'Tautan reset kata sandi tidak valid atau tidak ditemukan.',
        'RESET_TOKEN_INVALID'
      );
    }
    if (preCheck.used) {
      throw domainHttpError(
        400,
        'Tautan reset kata sandi ini sudah pernah digunakan atau telah digantikan oleh permintaan baru. Silakan ajukan tautan pemulihan baru.',
        'RESET_TOKEN_USED'
      );
    }
    if (new Date(preCheck.expiresAt).getTime() <= Date.now()) {
      throw domainHttpError(
        400,
        'Tautan reset kata sandi telah kedaluwarsa (masa berlaku 30 menit). Silakan ajukan tautan pemulihan baru.',
        'RESET_TOKEN_EXPIRED'
      );
    }

    // Perform async bcrypt hashing OUTSIDE the DB transaction to avoid holding connections/locks
    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    const result = await this.getRepos().runInTransaction(
      'PASSWORD_RESET_SINGLE_USE',
      async (repos) => repos.tokens.resetPasswordWithToken(cleanToken, password, passwordHash)
    );

    if (!result.success || !result.user) {
      throw domainHttpError(
        400,
        result.error || 'Gagal mengatur ulang kata sandi.',
        result.errorCode || 'RESET_TOKEN_INVALID'
      );
    }

    return {
      success: true,
      message: 'Kata sandi Anda berhasil diperbarui! Silakan login menggunakan kata sandi baru Anda.',
    };
  }

  async verifyEmail(token?: unknown): Promise<{
    success: boolean;
    user: PublicUser;
    message: string;
  }> {
    if (!token || typeof token !== 'string' || token.trim().length < 32) {
      throw domainHttpError(400, 'Format token verifikasi tidak valid.');
    }

    const result = await this.getRepos().runInTransaction(
      'EMAIL_VERIFICATION_SINGLE_USE',
      async (repos) => repos.tokens.verifyEmailWithToken(token.trim())
    );

    if (!result.success || !result.user) {
      throw domainHttpError(400, result.error || 'Gagal memverifikasi email.');
    }

    return {
      success: true,
      user: sanitizeUser(result.user),
      message:
        result.message || 'Alamat email Anda berhasil diverifikasi! Selamat belajar di CodePath.',
    };
  }

  async resendVerification(input: {
    user: User;
    baseUrl?: string;
  }): Promise<{ success: boolean; message: string }> {
    const { user } = input;
    const repos = this.getRepos();
    const rateCheck = await repos.rateLimits.consumeResendVerificationCooldown(user.id);
    if (!rateCheck.allowed) {
      const retryAfterSeconds =
        typeof rateCheck.waitSeconds === 'number' &&
        Number.isFinite(rateCheck.waitSeconds) &&
        rateCheck.waitSeconds > 0
          ? Math.max(1, Math.ceil(rateCheck.waitSeconds))
          : 1;
      throw domainHttpError(
        429,
        `Mohon tunggu ${rateCheck.waitSeconds} detik sebelum mencoba kembali.`,
        'TOO_MANY_REQUESTS',
        { retryAfterSeconds, rateLimitScope: 'resend_verification' }
      );
    }

    return {
      success: true,
      message:
        'Verifikasi email tidak lagi diperlukan di CodePath. Akun Anda aktif dan dapat langsung digunakan untuk login.',
    };
  }

  /**
   * Public resend verification endpoint retained for graceful backward compatibility
   * while mandatory email verification is disabled.
   */
  async resendVerificationPublic(input: {
    email?: unknown;
    baseUrl?: string;
  }): Promise<{ success: boolean; message: string }> {
    const { email } = input;
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw domainHttpError(400, 'Format alamat email tidak valid.');
    }

    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.length > VARCHAR_LIMITS.USER_EMAIL) {
      throw domainHttpError(400, `Alamat email maksimal ${VARCHAR_LIMITS.USER_EMAIL} karakter.`);
    }

    return {
      success: true,
      message:
        'Verifikasi email tidak lagi diperlukan di CodePath. Anda dapat langsung masuk menggunakan email dan kata sandi Anda.',
    };
  }
}
