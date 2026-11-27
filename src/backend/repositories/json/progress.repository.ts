import type { Database } from '../../db';
import { invalidEnumValueError } from '../../infrastructure/error-classifier';
import type { IProgressRepository } from '../interfaces';
import {
  mapPlaygroundDraftFromStorage,
  type LessonProgress,
  type LessonProgressStatus,
  type PlaygroundDraft,
  type PlaygroundProgress,
  type UserBadge,
} from '../types';

const VALID_PROGRESS_STATUSES: readonly LessonProgressStatus[] = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
];

export class JsonProgressRepository implements IProgressRepository {
  constructor(private readonly getDb: () => Database) {}

  async getLessonProgress(userId: string, lessonId: string): Promise<LessonProgress | undefined> {
    return this.getDb().getLessonProgress(userId, lessonId);
  }

  async getUserAllProgress(userId: string): Promise<LessonProgress[]> {
    return this.getDb().getUserAllProgress(userId);
  }

  async getCompletedLessonCountsByUserIds(userIds: string[]): Promise<Record<string, number>> {
    if (userIds.length === 0) return {};
    const db = this.getDb();
    const counts: Record<string, number> = {};
    for (const userId of userIds) {
      const completed = db
        .getUserAllProgress(userId)
        .filter((p) => p.status === 'COMPLETED').length;
      if (completed > 0) {
        counts[userId] = completed;
      }
    }
    return counts;
  }

  async upsertLessonProgress(
    userId: string,
    lessonId: string,
    status: LessonProgressStatus
  ): Promise<LessonProgress> {
    if (!VALID_PROGRESS_STATUSES.includes(status)) {
      throw invalidEnumValueError(
        `Status progres '${status}' tidak valid.`,
        'lesson_progress_status'
      );
    }
    return this.getDb().upsertLessonProgress(userId, lessonId, status);
  }

  async getUserBadges(userId: string): Promise<UserBadge[]> {
    return this.getDb().getUserBadges(userId);
  }

  async unlockBadge(userId: string, badgeCode: string): Promise<UserBadge | null> {
    return this.getDb().unlockBadge(userId, badgeCode);
  }

  async getPlaygroundProgress(userId: string): Promise<PlaygroundProgress[]> {
    return this.getDb().getPlaygroundProgress(userId);
  }

  async isPlaygroundChallengeCompleted(userId: string, challengeId: string): Promise<boolean> {
    return this.getDb().isPlaygroundChallengeCompleted(userId, challengeId);
  }

  async recordPlaygroundCompletion(
    userId: string,
    challengeId: string,
    code: string
  ): Promise<PlaygroundProgress> {
    return this.getDb().recordPlaygroundCompletion(userId, challengeId, code);
  }

  async savePlaygroundDraft(userId: string, key: string, code: string): Promise<PlaygroundDraft> {
    const saved = this.getDb().savePlaygroundDraft(userId, key, code);
    return mapPlaygroundDraftFromStorage(saved);
  }

  async getPlaygroundDraft(userId: string, key: string): Promise<PlaygroundDraft | undefined> {
    const found = this.getDb().getPlaygroundDraft(userId, key);
    return found ? mapPlaygroundDraftFromStorage(found) : undefined;
  }
}
