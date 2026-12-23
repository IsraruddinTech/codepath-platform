import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Database } from '../../db';
import { classifyDatabaseError } from '../../infrastructure/error-classifier';
import type { ITokenRepository } from '../interfaces';
import type {
  AdminInvitation,
  EmailVerificationToken,
  PasswordResetToken,
  User,
} from '../types';

export class JsonTokenRepository implements ITokenRepository {
  constructor(private readonly getDb: () => Database) {}

  async createEmailVerificationToken(
    user: User
  ): Promise<{ rawToken: string; record: EmailVerificationToken }> {
    return this.getDb().createEmailVerificationToken(user);
  }

  async findEmailVerificationTokenByHash(
    tokenHash: string
  ): Promise<EmailVerificationToken | undefined> {
    return this.getDb().findEmailVerificationTokenByHash(tokenHash);
  }

  async verifyEmailWithToken(
    rawToken: string
  ): Promise<{ success: boolean; error?: string; user?: User; message?: string }> {
    return this.getDb().verifyEmailWithToken(rawToken);
  }

  async createPasswordResetToken(
    user: User
  ): Promise<{ rawToken: string; record: PasswordResetToken }> {
    return this.getDb().createPasswordResetToken(user);
  }

  async findPasswordResetTokenByHash(
    tokenHash: string
  ): Promise<PasswordResetToken | undefined> {
    return this.getDb().findRawPasswordResetTokenByHash(tokenHash);
  }

  async findValidPasswordResetTokenByHash(
    tokenHash: string
  ): Promise<PasswordResetToken | undefined> {
    return this.getDb().findPasswordResetTokenByHash(tokenHash);
  }

  async revokePasswordResetToken(tokenId: string): Promise<boolean> {
    return this.getDb().revokePasswordResetToken(tokenId);
  }

  async resetPasswordWithToken(
    rawToken: string,
    newPasswordPlain: string,
    precomputedPasswordHash?: string
  ): Promise<{
    success: boolean;
    error?: string;
    errorCode?: 'RESET_TOKEN_INVALID' | 'RESET_TOKEN_USED' | 'RESET_TOKEN_EXPIRED' | 'VALIDATION_ERROR';
    user?: User;
  }> {
    const cleanToken = rawToken.trim();
    if (precomputedPasswordHash) {
      return this.getDb().resetPasswordWithToken(cleanToken, newPasswordPlain, precomputedPasswordHash);
    }
    const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
    const validRecord = this.getDb().findPasswordResetTokenByHash(tokenHash);
    if (!validRecord || newPasswordPlain.length < 8) {
      return this.getDb().resetPasswordWithToken(cleanToken, newPasswordPlain);
    }
    const newHash = await bcrypt.hash(newPasswordPlain, 10);
    return this.getDb().resetPasswordWithToken(cleanToken, newPasswordPlain, newHash);
  }

  async listAdminInvitations(): Promise<AdminInvitation[]> {
    return this.getDb().getAdminInvitations();
  }

  async findAdminInvitationById(id: string): Promise<AdminInvitation | undefined> {
    return this.getDb().findAdminInvitationById(id);
  }

  async findAdminInvitationByTokenHash(tokenHash: string): Promise<AdminInvitation | undefined> {
    return this.getDb().findAdminInvitationByTokenHash(tokenHash);
  }

  async createAdminInvitation(
    inv: Omit<AdminInvitation, 'id' | 'createdAt' | 'status'>
  ): Promise<AdminInvitation> {
    try {
      return this.getDb().createAdminInvitation(inv);
    } catch (err) {
      const classified = classifyDatabaseError(err);
      if (classified) throw classified;
      throw err;
    }
  }

  async revokeAdminInvitation(id: string): Promise<boolean> {
    return this.getDb().revokeAdminInvitation(id);
  }

  async revokePendingAdminInvitationsByEmail(email: string): Promise<number> {
    return this.getDb().revokePendingAdminInvitationsByEmail(email);
  }

  async acceptAdminInvitation(id: string): Promise<boolean> {
    return this.getDb().acceptAdminInvitation(id);
  }
}
