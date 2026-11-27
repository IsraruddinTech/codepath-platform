import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { isSourceFrozen } from '../src/backend/db';

const DB_PATH = path.resolve(process.cwd(), 'data/database.json');

function printUsage() {
  console.log(`
Penggunaan CLI Reset Password Administrator:
  npx tsx scripts/reset-admin-password.ts <email> <password_baru>

Contoh:
  npx tsx scripts/reset-admin-password.ts admin@codepath.id "KataSandiBaru#2026"
`);
}

async function main() {
  if (isSourceFrozen()) {
    console.error('[SOURCE FREEZE] database.json sedang dibekukan (CODEPATH_FREEZE_SOURCE=true). Operasi dibatalkan.');
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const targetEmail = args[0]?.trim().toLowerCase() || 'admin@codepath.id';
  let newPassword = args[1]?.trim();

  if (!fs.existsSync(DB_PATH)) {
    console.error('File database tidak ditemukan:', DB_PATH);
    process.exit(1);
  }

  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  const db = JSON.parse(raw);

  let user = (db.users || []).find((u: any) => u.email.toLowerCase() === targetEmail);

  if (!user) {
    if (targetEmail === 'admin@codepath.id') {
      // Bootstrap create if missing
      console.log('Akun Super Admin belum ada, membuat akun baru melalui bootstrap...');
      if (!newPassword) {
        newPassword = crypto.randomBytes(8).toString('hex') + '!A1';
      }
      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(newPassword, salt);
      user = {
        id: 'usr-admin-1',
        name: 'Super Admin CodePath',
        email: 'admin@codepath.id',
        passwordHash,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.users.unshift(user);
    } else {
      console.error(`Pengguna dengan email "${targetEmail}" tidak ditemukan.`);
      printUsage();
      process.exit(1);
    }
  } else {
    if (!newPassword) {
      console.error('Kata sandi baru belum ditentukan.');
      printUsage();
      process.exit(1);
    }

    if (newPassword.length < 6) {
      console.error('Kata sandi minimal 6 karakter.');
      process.exit(1);
    }

    const salt = bcrypt.genSaltSync(10);
    user.passwordHash = bcrypt.hashSync(newPassword, salt);
    user.updatedAt = new Date().toISOString();
  }

  // Invalidate old sessions for security
  db.sessions = (db.sessions || []).filter((s: any) => s.userId !== user.id);

  // Record audit log
  db.auditLogs = db.auditLogs || [];
  db.auditLogs.push({
    id: `log-${crypto.randomUUID()}`,
    userId: user.id,
    userEmail: user.email,
    action: 'ADMIN_PASSWORD_RESET',
    details: 'Kata sandi berhasil disetel ulang secara aman via CLI server.',
    createdAt: new Date().toISOString(),
  });

  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');

  console.log(`\nBerhasil! Kata sandi untuk "${user.email}" (${user.role}) telah diperbarui.`);
  console.log('Semua sesi lama telah dicabut demi keamanan akun.');
}

main().catch((err) => {
  console.error('Terjadi kesalahan:', err);
  process.exit(1);
});
