import express, { Request, Response, NextFunction, RequestHandler } from 'express';
import { sanitizePostgresErrorMessage } from '../db/index';
import { isSourceFrozen, SourceFrozenError } from './db';
import {
  createEndpointRateLimiter,
  createSharedEndpointRateLimiter,
  extractClientIp,
} from './infrastructure/endpoint-rate-limiter';
import { classifyDatabaseError, domainHttpError } from './infrastructure/error-classifier';
import { getActiveDriver, getRepositories } from './infrastructure/repository-factory';
import {
  csrfProtectionMiddleware,
  isHttpsRequest,
  parseVercelHostOrigin,
} from './infrastructure/security-middleware';
import { logApiError, logRateLimitBlocked } from './infrastructure/structured-logger';
import { parsePaginationQuery } from './infrastructure/validation';
import type { IRateLimitRepository, RepositoryBundle } from './repositories/interfaces';
import { sanitizeRateLimitErrorLog } from './repositories/postgres/rate-limit.repository';
import { sanitizeUser } from './repositories/types';
import { AdminService } from './services/admin.service';
import { AuthService, isAdminOrSuperAdmin } from './services/auth.service';
import { CompanionShopService } from './services/companion-shop.service';
import { CurriculumService } from './services/curriculum.service';
import { EvaluationService } from './services/evaluation.service';
import { User } from './types';

export { isAdminOrSuperAdmin };

export const authService = new AuthService(getRepositories);
export const curriculumService = new CurriculumService(getRepositories);
export const evaluationService = new EvaluationService(getRepositories);
export const companionShopService = new CompanionShopService(getRepositories);
export const adminService = new AdminService(getRepositories);

/**
 * Express 4.21.2-compatible async route wrapper.
 * Ensures every rejected Promise forwards cleanly into the central error middleware without hanging requests.
 */
export function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<unknown> | unknown
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

// Session cookie helper
const COOKIE_NAME = 'codepath_session';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

function getSessionCookieOptions(req: Request, includeMaxAge = true) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isHttpsRequest(req),
    path: '/',
    ...(includeMaxAge ? { maxAge: 7 * 24 * 60 * 60 * 1000 } : {}),
  };
}

function isLocalhostHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
}

// Helper to determine trusted public origin for links (email verification, password reset, etc.).
// Never trusts arbitrary X-Forwarded-Host headers (prevents Host Header Injection / password reset poisoning).
export function getAppBaseUrl(req?: Request): string {
  const isProduction = process.env.NODE_ENV === 'production';

  // 1. Prioritize explicitly configured PUBLIC_APP_URL
  const rawPublicUrl = process.env.PUBLIC_APP_URL?.trim();
  if (rawPublicUrl) {
    try {
      const parsed = new URL(rawPublicUrl);
      const isLocal = isLocalhostHost(parsed.hostname);
      if (isProduction && isLocal) {
        console.warn('[Security] PUBLIC_APP_URL must not point to localhost in production.');
      } else if (!isLocal && parsed.protocol !== 'https:') {
        console.warn('[Security] PUBLIC_APP_URL must use HTTPS protocol outside localhost.');
      } else {
        return parsed.origin;
      }
    } catch {
      console.warn('[Security] Invalid PUBLIC_APP_URL format.');
    }
  }

  // 2. Fallback to explicitly configured APP_URL
  const rawAppUrl = process.env.APP_URL?.trim();
  if (rawAppUrl) {
    try {
      const parsed = new URL(rawAppUrl);
      const isLocal = isLocalhostHost(parsed.hostname);
      if (isProduction && isLocal) {
        console.warn('[Security] APP_URL must not point to localhost in production.');
      } else if (isProduction && !isLocal && parsed.protocol !== 'https:') {
        console.warn('[Security] APP_URL must use HTTPS protocol in production.');
      } else if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      console.warn('[Security] Invalid APP_URL format.');
    }
  }

  // 2.5. On Vercel deployments, allow platform-injected HTTPS production/deployment host env vars
  if (process.env.VERCEL === '1') {
    const vercelOrigin =
      parseVercelHostOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
      parseVercelHostOrigin(process.env.VERCEL_URL);
    if (vercelOrigin) {
      return vercelOrigin;
    }
  }

  // 3. In production, fail closed if no trusted public origin env var is configured
  if (process.env.NODE_ENV === 'production') {
    throw domainHttpError(
      500,
      'Konfigurasi URL aplikasi publik (PUBLIC_APP_URL) belum tersedia untuk membuat tautan keamanan.'
    );
  }

  // 4. In non-production dev/test, only accept explicit localhost/127.0.0.1 Host header (never arbitrary X-Forwarded-Host)
  if (req) {
    const directHost = req.get('host')?.trim();
    if (directHost && /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/i.test(directHost)) {
      const proto = req.secure ? 'https' : 'http';
      return `${proto}://${directHost}`;
    }
  }

  return 'http://localhost:3000';
}

