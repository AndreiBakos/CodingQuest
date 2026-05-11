import { doc, runTransaction, setDoc } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { getLocalDateKey, getYesterdayLocalDateKey } from '../utils/dateKeys';

type StreakUpdateResult = {
  streakCount: number;
  bestStreakCount: number;
  changed: boolean;
};

const parseDateKey = (dateKey: string): Date => {
  const [year, month, day] = dateKey.split('-').map((part) => parseInt(part, 10));
  return new Date(year, (month ?? 1) - 1, day ?? 1);
};

const defaultFields = {
  currentStreak: 0,
  streakCount: 0,
  bestStreakCount: 0,
  lastActiveDateKey: null as string | null,
  lastDailyModalDateKey: null as string | null,
};

export const ensureStreakFields = async (userId: string): Promise<void> => {
  const userRef = doc(firestore, 'users', userId);
  await setDoc(userRef, defaultFields, { merge: true });
};

export const updateStreakForActivity = async (
  userId: string,
  dateKey: string = getLocalDateKey(),
): Promise<StreakUpdateResult> => {
  const todayKey = dateKey;
  const yesterdayKey = getYesterdayLocalDateKey(parseDateKey(dateKey));

  const userRef = doc(firestore, 'users', userId);

  return runTransaction(firestore, async (transaction) => {
    const snap = await transaction.get(userRef);
    const data = snap.exists() ? snap.data() : {};

    const previousStreak = data.streakCount ?? data.currentStreak ?? 0;
    const previousBest = data.bestStreakCount ?? data.currentStreak ?? 0;
    const lastActiveDateKey = data.lastActiveDateKey ?? null;

    // Already counted today: keep values but ensure defaults exist.
    if (lastActiveDateKey === todayKey) {
      if (!snap.exists()) {
        transaction.set(userRef, { ...defaultFields, streakCount: previousStreak, bestStreakCount: previousBest }, { merge: true });
      }
      return {
        streakCount: previousStreak,
        bestStreakCount: previousBest,
        changed: false,
      };
    }

    let nextStreak = previousStreak;
    let changed = false;

    if (!snap.exists() || !lastActiveDateKey) {
      nextStreak = 1;
      changed = true;
    } else if (lastActiveDateKey === yesterdayKey) {
      nextStreak = previousStreak + 1;
      changed = true;
    } else {
      nextStreak = 1;
      changed = true;
    }

    const nextBest = Math.max(previousBest, nextStreak);

    transaction.set(
      userRef,
      {
        ...defaultFields,
        streakCount: nextStreak,
        bestStreakCount: nextBest,
        currentStreak: nextStreak,
        lastActiveDateKey: todayKey,
      },
      { merge: true },
    );

    return {
      streakCount: nextStreak,
      bestStreakCount: nextBest,
      changed,
    };
  });
};
