import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import * as schema from '../src/db/schema';
import { createPoolConfig, resolveSslConfig } from '../src/db/index';
import { DatabaseSchema } from '../src/backend/types';
import { BADGES_CATALOG } from '../src/backend/seed-data';

export interface EtlRowValidationResult {
  table: string;
  sourceCount: number;
  validCount: number;
  errorCount: number;
  errors: string[];
  warnings: string[];
}

export interface EtlFkValidationResult {
  relation: string;
  sourceTable: string;
  targetTable: string;
  sourceColumn: string;
  targetColumn: string;
  totalTested: number;
  validCount: number;
  brokenCount: number;
  brokenSampleIds: string[];
}

export interface CoinReconciliationMismatch {
  userId: string;
  walletBalance: number | null;
  transactionSum: number;
  transactionCount: number;
  reason: string;
}

export interface CoinReconciliationResult {
  status: 'PASS' | 'FAIL';
  checkedUsers: number;
  mismatches: CoinReconciliationMismatch[];
}

export interface MapAndValidateOptions {
  excludeSessions?: boolean;
}

export interface EtlDryRunReport {
  timestamp: string;
  sourceFile: string;
  totalTables: number;
  tableResults: Record<string, EtlRowValidationResult>;
  fkResults: EtlFkValidationResult[];
  coinReconciliation: CoinReconciliationResult;
  overallStatus: 'PASS' | 'FAIL';
  summary: {
    totalSourceRecords: number;
    totalValidRecords: number;
    totalErrorRecords: number;
    totalWarnings: number;
    totalFkTested: number;
    totalBrokenFk: number;
    totalCoinMismatches: number;
    excludedSessionsCount: number;
  };
}

export class EtlCoinReconciliationError extends Error {
  public readonly mismatches: CoinReconciliationMismatch[];

  constructor(mismatches: CoinReconciliationMismatch[], message: string) {
    super(message);
    this.name = 'EtlCoinReconciliationError';
    this.mismatches = mismatches;
  }
}

export class EtlTargetNotEmptyError extends Error {
  public readonly nonEmptyTables: Array<{ table: string; count: number }>;

  constructor(nonEmptyTables: Array<{ table: string; count: number }>, message: string) {
    super(message);
    this.name = 'EtlTargetNotEmptyError';
    this.nonEmptyTables = nonEmptyTables;
  }
}

/**
 * Validates that for every user present in coin_wallets or coin_transactions,
 * coin_wallets.balance === SUM(coin_transactions.amount) with zero discrepancies.
 */
export function validateCoinReconciliation(
  mapped: Pick<MappedDatabaseRecords, 'coinWallets' | 'coinTransactions'>
): CoinReconciliationResult {
  const walletByUser = new Map<string, number>();
  for (const w of mapped.coinWallets) {
    walletByUser.set(w.userId, w.balance);
  }

  const txStatsByUser = new Map<string, { sum: number; count: number }>();
  for (const tx of mapped.coinTransactions) {
    const cur = txStatsByUser.get(tx.userId) ?? { sum: 0, count: 0 };
    cur.sum += tx.amount;
    cur.count += 1;
    txStatsByUser.set(tx.userId, cur);
  }

  const allUserIds = new Set<string>([...walletByUser.keys(), ...txStatsByUser.keys()]);
  const mismatches: CoinReconciliationMismatch[] = [];

  for (const userId of allUserIds) {
    const hasWallet = walletByUser.has(userId);
    const walletBalance = hasWallet ? walletByUser.get(userId)! : null;
    const txStats = txStatsByUser.get(userId) ?? { sum: 0, count: 0 };

    if (!hasWallet) {
      mismatches.push({
        userId,
        walletBalance: null,
        transactionSum: txStats.sum,
        transactionCount: txStats.count,
        reason: `User "${userId}" memiliki ${txStats.count} coin_transactions (total=${txStats.sum}) tanpa record coin_wallets.`,
      });
      continue;
    }

    if (walletBalance !== txStats.sum) {
      mismatches.push({
        userId,
        walletBalance,
        transactionSum: txStats.sum,
        transactionCount: txStats.count,
        reason: `Saldo coin_wallets (${walletBalance}) tidak sama dengan jumlah coin_transactions (${txStats.sum}, ${txStats.count} transaksi) untuk user "${userId}".`,
      });
    }
  }

  return {
    status: mismatches.length === 0 ? 'PASS' : 'FAIL',
    checkedUsers: allUserIds.size,
    mismatches,
  };
}

export function assertCoinReconciliation(
  mapped: Pick<MappedDatabaseRecords, 'coinWallets' | 'coinTransactions'>
): CoinReconciliationResult {
  const result = validateCoinReconciliation(mapped);
  if (result.status !== 'PASS') {
    const details = result.mismatches.map((m) => m.reason).join('; ');
    throw new EtlCoinReconciliationError(
      result.mismatches,
      `[ETL Coin Reconciliation Error] Rekonsiliasi saldo coin gagal sebelum transaksi (${result.mismatches.length} mismatch): ${details}`
    );
  }
  return result;
}

