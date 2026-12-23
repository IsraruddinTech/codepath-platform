import type { TransactionContractName } from '../infrastructure/transaction-context';
import type {
  AccessoryItem,
  AccessorySlot,
  AdminInvitation,
  AnalyticsSummary,
  AuditLog,
  CapybaraProfile,
  Challenge,
  ChallengeAnswer,
  ChallengeOption,
  CoinAwardResult,
  CoinDeductResult,
  CoinTransaction,
  CoinTransactionType,
  CoinWallet,
  CompanionFullData,
  DatabaseBackupMetadata,
  EmailVerificationToken,
  EquipResult,
  EquippedAccessory,
  LearningPath,
  Lesson,
  LessonBlock,
  LessonProgress,
  LessonProgressStatus,
  Module,
  PasswordResetToken,
  PlaygroundDraft,
  PlaygroundProgress,
  QuizAttempt,
  RewardConfig,
  Role,
  Session,
  ShopBuyResult,
  Submission,
  User,
  UserAccessory,
  UserActivityQueryParams,
  UserActivityQueryResult,
  UserBadge,
} from './types';

export interface IUserRepository {
  findById(id: string): Promise<User | undefined>;
  findByEmail(email: string): Promise<User | undefined>;
  findAll(): Promise<User[]>;
  findPaginated(params: { limit: number; offset: number }): Promise<{ items: User[]; total: number }>;
  create(input: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User>;
  updateStatus(userId: string, status: 'ACTIVE' | 'INACTIVE'): Promise<User | undefined>;
  updateRole(userId: string, role: Role): Promise<User | undefined>;
  updateProfileCredentials(
    userId: string,
    updates: { name?: string; passwordHash?: string; status?: 'ACTIVE' | 'INACTIVE'; role?: Role }
  ): Promise<User | undefined>;
  setEmailVerified(userId: string, emailVerified: boolean): Promise<User | undefined>;
  updateLastLogin(userId: string): Promise<void>;
  countActiveSuperAdmins(excludeUserId?: string): Promise<number>;
}

export interface ISessionRepository {
  create(userId: string, ttlDays?: number): Promise<Session>;
  findValidById(sessionId: string): Promise<Session | undefined>;
  deleteById(sessionId: string): Promise<void>;
  deleteByUserId(userId: string): Promise<void>;
}

export interface ITokenRepository {
  // Email verification tokens
  createEmailVerificationToken(user: User): Promise<{ rawToken: string; record: EmailVerificationToken }>;
  findEmailVerificationTokenByHash(tokenHash: string): Promise<EmailVerificationToken | undefined>;
  verifyEmailWithToken(
    rawToken: string
  ): Promise<{ success: boolean; error?: string; user?: User; message?: string }>;

  // Password reset tokens
  createPasswordResetToken(user: User): Promise<{ rawToken: string; record: PasswordResetToken }>;
  findPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | undefined>;
  findValidPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | undefined>;
  revokePasswordResetToken(tokenId: string): Promise<boolean>;
  resetPasswordWithToken(
    rawToken: string,
    newPasswordPlain: string,
    precomputedPasswordHash?: string
  ): Promise<{
    success: boolean;
    error?: string;
    errorCode?: 'RESET_TOKEN_INVALID' | 'RESET_TOKEN_USED' | 'RESET_TOKEN_EXPIRED' | 'VALIDATION_ERROR';
    user?: User;
  }>;

  // Admin invitations
  listAdminInvitations(): Promise<AdminInvitation[]>;
  findAdminInvitationById(id: string): Promise<AdminInvitation | undefined>;
  findAdminInvitationByTokenHash(tokenHash: string): Promise<AdminInvitation | undefined>;
  createAdminInvitation(
    inv: Omit<AdminInvitation, 'id' | 'createdAt' | 'status'>
  ): Promise<AdminInvitation>;
  revokeAdminInvitation(id: string): Promise<boolean>;
  revokePendingAdminInvitationsByEmail(email: string): Promise<number>;
  acceptAdminInvitation(id: string): Promise<boolean>;
}

export interface ICurriculumRepository {
  // Learning paths
  getLearningPaths(onlyPublished?: boolean): Promise<LearningPath[]>;
  getLearningPathBySlug(slug: string): Promise<LearningPath | undefined>;
  getLearningPathById(id: string): Promise<LearningPath | undefined>;
  createLearningPath(input: Omit<LearningPath, 'id' | 'createdAt' | 'updatedAt'>): Promise<LearningPath>;
  updateLearningPath(id: string, updates: Partial<LearningPath>): Promise<LearningPath | undefined>;

