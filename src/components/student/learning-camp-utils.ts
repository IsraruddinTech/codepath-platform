import type {
  AchievementBadge,
  Lesson,
  LessonProgress,
  LessonProgressStatus,
  Module,
} from '../../types';
import type { CapybaraExpression } from '../common/CapybaraMascot';

export type CampStationKey = 'javascript' | 'html' | 'css' | 'python';

export type LessonStatusFilter = 'ALL' | LessonProgressStatus;

export type RaraStudyEvent =
  | 'open_camp'
  | 'switch_station'
  | 'open_module'
  | 'continue_learning'
  | 'greet'
  | 'note'
  | 'rest'
  | 'search';

export interface CampStationConfig {
  key: CampStationKey;
  slug: string;
  stationName: string;
  shortLabel: string;
  languageName: string;
  campSubtitle: string;
  workshopFocusLabel: string;
  stickyNoteLabel: string;
  accentHex: string;
  accentSoftClass: string;
  accentTextClass: string;
  accentBorderClass: string;
  accentRingClass: string;
  progressBarClass: string;
}

export const CAMP_STATION_ORDER: CampStationKey[] = ['javascript', 'html', 'css', 'python'];

/**
 * Four Creative Workshop study stations.
 * NOTE: Rara's appearance NEVER changes per programming language ("ONE RARA. ONE CONSISTENT CHARACTER IDENTITY.").
 */
export const CAMP_STATIONS: Record<CampStationKey, CampStationConfig> = {
  javascript: {
    key: 'javascript',
    slug: 'javascript-untuk-pemula',
    stationName: 'JavaScript Idea Desk',
    shortLabel: 'JavaScript',
    languageName: 'JavaScript',
    campSubtitle: 'Alur logika, fungsi, dan interaksi halaman web',
    workshopFocusLabel: 'Papan konsep & catatan alur logika',
    stickyNoteLabel: 'Catatan Ide Logika',
    accentHex: '#C98A1E',
    accentSoftClass: 'bg-[#F4CA54]/18 dark:bg-[#F4CA54]/12',
    accentTextClass: 'text-[#8D5B0B] dark:text-[#F6D575]',
    accentBorderClass: 'border-[#DFB14B]/45 dark:border-[#F4CA54]/30',
    accentRingClass: 'focus-visible:ring-[#DFB14B]/45',
    progressBarClass: 'bg-[#D39624] dark:bg-[#F4CA54]',
  },
  html: {
    key: 'html',
    slug: 'html-fundamentals',
    stationName: 'HTML Structure Workshop',
    shortLabel: 'HTML',
    languageName: 'HTML',
    campSubtitle: 'Kerangka dokumen, hierarki, dan semantik web',
    workshopFocusLabel: 'Cetak biru struktur & sketsa kerangka',
    stickyNoteLabel: 'Sketsa Struktur',
    accentHex: '#C66442',
    accentSoftClass: 'bg-[#E37B54]/14 dark:bg-[#E37B54]/14',
    accentTextClass: 'text-[#A2492B] dark:text-[#F09B7A]',
    accentBorderClass: 'border-[#E37B54]/40 dark:border-[#E37B54]/30',
    accentRingClass: 'focus-visible:ring-[#E37B54]/45',
    progressBarClass: 'bg-[#C86442] dark:bg-[#EE8C66]',
  },
  css: {
    key: 'css',
    slug: 'modern-css',
    stationName: 'CSS Design Corner',
    shortLabel: 'CSS',
    languageName: 'CSS',
    campSubtitle: 'Tata letak, proporsi ruang, warna, & tipografi',
    workshopFocusLabel: 'Palet warna, pensil tata letak, & ruang baca',
    stickyNoteLabel: 'Komposisi Ruang',
    accentHex: '#3B6F8E',
    accentSoftClass: 'bg-[#4C87A8]/14 dark:bg-[#5BA1C7]/14',
    accentTextClass: 'text-[#2D5A75] dark:text-[#86C4E3]',
    accentBorderClass: 'border-[#4C87A8]/40 dark:border-[#5BA1C7]/30',
    accentRingClass: 'focus-visible:ring-[#4C87A8]/45',
    progressBarClass: 'bg-[#3B6F8E] dark:bg-[#66B2D9]',
  },
  python: {
    key: 'python',
    slug: 'python-dasar',
    stationName: 'Python Logic Studio',
    shortLabel: 'Python',
    languageName: 'Python',
    campSubtitle: 'Sintaks ringkas, struktur data, & pemecahan masalah',
    workshopFocusLabel: 'Jurnal pola pikir & alur algoritma bertahap',
    stickyNoteLabel: 'Pola Langkah',
    accentHex: '#597C5C',
    accentSoftClass: 'bg-[#78977A]/16 dark:bg-[#78977A]/16',
    accentTextClass: 'text-[#436146] dark:text-[#A5C6A7]',
    accentBorderClass: 'border-[#78977A]/45 dark:border-[#78977A]/35',
    accentRingClass: 'focus-visible:ring-[#78977A]/50',
    progressBarClass: 'bg-[#5D8060] dark:bg-[#8BB28E]',
  },
};

