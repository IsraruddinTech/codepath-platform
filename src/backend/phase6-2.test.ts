import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import cookieParser from 'cookie-parser';
import express, {
  type Request as ExpressRequest,
  type Response as ExpressResponse,
  type NextFunction as ExpressNextFunction,
} from 'express';
import { apiRouter, asyncHandler } from './api';
import {
  createTestDatabase,
  isSourceFrozen,
  resetActiveDatabase,
  setActiveDatabase,
  SourceFrozenError,
} from './db';
import {
  AppError,
  classifyDatabaseError,
} from './infrastructure/error-classifier';
import {
  getActiveDriver,
  getRepositories,
} from './infrastructure/repository-factory';
import { PHASE_6_3_TRANSACTION_CONTRACTS } from './infrastructure/transaction-context';
import { createJsonRepositoryBundle } from './repositories/json';
import {
  DEFAULT_CAPYBARA_NAME,
  REWARD_CONFIG_SINGLETON_ID,
  VALID_ANIMATION_PREFERENCES,
  VALID_CAPYBARA_EXPRESSIONS,
  mapPlaygroundDraftFromStorage,
  mapPlaygroundDraftToStorage,
  mapQuizAttemptFromStorage,
  mapQuizScoreFromStorage,
  mapRewardConfigFromStorage,
  mapRewardConfigToStorage,
  normalizeAuditDetailsForJsonb,
} from './repositories/types';
import {
  isAdminOrSuperAdmin,
  resetAuthRateLimiters,
} from './services/auth.service';
import { CompanionShopService } from './services/companion-shop.service';

