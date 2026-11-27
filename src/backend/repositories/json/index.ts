import { getActiveDatabase, isSourceFrozen, SourceFrozenError, type Database } from '../../db';
import type { TransactionContractName } from '../../infrastructure/transaction-context';
import type { RepositoryBundle } from '../interfaces';
import { JsonAuditRepository } from './audit.repository';
import { JsonBackupRepository } from './backup.repository';
import { JsonChallengeRepository } from './challenge.repository';
import { JsonCompanionRepository } from './companion.repository';
import { JsonCurriculumRepository } from './curriculum.repository';
import { JsonProgressRepository } from './progress.repository';
import { JsonRateLimitRepository } from './rate-limit.repository';
import { JsonSessionRepository } from './session.repository';
import { JsonTokenRepository } from './token.repository';
import { JsonUserRepository } from './user.repository';

export {
  JsonUserRepository,
  JsonSessionRepository,
  JsonTokenRepository,
  JsonCurriculumRepository,
  JsonChallengeRepository,
  JsonProgressRepository,
  JsonCompanionRepository,
  JsonAuditRepository,
  JsonBackupRepository,
  JsonRateLimitRepository,
};

export function createJsonRepositoryBundle(
  getDb: () => Database = getActiveDatabase
): RepositoryBundle {
  const bundle: RepositoryBundle = {
    driver: 'json',
    users: new JsonUserRepository(getDb),
    sessions: new JsonSessionRepository(getDb),
    tokens: new JsonTokenRepository(getDb),
    curriculum: new JsonCurriculumRepository(getDb),
    challenges: new JsonChallengeRepository(getDb),
    progress: new JsonProgressRepository(getDb),
    companion: new JsonCompanionRepository(getDb),
    audit: new JsonAuditRepository(getDb),
    backup: new JsonBackupRepository(getDb),
    rateLimits: new JsonRateLimitRepository(getDb),

    async runInTransaction<T>(
      _contract: TransactionContractName,
      work: (repos: RepositoryBundle) => Promise<T>
    ): Promise<T> {
      if (isSourceFrozen()) {
        throw new SourceFrozenError();
      }
      return work(bundle);
    },
  };

  return bundle;
}