// Authentication Middleware factory (Async via injected AuthService)
export function createAuthenticateMiddleware(svc: AuthService): RequestHandler {
  return asyncHandler(
    async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
      let sessionId = req.cookies?.[COOKIE_NAME];

      if (!sessionId && req.headers.authorization?.startsWith('Bearer ')) {
        sessionId = req.headers.authorization.substring(7);
      }

      if (sessionId) {
        const user = await svc.authenticateSession(sessionId);
        if (user) {
          req.user = user;
        }
      }

      next();
    }
  );
}

export const authenticate = createAuthenticateMiddleware(authService);

// Require Login Guard
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Sesi kamu belum terautentikasi. Silakan login terlebih dahulu.' });
  }
  if (req.user.status === 'INACTIVE') {
    return res.status(403).json({ error: 'Akun Anda telah dinonaktifkan oleh Administrator.' });
  }
  next();
}

// Require Admin Role Guard (covers both ADMIN and SUPER_ADMIN via centralized helper)
export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || (req.user.role !== 'ADMIN' && req.user.role !== 'SUPER_ADMIN')) {
    return res.status(403).json({ error: 'Akses ditolak. Fitur ini hanya diperuntukkan bagi Administrator.' });
  }
  if (!isAdminOrSuperAdmin(req.user)) {
    return res.status(403).json({ error: 'Akun Anda telah dinonaktifkan oleh Administrator.' });
  }
  next();
}

// Require Super Admin Role Guard (strictly SUPER_ADMIN only)
export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Akses ditolak. Fitur ini hanya diperuntukkan bagi Super Admin.' });
  }
  if (req.user.status === 'INACTIVE') {
    return res.status(403).json({ error: 'Akun Anda telah dinonaktifkan oleh Administrator.' });
  }
  next();
}

export function createSourceFreezeMiddleware(
  resolveDriver: () => 'json' | 'postgres'
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    // Source Freeze protects JSON source mutations when JSON is the active operational driver.
    if (!isSourceFrozen() || resolveDriver() !== 'json') {
      return next();
    }

    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }

    const pathOnly = req.path || req.url || '';
    if (/^\/admin\/backups(?:\/[^/]+\/validate)?$/.test(pathOnly)) {
      return next();
    }

    return res.status(503).json({
      error: 'Sistem sedang dalam mode pemeliharaan baca-saja (Source Freeze aktif) untuk menjaga integritas migrasi database.',
      code: 'SOURCE_FROZEN_MAINTENANCE',
      maintenance: true,
    });
  };
}

export const enforceSourceFreezeMiddleware = createSourceFreezeMiddleware(getActiveDriver);

