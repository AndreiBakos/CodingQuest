import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { PuzzleSessionState, UserCosmeticItem, UserPuzzleState, UserSecretOpState } from '../types/models';
import { fetchSignalPuzzleById } from './operationsService';

const USERS_COLLECTION = 'users';
const USER_SECRET_OPS_COLLECTION = 'userSecretOps';
const USER_PUZZLES_COLLECTION = 'userPuzzles';
const USER_COSMETICS_COLLECTION = 'userCosmetics';

const toDate = (value: any): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    return value.toDate();
  }
  return null;
};

const makeSecretOpDocId = (secretOpId: string, userId: string) => `${secretOpId}__${userId}`;
const makePuzzleDocId = (puzzleId: string, userId: string) => `${puzzleId}__${userId}`;
const makeCosmeticDocId = (cosmeticId: string, userId: string) => `${cosmeticId}__${userId}`;

export async function getUserCoins(userId: string): Promise<number> {
  const ref = doc(firestore, USERS_COLLECTION, userId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return 0;
  const data = snap.data();
  return typeof data.coins === 'number' ? data.coins : 0;
}

export async function spendCoins(userId: string, amount: number, reason: string): Promise<boolean> {
  if (!userId) return false;
  if (amount <= 0) return true;

  try {
    const success = await runTransaction(firestore, async (transaction) => {
      const userRef = doc(firestore, USERS_COLLECTION, userId);
      const snap = await transaction.get(userRef);
      if (!snap.exists()) return false;

      const currentCoins = typeof snap.data().coins === 'number' ? snap.data().coins : 0;
      if (currentCoins < amount) return false;

      transaction.set(
        userRef,
        {
          coins: currentCoins - amount,
          lastSpendAt: serverTimestamp(),
          lastSpendReason: reason,
        },
        { merge: true },
      );

      return true;
    });

    return success;
  } catch (error) {
    console.error('Failed to spend coins', error);
    return false;
  }
}

export async function unlockSecretOp(
  userId: string,
  secretOpId: string,
  method: 'coins' | 'puzzle',
): Promise<void> {
  const ref = doc(firestore, USER_SECRET_OPS_COLLECTION, makeSecretOpDocId(secretOpId, userId));
  await setDoc(
    ref,
    {
      userId,
      secretOpId,
      unlockedVia: method,
      unlockedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function getUserSecretOpState(
  userId: string,
  secretOpId: string,
): Promise<UserSecretOpState | null> {
  const ref = doc(firestore, USER_SECRET_OPS_COLLECTION, makeSecretOpDocId(secretOpId, userId));
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    secretOpId,
    unlockedVia: data.unlockedVia ?? 'coins',
    unlockedAt: toDate(data.unlockedAt) ?? new Date(),
  };
}

export async function recordPuzzleAttempt(
  userId: string,
  puzzleId: string,
): Promise<UserPuzzleState> {
  const puzzleRef = doc(firestore, USER_PUZZLES_COLLECTION, makePuzzleDocId(puzzleId, userId));

  const state = await runTransaction(firestore, async (transaction) => {
    const snap = await transaction.get(puzzleRef);
    const data = snap.exists() ? snap.data() : {};
    const attempts = (typeof data.attempts === 'number' ? data.attempts : 0) + 1;
    const hintUsed = Boolean(data.hintUsed);
    const solved = Boolean(data.solved);
    const sessionState = (data.sessionState ?? null) as PuzzleSessionState | null;

    transaction.set(
      puzzleRef,
      {
        userId,
        puzzleId,
        attempts,
        hintUsed,
        solved,
        solvedAt: data.solvedAt ?? null,
        lastAttemptAt: serverTimestamp(),
        sessionState,
      },
      { merge: true },
    );

    return {
      puzzleId,
      attempts,
      hintUsed,
      solved,
      solvedAt: data.solvedAt ?? null,
      sessionState,
    };
  });

  return {
    ...state,
    solvedAt: toDate(state.solvedAt),
  };
}

export async function markPuzzleSolved(userId: string, puzzleId: string): Promise<void> {
  const puzzleRef = doc(firestore, USER_PUZZLES_COLLECTION, makePuzzleDocId(puzzleId, userId));
  await setDoc(
    puzzleRef,
    {
      userId,
      puzzleId,
      solved: true,
      solvedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function getUserPuzzleState(
  userId: string,
  puzzleId: string,
): Promise<UserPuzzleState | null> {
  const ref = doc(firestore, USER_PUZZLES_COLLECTION, makePuzzleDocId(puzzleId, userId));
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    puzzleId,
    attempts: typeof data.attempts === 'number' ? data.attempts : 0,
    hintUsed: Boolean(data.hintUsed),
    solved: Boolean(data.solved),
    solvedAt: toDate(data.solvedAt),
    sessionState: (data.sessionState ?? null) as PuzzleSessionState | null,
  };
}

export async function savePuzzleSessionState(
  userId: string,
  puzzleId: string,
  sessionState: PuzzleSessionState | null,
): Promise<void> {
  const ref = doc(firestore, USER_PUZZLES_COLLECTION, makePuzzleDocId(puzzleId, userId));
  await setDoc(
    ref,
    {
      userId,
      puzzleId,
      sessionState: sessionState ?? null,
    },
    { merge: true },
  );
}

export async function purchasePuzzleHint(userId: string, puzzleId: string): Promise<boolean> {
  const puzzle = await fetchSignalPuzzleById(puzzleId);
  if (!puzzle) return false;

  const hintCost = Math.max(puzzle.hintCostCoins ?? (puzzle as any).hintCost ?? 0, 0);
  try {
    const success = await runTransaction(firestore, async (transaction) => {
      const puzzleRef = doc(firestore, USER_PUZZLES_COLLECTION, makePuzzleDocId(puzzleId, userId));
      const userRef = doc(firestore, USERS_COLLECTION, userId);

      const puzzleSnap = await transaction.get(puzzleRef);
      const puzzleData = puzzleSnap.exists() ? puzzleSnap.data() : {};
      if (puzzleData.hintUsed) return true;

      if (hintCost > 0) {
        const userSnap = await transaction.get(userRef);
        if (!userSnap.exists()) return false;
        const currentCoins = typeof userSnap.data().coins === 'number' ? userSnap.data().coins : 0;
        if (currentCoins < hintCost) return false;

        transaction.set(
          userRef,
          {
            coins: currentCoins - hintCost,
            lastSpendAt: serverTimestamp(),
            lastSpendReason: `puzzle_hint:${puzzleId}`,
          },
          { merge: true },
        );
      }

      transaction.set(
        puzzleRef,
        {
          userId,
          puzzleId,
          attempts: puzzleData.attempts ?? 0,
          hintUsed: true,
          solved: puzzleData.solved ?? false,
          solvedAt: puzzleData.solvedAt ?? null,
          lastHintAt: serverTimestamp(),
        },
        { merge: true },
      );

      return true;
    });

    return success;
  } catch (error) {
    console.error('Failed to use puzzle hint', error);
    return false;
  }
}

export async function grantCosmetic(
  userId: string,
  cosmeticId: string,
  source: 'crate' | 'reward',
): Promise<void> {
  const ref = doc(firestore, USER_COSMETICS_COLLECTION, makeCosmeticDocId(cosmeticId, userId));
  await setDoc(
    ref,
    {
      userId,
      cosmeticId,
      source,
      acquiredAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function getUserCosmetics(userId: string): Promise<UserCosmeticItem[]> {
  const cosmeticsQuery = query(
    collection(firestore, USER_COSMETICS_COLLECTION),
    where('userId', '==', userId),
  );
  const snap = await getDocs(cosmeticsQuery);
  return snap.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      cosmeticId: data.cosmeticId ?? docSnap.id.split('__')[0],
      source: data.source ?? 'crate',
      acquiredAt: toDate(data.acquiredAt) ?? new Date(),
    };
  });
}

export async function hasCosmetic(userId: string, cosmeticId: string): Promise<boolean> {
  const ref = doc(firestore, USER_COSMETICS_COLLECTION, makeCosmeticDocId(cosmeticId, userId));
  const snap = await getDoc(ref);
  if (snap.exists()) return true;

  const cosmeticsQuery = query(
    collection(firestore, USER_COSMETICS_COLLECTION),
    where('userId', '==', userId),
    where('cosmeticId', '==', cosmeticId),
  );
  const matches = await getDocs(cosmeticsQuery);
  return !matches.empty;
}
