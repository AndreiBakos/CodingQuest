import {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    runTransaction,
    serverTimestamp,
    setDoc,
    where,
} from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { GuidedQuest, Lesson, World } from '../types/models';
import { getLocalDateKey } from '../utils/dateKeys';
import { getLessonById, getLessonsForWorld, getUserProgress, getWorlds } from './firestoreService';
import { fetchAllQuests, fetchQuestById, fetchQuestsByWorldId, getQuestProgress } from './questService';
import {
    buildWorldAccessMap,
    buildWorldCompletionMap,
    LessonProgressSummary,
    LessonsByWorldMap,
    WorldCompletion,
} from './worldAccess';

export type ChallengeType = 'quest' | 'exercise' | 'lesson';

export type DailyChallenge = {
  dateKey: string;
  type: ChallengeType;
  refId: string;
  lessonId?: string | null;
  title?: string;
  description?: string;
  missionTitle?: string;
  missionIntro?: string;
  intelTag?: string;
  worldId?: string | null;
  worldTitle?: string;
  chapterTitle?: string;
  missionBrief?: string;
};

export type DailyChallengeStatus = {
  dateKey: string;
  claimed: boolean;
  hasChallenge: boolean;
  isToday: boolean;
};

type DailyChallengeDoc = {
  dateKey: string;
  type: ChallengeType;
  refId: string;
  lessonId?: string | null;
};

type ClaimResult = {
  claimed: boolean;
  rewardGranted: boolean;
  xpAwarded?: number;
  coinsAwarded?: number;
  reason?: string;
};

type WorldUnlockSnapshot = {
  worlds: World[];
  lessonsByWorld: LessonsByWorldMap;
  lessonProgress: LessonProgressSummary;
  completionByWorld: Record<string, WorldCompletion>;
  unlockedWorldIds: Set<string>;
};

const DAILY_BONUS_COINS = 20;
const DAILY_BONUS_XP = 50;
const WORLD_ONE_ID = 'basics';

const sortQuests = <T extends { difficulty?: string; title?: string }>(quests: T[]): T[] => {
  const order: Record<string, number> = {
    beginner: 0,
    intermediate: 1,
    advanced: 2,
  };
  return [...quests].sort((a, b) => {
    const diffOrder = (order[a.difficulty ?? ''] ?? 99) - (order[b.difficulty ?? ''] ?? 99);
    if (diffOrder !== 0) return diffOrder;
    return (a.title ?? '').localeCompare(b.title ?? '');
  });
};

const backfillDateKeys = (days: number): string[] => {
  const keys: string[] = [];
  const today = new Date();
  for (let i = 0; i < days; i += 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    keys.push(getLocalDateKey(date));
  }
  return keys;
};

const fetchWorldStory = async (
  worldId?: string | null,
): Promise<{
  worldId?: string | null;
  worldTitle?: string;
  chapterTitle?: string;
  missionBrief?: string;
}> => {
  if (!worldId) return {};

  try {
    const snap = await getDoc(doc(firestore, 'worlds', worldId));
    if (!snap.exists()) return { worldId };
    const data = snap.data();

    return {
      worldId,
      worldTitle: data.title,
      chapterTitle: data.chapterTitle ?? data.title,
      missionBrief: data.missionBrief,
    };
  } catch (error) {
    console.error('Failed to fetch world story metadata', error);
    return { worldId };
  }
};

const buildLessonProgressSummary = async (
  userId: string | null | undefined,
  lessons: Lesson[],
): Promise<LessonProgressSummary> => {
  const summary: LessonProgressSummary = {};

  if (!userId) {
    lessons.forEach((lesson) => {
      const total = lesson.exercises?.length ?? 0;
      summary[lesson.id] = {
        percent: 0,
        solved: 0,
        total,
        completed: total === 0,
      };
    });
    return summary;
  }

  const entries = await Promise.all(
    lessons.map(async (lesson) => {
      const total = lesson.exercises?.length ?? 0;
      const progress = await getUserProgress(userId, lesson.id);
      const solvedRaw = progress?.solvedExerciseIds?.length ?? 0;
      const solved = progress?.completed ? total : Math.min(solvedRaw, total);
      const percent = total > 0 ? Math.round((solved / total) * 100) : 0;
      const completed = progress?.completed || (total > 0 ? solved >= total : true);

      return [lesson.id, { percent, solved, total, completed }] as const;
    }),
  );

  entries.forEach(([lessonId, stats]) => {
    summary[lessonId] = stats;
  });

  return summary;
};

