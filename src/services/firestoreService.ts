import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { WORLDS } from '../config/lessonSeedData';
import {
  AvatarKey,
  LanguagePreference,
  Lesson,
  ThemePreference,
  UserProfile,
  UserProgress,
  World,
} from '../types/models';
import { isValidAvatarKey, normalizeUsername, resolveDisplayName } from '../utils/profile';

const defaultTheme: ThemePreference = 'dark';
const defaultLanguage: LanguagePreference = 'en';

const normalizeTheme = (value?: string | null): ThemePreference => {
  return value === 'light' || value === 'dark' ? value : defaultTheme;
};

const normalizeLanguage = (value?: string | null): LanguagePreference => {
  return value === 'ro' || value === 'en' ? value : defaultLanguage;
};

const normalizeAvatarKey = (value: any): AvatarKey | null => {
  return isValidAvatarKey(value) ? value : null;
};

const sanitizePayload = (data: Record<string, any>): Record<string, any> => {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  );
};

const removeFreeCodeExercises = (lesson: Lesson): Lesson => {
  if (!lesson.exercises) return lesson;
  const filteredExercises = lesson.exercises.filter(
    (exercise) => exercise.exerciseType !== 'free_code',
  );
  const allowedExerciseIds = new Set(filteredExercises.map((ex) => ex.id));
  return {
    ...lesson,
    exercises: filteredExercises,
    learningPath: lesson.learningPath
      ? lesson.learningPath.filter(
          (node) =>
            node.type === 'theory' ||
            allowedExerciseIds.has(node.exerciseId),
        )
      : lesson.learningPath,
  };
};

const toDate = (value: any): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
};

