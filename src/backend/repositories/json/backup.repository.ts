import type { Database } from '../../db';
import type { IBackupRepository } from '../interfaces';
import type { DatabaseBackupMetadata } from '../types';

export class JsonBackupRepository implements IBackupRepository {
  constructor(private readonly getDb: () => Database) {}

  async listBackups(): Promise<DatabaseBackupMetadata[]> {
    return this.getDb().listBackups();
  }

  async createBackup(
    triggeredBy: 'MANUAL' | 'SCHEDULED' | 'PRE_RESTORE' | 'CLI' = 'MANUAL',
    recordAudit = true
  ): Promise<DatabaseBackupMetadata> {
    return this.getDb().createBackup(triggeredBy, recordAudit);
  }

  async validateBackup(
    backupIdOrFilename: string
  ): Promise<{ valid: boolean; metadata?: DatabaseBackupMetadata; error?: string }> {
    return this.getDb().validateBackup(backupIdOrFilename);
  }

  async restoreBackup(
    backupIdOrFilename: string,
    restoredByEmail = 'admin@codepath.id'
  ): Promise<{
    success: boolean;
    safetyBackup?: DatabaseBackupMetadata;
    error?: string;
    restoredCounts?: Record<string, number>;
  }> {
    return this.getDb().restoreBackup(backupIdOrFilename, restoredByEmail);
  }
}
