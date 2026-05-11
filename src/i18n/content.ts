import {
  Exercise,
  LearningNode,
  Lesson,
  LocalizedString,
  ReorderBlock,
  TheoryBlock,
  World,
} from '../types/models';

export type ResolvedWorld = Omit<
  World,
  'title' | 'description' | 'chapterTitle' | 'storyIntro' | 'missionBrief' | 'byteLine' | 'completionStinger'
> & {
  title: string;
  description: string;
  chapterTitle?: string;
  storyIntro?: string;
  missionBrief?: string;
  byteLine?: string;
  completionStinger?: string;
};

export type ResolvedTheoryBlock = Omit<TheoryBlock, 'text'> & { text: string };

export type ResolvedReorderBlock = Omit<ReorderBlock, 'text'> & { text: string };

export type ResolvedExercise = Omit<Exercise, 'title' | 'description' | 'hints' | 'reorderBlocksConfig'> & {
  title: string;
  description: string;
  hints?: string[];
  reorderBlocksConfig?: { blocks: ResolvedReorderBlock[] };
};

export type ResolvedLearningNode = LearningNode & {
  title: string;
  body?: string;
  byteLine?: string;
  byteTransmission?: string;
};

export type ResolvedLesson = Omit<
  Lesson,
  'title' | 'missionTitle' | 'missionIntro' | 'intelTag' | 'theoryBlocks' | 'exercises' | 'learningPath'
> & {
  title: string;
  missionTitle?: string;
  missionIntro?: string;
  intelTag?: string;
  theoryBlocks: ResolvedTheoryBlock[];
  exercises: ResolvedExercise[];
  learningPath?: ResolvedLearningNode[];
};

export const resolveLocalizedString = (
  value: LocalizedString | undefined | null,
  translate: (value?: LocalizedString | null) => string,
): string => {
  return translate(value);
};

const resolveReorderBlocks = (
  config: Exercise['reorderBlocksConfig'] | undefined,
  translate: (value?: LocalizedString | null) => string,
): { blocks: ResolvedReorderBlock[] } | undefined => {
  if (!config?.blocks) return undefined;
  return {
    blocks: config.blocks.map((block) => ({
      ...block,
      text: translate(block.text),
    })),
  };
};

export const resolveExercise = (
  exercise: Exercise,
  translate: (value?: LocalizedString | null) => string,
): ResolvedExercise => {
  return {
    ...exercise,
    title: translate(exercise.title),
    description: translate(exercise.description),
    hints: exercise.hints?.map((hint) => translate(hint)),
    reorderBlocksConfig: resolveReorderBlocks(exercise.reorderBlocksConfig, translate),
  };
};

export const resolveLesson = (
  lesson: Lesson,
  translate: (value?: LocalizedString | null) => string,
): ResolvedLesson => {
  return {
    ...lesson,
    title: translate(lesson.title),
    missionTitle: translate(lesson.missionTitle),
    missionIntro: translate(lesson.missionIntro),
    intelTag: translate(lesson.intelTag),
    theoryBlocks:
      lesson.theoryBlocks?.map((block) => ({
        ...block,
        text: translate(block.text),
      })) ?? [],
    exercises: lesson.exercises?.map((exercise) => resolveExercise(exercise, translate)) ?? [],
    learningPath: lesson.learningPath?.map((node) =>
      node.type === 'theory'
        ? {
            ...node,
            title: translate(node.title),
            body: translate(node.body),
            byteLine: translate(node.byteLine),
            byteTransmission: translate(node.byteTransmission),
          }
        : {
            ...node,
            title: translate(node.title),
            byteLine: translate(node.byteLine),
            byteTransmission: translate(node.byteTransmission),
          },
    ),
  };
};

export const resolveWorld = (
  world: World,
  translate: (value?: LocalizedString | null) => string,
): ResolvedWorld => {
  return {
    ...world,
    title: translate(world.title),
    description: translate(world.description),
    chapterTitle: translate(world.chapterTitle ?? world.title),
    storyIntro: translate(world.storyIntro),
    missionBrief: translate(world.missionBrief),
    byteLine: translate(world.byteLine),
    completionStinger: translate(world.completionStinger),
  };
};
