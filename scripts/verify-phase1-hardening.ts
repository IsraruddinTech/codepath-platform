import { db } from '../src/backend/db';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { getLastSentEmail, clearLastSentEmail } from '../src/backend/email-service';

let testsPassed = 0;
let testsFailed = 0;

function assert(condition: boolean, testName: string, details?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    testsPassed++;
  } else {
    console.error(`  ❌ FAIL: ${testName}${details ? ` -> ${details}` : ''}`);
    testsFailed++;
  }
}

async function runHardeningTests() {
  console.log('\n======================================================');
  console.log('🧪 CODEPATH PHASE 1: CORE SYSTEM HARDENING VERIFICATION');
  console.log('======================================================\n');

  // -------------------------------------------------------------------------
  // TEST SUITE 1: AUTHENTICATION & ROLE SEPARATION
  // -------------------------------------------------------------------------
  console.log('--- [1] Audit Autentikasi dan Role Separation ---');

  // 1.1 Super Admin Bootstrap check
  const superAdmin = db.findUserByEmail('admin@codepath.id');
  assert(!!superAdmin, 'Super Admin bootstrap akun admin@codepath.id harus ada');
  assert(superAdmin?.role === 'SUPER_ADMIN', 'Akun admin@codepath.id harus ber-role SUPER_ADMIN');
  assert(Boolean(superAdmin?.passwordHash?.startsWith('$2')), 'Password Super Admin harus di-hash menggunakan bcrypt');

  // 1.2 Public registration strictly sets STUDENT
  const testStudentEmail = `student.test.${Date.now()}@codepath.test`;
  const createdStudent = db.createUser({
    name: 'Siswa Peneliti Hardening',
    email: testStudentEmail,
    passwordHash: bcrypt.hashSync('RahasiaSiswa123!', 10),
    role: 'STUDENT',
    status: 'ACTIVE',
    emailVerified: false,
  });

  assert(createdStudent.role === 'STUDENT', 'Registrasi mandiri menghasilkan role STUDENT');
  assert(createdStudent.emailVerified === false, 'Registrasi baru memiliki status emailVerified: false');

  // 1.3 Inactive account check
  db.updateUserStatus(createdStudent.id, 'INACTIVE');
  const inactiveUser = db.findUserById(createdStudent.id);
  assert(inactiveUser?.status === 'INACTIVE', 'Status akun berhasil dinonaktifkan');
  const inactiveSession = db.createSession(createdStudent.id);
  // Session lookup should reflect inactive
  db.updateUserStatus(createdStudent.id, 'ACTIVE'); // reactivate for further tests

  // -------------------------------------------------------------------------
  // TEST SUITE 2: FORGOT PASSWORD & SINGLE-USE TOKEN LIFECYCLE
  // -------------------------------------------------------------------------
  console.log('\n--- [2] Forgot Password & Token Security ---');

  // 2.1 Generate token
  const { rawToken, record: resetRecord } = db.createPasswordResetToken(createdStudent);
  assert(rawToken.length === 64, 'Token raw harus berupa 32-byte hex string (64 karakter)');
  assert(!resetRecord.used, 'Token baru harus berstatus used: false');

  // 2.2 Verify token validity
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  const foundToken = db.findPasswordResetTokenByHash(hashedToken);
  assert(!!foundToken && foundToken.userId === createdStudent.id, 'Token reset valid ditemukan melalui SHA-256 hash');

  // 2.3 Reset password execution
  const newPlainPass = 'PasswordBaru#2026';
  const resetResult = db.resetPasswordWithToken(rawToken, newPlainPass);
  assert(resetResult.success, 'Reset kata sandi dengan token valid harus berhasil');

  const updatedUser = db.findUserById(createdStudent.id);
  const passMatches = bcrypt.compareSync(newPlainPass, updatedUser!.passwordHash);
  assert(passMatches, 'Kata sandi baru pengguna berhasil di-update dengan bcrypt hash baru');

  // 2.4 Token single-use enforcement: second attempt MUST fail
  const secondAttempt = db.resetPasswordWithToken(rawToken, 'PasswordHacker123!');
  assert(!secondAttempt.success, 'Token pemulihan yang sudah digunakan TIDAK BOLEH dapat dipakai ulang (Single-Use)');

  // 2.5 Invalidate sessions on password reset
  const oldSession = db.createSession(createdStudent.id);
  const { rawToken: token2 } = db.createPasswordResetToken(createdStudent);
  db.resetPasswordWithToken(token2, 'PasswordTerbaru#2026b');
  const sessionCheck = db.findSession(oldSession.id);
  assert(!sessionCheck, 'Sesi login lama wajib di-invalidate seketika setelah kata sandi direset');

  // -------------------------------------------------------------------------
  // TEST SUITE 3: EMAIL VERIFICATION
  // -------------------------------------------------------------------------
  console.log('\n--- [3] Email Verification Lifecycle ---');

  // 3.1 Initial state
  assert(updatedUser?.emailVerified === false, 'Pengguna belum terverifikasi');

  // 3.2 Create email verification token
  const { rawToken: verifyRawToken, record: verifyRecord } = db.createEmailVerificationToken(createdStudent);
  assert(verifyRawToken.length === 64, 'Token verifikasi raw adalah 32-byte hex string');
  assert(!verifyRecord.used, 'Token verifikasi awal berstatus used: false');

  // 3.3 Verify with token
  const verifyResult = db.verifyEmailWithToken(verifyRawToken);
  assert(verifyResult.success, 'Verifikasi email dengan token yang sah harus berhasil');

  const verifiedUser = db.findUserById(createdStudent.id);
  assert(verifiedUser?.emailVerified === true, 'Status pengguna berhasil diperbarui menjadi emailVerified: true');

  // 3.4 Token single-use: second attempt MUST fail
  const verifySecondAttempt = db.verifyEmailWithToken(verifyRawToken);
  assert(!verifySecondAttempt.success, 'Token verifikasi email yang telah digunakan tidak boleh dapat dipakai ulang');

  // -------------------------------------------------------------------------
  // TEST SUITE 4: DATABASE BACKUP & RECOVERY SYSTEM
  // -------------------------------------------------------------------------
  console.log('\n--- [4] Database Backup & Recovery System ---');

  // 4.1 Create backup
  const backupMeta = db.createBackup('MANUAL');
  assert(!!backupMeta.id, 'Cadangan berhasil dibuat dengan ID unik');
  assert(fs.existsSync(path.join(process.cwd(), 'data', 'backups', backupMeta.filename)), 'Berkas cadangan fisik tersimpan di data/backups/');
  assert(backupMeta.checksum.length === 64, 'Checksum SHA-256 cadangan valid 64 karakter hex');
  assert(backupMeta.recordCounts.users > 0, 'Metrik jumlah akun pengguna tercatat dalam metadata cadangan');

  // 4.2 List backups
  const backupsList = db.listBackups();
  const listed = backupsList.find((b) => b.id === backupMeta.id);
  assert(!!listed, 'Cadangan yang baru dibuat terdaftar dalam registry riwayat');

  // 4.3 Validate backup integrity
  const validation = db.validateBackup(backupMeta.id);
  assert(validation.valid, 'Integritas berkas cadangan teruji valid terhadap checksum SHA-256');

  // 4.4 Tamper test (verify that modified backup fails checksum validation)
  const tamperedContent = '{"users":[],"corrupted":true}';
  const tamperFilename = `tampered-test-${Date.now()}.json`;
  const tamperPath = path.join(process.cwd(), 'data', 'backups', tamperFilename);
  fs.writeFileSync(tamperPath, tamperedContent, 'utf-8');
  const tamperValidation = db.validateBackup(tamperFilename);
  // Should fail because missing core learningPaths/lessons or mismatch
  assert(!tamperValidation.valid, 'Berkas cadangan yang rusak/tidak lengkap ditolak oleh validator');
  try { fs.unlinkSync(tamperPath); } catch {}

  // 4.5 Restore backup test
  const restoreRes = db.restoreBackup(backupMeta.id, 'test-verifier@codepath.id');
  assert(restoreRes.success, 'Pemulihan database dari cadangan valid berhasil');
  assert(!!restoreRes.safetyBackup, 'Snapshot keselamatan (PRE_RESTORE) secara otomatis dibuat sebelum pemulihan');
  assert(restoreRes.safetyBackup?.triggeredBy === 'PRE_RESTORE', 'Pemicu snapshot pengaman ditandai sebagai PRE_RESTORE');

  // 4.6 Ensure Super Admin still intact after restore
  const postRestoreSuperAdmin = db.findUserByEmail('admin@codepath.id');
  assert(!!postRestoreSuperAdmin && postRestoreSuperAdmin.role === 'SUPER_ADMIN', 'Akun Super Admin tetap utuh dan terproteksi pasca-pemulihan');

  // -------------------------------------------------------------------------
  // TEST SUITE 5: AUDIT LOG SYSTEM
  // -------------------------------------------------------------------------
  console.log('\n--- [5] Audit Log Integrity ---');
  const logs = db.getAuditLogs(20);
  assert(logs.length > 0, 'Sistem audit logs mencatat riwayat aktivitas keamanan');
  const backupLog = logs.find((l) => l.action === 'BACKUP_CREATED' || l.action === 'BACKUP_RESTORED');
  assert(!!backupLog, 'Aktivitas pembuatan dan pemulihan cadangan database tercatat di Audit Log');

  console.log('\n======================================================');
  console.log(`📊 HASIL VERIFIKASI: ${testsPassed} LULUS, ${testsFailed} GAGAL`);
  console.log('======================================================\n');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

runHardeningTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