export function createAuthIpRateLimiters(getRateLimitRepository: () => IRateLimitRepository) {
  return {
    loginIpLimiter: createSharedEndpointRateLimiter({
      scope: 'login_ip',
      windowMs: 15 * 60 * 1000,
      maxRequests: 30,
      message: 'Terlalu banyak percobaan login dari alamat IP ini. Silakan tunggu beberapa menit.',
      getRateLimitRepository,
    }),
    registerIpLimiter: createSharedEndpointRateLimiter({
      scope: 'register_ip',
      windowMs: 15 * 60 * 1000,
      maxRequests: 15,
      message: 'Terlalu banyak permintaan pendaftaran dari alamat IP ini. Silakan coba lagi nanti.',
      getRateLimitRepository,
    }),
    resetPasswordIpLimiter: createSharedEndpointRateLimiter({
      scope: 'reset_password_ip',
      windowMs: 15 * 60 * 1000,
      maxRequests: 10,
      message: 'Terlalu banyak percobaan pengaturan ulang kata sandi. Silakan tunggu beberapa menit.',
      getRateLimitRepository,
    }),
    tokenValidateIpLimiter: createSharedEndpointRateLimiter({
      scope: 'token_validate_ip',
      windowMs: 15 * 60 * 1000,
      maxRequests: 25,
      message: 'Terlalu banyak permintaan validasi token. Silakan coba lagi nanti.',
      getRateLimitRepository,
    }),
    acceptInvitationIpLimiter: createSharedEndpointRateLimiter({
      scope: 'accept_invitation_ip',
      windowMs: 15 * 60 * 1000,
      maxRequests: 10,
      message: 'Terlalu banyak percobaan aktivasi undangan. Silakan tunggu beberapa menit.',
      getRateLimitRepository,
    }),
    resendVerificationPublicIpLimiter: createSharedEndpointRateLimiter({
      scope: 'resend_verification',
      windowMs: 15 * 60 * 1000,
      maxRequests: 5,
      message: 'Terlalu banyak permintaan pengiriman ulang verifikasi dari alamat IP ini. Silakan coba lagi nanti.',
      getRateLimitRepository,
      keyExtractor: (req) => `public_ip:${extractClientIp(req).trim().toLowerCase().replace(/^::ffff:/i, '')}`,
    }),
    forgotPasswordIpLimiter: createSharedEndpointRateLimiter({
      scope: 'forgot_password',
      windowMs: 15 * 60 * 1000,
      maxRequests: 15,
      message: 'Terlalu banyak permintaan pemulihan kata sandi dari alamat IP ini. Silakan tunggu beberapa menit.',
      getRateLimitRepository,
      keyExtractor: (req) => `forgot_ip:${extractClientIp(req).trim().toLowerCase().replace(/^::ffff:/i, '')}`,
    }),
  };
}

export interface ApiRouterDependencies {
  getRepositories?: () => RepositoryBundle;
  authService?: AuthService;
  curriculumService?: CurriculumService;
  evaluationService?: EvaluationService;
  companionShopService?: CompanionShopService;
  adminService?: AdminService;
}

export function createApiRouter(deps: ApiRouterDependencies = {}): express.Router {
  const resolveRepos = deps.getRepositories ?? getRepositories;
  const authService = deps.authService ?? new AuthService(resolveRepos);
  const curriculumService = deps.curriculumService ?? new CurriculumService(resolveRepos);
  const evaluationService = deps.evaluationService ?? new EvaluationService(resolveRepos);
  const companionShopService = deps.companionShopService ?? new CompanionShopService(resolveRepos);
  const adminService = deps.adminService ?? new AdminService(resolveRepos);

  const apiRouter = express.Router();

  apiRouter.use(createAuthenticateMiddleware(authService));
  apiRouter.use(csrfProtectionMiddleware);

  // Shared repository-backed zero-PII IP rate limiters for auth endpoints (Stage 4B.22 + Stage 4B.24)
  const {
    loginIpLimiter,
    registerIpLimiter,
    resetPasswordIpLimiter,
    tokenValidateIpLimiter,
    acceptInvitationIpLimiter,
    resendVerificationPublicIpLimiter,
    forgotPasswordIpLimiter,
  } = createAuthIpRateLimiters(() => resolveRepos().rateLimits);

  // Option C Hybrid: Playground remains lightweight in-process (40 req/min) to avoid PostgreSQL write amplification
  const playgroundEvalIpLimiter = createEndpointRateLimiter({
    scope: 'playground_eval_ip',
    windowMs: 60 * 1000,
    maxRequests: 40,
    message: 'Terlalu banyak permintaan evaluasi playground. Harap tunggu sebentar.',
  });

  apiRouter.use(createSourceFreezeMiddleware(() => resolveRepos().driver));

// ==========================================
// 1. AUTH ENDPOINTS
// ==========================================

apiRouter.post(
  '/auth/register',
  registerIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { name, email, password, confirmPassword } = body;
    const result = await authService.registerStudent({
      name,
      email,
      password,
      confirmPassword,
      baseUrl: getAppBaseUrl(req),
      ip: extractClientIp(req),
      userAgent: req.get('user-agent'),
    });

    res.cookie(COOKIE_NAME, result.token, getSessionCookieOptions(req, true));

    return res.status(201).json(result);
  })
);

