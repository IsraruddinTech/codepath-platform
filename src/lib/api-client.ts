import {
  User,
  LearningPath,
  Module,
  Lesson,
  LessonBlock,
  Challenge,
  Submission,
  LessonProgress,
  UserStats,
  QuizAttempt,
  AccessoryItem,
  AccessorySlot,
  CapybaraProfile,
  CoinWallet,
  CoinTransaction,
  CompanionFullData,
  RewardConfig,
  Role,
  AdminInvitation,
  AuditLog,
  AuthActivityStatus,
  AuthActivityType,
  DatabaseBackupMetadata,
  UserActivitiesResponse,
} from '../types';

import { extractValidAuthUser, parseRetryAfterSeconds } from './auth-ui-utils';

const API_BASE = '/api/v1';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly retryAfterSeconds?: number;
  public readonly contentType?: string;
  public readonly isHtmlResponse: boolean;

  constructor(
    message: string,
    status: number,
    code?: string,
    retryAfterSeconds?: number,
    contentType?: string,
    isHtmlResponse = false
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.contentType = contentType;
    this.isHtmlResponse = isHtmlResponse;
  }
}

function isHtmlPayload(contentType: string, rawText: string): boolean {
  if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
    return true;
  }
  const trimmed = rawText.trimStart().toLowerCase();
  return (
    trimmed.startsWith('<!doctype html') ||
    trimmed.startsWith('<html') ||
    (trimmed.startsWith('<!--') && trimmed.includes('<html'))
  );
}

/**
 * Detects reverse-proxy error interception pages (e.g. Cloud Run nginx
 * `error_page 502 503 504 = /warmup.html` rewriting upstream 503 JSON to 200 HTML
 * with `<title>Starting Server...</title>`).
 */
function isProxyWarmupHtml(rawText: string): boolean {
  const lower = rawText.toLowerCase();
  return (
    lower.includes('<title>starting server...</title>') ||
    lower.includes('__cookie_check.html')
  );
}

function defaultErrorCodeForStatus(status: number, nonJsonOrHtml = false): string | undefined {
  switch (status) {
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return nonJsonOrHtml ? 'API_ENDPOINT_UNAVAILABLE' : 'NOT_FOUND';
    case 405:
      return 'METHOD_NOT_ALLOWED';
    case 429:
      return 'TOO_MANY_REQUESTS';
    case 502:
      return 'BAD_GATEWAY';
    case 503:
      return 'SERVICE_UNAVAILABLE';
    case 504:
      return 'GATEWAY_TIMEOUT';
    default:
      return undefined;
  }
}

function defaultErrorMessageForStatus(status: number, nonJsonOrHtml = false): string {
  switch (status) {
    case 401:
      return 'Email atau kata sandi salah.';
    case 403:
      return 'Akun tidak aktif atau akses ditolak.';
    case 404:
      return nonJsonOrHtml
        ? 'Endpoint API autentikasi tidak ditemukan di server. Pastikan backend API sudah aktif dan routing /api terkonfigurasi.'
        : 'Data atau endpoint yang diminta tidak ditemukan.';
    case 405:
      return 'Metode permintaan API tidak diizinkan oleh server. Pastikan routing backend API (/api/*) sudah aktif.';
    case 429:
      return 'Terlalu banyak percobaan. Silakan tunggu beberapa saat.';
    case 502:
      return 'Respons server tidak valid.';
    case 503:
      return 'Layanan autentikasi sementara tidak tersedia. Silakan coba beberapa saat lagi.';
    case 504:
      return 'Waktu koneksi ke server habis. Silakan coba beberapa saat lagi.';
    default:
      return status >= 500
        ? 'Terjadi kesalahan pada server. Silakan coba lagi beberapa saat.'
        : 'Permintaan tidak dapat diproses.';
  }
}

const PUBLIC_AUTH_ENDPOINTS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/me',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/resend-verification-public',
  '/auth/accept-invitation',
]);

// Session token kept strictly in JS memory as fallback for cross-origin iframe preview;
// never persisted in localStorage to mitigate token theft via XSS. Primary auth uses HttpOnly cookie.
let memoryToken: string | null = null;

