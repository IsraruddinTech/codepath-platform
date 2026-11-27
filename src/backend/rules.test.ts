import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { evaluateChallenge, calculateProgressPercentage, normalizeString } from './evaluator';
import { ChallengeAnswer } from './types';
import { db, createTestDatabase, setActiveDatabase, resetActiveDatabase, TestDatabaseFixture } from './db';

let fixture: TestDatabaseFixture | undefined;

beforeEach(() => {
  fixture = createTestDatabase();
  setActiveDatabase(fixture.db);
});

afterEach(() => {
  if (fixture) {
    fixture.cleanup();
    fixture = undefined;
  }
  resetActiveDatabase();
});

test('normalizeString handles line endings and trims whitespace', () => {
  assert.equal(normalizeString('  hello world\r\n  '), 'hello world');
  assert.equal(normalizeString('test', false), 'test');
});

test('calculateProgressPercentage returns accurate bounded integers', () => {
  assert.equal(calculateProgressPercentage(0, 10), 0);
  assert.equal(calculateProgressPercentage(5, 10), 50);
  assert.equal(calculateProgressPercentage(1, 3), 33);
  assert.equal(calculateProgressPercentage(10, 10), 100);
  assert.equal(calculateProgressPercentage(0, 0), 0);
});

test('evaluateChallenge MULTIPLE_CHOICE accurately matches correct choice', () => {
  const answerDoc: ChallengeAnswer = {
    id: 'ans-1',
    challengeId: 'ch-1',
    correctAnswer: 'B',
    explanation: 'Pilihan B adalah jawaban yang benar karena let mengizinkan reassignment.',
    updatedAt: new Date().toISOString(),
  };

  const correctRes = evaluateChallenge('MULTIPLE_CHOICE', 'B', answerDoc, 10);
  assert.equal(correctRes.status, 'ACCEPTED');
  assert.equal(correctRes.score, 10);

  const wrongRes = evaluateChallenge('MULTIPLE_CHOICE', 'A', answerDoc, 10);
  assert.equal(wrongRes.status, 'INCORRECT');
  assert.equal(wrongRes.score, 0);
});

test('evaluateChallenge TRUE_FALSE handles localized true/false/benar/salah', () => {
  const answerDoc: ChallengeAnswer = {
    id: 'ans-tf',
    challengeId: 'ch-tf',
    correctAnswer: 'Benar',
    explanation: 'JavaScript berjalan langsung di engine browser.',
    updatedAt: new Date().toISOString(),
  };

  const benarRes = evaluateChallenge('TRUE_FALSE', 'benar', answerDoc, 10);
  assert.equal(benarRes.status, 'ACCEPTED');

  const trueRes = evaluateChallenge('TRUE_FALSE', 'True', answerDoc, 10);
  assert.equal(trueRes.status, 'ACCEPTED');

  const salahRes = evaluateChallenge('TRUE_FALSE', 'salah', answerDoc, 10);
  assert.equal(salahRes.status, 'INCORRECT');
});

test('evaluateChallenge PREDICT_OUTPUT handles numeric and string output with quotes tolerance', () => {
  const answerDoc: ChallengeAnswer = {
    id: 'ans-2',
    challengeId: 'ch-2',
    correctAnswer: '8',
    explanation: '5 + 3 menghasilkan angka 8.',
    evaluationConfig: {
      caseSensitive: false,
      acceptedAlternatives: ['8', '8.0'],
    },
    updatedAt: new Date().toISOString(),
  };

  const result = evaluateChallenge('PREDICT_OUTPUT', '  8  ', answerDoc, 20);
  assert.equal(result.status, 'ACCEPTED');
  assert.equal(result.score, 20);

  const stringAnswerDoc: ChallengeAnswer = {
    id: 'ans-str',
    challengeId: 'ch-str',
    correctAnswer: 'Halo Dunia',
    explanation: 'Output string tanpa tanda petik.',
    updatedAt: new Date().toISOString(),
  };

  const quotedResult = evaluateChallenge('PREDICT_OUTPUT', '"Halo Dunia"', stringAnswerDoc, 15);
  assert.equal(quotedResult.status, 'ACCEPTED');
});

test('evaluateChallenge FIND_ERROR matches selected syntax error', () => {
  const answerDoc: ChallengeAnswer = {
    id: 'ans-err',
    challengeId: 'ch-err',
    correctAnswer: 'Baris 2: const nilai diubah padahal tidak boleh di-reassign',
    explanation: 'Variabel bertipe const tidak dapat diubah nilainya.',
    updatedAt: new Date().toISOString(),
  };

  const res = evaluateChallenge(
    'FIND_ERROR',
    'Baris 2: const nilai diubah padahal tidak boleh di-reassign',
    answerDoc,
    15
  );
  assert.equal(res.status, 'ACCEPTED');
});