apiRouter.post(
  '/auth/login',
  loginIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { email, password } = body;
    const result = await authService.login({
      email,
      password,
      ip: extractClientIp(req),
      userAgent: req.get('user-agent'),
    });

    res.cookie(COOKIE_NAME, result.token, getSessionCookieOptions(req, true));

    return res.json(result);
  })
);

// Validate an Admin Invitation Token
apiRouter.get(
  '/auth/invitation',
  tokenValidateIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await authService.validateInvitationToken(req.query.token);
    return res.json(result);
  })
);

// Accept Admin Invitation and Create Admin Account
apiRouter.post(
  '/auth/accept-invitation',
  acceptInvitationIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { token, name, password, confirmPassword } = body;
    const result = await authService.acceptInvitation({
      token,
      name,
      password,
      confirmPassword,
      ip: req.ip,
    });

    res.cookie(COOKIE_NAME, result.token, getSessionCookieOptions(req, true));

    return res.status(result.statusCode).json({
      success: true,
      user: result.user,
      token: result.token,
      message: result.message,
    });
  })
);

apiRouter.post(
  '/auth/logout',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const bearerToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.substring(7).trim()
      : undefined;
    const sessionId = req.cookies?.[COOKIE_NAME] || bearerToken;
    await authService.logout({
      sessionId,
      user: req.user,
      ip: extractClientIp(req),
      userAgent: req.get('user-agent'),
    });
    res.clearCookie(COOKIE_NAME, getSessionCookieOptions(req, false));
    return res.json({ success: true, message: 'Logout berhasil.' });
  })
);

apiRouter.get('/auth/me', (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.json({ success: true, user: null });
  }
  return res.json({ success: true, user: sanitizeUser(req.user) });
});

// ==========================================
// FORGOT & RESET PASSWORD ENDPOINTS
// ==========================================

apiRouter.post(
  '/auth/forgot-password',
  forgotPasswordIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await authService.requestPasswordReset({
      email: req.body?.email,
      baseUrl: getAppBaseUrl(req),
    });
    return res.json(result);
  })
);

apiRouter.get(
  '/auth/reset-password/validate',
  tokenValidateIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await authService.validatePasswordResetToken(req.query.token);
      return res.json(result);
    } catch (err: any) {
      const classified = classifyDatabaseError(err);
      if (classified && classified.statusCode < 500) {
        return res.status(classified.statusCode).json({
          valid: false,
          error: classified.message,
          ...(classified.appCode ? { code: classified.appCode } : {}),
        });
      }
      throw err;
    }
  })
);

apiRouter.post(
  '/auth/reset-password',
  resetPasswordIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { token, password, confirmPassword } = body;
    const result = await authService.resetPassword({ token, password, confirmPassword });
    // Ensure any stale browser session cookie is cleared immediately; user must re-authenticate manually.
    res.clearCookie(COOKIE_NAME, getSessionCookieOptions(req, false));
    return res.json(result);
  })
);

// ==========================================
// EMAIL VERIFICATION ENDPOINTS
// ==========================================

apiRouter.post(
  '/auth/verify-email',
  tokenValidateIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await authService.verifyEmail(req.body?.token);
    return res.json(result);
  })
);

apiRouter.post(
  '/auth/resend-verification',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await authService.resendVerification({
      user: req.user!,
      baseUrl: getAppBaseUrl(req),
    });
    return res.json(result);
  })
);

apiRouter.post(
  '/auth/resend-verification-public',
  resendVerificationPublicIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await authService.resendVerificationPublic({
      email: req.body?.email,
      baseUrl: getAppBaseUrl(req),
    });
    return res.json(result);
  })
);

