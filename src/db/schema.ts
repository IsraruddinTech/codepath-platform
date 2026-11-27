import {
  pgTable,
  pgEnum,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// ============================================================================
// 16 POSTGRESQL ENUMS (Strictly Validated against types.ts & database.json)
// ============================================================================

export const userRoleEnum = pgEnum('user_role', ['STUDENT', 'ADMIN', 'SUPER_ADMIN']);
export const userStatusEnum = pgEnum('user_status', ['ACTIVE', 'INACTIVE']);
export const contentStatusEnum = pgEnum('content_status', ['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export const challengeTypeEnum = pgEnum('challenge_type', [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'PREDICT_OUTPUT',
  'FILL_IN_BLANK',
  'FIND_ERROR',
  'CODING_CHALLENGE',
]);
export const challengeDifficultyEnum = pgEnum('challenge_difficulty', ['EASY', 'MEDIUM', 'HARD']);
export const submissionStatusEnum = pgEnum('submission_status', ['ACCEPTED', 'INCORRECT', 'ERROR']);
export const lessonProgressStatusEnum = pgEnum('lesson_progress_status', [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
]);
export const blockTypeEnum = pgEnum('block_type', [
  'heading',
  'paragraph',
  'bullet_list',
  'ordered_list',
  'code',
  'callout',
  'summary',
  'image',
  'link',
]);
export const invitationStatusEnum = pgEnum('invitation_status', [
  'PENDING',
  'ACCEPTED',
  'REVOKED',
  'EXPIRED',
]);
export const badgeCategoryEnum = pgEnum('badge_category', ['progress', 'quiz', 'milestone']);
export const accessorySlotEnum = pgEnum('accessory_slot', [
  'head',
  'eyewear',
  'outfit',
  'back',
  'hand',
  'skin',
]);
export const accessoryRarityEnum = pgEnum('accessory_rarity', [
  'COMMON',
  'RARE',
  'EPIC',
  'LEGENDARY',
]);
export const capybaraExpressionEnum = pgEnum('capybara_expression', [
  'idle',
  'happy',
  'coding',
  'thinking',
  'reading',
]);
export const animationPreferenceEnum = pgEnum('animation_preference', [
  'active',
  'minimal',
  'reduced',
]);
export const coinTransactionTypeEnum = pgEnum('coin_transaction_type', [
  'WELCOME_BONUS',
  'EARN_QUIZ',
  'EARN_MODULE',
  'EARN_CHALLENGE',
  'EARN_PLAYGROUND',
  'BUY_ACCESSORY',
  'ADMIN_ADJUST',
]);
export const coinSourceTypeEnum = pgEnum('coin_source_type', [
  'challenge',
  'module',
  'shop',
  'admin',
  'welcome',
  'playground',
]);

// ============================================================================
// LEVEL 1: ROOT / INDEPENDENT ENTITIES (5 TABLES)
// ============================================================================

// 1. users
export const users = pgTable(
  'users',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    email: varchar('email', { length: 255 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    role: userRoleEnum('role').default('STUDENT').notNull(),
    status: userStatusEnum('status').default('ACTIVE').notNull(),
    avatarUrl: text('avatar_url'),
    emailVerified: boolean('email_verified').default(false).notNull(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_users_lower_email').on(sql`LOWER(TRIM(${table.email}))`),
    index('idx_users_role').on(table.role),
  ]
);

// 2. learning_paths
export const learningPaths = pgTable(
  'learning_paths',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 128 }).notNull().unique(),
    description: text('description').notNull(),
    language: varchar('language', { length: 64 }).notNull(),
    level: varchar('level', { length: 64 }).notNull(),
    orderIndex: integer('order_index').default(1).notNull(),
    status: contentStatusEnum('status').default('DRAFT').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_lp_order').on(table.orderIndex)]
);

// 3. achievement_badges (Master catalog seeded from BADGES_CATALOG)
export const achievementBadges = pgTable('achievement_badges', {
  code: varchar('code', { length: 64 }).primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description').notNull(),
  icon: varchar('icon', { length: 64 }).notNull(),
  category: badgeCategoryEnum('category').notNull(),
  requiredPoints: integer('required_points'),
  requiredLessons: integer('required_lessons'),
});

// 4. accessory_catalog
export const accessoryCatalog = pgTable(
  'accessory_catalog',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    name: varchar('name', { length: 100 }).notNull(),
    description: text('description').notNull(),
    category: varchar('category', { length: 64 }).notNull(),
    slot: accessorySlotEnum('slot').notNull(),
    price: integer('price').default(0).notNull(),
    assetReference: varchar('asset_reference', { length: 128 }).notNull(),
    rarity: accessoryRarityEnum('rarity').default('COMMON').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    orderIndex: integer('order_index').default(1).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_acc_slot').on(table.slot),
    check('chk_acc_price_non_negative', sql`${table.price} >= 0`),
  ]
);

