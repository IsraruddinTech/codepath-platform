import { sanitizePostgresErrorMessage, type AppDatabase } from '../../../db';
import { classifyDatabaseError } from '../../infrastructure/error-classifier';
import {
  mapPlaygroundDraftFromStorage,
  mapQuizAttemptFromStorage,
  mapRewardConfigFromStorage,
  toIsoTimestamp,
  type AccessoryItem,
  type AdminInvitation,
  type AuditLog,
  type CapybaraAppearanceSettings,
  type CapybaraProfile,
  type Challenge,
  type ChallengeAnswer,
  type ChallengeOption,
  type CoinTransaction,
  type CoinWallet,
  type EquippedAccessory,
  type EmailVerificationToken,
  type LearningPath,
  type Lesson,
  type LessonBlock,
  type LessonProgress,
  type Module,
  type PasswordResetToken,
  type PlaygroundDraft,
  type PlaygroundProgress,
  type QuizAttempt,
  type RewardConfig,
  type Session,
  type Submission,
  type User,
  type UserAccessory,
  type UserBadge,
} from '../types';
import * as schema from '../../../db/schema';

export type PgExecutor = Pick<
  AppDatabase,
  'select' | 'insert' | 'update' | 'delete' | 'execute' | 'transaction'
>;

export function rethrowPgError(err: unknown): never {
  const classified = classifyDatabaseError(err);
  if (classified) {
    throw classified;
  }
  if (err instanceof Error) {
    err.message = sanitizePostgresErrorMessage(err);
    throw err;
  }
  throw new Error(sanitizePostgresErrorMessage(err));
}

export function mapUserRow(row: typeof schema.users.$inferSelect): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role,
    status: row.status,
    emailVerified: row.emailVerified,
    ...(row.lastLoginAt ? { lastLoginAt: toIsoTimestamp(row.lastLoginAt) } : {}),
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapSessionRow(row: typeof schema.sessions.$inferSelect): Session {
  return {
    id: row.id,
    userId: row.userId,
    expiresAt: toIsoTimestamp(row.expiresAt),
    createdAt: toIsoTimestamp(row.createdAt),
  };
}

export function mapEmailVerificationTokenRow(
  row: typeof schema.emailVerificationTokens.$inferSelect
): EmailVerificationToken {
  return {
    id: row.id,
    userId: row.userId,
    userEmail: row.userEmail,
    tokenHash: row.tokenHash,
    expiresAt: toIsoTimestamp(row.expiresAt),
    used: row.used,
    ...(row.usedAt ? { usedAt: toIsoTimestamp(row.usedAt) } : {}),
    createdAt: toIsoTimestamp(row.createdAt),
  };
}

export function mapPasswordResetTokenRow(
  row: typeof schema.passwordResetTokens.$inferSelect
): PasswordResetToken {
  return {
    id: row.id,
    userId: row.userId,
    userEmail: row.userEmail,
    tokenHash: row.tokenHash,
    expiresAt: toIsoTimestamp(row.expiresAt),
    used: row.used,
    ...(row.usedAt ? { usedAt: toIsoTimestamp(row.usedAt) } : {}),
    createdAt: toIsoTimestamp(row.createdAt),
  };
}

export function mapAdminInvitationRow(
  row: typeof schema.adminInvitations.$inferSelect
): AdminInvitation {
  const effectiveStatus =
    row.status === 'PENDING' && row.expiresAt.getTime() < Date.now() ? 'EXPIRED' : row.status;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN',
    tokenHash: row.tokenHash,
    status: effectiveStatus,
    invitedByUserId: row.invitedByUserId ?? 'system',
    ...(row.invitedByName ? { invitedByName: row.invitedByName } : {}),
    ...(row.invitedByEmail ? { invitedByEmail: row.invitedByEmail } : {}),
    expiresAt: toIsoTimestamp(row.expiresAt),
    ...(row.acceptedAt ? { acceptedAt: toIsoTimestamp(row.acceptedAt) } : {}),
    ...(row.revokedAt ? { revokedAt: toIsoTimestamp(row.revokedAt) } : {}),
    createdAt: toIsoTimestamp(row.createdAt),
  };
}

