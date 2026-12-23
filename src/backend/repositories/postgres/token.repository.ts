import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import {
  adminInvitations,
  auditLogs,
  emailVerificationTokens,
  passwordResetTokens,
  sessions,
  users,
} from '../../../db/schema';
import type { ITokenRepository } from '../interfaces';
import type {
  AdminInvitation,
  EmailVerificationToken,
  PasswordResetToken,
  User,
} from '../types';
import {
  mapAdminInvitationRow,
  mapEmailVerificationTokenRow,
  mapPasswordResetTokenRow,
  mapUserRow,
  rethrowPgError,
  type PgExecutor,
} from './mappers';

export class PostgresTokenRepository implements ITokenRepository {
  constructor(private readonly db: PgExecutor) {}

  async createEmailVerificationToken(
    user: User
  ): Promise<{ rawToken: string; record: EmailVerificationToken }> {
    try {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const record = await this.db.transaction(async (tx) => {
        await tx
          .update(emailVerificationTokens)
          .set({ used: true, usedAt: now })
          .where(
            and(
              eq(emailVerificationTokens.userId, user.id),
              eq(emailVerificationTokens.used, false)
            )
          );

        const [inserted] = await tx
          .insert(emailVerificationTokens)
          .values({
            id: `evt-${crypto.randomUUID()}`,
            userId: user.id,
            userEmail: user.email,
            tokenHash,
            expiresAt,
            used: false,
            createdAt: now,
          })
          .returning();
        return inserted;
      });

      return { rawToken, record: mapEmailVerificationTokenRow(record) };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findEmailVerificationTokenByHash(
    tokenHash: string
  ): Promise<EmailVerificationToken | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(emailVerificationTokens)
        .where(eq(emailVerificationTokens.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ? mapEmailVerificationTokenRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async verifyEmailWithToken(
    rawToken: string
  ): Promise<{ success: boolean; error?: string; user?: User; message?: string }> {
    try {
      const cleanToken = rawToken.trim();
      const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');

      return await this.db.transaction(async (tx) => {
        const tokenRows = await tx
          .select()
          .from(emailVerificationTokens)
          .where(eq(emailVerificationTokens.tokenHash, tokenHash))
          .limit(1);
        const tokenRecord = tokenRows[0];

        if (!tokenRecord) {
          return { success: false, error: 'Tautan verifikasi email tidak valid atau tidak ditemukan.' };
        }

        const userRows = await tx
          .select()
          .from(users)
          .where(eq(users.id, tokenRecord.userId))
          .limit(1);
        const userRow = userRows[0];

        if (!userRow) {
          return { success: false, error: 'Pengguna yang terkait dengan token ini tidak ditemukan.' };
        }

        if (tokenRecord.used) {
          if (userRow.emailVerified) {
            return {
              success: false,
              error: 'Tautan verifikasi email ini sudah pernah digunakan. Silakan login ke akun Anda.',
            };
          }
          return {
            success: false,
            error:
              'Tautan verifikasi ini sudah digantikan oleh tautan baru. Silakan gunakan tautan dari email verifikasi terbaru Anda.',
          };
        }

        if (tokenRecord.expiresAt.getTime() < Date.now()) {
          return {
            success: false,
            error:
              'Tautan verifikasi email telah kedaluwarsa (masa aktif 24 jam). Silakan minta tautan baru.',
          };
        }

        const now = new Date();
        const consumedRows = await tx
          .update(emailVerificationTokens)
          .set({ used: true, usedAt: now })
          .where(
            and(
              eq(emailVerificationTokens.id, tokenRecord.id),
              eq(emailVerificationTokens.used, false),
              gt(emailVerificationTokens.expiresAt, now)
            )
          )
          .returning();

        if (consumedRows.length === 0) {
          return {
            success: false,
            error: 'Tautan verifikasi email ini sudah pernah digunakan atau kedaluwarsa.',
          };
        }

        const [updatedUser] = await tx
          .update(users)
          .set({ emailVerified: true, updatedAt: now })
          .where(eq(users.id, userRow.id))
          .returning();

        await tx.insert(auditLogs).values({
          id: `log-${crypto.randomUUID()}`,
          userId: updatedUser.id,
          userEmail: updatedUser.email,
          action: 'EMAIL_VERIFIED',
          details: { message: 'Email pengguna berhasil diverifikasi.' },
          createdAt: now,
        });

        return {
          success: true,
          user: mapUserRow(updatedUser),
          message: 'Alamat email Anda berhasil diverifikasi! Selamat belajar di CodePath.',
        };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async createPasswordResetToken(
    user: User
  ): Promise<{ rawToken: string; record: PasswordResetToken }> {
    try {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);

      const record = await this.db.transaction(async (tx) => {
        await tx
          .update(passwordResetTokens)
          .set({ used: true, usedAt: now })
          .where(
            and(
              eq(passwordResetTokens.userId, user.id),
              eq(passwordResetTokens.used, false)
            )
          );

        const [inserted] = await tx
          .insert(passwordResetTokens)
          .values({
            id: `prt-${crypto.randomUUID()}`,
            userId: user.id,
            userEmail: user.email,
            tokenHash,
            expiresAt,
            used: false,
            createdAt: now,
          })
          .returning();
        return inserted;
      });

      return { rawToken, record: mapPasswordResetTokenRow(record) };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findPasswordResetTokenByHash(
    tokenHash: string
  ): Promise<PasswordResetToken | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ? mapPasswordResetTokenRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findValidPasswordResetTokenByHash(
    tokenHash: string
  ): Promise<PasswordResetToken | undefined> {
    try {
      const now = new Date();
      const rows = await this.db
        .select()
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.tokenHash, tokenHash),
            eq(passwordResetTokens.used, false),
            gt(passwordResetTokens.expiresAt, now)
          )
        )
        .limit(1);
      return rows[0] ? mapPasswordResetTokenRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async revokePasswordResetToken(tokenId: string): Promise<boolean> {
    try {
      const now = new Date();
      const updated = await this.db
        .update(passwordResetTokens)
        .set({ used: true, usedAt: now })
        .where(and(eq(passwordResetTokens.id, tokenId), eq(passwordResetTokens.used, false)))
        .returning({ id: passwordResetTokens.id });
      return updated.length > 0;
    } catch (err) {
      rethrowPgError(err);
    }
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
    try {
      if (newPasswordPlain.length < 8) {
        return {
          success: false,
          errorCode: 'VALIDATION_ERROR',
          error: 'Kata sandi baru minimal harus memiliki panjang 8 karakter.',
        };
      }

      const tokenHash = crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
      let newHash = precomputedPasswordHash;

      if (!newHash) {
        // Fast-fail pre-check outside transaction so invalid/used/expired tokens do not spend bcrypt CPU
        const preCheck = await this.findPasswordResetTokenByHash(tokenHash);
        if (!preCheck) {
          return {
            success: false,
            errorCode: 'RESET_TOKEN_INVALID',
            error: 'Tautan reset kata sandi tidak valid atau tidak ditemukan.',
          };
        }
        if (preCheck.used) {
          return {
            success: false,
            errorCode: 'RESET_TOKEN_USED',
            error:
              'Tautan reset kata sandi ini sudah pernah digunakan atau telah digantikan oleh permintaan baru. Silakan ajukan tautan pemulihan baru.',
          };
        }
        if (new Date(preCheck.expiresAt).getTime() <= Date.now()) {
          return {
            success: false,
            errorCode: 'RESET_TOKEN_EXPIRED',
            error:
              'Tautan reset kata sandi telah kedaluwarsa (masa berlaku 30 menit). Silakan ajukan tautan pemulihan baru.',
          };
        }

        // Perform async bcrypt hashing OUTSIDE the DB transaction to avoid holding row locks
        newHash = await bcrypt.hash(newPasswordPlain, 10);
      }

      return await this.db.transaction(async (tx) => {
        const now = new Date();
        const consumedRows = await tx
          .update(passwordResetTokens)
          .set({ used: true, usedAt: now })
          .where(
            and(
              eq(passwordResetTokens.tokenHash, tokenHash),
              eq(passwordResetTokens.used, false),
              gt(passwordResetTokens.expiresAt, now)
            )
          )
          .returning();

        const tokenRecord = consumedRows[0];
        if (!tokenRecord) {
          const existingRows = await tx
            .select()
            .from(passwordResetTokens)
            .where(eq(passwordResetTokens.tokenHash, tokenHash))
            .limit(1);
          const existing = existingRows[0];
          if (!existing) {
            return {
              success: false,
              errorCode: 'RESET_TOKEN_INVALID',
              error: 'Tautan reset kata sandi tidak valid atau tidak ditemukan.',
            };
          }
          if (existing.used) {
            return {
              success: false,
              errorCode: 'RESET_TOKEN_USED',
              error:
                'Tautan reset kata sandi ini sudah pernah digunakan atau telah digantikan oleh permintaan baru. Silakan ajukan tautan pemulihan baru.',
            };
          }
          return {
            success: false,
            errorCode: 'RESET_TOKEN_EXPIRED',
            error:
              'Tautan reset kata sandi telah kedaluwarsa (masa berlaku 30 menit). Silakan ajukan tautan pemulihan baru.',
          };
        }

        const [updatedUser] = await tx
          .update(users)
          .set({ passwordHash: newHash, updatedAt: now })
          .where(eq(users.id, tokenRecord.userId))
          .returning();

        if (!updatedUser) {
          return {
            success: false,
            errorCode: 'RESET_TOKEN_INVALID',
            error: 'Pengguna yang terkait dengan token ini tidak ditemukan.',
          };
        }

        // Invalidate all active sessions for this user
        await tx.delete(sessions).where(eq(sessions.userId, updatedUser.id));

        await tx.insert(auditLogs).values({
          id: `log-${crypto.randomUUID()}`,
          userId: updatedUser.id,
          userEmail: updatedUser.email,
          action: 'PASSWORD_RESET',
          details: {
            message: 'Kata sandi berhasil diperbarui menggunakan token pemulihan satu kali pakai.',
          },
          createdAt: now,
        });

        return { success: true, user: mapUserRow(updatedUser) };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async listAdminInvitations(): Promise<AdminInvitation[]> {
    try {
      const rows = await this.db
        .select()
        .from(adminInvitations)
        .orderBy(desc(adminInvitations.createdAt), desc(adminInvitations.id));

      return rows.map(mapAdminInvitationRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findAdminInvitationById(id: string): Promise<AdminInvitation | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(adminInvitations)
        .where(eq(adminInvitations.id, id))
        .limit(1);
      return rows[0] ? mapAdminInvitationRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async findAdminInvitationByTokenHash(tokenHash: string): Promise<AdminInvitation | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(adminInvitations)
        .where(eq(adminInvitations.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ? mapAdminInvitationRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async createAdminInvitation(
    inv: Omit<AdminInvitation, 'id' | 'createdAt' | 'status'>
  ): Promise<AdminInvitation> {
    try {
      const now = new Date();
      const [inserted] = await this.db
        .insert(adminInvitations)
        .values({
          id: `inv-${crypto.randomUUID()}`,
          email: inv.email.trim().toLowerCase(),
          name: inv.name,
          role: inv.role,
          tokenHash: inv.tokenHash,
          status: 'PENDING',
          invitedByUserId: inv.invitedByUserId === 'system' ? null : inv.invitedByUserId,
          invitedByName: inv.invitedByName ?? null,
          invitedByEmail: inv.invitedByEmail ?? null,
          expiresAt: new Date(inv.expiresAt),
          createdAt: now,
        })
        .returning();

      return mapAdminInvitationRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async revokeAdminInvitation(id: string): Promise<boolean> {
    try {
      const updated = await this.db
        .update(adminInvitations)
        .set({ status: 'REVOKED', revokedAt: new Date() })
        .where(and(eq(adminInvitations.id, id), eq(adminInvitations.status, 'PENDING')))
        .returning({ id: adminInvitations.id });
      return updated.length > 0;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async revokePendingAdminInvitationsByEmail(email: string): Promise<number> {
    try {
      const normalized = email.trim().toLowerCase();
      const updated = await this.db
        .update(adminInvitations)
        .set({ status: 'REVOKED', revokedAt: new Date() })
        .where(
          and(
            sql`LOWER(TRIM(${adminInvitations.email})) = ${normalized}`,
            eq(adminInvitations.status, 'PENDING')
          )
        )
        .returning({ id: adminInvitations.id });
      return updated.length;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async acceptAdminInvitation(id: string): Promise<boolean> {
    try {
      const now = new Date();
      const updated = await this.db
        .update(adminInvitations)
        .set({ status: 'ACCEPTED', acceptedAt: now })
        .where(
          and(
            eq(adminInvitations.id, id),
            eq(adminInvitations.status, 'PENDING'),
            gt(adminInvitations.expiresAt, now)
          )
        )
        .returning({ id: adminInvitations.id });
      return updated.length > 0;
    } catch (err) {
      rethrowPgError(err);
    }
  }
}
