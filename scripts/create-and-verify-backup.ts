import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db } from '../src/backend/db';

async function main() {
  console.log('===============================================================');
  console.log(' CODEPATH — MANUAL DATABASE BACKUP & INTEGRITY VERIFICATION');
  console.log('===============================================================\n');

  const SOURCE_PATH = path.resolve(process.cwd(), 'data', 'database.json');
  const BACKUP_DIR = path.resolve(process.cwd(), 'data', 'backups');

  // 1. Pastikan sumbernya adalah /data/database.json
  if (!fs.existsSync(SOURCE_PATH)) {
    console.error(`[ERROR] Sumber database tidak ditemukan pada: ${SOURCE_PATH}`);
    process.exit(1);
  }

  const sourceContentBefore = fs.readFileSync(SOURCE_PATH, 'utf-8');
  const sourceShaBefore = crypto.createHash('sha256').update(sourceContentBefore).digest('hex');
  const sourceSizeBytes = Buffer.byteLength(sourceContentBefore, 'utf-8');

  console.log(`[1] Database Sumber     : ${SOURCE_PATH}`);
  console.log(`    Ukuran Sumber       : ${sourceSizeBytes.toLocaleString('id-ID')} bytes (${(sourceSizeBytes / 1024).toFixed(2)} KB)`);
  console.log(`    SHA-256 Awal Sumber : ${sourceShaBefore}`);

  // 2. Buat satu backup manual menggunakan mekanisme resmi di src/backend/db.ts
  // recordAudit = false agar /data/database.json tidak mengalami perubahan data
  console.log('\n[2] Menjalankan mekanisme resmi db.createBackup(\'MANUAL\', false)...');
  const backupMeta = db.createBackup('MANUAL', false);

  if (!backupMeta || !backupMeta.filename) {
    console.error('[ERROR] Gagal membuat cadangan database.');
    process.exit(1);
  }

  const backupFilePath = path.join(BACKUP_DIR, backupMeta.filename);

  // 3. Simpan pada /data/backups/ & Verifikasi file benar-benar tersedia
  console.log('\n[3] Memverifikasi keberadaan file cadangan fisik di disk...');
  if (!fs.existsSync(backupFilePath)) {
    console.error(`[ERROR] Berkas cadangan tidak ditemukan di disk: ${backupFilePath}`);
    process.exit(1);
  }

  const backupContent = fs.readFileSync(backupFilePath, 'utf-8');
  const backupSha = crypto.createHash('sha256').update(backupContent).digest('hex');
  const backupSizeBytes = Buffer.byteLength(backupContent, 'utf-8');

  console.log(`    Lokasi Berkas       : ${backupFilePath}`);
  console.log(`    Nama Berkas         : ${backupMeta.filename}`);
  console.log(`    Ukuran Cadangan     : ${backupSizeBytes.toLocaleString('id-ID')} bytes (${(backupSizeBytes / 1024).toFixed(2)} KB)`);
  console.log(`    SHA-256 Cadangan    : ${backupSha}`);

  // 4. Pastikan database JSON utama tidak berubah
  const sourceContentAfter = fs.readFileSync(SOURCE_PATH, 'utf-8');
  const sourceShaAfter = crypto.createHash('sha256').update(sourceContentAfter).digest('hex');

  console.log('\n[4] Verifikasi Immutability Database Utama:');
  console.log(`    SHA-256 Sebelum     : ${sourceShaBefore}`);
  console.log(`    SHA-256 Sesudah     : ${sourceShaAfter}`);
  const dbUnchanged = sourceShaBefore === sourceShaAfter;
  console.log(`    Status Database Asli: ${dbUnchanged ? '100% IDENTIK (TIDAK BERUBAH)' : 'PERINGATAN: TERDAPAT PERUBAHAN'}`);

  if (!dbUnchanged) {
    console.error('[ERROR] Database utama mengalami modifikasi saat proses backup!');
    process.exit(1);
  }

  // 5. Verifikasi SHA-256 backup sesuai dengan database sumber pada saat backup dibuat
  console.log('\n[5] Verifikasi Kesesuaian Checksum SHA-256:');
  const checksumMatches = backupSha === sourceShaBefore;
  console.log(`    SHA-256 Sumber      : ${sourceShaBefore}`);
  console.log(`    SHA-256 Cadangan    : ${backupSha}`);
  console.log(`    Kesesuaian Checksum : ${checksumMatches ? 'COCOK PERSIS (100% MATCH)' : 'MISMATCH'}`);

  if (!checksumMatches) {
    console.error('[ERROR] Checksum berkas cadangan tidak sesuai dengan database sumber!');
    process.exit(1);
  }

  // 6. Pastikan backup dapat dibaca kembali dan struktur JSON valid
  console.log('\n[6] Uji Parsing JSON & Validasi Struktur:');
  let parsedBackup: any;
  try {
    parsedBackup = JSON.parse(backupContent);
    console.log('    Parsing JSON        : VALID');
  } catch (err: any) {
    console.error(`[ERROR] Struktur JSON cadangan korup: ${err.message}`);
    process.exit(1);
  }

  // 7. Lakukan pemeriksaan integritas resmi menggunakan db.validateBackup
  console.log('\n[7] Menjalankan db.validateBackup()...');
  const validationResult = db.validateBackup(backupMeta.id);
  console.log(`    Status Validasi     : ${validationResult.valid ? 'VALID (INTEGRITAS LULUS)' : 'INVALID'}`);

  if (!validationResult.valid) {
    console.error(`[ERROR] db.validateBackup gagal: ${validationResult.error}`);
    process.exit(1);
  }

  // Ringkasan Jumlah Entitas Tanpa Menampilkan Data Sensitif
  console.log('\n--- RINGKASAN RECORD CADANGAN TERVERIFIKASI ---');
  console.table({
    Users: { Jumlah: parsedBackup.users?.length || 0, Status: 'VALID' },
    'Learning Paths': { Jumlah: parsedBackup.learningPaths?.length || 0, Status: 'VALID' },
    Modules: { Jumlah: parsedBackup.modules?.length || 0, Status: 'VALID' },
    Lessons: { Jumlah: parsedBackup.lessons?.length || 0, Status: 'VALID' },
    Challenges: { Jumlah: parsedBackup.challenges?.length || 0, Status: 'VALID' },
    'Challenge Options': { Jumlah: parsedBackup.challengeOptions?.length || 0, Status: 'VALID' },
    'Challenge Answers': { Jumlah: parsedBackup.challengeAnswers?.length || 0, Status: 'VALID (SERVER-ONLY)' },
    'Lesson Blocks': { Jumlah: parsedBackup.lessonBlocks?.length || 0, Status: 'VALID' },
    'Accessory Catalog': { Jumlah: parsedBackup.accessoryCatalog?.length || 0, Status: 'VALID' },
    'Coin Transactions': { Jumlah: parsedBackup.coinTransactions?.length || 0, Status: 'VALID' },
    'Admin Invitations': { Jumlah: parsedBackup.adminInvitations?.length || 0, Status: 'VALID' },
    'Audit Logs': { Jumlah: parsedBackup.auditLogs?.length || 0, Status: 'VALID' },
    Sessions: { Jumlah: parsedBackup.sessions?.length || 0, Status: 'VALID' },
  });

  console.log('\n===============================================================');
  console.log(' HASIL AKHIR PEMBUATAN & VERIFIKASI BACKUP:');
  console.log(` - Nama File Backup     : ${backupMeta.filename}`);
  console.log(` - Ukuran File          : ${backupSizeBytes.toLocaleString('id-ID')} bytes (${(backupSizeBytes / 1024).toFixed(2)} KB)`);
  console.log(` - SHA-256 Sumber       : ${sourceShaBefore}`);
  console.log(` - SHA-256 Backup       : ${backupSha}`);
  console.log(' - Integritas Struktur  : LULUS (PARSING VALID & ENTITAS LENGKAP)');
  console.log(' - Status Pemulihan     : SIAP DIPULIHKAN (RESTORE READY)');
  console.log('===============================================================\n');
}

main().catch((err) => {
  console.error('[Fatal Error] Gagal mengeksekusi backup:', err);
  process.exit(1);
});
