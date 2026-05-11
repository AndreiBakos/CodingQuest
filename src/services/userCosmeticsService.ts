import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { fetchCosmeticById } from './cosmeticsService';
import { CosmeticType, UserCosmeticsState } from '../types/models';

const USERS_COLLECTION = 'users';

const DEFAULT_COSMETICS_STATE: UserCosmeticsState = {
  ownedCosmeticIds: [],
  equipped: { badgeId: null, borderId: null, mascotSkinId: null, consoleThemeId: null },
};

const equippedKeyForType = (type: CosmeticType) => {
  if (type === 'badge') return 'badgeId';
  if (type === 'border') return 'borderId';
  if (type === 'mascotSkin') return 'mascotSkinId';
  if (type === 'consoleTheme') return 'consoleThemeId';
  return null;
};

const normalizeCosmeticsState = (data: any): UserCosmeticsState => {
  const owned = Array.isArray(data?.ownedCosmeticIds)
    ? data.ownedCosmeticIds.filter((id: any) => typeof id === 'string')
    : [];
  const equipped = {
    badgeId: data?.equipped?.badgeId ?? null,
    borderId: data?.equipped?.borderId ?? null,
    mascotSkinId: data?.equipped?.mascotSkinId ?? null,
    consoleThemeId: data?.equipped?.consoleThemeId ?? null,
  };
  return { ownedCosmeticIds: owned, equipped };
};

export const ensureUserCosmeticsState = async (userId: string): Promise<UserCosmeticsState> => {
  if (!userId) {
    throw new Error('Missing user id');
  }

  const userRef = doc(firestore, USERS_COLLECTION, userId);
  return runTransaction(firestore, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) {
      tx.set(userRef, {
        ...DEFAULT_COSMETICS_STATE,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      return DEFAULT_COSMETICS_STATE;
    }
    const state = normalizeCosmeticsState(snap.data());
    tx.set(userRef, { ownedCosmeticIds: state.ownedCosmeticIds, equipped: state.equipped }, { merge: true });
    return state;
  });
};

export const fetchUserCosmetics = async (userId: string): Promise<UserCosmeticsState> => {
  if (!userId) {
    return DEFAULT_COSMETICS_STATE;
  }
  const userRef = doc(firestore, USERS_COLLECTION, userId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) {
    return DEFAULT_COSMETICS_STATE;
  }
  return normalizeCosmeticsState(snap.data());
};

export const grantCosmetic = async (userId: string, cosmeticId: string): Promise<UserCosmeticsState> => {
  const cosmetic = await fetchCosmeticById(cosmeticId);
  if (!cosmetic) {
    throw new Error('Cosmetic not found in catalog');
  }
  if (!userId) {
    throw new Error('Missing user id');
  }

  const userRef = doc(firestore, USERS_COLLECTION, userId);
  return runTransaction(firestore, async (tx) => {
    const snap = await tx.get(userRef);
    const baseState = snap.exists() ? normalizeCosmeticsState(snap.data()) : { ...DEFAULT_COSMETICS_STATE };
    const state = { ...baseState, ownedCosmeticIds: [...baseState.ownedCosmeticIds] };
    if (!state.ownedCosmeticIds.includes(cosmeticId)) {
      state.ownedCosmeticIds.push(cosmeticId);
    }
    tx.set(
      userRef,
      {
        ownedCosmeticIds: state.ownedCosmeticIds,
        equipped: state.equipped,
        lastCosmeticUpdate: serverTimestamp(),
      },
      { merge: true },
    );
    return state;
  });
};

export const equipCosmetic = async (userId: string, cosmeticId: string): Promise<UserCosmeticsState> => {
  const cosmetic = await fetchCosmeticById(cosmeticId);
  if (!cosmetic) {
    throw new Error('Cosmetic not found in catalog');
  }
  if (!userId) {
    throw new Error('Missing user id');
  }

  const userRef = doc(firestore, USERS_COLLECTION, userId);
  return runTransaction(firestore, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) throw new Error('User profile not found');

    const state = normalizeCosmeticsState(snap.data());
    if (!state.ownedCosmeticIds.includes(cosmeticId)) {
      throw new Error('Cosmetic not owned');
    }

    const key = equippedKeyForType(cosmetic.type);
    if (key) {
      (state.equipped as any)[key] = cosmeticId;
    }

    tx.set(userRef, { equipped: state.equipped, lastCosmeticUpdate: serverTimestamp() }, { merge: true });
    return state;
  });
};

export const unequipType = async (
  userId: string,
  type: CosmeticType,
): Promise<UserCosmeticsState> => {
  if (!userId) {
    throw new Error('Missing user id');
  }
  const key = equippedKeyForType(type);
  if (!key) {
    throw new Error('Unsupported cosmetic type');
  }

  const userRef = doc(firestore, USERS_COLLECTION, userId);
  return runTransaction(firestore, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) throw new Error('User profile not found');
    const state = normalizeCosmeticsState(snap.data());
    (state.equipped as any)[key] = null;
    tx.set(userRef, { equipped: state.equipped, lastCosmeticUpdate: serverTimestamp() }, { merge: true });
    return state;
  });
};
