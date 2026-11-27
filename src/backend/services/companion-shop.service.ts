import { domainHttpError } from '../infrastructure/error-classifier';
import {
  buildPaginationMeta,
  type PaginationMetadata,
  type PaginationParams,
} from '../infrastructure/validation';
import type { RepositoryBundle } from '../repositories/interfaces';
import {
  VALID_ANIMATION_PREFERENCES,
  VALID_CAPYBARA_EXPRESSIONS,
  type AccessoryItem,
  type AccessorySlot,
  type CapybaraAppearanceSettings,
  type CoinTransaction,
  type ValidAnimationPreference,
  type ValidCapybaraExpression,
} from '../repositories/types';

export class CompanionShopService {
  constructor(private readonly getRepos: () => RepositoryBundle) {}

  async getCompanionFullData(userId: string) {
    return this.getRepos().companion.getCompanionFullData(userId);
  }

  async updateProfile(
    userId: string,
    payload: {
      name?: unknown;
      appearanceSettings?: CapybaraAppearanceSettings;
      defaultExpression?: unknown;
      animationPreference?: unknown;
    }
  ) {
    const { name, appearanceSettings, defaultExpression, animationPreference } = payload;

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 30) {
        throw domainHttpError(400, 'Nama Capybara harus antara 2 hingga 30 karakter.');
      }
      if (/<[^>]*>/.test(name)) {
        throw domainHttpError(400, 'Nama tidak boleh mengandung tag HTML atau skrip.');
      }
    }

    if (
      defaultExpression !== undefined &&
      (typeof defaultExpression !== 'string' ||
        !(VALID_CAPYBARA_EXPRESSIONS as readonly string[]).includes(defaultExpression))
    ) {
      throw domainHttpError(400, 'Pilihan ekspresi default tidak valid.', 'INVALID_ENUM_VALUE');
    }

    if (
      animationPreference !== undefined &&
      (typeof animationPreference !== 'string' ||
        !(VALID_ANIMATION_PREFERENCES as readonly string[]).includes(animationPreference))
    ) {
      throw domainHttpError(400, 'Preferensi animasi tidak valid.', 'INVALID_ENUM_VALUE');
    }

    let sanitizedAppearance: Partial<CapybaraAppearanceSettings> | undefined;
    if (appearanceSettings !== undefined) {
      if (
        typeof appearanceSettings !== 'object' ||
        appearanceSettings === null ||
        Array.isArray(appearanceSettings)
      ) {
        throw domainHttpError(400, 'Format appearanceSettings tidak valid.');
      }

      const rawObj = appearanceSettings as unknown as Record<string, unknown>;
      const allowedKeys = new Set(['furColor', 'snoutColor', 'bellyColor', 'earColor', 'skinId']);
      const hexColorRegex = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
      const skinIdRegex = /^[a-z0-9_-]{1,40}$/i;

      for (const key of Object.keys(rawObj)) {
        if (!allowedKeys.has(key)) {
          throw domainHttpError(400, `Properti penampilan "${key}" tidak diizinkan.`);
        }
      }

      sanitizedAppearance = {};
      for (const colorKey of ['furColor', 'snoutColor', 'bellyColor', 'earColor'] as const) {
        if (rawObj[colorKey] !== undefined) {
          if (typeof rawObj[colorKey] !== 'string' || !hexColorRegex.test(rawObj[colorKey] as string)) {
            throw domainHttpError(400, `Nilai warna ${colorKey} harus berformat kode warna heksadesimal valid.`);
          }
          sanitizedAppearance[colorKey] = rawObj[colorKey] as string;
        }
      }

      if (rawObj.skinId !== undefined) {
        if (typeof rawObj.skinId !== 'string' || !skinIdRegex.test(rawObj.skinId)) {
          throw domainHttpError(400, 'Format skinId tidak valid.');
        }
        sanitizedAppearance.skinId = rawObj.skinId;
      }
    }

    const updatedProfile = await this.getRepos().companion.updateCapybaraProfile(userId, {
      ...(typeof name === 'string' && { name: name.trim() }),
      ...(defaultExpression !== undefined && {
        defaultExpression: defaultExpression as ValidCapybaraExpression,
      }),
      ...(animationPreference !== undefined && {
        animationPreference: animationPreference as ValidAnimationPreference,
      }),
      ...(sanitizedAppearance &&
        Object.keys(sanitizedAppearance).length > 0 && {
          appearanceSettings: sanitizedAppearance as CapybaraAppearanceSettings,
        }),
    });

    return {
      profile: updatedProfile,
      message: 'Profil Capybara berhasil diperbarui!',
    };
  }

  async resetAppearance(userId: string) {
    const repos = this.getRepos();
    const profile = await repos.companion.resetCapybaraAppearance(userId);
    const equipped = await repos.companion.getEquippedMap(userId);
    return {
      profile,
      equipped,
      message: 'Penampilan Capybara berhasil dikembalikan ke setelan awal.',
    };
  }

  async getWallet(userId: string) {
    return this.getRepos().companion.getOrCreateCoinWallet(userId);
  }

  async getTransactions(userId: string) {
    return this.getRepos().companion.getCoinTransactions(userId);
  }

  async getTransactionsPaginated(
    userId: string,
    params: PaginationParams
  ): Promise<{ transactions: CoinTransaction[]; pagination: PaginationMetadata }> {
    const { items, total } = await this.getRepos().companion.getCoinTransactionsPaginated(
      userId,
      { limit: params.limit, offset: params.offset }
    );
    return {
      transactions: items,
      pagination: buildPaginationMeta(total, params),
    };
  }

  async getInventory(userId: string) {
    const repos = this.getRepos();
    const inventory = await repos.companion.getUserAccessories(userId);
    const equipped = await repos.companion.getEquippedMap(userId);
    return { inventory, equipped };
  }

  async equipAccessory(userId: string, accessoryId: unknown) {
    if (!accessoryId || typeof accessoryId !== 'string') {
      throw domainHttpError(400, 'ID aksesoris wajib diisi.');
    }

    const repos = this.getRepos();
    const result = await repos.companion.equipAccessory(userId, accessoryId);
    if (!result.success) {
      throw domainHttpError(400, result.error || 'Gagal memasang aksesoris.');
    }

    const profile = await repos.companion.getOrCreateCapybaraProfile(userId);
    return {
      equipped: result.equippedMap,
      profile,
      message: 'Aksesoris berhasil dipasang!',
    };
  }

  async unequipAccessory(userId: string, slot: unknown) {
    if (
      !slot ||
      typeof slot !== 'string' ||
      !['head', 'eyewear', 'outfit', 'back', 'hand', 'skin'].includes(slot)
    ) {
      throw domainHttpError(400, 'Slot aksesoris tidak valid.');
    }

    const repos = this.getRepos();
    const result = await repos.companion.unequipAccessory(userId, slot as AccessorySlot);
    const profile = await repos.companion.getOrCreateCapybaraProfile(userId);

    return {
      equipped: result.equippedMap,
      profile,
      message: 'Aksesoris berhasil dilepas.',
    };
  }

  async unequipAllAccessories(userId: string) {
    const repos = this.getRepos();
    const result = await repos.companion.unequipAllAccessories(userId);
    const profile = await repos.companion.getOrCreateCapybaraProfile(userId);

    return {
      equipped: result.equippedMap,
      profile,
      message: 'Semua aksesoris berhasil dilepas.',
    };
  }

  async getShopCatalog(userId?: string) {
    const repos = this.getRepos();
    const catalog = await repos.companion.getAccessoryCatalog(true);

    let userOwnedIds = new Set<string>();
    let equippedIds = new Set<string>();

    if (userId) {
      const owned = await repos.companion.getUserAccessories(userId);
      userOwnedIds = new Set(owned.map((u) => u.accessoryId));
      const equippedMap = await repos.companion.getEquippedMap(userId);
      equippedIds = new Set(
        Object.values(equippedMap)
          .filter((i): i is AccessoryItem => i !== null)
          .map((i) => i.id)
      );
    }

    return catalog.map((item) => ({
      ...item,
      isOwned: userOwnedIds.has(item.id),
      isEquipped: equippedIds.has(item.id),
    }));
  }

  async buyAccessory(userId: string, accessoryId: unknown) {
    if (!accessoryId || typeof accessoryId !== 'string') {
      throw domainHttpError(400, 'ID aksesoris wajib diisi.');
    }

    return this.getRepos().runInTransaction('SHOP_PURCHASE_ATOMIC', async (txRepos) => {
      const result = await txRepos.companion.buyAccessory(userId, accessoryId);
      if (!result.success || !result.accessory) {
        throw domainHttpError(400, result.error || 'Gagal memproses pembelian aksesoris.');
      }

      return {
        accessory: result.accessory,
        wallet: result.wallet,
        message: `Selamat! Kamu berhasil membeli ${result.accessory.name}.`,
      };
    });
  }
}
