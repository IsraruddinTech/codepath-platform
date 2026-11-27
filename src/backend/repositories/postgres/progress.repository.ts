import crypto from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import {
  lessonProgress,
  playgroundDrafts,
  playgroundProgress,
  userBadges,
} from '../../../db/schema';
import type { IProgressRepository } from '../interfaces';
import type {
  LessonProgress,
  LessonProgressStatus,
  PlaygroundDraft,
  PlaygroundProgress,
  UserBadge,
} from '../types';
import {
  mapLessonProgressRow,
  mapPlaygroundDraftRow,
  mapPlaygroundProgressRow,
  mapUserBadgeRow,
  rethrowPgError,
  type PgExecutor,
} from './mappers';

export class PostgresProgressRepository implements IProgressRepository {
  constructor(private readonly db: PgExecutor) {}

  async getLessonProgress(
    userId: string,
    lessonId: string
  ): Promise<LessonProgress | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(lessonProgress)
        .where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.lessonId, lessonId)))
        .limit(1);
      return rows[0] ? mapLessonProgressRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getUserAllProgress(userId: string): Promise<LessonProgress[]> {
    try {
      const rows = await this.db
        .select()
        .from(lessonProgress)
        .where(eq(lessonProgress.userId, userId))
        .orderBy(asc(lessonProgress.updatedAt), asc(lessonProgress.id));
      return rows.map(mapLessonProgressRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getCompletedLessonCountsByUserIds(userIds: string[]): Promise<Record<string, number>> {
    if (userIds.length === 0) return {};
    try {
      const rows = await this.db
        .select({
          userId: lessonProgress.userId,
          cnt: sql<number>`COUNT(*)::int`,
        })
        .from(lessonProgress)
        .where(
          and(
            inArray(lessonProgress.userId, userIds),
            eq(lessonProgress.status, 'COMPLETED')
          )
        )
        .groupBy(lessonProgress.userId);

      const counts: Record<string, number> = {};
      for (const row of rows) {
        counts[row.userId] = Number(row.cnt ?? 0);
      }
      return counts;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async upsertLessonProgress(
    userId: string,
    lessonId: string,
    status: LessonProgressStatus
  ): Promise<LessonProgress> {
    try {
      const now = new Date();
      const [upserted] = await this.db
        .insert(lessonProgress)
        .values({
          id: `lp-prog-${crypto.randomUUID()}`,
          userId,
          lessonId,
          status,
          completedAt: status === 'COMPLETED' ? now : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [lessonProgress.userId, lessonProgress.lessonId],
          set: {
            // Preserve COMPLETED status monotonically even under concurrent IN_PROGRESS writes
            status: sql`CASE WHEN ${lessonProgress.status} = 'COMPLETED' OR EXCLUDED.status = 'COMPLETED' THEN 'COMPLETED'::lesson_progress_status ELSE EXCLUDED.status END`,
            completedAt: sql`COALESCE(${lessonProgress.completedAt}, EXCLUDED.completed_at)`,
            updatedAt: now,
          },
        })
        .returning();

      return mapLessonProgressRow(upserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getUserBadges(userId: string): Promise<UserBadge[]> {
    try {
      const rows = await this.db
        .select()
        .from(userBadges)
        .where(eq(userBadges.userId, userId))
        .orderBy(asc(userBadges.unlockedAt), asc(userBadges.id));
      return rows.map(mapUserBadgeRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async unlockBadge(userId: string, badgeCode: string): Promise<UserBadge | null> {
    try {
      const inserted = await this.db
        .insert(userBadges)
        .values({
          id: `ub-${crypto.randomUUID()}`,
          userId,
          badgeCode,
          unlockedAt: new Date(),
        })
        .onConflictDoNothing({
          target: [userBadges.userId, userBadges.badgeCode],
        })
        .returning();

      return inserted[0] ? mapUserBadgeRow(inserted[0]) : null;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getPlaygroundProgress(userId: string): Promise<PlaygroundProgress[]> {
    try {
      const rows = await this.db
        .select()
        .from(playgroundProgress)
        .where(eq(playgroundProgress.userId, userId))
        .orderBy(asc(playgroundProgress.completedAt), asc(playgroundProgress.id));
      return rows.map(mapPlaygroundProgressRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async isPlaygroundChallengeCompleted(
    userId: string,
    challengeId: string
  ): Promise<boolean> {
    try {
      const rows = await this.db
        .select({ id: playgroundProgress.id })
        .from(playgroundProgress)
        .where(
          and(
            eq(playgroundProgress.userId, userId),
            eq(playgroundProgress.challengeId, challengeId)
          )
        )
        .limit(1);
      return rows.length > 0;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async recordPlaygroundCompletion(
    userId: string,
    challengeId: string,
    code: string
  ): Promise<PlaygroundProgress> {
    try {
      const now = new Date();
      const [upserted] = await this.db
        .insert(playgroundProgress)
        .values({
          id: `pg-prog-${crypto.randomUUID()}`,
          userId,
          challengeId,
          code,
          completedAt: now,
        })
        .onConflictDoUpdate({
          target: [playgroundProgress.userId, playgroundProgress.challengeId],
          set: {
            code,
            completedAt: now,
          },
        })
        .returning();

      return mapPlaygroundProgressRow(upserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async savePlaygroundDraft(
    userId: string,
    key: string,
    code: string
  ): Promise<PlaygroundDraft> {
    try {
      const now = new Date();
      const [upserted] = await this.db
        .insert(playgroundDrafts)
        .values({
          id: `pg-draft-${crypto.randomUUID()}`,
          userId,
          draftKey: key,
          code,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [playgroundDrafts.userId, playgroundDrafts.draftKey],
          set: {
            code,
            updatedAt: now,
          },
        })
        .returning();

      return mapPlaygroundDraftRow(upserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getPlaygroundDraft(
    userId: string,
    key: string
  ): Promise<PlaygroundDraft | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(playgroundDrafts)
        .where(
          and(eq(playgroundDrafts.userId, userId), eq(playgroundDrafts.draftKey, key))
        )
        .limit(1);

      return rows[0] ? mapPlaygroundDraftRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }
}