export function mapAuditLogRow(row: typeof schema.auditLogs.$inferSelect): AuditLog {
  return {
    id: row.id,
    ...(row.userId ? { userId: row.userId } : {}),
    ...(row.userEmail ? { userEmail: row.userEmail } : {}),
    ...(row.actorId ? { actorId: row.actorId } : {}),
    ...(row.actorEmail ? { actorEmail: row.actorEmail } : {}),
    ...(row.targetEmail ? { targetEmail: row.targetEmail } : {}),
    action: row.action,
    details: (row.details ?? {}) as Record<string, unknown>,
    ...(row.ip ? { ip: row.ip } : {}),
    createdAt: toIsoTimestamp(row.createdAt),
  };
}

export function mapLearningPathRow(row: typeof schema.learningPaths.$inferSelect): LearningPath {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    language: row.language,
    level: row.level,
    orderIndex: row.orderIndex,
    status: row.status,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapModuleRow(row: typeof schema.modules.$inferSelect): Module {
  return {
    id: row.id,
    learningPathId: row.learningPathId,
    title: row.title,
    description: row.description,
    orderIndex: row.orderIndex,
    status: row.status,
    ...(row.passingScore !== null && row.passingScore !== undefined
      ? { passingScore: row.passingScore }
      : {}),
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapLessonRow(row: typeof schema.lessons.$inferSelect): Lesson {
  return {
    id: row.id,
    moduleId: row.moduleId,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    objectives: Array.isArray(row.objectives) ? (row.objectives as string[]) : [],
    estimatedMinutes: row.estimatedMinutes,
    orderIndex: row.orderIndex,
    status: row.status,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
    ...(row.publishedAt ? { publishedAt: toIsoTimestamp(row.publishedAt) } : {}),
  };
}

export function mapLessonBlockRow(row: typeof schema.lessonBlocks.$inferSelect): LessonBlock {
  return {
    id: row.id,
    lessonId: row.lessonId,
    type: row.type,
    content: (row.content ?? {}) as LessonBlock['content'],
    orderIndex: row.orderIndex,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapChallengeRow(row: typeof schema.challenges.$inferSelect): Challenge {
  return {
    id: row.id,
    ...(row.lessonId ? { lessonId: row.lessonId } : {}),
    ...(row.moduleId ? { moduleId: row.moduleId } : {}),
    title: row.title,
    instructions: row.instructions,
    type: row.type,
    ...(row.starterCode !== null && row.starterCode !== undefined
      ? { starterCode: row.starterCode }
      : {}),
    difficulty: row.difficulty,
    points: row.points,
    orderIndex: row.orderIndex,
    published: row.published,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapChallengeOptionRow(
  row: typeof schema.challengeOptions.$inferSelect
): ChallengeOption {
  return {
    id: row.id,
    challengeId: row.challengeId,
    optionText: row.optionText,
    orderIndex: row.orderIndex,
  };
}

export function mapChallengeAnswerRow(
  row: typeof schema.challengeAnswers.$inferSelect
): ChallengeAnswer {
  return {
    id: row.id,
    challengeId: row.challengeId,
    correctAnswer: row.correctAnswer,
    explanation: row.explanation ?? '',
    ...(row.evaluationConfig
      ? { evaluationConfig: row.evaluationConfig as ChallengeAnswer['evaluationConfig'] }
      : {}),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapSubmissionRow(row: typeof schema.submissions.$inferSelect): Submission {
  return {
    id: row.id,
    userId: row.userId,
    challengeId: row.challengeId,
    answer: row.answer,
    status: row.status,
    score: row.score,
    feedback: row.feedback,
    submittedAt: toIsoTimestamp(row.submittedAt),
  };
}

export function mapQuizAttemptRow(row: typeof schema.quizAttempts.$inferSelect): QuizAttempt {
  return mapQuizAttemptFromStorage({
    id: row.id,
    userId: row.userId,
    moduleId: row.moduleId,
    totalQuestions: row.totalQuestions,
    correctAnswersCount: row.correctAnswersCount,
    scorePercentage: row.scorePercentage,
    passed: row.passed,
    answers: (Array.isArray(row.answers) ? row.answers : []) as QuizAttempt['answers'],
    createdAt: row.createdAt,
  });
}

export function mapLessonProgressRow(
  row: typeof schema.lessonProgress.$inferSelect
): LessonProgress {
  return {
    id: row.id,
    userId: row.userId,
    lessonId: row.lessonId,
    status: row.status,
    ...(row.completedAt ? { completedAt: toIsoTimestamp(row.completedAt) } : {}),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapUserBadgeRow(row: typeof schema.userBadges.$inferSelect): UserBadge {
  return {
    id: row.id,
    userId: row.userId,
    badgeCode: row.badgeCode,
    unlockedAt: toIsoTimestamp(row.unlockedAt),
  };
}

export function mapPlaygroundProgressRow(
  row: typeof schema.playgroundProgress.$inferSelect
): PlaygroundProgress {
  return {
    id: row.id,
    userId: row.userId,
    challengeId: row.challengeId,
    code: row.code,
    completedAt: toIsoTimestamp(row.completedAt),
  };
}

export function mapPlaygroundDraftRow(
  row: typeof schema.playgroundDrafts.$inferSelect
): PlaygroundDraft {
  return mapPlaygroundDraftFromStorage({
    id: row.id,
    userId: row.userId,
    draftKey: row.draftKey,
    code: row.code,
    updatedAt: row.updatedAt,
  });
}

export function mapCapybaraProfileRow(
  row: typeof schema.capybaraProfiles.$inferSelect
): CapybaraProfile {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    appearanceSettings: (row.appearanceSettings ?? {}) as CapybaraAppearanceSettings,
    defaultExpression: row.defaultExpression,
    animationPreference: row.animationPreference,
    ...(row.level !== null && row.level !== undefined ? { level: row.level } : {}),
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapCoinWalletRow(row: typeof schema.coinWallets.$inferSelect): CoinWallet {
  return {
    userId: row.userId,
    balance: row.balance,
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapCoinTransactionRow(
  row: typeof schema.coinTransactions.$inferSelect
): CoinTransaction {
  return {
    id: row.id,
    userId: row.userId,
    transactionType: row.transactionType,
    amount: row.amount,
    balanceAfter: row.balanceAfter,
    sourceType: row.sourceType,
    sourceId: row.sourceId,
    description: row.description,
    ...(row.idempotencyKey ? { idempotencyKey: row.idempotencyKey } : {}),
    createdAt: toIsoTimestamp(row.createdAt),
  };
}

export function mapAccessoryItemRow(
  row: typeof schema.accessoryCatalog.$inferSelect
): AccessoryItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    slot: row.slot,
    price: row.price,
    assetReference: row.assetReference,
    rarity: row.rarity,
    isActive: row.isActive,
    orderIndex: row.orderIndex,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export function mapUserAccessoryRow(
  row: typeof schema.userAccessories.$inferSelect,
  item?: AccessoryItem
): UserAccessory {
  return {
    id: row.id,
    userId: row.userId,
    accessoryId: row.accessoryId,
    purchasedAt: toIsoTimestamp(row.purchasedAt),
    ...(item ? { item } : {}),
  };
}

export function mapEquippedAccessoryRow(
  row: typeof schema.equippedAccessories.$inferSelect,
  item?: AccessoryItem
): EquippedAccessory {
  return {
    id: row.id,
    userId: row.userId,
    slot: row.slot,
    accessoryId: row.accessoryId,
    updatedAt: toIsoTimestamp(row.updatedAt),
    ...(item ? { item } : {}),
  };
}

export function mapRewardConfigRow(row: typeof schema.rewardConfigs.$inferSelect): RewardConfig {
  return mapRewardConfigFromStorage({
    id: row.id,
    quizCorrectFirstTime: row.quizCorrectFirstTime,
    moduleCompletionBonus: row.moduleCompletionBonus,
    codingChallengeBonus: row.codingChallengeBonus,
    welcomeBonus: row.welcomeBonus,
    updatedAt: row.updatedAt,
  });
}
