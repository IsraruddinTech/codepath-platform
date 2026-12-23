import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import cookieParser from 'cookie-parser';
import { drizzle } from 'drizzle-orm/pglite';
import express from 'express';
import * as schema from '../db/schema';
import { createApiRouter } from './api';
import { createTestDatabase } from './db';
import type { RepositoryBundle } from './repositories/interfaces';
import { createJsonRepositoryBundle } from './repositories/json';
import { createPostgresRepositoryBundle } from './repositories/postgres';
import type { PgExecutor } from './repositories/postgres/mappers';
import { resetAuthRateLimiters } from './services/auth.service';

interface TestHarness {
  driver: 'json' | 'postgres';
  baseUrl: string;
  repos: RepositoryBundle;
  ids: {
    pathSlug: string;
    module1Id: string;
    module2Id: string;
    lesson1Id: string;
    lesson2Id: string;
    lesson1Challenges: Array<{ id: string; correctAnswer: string; wrongAnswer: string }>;
    quizAnswers: Record<string, string>;
    skinGoldenId: string;
    hatId: string;
    eyewearId: string;
  };
  close: () => Promise<void>;
}

const MIGRATION_FILES = [
  '0000_volatile_silver_fox.sql',
  '0001_lean_starbolt.sql',
  '0002_mushy_iron_patriot.sql',
  '0003_shared_ip_rate_limits.sql',
];

const TEST_RATE_LIMIT_HMAC_SECRET = 'codepath-sync-regression-test-hmac-secret-9e8d7c6b5a4f3e2d';

async function createIsolatedJsonHarness(): Promise<TestHarness> {
  resetAuthRateLimiters();
  const fixture = createTestDatabase();
  const repos = createJsonRepositoryBundle(() => fixture.db);

  let server: ReturnType<express.Express['listen']> | undefined;
  try {
    // Discover real seeded curriculum entities (first published path with >=2 modules)
    const paths = await repos.curriculum.getLearningPaths(true);
    const pathEntity = paths.find((p) => p.slug === 'javascript-dasar') || paths[0];
    assert.ok(pathEntity, 'Seeded learning path must exist');

    const modules = await repos.curriculum.getModulesByPathId(pathEntity.id, true);
    assert.ok(modules.length >= 2, 'Path must have at least 2 published modules');
    const module1 = modules[0];
    const module2 = modules[1];

    const m1Lessons = await repos.curriculum.getLessonsByModuleId(module1.id, true);
    const m2Lessons = await repos.curriculum.getLessonsByModuleId(module2.id, true);
    assert.ok(m1Lessons.length >= 1 && m2Lessons.length >= 1);
    // Pick the LAST lesson of Module 1 so nextLesson crosses into Module 2's first lesson
    const lesson1 = m1Lessons[m1Lessons.length - 1];
    const lesson2 = m2Lessons[0];

    const rawChallenges = await repos.challenges.getChallengesByLessonId(lesson1.id, true);
    assert.ok(rawChallenges.length >= 1, 'Lesson 1 must have at least 1 challenge');
    const lesson1Challenges: Array<{ id: string; correctAnswer: string; wrongAnswer: string }> = [];
    for (const ch of rawChallenges) {
      const ans = await repos.challenges.getChallengeAnswerForEvaluation(ch.id);
      assert.ok(ans, `Answer for challenge ${ch.id} must exist`);
      lesson1Challenges.push({
        id: ch.id,
        correctAnswer: ans.correctAnswer,
        wrongAnswer:
          ans.correctAnswer === 'WRONG_ANSWER_ZZZ' ? 'DIFFERENT_WRONG_ZZZ' : 'WRONG_ANSWER_ZZZ',
      });
    }

    // Gather module 1 quiz answers
    const quizQuestions = await repos.challenges.getQuestionsByModuleId(module1.id, true);
    assert.ok(quizQuestions.length >= 1, 'Module 1 must have quiz questions');
    const quizAnswers: Record<string, string> = {};
    for (const q of quizQuestions) {
      const ans = await repos.challenges.getChallengeAnswerForEvaluation(q.id);
      assert.ok(ans);
      quizAnswers[q.id] = ans.correctAnswer;
    }

    const catalog = await repos.companion.getAccessoryCatalog(true);
    const skinGolden = catalog.find((c) => c.slot === 'skin' && c.assetReference === 'skin_golden');
    const hat =
      catalog.find((c) => c.slot === 'head' && c.price <= 60) ||
      catalog.find((c) => c.slot === 'head');
    const eyewear =
      catalog.find((c) => c.slot === 'eyewear' && c.price <= 80) ||
      catalog.find((c) => c.slot === 'eyewear');
    assert.ok(skinGolden && hat && eyewear, 'Catalog must have skin_golden, head, and eyewear items');

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api', createApiRouter({ getRepositories: () => repos }));

    server = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    return {
      driver: 'json',
      baseUrl,
      repos,
      ids: {
        pathSlug: pathEntity.slug,
        module1Id: module1.id,
        module2Id: module2.id,
        lesson1Id: lesson1.id,
        lesson2Id: lesson2.id,
        lesson1Challenges,
        quizAnswers,
        skinGoldenId: skinGolden.id,
        hatId: hat.id,
        eyewearId: eyewear.id,
      },
      close: async () => {
        server?.closeAllConnections?.();
        await new Promise<void>((resolve) => server!.close(() => resolve()));
        fixture.cleanup();
      },
    };
  } catch (err) {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    fixture.cleanup();
    throw err;
  }
}