const computeWorldUnlockSnapshot = async (
  userId?: string | null,
): Promise<WorldUnlockSnapshot> => {
  const lessonsByWorld: LessonsByWorldMap = {};
  const lessonProgress: LessonProgressSummary = {};
  let completionByWorld: Record<string, WorldCompletion> = {};
  const unlockedWorldIds = new Set<string>();

  let worlds: World[] = [];
  try {
    worlds = await getWorlds();
  } catch (error) {
    console.error('Failed to load worlds for daily challenge gating', error);
    return {
      worlds,
      lessonsByWorld,
      lessonProgress,
      completionByWorld,
      unlockedWorldIds,
    };
  }

  if (!worlds.length) {
    return {
      worlds,
      lessonsByWorld,
      lessonProgress,
      completionByWorld,
      unlockedWorldIds,
    };
  }

  const ordered = [...worlds].sort((a, b) => {
    const aOrder = a.order ?? 0;
    const bOrder = b.order ?? 0;
    if (aOrder === bOrder) return a.title.localeCompare(b.title);
    return aOrder - bOrder;
  });

  if (!userId) {
    completionByWorld = buildWorldCompletionMap(ordered, lessonsByWorld, lessonProgress);
    const accessMap = buildWorldAccessMap(ordered, completionByWorld);
    Object.entries(accessMap).forEach(([id, state]) => {
      if (state.unlocked) unlockedWorldIds.add(id);
    });
    return {
      worlds: ordered,
      lessonsByWorld,
      lessonProgress,
      completionByWorld,
      unlockedWorldIds,
    };
  }

  await Promise.all(
    ordered.map(async (world) => {
      const lessons = await getLessonsForWorld(world.id).catch((error) => {
        console.error('Failed to load lessons for world unlock gating', error);
        return [] as Lesson[];
      });
      lessonsByWorld[world.id] = lessons;
      const summary = await buildLessonProgressSummary(userId, lessons);
      Object.assign(lessonProgress, summary);
    }),
  );

  completionByWorld = buildWorldCompletionMap(ordered, lessonsByWorld, lessonProgress);
  const accessMap = buildWorldAccessMap(ordered, completionByWorld);
  Object.entries(accessMap).forEach(([id, state]) => {
    if (state.unlocked) unlockedWorldIds.add(id);
  });

  return {
    worlds: ordered,
    lessonsByWorld,
    lessonProgress,
    completionByWorld,
    unlockedWorldIds,
  };
};

/**
 * Pick an incomplete quest from a specific world for daily challenge.
 * Returns the first quest the user hasn't completed, or the first quest as fallback.
 */
const pickQuestFromWorld = async (
  worldId: string,
  userId?: string | null,
): Promise<DailyChallenge | null> => {
  const quests = await fetchQuestsByWorldId(worldId).catch((error) => {
    console.error('Failed to load quests for daily challenge pick', error);
    return [] as GuidedQuest[];
  });
  if (!quests.length) return null;

  // Quests are already sorted by missionOrder from fetchQuestsByWorldId
  for (const quest of quests) {
    if (userId) {
      const progress = await getQuestProgress(userId, quest.id);
      if (progress?.completed) {
        continue; // Skip completed quests
      }
    }

    // Found an incomplete quest
    return {
      dateKey: '',
      type: 'quest',
      refId: quest.id,
      title: quest.title,
      description: quest.description,
      worldId: quest.worldId,
    };
  }

  // Fallback: if all quests complete or no user, return the first quest
  const fallbackQuest = quests[0];
  if (fallbackQuest) {
    return {
      dateKey: '',
      type: 'quest',
      refId: fallbackQuest.id,
      title: fallbackQuest.title,
      description: fallbackQuest.description,
      worldId: fallbackQuest.worldId,
    };
  }

  return null;
};

/**
 * Pick a quest from the user's unlocked worlds.
 * Prefers the highest unlocked world with incomplete quests.
 */
