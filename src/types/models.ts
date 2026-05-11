export type AvatarKey =
  | 'byte_avatar_01'
  | 'byte_avatar_02'
  | 'byte_avatar_03'
  | 'byte_avatar_04'
  | 'byte_avatar_05'
  | 'byte_avatar_06'
  | 'byte_avatar_07'
  | 'byte_avatar_08';

export type LocalizedString = string | { en: string; ro: string };

export type ThemePreference = 'dark' | 'light';
export type LanguagePreference = 'en' | 'ro';

export type UserProfile = {
  id: string;
  firstName: string;
  lastName: string;
  username?: string | null;
  displayName: string;
  avatarKey?: AvatarKey | null;
  preferredTheme: ThemePreference;
  preferredLanguage: LanguagePreference;
  createdAt: Date | null;
  totalXp: number;
  coins: number;
  currentStreak: number;
  lastActiveAt: Date | null;
  streakCount?: number;
  bestStreakCount?: number;
  lastActiveDateKey?: string | null;
  lastDailyModalDateKey?: string | null;
};

export type TheoryBlock = {
  id: string;
  text: LocalizedString;
  codeSample?: string;
};

export type LearningNode =
  | {
      id: string;
      type: "theory";
      title: LocalizedString;
      body: LocalizedString;
      codeExample?: string;
      byteLine?: LocalizedString;
      byteTransmission?: LocalizedString;
    }
  | {
      id: string;
      type: "exercise";
      title: LocalizedString;
      exerciseId: string;
      byteLine?: LocalizedString;
      byteTransmission?: LocalizedString;
    };

export type ExerciseType = "fill_in_blank" | "free_code" | "reorder_blocks";

export type TestCase = {
  id: string;
  input: any;
  expectedOutput: any;
  description?: string;
  requiredVariable?: string;
};

export type FillInBlankSlot = {
  id: string;
  placeholder: string;
  correctOptionId: string;
  acceptableOptionIds?: string[];
};

export type FillInBlankOption = {
  id: string;
  label: string;
};

export type FillInBlankConfig = {
  codeTemplateLines: string[];
  slots: FillInBlankSlot[];
  options: FillInBlankOption[];
};

export type ReorderBlock = {
  id: string;
  text: LocalizedString;
  defines?: string[];
  uses?: string[];
  commutativeGroup?: string;
};

export type ReorderBlocksConfig = {
  blocks: ReorderBlock[];
};

export type Exercise = {
  id: string;
  title: LocalizedString;
  description: LocalizedString;
  starterCode: string;
  exerciseType: ExerciseType;
  testCases: TestCase[];
  hints?: LocalizedString[];
  fillInBlankConfig?: FillInBlankConfig;
  reorderBlocksConfig?: ReorderBlocksConfig;
};

export type ExerciseSnapshot =
  | { type: "fill_in_blank"; answers: Record<string, string | null> }
  | { type: "reorder_blocks"; order: string[] }
  | { type: "free_code"; code: string };

export type Lesson = {
  id: string;
  worldId: string;
  title: LocalizedString;
  order: number;
  missionTitle?: LocalizedString;
  missionIntro?: LocalizedString;
  intelTag?: LocalizedString;
  theoryBlocks: TheoryBlock[];
  exercises: Exercise[];
  learningPath?: LearningNode[];
};

export type UserProgress = {
  userId: string;
  lessonId: string;
  completed: boolean;
  xpEarned: number;
  coinsEarned: number;
  attempts: number;
  lastAttemptAt: Date | null;
  solvedExerciseIds: string[];
  completedNodeIds?: string[];
  lastNodeIndex?: number;
};

export type World = {
  id: string;
  title: LocalizedString;
  description: LocalizedString;
  order: number;
  chapterTitle?: LocalizedString;
  storyIntro?: LocalizedString;
  missionBrief?: LocalizedString;
  byteLine?: LocalizedString;
  completionStinger?: LocalizedString;
  comingSoon?: boolean;
};

export type QuestDifficulty = "beginner" | "intermediate" | "advanced";

export interface QuestMilestone {
  id: string;
  description: string;
  // Simple heuristic hints for future AI use:
  requiredRegex?: string;
  requiredKeywords?: string[];
}

export interface QuestTestCase {
  id: string;
  description?: string;
  input: any;
  expectedOutput: any;
}

export interface QuestRewards {
  xp: number;
  coins: number;
  badgeId?: string | null;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  difficulty: QuestDifficulty;
  initialCode: string;
  milestones: QuestMilestone[];
  testCases: QuestTestCase[];
  rewards: QuestRewards;
  mode?: 'classic' | 'guided_steps';
  longDescription?: string;
  steps?: QuestStep[];
  finalFunctionName?: string;
  worldId?: string;
  missionOrder?: number;
}

export interface QuestProgress {
  id: string;
  userId: string;
  questId: string;
  completed: boolean;
  attempts: number;
  lastAttemptAt?: Date | null;
  completedAt?: Date | null;
  rewardsClaimedAt?: Date | null;
  cosmeticRewardsClaimedAt?: Date | null;
  lastCode?: string;
  completedStepIds?: string[];
  // Session state for preserving exercise progress
  sessionState?: {
    currentStepIndex: number;
    messages: { id: string; role: string; text: string }[];
    assembledCodeLines: string[];
    lastOutputByStep: Record<string, any>;
  };
}