async function createIsolatedPGliteHarness(): Promise<TestHarness> {
  resetAuthRateLimiters();
  const prevHmacSecret = process.env.AUTH_RATE_LIMIT_HMAC_SECRET;
  if (!prevHmacSecret) {
    process.env.AUTH_RATE_LIMIT_HMAC_SECRET = TEST_RATE_LIMIT_HMAC_SECRET;
  }

  const restoreEnv = () => {
    if (prevHmacSecret === undefined) {
      delete process.env.AUTH_RATE_LIMIT_HMAC_SECRET;
    } else {
      process.env.AUTH_RATE_LIMIT_HMAC_SECRET = prevHmacSecret;
    }
  };

  const pglite = new PGlite();
  let server: ReturnType<express.Express['listen']> | undefined;
  try {
    const migrationsDir = path.resolve(process.cwd(), 'drizzle/migrations');

    for (const filename of MIGRATION_FILES) {
      const sqlText = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
      await pglite.exec(sqlText);
    }

    const pgDb = drizzle(pglite, { schema });
    const repos = createPostgresRepositoryBundle(pgDb as unknown as PgExecutor);

  // Seed minimal realistic PostgreSQL dataset mirroring production structure
  // (1 published path, 2 single-lesson modules, 2 lesson challenges + 2 quiz challenges, badges, reward config, 3 catalog items)
  await pgDb.insert(schema.rewardConfigs).values({
    id: 'default',
    welcomeBonus: 50,
    quizCorrectFirstTime: 10,
    moduleCompletionBonus: 25,
    codingChallengeBonus: 10,
  });

  await pgDb.insert(schema.learningPaths).values({
    id: 'path-js-test',
    slug: 'javascript-dasar',
    title: 'JavaScript Dasar',
    description: 'Jalur uji sinkronisasi',
    language: 'JavaScript',
    level: 'Pemula',
    orderIndex: 1,
    status: 'PUBLISHED',
  });

  await pgDb.insert(schema.modules).values([
    {
      id: 'mod-1',
      learningPathId: 'path-js-test',
      title: 'Modul 1: Variabel',
      description: 'Pengenalan variabel',
      orderIndex: 1,
      status: 'PUBLISHED',
    },
    {
      id: 'mod-2',
      learningPathId: 'path-js-test',
      title: 'Modul 2: Tipe Data',
      description: 'Pengenalan tipe data',
      orderIndex: 2,
      status: 'PUBLISHED',
    },
  ]);

  await pgDb.insert(schema.lessons).values([
    {
      id: 'les-1',
      moduleId: 'mod-1',
      title: 'Pelajaran 1: Let dan Const',
      slug: 'let-dan-const',
      summary: 'Belajar deklarasi variabel',
      orderIndex: 1,
      estimatedMinutes: 5,
      status: 'PUBLISHED',
    },
    {
      id: 'les-2',
      moduleId: 'mod-2',
      title: 'Pelajaran 2: String dan Number',
      slug: 'string-dan-number',
      summary: 'Belajar tipe data',
      orderIndex: 1,
      estimatedMinutes: 5,
      status: 'PUBLISHED',
    },
  ]);

  await pgDb.insert(schema.lessonBlocks).values([
    {
      id: 'blk-1',
      lessonId: 'les-1',
      type: 'paragraph',
      content: { text: 'Gunakan `const` untuk nilai tetap.' },
      orderIndex: 1,
    },
    {
      id: 'blk-2',
      lessonId: 'les-2',
      type: 'paragraph',
      content: { text: 'String dibungkus tanda kutip.' },
      orderIndex: 1,
    },
  ]);

  await pgDb.insert(schema.challenges).values([
    {
      id: 'ch-les-1-a',
      lessonId: 'les-1',
      moduleId: null,
      title: 'Konstanta JS',
      instructions: 'Keyword mana untuk konstanta?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    {
      id: 'ch-les-1-b',
      lessonId: 'les-1',
      moduleId: null,
      title: 'Deklarasi Variabel',
      instructions: 'Lengkapi: ___ x = 5;',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 15,
      orderIndex: 2,
      published: true,
    },
    {
      id: 'ch-quiz-1-a',
      lessonId: null,
      moduleId: 'mod-1',
      title: 'Kuis Variabel 1',
      instructions: 'Kuis 1: Mana yang benar?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    {
      id: 'ch-quiz-1-b',
      lessonId: null,
      moduleId: 'mod-1',
      title: 'Kuis Variabel 2',
      instructions: 'Kuis 2: Hasil 2 + 2?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 2,
      published: true,
    },
  ]);

  await pgDb.insert(schema.challengeOptions).values([
    { id: 'opt-1', challengeId: 'ch-les-1-a', optionText: 'const', orderIndex: 1 },
    { id: 'opt-2', challengeId: 'ch-les-1-a', optionText: 'varx', orderIndex: 2 },
    { id: 'opt-3', challengeId: 'ch-quiz-1-a', optionText: 'let', orderIndex: 1 },
    { id: 'opt-4', challengeId: 'ch-quiz-1-a', optionText: 'nope', orderIndex: 2 },
    { id: 'opt-5', challengeId: 'ch-quiz-1-b', optionText: '4', orderIndex: 1 },
    { id: 'opt-6', challengeId: 'ch-quiz-1-b', optionText: '5', orderIndex: 2 },
  ]);

  await pgDb.insert(schema.challengeAnswers).values([
    {
      id: 'ans-1',
      challengeId: 'ch-les-1-a',
      correctAnswer: 'const',
      explanation: 'const dipakai untuk deklarasi konstanta.',
    },
    {
      id: 'ans-2',
      challengeId: 'ch-les-1-b',
      correctAnswer: 'let',
      explanation: 'let dipakai untuk variabel yang bisa diubah.',
    },
    {
      id: 'ans-3',
      challengeId: 'ch-quiz-1-a',
      correctAnswer: 'let',
      explanation: 'let valid di JavaScript modern.',
    },
    {
      id: 'ans-4',
      challengeId: 'ch-quiz-1-b',
      correctAnswer: '4',
      explanation: '2 + 2 menghasilkan 4.',
    },
  ]);

  await pgDb.insert(schema.achievementBadges).values([
    {
      code: 'FIRST_QUIZ_PASS',
      title: 'Kuis Pertama Lulus',
      description: 'Lulus kuis modul pertama',
      icon: 'Award',
      category: 'quiz',
    },
    {
      code: 'PERFECT_SCORE',
      title: 'Skor Sempurna',
      description: 'Skor 100% di kuis modul',
      icon: 'Star',
      category: 'milestone',
    },
  ]);

  await pgDb.insert(schema.accessoryCatalog).values([
    {
      id: 'acc-skin-1',
      name: 'Golden Honey Coat',
      description: 'Bulu emas berkilau',
      category: 'Skin',
      slot: 'skin',
      price: 100,
      assetReference: 'skin_golden',
      rarity: 'RARE',
      isActive: true,
      orderIndex: 1,
    },
    {
      id: 'acc-hat-1',
      name: 'Topi Beanie Coder',
      description: 'Topi hangat untuk ngoding',
      category: 'Topi',
      slot: 'head',
      price: 30,
      assetReference: 'hat_beanie',
      rarity: 'COMMON',
      isActive: true,
      orderIndex: 2,
    },
    {
      id: 'acc-eye-1',
      name: 'Kacamata Fokus',
      description: 'Kacamata anti lelah',
      category: 'Kacamata',
      slot: 'eyewear',
      price: 40,
      assetReference: 'glasses_round',
      rarity: 'COMMON',
      isActive: true,
      orderIndex: 3,
    },
  ]);

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', createApiRouter({ getRepositories: () => repos }));

    server = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    return {
      driver: 'postgres',
      baseUrl,
      repos,
      ids: {
        pathSlug: 'javascript-dasar',
        module1Id: 'mod-1',
        module2Id: 'mod-2',
        lesson1Id: 'les-1',
        lesson2Id: 'les-2',
        lesson1Challenges: [
          { id: 'ch-les-1-a', correctAnswer: 'const', wrongAnswer: 'varx' },
          { id: 'ch-les-1-b', correctAnswer: 'let', wrongAnswer: 'wrong' },
        ],
        quizAnswers: {
          'ch-quiz-1-a': 'let',
          'ch-quiz-1-b': '4',
        },
        skinGoldenId: 'acc-skin-1',
        hatId: 'acc-hat-1',
        eyewearId: 'acc-eye-1',
      },
      close: async () => {
        server?.closeAllConnections?.();
        await new Promise<void>((resolve) => server!.close(() => resolve()));
        await pglite.close();
        restoreEnv();
      },
    };
  } catch (err) {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    await pglite.close().catch(() => undefined);
    restoreEnv();
    throw err;
  }
}

