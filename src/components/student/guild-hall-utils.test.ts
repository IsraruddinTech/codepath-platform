import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdventureLogEntries,
  computeGuildStudyDays,
  resolveContinueJourneyData,
  resolveGuildRaraState,
  resolveGuildWelcomeQuest,
  selectRoyalTrophyShelfBadges,
  type PathWithModules,
} from './guild-hall-utils';
import type { AchievementBadge, LessonProgress, QuizAttempt, Submission } from '../../types';

const SAMPLE_PATHS: PathWithModules[] = [
  {
    path: {
      id: 'lp-js',
      title: 'JavaScript untuk Pemula',
      slug: 'javascript-untuk-pemula',
      description: 'Belajar JS',
      language: 'JavaScript',
      level: 'Pemula',
      orderIndex: 1,
      status: 'PUBLISHED',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    modules: [
      {
        id: 'mod-1',
        learningPathId: 'lp-js',
        title: 'Modul 1 — Pengenalan JavaScript',
        description: 'Dasar JS',
        orderIndex: 1,
        status: 'PUBLISHED',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        lessons: [
          {
            id: 'les-1-1',
            moduleId: 'mod-1',
            title: 'Apa itu JavaScript?',
            slug: 'apa-itu-js',
            summary: 'Intro',
            objectives: [],
            estimatedMinutes: 10,
            orderIndex: 1,
            status: 'PUBLISHED',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'les-1-2',
            moduleId: 'mod-1',
            title: 'Console & Output Pertama',
            slug: 'console-pertama',
            summary: 'Output',
            objectives: [],
            estimatedMinutes: 12,
            orderIndex: 2,
            status: 'PUBLISHED',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    ],
  },
  {
    path: {
      id: 'lp-py',
      title: 'Python Dasar',
      slug: 'python-dasar',
      description: 'Belajar Python',
      language: 'Python',
      level: 'Pemula',
      orderIndex: 4,
      status: 'PUBLISHED',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    modules: [
      {
        id: 'mod-py-1',
        learningPathId: 'lp-py',
        title: 'Modul 1 — Logika Python',
        description: 'Dasar Python',
        orderIndex: 1,
        status: 'PUBLISHED',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        lessons: [
          {
            id: 'les-py-1',
            moduleId: 'mod-py-1',
            title: 'Mengenal Print & Variabel',
            slug: 'print-variabel',
            summary: 'Python intro',
            objectives: [],
            estimatedMinutes: 8,
            orderIndex: 1,
            status: 'PUBLISHED',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    ],
  },
];

test('computeGuildStudyDays returns zero and hasStudyHistory=false when user has no recorded timestamps', () => {
  const empty = computeGuildStudyDays({
    progresses: [{ id: 'p0', userId: 'u1', lessonId: 'les-1-1', status: 'NOT_STARTED', updatedAt: '2026-11-26T10:00:00.000Z' }],
    submissions: [],
    quizAttempts: [],
    playgroundProgressList: [],
    referenceDate: new Date('2026-11-26T12:00:00.000Z'),
  });
  assert.equal(empty.activeDaysCount, 0);
  assert.equal(empty.consecutiveStreakDays, 0);
  assert.equal(empty.hasStudyHistory, false);
});

test('computeGuildStudyDays counts distinct real study days and consecutive streak accurately', () => {
  const res = computeGuildStudyDays({
    progresses: [
      {
        id: 'p1',
        userId: 'u1',
        lessonId: 'les-1-1',
        status: 'COMPLETED',
        completedAt: '2026-11-24T09:00:00.000Z',
        updatedAt: '2026-11-24T09:00:00.000Z',
      },
      {
        id: 'p2',
        userId: 'u1',
        lessonId: 'les-1-2',
        status: 'IN_PROGRESS',
        updatedAt: '2026-11-25T10:00:00.000Z',
      },
    ],
    submissions: [
      {
        id: 's1',
        userId: 'u1',
        challengeId: 'c1',
        answer: 'console.log(1)',
        status: 'ACCEPTED',
        score: 20,
        feedback: 'Benar',
        submittedAt: '2026-11-26T08:00:00.000Z',
      },
    ],
    quizAttempts: [],
    referenceDate: new Date('2026-11-26T12:00:00.000Z'),
  });

  assert.equal(res.hasStudyHistory, true);
  assert.equal(res.activeDaysCount, 3);
  assert.equal(res.consecutiveStreakDays, 3);
});

test('resolveContinueJourneyData returns empty state when user has zero recorded progress', () => {
  const result = resolveContinueJourneyData({
    pathsWithModules: SAMPLE_PATHS,
    progresses: [],
  });
  assert.equal(result.hasProgress, false);
  assert.equal(result.primaryItem, null);
  assert.equal(result.secondaryItem, null);
});

test('resolveContinueJourneyData recommends next incomplete lesson in active language & caps at max 2 paths', () => {
  const progresses: LessonProgress[] = [
    {
      id: 'p1',
      userId: 'u1',
      lessonId: 'les-1-1',
      status: 'COMPLETED',
      completedAt: '2026-11-26T10:00:00.000Z',
      updatedAt: '2026-11-26T10:00:00.000Z',
    },
    {
      id: 'p2',
      userId: 'u1',
      lessonId: 'les-py-1',
      status: 'IN_PROGRESS',
      updatedAt: '2026-11-25T10:00:00.000Z',
    },
  ];

  const result = resolveContinueJourneyData({
    pathsWithModules: SAMPLE_PATHS,
    progresses,
  });

  assert.equal(result.hasProgress, true);
  assert.equal(result.primaryItem?.path.language, 'JavaScript');
  assert.equal(result.primaryItem?.lesson.id, 'les-1-2');
  assert.equal(result.primaryItem?.completedInPath, 1);
  assert.equal(result.primaryItem?.totalInPath, 2);
  assert.equal(result.primaryItem?.pathPercentage, 50);
  assert.equal(result.secondaryItem?.path.language, 'Python');
  assert.equal(result.secondaryItem?.lesson.id, 'les-py-1');
});

test('selectRoyalTrophyShelfBadges limits shelf to max 4 items and prioritizes unlocked badges', () => {
  const badges: AchievementBadge[] = [
    { id: 'b1', code: 'A', title: 'Locked A', description: 'a', icon: 'Award', category: 'quiz', isUnlocked: false },
    { id: 'b2', code: 'B', title: 'Unlocked B', description: 'b', icon: 'Award', category: 'progress', isUnlocked: true, unlockedAt: '2026-11-25T10:00:00Z' },
    { id: 'b3', code: 'C', title: 'Locked C', description: 'c', icon: 'Award', category: 'quiz', isUnlocked: false },
    { id: 'b4', code: 'D', title: 'Unlocked D', description: 'd', icon: 'Award', category: 'milestone', isUnlocked: true, unlockedAt: '2026-11-26T10:00:00Z' },
    { id: 'b5', code: 'E', title: 'Locked E', description: 'e', icon: 'Award', category: 'milestone', isUnlocked: false },
  ];

  const shelf = selectRoyalTrophyShelfBadges(badges, 4);
  assert.equal(shelf.shelfBadges.length, 4);
  assert.equal(shelf.unlockedCount, 2);
  assert.equal(shelf.totalCount, 5);
  assert.equal(shelf.shelfBadges[0].id, 'b4');
  assert.equal(shelf.shelfBadges[1].id, 'b2');
});

test('buildAdventureLogEntries merges real activities chronologically descending capped at 5', () => {
  const progresses: LessonProgress[] = [
    {
      id: 'p1',
      userId: 'u1',
      lessonId: 'les-1-1',
      status: 'COMPLETED',
      completedAt: '2026-11-26T09:00:00.000Z',
      updatedAt: '2026-11-26T09:00:00.000Z',
    },
  ];
  const submissions: Submission[] = [
    {
      id: 's1',
      userId: 'u1',
      challengeId: 'c1',
      answer: 'print("ok")',
      status: 'ACCEPTED',
      score: 25,
      feedback: 'Mantap!',
      submittedAt: '2026-11-26T11:00:00.000Z',
    },
  ];
  const quizAttempts: QuizAttempt[] = [
    {
      id: 'q1',
      userId: 'u1',
      moduleId: 'mod-1',
      totalQuestions: 5,
      correctAnswersCount: 4,
      scorePercentage: 80,
      passed: true,
      answers: [],
      createdAt: '2026-11-26T10:00:00.000Z',
    },
  ];

  const entries = buildAdventureLogEntries({
    progresses,
    submissions,
    quizAttempts,
    playgroundProgressList: [
      { id: 'pg1', challengeId: 'pg-js-1', completedAt: '2026-11-26T12:00:00.000Z' },
    ],
    pathsWithModules: SAMPLE_PATHS,
    maxItems: 5,
  });

  assert.equal(entries.length, 4);
  assert.equal(entries[0].kind, 'playground_completed');
  assert.equal(entries[1].kind, 'challenge_accepted');
  assert.equal(entries[2].kind, 'quiz_passed');
  assert.equal(entries[3].kind, 'lesson_completed');
});

test('resolveGuildWelcomeQuest and resolveGuildRaraState never invent fake missions or progress', () => {
  const emptyJourney = resolveContinueJourneyData({ pathsWithModules: SAMPLE_PATHS, progresses: [] });
  const quest = resolveGuildWelcomeQuest({
    isAuthenticated: true,
    continueSummary: emptyJourney,
    playgroundCompletedCount: 0,
  });
  assert.equal(quest.hasNextStep, false);
  assert.equal(quest.target.type, 'view');

  const raraRest = resolveGuildRaraState({
    isAuthenticated: true,
    hasProgress: false,
    completedLessonsCount: 0,
    unlockedBadgesCount: 0,
    activePoseOverride: 'rest',
  });
  assert.equal(raraRest.expression, 'empty');
  assert.equal(raraRest.poseId, 'rest');
});
