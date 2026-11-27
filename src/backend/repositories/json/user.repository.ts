import { isSourceFrozen, type Database } from '../../db';
import { uniqueViolationError } from '../../infrastructure/error-classifier';
import type { IUserRepository } from '../interfaces';
import type { Role, User } from '../types';

export class JsonUserRepository implements IUserRepository {
  constructor(private readonly getDb: () => Database) {}

  async findById(id: string): Promise<User | undefined> {
    return this.getDb().findUserById(id);
  }

  async findByEmail(email: string): Promise<User | undefined> {
    return this.getDb().findUserByEmail(email.trim().toLowerCase());
  }

  async findAll(): Promise<User[]> {
    return this.getDb().getAllUsers();
  }

  async findPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: User[]; total: number }> {
    const all = this.getDb().getAllUsers();
    return {
      items: all.slice(params.offset, params.offset + params.limit),
      total: all.length,
    };
  }

  async create(input: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
    const db = this.getDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = db.findUserByEmail(normalizedEmail);
    if (existing) {
      throw uniqueViolationError(
        'Email ini sudah terdaftar. Silakan masuk ke akun kamu.',
        'uq_users_lower_email',
        `Key (lower(btrim(email)))=(${normalizedEmail}) already exists.`
      );
    }

    return db.createUser({
      ...input,
      email: normalizedEmail,
    });
  }

  async updateStatus(userId: string, status: 'ACTIVE' | 'INACTIVE'): Promise<User | undefined> {
    return this.getDb().updateUserStatus(userId, status);
  }

  async updateRole(userId: string, role: Role): Promise<User | undefined> {
    return this.getDb().updateUserRole(userId, role);
  }

  async updateProfileCredentials(
    userId: string,
    updates: { name?: string; passwordHash?: string; status?: 'ACTIVE' | 'INACTIVE'; role?: Role }
  ): Promise<User | undefined> {
    return this.getDb().updateUserProfileCredentials(userId, updates);
  }

  async setEmailVerified(userId: string, emailVerified: boolean): Promise<User | undefined> {
    return this.getDb().setUserEmailVerified(userId, emailVerified);
  }

  async updateLastLogin(userId: string): Promise<void> {
    this.getDb().updateLastLogin(userId);
  }

  async countActiveSuperAdmins(excludeUserId?: string): Promise<number> {
    if (isSourceFrozen()) {
      // Read-only enumeration remains permitted under Source Freeze
    }
    return this.getDb()
      .getAllUsers()
      .filter(
        (u) =>
          u.role === 'SUPER_ADMIN' &&
          (u.status || 'ACTIVE') === 'ACTIVE' &&
          (!excludeUserId || u.id !== excludeUserId)
      ).length;
  }
}
