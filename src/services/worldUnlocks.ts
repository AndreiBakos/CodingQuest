import AsyncStorage from '@react-native-async-storage/async-storage';
import { arrayUnion, doc, getDoc, setDoc } from 'firebase/firestore';
import { firestore } from '../config/firebase';

const LOCAL_KEY = 'cq_seen_world_unlocks';
const LOCAL_UNLOCKED_KEY = 'cq_unlocked_world_ids';
const LOCAL_PENDING_KEY = 'cq_pending_world_unlock';
const LOCAL_DISMISSED_KEY = 'cq_dismissed_world_unlocks';

type UnlockSets = { unlocked: Set<string>; shown: Set<string> };

const readLocalSet = async (key: string): Promise<Set<string>> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set<string>(parsed.filter((id) => typeof id === 'string'));
  } catch {
    return new Set<string>();
  }
};

const writeLocalSet = async (key: string, ids: Set<string>) => {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(Array.from(ids)));
  } catch (error) {
    console.error(`Failed to persist local unlock set for ${key}`, error);
  }
};

const readLocalCelebrations = () => readLocalSet(LOCAL_KEY);
const writeLocalCelebrations = (ids: Set<string>) => writeLocalSet(LOCAL_KEY, ids);

const readDismissed = () => readLocalSet(LOCAL_DISMISSED_KEY);
const writeDismissed = (ids: Set<string>) => writeLocalSet(LOCAL_DISMISSED_KEY, ids);

const readRemoteUnlockState = async (userId: string): Promise<UnlockSets> => {
  const unlocked = new Set<string>();
  const shown = new Set<string>();

  try {
    const userRef = doc(firestore, 'users', userId);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      const unlockedIds: any[] = Array.isArray(data?.unlockedWorldIds) ? data.unlockedWorldIds : [];
      const shownIds: any[] = Array.isArray(data?.unlockShownWorldIds) ? data.unlockShownWorldIds : [];
      unlockedIds.forEach((id) => unlocked.add(String(id)));
      shownIds.forEach((id) => shown.add(String(id)));
    }
  } catch (error) {
    console.error('Failed to read remote unlock state', error);
  }

  // Merge legacy seenWorldIds to avoid regressions.
  try {
    const legacyRef = doc(firestore, 'userWorldUnlocks', userId);
    const legacySnap = await getDoc(legacyRef);
    if (legacySnap.exists()) {
      const data = legacySnap.data();
      const seen: any[] = Array.isArray(data?.seenWorldIds) ? data.seenWorldIds : [];
      seen.forEach((id) => shown.add(String(id)));
    }
  } catch (error) {
    console.error('Failed to read legacy world unlock receipts', error);
  }

  return { unlocked, shown };
};

const writeRemoteUnlockState = async (
  userId: string,
  unlocked: Set<string>,
  shown: Set<string>,
): Promise<void> => {
  try {
    const userRef = doc(firestore, 'users', userId);
    await setDoc(
      userRef,
      {
        unlockedWorldIds: Array.from(unlocked),
        unlockShownWorldIds: Array.from(shown),
      },
      { merge: true },
    );

    // Keep legacy doc in sync for backward compatibility.
    const legacyRef = doc(firestore, 'userWorldUnlocks', userId);
    await setDoc(
      legacyRef,
      { seenWorldIds: Array.from(shown), uid: userId },
      { merge: true },
    );
  } catch (error) {
    console.error('Failed to persist remote unlock state', error);
  }
};

export const getUnlockState = async (
  userId?: string | null,
): Promise<UnlockSets> => {
  const [localShown, localUnlocked] = await Promise.all([
    readLocalCelebrations(),
    readLocalSet(LOCAL_UNLOCKED_KEY),
  ]);

  if (!userId) {
    return { unlocked: localUnlocked, shown: localShown };
  }

  const remote = await readRemoteUnlockState(userId);
  remote.unlocked.forEach((id) => localUnlocked.add(id));
  remote.shown.forEach((id) => localShown.add(id));

  await Promise.all([
    writeLocalCelebrations(localShown),
    writeLocalSet(LOCAL_UNLOCKED_KEY, localUnlocked),
  ]);

  return { unlocked: localUnlocked, shown: localShown };
};

export const persistUnlockState = async (
  unlocked: Set<string>,
  shown: Set<string>,
  userId?: string | null,
): Promise<void> => {
  await Promise.all([
    writeLocalCelebrations(shown),
    writeLocalSet(LOCAL_UNLOCKED_KEY, unlocked),
  ]);

  if (userId) {
    await writeRemoteUnlockState(userId, unlocked, shown);
  }
};

export const markWorldUnlocked = async (
  worldId: string,
  userId?: string | null,
): Promise<void> => {
  const state = await getUnlockState(userId);
  state.unlocked.add(worldId);
  await persistUnlockState(state.unlocked, state.shown, userId);
};

export const setPendingWorldUnlock = async (worldId: string | null): Promise<void> => {
  try {
    if (!worldId) {
      await AsyncStorage.removeItem(LOCAL_PENDING_KEY);
      return;
    }
    await AsyncStorage.setItem(LOCAL_PENDING_KEY, worldId);
  } catch (error) {
    console.error('Failed to persist pending world unlock', error);
  }
};

export const getPendingWorldUnlock = async (): Promise<string | null> => {
  try {
    const val = await AsyncStorage.getItem(LOCAL_PENDING_KEY);
    return val || null;
  } catch (error) {
    console.error('Failed to read pending world unlock', error);
    return null;
  }
};

export const getDismissedWorldUnlocks = async (): Promise<Set<string>> => {
  return readDismissed();
};

export const markWorldUnlockDismissed = async (worldId: string): Promise<void> => {
  const dismissed = await readDismissed();
  dismissed.add(worldId);
  await writeDismissed(dismissed);
};

export const getCelebratedUnlocks = async (
  userId?: string | null,
): Promise<Set<string>> => {
  const state = await getUnlockState(userId);
  return state.shown;
};

export const markWorldUnlockCelebrated = async (
  worldId: string,
  userId?: string | null,
): Promise<void> => {
  try {
    const state = await getUnlockState(userId);
    state.shown.add(worldId);
    state.unlocked.add(worldId);
    await persistUnlockState(state.unlocked, state.shown, userId);
  } catch (error) {
    console.error('Failed to cache unlock celebration locally', error);
  }

  if (!userId) return;

  try {
    const ref = doc(firestore, 'userWorldUnlocks', userId);
    await setDoc(
      ref,
      { seenWorldIds: arrayUnion(worldId), uid: userId },
      { merge: true },
    );
  } catch (error) {
    console.error('Failed to persist unlock celebration', error);
  }
};
