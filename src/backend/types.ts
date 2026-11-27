export type Role = 'STUDENT' | 'ADMIN' | 'SUPER_ADMIN';
export type ContentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ChallengeType =
  | 'MULTIPLE_CHOICE'
  | 'TRUE_FALSE'
  | 'PREDICT_OUTPUT'
  | 'FILL_IN_BLANK'
  | 'FIND_ERROR'
  | 'CODING_CHALLENGE';

export type ChallengeDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type SubmissionStatus = 'ACCEPTED' | 'INCORRECT' | 'ERROR';
export type LessonProgressStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export type BlockType =
  | 'heading'
  | 'paragraph'
  | 'bullet_list'
  | 'ordered_list'
  | 'code'
  | 'callout'
  | 'summary'
  | 'image'
  | 'link';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  status?: 'ACTIVE' | 'INACTIVE';
  emailVerified?: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PasswordResetToken {
  id: string;
  userId: string;
  userEmail: string;
  tokenHash: string;
  expiresAt: string;
  used: boolean;
  usedAt?: string;
  createdAt: string;
}

export interface EmailVerificationToken {
  id: string;
  userId: string;
  userEmail: string;
  tokenHash: string;
  expiresAt: string;
  used: boolean;
  usedAt?: string;
  createdAt: string;
}

export interface DatabaseBackupMetadata {
  id: string;
  filename: string;
  timestamp: string;
  checksum: string;
  sizeBytes: number;
  recordCounts: {
    users: number;
    learningPaths: number;
    modules: number;
    lessons: number;
    challenges: number;
    submissions: number;
    progress: number;
    accessories: number;
    transactions: number;
    adminInvitations: number;
  };
  triggeredBy: 'MANUAL' | 'SCHEDULED' | 'PRE_RESTORE' | 'CLI';
  status: 'SUCCESS' | 'FAILED';
  error?: string;
}

export interface AdminInvitation {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
  tokenHash: string;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  invitedByUserId: string;
  invitedByName?: string;
  invitedByEmail?: string;
  expiresAt: string;
  acceptedAt?: string;
  revokedAt?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId?: string;
  userEmail?: string;
  actorId?: string;
  actorEmail?: string;
  targetEmail?: string;
  action: string;
  details: string | Record<string, any>;
  ip?: string;
  createdAt: string;
}

