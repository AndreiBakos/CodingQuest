import { Lesson, World } from '../types/models';

export type LessonProgressSummary = Record<
  string,
  { percent: number; solved: number; total: number; completed: boolean }
>;

export type LessonsByWorldMap = Record<string, Lesson[]>;

export type WorldCompletion = {
  completedLessons: number;
  totalLessons: number;
  solvedExercises: number;
  totalExercises: number;
  isComplete: boolean;
  percent: number;
};

const sortWorlds = (worlds: World[]): World[] =>
  [...worlds].sort((a, b) => {
    const aOrder = a.order ?? 0;
    const bOrder = b.order ?? 0;
    if (aOrder === bOrder) return a.title.localeCompare(b.title);
    return aOrder - bOrder;
  });

export const getWorldCompletion = (
  worldId: string,
  lessons: Lesson[],
  userProgress: LessonProgressSummary,
): WorldCompletion => {
  const totalLessons = lessons.length;
  let completedLessons = 0;
  let solvedExercises = 0;
  let totalExercises = 0;

  lessons.forEach((lesson) => {
    const stats = userProgress[lesson.id];
    const lessonTotal = stats?.total ?? lesson.exercises?.length ?? 0;
    const lessonSolved = stats?.solved ?? 0;
    const completedFlag =
      stats?.completed ??
      (lessonTotal > 0 ? lessonSolved >= lessonTotal : true);

    if (completedFlag) {
      completedLessons += 1;
    }

    solvedExercises += Math.min(lessonSolved, lessonTotal);
    totalExercises += lessonTotal;
  });

  const hasLessons = totalLessons > 0;
  const isComplete = hasLessons ? completedLessons >= totalLessons : false;
  const percent = totalExercises > 0
    ? Math.round((solvedExercises / totalExercises) * 100)
    : hasLessons
      ? Math.round((completedLessons / totalLessons) * 100)
      : 0;

  return {
    completedLessons,
    totalLessons,
    solvedExercises,
    totalExercises,
    isComplete,
    percent,
  };
};

export const buildWorldCompletionMap = (
  worlds: World[],
  lessonsByWorld: LessonsByWorldMap,
  lessonProgress: LessonProgressSummary,
): Record<string, WorldCompletion> => {
  return worlds.reduce<Record<string, WorldCompletion>>((acc, world) => {
    const lessons = lessonsByWorld[world.id] ?? [];
    acc[world.id] = getWorldCompletion(world.id, lessons, lessonProgress);
    return acc;
  }, {});
};

export const isWorldUnlocked = (
  worldIndex: number,
  worlds: World[],
  completionByWorld: Record<string, WorldCompletion>,
): boolean => {
  const ordered = sortWorlds(worlds);
  const target = ordered[worldIndex];

  if (!target) return false;
  if (target.comingSoon) return false;
  const targetOrder = target.order ?? worldIndex + 1;
  if (targetOrder <= 1) return true;
  if (worldIndex <= 0) return true;

  const previousWorld = ordered[worldIndex - 1];
  if (!previousWorld) return true;
  if (previousWorld.comingSoon) return false;

  const currentCompletion = completionByWorld[target.id];
  if (!currentCompletion) return false;

  const prevCompletion = completionByWorld[previousWorld.id];

  // If a world has no lessons, keep it locked unless it's the first world.
  if (currentCompletion.totalLessons === 0) return false;

  return prevCompletion?.isComplete ?? false;
};

export const buildWorldAccessMap = (
  worlds: World[],
  completionByWorld: Record<string, WorldCompletion>,
): Record<string, { unlocked: boolean; completed: boolean }> => {
  const ordered = sortWorlds(worlds);
  const access: Record<string, { unlocked: boolean; completed: boolean }> = {};

  ordered.forEach((world, index) => {
    const completion = completionByWorld[world.id] ?? {
      completedLessons: 0,
      totalLessons: 0,
      solvedExercises: 0,
      totalExercises: 0,
      isComplete: false,
      percent: 0,
    };
    const unlocked = isWorldUnlocked(index, ordered, completionByWorld);

    access[world.id] = { unlocked, completed: completion.isComplete };
  });

  return access;
};

/**
 * Determines which world should show the "Current" tag.
 * Returns the ID of the first unlocked but incomplete world, or null if all are complete.
 */
export const getCurrentWorldId = (
  worlds: World[],
  completionByWorld: Record<string, WorldCompletion>,
): string | null => {
  const ordered = sortWorlds(worlds);
  
  for (let i = 0; i < ordered.length; i++) {
    const world = ordered[i];
    const unlocked = isWorldUnlocked(i, ordered, completionByWorld);
    const completion = completionByWorld[world.id];
    const isComplete = completion?.isComplete ?? false;
    
    // Skip "coming soon" worlds
    if (world.comingSoon) {
      continue;
    }
    
    // The current world is the first one that is unlocked but not complete
    if (unlocked && !isComplete) {
      return world.id;
    }
  }
  
  // All unlocked worlds are complete
  return null;
};