// 5. reward_configs (Singleton configuration)
export const rewardConfigs = pgTable('reward_configs', {
  id: varchar('id', { length: 32 }).primaryKey().default('default'),
  quizCorrectFirstTime: integer('quiz_correct_first_time').default(5).notNull(),
  moduleCompletionBonus: integer('module_completion_bonus').default(20).notNull(),
  codingChallengeBonus: integer('coding_challenge_bonus').default(10).notNull(),
  welcomeBonus: integer('welcome_bonus').default(50).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ============================================================================
// LEVEL 2: USER DEPENDENTS & MODULE TREE (8 TABLES)
// ============================================================================

// 6. sessions
export const sessions = pgTable(
  'sessions',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_sessions_user_id').on(table.userId),
    index('idx_sessions_expires_at').on(table.expiresAt),
  ]
);

// 7. email_verification_tokens
export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userEmail: varchar('user_email', { length: 255 }).notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    used: boolean('used').default(false).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_evt_user_id').on(table.userId)]
);

// 8. password_reset_tokens
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userEmail: varchar('user_email', { length: 255 }).notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    used: boolean('used').default(false).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_prt_user_id').on(table.userId)]
);

// 9. admin_invitations
export const adminInvitations = pgTable(
  'admin_invitations',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    role: userRoleEnum('role').default('ADMIN').notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull().unique(),
    status: invitationStatusEnum('status').default('PENDING').notNull(),
    invitedByUserId: varchar('invited_by_user_id', { length: 64 }).references(() => users.id, {
      onDelete: 'set null',
    }),
    invitedByName: varchar('invited_by_name', { length: 255 }),
    invitedByEmail: varchar('invited_by_email', { length: 255 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_inv_status').on(table.status),
    uniqueIndex('uq_admin_invitations_pending_email')
      .on(sql`LOWER(TRIM(${table.email}))`)
      .where(sql`${table.status} = 'PENDING'`),
  ]
);

// 10. audit_logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 }).references(() => users.id, { onDelete: 'set null' }),
    userEmail: varchar('user_email', { length: 255 }),
    actorId: varchar('actor_id', { length: 64 }).references(() => users.id, { onDelete: 'set null' }),
    actorEmail: varchar('actor_email', { length: 255 }),
    targetEmail: varchar('target_email', { length: 255 }),
    action: varchar('action', { length: 100 }).notNull(),
    details: jsonb('details').notNull(),
    ip: varchar('ip', { length: 45 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_audit_user_id').on(table.userId),
    index('idx_audit_action').on(table.action),
    index('idx_audit_created_at').on(table.createdAt),
  ]
);

// 11. capybara_profiles
export const capybaraProfiles = pgTable('capybara_profiles', {
  id: varchar('id', { length: 64 }).primaryKey(),
  userId: varchar('user_id', { length: 64 })
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).default('Rara').notNull(),
  appearanceSettings: jsonb('appearance_settings').notNull(),
  defaultExpression: capybaraExpressionEnum('default_expression').default('idle').notNull(),
  animationPreference: animationPreferenceEnum('animation_preference').default('active').notNull(),
  level: integer('level').default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 12. coin_wallets
export const coinWallets = pgTable(
  'coin_wallets',
  {
    userId: varchar('user_id', { length: 64 })
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    balance: integer('balance').default(50).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [check('chk_coin_wallet_balance_non_negative', sql`${table.balance} >= 0`)]
);

// 13. modules
export const modules = pgTable(
  'modules',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    learningPathId: varchar('learning_path_id', { length: 64 })
      .notNull()
      .references(() => learningPaths.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description').notNull(),
    orderIndex: integer('order_index').default(1).notNull(),
    status: contentStatusEnum('status').default('DRAFT').notNull(),
    passingScore: integer('passing_score').default(70),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_modules_path_id').on(table.learningPathId),
    index('idx_modules_order').on(table.orderIndex),
  ]
);

// ============================================================================
// LEVEL 3: LESSONS & USER ASSETS (6 TABLES)
// ============================================================================

// 14. lessons
export const lessons = pgTable(
  'lessons',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    moduleId: varchar('module_id', { length: 64 })
      .notNull()
      .references(() => modules.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 128 }).notNull(),
    summary: text('summary').notNull(),
    objectives: jsonb('objectives').default(sql`'[]'::jsonb`).notNull(),
    estimatedMinutes: integer('estimated_minutes').default(10).notNull(),
    orderIndex: integer('order_index').default(1).notNull(),
    status: contentStatusEnum('status').default('DRAFT').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('uq_lesson_module_slug').on(table.moduleId, table.slug),
    index('idx_lessons_module_id').on(table.moduleId),
    index('idx_lessons_order').on(table.orderIndex),
  ]
);

// 15. coin_transactions
export const coinTransactions = pgTable(
  'coin_transactions',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    transactionType: coinTransactionTypeEnum('transaction_type').notNull(),
    amount: integer('amount').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    sourceType: coinSourceTypeEnum('source_type').notNull(),
    sourceId: varchar('source_id', { length: 100 }).notNull(),
    description: text('description').notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 150 }).unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_ctx_user_id').on(table.userId),
    index('idx_ctx_created_at').on(table.createdAt),
    check('chk_coin_tx_balance_after_non_negative', sql`${table.balanceAfter} >= 0`),
  ]
);

