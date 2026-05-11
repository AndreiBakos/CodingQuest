import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { QUEST_SEED_DATA } from '../config/questData';
import { normalizeQuestSteps } from './stepNormalization';
import { GuidedQuest, QuestProgress } from '../types/models';

const QUEST_COLLECTION = 'quests';
const QUEST_PROGRESS_COLLECTION = 'questProgress';

/**
 * Resolves published content from Firestore document data.
 * Priority:
 * 1. If publishedSnapshot exists, use it (even if status is "draft") - shows last published version
 * 2. If status is "published", use current data
 * 3. Fallback to draft content if no published content exists (for development/testing)
 * 4. Otherwise, return null (archived content)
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
  // This allows draft content to be visible when no published version exists yet
  if (typeof data.status === 'string' && data.status.toLowerCase() === 'draft') {
    return data;
  }
  
  // Priority 4: If status is missing or unknown, still return the data (fallback for compatibility)
  // This handles cases where content exists but status field is not set
  return data;
};

const normalizeQuestDifficulty = (value?: string): GuidedQuest['difficulty'] => {
  if (value === 'beginner' || value === 'intermediate' || value === 'advanced') return value;
  if (value === 'easy') return 'beginner';
  if (value === 'medium') return 'intermediate';
  if (value === 'hard') return 'advanced';
  return 'beginner';
};

const normalizeMissionOrder = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeRewards = (value: any): GuidedQuest['rewards'] => ({
  xp: typeof value?.xp === 'number' ? value.xp : 0,
  coins: typeof value?.coins === 'number' ? value.coins : 0,
  badgeId: typeof value?.badgeId === 'string' ? value.badgeId : null,
});

const toDate = (value: any): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
};

const mapQuestDoc = (id: string, data: any): GuidedQuest => {
  const updatedAt = toDate(data.updatedAt);
  const worldId = typeof data.worldId === 'string' ? data.worldId : '';
  const missionOrder = normalizeMissionOrder(data.missionOrder);
  const mode = data.mode === 'classic' ? 'classic' : 'guided_steps';
  return {
    id,
    title: data.title ?? 'Untitled quest',
    description: data.description ?? '',
    difficulty: normalizeQuestDifficulty(data.difficulty),
    initialCode: data.initialCode ?? '',
    milestones: Array.isArray(data.milestones) ? data.milestones : [],
    testCases: Array.isArray(data.testCases) ? data.testCases : [],
    rewards: normalizeRewards(data.rewards),
    mode,
    longDescription: data.longDescription ?? '',
    steps: normalizeQuestSteps(data.steps ?? [], id),
    finalFunctionName: data.finalFunctionName ?? '',
    updatedAt,
    worldId,
    missionOrder,
  };
};

const sortQuests = (quests: GuidedQuest[]) =>
  [...quests].sort((a, b) => {
    const aHasOrder = Number.isFinite(a.missionOrder);
    const bHasOrder = Number.isFinite(b.missionOrder);
    if (aHasOrder && bHasOrder && a.missionOrder !== b.missionOrder) {
      return (a.missionOrder ?? 0) - (b.missionOrder ?? 0);
    }
    if (aHasOrder !== bHasOrder) {
      return aHasOrder ? -1 : 1;
    }
    const aUpdated = (a as GuidedQuest & { updatedAt?: Date | null }).updatedAt?.getTime?.() ?? 0;
    const bUpdated = (b as GuidedQuest & { updatedAt?: Date | null }).updatedAt?.getTime?.() ?? 0;
    if (aUpdated !== bUpdated) return bUpdated - aUpdated;
    return (a.title ?? '').localeCompare(b.title ?? '');
  });

const collectionHasDocs = async (): Promise<boolean> => {
  const snap = await getDocs(query(collection(firestore, QUEST_COLLECTION), limit(1)));
  return !snap.empty;
};

export async function fetchAllQuests(): Promise<GuidedQuest[]> {
  const snap = await getDocs(collection(firestore, QUEST_COLLECTION));
  if (snap.empty) {
    console.warn('No quests found in Firestore; using seed data.');
    return QUEST_SEED_DATA;
  }
  const quests = snap.docs.flatMap((docSnap) => {
    const data = resolvePublishedContent(docSnap.data());
    if (!data) return [];
    return [mapQuestDoc(docSnap.id, data)];
  });
  return sortQuests(quests);
}

export async function fetchQuestById(id: string): Promise<GuidedQuest | null> {
  const ref = doc(firestore, QUEST_COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const hasDocs = await collectionHasDocs();
    if (!hasDocs) {
      console.warn('No quests found in Firestore; using seed data for quest lookup.');
      return QUEST_SEED_DATA.find((quest) => quest.id === id) ?? null;
    }
    return null;
  }
  const data = resolvePublishedContent(snap.data());
  if (!data) return null;
  return mapQuestDoc(id, data);
}

export async function fetchQuestsByWorldId(worldId: string): Promise<GuidedQuest[]> {
  const questsQuery = query(
    collection(firestore, QUEST_COLLECTION),
    where('worldId', '==', worldId),
  );
  const snap = await getDocs(questsQuery);
  if (snap.empty) {
    const hasDocs = await collectionHasDocs();
    if (!hasDocs) {
      console.warn('No quests found in Firestore; using seed data for world quests.');
      return QUEST_SEED_DATA.filter((quest) => quest.worldId === worldId);
    }
    return [];
  }
  const quests = snap.docs.flatMap((docSnap) => {
    const data = resolvePublishedContent(docSnap.data());
    if (!data) return [];
    return [mapQuestDoc(docSnap.id, data)];
  });
  return sortQuests(quests);
}

export async function getQuestProgress(
  userId: string,
  questId: string,
): Promise<QuestProgress | null> {
  const id = `${userId}_${questId}`;
  const ref = doc(firestore, QUEST_PROGRESS_COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id,
    userId,
    questId,
    completed: data.completed ?? false,
    attempts: data.attempts ?? 0,
    lastAttemptAt: data.lastAttemptAt?.toDate?.() ?? null,
    completedAt: data.completedAt?.toDate?.() ?? null,
    rewardsClaimedAt: data.rewardsClaimedAt?.toDate?.() ?? null,
    cosmeticRewardsClaimedAt: data.cosmeticRewardsClaimedAt?.toDate?.() ?? null,
    lastCode: data.lastCode ?? null,
    completedStepIds: Array.isArray(data.completedStepIds)
      ? data.completedStepIds.filter((entry: any) => typeof entry === 'string')
      : [],
    sessionState: data.sessionState ?? undefined,
  };
}

export async function upsertQuestProgress(
  userId: string,
  questId: string,
  updates: Partial<QuestProgress>,
): Promise<void> {
  const id = `${userId}_${questId}`;
  const ref = doc(firestore, QUEST_PROGRESS_COLLECTION, id);
  const now = new Date();
  const base = {
    id,
    userId,
    questId,
    completed: false,
    attempts: 0,
    lastAttemptAt: now,
    completedAt: null,
    rewardsClaimedAt: null,
  } as QuestProgress;

  const payload: Record<string, any> = {
    ...base,
    ...updates,
    lastAttemptAt: updates.lastAttemptAt ?? now,
  };

  if (updates.lastCode !== undefined) {
    payload.lastCode = updates.lastCode;
  }

  if (updates.completedStepIds !== undefined) {
    payload.completedStepIds = updates.completedStepIds;
  }

  if (updates.sessionState !== undefined) {
    payload.sessionState = updates.sessionState;
  }

  await setDoc(
    ref,
    payload,
    { merge: true },
  );
}
