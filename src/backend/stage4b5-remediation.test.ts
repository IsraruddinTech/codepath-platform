import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createPoolConfig, sanitizePostgresErrorMessage } from '../db/index';
import { apiRouter } from './api';
import {
  createTestDatabase,
  resetActiveDatabase,
  setActiveDatabase,
} from './db';
import { classifyDatabaseError } from './infrastructure/error-classifier';
import {
  getRepositories,
  shouldRunInternalStartupDiagnostics,
} from './infrastructure/repository-factory';
import { parseFiniteInteger, VARCHAR_LIMITS } from './infrastructure/validation';
import type { IBackupRepository, RepositoryBundle } from './repositories/interfaces';
import { PostgresBackupRepository } from './repositories/postgres/backup.repository';
import { PostgresCompanionRepository } from './repositories/postgres/companion.repository';
import { PostgresTokenRepository } from './repositories/postgres/token.repository';
import { AdminService } from './services/admin.service';
import { AuthService, resetAuthRateLimiters } from './services/auth.service';
import { CurriculumService } from './services/curriculum.service';
import { EvaluationService } from './services/evaluation.service';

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
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

function createSuperAdminSessionToken(fixture: ReturnType<typeof createTestDatabase>): string {
  const admin = fixture.db.findUserByEmail('admin@codepath.id');
  assert.ok(admin, 'Super admin seed wajib tersedia di test database');
  const session = fixture.db.createSession(admin.id);
  return session.id;
}

