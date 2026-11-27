import type {
  AchievementBadge,
  LearningPath,
  Lesson,
  LessonProgress,
  Module,
  QuizAttempt,
  Submission,
} from '../../types';
import type { CapybaraAnimation, CapybaraExpression } from '../common/CapybaraMascot';
import type { CampStationKey } from './learning-camp-utils';
import { resolveStationKey } from './learning-camp-utils';

export type PathWithModules = {
  path: LearningPath;
  modules: (Module & { lessons: Lesson[] })[];
};

export interface PlaygroundCompletionRecord {
  id: string;
  challengeId: string;
  completedAt: string;
}

export interface GuildStudyDaysSummary {
  activeDaysCount: number;
  consecutiveStreakDays: number;
  hasStudyHistory: boolean;
}

export interface ContinueJourneyItem {
  path: LearningPath;
  languageKey: CampStationKey;
  module: Module;
  lesson: Lesson;
  lessonStatus: 'IN_PROGRESS' | 'COMPLETED';
  completedInPath: number;
  totalInPath: number;
  pathPercentage: number;
  completedInModule: number;
  totalInModule: number;
  isPathCompleted: boolean;
}

export interface ContinueJourneySummary {
  hasProgress: boolean;
  primaryItem: ContinueJourneyItem | null;
  secondaryItem: ContinueJourneyItem | null;
}

export interface RoyalTrophyShelfSummary {
  shelfBadges: AchievementBadge[];
  unlockedCount: number;
  totalCount: number;
}

export type AdventureLogKind =
  | 'lesson_completed'
  | 'lesson_opened'
  | 'challenge_accepted'
  | 'challenge_retry'
  | 'quiz_passed'
  | 'quiz_attempted'
  | 'playground_completed';

export interface AdventureLogEntry {
  id: string;
  kind: AdventureLogKind;
  title: string;
  subtitle: string;
  timestamp: string;
  statusLabel: string;
  isPositive: boolean;
  actionTarget:
    | { type: 'lesson'; lessonId: string }
    | { type: 'quiz'; moduleId: string }
    | { type: 'playground' };
}

export type RaraGuildPoseId =
  | 'greet'
  | 'point'
  | 'read'
  | 'celebrate'
  | 'encourage'
  | 'rest';

export interface RaraGuildStateResult {
  poseId: RaraGuildPoseId;
  poseLabel: string;
  expression: CapybaraExpression;
  animation: CapybaraAnimation;
  speechText: string;
}

export interface GuildWelcomeQuestSummary {
  hasNextStep: boolean;
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  target: { type: 'lesson'; lessonId: string } | { type: 'view'; view: string };
}

