import type {
  AccessoryItem,
  AccessoryRarity,
  AccessorySlot,
  AdminInvitation,
  AuditLog,
  CapybaraAppearanceSettings,
  CapybaraProfile,
  Challenge,
  ChallengeAnswer,
  ChallengeDifficulty,
  ChallengeOption,
  ChallengeType,
  CoinTransaction,
  CoinTransactionType,
  CoinWallet,
  ContentStatus,
  DatabaseBackupMetadata,
  EmailVerificationToken,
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
  Submission,
  SubmissionStatus,
  User,
  UserAccessory,
  UserBadge,
} from '../types';

export type {
  AccessoryItem,
  AccessoryRarity,
  AccessorySlot,
  AdminInvitation,
  AuditLog,
  CapybaraAppearanceSettings,
  CapybaraProfile,
  Challenge,
  ChallengeAnswer,
  ChallengeDifficulty,
  ChallengeOption,
  ChallengeType,
  CoinTransaction,
  CoinTransactionType,
  CoinWallet,
  ContentStatus,
  DatabaseBackupMetadata,
  EmailVerificationToken,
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
  Submission,
  SubmissionStatus,
  User,
  UserAccessory,
  UserBadge,
};

// PostgreSQL-aligned Companion Enums (Phase 6.2 Section E.3)
export const VALID_CAPYBARA_EXPRESSIONS = [
  'idle',
  'happy',
  'coding',
  'thinking',
  'reading',
] as const;
export type ValidCapybaraExpression = (typeof VALID_CAPYBARA_EXPRESSIONS)[number];

export const VALID_ANIMATION_PREFERENCES = ['active', 'minimal', 'reduced'] as const;
export type ValidAnimationPreference = (typeof VALID_ANIMATION_PREFERENCES)[number];

// PostgreSQL singleton ID & default mascot name contracts (Phase 6.2 Section E.4 & F)
export const DEFAULT_CAPYBARA_NAME = 'Rara';
export const REWARD_CONFIG_SINGLETON_ID = 'default';

export const DEFAULT_CAPYBARA_APPEARANCE: CapybaraAppearanceSettings = {
  furColor: '#E3A871',
  snoutColor: '#BF8255',
  bellyColor: '#E8B584',
  earColor: '#E3A871',
  skinId: 'default',
};

export const VALID_ROLES = ['STUDENT', 'ADMIN', 'SUPER_ADMIN'] as const;

export function isValidRole(value: unknown): value is Role {
  return value === 'STUDENT' || value === 'ADMIN' || value === 'SUPER_ADMIN';
}

// Safe / Sanitized DTOs (Section F: never leak passwordHash, tokenHash, or challenge_answers)
export type PublicUser = Omit<User, 'passwordHash'>;
export type PublicAdminInvitation = Omit<AdminInvitation, 'tokenHash'>;
export type PublicChallenge = Omit<Challenge, 'options'> & { options?: ChallengeOption[] };

export function sanitizeUser(user: User): PublicUser {
  if (!user || typeof user !== 'object' || !user.id || !user.email || !isValidRole(user.role)) {
    throw new Error('Data akun pengguna tidak valid atau tidak memiliki peran yang sah.');
  }

  const normalized: PublicUser = {
    id: String(user.id),
    name: String(user.name || '').trim() || 'Pengguna CodePath',
    email: String(user.email).trim().toLowerCase(),
    role: user.role,
    status: user.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    emailVerified: Boolean(user.emailVerified),
    createdAt: toIsoTimestamp(user.createdAt),
    updatedAt: toIsoTimestamp(user.updatedAt),
  };

  if (user.lastLoginAt) {
    normalized.lastLoginAt = toIsoTimestamp(user.lastLoginAt);
  }

  return normalized;
}

export function sanitizeAdminInvitation(invitation: AdminInvitation): PublicAdminInvitation {
  const { tokenHash: _omitted, ...safe } = invitation;
  return safe;
}

// ============================================================================
// DATA MAPPING CONTRACTS FOR POSTGRESQL PHASE 6.3 (Section F)
// ============================================================================

export interface StoragePlaygroundDraftRow {
  id: string;
  userId: string;
  draftKey?: string;
  key?: string;
  code: string;
  updatedAt: string | Date;
}

export interface StorageQuizAttemptRow extends Omit<QuizAttempt, 'scorePercentage' | 'createdAt'> {
  scorePercentage: number | string;
  createdAt: string | Date;
}

export interface StorageRewardConfigRow extends Omit<RewardConfig, 'updatedAt'> {
  id?: string;
  updatedAt: string | Date;
}

