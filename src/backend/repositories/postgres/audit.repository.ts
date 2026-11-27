import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, lt, or, sql, type SQL } from 'drizzle-orm';
import {
  accessoryCatalog,
  auditLogs,
  challenges,
  coinTransactions,
  lessonProgress,
  lessons,
  submissions,
  users,
} from '../../../db/schema';
import {
  AUTH_ACTIVITY_TYPES,
  escapeLikePattern,
  getDateRangeBoundsUtc,
  getStartOfTodayUtc,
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
import { mapAuditLogRow, rethrowPgError, type PgExecutor } from './mappers';

export class PostgresAuditRepository implements IAuditRepository {
  constructor(private readonly db: PgExecutor) {}

  async recordAuditLog(log: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    try {
      const normalizedDetails = normalizeAuditDetailsForJsonb(
        log.details as string | Record<string, unknown>
      );

      const safeUserId =
        log.userId && log.userId !== 'system' ? log.userId : null;
      const safeActorId =
        log.actorId && log.actorId !== 'system' ? log.actorId : null;

      const [inserted] = await this.db
        .insert(auditLogs)
        .values({
          id: `log-${crypto.randomUUID()}`,
          userId: safeUserId,
          userEmail: log.userEmail ?? null,
          actorId: safeActorId,
          actorEmail: log.actorEmail ?? null,
          targetEmail: log.targetEmail ?? null,
          action: log.action,
          details: normalizedDetails,
          ip: log.ip ?? null,
          createdAt: new Date(),
        })
        .returning();

      return mapAuditLogRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAuditLogs(limit = 100): Promise<AuditLog[]> {
    try {
      const rows = await this.db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(limit);
      return rows.map(mapAuditLogRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAuditLogsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: AuditLog[]; total: number }> {
    try {
      const [countRows, rows] = await Promise.all([
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(auditLogs),
        this.db
          .select()
          .from(auditLogs)
          .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
          .limit(params.limit)
          .offset(params.offset),
      ]);
      return {
        items: rows.map(mapAuditLogRow),
        total: Number(countRows[0]?.cnt ?? 0),
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getUserActivities(params: UserActivityQueryParams): Promise<UserActivityQueryResult> {
    try {
      const conditions: SQL[] = [inArray(auditLogs.action, [...AUTH_ACTIVITY_TYPES])];

      if (params.activity) {
        conditions.push(eq(auditLogs.action, params.activity));
      }

      if (params.status) {
        conditions.push(
          sql`COALESCE(${auditLogs.details}->>'status', CASE WHEN ${auditLogs.action} IN ('REGISTER_FAILED', 'LOGIN_FAILED') THEN 'FAILED' ELSE 'SUCCESS' END) = ${params.status}`
        );
      }

      if (params.search && params.search.trim()) {
        const pattern = `%${escapeLikePattern(params.search.trim())}%`;
        const searchCondition = or(
          sql`COALESCE(${auditLogs.userEmail}, '') ILIKE ${pattern} ESCAPE '\\'`,
          sql`COALESCE(${auditLogs.details}->>'userName', '') ILIKE ${pattern} ESCAPE '\\'`
        );
        if (searchCondition) {
          conditions.push(searchCondition);
        }
      }

      const { start, endExclusive } = getDateRangeBoundsUtc(params.dateFrom, params.dateTo);
      if (start) {
        conditions.push(gte(auditLogs.createdAt, start));
      }
      if (endExclusive) {
        conditions.push(lt(auditLogs.createdAt, endExclusive));
      }

      const whereClause = and(...conditions);
      const startOfToday = getStartOfTodayUtc();

      const [countRows, rows, totalUsersRows, todayActionRows] = await Promise.all([
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(auditLogs).where(whereClause),
        this.db
          .select()
          .from(auditLogs)
          .where(whereClause)
          .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
          .limit(params.limit)
          .offset(params.offset),
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(users),
        this.db
          .select({
            action: auditLogs.action,
            cnt: sql<number>`COUNT(*)::int`,
          })
          .from(auditLogs)
          .where(
            and(
              inArray(auditLogs.action, ['REGISTER_SUCCESS', 'LOGIN_SUCCESS', 'LOGIN_FAILED']),
              gte(auditLogs.createdAt, startOfToday)
            )
          )
          .groupBy(auditLogs.action),
      ]);

      const todayMap = new Map<string, number>();
      for (const row of todayActionRows) {
        todayMap.set(row.action, Number(row.cnt ?? 0));
      }

      return {
        items: rows.map((row) => mapAuditLogToUserActivity(mapAuditLogRow(row))),
        total: Number(countRows[0]?.cnt ?? 0),
        summary: {
          totalRegisteredUsers: Number(totalUsersRows[0]?.cnt ?? 0),
          registrationsToday: todayMap.get('REGISTER_SUCCESS') ?? 0,
          successfulLoginsToday: todayMap.get('LOGIN_SUCCESS') ?? 0,
          failedLoginsToday: todayMap.get('LOGIN_FAILED') ?? 0,
        },
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAnalytics(): Promise<AnalyticsSummary> {
    try {
      const [
        totalUsersRes,
        studentsRes,
        adminsRes,
        publishedLessonsRes,
        totalChallengesRes,
        totalSubmissionsRes,
        acceptedSubmissionsRes,
        completedProgressesRes,
        totalAccessoriesRes,
        activeAccessoriesRes,
        totalTransactionsRes,
      ] = await Promise.all([
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(users),
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(users)
          .where(eq(users.role, 'STUDENT')),
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(users)
          .where(eq(users.role, 'ADMIN')),
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(lessons)
          .where(eq(lessons.status, 'PUBLISHED')),
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(challenges)
          .where(eq(challenges.published, true)),
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(submissions),
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(submissions)
          .where(eq(submissions.status, 'ACCEPTED')),
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(lessonProgress)
          .where(eq(lessonProgress.status, 'COMPLETED')),
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(accessoryCatalog),
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(accessoryCatalog)
          .where(eq(accessoryCatalog.isActive, true)),
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(coinTransactions),
      ]);

      const totalSubmissions = totalSubmissionsRes[0]?.cnt ?? 0;
      const acceptedSubmissions = acceptedSubmissionsRes[0]?.cnt ?? 0;
      const successRate =
        totalSubmissions > 0 ? Math.round((acceptedSubmissions / totalSubmissions) * 100) : 0;

      return {
        totalUsers: totalUsersRes[0]?.cnt ?? 0,
        students: studentsRes[0]?.cnt ?? 0,
        admins: adminsRes[0]?.cnt ?? 0,
        publishedLessons: publishedLessonsRes[0]?.cnt ?? 0,
        totalChallenges: totalChallengesRes[0]?.cnt ?? 0,
        totalSubmissions,
        acceptedSubmissions,
        completedProgresses: completedProgressesRes[0]?.cnt ?? 0,
        successRate,
        totalAccessories: totalAccessoriesRes[0]?.cnt ?? 0,
        activeAccessories: activeAccessoriesRes[0]?.cnt ?? 0,
        totalTransactions: totalTransactionsRes[0]?.cnt ?? 0,
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }
}