// ==========================================
// 2. LEARNING PATHS & MODULES
// ==========================================

apiRouter.get(
  '/learning-paths',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const paths = await curriculumService.getLearningPaths(req.user);
    return res.json({ paths });
  })
);

apiRouter.get(
  '/learning-paths/:slug',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await curriculumService.getLearningPathBySlug(req.params.slug, req.user);
    return res.json(result);
  })
);

apiRouter.get(
  '/modules/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await curriculumService.getModuleById(req.params.id, req.user);
    return res.json(result);
  })
);

// ==========================================
// 3. LESSONS & BLOCKS
// ==========================================

apiRouter.get(
  '/lessons/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const detail = await curriculumService.getLessonDetail(req.params.id, req.user);
    return res.json(detail);
  })
);

apiRouter.put(
  '/lessons/:id/progress',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updatedProgress = await curriculumService.updateLessonProgress(
      req.user!.id,
      req.params.id,
      req.body?.status,
      req.user
    );
    return res.json({ progress: updatedProgress });
  })
);

// ==========================================
// 4. CHALLENGES & SUBMISSIONS
// ==========================================

apiRouter.get(
  '/challenges/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const challenge = await curriculumService.getChallengePublic(req.params.id, req.user);
    return res.json({ challenge });
  })
);

apiRouter.post(
  '/challenges/:id/submit',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await evaluationService.submitChallenge({
      userId: req.user!.id,
      challengeId: req.params.id,
      answer: req.body?.answer,
      user: req.user,
    });
    return res.json(result);
  })
);

apiRouter.get(
  '/submissions/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 100,
      maxLimit: 200,
    });
    const result = await curriculumService.getUserSubmissionsPaginated(req.user!.id, pagination);
    return res.json(result);
  })
);

apiRouter.get(
  '/progress/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const dashboard = await curriculumService.getStudentProgressDashboard(req.user!.id);
    return res.json(dashboard);
  })
);

// ==========================================
// 4B. JAVASCRIPT PLAYGROUND ENDPOINTS
// ==========================================

apiRouter.get('/playground/challenges', (_req: Request, res: Response) => {
  return res.json({ challenges: evaluationService.getPlaygroundChallenges() });
});

apiRouter.post(
  '/playground/evaluate',
  playgroundEvalIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await evaluationService.evaluatePlayground({
      userId: req.user?.id,
      challengeId: req.body?.challengeId,
      code: req.body?.code,
      clientVerification: req.body?.clientVerification,
    });
    return res.json(result);
  })
);

apiRouter.get(
  '/playground/progress',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await evaluationService.getPlaygroundProgress(req.user?.id);
    return res.json(result);
  })
);

apiRouter.post(
  '/playground/draft',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const draft = await evaluationService.savePlaygroundDraft(
      req.user!.id,
      req.body?.key,
      req.body?.code
    );
    return res.json({ success: true, draft });
  })
);

apiRouter.get(
  '/playground/draft/:key',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const draft = await evaluationService.getPlaygroundDraft(req.user!.id, req.params.key);
    return res.json({ draft });
  })
);

// ==========================================
// 4C. HTML & CSS PLAYGROUND ENDPOINTS
// ==========================================

apiRouter.get('/playground/html-css/challenges', (_req: Request, res: Response) => {
  return res.json(evaluationService.getHtmlCssPlaygroundData());
});

apiRouter.post(
  '/playground/html-css/evaluate',
  playgroundEvalIpLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await evaluationService.evaluateHtmlCssPlayground({
      userId: req.user?.id,
      challengeId: req.body?.challengeId,
      htmlCode: req.body?.htmlCode,
      cssCode: req.body?.cssCode,
    });
    return res.json(result);
  })
);

// ==========================================
// 5. ADMIN CMS ENDPOINTS
// ==========================================

apiRouter.get(
  '/admin/analytics',
  requireAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const analytics = await adminService.getAnalytics();
    return res.json({ analytics });
  })
);