const pickQuestFromUnlockedWorlds = async (
  unlockedWorldIds: Set<string>,
  worlds: World[],
  userId?: string | null,
): Promise<DailyChallenge | null> => {
  if (!worlds.length || !unlockedWorldIds.size) return null;

  const ordered = [...worlds]
    .sort((a, b) => {
      const aOrder = a.order ?? 0;
      const bOrder = b.order ?? 0;
      if (aOrder === bOrder) return a.title.localeCompare(b.title);
      return aOrder - bOrder;
    })
    .filter((world) => unlockedWorldIds.has(world.id))
    .reverse(); // prefer the highest unlocked world

  for (const world of ordered) {
    const pick = await pickQuestFromWorld(world.id, userId);
    if (pick) return pick;
  }

  return null;
};

// Legacy exercise picking functions - kept for backward compatibility with existing daily challenges
const pickExerciseFromWorld = async (
  worldId: string,
  userId?: string | null,
): Promise<DailyChallenge | null> => {
  const lessons = await getLessonsForWorld(worldId).catch((error) => {
    console.error('Failed to load lessons for daily challenge pick', error);
    return [] as Lesson[];
  });
  if (!lessons.length) return null;

  const sortedLessons = [...lessons].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  for (const lesson of sortedLessons) {
    let solvedExercises = new Set<string>();
    if (userId) {
      const progress = await getUserProgress(userId, lesson.id);
      solvedExercises = new Set(progress?.solvedExerciseIds ?? []);
    }

    const nextExercise = lesson.exercises?.find((exercise) => !solvedExercises.has(exercise.id));
    if (nextExercise) {
      return {
        dateKey: '',
        type: 'exercise',
        refId: nextExercise.id,
        lessonId: lesson.id,
        title: nextExercise.title,
        description: nextExercise.description,
      };
    }
  }

  const fallbackLesson = sortedLessons[0];
  const fallbackExercise = fallbackLesson?.exercises?.[0];
  if (!userId && fallbackLesson && fallbackExercise) {
    return {
      dateKey: '',
      type: 'exercise',
      refId: fallbackExercise.id,
      lessonId: fallbackLesson.id,
      title: fallbackExercise.title,
      description: fallbackExercise.description,
    };
  }

  return null;
};

// Legacy function - kept for backward compatibility
const pickExerciseFromUnlockedWorlds = async (
  unlockedWorldIds: Set<string>,
  worlds: World[],
  userId?: string | null,
): Promise<DailyChallenge | null> => {
  if (!worlds.length || !unlockedWorldIds.size) return null;

  const ordered = [...worlds]
    .sort((a, b) => {
      const aOrder = a.order ?? 0;
      const bOrder = b.order ?? 0;
      if (aOrder === bOrder) return a.title.localeCompare(b.title);
      return aOrder - bOrder;
    })
    .filter((world) => unlockedWorldIds.has(world.id))
    .reverse(); // prefer the highest unlocked world

  for (const world of ordered) {
    const pick = await pickExerciseFromWorld(world.id, userId);
    if (pick) return pick;
  }

  return null;
};

export const fetchRecentDailyStatuses = async (
  userId?: string | null,
  days = 21,
): Promise<DailyChallengeStatus[]> => {
  const dateKeys = backfillDateKeys(days);
  const todayKey = dateKeys[0];

  const [challengeDocs, claimDocs] = await Promise.all([
    getDocs(
      query(
        collection(firestore, 'dailyChallenges'),
        orderBy('dateKey', 'desc'),
        limit(days + 5),
      ),
    ),
    userId
      ? getDocs(
          query(
            collection(firestore, 'dailyChallengeClaims'),
            where('uid', '==', userId),
            limit(days + 10),
          ),
        )
      : Promise.resolve(null),
  ]);

  const challengeKeys = new Set<string>();
  challengeDocs.forEach((docSnap) => {
    const data = docSnap.data();
    if (data?.dateKey) challengeKeys.add(String(data.dateKey));
  });

  const claimKeys = new Set<string>();
  claimDocs?.forEach((docSnap) => {
    const data = docSnap.data();
    if (data?.dateKey) claimKeys.add(String(data.dateKey));
  });

  return dateKeys.map((dateKey) => ({
    dateKey,
    claimed: claimKeys.has(dateKey),
    hasChallenge: challengeKeys.has(dateKey),
    isToday: dateKey === todayKey,
  }));
};

/**
 * Pick a beginner quest from World 1 (basics).
 * This is the primary fallback for new users.
 */
const pickBeginnerQuest = async (userId?: string | null): Promise<DailyChallenge | null> => {
  return pickQuestFromWorld(WORLD_ONE_ID, userId);
};

