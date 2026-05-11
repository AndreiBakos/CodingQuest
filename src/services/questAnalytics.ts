import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { firestore } from '../config/firebase';

const QUEST_ANALYTICS_COLLECTION = 'questAnalytics';

type QuestAnalyticsEvent = {
  type: 'started' | 'step_failed' | 'completed' | 'abandoned';
  questId: string;
  stepId?: string;
  attemptCount?: number;
  durationMs?: number;
  userId?: string | null;
  createdAt?: ReturnType<typeof serverTimestamp>;
};

async function logQuestEvent(payload: QuestAnalyticsEvent): Promise<void> {
  try {
    await addDoc(collection(firestore, QUEST_ANALYTICS_COLLECTION), {
      ...payload,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Failed to log quest analytics event', error);
  }
}

export async function logQuestStarted(questId: string, userId?: string | null): Promise<void> {
  await logQuestEvent({ type: 'started', questId, userId: userId ?? null });
}

export async function logQuestStepFailed(
  questId: string,
  stepId: string,
  attemptCount: number,
  userId?: string | null,
): Promise<void> {
  await logQuestEvent({ type: 'step_failed', questId, stepId, attemptCount, userId: userId ?? null });
}

export async function logQuestCompleted(
  questId: string,
  totalAttempts: number,
  durationMs: number,
  userId?: string | null,
): Promise<void> {
  await logQuestEvent({
    type: 'completed',
    questId,
    attemptCount: totalAttempts,
    durationMs,
    userId: userId ?? null,
  });
}

export async function logQuestAbandoned(
  questId: string,
  lastStepId: string | null,
  userId?: string | null,
): Promise<void> {
  await logQuestEvent({ type: 'abandoned', questId, stepId: lastStepId ?? undefined, userId: userId ?? null });
}
