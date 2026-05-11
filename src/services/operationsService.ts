import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { SIGNAL_PUZZLE_SEED_DATA } from '../config/signalPuzzleData';
import { normalizeQuestSteps } from './stepNormalization';
import {
  MysteryCrate,
  MysteryCrateReward,
  SecretOp,
  SignalPuzzle,
  SignalPuzzleDifficulty,
} from '../types/models';

const SECRET_OPS_COLLECTION = 'secretOps';
const MYSTERY_CRATES_COLLECTION = 'mysteryCrates';
const SIGNAL_PUZZLES_COLLECTION = 'signalPuzzles';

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

const asNumber = (value: any): number => {
  if (typeof value === 'number') return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizePuzzleDifficulty = (value?: string): SignalPuzzleDifficulty => {
  if (value === 'beginner' || value === 'intermediate' || value === 'hard') return value;
  if (value === 'easy') return 'beginner';
  if (value === 'medium') return 'intermediate';
  if (value === 'advanced') return 'hard';
  return 'beginner';
};

const difficultyOrder: Record<SignalPuzzleDifficulty, number> = {
  beginner: 0,
  intermediate: 1,
  hard: 2,
};

const sanitizeRewardPool = (raw: any): MysteryCrateReward[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => ({
      cosmeticId: typeof entry?.cosmeticId === 'string' ? entry.cosmeticId : '',
      weight: asNumber(entry?.weight) || 1,
    }))
    .filter((entry) => entry.cosmeticId);
};

const mapSecretOp = (id: string, data: any): SecretOp => ({
  id,
  title: data.title ?? 'Secret Op',
  description: data.description ?? '',
  costCoins: asNumber(data.costCoins ?? data.cost),
  unlockMethod: (data.unlockMethod as SecretOp['unlockMethod']) ?? 'coins',
  requiredPuzzleId: data.requiredPuzzleId ?? undefined,
  questId: data.questId ?? '',
  order: asNumber(data.order),
  grantsOnUnlock: Array.isArray(data.grantsOnUnlock)
    ? data.grantsOnUnlock.filter((value: any) => typeof value === 'string')
    : undefined,
});

const mapMysteryCrate = (id: string, data: any): MysteryCrate => ({
  id,
  title: data.title ?? 'Data Cache',
  description: data.description ?? '',
  costCoins: asNumber(data.costCoins ?? data.cost),
  choicesCount: asNumber(data.choicesCount) || 3,
  rewardPool: sanitizeRewardPool(data.rewardPool ?? data.possibleRewards),
  order: asNumber(data.order),
});

const mapSignalPuzzle = (id: string, data: any): SignalPuzzle => ({
  id,
  title: data.title ?? 'Signal Puzzle',
  description: data.description ?? '',
  difficulty: normalizePuzzleDifficulty(data.difficulty),
  attemptCostCoins: asNumber(data.attemptCostCoins ?? data.attemptCost),
  hintCostCoins: asNumber(data.hintCostCoins ?? data.hintCost),
  stepHints:
    data.stepHints && typeof data.stepHints === 'object'
      ? Object.fromEntries(
          Object.entries(data.stepHints).filter(([, value]) => typeof value === 'string'),
        )
      : undefined,
  unlocksSecretOpId: data.unlocksSecretOpId ?? data.unlockSecretOpId ?? null,
  rewards: data.rewards
    ? {
        xp: asNumber(data.rewards?.xp),
        coins: asNumber(data.rewards?.coins),
      }
    : undefined,
  grantsCosmeticIds: Array.isArray(data.grantsCosmeticIds)
    ? data.grantsCosmeticIds.filter((value: any) => typeof value === 'string')
    : undefined,
  steps: normalizeQuestSteps(data.steps ?? [], id),
});

const sortByOrder = <T extends { order?: number; title?: string }>(items: T[]) =>
  [...items].sort((a, b) => {
    const orderA = a.order ?? 0;
    const orderB = b.order ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    return (a.title ?? '').localeCompare(b.title ?? '');
  });

export async function fetchSecretOps(): Promise<SecretOp[]> {
  const snap = await getDocs(collection(firestore, SECRET_OPS_COLLECTION));
  const ops = snap.docs.map((docSnap) => mapSecretOp(docSnap.id, docSnap.data()));
  return sortByOrder(ops);
}

export async function fetchSecretOpById(id: string): Promise<SecretOp | null> {
  const ref = doc(firestore, SECRET_OPS_COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return mapSecretOp(id, snap.data());
}

export async function fetchMysteryCrates(): Promise<MysteryCrate[]> {
  const snap = await getDocs(collection(firestore, MYSTERY_CRATES_COLLECTION));
  const crates = snap.docs.map((docSnap) => mapMysteryCrate(docSnap.id, docSnap.data()));
  return sortByOrder(crates);
}

export async function fetchMysteryCrateById(id: string): Promise<MysteryCrate | null> {
  const ref = doc(firestore, MYSTERY_CRATES_COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return mapMysteryCrate(id, snap.data());
}

export async function fetchSignalPuzzles(): Promise<SignalPuzzle[]> {
  const snap = await getDocs(collection(firestore, SIGNAL_PUZZLES_COLLECTION));
  if (snap.empty) {
    console.warn('No signal puzzles found in Firestore; using seed data.');
    return SIGNAL_PUZZLE_SEED_DATA;
  }
  const puzzles = snap.docs.flatMap((docSnap) => {
    const data = resolvePublishedContent(docSnap.data());
    if (!data) return [];
    return [mapSignalPuzzle(docSnap.id, data)];
  });
  return [...puzzles].sort((a, b) => {
    const diff =
      (difficultyOrder[a.difficulty] ?? 0) -
      (difficultyOrder[b.difficulty] ?? 0);
    if (diff !== 0) return diff;
    return (a.title ?? '').localeCompare(b.title ?? '');
  });
}

export async function fetchSignalPuzzleById(id: string): Promise<SignalPuzzle | null> {
  const ref = doc(firestore, SIGNAL_PUZZLES_COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const collectionSnap = await getDocs(
      query(collection(firestore, SIGNAL_PUZZLES_COLLECTION), limit(1)),
    );
    if (collectionSnap.empty) {
      console.warn('No signal puzzles found in Firestore; using seed data for puzzle lookup.');
      return SIGNAL_PUZZLE_SEED_DATA.find((puzzle) => puzzle.id === id) ?? null;
    }
    return null;
  }
  const data = resolvePublishedContent(snap.data());
  if (!data) return null;
  return mapSignalPuzzle(id, data);
}
