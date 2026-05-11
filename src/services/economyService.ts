import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { firestore } from '../config/firebase';

const USERS_COLLECTION = 'users';

type EconomyResult = { success: boolean; balance: number };

const readBalance = async (userId: string): Promise<number> => {
  const ref = doc(firestore, USERS_COLLECTION, userId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return 0;
  const data = snap.data();
  return typeof data.coins === 'number' ? data.coins : 0;
};

export const spendCoins = async (
  userId: string,
  amount: number,
  reason?: string,
): Promise<EconomyResult> => {
  if (!userId) return { success: false, balance: 0 };
  if (amount <= 0) {
    const balance = await readBalance(userId);
    return { success: true, balance };
  }

  const ref = doc(firestore, USERS_COLLECTION, userId);
  try {
    const result = await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { success: false, balance: 0 };
      const current = typeof snap.data().coins === 'number' ? snap.data().coins : 0;
      if (current < amount) {
        return { success: false, balance: current };
      }
      const next = current - amount;
      tx.set(
        ref,
        { coins: next, lastSpendAt: serverTimestamp(), lastSpendReason: reason ?? null },
        { merge: true },
      );
      return { success: true, balance: next };
    });
    return result;
  } catch (error) {
    console.error('Failed to spend coins', error);
    return { success: false, balance: 0 };
  }
};

export const addCoins = async (
  userId: string,
  amount: number,
  reason?: string,
): Promise<EconomyResult> => {
  if (!userId) return { success: false, balance: 0 };
  if (amount === 0) {
    const balance = await readBalance(userId);
    return { success: true, balance };
  }

  const ref = doc(firestore, USERS_COLLECTION, userId);
  try {
    const result = await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists() && typeof snap.data().coins === 'number' ? snap.data().coins : 0;
      const next = Math.max(0, current + amount);
      tx.set(
        ref,
        { coins: next, lastEarnedAt: serverTimestamp(), lastEarnReason: reason ?? null },
        { merge: true },
      );
      return { success: true, balance: next };
    });
    return result;
  } catch (error) {
    console.error('Failed to add coins', error);
    return { success: false, balance: 0 };
  }
};
