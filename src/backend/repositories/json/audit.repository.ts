import type { Database } from '../../db';
import {
  getDateRangeBoundsUtc,
  getStartOfTodayUtc,
  isAuthActivityType,
  mapAuditLogToUserActivity,
} from '../../infrastructure/activity-logger';
import type { IAuditRepository } from '../interfaces';
import {
  normalizeAuditDetailsForJsonb,
  type AnalyticsSummary,
  type AuditLog,
  type UserActivityQueryParams,
  type UserActivityQueryResult,
} from '../types';

export class JsonAuditRepository implements IAuditRepository {
  constructor(private readonly getDb: () => Database) {}

  async recordAuditLog(log: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    const normalizedDetails = normalizeAuditDetailsForJsonb(
      log.details as string | Record<string, unknown>
    );
    return this.getDb().recordAuditLog({
      ...log,
      details: normalizedDetails,
    });
  }

  async getAuditLogs(limit = 100): Promise<AuditLog[]> {
    return this.getDb().getAuditLogs(limit);
  }

  async getAuditLogsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: AuditLog[]; total: number }> {
    const all = this.getDb().getAuditLogs(2000);
    return {
      items: all.slice(params.offset, params.offset + params.limit),
      total: all.length,
    };
  }

  async getUserActivities(params: UserActivityQueryParams): Promise<UserActivityQueryResult> {
    const db = this.getDb();
    const allLogs = db.getAuditLogs(2000);
    const allAuthActivities = allLogs
      .filter((log) => isAuthActivityType(log.action))
      .map(mapAuditLogToUserActivity);

    const startOfTodayMs = getStartOfTodayUtc().getTime();
    let registrationsToday = 0;
    let successfulLoginsToday = 0;
    let failedLoginsToday = 0;

    for (const item of allAuthActivities) {
      const ts = new Date(item.createdAt).getTime();
      if (Number.isFinite(ts) && ts >= startOfTodayMs) {
        if (item.activity === 'REGISTER_SUCCESS') registrationsToday += 1;
        else if (item.activity === 'LOGIN_SUCCESS') successfulLoginsToday += 1;
        else if (item.activity === 'LOGIN_FAILED') failedLoginsToday += 1;
      }
    }

    const searchLower = params.search?.trim().toLowerCase() || '';
    const { start, endExclusive } = getDateRangeBoundsUtc(params.dateFrom, params.dateTo);
    const startMs = start?.getTime();
    const endExclusiveMs = endExclusive?.getTime();

    const filtered = allAuthActivities.filter((item) => {
      if (params.activity && item.activity !== params.activity) return false;
      if (params.status && item.status !== params.status) return false;
      if (searchLower) {
        const emailMatch = (item.email || '').toLowerCase().includes(searchLower);
        const nameMatch = (item.userName || '').toLowerCase().includes(searchLower);
        if (!emailMatch && !nameMatch) return false;
      }
      if (startMs !== undefined || endExclusiveMs !== undefined) {
        const ts = new Date(item.createdAt).getTime();
        if (!Number.isFinite(ts)) return false;
        if (startMs !== undefined && ts < startMs) return false;
        if (endExclusiveMs !== undefined && ts >= endExclusiveMs) return false;
      }
      return true;
    });

    return {
      items: filtered.slice(params.offset, params.offset + params.limit),
      total: filtered.length,
      summary: {
        totalRegisteredUsers: db.getAllUsers().length,
        registrationsToday,
        successfulLoginsToday,
        failedLoginsToday,
      },
    };
  }

  async getAnalytics(): Promise<AnalyticsSummary> {
    return this.getDb().getAnalytics();
  }
}