  // Modules
  getModulesByPathId(learningPathId: string, onlyPublished?: boolean): Promise<Module[]>;
  getAllModules(onlyPublished?: boolean): Promise<Module[]>;
  getModulesByIds(ids: string[]): Promise<Module[]>;
  getModuleById(id: string): Promise<Module | undefined>;
  createModule(input: Omit<Module, 'id' | 'createdAt' | 'updatedAt'>): Promise<Module>;
  updateModule(id: string, updates: Partial<Module>): Promise<Module | undefined>;
  deleteModule(id: string): Promise<boolean>;

  // Lessons & blocks
  getLessonsByModuleId(moduleId: string, onlyPublished?: boolean): Promise<Lesson[]>;
  getLessonsByModuleIds(moduleIds: string[], onlyPublished?: boolean): Promise<Lesson[]>;
  getLessonCountsByModuleIds(
    moduleIds: string[],
    onlyPublished?: boolean
  ): Promise<Record<string, number>>;
  getAllLessons(): Promise<Lesson[]>;
  getLessonsPaginated(params: { limit: number; offset: number }): Promise<{ items: Lesson[]; total: number }>;
  getLessonById(id: string): Promise<Lesson | undefined>;
  createLesson(input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>): Promise<Lesson>;
  createLessonWithBlocks(
    input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>,
    blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<Lesson>;
  updateLesson(id: string, updates: Partial<Lesson>): Promise<Lesson | undefined>;
  updateLessonWithBlocks(
    id: string,
    updates: Partial<Lesson>,
    blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<Lesson | undefined>;
  deleteLesson(id: string): Promise<boolean>;
  getBlocksByLessonId(lessonId: string): Promise<LessonBlock[]>;
  getBlockCountsByLessonIds(lessonIds: string[]): Promise<Record<string, number>>;
  saveBlocksForLesson(
    lessonId: string,
    blocks: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<LessonBlock[]>;
}

export interface IChallengeRepository {
  getChallengesByLessonId(lessonId: string, onlyPublished?: boolean): Promise<Challenge[]>;
  getQuestionsByModuleId(moduleId: string, onlyPublished?: boolean): Promise<Challenge[]>;
  getChallengeById(id: string): Promise<Challenge | undefined>;
  getChallengeOptions(challengeId: string): Promise<ChallengeOption[]>;
  getChallengeOptionsByChallengeIds(challengeIds: string[]): Promise<ChallengeOption[]>;
  getChallengeCountsByLessonIds(
    lessonIds: string[],
    onlyPublished?: boolean
  ): Promise<Record<string, number>>;
  /** STRICT SERVER-SIDE EVALUATION ACCESSOR ONLY — never serialize to HTTP responses */
  getChallengeAnswerForEvaluation(challengeId: string): Promise<ChallengeAnswer | undefined>;
  createChallenge(
    challenge: Omit<Challenge, 'id' | 'createdAt' | 'updatedAt'>,
    options: string[],
    answer: { correctAnswer: string; explanation: string; evaluationConfig?: ChallengeAnswer['evaluationConfig'] }
  ): Promise<Challenge>;
  updateChallenge(
    id: string,
    updates: Partial<Challenge>,
    options?: string[],
    answer?: { correctAnswer: string; explanation: string; evaluationConfig?: ChallengeAnswer['evaluationConfig'] }
  ): Promise<Challenge | undefined>;
  deleteChallenge(id: string): Promise<boolean>;

  // Submissions & Quiz attempts
  recordSubmission(submission: Omit<Submission, 'id' | 'submittedAt'>): Promise<Submission>;
  getSubmissionsByUserId(userId: string): Promise<Submission[]>;
  getSubmissionsByUserIdPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: Submission[]; total: number }>;
  getSubmissionStatsByUserIds(
    userIds: string[]
  ): Promise<Record<string, { total: number; accepted: number }>>;
  recordQuizAttempt(attempt: Omit<QuizAttempt, 'id' | 'createdAt'>): Promise<QuizAttempt>;
  getQuizAttemptsByUserId(userId: string): Promise<QuizAttempt[]>;
  getQuizAttemptsByUserIdPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: QuizAttempt[]; total: number }>;
}

export interface IProgressRepository {
  // Lesson progress
  getLessonProgress(userId: string, lessonId: string): Promise<LessonProgress | undefined>;
  getUserAllProgress(userId: string): Promise<LessonProgress[]>;
  getCompletedLessonCountsByUserIds(userIds: string[]): Promise<Record<string, number>>;
  upsertLessonProgress(
    userId: string,
    lessonId: string,
    status: LessonProgressStatus
  ): Promise<LessonProgress>;