apiRouter.get(
  '/admin/users',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 100,
      maxLimit: 200,
    });
    const result = await adminService.listUsersWithStatsPaginated(pagination);
    return res.json(result);
  })
);

apiRouter.get(
  '/admin/paths',
  requireAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const paths = await adminService.listPaths();
    return res.json({ paths });
  })
);

apiRouter.post(
  '/admin/paths',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const newPath = await adminService.createPath(req.body || {});
    return res.status(201).json({ path: newPath });
  })
);

apiRouter.patch(
  '/admin/paths/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updated = await adminService.updatePath(req.params.id, req.body || {});
    return res.json({ path: updated });
  })
);

apiRouter.post(
  '/admin/modules',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const newMod = await adminService.createModule(req.body || {});
    return res.status(201).json({ module: newMod });
  })
);

apiRouter.patch(
  '/admin/modules/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updated = await adminService.updateModule(req.params.id, req.body || {});
    return res.json({ module: updated });
  })
);

apiRouter.delete(
  '/admin/modules/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await adminService.deleteModule(req.params.id);
    return res.json({ message: 'Modul berhasil dihapus.' });
  })
);

apiRouter.get(
  '/admin/lessons',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 100,
      maxLimit: 200,
    });
    const result = await adminService.listLessonsPaginated(pagination);
    return res.json(result);
  })
);

apiRouter.post(
  '/admin/lessons',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const newLesson = await adminService.createLesson(req.body || {});
    return res.status(201).json({ lesson: newLesson });
  })
);

apiRouter.patch(
  '/admin/lessons/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updated = await adminService.updateLesson(req.params.id, req.body || {});
    return res.json({ lesson: updated });
  })
);

apiRouter.post(
  '/admin/lessons/:id/publish',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updated = await adminService.publishLesson(req.params.id);
    return res.json({ lesson: updated, message: 'Materi berhasil dipublikasikan.' });
  })
);

apiRouter.post(
  '/admin/lessons/:id/archive',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updated = await adminService.archiveLesson(req.params.id);
    return res.json({ lesson: updated, message: 'Materi diarsipkan.' });
  })
);

apiRouter.delete(
  '/admin/lessons/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await adminService.deleteLesson(req.params.id);
    return res.json({ message: 'Materi berhasil dihapus.' });
  })
);

apiRouter.post(
  '/admin/challenges',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const newChallenge = await adminService.createChallenge(req.body || {});
    return res.status(201).json({ challenge: newChallenge });
  })
);

// ==========================================
// 6. MODULE QUIZZES & BANK SOAL
// ==========================================

apiRouter.get(
  '/modules/:id/quiz',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await curriculumService.getModuleQuizPublic(req.params.id, req.user);
    return res.json(result);
  })
);

apiRouter.post(
  '/modules/:id/quiz/submit',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await evaluationService.submitModuleQuiz({
      userId: req.user!.id,
      moduleId: req.params.id,
      answers: req.body?.answers,
      user: req.user,
    });
    return res.json(result);
  })
);

apiRouter.get(
  '/quiz-attempts/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 100,
      maxLimit: 200,
    });
    const result = await curriculumService.getUserQuizAttemptsPaginated(req.user!.id, pagination);
    return res.json(result);
  })
);

apiRouter.get(
  '/badges/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const badges = await curriculumService.getUserBadgesWithStatus(req.user!.id);
    return res.json({ badges });
  })
);

apiRouter.delete(
  '/admin/challenges/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await adminService.deleteChallenge(req.params.id);
    return res.json({ message: 'Latihan berhasil dihapus.' });
  })
);

// ==========================================
// 7. CAPYBARA COMPANION & INVENTORY ENDPOINTS
// ==========================================

apiRouter.get(
  '/companion',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await companionShopService.getCompanionFullData(req.user!.id);
    return res.json(data);
  })
);

apiRouter.put(
  '/companion/profile',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await companionShopService.updateProfile(req.user!.id, req.body || {});
    return res.json(result);
  })
);

apiRouter.post(
  '/companion/appearance/reset',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await companionShopService.resetAppearance(req.user!.id);
    return res.json(result);
  })
);