export function toIsoTimestamp(value: string | Date | undefined): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

/** Maps PostgreSQL `playground_drafts.draftKey` <-> API `PlaygroundDraft.key` */
export function mapPlaygroundDraftFromStorage(row: StoragePlaygroundDraftRow): PlaygroundDraft {
  const resolvedKey = row.key !== undefined ? row.key : row.draftKey;
  return {
    id: row.id,
    userId: row.userId,
    key: String(resolvedKey ?? ''),
    code: row.code,
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapPlaygroundDraftToStorage(
  draft: Pick<PlaygroundDraft, 'id' | 'userId' | 'key' | 'code' | 'updatedAt'>
): {
  id: string;
  userId: string;
  draftKey: string;
  code: string;
  updatedAt: Date;
} {
  return {
    id: draft.id,
    userId: draft.userId,
    draftKey: draft.key,
    code: draft.code,
    updatedAt: new Date(draft.updatedAt),
  };
}

/** Maps PostgreSQL `numeric(5,2)` string or number to JS finite number */
export function mapQuizScoreFromStorage(raw: number | string): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) {
    throw new Error(`[Mapping Error] Nilai scorePercentage tidak valid: ${String(raw)}`);
  }
  return num;
}

export function mapQuizAttemptFromStorage(row: StorageQuizAttemptRow): QuizAttempt {
  return {
    ...row,
    scorePercentage: mapQuizScoreFromStorage(row.scorePercentage),
    createdAt: toIsoTimestamp(row.createdAt),
  };
}

/** Maps PostgreSQL `reward_configs` singleton row (`id='default'`) <-> API `RewardConfig` */
export function mapRewardConfigToStorage(config: RewardConfig): {
  id: string;
  quizCorrectFirstTime: number;
  moduleCompletionBonus: number;
  codingChallengeBonus: number;
  welcomeBonus: number;
  updatedAt: Date;
} {
  return {
    id: REWARD_CONFIG_SINGLETON_ID,
    quizCorrectFirstTime: config.quizCorrectFirstTime,
    moduleCompletionBonus: config.moduleCompletionBonus,
    codingChallengeBonus: config.codingChallengeBonus,
    welcomeBonus: config.welcomeBonus,
    updatedAt: new Date(config.updatedAt),
  };
}

export function mapRewardConfigFromStorage(row: StorageRewardConfigRow): RewardConfig {
  return {
    quizCorrectFirstTime: row.quizCorrectFirstTime,
    moduleCompletionBonus: row.moduleCompletionBonus,
    codingChallengeBonus: row.codingChallengeBonus,
    welcomeBonus: row.welcomeBonus,
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

/** Normalizes audit_logs.details into JSONB-compatible object consistently with Phase 5B ETL */
export function normalizeAuditDetailsForJsonb(
  details: string | Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (details !== null && details !== undefined && typeof details === 'object' && !Array.isArray(details)) {
    return details;
  }
  return {
    message: String(details ?? ''),
  };
}

export interface CompanionCatalogItemWithStatus extends AccessoryItem {
  isOwned: boolean;
  isEquipped: boolean;
}

export interface CompanionFullData {
  profile: CapybaraProfile;
  wallet: CoinWallet;
  equipped: Record<AccessorySlot, AccessoryItem | null>;
  inventory: CompanionCatalogItemWithStatus[];
  catalog: CompanionCatalogItemWithStatus[];
  recentTransactions: CoinTransaction[];
}

export interface CoinAwardResult {
  success: boolean;
  duplicate?: boolean;
  wallet: CoinWallet;
  transaction?: CoinTransaction;
}

export interface CoinDeductResult {
  success: boolean;
  error?: string;
  wallet?: CoinWallet;
  transaction?: CoinTransaction;
}

export interface ShopBuyResult {
  success: boolean;
  error?: string;
  accessory?: AccessoryItem;
  wallet?: CoinWallet;
}

export interface EquipResult {
  success: boolean;
  error?: string;
  equippedMap: Record<AccessorySlot, AccessoryItem | null>;
}

export interface AnalyticsSummary {
  totalUsers: number;
  students: number;
  admins: number;
  publishedLessons: number;
  totalChallenges: number;
  totalSubmissions: number;
  acceptedSubmissions: number;
  completedProgresses: number;
  successRate: number;
  totalAccessories: number;
  activeAccessories: number;
  totalTransactions: number;
}

export type {
  AuthActivityReason,
  AuthActivityStatus,
  AuthActivityType,
  UserActivityQueryParams,
  UserActivityQueryResult,
  UserActivityRecord,
  UserActivitySummary,
} from '../infrastructure/activity-logger';