  // Badges
  getUserBadges(userId: string): Promise<UserBadge[]>;
  unlockBadge(userId: string, badgeCode: string): Promise<UserBadge | null>;

  // Playground progress & drafts
  getPlaygroundProgress(userId: string): Promise<PlaygroundProgress[]>;
  isPlaygroundChallengeCompleted(userId: string, challengeId: string): Promise<boolean>;
  recordPlaygroundCompletion(userId: string, challengeId: string, code: string): Promise<PlaygroundProgress>;
  savePlaygroundDraft(userId: string, key: string, code: string): Promise<PlaygroundDraft>;
  getPlaygroundDraft(userId: string, key: string): Promise<PlaygroundDraft | undefined>;
}

export interface ICompanionRepository {
  // Profile
  getOrCreateCapybaraProfile(userId: string): Promise<CapybaraProfile>;
  updateCapybaraProfile(userId: string, updates: Partial<CapybaraProfile>): Promise<CapybaraProfile>;
  resetCapybaraAppearance(userId: string): Promise<CapybaraProfile>;
  getCompanionFullData(userId: string): Promise<CompanionFullData>;

  // Coin wallet & transactions
  getOrCreateCoinWallet(userId: string): Promise<CoinWallet>;
  hasTransactionWithKey(idempotencyKey: string): Promise<boolean>;
  awardCoins(
    userId: string,
    amount: number,
    transactionType: CoinTransactionType,
    sourceId: string,
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground',
    description: string,
    idempotencyKey?: string
  ): Promise<CoinAwardResult>;
  deductCoins(
    userId: string,
    amount: number,
    transactionType: CoinTransactionType,
    sourceId: string,
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground',
    description: string
  ): Promise<CoinDeductResult>;
  getCoinTransactions(userId: string): Promise<CoinTransaction[]>;
  getCoinTransactionsPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: CoinTransaction[]; total: number }>;
  getAllCoinTransactions(): Promise<CoinTransaction[]>;
  getAllCoinTransactionsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: CoinTransaction[]; total: number }>;