// 16. user_accessories
export const userAccessories = pgTable(
  'user_accessories',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessoryId: varchar('accessory_id', { length: 64 })
      .notNull()
      .references(() => accessoryCatalog.id, { onDelete: 'cascade' }),
    purchasedAt: timestamp('purchased_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_accessory').on(table.userId, table.accessoryId),
    index('idx_uacc_user_id').on(table.userId),
  ]
);

// 17. equipped_accessories
export const equippedAccessories = pgTable(
  'equipped_accessories',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    slot: accessorySlotEnum('slot').notNull(),
    accessoryId: varchar('accessory_id', { length: 64 })
      .notNull()
      .references(() => accessoryCatalog.id, { onDelete: 'cascade' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_equipped_slot').on(table.userId, table.slot),
    index('idx_eq_user_id').on(table.userId),
  ]
);

// 18. user_badges
export const userBadges = pgTable(
  'user_badges',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeCode: varchar('badge_code', { length: 64 })
      .notNull()
      .references(() => achievementBadges.code, { onDelete: 'cascade' }),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_badge').on(table.userId, table.badgeCode),
    index('idx_ub_user_id').on(table.userId),
  ]
);

// 19. playground_drafts
export const playgroundDrafts = pgTable(
  'playground_drafts',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    draftKey: varchar('draft_key', { length: 128 }).notNull(),
    code: text('code').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_draft_key').on(table.userId, table.draftKey),
    index('idx_pg_drafts_user').on(table.userId),
  ]
);

// ============================================================================
// LEVEL 4: BLOCKS & CHALLENGES (2 TABLES)
// ============================================================================

// 20. lesson_blocks
export const lessonBlocks = pgTable(
  'lesson_blocks',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    lessonId: varchar('lesson_id', { length: 64 })
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    type: blockTypeEnum('type').notNull(),
    content: jsonb('content').notNull(),
    orderIndex: integer('order_index').default(1).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_blocks_lesson_id').on(table.lessonId),
    index('idx_blocks_order').on(table.orderIndex),
  ]
);

// 21. challenges
export const challenges = pgTable(
  'challenges',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    lessonId: varchar('lesson_id', { length: 64 }).references(() => lessons.id, {
      onDelete: 'set null',
    }),
    moduleId: varchar('module_id', { length: 64 }).references(() => modules.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 255 }).notNull(),
    instructions: text('instructions').notNull(),
    type: challengeTypeEnum('type').notNull(),
    starterCode: text('starter_code'),
    difficulty: challengeDifficultyEnum('difficulty').default('EASY').notNull(),
    points: integer('points').default(10).notNull(),
    orderIndex: integer('order_index').default(1).notNull(),
    published: boolean('published').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_ch_lesson_id').on(table.lessonId),
    index('idx_ch_module_id').on(table.moduleId),
    index('idx_ch_order').on(table.orderIndex),
  ]
);

