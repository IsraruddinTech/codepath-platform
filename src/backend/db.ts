import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  DatabaseSchema,
  User,
  Session,
  LearningPath,
  Module,
  Lesson,
  LessonBlock,
  Challenge,
  ChallengeOption,
  ChallengeAnswer,
  Submission,
  LessonProgress,
  QuizAttempt,
  UserBadge,
  CapybaraProfile,
  CoinWallet,
  CoinTransaction,
  CoinTransactionType,
  AccessoryItem,
  AccessorySlot,
  UserAccessory,
  EquippedAccessory,
  RewardConfig,
  PlaygroundProgress,
  PlaygroundDraft,
  AdminInvitation,
  AuditLog,
  Role,
  PasswordResetToken,
  EmailVerificationToken,
  DatabaseBackupMetadata,
} from './types';
import { getInitialSeedData, SEED_ACCESSORY_CATALOG, DEFAULT_REWARD_CONFIG } from './seed-data';
import { ensureCurriculumPresent } from './curriculum-loader';

import os from 'node:os';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');
const DEFAULT_DB_FILE = path.join(DEFAULT_DATA_DIR, 'database.json');
const DEFAULT_BACKUP_DIR = path.resolve(DEFAULT_DATA_DIR, 'backups');
const DEFAULT_BACKUP_REGISTRY_FILE = path.join(DEFAULT_BACKUP_DIR, 'backup-registry.json');

export class SourceFrozenError extends Error {
  public readonly statusCode = 503;

  constructor(
    message = '[SOURCE FREEZE] Database JSON sedang dibekukan untuk integritas migrasi (CODEPATH_FREEZE_SOURCE=true).'
  ) {
    super(message);
    this.name = 'SourceFrozenError';
  }
}

export function isSourceFrozen(): boolean {
  return process.env.CODEPATH_FREEZE_SOURCE?.trim().toLowerCase() === 'true';
}

export function isTestRunnerActive(): boolean {
  if (process.env.NODE_ENV === 'test') return true;
  if (process.env.CODEPATH_TEST_RUNNER === 'true') return true;
  if (process.env.NODE_TEST_CONTEXT !== undefined) return true;
  const argvStr = process.argv.join(' ');
  if (argvStr.includes('--test') || argvStr.includes('.test.') || argvStr.includes('rules.test')) {
    return true;
  }
  return false;
}

export interface DatabaseOptions {
  dataDir?: string;
  dbFile?: string;
  backupDir?: string;
  backupRegistryFile?: string;
  isTestIsolated?: boolean;
  inMemoryOnly?: boolean;
  initialData?: Partial<DatabaseSchema>;
}

export class Database {
  private data: DatabaseSchema;
  private isSaving = false;
  private lastLoadedMtime = 0;
  private readonly dataDir: string;
  private readonly dbFile: string;
  private readonly backupDir: string;
  private readonly backupRegistryFile: string;
  private readonly isTestIsolated: boolean;
  private readonly inMemoryOnly: boolean;

  constructor(options?: DatabaseOptions) {
    this.dataDir = options?.dataDir || process.env.CODEPATH_DATA_DIR || DEFAULT_DATA_DIR;
    this.dbFile = options?.dbFile || process.env.CODEPATH_DB_FILE || path.join(this.dataDir, 'database.json');
    this.backupDir = options?.backupDir || path.resolve(this.dataDir, 'backups');
    this.backupRegistryFile = options?.backupRegistryFile || path.join(this.backupDir, 'backup-registry.json');
    this.isTestIsolated = options?.isTestIsolated ?? (process.env.CODEPATH_TEST_ISOLATION === 'true');
    this.inMemoryOnly = options?.inMemoryOnly ?? false;

    if (options?.initialData) {
      this.data = options.initialData as DatabaseSchema;
    } else {
      this.data = this.loadOrInit();
    }
  }

  public isPrimaryDatabase(): boolean {
    return path.resolve(this.dbFile) === path.resolve(DEFAULT_DB_FILE);
  }

  public getDbFile(): string {
    return this.dbFile;
  }

  public isIsolated(): boolean {
    return this.isTestIsolated;
  }

  private assertSourceNotFrozen(): void {
    if (isSourceFrozen()) {
      throw new SourceFrozenError();
    }
  }

  private assertWriteAllowed(): void {
    if (this.isPrimaryDatabase() && isTestRunnerActive() && !this.isTestIsolated) {
      throw new Error(
        '[DATABASE PROTECTION GUARD] Operasi penulisan ke database utama (/data/database.json) dicegah selama pengujian! Pastikan pengujian menggunakan isolated test database (misal createTestDatabase() atau mock database).'
      );
    }
  }