describe('Stage 4B.5 Remediation Suite (B.1 – B.12) & Stage 4B.6 Verification', () => {
  test('B.1: SQLSTATE 22001/23502 mapping, VARCHAR limits, and finite integer checks preserving 0', async () => {
    const c22001 = classifyDatabaseError({ code: '22001', message: 'value too long' });
    assert.ok(c22001);
    assert.equal(c22001.statusCode, 400);
    assert.equal(c22001.appCode, 'VALIDATION_ERROR');

    const c23502 = classifyDatabaseError({
      code: '23502',
      message: 'null value in column "title" violates not-null constraint',
      column: 'title',
    });
    assert.ok(c23502);
    assert.equal(c23502.statusCode, 400);
    assert.equal(c23502.appCode, 'VALIDATION_ERROR');
    assert.match(c23502.message, /wajib|NULL/i);

    assert.equal(parseFiniteInteger(0, 'Skor', { min: 0 }), 0);
    assert.throws(() => parseFiniteInteger(Number.NaN, 'Skor'), /bilangan bulat/);
    assert.throws(() => parseFiniteInteger(Number.POSITIVE_INFINITY, 'Skor'), /bilangan bulat/);
    assert.throws(() => parseFiniteInteger('Infinity', 'Skor'), /bilangan bulat/);
    assert.throws(() => parseFiniteInteger(3.14, 'Skor'), /bilangan bulat/);

    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    resetAuthRateLimiters();
    setActiveDatabase(fixture.db);
    const srv = await startTestAppServer();

    try {
      const tooLongName = 'A'.repeat(VARCHAR_LIMITS.USER_NAME + 1);
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: tooLongName,
          email: 'valid-student@example.com',
          password: 'Password123!',
          confirmPassword: 'Password123!',
        }),
      });
      assert.equal(regRes.status, 400);

      const adminToken = createSuperAdminSessionToken(fixture);
      const targetPath = fixture.db.getLearningPaths(false)[0];
      assert.ok(targetPath);

      const badModRes = await fetch(`${srv.baseUrl}/api/admin/modules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          learningPathId: targetPath.id,
          title: 'Modul Uji NaN',
          orderIndex: 'NaN',
          passingScore: 0,
        }),
      });
      assert.equal(badModRes.status, 400);

      const zeroPassModRes = await fetch(`${srv.baseUrl}/api/admin/modules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          learningPathId: targetPath.id,
          title: 'Modul Zero Passing',
          orderIndex: 99,
          passingScore: 0,
        }),
      });
      assert.equal(zeroPassModRes.status, 201);
      const modBody = (await zeroPassModRes.json()) as { module: { passingScore: number } };
      assert.equal(modBody.module.passingScore, 0);
    } finally {
      await srv.close();
      resetActiveDatabase();
      resetAuthRateLimiters();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.2: Concurrent acceptInvitation race allows strictly one winner and rejects contenders with 409', async () => {
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    resetAuthRateLimiters();
    setActiveDatabase(fixture.db);
    const srv = await startTestAppServer();

    try {
      const superToken = createSuperAdminSessionToken(fixture);
      const invRes = await fetch(`${srv.baseUrl}/api/admin/invitations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superToken}`,
        },
        body: JSON.stringify({
          name: 'Calon Admin Race',
          email: 'race-admin@codepath.id',
          role: 'ADMIN',
        }),
      });
      assert.equal(invRes.status, 201);
      const invBody = (await invRes.json()) as { token: string };
      assert.ok(invBody.token);

      const [r1, r2, r3] = await Promise.all([
        fetch(`${srv.baseUrl}/api/auth/accept-invitation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: invBody.token,
            name: 'Winner Admin',
            password: 'AdminPass123!',
            confirmPassword: 'AdminPass123!',
          }),
        }),
        fetch(`${srv.baseUrl}/api/auth/accept-invitation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: invBody.token,
            name: 'Contender Two',
            password: 'AdminPass123!',
            confirmPassword: 'AdminPass123!',
          }),
        }),
        fetch(`${srv.baseUrl}/api/auth/accept-invitation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: invBody.token,
            name: 'Contender Three',
            password: 'AdminPass123!',
            confirmPassword: 'AdminPass123!',
          }),
        }),
      ]);

      const statuses = [r1.status, r2.status, r3.status].sort((a, b) => a - b);
      assert.deepEqual(statuses, [201, 409, 409]);

      const matchingUsers = fixture.db
        .getAllUsers()
        .filter((u) => u.email.toLowerCase() === 'race-admin@codepath.id');
      assert.equal(matchingUsers.length, 1);
    } finally {
      await srv.close();
      resetActiveDatabase();
      resetAuthRateLimiters();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.3: createLessonWithBlocks & updateLessonWithBlocks roll back atomically on invalid block type', async () => {
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    setActiveDatabase(fixture.db);

    try {
      const repos = getRepositories();
      const firstModule = fixture.db.getAllModules(false)[0];
      assert.ok(firstModule);
      const beforeLessonsCount = fixture.db.getAllLessons().length;

      await assert.rejects(
        () =>
          repos.curriculum.createLessonWithBlocks(
            {
              moduleId: firstModule.id,
              title: 'Atomic Fail Lesson',
              slug: 'atomic-fail-lesson',
              summary: 'Harus rollback',
              objectives: ['Obj 1'],
              estimatedMinutes: 10,
              orderIndex: 99,
              status: 'DRAFT',
            },
            [
              {
                type: 'INVALID_BLOCK_TYPE' as any,
                content: { text: 'bad' },
                orderIndex: 1,
              },
            ]
          ),
        /tidak valid/i
      );

      assert.equal(fixture.db.getAllLessons().length, beforeLessonsCount);

      const created = await repos.curriculum.createLessonWithBlocks(
        {
          moduleId: firstModule.id,
          title: 'Atomic Good Lesson',
          slug: 'atomic-good-lesson',
          summary: 'Awal',
          objectives: ['Obj'],
          estimatedMinutes: 15,
          orderIndex: 100,
          status: 'DRAFT',
        },
        [{ type: 'paragraph', content: { text: 'Blok awal' }, orderIndex: 1 }]
      );

      await assert.rejects(
        () =>
          repos.curriculum.updateLessonWithBlocks(
            created.id,
            { title: 'Should Rollback Title' },
            [{ type: 'BAD_TYPE' as any, content: {}, orderIndex: 1 }]
          ),
        /tidak valid/i
      );

      const afterFailedUpdate = await repos.curriculum.getLessonById(created.id);
      assert.equal(afterFailedUpdate?.title, 'Atomic Good Lesson');
      const blocksAfter = await repos.curriculum.getBlocksByLessonId(created.id);
      assert.equal(blocksAfter.length, 1);
      assert.equal((blocksAfter[0].content as { text: string }).text, 'Blok awal');
    } finally {
      resetActiveDatabase();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.4: N+1 queries eliminated (constant O(1) repo calls) and large endpoints enforce SQL pagination', async () => {
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    resetAuthRateLimiters();
    setActiveDatabase(fixture.db);

    try {
      const baseRepos = getRepositories();
      const counts = {
        getModulesByPathId: 0,
        getLessonsByModuleId: 0,
        getChallengeOptions: 0,
        getUserAllProgress: 0,
        getSubmissionsByUserId: 0,
        getModuleById: 0,
        getBlocksByLessonId: 0,
        getChallengesByLessonId: 0,
      };

      const wrapProxy = <T extends object>(target: T, counters: Record<string, number>): T =>
        new Proxy(target, {
          get(obj, prop, receiver) {
            const val = Reflect.get(obj, prop, receiver);
            if (typeof val === 'function') {
              return (...args: unknown[]) => {
                if (typeof prop === 'string' && prop in counters) {
                  counters[prop] += 1;
                }
                return val.apply(obj, args);
              };
            }
            return val;
          },
        });

      const countedBundle: RepositoryBundle = {
        ...baseRepos,
        curriculum: wrapProxy(baseRepos.curriculum, counts),
        challenges: wrapProxy(baseRepos.challenges, counts),
        progress: wrapProxy(baseRepos.progress, counts),
      };

      const curriculumSvc = new CurriculumService(() => countedBundle);
      const adminSvc = new AdminService(() => countedBundle);

      const resetCounts = () => {
        for (const k of Object.keys(counts) as Array<keyof typeof counts>) {
          counts[k] = 0;
        }
      };

      resetCounts();
      const paths = await curriculumSvc.getLearningPaths(null);
      assert.ok(paths.length >= 4);
      assert.equal(counts.getModulesByPathId, 0, 'getLearningPaths should not query modules per path');
      assert.equal(counts.getLessonsByModuleId, 0, 'getLearningPaths should not query lessons per module');

      resetCounts();
      await curriculumSvc.getLearningPathBySlug(paths[0].slug, null);
      assert.equal(counts.getModulesByPathId, 1, 'getLearningPathBySlug queries modules once for the path');
      assert.equal(counts.getLessonsByModuleId, 0, 'getLearningPathBySlug should batch lessons');

      resetCounts();
      const adminPaths = await adminSvc.listPaths();
      assert.ok(adminPaths.length >= 4);
      assert.equal(counts.getModulesByPathId, 0, 'admin.listPaths should batch modules');
      assert.equal(counts.getLessonsByModuleId, 0, 'admin.listPaths should batch lesson counts');

      resetCounts();
      const firstLesson = fixture.db.getAllLessons().find((l) => l.status === 'PUBLISHED');
      assert.ok(firstLesson);
      await curriculumSvc.getLessonDetail(firstLesson.id, null);
      assert.equal(counts.getChallengeOptions, 0, 'getLessonDetail should batch challenge options');

      resetCounts();
      await adminSvc.listUsersWithStatsPaginated({ page: 1, limit: 10, offset: 0 });
      assert.equal(counts.getUserAllProgress, 0, 'listUsersWithStats should batch progress counts');
      assert.equal(counts.getSubmissionsByUserId, 0, 'listUsersWithStats should batch submission stats');

      resetCounts();
      await adminSvc.listLessonsPaginated({ page: 1, limit: 10, offset: 0 });
      assert.equal(counts.getModuleById, 0, 'listLessons should batch module titles');
      assert.equal(counts.getBlocksByLessonId, 0, 'listLessons should batch block counts');
      assert.equal(counts.getChallengesByLessonId, 0, 'listLessons should batch challenge counts');

      // HTTP Pagination tests
      const srv = await startTestAppServer();
      try {
        const superToken = createSuperAdminSessionToken(fixture);
        const lessonsPageRes = await fetch(`${srv.baseUrl}/api/admin/lessons?page=2&limit=5`, {
          headers: { Authorization: `Bearer ${superToken}` },
        });
        assert.equal(lessonsPageRes.status, 200);
        const lessonsBody = (await lessonsPageRes.json()) as {
          lessons: unknown[];
          pagination: { total: number; page: number; limit: number; offset: number; hasMore: boolean };
        };
        assert.equal(lessonsBody.lessons.length, 5);
        assert.equal(lessonsBody.pagination.page, 2);
        assert.equal(lessonsBody.pagination.limit, 5);
        assert.equal(lessonsBody.pagination.offset, 5);
        assert.ok(lessonsBody.pagination.total >= 41);
        assert.equal(lessonsBody.pagination.hasMore, true);

        const badPaginationRes = await fetch(`${srv.baseUrl}/api/admin/lessons?page=0&limit=NaN`, {
          headers: { Authorization: `Bearer ${superToken}` },
        });
        assert.equal(badPaginationRes.status, 400);
      } finally {
        await srv.close();
      }
    } finally {
      resetActiveDatabase();
      resetAuthRateLimiters();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.5: Backup overview exposes driver/capabilities, enforces Super Admin RBAC, and disables JSON backup/restore in PG mode', async () => {
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    resetAuthRateLimiters();
    setActiveDatabase(fixture.db);
    const srv = await startTestAppServer();

    try {
      const anonBackupRes = await fetch(`${srv.baseUrl}/api/admin/backups`);
      assert.equal(anonBackupRes.status, 403);

      const superToken = createSuperAdminSessionToken(fixture);
      const overviewRes = await fetch(`${srv.baseUrl}/api/admin/backups`, {
        headers: { Authorization: `Bearer ${superToken}` },
      });
      assert.equal(overviewRes.status, 200);
      const overview = (await overviewRes.json()) as {
        driver: string;
        capabilities: { jsonBackupSupported: boolean; managedRestoreSupported: boolean };
        backups: unknown[];
      };
      assert.equal(overview.driver, 'json');
      assert.equal(overview.capabilities.jsonBackupSupported, true);
      assert.equal(overview.capabilities.managedRestoreSupported, true);
      assert.ok(Array.isArray(overview.backups));

      const pgBackupRepo: IBackupRepository = new PostgresBackupRepository();
      assert.deepEqual(await pgBackupRepo.listBackups(), []);
      await assert.rejects(() => pgBackupRepo.createBackup('MANUAL'), /PG_BACKUP_NOT_SUPPORTED|PostgreSQL/);
      const pgRestore = await pgBackupRepo.restoreBackup('any.json');
      assert.equal(pgRestore.success, false);

      const adminBackupUi = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/admin/AdminBackupManager.tsx'),
        'utf-8'
      );
      assert.match(adminBackupUi, /Neon|PITR|pg_dump/);
      const adminDashUi = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/admin/AdminDashboard.tsx'),
        'utf-8'
      );
      assert.match(adminDashUi, /Dual-Driver Repository \(JSON \/ PostgreSQL ACID\)/);
    } finally {
      await srv.close();
      resetActiveDatabase();
      resetAuthRateLimiters();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.6: listAdminInvitations is strictly read-only & createAdminInvitation revokes previous pending invite atomically', async () => {
    // 1. Verify PG listAdminInvitations executes SELECT only (zero UPDATE calls)
    let updateCalled = false;
    const mockSelectDb = {
      select: () => ({
        from: () => ({
          orderBy: async () => [],
        }),
      }),
      update: () => {
        updateCalled = true;
        throw new Error('UPDATE must not be called in listAdminInvitations');
      },
    } as any;
    const pgTokenRepo = new PostgresTokenRepository(mockSelectDb);
    const pgInvites = await pgTokenRepo.listAdminInvitations();
    assert.deepEqual(pgInvites, []);
    assert.equal(updateCalled, false);

    // 2. Verify JSON listAdminInvitations is read-only & createAdminInvitation revokes prior pending invite
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    setActiveDatabase(fixture.db);

    try {
      const adminSvc = new AdminService(getRepositories);
      const first = await adminSvc.createAdminInvitation({
        email: 'repeat-admin@codepath.id',
        name: 'Calon Pertama',
        role: 'ADMIN',
      });
      const second = await adminSvc.createAdminInvitation({
        email: 'repeat-admin@codepath.id',
        name: 'Calon Kedua',
        role: 'ADMIN',
      });

      const list = await adminSvc.listAdminInvitations();
      const firstRecord = list.find((i) => i.id === first.invitation.id);
      const secondRecord = list.find((i) => i.id === second.invitation.id);
      assert.equal(firstRecord?.status, 'REVOKED');
      assert.equal(secondRecord?.status, 'PENDING');
    } finally {
      resetActiveDatabase();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.8: Zero reward config uses ?? (never falls back to defaults), PG default seed aligns 10/25/15/50, and login lastLoginAt is non-blocking', async () => {
    // 1. Verify PG ensureRewardConfigRow seeds 10 / 25 / 15 / 50 when empty
    let insertedRewardValues: any = null;
    const mockDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () =>
              insertedRewardValues ? [{ ...insertedRewardValues, updatedAt: new Date() }] : [],
          }),
        }),
      }),
      insert: () => ({
        values: (vals: any) => {
          insertedRewardValues = vals;
          return {
            onConflictDoNothing: async () => undefined,
          };
        },
      }),
    } as any;
    const pgCompanion = new PostgresCompanionRepository(mockDb);
    const pgDefaultCfg = await pgCompanion.getRewardConfig();
    assert.equal(pgDefaultCfg.quizCorrectFirstTime, 10);
    assert.equal(pgDefaultCfg.moduleCompletionBonus, 25);
    assert.equal(pgDefaultCfg.codingChallengeBonus, 15);
    assert.equal(pgDefaultCfg.welcomeBonus, 50);

    // 2. Verify zero reward behavior and non-blocking lastLoginAt in isolated fixture
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    resetAuthRateLimiters();
    setActiveDatabase(fixture.db);

    try {
      const repos = getRepositories();
      const adminSvc = new AdminService(getRepositories);
      const evalSvc = new EvaluationService(getRepositories);

      const zeroCfg = await adminSvc.updateRewardConfig({
        quizCorrectFirstTime: 0,
        moduleCompletionBonus: 0,
        codingChallengeBonus: 0,
        welcomeBonus: 0,
      });
      assert.equal(zeroCfg.quizCorrectFirstTime, 0);
      assert.equal(zeroCfg.moduleCompletionBonus, 0);
      assert.equal(zeroCfg.codingChallengeBonus, 0);
      assert.equal(zeroCfg.welcomeBonus, 0);

      const student = await repos.users.create({
        name: 'Zero Reward Student',
        email: 'zero-reward@example.com',
        passwordHash: 'StudentPass123!',
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerified: true,
      });

      const wallet = await repos.companion.getOrCreateCoinWallet(student.id);
      assert.equal(wallet.balance, 0);
      assert.equal((await repos.companion.getCoinTransactions(student.id)).length, 0);

      const zeroChallenge = await repos.challenges.createChallenge(
        {
          title: 'Zero Reward Quiz Check',
          instructions: 'Pilih A',
          type: 'MULTIPLE_CHOICE',
          difficulty: 'EASY',
          points: 10,
          orderIndex: 1,
          published: true,
        },
        ['A', 'B'],
        { correctAnswer: 'A', explanation: 'A benar' }
      );
      const challengeRes = await evalSvc.submitChallenge({
        userId: student.id,
        challengeId: zeroChallenge.id,
        answer: 'A',
      });
      assert.equal(challengeRes.evaluation.status, 'ACCEPTED');
      assert.equal(challengeRes.coinsEarned, 0);

      const pgRes = await evalSvc.evaluatePlayground({
        userId: student.id,
        challengeId: 'pg-ch-2',
        code: 'function hitungLuas(panjang, lebar) { return panjang * lebar; }',
      });
      assert.equal(pgRes.evaluation.status, 'ACCEPTED');
      assert.equal(pgRes.coinsAwarded, 15);

      // Non-blocking lastLoginAt: failing updateLastLogin should NOT block login
      const baseRepos = getRepositories();
      const failingLastLoginRepos: RepositoryBundle = {
        ...baseRepos,
        users: {
          ...baseRepos.users,
          findById: baseRepos.users.findById.bind(baseRepos.users),
          findByEmail: baseRepos.users.findByEmail.bind(baseRepos.users),
          findAll: baseRepos.users.findAll.bind(baseRepos.users),
          findPaginated: baseRepos.users.findPaginated.bind(baseRepos.users),
          create: baseRepos.users.create.bind(baseRepos.users),
          updateStatus: baseRepos.users.updateStatus.bind(baseRepos.users),
          updateRole: baseRepos.users.updateRole.bind(baseRepos.users),
          updateProfileCredentials: baseRepos.users.updateProfileCredentials.bind(baseRepos.users),
          setEmailVerified: baseRepos.users.setEmailVerified.bind(baseRepos.users),
          countActiveSuperAdmins: baseRepos.users.countActiveSuperAdmins.bind(baseRepos.users),
          updateLastLogin: async () => {
            throw new Error('Transient DB lock on last_login_at');
          },
        },
      };
      const authSvc = new AuthService(() => failingLastLoginRepos);
      const loginRes = await authSvc.login({
        email: 'zero-reward@example.com',
        password: 'StudentPass123!',
      });
      assert.equal(loginRes.user.email, 'zero-reward@example.com');
      assert.ok(loginRes.token);
    } finally {
      resetActiveDatabase();
      resetAuthRateLimiters();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.9: deleteModule & deleteLesson clean up owned challenges only while preserving standalone bank soal', async () => {
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    setActiveDatabase(fixture.db);

    try {
      const repos = getRepositories();
      const parentPath = fixture.db.getLearningPaths(false)[0];
      assert.ok(parentPath);
      const modA = await repos.curriculum.createModule({
        learningPathId: parentPath.id,
        title: 'Modul Delete Target',
        description: 'Akan dihapus',
        orderIndex: 88,
        status: 'DRAFT',
        passingScore: 70,
      });
      const lessonA = await repos.curriculum.createLessonWithBlocks(
        {
          moduleId: modA.id,
          title: 'Lesson Delete Target',
          slug: 'lesson-delete-target',
          summary: 'Akan dihapus',
          objectives: [],
          estimatedMinutes: 10,
          orderIndex: 1,
          status: 'DRAFT',
        },
        [{ type: 'paragraph', content: { text: 'Isi' }, orderIndex: 1 }]
      );

      const lessonChallenge = await repos.challenges.createChallenge(
        {
          lessonId: lessonA.id,
          title: 'Owned Lesson Challenge',
          instructions: 'Jawab',
          type: 'MULTIPLE_CHOICE',
          difficulty: 'EASY',
          points: 10,
          orderIndex: 1,
          published: true,
        },
        ['A', 'B'],
        { correctAnswer: 'A', explanation: 'A benar' }
      );
      const moduleQuizChallenge = await repos.challenges.createChallenge(
        {
          moduleId: modA.id,
          title: 'Owned Module Quiz Challenge',
          instructions: 'Jawab',
          type: 'MULTIPLE_CHOICE',
          difficulty: 'EASY',
          points: 10,
          orderIndex: 1,
          published: true,
        },
        ['X', 'Y'],
        { correctAnswer: 'X', explanation: 'X benar' }
      );
      const standaloneChallenge = await repos.challenges.createChallenge(
        {
          title: 'Standalone Bank Soal',
          instructions: 'Harus bertahan',
          type: 'MULTIPLE_CHOICE',
          difficulty: 'MEDIUM',
          points: 20,
          orderIndex: 1,
          published: true,
        },
        ['1', '2'],
        { correctAnswer: '1', explanation: '1 benar' }
      );

      // Delete lesson -> removes lessonChallenge only
      assert.equal(await repos.curriculum.deleteLesson(lessonA.id), true);
      assert.equal(await repos.challenges.getChallengeById(lessonChallenge.id), undefined);
      assert.ok(await repos.challenges.getChallengeById(moduleQuizChallenge.id));
      assert.ok(await repos.challenges.getChallengeById(standaloneChallenge.id));

      // Delete module -> removes moduleQuizChallenge while keeping standaloneChallenge intact
      assert.equal(await repos.curriculum.deleteModule(modA.id), true);
      assert.equal(await repos.challenges.getChallengeById(moduleQuizChallenge.id), undefined);
      assert.ok(await repos.challenges.getChallengeById(standaloneChallenge.id));
    } finally {
      resetActiveDatabase();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });

  test('B.11: PG pool timeout is 10000ms, strict TLS enforced, startup diagnostics blocked in prod by default, and credentials redacted', () => {
    const poolCfg = createPoolConfig(
      'postgresql://user:supersecret@ep-demo.ap-southeast-1.aws.neon.tech/codepath?sslmode=no-verify',
      true
    );
    assert.equal(poolCfg.connectionTimeoutMillis, 10000);
    assert.deepEqual(poolCfg.ssl, { rejectUnauthorized: true });
    assert.ok(!poolCfg.connectionString?.includes('sslmode'));

    assert.equal(shouldRunInternalStartupDiagnostics({ NODE_ENV: 'production' }), false);
    assert.equal(
      shouldRunInternalStartupDiagnostics({
        NODE_ENV: 'production',
        CODEPATH_INTERNAL_READINESS: 'true',
      }),
      true
    );
    assert.equal(shouldRunInternalStartupDiagnostics({ NODE_ENV: 'test' }), false);

    const sanitized = sanitizePostgresErrorMessage(
      new Error('Failed connecting to postgresql://admin:secretPass123@db.internal:5432/prod')
    );
    assert.ok(!sanitized.includes('secretPass123'));
    assert.ok(sanitized.includes('postgresql://[REDACTED]'));
  });

  test('B.12: Deterministic secondary id tie-breaker ordering when sort keys are equal', async () => {
    const sameTime = '2026-01-15T10:00:00.000Z';
    const fixture = createTestDatabase({
      auditLogs: [
        { id: 'log-a', action: 'A', details: '1', createdAt: sameTime },
        { id: 'log-c', action: 'C', details: '3', createdAt: sameTime },
        { id: 'log-b', action: 'B', details: '2', createdAt: sameTime },
      ],
    });
    setActiveDatabase(fixture.db);

    try {
      const repos = getRepositories();
      const logs = await repos.audit.getAuditLogs(10);
      assert.deepEqual(
        logs.map((l) => l.id),
        ['log-c', 'log-b', 'log-a']
      );
    } finally {
      resetActiveDatabase();
      fixture.cleanup();
    }
  });

  test('B.6 / B.7 / B.10 Runbook documentation contains required SOP, B.6 applied sync, & Stage 4B.13 rate limiter status', () => {
    const runbook = fs.readFileSync(
      path.resolve(process.cwd(), 'docs/POSTGRES_CUTOVER_RUNBOOK.md'),
      'utf-8'
    );
    assert.match(runbook, /SOP Rotasi & Pemulihan Kata Sandi Super Admin/);
    assert.match(runbook, /uq_admin_invitations_pending_email/);
    assert.match(runbook, /APPLIED & VERIFIED/);
    assert.match(runbook, /0001_lean_starbolt\.sql/);
    assert.match(runbook, /auth_rate_limits/);
    assert.match(runbook, /APPLIED & LIVE VERIFIED/);
    assert.match(runbook, /0002_mushy_iron_patriot\.sql/);
  });

  test('Stage 4B.10 (B.6): Schema, idempotent migration, 23505->409 classifier, & invitation PENDING uniqueness invariants', async () => {
    // 1. Schema & Migration Synchronization Verification
    const schemaSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/db/schema.ts'), 'utf-8');
    assert.match(schemaSrc, /uniqueIndex\('uq_admin_invitations_pending_email'\)/);
    assert.match(schemaSrc, /LOWER\(TRIM\(\$\{table\.email\}\)\)/);
    assert.match(schemaSrc, /\$\{table\.status\} = 'PENDING'/);

    const migSql = fs.readFileSync(
      path.resolve(process.cwd(), 'drizzle/migrations/0001_lean_starbolt.sql'),
      'utf-8'
    );
    assert.match(migSql, /CREATE UNIQUE INDEX IF NOT EXISTS "uq_admin_invitations_pending_email"/);
    assert.match(migSql, /LOWER\(TRIM\("email"\)\)/);
    assert.match(migSql, /WHERE "admin_invitations"\."status" = 'PENDING'/);
    // Migration inside Drizzle transaction must NOT execute CONCURRENTLY statement
    const executableMigSql = migSql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    assert.equal(/\bCREATE\s+UNIQUE\s+INDEX\s+CONCURRENTLY\b/i.test(executableMigSql), false);

    const journal = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'drizzle/migrations/meta/_journal.json'), 'utf-8')
    ) as { entries: Array<{ tag: string }> };
    assert.ok(journal.entries.some((e) => e.tag === '0001_lean_starbolt'));

    // 2. Error Classifier: SQLSTATE 23505 on uq_admin_invitations_pending_email maps to HTTP 409 UNIQUE_VIOLATION
    const classifiedPending = classifyDatabaseError({
      code: '23505',
      constraint: 'uq_admin_invitations_pending_email',
      detail: 'Key (lower(btrim(email::text)))=(admin@codepath.id) already exists.',
    });
    assert.ok(classifiedPending);
    assert.equal(classifiedPending.statusCode, 409);
    assert.equal(classifiedPending.appCode, 'UNIQUE_VIOLATION');
    assert.equal(classifiedPending.sqlState, '23505');
    assert.equal(classifiedPending.constraint, 'uq_admin_invitations_pending_email');
    assert.match(classifiedPending.message, /PENDING/i);

    // Generic 23505 fallback still works
    const classifiedOther = classifyDatabaseError({
      code: '23505',
      constraint: 'uq_users_lower_email',
    });
    assert.ok(classifiedOther);
    assert.equal(classifiedOther.statusCode, 409);
    assert.equal(classifiedOther.appCode, 'UNIQUE_VIOLATION');

    // 3. PostgresTokenRepository simulates 23505 from partial unique index -> surfaces AppError(409)
    const mockUniqueViolationDb = {
      insert: () => ({
        values: () => ({
          returning: async () => {
            const pgErr = new Error(
              'duplicate key value violates unique constraint "uq_admin_invitations_pending_email"'
            ) as Error & { code?: string; constraint?: string };
            pgErr.code = '23505';
            pgErr.constraint = 'uq_admin_invitations_pending_email';
            throw pgErr;
          },
        }),
      }),
    } as any;
    const mockPgTokenRepo = new PostgresTokenRepository(mockUniqueViolationDb);
    await assert.rejects(
      () =>
        mockPgTokenRepo.createAdminInvitation({
          email: '  Dup.Admin@CodePath.ID  ',
          name: 'Dup Admin',
          role: 'ADMIN',
          tokenHash: 'hash-dup',
          invitedByUserId: 'system',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        }),
      (err: any) =>
        err?.statusCode === 409 &&
        err?.appCode === 'UNIQUE_VIOLATION' &&
        err?.sqlState === '23505' &&
        err?.constraint === 'uq_admin_invitations_pending_email'
    );

    // 4. Functional parity across all cases (case normalization, ACCEPTED allowance, different emails, parallel requests)
    const fixture = createTestDatabase();
    const prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    delete process.env.CODEPATH_FREEZE_SOURCE;
    setActiveDatabase(fixture.db);

    try {
      const adminSvc = new AdminService(getRepositories);
      const repos = getRepositories();

      // Case: Different emails can both hold PENDING invitations
      const diffA = await adminSvc.createAdminInvitation({
        email: 'alpha-invite@codepath.id',
        name: 'Alpha Admin',
        role: 'ADMIN',
      });
      const diffB = await adminSvc.createAdminInvitation({
        email: 'beta-invite@codepath.id',
        name: 'Beta Admin',
        role: 'ADMIN',
      });
      assert.equal(diffA.invitation.status, 'PENDING');
      assert.equal(diffB.invitation.status, 'PENDING');

      // Case: ACCEPTED status does not block a new PENDING invitation for the same email
      const acceptedOk = await repos.tokens.acceptAdminInvitation(diffA.invitation.id);
      assert.equal(acceptedOk, true);
      const afterAccept = await adminSvc.createAdminInvitation({
        email: 'alpha-invite@codepath.id',
        name: 'Alpha Reinvited',
        role: 'ADMIN',
      });
      assert.equal(afterAccept.invitation.status, 'PENDING');

      // Case: Uppercase + whitespace normalized and parallel requests leave strictly 1 PENDING
      const parallelResults = await Promise.allSettled([
        adminSvc.createAdminInvitation({
          email: '  Race.Admin@CodePath.ID  ',
          name: 'Race One',
          role: 'ADMIN',
        }),
        adminSvc.createAdminInvitation({
          email: 'race.admin@codepath.id',
          name: 'Race Two',
          role: 'ADMIN',
        }),
      ]);
      const fulfilledCount = parallelResults.filter((r) => r.status === 'fulfilled').length;
      const rejectedEntry = parallelResults.find((r) => r.status === 'rejected') as
        | PromiseRejectedResult
        | undefined;
      assert.equal(fulfilledCount, 1);
      assert.ok(rejectedEntry);
      assert.equal(rejectedEntry.reason?.statusCode, 409);
      assert.equal(rejectedEntry.reason?.appCode, 'UNIQUE_VIOLATION');
      assert.equal(rejectedEntry.reason?.sqlState, '23505');
      assert.equal(rejectedEntry.reason?.constraint, 'uq_admin_invitations_pending_email');

      const allInvs = await adminSvc.listAdminInvitations();
      const pendingRace = allInvs.filter(
        (i) => i.email.trim().toLowerCase() === 'race.admin@codepath.id' && i.status === 'PENDING'
      );
      assert.equal(pendingRace.length, 1);
    } finally {
      resetActiveDatabase();
      fixture.cleanup();
      if (prevFreeze !== undefined) process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
    }
  });
});
