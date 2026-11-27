import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import child_process from 'node:child_process';
import {
  Database,
  createTestDatabase,
  setActiveDatabase,
  resetActiveDatabase,
  db,
} from './db';
import { runEtl } from '../../scripts/migrate-json-to-pg';

describe('Test Database Isolation & Safety Hardening Regression Tests', () => {
  const PRIMARY_DB_PATH = path.resolve(process.cwd(), 'data', 'database.json');
  const PRIMARY_BACKUP_DIR = path.resolve(process.cwd(), 'data', 'backups');

  function calculateFileSha256(filePath: string): string {
    const raw = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  test('1. Protection guard prevents test runner from mutating primary database.json', () => {
    // Instantiate a Database pointing directly to primary data/database.json without isolation
    const unisolatedDb = new Database({
      dataDir: path.resolve(process.cwd(), 'data'),
      dbFile: PRIMARY_DB_PATH,
      backupDir: PRIMARY_BACKUP_DIR,
      isTestIsolated: false,
    });

    assert.equal(unisolatedDb.isPrimaryDatabase(), true);
    assert.equal(unisolatedDb.isIsolated(), false);

    // Any attempt to save directly must throw the protection error
    assert.throws(
      () => {
        unisolatedDb.save();
      },
      (err: Error) => {
        return err.message.includes('[DATABASE PROTECTION GUARD]') &&
               err.message.includes('/data/database.json');
      },
      'Protection guard must block save() on primary database during testing'
    );
  });

  test('2. Protection guard blocks backup creation to primary /data/backups/ during testing', () => {
    const unisolatedDb = new Database({
      dataDir: path.resolve(process.cwd(), 'data'),
      dbFile: PRIMARY_DB_PATH,
      backupDir: PRIMARY_BACKUP_DIR,
      isTestIsolated: false,
    });

    assert.throws(
      () => {
        unisolatedDb.createBackup('MANUAL');
      },
      (err: Error) => {
        return err.message.includes('[DATABASE PROTECTION GUARD]') &&
               err.message.includes('/data/backups/');
      },
      'Protection guard must block createBackup() on primary backup directory during testing'
    );
  });

  test('3. Isolated test fixture operates in temp directory and leaves primary database & backups untouched', () => {
    const initialChecksum = calculateFileSha256(PRIMARY_DB_PATH);
    const initialBackupCount = fs.existsSync(PRIMARY_BACKUP_DIR)
      ? fs.readdirSync(PRIMARY_BACKUP_DIR).length
      : 0;

    // Create an isolated fixture
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);

    try {
      assert.ok(fixture.tempDir.includes('codepath-test-'));
      assert.equal(fixture.db.isIsolated(), true);
      assert.equal(fixture.db.isPrimaryDatabase(), false);

      // Perform mutations inside the test fixture
      const createdUser = db.createUser({
        name: 'Isolasi Siswa Test',
        email: `isolated.student.${Date.now()}@test.isolated`,
        passwordHash: '$2b$10$Yq5a4LWippiOvslel5JoOuCgH2BZ7vCWGkoYwOqcsi2JO2fIGpg7a',
        role: 'STUDENT',
        status: 'ACTIVE',
      });
      assert.ok(createdUser.id.startsWith('usr-'));

      const createdInvite = db.createAdminInvitation({
        name: 'Isolasi Admin Test',
        email: `isolated.admin.${Date.now()}@test.isolated`,
        role: 'ADMIN',
        tokenHash: 'abc123tokenhashisolated',
        invitedByUserId: 'usr-admin-1',
        invitedByEmail: 'admin@codepath.id',
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
      assert.ok(createdInvite.id.startsWith('inv-'));

      // Confirm records exist in the isolated database
      const foundInTest = db.findUserByEmail(createdUser.email);
      assert.ok(foundInTest);
      assert.equal(foundInTest.email, createdUser.email);

      // Verify the primary database file was NOT modified
      const currentChecksum = calculateFileSha256(PRIMARY_DB_PATH);
      assert.equal(
        currentChecksum,
        initialChecksum,
        'Primary database.json SHA256 must remain identical after test operations'
      );

      // Verify primary backups directory was NOT modified
      const currentBackupCount = fs.existsSync(PRIMARY_BACKUP_DIR)
        ? fs.readdirSync(PRIMARY_BACKUP_DIR).length
        : 0;
      assert.equal(
        currentBackupCount,
        initialBackupCount,
        'Primary backups count must not increase during test operations'
      );
    } finally {
      fixture.cleanup();
      resetActiveDatabase();
    }

    // Verify cleanup deleted the temporary test directory
    assert.equal(
      fs.existsSync(fixture.tempDir),
      false,
      'Temporary test directory must be completely cleaned up after test'
    );
  });

  test('4. Test fixture data does NOT leak into the application primary database', () => {
    const uniqueEmail = `no-leak-${Date.now()}@test.isolated`;
    const fixture = createTestDatabase();
    setActiveDatabase(fixture.db);

    try {
      db.createUser({
        name: 'No Leak User',
        email: uniqueEmail,
        passwordHash: '$2b$10$Yq5a4LWippiOvslel5JoOuCgH2BZ7vCWGkoYwOqcsi2JO2fIGpg7a',
        role: 'STUDENT',
        status: 'ACTIVE',
      });
    } finally {
      fixture.cleanup();
      resetActiveDatabase();
    }

    // Read directly from primary database
    const primaryData = JSON.parse(fs.readFileSync(PRIMARY_DB_PATH, 'utf-8'));
    const leakedUser = primaryData.users.find(
      (u: any) => u.email.toLowerCase() === uniqueEmail.toLowerCase()
    );
    assert.equal(
      leakedUser,
      undefined,
      'Test fixture user must NEVER leak into the application primary database'
    );
  });

  test('5. Gatekeeper on ETL migrate-json-to-pg rejects LOAD mode with non-zero exit code', () => {
    // 5A: In-process test with overrideArgs
    const previousExitCode = process.exitCode;
    try {
      const etlResult = (runEtl as any)(['--mode=load']);
      // runEtl is async
      return etlResult.then((res: any) => {
        assert.equal(res.blocked, true, 'LOAD mode must be marked as blocked');
        assert.equal(res.status, 'BLOCKED', 'LOAD mode status must be BLOCKED');
        assert.equal(process.exitCode, 1, 'process.exitCode must be set to 1 when LOAD mode is blocked');
      }).finally(() => {
        process.exitCode = previousExitCode;
      });
    } catch (err: any) {
      assert.fail(`Unexpected throw: ${err.message}`);
    }
  });

  test('5B. CLI child process invocation of migrate-json-to-pg --mode=load exits with code 1', () => {
    const res = child_process.spawnSync(
      'npx',
      ['tsx', 'scripts/migrate-json-to-pg.ts', '--mode=load'],
      { encoding: 'utf-8' }
    );

    assert.equal(
      res.status,
      1,
      `CLI invocation with --mode=load must exit with status 1, got ${res.status}`
    );
    const combinedOutput = `${res.stdout}\n${res.stderr}`;
    assert.ok(
      combinedOutput.includes('[GATEKEEPER SECURITY ALERT] MODE LOAD DITOLAK'),
      'Output must contain gatekeeper rejection alert'
    );
  });

  test('6. DRY-RUN operates safely without making external connections or database mutations', async () => {
    const initialChecksum = calculateFileSha256(PRIMARY_DB_PATH);
    const result = await runEtl([]);

    assert.equal(result.blocked, false);
    assert.equal(result.status, 'PASS');
    assert.equal(result.report.overallStatus, 'PASS');
    assert.ok(result.report.summary.totalSourceRecords > 0);

    const postChecksum = calculateFileSha256(PRIMARY_DB_PATH);
    assert.equal(
      postChecksum,
      initialChecksum,
      'DRY-RUN must not mutate data/database.json'
    );
  });
});