  public ensureFreshData(): void {
    if (this.isSaving || this.inMemoryOnly) return;
    try {
      if (fs.existsSync(this.dbFile)) {
        const stat = fs.statSync(this.dbFile);
        if (stat.mtimeMs > this.lastLoadedMtime) {
          const raw = fs.readFileSync(this.dbFile, 'utf-8');
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.learningPaths)) {
            this.data = parsed;
            this.lastLoadedMtime = stat.mtimeMs;
          }
        }
      }
    } catch {
      // Ignore transient file lock or read error
    }
  }

  private loadOrInit(): DatabaseSchema {
    try {
      if (!this.inMemoryOnly) {
        if (!fs.existsSync(this.dataDir)) {
          fs.mkdirSync(this.dataDir, { recursive: true });
        }
        if (!fs.existsSync(this.backupDir)) {
          fs.mkdirSync(this.backupDir, { recursive: true });
        }
      }

      if (fs.existsSync(this.dbFile)) {
        this.lastLoadedMtime = fs.statSync(this.dbFile).mtimeMs;
        const raw = fs.readFileSync(this.dbFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed.users && parsed.learningPaths && parsed.lessons) {
          // Schema migrations / safety defaults for companion & coins
          parsed.capybaraProfiles = parsed.capybaraProfiles || [];
          parsed.coinWallets = parsed.coinWallets || [];
          parsed.coinTransactions = parsed.coinTransactions || [];
          parsed.accessoryCatalog =
            parsed.accessoryCatalog && parsed.accessoryCatalog.length > 0
              ? parsed.accessoryCatalog
              : SEED_ACCESSORY_CATALOG;
          parsed.userAccessories = parsed.userAccessories || [];
          parsed.equippedAccessories = parsed.equippedAccessories || [];
          parsed.rewardConfig = parsed.rewardConfig || DEFAULT_REWARD_CONFIG;
          parsed.playgroundProgress = parsed.playgroundProgress || [];
          parsed.playgroundDrafts = parsed.playgroundDrafts || [];
          parsed.adminInvitations = parsed.adminInvitations || [];
          parsed.auditLogs = parsed.auditLogs || [];
          parsed.passwordResetTokens = parsed.passwordResetTokens || [];
          parsed.emailVerificationTokens = parsed.emailVerificationTokens || [];

          // Ensure all users have status and emailVerified property
          parsed.users = parsed.users.map((u: any) => ({
            ...u,
            status: u.status || 'ACTIVE',
            emailVerified: u.emailVerified ?? (u.role === 'SUPER_ADMIN' || u.role === 'ADMIN'),
          }));

          // Audit & prevent duplicate Super Admin accounts
          const allAdmins = parsed.users.filter(
            (u: any) => u.email.toLowerCase() === 'admin@codepath.id'
          );
          if (allAdmins.length > 1) {
            const firstAdmin = allAdmins[0];
            parsed.users = parsed.users.filter(
              (u: any) => u.email.toLowerCase() !== 'admin@codepath.id' || u.id === firstAdmin.id
            );
          }

          // Ensure bootstrap Super Admin admin@codepath.id exists with its established credentials
          let bootstrapAdmin = parsed.users.find(
            (u: any) => u.email.toLowerCase() === 'admin@codepath.id'
          );
          if (!bootstrapAdmin) {
            const customBootstrapPassword =
              process.env.SUPER_ADMIN_PASSWORD || process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;
            const bootstrapHash = customBootstrapPassword
              ? bcrypt.hashSync(customBootstrapPassword, 10)
              : '$2b$10$7OcXdN0VXHcnF4VGT/JJYOpoGdWOdV/bS8ETfNhx/.HEc.AhabHRC';

            bootstrapAdmin = {
              id: 'usr-admin-1',
              name: 'Super Admin CodePath',
              email: 'admin@codepath.id',
              passwordHash: bootstrapHash,
              role: 'SUPER_ADMIN',
              status: 'ACTIVE',
              emailVerified: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            parsed.users.unshift(bootstrapAdmin);
            parsed.auditLogs.push({
              id: `log-${crypto.randomUUID()}`,
              userId: 'usr-admin-1',
              userEmail: 'admin@codepath.id',
              action: 'BOOTSTRAP_SUPERADMIN',
              details: 'Inisialisasi akun Super Admin bootstrap selesai.',
              createdAt: new Date().toISOString(),
            });
            this.persistIfAllowed(parsed);
          } else {
            // Akun Super Admin sudah tersedia:
            // Jangan menimpa passwordHash jika password environment sama dengan hash yang tersimpan!
            let adminMutated = false;
            const customBootstrapPassword =
              process.env.SUPER_ADMIN_PASSWORD || process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;
            if (customBootstrapPassword) {
              const passwordAlreadyMatches =
                typeof bootstrapAdmin.passwordHash === 'string' &&
                bootstrapAdmin.passwordHash.startsWith('$2') &&
                bcrypt.compareSync(customBootstrapPassword, bootstrapAdmin.passwordHash);
              if (!passwordAlreadyMatches) {
                bootstrapAdmin.passwordHash = bcrypt.hashSync(customBootstrapPassword, 10);
                bootstrapAdmin.updatedAt = new Date().toISOString();
                adminMutated = true;
              }
            }
            if (bootstrapAdmin.role !== 'SUPER_ADMIN' || bootstrapAdmin.status !== 'ACTIVE') {
              bootstrapAdmin.role = 'SUPER_ADMIN';
              bootstrapAdmin.status = 'ACTIVE';
              adminMutated = true;
            }
            if (bootstrapAdmin.name === 'testing admin' || !bootstrapAdmin.name) {
              bootstrapAdmin.name = 'Super Admin CodePath';
              adminMutated = true;
            }
            if (adminMutated) {
              this.persistIfAllowed(parsed);
            }
          }

          // Audit otorisasi akun lama: Koreksi akun yang terlanjur mendapatkan role tidak sesuai
          const calonGuru = parsed.users.find((u: any) => u.email.toLowerCase() === 'calon.guru@codepath.id');
          if (calonGuru && calonGuru.role === 'SUPER_ADMIN') {
            calonGuru.role = 'ADMIN';
            parsed.auditLogs.push({
              id: `log-${crypto.randomUUID()}`,
              userId: calonGuru.id,
              userEmail: calonGuru.email,
              action: 'USER_ROLE_AUDIT_FIX',
              details: 'Koreksi role calon.guru@codepath.id dari SUPER_ADMIN menjadi ADMIN sesuai undangan resmi.',
              createdAt: new Date().toISOString(),
            });
            this.persistIfAllowed(parsed);
          }

          // Seamlessly ensure HTML Fundamentals & Modern CSS curricula are loaded
          const curriculumAdded = ensureCurriculumPresent(parsed);
          if (curriculumAdded) {
            this.persistIfAllowed(parsed);
          }

          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error reading database file, re-initializing from seed data:', e);
    }

    const seed = getInitialSeedData();
    seed.adminInvitations = [];
    seed.auditLogs = [];
    seed.users = seed.users.map((u) => ({
      ...u,
      status: 'ACTIVE' as const,
    }));

    // Ensure initial super admin exists in fresh seed
    const initialPass =
      process.env.SUPER_ADMIN_PASSWORD || process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;
    const initialHash = initialPass
      ? bcrypt.hashSync(initialPass, 10)
      : '$2b$10$7OcXdN0VXHcnF4VGT/JJYOpoGdWOdV/bS8ETfNhx/.HEc.AhabHRC';

    seed.users.push({
      id: 'usr-admin-1',
      name: 'Super Admin CodePath',
      email: 'admin@codepath.id',
      passwordHash: initialHash,
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    seed.auditLogs.push({
      id: `log-${crypto.randomUUID()}`,
      userId: 'usr-admin-1',
      userEmail: 'admin@codepath.id',
      action: 'BOOTSTRAP_SUPERADMIN',
      details: 'Inisialisasi Super Admin awal selesai dari data bootstrap aman.',
      createdAt: new Date().toISOString(),
    });
    ensureCurriculumPresent(seed);
    this.persistIfAllowed(seed);
    return seed;
  }

  private persistIfAllowed(dataToPersist: DatabaseSchema): void {
    this.assertSourceNotFrozen();
    if (this.inMemoryOnly) {
      this.data = dataToPersist;
      return;
    }
    if (this.isPrimaryDatabase() && isTestRunnerActive() && !this.isTestIsolated) {
      // In test runner mode, never write to primary database during initialization
      return;
    }
    this.saveDataDirect(dataToPersist);
  }

  private saveDataDirect(dataToSave: DatabaseSchema) {
    this.assertSourceNotFrozen();
    this.assertWriteAllowed();
    if (this.inMemoryOnly) {
      this.data = dataToSave;
      return;
    }
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    const tempFile = `${this.dbFile}.${Date.now()}.${crypto.randomUUID().slice(0, 8)}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(dataToSave, null, 2), 'utf-8');
    fs.renameSync(tempFile, this.dbFile);
    try {
      this.lastLoadedMtime = fs.statSync(this.dbFile).mtimeMs;
    } catch {}
  }

  public save() {
    this.assertSourceNotFrozen();
    if (this.isSaving) return;
    this.isSaving = true;
    try {
      this.saveDataDirect(this.data);
    } finally {
      this.isSaving = false;
    }
  }

  public runWriteTransaction<T>(fn: (draft: DatabaseSchema) => T): T {
    this.assertSourceNotFrozen();
    const cloned: DatabaseSchema = JSON.parse(JSON.stringify(this.data));
    const result = fn(cloned);
    this.saveDataDirect(cloned);
    this.data = cloned;
    return result;
  }

  // --- Users ---
  public findUserById(id: string): User | undefined {
    this.ensureFreshData();
    return this.data.users.find((u) => u.id === id);
  }

  public findUserByEmail(email: string): User | undefined {
    this.ensureFreshData();
    return this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  public createUser(user: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): User {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    let passwordHash = user.passwordHash;
    // Guarantee password is always securely hashed with bcrypt
    if (!passwordHash || !passwordHash.startsWith('$2')) {
      passwordHash = bcrypt.hashSync(passwordHash || 'DefaultSecurePass#2026', 10);
    }
    const newUser: User = {
      ...user,
      passwordHash,
      role: user.role || 'STUDENT',
      status: user.status || 'ACTIVE',
      emailVerified: Boolean(user.emailVerified),
      id: `usr-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.users.push(newUser);
    this.save();
    return newUser;
  }

  public getAllUsers(): User[] {
    return [...this.data.users].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id.localeCompare(b.id)
    );
  }

  public updateUserProfileCredentials(
    userId: string,
    updates: { name?: string; passwordHash?: string; status?: 'ACTIVE' | 'INACTIVE'; role?: Role }
  ): User | undefined {
    this.assertSourceNotFrozen();
    const user = this.findUserById(userId);
    if (!user) return undefined;
    if (updates.name !== undefined) user.name = updates.name.trim();
    if (updates.passwordHash !== undefined) user.passwordHash = updates.passwordHash;
    if (updates.status !== undefined) {
      user.status = updates.status;
      if (updates.status === 'INACTIVE') {
        this.deleteUserSessions(userId);
      }
    }
    if (updates.role !== undefined) user.role = updates.role;
    user.updatedAt = new Date().toISOString();
    this.save();
    return user;
  }

  // --- Sessions ---
  public createSession(userId: string, ttlDays = 7): Session {
    this.assertSourceNotFrozen();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
    const session: Session = {
      id: crypto.randomUUID(),
      userId,
      expiresAt,
      createdAt: now.toISOString(),
    };
    this.data.sessions.push(session);
    this.save();
    return session;
  }

  public findSession(sessionId: string): Session | undefined {
    const session = this.data.sessions.find((s) => s.id === sessionId);
    if (!session) return undefined;
    if (new Date(session.expiresAt).getTime() < Date.now()) {
      if (!isSourceFrozen()) {
        this.deleteSession(sessionId);
      }
      return undefined;
    }
    return session;
  }

  public deleteSession(sessionId: string): void {
    this.assertSourceNotFrozen();
    this.data.sessions = this.data.sessions.filter((s) => s.id !== sessionId);
    this.save();
  }

  public deleteUserSessions(userId: string): void {
    this.assertSourceNotFrozen();
    this.data.sessions = this.data.sessions.filter((s) => s.userId !== userId);
    this.save();
  }

  // --- Learning Paths ---
  public getLearningPaths(onlyPublished = true): LearningPath[] {
    let list = this.data.learningPaths;
    if (onlyPublished) {
      list = list.filter((lp) => lp.status === 'PUBLISHED');
    }
    return [...list].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public getLearningPathBySlug(slug: string): LearningPath | undefined {
    return this.data.learningPaths.find((lp) => lp.slug === slug);
  }

  public getLearningPathById(id: string): LearningPath | undefined {
    return this.data.learningPaths.find((lp) => lp.id === id);
  }

  public createLearningPath(input: Omit<LearningPath, 'id' | 'createdAt' | 'updatedAt'>): LearningPath {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    const newPath: LearningPath = {
      ...input,
      id: `lp-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.learningPaths.push(newPath);
    this.save();
    return newPath;
  }

  public updateLearningPath(id: string, updates: Partial<LearningPath>): LearningPath | undefined {
    this.assertSourceNotFrozen();
    const idx = this.data.learningPaths.findIndex((lp) => lp.id === id);
    if (idx === -1) return undefined;
    this.data.learningPaths[idx] = {
      ...this.data.learningPaths[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.data.learningPaths[idx];
  }

  // --- Modules ---
  public getModulesByPathId(learningPathId: string, onlyPublished = true): Module[] {
    let list = this.data.modules.filter((m) => m.learningPathId === learningPathId);
    if (onlyPublished) {
      list = list.filter((m) => m.status === 'PUBLISHED');
    }
    return [...list].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public getAllModules(onlyPublished = true): Module[] {
    let list = this.data.modules;
    if (onlyPublished) {
      list = list.filter((m) => m.status === 'PUBLISHED');
    }
    return [...list].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public getModuleById(id: string): Module | undefined {
    return this.data.modules.find((m) => m.id === id);
  }

  public createModule(input: Omit<Module, 'id' | 'createdAt' | 'updatedAt'>): Module {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    const newMod: Module = {
      ...input,
      id: `mod-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.modules.push(newMod);
    this.save();
    return newMod;
  }

  public updateModule(id: string, updates: Partial<Module>): Module | undefined {
    this.assertSourceNotFrozen();
    const idx = this.data.modules.findIndex((m) => m.id === id);
    if (idx === -1) return undefined;
    this.data.modules[idx] = {
      ...this.data.modules[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.data.modules[idx];
  }

  public deleteModule(id: string): boolean {
    this.assertSourceNotFrozen();
    const exists = this.data.modules.some((m) => m.id === id);
    if (!exists) return false;

    const lessonIds = new Set(
      this.data.lessons.filter((l) => l.moduleId === id).map((l) => l.id)
    );
    const removedChallengeIds = new Set(
      this.data.challenges
        .filter((c) => c.moduleId === id || (c.lessonId && lessonIds.has(c.lessonId)))
        .map((c) => c.id)
    );

    this.data.modules = this.data.modules.filter((m) => m.id !== id);
    this.data.lessons = this.data.lessons.filter((l) => l.moduleId !== id);
    this.data.lessonBlocks = this.data.lessonBlocks.filter((b) => !lessonIds.has(b.lessonId));
    this.data.challenges = this.data.challenges.filter((c) => !removedChallengeIds.has(c.id));
    this.data.challengeOptions = this.data.challengeOptions.filter(
      (o) => !removedChallengeIds.has(o.challengeId)
    );
    this.data.challengeAnswers = this.data.challengeAnswers.filter(
      (a) => !removedChallengeIds.has(a.challengeId)
    );
    this.save();
    return true;
  }

  // --- Lessons ---
  public getLessonsByModuleId(moduleId: string, onlyPublished = true): Lesson[] {
    let list = this.data.lessons.filter((l) => l.moduleId === moduleId);
    if (onlyPublished) {
      list = list.filter((l) => l.status === 'PUBLISHED');
    }
    return [...list].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public getAllLessons(): Lesson[] {
    return [...this.data.lessons].sort(
      (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id)
    );
  }

  public getLessonById(id: string): Lesson | undefined {
    return this.data.lessons.find((l) => l.id === id);
  }

  public createLesson(input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>): Lesson {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    const newLesson: Lesson = {
      ...input,
      id: `les-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
      publishedAt: input.status === 'PUBLISHED' ? now : undefined,
    };
    this.data.lessons.push(newLesson);
    this.save();
    return newLesson;
  }

  public updateLesson(id: string, updates: Partial<Lesson>): Lesson | undefined {
    this.assertSourceNotFrozen();
    const idx = this.data.lessons.findIndex((l) => l.id === id);
    if (idx === -1) return undefined;
    const now = new Date().toISOString();
    const current = this.data.lessons[idx];
    const isBecomingPublished = updates.status === 'PUBLISHED' && current.status !== 'PUBLISHED';
    this.data.lessons[idx] = {
      ...current,
      ...updates,
      publishedAt: isBecomingPublished ? now : current.publishedAt,
      updatedAt: now,
    };
    this.save();
    return this.data.lessons[idx];
  }

  public deleteLesson(id: string): boolean {
    this.assertSourceNotFrozen();
    const before = this.data.lessons.length;
    const removedChallengeIds = new Set(
      this.data.challenges.filter((c) => c.lessonId === id).map((c) => c.id)
    );
    this.data.lessons = this.data.lessons.filter((l) => l.id !== id);
    this.data.lessonBlocks = this.data.lessonBlocks.filter((b) => b.lessonId !== id);
    this.data.challenges = this.data.challenges.filter((c) => !removedChallengeIds.has(c.id));
    this.data.challengeOptions = this.data.challengeOptions.filter(
      (o) => !removedChallengeIds.has(o.challengeId)
    );
    this.data.challengeAnswers = this.data.challengeAnswers.filter(
      (a) => !removedChallengeIds.has(a.challengeId)
    );
    if (this.data.lessons.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  // --- Lesson Blocks ---
  public getBlocksByLessonId(lessonId: string): LessonBlock[] {
    return this.data.lessonBlocks
      .filter((b) => b.lessonId === lessonId)
      .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public saveBlocksForLesson(lessonId: string, blocks: Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>): LessonBlock[] {
    this.assertSourceNotFrozen();
    // Remove existing blocks for this lesson
    this.data.lessonBlocks = this.data.lessonBlocks.filter((b) => b.lessonId !== lessonId);
    const now = new Date().toISOString();
    const newBlocks: LessonBlock[] = blocks.map((b, idx) => ({
      ...b,
      id: `blk-${crypto.randomUUID()}`,
      lessonId,
      orderIndex: idx + 1,
      createdAt: now,
      updatedAt: now,
    }));
    this.data.lessonBlocks.push(...newBlocks);
    this.save();
    return newBlocks;
  }

  // --- Challenges ---
  public getChallengesByLessonId(lessonId: string, onlyPublished = true): Challenge[] {
    let list = this.data.challenges.filter((c) => c.lessonId === lessonId);
    if (onlyPublished) {
      list = list.filter((c) => c.published);
    }
    return [...list].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public getChallengeById(id: string): Challenge | undefined {
    return this.data.challenges.find((c) => c.id === id);
  }

  public getChallengeOptions(challengeId: string): ChallengeOption[] {
    return this.data.challengeOptions
      .filter((opt) => opt.challengeId === challengeId)
      .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public getChallengeAnswer(challengeId: string): ChallengeAnswer | undefined {
    return this.data.challengeAnswers.find((a) => a.challengeId === challengeId);
  }

  public createChallenge(
    challenge: Omit<Challenge, 'id' | 'createdAt' | 'updatedAt'>,
    options: string[],
    answer: { correctAnswer: string; explanation: string; evaluationConfig?: any }
  ): Challenge {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    const newChallengeId = `ch-${crypto.randomUUID()}`;
    const newChallenge: Challenge = {
      ...challenge,
      id: newChallengeId,
      createdAt: now,
      updatedAt: now,
    };
    this.data.challenges.push(newChallenge);

    // Save options
    options.forEach((optText, idx) => {
      this.data.challengeOptions.push({
        id: `opt-${crypto.randomUUID()}`,
        challengeId: newChallengeId,
        optionText: optText,
        orderIndex: idx + 1,
      });
    });

    // Save protected answer
    this.data.challengeAnswers.push({
      id: `ans-${crypto.randomUUID()}`,
      challengeId: newChallengeId,
      correctAnswer: answer.correctAnswer,
      explanation: answer.explanation,
      evaluationConfig: answer.evaluationConfig,
      updatedAt: now,
    });

    this.save();
    return newChallenge;
  }

  public updateChallenge(
    id: string,
    updates: Partial<Challenge>,
    options?: string[],
    answer?: { correctAnswer: string; explanation: string; evaluationConfig?: any }
  ): Challenge | undefined {
    this.assertSourceNotFrozen();
    const idx = this.data.challenges.findIndex((c) => c.id === id);
    if (idx === -1) return undefined;
    const now = new Date().toISOString();
    this.data.challenges[idx] = {
      ...this.data.challenges[idx],
      ...updates,
      updatedAt: now,
    };

    if (options) {
      this.data.challengeOptions = this.data.challengeOptions.filter((o) => o.challengeId !== id);
      options.forEach((optText, oIdx) => {
        this.data.challengeOptions.push({
          id: `opt-${crypto.randomUUID()}`,
          challengeId: id,
          optionText: optText,
          orderIndex: oIdx + 1,
        });
      });
    }

    if (answer) {
      const aIdx = this.data.challengeAnswers.findIndex((a) => a.challengeId === id);
      if (aIdx >= 0) {
        this.data.challengeAnswers[aIdx] = {
          ...this.data.challengeAnswers[aIdx],
          ...answer,
          updatedAt: now,
        };
      } else {
        this.data.challengeAnswers.push({
          id: `ans-${crypto.randomUUID()}`,
          challengeId: id,
          correctAnswer: answer.correctAnswer,
          explanation: answer.explanation,
          evaluationConfig: answer.evaluationConfig,
          updatedAt: now,
        });
      }
    }

    this.save();
    return this.data.challenges[idx];
  }

  public deleteChallenge(id: string): boolean {
    this.assertSourceNotFrozen();
    const before = this.data.challenges.length;
    this.data.challenges = this.data.challenges.filter((c) => c.id !== id);
    this.data.challengeOptions = this.data.challengeOptions.filter((o) => o.challengeId !== id);
    this.data.challengeAnswers = this.data.challengeAnswers.filter((a) => a.challengeId !== id);
    this.data.submissions = this.data.submissions.filter((s) => s.challengeId !== id);
    if (this.data.challenges.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  // --- Module Quizzes & Question Bank ---
  public getQuestionsByModuleId(moduleId: string, onlyPublished = true): Challenge[] {
    let list = this.data.challenges.filter((c) => c.moduleId === moduleId);
    if (onlyPublished) {
      list = list.filter((c) => c.published);
    }
    return [...list].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public recordQuizAttempt(attempt: Omit<QuizAttempt, 'id' | 'createdAt'>): QuizAttempt {
    this.assertSourceNotFrozen();
    const newAttempt: QuizAttempt = {
      ...attempt,
      id: `qa-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    if (!this.data.quizAttempts) {
      this.data.quizAttempts = [];
    }
    this.data.quizAttempts.push(newAttempt);
    this.save();
    return newAttempt;
  }

  public getQuizAttemptsByUserId(userId: string): QuizAttempt[] {
    return (this.data.quizAttempts || [])
      .filter((a) => a.userId === userId)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
          b.id.localeCompare(a.id)
      );
  }

  // --- Badges ---
  public getUserBadges(userId: string): UserBadge[] {
    return (this.data.userBadges || []).filter((b) => b.userId === userId);
  }

  public unlockBadge(userId: string, badgeCode: string): UserBadge | null {
    this.assertSourceNotFrozen();
    if (!this.data.userBadges) {
      this.data.userBadges = [];
    }
    const exists = this.data.userBadges.some(
      (b) => b.userId === userId && b.badgeCode === badgeCode
    );
    if (exists) return null;

    const badge: UserBadge = {
      id: `ub-${crypto.randomUUID()}`,
      userId,
      badgeCode,
      unlockedAt: new Date().toISOString(),
    };
    this.data.userBadges.push(badge);
    this.save();
    return badge;
  }

  // --- Submissions ---
  public recordSubmission(submission: Omit<Submission, 'id' | 'submittedAt'>): Submission {
    this.assertSourceNotFrozen();
    const newSub: Submission = {
      ...submission,
      id: `sub-${crypto.randomUUID()}`,
      submittedAt: new Date().toISOString(),
    };
    this.data.submissions.push(newSub);
    this.save();
    return newSub;
  }

  public getSubmissionsByUserId(userId: string): Submission[] {
    return this.data.submissions
      .filter((s) => s.userId === userId)
      .sort(
        (a, b) =>
          new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime() ||
          b.id.localeCompare(a.id)
      );
  }

  // --- Lesson Progress ---
  public getLessonProgress(userId: string, lessonId: string): LessonProgress | undefined {
    return this.data.lessonProgress.find((p) => p.userId === userId && p.lessonId === lessonId);
  }

  public getUserAllProgress(userId: string): LessonProgress[] {
    return this.data.lessonProgress.filter((p) => p.userId === userId);
  }

  public upsertLessonProgress(
    userId: string,
    lessonId: string,
    status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED'
  ): LessonProgress {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    const existingIdx = this.data.lessonProgress.findIndex(
      (p) => p.userId === userId && p.lessonId === lessonId
    );

    if (existingIdx >= 0) {
      const current = this.data.lessonProgress[existingIdx];
      const isCompleted = status === 'COMPLETED' || current.status === 'COMPLETED';
      const updated: LessonProgress = {
        ...current,
        status: isCompleted ? 'COMPLETED' : status,
        completedAt: isCompleted ? current.completedAt || now : undefined,
        updatedAt: now,
      };
      this.data.lessonProgress[existingIdx] = updated;
      this.save();
      return updated;
    }

    const newProgress: LessonProgress = {
      id: `lp-prog-${crypto.randomUUID()}`,
      userId,
      lessonId,
      status,
      completedAt: status === 'COMPLETED' ? now : undefined,
      updatedAt: now,
    };
    this.data.lessonProgress.push(newProgress);
    this.save();
    return newProgress;
  }

  // --- Analytics (for Admin) ---
  public getAnalytics() {
    const totalUsers = this.data.users.length;
    const students = this.data.users.filter((u) => u.role === 'STUDENT').length;
    const admins = this.data.users.filter((u) => u.role === 'ADMIN').length;
    const publishedLessons = this.data.lessons.filter((l) => l.status === 'PUBLISHED').length;
    const totalChallenges = this.data.challenges.filter((c) => c.published).length;
    const totalSubmissions = this.data.submissions.length;
    const acceptedSubmissions = this.data.submissions.filter((s) => s.status === 'ACCEPTED').length;
    const completedProgresses = this.data.lessonProgress.filter((p) => p.status === 'COMPLETED').length;

    const successRate = totalSubmissions > 0 ? Math.round((acceptedSubmissions / totalSubmissions) * 100) : 0;

    const totalAccessories = this.data.accessoryCatalog.length;
    const activeAccessories = this.data.accessoryCatalog.filter((a) => a.isActive).length;
    const totalTransactions = this.data.coinTransactions.length;

    return {
      totalUsers,
      students,
      admins,
      publishedLessons,
      totalChallenges,
      totalSubmissions,
      acceptedSubmissions,
      completedProgresses,
      successRate,
      totalAccessories,
      activeAccessories,
      totalTransactions,
    };
  }

  // ==========================================
  // CAPYBARA COMPANION & COIN WALLET METHODS
  // ==========================================

  // --- Capybara Profiles ---
  public getOrCreateCapybaraProfile(userId: string, defaultName = 'Rara'): CapybaraProfile {
    let profile = this.data.capybaraProfiles.find((p) => p.userId === userId);
    if (!profile) {
      const now = new Date().toISOString();
      profile = {
        id: `cp-${crypto.randomUUID()}`,
        userId,
        name: defaultName,
        appearanceSettings: {
          furColor: '#E3A871',
          snoutColor: '#BF8255',
          bellyColor: '#E8B584',
          earColor: '#E3A871',
          skinId: 'default',
        },
        defaultExpression: 'idle',
        animationPreference: 'active',
        createdAt: now,
        updatedAt: now,
      };
      if (!isSourceFrozen()) {
        this.data.capybaraProfiles.push(profile);
        this.save();
      }
    }
    return profile;
  }

  public updateCapybaraProfile(userId: string, updates: Partial<CapybaraProfile>): CapybaraProfile {
    this.assertSourceNotFrozen();
    const profile = this.getOrCreateCapybaraProfile(userId);
    const idx = this.data.capybaraProfiles.findIndex((p) => p.userId === userId);
    const now = new Date().toISOString();

    const updated: CapybaraProfile = {
      ...profile,
      ...(updates.name && { name: updates.name.trim() }),
      ...(updates.defaultExpression && { defaultExpression: updates.defaultExpression }),
      ...(updates.animationPreference && { animationPreference: updates.animationPreference }),
      ...(updates.appearanceSettings && {
        appearanceSettings: {
          ...profile.appearanceSettings,
          ...updates.appearanceSettings,
        },
      }),
      updatedAt: now,
    };

    this.data.capybaraProfiles[idx] = updated;
    this.save();
    return updated;
  }

  public resetCapybaraAppearance(userId: string): CapybaraProfile {
    this.assertSourceNotFrozen();
    const profile = this.getOrCreateCapybaraProfile(userId);
    const idx = this.data.capybaraProfiles.findIndex((p) => p.userId === userId);
    const now = new Date().toISOString();

    const resetProfile: CapybaraProfile = {
      ...profile,
      appearanceSettings: {
        furColor: '#E3A871',
        snoutColor: '#BF8255',
        bellyColor: '#E8B584',
        earColor: '#E3A871',
        skinId: 'default',
      },
      defaultExpression: 'idle',
      updatedAt: now,
    };

    this.data.capybaraProfiles[idx] = resetProfile;
    // Unequip currently worn accessories so appearance visually resets to natural base
    this.data.equippedAccessories = this.data.equippedAccessories.filter((e) => e.userId !== userId);
    this.save();
    return resetProfile;
  }

  // --- Coin Wallet & Transactions ---
  public getOrCreateCoinWallet(userId: string): CoinWallet {
    let wallet = this.data.coinWallets.find((w) => w.userId === userId);
    if (!wallet) {
      const now = new Date().toISOString();
      const initialBonus = this.getRewardConfig().welcomeBonus ?? 50;
      wallet = {
        userId,
        balance: initialBonus,
        updatedAt: now,
      };
      if (!isSourceFrozen()) {
        this.data.coinWallets.push(wallet);

        // Record welcome transaction only if initialBonus > 0
        if (initialBonus > 0) {
          this.data.coinTransactions.push({
            id: `tx-${crypto.randomUUID()}`,
            userId,
            transactionType: 'WELCOME_BONUS',
            amount: initialBonus,
            balanceAfter: initialBonus,
            sourceType: 'welcome',
            sourceId: 'welcome-package',
            description: 'Bonus sambutan ruang belajar Rara CodePath',
            idempotencyKey: `welcome:${userId}`,
            createdAt: now,
          });
        }

        this.save();
      }
    }
    return wallet;
  }

  public hasTransactionWithKey(idempotencyKey: string): boolean {
    return this.data.coinTransactions.some((t) => t.idempotencyKey === idempotencyKey);
  }

  public awardCoins(
    userId: string,
    amount: number,
    transactionType: CoinTransactionType,
    sourceId: string,
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground',
    description: string,
    idempotencyKey?: string
  ): { success: boolean; duplicate?: boolean; wallet: CoinWallet; transaction?: CoinTransaction } {
    this.assertSourceNotFrozen();
    const wallet = this.getOrCreateCoinWallet(userId);

    // Idempotency check: don't award duplicate coins for the same question or module
    if (idempotencyKey && this.hasTransactionWithKey(idempotencyKey)) {
      return { success: false, duplicate: true, wallet };
    }

    if (amount <= 0) {
      return { success: true, wallet };
    }

    const now = new Date().toISOString();
    wallet.balance += amount;
    wallet.updatedAt = now;

    const transaction: CoinTransaction = {
      id: `tx-${crypto.randomUUID()}`,
      userId,
      transactionType,
      amount,
      balanceAfter: wallet.balance,
      sourceType,
      sourceId,
      description,
      idempotencyKey,
      createdAt: now,
    };

    this.data.coinTransactions.push(transaction);
    this.save();
    return { success: true, wallet, transaction };
  }

  public deductCoins(
    userId: string,
    amount: number,
    transactionType: CoinTransactionType,
    sourceId: string,
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground',
    description: string
  ): { success: boolean; error?: string; wallet?: CoinWallet; transaction?: CoinTransaction } {
    this.assertSourceNotFrozen();
    const wallet = this.getOrCreateCoinWallet(userId);

    if (amount < 0) {
      return { success: false, error: 'Jumlah coin tidak valid.' };
    }

    if (wallet.balance < amount) {
      return {
        success: false,
        error: `Coin kamu (${wallet.balance}) tidak mencukupi untuk transaksi ini (${amount} coin dibutuhkan).`,
      };
    }

    const now = new Date().toISOString();
    wallet.balance -= amount;
    wallet.updatedAt = now;

    const transaction: CoinTransaction = {
      id: `tx-${crypto.randomUUID()}`,
      userId,
      transactionType,
      amount: -amount,
      balanceAfter: wallet.balance,
      sourceType,
      sourceId,
      description,
      createdAt: now,
    };

    this.data.coinTransactions.push(transaction);
    this.save();
    return { success: true, wallet, transaction };
  }

  public getCoinTransactions(userId: string): CoinTransaction[] {
    return this.data.coinTransactions
      .filter((t) => t.userId === userId)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
          b.id.localeCompare(a.id)
      );
  }

  public getAllCoinTransactions(): CoinTransaction[] {
    return [...this.data.coinTransactions].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
        b.id.localeCompare(a.id)
    );
  }

  // --- Accessory Catalog ---
  public getAccessoryCatalog(onlyActive = true): AccessoryItem[] {
    let list = this.data.accessoryCatalog;
    if (onlyActive) {
      list = list.filter((a) => a.isActive);
    }
    return [...list].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }

  public getAccessoryById(id: string): AccessoryItem | undefined {
    return this.data.accessoryCatalog.find((a) => a.id === id);
  }

  public createAccessoryItem(
    input: Omit<AccessoryItem, 'id' | 'createdAt' | 'updatedAt'>
  ): AccessoryItem {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    const newItem: AccessoryItem = {
      ...input,
      id: `acc-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.accessoryCatalog.push(newItem);
    this.save();
    return newItem;
  }

  public updateAccessoryItem(id: string, updates: Partial<AccessoryItem>): AccessoryItem | undefined {
    this.assertSourceNotFrozen();
    const idx = this.data.accessoryCatalog.findIndex((a) => a.id === id);
    if (idx === -1) return undefined;

    const now = new Date().toISOString();
    const updated: AccessoryItem = {
      ...this.data.accessoryCatalog[idx],
      ...updates,
      updatedAt: now,
    };
    this.data.accessoryCatalog[idx] = updated;
    this.save();
    return updated;
  }

  public deleteAccessoryItem(id: string): boolean {
    this.assertSourceNotFrozen();
    const idx = this.data.accessoryCatalog.findIndex((a) => a.id === id);
    if (idx === -1) return false;

    // Check if any user already owns this accessory
    const isOwned = this.data.userAccessories.some((ua) => ua.accessoryId === id);
    if (isOwned) {
      // If already owned by students, soft-deactivate so student inventory isn't broken
      this.data.accessoryCatalog[idx].isActive = false;
      this.data.accessoryCatalog[idx].updatedAt = new Date().toISOString();
    } else {
      // Safe to hard delete from catalog
      this.data.accessoryCatalog.splice(idx, 1);
    }

    this.save();
    return true;
  }

  // --- Inventory (User Accessories) ---
  public getUserAccessories(userId: string): UserAccessory[] {
    return this.data.userAccessories
      .filter((ua) => ua.userId === userId)
      .map((ua) => ({
        ...ua,
        item: this.getAccessoryById(ua.accessoryId),
      }));
  }

  public hasUserAccessory(userId: string, accessoryId: string): boolean {
    return this.data.userAccessories.some(
      (ua) => ua.userId === userId && ua.accessoryId === accessoryId
    );
  }

  public buyAccessory(
    userId: string,
    accessoryId: string
  ): { success: boolean; error?: string; accessory?: AccessoryItem; wallet?: CoinWallet } {
    this.assertSourceNotFrozen();
    const item = this.getAccessoryById(accessoryId);
    if (!item) {
      return { success: false, error: 'Aksesoris tidak ditemukan di katalog.' };
    }

    if (!item.isActive) {
      return { success: false, error: 'Aksesoris ini sedang tidak tersedia untuk dibeli.' };
    }

    if (this.hasUserAccessory(userId, accessoryId)) {
      return { success: false, error: 'Kamu sudah memiliki aksesoris ini di inventory.' };
    }

    // Deduct coins atomically
    const deductRes = this.deductCoins(
      userId,
      item.price,
      'BUY_ACCESSORY',
      item.id,
      'shop',
      `Membeli aksesoris: ${item.name}`
    );

    if (!deductRes.success) {
      return { success: false, error: deductRes.error };
    }

    // Record user accessory ownership
    const now = new Date().toISOString();
    this.data.userAccessories.push({
      id: `ua-${crypto.randomUUID()}`,
      userId,
      accessoryId,
      purchasedAt: now,
    });

    this.save();
    return { success: true, accessory: item, wallet: deductRes.wallet };
  }

  // --- Equipped Accessories ---
  public getEquippedAccessories(userId: string): EquippedAccessory[] {
    return this.data.equippedAccessories
      .filter((e) => e.userId === userId)
      .map((e) => ({
        ...e,
        item: this.getAccessoryById(e.accessoryId),
      }));
  }

  public getEquippedMap(userId: string): Record<AccessorySlot, AccessoryItem | null> {
    const equipped = this.getEquippedAccessories(userId);
    const map: Record<AccessorySlot, AccessoryItem | null> = {
      head: null,
      eyewear: null,
      outfit: null,
      back: null,
      hand: null,
      skin: null,
    };

    equipped.forEach((e) => {
      if (e.item) {
        map[e.slot] = e.item;
      }
    });

    return map;
  }

  public equipAccessory(
    userId: string,
    accessoryId: string
  ): { success: boolean; error?: string; equippedMap: Record<AccessorySlot, AccessoryItem | null> } {
    this.assertSourceNotFrozen();
    const item = this.getAccessoryById(accessoryId);
    if (!item) {
      return {
        success: false,
        error: 'Aksesoris tidak ditemukan.',
        equippedMap: this.getEquippedMap(userId),
      };
    }

    if (!this.hasUserAccessory(userId, accessoryId)) {
      return {
        success: false,
        error: 'Kamu harus membeli aksesoris ini terlebih dahulu.',
        equippedMap: this.getEquippedMap(userId),
      };
    }

    const now = new Date().toISOString();

    // Slot exclusivity: Remove previous accessory in the same slot
    this.data.equippedAccessories = this.data.equippedAccessories.filter(
      (e) => !(e.userId === userId && e.slot === item.slot)
    );

    // If skin slot, apply fur/snout colors to profile
    if (item.slot === 'skin') {
      const profile = this.getOrCreateCapybaraProfile(userId);
      let furColor = '#E3A871';
      let snoutColor = '#BF8255';
      let bellyColor = '#E8B584';

      if (item.assetReference === 'skin_golden') {
        furColor = '#F5BA73';
        snoutColor = '#D99450';
        bellyColor = '#FFD199';
      } else if (item.assetReference === 'skin_mocha') {
        furColor = '#B07D5A';
        snoutColor = '#8C5938';
        bellyColor = '#C99773';
      } else if (item.assetReference === 'skin_matcha') {
        furColor = '#A3B899';
        snoutColor = '#7E9675';
        bellyColor = '#C5D4BD';
      } else if (item.assetReference === 'skin_albino') {
        furColor = '#FAF2E6';
        snoutColor = '#E8D5BF';
        bellyColor = '#FFFFFF';
      }

      this.updateCapybaraProfile(userId, {
        appearanceSettings: {
          ...profile.appearanceSettings,
          furColor,
          snoutColor,
          bellyColor,
          skinId: item.assetReference,
        },
      });
    }

    // Equip the item
    this.data.equippedAccessories.push({
      id: `eq-${crypto.randomUUID()}`,
      userId,
      slot: item.slot,
      accessoryId,
      updatedAt: now,
    });

    this.save();
    return { success: true, equippedMap: this.getEquippedMap(userId) };
  }

  public unequipAccessory(
    userId: string,
    slot: AccessorySlot
  ): { success: boolean; equippedMap: Record<AccessorySlot, AccessoryItem | null> } {
    this.assertSourceNotFrozen();
    this.data.equippedAccessories = this.data.equippedAccessories.filter(
      (e) => !(e.userId === userId && e.slot === slot)
    );

    // If unequipping skin, revert to baseline classic colors
    if (slot === 'skin') {
      const profile = this.getOrCreateCapybaraProfile(userId);
      this.updateCapybaraProfile(userId, {
        appearanceSettings: {
          ...profile.appearanceSettings,
          furColor: '#E3A871',
          snoutColor: '#BF8255',
          bellyColor: '#E8B584',
          skinId: 'default',
        },
      });
    }

    this.save();
    return { success: true, equippedMap: this.getEquippedMap(userId) };
  }

  public unequipAllAccessories(
    userId: string
  ): { success: boolean; equippedMap: Record<AccessorySlot, AccessoryItem | null> } {
    this.assertSourceNotFrozen();
    this.data.equippedAccessories = this.data.equippedAccessories.filter(
      (e) => e.userId !== userId
    );

    // Also revert skin to classic default
    const profile = this.getOrCreateCapybaraProfile(userId);
    this.updateCapybaraProfile(userId, {
      appearanceSettings: {
        ...profile.appearanceSettings,
        furColor: '#E3A871',
        snoutColor: '#BF8255',
        bellyColor: '#E8B584',
        skinId: 'default',
      },
    });

    this.save();
    return { success: true, equippedMap: this.getEquippedMap(userId) };
  }

  public getCompanionFullData(userId: string) {
    const profile = this.getOrCreateCapybaraProfile(userId);
    const wallet = this.getOrCreateCoinWallet(userId);
    const equipped = this.getEquippedMap(userId);
    const allCatalog = this.getAccessoryCatalog(false);
    const userOwnedIds = new Set(this.getUserAccessories(userId).map((u) => u.accessoryId));
    const equippedIds = new Set(
      Object.values(equipped)
        .filter((i): i is AccessoryItem => i !== null)
        .map((i) => i.id)
    );

    const catalogWithStatus = allCatalog.map((item) => ({
      ...item,
      isOwned: userOwnedIds.has(item.id),
      isEquipped: equippedIds.has(item.id),
    }));

    const inventory = catalogWithStatus.filter((item) => item.isOwned);
    const recentTransactions = this.getCoinTransactions(userId).slice(0, 10);

    return {
      profile,
      wallet,
      equipped,
      inventory,
      catalog: catalogWithStatus,
      recentTransactions,
    };
  }

  // --- Reward Config ---
  public getRewardConfig(): RewardConfig {
    if (!this.data.rewardConfig) {
      if (isSourceFrozen()) {
        return { ...DEFAULT_REWARD_CONFIG };
      }
      this.data.rewardConfig = { ...DEFAULT_REWARD_CONFIG };
      this.save();
    }
    return this.data.rewardConfig;
  }

  public updateRewardConfig(updates: Partial<RewardConfig>): RewardConfig {
    this.assertSourceNotFrozen();
    const now = new Date().toISOString();
    this.data.rewardConfig = {
      ...this.getRewardConfig(),
      ...updates,
      updatedAt: now,
    };
    this.save();
    return this.data.rewardConfig;
  }

  // --- Playground Progress & Drafts ---
  public getPlaygroundProgress(userId: string): PlaygroundProgress[] {
    this.data.playgroundProgress = this.data.playgroundProgress || [];
    return this.data.playgroundProgress.filter((p) => p.userId === userId);
  }

  public isPlaygroundChallengeCompleted(userId: string, challengeId: string): boolean {
    this.data.playgroundProgress = this.data.playgroundProgress || [];
    return this.data.playgroundProgress.some(
      (p) => p.userId === userId && p.challengeId === challengeId
    );
  }

  public recordPlaygroundCompletion(
    userId: string,
    challengeId: string,
    code: string
  ): PlaygroundProgress {
    this.assertSourceNotFrozen();
    this.data.playgroundProgress = this.data.playgroundProgress || [];
    const existingIdx = this.data.playgroundProgress.findIndex(
      (p) => p.userId === userId && p.challengeId === challengeId
    );
    const now = new Date().toISOString();

    if (existingIdx >= 0) {
      this.data.playgroundProgress[existingIdx].code = code;
      this.data.playgroundProgress[existingIdx].completedAt = now;
      this.save();
      return this.data.playgroundProgress[existingIdx];
    }

    const newProg: PlaygroundProgress = {
      id: `pg-prog-${crypto.randomUUID()}`,
      userId,
      challengeId,
      code,
      completedAt: now,
    };
    this.data.playgroundProgress.push(newProg);
    this.save();
    return newProg;
  }

  public savePlaygroundDraft(userId: string, key: string, code: string): PlaygroundDraft {
    this.assertSourceNotFrozen();
    this.data.playgroundDrafts = this.data.playgroundDrafts || [];
    const now = new Date().toISOString();
    const existing = this.data.playgroundDrafts.find(
      (d) => d.userId === userId && d.key === key
    );

    if (existing) {
      existing.code = code;
      existing.updatedAt = now;
      this.save();
      return existing;
    }

    const newDraft: PlaygroundDraft = {
      id: `pg-draft-${crypto.randomUUID()}`,
      userId,
      key,
      code,
      updatedAt: now,
    };
    this.data.playgroundDrafts.push(newDraft);
    this.save();
    return newDraft;
  }

  public getPlaygroundDraft(userId: string, key: string): PlaygroundDraft | undefined {
    this.data.playgroundDrafts = this.data.playgroundDrafts || [];
    return this.data.playgroundDrafts.find(
      (d) => d.userId === userId && d.key === key
    );
  }

  // ==========================================
  // ADMIN INVITATIONS & ACCESS CONTROL
  // ==========================================
  public getAdminInvitations(): AdminInvitation[] {
    const list = this.data.adminInvitations || [];
    const now = Date.now();
    return list
      .map((inv) =>
        inv.status === 'PENDING' && new Date(inv.expiresAt).getTime() < now
          ? { ...inv, status: 'EXPIRED' as const }
          : { ...inv }
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
          b.id.localeCompare(a.id)
      );
  }

  public findAdminInvitationById(id: string): AdminInvitation | undefined {
    this.data.adminInvitations = this.data.adminInvitations || [];
    return this.data.adminInvitations.find((inv) => inv.id === id);
  }

  public findAdminInvitationByTokenHash(tokenHash: string): AdminInvitation | undefined {
    this.data.adminInvitations = this.data.adminInvitations || [];
    return this.data.adminInvitations.find((inv) => inv.tokenHash === tokenHash);
  }

  public createAdminInvitation(
    inv: Omit<AdminInvitation, 'id' | 'createdAt' | 'status'>
  ): AdminInvitation {
    this.assertSourceNotFrozen();
    this.data.adminInvitations = this.data.adminInvitations || [];
    const normalizedEmail = inv.email.trim().toLowerCase();
    const hasPending = this.data.adminInvitations.some(
      (existing) =>
        existing.status === 'PENDING' && existing.email.trim().toLowerCase() === normalizedEmail
    );
    if (hasPending) {
      const dupErr = new Error(
        'Sudah ada undangan administrator berstatus PENDING yang aktif untuk alamat email ini.'
      ) as Error & { code?: string; constraint?: string };
      dupErr.code = '23505';
      dupErr.constraint = 'uq_admin_invitations_pending_email';
      throw dupErr;
    }
    const now = new Date().toISOString();
    const newInv: AdminInvitation = {
      ...inv,
      email: normalizedEmail,
      id: `inv-${crypto.randomUUID()}`,
      status: 'PENDING',
      createdAt: now,
    };
    this.data.adminInvitations.push(newInv);
    this.save();
    return newInv;
  }

  public revokeAdminInvitation(id: string): boolean {
    this.assertSourceNotFrozen();
    this.data.adminInvitations = this.data.adminInvitations || [];
    const inv = this.data.adminInvitations.find((i) => i.id === id);
    if (!inv || inv.status !== 'PENDING') return false;
    inv.status = 'REVOKED';
    inv.revokedAt = new Date().toISOString();
    this.save();
    return true;
  }

  public revokePendingAdminInvitationsByEmail(email: string): number {
    this.assertSourceNotFrozen();
    this.data.adminInvitations = this.data.adminInvitations || [];
    const normalized = email.trim().toLowerCase();
    const now = new Date().toISOString();
    let count = 0;
    for (const inv of this.data.adminInvitations) {
      if (inv.email.trim().toLowerCase() === normalized && inv.status === 'PENDING') {
        inv.status = 'REVOKED';
        inv.revokedAt = now;
        count++;
      }
    }
    if (count > 0) {
      this.save();
    }
    return count;
  }

  public acceptAdminInvitation(id: string): boolean {
    this.assertSourceNotFrozen();
    this.data.adminInvitations = this.data.adminInvitations || [];
    const inv = this.data.adminInvitations.find((i) => i.id === id);
    if (!inv || inv.status !== 'PENDING' || new Date(inv.expiresAt).getTime() <= Date.now()) {
      return false;
    }
    inv.status = 'ACCEPTED';
    inv.acceptedAt = new Date().toISOString();
    this.save();
    return true;
  }

  public updateUserStatus(userId: string, status: 'ACTIVE' | 'INACTIVE'): User | undefined {
    this.assertSourceNotFrozen();
    const user = this.findUserById(userId);
    if (!user) return undefined;
    user.status = status;
    user.updatedAt = new Date().toISOString();
    // If deactivated, invalidate active sessions
    if (status === 'INACTIVE') {
      this.deleteUserSessions(userId);
    }
    this.save();
    return user;
  }

  public updateUserRole(userId: string, role: Role): User | undefined {
    this.assertSourceNotFrozen();
    const user = this.findUserById(userId);
    if (!user) return undefined;
    user.role = role;
    user.updatedAt = new Date().toISOString();
    this.save();
    return user;
  }

  // --- Audit Logs ---
  public recordAuditLog(log: Omit<AuditLog, 'id' | 'createdAt'>): AuditLog {
    this.assertSourceNotFrozen();
    this.data.auditLogs = this.data.auditLogs || [];
    const newLog: AuditLog = {
      ...log,
      id: `log-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    this.data.auditLogs.push(newLog);
    // Keep max 2000 logs to prevent unbounded growth while retaining auth activity history
    if (this.data.auditLogs.length > 2000) {
      this.data.auditLogs = this.data.auditLogs.slice(-2000);
    }
    this.save();
    return newLog;
  }

  public getAuditLogs(limit = 100): AuditLog[] {
    this.data.auditLogs = this.data.auditLogs || [];
    return [...this.data.auditLogs]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
          b.id.localeCompare(a.id)
      )
      .slice(0, limit);
  }

  // ==========================================
  // PASSWORD RESET TOKENS & FLOW
  // ==========================================
  public createPasswordResetToken(user: User): { rawToken: string; record: PasswordResetToken } {
    this.assertSourceNotFrozen();
    this.data.passwordResetTokens = this.data.passwordResetTokens || [];
    // Invalidate existing unused tokens for this user
    this.data.passwordResetTokens.forEach((t) => {
      if (t.userId === user.id && !t.used) {
        t.used = true;
        t.usedAt = new Date().toISOString();
      }
    });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const now = new Date();
    // 30-minute validity
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

    const record: PasswordResetToken = {
      id: `prt-${crypto.randomUUID()}`,
      userId: user.id,
      userEmail: user.email,
      tokenHash,
      expiresAt,
      used: false,
      createdAt: now.toISOString(),
    };

    this.data.passwordResetTokens.push(record);
    this.save();
    return { rawToken, record };
  }

  public findRawPasswordResetTokenByHash(tokenHash: string): PasswordResetToken | undefined {
    this.ensureFreshData();
    this.data.passwordResetTokens = this.data.passwordResetTokens || [];
    return this.data.passwordResetTokens.find((t) => t.tokenHash === tokenHash);
  }

  public findPasswordResetTokenByHash(tokenHash: string): PasswordResetToken | undefined {
    const record = this.findRawPasswordResetTokenByHash(tokenHash);
    if (!record) return undefined;
    if (record.used) return undefined;
    if (new Date(record.expiresAt).getTime() <= Date.now()) return undefined;
    return record;
  }

  public revokePasswordResetToken(tokenId: string): boolean {
    this.assertSourceNotFrozen();
    this.ensureFreshData();
    this.data.passwordResetTokens = this.data.passwordResetTokens || [];
    const record = this.data.passwordResetTokens.find((t) => t.id === tokenId && !t.used);
    if (!record) return false;
    record.used = true;
    record.usedAt = new Date().toISOString();
    this.save();
    return true;
  }

  public resetPasswordWithToken(
    rawToken: string,
    newPasswordPlain: string,
    precomputedPasswordHash?: string
  ): {
    success: boolean;
    error?: string;
    errorCode?: 'RESET_TOKEN_INVALID' | 'RESET_TOKEN_USED' | 'RESET_TOKEN_EXPIRED' | 'VALIDATION_ERROR';
    user?: User;
  } {
    this.assertSourceNotFrozen();
    this.ensureFreshData();
    const tokenHash = crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
    const rawRecord = this.findRawPasswordResetTokenByHash(tokenHash);

    if (!rawRecord) {
      return {
        success: false,
        errorCode: 'RESET_TOKEN_INVALID',
        error: 'Tautan reset kata sandi tidak valid atau tidak ditemukan.',
      };
    }

    if (rawRecord.used) {
      return {
        success: false,
        errorCode: 'RESET_TOKEN_USED',
        error:
          'Tautan reset kata sandi ini sudah pernah digunakan atau telah digantikan oleh permintaan baru. Silakan ajukan tautan pemulihan baru.',
      };
    }

    if (new Date(rawRecord.expiresAt).getTime() <= Date.now()) {
      return {
        success: false,
        errorCode: 'RESET_TOKEN_EXPIRED',
        error:
          'Tautan reset kata sandi telah kedaluwarsa (masa berlaku 30 menit). Silakan ajukan tautan pemulihan baru.',
      };
    }

    const user = this.findUserById(rawRecord.userId);
    if (!user) {
      return {
        success: false,
        errorCode: 'RESET_TOKEN_INVALID',
        error: 'Pengguna yang terkait dengan token ini tidak ditemukan.',
      };
    }

    if (newPasswordPlain.length < 8) {
      return {
        success: false,
        errorCode: 'VALIDATION_ERROR',
        error: 'Kata sandi baru minimal harus memiliki panjang 8 karakter.',
      };
    }

    // Mark token as used
    rawRecord.used = true;
    rawRecord.usedAt = new Date().toISOString();

    // Hash new password securely with bcrypt (preferring caller-provided async hash)
    user.passwordHash = precomputedPasswordHash || bcrypt.hashSync(newPasswordPlain, 10);
    user.updatedAt = new Date().toISOString();

    // Invalidate all active sessions for security
    this.deleteUserSessions(user.id);

    // Audit log
    this.recordAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'PASSWORD_RESET',
      details: 'Kata sandi berhasil diperbarui menggunakan token pemulihan satu kali pakai.',
    });

    this.save();
    return { success: true, user };
  }

  // ==========================================
  // EMAIL VERIFICATION TOKENS & FLOW
  // ==========================================
  public createEmailVerificationToken(user: User): { rawToken: string; record: EmailVerificationToken } {
    this.assertSourceNotFrozen();
    this.ensureFreshData();
    this.data.emailVerificationTokens = this.data.emailVerificationTokens || [];
    // Invalidate existing unused tokens for this user
    this.data.emailVerificationTokens.forEach((t) => {
      if (t.userId === user.id && !t.used) {
        t.used = true;
        t.usedAt = new Date().toISOString();
      }
    });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const now = new Date();
    // 24-hour validity
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

    const record: EmailVerificationToken = {
      id: `evt-${crypto.randomUUID()}`,
      userId: user.id,
      userEmail: user.email,
      tokenHash,
      expiresAt,
      used: false,
      createdAt: now.toISOString(),
    };

    this.data.emailVerificationTokens.push(record);
    this.save();
    return { rawToken, record };
  }

  public findEmailVerificationTokenByHash(tokenHash: string): EmailVerificationToken | undefined {
    this.ensureFreshData();
    this.data.emailVerificationTokens = this.data.emailVerificationTokens || [];
    return this.data.emailVerificationTokens.find((t) => t.tokenHash === tokenHash);
  }

  public verifyEmailWithToken(rawToken: string): { success: boolean; error?: string; user?: User; message?: string } {
    this.assertSourceNotFrozen();
    this.ensureFreshData();
    const cleanToken = rawToken.trim();
    const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
    const tokenRecord = this.findEmailVerificationTokenByHash(tokenHash);

    if (!tokenRecord) {
      return { success: false, error: 'Tautan verifikasi email tidak valid atau tidak ditemukan.' };
    }

    const user = this.findUserById(tokenRecord.userId);
    if (!user) {
      return { success: false, error: 'Pengguna yang terkait dengan token ini tidak ditemukan.' };
    }

    // 1. If token is already used (strict single-use enforcement)
    if (tokenRecord.used) {
      if (user.emailVerified) {
        return {
          success: false,
          error: 'Tautan verifikasi email ini sudah pernah digunakan. Silakan login ke akun Anda.',
        };
      }
      return {
        success: false,
        error: 'Tautan verifikasi ini sudah digantikan oleh tautan baru. Silakan gunakan tautan dari email verifikasi terbaru Anda.',
      };
    }

    // 2. Check token expiration (24 hours)
    if (new Date(tokenRecord.expiresAt).getTime() < Date.now()) {
      return {
        success: false,
        error: 'Tautan verifikasi email telah kedaluwarsa (masa aktif 24 jam). Silakan minta tautan baru.',
      };
    }

    // 3. Mark token as used and set user emailVerified = true
    tokenRecord.used = true;
    tokenRecord.usedAt = new Date().toISOString();
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();

    this.recordAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'EMAIL_VERIFIED',
      details: 'Email pengguna berhasil diverifikasi.',
    });

    this.save();
    return {
      success: true,
      user,
      message: 'Alamat email Anda berhasil diverifikasi! Selamat belajar di CodePath.',
    };
  }

  public setUserEmailVerified(userId: string, emailVerified: boolean): User | undefined {
    this.assertSourceNotFrozen();
    const user = this.findUserById(userId);
    if (!user) return undefined;
    user.emailVerified = emailVerified;
    user.updatedAt = new Date().toISOString();
    this.save();
    return user;
  }

  public updateLastLogin(userId: string): void {
    this.assertSourceNotFrozen();
    const user = this.findUserById(userId);
    if (!user) return;
    const now = new Date().toISOString();
    user.lastLoginAt = now;
    user.updatedAt = now;
    this.save();
  }

  // ==========================================
  // DATABASE BACKUP & RECOVERY SYSTEM
  // ==========================================
  public getRecordCounts() {
    return {
      users: this.data.users?.length || 0,
      learningPaths: this.data.learningPaths?.length || 0,
      modules: this.data.modules?.length || 0,
      lessons: this.data.lessons?.length || 0,
      challenges: this.data.challenges?.length || 0,
      submissions: this.data.submissions?.length || 0,
      progress: this.data.lessonProgress?.length || 0,
      accessories: this.data.accessoryCatalog?.length || 0,
      transactions: this.data.coinTransactions?.length || 0,
      adminInvitations: this.data.adminInvitations?.length || 0,
    };
  }

  private loadBackupRegistry(): DatabaseBackupMetadata[] {
    try {
      if (fs.existsSync(this.backupRegistryFile)) {
        const raw = fs.readFileSync(this.backupRegistryFile, 'utf-8');
        return JSON.parse(raw);
      }
    } catch (err) {
      console.warn('Failed to read backup registry:', err);
    }
    return [];
  }

  private saveBackupRegistry(registry: DatabaseBackupMetadata[]) {
    this.assertWriteAllowed();
    if (this.inMemoryOnly) return;
    try {
      if (!fs.existsSync(this.backupDir)) {
        fs.mkdirSync(this.backupDir, { recursive: true });
      }
      fs.writeFileSync(this.backupRegistryFile, JSON.stringify(registry, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to write backup registry:', err);
    }
  }

  public createBackup(
    triggeredBy: 'MANUAL' | 'SCHEDULED' | 'PRE_RESTORE' | 'CLI' = 'MANUAL',
    recordAudit = true
  ): DatabaseBackupMetadata {
    if (this.isPrimaryDatabase() && isTestRunnerActive() && !this.isTestIsolated) {
      throw new Error(
        '[DATABASE PROTECTION GUARD] Pembuatan berkas cadangan ke /data/backups/ diblokir selama pengujian! Pengujian tidak boleh mencemari direktori cadangan aplikasi.'
      );
    }
    this.assertWriteAllowed();

    if (this.inMemoryOnly) {
      const timestamp = new Date().toISOString();
      return {
        id: `bkp-mem-${Date.now()}`,
        filename: `codepath-backup-in-memory.json`,
        timestamp,
        checksum: crypto.createHash('sha256').update(JSON.stringify(this.data)).digest('hex'),
        sizeBytes: 1024,
        recordCounts: this.getRecordCounts(),
        triggeredBy,
        status: 'SUCCESS',
      };
    }

    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString();
    const cleanDate = timestamp.replace(/[:.]/g, '-');
    const id = `bkp-${Date.now()}`;
    const filename = `codepath-backup-${cleanDate}-${crypto.randomBytes(3).toString('hex')}.json`;
    const filePath = path.join(this.backupDir, filename);

    // Deep clone data to guarantee pristine snapshot matching disk source
    const snapshotContent = fs.existsSync(this.dbFile)
      ? fs.readFileSync(this.dbFile, 'utf-8')
      : JSON.stringify(this.data, null, 2);
    const checksum = crypto.createHash('sha256').update(snapshotContent).digest('hex');
    const sizeBytes = Buffer.byteLength(snapshotContent, 'utf-8');

    fs.writeFileSync(filePath, snapshotContent, 'utf-8');

    const metadata: DatabaseBackupMetadata = {
      id,
      filename,
      timestamp,
      checksum,
      sizeBytes,
      recordCounts: this.getRecordCounts(),
      triggeredBy,
      status: 'SUCCESS',
    };

    const registry = this.loadBackupRegistry();
    registry.unshift(metadata);
    this.saveBackupRegistry(registry);

    if (recordAudit && !isSourceFrozen()) {
      this.recordAuditLog({
        userId: 'system',
        userEmail: 'system@codepath.id',
        action: 'BACKUP_CREATED',
        details: `Cadangan database berhasil dibuat (${metadata.filename}, checksum: ${checksum.slice(0, 8)}..., pemicu: ${triggeredBy}).`,
      });
    }

    return metadata;
  }

  public listBackups(): DatabaseBackupMetadata[] {
    const registry = this.loadBackupRegistry();
    // Verify file existence on disk
    return registry.map((item) => {
      const filePath = path.join(this.backupDir, item.filename);
      const exists = fs.existsSync(filePath);
      return {
        ...item,
        status: exists ? item.status : ('FAILED' as const),
        error: exists ? undefined : 'Berkas cadangan tidak ditemukan di disk',
      };
    });
  }

  private resolveRegisteredBackupPath(
    backupIdOrFilename: string
  ): { meta?: DatabaseBackupMetadata; filePath?: string; error?: string } {
    if (
      !backupIdOrFilename ||
      typeof backupIdOrFilename !== 'string' ||
      backupIdOrFilename.includes('\0') ||
      backupIdOrFilename.includes('/') ||
      backupIdOrFilename.includes('\\') ||
      backupIdOrFilename.includes('..')
    ) {
      return {
        error: 'Identifier cadangan tidak valid atau mengandung karakter path yang dilarang.',
      };
    }

    const registry = this.loadBackupRegistry();
    const meta = registry.find(
      (b) => b.id === backupIdOrFilename || b.filename === backupIdOrFilename
    );
    if (!meta) {
      return {
        error: 'Berkas cadangan tidak terdaftar di dalam registri cadangan resmi.',
      };
    }

    const safeFilename = path.basename(meta.filename);
    if (
      safeFilename !== meta.filename ||
      safeFilename.includes('..') ||
      safeFilename.includes('\0') ||
      !safeFilename.endsWith('.json')
    ) {
      return {
        error: 'Nama berkas cadangan pada registri tidak valid.',
      };
    }

    const resolvedBackupDir = path.resolve(this.backupDir);
    const resolvedFilePath = path.resolve(resolvedBackupDir, safeFilename);
    if (!resolvedFilePath.startsWith(resolvedBackupDir + path.sep)) {
      return {
        error: 'Akses berkas di luar direktori cadangan ditolak.',
      };
    }

    return { meta, filePath: resolvedFilePath };
  }

  public validateBackup(
    backupIdOrFilename: string
  ): { valid: boolean; metadata?: DatabaseBackupMetadata; error?: string } {
    const resolved = this.resolveRegisteredBackupPath(backupIdOrFilename);
    if (!resolved.meta || !resolved.filePath) {
      return { valid: false, error: resolved.error || 'Berkas cadangan tidak valid.' };
    }

    const { meta, filePath } = resolved;
    if (!fs.existsSync(filePath)) {
      return { valid: false, error: `Berkas cadangan '${meta.filename}' tidak ditemukan di sistem penyimpanan.` };
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const calculatedChecksum = crypto.createHash('sha256').update(raw).digest('hex');

      if (meta.checksum && calculatedChecksum !== meta.checksum) {
        return {
          valid: false,
          error: `Integritas rusak! Checksum SHA-256 tidak sesuai (tercatat: ${meta.checksum}, dihitung: ${calculatedChecksum}).`,
        };
      }

      const parsed = JSON.parse(raw);
      if (!parsed.users || !parsed.learningPaths || !parsed.lessons) {
        return {
          valid: false,
          error: 'Format data cadangan tidak lengkap (elemen inti users/learningPaths/lessons hilang).',
        };
      }

      return {
        valid: true,
        metadata: meta,
      };
    } catch (e: any) {
      return { valid: false, error: `Gagal membaca atau mem-parsing berkas cadangan: ${e.message}` };
    }
  }

  public restoreBackup(
    backupIdOrFilename: string,
    restoredByEmail = 'admin@codepath.id'
  ): { success: boolean; safetyBackup?: DatabaseBackupMetadata; error?: string; restoredCounts?: any } {
    if (isSourceFrozen()) {
      throw new SourceFrozenError(
        '[MIGRATION LOCK] Pemulihan cadangan (restoreBackup) ditolak karena Source Freeze / Migration Lock sedang aktif (CODEPATH_FREEZE_SOURCE=true). Lepaskan lock secara eksplisit setelah migrasi selesai sebelum melakukan restore.'
      );
    }

    const resolved = this.resolveRegisteredBackupPath(backupIdOrFilename);
    if (!resolved.meta || !resolved.filePath) {
      return {
        success: false,
        error: resolved.error || 'Berkas cadangan tidak terdaftar atau tidak valid.',
      };
    }

    const validation = this.validateBackup(backupIdOrFilename);
    if (!validation.valid || !validation.metadata) {
      return {
        success: false,
        error: validation.error || 'Validasi cadangan gagal sebelum pemulihan.',
      };
    }

    // Step 1: ALWAYS create a pre-restore safety snapshot before touching live data!
    const safetyBackup = this.createBackup('PRE_RESTORE', !isSourceFrozen());

    try {
      const filePath = resolved.filePath;
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed: DatabaseSchema = JSON.parse(raw);

      // Verify that Super Admin exists, or preserve current Super Admin to avoid lock-out
      const superAdminInBackup = parsed.users.find((u) => u.role === 'SUPER_ADMIN');
      if (!superAdminInBackup) {
        const currentSuperAdmin = this.data.users.find((u) => u.role === 'SUPER_ADMIN');
        if (currentSuperAdmin) {
          parsed.users.unshift(currentSuperAdmin);
        }
      }

      parsed.auditLogs = parsed.auditLogs || [];
      parsed.auditLogs.push({
        id: `log-${crypto.randomUUID()}`,
        userId: 'system',
        userEmail: restoredByEmail,
        action: 'BACKUP_RESTORED',
        details: `Database berhasil dipulihkan dari cadangan ${validation.metadata.filename}. Snapshot pengaman pra-pemulihan: ${safetyBackup.filename}.`,
        createdAt: new Date().toISOString(),
      });
      if (parsed.auditLogs.length > 500) {
        parsed.auditLogs = parsed.auditLogs.slice(-500);
      }

      // Restore data in-memory and write atomically to disk (strictly blocked while source freeze / migration lock is active)
      this.assertSourceNotFrozen();
      this.data = parsed;
      this.saveDataDirect(this.data);

      return {
        success: true,
        safetyBackup,
        restoredCounts: this.getRecordCounts(),
      };
    } catch (err: any) {
      return {
        success: false,
        safetyBackup,
        error: `Kesalahan saat memulihkan database: ${err.message}`,
      };
    }
  }
}

let activeDbInstance: Database | null = null;

export function getActiveDatabase(): Database {
  if (!activeDbInstance) {
    activeDbInstance = new Database();
  }
  return activeDbInstance;
}

export const db: Database = new Proxy({} as Database, {
  get(target, prop, receiver) {
    const instance = getActiveDatabase();
    const val = Reflect.get(instance, prop, receiver);
    if (typeof val === 'function') {
      return val.bind(instance);
    }
    return val;
  },
  set(target, prop, value, receiver) {
    return Reflect.set(getActiveDatabase(), prop, value, receiver);
  },
});

export function setActiveDatabase(instance: Database): void {
  activeDbInstance = instance;
}

export function resetActiveDatabase(): void {
  activeDbInstance = null;
}

export interface TestDatabaseFixture {
  db: Database;
  tempDir: string;
  tempDbFile: string;
  tempBackupDir: string;
  cleanup: () => void;
}

export function createTestDatabase(initialData?: Partial<DatabaseSchema>): TestDatabaseFixture {
  const tempDir = path.join(os.tmpdir(), `codepath-test-${Date.now()}-${crypto.randomUUID()}`);
  fs.mkdirSync(tempDir, { recursive: true });
  const tempDbFile = path.join(tempDir, 'database.json');
  const tempBackupDir = path.join(tempDir, 'backups');
  fs.mkdirSync(tempBackupDir, { recursive: true });

  const seed = getInitialSeedData();
  seed.adminInvitations = [];
  seed.auditLogs = [];
  seed.users = seed.users.map((u) => ({
    ...u,
    status: 'ACTIVE' as const,
  }));

  const bootstrapHash = '$2b$10$7OcXdN0VXHcnF4VGT/JJYOpoGdWOdV/bS8ETfNhx/.HEc.AhabHRC';
  const hasAdmin = seed.users.some((u) => u.email.toLowerCase() === 'admin@codepath.id');
  if (!hasAdmin) {
    seed.users.unshift({
      id: 'usr-admin-1',
      name: 'Super Admin CodePath',
      email: 'admin@codepath.id',
      passwordHash: bootstrapHash,
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  ensureCurriculumPresent(seed);

  if (initialData) {
    Object.assign(seed, initialData);
  }

  fs.writeFileSync(tempDbFile, JSON.stringify(seed, null, 2), 'utf-8');

  const instance = new Database({
    dataDir: tempDir,
    dbFile: tempDbFile,
    backupDir: tempBackupDir,
    isTestIsolated: true,
  });

  const cleanup = () => {
    try {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
  };

  return {
    db: instance,
    tempDir,
    tempDbFile,
    tempBackupDir,
    cleanup,
  };
}