  // Shop & Inventory & Equipped
  getAccessoryCatalog(onlyActive?: boolean): Promise<AccessoryItem[]>;
  getAccessoryById(id: string): Promise<AccessoryItem | undefined>;
  createAccessoryItem(input: Omit<AccessoryItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<AccessoryItem>;
  updateAccessoryItem(id: string, updates: Partial<AccessoryItem>): Promise<AccessoryItem | undefined>;
  deleteAccessoryItem(id: string): Promise<boolean>;
  getUserAccessories(userId: string): Promise<UserAccessory[]>;
  hasUserAccessory(userId: string, accessoryId: string): Promise<boolean>;
  buyAccessory(userId: string, accessoryId: string): Promise<ShopBuyResult>;
  getEquippedAccessories(userId: string): Promise<EquippedAccessory[]>;
  getEquippedMap(userId: string): Promise<Record<AccessorySlot, AccessoryItem | null>>;
  equipAccessory(userId: string, accessoryId: string): Promise<EquipResult>;
  unequipAccessory(userId: string, slot: AccessorySlot): Promise<EquipResult>;
  unequipAllAccessories(userId: string): Promise<EquipResult>;

  // Reward config
  getRewardConfig(): Promise<RewardConfig>;
  updateRewardConfig(updates: Partial<RewardConfig>): Promise<RewardConfig>;
}

export interface IAuditRepository {
  recordAuditLog(log: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog>;
  getAuditLogs(limit?: number): Promise<AuditLog[]>;
  getAuditLogsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: AuditLog[]; total: number }>;
  getUserActivities(params: UserActivityQueryParams): Promise<UserActivityQueryResult>;
  getAnalytics(): Promise<AnalyticsSummary>;
}

export interface IBackupRepository {
  listBackups(): Promise<DatabaseBackupMetadata[]>;
  createBackup(
    triggeredBy?: 'MANUAL' | 'SCHEDULED' | 'PRE_RESTORE' | 'CLI',
    recordAudit?: boolean
  ): Promise<DatabaseBackupMetadata>;
  validateBackup(
    backupIdOrFilename: string
  ): Promise<{ valid: boolean; metadata?: DatabaseBackupMetadata; error?: string }>;
  restoreBackup(
    backupIdOrFilename: string,
    restoredByEmail?: string
  ): Promise<{
    success: boolean;
    safetyBackup?: DatabaseBackupMetadata;
    error?: string;
    restoredCounts?: Record<string, number>;
  }>;
}

export interface LoginLockoutStatus {
  isLocked: boolean;
  remainingMinutes?: number;
  retryAfterSeconds?: number;
}

export interface FailedLoginRecordResult {
  attempts: number;
  isLocked: boolean;
  blockedUntil?: string;
}

export interface ForgotPasswordConsumeResult {
  allowed: boolean;
  attempts: number;
  retryAfterSeconds?: number;
  windowResetAt: string;
}

export interface ResendVerificationConsumeResult {
  allowed: boolean;
  waitSeconds?: number;
  windowResetAt: string;
}

export type {
  AuthAccountRateLimitScope,
  AuthIpRateLimitScope,
  FixedWindowRateLimitScope,
  RateLimitScope,
} from '../infrastructure/rate-limit-key';

export interface FixedWindowConsumeOptions {
  maxRequests: number;
  windowMs: number;
}

export interface FixedWindowConsumeResult {
  allowed: boolean;
  attempts: number;
  maxRequests: number;
  remaining: number;
  retryAfterSeconds?: number;
  windowResetAt: string;
}

export interface RateLimitCleanupResult {
  deletedCount: number;
  batchesExecuted: number;
}

export interface IRateLimitRepository {
  checkLoginLockout(email: string): Promise<LoginLockoutStatus>;
  recordFailedLogin(email: string): Promise<FailedLoginRecordResult>;
  resetFailedLogin(email: string): Promise<void>;
  consumeFixedWindow(
    scope: import('../infrastructure/rate-limit-key').FixedWindowRateLimitScope,
    identifier: string,
    options: FixedWindowConsumeOptions
  ): Promise<FixedWindowConsumeResult>;
  consumeForgotPasswordAttempt(email: string): Promise<ForgotPasswordConsumeResult>;
  consumeResendVerificationCooldown(userId: string): Promise<ResendVerificationConsumeResult>;
  cleanupExpired(options?: {
    retentionGraceMs?: number;
    batchSize?: number;
    maxBatches?: number;
    statementTimeoutMs?: number;
  }): Promise<RateLimitCleanupResult>;
  countEntries(options?: { statementTimeoutMs?: number }): Promise<number>;
}

export interface RepositoryBundle {
  readonly driver: 'json' | 'postgres';
  readonly users: IUserRepository;
  readonly sessions: ISessionRepository;
  readonly tokens: ITokenRepository;
  readonly curriculum: ICurriculumRepository;
  readonly challenges: IChallengeRepository;
  readonly progress: IProgressRepository;
  readonly companion: ICompanionRepository;
  readonly audit: IAuditRepository;
  readonly backup: IBackupRepository;
  readonly rateLimits: IRateLimitRepository;
  runInTransaction<T>(
    contract: TransactionContractName,
    work: (repos: RepositoryBundle) => Promise<T>
  ): Promise<T>;
}
