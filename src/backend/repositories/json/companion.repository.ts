import type { Database } from '../../db';
import {
  checkViolationError,
  invalidEnumValueError,
} from '../../infrastructure/error-classifier';
import type { ICompanionRepository } from '../interfaces';
import {
  DEFAULT_CAPYBARA_NAME,
  VALID_ANIMATION_PREFERENCES,
  VALID_CAPYBARA_EXPRESSIONS,
  mapRewardConfigFromStorage,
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

export class JsonCompanionRepository implements ICompanionRepository {
  constructor(private readonly getDb: () => Database) {}

  async getOrCreateCapybaraProfile(userId: string): Promise<CapybaraProfile> {
    return this.getDb().getOrCreateCapybaraProfile(userId, DEFAULT_CAPYBARA_NAME);
  }

  async updateCapybaraProfile(
    userId: string,
    updates: Partial<CapybaraProfile>
  ): Promise<CapybaraProfile> {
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
      !(VALID_ANIMATION_PREFERENCES as readonly string[]).includes(updates.animationPreference)
    ) {
      throw invalidEnumValueError(
        'Preferensi animasi tidak valid.',
        'animation_preference'
      );
    }

    const db = this.getDb();
    // Ensure initial profile defaults to 'Rara' when newly created before applying updates
    db.getOrCreateCapybaraProfile(userId, DEFAULT_CAPYBARA_NAME);
    return db.updateCapybaraProfile(userId, updates);
  }

  async resetCapybaraAppearance(userId: string): Promise<CapybaraProfile> {
    const db = this.getDb();
    db.getOrCreateCapybaraProfile(userId, DEFAULT_CAPYBARA_NAME);
    return db.resetCapybaraAppearance(userId);
  }

  async getCompanionFullData(userId: string): Promise<CompanionFullData> {
    const db = this.getDb();
    const profile = db.getOrCreateCapybaraProfile(userId, DEFAULT_CAPYBARA_NAME);
    const full = db.getCompanionFullData(userId);
    return {
      ...full,
      profile,
    };
  }

  async getOrCreateCoinWallet(userId: string): Promise<CoinWallet> {
    return this.getDb().getOrCreateCoinWallet(userId);
  }

  async hasTransactionWithKey(idempotencyKey: string): Promise<boolean> {
    return this.getDb().hasTransactionWithKey(idempotencyKey);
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
    return this.getDb().awardCoins(
      userId,
      amount,
      transactionType,
      sourceId,
      sourceType,
      description,
      idempotencyKey
    );
  }

  async deductCoins(
    userId: string,
    amount: number,
    transactionType: CoinTransactionType,
    sourceId: string,
    sourceType: 'challenge' | 'module' | 'shop' | 'admin' | 'welcome' | 'playground',
    description: string
  ): Promise<CoinDeductResult> {
    return this.getDb().deductCoins(
      userId,
      amount,
      transactionType,
      sourceId,
      sourceType,
      description
    );
  }

  async getCoinTransactions(userId: string): Promise<CoinTransaction[]> {
    return this.getDb().getCoinTransactions(userId);
  }

  async getCoinTransactionsPaginated(
    userId: string,
    params: { limit: number; offset: number }
  ): Promise<{ items: CoinTransaction[]; total: number }> {
    const all = this.getDb().getCoinTransactions(userId);
    return {
      items: all.slice(params.offset, params.offset + params.limit),
      total: all.length,
    };
  }

  async getAllCoinTransactions(): Promise<CoinTransaction[]> {
    return this.getDb().getAllCoinTransactions();
  }

  async getAllCoinTransactionsPaginated(params: {
    limit: number;
    offset: number;
  }): Promise<{ items: CoinTransaction[]; total: number }> {
    const all = this.getDb().getAllCoinTransactions();
    return {
      items: all.slice(params.offset, params.offset + params.limit),
      total: all.length,
    };
  }

  async getAccessoryCatalog(onlyActive = true): Promise<AccessoryItem[]> {
    return this.getDb().getAccessoryCatalog(onlyActive);
  }

  async getAccessoryById(id: string): Promise<AccessoryItem | undefined> {
    return this.getDb().getAccessoryById(id);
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
    return this.getDb().createAccessoryItem(input);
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
    return this.getDb().updateAccessoryItem(id, updates);
  }

  async deleteAccessoryItem(id: string): Promise<boolean> {
    return this.getDb().deleteAccessoryItem(id);
  }

  async getUserAccessories(userId: string): Promise<UserAccessory[]> {
    return this.getDb().getUserAccessories(userId);
  }

  async hasUserAccessory(userId: string, accessoryId: string): Promise<boolean> {
    return this.getDb().hasUserAccessory(userId, accessoryId);
  }

  async buyAccessory(userId: string, accessoryId: string): Promise<ShopBuyResult> {
    return this.getDb().buyAccessory(userId, accessoryId);
  }

  async getEquippedAccessories(userId: string): Promise<EquippedAccessory[]> {
    return this.getDb().getEquippedAccessories(userId);
  }

  async getEquippedMap(userId: string): Promise<Record<AccessorySlot, AccessoryItem | null>> {
    return this.getDb().getEquippedMap(userId);
  }

  async equipAccessory(userId: string, accessoryId: string): Promise<EquipResult> {
    const db = this.getDb();
    // Ensure initial profile defaults to 'Rara' before skin customization updates profile
    db.getOrCreateCapybaraProfile(userId, DEFAULT_CAPYBARA_NAME);
    return db.equipAccessory(userId, accessoryId);
  }

  async unequipAccessory(userId: string, slot: AccessorySlot): Promise<EquipResult> {
    const db = this.getDb();
    db.getOrCreateCapybaraProfile(userId, DEFAULT_CAPYBARA_NAME);
    return db.unequipAccessory(userId, slot);
  }

  async unequipAllAccessories(userId: string): Promise<EquipResult> {
    const db = this.getDb();
    db.getOrCreateCapybaraProfile(userId, DEFAULT_CAPYBARA_NAME);
    return db.unequipAllAccessories(userId);
  }

  async getRewardConfig(): Promise<RewardConfig> {
    return mapRewardConfigFromStorage(this.getDb().getRewardConfig());
  }

  async updateRewardConfig(updates: Partial<RewardConfig>): Promise<RewardConfig> {
    return mapRewardConfigFromStorage(this.getDb().updateRewardConfig(updates));
  }
}