// Legacy fallback - picks exercise from old lesson system
const pickBeginnerExercise = async (userId?: string | null): Promise<DailyChallenge | null> => {
  return pickExerciseFromWorld(WORLD_ONE_ID, userId);
};

const pickQuestChallenge = async (userId?: string | null): Promise<DailyChallenge | null> => {
  const quests = sortQuests(await fetchAllQuests());
  if (!quests.length) return null;

  for (const quest of quests) {
    if (userId) {
      const progress = await getQuestProgress(userId, quest.id);
      if (progress?.completed) {
        continue;
      }
    }

    return {
      dateKey: '',
      type: 'quest',
      refId: quest.id,
      title: quest.title,
      description: quest.description,
    };
  }

  const quest = quests[0];
  return {
    dateKey: '',
    type: 'quest',
    refId: quest.id,
    title: quest.title,
    description: quest.description,
  };
};

const resolveChallengeDetails = async (challenge: DailyChallengeDoc): Promise<DailyChallenge> => {
  if (challenge.type === 'quest') {
    const quest = await fetchQuestById(challenge.refId);
    const worldStory = await fetchWorldStory(quest?.worldId ?? null);
    return {
      ...challenge,
      title: quest?.title ?? 'Quest mission',
      description: quest?.description ?? 'Complete this quest to stabilize the signal.',
      missionTitle: quest?.title,
      worldId: quest?.worldId ?? null,
      ...worldStory,
    };
  }

  if (challenge.type === 'exercise') {
    const lesson = challenge.lessonId ? await getLessonById(challenge.lessonId) : null;
    const exercise = lesson?.exercises?.find((ex) => ex.id === challenge.refId);
    const worldStory = await fetchWorldStory(lesson?.worldId ?? null);
    return {
      ...challenge,
      lessonId: lesson?.id ?? challenge.lessonId ?? null,
      title: exercise?.title ?? 'Practice exercise',
      description:
        exercise?.description ?? lesson?.title ?? 'Solve an exercise to keep the streak alive.',
      missionTitle: lesson?.missionTitle ?? exercise?.title,
      missionIntro: lesson?.missionIntro,
      intelTag: lesson?.intelTag,
      ...worldStory,
    };
  }

  if (challenge.type === 'lesson') {
    const lesson = await getLessonById(challenge.refId);
    const worldStory = await fetchWorldStory(lesson?.worldId ?? null);
    return {
      ...challenge,
      lessonId: lesson?.id ?? challenge.lessonId ?? null,
      title: lesson?.title ?? 'Lesson',
      description: lesson?.theoryBlocks?.[0]?.text ?? 'Review this lesson to progress.',
      missionTitle: lesson?.missionTitle,
      missionIntro: lesson?.missionIntro,
      intelTag: lesson?.intelTag,
      ...worldStory,
    };
  }

  return challenge;
};