export function resolveStationKey(language?: string, slug?: string): CampStationKey {
  const s = (slug || '').toLowerCase().trim();
  const l = (language || '').toLowerCase().trim();

  if (s.includes('python') || l.includes('python') || l === 'py') return 'python';
  if (s.includes('css') || l.includes('css')) return 'css';
  if (s.includes('html') || l.includes('html')) return 'html';
  return 'javascript';
}

export function getCampStationConfig(language?: string, slug?: string): CampStationConfig {
  return CAMP_STATIONS[resolveStationKey(language, slug)];
}

export type ModuleWithLessons = Module & { lessons: Lesson[] };

export interface PathProgressSummary {
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  remainingLessons: number;
  completedModulesCount: number;
  totalModulesCount: number;
  percentage: number;
  hasProgress: boolean;
  isPathCompleted: boolean;
  activeModule: ModuleWithLessons | null;
  continueLesson: Lesson | null;
  lastOpenedLesson: Lesson | null;
  lastOpenedModule: ModuleWithLessons | null;
  firstLesson: Lesson | null;
}

export function buildProgressMap(progresses: LessonProgress[]): Record<string, LessonProgressStatus> {
  const map: Record<string, LessonProgressStatus> = {};
  for (const item of progresses) {
    if (item && item.lessonId) {
      map[item.lessonId] = item.status;
    }
  }
  return map;
}

export function computePathProgressSummary(
  modules: ModuleWithLessons[],
  progresses: LessonProgress[],
  _backendLastLesson?: Lesson | null
): PathProgressSummary {
  const orderedModules = [...modules].sort((a, b) => a.orderIndex - b.orderIndex);
  const progressMap = buildProgressMap(progresses);
  const lessonById = new Map<string, { lesson: Lesson; module: ModuleWithLessons }>();

  let totalLessons = 0;
  let completedLessons = 0;
  let inProgressLessons = 0;
  let completedModulesCount = 0;
  let firstLesson: Lesson | null = null;
  let firstInProgressLesson: Lesson | null = null;
  let firstInProgressModule: ModuleWithLessons | null = null;
  let firstIncompleteLesson: Lesson | null = null;
  let firstIncompleteModule: ModuleWithLessons | null = null;

  for (const mod of orderedModules) {
    const orderedLessons = [...(mod.lessons || [])].sort((a, b) => a.orderIndex - b.orderIndex);
    let modCompleted = 0;

    for (const lesson of orderedLessons) {
      totalLessons += 1;
      lessonById.set(lesson.id, { lesson, module: mod });
      if (!firstLesson) firstLesson = lesson;

      const status = progressMap[lesson.id] ?? 'NOT_STARTED';
      if (status === 'COMPLETED') {
        completedLessons += 1;
        modCompleted += 1;
      } else {
        if (status === 'IN_PROGRESS') {
          inProgressLessons += 1;
          if (!firstInProgressLesson) {
            firstInProgressLesson = lesson;
            firstInProgressModule = mod;
          }
        }
        if (!firstIncompleteLesson) {
          firstIncompleteLesson = lesson;
          firstIncompleteModule = mod;
        }
      }
    }

    if (orderedLessons.length > 0 && modCompleted === orderedLessons.length) {
      completedModulesCount += 1;
    }
  }

  // Strictly derive lastOpenedLesson ONLY from actual recorded LessonProgress entries in this path.
  let lastOpenedLesson: Lesson | null = null;
  let lastOpenedModule: ModuleWithLessons | null = null;

  const pathRecordedProgress = progresses
    .filter((p) => p && p.status !== 'NOT_STARTED' && lessonById.has(p.lessonId))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  if (pathRecordedProgress.length > 0) {
    const match = lessonById.get(pathRecordedProgress[0].lessonId);
    if (match) {
      lastOpenedLesson = match.lesson;
      lastOpenedModule = match.module;
    }
  }

  const remainingLessons = Math.max(0, totalLessons - completedLessons);
  const hasProgress = completedLessons > 0 || inProgressLessons > 0;
  const isPathCompleted = totalLessons > 0 && completedLessons === totalLessons;
  const percentage =
    totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

  let continueLesson: Lesson | null = null;
  let activeModule: ModuleWithLessons | null = orderedModules[0] || null;

  if (hasProgress) {
    if (firstInProgressLesson && firstInProgressModule) {
      continueLesson = firstInProgressLesson;
      activeModule = firstInProgressModule;
    } else if (lastOpenedLesson && lastOpenedModule && progressMap[lastOpenedLesson.id] !== 'COMPLETED') {
      continueLesson = lastOpenedLesson;
      activeModule = lastOpenedModule;
    } else if (firstIncompleteLesson && firstIncompleteModule) {
      continueLesson = firstIncompleteLesson;
      activeModule = firstIncompleteModule;
    } else if (orderedModules.length > 0) {
      activeModule = orderedModules[orderedModules.length - 1];
      const lastModLessons = activeModule.lessons || [];
      continueLesson = lastModLessons[lastModLessons.length - 1] || firstLesson;
    }
  } else {
    continueLesson = firstLesson;
  }

  return {
    totalLessons,
    completedLessons,
    inProgressLessons,
    remainingLessons,
    completedModulesCount,
    totalModulesCount: orderedModules.length,
    percentage,
    hasProgress,
    isPathCompleted,
    activeModule,
    continueLesson,
    lastOpenedLesson,
    lastOpenedModule,
    firstLesson,
  };
}

