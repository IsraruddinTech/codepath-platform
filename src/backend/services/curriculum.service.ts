import { domainHttpError } from '../infrastructure/error-classifier';
import {
  buildPaginationMeta,
  type PaginationMetadata,
  type PaginationParams,
} from '../infrastructure/validation';
import type { RepositoryBundle } from '../repositories/interfaces';
import type { ChallengeOption, Lesson, LessonProgressStatus, Module, User } from '../repositories/types';
import { BADGES_CATALOG } from '../seed-data';
import { isAdminOrSuperAdmin } from './auth.service';

export class CurriculumService {
  constructor(private readonly getRepos: () => RepositoryBundle) {}

  async getLearningPaths(user?: User | null) {
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);
    const onlyPublished = !isAdmin;

    const [paths, allModules] = await Promise.all([
      repos.curriculum.getLearningPaths(onlyPublished),
      repos.curriculum.getAllModules(onlyPublished),
    ]);

    const moduleIds = allModules.map((m) => m.id);
    const lessonCountsByModuleId = await repos.curriculum.getLessonCountsByModuleIds(
      moduleIds,
      onlyPublished
    );

    const modulesByPathId = new Map<string, Module[]>();
    for (const mod of allModules) {
      const list = modulesByPathId.get(mod.learningPathId);
      if (list) list.push(mod);
      else modulesByPathId.set(mod.learningPathId, [mod]);
    }