export interface Session {
  id: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

export interface LearningPath {
  id: string;
  title: string;
  slug: string;
  description: string;
  language: string;
  level: string;
  orderIndex: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Module {
  id: string;
  learningPathId: string;
  title: string;
  description: string;
  orderIndex: number;
  status: ContentStatus;
  passingScore?: number; // e.g. 70
  createdAt: string;
  updatedAt: string;
}

export interface LessonBlock {
  id: string;
  lessonId: string;
  type: BlockType;
  content: {
    level?: number;
    text?: string;
    items?: string[];
    code?: string;
    language?: string;
    caption?: string;
    calloutType?: 'info' | 'warning' | 'tip' | 'danger';
    url?: string;
    alt?: string;
    title?: string;
  };
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  slug: string;
  summary: string;
  objectives: string[];
  estimatedMinutes: number;
  orderIndex: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface ChallengeOption {
  id: string;
  challengeId: string;
  optionText: string;
  orderIndex: number;
}

export interface Challenge {
  id: string;
  lessonId?: string; // Optional if part of module question bank
  moduleId?: string; // If tied to module quiz bank
  title: string;
  instructions: string;
  type: ChallengeType;
  starterCode?: string;
  difficulty: ChallengeDifficulty;
  points: number;
  orderIndex: number;
  published: boolean;
  options?: ChallengeOption[];
  createdAt: string;
  updatedAt: string;
}

export interface ChallengeAnswer {
  id: string;
  challengeId: string;
  correctAnswer: string;
  explanation: string;
  evaluationConfig?: {
    caseSensitive?: boolean;
    trimWhitespace?: boolean;
    acceptedAlternatives?: string[];
  };
  updatedAt: string;
}

export interface Submission {
  id: string;
  userId: string;
  challengeId: string;
  answer: string;
  status: SubmissionStatus;
  score: number;
  feedback: string;
  submittedAt: string;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  moduleId: string;
  totalQuestions: number;
  correctAnswersCount: number;
  scorePercentage: number;
  passed: boolean;
  answers: Array<{
    challengeId: string;
    studentAnswer: string;
    isCorrect: boolean;
    feedback: string;
    explanation?: string;
  }>;
  createdAt: string;
}

export interface LessonProgress {
  id: string;
  userId: string;
  lessonId: string;
  status: LessonProgressStatus;
  completedAt?: string;
  updatedAt: string;
}

export interface AchievementBadge {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  category: 'progress' | 'quiz' | 'milestone';
  requiredPoints?: number;
  requiredLessons?: number;
}

export interface UserBadge {
  id: string;
  userId: string;
  badgeCode: string;
  unlockedAt: string;
}

// ==========================================
// CAPYBARA COMPANION & COIN SHOP TYPES
// ==========================================

export type AccessorySlot = 'head' | 'eyewear' | 'outfit' | 'back' | 'hand' | 'skin';
export type AccessoryRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
export type CapybaraExpressionType = 'idle' | 'happy' | 'coding' | 'thinking' | 'reading';
export type AnimationPreference = 'active' | 'minimal' | 'reduced';

export interface CapybaraAppearanceSettings {
  furColor: string;
  snoutColor: string;
  bellyColor: string;
  earColor?: string;
  skinId?: string;
}

export interface CapybaraProfile {
  id: string;
  userId: string;
  name: string;
  appearanceSettings: CapybaraAppearanceSettings;
  defaultExpression: CapybaraExpressionType;
  animationPreference: AnimationPreference;
  level?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CoinWallet {
  userId: string;
  balance: number;
  updatedAt: string;
}

export type CoinTransactionType =
  | 'WELCOME_BONUS'
  | 'EARN_QUIZ'
  | 'EARN_MODULE'
  | 'EARN_CHALLENGE'
  | 'EARN_PLAYGROUND'
  | 'BUY_ACCESSORY'
  | 'ADMIN_ADJUST';

export interface CoinTransaction {
  id: string;
  userId: string;
  transactionType: CoinTransactionType;
  amount: number;
  balanceAfter: number;
  sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground';
  sourceId: string;
  description: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface AccessoryItem {
  id: string;
  name: string;
  description: string;
  category: string;
  slot: AccessorySlot;
  price: number;
  assetReference: string;
  rarity: AccessoryRarity;
  isActive: boolean;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserAccessory {
  id: string;
  userId: string;
  accessoryId: string;
  purchasedAt: string;
  item?: AccessoryItem;
}

export interface EquippedAccessory {
  id: string;
  userId: string;
  slot: AccessorySlot;
  accessoryId: string;
  updatedAt: string;
  item?: AccessoryItem;
}

export interface RewardConfig {
  quizCorrectFirstTime: number;
  moduleCompletionBonus: number;
  codingChallengeBonus: number;
  welcomeBonus: number;
  updatedAt: string;
}

export interface PlaygroundProgress {
  id: string;
  userId: string;
  challengeId: string;
  code: string;
  completedAt: string;
}

export interface PlaygroundDraft {
  id: string;
  userId: string;
  key: string;
  code: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  users: User[];
  sessions: Session[];
  learningPaths: LearningPath[];
  modules: Module[];
  lessons: Lesson[];
  lessonBlocks: LessonBlock[];
  challenges: Challenge[];
  challengeOptions: ChallengeOption[];
  challengeAnswers: ChallengeAnswer[];
  submissions: Submission[];
  quizAttempts: QuizAttempt[];
  lessonProgress: LessonProgress[];
  userBadges: UserBadge[];
  capybaraProfiles: CapybaraProfile[];
  coinWallets: CoinWallet[];
  coinTransactions: CoinTransaction[];
  accessoryCatalog: AccessoryItem[];
  userAccessories: UserAccessory[];
  equippedAccessories: EquippedAccessory[];
  rewardConfig: RewardConfig;
  playgroundProgress?: PlaygroundProgress[];
  playgroundDrafts?: PlaygroundDraft[];
  adminInvitations?: AdminInvitation[];
  auditLogs?: AuditLog[];
  passwordResetTokens?: PasswordResetToken[];
  emailVerificationTokens?: EmailVerificationToken[];
}

