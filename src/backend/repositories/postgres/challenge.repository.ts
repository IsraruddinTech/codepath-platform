import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  challengeAnswers,
  challengeOptions,
  challenges,
  quizAttempts,
  submissions,
} from '../../../db/schema';
import type { IChallengeRepository } from '../interfaces';
import type {
  Challenge,
  ChallengeAnswer,
  ChallengeOption,
  QuizAttempt,
  Submission,
} from '../types';
import {
  mapChallengeAnswerRow,
  mapChallengeOptionRow,
  mapChallengeRow,
  mapQuizAttemptRow,
  mapSubmissionRow,
  rethrowPgError,
  type PgExecutor,
} from './mappers';

export class PostgresChallengeRepository implements IChallengeRepository {
  constructor(private readonly db: PgExecutor) {}

  async getChallengesByLessonId(lessonId: string, onlyPublished = true): Promise<Challenge[]> {
    try {
      const condition = onlyPublished
        ? and(eq(challenges.lessonId, lessonId), eq(challenges.published, true))
        : eq(challenges.lessonId, lessonId);
      // Strictly query `challenges` only — never join or project `challenge_answers`
      const rows = await this.db
        .select()
        .from(challenges)
        .where(condition)
        .orderBy(asc(challenges.orderIndex), asc(challenges.id));
      return rows.map(mapChallengeRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getQuestionsByModuleId(moduleId: string, onlyPublished = true): Promise<Challenge[]> {
    try {
      const condition = onlyPublished
        ? and(eq(challenges.moduleId, moduleId), eq(challenges.published, true))
        : eq(challenges.moduleId, moduleId);
      // Strictly query `challenges` only — never join or project `challenge_answers`
      const rows = await this.db
        .select()
        .from(challenges)
        .where(condition)
        .orderBy(asc(challenges.orderIndex), asc(challenges.id));
      return rows.map(mapChallengeRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getChallengeById(id: string): Promise<Challenge | undefined> {
    try {
      // Strictly query `challenges` only — never join or project `challenge_answers`
      const rows = await this.db
        .select()
        .from(challenges)
        .where(eq(challenges.id, id))
        .limit(1);
      return rows[0] ? mapChallengeRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getChallengeOptions(challengeId: string): Promise<ChallengeOption[]> {
    try {
      const rows = await this.db
        .select()
        .from(challengeOptions)
        .where(eq(challengeOptions.challengeId, challengeId))
        .orderBy(asc(challengeOptions.orderIndex), asc(challengeOptions.id));
      return rows.map(mapChallengeOptionRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getChallengeOptionsByChallengeIds(challengeIds: string[]): Promise<ChallengeOption[]> {
    if (challengeIds.length === 0) return [];
    try {
      const rows = await this.db
        .select()
        .from(challengeOptions)
        .where(inArray(challengeOptions.challengeId, challengeIds))
        .orderBy(asc(challengeOptions.orderIndex), asc(challengeOptions.id));
      return rows.map(mapChallengeOptionRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getChallengeCountsByLessonIds(
    lessonIds: string[],
    onlyPublished = true
  ): Promise<Record<string, number>> {
    if (lessonIds.length === 0) return {};
    try {
      const condition = onlyPublished
        ? and(inArray(challenges.lessonId, lessonIds), eq(challenges.published, true))
        : inArray(challenges.lessonId, lessonIds);
      const rows = await this.db
        .select({
          lessonId: challenges.lessonId,
          cnt: sql<number>`COUNT(*)::int`,
        })
        .from(challenges)
        .where(condition)
        .groupBy(challenges.lessonId);

      const counts: Record<string, number> = {};
      for (const row of rows) {
        if (row.lessonId) {
          counts[row.lessonId] = Number(row.cnt ?? 0);
        }
      }
      return counts;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  /** STRICT SERVER-SIDE EVALUATION ACCESSOR ONLY — never expose raw result to client responses */
  async getChallengeAnswerForEvaluation(challengeId: string): Promise<ChallengeAnswer | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(challengeAnswers)
        .where(eq(challengeAnswers.challengeId, challengeId))
        .limit(1);
      return rows[0] ? mapChallengeAnswerRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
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
    try {
      return await this.db.transaction(async (tx) => {
        const now = new Date();
        const newChallengeId = `ch-${crypto.randomUUID()}`;

        const [insertedChallenge] = await tx
          .insert(challenges)
          .values({
            id: newChallengeId,
            lessonId: challenge.lessonId ?? null,
            moduleId: challenge.moduleId ?? null,
            title: challenge.title,
            instructions: challenge.instructions,
            type: challenge.type,
            starterCode: challenge.starterCode ?? null,
            difficulty: challenge.difficulty,
            points: challenge.points,
            orderIndex: challenge.orderIndex,
            published: challenge.published,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        if (options.length > 0) {
          await tx.insert(challengeOptions).values(
            options.map((optionText, idx) => ({
              id: `opt-${crypto.randomUUID()}`,
              challengeId: newChallengeId,
              optionText,
              orderIndex: idx + 1,
            }))
          );
        }

        await tx.insert(challengeAnswers).values({
          id: `ans-${crypto.randomUUID()}`,
          challengeId: newChallengeId,
          correctAnswer: answer.correctAnswer,
          explanation: answer.explanation,
          evaluationConfig: answer.evaluationConfig ?? null,
          updatedAt: now,
        });

        return mapChallengeRow(insertedChallenge);
      });
    } catch (err) {
      rethrowPgError(err);
    }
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
    try {
      return await this.db.transaction(async (tx) => {
        const now = new Date();
        const payload: Partial<typeof challenges.$inferInsert> = {
          updatedAt: now,
        };
        if (updates.lessonId !== undefined) payload.lessonId = updates.lessonId ?? null;
        if (updates.moduleId !== undefined) payload.moduleId = updates.moduleId ?? null;
        if (updates.title !== undefined) payload.title = updates.title;
        if (updates.instructions !== undefined) payload.instructions = updates.instructions;
        if (updates.type !== undefined) payload.type = updates.type;
        if (updates.starterCode !== undefined) payload.starterCode = updates.starterCode ?? null;
        if (updates.difficulty !== undefined) payload.difficulty = updates.difficulty;
        if (updates.points !== undefined) payload.points = updates.points;
        if (updates.orderIndex !== undefined) payload.orderIndex = updates.orderIndex;
        if (updates.published !== undefined) payload.published = updates.published;

        const [updatedChallenge] = await tx
          .update(challenges)
          .set(payload)
          .where(eq(challenges.id, id))
          .returning();

        if (!updatedChallenge) return undefined;

        if (options !== undefined) {
          await tx.delete(challengeOptions).where(eq(challengeOptions.challengeId, id));
          if (options.length > 0) {
            await tx.insert(challengeOptions).values(
              options.map((optionText, idx) => ({
                id: `opt-${crypto.randomUUID()}`,
                challengeId: id,
                optionText,
                orderIndex: idx + 1,
              }))
            );
          }
        }

        if (answer !== undefined) {
          const existingAnswers = await tx
            .select()
            .from(challengeAnswers)
            .where(eq(challengeAnswers.challengeId, id))
            .limit(1);
          if (existingAnswers.length > 0) {
            await tx
              .update(challengeAnswers)
              .set({
                correctAnswer: answer.correctAnswer,
                explanation: answer.explanation,
                evaluationConfig: answer.evaluationConfig ?? null,
                updatedAt: now,
              })
              .where(eq(challengeAnswers.challengeId, id));
          } else {
            await tx.insert(challengeAnswers).values({
              id: `ans-${crypto.randomUUID()}`,
              challengeId: id,
              correctAnswer: answer.correctAnswer,
              explanation: answer.explanation,
              evaluationConfig: answer.evaluationConfig ?? null,
              updatedAt: now,
            });
          }
        }

        return mapChallengeRow(updatedChallenge);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async deleteChallenge(id: string): Promise<boolean> {
    try {
      const deleted = await this.db
        .delete(challenges)
        .where(eq(challenges.id, id))
        .returning({ id: challenges.id });
      return deleted.length > 0;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async recordSubmission(
    submission: Omit<Submission, 'id' | 'submittedAt'>
  ): Promise<Submission> {
    try {
      const [inserted] = await this.db
        .insert(submissions)
        .values({
          id: `sub-${crypto.randomUUID()}`,
          userId: submission.userId,
          challengeId: submission.challengeId,
          answer: submission.answer,
          status: submission.status,
          score: submission.score,
          feedback: submission.feedback,
          submittedAt: new Date(),
        })
        .returning();
      return mapSubmissionRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getSubmissionsByUserId(userId: string): Promise<Submission[]> {
    try {
      const rows = await this.db
        .select()
        .from(submissions)
        .where(eq(submissions.userId, userId))
        .orderBy(desc(submissions.submittedAt), desc(submissions.id));
      return rows.map(mapSubmissionRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getSubmissionsByUserIdPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: Submission[]; total: number }> {
    try {
      const [countRows, rows] = await Promise.all([
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(submissions)
          .where(eq(submissions.userId, userId)),
        this.db
          .select()
          .from(submissions)
          .where(eq(submissions.userId, userId))
          .orderBy(desc(submissions.submittedAt), desc(submissions.id))
          .limit(params.limit)
          .offset(params.offset),
      ]);
      return {
        items: rows.map(mapSubmissionRow),
        total: Number(countRows[0]?.cnt ?? 0),
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getSubmissionStatsByUserIds(
    userIds: string[]
  ): Promise<Record<string, { total: number; accepted: number }>> {
    if (userIds.length === 0) return {};
    try {
      const rows = await this.db
        .select({
          userId: submissions.userId,
          total: sql<number>`COUNT(*)::int`,
          accepted: sql<number>`COUNT(*) FILTER (WHERE ${submissions.status} = 'ACCEPTED')::int`,
        })
        .from(submissions)
        .where(inArray(submissions.userId, userIds))
        .groupBy(submissions.userId);

      const stats: Record<string, { total: number; accepted: number }> = {};
      for (const row of rows) {
        stats[row.userId] = {
          total: Number(row.total ?? 0),
          accepted: Number(row.accepted ?? 0),
        };
      }
      return stats;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async recordQuizAttempt(
    attempt: Omit<QuizAttempt, 'id' | 'createdAt'>
  ): Promise<QuizAttempt> {
    try {
      const numericScore = Number(attempt.scorePercentage);
      const formattedScore = Number.isFinite(numericScore) ? numericScore.toFixed(2) : '0.00';

      const [inserted] = await this.db
        .insert(quizAttempts)
        .values({
          id: `qa-${crypto.randomUUID()}`,
          userId: attempt.userId,
          moduleId: attempt.moduleId,
          totalQuestions: attempt.totalQuestions,
          correctAnswersCount: attempt.correctAnswersCount,
          scorePercentage: formattedScore,
          passed: attempt.passed,
          answers: attempt.answers ?? [],
          createdAt: new Date(),
        })
        .returning();
      return mapQuizAttemptRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getQuizAttemptsByUserId(userId: string): Promise<QuizAttempt[]> {
    try {
      const rows = await this.db
        .select()
        .from(quizAttempts)
        .where(eq(quizAttempts.userId, userId))
        .orderBy(desc(quizAttempts.createdAt), desc(quizAttempts.id));
      return rows.map(mapQuizAttemptRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getQuizAttemptsByUserIdPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: QuizAttempt[]; total: number }> {
    try {
      const [countRows, rows] = await Promise.all([
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(quizAttempts)
          .where(eq(quizAttempts.userId, userId)),
        this.db
          .select()
          .from(quizAttempts)
          .where(eq(quizAttempts.userId, userId))
          .orderBy(desc(quizAttempts.createdAt), desc(quizAttempts.id))
          .limit(params.limit)
          .offset(params.offset),
      ]);
      return {
        items: rows.map(mapQuizAttemptRow),
        total: Number(countRows[0]?.cnt ?? 0),
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }
}