export interface MappedDatabaseRecords {
  users: Array<{
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    role: 'STUDENT' | 'ADMIN' | 'SUPER_ADMIN';
    status: 'ACTIVE' | 'INACTIVE';
    avatarUrl: string | null;
    emailVerified: boolean;
    lastLoginAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  learningPaths: Array<{
    id: string;
    title: string;
    slug: string;
    description: string;
    language: string;
    level: string;
    orderIndex: number;
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    createdAt: Date;
    updatedAt: Date;
  }>;
  achievementBadges: Array<{
    code: string;
    title: string;
    description: string;
    icon: string;
    category: 'progress' | 'quiz' | 'milestone';
    requiredPoints: number | null;
    requiredLessons: number | null;
  }>;
  accessoryCatalog: Array<{
    id: string;
    name: string;
    description: string;
    category: string;
    slot: 'head' | 'eyewear' | 'outfit' | 'back' | 'hand' | 'skin';
    price: number;
    assetReference: string;
    rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
    isActive: boolean;
    orderIndex: number;
    createdAt: Date;
    updatedAt: Date;
  }>;
  rewardConfigs: Array<{
    id: string;
    quizCorrectFirstTime: number;
    moduleCompletionBonus: number;
    codingChallengeBonus: number;
    welcomeBonus: number;
    updatedAt: Date;
  }>;
  sessions: Array<{
    id: string;
    userId: string;
    expiresAt: Date;
    createdAt: Date;
  }>;
  emailVerificationTokens: Array<{
    id: string;
    userId: string;
    userEmail: string;
    tokenHash: string;
    expiresAt: Date;
    used: boolean;
    usedAt: Date | null;
    createdAt: Date;
  }>;
  passwordResetTokens: Array<{
    id: string;
    userId: string;
    userEmail: string;
    tokenHash: string;
    expiresAt: Date;
    used: boolean;
    usedAt: Date | null;
    createdAt: Date;
  }>;
  adminInvitations: Array<{
    id: string;
    email: string;
    name: string;
    role: 'ADMIN' | 'SUPER_ADMIN';
    tokenHash: string;
    status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
    invitedByUserId: string | null;
    invitedByName: string | null;
    invitedByEmail: string | null;
    expiresAt: Date;
    acceptedAt: Date | null;
    revokedAt: Date | null;
    createdAt: Date;
  }>;
  auditLogs: Array<{
    id: string;
    userId: string | null;
    userEmail: string | null;
    actorId: string | null;
    actorEmail: string | null;
    targetEmail: string | null;
    action: string;
    details: any;
    ip: string | null;
    createdAt: Date;
  }>;
  capybaraProfiles: Array<{
    id: string;
    userId: string;
    name: string;
    appearanceSettings: any;
    defaultExpression: 'idle' | 'happy' | 'coding' | 'thinking' | 'reading';
    animationPreference: 'active' | 'minimal' | 'reduced';
    level: number | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  coinWallets: Array<{
    userId: string;
    balance: number;
    updatedAt: Date;
  }>;
  modules: Array<{
    id: string;
    learningPathId: string;
    title: string;
    description: string;
    orderIndex: number;
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    passingScore: number | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  lessons: Array<{
    id: string;
    moduleId: string;
    title: string;
    slug: string;
    summary: string;
    objectives: any;
    estimatedMinutes: number;
    orderIndex: number;
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    createdAt: Date;
    updatedAt: Date;
    publishedAt: Date | null;
  }>;
  coinTransactions: Array<{
    id: string;
    userId: string;
    transactionType:
      | 'WELCOME_BONUS'
      | 'EARN_QUIZ'
      | 'EARN_MODULE'
      | 'EARN_CHALLENGE'
      | 'EARN_PLAYGROUND'
      | 'BUY_ACCESSORY'
      | 'ADMIN_ADJUST';
    amount: number;
    balanceAfter: number;
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground';
    sourceId: string;
    description: string;
    idempotencyKey: string | null;
    createdAt: Date;
  }>;
  userAccessories: Array<{
    id: string;
    userId: string;
    accessoryId: string;
    purchasedAt: Date;
  }>;
  equippedAccessories: Array<{
    id: string;
    userId: string;
    slot: 'head' | 'eyewear' | 'outfit' | 'back' | 'hand' | 'skin';
    accessoryId: string;
    updatedAt: Date;
  }>;
  userBadges: Array<{
    id: string;
    userId: string;
    badgeCode: string;
    unlockedAt: Date;
  }>;
  playgroundDrafts: Array<{
    id: string;
    userId: string;
    draftKey: string;
    code: string;
    updatedAt: Date;
  }>;
  lessonBlocks: Array<{
    id: string;
    lessonId: string;
    type:
      | 'heading'
      | 'paragraph'
      | 'bullet_list'
      | 'ordered_list'
      | 'code'
      | 'callout'
      | 'summary'
      | 'image'
      | 'link';
    content: any;
    orderIndex: number;
    createdAt: Date;
    updatedAt: Date;
  }>;
  challenges: Array<{
    id: string;
    lessonId: string | null;
    moduleId: string | null;
    title: string;
    instructions: string;
    type:
      | 'MULTIPLE_CHOICE'
      | 'TRUE_FALSE'
      | 'PREDICT_OUTPUT'
      | 'FILL_IN_BLANK'
      | 'FIND_ERROR'
      | 'CODING_CHALLENGE';
    starterCode: string | null;
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    points: number;
    orderIndex: number;
    published: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
  challengeOptions: Array<{
    id: string;
    challengeId: string;
    optionText: string;
    orderIndex: number;
  }>;
  challengeAnswers: Array<{
    id: string;
    challengeId: string;
    correctAnswer: string;
    explanation: string | null;
    evaluationConfig: any;
    updatedAt: Date;
  }>;
  lessonProgress: Array<{
    id: string;
    userId: string;
    lessonId: string;
    status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
    completedAt: Date | null;
    updatedAt: Date;
  }>;
  submissions: Array<{
    id: string;
    userId: string;
    challengeId: string;
    answer: string;
    status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
    score: number;
    feedback: string;
    submittedAt: Date;
  }>;
  quizAttempts: Array<{
    id: string;
    userId: string;
    moduleId: string;
    totalQuestions: number;
    correctAnswersCount: number;
    scorePercentage: string;
    passed: boolean;
    answers: any;
    createdAt: Date;
  }>;
  playgroundProgress: Array<{
    id: string;
    userId: string;
    challengeId: string;
    code: string;
    completedAt: Date;
  }>;
}

// 16 Strict ENUMs definitions matching src/db/schema.ts
const ENUMS = {
  userRole: ['STUDENT', 'ADMIN', 'SUPER_ADMIN'] as const,
  userStatus: ['ACTIVE', 'INACTIVE'] as const,
  contentStatus: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const,
  challengeType: [
    'MULTIPLE_CHOICE',
    'TRUE_FALSE',
    'PREDICT_OUTPUT',
    'FILL_IN_BLANK',
    'FIND_ERROR',
    'CODING_CHALLENGE',
  ] as const,
  challengeDifficulty: ['EASY', 'MEDIUM', 'HARD'] as const,
  submissionStatus: ['ACCEPTED', 'INCORRECT', 'ERROR'] as const,
  lessonProgressStatus: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'] as const,
  blockType: [
    'heading',
    'paragraph',
    'bullet_list',
    'ordered_list',
    'code',
    'callout',
    'summary',
    'image',
    'link',
  ] as const,
  invitationStatus: ['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED'] as const,
  badgeCategory: ['progress', 'quiz', 'milestone'] as const,
  accessorySlot: ['head', 'eyewear', 'outfit', 'back', 'hand', 'skin'] as const,
  accessoryRarity: ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const,
  capybaraExpression: ['idle', 'happy', 'coding', 'thinking', 'reading'] as const,
  animationPreference: ['active', 'minimal', 'reduced'] as const,
  coinTransactionType: [
    'WELCOME_BONUS',
    'EARN_QUIZ',
    'EARN_MODULE',
    'EARN_CHALLENGE',
    'EARN_PLAYGROUND',
    'BUY_ACCESSORY',
    'ADMIN_ADJUST',
  ] as const,
  coinSourceType: ['challenge', 'module', 'shop', 'admin', 'welcome', 'playground'] as const,
};

export function parseDate(val: string | undefined | null, fallback = new Date()): Date {
  if (!val) return fallback;
  const d = new Date(val);
  return isNaN(d.getTime()) ? fallback : d;
}

export function parseDateNullable(val: string | undefined | null): Date | null {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

function parseNonNegativeInteger(
  val: any,
  table: string,
  col: string,
  recordId: string,
  res: EtlRowValidationResult,
  idx: number
): number | null {
  if (val === undefined || val === null || val === '') {
    res.errorCount++;
    res.errors.push(`Row ${idx} (id: ${recordId}): Kolom ${col} pada ${table} wajib diisi`);
    return null;
  }
  const n = Number(val);
  if (isNaN(n) || !Number.isInteger(n) || n < 0) {
    res.errorCount++;
    res.errors.push(
      `Row ${idx} (id: ${recordId}): Kolom ${col} pada ${table} harus integer non-negatif (ditemukan: ${val})`
    );
    return null;
  }
  return n;
}

/**
 * Pure mapping and validation function that extracts and transforms JSON database
 * into strongly-typed PostgreSQL records for all 27 tables.
 */
export function mapAndValidateJsonData(
  rawJson: DatabaseSchema,
  options: MapAndValidateOptions = {}
): {
  mapped: MappedDatabaseRecords;
  report: EtlDryRunReport;
} {
  const excludeSessions = options.excludeSessions === true;
  const tableResults: Record<string, EtlRowValidationResult> = {};

  const initTableResult = (table: string, sourceCount: number): EtlRowValidationResult => ({
    table,
    sourceCount,
    validCount: 0,
    errorCount: 0,
    errors: [],
    warnings: [],
  });

  // Track ID sets for duplicate check and foreign key resolution
  const userIds = new Set<string>();
  const learningPathIds = new Set<string>();
  const moduleIds = new Set<string>();
  const lessonIds = new Set<string>();
  const challengeIds = new Set<string>();
  const badgeCodes = new Set<string>();
  const accessoryIds = new Set<string>();
  const sessionIds = new Set<string>();
  const evtIds = new Set<string>();
  const prtIds = new Set<string>();
  const invIds = new Set<string>();
  const auditLogIds = new Set<string>();
  const capybaraProfileIds = new Set<string>();
  const coinTxIds = new Set<string>();
  const userAccIds = new Set<string>();
  const equippedAccIds = new Set<string>();
  const userBadgeIds = new Set<string>();
  const draftIds = new Set<string>();
  const blockIds = new Set<string>();
  const optIds = new Set<string>();
  const ansIds = new Set<string>();
  const progIds = new Set<string>();
  const subIds = new Set<string>();
  const qaIds = new Set<string>();
  const pgProgIds = new Set<string>();

  // Track Unique Constraints & Unique Indexes from schema.ts
  const userEmails = new Set<string>(); // uq_users_lower_email: LOWER(TRIM(email))
  const lpSlugs = new Set<string>(); // learning_paths.slug unique
  const lessonModuleSlugs = new Set<string>(); // uq_lesson_module_slug: (moduleId, slug)
  const evtTokenHashes = new Set<string>(); // email_verification_tokens.token_hash unique
  const prtTokenHashes = new Set<string>(); // password_reset_tokens.token_hash unique
  const invTokenHashes = new Set<string>(); // admin_invitations.token_hash unique
  const capybaraUserIds = new Set<string>(); // capybara_profiles.user_id unique (1:1)
  const walletUserIds = new Set<string>(); // coin_wallets.user_id primary key (1:1)
  const coinTxIdempotencyKeys = new Set<string>(); // coin_transactions.idempotency_key unique (nullable)
  const userAccessoriesComposite = new Set<string>(); // uq_user_accessory: (userId, accessoryId)
  const equippedSlotComposite = new Set<string>(); // uq_user_equipped_slot: (userId, slot)
  const userBadgesComposite = new Set<string>(); // uq_user_badge: (userId, badgeCode)
  const userDraftComposite = new Set<string>(); // uq_user_draft_key: (userId, draftKey)
  const chAnsChallengeIds = new Set<string>(); // challenge_answers.challenge_id unique (1:1)
  const lessonProgressComposite = new Set<string>(); // uq_user_lesson_progress: (userId, lessonId)
  const pgProgComposite = new Set<string>(); // uq_user_pg_challenge: (userId, challengeId)

  // 1. users
  const rawUsers = rawJson.users || [];
  const resUsers = initTableResult('users', rawUsers.length);
  const mappedUsers: MappedDatabaseRecords['users'] = [];

  rawUsers.forEach((u, idx) => {
    const recordId = u.id || `row_${idx}`;
    if (!u.id || typeof u.id !== 'string') {
      resUsers.errorCount++;
      resUsers.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (userIds.has(u.id)) {
      resUsers.errorCount++;
      resUsers.errors.push(`Row ${idx} (id: ${u.id}): Duplicate user id "${u.id}"`);
      return;
    }
    if (!u.email || typeof u.email !== 'string') {
      resUsers.errorCount++;
      resUsers.errors.push(`Row ${idx} (id: ${u.id}): Missing or invalid email`);
      return;
    }

    const normEmail = u.email.trim().toLowerCase();
    if (userEmails.has(normEmail)) {
      resUsers.errorCount++;
      resUsers.errors.push(
        `Row ${idx} (id: ${u.id}): Duplikasi email unik (case-insensitive): "${normEmail}"`
      );
      return;
    }

    if (!u.passwordHash || typeof u.passwordHash !== 'string') {
      resUsers.errorCount++;
      resUsers.errors.push(`Row ${idx} (id: ${u.id}): Missing or invalid passwordHash`);
      return;
    }

    // Role ENUM Validation
    if (!ENUMS.userRole.includes(u.role as any)) {
      resUsers.errorCount++;
      resUsers.errors.push(
        `Row ${idx} (id: ${u.id}): Nilai ENUM tidak valid untuk role: "${u.role}"`
      );
      return;
    }

    // Status ENUM Validation
    let userStatus: 'ACTIVE' | 'INACTIVE';
    if (u.status === undefined || u.status === null) {
      userStatus = 'ACTIVE';
      resUsers.warnings.push(
        `Row ${idx} (id: ${u.id}): Status tidak didefinisikan, menggunakan default "ACTIVE"`
      );
    } else if (ENUMS.userStatus.includes(u.status as any)) {
      userStatus = u.status as 'ACTIVE' | 'INACTIVE';
    } else {
      resUsers.errorCount++;
      resUsers.errors.push(
        `Row ${idx} (id: ${u.id}): Nilai ENUM tidak valid untuk status: "${u.status}"`
      );
      return;
    }

    let userName = (u.name || '').trim();
    if (!userName) {
      userName = 'Pengguna CodePath';
      resUsers.warnings.push(
        `Row ${idx} (id: ${u.id}): Kolom name kosong, menggunakan default "Pengguna CodePath"`
      );
    }

    const isEmailVerified =
      (u as any).emailVerified !== undefined ? Boolean((u as any).emailVerified) : true;
    if ((u as any).emailVerified === undefined) {
      resUsers.warnings.push(
        `Row ${idx} (id: ${u.id}): Kolom emailVerified tidak ada, menggunakan default true`
      );
    }

    userIds.add(u.id);
    userEmails.add(normEmail);

    mappedUsers.push({
      id: u.id,
      name: userName,
      email: normEmail,
      passwordHash: u.passwordHash,
      role: u.role as 'STUDENT' | 'ADMIN' | 'SUPER_ADMIN',
      status: userStatus,
      avatarUrl: (u as any).avatarUrl || null,
      emailVerified: isEmailVerified,
      lastLoginAt: parseDateNullable((u as any).lastLoginAt),
      createdAt: parseDate(u.createdAt),
      updatedAt: parseDate(u.updatedAt),
    });
    resUsers.validCount++;
  });
  tableResults['users'] = resUsers;

  // 2. learning_paths
  const rawLp = rawJson.learningPaths || [];
  const resLp = initTableResult('learning_paths', rawLp.length);
  const mappedLp: MappedDatabaseRecords['learningPaths'] = [];

  rawLp.forEach((lp, idx) => {
    const recordId = lp.id || `row_${idx}`;
    if (!lp.id || typeof lp.id !== 'string') {
      resLp.errorCount++;
      resLp.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (learningPathIds.has(lp.id)) {
      resLp.errorCount++;
      resLp.errors.push(`Row ${idx} (id: ${lp.id}): Duplicate learning path id "${lp.id}"`);
      return;
    }
    if (!lp.slug || typeof lp.slug !== 'string') {
      resLp.errorCount++;
      resLp.errors.push(`Row ${idx} (id: ${lp.id}): Missing or invalid slug`);
      return;
    }
    if (lpSlugs.has(lp.slug)) {
      resLp.errorCount++;
      resLp.errors.push(`Row ${idx} (id: ${lp.id}): Duplikasi slug unik: "${lp.slug}"`);
      return;
    }

    // Status ENUM Validation
    let lpStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    if (lp.status === undefined || lp.status === null) {
      lpStatus = 'DRAFT';
      resLp.warnings.push(
        `Row ${idx} (id: ${lp.id}): Status tidak didefinisikan, default "DRAFT"`
      );
    } else if (ENUMS.contentStatus.includes(lp.status as any)) {
      lpStatus = lp.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    } else {
      resLp.errorCount++;
      resLp.errors.push(
        `Row ${idx} (id: ${lp.id}): Nilai ENUM tidak valid untuk status: "${lp.status}"`
      );
      return;
    }

    const orderIndex = parseNonNegativeInteger(
      lp.orderIndex !== undefined ? lp.orderIndex : 1,
      'learning_paths',
      'orderIndex',
      lp.id,
      resLp,
      idx
    );
    if (orderIndex === null) return;

    learningPathIds.add(lp.id);
    lpSlugs.add(lp.slug);

    mappedLp.push({
      id: lp.id,
      title: lp.title || 'Untitled Path',
      slug: lp.slug,
      description: lp.description || '',
      language: lp.language || 'General',
      level: lp.level || 'Pemula',
      orderIndex,
      status: lpStatus,
      createdAt: parseDate(lp.createdAt),
      updatedAt: parseDate(lp.updatedAt),
    });
    resLp.validCount++;
  });
  tableResults['learning_paths'] = resLp;

  // 3. achievement_badges (Seeded from BADGES_CATALOG)
  const rawBadges = BADGES_CATALOG || [];
  const resBadges = initTableResult('achievement_badges', rawBadges.length);
  const mappedBadges: MappedDatabaseRecords['achievementBadges'] = [];

  rawBadges.forEach((b, idx) => {
    const recordCode = b.code || `row_${idx}`;
    if (!b.code || typeof b.code !== 'string') {
      resBadges.errorCount++;
      resBadges.errors.push(`Row ${idx} (code: ${recordCode}): Missing or invalid badge code`);
      return;
    }
    if (badgeCodes.has(b.code)) {
      resBadges.errorCount++;
      resBadges.errors.push(`Row ${idx} (code: ${b.code}): Duplikasi badge code "${b.code}"`);
      return;
    }

    // Category ENUM Validation
    let badgeCat: 'progress' | 'quiz' | 'milestone';
    if (b.category === undefined || b.category === null) {
      badgeCat = 'progress';
      resBadges.warnings.push(
        `Row ${idx} (code: ${b.code}): Category tidak didefinisikan, default "progress"`
      );
    } else if (ENUMS.badgeCategory.includes(b.category as any)) {
      badgeCat = b.category as 'progress' | 'quiz' | 'milestone';
    } else {
      resBadges.errorCount++;
      resBadges.errors.push(
        `Row ${idx} (code: ${b.code}): Nilai ENUM tidak valid untuk category: "${b.category}"`
      );
      return;
    }

    badgeCodes.add(b.code);
    mappedBadges.push({
      code: b.code,
      title: b.title,
      description: b.description,
      icon: b.icon,
      category: badgeCat,
      requiredPoints: b.requiredPoints !== undefined ? Number(b.requiredPoints) : null,
      requiredLessons: b.requiredLessons !== undefined ? Number(b.requiredLessons) : null,
    });
    resBadges.validCount++;
  });
  tableResults['achievement_badges'] = resBadges;

  // 4. accessory_catalog
  const rawAcc = rawJson.accessoryCatalog || [];
  const resAcc = initTableResult('accessory_catalog', rawAcc.length);
  const mappedAcc: MappedDatabaseRecords['accessoryCatalog'] = [];

  rawAcc.forEach((acc, idx) => {
    const recordId = acc.id || `row_${idx}`;
    if (!acc.id || typeof acc.id !== 'string') {
      resAcc.errorCount++;
      resAcc.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (accessoryIds.has(acc.id)) {
      resAcc.errorCount++;
      resAcc.errors.push(`Row ${idx} (id: ${acc.id}): Duplicate accessory id "${acc.id}"`);
      return;
    }

    // Slot ENUM Validation
    if (!ENUMS.accessorySlot.includes(acc.slot as any)) {
      resAcc.errorCount++;
      resAcc.errors.push(
        `Row ${idx} (id: ${acc.id}): Nilai ENUM tidak valid untuk slot: "${acc.slot}"`
      );
      return;
    }

    // Rarity ENUM Validation
    let rarityVal: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
    if (acc.rarity === undefined || acc.rarity === null) {
      rarityVal = 'COMMON';
      resAcc.warnings.push(
        `Row ${idx} (id: ${acc.id}): Rarity tidak didefinisikan, default "COMMON"`
      );
    } else if (ENUMS.accessoryRarity.includes(acc.rarity as any)) {
      rarityVal = acc.rarity as 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
    } else {
      resAcc.errorCount++;
      resAcc.errors.push(
        `Row ${idx} (id: ${acc.id}): Nilai ENUM tidak valid untuk rarity: "${acc.rarity}"`
      );
      return;
    }

    // Numeric Validation: price must be non-negative integer without Math.max(0)
    const price = parseNonNegativeInteger(acc.price, 'accessory_catalog', 'price', acc.id, resAcc, idx);
    if (price === null) return;

    const orderIndex = parseNonNegativeInteger(
      acc.orderIndex !== undefined ? acc.orderIndex : 1,
      'accessory_catalog',
      'orderIndex',
      acc.id,
      resAcc,
      idx
    );
    if (orderIndex === null) return;

    accessoryIds.add(acc.id);
    mappedAcc.push({
      id: acc.id,
      name: acc.name,
      description: acc.description || '',
      category: acc.category || 'General',
      slot: acc.slot as 'head' | 'eyewear' | 'outfit' | 'back' | 'hand' | 'skin',
      price,
      assetReference: acc.assetReference,
      rarity: rarityVal,
      isActive: acc.isActive !== false,
      orderIndex,
      createdAt: parseDate(acc.createdAt),
      updatedAt: parseDate(acc.updatedAt),
    });
    resAcc.validCount++;
  });
  tableResults['accessory_catalog'] = resAcc;

  // 5. reward_configs (Singleton object)
  const rawReward = rawJson.rewardConfig || ({} as any);
  const resReward = initTableResult('reward_configs', 1);
  const mappedReward: MappedDatabaseRecords['rewardConfigs'] = [];

  const parseRewardField = (val: any, fallback: number, colName: string): number | null => {
    if (val === undefined || val === null) {
      resReward.warnings.push(
        `reward_configs: Properti "${colName}" tidak ada di sumber, menggunakan default ${fallback}`
      );
      return fallback;
    }
    const n = Number(val);
    if (isNaN(n) || !Number.isInteger(n) || n < 0) {
      resReward.errorCount++;
      resReward.errors.push(
        `reward_configs: Kolom "${colName}" harus integer non-negatif (ditemukan: ${val})`
      );
      return null;
    }
    return n;
  };

  const quizCorrectFirstTime = parseRewardField(
    rawReward.quizCorrectFirstTime,
    5,
    'quizCorrectFirstTime'
  );
  const moduleCompletionBonus = parseRewardField(
    rawReward.moduleCompletionBonus,
    20,
    'moduleCompletionBonus'
  );
  const codingChallengeBonus = parseRewardField(
    rawReward.codingChallengeBonus,
    10,
    'codingChallengeBonus'
  );
  const welcomeBonus = parseRewardField(rawReward.welcomeBonus, 50, 'welcomeBonus');

  if (
    quizCorrectFirstTime !== null &&
    moduleCompletionBonus !== null &&
    codingChallengeBonus !== null &&
    welcomeBonus !== null
  ) {
    mappedReward.push({
      id: 'default',
      quizCorrectFirstTime,
      moduleCompletionBonus,
      codingChallengeBonus,
      welcomeBonus,
      updatedAt: parseDate(rawReward.updatedAt),
    });
    resReward.validCount = 1;
  }
  tableResults['reward_configs'] = resReward;

  // 6. sessions
  const rawSessions = rawJson.sessions || [];
  const resSessions = initTableResult('sessions', rawSessions.length);
  const mappedSessions: MappedDatabaseRecords['sessions'] = [];
  const excludedSessionsCount = excludeSessions ? rawSessions.length : 0;

  if (!excludeSessions) {
    rawSessions.forEach((s, idx) => {
      const recordId = s.id || `row_${idx}`;
      if (!s.id || typeof s.id !== 'string') {
        resSessions.errorCount++;
        resSessions.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
        return;
      }
      if (sessionIds.has(s.id)) {
        resSessions.errorCount++;
        resSessions.errors.push(`Row ${idx} (id: ${s.id}): Duplicate session id "${s.id}"`);
        return;
      }
      if (!s.userId || typeof s.userId !== 'string') {
        resSessions.errorCount++;
        resSessions.errors.push(`Row ${idx} (id: ${s.id}): Missing or invalid userId`);
        return;
      }
      sessionIds.add(s.id);
      mappedSessions.push({
        id: s.id,
        userId: s.userId,
        expiresAt: parseDate(s.expiresAt),
        createdAt: parseDate(s.createdAt),
      });
      resSessions.validCount++;
    });
  }
  tableResults['sessions'] = resSessions;

  // 7. email_verification_tokens
  const rawEvt = rawJson.emailVerificationTokens || [];
  const resEvt = initTableResult('email_verification_tokens', rawEvt.length);
  const mappedEvt: MappedDatabaseRecords['emailVerificationTokens'] = [];

  rawEvt.forEach((t, idx) => {
    const recordId = t.id || `row_${idx}`;
    if (!t.id || typeof t.id !== 'string') {
      resEvt.errorCount++;
      resEvt.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (evtIds.has(t.id)) {
      resEvt.errorCount++;
      resEvt.errors.push(`Row ${idx} (id: ${t.id}): Duplicate token id "${t.id}"`);
      return;
    }
    if (!t.userId || !t.tokenHash) {
      resEvt.errorCount++;
      resEvt.errors.push(`Row ${idx} (id: ${t.id}): Missing required token fields`);
      return;
    }
    if (evtTokenHashes.has(t.tokenHash)) {
      resEvt.errorCount++;
      resEvt.errors.push(
        `Row ${idx} (id: ${t.id}): Duplikasi tokenHash unik di email_verification_tokens`
      );
      return;
    }

    evtIds.add(t.id);
    evtTokenHashes.add(t.tokenHash);

    mappedEvt.push({
      id: t.id,
      userId: t.userId,
      userEmail: t.userEmail,
      tokenHash: t.tokenHash,
      expiresAt: parseDate(t.expiresAt),
      used: Boolean(t.used),
      usedAt: parseDateNullable(t.usedAt),
      createdAt: parseDate(t.createdAt),
    });
    resEvt.validCount++;
  });
  tableResults['email_verification_tokens'] = resEvt;

  // 8. password_reset_tokens
  const rawPrt = rawJson.passwordResetTokens || [];
  const resPrt = initTableResult('password_reset_tokens', rawPrt.length);
  const mappedPrt: MappedDatabaseRecords['passwordResetTokens'] = [];

  rawPrt.forEach((t, idx) => {
    const recordId = t.id || `row_${idx}`;
    if (!t.id || typeof t.id !== 'string') {
      resPrt.errorCount++;
      resPrt.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (prtIds.has(t.id)) {
      resPrt.errorCount++;
      resPrt.errors.push(`Row ${idx} (id: ${t.id}): Duplicate token id "${t.id}"`);
      return;
    }
    if (!t.userId || !t.tokenHash) {
      resPrt.errorCount++;
      resPrt.errors.push(`Row ${idx} (id: ${t.id}): Missing required token fields`);
      return;
    }
    if (prtTokenHashes.has(t.tokenHash)) {
      resPrt.errorCount++;
      resPrt.errors.push(
        `Row ${idx} (id: ${t.id}): Duplikasi tokenHash unik di password_reset_tokens`
      );
      return;
    }

    prtIds.add(t.id);
    prtTokenHashes.add(t.tokenHash);

    mappedPrt.push({
      id: t.id,
      userId: t.userId,
      userEmail: t.userEmail,
      tokenHash: t.tokenHash,
      expiresAt: parseDate(t.expiresAt),
      used: Boolean(t.used),
      usedAt: parseDateNullable(t.usedAt),
      createdAt: parseDate(t.createdAt),
    });
    resPrt.validCount++;
  });
  tableResults['password_reset_tokens'] = resPrt;

  // 9. admin_invitations
  const rawInv = rawJson.adminInvitations || [];
  const resInv = initTableResult('admin_invitations', rawInv.length);
  const mappedInv: MappedDatabaseRecords['adminInvitations'] = [];

  rawInv.forEach((inv, idx) => {
    const recordId = inv.id || `row_${idx}`;
    if (!inv.id || typeof inv.id !== 'string') {
      resInv.errorCount++;
      resInv.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (invIds.has(inv.id)) {
      resInv.errorCount++;
      resInv.errors.push(`Row ${idx} (id: ${inv.id}): Duplicate invitation id "${inv.id}"`);
      return;
    }
    if (!inv.tokenHash) {
      resInv.errorCount++;
      resInv.errors.push(`Row ${idx} (id: ${inv.id}): Missing required tokenHash`);
      return;
    }
    if (invTokenHashes.has(inv.tokenHash)) {
      resInv.errorCount++;
      resInv.errors.push(`Row ${idx} (id: ${inv.id}): Duplikasi tokenHash unik di admin_invitations`);
      return;
    }

    // Role ENUM Validation
    if (inv.role !== 'ADMIN' && inv.role !== 'SUPER_ADMIN') {
      resInv.errorCount++;
      resInv.errors.push(
        `Row ${idx} (id: ${inv.id}): Nilai ENUM tidak valid untuk role admin invitation: "${inv.role}"`
      );
      return;
    }

    // Status ENUM Validation
    let invStatus: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
    if (inv.status === undefined || inv.status === null) {
      invStatus = 'PENDING';
      resInv.warnings.push(
        `Row ${idx} (id: ${inv.id}): Status tidak didefinisikan, default "PENDING"`
      );
    } else if (ENUMS.invitationStatus.includes(inv.status as any)) {
      invStatus = inv.status as 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
    } else {
      resInv.errorCount++;
      resInv.errors.push(
        `Row ${idx} (id: ${inv.id}): Nilai ENUM tidak valid untuk status: "${inv.status}"`
      );
      return;
    }

    invIds.add(inv.id);
    invTokenHashes.add(inv.tokenHash);

    mappedInv.push({
      id: inv.id,
      email: inv.email,
      name: inv.name,
      role: inv.role,
      tokenHash: inv.tokenHash,
      status: invStatus,
      invitedByUserId: inv.invitedByUserId || null,
      invitedByName: inv.invitedByName || null,
      invitedByEmail: inv.invitedByEmail || null,
      expiresAt: parseDate(inv.expiresAt),
      acceptedAt: parseDateNullable(inv.acceptedAt),
      revokedAt: parseDateNullable(inv.revokedAt),
      createdAt: parseDate(inv.createdAt),
    });
    resInv.validCount++;
  });
  tableResults['admin_invitations'] = resInv;

  // 10. audit_logs
  const rawAudit = rawJson.auditLogs || [];
  const resAudit = initTableResult('audit_logs', rawAudit.length);
  const mappedAudit: MappedDatabaseRecords['auditLogs'] = [];

  rawAudit.forEach((log, idx) => {
    const recordId = log.id || `row_${idx}`;
    if (!log.id || typeof log.id !== 'string') {
      resAudit.errorCount++;
      resAudit.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (auditLogIds.has(log.id)) {
      resAudit.errorCount++;
      resAudit.errors.push(`Row ${idx} (id: ${log.id}): Duplicate audit log id "${log.id}"`);
      return;
    }
    if (!log.action) {
      resAudit.errorCount++;
      resAudit.errors.push(`Row ${idx} (id: ${log.id}): Missing audit log action`);
      return;
    }
    auditLogIds.add(log.id);
    mappedAudit.push({
      id: log.id,
      userId: log.userId || null,
      userEmail: log.userEmail || null,
      actorId: log.actorId || null,
      actorEmail: log.actorEmail || null,
      targetEmail: log.targetEmail || null,
      action: log.action,
      details:
        log.details !== null && typeof log.details === 'object'
          ? log.details
          : { message: String(log.details ?? '') },
      ip: log.ip || null,
      createdAt: parseDate(log.createdAt),
    });
    resAudit.validCount++;
  });
  tableResults['audit_logs'] = resAudit;

  // 11. capybara_profiles
  const rawProfiles = rawJson.capybaraProfiles || [];
  const resProfiles = initTableResult('capybara_profiles', rawProfiles.length);
  const mappedProfiles: MappedDatabaseRecords['capybaraProfiles'] = [];

  rawProfiles.forEach((p, idx) => {
    const recordId = p.id || `row_${idx}`;
    if (!p.id || typeof p.id !== 'string') {
      resProfiles.errorCount++;
      resProfiles.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (capybaraProfileIds.has(p.id)) {
      resProfiles.errorCount++;
      resProfiles.errors.push(`Row ${idx} (id: ${p.id}): Duplicate profile id "${p.id}"`);
      return;
    }
    if (!p.userId || typeof p.userId !== 'string') {
      resProfiles.errorCount++;
      resProfiles.errors.push(`Row ${idx} (id: ${p.id}): Missing or invalid userId`);
      return;
    }
    if (capybaraUserIds.has(p.userId)) {
      resProfiles.errorCount++;
      resProfiles.errors.push(
        `Row ${idx} (id: ${p.id}): Duplikasi 1:1 userId pada capybara_profiles: "${p.userId}"`
      );
      return;
    }

    // defaultExpression ENUM Validation
    let defaultExpr: 'idle' | 'happy' | 'coding' | 'thinking' | 'reading';
    if (p.defaultExpression === undefined || p.defaultExpression === null) {
      defaultExpr = 'idle';
      resProfiles.warnings.push(
        `Row ${idx} (id: ${p.id}): defaultExpression tidak didefinisikan, default "idle"`
      );
    } else if (ENUMS.capybaraExpression.includes(p.defaultExpression as any)) {
      defaultExpr = p.defaultExpression as any;
    } else {
      resProfiles.errorCount++;
      resProfiles.errors.push(
        `Row ${idx} (id: ${p.id}): Nilai ENUM tidak valid untuk defaultExpression: "${p.defaultExpression}"`
      );
      return;
    }

    // animationPreference ENUM Validation
    let animPref: 'active' | 'minimal' | 'reduced';
    if (p.animationPreference === undefined || p.animationPreference === null) {
      animPref = 'active';
      resProfiles.warnings.push(
        `Row ${idx} (id: ${p.id}): animationPreference tidak didefinisikan, default "active"`
      );
    } else if (ENUMS.animationPreference.includes(p.animationPreference as any)) {
      animPref = p.animationPreference as any;
    } else {
      resProfiles.errorCount++;
      resProfiles.errors.push(
        `Row ${idx} (id: ${p.id}): Nilai ENUM tidak valid untuk animationPreference: "${p.animationPreference}"`
      );
      return;
    }

    const level =
      p.level !== undefined
        ? parseNonNegativeInteger(p.level, 'capybara_profiles', 'level', p.id, resProfiles, idx)
        : 1;
    if (level === null) return;

    capybaraProfileIds.add(p.id);
    capybaraUserIds.add(p.userId);

    mappedProfiles.push({
      id: p.id,
      userId: p.userId,
      name: p.name || 'Rara',
      appearanceSettings: p.appearanceSettings || {},
      defaultExpression: defaultExpr,
      animationPreference: animPref,
      level,
      createdAt: parseDate(p.createdAt),
      updatedAt: parseDate(p.updatedAt),
    });
    resProfiles.validCount++;
  });
  tableResults['capybara_profiles'] = resProfiles;

  // 12. coin_wallets
  const rawWallets = rawJson.coinWallets || [];
  const resWallets = initTableResult('coin_wallets', rawWallets.length);
  const mappedWallets: MappedDatabaseRecords['coinWallets'] = [];

  rawWallets.forEach((w, idx) => {
    if (!w.userId || typeof w.userId !== 'string') {
      resWallets.errorCount++;
      resWallets.errors.push(`Row ${idx}: Missing wallet userId`);
      return;
    }
    if (walletUserIds.has(w.userId)) {
      resWallets.errorCount++;
      resWallets.errors.push(
        `Row ${idx} (userId: ${w.userId}): Duplikasi primary key userId pada coin_wallets`
      );
      return;
    }

    // Numeric Validation: balance must be non-negative integer without Math.max(0)
    const balance = parseNonNegativeInteger(w.balance, 'coin_wallets', 'balance', w.userId, resWallets, idx);
    if (balance === null) return;

    walletUserIds.add(w.userId);
    mappedWallets.push({
      userId: w.userId,
      balance,
      updatedAt: parseDate(w.updatedAt),
    });
    resWallets.validCount++;
  });
  tableResults['coin_wallets'] = resWallets;

  // 13. modules
  const rawModules = rawJson.modules || [];
  const resModules = initTableResult('modules', rawModules.length);
  const mappedModules: MappedDatabaseRecords['modules'] = [];

  rawModules.forEach((m, idx) => {
    const recordId = m.id || `row_${idx}`;
    if (!m.id || typeof m.id !== 'string') {
      resModules.errorCount++;
      resModules.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (moduleIds.has(m.id)) {
      resModules.errorCount++;
      resModules.errors.push(`Row ${idx} (id: ${m.id}): Duplicate module id "${m.id}"`);
      return;
    }
    if (!m.learningPathId) {
      resModules.errorCount++;
      resModules.errors.push(`Row ${idx} (id: ${m.id}): Missing learningPathId`);
      return;
    }

    // Status ENUM Validation
    let modStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    if (m.status === undefined || m.status === null) {
      modStatus = 'DRAFT';
      resModules.warnings.push(
        `Row ${idx} (id: ${m.id}): Status tidak didefinisikan, default "DRAFT"`
      );
    } else if (ENUMS.contentStatus.includes(m.status as any)) {
      modStatus = m.status as any;
    } else {
      resModules.errorCount++;
      resModules.errors.push(
        `Row ${idx} (id: ${m.id}): Nilai ENUM tidak valid untuk status: "${m.status}"`
      );
      return;
    }

    const orderIndex = parseNonNegativeInteger(
      m.orderIndex !== undefined ? m.orderIndex : 1,
      'modules',
      'orderIndex',
      m.id,
      resModules,
      idx
    );
    if (orderIndex === null) return;

    const passingScore =
      m.passingScore !== undefined
        ? parseNonNegativeInteger(m.passingScore, 'modules', 'passingScore', m.id, resModules, idx)
        : 70;
    if (passingScore === null) return;

    moduleIds.add(m.id);
    mappedModules.push({
      id: m.id,
      learningPathId: m.learningPathId,
      title: m.title,
      description: m.description || '',
      orderIndex,
      status: modStatus,
      passingScore,
      createdAt: parseDate(m.createdAt),
      updatedAt: parseDate(m.updatedAt),
    });
    resModules.validCount++;
  });
  tableResults['modules'] = resModules;

  // 14. lessons
  const rawLessons = rawJson.lessons || [];
  const resLessons = initTableResult('lessons', rawLessons.length);
  const mappedLessons: MappedDatabaseRecords['lessons'] = [];

  rawLessons.forEach((l, idx) => {
    const recordId = l.id || `row_${idx}`;
    if (!l.id || typeof l.id !== 'string') {
      resLessons.errorCount++;
      resLessons.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (lessonIds.has(l.id)) {
      resLessons.errorCount++;
      resLessons.errors.push(`Row ${idx} (id: ${l.id}): Duplicate lesson id "${l.id}"`);
      return;
    }
    if (!l.moduleId) {
      resLessons.errorCount++;
      resLessons.errors.push(`Row ${idx} (id: ${l.id}): Missing moduleId`);
      return;
    }
    if (!l.slug) {
      resLessons.errorCount++;
      resLessons.errors.push(`Row ${idx} (id: ${l.id}): Missing slug`);
      return;
    }

    // Composite unique check: (moduleId, slug)
    const compositeSlugKey = `${l.moduleId}::${l.slug}`;
    if (lessonModuleSlugs.has(compositeSlugKey)) {
      resLessons.errorCount++;
      resLessons.errors.push(
        `Row ${idx} (id: ${l.id}): Duplikasi composite (moduleId, slug) unik: "${compositeSlugKey}"`
      );
      return;
    }

    // Status ENUM Validation
    let lesStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    if (l.status === undefined || l.status === null) {
      lesStatus = 'DRAFT';
      resLessons.warnings.push(
        `Row ${idx} (id: ${l.id}): Status tidak didefinisikan, default "DRAFT"`
      );
    } else if (ENUMS.contentStatus.includes(l.status as any)) {
      lesStatus = l.status as any;
    } else {
      resLessons.errorCount++;
      resLessons.errors.push(
        `Row ${idx} (id: ${l.id}): Nilai ENUM tidak valid untuk status: "${l.status}"`
      );
      return;
    }

    const orderIndex = parseNonNegativeInteger(
      l.orderIndex !== undefined ? l.orderIndex : 1,
      'lessons',
      'orderIndex',
      l.id,
      resLessons,
      idx
    );
    if (orderIndex === null) return;

    const estimatedMinutes = parseNonNegativeInteger(
      l.estimatedMinutes !== undefined ? l.estimatedMinutes : 10,
      'lessons',
      'estimatedMinutes',
      l.id,
      resLessons,
      idx
    );
    if (estimatedMinutes === null) return;

    lessonIds.add(l.id);
    lessonModuleSlugs.add(compositeSlugKey);

    mappedLessons.push({
      id: l.id,
      moduleId: l.moduleId,
      title: l.title,
      slug: l.slug,
      summary: l.summary || '',
      objectives: Array.isArray(l.objectives) ? l.objectives : [],
      estimatedMinutes,
      orderIndex,
      status: lesStatus,
      createdAt: parseDate(l.createdAt),
      updatedAt: parseDate(l.updatedAt),
      publishedAt: parseDateNullable(l.publishedAt),
    });
    resLessons.validCount++;
  });
  tableResults['lessons'] = resLessons;

  // 15. coin_transactions
  const rawTxs = rawJson.coinTransactions || [];
  const resTxs = initTableResult('coin_transactions', rawTxs.length);
  const mappedTxs: MappedDatabaseRecords['coinTransactions'] = [];

  rawTxs.forEach((t, idx) => {
    const recordId = t.id || `row_${idx}`;
    if (!t.id || typeof t.id !== 'string') {
      resTxs.errorCount++;
      resTxs.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (coinTxIds.has(t.id)) {
      resTxs.errorCount++;
      resTxs.errors.push(`Row ${idx} (id: ${t.id}): Duplicate transaction id "${t.id}"`);
      return;
    }
    if (!t.userId) {
      resTxs.errorCount++;
      resTxs.errors.push(`Row ${idx} (id: ${t.id}): Missing userId`);
      return;
    }

    // transactionType ENUM Validation
    if (!ENUMS.coinTransactionType.includes(t.transactionType as any)) {
      resTxs.errorCount++;
      resTxs.errors.push(
        `Row ${idx} (id: ${t.id}): Nilai ENUM tidak valid untuk transactionType: "${t.transactionType}"`
      );
      return;
    }

    // sourceType ENUM Validation
    if (!ENUMS.coinSourceType.includes(t.sourceType as any)) {
      resTxs.errorCount++;
      resTxs.errors.push(
        `Row ${idx} (id: ${t.id}): Nilai ENUM tidak valid untuk sourceType: "${t.sourceType}"`
      );
      return;
    }

    // Amount: must be integer
    const amt = Number(t.amount);
    if (isNaN(amt) || !Number.isInteger(amt)) {
      resTxs.errorCount++;
      resTxs.errors.push(
        `Row ${idx} (id: ${t.id}): Kolom amount pada coin_transactions harus integer (ditemukan: ${t.amount})`
      );
      return;
    }

    // balanceAfter: must be non-negative integer without Math.max(0)
    const balanceAfter = parseNonNegativeInteger(
      t.balanceAfter,
      'coin_transactions',
      'balanceAfter',
      t.id,
      resTxs,
      idx
    );
    if (balanceAfter === null) return;

    // IdempotencyKey uniqueness (nullable)
    if (t.idempotencyKey !== undefined && t.idempotencyKey !== null && t.idempotencyKey.trim() !== '') {
      const idKey = t.idempotencyKey.trim();
      if (coinTxIdempotencyKeys.has(idKey)) {
        resTxs.errorCount++;
        resTxs.errors.push(
          `Row ${idx} (id: ${t.id}): Duplikasi idempotencyKey unik di coin_transactions: "${idKey}"`
        );
        return;
      }
      coinTxIdempotencyKeys.add(idKey);
    }

    coinTxIds.add(t.id);
    mappedTxs.push({
      id: t.id,
      userId: t.userId,
      transactionType: t.transactionType as any,
      amount: amt,
      balanceAfter,
      sourceType: t.sourceType as any,
      sourceId: String(t.sourceId || 'system'),
      description: t.description || 'Mutasi koin',
      idempotencyKey: t.idempotencyKey || null,
      createdAt: parseDate(t.createdAt),
    });
    resTxs.validCount++;
  });
  tableResults['coin_transactions'] = resTxs;

  // 16. user_accessories
  const rawUacc = rawJson.userAccessories || [];
  const resUacc = initTableResult('user_accessories', rawUacc.length);
  const mappedUacc: MappedDatabaseRecords['userAccessories'] = [];

  rawUacc.forEach((ua, idx) => {
    const recordId = ua.id || `row_${idx}`;
    if (!ua.id || typeof ua.id !== 'string') {
      resUacc.errorCount++;
      resUacc.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (userAccIds.has(ua.id)) {
      resUacc.errorCount++;
      resUacc.errors.push(`Row ${idx} (id: ${ua.id}): Duplicate userAccessory id "${ua.id}"`);
      return;
    }
    if (!ua.userId || !ua.accessoryId) {
      resUacc.errorCount++;
      resUacc.errors.push(`Row ${idx} (id: ${ua.id}): Missing userId or accessoryId`);
      return;
    }

    const compositeKey = `${ua.userId}::${ua.accessoryId}`;
    if (userAccessoriesComposite.has(compositeKey)) {
      resUacc.errorCount++;
      resUacc.errors.push(
        `Row ${idx} (id: ${ua.id}): Duplikasi composite (userId, accessoryId) unik: "${compositeKey}"`
      );
      return;
    }

    userAccIds.add(ua.id);
    userAccessoriesComposite.add(compositeKey);

    mappedUacc.push({
      id: ua.id,
      userId: ua.userId,
      accessoryId: ua.accessoryId,
      purchasedAt: parseDate(ua.purchasedAt),
    });
    resUacc.validCount++;
  });
  tableResults['user_accessories'] = resUacc;

  // 17. equipped_accessories
  const rawEq = rawJson.equippedAccessories || [];
  const resEq = initTableResult('equipped_accessories', rawEq.length);
  const mappedEq: MappedDatabaseRecords['equippedAccessories'] = [];

  rawEq.forEach((eq, idx) => {
    const recordId = eq.id || `row_${idx}`;
    if (!eq.id || typeof eq.id !== 'string') {
      resEq.errorCount++;
      resEq.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (equippedAccIds.has(eq.id)) {
      resEq.errorCount++;
      resEq.errors.push(`Row ${idx} (id: ${eq.id}): Duplicate equippedAccessory id "${eq.id}"`);
      return;
    }
    if (!eq.userId || !eq.slot || !eq.accessoryId) {
      resEq.errorCount++;
      resEq.errors.push(`Row ${idx} (id: ${eq.id}): Missing required equippedAccessory fields`);
      return;
    }

    // Slot ENUM Validation
    if (!ENUMS.accessorySlot.includes(eq.slot as any)) {
      resEq.errorCount++;
      resEq.errors.push(
        `Row ${idx} (id: ${eq.id}): Nilai ENUM tidak valid untuk slot: "${eq.slot}"`
      );
      return;
    }

    const compositeKey = `${eq.userId}::${eq.slot}`;
    if (equippedSlotComposite.has(compositeKey)) {
      resEq.errorCount++;
      resEq.errors.push(
        `Row ${idx} (id: ${eq.id}): Duplikasi composite (userId, slot) unik: "${compositeKey}"`
      );
      return;
    }

    equippedAccIds.add(eq.id);
    equippedSlotComposite.add(compositeKey);

    mappedEq.push({
      id: eq.id,
      userId: eq.userId,
      slot: eq.slot as any,
      accessoryId: eq.accessoryId,
      updatedAt: parseDate(eq.updatedAt),
    });
    resEq.validCount++;
  });
  tableResults['equipped_accessories'] = resEq;

  // 18. user_badges
  const rawUb = rawJson.userBadges || [];
  const resUb = initTableResult('user_badges', rawUb.length);
  const mappedUb: MappedDatabaseRecords['userBadges'] = [];

  rawUb.forEach((ub, idx) => {
    const recordId = ub.id || `row_${idx}`;
    if (!ub.id || typeof ub.id !== 'string') {
      resUb.errorCount++;
      resUb.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (userBadgeIds.has(ub.id)) {
      resUb.errorCount++;
      resUb.errors.push(`Row ${idx} (id: ${ub.id}): Duplicate userBadge id "${ub.id}"`);
      return;
    }
    if (!ub.userId || !ub.badgeCode) {
      resUb.errorCount++;
      resUb.errors.push(`Row ${idx} (id: ${ub.id}): Missing userId or badgeCode`);
      return;
    }

    const compositeKey = `${ub.userId}::${ub.badgeCode}`;
    if (userBadgesComposite.has(compositeKey)) {
      resUb.errorCount++;
      resUb.errors.push(
        `Row ${idx} (id: ${ub.id}): Duplikasi composite (userId, badgeCode) unik: "${compositeKey}"`
      );
      return;
    }

    userBadgeIds.add(ub.id);
    userBadgesComposite.add(compositeKey);

    mappedUb.push({
      id: ub.id,
      userId: ub.userId,
      badgeCode: ub.badgeCode,
      unlockedAt: parseDate(ub.unlockedAt),
    });
    resUb.validCount++;
  });
  tableResults['user_badges'] = resUb;

  // 19. playground_drafts (Maps source 'key' or fallback 'draftKey' to PostgreSQL draftKey)
  const rawDrafts = rawJson.playgroundDrafts || [];
  const resDrafts = initTableResult('playground_drafts', rawDrafts.length);
  const mappedDrafts: MappedDatabaseRecords['playgroundDrafts'] = [];

  rawDrafts.forEach((d, idx) => {
    const recordId = d.id || `row_${idx}`;
    if (!d.id || typeof d.id !== 'string') {
      resDrafts.errorCount++;
      resDrafts.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (draftIds.has(d.id)) {
      resDrafts.errorCount++;
      resDrafts.errors.push(`Row ${idx} (id: ${d.id}): Duplicate playgroundDraft id "${d.id}"`);
      return;
    }
    if (!d.userId || typeof d.userId !== 'string') {
      resDrafts.errorCount++;
      resDrafts.errors.push(`Row ${idx} (id: ${d.id}): Missing or invalid userId`);
      return;
    }

    // Properti sumber utama adalah d.key; gunakan draftKey hanya sebagai fallback jika d.key tidak tersedia
    const rawKey = d.key !== undefined ? d.key : (d as any).draftKey;
    if (typeof rawKey !== 'string' || rawKey.trim() === '') {
      resDrafts.errorCount++;
      resDrafts.errors.push(
        `Row ${idx} (id: ${d.id}): draftKey/key harus berupa string dan tidak boleh kosong`
      );
      return;
    }
    const draftKey = rawKey.trim();

    // Composite unique check: (userId, draftKey)
    const compositeKey = `${d.userId}::${draftKey}`;
    if (userDraftComposite.has(compositeKey)) {
      resDrafts.errorCount++;
      resDrafts.errors.push(
        `Row ${idx} (id: ${d.id}): Duplikasi composite (userId, draftKey) unik: "${compositeKey}"`
      );
      return;
    }

    draftIds.add(d.id);
    userDraftComposite.add(compositeKey);

    mappedDrafts.push({
      id: d.id,
      userId: d.userId,
      draftKey,
      code: d.code || '',
      updatedAt: parseDate(d.updatedAt),
    });
    resDrafts.validCount++;
  });
  tableResults['playground_drafts'] = resDrafts;

  // 20. lesson_blocks
  const rawBlocks = rawJson.lessonBlocks || [];
  const resBlocks = initTableResult('lesson_blocks', rawBlocks.length);
  const mappedBlocks: MappedDatabaseRecords['lessonBlocks'] = [];

  rawBlocks.forEach((b, idx) => {
    const recordId = b.id || `row_${idx}`;
    if (!b.id || typeof b.id !== 'string') {
      resBlocks.errorCount++;
      resBlocks.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (blockIds.has(b.id)) {
      resBlocks.errorCount++;
      resBlocks.errors.push(`Row ${idx} (id: ${b.id}): Duplicate lessonBlock id "${b.id}"`);
      return;
    }
    if (!b.lessonId) {
      resBlocks.errorCount++;
      resBlocks.errors.push(`Row ${idx} (id: ${b.id}): Missing lessonId`);
      return;
    }

    // Type ENUM Validation
    if (!ENUMS.blockType.includes(b.type as any)) {
      resBlocks.errorCount++;
      resBlocks.errors.push(
        `Row ${idx} (id: ${b.id}): Nilai ENUM tidak valid untuk block type: "${b.type}"`
      );
      return;
    }

    const orderIndex = parseNonNegativeInteger(
      b.orderIndex !== undefined ? b.orderIndex : 1,
      'lesson_blocks',
      'orderIndex',
      b.id,
      resBlocks,
      idx
    );
    if (orderIndex === null) return;

    blockIds.add(b.id);
    mappedBlocks.push({
      id: b.id,
      lessonId: b.lessonId,
      type: b.type as any,
      content:
        typeof b.content === 'object' && b.content !== null
          ? b.content
          : { text: String(b.content || '') },
      orderIndex,
      createdAt: parseDate(b.createdAt),
      updatedAt: parseDate(b.updatedAt),
    });
    resBlocks.validCount++;
  });
  tableResults['lesson_blocks'] = resBlocks;

  // 21. challenges
  const rawCh = rawJson.challenges || [];
  const resCh = initTableResult('challenges', rawCh.length);
  const mappedCh: MappedDatabaseRecords['challenges'] = [];

  rawCh.forEach((c, idx) => {
    const recordId = c.id || `row_${idx}`;
    if (!c.id || typeof c.id !== 'string') {
      resCh.errorCount++;
      resCh.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (challengeIds.has(c.id)) {
      resCh.errorCount++;
      resCh.errors.push(`Row ${idx} (id: ${c.id}): Duplicate challenge id "${c.id}"`);
      return;
    }

    // Type ENUM Validation
    if (!ENUMS.challengeType.includes(c.type as any)) {
      resCh.errorCount++;
      resCh.errors.push(
        `Row ${idx} (id: ${c.id}): Nilai ENUM tidak valid untuk challenge type: "${c.type}"`
      );
      return;
    }

    // Difficulty ENUM Validation
    if (!ENUMS.challengeDifficulty.includes(c.difficulty as any)) {
      resCh.errorCount++;
      resCh.errors.push(
        `Row ${idx} (id: ${c.id}): Nilai ENUM tidak valid untuk difficulty: "${c.difficulty}"`
      );
      return;
    }

    const points = parseNonNegativeInteger(
      c.points !== undefined ? c.points : 10,
      'challenges',
      'points',
      c.id,
      resCh,
      idx
    );
    if (points === null) return;

    const orderIndex = parseNonNegativeInteger(
      c.orderIndex !== undefined ? c.orderIndex : 1,
      'challenges',
      'orderIndex',
      c.id,
      resCh,
      idx
    );
    if (orderIndex === null) return;

    let challengeTitle = (c.title || '').trim();
    if (!challengeTitle) {
      challengeTitle = 'Untitled Challenge';
      resCh.warnings.push(
        `Row ${idx} (id: ${c.id}): Kolom title kosong, menggunakan default "Untitled Challenge"`
      );
    }

    challengeIds.add(c.id);
    mappedCh.push({
      id: c.id,
      lessonId: c.lessonId || null,
      moduleId: c.moduleId || null,
      title: challengeTitle,
      instructions: c.instructions || '',
      type: c.type as any,
      starterCode: c.starterCode !== undefined ? c.starterCode : null,
      difficulty: c.difficulty as any,
      points,
      orderIndex,
      published: c.published !== false,
      createdAt: parseDate(c.createdAt),
      updatedAt: parseDate(c.updatedAt),
    });
    resCh.validCount++;
  });
  tableResults['challenges'] = resCh;

  // 22. challenge_options
  const rawOpt = rawJson.challengeOptions || [];
  const resOpt = initTableResult('challenge_options', rawOpt.length);
  const mappedOpt: MappedDatabaseRecords['challengeOptions'] = [];

  rawOpt.forEach((o, idx) => {
    const recordId = o.id || `row_${idx}`;
    if (!o.id || typeof o.id !== 'string') {
      resOpt.errorCount++;
      resOpt.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (optIds.has(o.id)) {
      resOpt.errorCount++;
      resOpt.errors.push(`Row ${idx} (id: ${o.id}): Duplicate challengeOption id "${o.id}"`);
      return;
    }
    if (!o.challengeId) {
      resOpt.errorCount++;
      resOpt.errors.push(`Row ${idx} (id: ${o.id}): Missing challengeId`);
      return;
    }

    const orderIndex = parseNonNegativeInteger(
      o.orderIndex !== undefined ? o.orderIndex : 1,
      'challenge_options',
      'orderIndex',
      o.id,
      resOpt,
      idx
    );
    if (orderIndex === null) return;

    optIds.add(o.id);
    mappedOpt.push({
      id: o.id,
      challengeId: o.challengeId,
      optionText: o.optionText || '',
      orderIndex,
    });
    resOpt.validCount++;
  });
  tableResults['challenge_options'] = resOpt;

  // 23. challenge_answers
  const rawAns = rawJson.challengeAnswers || [];
  const resAns = initTableResult('challenge_answers', rawAns.length);
  const mappedAns: MappedDatabaseRecords['challengeAnswers'] = [];

  rawAns.forEach((a, idx) => {
    const recordId = a.id || `row_${idx}`;
    if (!a.id || typeof a.id !== 'string') {
      resAns.errorCount++;
      resAns.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (ansIds.has(a.id)) {
      resAns.errorCount++;
      resAns.errors.push(`Row ${idx} (id: ${a.id}): Duplicate answer id "${a.id}"`);
      return;
    }
    if (!a.challengeId) {
      resAns.errorCount++;
      resAns.errors.push(`Row ${idx} (id: ${a.id}): Missing challengeId`);
      return;
    }
    if (chAnsChallengeIds.has(a.challengeId)) {
      resAns.errorCount++;
      resAns.errors.push(
        `Row ${idx} (id: ${a.id}): Duplikasi 1:1 challengeId unik pada challenge_answers: "${a.challengeId}"`
      );
      return;
    }
    if (a.correctAnswer === undefined || a.correctAnswer === null) {
      resAns.errorCount++;
      resAns.errors.push(`Row ${idx} (id: ${a.id}): Missing correctAnswer`);
      return;
    }

    ansIds.add(a.id);
    chAnsChallengeIds.add(a.challengeId);

    mappedAns.push({
      id: a.id,
      challengeId: a.challengeId,
      correctAnswer: String(a.correctAnswer),
      explanation: a.explanation !== undefined ? String(a.explanation) : null,
      evaluationConfig: a.evaluationConfig || null,
      updatedAt: parseDate(a.updatedAt),
    });
    resAns.validCount++;
  });
  tableResults['challenge_answers'] = resAns;

  // 24. lesson_progress
  const rawProg = rawJson.lessonProgress || [];
  const resProg = initTableResult('lesson_progress', rawProg.length);
  const mappedProg: MappedDatabaseRecords['lessonProgress'] = [];

  rawProg.forEach((p, idx) => {
    const recordId = p.id || `row_${idx}`;
    if (!p.id || typeof p.id !== 'string') {
      resProg.errorCount++;
      resProg.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (progIds.has(p.id)) {
      resProg.errorCount++;
      resProg.errors.push(`Row ${idx} (id: ${p.id}): Duplicate lessonProgress id "${p.id}"`);
      return;
    }
    if (!p.userId || !p.lessonId) {
      resProg.errorCount++;
      resProg.errors.push(`Row ${idx} (id: ${p.id}): Missing userId or lessonId`);
      return;
    }

    const compositeKey = `${p.userId}::${p.lessonId}`;
    if (lessonProgressComposite.has(compositeKey)) {
      resProg.errorCount++;
      resProg.errors.push(
        `Row ${idx} (id: ${p.id}): Duplikasi composite (userId, lessonId) unik: "${compositeKey}"`
      );
      return;
    }

    // Status ENUM Validation
    let progStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
    if (p.status === undefined || p.status === null) {
      progStatus = 'NOT_STARTED';
      resProg.warnings.push(
        `Row ${idx} (id: ${p.id}): Status tidak didefinisikan, default "NOT_STARTED"`
      );
    } else if (ENUMS.lessonProgressStatus.includes(p.status as any)) {
      progStatus = p.status as any;
    } else {
      resProg.errorCount++;
      resProg.errors.push(
        `Row ${idx} (id: ${p.id}): Nilai ENUM tidak valid untuk status: "${p.status}"`
      );
      return;
    }

    progIds.add(p.id);
    lessonProgressComposite.add(compositeKey);

    mappedProg.push({
      id: p.id,
      userId: p.userId,
      lessonId: p.lessonId,
      status: progStatus,
      completedAt: parseDateNullable(p.completedAt),
      updatedAt: parseDate(p.updatedAt),
    });
    resProg.validCount++;
  });
  tableResults['lesson_progress'] = resProg;

  // 25. submissions
  const rawSub = rawJson.submissions || [];
  const resSub = initTableResult('submissions', rawSub.length);
  const mappedSub: MappedDatabaseRecords['submissions'] = [];

  rawSub.forEach((s, idx) => {
    const recordId = s.id || `row_${idx}`;
    if (!s.id || typeof s.id !== 'string') {
      resSub.errorCount++;
      resSub.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (subIds.has(s.id)) {
      resSub.errorCount++;
      resSub.errors.push(`Row ${idx} (id: ${s.id}): Duplicate submission id "${s.id}"`);
      return;
    }
    if (!s.userId || !s.challengeId) {
      resSub.errorCount++;
      resSub.errors.push(`Row ${idx} (id: ${s.id}): Missing userId or challengeId`);
      return;
    }

    // Status ENUM Validation
    if (!ENUMS.submissionStatus.includes(s.status as any)) {
      resSub.errorCount++;
      resSub.errors.push(
        `Row ${idx} (id: ${s.id}): Nilai ENUM tidak valid untuk submission status: "${s.status}"`
      );
      return;
    }

    const score = parseNonNegativeInteger(
      s.score !== undefined ? s.score : 0,
      'submissions',
      'score',
      s.id,
      resSub,
      idx
    );
    if (score === null) return;

    subIds.add(s.id);
    mappedSub.push({
      id: s.id,
      userId: s.userId,
      challengeId: s.challengeId,
      answer: String(s.answer || ''),
      status: s.status as any,
      score,
      feedback: String(s.feedback || ''),
      submittedAt: parseDate(s.submittedAt),
    });
    resSub.validCount++;
  });
  tableResults['submissions'] = resSub;

  // 26. quiz_attempts
  const rawQa = rawJson.quizAttempts || [];
  const resQa = initTableResult('quiz_attempts', rawQa.length);
  const mappedQa: MappedDatabaseRecords['quizAttempts'] = [];

  rawQa.forEach((qa, idx) => {
    const recordId = qa.id || `row_${idx}`;
    if (!qa.id || typeof qa.id !== 'string') {
      resQa.errorCount++;
      resQa.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (qaIds.has(qa.id)) {
      resQa.errorCount++;
      resQa.errors.push(`Row ${idx} (id: ${qa.id}): Duplicate quizAttempt id "${qa.id}"`);
      return;
    }
    if (!qa.userId || !qa.moduleId) {
      resQa.errorCount++;
      resQa.errors.push(`Row ${idx} (id: ${qa.id}): Missing userId or moduleId`);
      return;
    }

    const totalQuestions = parseNonNegativeInteger(
      qa.totalQuestions,
      'quiz_attempts',
      'totalQuestions',
      qa.id,
      resQa,
      idx
    );
    if (totalQuestions === null) return;

    const correctAnswersCount = parseNonNegativeInteger(
      qa.correctAnswersCount,
      'quiz_attempts',
      'correctAnswersCount',
      qa.id,
      resQa,
      idx
    );
    if (correctAnswersCount === null) return;

    const scoreNum = Number(qa.scorePercentage || 0);
    if (isNaN(scoreNum) || scoreNum < 0) {
      resQa.errorCount++;
      resQa.errors.push(
        `Row ${idx} (id: ${qa.id}): scorePercentage harus angka non-negatif (ditemukan: ${qa.scorePercentage})`
      );
      return;
    }

    qaIds.add(qa.id);
    mappedQa.push({
      id: qa.id,
      userId: qa.userId,
      moduleId: qa.moduleId,
      totalQuestions,
      correctAnswersCount,
      scorePercentage: scoreNum.toFixed(2),
      passed: Boolean(qa.passed),
      answers: Array.isArray(qa.answers) ? qa.answers : [],
      createdAt: parseDate(qa.createdAt),
    });
    resQa.validCount++;
  });
  tableResults['quiz_attempts'] = resQa;

  // 27. playground_progress
  const rawPgProg = rawJson.playgroundProgress || [];
  const resPgProg = initTableResult('playground_progress', rawPgProg.length);
  const mappedPgProg: MappedDatabaseRecords['playgroundProgress'] = [];

  rawPgProg.forEach((pg, idx) => {
    const recordId = pg.id || `row_${idx}`;
    if (!pg.id || typeof pg.id !== 'string') {
      resPgProg.errorCount++;
      resPgProg.errors.push(`Row ${idx} (id: ${recordId}): Missing or invalid id`);
      return;
    }
    if (pgProgIds.has(pg.id)) {
      resPgProg.errorCount++;
      resPgProg.errors.push(`Row ${idx} (id: ${pg.id}): Duplicate playgroundProgress id "${pg.id}"`);
      return;
    }
    if (!pg.userId || !pg.challengeId) {
      resPgProg.errorCount++;
      resPgProg.errors.push(`Row ${idx} (id: ${pg.id}): Missing userId or challengeId`);
      return;
    }

    const compositeKey = `${pg.userId}::${pg.challengeId}`;
    if (pgProgComposite.has(compositeKey)) {
      resPgProg.errorCount++;
      resPgProg.errors.push(
        `Row ${idx} (id: ${pg.id}): Duplikasi composite (userId, challengeId) unik: "${compositeKey}"`
      );
      return;
    }

    pgProgIds.add(pg.id);
    pgProgComposite.add(compositeKey);

    mappedPgProg.push({
      id: pg.id,
      userId: pg.userId,
      challengeId: pg.challengeId,
      code: pg.code || '',
      completedAt: parseDate(pg.completedAt),
    });
    resPgProg.validCount++;
  });
  tableResults['playground_progress'] = resPgProg;

  // Foreign Key Cross-Validation (All 30 FKs defined in src/db/schema.ts)
  const fkResults: EtlFkValidationResult[] = [];

  const checkFk = (
    relation: string,
    sourceTable: string,
    targetTable: string,
    sourceColumn: string,
    targetColumn: string,
    sourceRows: any[],
    targetSet: Set<string>,
    nullable = false
  ) => {
    let brokenCount = 0;
    const brokenSampleIds: string[] = [];

    sourceRows.forEach((r) => {
      const val = r[sourceColumn];
      if (val === null || val === undefined) {
        if (!nullable) {
          brokenCount++;
          brokenSampleIds.push(`row_${r.id || 'unknown'}: null FK`);
        }
      } else if (!targetSet.has(val)) {
        brokenCount++;
        brokenSampleIds.push(`row_${r.id || 'unknown'} -> ${val}`);
      }
    });

    fkResults.push({
      relation,
      sourceTable,
      targetTable,
      sourceColumn,
      targetColumn,
      totalTested: sourceRows.length,
      validCount: sourceRows.length - brokenCount,
      brokenCount,
      brokenSampleIds: brokenSampleIds.slice(0, 5),
    });
  };

  // 1-5
  checkFk('sessions -> users', 'sessions', 'users', 'userId', 'id', mappedSessions, userIds);
  checkFk('evt -> users', 'email_verification_tokens', 'users', 'userId', 'id', mappedEvt, userIds);
  checkFk('prt -> users', 'password_reset_tokens', 'users', 'userId', 'id', mappedPrt, userIds);
  checkFk('inv -> users', 'admin_invitations', 'users', 'invitedByUserId', 'id', mappedInv, userIds, true);
  checkFk('audit -> users', 'audit_logs', 'users', 'userId', 'id', mappedAudit, userIds, true);
  // 6: 30th FK check for actorId
  checkFk('audit_actor -> users', 'audit_logs', 'users', 'actorId', 'id', mappedAudit, userIds, true);
  // 7-10
  checkFk('capybara -> users', 'capybara_profiles', 'users', 'userId', 'id', mappedProfiles, userIds);
  checkFk('wallets -> users', 'coin_wallets', 'users', 'userId', 'id', mappedWallets, userIds);
  checkFk('coin_tx -> users', 'coin_transactions', 'users', 'userId', 'id', mappedTxs, userIds);
  checkFk('modules -> lp', 'modules', 'learning_paths', 'learningPathId', 'id', mappedModules, learningPathIds);
  // 11-15
  checkFk('lessons -> modules', 'lessons', 'modules', 'moduleId', 'id', mappedLessons, moduleIds);
  checkFk('blocks -> lessons', 'lesson_blocks', 'lessons', 'lessonId', 'id', mappedBlocks, lessonIds);
  checkFk('ch -> lessons', 'challenges', 'lessons', 'lessonId', 'id', mappedCh.filter(c => c.lessonId !== null), lessonIds, true);
  checkFk('ch -> modules', 'challenges', 'modules', 'moduleId', 'id', mappedCh.filter(c => c.moduleId !== null), moduleIds, true);
  checkFk('options -> ch', 'challenge_options', 'challenges', 'challengeId', 'id', mappedOpt, challengeIds);
  // 16-20
  checkFk('answers -> ch', 'challenge_answers', 'challenges', 'challengeId', 'id', mappedAns, challengeIds);
  checkFk('uacc -> users', 'user_accessories', 'users', 'userId', 'id', mappedUacc, userIds);
  checkFk('uacc -> acc', 'user_accessories', 'accessory_catalog', 'accessoryId', 'id', mappedUacc, accessoryIds);
  checkFk('eq -> users', 'equipped_accessories', 'users', 'userId', 'id', mappedEq, userIds);
  checkFk('eq -> acc', 'equipped_accessories', 'accessory_catalog', 'accessoryId', 'id', mappedEq, accessoryIds);
  // 21-25
  checkFk('ub -> users', 'user_badges', 'users', 'userId', 'id', mappedUb, userIds);
  checkFk('ub -> badges', 'user_badges', 'achievement_badges', 'badgeCode', 'code', mappedUb, badgeCodes);
  checkFk('drafts -> users', 'playground_drafts', 'users', 'userId', 'id', mappedDrafts, userIds);
  checkFk('prog -> users', 'lesson_progress', 'users', 'userId', 'id', mappedProg, userIds);
  checkFk('prog -> lessons', 'lesson_progress', 'lessons', 'lessonId', 'id', mappedProg, lessonIds);
  // 26-30
  checkFk('sub -> users', 'submissions', 'users', 'userId', 'id', mappedSub, userIds);
  checkFk('sub -> ch', 'submissions', 'challenges', 'challengeId', 'id', mappedSub, challengeIds);
  checkFk('qa -> users', 'quiz_attempts', 'users', 'userId', 'id', mappedQa, userIds);
  checkFk('qa -> modules', 'quiz_attempts', 'modules', 'moduleId', 'id', mappedQa, moduleIds);
  checkFk('pg_prog -> users', 'playground_progress', 'users', 'userId', 'id', mappedPgProg, userIds);

  const mapped: MappedDatabaseRecords = {
    users: mappedUsers,
    learningPaths: mappedLp,
    achievementBadges: mappedBadges,
    accessoryCatalog: mappedAcc,
    rewardConfigs: mappedReward,
    sessions: mappedSessions,
    emailVerificationTokens: mappedEvt,
    passwordResetTokens: mappedPrt,
    adminInvitations: mappedInv,
    auditLogs: mappedAudit,
    capybaraProfiles: mappedProfiles,
    coinWallets: mappedWallets,
    modules: mappedModules,
    lessons: mappedLessons,
    coinTransactions: mappedTxs,
    userAccessories: mappedUacc,
    equippedAccessories: mappedEq,
    userBadges: mappedUb,
    playgroundDrafts: mappedDrafts,
    lessonBlocks: mappedBlocks,
    challenges: mappedCh,
    challengeOptions: mappedOpt,
    challengeAnswers: mappedAns,
    lessonProgress: mappedProg,
    submissions: mappedSub,
    quizAttempts: mappedQa,
    playgroundProgress: mappedPgProg,
  };

  let totalSourceRecords = 0;
  let totalValidRecords = 0;
  let totalErrorRecords = 0;
  let totalWarnings = 0;

  Object.values(tableResults).forEach((tr) => {
    totalSourceRecords += tr.sourceCount;
    totalValidRecords += tr.validCount;
    totalErrorRecords += tr.errorCount;
    totalWarnings += tr.warnings.length;
  });

  let totalFkTested = 0;
  let totalBrokenFk = 0;

  fkResults.forEach((fk) => {
    totalFkTested += fk.totalTested;
    totalBrokenFk += fk.brokenCount;
  });

  const coinReconciliation = validateCoinReconciliation(mapped);
  const totalCoinMismatches = coinReconciliation.mismatches.length;

  const overallStatus =
    totalErrorRecords === 0 && totalBrokenFk === 0 && totalCoinMismatches === 0 ? 'PASS' : 'FAIL';

  const report: EtlDryRunReport = {
    timestamp: new Date().toISOString(),
    sourceFile: '/data/database.json',
    totalTables: Object.keys(tableResults).length,
    tableResults,
    fkResults,
    coinReconciliation,
    overallStatus,
    summary: {
      totalSourceRecords,
      totalValidRecords,
      totalErrorRecords,
      totalWarnings,
      totalFkTested,
      totalBrokenFk,
      totalCoinMismatches,
      excludedSessionsCount,
    },
  };

  return { mapped, report };
}

// ============================================================================
// PHASE 1 DESIGN: TRANSACTIONAL ETL LOAD EXECUTOR (DESIGNED / NOT ACTIVATED)
// ============================================================================

export const EXPECTED_TEST_BRANCH_NAME = 'codepath-etl-test';
export const EXPECTED_TEST_ENDPOINT_FINGERPRINT = '5f90029e6199';
export const EXPECTED_PRODUCTION_BRANCH_NAME = 'production';
export const EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT = '9527d982d8df';
export const DEFAULT_ETL_BATCH_SIZE = 150;
export const MIN_ETL_BATCH_SIZE = 100;
export const MAX_ETL_BATCH_SIZE = 200;

export interface EtlTableLoadSpec<K extends keyof MappedDatabaseRecords = keyof MappedDatabaseRecords> {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  tableName: string;
  mappedKey: K;
  drizzleTable: any;
  primaryKeyColumns: string[];
  uniqueConstraintColumns: string[][];
}

export const ETL_LOAD_PLAN: readonly EtlTableLoadSpec[] = [
  // Level 1: Root / Independent (5 tables)
  { level: 1, tableName: 'users', mappedKey: 'users', drizzleTable: schema.users, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['email']] },
  { level: 1, tableName: 'learning_paths', mappedKey: 'learningPaths', drizzleTable: schema.learningPaths, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['slug']] },
  { level: 1, tableName: 'achievement_badges', mappedKey: 'achievementBadges', drizzleTable: schema.achievementBadges, primaryKeyColumns: ['code'], uniqueConstraintColumns: [] },
  { level: 1, tableName: 'accessory_catalog', mappedKey: 'accessoryCatalog', drizzleTable: schema.accessoryCatalog, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },
  { level: 1, tableName: 'reward_configs', mappedKey: 'rewardConfigs', drizzleTable: schema.rewardConfigs, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },

  // Level 2: User Dependents & Module Tree (8 tables)
  { level: 2, tableName: 'sessions', mappedKey: 'sessions', drizzleTable: schema.sessions, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },
  { level: 2, tableName: 'email_verification_tokens', mappedKey: 'emailVerificationTokens', drizzleTable: schema.emailVerificationTokens, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['tokenHash']] },
  { level: 2, tableName: 'password_reset_tokens', mappedKey: 'passwordResetTokens', drizzleTable: schema.passwordResetTokens, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['tokenHash']] },
  { level: 2, tableName: 'admin_invitations', mappedKey: 'adminInvitations', drizzleTable: schema.adminInvitations, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['tokenHash']] },
  { level: 2, tableName: 'audit_logs', mappedKey: 'auditLogs', drizzleTable: schema.auditLogs, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },
  { level: 2, tableName: 'capybara_profiles', mappedKey: 'capybaraProfiles', drizzleTable: schema.capybaraProfiles, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['userId']] },
  { level: 2, tableName: 'coin_wallets', mappedKey: 'coinWallets', drizzleTable: schema.coinWallets, primaryKeyColumns: ['userId'], uniqueConstraintColumns: [] },
  { level: 2, tableName: 'modules', mappedKey: 'modules', drizzleTable: schema.modules, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },

  // Level 3: Lessons & User Assets (6 tables)
  { level: 3, tableName: 'lessons', mappedKey: 'lessons', drizzleTable: schema.lessons, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['moduleId', 'slug']] },
  { level: 3, tableName: 'coin_transactions', mappedKey: 'coinTransactions', drizzleTable: schema.coinTransactions, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['idempotencyKey']] },
  { level: 3, tableName: 'user_accessories', mappedKey: 'userAccessories', drizzleTable: schema.userAccessories, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['userId', 'accessoryId']] },
  { level: 3, tableName: 'equipped_accessories', mappedKey: 'equippedAccessories', drizzleTable: schema.equippedAccessories, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['userId', 'slot']] },
  { level: 3, tableName: 'user_badges', mappedKey: 'userBadges', drizzleTable: schema.userBadges, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['userId', 'badgeCode']] },
  { level: 3, tableName: 'playground_drafts', mappedKey: 'playgroundDrafts', drizzleTable: schema.playgroundDrafts, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['userId', 'draftKey']] },

  // Level 4: Lesson Blocks & Challenges (2 tables)
  { level: 4, tableName: 'lesson_blocks', mappedKey: 'lessonBlocks', drizzleTable: schema.lessonBlocks, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },
  { level: 4, tableName: 'challenges', mappedKey: 'challenges', drizzleTable: schema.challenges, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },

  // Level 5: Challenge Options & Secret Answers (2 tables)
  { level: 5, tableName: 'challenge_options', mappedKey: 'challengeOptions', drizzleTable: schema.challengeOptions, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },
  { level: 5, tableName: 'challenge_answers', mappedKey: 'challengeAnswers', drizzleTable: schema.challengeAnswers, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['challengeId']] },

  // Level 6: Progress & Student Submissions (4 tables)
  { level: 6, tableName: 'lesson_progress', mappedKey: 'lessonProgress', drizzleTable: schema.lessonProgress, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['userId', 'lessonId']] },
  { level: 6, tableName: 'submissions', mappedKey: 'submissions', drizzleTable: schema.submissions, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },
  { level: 6, tableName: 'quiz_attempts', mappedKey: 'quizAttempts', drizzleTable: schema.quizAttempts, primaryKeyColumns: ['id'], uniqueConstraintColumns: [] },
  { level: 6, tableName: 'playground_progress', mappedKey: 'playgroundProgress', drizzleTable: schema.playgroundProgress, primaryKeyColumns: ['id'], uniqueConstraintColumns: [['userId', 'challengeId']] },
] as const;

export class EtlConflictDivergenceError extends Error {
  public readonly tableName: string;
  public readonly conflictType: 'PRIMARY_KEY_DIVERGENCE' | 'UNIQUE_INDEX_DIVERGENCE';
  public readonly recordKey: string;

  constructor(
    tableName: string,
    conflictType: 'PRIMARY_KEY_DIVERGENCE' | 'UNIQUE_INDEX_DIVERGENCE',
    recordKey: string,
    message: string
  ) {
    super(message);
    this.name = 'EtlConflictDivergenceError';
    this.tableName = tableName;
    this.conflictType = conflictType;
    this.recordKey = recordKey;
  }
}

export interface BatchInsertOutcome {
  insertedRows: Record<string, any>[];
  conflictedRows: Array<{
    incoming: Record<string, any>;
    existing: Record<string, any>;
    matchedBy: 'PRIMARY_KEY' | 'UNIQUE_INDEX';
  }>;
}

export interface EtlTransactionContext {
  insertBatchOnConflictDoNothing(
    spec: EtlTableLoadSpec,
    batch: Record<string, any>[]
  ): Promise<BatchInsertOutcome>;
  countRows(spec: EtlTableLoadSpec): Promise<number>;
  getExistingKeys(spec: EtlTableLoadSpec, keyColumn: string): Promise<Set<string>>;
}

export interface EtlDatabaseExecutor {
  runInTransaction<T>(fn: (tx: EtlTransactionContext) => Promise<T>): Promise<T>;
}

export interface VerifySourceIntegrityOptions {
  sourceFilePath?: string;
  backupDir?: string;
  backupRegistryFile?: string;
  expectedSourceSha256?: string;
}

export interface VerifiedSourceSnapshot {
  sourceFilePath: string;
  sourceSha256: string;
  backupFilename: string;
  backupSha256: string;
  backupTimestamp: string;
}

export type SourceIntegrityFailureReason =
  | 'SOURCE_NOT_FOUND'
  | 'REGISTRY_NOT_FOUND'
  | 'NO_SUCCESS_BACKUP'
  | 'BACKUP_FILE_NOT_FOUND'
  | 'BACKUP_CHECKSUM_CORRUPT'
  | 'SOURCE_BACKUP_MISMATCH'
  | 'PREFLIGHT_DRIFT'
  | 'MID_TRANSACTION_DRIFT';

export class EtlSourceIntegrityError extends Error {
  public readonly reason: SourceIntegrityFailureReason;

  constructor(reason: SourceIntegrityFailureReason, message: string) {
    super(message);
    this.name = 'EtlSourceIntegrityError';
    this.reason = reason;
  }
}

export function computeFileSha256(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function assertSourceFileSha256(
  sourceFilePath: string,
  expectedSha256: string,
  stage: 'PRE_TRANSACTION' | 'MID_TRANSACTION'
): string {
  if (!fs.existsSync(sourceFilePath)) {
    throw new EtlSourceIntegrityError(
      'SOURCE_NOT_FOUND',
      `[ETL Source Integrity Error] File sumber tidak ditemukan pada tahap ${stage}: ${sourceFilePath}`
    );
  }
  const actualSha256 = computeFileSha256(sourceFilePath);
  if (actualSha256 !== expectedSha256) {
    const reason: SourceIntegrityFailureReason =
      stage === 'MID_TRANSACTION' ? 'MID_TRANSACTION_DRIFT' : 'PREFLIGHT_DRIFT';
    throw new EtlSourceIntegrityError(
      reason,
      `[ETL Source Integrity Error] File sumber berubah (${stage})! Expected SHA-256=${expectedSha256}, actual=${actualSha256}. Transaksi dibatalkan dan di-rollback.`
    );
  }
  return actualSha256;
}

export function verifySourceBackupIntegrity(
  options: VerifySourceIntegrityOptions = {}
): VerifiedSourceSnapshot {
  const sourceFilePath = options.sourceFilePath
    ? path.resolve(options.sourceFilePath)
    : path.resolve(process.cwd(), 'data', 'database.json');
  const backupDir = options.backupDir
    ? path.resolve(options.backupDir)
    : path.resolve(process.cwd(), 'data', 'backups');
  const backupRegistryFile = options.backupRegistryFile
    ? path.resolve(options.backupRegistryFile)
    : path.join(backupDir, 'backup-registry.json');

  if (!fs.existsSync(sourceFilePath)) {
    throw new EtlSourceIntegrityError(
      'SOURCE_NOT_FOUND',
      `[ETL Source Integrity Error] File sumber tidak ditemukan: ${sourceFilePath}`
    );
  }

  const sourceSha256 = computeFileSha256(sourceFilePath);

  if (options.expectedSourceSha256 && sourceSha256 !== options.expectedSourceSha256) {
    throw new EtlSourceIntegrityError(
      'PREFLIGHT_DRIFT',
      `[ETL Source Integrity Error] Checksum sumber berubah setelah preflight! Preflight SHA-256=${options.expectedSourceSha256}, current=${sourceSha256}.`
    );
  }

  if (!fs.existsSync(backupRegistryFile)) {
    throw new EtlSourceIntegrityError(
      'REGISTRY_NOT_FOUND',
      `[ETL Source Integrity Error] Backup registry tidak ditemukan: ${backupRegistryFile}`
    );
  }

  let registry: Array<{
    id?: string;
    filename: string;
    timestamp: string;
    checksum?: string;
    status: string;
  }>;
  try {
    registry = JSON.parse(fs.readFileSync(backupRegistryFile, 'utf-8'));
  } catch (err: any) {
    throw new EtlSourceIntegrityError(
      'REGISTRY_NOT_FOUND',
      `[ETL Source Integrity Error] Gagal membaca backup registry: ${err.message}`
    );
  }

  if (!Array.isArray(registry)) {
    throw new EtlSourceIntegrityError(
      'REGISTRY_NOT_FOUND',
      '[ETL Source Integrity Error] Format backup registry tidak valid (bukan array).'
    );
  }

  // Pilih HANYA backup berstatus SUCCESS terbaru; dilarang fallback ke backup lama
  const successEntries = registry
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => entry && entry.status === 'SUCCESS');

  if (successEntries.length === 0) {
    throw new EtlSourceIntegrityError(
      'NO_SUCCESS_BACKUP',
      '[ETL Source Integrity Error] Tidak ada entri backup berstatus SUCCESS di backup registry.'
    );
  }

  successEntries.sort((a, b) => {
    const timeA = Date.parse(a.entry.timestamp || '') || 0;
    const timeB = Date.parse(b.entry.timestamp || '') || 0;
    if (timeB !== timeA) return timeB - timeA;
    return a.idx - b.idx;
  });

  const latestBackup = successEntries[0].entry;
  const backupFilePath = path.join(backupDir, latestBackup.filename);

  if (!fs.existsSync(backupFilePath)) {
    throw new EtlSourceIntegrityError(
      'BACKUP_FILE_NOT_FOUND',
      `[ETL Source Integrity Error] File backup SUCCESS terbaru tidak ditemukan di disk: ${latestBackup.filename}. Fallback ke backup lama dilarang.`
    );
  }

  const backupSha256 = computeFileSha256(backupFilePath);
  if (latestBackup.checksum && backupSha256 !== latestBackup.checksum) {
    throw new EtlSourceIntegrityError(
      'BACKUP_CHECKSUM_CORRUPT',
      `[ETL Source Integrity Error] Integritas backup terbaru '${latestBackup.filename}' rusak (registry=${latestBackup.checksum}, actual=${backupSha256}). Fallback ke backup lama dilarang.`
    );
  }

  if (sourceSha256 !== backupSha256) {
    throw new EtlSourceIntegrityError(
      'SOURCE_BACKUP_MISMATCH',
      `[ETL Source Integrity Error] SHA-256 sumber (${sourceSha256}) tidak cocok dengan backup SUCCESS terbaru '${latestBackup.filename}' (${backupSha256}). Fallback ke backup lama dilarang.`
    );
  }

  return {
    sourceFilePath,
    sourceSha256,
    backupFilename: latestBackup.filename,
    backupSha256,
    backupTimestamp: latestBackup.timestamp,
  };
}

export interface LoadToPostgresOptions {
  connectionString?: string;
  expectedEndpointFingerprint?: string;
  batchSize?: number;
  allowPhysicalExecution?: boolean;
  requireEmptyTarget?: boolean;
  executor?: EtlDatabaseExecutor;
  sourceIntegrity?: VerifySourceIntegrityOptions;
}

export interface TableLoadSummary {
  table: string;
  level: number;
  sourceCount: number;
  batchCount: number;
  insertedCount: number;
  idempotentSkippedCount: number;
  finalPgCount: number;
}

export interface LoadToPostgresResult {
  status: 'COMMITTED';
  endpointFingerprint: string;
  sslRejectUnauthorized: true;
  batchSize: number;
  totalTablesProcessed: number;
  totalSourceRecords: number;
  totalInsertedRecords: number;
  totalIdempotentSkipped: number;
  totalFinalPgRecords: number;
  fkRelationsVerified: number;
  fkVerifiedCount: number;
  sourceSha256?: string;
  verifiedBackupFilename?: string;
  tableSummaries: TableLoadSummary[];
}

export function computeEndpointFingerprint(connectionString: string): string {
  const normalized = connectionString.includes('://')
    ? connectionString
    : `postgres://${connectionString}`;
  const hostname = new URL(normalized).hostname.toLowerCase();
  return crypto.createHash('sha256').update(hostname).digest('hex').slice(0, 12);
}

export function chunkRecords<T>(rows: readonly T[], batchSize: number): T[][] {
  if (batchSize < MIN_ETL_BATCH_SIZE || batchSize > MAX_ETL_BATCH_SIZE) {
    throw new Error(
      `[ETL Config Error] Ukuran batch wajib berada di rentang ${MIN_ETL_BATCH_SIZE}–${MAX_ETL_BATCH_SIZE} record (diterima: ${batchSize}).`
    );
  }
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    chunks.push(rows.slice(i, i + batchSize));
  }
  return chunks;
}

function normalizeComparableValue(val: unknown): unknown {
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(normalizeComparableValue);
  }
  if (val !== null && typeof val === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      sorted[key] = normalizeComparableValue((val as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return val;
}

export function recordsAreSemanticallyIdentical(
  incoming: Record<string, any>,
  existing: Record<string, any>
): boolean {
  const keys = Object.keys(incoming);
  for (const key of keys) {
    const a = normalizeComparableValue(incoming[key] ?? null);
    const b = normalizeComparableValue(existing[key] ?? null);
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      return false;
    }
  }
  return true;
}

export function buildCompositeKey(row: Record<string, any>, cols: string[]): string | null {
  const parts: string[] = [];
  for (const col of cols) {
    const val = row[col];
    if (val === null || val === undefined || val === '') {
      return null;
    }
    const normalized = col === 'email' ? String(val).trim().toLowerCase() : String(val);
    parts.push(normalized);
  }
  return parts.join('::');
}

/**
 * Real Drizzle ORM transactional adapter using node-postgres (`pg`).
 * Designed for Phase 2 execution; NOT invoked while Phase 1 gatekeeper lock is active.
 */
export function createDrizzleLoadAdapter(
  drizzleDb: ReturnType<typeof drizzle<typeof schema>>
): EtlDatabaseExecutor {
  return {
    async runInTransaction<T>(fn: (tx: EtlTransactionContext) => Promise<T>): Promise<T> {
      return drizzleDb.transaction(async (tx) => {
        const txCtx: EtlTransactionContext = {
          async insertBatchOnConflictDoNothing(spec, batch) {
            if (batch.length === 0) {
              return { insertedRows: [], conflictedRows: [] };
            }

            const insertedRows = (await tx
              .insert(spec.drizzleTable)
              .values(batch)
              .onConflictDoNothing()
              .returning()) as Record<string, any>[];

            const pkCol = spec.primaryKeyColumns[0];
            const insertedPkSet = new Set(insertedRows.map((r) => String(r[pkCol])));
            const conflictedRows: BatchInsertOutcome['conflictedRows'] = [];

            if (insertedRows.length < batch.length) {
              const existingAll = (await tx.select().from(spec.drizzleTable)) as Record<string, any>[];
              const byPk = new Map<string, Record<string, any>>();
              existingAll.forEach((row) => byPk.set(String(row[pkCol]), row));

              for (const incoming of batch) {
                const incomingPk = String(incoming[pkCol]);
                if (insertedPkSet.has(incomingPk)) continue;

                const pkMatch = byPk.get(incomingPk);
                if (pkMatch) {
                  conflictedRows.push({
                    incoming,
                    existing: pkMatch,
                    matchedBy: 'PRIMARY_KEY',
                  });
                  continue;
                }

                // Check unique index match
                let uniqueMatch: Record<string, any> | undefined;
                for (const uqCols of spec.uniqueConstraintColumns) {
                  const incKey = buildCompositeKey(incoming, uqCols);
                  if (!incKey) continue;
                  uniqueMatch = existingAll.find(
                    (ex) => buildCompositeKey(ex, uqCols) === incKey
                  );
                  if (uniqueMatch) break;
                }

                if (uniqueMatch) {
                  conflictedRows.push({
                    incoming,
                    existing: uniqueMatch,
                    matchedBy: 'UNIQUE_INDEX',
                  });
                } else {
                  throw new EtlConflictDivergenceError(
                    spec.tableName,
                    'UNIQUE_INDEX_DIVERGENCE',
                    incomingPk,
                    `Konflik insert terdeteksi pada ${spec.tableName} untuk PK "${incomingPk}" tanpa baris eksisting yang cocok.`
                  );
                }
              }
            }

            return { insertedRows, conflictedRows };
          },

          async countRows(spec) {
            const res = await tx
              .select({ count: sql<number>`count(*)::int` })
              .from(spec.drizzleTable);
            return res[0]?.count ?? 0;
          },

          async getExistingKeys(spec, keyColumn) {
            const rows = (await tx.select().from(spec.drizzleTable)) as Record<string, any>[];
            return new Set(
              rows
                .map((r) => r[keyColumn])
                .filter((v) => v !== null && v !== undefined)
                .map((v) => String(v))
            );
          },
        };

        return fn(txCtx);
      });
    },
  };
}

/**
 * Validates connection string security invariants for ETL LOAD without logging credentials:
 * - Requires non-empty DATABASE_URL_DIRECT
 * - Enforces SSL rejectUnauthorized: true
 * - Verifies target endpoint fingerprint matches codepath-etl-test (5f90029e6199)
 */
export function validateLoadTargetConnection(
  connectionString: string | undefined,
  expectedEndpointFingerprint = EXPECTED_TEST_ENDPOINT_FINGERPRINT
): { endpointFingerprint: string; sslRejectUnauthorized: true } {
  if (!connectionString || connectionString.trim() === '') {
    throw new Error(
      '[ETL Security Error] DATABASE_URL_DIRECT wajib tersedia sebelum menjalankan loadToPostgres().'
    );
  }

  const ssl = resolveSslConfig(connectionString, false);
  if (typeof ssl !== 'object' || ssl.rejectUnauthorized !== true) {
    throw new Error(
      '[ETL Security Error] Koneksi PostgreSQL target wajib menggunakan TLS dengan rejectUnauthorized: true.'
    );
  }

  const endpointFingerprint = computeEndpointFingerprint(connectionString);
  if (endpointFingerprint !== expectedEndpointFingerprint) {
    const targetLabel =
      expectedEndpointFingerprint === EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT
        ? `${EXPECTED_PRODUCTION_BRANCH_NAME} (${EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT})`
        : expectedEndpointFingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT
          ? `${EXPECTED_TEST_BRANCH_NAME} (${EXPECTED_TEST_ENDPOINT_FINGERPRINT})`
          : expectedEndpointFingerprint;
    throw new Error(
      `[ETL Security Error] Endpoint fingerprint tidak cocok dengan target ${targetLabel} (actual=${endpointFingerprint}). Eksekusi dibatalkan.`
    );
  }

  return {
    endpointFingerprint,
    sslRejectUnauthorized: true,
  };
}

/**
 * Phase 1 Hardened Transactional ETL Load Executor Design.
 *
 * - Validates DRY-RUN status (0 errors, 0 broken FKs, 0 coin reconciliation mismatches)
 * - Enforces DATABASE_URL_DIRECT, TLS rejectUnauthorized: true, and explicit target endpoint fingerprint
 * - Enforces Coin reconciliation (coin_wallets.balance === SUM(coin_transactions.amount)) prior to DB transaction
 * - Enforces empty target database check when targeting production (or when requireEmptyTarget is true)
 * - Processes all 27 tables in strict 6-level topological dependency order
 * - Wraps entire execution in ONE atomic transaction (full rollback on any error)
 * - Uses 100-200 record batches with ON CONFLICT DO NOTHING + silent divergence detection
 * - Verifies final DB counts and FK integrity across all 27 tables prior to commit
 * - Physical PostgreSQL execution remains LOCKED by default unless explicitly authorized
 */
export async function loadToPostgres(
  mapped: MappedDatabaseRecords,
  report: EtlDryRunReport,
  options: LoadToPostgresOptions = {}
): Promise<LoadToPostgresResult> {
  if (
    report.overallStatus !== 'PASS' ||
    report.summary.totalErrorRecords > 0 ||
    report.summary.totalBrokenFk > 0 ||
    report.summary.totalCoinMismatches > 0
  ) {
    throw new Error(
      `[ETL Precondition Error] Validasi DRY-RUN tidak lulus (errors=${report.summary.totalErrorRecords}, brokenFk=${report.summary.totalBrokenFk}, coinMismatches=${report.summary.totalCoinMismatches}).`
    );
  }

  // Always enforce Coin reconciliation guard directly on mapped records before any DB transaction
  assertCoinReconciliation(mapped);

  const batchSize = options.batchSize ?? DEFAULT_ETL_BATCH_SIZE;
  if (batchSize < MIN_ETL_BATCH_SIZE || batchSize > MAX_ETL_BATCH_SIZE) {
    throw new Error(
      `[ETL Config Error] batchSize harus antara ${MIN_ETL_BATCH_SIZE} dan ${MAX_ETL_BATCH_SIZE} (diterima: ${batchSize}).`
    );
  }

  const expectedFingerprint =
    options.expectedEndpointFingerprint ?? EXPECTED_TEST_ENDPOINT_FINGERPRINT;
  const requireEmptyTarget =
    options.requireEmptyTarget ??
    expectedFingerprint === EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT;

  const connectionString = options.connectionString ?? process.env.DATABASE_URL_DIRECT;
  const targetInfo = validateLoadTargetConnection(connectionString, expectedFingerprint);

  // Source Checksum Guard (ALWAYS enforced before load; no fallback to older backups)
  const verifiedSnapshot = verifySourceBackupIntegrity(options.sourceIntegrity);

  // Re-verify source checksum immediately before starting transaction
  assertSourceFileSha256(
    verifiedSnapshot.sourceFilePath,
    verifiedSnapshot.sourceSha256,
    'PRE_TRANSACTION'
  );

  const midTxIntegrityCheck = () => {
    assertSourceFileSha256(
      verifiedSnapshot.sourceFilePath,
      verifiedSnapshot.sourceSha256,
      'MID_TRANSACTION'
    );
  };

  // Phase 1 Safety Lock: physical PostgreSQL execution is NOT activated by default
  if (!options.executor) {
    if (!options.allowPhysicalExecution) {
      throw new Error(
        '[PHASE 1 LOCK] loadToPostgres() dirancang untuk review Phase 2 dan belum diaktifkan untuk eksekusi PostgreSQL fisik.'
      );
    }

    // Phase 2 path (reachable only when allowPhysicalExecution=true in authorized execution)
    const { Pool } = pg;
    const pool = new Pool(createPoolConfig(connectionString!, false));
    try {
      const drizzleDb = drizzle(pool, { schema });
      const drizzleExecutor = createDrizzleLoadAdapter(drizzleDb);
      const res = await executeTransactionalLoad(
        mapped,
        batchSize,
        targetInfo.endpointFingerprint,
        drizzleExecutor,
        midTxIntegrityCheck,
        { requireEmptyTarget }
      );
      return {
        ...res,
        sourceSha256: verifiedSnapshot.sourceSha256,
        verifiedBackupFilename: verifiedSnapshot.backupFilename,
      };
    } finally {
      await pool.end();
    }
  }

  const res = await executeTransactionalLoad(
    mapped,
    batchSize,
    targetInfo.endpointFingerprint,
    options.executor,
    midTxIntegrityCheck,
    { requireEmptyTarget }
  );
  return {
    ...res,
    sourceSha256: verifiedSnapshot.sourceSha256,
    verifiedBackupFilename: verifiedSnapshot.backupFilename,
  };
}

export async function executeTransactionalLoad(
  mapped: MappedDatabaseRecords,
  batchSize: number,
  endpointFingerprint: string,
  executor: EtlDatabaseExecutor,
  onBeforeCommitCheck?: () => void,
  options?: { requireEmptyTarget?: boolean }
): Promise<LoadToPostgresResult> {
  if (ETL_LOAD_PLAN.length !== 27) {
    throw new Error(`[ETL Plan Error] Harus memproses tepat 27 tabel (ditemukan: ${ETL_LOAD_PLAN.length}).`);
  }

  return executor.runInTransaction(async (tx) => {
    if (options?.requireEmptyTarget) {
      const nonEmptyTables: Array<{ table: string; count: number }> = [];
      for (const spec of ETL_LOAD_PLAN) {
        const count = await tx.countRows(spec);
        if (count > 0) {
          nonEmptyTables.push({ table: spec.tableName, count });
        }
      }
      if (nonEmptyTables.length > 0) {
        const summary = nonEmptyTables.map((t) => `${t.table}=${t.count}`).join(', ');
        throw new EtlTargetNotEmptyError(
          nonEmptyTables,
          `[ETL Target Guard Error] Database target tidak kosong (${nonEmptyTables.length} tabel berisi data: ${summary}). Eksekusi dibatalkan sebelum menulis data.`
        );
      }
    }

    const tableSummaries: TableLoadSummary[] = [];
    let totalSourceRecords = 0;
    let totalInsertedRecords = 0;
    let totalIdempotentSkipped = 0;
    let totalFinalPgRecords = 0;

    for (const spec of ETL_LOAD_PLAN) {
      const rows = (mapped[spec.mappedKey] || []) as Record<string, any>[];
      const preExistingCount = await tx.countRows(spec);
      const chunks = chunkRecords(rows, batchSize);

      let insertedCount = 0;
      let idempotentSkippedCount = 0;

      for (const chunk of chunks) {
        const outcome = await tx.insertBatchOnConflictDoNothing(spec, chunk);
        insertedCount += outcome.insertedRows.length;

        // Audit every conflict: NEVER silently ignore conflicting rows with differing data
        for (const conflict of outcome.conflictedRows) {
          const pkCol = spec.primaryKeyColumns[0];
          const conflictKey = String(conflict.incoming[pkCol]);

          if (conflict.matchedBy === 'UNIQUE_INDEX') {
            const incomingPk = String(conflict.incoming[pkCol]);
            const existingPk = String(conflict.existing[pkCol]);
            if (incomingPk !== existingPk) {
              throw new EtlConflictDivergenceError(
                spec.tableName,
                'UNIQUE_INDEX_DIVERGENCE',
                conflictKey,
                `[ETL Conflict] Konflik unique index pada ${spec.tableName}: incoming PK "${incomingPk}" bertabrakan dengan existing PK "${existingPk}".`
              );
            }
          }

          if (!recordsAreSemanticallyIdentical(conflict.incoming, conflict.existing)) {
            throw new EtlConflictDivergenceError(
              spec.tableName,
              conflict.matchedBy === 'PRIMARY_KEY' ? 'PRIMARY_KEY_DIVERGENCE' : 'UNIQUE_INDEX_DIVERGENCE',
              conflictKey,
              `[ETL Conflict] Data divergence terdeteksi pada ${spec.tableName} (key="${conflictKey}") — konflik tidak boleh diabaikan secara diam-diam.`
            );
          }

          idempotentSkippedCount++;
        }
      }

      if (insertedCount + idempotentSkippedCount !== rows.length) {
        throw new Error(
          `[ETL Integrity Error] Jumlah diproses pada ${spec.tableName} tidak cocok (${insertedCount + idempotentSkippedCount} != ${rows.length}).`
        );
      }

      const finalPgCount = await tx.countRows(spec);
      const expectedMinCount = preExistingCount + insertedCount;
      if (finalPgCount !== expectedMinCount || finalPgCount < rows.length) {
        throw new Error(
          `[ETL Count Verification Error] Jumlah baris ${spec.tableName} tidak konsisten (actual=${finalPgCount}, expected=${expectedMinCount}).`
        );
      }

      totalSourceRecords += rows.length;
      totalInsertedRecords += insertedCount;
      totalIdempotentSkipped += idempotentSkippedCount;
      totalFinalPgRecords += finalPgCount;

      tableSummaries.push({
        table: spec.tableName,
        level: spec.level,
        sourceCount: rows.length,
        batchCount: chunks.length,
        insertedCount,
        idempotentSkippedCount,
        finalPgCount,
      });
    }

    // Re-verify ALL 30 Foreign Keys defined in src/db/schema.ts inside transaction before commit
    const specByTable = new Map(ETL_LOAD_PLAN.map((s) => [s.tableName, s]));
    const dbUsers = await tx.getExistingKeys(specByTable.get('users')!, 'id');
    const dbLearningPaths = await tx.getExistingKeys(specByTable.get('learning_paths')!, 'id');
    const dbBadges = await tx.getExistingKeys(specByTable.get('achievement_badges')!, 'code');
    const dbAccessories = await tx.getExistingKeys(specByTable.get('accessory_catalog')!, 'id');
    const dbModules = await tx.getExistingKeys(specByTable.get('modules')!, 'id');
    const dbLessons = await tx.getExistingKeys(specByTable.get('lessons')!, 'id');
    const dbChallenges = await tx.getExistingKeys(specByTable.get('challenges')!, 'id');

    let fkVerifiedCount = 0;
    let fkRelationsVerified = 0;

    const assertParentExists = (
      relation: string,
      rows: Array<Record<string, any>>,
      fkField: string,
      parentKeys: Set<string>,
      nullable = false
    ) => {
      fkRelationsVerified++;
      for (const row of rows) {
        const val = row[fkField];
        if (val === null || val === undefined) {
          if (!nullable) {
            throw new Error(
              `[ETL FK Error] ${relation}: baris "${row.id ?? row.userId ?? 'unknown'}" memiliki FK null pada kolom non-nullable "${fkField}".`
            );
          }
          continue;
        }
        fkVerifiedCount++;
        if (!parentKeys.has(String(val))) {
          throw new Error(
            `[ETL FK Error] ${relation}: orphan child "${row.id ?? row.userId ?? 'unknown'}" mereferensikan parent "${val}" yang tidak ada di PostgreSQL.`
          );
        }
      }
    };

    // 1–6: Level 2 User & Admin Dependents
    assertParentExists('sessions.user_id -> users.id', mapped.sessions, 'userId', dbUsers);
    assertParentExists('email_verification_tokens.user_id -> users.id', mapped.emailVerificationTokens, 'userId', dbUsers);
    assertParentExists('password_reset_tokens.user_id -> users.id', mapped.passwordResetTokens, 'userId', dbUsers);
    assertParentExists('admin_invitations.invited_by_user_id -> users.id', mapped.adminInvitations, 'invitedByUserId', dbUsers, true);
    assertParentExists('audit_logs.user_id -> users.id', mapped.auditLogs, 'userId', dbUsers, true);
    assertParentExists('audit_logs.actor_id -> users.id', mapped.auditLogs, 'actorId', dbUsers, true);

    // 7–10: Profiles, Wallets, Coin Transactions, Modules
    assertParentExists('capybara_profiles.user_id -> users.id', mapped.capybaraProfiles, 'userId', dbUsers);
    assertParentExists('coin_wallets.user_id -> users.id', mapped.coinWallets, 'userId', dbUsers);
    assertParentExists('coin_transactions.user_id -> users.id', mapped.coinTransactions, 'userId', dbUsers);
    assertParentExists('modules.learning_path_id -> learning_paths.id', mapped.modules, 'learningPathId', dbLearningPaths);

    // 11–14: Lessons, Lesson Blocks, Challenges
    assertParentExists('lessons.module_id -> modules.id', mapped.lessons, 'moduleId', dbModules);
    assertParentExists('lesson_blocks.lesson_id -> lessons.id', mapped.lessonBlocks, 'lessonId', dbLessons);
    assertParentExists('challenges.lesson_id -> lessons.id', mapped.challenges, 'lessonId', dbLessons, true);
    assertParentExists('challenges.module_id -> modules.id', mapped.challenges, 'moduleId', dbModules, true);

    // 15–16: Challenge Options & Secret Challenge Answers
    assertParentExists('challenge_options.challenge_id -> challenges.id', mapped.challengeOptions, 'challengeId', dbChallenges);
    assertParentExists('challenge_answers.challenge_id -> challenges.id', mapped.challengeAnswers, 'challengeId', dbChallenges);

    // 17–23: User Accessories, Equipped Accessories, Badges, Drafts
    assertParentExists('user_accessories.user_id -> users.id', mapped.userAccessories, 'userId', dbUsers);
    assertParentExists('user_accessories.accessory_id -> accessory_catalog.id', mapped.userAccessories, 'accessoryId', dbAccessories);
    assertParentExists('equipped_accessories.user_id -> users.id', mapped.equippedAccessories, 'userId', dbUsers);
    assertParentExists('equipped_accessories.accessory_id -> accessory_catalog.id', mapped.equippedAccessories, 'accessoryId', dbAccessories);
    assertParentExists('user_badges.user_id -> users.id', mapped.userBadges, 'userId', dbUsers);
    assertParentExists('user_badges.badge_code -> achievement_badges.code', mapped.userBadges, 'badgeCode', dbBadges);
    assertParentExists('playground_drafts.user_id -> users.id', mapped.playgroundDrafts, 'userId', dbUsers);

    // 24–30: Progress, Submissions, Quiz Attempts, Playground Progress (note: playground_progress.challenge_id intentionally has no DB FK in schema.ts)
    assertParentExists('lesson_progress.user_id -> users.id', mapped.lessonProgress, 'userId', dbUsers);
    assertParentExists('lesson_progress.lesson_id -> lessons.id', mapped.lessonProgress, 'lessonId', dbLessons);
    assertParentExists('submissions.user_id -> users.id', mapped.submissions, 'userId', dbUsers);
    assertParentExists('submissions.challenge_id -> challenges.id', mapped.submissions, 'challengeId', dbChallenges);
    assertParentExists('quiz_attempts.user_id -> users.id', mapped.quizAttempts, 'userId', dbUsers);
    assertParentExists('quiz_attempts.module_id -> modules.id', mapped.quizAttempts, 'moduleId', dbModules);
    assertParentExists('playground_progress.user_id -> users.id', mapped.playgroundProgress, 'userId', dbUsers);

    if (fkRelationsVerified !== 30) {
      throw new Error(
        `[ETL FK Error] Pemeriksaan pasca-insert wajib mencakup seluruh 30 relasi FK (terverifikasi: ${fkRelationsVerified}).`
      );
    }

    // Final mid-transaction check immediately prior to commit
    if (onBeforeCommitCheck) {
      onBeforeCommitCheck();
    }

    return {
      status: 'COMMITTED',
      endpointFingerprint,
      sslRejectUnauthorized: true,
      batchSize,
      totalTablesProcessed: ETL_LOAD_PLAN.length,
      totalSourceRecords,
      totalInsertedRecords,
      totalIdempotentSkipped,
      totalFinalPgRecords,
      fkRelationsVerified,
      fkVerifiedCount,
      tableSummaries,
    };
  });
}

/**
 * Main CLI execution entry point
 */
export async function runEtl(overrideArgs?: string[]) {
  const args = overrideArgs || process.argv.slice(2);
  const isLoadRequested = args.includes('--mode=load') || args.includes('-m=load');
  const excludeSessions = args.includes('--exclude-sessions');

  console.log('===============================================================');
  console.log(' CODEPATH ETL JSON TO POSTGRESQL MIGRATION PIPELINE');
  console.log(` Mode: ${isLoadRequested ? 'LOAD (STRICT GATEKEEPER)' : 'DRY-RUN (DEFAULT / AUDIT ONLY)'}`);
  if (excludeSessions) {
    console.log(' Policy: EXCLUDE SESSIONS (sessions lama dilewati secara sengaja)');
  }
  console.log('===============================================================\n');

  const DATA_PATH = path.resolve(process.cwd(), 'data', 'database.json');

  if (!fs.existsSync(DATA_PATH)) {
    console.error(`[Error] File sumber tidak ditemukan di: ${DATA_PATH}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(DATA_PATH, 'utf-8');
  const sourceSha256 = crypto.createHash('sha256').update(Buffer.from(raw, 'utf-8')).digest('hex');
  const parsedJson: DatabaseSchema = JSON.parse(raw);

  console.log(`[ETL] Membaca data sumber dari: ${DATA_PATH}`);
  console.log(`[ETL] SHA-256 Sumber: ${sourceSha256}`);
  const { mapped, report } = mapAndValidateJsonData(parsedJson, { excludeSessions });

  console.log('\n--- RINGKASAN VALIDASI PER TABEL (27 TABEL) ---');
  console.table(
    Object.values(report.tableResults).map((t) => ({
      Tabel: t.table,
      'Jml Sumber': t.sourceCount,
      'Jml Valid': t.validCount,
      'Jml Error': t.errorCount,
      'Jml Warning': t.warnings.length,
      Status: t.errorCount === 0 ? 'OK' : 'ERROR',
    }))
  );

  console.log('\n--- RINGKASAN VALIDASI FOREIGN KEY (RELASI REFERENSIAL: 30 FK) ---');
  console.table(
    report.fkResults.map((fk) => ({
      Relasi: fk.relation,
      'Tested Rows': fk.totalTested,
      'Valid FK': fk.validCount,
      'Broken FK': fk.brokenCount,
      Status: fk.totalTested === 0 ? 'N/A (EMPTY)' : fk.brokenCount === 0 ? 'PASS' : 'FAIL',
    }))
  );

  console.log('\n===============================================================');
  console.log(` STATUS ETL KESELURUHAN: ${report.overallStatus === 'PASS' ? 'LULUS (PASS)' : 'GAGAL (FAIL)'}`);
  console.log(` Total Record Sumber : ${report.summary.totalSourceRecords}`);
  console.log(` Total Record Valid  : ${report.summary.totalValidRecords}`);
  if (report.summary.excludedSessionsCount > 0) {
    console.log(` Sessions Dilewati   : ${report.summary.excludedSessionsCount} (kebijakan excludeSessions)`);
  }
  console.log(` Total Record Error  : ${report.summary.totalErrorRecords}`);
  console.log(` Total Warnings      : ${report.summary.totalWarnings}`);
  console.log(` Total FK Diuji (30) : ${report.summary.totalFkTested}`);
  console.log(` Total Broken FK     : ${report.summary.totalBrokenFk}`);
  console.log(
    ` Coin Reconciliation : ${report.coinReconciliation.status} (${report.coinReconciliation.checkedUsers} user diperiksa, ${report.summary.totalCoinMismatches} mismatch)`
  );
  console.log('===============================================================\n');

  if (report.overallStatus !== 'PASS') {
    console.error('[ETL Gagal] Ditemukan anomali validasi data pada sumber JSON.');
    process.exit(1);
  }

  // Gatekeeper: LOAD MODE IS STRICTLY BLOCKED ON THIS PHASE
  if (isLoadRequested) {
    console.error('---------------------------------------------------------------');
    console.error(' [GATEKEEPER SECURITY ALERT] MODE LOAD DITOLAK (ACCESS DENIED)');
    console.error(' Sesuai mandat keamanan, eksekusi INSERT / migrasi ke PostgreSQL fisik');
    console.error(' DITOLAK KARENA IZIN BELUM DIBERIKAN.');
    console.error(' Tidak ada koneksi PostgreSQL atau operasi INSERT yang dijalankan.');
    console.error(' Pipeline dihentikan dengan status penolakan aman (exit code 1).');
    console.error('---------------------------------------------------------------');
    process.exitCode = 1;
    if (!overrideArgs && process.argv[1] && process.argv[1].endsWith('migrate-json-to-pg.ts')) {
      process.exit(1);
    }
    return { blocked: true, status: 'BLOCKED', mapped, report };
  }

  console.log('[DRY-RUN Selesai] Seluruh data valid dan siap untuk proses loading saat disetujui.');
  return { blocked: false, status: 'PASS', mapped, report };
}

// Auto-run when executed directly via CLI
if (process.argv[1] && process.argv[1].endsWith('migrate-json-to-pg.ts')) {
  runEtl().catch((err) => {
    console.error('[Fatal Error] Gagal menjalankan pipeline ETL:', err);
    process.exit(1);
  });
}