function computeSha256(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

async function startTestAppServer(): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', apiRouter);

  const server = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

describe('Phase 6.2 Repository Interfaces, Async Refactor & Security Alignment', () => {
  test('0. Runtime driver defaults strictly to JSON, enables opt-in postgres without silent fallback, and documents all 8 PG transaction contracts', () => {
    const prevDriver = process.env.CODEPATH_DB_DRIVER;
    const prevDatabaseUrl = process.env.DATABASE_URL;
    try {
      delete process.env.CODEPATH_DB_DRIVER;
      assert.equal(getActiveDriver(), 'json');

      process.env.CODEPATH_DB_DRIVER = 'json';
      assert.equal(getActiveDriver(), 'json');

      process.env.CODEPATH_DB_DRIVER = 'postgres';
      assert.equal(getActiveDriver(), 'postgres');

      delete process.env.DATABASE_URL;
      assert.throws(() => getRepositories(), /DATABASE_URL tidak dikonfigurasi/);

      process.env.CODEPATH_DB_DRIVER = 'sqlite';
      assert.throws(() => getActiveDriver(), /tidak dikenal/);

      assert.equal(Object.keys(PHASE_6_3_TRANSACTION_CONTRACTS).length, 8);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.CHALLENGE_EVALUATION);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.QUIZ_EVALUATION);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.COIN_AWARD_IDEMPOTENT);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.SHOP_PURCHASE_ATOMIC);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.EMAIL_VERIFICATION_SINGLE_USE);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.PASSWORD_RESET_SINGLE_USE);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.ADMIN_INVITATION_ACCEPTANCE);
      assert.ok(PHASE_6_3_TRANSACTION_CONTRACTS.SUPER_ADMIN_PROTECTION);
    } finally {
      if (prevDriver === undefined) delete process.env.CODEPATH_DB_DRIVER;
      else process.env.CODEPATH_DB_DRIVER = prevDriver;
      if (prevDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDatabaseUrl;
    }
  });

  test('1. JSON repository read compatibility across all 9 domain repositories in isolated fixture', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;

    try {
      setActiveDatabase(testDb.db);
      const repos = getRepositories();

      const superAdmin = await repos.users.findByEmail('admin@codepath.id');
      assert.ok(superAdmin);
      assert.equal(superAdmin.role, 'SUPER_ADMIN');
      assert.equal(await repos.users.countActiveSuperAdmins(), 1);

      const session = await repos.sessions.create(superAdmin.id);
      const foundSession = await repos.sessions.findValidById(session.id);
      assert.equal(foundSession?.userId, superAdmin.id);

      const paths = await repos.curriculum.getLearningPaths(false);
      assert.ok(paths.length > 0);
      const modules = await repos.curriculum.getModulesByPathId(paths[0].id, false);
      assert.ok(modules.length > 0);
      const lessons = await repos.curriculum.getLessonsByModuleId(modules[0].id, false);
      assert.ok(lessons.length > 0);
      const blocks = await repos.curriculum.getBlocksByLessonId(lessons[0].id);
      assert.ok(Array.isArray(blocks));

      const challenges = await repos.challenges.getChallengesByLessonId(lessons[0].id, false);
      assert.ok(challenges.length > 0);
      assert.equal('correctAnswer' in challenges[0], false);
      const options = await repos.challenges.getChallengeOptions(challenges[0].id);
      assert.ok(Array.isArray(options));
      const evalAns = await repos.challenges.getChallengeAnswerForEvaluation(challenges[0].id);
      assert.ok(evalAns);

      const wallet = await repos.companion.getOrCreateCoinWallet(superAdmin.id);
      assert.ok(typeof wallet.balance === 'number');
      const rewardConfig = await repos.companion.getRewardConfig();
      assert.ok(rewardConfig.quizCorrectFirstTime > 0);

      const allProgress = await repos.progress.getUserAllProgress(superAdmin.id);
      assert.ok(Array.isArray(allProgress));

      const analytics = await repos.audit.getAnalytics();
      assert.ok(analytics.totalUsers >= 1);

      const backups = await repos.backup.listBackups();
      assert.ok(Array.isArray(backups));
    } finally {
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('2. Source Freeze rejects repository and HTTP writes cleanly without modifying source file', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    let srv: Awaited<ReturnType<typeof startTestAppServer>> | undefined;

    try {
      const superAdmin = testDb.db.findUserByEmail('admin@codepath.id')!;
      const session = testDb.db.createSession(superAdmin.id);

      process.env.CODEPATH_FREEZE_SOURCE = 'true';
      setActiveDatabase(testDb.db);
      assert.equal(isSourceFrozen(), true);

      const shaBefore = computeSha256(testDb.tempDbFile);
      const repos = createJsonRepositoryBundle(() => testDb.db);

      await assert.rejects(
        () =>
          repos.users.create({
            name: 'FreezeBlocked',
            email: 'freezeblocked@codepath.id',
            passwordHash: 'hash',
            role: 'STUDENT',
            status: 'ACTIVE',
            emailVerified: false,
          }),
        (err: unknown) => err instanceof SourceFrozenError
      );

      await assert.rejects(
        () => repos.progress.savePlaygroundDraft(superAdmin.id, 'js-free', 'console.log(1)'),
        (err: unknown) => err instanceof SourceFrozenError
      );

      await assert.rejects(
        () => repos.backup.restoreBackup('bkp-nonexistent', superAdmin.email),
        (err: unknown) => err instanceof SourceFrozenError
      );

      srv = await startTestAppServer();

      // GET routes remain operational during Source Freeze
      const getPaths = await fetch(`${srv.baseUrl}/api/learning-paths`);
      assert.equal(getPaths.status, 200);

      // Mutating HTTP routes return HTTP 503 SOURCE_FROZEN_MAINTENANCE
      const postDraft = await fetch(`${srv.baseUrl}/api/playground/draft`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.id}`,
        },
        body: JSON.stringify({ key: 'js-free', code: 'let x = 1;' }),
      });
      assert.equal(postDraft.status, 503);
      const draftJson = (await postDraft.json()) as any;
      assert.equal(draftJson.code, 'SOURCE_FROZEN_MAINTENANCE');
      assert.equal(draftJson.maintenance, true);

      assert.equal(computeSha256(testDb.tempDbFile), shaBefore);
    } finally {
      if (srv) await srv.close();
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('3. Express 4.21.2 asyncHandler forwards async errors (AppError, SQLSTATE, unexpected Error) to error middleware', async () => {
    const app = express();

    app.get(
      '/test/app-error',
      asyncHandler(async () => {
        throw new AppError('Konflik unik simulasi.', {
          statusCode: 409,
          appCode: 'UNIQUE_VIOLATION',
          sqlState: '23505',
        });
      })
    );

    app.get(
      '/test/sqlstate',
      asyncHandler(async () => {
        const pgErr = Object.assign(new Error('duplicate key value'), { code: '23505' });
        throw pgErr;
      })
    );

    app.get(
      '/test/unexpected',
      asyncHandler(async () => {
        throw new Error('Unexpected async failure');
      })
    );

    app.use((err: any, _req: ExpressRequest, res: ExpressResponse, _next: ExpressNextFunction) => {
      const classified = classifyDatabaseError(err);
      if (classified) {
        return res.status(classified.statusCode).json({
          error: classified.message,
          code: classified.appCode,
        });
      }
      return res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
    });

    const server = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const r1 = await fetch(`${baseUrl}/test/app-error`);
      assert.equal(r1.status, 409);
      const j1 = (await r1.json()) as any;
      assert.equal(j1.code, 'UNIQUE_VIOLATION');

      const r2 = await fetch(`${baseUrl}/test/sqlstate`);
      assert.equal(r2.status, 409);
      const j2 = (await r2.json()) as any;
      assert.equal(j2.code, 'UNIQUE_VIOLATION');

      const r3 = await fetch(`${baseUrl}/test/unexpected`);
      assert.equal(r3.status, 500);
      const j3 = (await r3.json()) as any;
      assert.equal(j3.error, 'Terjadi kesalahan internal server.');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test('4. ADMIN and SUPER_ADMIN share admin CMS access via isAdminOrSuperAdmin while STUDENT is denied and requireSuperAdmin stays restricted', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    let srv: Awaited<ReturnType<typeof startTestAppServer>> | undefined;

    try {
      setActiveDatabase(testDb.db);
      resetAuthRateLimiters();

      const superAdmin = testDb.db.findUserByEmail('admin@codepath.id')!;
      const regularAdmin = testDb.db.createUser({
        name: 'Content Admin',
        email: 'cms-admin@codepath.id',
        passwordHash: 'hash',
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      });
      const inactiveAdmin = testDb.db.createUser({
        name: 'Disabled Admin',
        email: 'disabled-admin@codepath.id',
        passwordHash: 'hash',
        role: 'ADMIN',
        status: 'INACTIVE',
        emailVerified: true,
      });
      const student = testDb.db.createUser({
        name: 'Regular Student',
        email: 'student-role@codepath.id',
        passwordHash: 'hash',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      assert.equal(isAdminOrSuperAdmin(superAdmin), true);
      assert.equal(isAdminOrSuperAdmin(regularAdmin), true);
      assert.equal(isAdminOrSuperAdmin(inactiveAdmin), false);
      assert.equal(isAdminOrSuperAdmin(student), false);
      assert.equal(isAdminOrSuperAdmin(null), false);

      // Create a DRAFT learning path to verify draft visibility consistency
      const draftPath = testDb.db.createLearningPath({
        title: 'Draft Path Audit',
        slug: 'draft-path-audit',
        description: 'Internal draft',
        language: 'Web',
        level: 'Pemula',
        orderIndex: 99,
        status: 'DRAFT',
      });

      const superSession = testDb.db.createSession(superAdmin.id);
      const adminSession = testDb.db.createSession(regularAdmin.id);
      const studentSession = testDb.db.createSession(student.id);

      srv = await startTestAppServer();

      // Both ADMIN and SUPER_ADMIN access /admin/analytics & draft learning path
      for (const token of [superSession.id, adminSession.id]) {
        const resAnalytics: Response = await fetch(`${srv.baseUrl}/api/admin/analytics`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(resAnalytics.status, 200);

        const resDraftPath: Response = await fetch(`${srv.baseUrl}/api/learning-paths/${draftPath.slug}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(resDraftPath.status, 200);
      }

      // STUDENT gets 403 on admin endpoints and draft path
      const studentAdmin = await fetch(`${srv.baseUrl}/api/admin/analytics`, {
        headers: { Authorization: `Bearer ${studentSession.id}` },
      });
      assert.equal(studentAdmin.status, 403);

      const studentDraft = await fetch(`${srv.baseUrl}/api/learning-paths/${draftPath.slug}`, {
        headers: { Authorization: `Bearer ${studentSession.id}` },
      });
      assert.equal(studentDraft.status, 403);

      // requireSuperAdmin rejects regular ADMIN with 403, allows SUPER_ADMIN
      const adminAudit = await fetch(`${srv.baseUrl}/api/admin/audit-logs`, {
        headers: { Authorization: `Bearer ${adminSession.id}` },
      });
      assert.equal(adminAudit.status, 403);

      const superAudit = await fetch(`${srv.baseUrl}/api/admin/audit-logs`, {
        headers: { Authorization: `Bearer ${superSession.id}` },
      });
      assert.equal(superAudit.status, 200);
    } finally {
      if (srv) await srv.close();
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('5. GET /challenges/:id enforces draft visibility (403 student, 200 admin/super_admin) and never leaks answers', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    let srv: Awaited<ReturnType<typeof startTestAppServer>> | undefined;

    try {
      setActiveDatabase(testDb.db);
      const superAdmin = testDb.db.findUserByEmail('admin@codepath.id')!;
      const admin = testDb.db.createUser({
        name: 'Quiz Admin',
        email: 'quiz-admin@codepath.id',
        passwordHash: 'hash',
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      });
      const student = testDb.db.createUser({
        name: 'Quiz Student',
        email: 'quiz-student@codepath.id',
        passwordHash: 'hash',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      const lesson = testDb.db.getAllLessons()[0];
      const draftChallenge = testDb.db.createChallenge(
        {
          lessonId: lesson.id,
          title: 'Secret Draft Challenge',
          instructions: 'Choose A',
          type: 'MULTIPLE_CHOICE',
          starterCode: '',
          difficulty: 'EASY',
          points: 10,
          orderIndex: 99,
          published: false,
        },
        ['A', 'B'],
        {
          correctAnswer: 'SUPER_SECRET_ANSWER_42',
          explanation: 'Secret explanation',
          evaluationConfig: {},
        }
      );

      const superSession = testDb.db.createSession(superAdmin.id);
      const adminSession = testDb.db.createSession(admin.id);
      const studentSession = testDb.db.createSession(student.id);

      srv = await startTestAppServer();

      // Unauthenticated -> 403
      const anonRes = await fetch(`${srv.baseUrl}/api/challenges/${draftChallenge.id}`);
      assert.equal(anonRes.status, 403);

      // Student -> 403
      const studentRes = await fetch(`${srv.baseUrl}/api/challenges/${draftChallenge.id}`, {
        headers: { Authorization: `Bearer ${studentSession.id}` },
      });
      assert.equal(studentRes.status, 403);

      // Admin & Super Admin -> 200 without leaking correctAnswer
      for (const token of [adminSession.id, superSession.id]) {
        const res: Response = await fetch(`${srv.baseUrl}/api/challenges/${draftChallenge.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(res.status, 200);
        const bodyText = await res.text();
        assert.equal(bodyText.includes('SUPER_SECRET_ANSWER_42'), false);
        assert.equal(bodyText.includes('correctAnswer'), false);
      }
    } finally {
      if (srv) await srv.close();
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('6. Companion ENUM validation enforces PostgreSQL-aligned expressions and animation preferences', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    let srv: Awaited<ReturnType<typeof startTestAppServer>> | undefined;

    try {
      setActiveDatabase(testDb.db);
      const student = testDb.db.createUser({
        name: 'Enum Student',
        email: 'enum-student@codepath.id',
        passwordHash: 'hash',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });
      const session = testDb.db.createSession(student.id);
      srv = await startTestAppServer();

      assert.deepEqual([...VALID_CAPYBARA_EXPRESSIONS], [
        'idle',
        'happy',
        'coding',
        'thinking',
        'reading',
      ]);
      assert.deepEqual([...VALID_ANIMATION_PREFERENCES], ['active', 'minimal', 'reduced']);

      // Valid PostgreSQL enum values succeed
      const okRes = await fetch(`${srv.baseUrl}/api/companion/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.id}`,
        },
        body: JSON.stringify({
          name: 'CapyPro',
          defaultExpression: 'coding',
          animationPreference: 'minimal',
        }),
      });
      assert.equal(okRes.status, 200);
      const okBody = (await okRes.json()) as any;
      assert.equal(okBody.profile.defaultExpression, 'coding');
      assert.equal(okBody.profile.animationPreference, 'minimal');

      // Removed non-PG enum values must fail with 400 INVALID_ENUM_VALUE
      for (const badExpr of ['achievement', 'motivation', 'confused']) {
        const badRes: Response = await fetch(`${srv.baseUrl}/api/companion/profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.id}`,
          },
          body: JSON.stringify({ defaultExpression: badExpr }),
        });
        assert.equal(badRes.status, 400);
        const badBody = (await badRes.json()) as any;
        assert.equal(badBody.code, 'INVALID_ENUM_VALUE');
      }

      const badAnim = await fetch(`${srv.baseUrl}/api/companion/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.id}`,
        },
        body: JSON.stringify({ animationPreference: 'none' }),
      });
      assert.equal(badAnim.status, 400);
      const badAnimBody = (await badAnim.json()) as any;
      assert.equal(badAnimBody.code, 'INVALID_ENUM_VALUE');
    } finally {
      if (srv) await srv.close();
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('7. Default Capybara Companion name initializes to Rara through Repository, Service, and API', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    let srv: Awaited<ReturnType<typeof startTestAppServer>> | undefined;

    try {
      setActiveDatabase(testDb.db);
      assert.equal(DEFAULT_CAPYBARA_NAME, 'Rara');

      const s1 = testDb.db.createUser({
        name: 'Rara User One',
        email: 'rara1@codepath.id',
        passwordHash: 'hash',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });
      const s2 = testDb.db.createUser({
        name: 'Rara User Two',
        email: 'rara2@codepath.id',
        passwordHash: 'hash',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      const repos = getRepositories();
      const repoProfile = await repos.companion.getOrCreateCapybaraProfile(s1.id);
      assert.equal(repoProfile.name, 'Rara');

      const service = new CompanionShopService(getRepositories);
      const serviceData = await service.getCompanionFullData(s2.id);
      assert.equal(serviceData.profile.name, 'Rara');

      srv = await startTestAppServer();
      const session = testDb.db.createSession(s1.id);
      const apiRes = await fetch(`${srv.baseUrl}/api/companion`, {
        headers: { Authorization: `Bearer ${session.id}` },
      });
      assert.equal(apiRes.status, 200);
      const apiJson = (await apiRes.json()) as any;
      assert.equal(apiJson.profile.name, 'Rara');
    } finally {
      if (srv) await srv.close();
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('8. playground_drafts maps draftKey <-> key bidirectionally and persists via repository', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;

    try {
      setActiveDatabase(testDb.db);
      const pgRow = mapPlaygroundDraftToStorage({
        id: 'draft-1',
        userId: 'usr-1',
        key: 'js-challenge-1',
        code: 'console.log("hello");',
        updatedAt: '2026-11-12T10:00:00.000Z',
      });
      assert.equal(pgRow.draftKey, 'js-challenge-1');
      assert.ok(pgRow.updatedAt instanceof Date);

      const apiDraft = mapPlaygroundDraftFromStorage(pgRow);
      assert.equal(apiDraft.key, 'js-challenge-1');
      assert.equal(apiDraft.updatedAt, '2026-11-12T10:00:00.000Z');

      const student = testDb.db.createUser({
        name: 'Draft User',
        email: 'draft-user@codepath.id',
        passwordHash: 'hash',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      const repos = getRepositories();
      const saved = await repos.progress.savePlaygroundDraft(
        student.id,
        'html-free-sandbox',
        '<h1>Hi</h1>'
      );
      assert.equal(saved.key, 'html-free-sandbox');
      const loaded = await repos.progress.getPlaygroundDraft(student.id, 'html-free-sandbox');
      assert.equal(loaded?.code, '<h1>Hi</h1>');
      assert.equal(loaded?.key, 'html-free-sandbox');
    } finally {
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('9. quiz_attempts.scorePercentage numeric string <-> number mapping & reward_configs singleton id=default', () => {
    assert.equal(REWARD_CONFIG_SINGLETON_ID, 'default');
    assert.equal(mapQuizScoreFromStorage('85.50'), 85.5);
    assert.equal(mapQuizScoreFromStorage(100), 100);
    assert.throws(() => mapQuizScoreFromStorage('not-a-number'), /Mapping Error/);

    const mappedAttempt = mapQuizAttemptFromStorage({
      id: 'qa-1',
      userId: 'usr-1',
      moduleId: 'mod-1',
      totalQuestions: 5,
      correctAnswersCount: 4,
      scorePercentage: '80.00',
      passed: true,
      answers: [],
      createdAt: new Date('2026-11-12T12:00:00.000Z'),
    });
    assert.equal(typeof mappedAttempt.scorePercentage, 'number');
    assert.equal(mappedAttempt.scorePercentage, 80);
    assert.equal(mappedAttempt.createdAt, '2026-11-12T12:00:00.000Z');

    const mappedRewardRow = mapRewardConfigToStorage({
      quizCorrectFirstTime: 15,
      moduleCompletionBonus: 30,
      codingChallengeBonus: 20,
      welcomeBonus: 50,
      updatedAt: '2026-11-12T12:00:00.000Z',
    });
    assert.equal(mappedRewardRow.id, 'default');
    assert.equal(mapRewardConfigFromStorage(mappedRewardRow).quizCorrectFirstTime, 15);
  });

  test('10. audit_logs.details normalizes plain strings into JSONB object { message }', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;

    try {
      setActiveDatabase(testDb.db);
      assert.deepEqual(normalizeAuditDetailsForJsonb('Reset by admin'), {
        message: 'Reset by admin',
      });
      assert.deepEqual(normalizeAuditDetailsForJsonb({ step: 1 }), { step: 1 });

      const repos = getRepositories();
      const log = await repos.audit.recordAuditLog({
        action: 'AUDIT_TEST_EVENT',
        actorId: 'usr-admin',
        actorEmail: 'admin@codepath.id',
        details: 'String payload converted to JSONB' as unknown as Record<string, unknown>,
      });
      assert.deepEqual(log.details, { message: 'String payload converted to JSONB' });
    } finally {
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('11. API responses strip passwordHash, tokenHash, and challenge_answers across Auth and Admin endpoints', async () => {
    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    let srv: Awaited<ReturnType<typeof startTestAppServer>> | undefined;

    try {
      setActiveDatabase(testDb.db);
      resetAuthRateLimiters();
      const superAdmin = testDb.db.findUserByEmail('admin@codepath.id')!;
      const superSession = testDb.db.createSession(superAdmin.id);

      srv = await startTestAppServer();

      // 1) POST /api/auth/register strips passwordHash & does not expose verification tokenHash
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Sanitized User',
          email: 'sanitized@codepath.id',
          password: 'StrongPassword123',
          confirmPassword: 'StrongPassword123',
        }),
      });
      assert.equal(regRes.status, 201);
      const regText = await regRes.text();
      assert.equal(regText.includes('passwordHash'), false);
      assert.equal(regText.includes('tokenHash'), false);

      // 2) Newly registered student logs in immediately (mandatory email verification disabled);
      // wrong password returns 401 and valid login & GET /api/auth/me strictly strip passwordHash
      const wrongPasswordLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'sanitized@codepath.id',
          password: 'WrongPassword123',
        }),
      });
      assert.equal(wrongPasswordLoginRes.status, 401);
      const wrongLoginText = await wrongPasswordLoginRes.text();
      assert.equal(wrongLoginText.includes('passwordHash'), false);

      const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'sanitized@codepath.id',
          password: 'StrongPassword123',
        }),
      });
      assert.equal(loginRes.status, 200);
      const loginJson = (await loginRes.json()) as any;
      assert.equal(loginJson.user.role, 'STUDENT');
      assert.equal(loginJson.user.status, 'ACTIVE');
      assert.equal(loginJson.user.emailVerified, true);
      assert.equal('passwordHash' in loginJson.user, false);
      assert.equal('tokenHash' in loginJson.user, false);

      const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${loginJson.token}` },
      });
      assert.equal(meRes.status, 200);
      const meText = await meRes.text();
      assert.equal(meText.includes('passwordHash'), false);

      // 3) Admin invitations & users omit tokenHash & passwordHash
      const invCreate = await fetch(`${srv.baseUrl}/api/admin/invitations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superSession.id}`,
        },
        body: JSON.stringify({
          name: 'Invited Admin',
          email: 'invited-safe@codepath.id',
          role: 'ADMIN',
        }),
      });
      assert.equal(invCreate.status, 201);
      const invCreateJson = (await invCreate.json()) as any;
      assert.equal('tokenHash' in invCreateJson.invitation, false);

      const invList = await fetch(`${srv.baseUrl}/api/admin/invitations`, {
        headers: { Authorization: `Bearer ${superSession.id}` },
      });
      assert.equal(invList.status, 200);
      const invListText = await invList.text();
      assert.equal(invListText.includes('tokenHash'), false);

      const usersList = await fetch(`${srv.baseUrl}/api/admin/users`, {
        headers: { Authorization: `Bearer ${superSession.id}` },
      });
      assert.equal(usersList.status, 200);
      const usersListText = await usersList.text();
      assert.equal(usersListText.includes('passwordHash'), false);

      // 4) Module quiz public payload never leaks correctAnswer
      const lessons = testDb.db.getAllLessons();
      const firstLesson = lessons[0];
      const modQuiz = await fetch(`${srv.baseUrl}/api/modules/${firstLesson.moduleId}/quiz`);
      assert.equal(modQuiz.status, 200);
      const quizText = await modQuiz.text();
      assert.equal(quizText.includes('correctAnswer'), false);
    } finally {
      if (srv) await srv.close();
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });

  test('12. Error classifier maps SQLSTATE 23505/23503/23514/22P02 and JSON repositories enforce duplicate/check constraints', async () => {
    // Classifier mapping for raw PostgreSQL and Drizzle-wrapped cause errors
    const e23505 = classifyDatabaseError({ code: '23505', constraint: 'uq_users_lower_email' });
    assert.equal(e23505?.statusCode, 409);
    assert.equal(e23505?.appCode, 'UNIQUE_VIOLATION');

    const e23503 = classifyDatabaseError({ cause: { code: '23503', constraint: 'lessons_module_id_fkey' } });
    assert.equal(e23503?.statusCode, 400);
    assert.equal(e23503?.appCode, 'FOREIGN_KEY_VIOLATION');

    const e23514 = classifyDatabaseError({ code: '23514' });
    assert.equal(e23514?.statusCode, 400);
    assert.equal(e23514?.appCode, 'CHECK_VIOLATION');

    const e22P02 = classifyDatabaseError({ code: '22P02' });
    assert.equal(e22P02?.statusCode, 400);
    assert.equal(e22P02?.appCode, 'INVALID_ENUM_VALUE');

    const testDb = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;

    try {
      setActiveDatabase(testDb.db);
      const repos = getRepositories();

      // Duplicate email -> 409 / 23505
      await assert.rejects(
        () =>
          repos.users.create({
            name: 'Duplicate Admin',
            email: '  ADMIN@CODEPATH.ID ',
            passwordHash: 'hash',
            role: 'STUDENT',
            status: 'ACTIVE',
            emailVerified: false,
          }),
        (err: unknown) => err instanceof AppError && err.statusCode === 409 && err.sqlState === '23505'
      );

      // Duplicate learning path slug -> 409 / 23505
      const createdPath = await repos.curriculum.createLearningPath({
        title: 'Unique Path Test',
        slug: 'unique-path-slug',
        description: '',
        language: 'Web',
        level: 'Pemula',
        orderIndex: 100,
        status: 'DRAFT',
      });
      await assert.rejects(
        () =>
          repos.curriculum.createLearningPath({
            title: 'Another Path',
            slug: 'unique-path-slug',
            description: '',
            language: 'Web',
            level: 'Pemula',
            orderIndex: 101,
            status: 'DRAFT',
          }),
        (err: unknown) => err instanceof AppError && err.statusCode === 409 && err.sqlState === '23505'
      );

      // Duplicate lesson slug in same module -> 409 / 23505
      const mod = await repos.curriculum.createModule({
        learningPathId: createdPath.id,
        title: 'Mod 1',
        description: '',
        orderIndex: 1,
        status: 'DRAFT',
        passingScore: 70,
      });
      await repos.curriculum.createLesson({
        moduleId: mod.id,
        title: 'Lesson A',
        slug: 'same-lesson-slug',
        summary: '',
        objectives: [],
        estimatedMinutes: 10,
        orderIndex: 1,
        status: 'DRAFT',
      });
      await assert.rejects(
        () =>
          repos.curriculum.createLesson({
            moduleId: mod.id,
            title: 'Lesson B',
            slug: 'same-lesson-slug',
            summary: '',
            objectives: [],
            estimatedMinutes: 10,
            orderIndex: 2,
            status: 'DRAFT',
          }),
        (err: unknown) => err instanceof AppError && err.statusCode === 409 && err.sqlState === '23505'
      );

      // Negative accessory price -> 400 CHECK_VIOLATION (23514)
      await assert.rejects(
        () =>
          repos.companion.createAccessoryItem({
            name: 'Invalid Price Hat',
            description: '',
            category: 'Topi',
            slot: 'head',
            price: -10,
            assetReference: 'cap',
            rarity: 'COMMON',
            isActive: true,
            orderIndex: 1,
          }),
        (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.sqlState === '23514'
      );
    } finally {
      resetActiveDatabase();
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      testDb.cleanup();
    }
  });
});