export interface FilteredJournalModule {
  module: ModuleWithLessons;
  lessons: Lesson[];
  totalModuleLessons: number;
  completedModuleLessons: number;
  inProgressModuleLessons: number;
}

export function filterJournalModules(
  modules: ModuleWithLessons[],
  searchQuery: string,
  statusFilter: LessonStatusFilter,
  progressMap: Record<string, LessonProgressStatus>,
  progressAvailable: boolean
): FilteredJournalModule[] {
  const q = searchQuery.toLowerCase().trim();
  const effectiveStatusFilter: LessonStatusFilter = progressAvailable ? statusFilter : 'ALL';

  const result: FilteredJournalModule[] = [];

  for (const mod of modules) {
    const allLessons = [...(mod.lessons || [])].sort((a, b) => a.orderIndex - b.orderIndex);
    const completedModuleLessons = allLessons.filter(
      (l) => progressMap[l.id] === 'COMPLETED'
    ).length;
    const inProgressModuleLessons = allLessons.filter(
      (l) => progressMap[l.id] === 'IN_PROGRESS'
    ).length;

    const moduleMatchesQuery =
      q.length === 0 ||
      (mod.title || '').toLowerCase().includes(q) ||
      (mod.description || '').toLowerCase().includes(q);

    const matchingLessons = allLessons.filter((lesson) => {
      const lessonStatus = progressMap[lesson.id] ?? 'NOT_STARTED';
      const matchesStatus =
        effectiveStatusFilter === 'ALL' || lessonStatus === effectiveStatusFilter;
      if (!matchesStatus) return false;

      if (q.length === 0) return true;
      const matchesLessonText =
        (lesson.title || '').toLowerCase().includes(q) ||
        (lesson.summary || '').toLowerCase().includes(q);
      return moduleMatchesQuery || matchesLessonText;
    });

    const keepModule =
      effectiveStatusFilter === 'ALL'
        ? matchingLessons.length > 0 || (moduleMatchesQuery && allLessons.length === 0)
        : matchingLessons.length > 0;

    if (keepModule) {
      result.push({
        module: mod,
        lessons: matchingLessons,
        totalModuleLessons: allLessons.length,
        completedModuleLessons,
        inProgressModuleLessons,
      });
    }
  }

  return result;
}

export interface RaraStudyMessageInput {
  stationName: string;
  languageName: string;
  isAuthenticated: boolean;
  progressLoaded: boolean;
  completedCount: number;
  inProgressCount: number;
  totalCount: number;
  activeModuleTitle?: string;
  selectedModuleTitle?: string;
  continueLessonTitle?: string;
  lastOpenedLessonTitle?: string;
  searchQuery?: string;
  event: RaraStudyEvent;
}

