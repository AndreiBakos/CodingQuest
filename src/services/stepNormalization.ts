import { QuestStep, QuestStepType } from '../types/models';

const STEP_TYPES: QuestStepType[] = [
  'text',
  'expect_exact',
  'expect_regex',
  'pick_one',
  'pick_tokens',
];

const normalizeStepType = (value: any): QuestStepType =>
  STEP_TYPES.includes(value) ? value : 'text';

const normalizeStringArray = (value: any): string[] | undefined => {
  if (Array.isArray(value)) {
    const items = value.filter((entry): entry is string => typeof entry === 'string');
    return items.length ? items : undefined;
  }
  if (typeof value === 'string') {
    const items = value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
    return items.length ? items : undefined;
  }
  return undefined;
};

const normalizeOutput = (value: any): QuestStep['output'] | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const kind = value.kind === 'console' || value.kind === 'alert' ? value.kind : null;
  if (!kind) return undefined;
  const lines = Array.isArray(value.lines)
    ? value.lines.filter((entry: any) => typeof entry === 'string')
    : undefined;
  const message = typeof value.message === 'string' ? value.message : undefined;
  return {
    kind,
    ...(lines && lines.length ? { lines } : {}),
    ...(message ? { message } : {}),
  };
};

const normalizeOptions = (
  rawOptions: any,
  correctIndex?: number,
  correctAnswer?: string,
): QuestStep['options'] | undefined => {
  if (!Array.isArray(rawOptions)) return undefined;
  const options = rawOptions
    .map((option, index) => {
      if (typeof option === 'string') {
        return {
          id: `opt_${String(index + 1).padStart(2, '0')}`,
          label: option,
          value: option,
          isCorrect: typeof correctIndex === 'number' ? index === correctIndex : undefined,
        };
      }
      if (!option || typeof option !== 'object') return null;
      const label = typeof option.label === 'string' ? option.label : option.value;
      const value = typeof option.value === 'string' ? option.value : option.label;
      if (!label && !value) return null;
      return {
        id:
          typeof option.id === 'string' && option.id.trim()
            ? option.id
            : `opt_${String(index + 1).padStart(2, '0')}`,
        label: label ?? value ?? '',
        value: value ?? label ?? '',
        isCorrect:
          typeof option.isCorrect === 'boolean'
            ? option.isCorrect
            : typeof correctIndex === 'number'
              ? index === correctIndex
              : typeof correctAnswer === 'string'
                ? (value ?? label ?? '') === correctAnswer
              : undefined,
      };
    })
    .filter((entry): entry is QuestStep['options'][number] => Boolean(entry));
  return options.length ? options : undefined;
};

const normalizeBlanks = (rawBlanks: any): QuestStep['blanks'] | undefined => {
  if (!Array.isArray(rawBlanks)) return undefined;
  const blanks = rawBlanks
    .map((blank, index) => {
      if (!blank || typeof blank !== 'object') return null;
      const id = typeof blank.id === 'string' ? blank.id : '';
      const correctValue =
        typeof blank.correctValue === 'string' ? blank.correctValue : '';
      if (!id || !correctValue) return null;
      return {
        id,
        placeholder:
          typeof blank.placeholder === 'string' && blank.placeholder.trim()
            ? blank.placeholder
            : id,
        correctValue,
      };
    })
    .filter(Boolean);
  return blanks.length ? blanks : undefined;
};