// ============================================================================
// LEVEL 5: CHALLENGE COMPONENTS (2 TABLES)
// ============================================================================

// 22. challenge_options (Publik - Tanpa Kunci Jawaban)
export const challengeOptions = pgTable(
  'challenge_options',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    challengeId: varchar('challenge_id', { length: 64 })
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    optionText: text('option_text').notNull(),
    orderIndex: integer('order_index').default(1).notNull(),
  },
  (table) => [index('idx_ch_opt_challenge_id').on(table.challengeId)]
);

// 23. challenge_answers (Rahasia - Evaluasi Server-side Sahaja)
export const challengeAnswers = pgTable('challenge_answers', {
  id: varchar('id', { length: 64 }).primaryKey(),
  challengeId: varchar('challenge_id', { length: 64 })
    .notNull()
    .unique()
    .references(() => challenges.id, { onDelete: 'cascade' }),
  correctAnswer: text('correct_answer').notNull(),
  explanation: text('explanation'), // Nullable as audited
  evaluationConfig: jsonb('evaluation_config'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ============================================================================
// LEVEL 6: PROGRES & SUBMISI SISWA (4 TABLES)
// ============================================================================

// 24. lesson_progress
export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lessonId: varchar('lesson_id', { length: 64 })
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    status: lessonProgressStatusEnum('status').default('NOT_STARTED').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_lesson_progress').on(table.userId, table.lessonId),
    index('idx_lp_user_id').on(table.userId),
    index('idx_lp_lesson_id').on(table.lessonId),
  ]
);

// 25. submissions
export const submissions = pgTable(
  'submissions',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    challengeId: varchar('challenge_id', { length: 64 })
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    answer: text('answer').notNull(),
    status: submissionStatusEnum('status').notNull(),
    score: integer('score').default(0).notNull(),
    feedback: text('feedback').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_sub_user_challenge').on(table.userId, table.challengeId),
    index('idx_sub_submitted_at').on(table.submittedAt),
  ]
);

// 26. quiz_attempts
export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    moduleId: varchar('module_id', { length: 64 })
      .notNull()
      .references(() => modules.id, { onDelete: 'cascade' }),
    totalQuestions: integer('total_questions').notNull(),
    correctAnswersCount: integer('correct_answers_count').notNull(),
    scorePercentage: numeric('score_percentage', { precision: 5, scale: 2 }).notNull(),
    passed: boolean('passed').notNull(),
    answers: jsonb('answers').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_qa_user_module').on(table.userId, table.moduleId),
    index('idx_qa_created_at').on(table.createdAt),
  ]
);

// 27. playground_progress
export const playgroundProgress = pgTable(
  'playground_progress',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    challengeId: varchar('challenge_id', { length: 64 }).notNull(),
    code: text('code').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_pg_challenge').on(table.userId, table.challengeId),
    index('idx_pg_prog_user').on(table.userId),
  ]
);

// ============================================================================
// SECURITY & INFRASTRUCTURE TABLES (1 TABLE — Stage 4B.11)
// ============================================================================

// 28. auth_rate_limits
export const authRateLimits = pgTable(
  'auth_rate_limits',
  {
    rateKey: varchar('rate_key', { length: 128 }).primaryKey(),
    scope: varchar('scope', { length: 32 }).notNull(),
    attempts: integer('attempts').default(1).notNull(),
    windowResetAt: timestamp('window_reset_at', { withTimezone: true }).notNull(),
    blockedUntil: timestamp('blocked_until', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_auth_rate_limits_expires_at').on(table.expiresAt),
    index('idx_auth_rate_limits_scope_expires_at').on(table.scope, table.expiresAt),
    check(
      'chk_auth_rate_limits_scope',
      sql`${table.scope} IN ('login', 'forgot_password', 'resend_verification', 'login_ip', 'register_ip', 'reset_password_ip', 'token_validate_ip', 'accept_invitation_ip')`
    ),
    check('chk_auth_rate_limits_attempts_positive', sql`${table.attempts} >= 1`),
    check(
      'chk_auth_rate_limits_rate_key_format',
      sql`${table.rateKey} ~ '^(login|forgot_password|resend_verification|login_ip|register_ip|reset_password_ip|token_validate_ip|accept_invitation_ip):[0-9a-f]{64}$'`
    ),
  ]
);