export interface RaraStudyMessageResult {
  headline: string;
  message: string;
  reactionMood: 'idle' | 'greeting' | 'reading' | 'rest';
  mascotExpression: CapybaraExpression;
}

export function getRaraStudyMessage(input: RaraStudyMessageInput): RaraStudyMessageResult {
  const {
    stationName,
    languageName,
    isAuthenticated,
    progressLoaded,
    completedCount,
    inProgressCount,
    totalCount,
    activeModuleTitle,
    selectedModuleTitle,
    continueLessonTitle,
    lastOpenedLessonTitle,
    searchQuery,
    event,
  } = input;

  const hasRecordedProgress =
    isAuthenticated && progressLoaded && (completedCount > 0 || inProgressCount > 0);
  const isAllCompleted =
    isAuthenticated && progressLoaded && totalCount > 0 && completedCount === totalCount;

  if (event === 'rest') {
    return {
      headline: 'Istirahat sebentar',
      message: hasRecordedProgress
        ? `Rehat sebentar, yuk. Catatan belajarmu di ${stationName} tersimpan pada ${completedCount} dari ${totalCount} materi.`
        : `Santai saja, kita mulai dari dasar. Istirahat sebentar di meja belajar sebelum membaca materi pertama ${languageName}.`,
      reactionMood: 'rest',
      mascotExpression: 'empty',
    };
  }

  if (event === 'greet') {
    return {
      headline: 'Menyapa Rara',
      message: hasRecordedProgress
        ? `Halo! Mau lanjut belajar ${languageName} hari ini? Kamu sudah menyelesaikan ${completedCount} materi.`
        : `Halo! Mau mulai belajar hari ini? Santai saja, kita mulai dari dasar ${languageName}.`,
      reactionMood: 'greeting',
      mascotExpression: 'greeting',
    };
  }

  if (event === 'note') {
    if (isAllCompleted) {
      return {
        headline: 'Catatan penutup',
        message: `Bagus! Semua ${totalCount} materi di ${stationName} berhasil kamu selesaikan.`,
        reactionMood: 'reading',
        mascotExpression: 'celebrating',
      };
    }
    if (completedCount > 0 && isAuthenticated && progressLoaded) {
      return {
        headline: 'Membaca catatan',
        message:
          completedCount === 1
            ? `Bagus! Satu materi berhasil kamu selesaikan.${lastOpenedLessonTitle ? ` Terakhir dibuka: "${lastOpenedLessonTitle}".` : ''}`
            : `Bagus! ${completedCount} dari ${totalCount} materi berhasil kamu selesaikan.${lastOpenedLessonTitle ? ` Terakhir dibuka: "${lastOpenedLessonTitle}".` : ''}`,
        reactionMood: 'reading',
        mascotExpression: 'reading',
      };
    }
    return {
      headline: 'Membuka catatan belajar',
      message: `Santai saja, kita mulai dari dasar. Buka Bab 01 di jurnal untuk membaca materi pertama ${languageName}.`,
      reactionMood: 'reading',
      mascotExpression: 'reading',
    };
  }

  if (event === 'search' && searchQuery && searchQuery.trim().length > 0) {
    return {
      headline: 'Menelusuri jurnal',
      message: `Mencari modul dan materi ${languageName} untuk kata kunci "${searchQuery.trim()}".`,
      reactionMood: 'reading',
      mascotExpression: 'thinking',
    };
  }

  if (event === 'open_module' && selectedModuleTitle) {
    return {
      headline: 'Membuka bab jurnal',
      message: hasRecordedProgress
        ? `Yuk, kita pelajari satu per satu di ${selectedModuleTitle}. Sudah ${completedCount} materi selesai di sini.`
        : `Yuk, kita pelajari satu per satu di ${selectedModuleTitle}.`,
      reactionMood: 'reading',
      mascotExpression: 'reading',
    };
  }

  if (event === 'continue_learning' && hasRecordedProgress) {
    return {
      headline: 'Melanjutkan materi',
      message: `Semangat! Kita lanjut dari materi terakhir, ya${continueLessonTitle ? ` — "${continueLessonTitle}"` : ''}.`,
      reactionMood: 'reading',
      mascotExpression: 'reading',
    };
  }

  if (isAllCompleted) {
    return {
      headline: `${stationName} tuntas`,
      message: `Bagus! Seluruh ${totalCount} materi di ${stationName} berhasil kamu selesaikan.`,
      reactionMood: 'greeting',
      mascotExpression: 'celebrating',
    };
  }

  if (event === 'switch_station') {
    return {
      headline: `Area ${stationName}`,
      message: hasRecordedProgress
        ? `Semangat! Kita lanjut dari materi terakhir, ya.${continueLessonTitle ? ` Berikutnya: ${continueLessonTitle}.` : ''}`
        : isAuthenticated && progressLoaded
        ? `Santai saja, kita mulai dari dasar ${languageName}.`
        : `Halo! Mau mulai belajar hari ini? Santai saja, kita mulai dari dasar ${languageName}.`,
      reactionMood: 'greeting',
      mascotExpression: hasRecordedProgress ? 'thinking' : 'greeting',
    };
  }

  if (hasRecordedProgress) {
    return {
      headline: 'Catatan progres',
      message:
        completedCount > 0
          ? completedCount === 1
            ? `Bagus! Satu materi berhasil kamu selesaikan.${activeModuleTitle ? ` Modul aktif: ${activeModuleTitle}.` : ''}`
            : `Bagus! ${completedCount} materi berhasil kamu selesaikan.${activeModuleTitle ? ` Modul aktif: ${activeModuleTitle}.` : ''}`
          : `Semangat! Kita lanjut dari materi terakhir, ya.${lastOpenedLessonTitle ? ` (${lastOpenedLessonTitle})` : ''}`,
      reactionMood: 'reading',
      mascotExpression: completedCount > 0 ? 'celebrating' : 'reading',
    };
  }

  if (isAuthenticated && progressLoaded) {
    return {
      headline: 'Mulai dari dasar',
      message: 'Santai saja, kita mulai dari dasar.',
      reactionMood: 'idle',
      mascotExpression: 'idle',
    };
  }

  return {
    headline: 'Meja belajar siap',
    message: 'Halo! Mau mulai belajar hari ini?',
    reactionMood: 'idle',
    mascotExpression: 'idle',
  };
}

