import type { Database } from '../../db';
import {
  foreignKeyViolationError,
  invalidEnumValueError,
} from '../../infrastructure/error-classifier';
import type { IChallengeRepository } from '../interfaces';
import {
  mapQuizAttemptFromStorage,
  type Challenge,
  type ChallengeAnswer,
  type ChallengeOption,
  type QuizAttempt,
  type Submission,
} from '../types';

const VALID_CHALLENGE_TYPES = [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'PREDICT_OUTPUT',
  'FILL_IN_BLANK',
  'FIND_ERROR',
  'CODING_CHALLENGE',
] as const;

const VALID_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;

export class JsonChallengeRepository implements IChallengeRepository {
  constructor(private readonly getDb: () => Database) {}

  async getChallengesByLessonId(lessonId: string, onlyPublished = true): Promise<Challenge[]> {
    return this.getDb().getChallengesByLessonId(lessonId, onlyPublished);
  }

  async getQuestionsByModuleId(moduleId: string, onlyPublished = true): Promise<Challenge[]> {
    return this.getDb().getQuestionsByModuleId(moduleId, onlyPublished);
  }

  async getChallengeById(id: string): Promise<Challenge | undefined> {
    return this.getDb().getChallengeById(id);
  }

  async getChallengeOptions(challengeId: string): Promise<ChallengeOption[]> {
    return this.getDb().getChallengeOptions(challengeId);
  }

  async getChallengeOptionsByChallengeIds(challengeIds: string[]): Promise<ChallengeOption[]> {
    if (challengeIds.length === 0) return [];
    const db = this.getDb();
    return challengeIds.flatMap((id) => db.getChallengeOptions(id));
  }

  async getChallengeCountsByLessonIds(
    lessonIds: string[],
    onlyPublished = true
  ): Promise<Record<string, number>> {
    if (lessonIds.length === 0) return {};
    const db = this.getDb();
    const counts: Record<string, number> = {};
    for (const lessonId of lessonIds) {
      const len = db.getChallengesByLessonId(lessonId, onlyPublished).length;
      if (len > 0) {
        counts[lessonId] = len;
      }
    }
    return counts;
  }

  async getChallengeAnswerForEvaluation(challengeId: string): Promise<ChallengeAnswer | undefined> {
    return this.getDb().getChallengeAnswer(challengeId);
  }

  async createChallenge(
    challenge: Omit<Challenge, 'id' | 'createdAt' | 'updatedAt'>,
    options: string[],
    answer: {
      correctAnswer: string;
      explanation: string;
      evaluationConfig?: ChallengeAnswer['evaluationConfig'];
    }
  ): Promise<Challenge> {
    const db = this.getDb();
    if (!VALID_CHALLENGE_TYPES.includes(challenge.type)) {
      throw invalidEnumValueError(
        `Tipe tantangan '${challenge.type}' tidak valid.`,
        'challenge_type'
      );
    }
    if (!VALID_DIFFICULTIES.includes(challenge.difficulty)) {
      throw invalidEnumValueError(
        `Tingkat kesulitan '${challenge.difficulty}' tidak valid.`,
        'challenge_difficulty'
      );
    }
    if (challenge.lessonId && !db.getLessonById(challenge.lessonId)) {
      throw foreignKeyViolationError('Materi target tidak ditemukan.', 'challenges_lesson_id_fkey');
    }
    if (challenge.moduleId && !db.getModuleById(challenge.moduleId)) {
      throw foreignKeyViolationError('Modul target tidak ditemukan.', 'challenges_module_id_fkey');
    }

    return db.createChallenge(challenge, options, answer);
  }

  async updateChallenge(
    id: string,
    updates: Partial<Challenge>,
    options?: string[],
    answer?: {
      correctAnswer: string;
      explanation: string;
      evaluationConfig?: ChallengeAnswer['evaluationConfig'];
    }
  ): Promise<Challenge | undefined> {
    const db = this.getDb();
    if (updates.type && !VALID_CHALLENGE_TYPES.includes(updates.type)) {
      throw invalidEnumValueError(
        `Tipe tantangan '${updates.type}' tidak valid.`,
        'challenge_type'
      );
    }
    if (updates.difficulty && !VALID_DIFFICULTIES.includes(updates.difficulty)) {
      throw invalidEnumValueError(
        `Tingkat kesulitan '${updates.difficulty}' tidak valid.`,
        'challenge_difficulty'
      );
    }
    return db.updateChallenge(id, updates, options, answer);
  }

  async deleteChallenge(id: string): Promise<boolean> {
    return this.getDb().deleteChallenge(id);
  }

  async recordSubmission(submission: Omit<Submission, 'id' | 'submittedAt'>): Promise<Submission> {
    return this.getDb().recordSubmission(submission);
  }

  async getSubmissionsByUserId(userId: string): Promise<Submission[]> {
    return this.getDb().getSubmissionsByUserId(userId);
  }

  async getSubmissionsByUserIdPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: Submission[]; total: number }> {
    const all = this.getDb().getSubmissionsByUserId(userId);
    return {
      items: all.slice(params.offset, params.offset + params.limit),
      total: all.length,
    };
  }

  async getSubmissionStatsByUserIds(
    userIds: string[]
  ): Promise<Record<string, { total: number; accepted: number }>> {
    if (userIds.length === 0) return {};
    const db = this.getDb();
    const stats: Record<string, { total: number; accepted: number }> = {};
    for (const userId of userIds) {
      const subs = db.getSubmissionsByUserId(userId);
      if (subs.length > 0) {
        stats[userId] = {
          total: subs.length,
          accepted: subs.filter((s) => s.status === 'ACCEPTED').length,
        };
      }
    }
    return stats;
  }

  async recordQuizAttempt(attempt: Omit<QuizAttempt, 'id' | 'createdAt'>): Promise<QuizAttempt> {
    const saved = this.getDb().recordQuizAttempt(attempt);
    return mapQuizAttemptFromStorage(saved);
  }

  async getQuizAttemptsByUserId(userId: string): Promise<QuizAttempt[]> {
    return this.getDb()
      .getQuizAttemptsByUserId(userId)
      .map((a) => mapQuizAttemptFromStorage(a));
  }

  async getQuizAttemptsByUserIdPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: QuizAttempt[]; total: number }> {
    const all = this.getDb()
      .getQuizAttemptsByUserId(userId)
      .map((a) => mapQuizAttemptFromStorage(a));
    return {
      items: all.slice(params.offset, params.offset + params.limit),
      total: all.length,
    };
  }
}