apiRouter.get(
  '/companion/wallet',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const wallet = await companionShopService.getWallet(req.user!.id);
    return res.json({ wallet });
  })
);

apiRouter.get(
  '/companion/transactions',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 100,
      maxLimit: 200,
    });
    const result = await companionShopService.getTransactionsPaginated(req.user!.id, pagination);
    return res.json(result);
  })
);

apiRouter.get(
  '/companion/inventory',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await companionShopService.getInventory(req.user!.id);
    return res.json(result);
  })
);

apiRouter.post(
  '/companion/equip',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await companionShopService.equipAccessory(req.user!.id, req.body?.accessoryId);
    return res.json(result);
  })
);

apiRouter.post(
  '/companion/unequip',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await companionShopService.unequipAccessory(req.user!.id, req.body?.slot);
    return res.json(result);
  })
);

apiRouter.post(
  '/companion/unequip-all',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await companionShopService.unequipAllAccessories(req.user!.id);
    return res.json(result);
  })
);

// ==========================================
// 8. CAPYBARA SHOP ENDPOINTS
// ==========================================

apiRouter.get(
  '/shop/catalog',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const catalog = await companionShopService.getShopCatalog(req.user?.id);
    return res.json({ catalog });
  })
);

apiRouter.post(
  '/shop/buy',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await companionShopService.buyAccessory(req.user!.id, req.body?.accessoryId);
    return res.json(result);
  })
);

// ==========================================
// 9. ADMIN SHOP & REWARDS MANAGEMENT
// ==========================================

apiRouter.get(
  '/admin/shop/catalog',
  requireAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const catalog = await adminService.listShopCatalog();
    return res.json({ catalog });
  })
);

apiRouter.post(
  '/admin/shop/catalog',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const newItem = await adminService.createShopItem(req.body || {});
    return res.status(201).json({
      accessory: newItem,
      message: 'Aksesoris berhasil ditambahkan ke katalog.',
    });
  })
);

apiRouter.patch(
  '/admin/shop/catalog/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updated = await adminService.updateShopItem(req.params.id, req.body || {});
    return res.json({ accessory: updated, message: 'Aksesoris berhasil diperbarui.' });
  })
);

apiRouter.delete(
  '/admin/shop/catalog/:id',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await adminService.deleteShopItem(req.params.id);
    return res.json({ message: 'Aksesoris berhasil diproses dari katalog.' });
  })
);

apiRouter.get(
  '/admin/rewards/config',
  requireAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const config = await adminService.getRewardConfig();
    return res.json({ config });
  })
);

apiRouter.put(
  '/admin/rewards/config',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const updated = await adminService.updateRewardConfig(req.body || {});
    return res.json({ config: updated, message: 'Konfigurasi reward berhasil diperbarui.' });
  })
);

apiRouter.get(
  '/admin/coins/transactions',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 100,
      maxLimit: 200,
    });
    const result = await adminService.getAllCoinTransactionsPaginated(pagination);
    return res.json(result);
  })
);

// ==========================================
// 10. SUPER ADMIN MANAGEMENT ENDPOINTS
// ==========================================

apiRouter.get(
  '/admin/invitations',
  requireSuperAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const invitations = await adminService.listAdminInvitations();
    return res.json({ invitations });
  })
);

apiRouter.post(
  '/admin/invitations',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await adminService.createAdminInvitation({
      email: req.body?.email,
      name: req.body?.name,
      role: req.body?.role,
      actor: req.user,
    });
    return res.status(201).json(result);
  })
);

apiRouter.post(
  '/admin/invitations/:id/revoke',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await adminService.revokeAdminInvitation(req.params.id, req.user);
    return res.json({ message: 'Undangan berhasil dicabut.' });
  })
);

apiRouter.patch(
  '/admin/users/:id/status',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await adminService.updateUserStatus(req.params.id, req.body?.status, req.user);
    return res.json(result);
  })
);

apiRouter.patch(
  '/admin/users/:id/role',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await adminService.updateUserRole(req.params.id, req.body?.role, req.user);
    return res.json(result);
  })
);