export const getOrCreateDailyChallenge = async (
  userId?: string | null,
): Promise<DailyChallenge | null> => {
  const unlockSnapshot = await computeWorldUnlockSnapshot(userId);
  const unlockedWorldIds = unlockSnapshot.unlockedWorldIds;
  const dateKey = getLocalDateKey();
  const challengeRef = doc(firestore, 'dailyChallenges', dateKey);

  const ensureUnlockedChallenge = async (
    challengeData: DailyChallengeDoc,
  ): Promise<DailyChallenge | null> => {
    const resolved = await resolveChallengeDetails({ ...challengeData, dateKey });
    const lockedForUser = resolved.worldId ? !unlockedWorldIds.has(resolved.worldId) : false;
    if (!lockedForUser) return resolved;

    // Pick a replacement challenge - prioritize quests (which are shown in worlds screen)
    const replacement =
      (await pickQuestFromUnlockedWorlds(unlockedWorldIds, unlockSnapshot.worlds, userId)) ??
      (await pickBeginnerQuest(userId)) ??
      (await pickQuestChallenge(userId)) ??
      // Legacy fallback to exercises if no quests available
      (await pickExerciseFromUnlockedWorlds(unlockedWorldIds, unlockSnapshot.worlds, userId)) ??
      (await pickBeginnerExercise(userId));

    if (!replacement) return null;

    const payload: DailyChallengeDoc = {
      dateKey,
      type: replacement.type,
      refId: replacement.refId,
      lessonId: replacement.lessonId ?? null,
    };

    await setDoc(challengeRef, payload, { merge: true });
    return resolveChallengeDetails({ ...payload, dateKey });
  };

  const snapshot = await getDoc(challengeRef);

  if (snapshot.exists()) {
    const data = snapshot.data() as DailyChallengeDoc;
    return ensureUnlockedChallenge(data);
  }

  // Pick a new challenge - prioritize quests (which are shown in worlds screen)
  const selection =
    (await pickQuestFromUnlockedWorlds(unlockedWorldIds, unlockSnapshot.worlds, userId)) ??
    (await pickBeginnerQuest(userId)) ??
    (await pickQuestChallenge(userId)) ??
    // Legacy fallback to exercises if no quests available
    (await pickExerciseFromUnlockedWorlds(unlockedWorldIds, unlockSnapshot.worlds, userId)) ??
    (await pickBeginnerExercise(userId));

  if (!selection) return null;

  const createdDoc = await runTransaction(firestore, async (transaction) => {
    const existingSnap = await transaction.get(challengeRef);
    if (existingSnap.exists()) {
      return existingSnap.data() as DailyChallengeDoc;
    }

    const payload: DailyChallengeDoc & { createdAt: ReturnType<typeof serverTimestamp> } = {
      dateKey,
      type: selection.type,
      refId: selection.refId,
      lessonId: selection.lessonId ?? null,
      createdAt: serverTimestamp(),
    };

    transaction.set(challengeRef, payload);
    return payload;
  });

  return ensureUnlockedChallenge(createdDoc);
};

export const getDailyChallengeClaim = async (
  userId: string,
  dateKey: string = getLocalDateKey(),
): Promise<{ claimed: boolean; rewardGranted: boolean }> => {
  const claimRef = doc(firestore, 'dailyChallengeClaims', `${userId}_${dateKey}`);
  const snapshot = await getDoc(claimRef);
  if (!snapshot.exists()) return { claimed: false, rewardGranted: false };
  const data = snapshot.data();
  return {
    claimed: true,
    rewardGranted: data.rewardGranted ?? false,
  };
};

export const attemptDailyChallengeClaim = async (
  userId: string | null | undefined,
  activity: { type: ChallengeType; refId: string },
): Promise<ClaimResult> => {
  if (!userId) {
    return { claimed: false, rewardGranted: false, reason: 'no_user' };
  }

  const dateKey = getLocalDateKey();
  const claimRef = doc(firestore, 'dailyChallengeClaims', `${userId}_${dateKey}`);
  const challengeRef = doc(firestore, 'dailyChallenges', dateKey);
  const userRef = doc(firestore, 'users', userId);

  return runTransaction(firestore, async (transaction) => {
    const claimSnap = await transaction.get(claimRef);
    if (claimSnap.exists()) {
      const data = claimSnap.data();
      return {
        claimed: true,
        rewardGranted: data.rewardGranted ?? false,
      };
    }

    const challengeSnap = await transaction.get(challengeRef);
    if (!challengeSnap.exists()) {
      return { claimed: false, rewardGranted: false, reason: 'missing_challenge' };
    }

    const challenge = challengeSnap.data() as DailyChallengeDoc;
    const matches =
      challenge.type === activity.type &&
      challenge.refId === activity.refId;

    if (!matches) {
      return { claimed: false, rewardGranted: false, reason: 'not_matching' };
    }

    const userSnap = await transaction.get(userRef);
    const userData = userSnap.exists() ? userSnap.data() : {};
    const nextCoins = (userData.coins ?? 0) + DAILY_BONUS_COINS;
    const nextXp = (userData.totalXp ?? 0) + DAILY_BONUS_XP;

    transaction.set(
      userRef,
      { coins: nextCoins, totalXp: nextXp },
      { merge: true },
    );

    transaction.set(
      claimRef,
      {
        uid: userId,
        dateKey,
        completedAt: serverTimestamp(),
        rewardGranted: true,
        challengeRef: {
          type: challenge.type,
          refId: challenge.refId,
          lessonId: challenge.lessonId ?? null,
        },
      },
      { merge: true },
    );

    return {
      claimed: true,
      rewardGranted: true,
      xpAwarded: DAILY_BONUS_XP,
      coinsAwarded: DAILY_BONUS_COINS,
    };
  });
};