export const normalizeQuestSteps = (rawSteps: any, ownerId: string): QuestStep[] => {
  if (!Array.isArray(rawSteps)) return [];
  return rawSteps.map((step, index) => {
    const base = step && typeof step === 'object' ? step : {};
    const stepType = normalizeStepType(base.stepType ?? base.type);
    const id =
      typeof base.id === 'string' && base.id.trim().length > 0
        ? base.id
        : `${ownerId}_s${String(index + 1).padStart(2, '0')}`;
    const correctIndex =
      typeof base.correctIndex === 'number' ? base.correctIndex : undefined;
    const correctAnswer =
      typeof base.correctAnswer === 'string'
        ? base.correctAnswer
        : typeof base.answer === 'string'
          ? base.answer
          : undefined;
    const options = normalizeOptions(base.options, correctIndex, correctAnswer);
    let blanks = normalizeBlanks(base.blanks);
    if (!blanks && base.correctAnswer && typeof base.correctAnswer === 'object') {
      const entries = Object.entries(base.correctAnswer).filter(
        ([key, value]) => typeof key === 'string' && typeof value === 'string',
      );
      if (entries.length) {
        blanks = entries.map(([key, value]) => ({
          id: key,
          placeholder: key,
          correctValue: value,
        }));
      }
    }
    const tokens = normalizeStringArray(base.tokens);
    const output = normalizeOutput(base.output);
    const declarationMode =
      base.declarationMode === 'mutable' ||
      base.declarationMode === 'immutable' ||
      base.declarationMode === 'either'
        ? base.declarationMode
        : undefined;
    const equivalenceGroup =
      base.equivalenceGroup === 'assignment' ||
      base.equivalenceGroup === 'return' ||
      base.equivalenceGroup === 'condition' ||
      base.equivalenceGroup === 'loop'
        ? base.equivalenceGroup
        : undefined;
    const conceptRules =
      base.conceptRules && typeof base.conceptRules === 'object'
        ? {
            requireMutableIdentifier: Boolean(base.conceptRules.requireMutableIdentifier),
            requireImmutableIdentifier: Boolean(base.conceptRules.requireImmutableIdentifier),
          }
        : undefined;
    const hintAfterAttempts =
      typeof base.hintAfterAttempts === 'number' ? base.hintAfterAttempts : undefined;

    const legacyParagraphs = Array.isArray(base.paragraphs)
      ? base.paragraphs.filter((entry: any) => typeof entry === 'string')
      : [];
    const legacyCodeSample = typeof base.codeSample === 'string' ? base.codeSample.trim() : '';
    const fallbackPrompt = [
      legacyParagraphs.length ? legacyParagraphs.join('\n\n') : null,
      legacyCodeSample ? `Code sample:\n${legacyCodeSample}` : null,
    ]
      .filter(Boolean)
      .join('\n\n');

    const expectedText =
      typeof base.expectedText === 'string'
        ? base.expectedText
        : typeof base.answer === 'string'
          ? base.answer
          : undefined;
    const expectedRegex =
      typeof base.expectedRegex === 'string'
        ? base.expectedRegex
        : typeof base.regex === 'string'
          ? base.regex
          : undefined;

    return {
      id,
      stepType,
      prompt:
        typeof base.prompt === 'string' && base.prompt.trim().length > 0
          ? base.prompt
          : fallbackPrompt,
      title: typeof base.title === 'string' ? base.title : undefined,
      isExercise: typeof base.isExercise === 'boolean' ? base.isExercise : stepType !== 'text',
      expectedText,
      expectedRegex,
      acceptedAnswers: normalizeStringArray(base.acceptedAnswers),
      acceptedRegexes: normalizeStringArray(base.acceptedRegexes),
      acceptedRegex: normalizeStringArray(base.acceptedRegex),
      requiredTokens: normalizeStringArray(base.requiredTokens),
      forbiddenTokens: normalizeStringArray(base.forbiddenTokens),
      options,
      codeTemplate: typeof base.codeTemplate === 'string' ? base.codeTemplate : undefined,
      blanks,
      tokens,
      successMessage: typeof base.successMessage === 'string' ? base.successMessage : undefined,
      errorMessage: typeof base.errorMessage === 'string' ? base.errorMessage : undefined,
      errorHints: normalizeStringArray(base.errorHints),
      appendCodeLine: typeof base.appendCodeLine === 'string' ? base.appendCodeLine : undefined,
      declarationMode,
      equivalenceGroup,
      conceptRules,
      hintAfterAttempts,
      output,
      conceptTags: normalizeStringArray(base.conceptTags),
    } as QuestStep;
  });
};
