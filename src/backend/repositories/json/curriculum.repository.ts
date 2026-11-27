import crypto from 'node:crypto';
import type { Database } from '../../db';
import {
  foreignKeyViolationError,
  invalidEnumValueError,
  uniqueViolationError,
} from '../../infrastructure/error-classifier';
import type { ICurriculumRepository } from '../interfaces';
import type { LearningPath, Lesson, LessonBlock, Module } from '../types';

const VALID_BLOCK_TYPES = new Set([
  'heading',
  'paragraph',
  'bullet_list',
  'ordered_list',
  'code',
  'callout',
  'summary',
  'image',
  'link',
]);

export class JsonCurriculumRepository implements ICurriculumRepository {
  constructor(private readonly getDb: () => Database) {}

  async getLearningPaths(onlyPublished = true): Promise<LearningPath[]> {
    return this.getDb().getLearningPaths(onlyPublished);
  }

  async getLearningPathBySlug(slug: string): Promise<LearningPath | undefined> {
    return this.getDb().getLearningPathBySlug(slug);
  }

  async getLearningPathById(id: string): Promise<LearningPath | undefined> {
    return this.getDb().getLearningPathById(id);
  }

  async createLearningPath(
    input: Omit<LearningPath, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<LearningPath> {
    const db = this.getDb();
    const existing = db.getLearningPathBySlug(input.slug);
    if (existing) {
      throw uniqueViolationError(
        `Slug jalur pembelajaran '${input.slug}' sudah digunakan.`,
        'learning_paths_slug_unique'
      );
    }
    return db.createLearningPath(input);
  }

  async updateLearningPath(
    id: string,
    updates: Partial<LearningPath>
  ): Promise<LearningPath | undefined> {
    const db = this.getDb();
    if (updates.slug) {
      const existing = db.getLearningPathBySlug(updates.slug);
      if (existing && existing.id !== id) {
        throw uniqueViolationError(
          `Slug jalur pembelajaran '${updates.slug}' sudah digunakan.`,
          'learning_paths_slug_unique'
        );
      }
    }
    return db.updateLearningPath(id, updates);
  }

  async getModulesByPathId(learningPathId: string, onlyPublished = true): Promise<Module[]> {
    return this.getDb().getModulesByPathId(learningPathId, onlyPublished);
  }

  async getAllModules(onlyPublished = true): Promise<Module[]> {
    return this.getDb().getAllModules(onlyPublished);
  }

  async getModulesByIds(ids: string[]): Promise<Module[]> {
    if (ids.length === 0) return [];
    const idSet = new Set(ids);
    return this.getDb()
      .getAllModules(false)
      .filter((m) => idSet.has(m.id));
  }

  async getModuleById(id: string): Promise<Module | undefined> {
    return this.getDb().getModuleById(id);
  }

  async createModule(input: Omit<Module, 'id' | 'createdAt' | 'updatedAt'>): Promise<Module> {
    const db = this.getDb();
    if (!db.getLearningPathById(input.learningPathId)) {
      throw foreignKeyViolationError(
        'Jalur pembelajaran induk tidak ditemukan.',
        'modules_learning_path_id_fkey'
      );
    }
    return db.createModule(input);
  }

  async updateModule(id: string, updates: Partial<Module>): Promise<Module | undefined> {
    return this.getDb().updateModule(id, updates);
  }

  async deleteModule(id: string): Promise<boolean> {
    return this.getDb().deleteModule(id);
  }

  async getLessonsByModuleId(moduleId: string, onlyPublished = true): Promise<Lesson[]> {
    return this.getDb().getLessonsByModuleId(moduleId, onlyPublished);
  }

  async getLessonsByModuleIds(moduleIds: string[], onlyPublished = true): Promise<Lesson[]> {
    if (moduleIds.length === 0) return [];
    const moduleIdSet = new Set(moduleIds);
    return this.getDb()
      .getAllLessons()
      .filter((l) => moduleIdSet.has(l.moduleId) && (!onlyPublished || l.status === 'PUBLISHED'));
  }

  async getLessonCountsByModuleIds(
    moduleIds: string[],
    onlyPublished = true
  ): Promise<Record<string, number>> {
    if (moduleIds.length === 0) return {};
    const moduleIdSet = new Set(moduleIds);
    const counts: Record<string, number> = {};
    for (const lesson of this.getDb().getAllLessons()) {
      if (!moduleIdSet.has(lesson.moduleId)) continue;
      if (onlyPublished && lesson.status !== 'PUBLISHED') continue;
      counts[lesson.moduleId] = (counts[lesson.moduleId] || 0) + 1;
    }
    return counts;
  }

  async getAllLessons(): Promise<Lesson[]> {
    return this.getDb().getAllLessons();
  }

  async getLessonsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: Lesson[]; total: number }> {
    const all = this.getDb().getAllLessons();
    return {
      items: all.slice(params.offset, params.offset + params.limit),
      total: all.length,
    };
  }

  async getLessonById(id: string): Promise<Lesson | undefined> {
    return this.getDb().getLessonById(id);
  }

  async createLesson(input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>): Promise<Lesson> {
    return this.createLessonWithBlocks(input);
  }