function purgeLegacyLocalStorageToken(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('codepath_token');
    }
  } catch {
    // Storage restricted or disabled (iframe sandbox)
  }
}

class ApiClient {
  private token: string | null = null;

  constructor() {
    purgeLegacyLocalStorageToken();
    this.token = memoryToken;
  }

  public setToken(token: string | null) {
    this.token = token && token !== 'undefined' && token !== 'null' ? token : null;
    memoryToken = this.token;
    purgeLegacyLocalStorageToken();
  }

  public getToken() {
    return this.token;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers || {});
    headers.set('Content-Type', 'application/json');
    headers.set('X-Requested-With', 'CodePath-SPA');

    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    let response: Response;
    try {
      response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
        credentials: 'include',
      });
    } catch {
      throw new ApiError(
        'Server tidak dapat dijangkau. Periksa koneksi internet Anda lalu coba lagi.',
        0,
        'NETWORK_ERROR'
      );
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const rawText = await response.text().catch(() => '');
    const htmlDetected = isHtmlPayload(contentType, rawText);
    let data: Record<string, unknown> = {};
    let parsedJsonValid = false;

    if (rawText.trim().length > 0 && !htmlDetected) {
      try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          data = parsed as Record<string, unknown>;
          parsedJsonValid = true;
        }
      } catch {
        parsedJsonValid = false;
      }
    } else if (rawText.trim().length === 0) {
      parsedJsonValid = response.status === 204;
    }

    if (!response.ok) {
      const headerRetryAfter = parseRetryAfterSeconds(response.headers.get('Retry-After'));
      const bodyRetryAfter =
        typeof data.retryAfterSeconds === 'number' &&
        Number.isFinite(data.retryAfterSeconds) &&
        data.retryAfterSeconds > 0
          ? Math.ceil(data.retryAfterSeconds)
          : undefined;
      const retryAfterSeconds = headerRetryAfter ?? bodyRetryAfter;
      const basePath = endpoint.split('?')[0];

      if (response.status === 401 && !PUBLIC_AUTH_ENDPOINTS.has(basePath)) {
        this.setToken(null);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('codepath:session-revoked'));
        }
      }

      const nonJsonOrHtml = !parsedJsonValid || htmlDetected;
      const errorMessage =
        parsedJsonValid && typeof data.error === 'string' && data.error.trim().length > 0
          ? data.error.trim()
          : defaultErrorMessageForStatus(response.status, nonJsonOrHtml);

      const errorCode =
        parsedJsonValid && typeof data.code === 'string' && data.code.trim().length > 0
          ? data.code.trim()
          : defaultErrorCodeForStatus(response.status, nonJsonOrHtml);

      throw new ApiError(
        errorMessage,
        response.status,
        errorCode,
        retryAfterSeconds,
        contentType || undefined,
        htmlDetected
      );
    }

    if (response.status !== 204) {
      if (htmlDetected) {
        if (isProxyWarmupHtml(rawText)) {
          throw new ApiError(
            'Layanan autentikasi sementara tidak tersedia (respons 503 backend dicegat oleh reverse proxy). Silakan coba beberapa saat lagi.',
            503,
            'PROXY_UPSTREAM_UNAVAILABLE',
            undefined,
            contentType || undefined,
            true
          );
        }
        throw new ApiError(
          'Respons server tidak valid: server mengembalikan halaman HTML bukan data JSON.',
          502,
          'PROXY_HTML_RESPONSE',
          undefined,
          contentType || undefined,
          true
        );
      }
      if (!parsedJsonValid || (contentType && !contentType.includes('json'))) {
        throw new ApiError(
          'Respons server tidak dalam format JSON yang valid.',
          502,
          'INVALID_SERVER_RESPONSE',
          undefined,
          contentType || undefined,
          false
        );
      }
    }

    return data as T;
  }

  // Auth
  async register(name: string, email: string, password: string, confirmPassword?: string, agreeTerms?: boolean) {
    const res = await this.request<{
      success?: boolean;
      user?: User;
      token?: string;
      message: string;
      requiresEmailVerification?: boolean;
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, confirmPassword, agreeTerms }),
    });
    const validUser = extractValidAuthUser(res);
    if (!validUser) {
      this.setToken(null);
      throw new ApiError(
        'Data akun tidak ditemukan pada respons pendaftaran server.',
        502,
        'INVALID_SERVER_RESPONSE'
      );
    }
    if (typeof res.token === 'string' && res.token.trim().length > 0) {
      this.setToken(res.token);
    }
    return {
      ...res,
      user: validUser,
    };
  }

  async login(email: string, password: string) {
    const res = await this.request<{
      success?: boolean;
      user?: User;
      token?: string;
      message: string;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    const validUser = extractValidAuthUser(res);
    if (!validUser) {
      this.setToken(null);
      throw new ApiError(
        'Data akun tidak ditemukan pada respons login server.',
        502,
        'INVALID_SERVER_RESPONSE'
      );
    }
    if (typeof res.token === 'string' && res.token.trim().length > 0) {
      this.setToken(res.token);
    }
    return {
      ...res,
      user: validUser,
    };
  }

  async validateInvitation(token: string) {
    return this.request<{ valid: boolean; invitation: { id: string; email: string; name: string; role: Role; expiresAt: string } }>(
      `/auth/invitation?token=${encodeURIComponent(token)}`
    );
  }

  async acceptInvitation(data: { token: string; name: string; password: string; confirmPassword: string }) {
    const res = await this.request<{
      success?: boolean;
      user?: User;
      token?: string;
      message: string;
    }>('/auth/accept-invitation', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const validUser = extractValidAuthUser(res);
    if (!validUser) {
      this.setToken(null);
      throw new ApiError(
        'Data akun administrator tidak ditemukan pada respons aktivasi.',
        502,
        'INVALID_SERVER_RESPONSE'
      );
    }
    if (typeof res.token === 'string' && res.token.trim().length > 0) {
      this.setToken(res.token);
    }
    return {
      ...res,
      user: validUser,
    };
  }

  async forgotPassword(email: string) {
    return this.request<{
      success: boolean;
      message: string;
      error?: string;
      simulated?: boolean;
      deliveryStatus?: 'PROCESSED' | 'SMTP_SIMULATED' | 'SMTP_FAILED' | 'SMTP_NOT_CONFIGURED';
    }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async validateResetToken(token: string) {
    return this.request<{ valid: boolean; email?: string; error?: string; code?: string }>(
      `/auth/reset-password/validate?token=${encodeURIComponent(token)}`
    );
  }

  async resetPassword(data: { token: string; password: string; confirmPassword: string }) {
    const res = await this.request<{ success: boolean; message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res.success) {
      this.setToken(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('codepath:session-revoked'));
      }
    }
    return res;
  }

  async verifyEmail(token: string) {
    return this.request<{ success: boolean; user?: User; message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  }

  async resendVerification() {
    return this.request<{ success: boolean; message: string }>('/auth/resend-verification', {
      method: 'POST',
    });
  }

  async resendVerificationPublic(email: string) {
    return this.request<{ success: boolean; message: string }>('/auth/resend-verification-public', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async logout() {
    try {
      await this.request('/auth/logout', { method: 'POST' });
    } finally {
      this.setToken(null);
    }
  }

  async getMe(): Promise<User | null> {
    const res = await this.request<{ success?: boolean; user: User | null }>('/auth/me');
    return extractValidAuthUser(res);
  }

  // Learning Paths & Modules
  async getLearningPaths() {
    const res = await this.request<{ paths: LearningPath[] }>('/learning-paths');
    return Array.isArray(res.paths) ? res.paths : [];
  }

  async getLearningPathBySlug(slug: string) {
    return this.request<{ path: LearningPath; modules: (Module & { lessons: Lesson[] })[] }>(
      `/learning-paths/${encodeURIComponent(slug)}`
    );
  }

  async getModule(id: string) {
    return this.request<{ module: Module; lessons: Lesson[] }>(`/modules/${id}`);
  }

  // Lessons
  async getLesson(id: string) {
    return this.request<{
      lesson: Lesson;
      module?: Module;
      learningPathSlug?: string | null;
      blocks: LessonBlock[];
      challenges: Challenge[];
      challengeSubmissions?: Record<
        string,
        {
          id: string;
          challengeId: string;
          answer: string;
          status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
          score: number;
          feedback: string;
          explanation?: string;
          submittedAt: string;
        }
      >;
      moduleQuiz?: {
        moduleId: string;
        hasQuiz: boolean;
        passed: boolean;
        bestScorePercentage: number | null;
      } | null;
      prevLesson: { id: string; title: string } | null;
      nextLesson: { id: string; title: string } | null;
      progress: LessonProgress | null;
    }>(`/lessons/${id}`);
  }

  async updateLessonProgress(id: string, status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED') {
    const res = await this.request<{ progress: LessonProgress }>(`/lessons/${id}/progress`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('codepath:progress-updated', {
          detail: { lessonId: id, status: res.progress?.status ?? status },
        })
      );
    }
    return res;
  }

  // Challenges
  async submitChallenge(id: string, answer: string) {
    const res = await this.request<{
      submission: Submission;
      evaluation: {
        status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
        score: number;
        feedback: string;
        explanation?: string;
      };
      lessonCompleted: boolean;
      coinsAwarded?: {
        amount: number;
        newBalance: number;
      };
      coinsEarned?: number;
    }>(`/challenges/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    });

    if (typeof window !== 'undefined') {
      if (res.coinsAwarded?.newBalance !== undefined) {
        window.dispatchEvent(new CustomEvent('codepath:coins-updated', { detail: { balance: res.coinsAwarded.newBalance } }));
      }
      window.dispatchEvent(
        new CustomEvent('codepath:progress-updated', {
          detail: { challengeId: id, status: res.evaluation?.status, lessonCompleted: res.lessonCompleted },
        })
      );
    }

    return res;
  }

  async getMySubmissions() {
    const res = await this.request<{ submissions: Submission[] }>('/submissions/me');
    return res.submissions;
  }

  async getMyProgress() {
    return this.request<{
      progresses: LessonProgress[];
      stats: UserStats;
      lastLesson: Lesson | null;
    }>('/progress/me');
  }

  // Module Quiz & Bank Soal
  async getModuleQuiz(moduleId: string) {
    return this.request<{
      module: Module;
      questions: Challenge[];
      hasPassed?: boolean;
      bestScorePercentage?: number | null;
      previousAttempt?: QuizAttempt | null;
    }>(`/modules/${moduleId}/quiz`);
  }

  async submitModuleQuiz(moduleId: string, answers: Record<string, string>) {
    const res = await this.request<{
      attempt: QuizAttempt;
      passed: boolean;
      passingScore: number;
      scorePercentage: number;
      correctCount: number;
      totalCount: number;
      results: Array<{
        challengeId: string;
        title: string;
        studentAnswer: string;
        isCorrect: boolean;
        feedback: string;
        explanation?: string;
      }>;
      newlyUnlockedBadges: string[];
      coinsAwarded?: {
        amount: number;
        newBalance: number;
      };
      moduleBonusCoins?: number;
    }>(`/modules/${moduleId}/quiz/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    });

    if (typeof window !== 'undefined') {
      if (res.coinsAwarded?.newBalance !== undefined) {
        window.dispatchEvent(new CustomEvent('codepath:coins-updated', { detail: { balance: res.coinsAwarded.newBalance } }));
      }
      window.dispatchEvent(
        new CustomEvent('codepath:progress-updated', {
          detail: { moduleId, passed: res.passed },
        })
      );
    }

    return res;
  }

  async getMyQuizAttempts() {
    const res = await this.request<{ attempts: QuizAttempt[] }>('/quiz-attempts/me');
    return res.attempts;
  }

  async getMyBadges() {
    const res = await this.request<{ badges: any[] }>('/badges/me');
    return res.badges;
  }

  // Admin
  async getAdminAnalytics() {
    const res = await this.request<{ analytics: any }>('/admin/analytics');
    return res.analytics;
  }

  async getAdminUsers() {
    const res = await this.request<{ users: any[] }>('/admin/users');
    return res.users;
  }

  async getAdminLessons() {
    const res = await this.request<{ lessons: any[] }>('/admin/lessons');
    return res.lessons;
  }

  async createLesson(data: any) {
    return this.request<{ lesson: Lesson }>('/admin/lessons', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateLesson(id: string, data: any) {
    return this.request<{ lesson: Lesson }>(`/admin/lessons/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async publishLesson(id: string) {
    return this.request<{ lesson: Lesson; message: string }>(`/admin/lessons/${id}/publish`, {
      method: 'POST',
    });
  }

  async archiveLesson(id: string) {
    return this.request<{ lesson: Lesson; message: string }>(`/admin/lessons/${id}/archive`, {
      method: 'POST',
    });
  }

  async deleteLesson(id: string) {
    return this.request<{ message: string }>(`/admin/lessons/${id}`, {
      method: 'DELETE',
    });
  }

  async createChallenge(data: any) {
    return this.request<{ challenge: Challenge }>('/admin/challenges', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteChallenge(id: string) {
    return this.request<{ message: string }>(`/admin/challenges/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================
  // Capybara Companion & Shop
  // ==========================================

  async getCompanionData() {
    return this.request<CompanionFullData>('/companion');
  }

  async updateCompanionProfile(data: {
    name?: string;
    defaultExpression?: string;
    animationPreference?: string;
    appearanceSettings?: any;
  }) {
    return this.request<{
      profile: CapybaraProfile;
      equipped?: Record<AccessorySlot, AccessoryItem | null>;
      message: string;
    }>('/companion/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async updateCapybaraProfile(data: any) {
    const res = await this.updateCompanionProfile(data);
    return res.profile;
  }

  async resetCompanionAppearance() {
    return this.request<{
      profile: CapybaraProfile;
      equipped: Record<AccessorySlot, AccessoryItem | null>;
      message: string;
    }>('/companion/appearance/reset', {
      method: 'POST',
    });
  }

  async resetCapybaraAppearance() {
    return this.resetCompanionAppearance();
  }

  async getCoinWallet() {
    return this.request<{ wallet: CoinWallet }>('/companion/wallet');
  }

  async getCoinTransactions() {
    return this.request<{ transactions: CoinTransaction[] }>('/companion/transactions');
  }

  async getShopCatalog() {
    return this.request<{ catalog: AccessoryItem[] }>('/shop/catalog');
  }

  async buyAccessory(accessoryId: string) {
    const res = await this.request<{
      accessory: AccessoryItem;
      wallet: CoinWallet;
      message: string;
    }>('/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ accessoryId }),
    });
    if (typeof window !== 'undefined' && res.wallet) {
      window.dispatchEvent(new CustomEvent('codepath:coins-updated', { detail: { balance: res.wallet.balance } }));
    }
    return res;
  }

  async equipAccessory(accessoryId: string) {
    return this.request<{
      equipped: Record<AccessorySlot, AccessoryItem | null>;
      profile: CapybaraProfile;
      message: string;
    }>('/companion/equip', {
      method: 'POST',
      body: JSON.stringify({ accessoryId }),
    });
  }

  async unequipAccessory(slot: AccessorySlot) {
    return this.request<{
      equipped: Record<AccessorySlot, AccessoryItem | null>;
      profile: CapybaraProfile;
      message: string;
    }>('/companion/unequip', {
      method: 'POST',
      body: JSON.stringify({ slot }),
    });
  }

  async unequipAllAccessories() {
    return this.request<{
      equipped: Record<AccessorySlot, AccessoryItem | null>;
      profile: CapybaraProfile;
      message: string;
    }>('/companion/unequip-all', {
      method: 'POST',
    });
  }

  // Admin Shop & Rewards
  async getAdminShopCatalog() {
    return this.request<{ catalog: AccessoryItem[] }>('/admin/shop/catalog');
  }

  async createAdminAccessory(data: Partial<AccessoryItem>) {
    return this.request<{ accessory: AccessoryItem; message: string }>('/admin/shop/catalog', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateAdminAccessory(id: string, data: Partial<AccessoryItem>) {
    return this.request<{ accessory: AccessoryItem; message: string }>(`/admin/shop/catalog/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteAdminAccessory(id: string) {
    return this.request<{ message: string }>(`/admin/shop/catalog/${id}`, {
      method: 'DELETE',
    });
  }

  async getAdminRewardsConfig() {
    return this.request<{ config: RewardConfig }>('/admin/rewards/config');
  }

  async getAdminRewardConfig() {
    const res = await this.getAdminRewardsConfig();
    return res.config;
  }

  async updateAdminRewardsConfig(data: Partial<RewardConfig>) {
    return this.request<{ config: RewardConfig; message: string }>('/admin/rewards/config', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async updateAdminRewardConfig(data: Partial<RewardConfig>) {
    const res = await this.updateAdminRewardsConfig(data);
    return res.config;
  }

  async getAdminCoinTransactions() {
    return this.request<{ transactions: CoinTransaction[] }>('/admin/coins/transactions');
  }

  // ==========================================
  // JAVASCRIPT PLAYGROUND METHODS
  // ==========================================

  async getPlaygroundChallenges() {
    const res = await this.request<{ challenges: any[] }>('/playground/challenges');
    return res.challenges;
  }

  async evaluatePlaygroundChallenge(
    challengeId: string,
    code: string,
    clientVerification?: {
      allPassed: boolean;
      status?: 'SUCCESS' | 'ERROR' | 'TIMEOUT';
      errorName?: string;
      errorMessage?: string;
      consoleOutputs?: string[];
      testResults?: Array<{
        description: string;
        passed: boolean;
        actual?: string;
        error?: string;
      }>;
    }
  ) {
    const res = await this.request<{
      evaluation: {
        status: 'ACCEPTED' | 'INCORRECT' | 'ERROR' | 'TIMEOUT';
        score: number;
        allPassed: boolean;
        testResults: Array<{
          description: string;
          passed: boolean;
          expected: string;
          actual?: string;
          error?: string;
        }>;
        feedback: string;
        explanation?: string;
        errorDetail?: {
          name: string;
          message: string;
          friendlyTip: string;
        };
      };
      coinsAwarded?: number;
      isFirstTime?: boolean;
      wallet?: CoinWallet | null;
    }>('/playground/evaluate', {
      method: 'POST',
      body: JSON.stringify({ challengeId, code, ...(clientVerification ? { clientVerification } : {}) }),
    });

    if (
      typeof window !== 'undefined' &&
      res.coinsAwarded &&
      res.coinsAwarded > 0 &&
      res.wallet?.balance !== undefined
    ) {
      window.dispatchEvent(
        new CustomEvent('codepath:coins-updated', {
          detail: { balance: res.wallet.balance },
        })
      );
    }

    return res;
  }

  async getPlaygroundProgress() {
    return this.request<{
      completedChallengeIds: string[];
      progressList?: Array<{
        id: string;
        userId: string;
        challengeId: string;
        code: string;
        completedAt: string;
      }>;
    }>('/playground/progress');
  }

  async savePlaygroundDraft(key: string, code: string) {
    return this.request<{ success: boolean; draft: any }>('/playground/draft', {
      method: 'POST',
      body: JSON.stringify({ key, code }),
    });
  }

  async getPlaygroundDraft(key: string) {
    return this.request<{ draft: { code: string; updatedAt: string } | null }>(
      `/playground/draft/${encodeURIComponent(key)}`
    );
  }

  // HTML & CSS Playground
  async getHtmlCssPlaygroundChallenges() {
    return this.request<{
      challenges: any[];
      examples: any[];
    }>('/playground/html-css/challenges');
  }

  async evaluateHtmlCssPlayground(challengeId: string, htmlCode: string, cssCode: string) {
    const res = await this.request<{
      evaluation: {
        status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
        score: number;
        feedback: string;
        checks: Array<{ description: string; passed: boolean; tip?: string }>;
      };
      coinsAwarded: number;
      isFirstTime: boolean;
      wallet?: CoinWallet;
    }>('/playground/html-css/evaluate', {
      method: 'POST',
      body: JSON.stringify({ challengeId, htmlCode, cssCode }),
    });

    if (typeof window !== 'undefined' && res.wallet?.balance !== undefined) {
      window.dispatchEvent(
        new CustomEvent('codepath:coins-updated', {
          detail: { balance: res.wallet.balance },
        })
      );
    }

    return res;
  }

  // Admin Paths & Modules
  async getAdminPaths() {
    const res = await this.request<{ paths: any[] }>('/admin/paths');
    return res.paths;
  }

  async createAdminPath(data: any) {
    return this.request<{ path: any }>('/admin/paths', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateAdminPath(id: string, data: any) {
    return this.request<{ path: any }>(`/admin/paths/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async createAdminModule(data: any) {
    return this.request<{ module: any }>('/admin/modules', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateAdminModule(id: string, data: any) {
    return this.request<{ module: any }>(`/admin/modules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteAdminModule(id: string) {
    return this.request<{ message: string }>(`/admin/modules/${id}`, {
      method: 'DELETE',
    });
  }

  // Super Admin Management
  async getAdminInvitations() {
    const res = await this.request<{ invitations: AdminInvitation[] }>('/admin/invitations');
    return res.invitations;
  }

  async createAdminInvitation(data: { email: string; name: string; role: Role }) {
    return this.request<{ invitation: AdminInvitation; token: string; message: string }>('/admin/invitations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async revokeAdminInvitation(id: string) {
    return this.request<{ message: string }>(`/admin/invitations/${id}/revoke`, {
      method: 'POST',
    });
  }

  async updateAdminUserStatus(id: string, status: 'ACTIVE' | 'INACTIVE') {
    return this.request<{ user: User; message: string }>(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  async updateAdminUserRole(id: string, role: Role) {
    return this.request<{ user: User; message: string }>(`/admin/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  }

  async getAdminAuditLogs() {
    const res = await this.request<{ logs: AuditLog[] }>('/admin/audit-logs');
    return res.logs;
  }

  async getAdminUserActivities(params?: {
    search?: string;
    activity?: AuthActivityType | 'ALL';
    status?: AuthActivityStatus | 'ALL';
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }): Promise<UserActivitiesResponse> {
    const query = new URLSearchParams();
    if (params?.search?.trim()) query.set('search', params.search.trim());
    if (params?.activity && params.activity !== 'ALL') query.set('activity', params.activity);
    if (params?.status && params.status !== 'ALL') query.set('status', params.status);
    if (params?.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params?.dateTo) query.set('dateTo', params.dateTo);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<UserActivitiesResponse>(
      `/admin/user-activities${qs ? `?${qs}` : ''}`
    );
  }

  // Backup & Recovery (Super Admin)
  async getBackups(): Promise<DatabaseBackupMetadata[]> {
    const res = await this.request<{ backups: DatabaseBackupMetadata[] }>('/admin/backups');
    return res.backups;
  }

  async getBackupOverview(): Promise<{
    backups: DatabaseBackupMetadata[];
    driver: 'json' | 'postgres';
    capabilities: { jsonBackupSupported: boolean; managedRestoreSupported: boolean };
  }> {
    const res = await this.request<{
      backups: DatabaseBackupMetadata[];
      driver?: 'json' | 'postgres';
      capabilities?: { jsonBackupSupported: boolean; managedRestoreSupported: boolean };
    }>('/admin/backups');
    const driver = res.driver === 'postgres' ? 'postgres' : 'json';
    return {
      backups: res.backups || [],
      driver,
      capabilities: res.capabilities || {
        jsonBackupSupported: driver === 'json',
        managedRestoreSupported: driver === 'json',
      },
    };
  }

  async createBackup(): Promise<{ backup: DatabaseBackupMetadata; message: string }> {
    return this.request<{ backup: DatabaseBackupMetadata; message: string }>('/admin/backups', {
      method: 'POST',
    });
  }

  async validateBackup(id: string): Promise<{ valid: boolean; metadata?: DatabaseBackupMetadata; error?: string }> {
    return this.request<{ valid: boolean; metadata?: DatabaseBackupMetadata; error?: string }>(
      `/admin/backups/${encodeURIComponent(id)}/validate`,
      { method: 'POST' }
    );
  }

  async restoreBackup(id: string): Promise<{
    success: boolean;
    safetyBackup?: DatabaseBackupMetadata;
    restoredCounts?: any;
    message: string;
  }> {
    return this.request<{
      success: boolean;
      safetyBackup?: DatabaseBackupMetadata;
      restoredCounts?: any;
      message: string;
    }>(`/admin/backups/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
    });
  }
}

export const api = new ApiClient();