export type QuestStepType =
  | 'text'
  | 'expect_exact'
  | 'expect_regex'
  | 'pick_one'
  | 'pick_tokens';

export type PracticeDifficulty = 'beginner' | 'intermediate' | 'hard';

export type PracticeQuest = {
  id: string;
  title: string;
  description: string;
  difficulty: PracticeDifficulty;
  topicTags?: string[];
  rewards?: { xp: number; coins: number };
  steps: QuestStep[];
};

export type PracticeQuestProgress = {
  id: string;
  userId: string;
  practiceQuestId: string;
  completedStepIds: string[];
  completed?: boolean;
  completedAt?: Date | null;
  rewardsClaimedAt?: Date | null;
  cosmeticRewardsClaimedAt?: Date | null;
  lastAttemptAt?: Date | null;
  attempts?: number;
  lastStepIndex?: number;
  lastCode?: string | null;
  // Session state for preserving exercise progress
  sessionState?: {
    currentStepIndex: number;
    messages: { id: string; role: string; text: string }[];
    assembledCodeLines: string[];
    lastOutputByStep: Record<string, any>;
  };
};

export interface QuestConceptRules {
  requireMutableIdentifier?: boolean;
  requireImmutableIdentifier?: boolean;
}

export interface QuestStep {
  id: string;
  prompt: string;
  title?: string;
  stepType: QuestStepType;
  isExercise?: boolean;
  expectedText?: string;
  expectedRegex?: string;
  acceptedAnswers?: string[];
  acceptedRegexes?: string[];
  acceptedRegex?: string[];
  requiredTokens?: string[];
  forbiddenTokens?: string[];
  options?: { id: string; label: string; value: string; isCorrect?: boolean }[];
  codeTemplate?: string;
  blanks?: { id: string; placeholder: string; correctValue: string }[];
  tokens?: string[];
  successMessage?: string;
  errorMessage?: string;
  errorHints?: string[];
  appendCodeLine?: string;
  declarationMode?: 'mutable' | 'immutable' | 'either' | null;
  equivalenceGroup?: 'assignment' | 'return' | 'condition' | 'loop' | null;
  conceptRules?: QuestConceptRules;
  hintAfterAttempts?: number;
  output?: {
    kind: 'console' | 'alert';
    lines?: string[];
    message?: string;
  };
  conceptTags?: string[];
}

export interface GuidedQuest extends Quest {
  mode: 'guided_steps';
  longDescription?: string;
  steps: QuestStep[];
  finalFunctionName?: string;
  worldId: string;
  missionOrder: number;
}

// ═══════════════════════════════════════════════════════════
// COSMETICS & OPERATIONS HUB TYPES
// ═══════════════════════════════════════════════════════════

export type CosmeticType = 'badge' | 'border' | 'mascotSkin' | 'consoleTheme' | 'emote';

export type CosmeticPreview = { kind: 'emoji' | 'gradient' | 'icon'; value: string };

export interface Cosmetic {
  id: string;
  type: CosmeticType;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'epic';
  preview: CosmeticPreview;
  metadata?: Record<string, any>;
}

export type UserCosmeticsState = {
  ownedCosmeticIds: string[];
  equipped: {
    badgeId?: string | null;
    borderId?: string | null;
    mascotSkinId?: string | null;
    consoleThemeId?: string | null;
  };
};

export type SecretOpUnlockMethod = 'coins' | 'puzzle' | 'either';

export interface SecretOp {
  id: string;
  title: string;
  description: string;
  costCoins: number;
  unlockMethod?: SecretOpUnlockMethod;
  requiredPuzzleId?: string;
  questId: string;
  order?: number;
  grantsOnUnlock?: string[];
}

export type MysteryCrateId = 'standard' | 'encrypted' | 'glitched';

export interface MysteryCrateReward {
  cosmeticId: string;
  weight: number;
}

export interface MysteryCrate {
  id: MysteryCrateId;
  title: string;
  description: string;
  costCoins: number;
  choicesCount: number;
  rewardPool: MysteryCrateReward[];
  order?: number;
}

export type SignalPuzzleDifficulty = 'beginner' | 'intermediate' | 'hard';

export type SignalPuzzleStepHints = Record<string, string>;

export interface SignalPuzzle {
  id: string;
  title: string;
  description: string;
  difficulty: SignalPuzzleDifficulty;
  attemptCostCoins: number;
  hintCostCoins: number;
  stepHints?: SignalPuzzleStepHints;
  grantsCosmeticIds?: string[];
  unlocksSecretOpId?: string | null;
  rewards?: { xp?: number; coins?: number };
  steps: QuestStep[];
}

export interface PuzzleSessionState {
  currentStepIndex: number;
  messages: { id: string; role: 'system' | 'user'; text: string }[];
  tokenFillState?: Record<string, string>;
  selectedOptionId?: string | null;
  inputValue?: string;
  failureCounts?: Record<string, number>;
  unlockedHints?: string[];
}

export interface UserSecretOpState {
  secretOpId: string;
  unlockedAt: Date;
  unlockedVia: 'coins' | 'puzzle';
}

export interface UserPuzzleState {
  puzzleId: string;
  attempts: number;
  hintUsed: boolean;
  solved: boolean;
  solvedAt?: Date | null;
  sessionState?: PuzzleSessionState | null;
}

export interface UserCosmeticItem {
  cosmeticId: string;
  source: 'crate' | 'reward';
  acquiredAt: Date;
}
