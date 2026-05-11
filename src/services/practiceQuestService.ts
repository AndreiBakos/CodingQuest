import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { PracticeQuest, PracticeQuestProgress, PracticeDifficulty } from '../types/models';

const PRACTICE_QUESTS_COLLECTION = 'practiceQuests';
const PRACTICE_QUEST_PROGRESS_COLLECTION = 'practiceQuestProgress';

/**
 * Resolves published content from Firestore document data.
 * Priority:
 * 1. If publishedSnapshot exists, use it (even if status is "draft") - shows last published version
 * 2. If status is "published", use current data
 * 3. Fallback to draft content if no published content exists (for development/testing)
 * 4. If status is missing or unknown, treat as legacy published content
 * 5. Otherwise, return null (don't show unpublished content)
 */
const resolvePublishedContent = (data: any): any | null => {
  if (!data || data.archived === true) return null;
  
  // Priority 1: Use publishedSnapshot if it exists (preserves last published version even when draft)
  if (data.publishedSnapshot && typeof data.publishedSnapshot === 'object' && data.publishedSnapshot !== null) {
    return data.publishedSnapshot;
  }
  
  // Priority 2: Use current data if status is "published"
  if (typeof data.status === 'string' && data.status.toLowerCase() === 'published') {
    return data;
  }
  
  // Priority 3: Fallback to draft content if no published content exists (for development/testing)
  if (typeof data.status === 'string' && data.status.toLowerCase() === 'draft') {
    return data;
  }

  // Priority 4: Legacy support - if status is missing/unknown but data exists, treat as published
  if (!data.status || typeof data.status !== 'string') {
    if (data.title || data.description || Array.isArray(data.steps)) {
      return data;
    }
  }

  // Priority 5: Don't show unpublished content without a snapshot
  return null;
};

const normalizePracticeDifficulty = (value?: string): PracticeDifficulty => {
  if (value === 'beginner' || value === 'intermediate' || value === 'hard') return value;
  if (value === 'easy') return 'beginner';
  if (value === 'medium') return 'intermediate';
  if (value === 'advanced') return 'hard';
  return 'beginner';
};

const difficultyOrder: Record<PracticeDifficulty, number> = {
  beginner: 0,
  intermediate: 1,
  hard: 2,
};

const mapPracticeQuest = (id: string, data: any): PracticeQuest => {
  const rewards = data.rewards ?? { xp: 0, coins: 0 };
  return {
    id,
    title: data.title ?? 'Untitled practice quest',
    description: data.description ?? '',
    difficulty: normalizePracticeDifficulty(data.difficulty),
    topicTags: Array.isArray(data.topicTags) ? data.topicTags : [],
    rewards,
    steps: Array.isArray(data.steps) ? data.steps : [],
  };
};

const sortPracticeQuests = (quests: PracticeQuest[]) =>
  quests.sort((a, b) => {
    const diff = difficultyOrder[a.difficulty] - difficultyOrder[b.difficulty];
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title);
  });

export async function fetchPracticeQuests(): Promise<PracticeQuest[]> {
  const snap = await getDocs(collection(firestore, PRACTICE_QUESTS_COLLECTION));
  const quests = snap.docs.flatMap((docSnap) => {
    const data = resolvePublishedContent(docSnap.data());
    if (!data) return [];
    return [mapPracticeQuest(docSnap.id, data)];
  });
  return sortPracticeQuests(quests);
}

export async function fetchPracticeQuestsByDifficulty(difficulty: PracticeDifficulty): Promise<PracticeQuest[]> {
  const questsQuery = query(
    collection(firestore, PRACTICE_QUESTS_COLLECTION),
    where('difficulty', '==', difficulty),
  );
  const snap = await getDocs(questsQuery);
  const quests = snap.docs.flatMap((docSnap) => {
    const data = resolvePublishedContent(docSnap.data());
    if (!data) return [];
    return [mapPracticeQuest(docSnap.id, data)];
  });
  return quests.sort((a, b) => a.title.localeCompare(b.title));
}

export async function fetchPracticeQuestById(id: string): Promise<PracticeQuest | null> {
  const ref = doc(firestore, PRACTICE_QUESTS_COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = resolvePublishedContent(snap.data());
  if (!data) return null;
  return mapPracticeQuest(id, data);
}

export async function getPracticeQuestProgress(
  userId: string,
  practiceQuestId: string,
): Promise<PracticeQuestProgress | null> {
  const id = `${userId}_${practiceQuestId}`;
  const ref = doc(firestore, PRACTICE_QUEST_PROGRESS_COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id,
    userId,
    practiceQuestId,
    completed: Boolean(data.completed),
    completedAt: data.completedAt?.toDate?.() ?? null,
    rewardsClaimedAt: data.rewardsClaimedAt?.toDate?.() ?? null,
    cosmeticRewardsClaimedAt: data.cosmeticRewardsClaimedAt?.toDate?.() ?? null,
    lastAttemptAt: data.lastAttemptAt?.toDate?.() ?? null,
    attempts: typeof data.attempts === 'number' ? data.attempts : 0,
    lastStepIndex: typeof data.lastStepIndex === 'number' ? data.lastStepIndex : undefined,
    lastCode: typeof data.lastCode === 'string' ? data.lastCode : null,
    completedStepIds: Array.isArray(data.completedStepIds)
      ? data.completedStepIds.filter((entry: any) => typeof entry === 'string')
      : [],
    sessionState: data.sessionState ?? undefined,
  };
}

export async function upsertPracticeQuestProgress(
  userId: string,
  practiceQuestId: string,
  updates: Partial<PracticeQuestProgress>,
): Promise<void> {
  const id = `${userId}_${practiceQuestId}`;
  const ref = doc(firestore, PRACTICE_QUEST_PROGRESS_COLLECTION, id);
  const now = new Date();
  const base: PracticeQuestProgress = {
    id,
    userId,
    practiceQuestId,
    completed: false,
    completedAt: null,
    lastAttemptAt: now,
    attempts: 0,
    lastStepIndex: 0,
    lastCode: null,
    completedStepIds: [],
  };

  const payload: Record<string, any> = {
    ...base,
    ...updates,
    lastAttemptAt: updates.lastAttemptAt ?? now,
  };

  await setDoc(ref, payload, { merge: true });
}
