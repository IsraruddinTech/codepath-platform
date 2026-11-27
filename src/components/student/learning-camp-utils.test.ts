import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProgressMap,
  computeLearningMilestones,
  computePathProgressSummary,
  filterJournalModules,
  getCampStationConfig,
  getRaraStudyMessage,
  type ModuleWithLessons,
} from './learning-camp-utils.ts';
import type { Lesson, LessonProgress } from '../../types';

function makeLesson(id: string, moduleId: string, orderIndex: number, title: string, summary = 'Ringkasan'): Lesson {
  return {
    id,
    moduleId,
    title,
    slug: id,
    summary,
    objectives: [],
    estimatedMinutes: 10,
    orderIndex,
    status: 'PUBLISHED',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function makeModules(): ModuleWithLessons[] {
  return [
    {
      id: 'mod-1',
      learningPathId: 'lp-1',
      title: 'Modul 1 — Pengenalan',
      description: 'Dasar bahasa dan sintaks awal',
      orderIndex: 1,
      status: 'PUBLISHED',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      lessons: [
        makeLesson('les-1', 'mod-1', 1, 'Apa itu JavaScript', 'Mengenal peran JS di browser'),
        makeLesson('les-2', 'mod-1', 2, 'Console Log Pertama', 'Menulis output pertama'),
      ],
    },
    {
      id: 'mod-2',
      learningPathId: 'lp-1',
      title: 'Modul 2 — Perulangan',
      description: 'Belajar loop for dan while',
      orderIndex: 2,
      status: 'PUBLISHED',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      lessons: [
        makeLesson('les-3', 'mod-2', 1, 'Perulangan For', 'Menghitung iterasi berurutan'),
        makeLesson('les-4', 'mod-2', 2, 'Perulangan While', 'Iterasi berbasis kondisi'),
      ],
    },
  ];
}

test('getCampStationConfig configures 4 Creative Workshop stations with consistent Rara identity (no language costumes)', () => {
  const js = getCampStationConfig('JavaScript', 'javascript-untuk-pemula');
  const html = getCampStationConfig('HTML', 'html-fundamentals');
  const css = getCampStationConfig('CSS', 'modern-css');
  const py = getCampStationConfig('Python', 'python-dasar');

  assert.equal(js.stationName, 'JavaScript Idea Desk');
  assert.equal(html.stationName, 'HTML Structure Workshop');
  assert.equal(css.stationName, 'CSS Design Corner');
  assert.equal(py.stationName, 'Python Logic Studio');

  // Ensure no language-specific costume images or costume labels remain
  for (const station of [js, html, css, py]) {
    assert.equal('raraMascotImage' in station, false);
    assert.equal('raraCostumeLabel' in station, false);
  }
});

test('computePathProgressSummary ignores synthetic backend lastLesson when user has zero recorded progresses', () => {
  const modules = makeModules();
  const syntheticBackendDefault = makeLesson('les-1', 'mod-1', 1, 'Apa itu JavaScript');
  const summary = computePathProgressSummary(modules, [], syntheticBackendDefault);

  assert.equal(summary.totalLessons, 4);
  assert.equal(summary.completedLessons, 0);
  assert.equal(summary.remainingLessons, 4);
  assert.equal(summary.percentage, 0);
  assert.equal(summary.hasProgress, false);
  assert.equal(summary.lastOpenedLesson, null);
  assert.equal(summary.lastOpenedModule, null);
  assert.equal(summary.firstLesson?.id, 'les-1');
});

test('computePathProgressSummary computes real completion, completed modules, and most recently opened lesson', () => {
  const modules = makeModules();
  const progresses: LessonProgress[] = [
    { id: 'p1', userId: 'u1', lessonId: 'les-1', status: 'COMPLETED', updatedAt: '2026-01-02T00:00:00Z' },
    { id: 'p2', userId: 'u1', lessonId: 'les-2', status: 'COMPLETED', updatedAt: '2026-01-03T00:00:00Z' },
    { id: 'p3', userId: 'u1', lessonId: 'les-3', status: 'IN_PROGRESS', updatedAt: '2026-01-05T00:00:00Z' },
  ];
  const summary = computePathProgressSummary(modules, progresses, null);

  assert.equal(summary.totalLessons, 4);
  assert.equal(summary.completedLessons, 2);
  assert.equal(summary.inProgressLessons, 1);
  assert.equal(summary.remainingLessons, 2);
  assert.equal(summary.completedModulesCount, 1);
  assert.equal(summary.percentage, 50);
  assert.equal(summary.hasProgress, true);
  assert.equal(summary.activeModule?.id, 'mod-2');
  assert.equal(summary.continueLesson?.id, 'les-3');
  assert.equal(summary.lastOpenedLesson?.id, 'les-3');
  assert.equal(summary.lastOpenedModule?.id, 'mod-2');
});

test('filterJournalModules matches lesson titles, module titles, and ignores status filter when unavailable', () => {
  const modules = makeModules();
  const map = buildProgressMap([
    { id: 'p1', userId: 'u1', lessonId: 'les-1', status: 'COMPLETED', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 'p2', userId: 'u1', lessonId: 'les-3', status: 'IN_PROGRESS', updatedAt: '2026-01-02T00:00:00Z' },
  ]);

  const byLesson = filterJournalModules(modules, 'Console', 'ALL', map, true);
  assert.equal(byLesson.length, 1);
  assert.equal(byLesson[0].lessons.map((l) => l.id).join(','), 'les-2');

  const byModule = filterJournalModules(modules, 'Perulangan', 'ALL', map, true);
  assert.equal(byModule.length, 1);
  assert.equal(byModule[0].lessons.length, 2);

  const guestView = filterJournalModules(modules, '', 'COMPLETED', {}, false);
  assert.equal(guestView.length, 2);
});

test('getRaraStudyMessage returns truthful messages and consistent mascot expressions across events', () => {
  const guestOpen = getRaraStudyMessage({
    stationName: 'JavaScript Idea Desk',
    languageName: 'JavaScript',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    event: 'open_camp',
  });
  assert.equal(guestOpen.message, 'Halo! Mau mulai belajar hari ini?');
  assert.equal(guestOpen.mascotExpression, 'idle');

  const guestNote = getRaraStudyMessage({
    stationName: 'JavaScript Idea Desk',
    languageName: 'JavaScript',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    event: 'note',
  });
  assert.doesNotMatch(guestNote.message.toLowerCase(), /berhasil kamu selesaikan/);
  assert.equal(guestNote.mascotExpression, 'reading');

  const zeroProgressGreet = getRaraStudyMessage({
    stationName: 'Python Logic Studio',
    languageName: 'Python',
    isAuthenticated: true,
    progressLoaded: true,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 10,
    event: 'greet',
  });
  assert.match(zeroProgressGreet.message, /Santai saja/);
  assert.equal(zeroProgressGreet.mascotExpression, 'greeting');

  const oneDone = getRaraStudyMessage({
    stationName: 'HTML Structure Workshop',
    languageName: 'HTML',
    isAuthenticated: true,
    progressLoaded: true,
    completedCount: 1,
    inProgressCount: 0,
    totalCount: 10,
    event: 'open_camp',
  });
  assert.match(oneDone.message, /Satu materi berhasil kamu selesaikan/);
  assert.equal(oneDone.mascotExpression, 'celebrating');

  const zeroProgressOpen = getRaraStudyMessage({
    stationName: 'JavaScript Idea Desk',
    languageName: 'JavaScript',
    isAuthenticated: true,
    progressLoaded: true,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    event: 'open_camp',
  });
  assert.equal(zeroProgressOpen.message, 'Santai saja, kita mulai dari dasar.');

  const moduleOpen = getRaraStudyMessage({
    stationName: 'JavaScript Idea Desk',
    languageName: 'JavaScript',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    selectedModuleTitle: 'Modul 1 — Pengenalan',
    event: 'open_module',
  });
  assert.match(moduleOpen.message, /Yuk, kita pelajari satu per satu/);
  assert.equal(moduleOpen.mascotExpression, 'reading');

  const restAction = getRaraStudyMessage({
    stationName: 'CSS Design Corner',
    languageName: 'CSS',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 10,
    event: 'rest',
  });
  assert.equal(restAction.reactionMood, 'rest');
  assert.equal(restAction.mascotExpression, 'empty');
});

test('computeLearningMilestones never grants fake milestones to guests or zero-progress users', () => {
  const modules = makeModules();
  const emptySummary = computePathProgressSummary(modules, []);

  const guestMilestones = computeLearningMilestones({
    isAuthenticated: false,
    progressLoaded: false,
    summary: emptySummary,
    stationName: 'JavaScript Idea Desk',
  });
  assert.equal(guestMilestones.unlockedCount, 0);
  assert.ok(guestMilestones.milestones.every((m) => !m.unlocked));

  const realSummary = computePathProgressSummary(modules, [
    { id: 'p1', userId: 'u1', lessonId: 'les-1', status: 'COMPLETED', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 'p2', userId: 'u1', lessonId: 'les-2', status: 'COMPLETED', updatedAt: '2026-01-02T00:00:00Z' },
  ]);
  const realMilestones = computeLearningMilestones({
    isAuthenticated: true,
    progressLoaded: true,
    summary: realSummary,
    stationName: 'JavaScript Idea Desk',
  });
  assert.equal(realMilestones.milestones.find((m) => m.id === 'first_lesson')?.unlocked, true);
  assert.equal(realMilestones.milestones.find((m) => m.id === 'first_module')?.unlocked, true);
  assert.equal(realMilestones.milestones.find((m) => m.id === 'five_lessons')?.unlocked, false);
});
