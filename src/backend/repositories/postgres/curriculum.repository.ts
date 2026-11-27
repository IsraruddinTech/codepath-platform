import crypto from 'node:crypto';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import {
  challenges,
  learningPaths,
  lessonBlocks,
  lessons,
  modules,
} from '../../../db/schema';
import {
  foreignKeyViolationError,
  uniqueViolationError,
} from '../../infrastructure/error-classifier';
import type { ICurriculumRepository } from '../interfaces';
import type { LearningPath, Lesson, LessonBlock, Module } from '../types';
import {
  mapLearningPathRow,
  mapLessonBlockRow,
  mapLessonRow,
  mapModuleRow,
  rethrowPgError,
  type PgExecutor,
} from './mappers';

export class PostgresCurriculumRepository implements ICurriculumRepository {
  constructor(private readonly db: PgExecutor) {}

  async getLearningPaths(onlyPublished = true): Promise<LearningPath[]> {
    try {
      const baseQuery = this.db.select().from(learningPaths);
      const rows = onlyPublished
        ? await baseQuery
            .where(eq(learningPaths.status, 'PUBLISHED'))
            .orderBy(asc(learningPaths.orderIndex), asc(learningPaths.id))
        : await baseQuery.orderBy(asc(learningPaths.orderIndex), asc(learningPaths.id));
      return rows.map(mapLearningPathRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getLearningPathBySlug(slug: string): Promise<LearningPath | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(learningPaths)
        .where(eq(learningPaths.slug, slug))
        .limit(1);
      return rows[0] ? mapLearningPathRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getLearningPathById(id: string): Promise<LearningPath | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(learningPaths)
        .where(eq(learningPaths.id, id))
        .limit(1);
      return rows[0] ? mapLearningPathRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async createLearningPath(
    input: Omit<LearningPath, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<LearningPath> {
    try {
      const now = new Date();
      const [inserted] = await this.db
        .insert(learningPaths)
        .values({
          id: `lp-${crypto.randomUUID()}`,
          title: input.title,
          slug: input.slug,
          description: input.description,
          language: input.language,
          level: input.level,
          orderIndex: input.orderIndex,
          status: input.status,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return mapLearningPathRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateLearningPath(
    id: string,
    updates: Partial<LearningPath>
  ): Promise<LearningPath | undefined> {
    try {
      const payload: Partial<typeof learningPaths.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (updates.title !== undefined) payload.title = updates.title;
      if (updates.slug !== undefined) payload.slug = updates.slug;
      if (updates.description !== undefined) payload.description = updates.description;
      if (updates.language !== undefined) payload.language = updates.language;
      if (updates.level !== undefined) payload.level = updates.level;
      if (updates.orderIndex !== undefined) payload.orderIndex = updates.orderIndex;
      if (updates.status !== undefined) payload.status = updates.status;

      const [updated] = await this.db
        .update(learningPaths)
        .set(payload)
        .where(eq(learningPaths.id, id))
        .returning();
      return updated ? mapLearningPathRow(updated) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getModulesByPathId(learningPathId: string, onlyPublished = true): Promise<Module[]> {
    try {
      const condition = onlyPublished
        ? and(eq(modules.learningPathId, learningPathId), eq(modules.status, 'PUBLISHED'))
        : eq(modules.learningPathId, learningPathId);
      const rows = await this.db
        .select()
        .from(modules)
        .where(condition)
        .orderBy(asc(modules.orderIndex), asc(modules.id));
      return rows.map(mapModuleRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAllModules(onlyPublished = true): Promise<Module[]> {
    try {
      const baseQuery = this.db.select().from(modules);
      const rows = onlyPublished
        ? await baseQuery
            .where(eq(modules.status, 'PUBLISHED'))
            .orderBy(asc(modules.orderIndex), asc(modules.id))
        : await baseQuery.orderBy(asc(modules.orderIndex), asc(modules.id));
      return rows.map(mapModuleRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getModulesByIds(ids: string[]): Promise<Module[]> {
    if (ids.length === 0) return [];
    try {
      const rows = await this.db
        .select()
        .from(modules)
        .where(inArray(modules.id, ids))
        .orderBy(asc(modules.orderIndex), asc(modules.id));
      return rows.map(mapModuleRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getModuleById(id: string): Promise<Module | undefined> {
    try {
      const rows = await this.db.select().from(modules).where(eq(modules.id, id)).limit(1);
      return rows[0] ? mapModuleRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async createModule(input: Omit<Module, 'id' | 'createdAt' | 'updatedAt'>): Promise<Module> {
    try {
      const now = new Date();
      const [inserted] = await this.db
        .insert(modules)
        .values({
          id: `mod-${crypto.randomUUID()}`,
          learningPathId: input.learningPathId,
          title: input.title,
          description: input.description,
          orderIndex: input.orderIndex,
          status: input.status,
          passingScore: input.passingScore ?? 70,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return mapModuleRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateModule(id: string, updates: Partial<Module>): Promise<Module | undefined> {
    try {
      const payload: Partial<typeof modules.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (updates.learningPathId !== undefined) payload.learningPathId = updates.learningPathId;
      if (updates.title !== undefined) payload.title = updates.title;
      if (updates.description !== undefined) payload.description = updates.description;
      if (updates.orderIndex !== undefined) payload.orderIndex = updates.orderIndex;
      if (updates.status !== undefined) payload.status = updates.status;
      if (updates.passingScore !== undefined) payload.passingScore = updates.passingScore;

      const [updated] = await this.db
        .update(modules)
        .set(payload)
        .where(eq(modules.id, id))
        .returning();
      return updated ? mapModuleRow(updated) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async deleteModule(id: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        const modRows = await tx
          .select({ id: modules.id })
          .from(modules)
          .where(eq(modules.id, id))
          .limit(1);
        if (modRows.length === 0) return false;

        const childLessons = await tx
          .select({ id: lessons.id })
          .from(lessons)
          .where(eq(lessons.moduleId, id));
        const lessonIds = childLessons.map((l) => l.id);

        const challengeCondition =
          lessonIds.length > 0
            ? or(eq(challenges.moduleId, id), inArray(challenges.lessonId, lessonIds))
            : eq(challenges.moduleId, id);

        await tx.delete(challenges).where(challengeCondition);

        const deleted = await tx
          .delete(modules)
          .where(eq(modules.id, id))
          .returning({ id: modules.id });
        return deleted.length > 0;
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getLessonsByModuleId(moduleId: string, onlyPublished = true): Promise<Lesson[]> {
    try {
      const condition = onlyPublished
        ? and(eq(lessons.moduleId, moduleId), eq(lessons.status, 'PUBLISHED'))
        : eq(lessons.moduleId, moduleId);
      const rows = await this.db
        .select()
        .from(lessons)
        .where(condition)
        .orderBy(asc(lessons.orderIndex), asc(lessons.id));
      return rows.map(mapLessonRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getLessonsByModuleIds(moduleIds: string[], onlyPublished = true): Promise<Lesson[]> {
    if (moduleIds.length === 0) return [];
    try {
      const condition = onlyPublished
        ? and(inArray(lessons.moduleId, moduleIds), eq(lessons.status, 'PUBLISHED'))
        : inArray(lessons.moduleId, moduleIds);
      const rows = await this.db
        .select()
        .from(lessons)
        .where(condition)
        .orderBy(asc(lessons.orderIndex), asc(lessons.id));
      return rows.map(mapLessonRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getLessonCountsByModuleIds(
    moduleIds: string[],
    onlyPublished = true
  ): Promise<Record<string, number>> {
    if (moduleIds.length === 0) return {};
    try {
      const condition = onlyPublished
        ? and(inArray(lessons.moduleId, moduleIds), eq(lessons.status, 'PUBLISHED'))
        : inArray(lessons.moduleId, moduleIds);
      const rows = await this.db
        .select({
          moduleId: lessons.moduleId,
          cnt: sql<number>`COUNT(*)::int`,
        })
        .from(lessons)
        .where(condition)
        .groupBy(lessons.moduleId);

      const counts: Record<string, number> = {};
      for (const row of rows) {
        counts[row.moduleId] = Number(row.cnt ?? 0);
      }
      return counts;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAllLessons(): Promise<Lesson[]> {
    try {
      const rows = await this.db
        .select()
        .from(lessons)
        .orderBy(asc(lessons.orderIndex), asc(lessons.id));
      return rows.map(mapLessonRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getLessonsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: Lesson[]; total: number }> {
    try {
      const [countRows, rows] = await Promise.all([
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(lessons),
        this.db
          .select()
          .from(lessons)
          .orderBy(asc(lessons.orderIndex), asc(lessons.id))
          .limit(params.limit)
          .offset(params.offset),
      ]);
      return {
        items: rows.map(mapLessonRow),
        total: Number(countRows[0]?.cnt ?? 0),
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getLessonById(id: string): Promise<Lesson | undefined> {
    try {
      const rows = await this.db.select().from(lessons).where(eq(lessons.id, id)).limit(1);
      return rows[0] ? mapLessonRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async createLesson(input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>): Promise<Lesson> {
    return this.createLessonWithBlocks(input);
  }

  async createLessonWithBlocks(
    input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>,
    blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<Lesson> {
    try {
      return await this.db.transaction(async (tx) => {
        const now = new Date();
        const [inserted] = await tx
          .insert(lessons)
          .values({
            id: `les-${crypto.randomUUID()}`,
            moduleId: input.moduleId,
            title: input.title,
            slug: input.slug,
            summary: input.summary,
            objectives: Array.isArray(input.objectives) ? input.objectives : [],
            estimatedMinutes: input.estimatedMinutes,
            orderIndex: input.orderIndex,
            status: input.status,
            createdAt: now,
            updatedAt: now,
            publishedAt:
              input.status === 'PUBLISHED'
                ? now
                : input.publishedAt
                  ? new Date(input.publishedAt)
                  : null,
          })
          .returning();

        if (Array.isArray(blocks) && blocks.length > 0) {
          await tx.insert(lessonBlocks).values(
            blocks.map((block, idx) => ({
              id: `blk-${crypto.randomUUID()}`,
              lessonId: inserted.id,
              type: block.type,
              content: block.content ?? {},
              orderIndex: idx + 1,
              createdAt: now,
              updatedAt: now,
            }))
          );
        }

        return mapLessonRow(inserted);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateLesson(id: string, updates: Partial<Lesson>): Promise<Lesson | undefined> {
    return this.updateLessonWithBlocks(id, updates);
  }

  async updateLessonWithBlocks(
    id: string,
    updates: Partial<Lesson>,
    blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<Lesson | undefined> {
    try {
      return await this.db.transaction(async (tx) => {
        const existingRows = await tx
          .select()
          .from(lessons)
          .where(eq(lessons.id, id))
          .limit(1);
        const current = existingRows[0];
        if (!current) return undefined;

        const now = new Date();
        const isBecomingPublished =
          updates.status === 'PUBLISHED' && current.status !== 'PUBLISHED';

        const payload: Partial<typeof lessons.$inferInsert> = {
          updatedAt: now,
          publishedAt: isBecomingPublished
            ? now
            : updates.publishedAt
              ? new Date(updates.publishedAt)
              : current.publishedAt,
        };
        if (updates.moduleId !== undefined) payload.moduleId = updates.moduleId;
        if (updates.title !== undefined) payload.title = updates.title;
        if (updates.slug !== undefined) payload.slug = updates.slug;
        if (updates.summary !== undefined) payload.summary = updates.summary;
        if (updates.objectives !== undefined) {
          payload.objectives = Array.isArray(updates.objectives) ? updates.objectives : [];
        }
        if (updates.estimatedMinutes !== undefined) {
          payload.estimatedMinutes = updates.estimatedMinutes;
        }
        if (updates.orderIndex !== undefined) payload.orderIndex = updates.orderIndex;
        if (updates.status !== undefined) payload.status = updates.status;

        const [updated] = await tx
          .update(lessons)
          .set(payload)
          .where(eq(lessons.id, id))
          .returning();

        if (!updated) return undefined;

        if (Array.isArray(blocks)) {
          await tx.delete(lessonBlocks).where(eq(lessonBlocks.lessonId, id));
          if (blocks.length > 0) {
            await tx.insert(lessonBlocks).values(
              blocks.map((block, idx) => ({
                id: `blk-${crypto.randomUUID()}`,
                lessonId: id,
                type: block.type,
                content: block.content ?? {},
                orderIndex: idx + 1,
                createdAt: now,
                updatedAt: now,
              }))
            );
          }
        }

        return mapLessonRow(updated);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async deleteLesson(id: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.delete(challenges).where(eq(challenges.lessonId, id));
        const deleted = await tx
          .delete(lessons)
          .where(eq(lessons.id, id))
          .returning({ id: lessons.id });
        return deleted.length > 0;
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getBlocksByLessonId(lessonId: string): Promise<LessonBlock[]> {
    try {
      const rows = await this.db
        .select()
        .from(lessonBlocks)
        .where(eq(lessonBlocks.lessonId, lessonId))
        .orderBy(asc(lessonBlocks.orderIndex), asc(lessonBlocks.id));
      return rows.map(mapLessonBlockRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getBlockCountsByLessonIds(lessonIds: string[]): Promise<Record<string, number>> {
    if (lessonIds.length === 0) return {};
    try {
      const rows = await this.db
        .select({
          lessonId: lessonBlocks.lessonId,
          cnt: sql<number>`COUNT(*)::int`,
        })
        .from(lessonBlocks)
        .where(inArray(lessonBlocks.lessonId, lessonIds))
        .groupBy(lessonBlocks.lessonId);

      const counts: Record<string, number> = {};
      for (const row of rows) {
        counts[row.lessonId] = Number(row.cnt ?? 0);
      }
      return counts;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async saveBlocksForLesson(
    lessonId: string,
    blocks: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<LessonBlock[]> {
    try {
      return await this.db.transaction(async (tx) => {
        const lessonRows = await tx
          .select({ id: lessons.id })
          .from(lessons)
          .where(eq(lessons.id, lessonId))
          .limit(1);
        if (lessonRows.length === 0) {
          throw foreignKeyViolationError(
            'Materi tidak ditemukan.',
            'lesson_blocks_lesson_id_fkey'
          );
        }

        await tx.delete(lessonBlocks).where(eq(lessonBlocks.lessonId, lessonId));

        if (blocks.length === 0) {
          return [];
        }

        const now = new Date();
        const inserted = await tx
          .insert(lessonBlocks)
          .values(
            blocks.map((block, idx) => ({
              id: `blk-${crypto.randomUUID()}`,
              lessonId,
              type: block.type,
              content: block.content ?? {},
              orderIndex: idx + 1,
              createdAt: now,
              updatedAt: now,
            }))
          )
          .returning();

        return inserted
          .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id))
          .map(mapLessonBlockRow);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }
}

export { uniqueViolationError };
