import { QuestStep } from '../types/models';

export type StepValidationResult = {
  ok: boolean;
  feedback: string;
  appendLine?: string;
  hintUnlocked?: boolean;
  output?: QuestStep['output'];
};

export type StepValidationOptions = {
  previousFailures?: number;
};

export function normalizeInput(value: string): string {
  if (!value) return '';
  const asciiQuotes = value.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  // Convert em-dash (—) and en-dash (–) to double dash (--) to handle mobile auto-correct
  const asciiDashes = asciiQuotes.replace(/[—–]/g, '--');
  const trimmed = asciiDashes.trim().replace(/;+(\s*$)/g, '');
  const collapsed = trimmed.replace(/\s+/g, ' ');
  const tightenedBinary = collapsed.replace(/\s*(===|!==|>=|<=)\s*/g, '$1');
  const tightenedPunctuation = tightenedBinary.replace(/\s*([()!,+<>=])\s*/g, '$1');
  return tightenedPunctuation.trim();
}

const normalizeForComparison = (value: string): string => {
  const normalized = normalizeInput(value);
  return normalized.replace(/\b(const|let|var|if|else|for|while|return|function)\b/gi, (match) =>
    match.toLowerCase(),
  );
};

const formatTokenList = (tokens: string[]): string => {
  if (tokens.length === 1) return `"${tokens[0]}"`;
  if (tokens.length === 2) return `"${tokens[0]}" and "${tokens[1]}"`;
  const allButLast = tokens.slice(0, -1).map((t) => `"${t}"`).join(', ');
  return `${allButLast}, and "${tokens[tokens.length - 1]}"`;
};

const checkRequiredTokens = (value: string, tokens?: string[]) => {
  if (!tokens || tokens.length === 0) return { ok: true as const };
  const normalizedValue = normalizeForComparison(value);
  const missing = tokens
    .map((token) => ({ raw: token, normalized: normalizeForComparison(token) }))
    .filter((token) => !normalizedValue.includes(token.normalized))
    .map((token) => token.raw);

  if (missing.length > 0) {
    return {
      ok: false as const,
      reason: `Make sure to include ${formatTokenList(missing)}.`,
    };
  }

  return { ok: true as const };
};

const checkForbiddenTokens = (value: string, tokens?: string[]) => {
  if (!tokens || tokens.length === 0) return { ok: true as const };
  const normalizedValue = normalizeForComparison(value);
  const found = tokens
    .map((token) => ({ raw: token, normalized: normalizeForComparison(token) }))
    .filter((token) => normalizedValue.includes(token.normalized))
    .map((token) => token.raw);

  if (found.length > 0) {
    return {
      ok: false as const,
      reason: `Skip ${formatTokenList(found)} for this step.`,
    };
  }

  return { ok: true as const };
};

const checkConceptRules = (value: string, rules: QuestStep['conceptRules']) => {
  if (!rules) return { ok: true as const };
  const normalizedValue = normalizeForComparison(value);

  if (rules.requireMutableIdentifier && /\bconst\b/.test(normalizedValue)) {
    return {
      ok: false as const,
      reason: 'Use let here—we need a variable that can change.',
    };
  }

  if (rules.requireImmutableIdentifier && /\blet\b/.test(normalizedValue)) {
    return {
      ok: false as const,
      reason: 'Use const so this value stays fixed.',
    };
  }

  return { ok: true as const };
};

const declarationErrorMessage = (mode: QuestStep['declarationMode']): string => {
  if (mode === 'mutable') return 'This variable will change, so const won’t work here.';
  if (mode === 'immutable') return 'Use const so this value stays fixed.';
  return 'You need to declare the variable before using it.';
};

const validateDeclarationMode = (
  input: string,
  declarationMode: QuestStep['declarationMode'],
): { ok: boolean; message?: string } => {
  if (!declarationMode) return { ok: true };

  const declarationMatch = input.trim().match(/^(const|let|var)\b/i);
  if (!declarationMatch) {
    return { ok: false, message: 'You need to declare the variable before using it.' };
  }

  const keyword = declarationMatch[1].toLowerCase();

  if (declarationMode === 'mutable') {
    if (keyword === 'const') {
      return { ok: false, message: 'This variable will change, so const won’t work here.' };
    }
    return { ok: true };
  }

  if (declarationMode === 'immutable') {
    if (keyword !== 'const') {
      return { ok: false, message: 'Use const so this value stays fixed.' };
    }
    return { ok: true };
  }

  if (declarationMode === 'either') {
    if (keyword === 'let' || keyword === 'const') return { ok: true };
    return { ok: false, message: 'Declare with let or const to make the intent clear.' };
  }

  return { ok: true };
};

export function buildAppendLine(
  step: QuestStep,
  userInput: string,
  selectedOptionValue?: string,
  tokenFillState?: Record<string, string>,
): string | null {
  if (!step.appendCodeLine) return null;

  let line = step.appendCodeLine;
  const normalizedInput = normalizeInput(userInput ?? '');

  line = line.replace(/\{\{answer\}\}/g, normalizedInput);
  if (selectedOptionValue) {
    line = line.replace(/\{\{selected\}\}/g, selectedOptionValue);
  }

  if (tokenFillState) {
    Object.entries(tokenFillState).forEach(([key, val]) => {
      line = line.replace(new RegExp(`\\{\\{blank:${key}\\}\\}`, 'g'), val);
    });
  }

  return line;
}

