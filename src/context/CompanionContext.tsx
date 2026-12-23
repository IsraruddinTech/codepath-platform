import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  CompanionFullData,
  CapybaraProfile,
  CoinWallet,
  AccessoryItem,
  AccessorySlot,
  CoinTransaction,
} from '../types';
import { useAuth } from './AuthContext';
import { api } from '../lib/api-client';

const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface CompanionProfileUpdateResult {
  success: boolean;
  error?: string;
  profile?: CapybaraProfile;
}

export interface CompanionContextType {
  companionData: CompanionFullData | null;
  profile: CapybaraProfile | null;
  wallet: CoinWallet | null;
  equipped: Record<AccessorySlot, AccessoryItem | null> | null;
  inventory: AccessoryItem[];
  catalog: AccessoryItem[];
  recentTransactions: CoinTransaction[];
  isLoading: boolean;
  refreshCompanion: () => Promise<void>;
  equipAccessory: (accessoryId: string) => Promise<boolean>;
  unequipAccessory: (slot: AccessorySlot) => Promise<boolean>;
  unequipAll: () => Promise<boolean>;
  resetAppearance: () => Promise<boolean>;
  updateProfile: (updates: {
    name?: string;
    defaultExpression?: string;
    animationPreference?: 'active' | 'minimal' | 'reduced' | 'none';
    appearanceSettings?: any;
    furColor?: string;
    skinId?: string;
  }) => Promise<CompanionProfileUpdateResult>;
  buyAccessory: (accessoryId: string) => Promise<{ success: boolean; error?: string; item?: AccessoryItem }>;
}

const CompanionContext = createContext<CompanionContextType | undefined>(undefined);

