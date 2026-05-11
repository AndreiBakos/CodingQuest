import { getLocalDateKey } from '../utils/dateKeys';
import { updateStreakForActivity } from './streakService';

export const markDailyActivity = async (
  userId?: string | null,
): Promise<{ streakCount: number; bestStreakCount: number; changed: boolean } | null> => {
  if (!userId) return null;

  try {
    return await updateStreakForActivity(userId, getLocalDateKey());
  } catch (error) {
    console.error('Failed to update daily streak', error);
    return null;
  }
};