    return paths.map((p) => {
      const pathModules = modulesByPathId.get(p.id) ?? [];
      const totalLessons = pathModules.reduce(
        (sum, m) => sum + (lessonCountsByModuleId[m.id] ?? 0),
        0
      );
      return {
        ...p,
        modulesCount: pathModules.length,
        lessonsCount: totalLessons,
      };
    });
  }

  async getLearningPathBySlug(slug: string, user?: User | null) {
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);
    const onlyPublished = !isAdmin;
    const pathDoc = await repos.curriculum.getLearningPathBySlug(slug);
    if (!pathDoc) {
      throw domainHttpError(404, 'Jalur pembelajaran tidak ditemukan.');
    }
    if (pathDoc.status !== 'PUBLISHED' && !isAdmin) {
      throw domainHttpError(403, 'Jalur pembelajaran ini belum dipublikasikan.');
    }

    const modules = await repos.curriculum.getModulesByPathId(pathDoc.id, onlyPublished);
    const allLessons = await repos.curriculum.getLessonsByModuleIds(
      modules.map((m) => m.id),
      onlyPublished
    );

    const lessonsByModuleId = new Map<string, Lesson[]>();
    for (const lesson of allLessons) {
      const list = lessonsByModuleId.get(lesson.moduleId);
      if (list) list.push(lesson);
      else lessonsByModuleId.set(lesson.moduleId, [lesson]);
    }

    const modulesWithLessons = modules.map((m) => ({
      ...m,
      lessons: lessonsByModuleId.get(m.id) ?? [],
    }));

    return {
      path: pathDoc,
      modules: modulesWithLessons,
    };
  }

  async getModuleById(id: string, user?: User | null) {
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);
    const mod = await repos.curriculum.getModuleById(id);
    if (!mod) {
      throw domainHttpError(404, 'Modul tidak ditemukan.');
    }
    if (mod.status !== 'PUBLISHED' && !isAdmin) {
      throw domainHttpError(403, 'Modul ini belum dipublikasikan.');
    }

    const lessons = await repos.curriculum.getLessonsByModuleId(mod.id, !isAdmin);
    return { module: mod, lessons };
  }

  async getLessonDetail(id: string, user?: User | null) {
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);

    const lesson = await repos.curriculum.getLessonById(id);
    if (!lesson) {
      throw domainHttpError(404, 'Materi tidak ditemukan.');
    }
    if (lesson.status !== 'PUBLISHED' && !isAdmin) {
      throw domainHttpError(403, 'Materi ini masih dalam status draft atau arsip.');
    }

    const blocks = await repos.curriculum.getBlocksByLessonId(lesson.id);

    // Public challenge projection without secret challenge_answers
    const rawChallenges = await repos.challenges.getChallengesByLessonId(lesson.id, !isAdmin);
    const allOptions = await repos.challenges.getChallengeOptionsByChallengeIds(
      rawChallenges.map((c) => c.id)
    );
    const optionsByChallengeId = new Map<string, ChallengeOption[]>();
    for (const opt of allOptions) {
      const list = optionsByChallengeId.get(opt.challengeId);
      if (list) list.push(opt);
      else optionsByChallengeId.set(opt.challengeId, [opt]);
    }
    const challenges = rawChallenges.map((c) => ({
      ...c,
      options: optionsByChallengeId.get(c.id) ?? [],
    }));

    const parentModule = await repos.curriculum.getModuleById(lesson.moduleId);
    let prevLesson: { id: string; title: string } | null = null;
    let nextLesson: { id: string; title: string } | null = null;

    if (parentModule) {
      const siblingLessons = await repos.curriculum.getLessonsByModuleId(parentModule.id, !isAdmin);
      const currentIndex = siblingLessons.findIndex((l) => l.id === lesson.id);
      if (currentIndex > 0) {
        prevLesson = {
          id: siblingLessons[currentIndex - 1].id,
          title: siblingLessons[currentIndex - 1].title,
        };
      }
      if (currentIndex >= 0 && currentIndex < siblingLessons.length - 1) {
        nextLesson = {
          id: siblingLessons[currentIndex + 1].id,
          title: siblingLessons[currentIndex + 1].title,
        };
      }
    }

    let progress: any = null;
    if (user) {
      progress = (await repos.progress.getLessonProgress(user.id, lesson.id)) || {
        status: 'NOT_STARTED',
      };
    }

    return {
      lesson,
      module: parentModule,
      blocks,
      challenges,
      prevLesson,
      nextLesson,
      progress,
    };
  }

  async updateLessonProgress(
    userId: string,
    lessonId: string,
    status: unknown,
    user?: User | null
  ) {
    if (
      typeof status !== 'string' ||
      !['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'].includes(status)
    ) {
      throw domainHttpError(400, 'Status progres tidak valid.');
    }

    const repos = this.getRepos();
    const lesson = await repos.curriculum.getLessonById(lessonId);
    if (!lesson) {
      throw domainHttpError(404, 'Materi tidak ditemukan.');
    }
    if (lesson.status !== 'PUBLISHED' && !isAdminOrSuperAdmin(user)) {
      throw domainHttpError(403, 'Materi ini belum dipublikasikan.');
    }

    return repos.progress.upsertLessonProgress(userId, lesson.id, status as LessonProgressStatus);
  }

  /**
   * Security-aligned challenge lookup (Section E.2):
   * - Draft / unpublished challenges return 403 for STUDENT / unauthenticated callers
   * - ADMIN and SUPER_ADMIN may access unpublished challenges for CMS inspection
   * - challenge_answers are NEVER included in public responses
   */
  async getChallengePublic(id: string, user?: User | null) {
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);

    const challenge = await repos.challenges.getChallengeById(id);
    if (!challenge) {
      throw domainHttpError(404, 'Tantangan tidak ditemukan.');
    }

    if (!challenge.published && !isAdmin) {
      throw domainHttpError(403, 'Latihan ini belum dipublikasikan.');
    }

    const options = await repos.challenges.getChallengeOptions(challenge.id);
    return {
      ...challenge,
      options,
    };
  }

  async getUserSubmissions(userId: string) {
    return this.getRepos().challenges.getSubmissionsByUserId(userId);
  }

  async getUserSubmissionsPaginated(
    userId: string,
    params: PaginationParams
  ): Promise<{ submissions: Awaited<ReturnType<CurriculumService['getUserSubmissions']>>; pagination: PaginationMetadata }> {
    const { items, total } = await this.getRepos().challenges.getSubmissionsByUserIdPaginated(
      userId,
      { limit: params.limit, offset: params.offset }
    );
    return {
      submissions: items,
      pagination: buildPaginationMeta(total, params),
    };
  }

  async getStudentProgressDashboard(userId: string) {
    const repos = this.getRepos();
    const progresses = await repos.progress.getUserAllProgress(userId);
    const submissions = await repos.challenges.getSubmissionsByUserId(userId);

    const completedLessons = progresses.filter((p) => p.status === 'COMPLETED');
    const publishedLessons = (await repos.curriculum.getAllLessons()).filter(
      (l) => l.status === 'PUBLISHED'
    );

    const totalPoints = submissions
      .filter((s) => s.status === 'ACCEPTED')
      .reduce((acc, curr) => acc + curr.score, 0);

    let lastLesson: any = null;
    if (progresses.length > 0) {
      const sortedProg = [...progresses].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      lastLesson = (await repos.curriculum.getLessonById(sortedProg[0].lessonId)) || null;
    }

    if (!lastLesson && publishedLessons.length > 0) {
      lastLesson = publishedLessons[0];
    }

    return {
      progresses,
      stats: {
        completedLessonsCount: completedLessons.length,
        totalPublishedLessons: publishedLessons.length,
        totalPoints,
        completedChallengesCount: submissions.filter((s) => s.status === 'ACCEPTED').length,
        overallProgressPercentage:
          publishedLessons.length > 0
            ? Math.round((completedLessons.length / publishedLessons.length) * 100)
            : 0,
      },
      lastLesson,
    };
  }

  async getModuleQuizPublic(moduleId: string, user?: User | null) {
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);
    const mod = await repos.curriculum.getModuleById(moduleId);
    if (!mod) {
      throw domainHttpError(404, 'Modul tidak ditemukan.');
    }
    if (mod.status !== 'PUBLISHED' && !isAdmin) {
      throw domainHttpError(403, 'Modul ini belum dipublikasikan.');
    }

    const rawQuestions = await repos.challenges.getQuestionsByModuleId(moduleId, !isAdmin);
    const allOptions = await repos.challenges.getChallengeOptionsByChallengeIds(
      rawQuestions.map((q) => q.id)
    );
    const optionsByChallengeId = new Map<string, ChallengeOption[]>();
    for (const opt of allOptions) {
      const list = optionsByChallengeId.get(opt.challengeId);
      if (list) list.push(opt);
      else optionsByChallengeId.set(opt.challengeId, [opt]);
    }
    const questions = rawQuestions.map((q) => ({
      ...q,
      options: optionsByChallengeId.get(q.id) ?? [],
    }));

    return {
      module: mod,
      questions,
    };
  }

  async getUserQuizAttempts(userId: string) {
    return this.getRepos().challenges.getQuizAttemptsByUserId(userId);
  }

  async getUserQuizAttemptsPaginated(
    userId: string,
    params: PaginationParams
  ): Promise<{ attempts: Awaited<ReturnType<CurriculumService['getUserQuizAttempts']>>; pagination: PaginationMetadata }> {
    const { items, total } = await this.getRepos().challenges.getQuizAttemptsByUserIdPaginated(
      userId,
      { limit: params.limit, offset: params.offset }
    );
    return {
      attempts: items,
      pagination: buildPaginationMeta(total, params),
    };
  }

  async getUserBadgesWithStatus(userId: string) {
    const userBadges = await this.getRepos().progress.getUserBadges(userId);
    return BADGES_CATALOG.map((b) => {
      const userBadge = userBadges.find((ub) => ub.badgeCode === b.code);
      return {
        ...b,
        isUnlocked: !!userBadge,
        unlockedAt: userBadge?.unlockedAt,
      };
    });
  }
}
