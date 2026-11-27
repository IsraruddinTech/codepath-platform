import crypto from 'node:crypto';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import {
  accessoryCatalog,
  capybaraProfiles,
  coinTransactions,
  coinWallets,
  equippedAccessories,
  rewardConfigs,
  userAccessories,
} from '../../../db/schema';
import {
  checkViolationError,
  invalidEnumValueError,
} from '../../infrastructure/error-classifier';
import type { ICompanionRepository } from '../interfaces';
import {
  DEFAULT_CAPYBARA_APPEARANCE,
  DEFAULT_CAPYBARA_NAME,
  REWARD_CONFIG_SINGLETON_ID,
  VALID_ANIMATION_PREFERENCES,
  VALID_CAPYBARA_EXPRESSIONS,
  type AccessoryItem,
  type AccessorySlot,
  type CapybaraProfile,
  type CoinAwardResult,
  type CoinDeductResult,
  type CoinTransaction,
  type CoinTransactionType,
  type CoinWallet,
  type CompanionFullData,
  type EquipResult,
  type EquippedAccessory,
  type RewardConfig,
  type ShopBuyResult,
  type UserAccessory,
} from '../types';
import {
  mapAccessoryItemRow,
  mapCapybaraProfileRow,
  mapCoinTransactionRow,
  mapCoinWalletRow,
  mapEquippedAccessoryRow,
  mapRewardConfigRow,
  mapUserAccessoryRow,
  rethrowPgError,
  type PgExecutor,
} from './mappers';

function resolveSkinAppearanceColors(assetReference: string): {
  furColor: string;
  snoutColor: string;
  bellyColor: string;
  skinId: string;
} {
  if (assetReference === 'skin_golden') {
    return {
      furColor: '#F5BA73',
      snoutColor: '#D99450',
      bellyColor: '#FFD199',
      skinId: assetReference,
    };
  }
  if (assetReference === 'skin_mocha') {
    return {
      furColor: '#B07D5A',
      snoutColor: '#8C5938',
      bellyColor: '#C99773',
      skinId: assetReference,
    };
  }
  if (assetReference === 'skin_matcha') {
    return {
      furColor: '#A3B899',
      snoutColor: '#7E9675',
      bellyColor: '#C5D4BD',
      skinId: assetReference,
    };
  }
  if (assetReference === 'skin_albino') {
    return {
      furColor: '#FAF2E6',
      snoutColor: '#E8D5BF',
      bellyColor: '#FFFFFF',
      skinId: assetReference,
    };
  }
  return {
    furColor: DEFAULT_CAPYBARA_APPEARANCE.furColor,
    snoutColor: DEFAULT_CAPYBARA_APPEARANCE.snoutColor,
    bellyColor: DEFAULT_CAPYBARA_APPEARANCE.bellyColor,
    skinId: assetReference,
  };
}

export class PostgresCompanionRepository implements ICompanionRepository {
  constructor(private readonly db: PgExecutor) {}

  private async ensureRewardConfigRow(executor: PgExecutor): Promise<RewardConfig> {
    const existing = await executor
      .select()
      .from(rewardConfigs)
      .where(eq(rewardConfigs.id, REWARD_CONFIG_SINGLETON_ID))
      .limit(1);

    if (existing[0]) {
      return mapRewardConfigRow(existing[0]);
    }

    const now = new Date();
    await executor
      .insert(rewardConfigs)
      .values({
        id: REWARD_CONFIG_SINGLETON_ID,
        quizCorrectFirstTime: 10,
        moduleCompletionBonus: 25,
        codingChallengeBonus: 15,
        welcomeBonus: 50,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: rewardConfigs.id });

    const rows = await executor
      .select()
      .from(rewardConfigs)
      .where(eq(rewardConfigs.id, REWARD_CONFIG_SINGLETON_ID))
      .limit(1);

    return mapRewardConfigRow(rows[0]);
  }

  private async ensureProfileInTx(
    executor: PgExecutor,
    userId: string
  ): Promise<typeof capybaraProfiles.$inferSelect> {
    const existing = await executor
      .select()
      .from(capybaraProfiles)
      .where(eq(capybaraProfiles.userId, userId))
      .limit(1);

    if (existing[0]) {
      return existing[0];
    }

    const now = new Date();
    await executor
      .insert(capybaraProfiles)
      .values({
        id: `cp-${crypto.randomUUID()}`,
        userId,
        name: DEFAULT_CAPYBARA_NAME,
        appearanceSettings: { ...DEFAULT_CAPYBARA_APPEARANCE },
        defaultExpression: 'idle',
        animationPreference: 'active',
        level: 1,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: capybaraProfiles.userId });

    const createdOrExisting = await executor
      .select()
      .from(capybaraProfiles)
      .where(eq(capybaraProfiles.userId, userId))
      .limit(1);

    return createdOrExisting[0];
  }

