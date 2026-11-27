import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { sessions } from '../../../db/schema';
import type { ISessionRepository } from '../interfaces';
import type { Session } from '../types';
import { mapSessionRow, rethrowPgError, type PgExecutor } from './mappers';

export class PostgresSessionRepository implements ISessionRepository {
  constructor(private readonly db: PgExecutor) {}

  async create(userId: string, ttlDays = 7): Promise<Session> {
    try {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);
      const [inserted] = await this.db
        .insert(sessions)
        .values({
          id: crypto.randomUUID(),
          userId,
          expiresAt,
          createdAt: now,
        })
        .returning();
      return mapSessionRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findValidById(sessionId: string): Promise<Session | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(sessions)
        .where(eq(sessions.id, sessionId))
        .limit(1);

      const found = rows[0];
      if (!found) return undefined;

      if (found.expiresAt.getTime() < Date.now()) {
        await this.db.delete(sessions).where(eq(sessions.id, sessionId));
        return undefined;
      }

      return mapSessionRow(found);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async deleteById(sessionId: string): Promise<void> {
    try {
      await this.db.delete(sessions).where(eq(sessions.id, sessionId));
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async deleteByUserId(userId: string): Promise<void> {
    try {
      await this.db.delete(sessions).where(eq(sessions.userId, userId));
    } catch (err) {
      rethrowPgError(err);
    }
  }
}
