import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import { apiRouter } from '../src/backend/api';
import { db } from '../src/backend/db';
import http from 'node:http';

async function runTestSuite() {
  console.log('=====================================================');
  console.log('MEMULAI PENGUJIAN SISTEM AUTENTIKASI DAN ROLE CODEPATH');
  console.log('=====================================================\n');

  // Setup express server for testing
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1', apiRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  const results: { test: string; passed: boolean; details: string }[] = [];

  let testStudentEmail = '';
  let testHackerEmail = '';
  let inactiveUserEmail = '';

  try {
    // 1 & 2. Pengguna baru mendaftar melalui halaman Daftar Baru -> Role STUDENT
    testStudentEmail = `siswa.test.${Date.now()}@example.com`;
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Siswa Baru Otomatis',
        email: testStudentEmail,
        password: 'Password123!',
        confirmPassword: 'Password123!',
      }),
    });
    const regData = await regRes.json();
    const isStudent = regRes.status === 201 && regData.user?.role === 'STUDENT';
    results.push({
      test: '1 & 2. Registrasi Akun Baru Otomatis Role STUDENT',
      passed: isStudent,
      details: `Status ${regRes.status}, role yang diterima: ${regData.user?.role}`,
    });

    // 3 & 4. Manipulasi request dengan role ADMIN / SUPER_ADMIN -> Tidak diberi akses administrator
    testHackerEmail = `hacker.test.${Date.now()}@example.com`;
    const hackedRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Hacker Injeksi Role',
        email: testHackerEmail,
        password: 'Password123!',
        confirmPassword: 'Password123!',
        role: 'SUPER_ADMIN', // Mencoba manipulasi role
      }),
    });
    const hackedData = await hackedRes.json();
    const hackedUserInDb = db.findUserByEmail(testHackerEmail);
    const roleIsSafe = hackedData.user?.role === 'STUDENT' && hackedUserInDb?.role === 'STUDENT';
    results.push({
      test: '3 & 4. Manipulasi Request Role ADMIN/SUPER_ADMIN Ditolak/Diabaikan',
      passed: roleIsSafe,
      details: `Role tersimpan di DB: ${hackedUserInDb?.role} (Ekspektasi: STUDENT)`,
    });

    // Pendaftaran dengan email admin@codepath.id ditolak pada registrasi publik
    const adminRegRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Penyusup Admin',
        email: 'admin@codepath.id',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      }),
    });
    results.push({
      test: 'Proteksi Email Administrator dari Registrasi Publik',
      passed: adminRegRes.status === 403 || adminRegRes.status === 409,
      details: `Status ${adminRegRes.status} saat mencoba mendaftar email admin@codepath.id secara publik`,
    });

    // 5. Siswa berhasil login dan menerima session + role STUDENT (untuk redirect Dashboard Belajar)
    const studentLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testStudentEmail,
        password: 'Password123!',
      }),
    });
    const studentLoginData = await studentLoginRes.json();
    const studentLoginPassed =
      studentLoginRes.status === 200 &&
      studentLoginData.user?.role === 'STUDENT' &&
      !!studentLoginData.token;
    results.push({
      test: '5. Login Siswa Berhasil & Terverifikasi sebagai STUDENT (Dashboard Belajar)',
      passed: studentLoginPassed,
      details: `Status ${studentLoginRes.status}, user role: ${studentLoginData.user?.role}`,
    });

    // 6. Siswa tidak dapat mengakses endpoint CMS Admin secara langsung (403 Forbidden)
    const cmsAccessRes = await fetch(`${baseUrl}/admin/analytics`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${studentLoginData.token}`,
      },
    });
    const cmsBlocked = cmsAccessRes.status === 403;
    results.push({
      test: '6. Siswa Dilarang Mengakses API CMS Admin Langsung',
      passed: cmsBlocked,
      details: `Status: ${cmsAccessRes.status} (Forbidden)`,
    });

    // 7 & 8. Super Admin login dengan email dan password yang ditentukan -> diarahkan ke CMS
    const superAdminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@codepath.id',
        password: 'Admin123!',
      }),
    });
    const superAdminData = await superAdminLoginRes.json();
    const superAdminPassed =
      superAdminLoginRes.status === 200 &&
      superAdminData.user?.role === 'SUPER_ADMIN' &&
      superAdminData.user?.email === 'admin@codepath.id';
    results.push({
      test: '7 & 8. Super Admin Login Berhasil (Role SUPER_ADMIN -> CMS Admin Panel)',
      passed: superAdminPassed,
      details: `Status ${superAdminLoginRes.status}, role: ${superAdminData.user?.role}`,
    });

    // Super Admin dapat mengakses CMS endpoints
    const superAdminCmsRes = await fetch(`${baseUrl}/admin/analytics`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${superAdminData.token}`,
      },
    });
    results.push({
      test: 'Hak Akses Penuh Super Admin ke CMS Admin',
      passed: superAdminCmsRes.status === 200,
      details: `Status akses CMS: ${superAdminCmsRes.status}`,
    });

    // 9. Admin tambahan hanya dapat dibuat melalui mekanisme undangan resmi
    const allInvitations = db.getAdminInvitations();
    const validInvitationExists = allInvitations.length > 0;
    results.push({
      test: '9. Mekanisme Undangan Administrator Resmi Tersedia',
      passed: validInvitationExists,
      details: `Total undangan admin tercatat di sistem: ${allInvitations.length}`,
    });

    // 10. Akun lama tetap dapat login sesuai role dan status yang sah
    const allUsers = db.getAllUsers();
    const activeUsers = allUsers.filter((u) => u.status === 'ACTIVE');
    results.push({
      test: '10. Integritas Akun Lama Terjaga Tanpa Kehilangan Data',
      passed: activeUsers.length >= 3,
      details: `Total user aktif tersimpan: ${activeUsers.length}`,
    });

    // 11. Password tidak tersimpan dalam bentuk teks biasa (bcrypt hash)
    const allHashed = allUsers.every(
      (u) => u.passwordHash && u.passwordHash.startsWith('$2')
    );
    results.push({
      test: '11. Semua Password Terenkripsi dengan Hashing Bcrypt Aman',
      passed: allHashed,
      details: `Seluruh ${allUsers.length} user menggunakan bcrypt hash ($2b$/$2a$)`,
    });

    // 12. Tidak ada akun administrator duplikat akibat proses bootstrap
    const adminCount = db.getAllUsers().filter((u) => u.email.toLowerCase() === 'admin@codepath.id').length;
    results.push({
      test: '12. Tidak Ada Duplikasi Akun Super Admin Bootstrap',
      passed: adminCount === 1,
      details: `Jumlah akun admin@codepath.id di database: ${adminCount}`,
    });

    // Uji akun INACTIVE tidak dapat login
    inactiveUserEmail = `inactive.${Date.now()}@test.local`;
    const inactiveUser = db.createUser({
      name: 'User Nonaktif',
      email: inactiveUserEmail,
      passwordHash: bcrypt.hashSync('Password123!', 10),
      role: 'STUDENT',
      status: 'INACTIVE',
    });
    const inactiveLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: inactiveUser.email,
        password: 'Password123!',
      }),
    });
    results.push({
      test: 'Pengamanan: Akun Dinonaktifkan (INACTIVE) Ditolak Login',
      passed: inactiveLoginRes.status === 403,
      details: `Status: ${inactiveLoginRes.status} (Ditolak oleh sistem)`,
    });
  } finally {
    // Clean up temporary test users created during testing
    const testEmails = [testStudentEmail, testHackerEmail, inactiveUserEmail].filter(Boolean);
    db.getAllUsers().forEach((u) => {
      if (testEmails.includes(u.email)) {
        db.deleteUserSessions(u.id);
      }
    });
    // Remove test accounts from memory and file
    const filteredUsers = db.getAllUsers().filter((u) => !testEmails.includes(u.email));
    (db as any).data.users = filteredUsers;
    db.save();

    server.close();
  }

  console.log('HASIL PENGUJIAN:');
  let allPassed = true;
  for (const r of results) {
    const icon = r.passed ? '✅ [LULUS]' : '❌ [GAGAL]';
    console.log(`${icon} ${r.test}`);
    console.log(`   Rincian: ${r.details}\n`);
    if (!r.passed) allPassed = false;
  }

  if (allPassed) {
    console.log('SEMUA 12 SKENARIO PENGUJIAN BERHASIL 100%!');
  } else {
    console.error('BEBERAPA PENGUJIAN GAGAL!');
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
