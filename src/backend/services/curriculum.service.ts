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
    let learningPathSlug: string | null = null;
    let moduleQuiz: {
      moduleId: string;
      hasQuiz: boolean;
      passed: boolean;
      bestScorePercentage: number | null;
    } | null = null;

    if (parentModule) {
      const [pathModules, allPaths, moduleQuestions] = await Promise.all([
        repos.curriculum.getModulesByPathId(parentModule.learningPathId, !isAdmin),
        repos.curriculum.getLearningPaths(!isAdmin),
        repos.challenges.getQuestionsByModuleId(parentModule.id, !isAdmin),
      ]);

      const parentPath = allPaths.find((p) => p.id === parentModule.learningPathId);
      learningPathSlug = parentPath?.slug ?? null;

      const sortedModules = [...pathModules].sort((a, b) => a.orderIndex - b.orderIndex);
      const pathModuleIds = sortedModules.map((m) => m.id);
      const allPathLessons = await repos.curriculum.getLessonsByModuleIds(pathModuleIds, !isAdmin);

      const lessonsByMod = new Map<string, Lesson[]>();
      for (const item of allPathLessons) {
        const list = lessonsByMod.get(item.moduleId);
        if (list) list.push(item);
        else lessonsByMod.set(item.moduleId, [item]);
      }

      const orderedPathLessons: Lesson[] = [];
      for (const mod of sortedModules) {
        const modLessons = (lessonsByMod.get(mod.id) ?? []).sort(
          (a, b) => a.orderIndex - b.orderIndex
        );
        orderedPathLessons.push(...modLessons);
      }

      const currentIndex = orderedPathLessons.findIndex((l) => l.id === lesson.id);
      if (currentIndex > 0) {
        prevLesson = {
          id: orderedPathLessons[currentIndex - 1].id,
          title: orderedPathLessons[currentIndex - 1].title,
        };
      }
      if (currentIndex >= 0 && currentIndex < orderedPathLessons.length - 1) {
        nextLesson = {
          id: orderedPathLessons[currentIndex + 1].id,
          title: orderedPathLessons[currentIndex + 1].title,
        };
      }

      if (moduleQuestions.length > 0) {
        let passed = false;
        let bestScorePercentage: number | null = null;
        if (user) {
          const attempts = await repos.challenges.getQuizAttemptsByUserId(user.id);
          const modAttempts = attempts.filter((a) => a.moduleId === parentModule.id);
          for (const attempt of modAttempts) {
            if (attempt.passed) passed = true;
            if (
              bestScorePercentage === null ||
              attempt.scorePercentage > bestScorePercentage
            ) {
              bestScorePercentage = attempt.scorePercentage;
            }
          }
        }
        moduleQuiz = {
          moduleId: parentModule.id,
          hasQuiz: true,
          passed,
          bestScorePercentage,
        };
      }
    }

    let progress: any = null;
    const challengeSubmissions: Record<
      string,
      {
        id: string;
        challengeId: string;
        answer: string;
        status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
        score: number;
        feedback: string;
        explanation?: string;
        submittedAt: string;
      }
    > = {};

    if (user) {
      progress = (await repos.progress.getLessonProgress(user.id, lesson.id)) || {
        status: 'NOT_STARTED',
      };

      if (challenges.length > 0) {
        const challengeIdSet = new Set(challenges.map((c) => c.id));
        const userSubmissions = await repos.challenges.getSubmissionsByUserId(user.id);

        // Prefer the latest ACCEPTED submission per challenge; fallback to latest attempt
        const bestByChallenge = new Map<string, (typeof userSubmissions)[number]>();
        for (const sub of userSubmissions) {
          if (!challengeIdSet.has(sub.challengeId)) continue;
          const existing = bestByChallenge.get(sub.challengeId);
          if (!existing) {
            bestByChallenge.set(sub.challengeId, sub);
            continue;
          }
          if (existing.status === 'ACCEPTED' && sub.status !== 'ACCEPTED') {
            continue;
          }
          if (sub.status === 'ACCEPTED' && existing.status !== 'ACCEPTED') {
            bestByChallenge.set(sub.challengeId, sub);
            continue;
          }
          if (new Date(sub.submittedAt).getTime() >= new Date(existing.submittedAt).getTime()) {
            bestByChallenge.set(sub.challengeId, sub);
          }
        }

        for (const [challengeId, sub] of bestByChallenge.entries()) {
          let explanation: string | undefined;
          // Strictly only return concept explanation after user has solved the challenge; never leak correctAnswer
          if (sub.status === 'ACCEPTED') {
            const ansDoc = await repos.challenges.getChallengeAnswerForEvaluation(challengeId);
            explanation = ansDoc?.explanation;
          }
          challengeSubmissions[challengeId] = {
            id: sub.id,
            challengeId: sub.challengeId,
            answer: sub.answer,
            status: sub.status,
            score: sub.score,
            feedback: sub.feedback,
            ...(explanation ? { explanation } : {}),
            submittedAt: sub.submittedAt,
          };
        }
      }
    }

    return {
      lesson,
      module: parentModule,
      learningPathSlug,
      blocks,
      challenges,
      challengeSubmissions,
      moduleQuiz,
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
    const [progresses, submissions, allPaths, allModules, allLessons] = await Promise.all([
      repos.progress.getUserAllProgress(userId),
      repos.challenges.getSubmissionsByUserId(userId),
      repos.curriculum.getLearningPaths(true),
      repos.curriculum.getAllModules(true),
      repos.curriculum.getAllLessons(),
    ]);

    const publishedLessons = allLessons.filter((l) => l.status === 'PUBLISHED');
    const publishedLessonById = new Map(publishedLessons.map((l) => [l.id, l]));

    // Build canonically ordered list of published lessons (path -> module -> lesson)
    const sortedPaths = [...allPaths].sort((a, b) => a.orderIndex - b.orderIndex);
    const modulesByPath = new Map<string, Module[]>();
    for (const mod of allModules) {
      const list = modulesByPath.get(mod.learningPathId);
      if (list) list.push(mod);
      else modulesByPath.set(mod.learningPathId, [mod]);
    }
    const lessonsByMod = new Map<string, Lesson[]>();
    for (const les of publishedLessons) {
      const list = lessonsByMod.get(les.moduleId);
      if (list) list.push(les);
      else lessonsByMod.set(les.moduleId, [les]);
    }

    const orderedPublishedLessons: Lesson[] = [];
    const lessonPathIdMap = new Map<string, string>();
    for (const p of sortedPaths) {
      const mods = (modulesByPath.get(p.id) ?? []).sort((a, b) => a.orderIndex - b.orderIndex);
      for (const m of mods) {
        const modLessons = (lessonsByMod.get(m.id) ?? []).sort(
          (a, b) => a.orderIndex - b.orderIndex
        );
        for (const les of modLessons) {
          orderedPublishedLessons.push(les);
          lessonPathIdMap.set(les.id, p.id);
        }
      }
    }
    // Include any remaining published lessons whose path/module order wasn't traversed
    const seenLessonIds = new Set(orderedPublishedLessons.map((l) => l.id));
    for (const les of publishedLessons) {
      if (!seenLessonIds.has(les.id)) {
        orderedPublishedLessons.push(les);
      }
    }

    const completedLessonIds = new Set(
      progresses
        .filter((p) => p.status === 'COMPLETED' && publishedLessonById.has(p.lessonId))
        .map((p) => p.lessonId)
    );

    // Deduplicate ACCEPTED submissions by challengeId (max score per unique challenge) to prevent XP inflation on retries
    const bestScoreByChallenge = new Map<string, number>();
    for (const sub of submissions) {
      if (sub.status !== 'ACCEPTED') continue;
      const prev = bestScoreByChallenge.get(sub.challengeId) ?? 0;
      if (sub.score > prev) {
        bestScoreByChallenge.set(sub.challengeId, sub.score);
      } else if (!bestScoreByChallenge.has(sub.challengeId)) {
        bestScoreByChallenge.set(sub.challengeId, sub.score);
      }
    }
    let totalPoints = 0;
    for (const score of bestScoreByChallenge.values()) {
      totalPoints += score;
    }

    // Smart next-step resolution for lastLesson so "Lanjutkan Materi" never loops on an already-completed lesson
    let lastLesson: Lesson | null = null;
    if (progresses.length > 0) {
      const sortedProg = [...progresses].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );

      // 1. Most recently updated IN_PROGRESS published lesson
      const latestInProgress = sortedProg.find(
        (p) => p.status === 'IN_PROGRESS' && publishedLessonById.has(p.lessonId)
      );
      if (latestInProgress) {
        lastLesson = publishedLessonById.get(latestInProgress.lessonId) || null;
      }

      // 2. Otherwise advance to the next incomplete lesson after the most recently completed lesson
      if (!lastLesson) {
        const latestCompleted = sortedProg.find(
          (p) => p.status === 'COMPLETED' && publishedLessonById.has(p.lessonId)
        );
        if (latestCompleted) {
          const completedPathId = lessonPathIdMap.get(latestCompleted.lessonId);
          const completedIdx = orderedPublishedLessons.findIndex(
            (l) => l.id === latestCompleted.lessonId
          );

          // Try next incomplete lesson in the same learning path first
          if (completedIdx >= 0 && completedPathId) {
            lastLesson =
              orderedPublishedLessons
                .slice(completedIdx + 1)
                .find(
                  (l) =>
                    lessonPathIdMap.get(l.id) === completedPathId &&
                    !completedLessonIds.has(l.id)
                ) ||
              orderedPublishedLessons.find(
                (l) =>
                  lessonPathIdMap.get(l.id) === completedPathId &&
                  !completedLessonIds.has(l.id)
              ) ||
              null;
          }

          // Else pick first incomplete published lesson across all paths
          if (!lastLesson) {
            lastLesson =
              orderedPublishedLessons.find((l) => !completedLessonIds.has(l.id)) ||
              publishedLessonById.get(latestCompleted.lessonId) ||
              null;
          }
        }
      }
    }

    if (!lastLesson && orderedPublishedLessons.length > 0) {
      lastLesson =
        orderedPublishedLessons.find((l) => !completedLessonIds.has(l.id)) ||
        orderedPublishedLessons[0];
    }

    return {
      progresses,
      stats: {
        completedLessonsCount: completedLessonIds.size,
        totalPublishedLessons: publishedLessons.length,
        totalPoints,
        completedChallengesCount: bestScoreByChallenge.size,
        overallProgressPercentage:
          publishedLessons.length > 0
            ? Math.round((completedLessonIds.size / publishedLessons.length) * 100)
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

    let previousAttempt: Awaited<
      ReturnType<RepositoryBundle['challenges']['getQuizAttemptsByUserId']>
    >[number] | null = null;
    let hasPassed = false;
    let bestScorePercentage: number | null = null;

    if (user) {
      const attempts = await repos.challenges.getQuizAttemptsByUserId(user.id);
      const modAttempts = attempts
        .filter((a) => a.moduleId === mod.id)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      if (modAttempts.length > 0) {
        const passedAttempts = modAttempts.filter((a) => a.passed);
        if (passedAttempts.length > 0) {
          hasPassed = true;
          previousAttempt = passedAttempts.reduce((best, curr) =>
            curr.scorePercentage > best.scorePercentage ? curr : best
          );
          bestScorePercentage = previousAttempt.scorePercentage;
        } else {
          previousAttempt = modAttempts[0];
          bestScorePercentage = modAttempts.reduce(
            (best, curr) => Math.max(best, curr.scorePercentage),
            0
          );
        }
      }
    }

    return {
      module: mod,
      questions,
      hasPassed,
      bestScorePercentage,
      previousAttempt,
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
