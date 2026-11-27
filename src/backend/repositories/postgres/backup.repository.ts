import { domainHttpError } from '../../infrastructure/error-classifier';
import type { IBackupRepository } from '../interfaces';
import type { DatabaseBackupMetadata } from '../types';

/**
 * Backup repository adapter when running under PostgreSQL driver.
 * Never touches /data/database.json or /data/backups/ to guarantee Source Freeze isolation.
 */
export class PostgresBackupRepository implements IBackupRepository {
  async listBackups(): Promise<DatabaseBackupMetadata[]> {
    return [];
  }

  async createBackup(): Promise<DatabaseBackupMetadata> {
    throw domainHttpError(
      501,
      'Operasi backup file JSON tidak tersedia ketika driver PostgreSQL aktif. Gunakan snapshot PostgreSQL/Neon.'
    );
  }

  async validateBackup(): Promise<{
    valid: boolean;
    metadata?: DatabaseBackupMetadata;
    error?: string;
  }> {
    return {
      valid: false,
      error: 'Validasi backup JSON tidak tersedia pada mode driver PostgreSQL.',
    };
  }

  async restoreBackup(): Promise<{
    success: boolean;
    safetyBackup?: DatabaseBackupMetadata;
    error?: string;
    restoredCounts?: Record<string, number>;
  }> {
    return {
      success: false,
      error: 'Restore backup file JSON tidak diizinkan ketika driver PostgreSQL aktif.',
    };
  }
}
