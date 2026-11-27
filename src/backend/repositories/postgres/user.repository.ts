import crypto from 'node:crypto';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { users, sessions } from '../../../db/schema';
import type { IUserRepository } from '../interfaces';
import type { Role, User } from '../types';
import { mapUserRow, rethrowPgError, type PgExecutor } from './mappers';

export class PostgresUserRepository implements IUserRepository {
  constructor(private readonly db: PgExecutor) {}

  async findById(id: string): Promise<User | undefined> {
    try {
      const rows = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
      return rows[0] ? mapUserRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findByEmail(email: string): Promise<User | undefined> {
    try {
      const normalized = email.trim().toLowerCase();
      const rows = await this.db
        .select()
        .from(users)
        .where(sql`LOWER(TRIM(${users.email})) = ${normalized}`)
        .limit(1);
      return rows[0] ? mapUserRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findAll(): Promise<User[]> {
    try {
      const rows = await this.db
        .select()
        .from(users)
        .orderBy(asc(users.createdAt), asc(users.id));
      return rows.map(mapUserRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: User[]; total: number }> {
    try {
      const [countRows, rows] = await Promise.all([
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(users),
        this.db
          .select()
          .from(users)
          .orderBy(asc(users.createdAt), asc(users.id))
          .limit(params.limit)
          .offset(params.offset),
      ]);
      return {
        items: rows.map(mapUserRow),
        total: Number(countRows[0]?.cnt ?? 0),
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async create(input: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
    try {
      const normalizedEmail = input.email.trim().toLowerCase();
      const now = new Date();
      const [inserted] = await this.db
        .insert(users)
        .values({
          id: `usr-${crypto.randomUUID()}`,
          name: input.name,
          email: normalizedEmail,
          passwordHash: input.passwordHash,
          role: input.role,
          status: input.status || 'ACTIVE',
          emailVerified: Boolean(input.emailVerified),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return mapUserRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateStatus(userId: string, status: 'ACTIVE' | 'INACTIVE'): Promise<User | undefined> {
    try {
      const now = new Date();
      const [updated] = await this.db
        .update(users)
        .set({ status, updatedAt: now })
        .where(eq(users.id, userId))
        .returning();

      if (!updated) return undefined;

      if (status === 'INACTIVE') {
        await this.db.delete(sessions).where(eq(sessions.userId, userId));
      }

      return mapUserRow(updated);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateRole(userId: string, role: Role): Promise<User | undefined> {
    try {
      const [updated] = await this.db
        .update(users)
        .set({ role, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      return updated ? mapUserRow(updated) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateProfileCredentials(
    userId: string,
    updates: { name?: string; passwordHash?: string; status?: 'ACTIVE' | 'INACTIVE'; role?: Role }
  ): Promise<User | undefined> {
    try {
      const payload: Partial<typeof users.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (updates.name !== undefined) payload.name = updates.name;
      if (updates.passwordHash !== undefined) payload.passwordHash = updates.passwordHash;
      if (updates.status !== undefined) payload.status = updates.status;
      if (updates.role !== undefined) payload.role = updates.role;

      const [updated] = await this.db
        .update(users)
        .set(payload)
        .where(eq(users.id, userId))
        .returning();

      if (!updated) return undefined;

      if (updates.status === 'INACTIVE') {
        await this.db.delete(sessions).where(eq(sessions.userId, userId));
      }

      return mapUserRow(updated);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async setEmailVerified(userId: string, emailVerified: boolean): Promise<User | undefined> {
    try {
      const [updated] = await this.db
        .update(users)
        .set({ emailVerified, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      return updated ? mapUserRow(updated) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateLastLogin(userId: string): Promise<void> {
    try {
      const now = new Date();
      await this.db
        .update(users)
        .set({ lastLoginAt: now, updatedAt: now })
        .where(eq(users.id, userId));
    } catch (err) {
      rethrowPgError(err);
    }
  }

  /**
   * Acquires row-level FOR UPDATE lock on active SUPER_ADMIN rows when running inside a transaction
   * to serialize concurrent deactivation or demotion of the final active Super Admin.
   */
  async countActiveSuperAdmins(excludeUserId?: string): Promise<number> {
    try {
      const condition = excludeUserId
        ? and(eq(users.role, 'SUPER_ADMIN'), eq(users.status, 'ACTIVE'), ne(users.id, excludeUserId))
        : and(eq(users.role, 'SUPER_ADMIN'), eq(users.status, 'ACTIVE'));

      const lockedRows = await this.db
        .select({ id: users.id })
        .from(users)
        .where(condition)
        .for('update');

      return lockedRows.length;
    } catch (err) {
      rethrowPgError(err);
    }
  }
}