function toLocalDateKey(isoString?: string | null): string | null {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes distinct study days & streak strictly from real recorded timestamps.
 * Never fabricates activity days or streak numbers.
 */
export function computeGuildStudyDays(input: {
  progresses: LessonProgress[];
  submissions: Submission[];
  quizAttempts: QuizAttempt[];
  playgroundProgressList?: PlaygroundCompletionRecord[];
  referenceDate?: Date;
}): GuildStudyDaysSummary {
  const {
    progresses,
    submissions,
    quizAttempts,
    playgroundProgressList = [],
    referenceDate = new Date(),
  } = input;

  const daySet = new Set<string>();

  for (const p of progresses) {
    if (!p || p.status === 'NOT_STARTED') continue;
    const key = toLocalDateKey(p.completedAt || p.updatedAt);
    if (key) daySet.add(key);
  }

  for (const s of submissions) {
    const key = toLocalDateKey(s?.submittedAt);
    if (key) daySet.add(key);
  }

  for (const q of quizAttempts) {
    const key = toLocalDateKey(q?.createdAt);
    if (key) daySet.add(key);
  }

  for (const pg of playgroundProgressList) {
    const key = toLocalDateKey(pg?.completedAt);
    if (key) daySet.add(key);
  }

  const sortedDays = Array.from(daySet).sort();
  if (sortedDays.length === 0) {
    return {
      activeDaysCount: 0,
      consecutiveStreakDays: 0,
      hasStudyHistory: false,
    };
  }

  const todayKey = toLocalDateKey(referenceDate.toISOString());
  const yesterdayDate = new Date(referenceDate);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterdayDate.toISOString());

  const latestDay = sortedDays[sortedDays.length - 1];
  let streak = 0;

  if (latestDay === todayKey || latestDay === yesterdayKey) {
    const cursor = new Date(`${latestDay}T12:00:00`);
    while (true) {
      const key = toLocalDateKey(cursor.toISOString());
      if (!key || !daySet.has(key)) break;
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  return {
    activeDaysCount: sortedDays.length,
    consecutiveStreakDays: streak,
    hasStudyHistory: true,
  };
}

/**
 * Resolves Continue Your Journey items strictly from real recorded LessonProgress entries.
 * NOTE: Deliberately ignores backend `lastLesson` fallback when user has zero recorded progress,
 * so new students see the honest empty state ("Belum mulai belajar? Pilih bahasa...").
 */
export function resolveContinueJourneyData(input: {
  pathsWithModules: PathWithModules[];
  progresses: LessonProgress[];
}): ContinueJourneySummary {
  const { pathsWithModules, progresses } = input;

  const recordedProgress = progresses
    .filter((p) => p && (p.status === 'IN_PROGRESS' || p.status === 'COMPLETED'))
    .sort((a, b) => {
      const tA = new Date(a.updatedAt || a.completedAt || 0).getTime();
      const tB = new Date(b.updatedAt || b.completedAt || 0).getTime();
      return tB - tA;
    });

  if (recordedProgress.length === 0 || pathsWithModules.length === 0) {
    return {
      hasProgress: false,
      primaryItem: null,
      secondaryItem: null,
    };
  }

  const progressByLessonId = new Map<string, LessonProgress>();
  for (const p of progresses) {
    if (p && p.lessonId) {
      progressByLessonId.set(p.lessonId, p);
    }
  }

  const lessonLocator = new Map<
    string,
    { pathEntry: PathWithModules; module: Module; lesson: Lesson }
  >();

  for (const pathEntry of pathsWithModules) {
    const orderedMods = [...(pathEntry.modules || [])].sort(
      (a, b) => a.orderIndex - b.orderIndex
    );
    for (const mod of orderedMods) {
      const orderedLessons = [...(mod.lessons || [])].sort(
        (a, b) => a.orderIndex - b.orderIndex
      );
      for (const lesson of orderedLessons) {
        lessonLocator.set(lesson.id, { pathEntry, module: mod, lesson });
      }
    }
  }

  const buildItemForPath = (
    pathEntry: PathWithModules,
    preferredLessonId: string
  ): ContinueJourneyItem | null => {
    const orderedMods = [...(pathEntry.modules || [])].sort(
      (a, b) => a.orderIndex - b.orderIndex
    );
    const orderedPairs: { module: Module; lesson: Lesson }[] = [];
    for (const mod of orderedMods) {
      const lessons = [...(mod.lessons || [])].sort((a, b) => a.orderIndex - b.orderIndex);
      for (const lesson of lessons) {
        orderedPairs.push({ module: mod, lesson });
      }
    }
    if (orderedPairs.length === 0) return null;

    const totalInPath = orderedPairs.length;
    const completedInPath = orderedPairs.filter(
      ({ lesson }) => progressByLessonId.get(lesson.id)?.status === 'COMPLETED'
    ).length;
    const isPathCompleted = totalInPath > 0 && completedInPath === totalInPath;
    const pathPercentage =
      totalInPath > 0 ? Math.round((completedInPath / totalInPath) * 100) : 0;

    // Pick the active/next lesson in this path:
    // 1. If preferred lesson is still IN_PROGRESS, resume it directly.
    // 2. Otherwise pick the first incomplete lesson after preferred (or overall first incomplete).
    // 3. If all lessons completed, keep the most recently updated lesson.
    const prefIdx = orderedPairs.findIndex(({ lesson }) => lesson.id === preferredLessonId);
    const prefStatus = progressByLessonId.get(preferredLessonId)?.status;

    let chosen = prefIdx >= 0 ? orderedPairs[prefIdx] : orderedPairs[0];
    if (prefStatus === 'COMPLETED' && !isPathCompleted) {
      const nextAfterPref =
        prefIdx >= 0
          ? orderedPairs
              .slice(prefIdx + 1)
              .find(({ lesson }) => progressByLessonId.get(lesson.id)?.status !== 'COMPLETED')
          : undefined;
      const firstIncomplete = orderedPairs.find(
        ({ lesson }) => progressByLessonId.get(lesson.id)?.status !== 'COMPLETED'
      );
      chosen = nextAfterPref || firstIncomplete || chosen;
    }

    const chosenStatusRaw = progressByLessonId.get(chosen.lesson.id)?.status;
    const lessonStatus: 'IN_PROGRESS' | 'COMPLETED' =
      chosenStatusRaw === 'COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS';

    const modLessons = [...(chosen.module.lessons || [])];
    const totalInModule = modLessons.length;
    const completedInModule = modLessons.filter(
      (l) => progressByLessonId.get(l.id)?.status === 'COMPLETED'
    ).length;

    return {
      path: pathEntry.path,
      languageKey: resolveStationKey(pathEntry.path.language, pathEntry.path.slug),
      module: chosen.module,
      lesson: chosen.lesson,
      lessonStatus,
      completedInPath,
      totalInPath,
      pathPercentage,
      completedInModule,
      totalInModule,
      isPathCompleted,
    };
  };

  const items: ContinueJourneyItem[] = [];
  const seenPathIds = new Set<string>();

  for (const prog of recordedProgress) {
    const loc = lessonLocator.get(prog.lessonId);
    if (!loc) continue;
    if (seenPathIds.has(loc.pathEntry.path.id)) continue;
    seenPathIds.add(loc.pathEntry.path.id);

    const item = buildItemForPath(loc.pathEntry, prog.lessonId);
    if (item) {
      items.push(item);
    }
    if (items.length >= 2) break;
  }

  return {
    hasProgress: items.length > 0,
    primaryItem: items[0] || null,
    secondaryItem: items[1] || null,
  };
}

/**
 * Selects up to 4 real badges for the Royal Trophy Shelf:
 * - Most recently unlocked badges first
 * - Followed by the next available locked badges
 */
export function selectRoyalTrophyShelfBadges(
  badges: AchievementBadge[],
  maxItems = 4
): RoyalTrophyShelfSummary {
  if (!Array.isArray(badges) || badges.length === 0) {
    return {
      shelfBadges: [],
      unlockedCount: 0,
      totalCount: 0,
    };
  }

  const unlocked = badges
    .filter((b) => Boolean(b.isUnlocked))
    .sort((a, b) => {
      const tA = a.unlockedAt ? new Date(a.unlockedAt).getTime() : 0;
      const tB = b.unlockedAt ? new Date(b.unlockedAt).getTime() : 0;
      return tB - tA;
    });

  const locked = badges.filter((b) => !b.isUnlocked);

  const selected: AchievementBadge[] = [];
  for (const b of unlocked) {
    if (selected.length >= maxItems) break;
    selected.push(b);
  }
  for (const b of locked) {
    if (selected.length >= maxItems) break;
    selected.push(b);
  }

  return {
    shelfBadges: selected,
    unlockedCount: unlocked.length,
    totalCount: badges.length,
  };
}

const PLAYGROUND_CHALLENGE_LABELS: Record<string, string> = {
  'pg-js-1': 'Tantangan JS 1: Menyapa Dunia',
  'pg-js-2': 'Tantangan JS 2: Variabel & Konstanta',
  'pg-js-3': 'Tantangan JS 3: Operasi & Logika',
  'pg-js-4': 'Tantangan JS 4: Percabangan',
  'pg-js-5': 'Tantangan JS 5: Perulangan',
  'pg-js-6': 'Tantangan JS 6: Fungsi Modular',
  'pg-js-7': 'Tantangan JS 7: Array & Object',
  'pg-js-8': 'Tantangan JS 8: Proyek Mini',
  'pg-hc-1': 'Tantangan Web 1: Kartu Profil',
  'pg-hc-2': 'Tantangan Web 2: Tata Letak Flexbox',
  'pg-hc-3': 'Tantangan Web 3: Galeri Grid',
  'pg-py-1': 'Tantangan Python 1: Output Pertama',
};

/**
 * Builds up to 5 real chronological Adventure Log entries from user data.
 * Returns [] when no real activity exists so empty state renders cleanly.
 */
export function buildAdventureLogEntries(input: {
  progresses: LessonProgress[];
  submissions: Submission[];
  quizAttempts: QuizAttempt[];
  playgroundProgressList?: PlaygroundCompletionRecord[];
  pathsWithModules: PathWithModules[];
  maxItems?: number;
}): AdventureLogEntry[] {
  const {
    progresses,
    submissions,
    quizAttempts,
    playgroundProgressList = [],
    pathsWithModules,
    maxItems = 5,
  } = input;

  const lessonById = new Map<string, { lesson: Lesson; module: Module; path: LearningPath }>();
  const moduleById = new Map<string, { module: Module; path: LearningPath }>();

  for (const entry of pathsWithModules) {
    for (const mod of entry.modules || []) {
      moduleById.set(mod.id, { module: mod, path: entry.path });
      for (const lesson of mod.lessons || []) {
        lessonById.set(lesson.id, { lesson, module: mod, path: entry.path });
      }
    }
  }

  const rawEntries: AdventureLogEntry[] = [];

  for (const prog of progresses) {
    if (!prog || prog.status === 'NOT_STARTED') continue;
    const match = lessonById.get(prog.lessonId);
    const ts = prog.completedAt || prog.updatedAt;
    if (!ts) continue;

    if (prog.status === 'COMPLETED') {
      rawEntries.push({
        id: `prog-done-${prog.lessonId}`,
        kind: 'lesson_completed',
        title: match ? match.lesson.title : 'Materi diselesaikan',
        subtitle: match ? `${match.path.language} · ${match.module.title}` : 'Materi belajar',
        timestamp: ts,
        statusLabel: 'Selesai',
        isPositive: true,
        actionTarget: { type: 'lesson', lessonId: prog.lessonId },
      });
    } else {
      rawEntries.push({
        id: `prog-open-${prog.lessonId}`,
        kind: 'lesson_opened',
        title: match ? match.lesson.title : 'Materi dibuka',
        subtitle: match ? `${match.path.language} · ${match.module.title}` : 'Sedang dipelajari',
        timestamp: ts,
        statusLabel: 'Sedang dibuka',
        isPositive: true,
        actionTarget: { type: 'lesson', lessonId: prog.lessonId },
      });
    }
  }

  for (const sub of submissions) {
    if (!sub || !sub.submittedAt) continue;
    const isAccepted = sub.status === 'ACCEPTED';
    const previewAnswer =
      sub.answer.length > 34 ? `${sub.answer.slice(0, 34).trim()}...` : sub.answer;

    rawEntries.push({
      id: `sub-${sub.id}`,
      kind: isAccepted ? 'challenge_accepted' : 'challenge_retry',
      title: `Latihan: ${previewAnswer || 'Jawaban terkirim'}`,
      subtitle: sub.feedback || (isAccepted ? 'Jawaban tepat' : 'Perlu dicek ulang'),
      timestamp: sub.submittedAt,
      statusLabel: isAccepted ? `+${sub.score} XP` : 'Belum tepat',
      isPositive: isAccepted,
      actionTarget: { type: 'playground' },
    });
  }

  for (const attempt of quizAttempts) {
    if (!attempt || !attempt.createdAt) continue;
    const modMatch = moduleById.get(attempt.moduleId);
    rawEntries.push({
      id: `quiz-${attempt.id}`,
      kind: attempt.passed ? 'quiz_passed' : 'quiz_attempted',
      title: modMatch ? `Kuis ${modMatch.module.title}` : 'Kuis Modul',
      subtitle: `${attempt.correctAnswersCount}/${attempt.totalQuestions} benar · Skor ${attempt.scorePercentage}%`,
      timestamp: attempt.createdAt,
      statusLabel: attempt.passed ? 'Lulus' : 'Coba lagi',
      isPositive: attempt.passed,
      actionTarget: { type: 'quiz', moduleId: attempt.moduleId },
    });
  }

  for (const pg of playgroundProgressList) {
    if (!pg || !pg.completedAt) continue;
    rawEntries.push({
      id: `pg-${pg.id}`,
      kind: 'playground_completed',
      title: PLAYGROUND_CHALLENGE_LABELS[pg.challengeId] || `Eksperimen ${pg.challengeId}`,
      subtitle: 'Diselesaikan di Playground',
      timestamp: pg.completedAt,
      statusLabel: 'Selesai',
      isPositive: true,
      actionTarget: { type: 'playground' },
    });
  }

  return rawEntries
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, maxItems);
}

/**
 * Resolves Guild Welcome's single truthful next-step Parchment Quest Note & CTA.
 * Never fabricates daily missions or artificial rewards.
 */
export function resolveGuildWelcomeQuest(input: {
  isAuthenticated: boolean;
  continueSummary: ContinueJourneySummary;
  playgroundCompletedCount: number;
}): GuildWelcomeQuestSummary {
  const { isAuthenticated, continueSummary, playgroundCompletedCount } = input;

  if (!isAuthenticated) {
    return {
      hasNextStep: false,
      kicker: 'Papan Catatan Kerajaan',
      title: 'Pilih jalur belajarmu di Knowledge Kingdom',
      subtitle: 'Pelajari HTML, CSS, JavaScript, atau Python dari dasar bersama Rara.',
      ctaLabel: 'Jelajahi Jalur Belajar',
      target: { type: 'view', view: 'learning-paths' },
    };
  }

  if (continueSummary.primaryItem) {
    const item = continueSummary.primaryItem;
    if (item.isPathCompleted) {
      return {
        hasNextStep: true,
        kicker: `Fokus Berikutnya · ${item.path.language}`,
        title: 'Semua materi di jalur ini sudah tuntas',
        subtitle:
          playgroundCompletedCount > 0
            ? 'Yuk coba eksperimen bebas atau pilih bahasa baru di Jalur Belajar.'
            : 'Yuk uji kemampuanmu di Playground atau jelajahi bahasa lainnya.',
        ctaLabel: 'Lanjutkan Petualangan',
        target: { type: 'view', view: 'learning-paths' },
      };
    }

    return {
      hasNextStep: true,
      kicker: `Fokus Berikutnya · ${item.path.language}`,
      title: item.lesson.title,
      subtitle: `${item.module.title} · ${item.completedInPath}/${item.totalInPath} materi selesai`,
      ctaLabel: 'Lanjutkan Petualangan',
      target: { type: 'lesson', lessonId: item.lesson.id },
    };
  }

  return {
    hasNextStep: false,
    kicker: 'Langkah Pertama',
    title: 'Belum ada materi yang dibuka',
    subtitle: 'Pilih bahasa pemrograman pertamamu di peta Knowledge Kingdom.',
    ctaLabel: 'Lanjutkan Petualangan',
    target: { type: 'view', view: 'learning-paths' },
  };
}

export function resolveGuildRaraState(input: {
  isAuthenticated: boolean;
  hasProgress: boolean;
  completedLessonsCount: number;
  unlockedBadgesCount: number;
  lastLessonTitle?: string;
  activePoseOverride?: RaraGuildPoseId | null;
}): RaraGuildStateResult {
  const {
    isAuthenticated,
    hasProgress,
    completedLessonsCount,
    unlockedBadgesCount,
    lastLessonTitle,
    activePoseOverride,
  } = input;

  const pose: RaraGuildPoseId =
    activePoseOverride ||
    (unlockedBadgesCount > 0 && hasProgress
      ? 'celebrate'
      : hasProgress
      ? 'greet'
      : 'greet');

  switch (pose) {
    case 'point':
      return {
        poseId: 'point',
        poseLabel: 'Menunjuk Misi',
        expression: 'thinking',
        animation: 'look',
        speechText: hasProgress && lastLessonTitle
          ? `Catatan berikutnya ada di "${lastLessonTitle}". Yuk kita cek!`
          : 'Lihat papan catatan di samping—kita bisa mulai dari Jalur Belajar!',
      };
    case 'read':
      return {
        poseId: 'read',
        poseLabel: 'Membaca Jurnal',
        expression: 'reading',
        animation: 'breathing',
        speechText: hasProgress
          ? `Kamu sudah menuntaskan ${completedLessonsCount} materi. Pelan-pelan tapi pasti!`
          : 'Membuka jurnal baru selalu seru. Yuk pelajari materi pertamamu!',
      };
    case 'celebrate':
      return {
        poseId: 'celebrate',
        poseLabel: 'Merayakan',
        expression: 'celebrating',
        animation: 'celebrate',
        speechText:
          unlockedBadgesCount > 0
            ? 'Sudah ada pencapaian baru, nih! Keren banget progresmu!'
            : 'Yeay! Setiap langkah kecilmu di sini patut dirayakan!',
      };
    case 'encourage':
      return {
        poseId: 'encourage',
        poseLabel: 'Memberi Semangat',
        expression: 'motivation',
        animation: 'jump',
        speechText: 'Pelan-pelan aja, ya. Rara selalu siap menemani kamu belajar!',
      };
    case 'rest':
      return {
        poseId: 'rest',
        poseLabel: 'Beristirahat',
        expression: 'empty',
        animation: 'breathing',
        speechText: 'Istirahat sebentar nggak apa-apa, kok. Nanti lanjut lagi kalau sudah segar~',
      };
    case 'greet':
    default:
      return {
        poseId: 'greet',
        poseLabel: 'Menyapa',
        expression: 'greeting',
        animation: 'wave',
        speechText: !isAuthenticated
          ? 'Halo! Masuk dulu yuk biar progresmu tersimpan rapi di Guild Hall.'
          : hasProgress
          ? 'Halo! Senang melihatmu kembali. Yuk, lanjutkan materi yang kemarin.'
          : 'Halo! Selamat datang di markasmu. Pilih bahasa belajarmu, yuk!',
      };
  }
}

export function formatGuildRelativeDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Baru saja';
  if (diffMins < 60) return `${diffMins} menit lalu`;

  const todayKey = toLocalDateKey(now.toISOString());
  const entryKey = toLocalDateKey(isoTimestamp);
  const timeStr = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (entryKey === todayKey) {
    return `Hari ini · ${timeStr}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (entryKey === toLocalDateKey(yesterday.toISOString())) {
    return `Kemarin · ${timeStr}`;
  }

  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
}
