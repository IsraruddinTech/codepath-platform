import { getDb, type AppDatabase } from '../../../db';
import {
  PHASE_6_3_TRANSACTION_CONTRACTS,
  type TransactionContractName,
} from '../../infrastructure/transaction-context';
import type { RepositoryBundle } from '../interfaces';
import { PostgresAuditRepository } from './audit.repository';
import { PostgresBackupRepository } from './backup.repository';
import { PostgresChallengeRepository } from './challenge.repository';
import { PostgresCompanionRepository } from './companion.repository';
import { PostgresCurriculumRepository } from './curriculum.repository';
import { rethrowPgError, type PgExecutor } from './mappers';
import { PostgresProgressRepository } from './progress.repository';
import { PostgresRateLimitRepository } from './rate-limit.repository';
import { PostgresSessionRepository } from './session.repository';
import { PostgresTokenRepository } from './token.repository';
import { PostgresUserRepository } from './user.repository';

export {
  PostgresUserRepository,
  PostgresSessionRepository,
  PostgresTokenRepository,
  PostgresCurriculumRepository,
  PostgresChallengeRepository,
  PostgresProgressRepository,
  PostgresCompanionRepository,
  PostgresAuditRepository,
  PostgresBackupRepository,
  PostgresRateLimitRepository,
};

function mapIsolationLevel(
  level: (typeof PHASE_6_3_TRANSACTION_CONTRACTS)[TransactionContractName]['isolationLevel']
): 'read committed' | 'repeatable read' | 'serializable' {
  switch (level) {
    case 'REPEATABLE READ':
      return 'repeatable read';
    case 'SERIALIZABLE':
      return 'serializable';
    case 'READ COMMITTED':
    default:
      return 'read committed';
  }
}

export function createPostgresRepositoryBundle(
  executor: PgExecutor | (() => AppDatabase) = getDb,
  isInsideTransaction = false
): RepositoryBundle {
  const resolveExecutor = (): PgExecutor =>
    typeof executor === 'function' ? executor() : executor;

  const exec = resolveExecutor();

  return {
    driver: 'postgres',
    users: new PostgresUserRepository(exec),
    sessions: new PostgresSessionRepository(exec),
    tokens: new PostgresTokenRepository(exec),
    curriculum: new PostgresCurriculumRepository(exec),
    challenges: new PostgresChallengeRepository(exec),
    progress: new PostgresProgressRepository(exec),
    companion: new PostgresCompanionRepository(exec),
    audit: new PostgresAuditRepository(exec),
    backup: new PostgresBackupRepository(),
    rateLimits: new PostgresRateLimitRepository(exec),

    async runInTransaction<T>(
      contract: TransactionContractName,
      work: (repos: RepositoryBundle) => Promise<T>
    ): Promise<T> {
      const currentExec = resolveExecutor();
      const spec = PHASE_6_3_TRANSACTION_CONTRACTS[contract];
      const isolationLevel = mapIsolationLevel(spec.isolationLevel);

      try {
        if (isInsideTransaction) {
          // Drizzle translates nested tx.transaction into PostgreSQL SAVEPOINT;
          // isolationLevel cannot be changed once a transaction is active.
          return await currentExec.transaction(async (nestedTx) => {
            const txBundle = createPostgresRepositoryBundle(nestedTx, true);
            return await work(txBundle);
          });
        }

        return await currentExec.transaction(
          async (tx) => {
            const txBundle = createPostgresRepositoryBundle(tx, true);
            return await work(txBundle);
          },
          { isolationLevel }
        );
      } catch (err) {
        rethrowPgError(err);
      }
    },
  };
}