  private async ensureWalletInTx(
    executor: PgExecutor,
    userId: string,
    lockForUpdate = false
  ): Promise<typeof coinWallets.$inferSelect> {
    const selectWallet = async () => {
      const q = executor
        .select()
        .from(coinWallets)
        .where(eq(coinWallets.userId, userId))
        .limit(1);
      return lockForUpdate ? await q.for('update') : await q;
    };

    const existing = await selectWallet();
    if (existing[0]) {
      return existing[0];
    }

    const rewardCfg = await this.ensureRewardConfigRow(executor);
    const initialBonus = rewardCfg.welcomeBonus ?? 50;
    const now = new Date();

    const insertedWallets = await executor
      .insert(coinWallets)
      .values({
        userId,
        balance: initialBonus,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: coinWallets.userId })
      .returning();

    if (insertedWallets.length > 0 && initialBonus > 0) {
      await executor
        .insert(coinTransactions)
        .values({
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
        })
        .onConflictDoNothing({ target: coinTransactions.idempotencyKey });
    }

    const finalRows = await selectWallet();
    return finalRows[0];
  }

  private async buildEquippedMap(
    executor: PgExecutor,
    userId: string
  ): Promise<Record<AccessorySlot, AccessoryItem | null>> {
    const rows = await executor
      .select({
        equipped: equippedAccessories,
        item: accessoryCatalog,
      })
      .from(equippedAccessories)
      .innerJoin(
        accessoryCatalog,
        eq(equippedAccessories.accessoryId, accessoryCatalog.id)
      )
      .where(eq(equippedAccessories.userId, userId));

    const map: Record<AccessorySlot, AccessoryItem | null> = {
      head: null,
      eyewear: null,
      outfit: null,
      back: null,
      hand: null,
      skin: null,
    };

    for (const row of rows) {
      map[row.equipped.slot] = mapAccessoryItemRow(row.item);
    }

    return map;
  }