export function CompanionProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [companionData, setCompanionData] = useState<CompanionFullData | null>(null);
  const [catalog, setCatalog] = useState<AccessoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const reqSeqRef = useRef(0);

  const refreshCompanion = useCallback(async () => {
    const reqId = ++reqSeqRef.current;
    if (!user) {
      setCompanionData(null);
      setCatalog([]);
      setIsLoading(false);
      return;
    }

    try {
      const [compRes, catRes] = await Promise.all([
        api.getCompanionData().catch(() => null),
        api.getShopCatalog().catch(() => ({ catalog: [] })),
      ]);

      if (reqSeqRef.current !== reqId) return;

      if (compRes) {
        setCompanionData(compRes);
      }
      if (catRes?.catalog) {
        setCatalog(catRes.catalog);
      }
    } catch (err) {
      if (reqSeqRef.current !== reqId) return;
      console.error('Error loading companion data:', err);
    } finally {
      if (reqSeqRef.current === reqId) {
        setIsLoading(false);
      }
    }
  }, [user]);

  // Sync companion data whenever logged in user changes (clear immediately to prevent cross-account flash)
  useEffect(() => {
    setCompanionData(null);
    setCatalog([]);
    setIsLoading(true);
    refreshCompanion();
  }, [user?.id, refreshCompanion]);

  // Listen to custom coin and companion events across the app
  useEffect(() => {
    const handleCoinsUpdated = (e: Event) => {
      const custom = e as CustomEvent<{ balance?: number }>;
      if (typeof custom.detail?.balance === 'number') {
        setCompanionData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            wallet: {
              ...prev.wallet,
              balance: custom.detail.balance!,
            },
          };
        });
      } else {
        refreshCompanion();
      }
    };

    const handleCompanionUpdated = (e: Event) => {
      const custom = e as CustomEvent<{
        equipped?: Record<AccessorySlot, AccessoryItem | null>;
        profile?: CapybaraProfile;
      }>;
      if (custom.detail) {
        setCompanionData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ...(custom.detail.equipped && { equipped: custom.detail.equipped }),
            ...(custom.detail.profile && { profile: custom.detail.profile }),
          };
        });
      }
    };

    window.addEventListener('codepath:coins-updated', handleCoinsUpdated);
    window.addEventListener('codepath:companion-updated', handleCompanionUpdated);

    return () => {
      window.removeEventListener('codepath:coins-updated', handleCoinsUpdated);
      window.removeEventListener('codepath:companion-updated', handleCompanionUpdated);
    };
  }, [refreshCompanion]);

  // Equip accessory with slot-accurate state update and cross-app broadcast
  const equipAccessory = useCallback(
    async (accessoryId: string): Promise<boolean> => {
      try {
        const res = await api.equipAccessory(accessoryId);
        setCatalog((prevCat) =>
          prevCat.map((cat) => ({
            ...cat,
            isEquipped: res.equipped[cat.slot]?.id === cat.id,
          }))
        );

        setCompanionData((prev) => {
          if (!prev) return prev;
          const updatedInventory = prev.inventory.map((inv) => ({
            ...inv,
            isEquipped: res.equipped[inv.slot]?.id === inv.id,
          }));

          return {
            ...prev,
            equipped: res.equipped,
            profile: res.profile,
            inventory: updatedInventory,
          };
        });

        window.dispatchEvent(
          new CustomEvent('codepath:companion-updated', {
            detail: { equipped: res.equipped, profile: res.profile },
          })
        );
        return true;
      } catch (err) {
        console.error('Failed to equip accessory:', err);
        return false;
      }
    },
    []
  );

  // Unequip accessory slot with immediate state update
  const unequipAccessory = useCallback(
    async (slot: AccessorySlot): Promise<boolean> => {
      try {
        const res = await api.unequipAccessory(slot);
        setCatalog((prevCat) =>
          prevCat.map((cat) => (cat.slot === slot ? { ...cat, isEquipped: false } : cat))
        );

        setCompanionData((prev) => {
          if (!prev) return prev;
          const updatedInventory = prev.inventory.map((inv) =>
            inv.slot === slot ? { ...inv, isEquipped: false } : inv
          );

          return {
            ...prev,
            equipped: res.equipped,
            profile: res.profile,
            inventory: updatedInventory,
          };
        });

        window.dispatchEvent(
          new CustomEvent('codepath:companion-updated', {
            detail: { equipped: res.equipped, profile: res.profile },
          })
        );
        return true;
      } catch (err) {
        console.error('Failed to unequip accessory:', err);
        return false;
      }
    },
    []
  );

  // Unequip all accessories back to default classic capybara
  const unequipAll = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.unequipAllAccessories();
      setCatalog((prevCat) => prevCat.map((cat) => ({ ...cat, isEquipped: false })));

      setCompanionData((prev) => {
        if (!prev) return prev;
        const updatedInventory = prev.inventory.map((inv) => ({ ...inv, isEquipped: false }));

        return {
          ...prev,
          equipped: res.equipped,
          profile: res.profile,
          inventory: updatedInventory,
        };
      });

      window.dispatchEvent(
        new CustomEvent('codepath:companion-updated', {
          detail: { equipped: res.equipped, profile: res.profile },
        })
      );
      return true;
    } catch (err) {
      console.error('Failed to unequip all accessories:', err);
      return false;
    }
  }, []);

  // Reset appearance back to baseline natural brown
  const resetAppearance = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.resetCapybaraAppearance();
      setCatalog((prevCat) => prevCat.map((cat) => ({ ...cat, isEquipped: false })));
      setCompanionData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          profile: res.profile,
          equipped: res.equipped,
          inventory: prev.inventory.map((inv) => ({ ...inv, isEquipped: false })),
        };
      });

      window.dispatchEvent(
        new CustomEvent('codepath:companion-updated', {
          detail: { equipped: res.equipped, profile: res.profile },
        })
      );
      return true;
    } catch (err) {
      console.error('Failed to reset appearance:', err);
      return false;
    }
  }, []);

  // Update profile metadata (name, expression, animation, skin/appearance)
  const updateProfile = useCallback(
    async (updates: {
      name?: string;
      defaultExpression?: string;
      animationPreference?: 'active' | 'minimal' | 'reduced' | 'none';
      appearanceSettings?: any;
      furColor?: string;
      skinId?: string;
    }): Promise<CompanionProfileUpdateResult> => {
      try {
        let appearanceSettings = updates.appearanceSettings;
        if (!appearanceSettings) {
          const skinOrColor = updates.skinId ?? updates.furColor;
          if (skinOrColor) {
            appearanceSettings = HEX_COLOR_REGEX.test(skinOrColor)
              ? { furColor: skinOrColor }
              : { skinId: skinOrColor };
          }
        }

        const payload: {
          name?: string;
          defaultExpression?: string;
          animationPreference?: string;
          appearanceSettings?: any;
        } = {};

        if (updates.name !== undefined) payload.name = updates.name;
        if (updates.defaultExpression !== undefined) {
          payload.defaultExpression = updates.defaultExpression;
        }
        if (updates.animationPreference !== undefined) {
          payload.animationPreference = updates.animationPreference;
        }
        if (appearanceSettings !== undefined) {
          payload.appearanceSettings = appearanceSettings;
        }

        const res = await api.updateCompanionProfile(payload);

        if (res.equipped) {
          setCatalog((prevCat) =>
            prevCat.map((cat) => ({
              ...cat,
              isEquipped: res.equipped![cat.slot]?.id === cat.id,
            }))
          );
        }

        setCompanionData((prev) => {
          if (!prev) return prev;
          const nextEquipped = res.equipped ?? prev.equipped;
          return {
            ...prev,
            profile: res.profile,
            equipped: nextEquipped,
            inventory: res.equipped
              ? prev.inventory.map((inv) => ({
                  ...inv,
                  isEquipped: res.equipped![inv.slot]?.id === inv.id,
                }))
              : prev.inventory,
          };
        });

        window.dispatchEvent(
          new CustomEvent('codepath:companion-updated', {
            detail: {
              profile: res.profile,
              ...(res.equipped ? { equipped: res.equipped } : {}),
            },
          })
        );
        return { success: true, profile: res.profile };
      } catch (err: any) {
        console.error('Failed to update profile:', err);
        return {
          success: false,
          error: err?.message || 'Gagal memperbarui profil companion.',
        };
      }
    },
    []
  );

  // Buy accessory using coins without equipping automatically
  const buyAccessory = useCallback(
    async (accessoryId: string): Promise<{ success: boolean; error?: string; item?: AccessoryItem }> => {
      try {
        const res = await api.buyAccessory(accessoryId);
        await refreshCompanion();
        return { success: true, item: res.accessory };
      } catch (err: any) {
        return { success: false, error: err.message || 'Gagal membeli aksesoris.' };
      }
    },
    [refreshCompanion]
  );

  return (
    <CompanionContext.Provider
      value={{
        companionData,
        profile: companionData?.profile || null,
        wallet: companionData?.wallet || null,
        equipped: companionData?.equipped || null,
        inventory: companionData?.inventory || [],
        catalog,
        recentTransactions: companionData?.recentTransactions || [],
        isLoading,
        refreshCompanion,
        equipAccessory,
        unequipAccessory,
        unequipAll,
        resetAppearance,
        updateProfile,
        buyAccessory,
      }}
    >
      {children}
    </CompanionContext.Provider>
  );
}

/**
 * Standard hook for views that require companion features
 */
export function useCompanion(): CompanionContextType {
  const context = useContext(CompanionContext);
  if (!context) {
    throw new Error('useCompanion must be used within a CompanionProvider');
  }
  return context;
}

/**
 * Safe optional hook for shared components like CapybaraMascot
 * that might also render in preview contexts without a CompanionProvider
 */
export function useOptionalCompanion(): CompanionContextType | null {
  return useContext(CompanionContext) || null;
}