/**
 * Resolves published content from Firestore document data.
 * Priority:
 * 1. If publishedSnapshot exists, use it (even if status is "draft") - shows last published version
 * 2. If status is "published", use current data
 * 3. If status is missing/unknown but data exists, treat as legacy published content (for backwards compatibility)
 * 4. Otherwise, return null (don't show unpublished content)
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
  
  // Priority 3: Legacy support - if status is missing/unknown but data exists, treat as published
  // This handles old worlds that were created before the draft/published system
  if (!data.status || data.status === 'unknown' || typeof data.status !== 'string') {
    // Only show if it has essential fields (title) to avoid showing empty/broken data
    if (data.title || data.name) {
      return data;
    }
  }
  
  // Priority 4: Don't show unpublished content without a snapshot
  return null;
};

const normalizeWorldOrder = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const mapUserProfile = (userId: string, data: any): UserProfile => {
  const firstName = (data.firstName ?? '').trim();
  const lastName = (data.lastName ?? '').trim();
  const username = normalizeUsername(data.username);
  const avatarKey = normalizeAvatarKey(data.avatarKey);
  const preferredTheme = normalizeTheme(data.preferredTheme);
  const preferredLanguage = normalizeLanguage(data.preferredLanguage);
  const streakCount = data.streakCount ?? data.currentStreak ?? 0;
  const bestStreakCount = data.bestStreakCount ?? data.currentStreak ?? 0;
  const displayName = resolveDisplayName({
    username,
    firstName,
    lastName,
    fallback: data.displayName,
  });

  return {
    id: userId,
    firstName,
    lastName,
    username,
    displayName,
    avatarKey,
    preferredTheme,
    preferredLanguage,
    createdAt: toDate(data.createdAt) ?? new Date(),
    totalXp: data.totalXp ?? 0,
    coins: data.coins ?? 0,
    currentStreak: data.currentStreak ?? streakCount ?? 0,
    streakCount,
    bestStreakCount,
    lastActiveDateKey: data.lastActiveDateKey ?? null,
    lastDailyModalDateKey: data.lastDailyModalDateKey ?? null,
    lastActiveAt: toDate(data.lastActiveAt),
  };
};

export const getUserProfile = async (
  userId: string,
): Promise<UserProfile | null> => {
  try {
    const userRef = doc(firestore, 'users', userId);
    const snapshot = await getDoc(userRef);

    if (!snapshot.exists()) {
      return null;
    }

    return mapUserProfile(snapshot.id, snapshot.data());
  } catch (error) {
    console.error('Error fetching user profile', error);
    throw error;
  }
};

export const createOrUpdateUserProfile = async (
  userId: string,
  data: Partial<UserProfile>,
): Promise<void> => {
  try {
    const userRef = doc(firestore, 'users', userId);
    const snapshot = await getDoc(userRef);

    const existingProfile = snapshot.exists()
      ? mapUserProfile(userId, snapshot.data())
      : null;

    const firstName =
      data.firstName !== undefined
        ? (data.firstName ?? '').trim()
        : existingProfile?.firstName ?? '';
    const lastName =
      data.lastName !== undefined
        ? (data.lastName ?? '').trim()
        : existingProfile?.lastName ?? '';
    const username =
      data.username !== undefined
        ? normalizeUsername(data.username)
        : existingProfile?.username ?? null;

    const avatarKey =
      data.avatarKey !== undefined
        ? normalizeAvatarKey(data.avatarKey)
        : normalizeAvatarKey(existingProfile?.avatarKey);

    const preferredTheme =
      data.preferredTheme !== undefined
        ? normalizeTheme(data.preferredTheme)
        : existingProfile?.preferredTheme ?? defaultTheme;
    const preferredLanguage =
      data.preferredLanguage !== undefined
        ? normalizeLanguage(data.preferredLanguage)
        : existingProfile?.preferredLanguage ?? defaultLanguage;

    const streakCount =
      data.streakCount ??
      existingProfile?.streakCount ??
      existingProfile?.currentStreak ??
      data.currentStreak ??
      0;
    const currentStreak =
      data.currentStreak ?? streakCount ?? existingProfile?.currentStreak ?? 0;
    const bestStreakCount =
      data.bestStreakCount ??
      existingProfile?.bestStreakCount ??
      existingProfile?.currentStreak ??
      0;

    const displayName =
      data.displayName ??
      resolveDisplayName({
        username,
        firstName,
        lastName,
        fallback: existingProfile?.displayName,
      });

    const payload = sanitizePayload({
      id: userId,
      firstName: data.firstName !== undefined ? firstName : undefined,
      lastName: data.lastName !== undefined ? lastName : undefined,
      username,
      displayName,
      avatarKey,
      preferredTheme,
      preferredLanguage,
      totalXp: data.totalXp,
      coins: data.coins,
      currentStreak,
      streakCount,
      bestStreakCount,
      lastActiveAt: data.lastActiveAt,
      lastActiveDateKey: data.lastActiveDateKey,
      lastDailyModalDateKey: data.lastDailyModalDateKey,
    });

    if (!snapshot.exists()) {
      payload.createdAt = serverTimestamp();
      payload.totalXp = payload.totalXp ?? 0;
      payload.coins = payload.coins ?? 0;
      payload.currentStreak = payload.currentStreak ?? 0;
      payload.streakCount = payload.streakCount ?? payload.currentStreak ?? 0;
      payload.bestStreakCount =
        payload.bestStreakCount ?? payload.currentStreak ?? 0;
      payload.lastActiveAt = payload.lastActiveAt ?? null;
      payload.lastActiveDateKey = payload.lastActiveDateKey ?? null;
      payload.lastDailyModalDateKey = payload.lastDailyModalDateKey ?? null;
    }

    await setDoc(userRef, payload, { merge: true });
  } catch (error) {
    console.error('Error creating/updating user profile', error);
    throw error;
  }
};

export const resetUserEconomyForDev = async (userId: string): Promise<void> => {
  try {
    const userRef = doc(firestore, 'users', userId);
    await setDoc(
      userRef,
      {
        coins: 0,
        totalXp: 0,
        currentStreak: 0,
        streakCount: 0,
        bestStreakCount: 0,
        lastActiveDateKey: null,
        lastDailyModalDateKey: null,
        lastActiveAt: null,
      },
      { merge: true },
    );
  } catch (error) {
    console.error('Error resetting user economy for dev', error);
    throw error;
  }
};

export const getWorlds = async (): Promise<World[]> => {
  try {
    const worldsQuery = query(
      collection(firestore, 'worlds'),
      orderBy('order', 'asc'),
    );
    const snapshot = await getDocs(worldsQuery);

    if (snapshot.empty) {
      console.warn('No worlds found in Firestore; using seed data.');
      return WORLDS;
    }

    const resolved = snapshot.docs.flatMap((docSnap) => {
      const rawData = docSnap.data();
      const data = resolvePublishedContent(rawData);
      if (!data) {
        // Log why world was filtered out for debugging
        const status = rawData.status || 'unknown';
        const hasSnapshot = !!rawData.publishedSnapshot;
        console.debug(`World ${docSnap.id} filtered out - status: ${status}, hasSnapshot: ${hasSnapshot}, archived: ${rawData.archived}`);
        return [];
      }
      return [
        {
          id: docSnap.id,
          title: data.title ?? 'Untitled World',
          description: data.description ?? '',
          order: normalizeWorldOrder(data.order),
          chapterTitle: data.chapterTitle,
          storyIntro: data.storyIntro,
          missionBrief: data.missionBrief,
          byteLine: data.byteLine,
          completionStinger: data.completionStinger,
          comingSoon: data.comingSoon ?? data.isComingSoon ?? false,
        } as World,
      ];
    });

    console.log(`Loaded ${resolved.length} worlds from ${snapshot.docs.length} total documents`);
    return resolved;
  } catch (error) {
    console.error('Error fetching worlds', error);
    throw error;
  }
};

export const getLessonsForWorld = async (
  worldId: string,
): Promise<Lesson[]> => {
  try {
    const lessonsQuery = query(
      collection(firestore, 'lessons'),
      where('worldId', '==', worldId),
      orderBy('order', 'asc'),
    );
    const snapshot = await getDocs(lessonsQuery);

    return snapshot.docs.map((docSnap) =>
      removeFreeCodeExercises({
        id: docSnap.id,
        ...(docSnap.data() as Omit<Lesson, 'id'>),
      }),
    );
  } catch (error) {
    console.error('Error fetching lessons for world', error);
    throw error;
  }
};

export const getLessonById = async (
  lessonId: string,
): Promise<Lesson | null> => {
  try {
    const lessonRef = doc(firestore, 'lessons', lessonId);
    const snapshot = await getDoc(lessonRef);

    if (!snapshot.exists()) {
      return null;
    }

    return removeFreeCodeExercises({
      id: snapshot.id,
      ...(snapshot.data() as Omit<Lesson, 'id'>),
    });
  } catch (error) {
    console.error('Error fetching lesson', error);
    throw error;
  }
};

export const getUserProgress = async (
  userId: string,
  lessonId: string,
): Promise<UserProgress | null> => {
  try {
    const progressRef = doc(
      firestore,
      'userProgress',
      `${userId}_${lessonId}`,
    );
    const snapshot = await getDoc(progressRef);

    if (!snapshot.exists()) {
      return null;
    }

    const data = snapshot.data();

    return {
      userId: data.userId,
      lessonId: data.lessonId,
      completed: data.completed ?? false,
      xpEarned: data.xpEarned ?? 0,
      coinsEarned: data.coinsEarned ?? 0,
      attempts: data.attempts ?? 0,
      lastAttemptAt: toDate(data.lastAttemptAt),
      solvedExerciseIds: data.solvedExerciseIds ?? [],
      completedNodeIds: data.completedNodeIds ?? [],
      lastNodeIndex:
        typeof data.lastNodeIndex === 'number' ? data.lastNodeIndex : undefined,
    };
  } catch (error) {
    console.error('Error fetching user progress', error);
    throw error;
  }
};

export const getActiveLessonProgress = async (
  userId: string,
): Promise<UserProgress | null> => {
  try {
    const progressQuery = query(
      collection(firestore, 'userProgress'),
      where('userId', '==', userId),
    );
    const snapshot = await getDocs(progressQuery);

    const rows = snapshot.docs
      .map((docSnap) => ({
        id: docSnap.id,
        data: docSnap.data(),
      }))
      .filter((item) => item.data?.completed !== true)
      .sort((a, b) => {
        const first = toDate(a.data?.lastAttemptAt) ?? new Date(0);
        const second = toDate(b.data?.lastAttemptAt) ?? new Date(0);
        return second.getTime() - first.getTime();
      });

    if (!rows.length) return null;

    const data = rows[0].data;

    return {
      userId,
      lessonId: data.lessonId,
      completed: data.completed ?? false,
      xpEarned: data.xpEarned ?? 0,
      coinsEarned: data.coinsEarned ?? 0,
      attempts: data.attempts ?? 0,
      lastAttemptAt: toDate(data.lastAttemptAt),
      solvedExerciseIds: data.solvedExerciseIds ?? [],
      completedNodeIds: data.completedNodeIds,
      lastNodeIndex:
        typeof data.lastNodeIndex === 'number' ? data.lastNodeIndex : undefined,
    };
  } catch (error) {
    console.error('Error fetching active lesson progress', error);
    return null;
  }
};

export const updateUserProgress = async (
  userId: string,
  lessonId: string,
  data: Partial<UserProgress>,
): Promise<void> => {
  try {
    const sanitizedData = Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    ) as Partial<UserProgress>;

    const progressRef = doc(
      firestore,
      'userProgress',
      `${userId}_${lessonId}`,
    );
    const snapshot = await getDoc(progressRef);

    const baseData: UserProgress = {
      userId,
      lessonId,
      completed: false,
      xpEarned: 0,
      coinsEarned: 0,
      attempts: 0,
      lastAttemptAt: null,
      solvedExerciseIds: [],
      completedNodeIds: [],
    };

    if (!snapshot.exists()) {
      await setDoc(progressRef, { ...baseData, ...sanitizedData });
      return;
    }

    await setDoc(
      progressRef,
      { userId, lessonId, ...sanitizedData },
      { merge: true },
    );
  } catch (error) {
    console.error('Error updating user progress', error);
    throw error;
  }
};