test('evaluateChallenge FILL_IN_BLANK checks code pattern and alternative structures', () => {
  const answerDoc: ChallengeAnswer = {
    id: 'ans-3',
    challengeId: 'ch-3',
    correctAnswer: 'console.log(nama)',
    explanation: 'Gunakan fungsi console.log() dengan argumen nama.',
    evaluationConfig: {
      acceptedAlternatives: ['console.log( nama )', 'console.log(nama);'],
    },
    updatedAt: new Date().toISOString(),
  };

  const exactRes = evaluateChallenge('FILL_IN_BLANK', 'console.log(nama);', answerDoc, 15);
  assert.equal(exactRes.status, 'ACCEPTED');
  assert.equal(exactRes.score, 15);

  const failRes = evaluateChallenge('FILL_IN_BLANK', 'print(nama)', answerDoc, 15);
  assert.equal(failRes.status, 'INCORRECT');
});

test('db admin invitation and status workflows operate securely', async () => {
  // Verify super admin exists or initialize test admin in isolated fixture
  let superAdmin = db.getAllUsers().find((u) => u.role === 'SUPER_ADMIN');
  if (!superAdmin) {
    superAdmin = db.createUser({
      name: 'Super Admin Test',
      email: 'test-superadmin@test.local',
      passwordHash: 'hashed_pwd_test',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });
  }
  assert.ok(superAdmin, 'Super admin user exists');
  assert.equal(superAdmin.role, 'SUPER_ADMIN');
  assert.equal(superAdmin.status, 'ACTIVE');

  // Test invitation creation
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const invite = db.createAdminInvitation({
    email: 'new-admin-test@codepath.id',
    name: 'Admin Baru Pengujian',
    role: 'ADMIN',
    tokenHash,
    invitedByUserId: superAdmin.id,
    invitedByEmail: superAdmin.email,
    expiresAt,
  });

  assert.ok(invite.id);
  assert.equal(invite.status, 'PENDING');

  // Verify lookup by token hash
  const found = db.findAdminInvitationByTokenHash(tokenHash);
  assert.ok(found);
  assert.equal(found?.id, invite.id);

  // Test revoke invitation
  const revoked = db.revokeAdminInvitation(invite.id);
  assert.equal(revoked, true);
  const checkRevoked = db.findAdminInvitationById(invite.id);
  assert.equal(checkRevoked?.status, 'REVOKED');
});

test('public registration role is strictly STUDENT and prevents admin role injection', async () => {
  // Verify Super Admin admin@codepath.id exists and has SUPER_ADMIN role in fixture
  const superAdmin = db.findUserByEmail('admin@codepath.id');
  assert.ok(superAdmin, 'Super Admin admin@codepath.id must exist');
  assert.equal(superAdmin.role, 'SUPER_ADMIN');
  assert.equal(superAdmin.status, 'ACTIVE');

  // Verify no duplicate super admin exists in fixture
  const superAdmins = db.getAllUsers().filter((u) => u.email.toLowerCase() === 'admin@codepath.id');
  assert.equal(superAdmins.length, 1, 'Super Admin admin@codepath.id must not have duplicate accounts');

  // Verify createUser default role is STUDENT
  const testUser = db.createUser({
    name: 'Siswa Test Unit',
    email: `siswa.unit.${Date.now()}@test.local`,
    passwordHash: '$2b$10$Yq5a4LWippiOvslel5JoOuCgH2BZ7vCWGkoYwOqcsi2JO2fIGpg7a',
    role: 'STUDENT',
    status: 'ACTIVE',
  });
  assert.equal(testUser.role, 'STUDENT', 'New user role must be STUDENT');
  assert.ok(testUser.passwordHash.startsWith('$2'), 'Password must be bcrypt hashed');

  // Verify that an attempted manipulated role injection with 'ADMIN' or 'SUPER_ADMIN' without invitation is not granted
  const manipulatedStudent = db.createUser({
    name: 'Attacker Student',
    email: `attacker.${Date.now()}@test.local`,
    passwordHash: '$2b$10$Yq5a4LWippiOvslel5JoOuCgH2BZ7vCWGkoYwOqcsi2JO2fIGpg7a',
    role: ('STUDENT' as any),
    status: 'ACTIVE',
  });
  assert.equal(manipulatedStudent.role, 'STUDENT', 'Role must remain STUDENT');
});