export interface MilestoneItem {
  id: 'first_lesson' | 'first_module' | 'five_lessons' | 'complete_station';
  title: string;
  description: string;
  current: number;
  target: number;
  unlocked: boolean;
}

export interface LearningMilestonesSummary {
  milestones: MilestoneItem[];
  unlockedCount: number;
  unlockedBadgesCount: number;
  recentUnlockedBadgeTitle: string | null;
}

export function computeLearningMilestones(input: {
  isAuthenticated: boolean;
  progressLoaded: boolean;
  summary: PathProgressSummary;
  stationName: string;
  badges?: AchievementBadge[];
}): LearningMilestonesSummary {
  const { isAuthenticated, progressLoaded, summary, stationName, badges = [] } = input;
  const canEvaluate = isAuthenticated && progressLoaded;

  const completedLessons = canEvaluate ? summary.completedLessons : 0;
  const completedModules = canEvaluate ? summary.completedModulesCount : 0;
  const totalLessons = summary.totalLessons;

  const milestones: MilestoneItem[] = [
    {
      id: 'first_lesson',
      title: 'Materi Pertama',
      description: 'Menyelesaikan 1 materi pertama',
      current: Math.min(completedLessons, 1),
      target: 1,
      unlocked: canEvaluate && completedLessons >= 1,
    },
    {
      id: 'first_module',
      title: 'Modul Pertama',
      description: 'Menuntaskan seluruh isi 1 modul',
      current: Math.min(completedModules, 1),
      target: 1,
      unlocked: canEvaluate && completedModules >= 1,
    },
    {
      id: 'five_lessons',
      title: 'Lima Materi',
      description: 'Menyelesaikan 5 materi belajar',
      current: Math.min(completedLessons, 5),
      target: 5,
      unlocked: canEvaluate && completedLessons >= 5,
    },
    {
      id: 'complete_station',
      title: 'Tuntas 1 Bahasa',
      description: `Menyelesaikan semua materi ${stationName}`,
      current: totalLessons > 0 ? Math.min(completedLessons, totalLessons) : 0,
      target: totalLessons > 0 ? totalLessons : 1,
      unlocked: canEvaluate && summary.isPathCompleted,
    },
  ];

  const unlockedBadges = canEvaluate ? badges.filter((b) => b.isUnlocked) : [];

  return {
    milestones,
    unlockedCount: milestones.filter((m) => m.unlocked).length,
    unlockedBadgesCount: unlockedBadges.length,
    recentUnlockedBadgeTitle:
      unlockedBadges.length > 0 ? unlockedBadges[unlockedBadges.length - 1].title : null,
  };
}