class SessionClient {
  private cookie = '';

  constructor(private readonly baseUrl: string) {}

  async request<T = any>(
    method: string,
    endpoint: string,
    body?: unknown
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {
      Origin: this.baseUrl,
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.cookie) {
      headers['Cookie'] = this.cookie;
    }

    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      if (pair.endsWith('=')) {
        this.cookie = '';
      } else {
        this.cookie = pair;
      }
    }

    const data = (await res.json()) as T;
    return { status: res.status, data };
  }
}

function registerSyncSuite(driverLabel: 'json' | 'postgres', createHarness: () => Promise<TestHarness>) {
  describe(`[${driverLabel.toUpperCase()}] Full System Synchronization & Persistence Regression Suite`, () => {
    test('A. Companion Rara: nickname & skin persistence across refresh/re-login, strict validation, ownership isolation, and reset', async () => {
      const h = await createHarness();
      try {
        const studentA = new SessionClient(h.baseUrl);
        const studentB = new SessionClient(h.baseUrl);

        // Register Student A & Student B
        const regA = await studentA.request('POST', '/api/auth/register', {
          name: 'Siswa Alfa',
          email: `alfa-${driverLabel}@example.com`,
          password: 'PasswordKuat123!',
          confirmPassword: 'PasswordKuat123!',
        });
        assert.equal(regA.status, 201);

        const regB = await studentB.request('POST', '/api/auth/register', {
          name: 'Siswa Beta',
          email: `beta-${driverLabel}@example.com`,
          password: 'PasswordKuat123!',
          confirmPassword: 'PasswordKuat123!',
        });
        assert.equal(regB.status, 201);

        // 1. Default profile is Rara
        const initialComp = await studentA.request('GET', '/api/companion');
        assert.equal(initialComp.status, 200);
        assert.equal(initialComp.data.profile.name, 'Rara');

        // 2. Rename Rara using exact EditProfileModal payload (skinId: 'default' without invalid furColor)
        const renameRes = await studentA.request('PUT', '/api/companion/profile', {
          name: 'Mochi',
          defaultExpression: 'coding',
          animationPreference: 'active',
          appearanceSettings: { skinId: 'default' },
        });
        assert.equal(renameRes.status, 200);
        assert.equal(renameRes.data.profile.name, 'Mochi');
        assert.equal(renameRes.data.profile.defaultExpression, 'coding');
        assert.equal(renameRes.data.profile.appearanceSettings.skinId, 'default');
        assert.equal(renameRes.data.profile.appearanceSettings.furColor, '#E3A871');

        // 3. Re-fetch immediately (simulates browser refresh)
        const refreshedComp = await studentA.request('GET', '/api/companion');
        assert.equal(refreshedComp.status, 200);
        assert.equal(refreshedComp.data.profile.name, 'Mochi');
        assert.equal(refreshedComp.data.profile.defaultExpression, 'coding');

        // 4. Logout & re-login -> nickname MUST persist in DB
        await studentA.request('POST', '/api/auth/logout');
        const reloginA = await studentA.request('POST', '/api/auth/login', {
          email: `alfa-${driverLabel}@example.com`,
          password: 'PasswordKuat123!',
        });
        assert.equal(reloginA.status, 200);

        const afterLoginComp = await studentA.request('GET', '/api/companion');
        assert.equal(afterLoginComp.status, 200);
        assert.equal(afterLoginComp.data.profile.name, 'Mochi');

        // 5. Ownership isolation: Student B still has 'Rara'
        const compB = await studentB.request('GET', '/api/companion');
        assert.equal(compB.status, 200);
        assert.equal(compB.data.profile.name, 'Rara');

        // 6. Strict validation tests (never 500, always 400 or 403)
        const shortName = await studentA.request('PUT', '/api/companion/profile', { name: 'A' });
        assert.equal(shortName.status, 400);

        const longName = await studentA.request('PUT', '/api/companion/profile', {
          name: 'NamaYangSangatPanjangSekaliMelebihiBatas30',
        });
        assert.equal(longName.status, 400);

        const xssName = await studentA.request('PUT', '/api/companion/profile', {
          name: '<script>x</script>',
        });
        assert.equal(xssName.status, 400);

        const invalidMood = await studentA.request('PUT', '/api/companion/profile', {
          defaultExpression: 'achievement',
        });
        assert.equal(invalidMood.status, 400);

        const invalidHex = await studentA.request('PUT', '/api/companion/profile', {
          appearanceSettings: { furColor: 'default' },
        });
        assert.equal(invalidHex.status, 400);

        // Unowned skin must be rejected with HTTP 403
        const unownedSkin = await studentA.request('PUT', '/api/companion/profile', {
          appearanceSettings: { skinId: 'skin_golden' },
        });
        assert.equal(unownedSkin.status, 403);

        // 7. Fund Student A, buy golden skin, apply via updateProfile -> 200 and syncs equipped.skin
        await h.repos.companion.awardCoins(
          regA.data.user.id,
          200,
          'ADMIN_ADJUST',
          'test-fund',
          'admin',
          'Dana uji skin'
        );
        const buySkin = await studentA.request('POST', '/api/shop/buy', {
          accessoryId: h.ids.skinGoldenId,
        });
        assert.equal(buySkin.status, 200);

        const applyOwnedSkin = await studentA.request('PUT', '/api/companion/profile', {
          appearanceSettings: { skinId: 'skin_golden' },
        });
        assert.equal(applyOwnedSkin.status, 200);
        assert.equal(applyOwnedSkin.data.profile.appearanceSettings.skinId, 'skin_golden');
        assert.equal(applyOwnedSkin.data.profile.appearanceSettings.furColor, '#E5A93C');
        assert.equal(applyOwnedSkin.data.equipped.skin?.assetReference, 'skin_golden');

        // 8. Reset appearance preserves nickname 'Mochi' & coins/inventory, resets skin & expression
        const resetRes = await studentA.request('POST', '/api/companion/appearance/reset');
        assert.equal(resetRes.status, 200);
        assert.equal(resetRes.data.profile.name, 'Mochi');
        assert.equal(resetRes.data.profile.defaultExpression, 'idle');
        assert.equal(resetRes.data.profile.appearanceSettings.skinId, 'default');
        assert.equal(resetRes.data.profile.appearanceSettings.furColor, '#E3A871');
        assert.equal(resetRes.data.equipped.skin, null);
      } finally {
        await h.close();
      }
    });

    test('B. Learning progress: challenge hydration, no answer leak, no downgrade, cross-module navigation, no loop, and XP/Coin idempotency', async () => {
      const h = await createHarness();
      try {
        const studentA = new SessionClient(h.baseUrl);
        const studentB = new SessionClient(h.baseUrl);

        await studentA.request('POST', '/api/auth/register', {
          name: 'Belajar Satu',
          email: `learn1-${driverLabel}@example.com`,
          password: 'PasswordKuat123!',
          confirmPassword: 'PasswordKuat123!',
        });
        await studentB.request('POST', '/api/auth/register', {
          name: 'Belajar Dua',
          email: `learn2-${driverLabel}@example.com`,
          password: 'PasswordKuat123!',
          confirmPassword: 'PasswordKuat123!',
        });

        // 1. Open Lesson 1: verify cross-module nextLesson, learningPathSlug, moduleQuiz, and zero answer leaks
        const lesson1Initial = await studentA.request('GET', `/api/lessons/${h.ids.lesson1Id}`);
        assert.equal(lesson1Initial.status, 200);
        assert.equal(lesson1Initial.data.learningPathSlug, h.ids.pathSlug);
        assert.equal(lesson1Initial.data.nextLesson?.id, h.ids.lesson2Id);
        assert.equal(lesson1Initial.data.moduleQuiz?.hasQuiz, true);
        assert.equal(lesson1Initial.data.moduleQuiz?.passed, false);
        assert.deepEqual(lesson1Initial.data.challengeSubmissions, {});
        for (const ch of lesson1Initial.data.challenges) {
          assert.equal(ch.correctAnswer, undefined, 'correctAnswer must never leak');
          assert.equal(ch.explanation, undefined, 'explanation must not leak before solved');
        }

        // Verify Lesson 2 prevLesson crosses back to Lesson 1
        const lesson2Detail = await studentA.request('GET', `/api/lessons/${h.ids.lesson2Id}`);
        assert.equal(lesson2Detail.status, 200);
        assert.equal(lesson2Detail.data.prevLesson?.id, h.ids.lesson1Id);

        // 2. Mark IN_PROGRESS
        const markInProg = await studentA.request('PUT', `/api/lessons/${h.ids.lesson1Id}/progress`, {
          status: 'IN_PROGRESS',
        });
        assert.equal(markInProg.status, 200);
        assert.equal(markInProg.data.progress.status, 'IN_PROGRESS');

        // 3. Submit WRONG answer to first challenge -> persisted as INCORRECT, NO explanation leaked
        const firstCh = h.ids.lesson1Challenges[0];
        const wrongSub = await studentA.request('POST', `/api/challenges/${firstCh.id}/submit`, {
          answer: firstCh.wrongAnswer,
        });
        assert.equal(wrongSub.status, 200);
        assert.equal(wrongSub.data.evaluation.status, 'INCORRECT');

        const afterWrong = await studentA.request('GET', `/api/lessons/${h.ids.lesson1Id}`);
        assert.equal(afterWrong.data.challengeSubmissions[firstCh.id]?.status, 'INCORRECT');
        assert.equal(afterWrong.data.challengeSubmissions[firstCh.id]?.explanation, undefined);
        assert.equal(afterWrong.data.challengeSubmissions[firstCh.id]?.correctAnswer, undefined);

        // 4. Submit CORRECT answers to ALL challenges in Lesson 1
        const walletBefore = (await studentA.request('GET', '/api/companion/wallet')).data.wallet.balance;
        for (const ch of h.ids.lesson1Challenges) {
          const okSub = await studentA.request('POST', `/api/challenges/${ch.id}/submit`, {
            answer: ch.correctAnswer,
          });
          assert.equal(okSub.status, 200);
          assert.equal(okSub.data.evaluation.status, 'ACCEPTED');
        }

        // 5. Re-fetch Lesson 1 (simulates page refresh/revisit) -> ACCEPTED hydrated + COMPLETED
        const afterSolved = await studentA.request('GET', `/api/lessons/${h.ids.lesson1Id}`);
        assert.equal(afterSolved.status, 200);
        assert.equal(afterSolved.data.progress?.status, 'COMPLETED');
        for (const ch of h.ids.lesson1Challenges) {
          const sub = afterSolved.data.challengeSubmissions[ch.id];
          assert.ok(sub, `Submission for ${ch.id} must be hydrated`);
          assert.equal(sub.status, 'ACCEPTED');
          assert.equal(sub.answer, ch.correctAnswer);
          assert.ok(typeof sub.explanation === 'string' && sub.explanation.length > 0);
          assert.equal(sub.correctAnswer, undefined, 'correctAnswer must never leak');
        }

        // 6. Prevent COMPLETED -> IN_PROGRESS downgrade
        const downgradeAttempt = await studentA.request(
          'PUT',
          `/api/lessons/${h.ids.lesson1Id}/progress`,
          { status: 'IN_PROGRESS' }
        );
        assert.equal(downgradeAttempt.status, 200);
        assert.equal(downgradeAttempt.data.progress.status, 'COMPLETED');

        // 7. Dashboard stats & lastLesson advances to Lesson 2 (no looping on completed Lesson 1!)
        const dash1 = await studentA.request('GET', '/api/progress/me');
        assert.equal(dash1.status, 200);
        const baselinePoints = dash1.data.stats.totalPoints;
        const baselineCompletedCh = dash1.data.stats.completedChallengesCount;
        const walletAfterFirstPass = (await studentA.request('GET', '/api/companion/wallet')).data.wallet
          .balance;
        assert.ok(walletAfterFirstPass > walletBefore, 'Coins must increase on first-time solve');
        assert.equal(dash1.data.stats.completedLessonsCount, 1);
        assert.equal(dash1.data.lastLesson?.id, h.ids.lesson2Id);

        // 8. Re-submit the SAME challenge 2 more times -> ZERO XP duplication & ZERO Coin duplication
        for (let i = 0; i < 2; i++) {
          const dupSub = await studentA.request('POST', `/api/challenges/${firstCh.id}/submit`, {
            answer: firstCh.correctAnswer,
          });
          assert.equal(dupSub.status, 200);
          assert.equal(dupSub.data.evaluation.status, 'ACCEPTED');
          assert.equal(dupSub.data.coinsEarned, 0);
        }

        const dash2 = await studentA.request('GET', '/api/progress/me');
        assert.equal(dash2.data.stats.totalPoints, baselinePoints, 'XP must not inflate on repeat submit');
        assert.equal(
          dash2.data.stats.completedChallengesCount,
          baselineCompletedCh,
          'Completed challenge count must not inflate'
        );
        const walletAfterRepeat = (await studentA.request('GET', '/api/companion/wallet')).data.wallet
          .balance;
        assert.equal(walletAfterRepeat, walletAfterFirstPass, 'Coins must not duplicate');

        // 9. Strict user progress isolation: Student B sees 0 progress & empty challengeSubmissions
        const lesson1B = await studentB.request('GET', `/api/lessons/${h.ids.lesson1Id}`);
        assert.equal(lesson1B.data.progress?.status ?? 'NOT_STARTED', 'NOT_STARTED');
        assert.deepEqual(lesson1B.data.challengeSubmissions, {});
        const dashB = await studentB.request('GET', '/api/progress/me');
        assert.equal(dashB.data.stats.completedLessonsCount, 0);
        assert.equal(dashB.data.stats.totalPoints, 0);
      } finally {
        await h.close();
      }
    });

    test('C. Module quiz hydration, idempotency, multi-slot equip preservation, and wallet ledger reconciliation', async () => {
      const h = await createHarness();
      try {
        const student = new SessionClient(h.baseUrl);
        const reg = await student.request('POST', '/api/auth/register', {
          name: 'Ekonomi Uji',
          email: `econ-${driverLabel}@example.com`,
          password: 'PasswordKuat123!',
          confirmPassword: 'PasswordKuat123!',
        });
        assert.equal(reg.status, 201);

        // 1. Quiz before attempt: no answer leaks, not passed
        const quizBefore = await student.request('GET', `/api/modules/${h.ids.module1Id}/quiz`);
        assert.equal(quizBefore.status, 200);
        assert.equal(quizBefore.data.hasPassed, false);
        assert.equal(quizBefore.data.bestScorePercentage, null);
        assert.equal(quizBefore.data.previousAttempt, null);
        for (const q of quizBefore.data.questions) {
          assert.equal(q.correctAnswer, undefined);
        }

        // 2. Submit passing quiz answers -> awards coins once + badges
        const quizSub1 = await student.request('POST', `/api/modules/${h.ids.module1Id}/quiz/submit`, {
          answers: h.ids.quizAnswers,
        });
        assert.equal(quizSub1.status, 200);
        assert.equal(quizSub1.data.passed, true);
        assert.equal(quizSub1.data.scorePercentage, 100);
        assert.ok(quizSub1.data.moduleBonusCoins > 0);
        assert.equal(quizSub1.data.coinsAwarded?.amount, quizSub1.data.moduleBonusCoins);
        const balanceAfterQuiz1 = (await student.request('GET', '/api/companion/wallet')).data.wallet
          .balance;

        // 3. Re-fetch quiz -> hydrates hasPassed & previousAttempt
        const quizAfter = await student.request('GET', `/api/modules/${h.ids.module1Id}/quiz`);
        assert.equal(quizAfter.status, 200);
        assert.equal(quizAfter.data.hasPassed, true);
        assert.equal(quizAfter.data.bestScorePercentage, 100);
        assert.equal(quizAfter.data.previousAttempt?.passed, true);

        // Lesson detail also reflects moduleQuiz.passed === true
        const lessonDetail = await student.request('GET', `/api/lessons/${h.ids.lesson1Id}`);
        assert.equal(lessonDetail.data.moduleQuiz?.passed, true);
        assert.equal(lessonDetail.data.moduleQuiz?.bestScorePercentage, 100);

        // 4. Re-submit passing quiz -> zero duplicate coins, zero duplicate badges
        const quizSub2 = await student.request('POST', `/api/modules/${h.ids.module1Id}/quiz/submit`, {
          answers: h.ids.quizAnswers,
        });
        assert.equal(quizSub2.status, 200);
        assert.equal(quizSub2.data.moduleBonusCoins, 0);
        assert.equal(quizSub2.data.coinsAwarded, undefined);
        const balanceAfterQuiz2 = (await student.request('GET', '/api/companion/wallet')).data.wallet
          .balance;
        assert.equal(balanceAfterQuiz2, balanceAfterQuiz1);
        assert.deepEqual(quizSub2.data.newlyUnlockedBadges, []);

        // 5. Fund user slightly if needed for hat + eyewear, buy both, reject duplicate buy
        await h.repos.companion.awardCoins(
          reg.data.user.id,
          150,
          'ADMIN_ADJUST',
          'econ-fund',
          'admin',
          'Dana uji toko'
        );

        const buyHat1 = await student.request('POST', '/api/shop/buy', { accessoryId: h.ids.hatId });
        assert.equal(buyHat1.status, 200);
        const balAfterHat = buyHat1.data.wallet.balance;

        // Duplicate purchase rejected without double deduction
        const buyHatDup = await student.request('POST', '/api/shop/buy', { accessoryId: h.ids.hatId });
        assert.equal(buyHatDup.status, 400);
        const walletCheckAfterDup = await student.request('GET', '/api/companion/wallet');
        assert.equal(walletCheckAfterDup.data.wallet.balance, balAfterHat);

        const buyEye = await student.request('POST', '/api/shop/buy', { accessoryId: h.ids.eyewearId });
        assert.equal(buyEye.status, 200);

        // 6. Equip hat AND eyewear -> BOTH slots remain equipped simultaneously
        const eqHat = await student.request('POST', '/api/companion/equip', {
          accessoryId: h.ids.hatId,
        });
        assert.equal(eqHat.status, 200);
        assert.equal(eqHat.data.equipped.head?.id, h.ids.hatId);

        const eqEye = await student.request('POST', '/api/companion/equip', {
          accessoryId: h.ids.eyewearId,
        });
        assert.equal(eqEye.status, 200);
        assert.equal(eqEye.data.equipped.head?.id, h.ids.hatId, 'Head slot must remain equipped');
        assert.equal(eqEye.data.equipped.eyewear?.id, h.ids.eyewearId, 'Eyewear slot must be equipped');

        // 7. Reconcile coin_wallets.balance === SUM(coin_transactions.amount)
        const walletFinal = (await student.request('GET', '/api/companion/wallet')).data.wallet;
        const txFinal = (await student.request('GET', '/api/companion/transactions?limit=200')).data
          .transactions;
        const ledgerSum = txFinal.reduce(
          (acc: number, t: { amount: number }) => acc + Number(t.amount),
          0
        );
        assert.ok(walletFinal.balance >= 0, 'Balance must never be negative');
        assert.equal(walletFinal.balance, ledgerSum, 'Wallet balance must exactly equal ledger sum');

        // 8. Logout & re-login -> verify full persistence of equipped slots, balance, and quiz pass
        await student.request('POST', '/api/auth/logout');
        const relogin = await student.request('POST', '/api/auth/login', {
          email: `econ-${driverLabel}@example.com`,
          password: 'PasswordKuat123!',
        });
        assert.equal(relogin.status, 200);

        const compPersisted = (await student.request('GET', '/api/companion')).data;
        assert.equal(compPersisted.wallet.balance, ledgerSum);
        assert.equal(compPersisted.equipped.head?.id, h.ids.hatId);
        assert.equal(compPersisted.equipped.eyewear?.id, h.ids.eyewearId);

        const quizPersisted = (await student.request('GET', `/api/modules/${h.ids.module1Id}/quiz`))
          .data;
        assert.equal(quizPersisted.hasPassed, true);
      } finally {
        await h.close();
      }
    });
  });
}

registerSyncSuite('json', createIsolatedJsonHarness);
registerSyncSuite('postgres', createIsolatedPGliteHarness);
