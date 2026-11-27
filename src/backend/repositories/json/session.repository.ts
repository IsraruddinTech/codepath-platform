import type { Database } from '../../db';
import type { ISessionRepository } from '../interfaces';
import type { Session } from '../types';

export class JsonSessionRepository implements ISessionRepository {
  constructor(private readonly getDb: () => Database) {}

  async create(userId: string, ttlDays = 7): Promise<Session> {
    return this.getDb().createSession(userId, ttlDays);
  }

  async findValidById(sessionId: string): Promise<Session | undefined> {
    return this.getDb().findSession(sessionId);
  }

  async deleteById(sessionId: string): Promise<void> {
    this.getDb().deleteSession(sessionId);
  }

  async deleteByUserId(userId: string): Promise<void> {
    this.getDb().deleteUserSessions(userId);
  }
}