export function validateStep(
  step: QuestStep,
  userInput: string,
  selectedOptionValue?: string,
  tokenFillState?: Record<string, string>,
  options?: StepValidationOptions,
): StepValidationResult {
  const normalizedInput = normalizeInput(userInput ?? '');
  const normalizedForComparison = normalizeForComparison(userInput ?? '');

  const successMessage = step.successMessage ?? "Great! Let's continue…";
  const fallbackError = step.errorMessage ?? 'Whoops, not quite…';
  const previousFailures = options?.previousFailures ?? 0;
  const hintThreshold = step.hintAfterAttempts ?? 5;

  const buildErrorMessage = (reason?: string): string => {
    if (reason) return reason;
    if (step.errorHints && step.errorHints.length > 0) {
      return `${fallbackError} ${step.errorHints[0]}`.trim();
    }
    return fallbackError;
  };

  if (step.stepType === 'text') {
    return {
      ok: true,
      feedback: successMessage,
      appendLine: buildAppendLine(step, normalizedInput) || undefined,
      output: step.output,
    };
  }

  if (step.stepType === 'expect_exact' || step.stepType === 'expect_regex') {
    const declarationCheck = validateDeclarationMode(normalizedForComparison, step.declarationMode ?? null);
    if (!declarationCheck.ok) {
      return {
        ok: false,
        feedback: buildErrorMessage(declarationCheck.message ?? declarationErrorMessage(step.declarationMode ?? null)),
        hintUnlocked: previousFailures + 1 >= hintThreshold,
      };
    }

    const regexPatterns = [
      ...(step.expectedRegex ? [step.expectedRegex] : []),
      ...(step.acceptedRegexes ?? []),
      ...(step.acceptedRegex ?? []),
    ].filter(Boolean) as string[];

    const expectedMatch =
      step.expectedText && step.stepType === 'expect_exact'
        ? normalizeForComparison(step.expectedText) === normalizedForComparison
        : false;
    const acceptedMatch = step.acceptedAnswers?.some(
      (answer) => normalizeForComparison(answer) === normalizedForComparison,
    );
    const regexMatch =
      regexPatterns.length > 0
        ? regexPatterns.some((pattern) => {
            try {
              return new RegExp(pattern, 'i').test(normalizedForComparison);
            } catch {
              return false;
            }
          })
        : false;

    const hasMatchers =
      Boolean(step.expectedText) ||
      Boolean(step.expectedRegex) ||
      Boolean(step.acceptedAnswers?.length) ||
      regexPatterns.length > 0;
    const baseMatched = hasMatchers ? Boolean(expectedMatch || acceptedMatch || regexMatch) : true;

    const requiredCheck = checkRequiredTokens(normalizedForComparison, step.requiredTokens);
    const forbiddenCheck = checkForbiddenTokens(normalizedForComparison, step.forbiddenTokens);
    const conceptCheck = checkConceptRules(normalizedForComparison, step.conceptRules);

    if (baseMatched && requiredCheck.ok && forbiddenCheck.ok && conceptCheck.ok) {
      return {
        ok: true,
        feedback: successMessage,
        appendLine: buildAppendLine(step, normalizedInput, selectedOptionValue, tokenFillState) || undefined,
        output: step.output,
      };
    }

    const reason = requiredCheck.reason ?? forbiddenCheck.reason ?? conceptCheck.reason;
    return {
      ok: false,
      feedback: buildErrorMessage(reason),
      hintUnlocked: previousFailures + 1 >= hintThreshold,
    };
  }

  if (step.stepType === 'pick_one') {
    const selected = selectedOptionValue ?? '';
    const normalizedSelected = normalizeForComparison(selected);
    const correctOption = step.options?.find((opt) => opt.isCorrect) ?? null;
    const matchesCorrect =
      (correctOption && normalizedSelected === normalizeForComparison(correctOption.value)) ||
      (step.expectedText && normalizedSelected === normalizeForComparison(step.expectedText));

    if (matchesCorrect) {
      return {
        ok: true,
        feedback: successMessage,
        appendLine: buildAppendLine(step, normalizedSelected, selectedOptionValue) || undefined,
        output: step.output,
      };
    }
    return {
      ok: false,
      feedback: buildErrorMessage(),
      hintUnlocked: previousFailures + 1 >= hintThreshold,
    };
  }

  if (step.stepType === 'pick_tokens') {
    const blanks = step.blanks ?? [];
    const missingBlank = blanks.find((blank) => !tokenFillState?.[blank.id]);
    if (missingBlank) {
      return {
        ok: false,
        feedback: buildErrorMessage(),
        hintUnlocked: previousFailures + 1 >= hintThreshold,
      };
    }

    const allCorrect = blanks.every(
      (blank) =>
        normalizeForComparison(tokenFillState?.[blank.id] ?? '') === normalizeForComparison(blank.correctValue),
    );
    if (allCorrect) {
      return {
        ok: true,
        feedback: successMessage,
        appendLine: buildAppendLine(step, normalizedInput, selectedOptionValue, tokenFillState) || undefined,
        output: step.output,
      };
    }
    return {
      ok: false,
      feedback: buildErrorMessage(),
      hintUnlocked: previousFailures + 1 >= hintThreshold,
    };
  }

  return {
    ok: false,
    feedback: buildErrorMessage(),
    hintUnlocked: previousFailures + 1 >= hintThreshold,
  };
}
