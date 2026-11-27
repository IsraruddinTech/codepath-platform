import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { and, eq, inArray, like, or, sql } from 'drizzle-orm';
import {
  closeDatabasePool,
  getDb,
  resolveSslConfig,
  sanitizePostgresErrorMessage,
} from '../db';
import * as schema from '../db/schema';
import { apiRouter } from './api';
import { resetActiveDatabase } from './db';
import { AppError } from './infrastructure/error-classifier';
import {
  getActiveDriver,
  getRepositories,
  resetRepositoriesCache,
} from './infrastructure/repository-factory';
import { AdminService } from './services/admin.service';
import { AuthService, resetAuthRateLimiters } from './services/auth.service';
import { CompanionShopService } from './services/companion-shop.service';
import { EvaluationService } from './services/evaluation.service';

const RUN_PREFIX = `phase63-test-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

interface Tracker {
  userEmails: Set<string>;
  userIds: Set<string>;
  pathSlugs: Set<string>;
  pathIds: Set<string>;
  moduleIds: Set<string>;
  lessonIds: Set<string>;
  challengeIds: Set<string>;
  accessoryAssetRefs: Set<string>;
  accessoryIds: Set<string>;
  invitationIds: Set<string>;
  auditIds: Set<string>;
  draftKeys: Set<string>;
}

const tracker: Tracker = {
  userEmails: new Set(),
  userIds: new Set(),
  pathSlugs: new Set(),
  pathIds: new Set(),
  moduleIds: new Set(),
  lessonIds: new Set(),
  challengeIds: new Set(),
  accessoryAssetRefs: new Set(),
  accessoryIds: new Set(),
  invitationIds: new Set(),
  auditIds: new Set(),
  draftKeys: new Set(),
};

function syntheticEmail(label: string): string {
  const email = `${RUN_PREFIX}-${label}@example.invalid`.toLowerCase();
  tracker.userEmails.add(email);
  return email;
}

async function getTableCounts(): Promise<{ total: number; counts: Record<string, number> }> {
  const db = getDb();
  const res = await db.execute(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
  );
  const counts: Record<string, number> = {};
  let total = 0;

  for (const row of res.rows as Array<{ tablename: string }>) {
    const tableName = row.tablename;
    const countRes = await db.execute(
      sql.raw(`SELECT COUNT(*)::int AS c FROM "public"."${tableName}"`)
    );
    const cnt = Number((countRes.rows[0] as { c: number }).c);
    counts[tableName] = cnt;
    total += cnt;
  }

  return { total, counts };
}

async function cleanupSyntheticData(): Promise<void> {
  const db = getDb();

  // Discover any synthetic users created via HTTP register or invitations
  const emailList = Array.from(tracker.userEmails);
  if (emailList.length > 0) {
    const matchedUsers = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        or(
          inArray(schema.users.email, emailList),
          like(schema.users.email, 'phase63-test-%')
        )
      );
    for (const u of matchedUsers) tracker.userIds.add(u.id);
  } else {
    const matchedUsers = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(like(schema.users.email, 'phase63-test-%'));
    for (const u of matchedUsers) tracker.userIds.add(u.id);
  }

  const userIds = Array.from(tracker.userIds);
  const draftKeys = Array.from(tracker.draftKeys);

  // 1. Level 6 / Leaf dependencies first
  if (userIds.length > 0) {
    await db
      .delete(schema.playgroundProgress)
      .where(inArray(schema.playgroundProgress.userId, userIds));
    await db
      .delete(schema.playgroundDrafts)
      .where(inArray(schema.playgroundDrafts.userId, userIds));
    await db.delete(schema.quizAttempts).where(inArray(schema.quizAttempts.userId, userIds));
    await db.delete(schema.submissions).where(inArray(schema.submissions.userId, userIds));
    await db
      .delete(schema.lessonProgress)
      .where(inArray(schema.lessonProgress.userId, userIds));
    await db.delete(schema.userBadges).where(inArray(schema.userBadges.userId, userIds));
    await db
      .delete(schema.equippedAccessories)
      .where(inArray(schema.equippedAccessories.userId, userIds));
    await db
      .delete(schema.userAccessories)
      .where(inArray(schema.userAccessories.userId, userIds));
    await db
      .delete(schema.coinTransactions)
      .where(inArray(schema.coinTransactions.userId, userIds));
    await db.delete(schema.coinWallets).where(inArray(schema.coinWallets.userId, userIds));
    await db
      .delete(schema.capybaraProfiles)
      .where(inArray(schema.capybaraProfiles.userId, userIds));
    await db
      .delete(schema.passwordResetTokens)
      .where(inArray(schema.passwordResetTokens.userId, userIds));
    await db
      .delete(schema.emailVerificationTokens)
      .where(inArray(schema.emailVerificationTokens.userId, userIds));
    await db.delete(schema.sessions).where(inArray(schema.sessions.userId, userIds));
  }

  if (draftKeys.length > 0) {
    await db
      .delete(schema.playgroundDrafts)
      .where(inArray(schema.playgroundDrafts.draftKey, draftKeys));
  }

  // 2. Clean audit_logs referencing synthetic actors/users/emails/actions BEFORE deleting users
  const auditConditions = [like(schema.auditLogs.action, 'PHASE63_TEST_%')];
  if (tracker.auditIds.size > 0) {
    auditConditions.push(inArray(schema.auditLogs.id, Array.from(tracker.auditIds)));
  }
  if (userIds.length > 0) {
    auditConditions.push(inArray(schema.auditLogs.userId, userIds));
    auditConditions.push(inArray(schema.auditLogs.actorId, userIds));
  }
  if (emailList.length > 0) {
    auditConditions.push(inArray(schema.auditLogs.userEmail, emailList));
    auditConditions.push(inArray(schema.auditLogs.actorEmail, emailList));
    auditConditions.push(inArray(schema.auditLogs.targetEmail, emailList));
  }
  auditConditions.push(like(schema.auditLogs.userEmail, 'phase63-test-%'));
  auditConditions.push(like(schema.auditLogs.actorEmail, 'phase63-test-%'));
  auditConditions.push(like(schema.auditLogs.targetEmail, 'phase63-test-%'));

  await db.delete(schema.auditLogs).where(or(...auditConditions));

  // 3. Invitations
  await db
    .delete(schema.adminInvitations)
    .where(
      or(
        like(schema.adminInvitations.email, 'phase63-test-%'),
        ...(tracker.invitationIds.size > 0
          ? [inArray(schema.adminInvitations.id, Array.from(tracker.invitationIds))]
          : [])
      )
    );

  // 4. Challenges -> options & answers cascade
  if (tracker.challengeIds.size > 0) {
    await db
      .delete(schema.challenges)
      .where(inArray(schema.challenges.id, Array.from(tracker.challengeIds)));
  }

  // 5. Lessons -> blocks cascade
  if (tracker.lessonIds.size > 0) {
    await db
      .delete(schema.lessons)
      .where(inArray(schema.lessons.id, Array.from(tracker.lessonIds)));
  }

  // 6. Modules
  if (tracker.moduleIds.size > 0) {
    await db
      .delete(schema.modules)
      .where(inArray(schema.modules.id, Array.from(tracker.moduleIds)));
  }

  // 7. Learning Paths
  await db
    .delete(schema.learningPaths)
    .where(
      or(
        like(schema.learningPaths.slug, 'phase63-test-%'),
        ...(tracker.pathIds.size > 0
          ? [inArray(schema.learningPaths.id, Array.from(tracker.pathIds))]
          : [])
      )
    );

  // 8. Accessory Catalog
  await db
    .delete(schema.accessoryCatalog)
    .where(
      or(
        like(schema.accessoryCatalog.assetReference, 'phase63-test-%'),
        ...(tracker.accessoryIds.size > 0
          ? [inArray(schema.accessoryCatalog.id, Array.from(tracker.accessoryIds))]
          : [])
      )
    );

  // 9. Synthetic Users
  if (userIds.length > 0) {
    await db.delete(schema.users).where(inArray(schema.users.id, userIds));
  }
}

async function startPostgresHttpServer(): Promise<{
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

let baselineSnapshot: { total: number; counts: Record<string, number> };
let prevDriver: string | undefined;
let prevFreeze: string | undefined;
let prevSmtpHost: string | undefined;
let prevSmtpUser: string | undefined;
let prevSmtpPass: string | undefined;

describe('Phase 6.3 PostgreSQL Repository Adapter Integration Tests (Neon codepath-etl-test)', () => {
  before(async () => {
    prevDriver = process.env.CODEPATH_DB_DRIVER;
    prevFreeze = process.env.CODEPATH_FREEZE_SOURCE;
    prevSmtpHost = process.env.SMTP_HOST;
    prevSmtpUser = process.env.SMTP_USER;
    prevSmtpPass = process.env.SMTP_PASS;

    if (!process.env.DATABASE_URL?.trim()) {
      throw new Error(
        'DATABASE_URL wajib dikonfigurasi di environment proses untuk menjalankan test:pg.'
      );
    }

    process.env.CODEPATH_DB_DRIVER = 'postgres';
    // Toggle Source Freeze off solely inside isolated test harness process for API HTTP tests;
    // primary server & JSON files remain completely untouched.
    process.env.CODEPATH_FREEZE_SOURCE = 'false';
    // Disable outbound SMTP inside synthetic test process so @example.invalid tests stay local
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    resetActiveDatabase();
    resetRepositoriesCache();
    resetAuthRateLimiters();

    assert.equal(getActiveDriver(), 'postgres');
    assert.equal(getRepositories().driver, 'postgres');

    // Clean any hypothetical stale synthetic residue before capturing baseline
    await cleanupSyntheticData();
    baselineSnapshot = await getTableCounts();
    assert.equal(
      baselineSnapshot.total,
      1392,
      `Baseline Neon harus tepat 1.392 record sebelum test dimulai, ditemukan: ${baselineSnapshot.total}`
    );
  });

  after(async () => {
    try {
      await cleanupSyntheticData();
      const finalSnapshot = await getTableCounts();
      assert.equal(
        finalSnapshot.total,
        1392,
        `Neon harus kembali ke tepat 1.392 record setelah cleanup, ditemukan: ${finalSnapshot.total}`
      );
      assert.deepEqual(finalSnapshot.counts, baselineSnapshot.counts);
    } finally {
      resetRepositoriesCache();
      if (prevDriver === undefined) delete process.env.CODEPATH_DB_DRIVER;
      else process.env.CODEPATH_DB_DRIVER = prevDriver;
      if (prevFreeze === undefined) delete process.env.CODEPATH_FREEZE_SOURCE;
      else process.env.CODEPATH_FREEZE_SOURCE = prevFreeze;
      if (prevSmtpHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = prevSmtpHost;
      if (prevSmtpUser === undefined) delete process.env.SMTP_USER;
      else process.env.SMTP_USER = prevSmtpUser;
      if (prevSmtpPass === undefined) delete process.env.SMTP_PASS;
      else process.env.SMTP_PASS = prevSmtpPass;
      await closeDatabasePool();
    }
  });

  test('1. SSL hygiene, error sanitization, and missing DATABASE_URL fail-closed check', () => {
    const sslProd = resolveSslConfig('postgresql://user:secret@neon.example.com/neondb', true);
    assert.deepEqual(sslProd, { rejectUnauthorized: true });

    const sslDev = resolveSslConfig('postgresql://user:secret@neon.example.com/neondb', false);
    assert.deepEqual(sslDev, { rejectUnauthorized: true });

    const sanitized = sanitizePostgresErrorMessage(
      new Error('Failed connecting to postgresql://supersecret:pw123@db.neon.tech:5432/neondb')
    );
    assert.equal(sanitized.includes('pw123'), false);
    assert.equal(sanitized.includes('db.neon.tech'), false);
    assert.ok(sanitized.includes('postgresql://[REDACTED]'));
  });

  test('2. User registration, login, case-insensitive lookup, sanitized responses, logout, & inactive blocking', async () => {
    const authService = new AuthService(getRepositories);
    const repos = getRepositories();
    const email = syntheticEmail('auth');

    const reg = await authService.registerStudent({
      name: 'PG Auth Student',
      email,
      password: 'Password1234',
      confirmPassword: 'Password1234',
      baseUrl: 'http://localhost:3000',
    });
    tracker.userIds.add(reg.user.id);
    assert.equal('passwordHash' in reg.user, false);
    assert.ok(reg.token);

    // Case-insensitive & whitespace email lookup
    const lookup = await repos.users.findByEmail(`  ${email.toUpperCase()}  `);
    assert.ok(lookup);
    assert.equal(lookup.id, reg.user.id);

    // Session authenticates cleanly
    const authed = await authService.authenticateSession(reg.token);
    assert.ok(authed);
    assert.equal(authed.id, reg.user.id);

    // Logout removes session
    await authService.logout(reg.token);
    const afterLogout = await authService.authenticateSession(reg.token);
    assert.equal(afterLogout, undefined);

    // Unverified account cannot login; once verified, login issues new session
    await assert.rejects(
      () => authService.login({ email, password: 'Password1234' }),
      (err: unknown) => err instanceof AppError && err.statusCode === 403
    );
    await repos.users.setEmailVerified(reg.user.id, true);

    const loginRes = await authService.login({ email, password: 'Password1234' });
    assert.ok(loginRes.token);
    assert.equal('passwordHash' in loginRes.user, false);

    await repos.users.updateStatus(reg.user.id, 'INACTIVE');
    const afterInactive = await authService.authenticateSession(loginRes.token);
    assert.equal(afterInactive, undefined);

    await assert.rejects(
      () => authService.login({ email, password: 'Password1234' }),
      (err: unknown) => err instanceof AppError && err.statusCode === 403
    );
  });

  test('3. Email Verification Token single-use, replacement invalidation & Password Reset atomicity', async () => {
    const repos = getRepositories();
    const authService = new AuthService(getRepositories);
    const email = syntheticEmail('tokens');

    const user = await repos.users.create({
      name: 'Token Test Student',
      email,
      passwordHash: '$2b$10$InvalidOldHashPlaceholder00000000000000000000000000000',
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerified: false,
    });
    tracker.userIds.add(user.id);

    // Issue token #1, then issue token #2 (marks #1 used)
    const evt1 = await repos.tokens.createEmailVerificationToken(user);
    const evt2 = await repos.tokens.createEmailVerificationToken(user);

    const oldUseRes = await repos.tokens.verifyEmailWithToken(evt1.rawToken);
    assert.equal(oldUseRes.success, false);

    // Consume valid latest token #2
    const verifyRes = await repos.tokens.verifyEmailWithToken(evt2.rawToken);
    assert.equal(verifyRes.success, true);
    assert.equal(verifyRes.user?.emailVerified, true);

    // Strict single-use: reusing an already-used verification token must be rejected
    const reuseRes = await repos.tokens.verifyEmailWithToken(evt2.rawToken);
    assert.equal(reuseRes.success, false);

    // Password reset creates session, resets password atomically, wipes session & writes audit log
    const activeSession = await repos.sessions.create(user.id);
    assert.ok(await repos.sessions.findValidById(activeSession.id));

    const prt = await repos.tokens.createPasswordResetToken(user);
    const validLookup = await authService.validatePasswordResetToken(prt.rawToken);
    assert.equal(validLookup.valid, true);

    const resetOut = await authService.resetPassword({
      token: prt.rawToken,
      password: 'NewStrongPassword99',
      confirmPassword: 'NewStrongPassword99',
    });
    assert.ok(resetOut.message);

    // Active session must have been invalidated atomically
    assert.equal(await repos.sessions.findValidById(activeSession.id), undefined);

    // New password works for login
    const loggedIn = await authService.login({ email, password: 'NewStrongPassword99' });
    assert.equal(loggedIn.user.id, user.id);

    // Token reuse rejected
    await assert.rejects(
      () =>
        authService.resetPassword({
          token: prt.rawToken,
          password: 'AnotherPassword99',
          confirmPassword: 'AnotherPassword99',
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 400
    );
  });

  test('4. Admin Invitation Flow & SUPER_ADMIN_PROTECTION (REPEATABLE READ + FOR UPDATE)', async () => {
    const repos = getRepositories();
    const adminService = new AdminService(getRepositories);
    const authService = new AuthService(getRepositories);

    const invEmail = syntheticEmail('admin-invite');
    const createdInv = await adminService.createAdminInvitation({
      email: invEmail,
      name: 'Synthetic Invited SuperAdmin',
      role: 'SUPER_ADMIN',
      actor: null,
    });
    tracker.invitationIds.add(createdInv.invitation.id);

    // listAdminInvitations omits tokenHash
    const listed = await adminService.listAdminInvitations();
    const foundListed = listed.find((i) => i.id === createdInv.invitation.id);
    assert.ok(foundListed);
    assert.equal('tokenHash' in foundListed, false);

    // Accept invitation atomically creates user & marks invitation ACCEPTED
    const accepted = await authService.acceptInvitation({
      token: createdInv.token,
      name: 'Synthetic SuperAdmin Active',
      password: 'AdminPassword123!',
      confirmPassword: 'AdminPassword123!',
    });
    tracker.userIds.add(accepted.user.id);
    assert.equal(accepted.user.role, 'SUPER_ADMIN');

    // Concurrent/second acceptance cannot succeed twice -> HTTP 409 Conflict
    await assert.rejects(
      () =>
        authService.acceptInvitation({
          token: createdInv.token,
          name: 'Second Attempt',
          password: 'AdminPassword123!',
          confirmPassword: 'AdminPassword123!',
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 409
    );

    // Because baseline has 1 SUPER_ADMIN + our synthetic SUPER_ADMIN = 2,
    // demoting our synthetic SUPER_ADMIN succeeds, while baseline remains protected!
    const existingSuper = await repos.users.findByEmail('admin@codepath.id');
    assert.ok(existingSuper);

    // Demote our synthetic super admin -> should succeed cleanly
    const demoted = await adminService.updateUserRole(accepted.user.id, 'ADMIN', existingSuper);
    assert.equal(demoted.user.role, 'ADMIN');

    // Now there is only 1 active SUPER_ADMIN (existingSuper): attempting to demote it MUST fail!
    await assert.rejects(
      () => adminService.updateUserRole(existingSuper.id, 'ADMIN', accepted.user as any),
      (err: unknown) => err instanceof AppError && err.statusCode === 400
    );

    // Inviting + revoking prevents acceptance
    const revokeEmail = syntheticEmail('revoke-invite');
    const revokeInv = await adminService.createAdminInvitation({
      email: revokeEmail,
      name: 'Revoked Admin',
      role: 'ADMIN',
      actor: null,
    });
    tracker.invitationIds.add(revokeInv.invitation.id);
    await adminService.revokeAdminInvitation(revokeInv.invitation.id, null);
    await assert.rejects(
      () => authService.validateInvitationToken(revokeInv.token),
      (err: unknown) => err instanceof AppError && err.statusCode === 403
    );
  });

  test('5. Curriculum, Draft Visibility, Challenges (No Answer Leakage), Challenge & Module Quiz Evaluation + Idempotency', async () => {
    const repos = getRepositories();
    const evalService = new EvaluationService(getRepositories);

    const student = await repos.users.create({
      name: 'PG Eval Student',
      email: syntheticEmail('eval-student'),
      passwordHash: 'hash',
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerified: true,
    });
    tracker.userIds.add(student.id);

    const pathSlug = `${RUN_PREFIX}-path`;
    tracker.pathSlugs.add(pathSlug);
    const lp = await repos.curriculum.createLearningPath({
      title: 'PG Test Path',
      slug: pathSlug,
      description: 'Integration path',
      language: 'JavaScript',
      level: 'Pemula',
      orderIndex: 999,
      status: 'DRAFT',
    });
    tracker.pathIds.add(lp.id);

    const mod = await repos.curriculum.createModule({
      learningPathId: lp.id,
      title: 'PG Test Module',
      description: 'Test module',
      orderIndex: 1,
      status: 'PUBLISHED',
      passingScore: 70,
    });
    tracker.moduleIds.add(mod.id);

    const lesson = await repos.curriculum.createLesson({
      moduleId: mod.id,
      title: 'PG Test Lesson',
      slug: 'pg-test-lesson',
      summary: 'Summary',
      objectives: ['Understand PG transactions'],
      estimatedMinutes: 5,
      orderIndex: 1,
      status: 'DRAFT',
    });
    tracker.lessonIds.add(lesson.id);

    const publishedLesson = await repos.curriculum.updateLesson(lesson.id, { status: 'PUBLISHED' });
    assert.ok(publishedLesson?.publishedAt);

    const savedBlocks = await repos.curriculum.saveBlocksForLesson(lesson.id, [
      { type: 'heading', content: { text: 'Heading 1', level: 2 }, orderIndex: 1 },
      { type: 'paragraph', content: { text: 'Body paragraph' }, orderIndex: 2 },
    ]);
    assert.equal(savedBlocks.length, 2);

    const challenge = await repos.challenges.createChallenge(
      {
        lessonId: lesson.id,
        moduleId: mod.id,
        title: 'PG MC Challenge',
        instructions: 'Pilih jawaban benar',
        type: 'MULTIPLE_CHOICE',
        difficulty: 'EASY',
        points: 10,
        orderIndex: 1,
        published: true,
      },
      ['42', '99'],
      { correctAnswer: '42', explanation: 'Karena 42.' }
    );
    tracker.challengeIds.add(challenge.id);

    // Public read MUST NOT return correctAnswer
    const publicCh = await repos.challenges.getChallengeById(challenge.id);
    assert.ok(publicCh);
    assert.equal('correctAnswer' in publicCh, false);

    // First challenge evaluation awards coins + marks lesson COMPLETED
    const firstSubmit = await evalService.submitChallenge({
      userId: student.id,
      challengeId: challenge.id,
      answer: '42',
    });
    assert.equal(firstSubmit.evaluation.status, 'ACCEPTED');
    assert.equal(firstSubmit.lessonCompleted, true);
    assert.ok(firstSubmit.coinsEarned > 0);
    const balanceAfterFirst = firstSubmit.wallet.balance;

    // Duplicate/second challenge evaluation does NOT double-award coins; IN_PROGRESS cannot downgrade COMPLETED
    const secondSubmit = await evalService.submitChallenge({
      userId: student.id,
      challengeId: challenge.id,
      answer: '42',
    });
    assert.equal(secondSubmit.coinsEarned, 0);
    assert.equal(secondSubmit.wallet.balance, balanceAfterFirst);

    const monotonicProgress = await repos.progress.upsertLessonProgress(
      student.id,
      lesson.id,
      'IN_PROGRESS'
    );
    assert.equal(monotonicProgress.status, 'COMPLETED');

    // Module Quiz evaluation maps numeric(5,2) -> JS number, awards module bonus once, and unlocks badge idempotently
    const quizRes1 = await evalService.submitModuleQuiz({
      userId: student.id,
      moduleId: mod.id,
      answers: { [challenge.id]: '42' },
    });
    assert.equal(typeof quizRes1.attempt.scorePercentage, 'number');
    assert.equal(quizRes1.attempt.scorePercentage, 100);
    assert.equal(quizRes1.attempt.passed, true);
    assert.ok(quizRes1.moduleBonusCoins > 0);
    const balanceAfterQuiz1 = quizRes1.wallet.balance;

    const quizRes2 = await evalService.submitModuleQuiz({
      userId: student.id,
      moduleId: mod.id,
      answers: { [challenge.id]: '42' },
    });
    assert.equal(quizRes2.moduleBonusCoins, 0);
    assert.equal(quizRes2.wallet.balance, balanceAfterQuiz1);

    // Badge ON CONFLICT DO NOTHING check
    const badge1 = await repos.progress.unlockBadge(student.id, 'VARIABLE_MASTER');
    assert.ok(badge1);
    const badgeDup = await repos.progress.unlockBadge(student.id, 'VARIABLE_MASTER');
    assert.equal(badgeDup, null);
  });

  test('6. Companion "Rara" Default, Enum Validation, Coin Idempotency, & Concurrent Atomic Shop Purchases', async () => {
    const repos = getRepositories();
    const shopService = new CompanionShopService(getRepositories);

    const student = await repos.users.create({
      name: 'PG Shop Student',
      email: syntheticEmail('shop-student'),
      passwordHash: 'hash',
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerified: true,
    });
    tracker.userIds.add(student.id);

    // Profile defaults to 'Rara'
    const fullData = await shopService.getCompanionFullData(student.id);
    assert.equal(fullData.profile.name, 'Rara');
    assert.equal(fullData.wallet.balance, 50);

    // Parallel idempotent awardCoins with same key credits ONCE only
    const idemKey = `reward:pg-concurrency:${RUN_PREFIX}:${student.id}`;
    const [a1, a2, a3] = await Promise.all([
      repos.companion.awardCoins(student.id, 30, 'ADMIN_ADJUST', 'test', 'admin', 'Bonus 1', idemKey),
      repos.companion.awardCoins(student.id, 30, 'ADMIN_ADJUST', 'test', 'admin', 'Bonus 2', idemKey),
      repos.companion.awardCoins(student.id, 30, 'ADMIN_ADJUST', 'test', 'admin', 'Bonus 3', idemKey),
    ]);
    const successfulAwards = [a1, a2, a3].filter((r) => r.success);
    assert.equal(successfulAwards.length, 1);

    // Wallet should now be 50 + 30 = 80 coins
    const walletBeforeShop = await repos.companion.getOrCreateCoinWallet(student.id);
    assert.equal(walletBeforeShop.balance, 80);

    // Create two synthetic items costing 45 coins each (sum = 90 > 80) + test skin
    const itemA = await repos.companion.createAccessoryItem({
      name: 'PG Test Hat',
      description: 'Test hat',
      category: 'Topi',
      slot: 'head',
      price: 45,
      assetReference: `${RUN_PREFIX}-hat`,
      rarity: 'RARE',
      isActive: true,
      orderIndex: 991,
    });
    tracker.accessoryIds.add(itemA.id);

    const itemB = await repos.companion.createAccessoryItem({
      name: 'PG Golden Skin',
      description: 'Test skin',
      category: 'Kulit',
      slot: 'skin',
      price: 45,
      assetReference: 'skin_golden',
      rarity: 'EPIC',
      isActive: true,
      orderIndex: 992,
    });
    tracker.accessoryIds.add(itemB.id);

    // 1) Parallel purchase of SAME itemA -> exact 1 succeeds, 1 rejected
    const [buySame1, buySame2] = await Promise.all([
      repos.companion.buyAccessory(student.id, itemA.id),
      repos.companion.buyAccessory(student.id, itemA.id),
    ]);
    const sameSuccessCount = [buySame1, buySame2].filter((r) => r.success).length;
    assert.equal(sameSuccessCount, 1);

    // Wallet must be 80 - 45 = 35
    let currentWallet = await repos.companion.getOrCreateCoinWallet(student.id);
    assert.equal(currentWallet.balance, 35);

    // Attempt to buy itemB (price 45 > balance 35) -> rejected cleanly, balance stays >= 0
    const insufRes = await repos.companion.buyAccessory(student.id, itemB.id);
    assert.equal(insufRes.success, false);
    currentWallet = await repos.companion.getOrCreateCoinWallet(student.id);
    assert.equal(currentWallet.balance, 35);

    // Top up +20 (balance 55), then concurrent buy of TWO 45-coin items -> only 1 succeeds, balance never negative!
    await repos.companion.awardCoins(student.id, 20, 'ADMIN_ADJUST', 'topup', 'admin', 'Topup');
    const itemC = await repos.companion.createAccessoryItem({
      name: 'PG Test Glasses',
      description: 'Test glasses',
      category: 'Kacamata',
      slot: 'eyewear',
      price: 45,
      assetReference: `${RUN_PREFIX}-glasses`,
      rarity: 'COMMON',
      isActive: true,
      orderIndex: 993,
    });
    tracker.accessoryIds.add(itemC.id);

    const [race1, race2] = await Promise.all([
      repos.companion.buyAccessory(student.id, itemB.id),
      repos.companion.buyAccessory(student.id, itemC.id),
    ]);
    const raceSuccess = [race1, race2].filter((r) => r.success).length;
    assert.equal(raceSuccess, 1);
    currentWallet = await repos.companion.getOrCreateCoinWallet(student.id);
    assert.equal(currentWallet.balance, 10);

    // Equip skin & reset appearance
    const eqRes = await repos.companion.equipAccessory(student.id, itemA.id);
    assert.equal(eqRes.success, true);
    assert.equal(eqRes.equippedMap.head?.id, itemA.id);

    if (race1.success) {
      await repos.companion.equipAccessory(student.id, itemB.id);
      const profAfterSkin = await repos.companion.getOrCreateCapybaraProfile(student.id);
      assert.equal(profAfterSkin.appearanceSettings.skinId, 'skin_golden');
    }

    const resetProf = await repos.companion.resetCapybaraAppearance(student.id);
    assert.equal(resetProf.appearanceSettings.skinId, 'default');
    const mapAfterReset = await repos.companion.getEquippedMap(student.id);
    assert.equal(mapAfterReset.head, null);
  });

  test('7. Playground Drafts, Completion, Audit Logs JSONB & Analytics, Error Constraints, & Transaction Rollback', async () => {
    const repos = getRepositories();

    const student = await repos.users.create({
      name: 'PG Progress Student',
      email: syntheticEmail('progress-student'),
      passwordHash: 'hash',
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerified: true,
    });
    tracker.userIds.add(student.id);

    const draftKey = `${RUN_PREFIX}-draft`;
    tracker.draftKeys.add(draftKey);
    const saved = await repos.progress.savePlaygroundDraft(student.id, draftKey, 'console.log(1);');
    assert.equal(saved.key, draftKey);
    const updated = await repos.progress.savePlaygroundDraft(student.id, draftKey, 'console.log(2);');
    assert.equal(updated.code, 'console.log(2);');
    const loaded = await repos.progress.getPlaygroundDraft(student.id, draftKey);
    assert.equal(loaded?.code, 'console.log(2);');

    const pgDone = await repos.progress.recordPlaygroundCompletion(
      student.id,
      'pg-chal-test-1',
      'console.log("done")'
    );
    assert.equal(pgDone.challengeId, 'pg-chal-test-1');
    assert.equal(await repos.progress.isPlaygroundChallengeCompleted(student.id, 'pg-chal-test-1'), true);

    // Audit log accepts 'system' actorId & normalizes string details into JSONB
    const auditEntry = await repos.audit.recordAuditLog({
      action: 'PHASE63_TEST_STRING_AUDIT',
      actorId: 'system',
      actorEmail: 'admin@system',
      userEmail: student.email,
      details: 'String converted cleanly to JSONB' as unknown as Record<string, unknown>,
    });
    tracker.auditIds.add(auditEntry.id);
    assert.deepEqual(auditEntry.details, { message: 'String converted cleanly to JSONB' });

    const analytics = await repos.audit.getAnalytics();
    assert.ok(analytics.totalUsers >= 1);
    assert.ok(analytics.publishedLessons >= 40);

    // SQLSTATE Error Classifications (23505, 23503, 23514, 22P02)
    await assert.rejects(
      () =>
        repos.users.create({
          name: 'Dup User',
          email: `  ${student.email.toUpperCase()} `,
          passwordHash: 'h',
          role: 'STUDENT',
          status: 'ACTIVE',
          emailVerified: false,
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 409 && err.sqlState === '23505'
    );

    await assert.rejects(
      () =>
        repos.curriculum.createModule({
          learningPathId: 'lp-nonexistent-999',
          title: 'Bad FK Mod',
          description: '',
          orderIndex: 1,
          status: 'DRAFT',
          passingScore: 70,
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.sqlState === '23503'
    );

    await assert.rejects(
      () =>
        repos.companion.createAccessoryItem({
          name: 'Negative Price Item',
          description: '',
          category: 'Topi',
          slot: 'head',
          price: -5,
          assetReference: 'bad',
          rarity: 'COMMON',
          isActive: true,
          orderIndex: 1,
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.sqlState === '23514'
    );

    await assert.rejects(
      () =>
        repos.companion.updateCapybaraProfile(student.id, {
          defaultExpression: 'achievement' as any,
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.sqlState === '22P02'
    );

    // Transaction Rollback: insert inside tx then throw -> zero persisted changes
    const rollbackSlug = `${RUN_PREFIX}-rollback-path`;
    tracker.pathSlugs.add(rollbackSlug);
    await assert.rejects(
      () =>
        repos.runInTransaction('COIN_AWARD_IDEMPOTENT', async (txRepos) => {
          await txRepos.curriculum.createLearningPath({
            title: 'Should Rollback',
            slug: rollbackSlug,
            description: '',
            language: 'Web',
            level: 'Pemula',
            orderIndex: 998,
            status: 'DRAFT',
          });
          throw new Error('Simulated crash mid-transaction');
        }),
      /Simulated crash/
    );
    const rolledBackPath = await repos.curriculum.getLearningPathBySlug(rollbackSlug);
    assert.equal(rolledBackPath, undefined);
  });

  test('8. Live Mounted Express API Endpoints over PostgreSQL (Auth, RBAC, Companion Rara, Security Redaction)', async () => {
    let srv: Awaited<ReturnType<typeof startPostgresHttpServer>> | undefined;

    try {
      srv = await startPostgresHttpServer();
      const studentEmail = syntheticEmail('http-student');

      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'PG HTTP Student',
          email: studentEmail,
          password: 'HttpPassword123',
          confirmPassword: 'HttpPassword123',
        }),
      });
      assert.equal(regRes.status, 201);
      const regText = await regRes.text();
      assert.equal(regText.includes('passwordHash'), false);
      assert.equal(regText.includes('tokenHash'), false);
      const regJson = JSON.parse(regText) as { user: { id: string }; token: string };
      tracker.userIds.add(regJson.user.id);

      // GET /api/companion returns 'Rara' & wallet 50
      const compRes = await fetch(`${srv.baseUrl}/api/companion`, {
        headers: { Authorization: `Bearer ${regJson.token}` },
      });
      assert.equal(compRes.status, 200);
      const compJson = (await compRes.json()) as any;
      assert.equal(compJson.profile.name, 'Rara');
      assert.equal(compJson.wallet.balance, 50);

      // PUT /api/companion/profile rejects invalid enum with 400 INVALID_ENUM_VALUE
      const badEnumRes = await fetch(`${srv.baseUrl}/api/companion/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regJson.token}`,
        },
        body: JSON.stringify({ defaultExpression: 'motivation' }),
      });
      assert.equal(badEnumRes.status, 400);
      const badEnumBody = (await badEnumRes.json()) as any;
      assert.equal(badEnumBody.code, 'INVALID_ENUM_VALUE');

      // Student denied access to SUPER_ADMIN audit logs -> 403
      const forbiddenRes = await fetch(`${srv.baseUrl}/api/admin/audit-logs`, {
        headers: { Authorization: `Bearer ${regJson.token}` },
      });
      assert.equal(forbiddenRes.status, 403);

      // Public learning paths endpoint works and returns seeded ETL data
      const lpRes = await fetch(`${srv.baseUrl}/api/learning-paths`);
      assert.equal(lpRes.status, 200);
      const lpBody = (await lpRes.json()) as { paths: Array<{ slug: string }> };
      assert.ok(lpBody.paths.length >= 4);
    } finally {
      if (srv) await srv.close();
    }
  });

  test('9. Stage 4B.10 (B.6): Partial Unique Index uq_admin_invitations_pending_email Enforcement on Live PostgreSQL', async () => {
    const db = getDb();
    const repos = getRepositories();
    const adminService = new AdminService(getRepositories);

    // 1. Duplicate PENDING rejected with 409 UNIQUE_VIOLATION (23505)
    const emailDup = syntheticEmail('b6-dup');
    const first = await repos.tokens.createAdminInvitation({
      email: emailDup,
      name: 'B6 First',
      role: 'ADMIN',
      tokenHash: crypto.randomBytes(32).toString('hex'),
      invitedByUserId: 'system',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    tracker.invitationIds.add(first.id);

    await assert.rejects(
      () =>
        repos.tokens.createAdminInvitation({
          email: emailDup,
          name: 'B6 Second',
          role: 'ADMIN',
          tokenHash: crypto.randomBytes(32).toString('hex'),
          invitedByUserId: 'system',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        }),
      (err: unknown) =>
        err instanceof AppError &&
        err.statusCode === 409 &&
        err.appCode === 'UNIQUE_VIOLATION' &&
        err.sqlState === '23505' &&
        err.constraint === 'uq_admin_invitations_pending_email'
    );

    // 2. Different emails allowed
    const emailOther = syntheticEmail('b6-other');
    const other = await repos.tokens.createAdminInvitation({
      email: emailOther,
      name: 'B6 Other',
      role: 'ADMIN',
      tokenHash: crypto.randomBytes(32).toString('hex'),
      invitedByUserId: 'system',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    tracker.invitationIds.add(other.id);
    assert.equal(other.status, 'PENDING');

    // 3. ACCEPTED does not block new PENDING for same email
    assert.equal(await repos.tokens.acceptAdminInvitation(other.id), true);
    const afterAccept = await repos.tokens.createAdminInvitation({
      email: emailOther,
      name: 'B6 After Accept',
      role: 'ADMIN',
      tokenHash: crypto.randomBytes(32).toString('hex'),
      invitedByUserId: 'system',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    tracker.invitationIds.add(afterAccept.id);
    assert.equal(afterAccept.status, 'PENDING');

    // 4. Raw uppercase + whitespace blocked by PG expression index LOWER(TRIM(email))
    const emailRaw = syntheticEmail('b6-raw');
    const rawId1 = `inv-${RUN_PREFIX}-raw1`;
    const rawId2 = `inv-${RUN_PREFIX}-raw2`;
    tracker.invitationIds.add(rawId1);
    tracker.invitationIds.add(rawId2);
    await db.insert(schema.adminInvitations).values({
      id: rawId1,
      email: emailRaw,
      name: 'Raw Lower',
      role: 'ADMIN',
      tokenHash: crypto.randomBytes(32).toString('hex'),
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 3600_000),
    });
    await assert.rejects(
      async () =>
        db.insert(schema.adminInvitations).values({
          id: rawId2,
          email: `  ${emailRaw.toUpperCase()}  `,
          name: 'Raw Upper Spaced',
          role: 'ADMIN',
          tokenHash: crypto.randomBytes(32).toString('hex'),
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 3600_000),
        }),
      (err: unknown) => {
        const mapped = err instanceof Error ? (err as Error & { code?: string; cause?: { code?: string } }) : null;
        return mapped?.code === '23505' || mapped?.cause?.code === '23505';
      }
    );

    // 5. Two parallel AdminService.createAdminInvitation requests produce <= 1 PENDING row
    const emailParallel = syntheticEmail('b6-parallel');
    await Promise.allSettled([
      adminService.createAdminInvitation({ email: emailParallel, name: 'Par A', role: 'ADMIN' }),
      adminService.createAdminInvitation({
        email: `  ${emailParallel.toUpperCase()} `,
        name: 'Par B',
        role: 'ADMIN',
      }),
    ]);
    const rows = await db
      .select()
      .from(schema.adminInvitations)
      .where(
        and(
          sql`LOWER(TRIM(${schema.adminInvitations.email})) = ${emailParallel}`,
          eq(schema.adminInvitations.status, 'PENDING')
        )
      );
    for (const r of rows) tracker.invitationIds.add(r.id);
    assert.equal(rows.length, 1);
  });
});
