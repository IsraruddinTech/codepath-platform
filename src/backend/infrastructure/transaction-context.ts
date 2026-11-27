export type TransactionContractName =
  | 'CHALLENGE_EVALUATION'
  | 'QUIZ_EVALUATION'
  | 'COIN_AWARD_IDEMPOTENT'
  | 'SHOP_PURCHASE_ATOMIC'
  | 'EMAIL_VERIFICATION_SINGLE_USE'
  | 'PASSWORD_RESET_SINGLE_USE'
  | 'ADMIN_INVITATION_ACCEPTANCE'
  | 'SUPER_ADMIN_PROTECTION';

export type TransactionIsolationLevel = 'READ COMMITTED' | 'REPEATABLE READ' | 'SERIALIZABLE';

export interface TransactionContext {
  readonly driver: 'json' | 'postgres';
  readonly contract?: TransactionContractName;
  readonly startedAt: string;
}

export interface TransactionContractSpec {
  readonly name: TransactionContractName;
  readonly isolationLevel: TransactionIsolationLevel;
  readonly tablesTouched: readonly string[];
  readonly concurrencyGuard: string;
  readonly atomicInvariants: readonly string[];
}

/**
 * Contract specification for Phase 6.3 PostgreSQL transactional implementation.
 * Phase 6.2 executes business logic through RepositoryUnitOfWork without touching PostgreSQL.
 */
export const PHASE_6_3_TRANSACTION_CONTRACTS: Record<
  TransactionContractName,
  TransactionContractSpec
> = {
  CHALLENGE_EVALUATION: {
    name: 'CHALLENGE_EVALUATION',
    isolationLevel: 'READ COMMITTED',
    tablesTouched: ['submissions', 'coin_transactions', 'coin_wallets', 'lesson_progress'],
    concurrencyGuard:
      'coin_transactions.idempotency_key UNIQUE (ON CONFLICT DO NOTHING) + lesson_progress (user_id, lesson_id) monotonic upsert',
    atomicInvariants: [
      'Submission insertion, first-time coin reward, and lesson completion update commit or roll back together.',
      'Duplicate parallel challenge submissions cannot double-award reward:quiz:<challengeId>:<userId>.',
    ],
  },
  QUIZ_EVALUATION: {
    name: 'QUIZ_EVALUATION',
    isolationLevel: 'READ COMMITTED',
    tablesTouched: [
      'submissions',
      'quiz_attempts',
      'coin_transactions',
      'coin_wallets',
      'user_badges',
    ],
    concurrencyGuard:
      'coin_transactions.idempotency_key UNIQUE + user_badges (user_id, badge_code) ON CONFLICT DO NOTHING',
    atomicInvariants: [
      'Per-question submissions, quiz attempt score, first-time module bonus, and badge unlocks share one transaction boundary.',
      'Duplicate quiz retakes never double-award reward:module:<moduleId>:<userId> or duplicate badges.',
    ],
  },
  COIN_AWARD_IDEMPOTENT: {
    name: 'COIN_AWARD_IDEMPOTENT',
    isolationLevel: 'READ COMMITTED',
    tablesTouched: ['coin_wallets', 'coin_transactions'],
    concurrencyGuard:
      'INSERT INTO coin_transactions ... ON CONFLICT (idempotency_key) DO NOTHING RETURNING id before crediting wallet',
    atomicInvariants: [
      'Wallet balance increments if and only if ledger insertion succeeds.',
      'balance_after matches updated coin_wallets.balance with CHECK (>= 0).',
    ],
  },
  SHOP_PURCHASE_ATOMIC: {
    name: 'SHOP_PURCHASE_ATOMIC',
    isolationLevel: 'READ COMMITTED',
    tablesTouched: ['accessory_catalog', 'coin_wallets', 'user_accessories', 'coin_transactions'],
    concurrencyGuard:
      'Conditional UPDATE coin_wallets SET balance = balance - $price WHERE user_id = $uid AND balance >= $price + INSERT user_accessories (user_id, accessory_id) UNIQUE',
    atomicInvariants: [
      'Concurrent purchase requests for the same item or exceeding wallet balance roll back cleanly with zero negative balance and zero double-debit.',
    ],
  },
  EMAIL_VERIFICATION_SINGLE_USE: {
    name: 'EMAIL_VERIFICATION_SINGLE_USE',
    isolationLevel: 'READ COMMITTED',
    tablesTouched: ['email_verification_tokens', 'users', 'audit_logs'],
    concurrencyGuard:
      'Atomic conditional UPDATE email_verification_tokens SET used = true, used_at = NOW() WHERE token_hash = $h AND used = false AND expires_at > NOW() RETURNING *',
    atomicInvariants: [
      'Single-use token cannot be consumed concurrently; idempotent response preserved if user is already verified.',
    ],
  },
  PASSWORD_RESET_SINGLE_USE: {
    name: 'PASSWORD_RESET_SINGLE_USE',
    isolationLevel: 'READ COMMITTED',
    tablesTouched: ['password_reset_tokens', 'users', 'sessions', 'audit_logs'],
    concurrencyGuard:
      'Atomic conditional UPDATE password_reset_tokens SET used = true, used_at = NOW() WHERE token_hash = $h AND used = false AND expires_at > NOW() RETURNING *',
    atomicInvariants: [
      'Password update, token consumption, active session invalidation, and PASSWORD_RESET audit log commit atomically.',
    ],
  },
  ADMIN_INVITATION_ACCEPTANCE: {
    name: 'ADMIN_INVITATION_ACCEPTANCE',
    isolationLevel: 'READ COMMITTED',
    tablesTouched: ['admin_invitations', 'users', 'sessions', 'audit_logs'],
    concurrencyGuard:
      'Atomic UPDATE admin_invitations SET status = \'ACCEPTED\', accepted_at = NOW() WHERE id = $id AND status = \'PENDING\' AND expires_at > NOW()',
    atomicInvariants: [
      'Invitation cannot be accepted twice concurrently; role assignment and acceptance log stay consistent.',
    ],
  },
  SUPER_ADMIN_PROTECTION: {
    name: 'SUPER_ADMIN_PROTECTION',
    isolationLevel: 'REPEATABLE READ',
    tablesTouched: ['users', 'sessions', 'audit_logs'],
    concurrencyGuard:
      'SELECT id FROM users WHERE role = \'SUPER_ADMIN\' AND status = \'ACTIVE\' FOR UPDATE before deactivation or demotion',
    atomicInvariants: [
      'Prevents concurrent deactivation/demotion of the last remaining active SUPER_ADMIN in the system.',
    ],
  },
};
