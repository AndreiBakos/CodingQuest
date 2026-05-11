import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';

import { getCosmetic, getCosmetics } from '../config/cosmeticsCatalog';
import { useAuth } from '../services/AuthContext';
import { fetchCosmeticsCatalog } from '../services/cosmeticsService';
import {
  ensureUserCosmeticsState,
  equipCosmetic,
  fetchUserCosmetics,
  unequipType as unequipCosmeticType,
} from '../services/userCosmeticsService';
import { Cosmetic, CosmeticType, UserCosmeticsState } from '../types/models';

type EquippedCosmetics = {
  badge?: Cosmetic;
  border?: Cosmetic;
  mascotSkin?: Cosmetic;
  consoleTheme?: Cosmetic;
};

type CosmeticsContextValue = {
  ownedCosmeticIds: string[];
  equipped: UserCosmeticsState['equipped'];
  resolvedEquippedCosmetics: EquippedCosmetics;
  catalog: Cosmetic[];
  catalogLoading: boolean;
  refreshCatalog: () => Promise<Cosmetic[]>;
  getCosmeticById: (id: string) => Cosmetic | undefined;
  loading: boolean;
  refreshCosmetics: () => Promise<UserCosmeticsState>;
  equipCosmeticId: (cosmeticId: string) => Promise<void>;
  unequipType: (type: CosmeticType) => Promise<void>;
  equip: (cosmeticId: string) => Promise<void>;
  unequip: (type: CosmeticType) => Promise<void>;
};

const DEFAULT_STATE: UserCosmeticsState = {
  ownedCosmeticIds: [],
  equipped: { badgeId: null, borderId: null, mascotSkinId: null, consoleThemeId: null },
};

export const getEquippedCosmetics = (
  equipped: UserCosmeticsState['equipped'],
  resolveCosmetic: (id: string) => Cosmetic | undefined = getCosmetic,
): EquippedCosmetics => ({
  badge: equipped?.badgeId ? resolveCosmetic(equipped.badgeId) : undefined,
  border: equipped?.borderId ? resolveCosmetic(equipped.borderId) : undefined,
  mascotSkin: equipped?.mascotSkinId ? resolveCosmetic(equipped.mascotSkinId) : undefined,
  consoleTheme: equipped?.consoleThemeId ? resolveCosmetic(equipped.consoleThemeId) : undefined,
});

const getEquippedKey = (type: CosmeticType) => {
  if (type === 'badge') return 'badgeId';
  if (type === 'border') return 'borderId';
  if (type === 'mascotSkin') return 'mascotSkinId';
  if (type === 'consoleTheme') return 'consoleThemeId';
  return null;
};

const CosmeticsContext = createContext<CosmeticsContextValue | undefined>(undefined);

export const CosmeticsProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const userId = user?.uid ?? null;
  const [state, setState] = useState<UserCosmeticsState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(false);
  const [catalog, setCatalog] = useState<Cosmetic[]>(getCosmetics());
  const [catalogLoading, setCatalogLoading] = useState(false);
  const isMounted = useRef(true);

  useEffect(() => {
    return () => {
      isMounted.current = false;
    };
  }, []);

  const refreshCosmetics = useCallback(async () => {
    if (!userId) {
      if (isMounted.current) {
        setState(DEFAULT_STATE);
      }
      return DEFAULT_STATE;
    }

    setLoading(true);
    try {
      await ensureUserCosmeticsState(userId);
      const next = await fetchUserCosmetics(userId);
      if (isMounted.current) {
        setState(next);
      }
      return next;
    } catch (error) {
      console.error('Failed to refresh cosmetics', error);
      if (isMounted.current) {
        setState(DEFAULT_STATE);
      }
      return DEFAULT_STATE;
    } finally {
      if (isMounted.current) {
        setLoading(false);
      }
    }
  }, [userId]);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const items = await fetchCosmeticsCatalog();
      if (isMounted.current) {
        setCatalog(items);
      }
      return items;
    } catch (error) {
      console.error('Failed to refresh cosmetics catalog', error);
      return getCosmetics();
    } finally {
      if (isMounted.current) {
        setCatalogLoading(false);
      }
    }
  }, []);

  const equipCosmeticId = useCallback(
    async (cosmeticId: string) => {
      if (!userId) return;
      const cosmetic = getCosmetic(cosmeticId);
      const key = cosmetic ? getEquippedKey(cosmetic.type) : null;
      if (!cosmetic || !key) return;

      setState((prev) => ({
        ...prev,
        equipped: { ...prev.equipped, [key]: cosmeticId },
      }));

      try {
        await equipCosmetic(userId, cosmeticId);
        void refreshCosmetics();
      } catch (error) {
        console.error('Failed to equip cosmetic', error);
        await refreshCosmetics();
      }
    },
    [userId, refreshCosmetics],
  );

  const unequipType = useCallback(
    async (type: CosmeticType) => {
      if (!userId) return;
      const key = getEquippedKey(type);
      if (!key) return;

      setState((prev) => ({
        ...prev,
        equipped: { ...prev.equipped, [key]: null },
      }));

      try {
        await unequipCosmeticType(userId, type);
        void refreshCosmetics();
      } catch (error) {
        console.error('Failed to unequip cosmetic', error);
        await refreshCosmetics();
      }
    },
    [userId, refreshCosmetics],
  );

  useEffect(() => {
    void refreshCosmetics();
  }, [refreshCosmetics]);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void refreshCosmetics();
        void refreshCatalog();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppState);
    return () => subscription.remove();
  }, [refreshCatalog, refreshCosmetics]);

  const catalogById = useMemo(
    () => new Map(catalog.map((item) => [item.id, item])),
    [catalog],
  );
  const getCosmeticById = useCallback(
    (id: string) => catalogById.get(id) ?? getCosmetic(id),
    [catalogById],
  );

  const value = useMemo<CosmeticsContextValue>(
    () => ({
      ownedCosmeticIds: state.ownedCosmeticIds,
      equipped: state.equipped,
      resolvedEquippedCosmetics: getEquippedCosmetics(state.equipped, getCosmeticById),
      catalog,
      catalogLoading,
      refreshCatalog,
      getCosmeticById,
      loading,
      refreshCosmetics,
      equipCosmeticId,
      unequipType,
      equip: equipCosmeticId,
      unequip: unequipType,
    }),
    [
      state.equipped,
      state.ownedCosmeticIds,
      catalog,
      catalogLoading,
      refreshCatalog,
      getCosmeticById,
      loading,
      refreshCosmetics,
      equipCosmeticId,
      unequipType,
    ],
  );

  return <CosmeticsContext.Provider value={value}>{children}</CosmeticsContext.Provider>;
};

export const useCosmetics = (): CosmeticsContextValue => {
  const ctx = useContext(CosmeticsContext);
  if (!ctx) {
    throw new Error('useCosmetics must be used within CosmeticsProvider');
  }
  return ctx;
};