  async createLessonWithBlocks(
    input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>,
    blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<Lesson> {
    const db = this.getDb();
    return db.runWriteTransaction((draft) => {
      if (!draft.modules.some((m) => m.id === input.moduleId)) {
        throw foreignKeyViolationError('Modul induk tidak ditemukan.', 'lessons_module_id_fkey');
      }
      if (draft.lessons.some((l) => l.moduleId === input.moduleId && l.slug === input.slug)) {
        throw uniqueViolationError(
          `Slug materi '${input.slug}' sudah digunakan di modul ini.`,
          'uq_lesson_module_slug'
        );
      }

      if (Array.isArray(blocks)) {
        for (const blk of blocks) {
          if (!VALID_BLOCK_TYPES.has(blk.type)) {
            throw invalidEnumValueError(`Tipe blok '${String(blk.type)}' tidak valid.`);
          }
        }
      }

      const now = new Date().toISOString();
      const newLesson: Lesson = {
        ...input,
        id: `les-${crypto.randomUUID()}`,
        createdAt: now,
        updatedAt: now,
        publishedAt: input.status === 'PUBLISHED' ? now : undefined,
      };
      draft.lessons.push(newLesson);

      if (Array.isArray(blocks) && blocks.length > 0) {
        const newBlocks: LessonBlock[] = blocks.map((b, idx) => ({
          ...b,
          id: `blk-${crypto.randomUUID()}`,
          lessonId: newLesson.id,
          orderIndex: idx + 1,
          createdAt: now,
          updatedAt: now,
        }));
        draft.lessonBlocks.push(...newBlocks);
      }

      return newLesson;
    });
  }

  async updateLesson(id: string, updates: Partial<Lesson>): Promise<Lesson | undefined> {
    return this.updateLessonWithBlocks(id, updates);
  }

  async updateLessonWithBlocks(
    id: string,
    updates: Partial<Lesson>,
    blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<Lesson | undefined> {
    const db = this.getDb();
    return db.runWriteTransaction((draft) => {
      const idx = draft.lessons.findIndex((l) => l.id === id);
      if (idx === -1) return undefined;

      const existing = draft.lessons[idx];
      const targetModuleId = updates.moduleId || existing.moduleId;
      if (updates.moduleId && !draft.modules.some((m) => m.id === updates.moduleId)) {
        throw foreignKeyViolationError('Modul induk tidak ditemukan.', 'lessons_module_id_fkey');
      }
      if (updates.slug) {
        if (
          draft.lessons.some(
            (l) => l.moduleId === targetModuleId && l.slug === updates.slug && l.id !== id
          )
        ) {
          throw uniqueViolationError(
            `Slug materi '${updates.slug}' sudah digunakan di modul ini.`,
            'uq_lesson_module_slug'
          );
        }
      }

      if (Array.isArray(blocks)) {
        for (const blk of blocks) {
          if (!VALID_BLOCK_TYPES.has(blk.type)) {
            throw invalidEnumValueError(`Tipe blok '${String(blk.type)}' tidak valid.`);
          }
        }
      }

      const now = new Date().toISOString();
      const isBecomingPublished = updates.status === 'PUBLISHED' && existing.status !== 'PUBLISHED';
      const updatedLesson: Lesson = {
        ...existing,
        ...updates,
        publishedAt: isBecomingPublished ? now : existing.publishedAt,
        updatedAt: now,
      };
      draft.lessons[idx] = updatedLesson;

      if (Array.isArray(blocks)) {
        draft.lessonBlocks = draft.lessonBlocks.filter((b) => b.lessonId !== id);
        if (blocks.length > 0) {
          const newBlocks: LessonBlock[] = blocks.map((b, bIdx) => ({
            ...b,
            id: `blk-${crypto.randomUUID()}`,
            lessonId: id,
            orderIndex: bIdx + 1,
            createdAt: now,
            updatedAt: now,
          }));
          draft.lessonBlocks.push(...newBlocks);
        }
      }

      return updatedLesson;
    });
  }

  async deleteLesson(id: string): Promise<boolean> {
    return this.getDb().deleteLesson(id);
  }

  async getBlocksByLessonId(lessonId: string): Promise<LessonBlock[]> {
    return this.getDb().getBlocksByLessonId(lessonId);
  }

  async getBlockCountsByLessonIds(lessonIds: string[]): Promise<Record<string, number>> {
    if (lessonIds.length === 0) return {};
    const db = this.getDb();
    const counts: Record<string, number> = {};
    for (const lessonId of lessonIds) {
      const blocks = db.getBlocksByLessonId(lessonId);
      if (blocks.length > 0) {
        counts[lessonId] = blocks.length;
      }
    }
    return counts;
  }

  async saveBlocksForLesson(
    lessonId: string,
    blocks: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>
  ): Promise<LessonBlock[]> {
    const db = this.getDb();
    if (!db.getLessonById(lessonId)) {
      throw foreignKeyViolationError('Materi tidak ditemukan.', 'lesson_blocks_lesson_id_fkey');
    }
    return db.saveBlocksForLesson(lessonId, blocks);
  }
}