apiRouter.get(
  '/admin/audit-logs',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 100,
      maxLimit: 200,
    });
    const result = await adminService.getAuditLogsPaginated(pagination);
    return res.json(result);
  })
);

apiRouter.get(
  '/admin/user-activities',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pagination = parsePaginationQuery(req.query as Record<string, unknown>, {
      defaultLimit: 20,
      maxLimit: 100,
    });
    const singleDate = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : undefined;
    const result = await adminService.getUserActivities({
      search: req.query.search,
      activity: req.query.activity,
      status: req.query.status,
      dateFrom: req.query.dateFrom ?? singleDate,
      dateTo: req.query.dateTo ?? singleDate,
      pagination,
    });
    return res.json(result);
  })
);

// ==========================================
// 11. SUPER ADMIN: BACKUP & RECOVERY ENDPOINTS
// ==========================================

apiRouter.get(
  '/admin/backups',
  requireSuperAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const overview = await adminService.getBackupOverview();
    return res.json(overview);
  })
);

apiRouter.post(
  '/admin/backups',
  requireSuperAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const backup = await adminService.createBackup();
    return res.status(201).json({
      backup,
      message: `Cadangan database berhasil dibuat: ${backup.filename}`,
    });
  })
);

apiRouter.post(
  '/admin/backups/:id/validate',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await adminService.validateBackup(req.params.id);
      return res.json(result);
    } catch {
      return res.status(500).json({
        valid: false,
        error: 'Gagal memvalidasi integritas cadangan database.',
      });
    }
  })
);

apiRouter.post(
  '/admin/backups/:id/restore',
  requireSuperAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const restoredByEmail = req.user?.email || 'admin@codepath.id';
    const result = await adminService.restoreBackup(req.params.id, restoredByEmail);
    return res.json(result);
  })
);

apiRouter.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  const classified = classifyDatabaseError(err);
  if (classified) {
    if (classified.statusCode >= 500) {
      logApiError({
        method: req.method,
        route: req.originalUrl || req.path,
        statusCode: classified.statusCode,
        errorCode: classified.appCode,
        reason: sanitizeRateLimitErrorLog(err),
      });
    }
    if (classified.appCode === 'SOURCE_FROZEN_MAINTENANCE') {
      return res.status(503).json({
        error: classified.message,
        code: 'SOURCE_FROZEN_MAINTENANCE',
        maintenance: true,
      });
    }
    if (classified.statusCode === 429) {
      const retryAfterSec =
        typeof classified.retryAfterSeconds === 'number' &&
        Number.isFinite(classified.retryAfterSeconds) &&
        classified.retryAfterSeconds > 0
          ? Math.max(1, Math.ceil(classified.retryAfterSeconds))
          : 1;
      if (
        typeof classified.retryAfterSeconds === 'number' &&
        Number.isFinite(classified.retryAfterSeconds) &&
        classified.retryAfterSeconds > 0
      ) {
        res.setHeader('Retry-After', String(retryAfterSec));
      }
      logRateLimitBlocked({
        scope: classified.rateLimitScope || 'auth_shared',
        retryAfterSeconds: retryAfterSec,
      });
    }
    return res.status(classified.statusCode).json({
      error: classified.message,
      ...(classified.appCode ? { code: classified.appCode } : {}),
    });
  }
  if (err instanceof SourceFrozenError || err?.name === 'SourceFrozenError') {
    return res.status(503).json({
      error: err.message,
      code: 'SOURCE_FROZEN_MAINTENANCE',
      maintenance: true,
    });
  }
  const safeReason = sanitizeRateLimitErrorLog(err) || sanitizePostgresErrorMessage(err);
  logApiError({
    method: req.method,
    route: req.originalUrl || req.path,
    statusCode: 500,
    errorCode: 'INTERNAL_ERROR',
    reason: safeReason,
  });
  return res.status(500).json({
    error: 'Terjadi kesalahan internal server.',
    code: 'INTERNAL_ERROR',
  });
  });

  return apiRouter;
}

export const apiRouter = createApiRouter({
  getRepositories,
  authService,
  curriculumService,
  evaluationService,
  companionShopService,
  adminService,
});


