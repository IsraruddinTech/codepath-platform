import crypto from 'node:crypto';
import { sanitizePostgresErrorMessage } from '../../db';
import { SourceFrozenError } from '../db';
import {
  isAuthActivityStatus,
  isAuthActivityType,
  parseIsoDateString,
  type AuthActivityStatus,
  type AuthActivityType,
} from '../infrastructure/activity-logger';
import {
  AppError,
  classifyDatabaseError,
  domainHttpError,
} from '../infrastructure/error-classifier';
import { getActiveDriver } from '../infrastructure/repository-factory';
import {
  assertNonEmptyTrimmedString,
  assertStringMaxLength,
  buildPaginationMeta,
  parseFiniteInteger,
  type PaginationMetadata,
  type PaginationParams,
  VARCHAR_LIMITS,
} from '../infrastructure/validation';
import type { RepositoryBundle } from '../repositories/interfaces';
import {
  sanitizeAdminInvitation,
  sanitizeUser,
  type AccessoryRarity,
  type AccessorySlot,
  type ChallengeDifficulty,
  type ChallengeType,
  type ContentStatus,
  type LessonBlock,
  type Module,
  type Role,
  type User,
} from '../repositories/types';

const VALID_CONTENT_STATUSES = new Set<ContentStatus>(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
const VALID_CHALLENGE_TYPES = new Set<ChallengeType>([
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'PREDICT_OUTPUT',
  'FILL_IN_BLANK',
  'FIND_ERROR',
  'CODING_CHALLENGE',
]);
const VALID_CHALLENGE_DIFFICULTIES = new Set<ChallengeDifficulty>(['EASY', 'MEDIUM', 'HARD']);
const VALID_ACCESSORY_SLOTS = new Set<AccessorySlot>([
  'head',
  'eyewear',
  'outfit',
  'back',
  'hand',
  'skin',
]);
const VALID_ACCESSORY_RARITIES = new Set<AccessoryRarity>([
  'COMMON',
  'RARE',
  'EPIC',
  'LEGENDARY',
]);

function validateOptionalTrimmedString(
  value: unknown,
  fieldLabel: string,
  maxLength = 10_000
): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw domainHttpError(400, `${fieldLabel} harus berupa teks.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw domainHttpError(400, `${fieldLabel} maksimal ${maxLength} karakter.`);
  }
  return trimmed;
}

function validateContentStatus(status: unknown, defaultValue?: ContentStatus): ContentStatus | undefined {
  if (status === undefined) return defaultValue;
  if (typeof status !== 'string' || !VALID_CONTENT_STATUSES.has(status as ContentStatus)) {
    throw domainHttpError(400, 'Status konten harus DRAFT, PUBLISHED, atau ARCHIVED.', 'INVALID_ENUM_VALUE');
  }
  return status as ContentStatus;
}

function validateSafeBlockUrl(rawUrl: unknown): void {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw domainHttpError(400, 'URL pada blok tautan wajib diisi.');
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw domainHttpError(400, 'URL pada blok konten hanya boleh menggunakan protokol http:// atau https://.');
    }
  } catch (err: any) {
    if (err?.statusCode === 400) throw err;
    throw domainHttpError(400, 'Format URL pada blok konten tidak valid.');
  }
}

function validateLessonBlocks(
  blocks: unknown
): Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>> | undefined {
  if (blocks === undefined) return undefined;
  if (!Array.isArray(blocks)) {
    throw domainHttpError(400, 'Daftar blok materi harus berupa array.');
  }
  if (blocks.length > 100) {
    throw domainHttpError(400, 'Jumlah blok materi maksimal 100 blok.');
  }
  for (const block of blocks) {
    if (!block || typeof block !== 'object') {
      throw domainHttpError(400, 'Format blok materi tidak valid.');
    }
    const b = block as Record<string, unknown>;
    const content = (b.content && typeof b.content === 'object' ? b.content : {}) as Record<string, unknown>;
    if (b.type === 'link' || content.url !== undefined) {
      if (content.url !== undefined && content.url !== '') {
        validateSafeBlockUrl(content.url);
      } else if (b.type === 'link') {
        validateSafeBlockUrl(content.url);
      }
    }
  }
  return blocks as Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>;
}

export class AdminService {
  constructor(private readonly getRepos: () => RepositoryBundle) {}

  async getAnalytics() {
    return this.getRepos().audit.getAnalytics();
  }

  async listUsersWithStatsPaginated(params: PaginationParams): Promise<{
    users: Array<
      ReturnType<typeof sanitizeUser> & {
        completedLessons: number;
        submissionsCount: number;
        acceptedCount: number;
      }
    >;
    pagination: PaginationMetadata;
  }> {
    const repos = this.getRepos();
    const { items: pageUsers, total } = await repos.users.findPaginated({
      limit: params.limit,
      offset: params.offset,
    });
    const userIds = pageUsers.map((u) => u.id);

    const [completedCounts, submissionStats] = await Promise.all([
      repos.progress.getCompletedLessonCountsByUserIds(userIds),
      repos.challenges.getSubmissionStatsByUserIds(userIds),
    ]);

    const usersWithStats = pageUsers.map((u) => {
      const safe = sanitizeUser(u);
      const subStat = submissionStats[u.id];
      return {
        ...safe,
        completedLessons: completedCounts[u.id] ?? 0,
        submissionsCount: subStat?.total ?? 0,
        acceptedCount: subStat?.accepted ?? 0,
      };
    });

    return {
      users: usersWithStats,
      pagination: buildPaginationMeta(total, params),
    };
  }

  async listUsersWithStats() {
    const res = await this.listUsersWithStatsPaginated({ page: 1, limit: 200, offset: 0 });
    return res.users;
  }

  async listPaths() {
    const repos = this.getRepos();
    const [paths, allModules] = await Promise.all([
      repos.curriculum.getLearningPaths(false),
      repos.curriculum.getAllModules(false),
    ]);

    const lessonCountsByModuleId = await repos.curriculum.getLessonCountsByModuleIds(
      allModules.map((m) => m.id),
      false
    );

    const modulesByPathId = new Map<string, Module[]>();
    for (const mod of allModules) {
      const list = modulesByPathId.get(mod.learningPathId);
      if (list) list.push(mod);
      else modulesByPathId.set(mod.learningPathId, [mod]);
    }

    return paths.map((p) => {
      const pathModules = modulesByPathId.get(p.id) ?? [];
      const lessonsCount = pathModules.reduce(
        (acc, m) => acc + (lessonCountsByModuleId[m.id] ?? 0),
        0
      );
      return {
        ...p,
        modulesCount: pathModules.length,
        lessonsCount,
        modules: pathModules,
      };
    });
  }

  async createPath(body: {
    title?: string;
    slug?: string;
    description?: string;
    language?: string;
    level?: string;
    orderIndex?: number | string;
    status?: ContentStatus;
  }) {
    if (!body.title) {
      throw domainHttpError(400, 'Judul jalur belajar wajib diisi.');
    }
    const cleanTitle = assertNonEmptyTrimmedString(
      body.title,
      VARCHAR_LIMITS.PATH_TITLE,
      'Judul jalur belajar'
    );
    const autoSlug = body.slug
      ? assertNonEmptyTrimmedString(body.slug, VARCHAR_LIMITS.PATH_SLUG, 'Slug jalur belajar')
      : cleanTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
          .slice(0, VARCHAR_LIMITS.PATH_SLUG)
          .replace(/-+$/g, '');
    if (!autoSlug) {
      throw domainHttpError(400, 'Slug jalur belajar tidak valid.');
    }

    const cleanLanguage =
      body.language !== undefined && body.language !== ''
        ? assertNonEmptyTrimmedString(body.language, VARCHAR_LIMITS.PATH_LANGUAGE, 'Bahasa jalur belajar')
        : 'Web';
    const cleanLevel =
      body.level !== undefined && body.level !== ''
        ? assertNonEmptyTrimmedString(body.level, VARCHAR_LIMITS.PATH_LEVEL, 'Tingkat jalur belajar')
        : 'Pemula';
    const orderIndex = parseFiniteInteger(body.orderIndex, 'Urutan jalur belajar (orderIndex)', {
      min: 1,
      defaultValue: 1,
    });

    const cleanDescription = validateOptionalTrimmedString(body.description, 'Deskripsi jalur belajar');
    const cleanStatus = validateContentStatus(body.status, 'DRAFT')!;

    return this.getRepos().curriculum.createLearningPath({
      title: cleanTitle,
      slug: autoSlug,
      description: cleanDescription,
      language: cleanLanguage,
      level: cleanLevel,
      orderIndex,
      status: cleanStatus,
    });
  }

  async updatePath(
    id: string,
    body: {
      title?: string;
      slug?: string;
      description?: string;
      language?: string;
      level?: string;
      orderIndex?: number | string;
      status?: ContentStatus;
    }
  ) {
    const cleanTitle =
      body.title !== undefined
        ? assertNonEmptyTrimmedString(body.title, VARCHAR_LIMITS.PATH_TITLE, 'Judul jalur belajar')
        : undefined;
    const cleanSlug =
      body.slug !== undefined
        ? assertNonEmptyTrimmedString(body.slug, VARCHAR_LIMITS.PATH_SLUG, 'Slug jalur belajar')
        : undefined;
    const cleanDescription =
      body.description !== undefined
        ? validateOptionalTrimmedString(body.description, 'Deskripsi jalur belajar')
        : undefined;
    const cleanLanguage =
      body.language !== undefined
        ? assertNonEmptyTrimmedString(body.language, VARCHAR_LIMITS.PATH_LANGUAGE, 'Bahasa jalur belajar')
        : undefined;
    const cleanLevel =
      body.level !== undefined
        ? assertNonEmptyTrimmedString(body.level, VARCHAR_LIMITS.PATH_LEVEL, 'Tingkat jalur belajar')
        : undefined;
    const orderIndex =
      body.orderIndex !== undefined
        ? parseFiniteInteger(body.orderIndex, 'Urutan jalur belajar (orderIndex)', { min: 1 })
        : undefined;
    const cleanStatus = validateContentStatus(body.status);

    const updated = await this.getRepos().curriculum.updateLearningPath(id, {
      ...(cleanTitle !== undefined && { title: cleanTitle }),
      ...(cleanSlug !== undefined && { slug: cleanSlug }),
      ...(cleanDescription !== undefined && { description: cleanDescription }),
      ...(cleanLanguage !== undefined && { language: cleanLanguage }),
      ...(cleanLevel !== undefined && { level: cleanLevel }),
      ...(orderIndex !== undefined && { orderIndex }),
      ...(cleanStatus !== undefined && { status: cleanStatus }),
    });
    if (!updated) {
      throw domainHttpError(404, 'Jalur pembelajaran tidak ditemukan.');
    }
    return updated;
  }

  async createModule(body: {
    learningPathId?: string;
    title?: string;
    description?: string;
    orderIndex?: number | string;
    status?: ContentStatus;
    passingScore?: number | string;
  }) {
    if (!body.learningPathId || !body.title) {
      throw domainHttpError(400, 'ID Jalur Belajar dan judul modul wajib diisi.');
    }
    const cleanLearningPathId = assertNonEmptyTrimmedString(
      body.learningPathId,
      VARCHAR_LIMITS.ID,
      'ID Jalur Belajar'
    );
    const cleanTitle = assertNonEmptyTrimmedString(
      body.title,
      VARCHAR_LIMITS.MODULE_TITLE,
      'Judul modul'
    );
    const cleanDescription = validateOptionalTrimmedString(body.description, 'Deskripsi modul');
    const cleanStatus = validateContentStatus(body.status, 'DRAFT')!;
    const orderIndex = parseFiniteInteger(body.orderIndex, 'Urutan modul (orderIndex)', {
      min: 1,
      defaultValue: 1,
    });
    const passingScore = parseFiniteInteger(body.passingScore, 'Skor kelulusan (passingScore)', {
      min: 0,
      max: 100,
      defaultValue: 70,
    });

    return this.getRepos().curriculum.createModule({
      learningPathId: cleanLearningPathId,
      title: cleanTitle,
      description: cleanDescription,
      orderIndex,
      status: cleanStatus,
      passingScore,
    });
  }

  async updateModule(
    id: string,
    body: {
      title?: string;
      description?: string;
      orderIndex?: number | string;
      status?: ContentStatus;
      passingScore?: number | string;
    }
  ) {
    const cleanTitle =
      body.title !== undefined
        ? assertNonEmptyTrimmedString(body.title, VARCHAR_LIMITS.MODULE_TITLE, 'Judul modul')
        : undefined;
    const cleanDescription =
      body.description !== undefined
        ? validateOptionalTrimmedString(body.description, 'Deskripsi modul')
        : undefined;
    const cleanStatus = validateContentStatus(body.status);
    const orderIndex =
      body.orderIndex !== undefined
        ? parseFiniteInteger(body.orderIndex, 'Urutan modul (orderIndex)', { min: 1 })
        : undefined;
    const passingScore =
      body.passingScore !== undefined
        ? parseFiniteInteger(body.passingScore, 'Skor kelulusan (passingScore)', {
            min: 0,
            max: 100,
          })
        : undefined;

    const updated = await this.getRepos().curriculum.updateModule(id, {
      ...(cleanTitle !== undefined && { title: cleanTitle }),
      ...(cleanDescription !== undefined && { description: cleanDescription }),
      ...(orderIndex !== undefined && { orderIndex }),
      ...(cleanStatus !== undefined && { status: cleanStatus }),
      ...(passingScore !== undefined && { passingScore }),
    });
    if (!updated) {
      throw domainHttpError(404, 'Modul tidak ditemukan.');
    }
    return updated;
  }

  async deleteModule(id: string) {
    const deleted = await this.getRepos().curriculum.deleteModule(id);
    if (!deleted) {
      throw domainHttpError(404, 'Modul tidak ditemukan.');
    }
  }

  async listLessonsPaginated(params: PaginationParams) {
    const repos = this.getRepos();
    const { items: pageLessons, total } = await repos.curriculum.getLessonsPaginated({
      limit: params.limit,
      offset: params.offset,
    });

    const lessonIds = pageLessons.map((l) => l.id);
    const moduleIds = Array.from(new Set(pageLessons.map((l) => l.moduleId)));

    const [modules, blockCounts, challengeCounts] = await Promise.all([
      repos.curriculum.getModulesByIds(moduleIds),
      repos.curriculum.getBlockCountsByLessonIds(lessonIds),
      repos.challenges.getChallengeCountsByLessonIds(lessonIds, false),
    ]);

    const moduleTitleById = new Map(modules.map((m) => [m.id, m.title]));

    const lessons = pageLessons.map((l) => ({
      ...l,
      moduleTitle: moduleTitleById.get(l.moduleId) ?? 'Tanpa Modul',
      blocksCount: blockCounts[l.id] ?? 0,
      challengesCount: challengeCounts[l.id] ?? 0,
    }));

    return {
      lessons,
      pagination: buildPaginationMeta(total, params),
    };
  }

  async listLessons() {
    const res = await this.listLessonsPaginated({ page: 1, limit: 200, offset: 0 });
    return res.lessons;
  }

  async createLesson(body: {
    moduleId?: string;
    title?: string;
    slug?: string;
    summary?: string;
    objectives?: string[];
    estimatedMinutes?: number | string;
    orderIndex?: number | string;
    status?: ContentStatus;
    blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>;
  }) {
    if (!body.title || !body.moduleId) {
      throw domainHttpError(400, 'Judul dan ID modul wajib diisi.');
    }

    const cleanModuleId = assertNonEmptyTrimmedString(
      body.moduleId,
      VARCHAR_LIMITS.ID,
      'ID modul'
    );
    const cleanTitle = assertNonEmptyTrimmedString(
      body.title,
      VARCHAR_LIMITS.LESSON_TITLE,
      'Judul materi'
    );
    const autoSlug = body.slug
      ? assertNonEmptyTrimmedString(body.slug, VARCHAR_LIMITS.LESSON_SLUG, 'Slug materi')
      : cleanTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
          .slice(0, VARCHAR_LIMITS.LESSON_SLUG)
          .replace(/-+$/g, '');
    if (!autoSlug) {
      throw domainHttpError(400, 'Slug materi tidak valid.');
    }

    const estimatedMinutes = parseFiniteInteger(
      body.estimatedMinutes,
      'Estimasi waktu (estimatedMinutes)',
      { min: 1, max: 1440, defaultValue: 15 }
    );
    const orderIndex = parseFiniteInteger(body.orderIndex, 'Urutan materi (orderIndex)', {
      min: 1,
      defaultValue: 1,
    });

    const cleanSummary = validateOptionalTrimmedString(body.summary, 'Ringkasan materi');
    const cleanStatus = validateContentStatus(body.status, 'DRAFT')!;
    const validatedBlocks = validateLessonBlocks(body.blocks);

    const repos = this.getRepos();
    return repos.curriculum.createLessonWithBlocks(
      {
        moduleId: cleanModuleId,
        title: cleanTitle,
        slug: autoSlug,
        summary: cleanSummary,
        objectives: Array.isArray(body.objectives) ? body.objectives : [],
        estimatedMinutes,
        orderIndex,
        status: cleanStatus,
      },
      validatedBlocks
    );
  }

  async updateLesson(
    id: string,
    body: {
      title?: string;
      slug?: string;
      summary?: string;
      objectives?: string[];
      estimatedMinutes?: number | string;
      orderIndex?: number | string;
      status?: ContentStatus;
      blocks?: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>;
    }
  ) {
    const cleanTitle =
      body.title !== undefined
        ? assertNonEmptyTrimmedString(body.title, VARCHAR_LIMITS.LESSON_TITLE, 'Judul materi')
        : undefined;
    const cleanSlug =
      body.slug !== undefined
        ? assertNonEmptyTrimmedString(body.slug, VARCHAR_LIMITS.LESSON_SLUG, 'Slug materi')
        : undefined;
    const cleanSummary =
      body.summary !== undefined
        ? validateOptionalTrimmedString(body.summary, 'Ringkasan materi')
        : undefined;
    const cleanStatus = validateContentStatus(body.status);
    const validatedBlocks = validateLessonBlocks(body.blocks);
    const estimatedMinutes =
      body.estimatedMinutes !== undefined
        ? parseFiniteInteger(body.estimatedMinutes, 'Estimasi waktu (estimatedMinutes)', {
            min: 1,
            max: 1440,
          })
        : undefined;
    const orderIndex =
      body.orderIndex !== undefined
        ? parseFiniteInteger(body.orderIndex, 'Urutan materi (orderIndex)', { min: 1 })
        : undefined;

    const repos = this.getRepos();
    const updated = await repos.curriculum.updateLessonWithBlocks(
      id,
      {
        ...(cleanTitle !== undefined && { title: cleanTitle }),
        ...(cleanSlug !== undefined && { slug: cleanSlug }),
        ...(cleanSummary !== undefined && { summary: cleanSummary }),
        ...(body.objectives && { objectives: body.objectives }),
        ...(estimatedMinutes !== undefined && { estimatedMinutes }),
        ...(orderIndex !== undefined && { orderIndex }),
        ...(cleanStatus !== undefined && { status: cleanStatus }),
      },
      validatedBlocks
    );
    if (!updated) {
      throw domainHttpError(404, 'Materi tidak ditemukan.');
    }

    return updated;
  }

  async publishLesson(id: string) {
    const repos = this.getRepos();
    const lesson = await repos.curriculum.getLessonById(id);
    if (!lesson) {
      throw domainHttpError(404, 'Materi tidak ditemukan.');
    }

    const blocks = await repos.curriculum.getBlocksByLessonId(id);
    if (blocks.length === 0) {
      throw domainHttpError(
        400,
        'Materi harus memiliki minimal 1 blok konten sebelum dipublikasikan.'
      );
    }

    return repos.curriculum.updateLesson(id, { status: 'PUBLISHED' });
  }

  async archiveLesson(id: string) {
    const updated = await this.getRepos().curriculum.updateLesson(id, { status: 'ARCHIVED' });
    if (!updated) {
      throw domainHttpError(404, 'Materi tidak ditemukan.');
    }
    return updated;
  }

  async deleteLesson(id: string) {
    const deleted = await this.getRepos().curriculum.deleteLesson(id);
    if (!deleted) {
      throw domainHttpError(404, 'Materi tidak ditemukan.');
    }
  }

  async createChallenge(body: {
    lessonId?: string;
    title?: string;
    instructions?: string;
    type?: ChallengeType;
    starterCode?: string;
    difficulty?: ChallengeDifficulty;
    points?: number | string;
    options?: string[];
    answer?: {
      correctAnswer?: string;
      explanation?: string;
      evaluationConfig?: Record<string, unknown>;
    };
  }) {
    const { lessonId, title, instructions, type, starterCode, difficulty, points, options, answer } =
      body;

    if (!lessonId || !title || !instructions || !type || !answer || !answer.correctAnswer) {
      throw domainHttpError(400, 'Kelengkapan formulir latihan belum terpenuhi.');
    }

    const cleanLessonId = assertNonEmptyTrimmedString(lessonId, VARCHAR_LIMITS.ID, 'ID materi');
    const cleanTitle = assertNonEmptyTrimmedString(
      title,
      VARCHAR_LIMITS.CHALLENGE_TITLE,
      'Judul latihan'
    );
    const cleanInstructions = validateOptionalTrimmedString(instructions, 'Instruksi latihan');
    if (!cleanInstructions) {
      throw domainHttpError(400, 'Instruksi latihan wajib diisi.');
    }
    if (typeof type !== 'string' || !VALID_CHALLENGE_TYPES.has(type as ChallengeType)) {
      throw domainHttpError(400, 'Tipe latihan tidak valid.', 'INVALID_ENUM_VALUE');
    }
    if (
      difficulty !== undefined &&
      (typeof difficulty !== 'string' ||
        !VALID_CHALLENGE_DIFFICULTIES.has(difficulty as ChallengeDifficulty))
    ) {
      throw domainHttpError(400, 'Tingkat kesulitan latihan tidak valid.', 'INVALID_ENUM_VALUE');
    }
    const parsedPoints = parseFiniteInteger(points, 'Poin latihan (points)', {
      min: 0,
      max: 10000,
      defaultValue: 10,
    });

    return this.getRepos().challenges.createChallenge(
      {
        lessonId: cleanLessonId,
        title: cleanTitle,
        instructions: cleanInstructions,
        type,
        starterCode: typeof starterCode === 'string' ? starterCode : '',
        difficulty: difficulty || 'EASY',
        points: parsedPoints,
        orderIndex: 1,
        published: true,
      },
      Array.isArray(options) ? options : [],
      {
        correctAnswer: String(answer.correctAnswer),
        explanation:
          typeof answer.explanation === 'string' && answer.explanation.trim()
            ? answer.explanation.trim()
            : 'Penjelasan untuk latihan ini.',
        evaluationConfig: answer.evaluationConfig || {},
      }
    );
  }

  async deleteChallenge(id: string) {
    const deleted = await this.getRepos().challenges.deleteChallenge(id);
    if (!deleted) {
      throw domainHttpError(404, 'Latihan tidak ditemukan.');
    }
  }

  async listShopCatalog() {
    return this.getRepos().companion.getAccessoryCatalog(false);
  }

  async createShopItem(body: {
    name?: string;
    description?: string;
    category?: string;
    slot?: AccessorySlot;
    price?: number | string;
    assetReference?: string;
    rarity?: AccessoryRarity;
    isActive?: boolean;
    orderIndex?: number | string;
  }) {
    if (
      !body.name ||
      !body.category ||
      !body.slot ||
      body.price === undefined ||
      !body.assetReference
    ) {
      throw domainHttpError(400, 'Formulir aksesoris belum lengkap.');
    }

    const cleanName = assertNonEmptyTrimmedString(
      body.name,
      VARCHAR_LIMITS.ACCESSORY_NAME,
      'Nama aksesoris'
    );
    const cleanDescription = validateOptionalTrimmedString(body.description, 'Deskripsi aksesoris');
    const cleanCategory = assertNonEmptyTrimmedString(
      body.category,
      VARCHAR_LIMITS.ACCESSORY_CATEGORY,
      'Kategori aksesoris'
    );
    if (typeof body.slot !== 'string' || !VALID_ACCESSORY_SLOTS.has(body.slot as AccessorySlot)) {
      throw domainHttpError(400, 'Slot aksesoris tidak valid.', 'INVALID_ENUM_VALUE');
    }
    if (
      body.rarity !== undefined &&
      (typeof body.rarity !== 'string' ||
        !VALID_ACCESSORY_RARITIES.has(body.rarity as AccessoryRarity))
    ) {
      throw domainHttpError(400, 'Rarity aksesoris tidak valid.', 'INVALID_ENUM_VALUE');
    }
    const cleanAssetRef = assertNonEmptyTrimmedString(
      body.assetReference,
      VARCHAR_LIMITS.ACCESSORY_ASSET_REF,
      'Referensi aset aksesoris'
    );
    const priceNum = parseFiniteInteger(body.price, 'Harga aksesoris', { min: 0 });
    const orderIndex = parseFiniteInteger(body.orderIndex, 'Urutan aksesoris (orderIndex)', {
      min: 1,
      defaultValue: 1,
    });

    return this.getRepos().companion.createAccessoryItem({
      name: cleanName,
      description: cleanDescription,
      category: cleanCategory,
      slot: body.slot,
      price: priceNum,
      assetReference: cleanAssetRef,
      rarity: body.rarity || 'COMMON',
      isActive: body.isActive !== false,
      orderIndex,
    });
  }

  async updateShopItem(
    id: string,
    body: {
      name?: string;
      description?: string;
      category?: string;
      slot?: AccessorySlot;
      price?: number | string;
      assetReference?: string;
      rarity?: AccessoryRarity;
      isActive?: boolean;
      orderIndex?: number | string;
    }
  ) {
    const updates: Partial<{
      name: string;
      description: string;
      category: string;
      slot: AccessorySlot;
      price: number;
      assetReference: string;
      rarity: AccessoryRarity;
      isActive: boolean;
      orderIndex: number;
    }> = {};

    if (body.name !== undefined) {
      updates.name = assertNonEmptyTrimmedString(
        body.name,
        VARCHAR_LIMITS.ACCESSORY_NAME,
        'Nama aksesoris'
      );
    }
    if (body.description !== undefined) {
      updates.description = validateOptionalTrimmedString(body.description, 'Deskripsi aksesoris');
    }
    if (body.category !== undefined) {
      updates.category = assertNonEmptyTrimmedString(
        body.category,
        VARCHAR_LIMITS.ACCESSORY_CATEGORY,
        'Kategori aksesoris'
      );
    }
    if (body.slot !== undefined) {
      if (typeof body.slot !== 'string' || !VALID_ACCESSORY_SLOTS.has(body.slot as AccessorySlot)) {
        throw domainHttpError(400, 'Slot aksesoris tidak valid.', 'INVALID_ENUM_VALUE');
      }
      updates.slot = body.slot;
    }
    if (body.price !== undefined) {
      updates.price = parseFiniteInteger(body.price, 'Harga aksesoris', { min: 0 });
    }
    if (body.assetReference !== undefined) {
      updates.assetReference = assertNonEmptyTrimmedString(
        body.assetReference,
        VARCHAR_LIMITS.ACCESSORY_ASSET_REF,
        'Referensi aset aksesoris'
      );
    }
    if (body.rarity !== undefined) {
      if (
        typeof body.rarity !== 'string' ||
        !VALID_ACCESSORY_RARITIES.has(body.rarity as AccessoryRarity)
      ) {
        throw domainHttpError(400, 'Rarity aksesoris tidak valid.', 'INVALID_ENUM_VALUE');
      }
      updates.rarity = body.rarity;
    }
    if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);
    if (body.orderIndex !== undefined) {
      updates.orderIndex = parseFiniteInteger(body.orderIndex, 'Urutan aksesoris (orderIndex)', {
        min: 1,
      });
    }

    const updated = await this.getRepos().companion.updateAccessoryItem(id, updates);
    if (!updated) {
      throw domainHttpError(404, 'Aksesoris tidak ditemukan.');
    }
    return updated;
  }

  async deleteShopItem(id: string) {
    const deleted = await this.getRepos().companion.deleteAccessoryItem(id);
    if (!deleted) {
      throw domainHttpError(404, 'Aksesoris tidak ditemukan.');
    }
  }

  async getRewardConfig() {
    return this.getRepos().companion.getRewardConfig();
  }

  async updateRewardConfig(body: {
    quizCorrectFirstTime?: number | string;
    challengeBonus?: number | string;
    moduleCompletionBonus?: number | string;
    modulePassBonus?: number | string;
    codingChallengeBonus?: number | string;
    welcomeBonus?: number | string;
  }) {
    const updates: Record<string, number> = {};
    const challengeReward =
      body.quizCorrectFirstTime !== undefined ? body.quizCorrectFirstTime : body.challengeBonus;
    if (challengeReward !== undefined) {
      updates.quizCorrectFirstTime = parseFiniteInteger(
        challengeReward,
        'Hadiah kuis benar pertama (quizCorrectFirstTime)',
        { min: 0 }
      );
    }

    const moduleReward =
      body.moduleCompletionBonus !== undefined ? body.moduleCompletionBonus : body.modulePassBonus;
    if (moduleReward !== undefined) {
      updates.moduleCompletionBonus = parseFiniteInteger(
        moduleReward,
        'Bonus kelulusan modul (moduleCompletionBonus)',
        { min: 0 }
      );
    }

    if (body.codingChallengeBonus !== undefined) {
      updates.codingChallengeBonus = parseFiniteInteger(
        body.codingChallengeBonus,
        'Bonus tantangan coding (codingChallengeBonus)',
        { min: 0 }
      );
    }
    if (body.welcomeBonus !== undefined) {
      updates.welcomeBonus = parseFiniteInteger(
        body.welcomeBonus,
        'Bonus selamat datang (welcomeBonus)',
        { min: 0 }
      );
    }

    return this.getRepos().companion.updateRewardConfig(updates);
  }

  async getAllCoinTransactions() {
    return this.getRepos().companion.getAllCoinTransactions();
  }

  async getAllCoinTransactionsPaginated(params: PaginationParams) {
    const { items, total } = await this.getRepos().companion.getAllCoinTransactionsPaginated({
      limit: params.limit,
      offset: params.offset,
    });
    return {
      transactions: items,
      pagination: buildPaginationMeta(total, params),
    };
  }

  async listAdminInvitations() {
    const raw = await this.getRepos().tokens.listAdminInvitations();
    return raw.map((inv) => {
      const safe = sanitizeAdminInvitation(inv);
      const isExpired = new Date(inv.expiresAt).getTime() < Date.now();
      return {
        ...safe,
        status: inv.status === 'PENDING' && isExpired ? 'EXPIRED' : inv.status,
      };
    });
  }

  async createAdminInvitation(input: {
    email?: unknown;
    name?: unknown;
    role?: unknown;
    actor?: User | null;
  }) {
    const { email, name, role, actor } = input;
    if (!email || typeof email !== 'string' || !name || typeof name !== 'string') {
      throw domainHttpError(400, 'Nama dan email calon administrator wajib diisi.');
    }
    const cleanName = assertStringMaxLength(
      name,
      VARCHAR_LIMITS.INVITATION_NAME,
      'Nama calon administrator'
    );
    if (cleanName.length < 2) {
      throw domainHttpError(400, 'Nama calon administrator minimal 2 karakter.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw domainHttpError(400, 'Format email tidak valid.');
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > VARCHAR_LIMITS.INVITATION_EMAIL) {
      throw domainHttpError(
        400,
        `Email calon administrator maksimal ${VARCHAR_LIMITS.INVITATION_EMAIL} karakter.`
      );
    }
    const assignedRole: 'ADMIN' | 'SUPER_ADMIN' =
      role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';

    return this.getRepos().runInTransaction('ADMIN_INVITATION_ACCEPTANCE', async (repos) => {
      const existingUser = await repos.users.findByEmail(normalizedEmail);
      if (existingUser) {
        throw domainHttpError(
          400,
          `Pengguna dengan email ${normalizedEmail} sudah terdaftar dalam sistem dengan role ${existingUser.role}.`
        );
      }

      await repos.tokens.revokePendingAdminInvitationsByEmail(normalizedEmail);

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const newInvitation = await repos.tokens.createAdminInvitation({
        email: normalizedEmail,
        name: cleanName,
        role: assignedRole,
        tokenHash,
        invitedByUserId: actor?.id || 'system',
        invitedByEmail: actor?.email || 'admin@system',
        expiresAt,
      });

      await repos.audit.recordAuditLog({
        action: 'ADMIN_INVITED',
        actorId: actor?.id || 'system',
        actorEmail: actor?.email || 'admin@system',
        targetEmail: normalizedEmail,
        details: {
          invitationId: newInvitation.id,
          role: assignedRole,
          name: cleanName,
          expiresAt,
        },
      });

      return {
        invitation: sanitizeAdminInvitation(newInvitation),
        token: rawToken,
        message: `Undangan untuk ${newInvitation.email} berhasil dibuat. Salin tautan undangan dan kirimkan ke calon administrator.`,
      };
    });
  }

  async revokeAdminInvitation(id: string, actor?: User | null) {
    const repos = this.getRepos();
    const invitation = await repos.tokens.findAdminInvitationById(id);
    if (!invitation) {
      throw domainHttpError(404, 'Undangan tidak ditemukan.');
    }
    if (invitation.status !== 'PENDING') {
      throw domainHttpError(
        400,
        `Undangan tidak dapat dicabut karena berstatus ${invitation.status}.`
      );
    }

    const success = await repos.tokens.revokeAdminInvitation(id);
    if (!success) {
      throw domainHttpError(500, 'Gagal mencabut undangan.');
    }

    await repos.audit.recordAuditLog({
      action: 'INVITATION_REVOKED',
      actorId: actor?.id || 'system',
      actorEmail: actor?.email || 'admin@system',
      targetEmail: invitation.email,
      details: { invitationId: id },
    });
  }

  async updateUserStatus(id: string, status: unknown, actor?: User | null) {
    if (status !== 'ACTIVE' && status !== 'INACTIVE') {
      throw domainHttpError(400, 'Status harus ACTIVE atau INACTIVE.');
    }

    return this.getRepos().runInTransaction('SUPER_ADMIN_PROTECTION', async (repos) => {
      const targetUser = await repos.users.findById(id);
      if (!targetUser) {
        throw domainHttpError(404, 'Pengguna tidak ditemukan.');
      }

      if (actor?.id === targetUser.id && status === 'INACTIVE') {
        throw domainHttpError(
          400,
          'Anda tidak dapat menonaktifkan akun Anda sendiri demi keamanan.'
        );
      }

      if (targetUser.role === 'SUPER_ADMIN' && status === 'INACTIVE') {
        const remainingActiveSuperAdmins = await repos.users.countActiveSuperAdmins(targetUser.id);
        if (remainingActiveSuperAdmins === 0) {
          throw domainHttpError(
            400,
            'Tidak dapat menonaktifkan satu-satunya Super Admin aktif di dalam sistem.'
          );
        }
      }

      const updated = await repos.users.updateStatus(id, status);
      if (!updated) {
        throw domainHttpError(500, 'Gagal memperbarui status pengguna.');
      }

      await repos.audit.recordAuditLog({
        action: status === 'ACTIVE' ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        actorId: actor?.id || 'system',
        actorEmail: actor?.email || 'admin@system',
        targetEmail: targetUser.email,
        details: {
          userId: targetUser.id,
          previousStatus: targetUser.status,
          newStatus: status,
        },
      });

      return {
        user: sanitizeUser(updated),
        message: `Status akun ${targetUser.name} (${targetUser.email}) berhasil diubah menjadi ${status}.`,
      };
    });
  }

  async updateUserRole(id: string, role: unknown, actor?: User | null) {
    if (typeof role !== 'string' || !['STUDENT', 'ADMIN', 'SUPER_ADMIN'].includes(role)) {
      throw domainHttpError(400, 'Role tidak valid.');
    }

    const nextRole = role as Role;

    return this.getRepos().runInTransaction('SUPER_ADMIN_PROTECTION', async (repos) => {
      const targetUser = await repos.users.findById(id);
      if (!targetUser) {
        throw domainHttpError(404, 'Pengguna tidak ditemukan.');
      }

      const previousRole = targetUser.role;
      const roleChanged = previousRole !== nextRole;

      if (previousRole === 'SUPER_ADMIN' && nextRole !== 'SUPER_ADMIN') {
        const remainingActiveSuperAdmins = await repos.users.countActiveSuperAdmins(targetUser.id);
        if (remainingActiveSuperAdmins === 0) {
          throw domainHttpError(
            400,
            'Tidak dapat mengubah role satu-satunya Super Admin aktif dalam sistem.'
          );
        }
      }

      const updated = await repos.users.updateRole(id, nextRole);
      if (!updated) {
        throw domainHttpError(500, 'Gagal memperbarui role pengguna.');
      }

      if (roleChanged) {
        try {
          await repos.sessions.deleteByUserId(id);
        } catch (revokeErr) {
          // PostgreSQL rolls back the entire transaction automatically when an error is thrown;
          // JSON driver lacks automatic rollback so restore the previous role explicitly.
          if (repos.driver !== 'postgres') {
            try {
              await repos.users.updateRole(id, previousRole);
            } catch (rollbackErr) {
              console.error(
                '[AdminService] Failed compensating role rollback after session revocation error:',
                sanitizePostgresErrorMessage(rollbackErr)
              );
            }
          }

          if (revokeErr instanceof AppError || revokeErr instanceof SourceFrozenError) {
            throw revokeErr;
          }
          const classified = classifyDatabaseError(revokeErr);
          if (classified) {
            throw classified;
          }
          throw new AppError(
            'Gagal mencabut sesi aktif pengguna saat mengubah role. Perubahan role dibatalkan.',
            {
              statusCode: 500,
              appCode: 'INTERNAL_ERROR',
              cause: revokeErr,
            }
          );
        }
      }

      await repos.audit.recordAuditLog({
        action: 'USER_ROLE_CHANGED',
        actorId: actor?.id || 'system',
        actorEmail: actor?.email || 'admin@system',
        targetEmail: targetUser.email,
        details: {
          userId: targetUser.id,
          oldRole: previousRole,
          newRole: nextRole,
          sessionsRevoked: roleChanged,
        },
      });

      return {
        user: sanitizeUser(updated),
        message: `Role pengguna ${targetUser.name} berhasil diubah menjadi ${nextRole}.`,
      };
    });
  }

  async getAuditLogs(limit = 100) {
    return this.getRepos().audit.getAuditLogs(limit);
  }

  async getAuditLogsPaginated(params: PaginationParams) {
    const { items, total } = await this.getRepos().audit.getAuditLogsPaginated({
      limit: params.limit,
      offset: params.offset,
    });
    return {
      logs: items,
      pagination: buildPaginationMeta(total, params),
    };
  }

  async getUserActivities(query: {
    search?: unknown;
    activity?: unknown;
    status?: unknown;
    dateFrom?: unknown;
    dateTo?: unknown;
    pagination: PaginationParams;
  }) {
    let search: string | undefined;
    if (query.search !== undefined && query.search !== null && query.search !== '') {
      if (typeof query.search !== 'string') {
        throw domainHttpError(400, 'Parameter pencarian harus berupa teks.');
      }
      const trimmed = query.search.trim();
      if (trimmed.length > 100) {
        throw domainHttpError(400, 'Kata kunci pencarian maksimal 100 karakter.');
      }
      if (trimmed) {
        search = trimmed;
      }
    }

    let activity: AuthActivityType | undefined;
    if (query.activity !== undefined && query.activity !== null && query.activity !== '' && query.activity !== 'ALL') {
      if (!isAuthActivityType(query.activity)) {
        throw domainHttpError(
          400,
          'Jenis aktivitas tidak valid. Gunakan REGISTER_SUCCESS, REGISTER_FAILED, LOGIN_SUCCESS, LOGIN_FAILED, atau LOGOUT.',
          'INVALID_ENUM_VALUE'
        );
      }
      activity = query.activity;
    }

    let status: AuthActivityStatus | undefined;
    if (query.status !== undefined && query.status !== null && query.status !== '' && query.status !== 'ALL') {
      if (!isAuthActivityStatus(query.status)) {
        throw domainHttpError(
          400,
          'Status aktivitas tidak valid. Gunakan SUCCESS atau FAILED.',
          'INVALID_ENUM_VALUE'
        );
      }
      status = query.status;
    }

    let dateFrom: string | undefined;
    if (query.dateFrom !== undefined && query.dateFrom !== null && query.dateFrom !== '') {
      if (typeof query.dateFrom !== 'string' || !parseIsoDateString(query.dateFrom)) {
        throw domainHttpError(400, 'Format tanggal awal tidak valid (gunakan YYYY-MM-DD).');
      }
      dateFrom = query.dateFrom.trim();
    }

    let dateTo: string | undefined;
    if (query.dateTo !== undefined && query.dateTo !== null && query.dateTo !== '') {
      if (typeof query.dateTo !== 'string' || !parseIsoDateString(query.dateTo)) {
        throw domainHttpError(400, 'Format tanggal akhir tidak valid (gunakan YYYY-MM-DD).');
      }
      dateTo = query.dateTo.trim();
    }

    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw domainHttpError(400, 'Tanggal awal tidak boleh melebihi tanggal akhir.');
    }

    const result = await this.getRepos().audit.getUserActivities({
      search,
      activity,
      status,
      dateFrom,
      dateTo,
      limit: query.pagination.limit,
      offset: query.pagination.offset,
    });

    return {
      activities: result.items,
      summary: result.summary,
      pagination: buildPaginationMeta(result.total, query.pagination),
    };
  }

  async listBackups() {
    return this.getRepos().backup.listBackups();
  }

  async getBackupOverview() {
    const driver = getActiveDriver();
    const backups = await this.getRepos().backup.listBackups();
    return {
      backups,
      driver,
      capabilities: {
        jsonBackupSupported: driver === 'json',
        managedRestoreSupported: driver === 'json',
      },
    };
  }

  async createBackup() {
    return this.getRepos().backup.createBackup('MANUAL');
  }

  async validateBackup(id: string) {
    return this.getRepos().backup.validateBackup(id);
  }

  async restoreBackup(id: string, actorEmail: string) {
    const result = await this.getRepos().backup.restoreBackup(id, actorEmail);
    if (!result.success) {
      throw domainHttpError(400, result.error || 'Gagal memulihkan database dari cadangan.');
    }
    return {
      success: true,
      safetyBackup: result.safetyBackup,
      restoredCounts: result.restoredCounts,
      message:
        'Database berhasil dipulihkan dari cadangan terpilih. Snapshot pengaman pra-pemulihan dibuat otomatis.',
    };
  }
}