  async getOrCreateCapybaraProfile(userId: string): Promise<CapybaraProfile> {
    try {
      const existing = await this.db
        .select()
        .from(capybaraProfiles)
        .where(eq(capybaraProfiles.userId, userId))
        .limit(1);
      if (existing[0]) {
        return mapCapybaraProfileRow(existing[0]);
      }

      return await this.db.transaction(async (tx) => {
        const row = await this.ensureProfileInTx(tx, userId);
        return mapCapybaraProfileRow(row);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateCapybaraProfile(
    userId: string,
    updates: Partial<CapybaraProfile>
  ): Promise<CapybaraProfile> {
    try {
      if (
        updates.defaultExpression !== undefined &&
        !(VALID_CAPYBARA_EXPRESSIONS as readonly string[]).includes(updates.defaultExpression)
      ) {
        throw invalidEnumValueError(
          'Pilihan ekspresi default tidak valid.',
          'capybara_expression'
        );
      }
      if (
        updates.animationPreference !== undefined &&
        !(VALID_ANIMATION_PREFERENCES as readonly string[]).includes(
          updates.animationPreference
        )
      ) {
        throw invalidEnumValueError(
          'Preferensi animasi tidak valid.',
          'animation_preference'
        );
      }

      return await this.db.transaction(async (tx) => {
        const current = await this.ensureProfileInTx(tx, userId);
        const currentSettings = (current.appearanceSettings ??
          DEFAULT_CAPYBARA_APPEARANCE) as CappyAppearanceSettingsAlias;

        const now = new Date();
        const [updated] = await tx
          .update(capybaraProfiles)
          .set({
            ...(updates.name ? { name: updates.name.trim() } : {}),
            ...(updates.defaultExpression
              ? { defaultExpression: updates.defaultExpression }
              : {}),
            ...(updates.animationPreference
              ? { animationPreference: updates.animationPreference }
              : {}),
            ...(updates.appearanceSettings
              ? {
                  appearanceSettings: {
                    ...currentSettings,
                    ...updates.appearanceSettings,
                  },
                }
              : {}),
            updatedAt: now,
          })
          .where(eq(capybaraProfiles.userId, userId))
          .returning();

        return mapCapybaraProfileRow(updated);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async resetCapybaraAppearance(userId: string): Promise<CapybaraProfile> {
    try {
      return await this.db.transaction(async (tx) => {
        await this.ensureProfileInTx(tx, userId);
        const now = new Date();
        const [updated] = await tx
          .update(capybaraProfiles)
          .set({
            appearanceSettings: { ...DEFAULT_CAPYBARA_APPEARANCE },
            defaultExpression: 'idle',
            updatedAt: now,
          })
          .where(eq(capybaraProfiles.userId, userId))
          .returning();

        await tx
          .delete(equippedAccessories)
          .where(eq(equippedAccessories.userId, userId));

        return mapCapybaraProfileRow(updated);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getCompanionFullData(userId: string): Promise<CompanionFullData> {
    try {
      const profile = await this.getOrCreateCapybaraProfile(userId);
      const wallet = await this.getOrCreateCoinWallet(userId);
      const equipped = await this.getEquippedMap(userId);
      const allCatalog = await this.getAccessoryCatalog(false);
      const userOwned = await this.getUserAccessories(userId);
      const { items: recentTransactions } = await this.getCoinTransactionsPaginated(userId, {
        limit: 10,
        offset: 0,
      });

      const userOwnedIds = new Set(userOwned.map((u) => u.accessoryId));
      const equippedIds = new Set(
        Object.values(equipped)
          .filter((item): item is AccessoryItem => item !== null)
          .map((item) => item.id)
      );

      const catalog = allCatalog.map((item) => ({
        ...item,
        isOwned: userOwnedIds.has(item.id),
        isEquipped: equippedIds.has(item.id),
      }));

      const inventory = catalog.filter((item) => item.isOwned);

      return {
        profile,
        wallet,
        equipped,
        inventory,
        catalog,
        recentTransactions,
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getOrCreateCoinWallet(userId: string): Promise<CoinWallet> {
    try {
      const existing = await this.db
        .select()
        .from(coinWallets)
        .where(eq(coinWallets.userId, userId))
        .limit(1);
      if (existing[0]) {
        return mapCoinWalletRow(existing[0]);
      }

      return await this.db.transaction(async (tx) => {
        const wallet = await this.ensureWalletInTx(tx, userId, false);
        return mapCoinWalletRow(wallet);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async hasTransactionWithKey(idempotencyKey: string): Promise<boolean> {
    try {
      const rows = await this.db
        .select({ id: coinTransactions.id })
        .from(coinTransactions)
        .where(eq(coinTransactions.idempotencyKey, idempotencyKey))
        .limit(1);
      return rows.length > 0;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async awardCoins(
    userId: string,
    amount: number,
    transactionType: CoinTransactionType,
    sourceId: string,
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground',
    description: string,
    idempotencyKey?: string
  ): Promise<CoinAwardResult> {
    try {
      return await this.db.transaction(async (tx) => {
        // Lock user's wallet row first so concurrent awards serialize deterministically
        const walletRow = await this.ensureWalletInTx(tx, userId, true);

        if (idempotencyKey) {
          const dupRows = await tx
            .select({ id: coinTransactions.id })
            .from(coinTransactions)
            .where(eq(coinTransactions.idempotencyKey, idempotencyKey))
            .limit(1);
          if (dupRows.length > 0) {
            return {
              success: false,
              duplicate: true,
              wallet: mapCoinWalletRow(walletRow),
            };
          }
        }

        if (amount <= 0) {
          return {
            success: true,
            wallet: mapCoinWalletRow(walletRow),
          };
        }

        const now = new Date();
        const nextBalance = walletRow.balance + amount;

        const insertedTxRows = await tx
          .insert(coinTransactions)
          .values({
            id: `tx-${crypto.randomUUID()}`,
            userId,
            transactionType,
            amount,
            balanceAfter: nextBalance,
            sourceType,
            sourceId,
            description,
            idempotencyKey: idempotencyKey ?? null,
            createdAt: now,
          })
          .onConflictDoNothing({ target: coinTransactions.idempotencyKey })
          .returning();

        if (idempotencyKey && insertedTxRows.length === 0) {
          return {
            success: false,
            duplicate: true,
            wallet: mapCoinWalletRow(walletRow),
          };
        }

        const [updatedWallet] = await tx
          .update(coinWallets)
          .set({
            balance: sql`${coinWallets.balance} + ${amount}`,
            updatedAt: now,
          })
          .where(eq(coinWallets.userId, userId))
          .returning();

        return {
          success: true,
          wallet: mapCoinWalletRow(updatedWallet),
          transaction: mapCoinTransactionRow(insertedTxRows[0]),
        };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async deductCoins(
    userId: string,
    amount: number,
    transactionType: CoinTransactionType,
    sourceId: string,
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground',
    description: string
  ): Promise<CoinDeductResult> {
    if (amount < 0) {
      return { success: false, error: 'Jumlah coin tidak valid.' };
    }

    try {
      return await this.db.transaction(async (tx) => {
        const walletRow = await this.ensureWalletInTx(tx, userId, true);
        const now = new Date();

        const updatedWallets = await tx
          .update(coinWallets)
          .set({
            balance: sql`${coinWallets.balance} - ${amount}`,
            updatedAt: now,
          })
          .where(and(eq(coinWallets.userId, userId), gte(coinWallets.balance, amount)))
          .returning();

        const updatedWallet = updatedWallets[0];
        if (!updatedWallet) {
          return {
            success: false,
            error: `Coin kamu (${walletRow.balance}) tidak mencukupi untuk transaksi ini (${amount} coin dibutuhkan).`,
          };
        }

        const [insertedTx] = await tx
          .insert(coinTransactions)
          .values({
            id: `tx-${crypto.randomUUID()}`,
            userId,
            transactionType,
            amount: -amount,
            balanceAfter: updatedWallet.balance,
            sourceType,
            sourceId,
            description,
            idempotencyKey: null,
            createdAt: now,
          })
          .returning();

        return {
          success: true,
          wallet: mapCoinWalletRow(updatedWallet),
          transaction: mapCoinTransactionRow(insertedTx),
        };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getCoinTransactions(userId: string): Promise<CoinTransaction[]> {
    try {
      const rows = await this.db
        .select()
        .from(coinTransactions)
        .where(eq(coinTransactions.userId, userId))
        .orderBy(desc(coinTransactions.createdAt), desc(coinTransactions.id));
      return rows.map(mapCoinTransactionRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getCoinTransactionsPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: CoinTransaction[]; total: number }> {
    try {
      const [countRows, rows] = await Promise.all([
        this.db
          .select({ cnt: sql<number>`COUNT(*)::int` })
          .from(coinTransactions)
          .where(eq(coinTransactions.userId, userId)),
        this.db
          .select()
          .from(coinTransactions)
          .where(eq(coinTransactions.userId, userId))
          .orderBy(desc(coinTransactions.createdAt), desc(coinTransactions.id))
          .limit(params.limit)
          .offset(params.offset),
      ]);
      return {
        items: rows.map(mapCoinTransactionRow),
        total: Number(countRows[0]?.cnt ?? 0),
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAllCoinTransactions(): Promise<CoinTransaction[]> {
    try {
      const rows = await this.db
        .select()
        .from(coinTransactions)
        .orderBy(desc(coinTransactions.createdAt), desc(coinTransactions.id));
      return rows.map(mapCoinTransactionRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAllCoinTransactionsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: CoinTransaction[]; total: number }> {
    try {
      const [countRows, rows] = await Promise.all([
        this.db.select({ cnt: sql<number>`COUNT(*)::int` }).from(coinTransactions),
        this.db
          .select()
          .from(coinTransactions)
          .orderBy(desc(coinTransactions.createdAt), desc(coinTransactions.id))
          .limit(params.limit)
          .offset(params.offset),
      ]);
      return {
        items: rows.map(mapCoinTransactionRow),
        total: Number(countRows[0]?.cnt ?? 0),
      };
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAccessoryCatalog(onlyActive = true): Promise<AccessoryItem[]> {
    try {
      const baseQuery = this.db.select().from(accessoryCatalog);
      const rows = onlyActive
        ? await baseQuery
            .where(eq(accessoryCatalog.isActive, true))
            .orderBy(asc(accessoryCatalog.orderIndex), asc(accessoryCatalog.id))
        : await baseQuery.orderBy(asc(accessoryCatalog.orderIndex), asc(accessoryCatalog.id));
      return rows.map(mapAccessoryItemRow);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getAccessoryById(id: string): Promise<AccessoryItem | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(accessoryCatalog)
        .where(eq(accessoryCatalog.id, id))
        .limit(1);
      return rows[0] ? mapAccessoryItemRow(rows[0]) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async createAccessoryItem(
    input: Omit<AccessoryItem, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<AccessoryItem> {
    if (input.price < 0) {
      throw checkViolationError(
        'Harga harus berupa angka koin valid (>= 0).',
        'chk_acc_price_non_negative'
      );
    }

    try {
      const now = new Date();
      const [inserted] = await this.db
        .insert(accessoryCatalog)
        .values({
          id: `acc-${crypto.randomUUID()}`,
          name: input.name,
          description: input.description,
          category: input.category,
          slot: input.slot,
          price: input.price,
          assetReference: input.assetReference,
          rarity: input.rarity,
          isActive: input.isActive,
          orderIndex: input.orderIndex,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return mapAccessoryItemRow(inserted);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateAccessoryItem(
    id: string,
    updates: Partial<AccessoryItem>
  ): Promise<AccessoryItem | undefined> {
    if (updates.price !== undefined && updates.price < 0) {
      throw checkViolationError(
        'Harga harus berupa angka koin valid (>= 0).',
        'chk_acc_price_non_negative'
      );
    }

    try {
      const payload: Partial<typeof accessoryCatalog.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (updates.name !== undefined) payload.name = updates.name;
      if (updates.description !== undefined) payload.description = updates.description;
      if (updates.category !== undefined) payload.category = updates.category;
      if (updates.slot !== undefined) payload.slot = updates.slot;
      if (updates.price !== undefined) payload.price = updates.price;
      if (updates.assetReference !== undefined) payload.assetReference = updates.assetReference;
      if (updates.rarity !== undefined) payload.rarity = updates.rarity;
      if (updates.isActive !== undefined) payload.isActive = updates.isActive;
      if (updates.orderIndex !== undefined) payload.orderIndex = updates.orderIndex;

      const [updated] = await this.db
        .update(accessoryCatalog)
        .set(payload)
        .where(eq(accessoryCatalog.id, id))
        .returning();
      return updated ? mapAccessoryItemRow(updated) : undefined;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async deleteAccessoryItem(id: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        const existing = await tx
          .select({ id: accessoryCatalog.id })
          .from(accessoryCatalog)
          .where(eq(accessoryCatalog.id, id))
          .limit(1);
        if (existing.length === 0) return false;

        const ownership = await tx
          .select({ id: userAccessories.id })
          .from(userAccessories)
          .where(eq(userAccessories.accessoryId, id))
          .limit(1);

        if (ownership.length > 0) {
          // Soft-deactivate so student inventory isn't broken
          await tx
            .update(accessoryCatalog)
            .set({ isActive: false, updatedAt: new Date() })
            .where(eq(accessoryCatalog.id, id));
        } else {
          await tx.delete(accessoryCatalog).where(eq(accessoryCatalog.id, id));
        }

        return true;
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getUserAccessories(userId: string): Promise<UserAccessory[]> {
    try {
      const rows = await this.db
        .select({
          ua: userAccessories,
          item: accessoryCatalog,
        })
        .from(userAccessories)
        .leftJoin(accessoryCatalog, eq(userAccessories.accessoryId, accessoryCatalog.id))
        .where(eq(userAccessories.userId, userId))
        .orderBy(asc(userAccessories.purchasedAt), asc(userAccessories.id));

      return rows.map((row) =>
        mapUserAccessoryRow(row.ua, row.item ? mapAccessoryItemRow(row.item) : undefined)
      );
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async hasUserAccessory(userId: string, accessoryId: string): Promise<boolean> {
    try {
      const rows = await this.db
        .select({ id: userAccessories.id })
        .from(userAccessories)
        .where(
          and(
            eq(userAccessories.userId, userId),
            eq(userAccessories.accessoryId, accessoryId)
          )
        )
        .limit(1);
      return rows.length > 0;
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async buyAccessory(userId: string, accessoryId: string): Promise<ShopBuyResult> {
    try {
      return await this.db.transaction(async (tx) => {
        const itemRows = await tx
          .select()
          .from(accessoryCatalog)
          .where(eq(accessoryCatalog.id, accessoryId))
          .limit(1);
        const itemRow = itemRows[0];

        if (!itemRow) {
          return { success: false, error: 'Aksesoris tidak ditemukan di katalog.' };
        }
        if (!itemRow.isActive) {
          return {
            success: false,
            error: 'Aksesoris ini sedang tidak tersedia untuk dibeli.',
          };
        }

        // Lock wallet row FOR UPDATE to serialize concurrent purchases by the same user
        const walletRow = await this.ensureWalletInTx(tx, userId, true);

        const ownedRows = await tx
          .select({ id: userAccessories.id })
          .from(userAccessories)
          .where(
            and(
              eq(userAccessories.userId, userId),
              eq(userAccessories.accessoryId, accessoryId)
            )
          )
          .limit(1);

        if (ownedRows.length > 0) {
          return {
            success: false,
            error: 'Kamu sudah memiliki aksesoris ini di inventory.',
          };
        }

        const now = new Date();
        const updatedWallets = await tx
          .update(coinWallets)
          .set({
            balance: sql`${coinWallets.balance} - ${itemRow.price}`,
            updatedAt: now,
          })
          .where(
            and(eq(coinWallets.userId, userId), gte(coinWallets.balance, itemRow.price))
          )
          .returning();

        const updatedWallet = updatedWallets[0];
        if (!updatedWallet) {
          return {
            success: false,
            error: `Coin kamu (${walletRow.balance}) tidak mencukupi untuk transaksi ini (${itemRow.price} coin dibutuhkan).`,
          };
        }

        await tx.insert(userAccessories).values({
          id: `ua-${crypto.randomUUID()}`,
          userId,
          accessoryId,
          purchasedAt: now,
        });

        await tx.insert(coinTransactions).values({
          id: `tx-${crypto.randomUUID()}`,
          userId,
          transactionType: 'BUY_ACCESSORY',
          amount: -itemRow.price,
          balanceAfter: updatedWallet.balance,
          sourceType: 'shop',
          sourceId: itemRow.id,
          description: `Membeli aksesoris: ${itemRow.name}`,
          idempotencyKey: null,
          createdAt: now,
        });

        return {
          success: true,
          accessory: mapAccessoryItemRow(itemRow),
          wallet: mapCoinWalletRow(updatedWallet),
        };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getEquippedAccessories(userId: string): Promise<EquippedAccessory[]> {
    try {
      const rows = await this.db
        .select({
          eqRow: equippedAccessories,
          item: accessoryCatalog,
        })
        .from(equippedAccessories)
        .leftJoin(
          accessoryCatalog,
          eq(equippedAccessories.accessoryId, accessoryCatalog.id)
        )
        .where(eq(equippedAccessories.userId, userId))
        .orderBy(asc(equippedAccessories.slot), asc(equippedAccessories.id));

      return rows.map((row) =>
        mapEquippedAccessoryRow(
          row.eqRow,
          row.item ? mapAccessoryItemRow(row.item) : undefined
        )
      );
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getEquippedMap(userId: string): Promise<Record<AccessorySlot, AccessoryItem | null>> {
    try {
      return await this.buildEquippedMap(this.db, userId);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async equipAccessory(userId: string, accessoryId: string): Promise<EquipResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await this.ensureProfileInTx(tx, userId);

        const itemRows = await tx
          .select()
          .from(accessoryCatalog)
          .where(eq(accessoryCatalog.id, accessoryId))
          .limit(1);
        const item = itemRows[0];

        if (!item) {
          return {
            success: false,
            error: 'Aksesoris tidak ditemukan.',
            equippedMap: await this.buildEquippedMap(tx, userId),
          };
        }

        const owned = await tx
          .select({ id: userAccessories.id })
          .from(userAccessories)
          .where(
            and(
              eq(userAccessories.userId, userId),
              eq(userAccessories.accessoryId, accessoryId)
            )
          )
          .limit(1);

        if (owned.length === 0) {
          return {
            success: false,
            error: 'Kamu harus membeli aksesoris ini terlebih dahulu.',
            equippedMap: await this.buildEquippedMap(tx, userId),
          };
        }

        const now = new Date();
        // Slot exclusivity
        await tx
          .delete(equippedAccessories)
          .where(
            and(
              eq(equippedAccessories.userId, userId),
              eq(equippedAccessories.slot, item.slot)
            )
          );

        if (item.slot === 'skin') {
          const profile = await this.ensureProfileInTx(tx, userId);
          const currentAppearance = (profile.appearanceSettings ??
            DEFAULT_CAPYBARA_APPEARANCE) as CappyAppearanceSettingsAlias;
          const colors = resolveSkinAppearanceColors(item.assetReference);

          await tx
            .update(capybaraProfiles)
            .set({
              appearanceSettings: {
                ...currentAppearance,
                ...colors,
              },
              updatedAt: now,
            })
            .where(eq(capybaraProfiles.userId, userId));
        }

        await tx.insert(equippedAccessories).values({
          id: `eq-${crypto.randomUUID()}`,
          userId,
          slot: item.slot,
          accessoryId: item.id,
          updatedAt: now,
        });

        return {
          success: true,
          equippedMap: await this.buildEquippedMap(tx, userId),
        };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async unequipAccessory(userId: string, slot: AccessorySlot): Promise<EquipResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await this.ensureProfileInTx(tx, userId);

        await tx
          .delete(equippedAccessories)
          .where(
            and(
              eq(equippedAccessories.userId, userId),
              eq(equippedAccessories.slot, slot)
            )
          );

        if (slot === 'skin') {
          const profile = await this.ensureProfileInTx(tx, userId);
          const currentAppearance = (profile.appearanceSettings ??
            DEFAULT_CAPYBARA_APPEARANCE) as CappyAppearanceSettingsAlias;

          await tx
            .update(capybaraProfiles)
            .set({
              appearanceSettings: {
                ...currentAppearance,
                furColor: DEFAULT_CAPYBARA_APPEARANCE.furColor,
                snoutColor: DEFAULT_CAPYBARA_APPEARANCE.snoutColor,
                bellyColor: DEFAULT_CAPYBARA_APPEARANCE.bellyColor,
                skinId: 'default',
              },
              updatedAt: new Date(),
            })
            .where(eq(capybaraProfiles.userId, userId));
        }

        return {
          success: true,
          equippedMap: await this.buildEquippedMap(tx, userId),
        };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async unequipAllAccessories(userId: string): Promise<EquipResult> {
    try {
      return await this.db.transaction(async (tx) => {
        const profile = await this.ensureProfileInTx(tx, userId);
        const currentAppearance = (profile.appearanceSettings ??
          DEFAULT_CAPYBARA_APPEARANCE) as CappyAppearanceSettingsAlias;

        await tx
          .delete(equippedAccessories)
          .where(eq(equippedAccessories.userId, userId));

        await tx
          .update(capybaraProfiles)
          .set({
            appearanceSettings: {
              ...currentAppearance,
              furColor: DEFAULT_CAPYBARA_APPEARANCE.furColor,
              snoutColor: DEFAULT_CAPYBARA_APPEARANCE.snoutColor,
              bellyColor: DEFAULT_CAPYBARA_APPEARANCE.bellyColor,
              skinId: 'default',
            },
            updatedAt: new Date(),
          })
          .where(eq(capybaraProfiles.userId, userId));

        return {
          success: true,
          equippedMap: await this.buildEquippedMap(tx, userId),
        };
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async getRewardConfig(): Promise<RewardConfig> {
    try {
      return await this.ensureRewardConfigRow(this.db);
    } catch (err) {
      rethrowPgError(err);
    }
  }

  async updateRewardConfig(updates: Partial<RewardConfig>): Promise<RewardConfig> {
    try {
      return await this.db.transaction(async (tx) => {
        await this.ensureRewardConfigRow(tx);
        const payload: Partial<typeof rewardConfigs.$inferInsert> = {
          updatedAt: new Date(),
        };
        if (updates.quizCorrectFirstTime !== undefined) {
          payload.quizCorrectFirstTime = updates.quizCorrectFirstTime;
        }
        if (updates.moduleCompletionBonus !== undefined) {
          payload.moduleCompletionBonus = updates.moduleCompletionBonus;
        }
        if (updates.codingChallengeBonus !== undefined) {
          payload.codingChallengeBonus = updates.codingChallengeBonus;
        }
        if (updates.welcomeBonus !== undefined) {
          payload.welcomeBonus = updates.welcomeBonus;
        }

        const [updated] = await tx
          .update(rewardConfigs)
          .set(payload)
          .where(eq(rewardConfigs.id, REWARD_CONFIG_SINGLETON_ID))
          .returning();

        return mapRewardConfigRow(updated);
      });
    } catch (err) {
      rethrowPgError(err);
    }
  }
}

type CappyAppearanceSettingsAlias = CapybaraProfile['appearanceSettings'];
