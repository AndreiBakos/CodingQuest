import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import ByteAvatar from '../ByteAvatar';
import { Exercise, ExerciseSnapshot, TestCase } from '../../types/models';

type FreeCodeExerciseProps = {
  exercise: Exercise;
  onSuccess: (snapshot?: ExerciseSnapshot) => Promise<void> | void;
  initialCode?: string;
  onFeedback?: () => void;
  showHeader?: boolean;
};

type TestResult = {
  id: string;
  passed: boolean;
  message: string;
};

const sanitizeUserCode = (code: string) =>
  code
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-');

const findFirstFunctionName = (code: string): string | null => {
  const match = code.match(/function\s+([a-zA-Z0-9_]+)\s*\(/);
  return match ? match[1] : null;
};

const isTypeExpectation = (expected: any): expected is string => {
  const primitiveTypes = ['string', 'number', 'boolean', 'object', 'undefined'];
  return typeof expected === 'string' && primitiveTypes.includes(expected);
};

const hasRequiredVariable = (code: string, variableName: string): boolean => {
  const regex = new RegExp(`\\b(let|const|var)\\s+${variableName}\\b`);
  return regex.test(code);
};

const returnsRequiredVariable = (code: string, variableName: string): boolean => {
  const returnRegex = new RegExp(`return\\s+\\(?${variableName}\\)?\\s*;`);
  return returnRegex.test(code);
};

const runUserCode = (userCode: string, testCases: TestCase[]): TestResult[] => {
  const sanitized = sanitizeUserCode(userCode);
  const declaredFunctionName = findFirstFunctionName(sanitized);

  return testCases.map((testCase) => {
    const logs: any[] = [];
    const mockConsole = {
      log: (...args: any[]) => logs.push(args.join(' ')),
    } as Console;

    if (testCase.requiredVariable) {
      if (!hasRequiredVariable(sanitized, testCase.requiredVariable)) {
        return {
          id: testCase.id,
          passed: false,
          message: `Declare a variable named ${testCase.requiredVariable} using let or const.`,
        };
      }

      if (!returnsRequiredVariable(sanitized, testCase.requiredVariable)) {
        return {
          id: testCase.id,
          passed: false,
          message: `Return the ${testCase.requiredVariable} variable instead of a literal.`,
        };
      }
    }

    try {
      const runner = new Function(
        'input',
        'console',
        'module',
        'exports',
        'capture',
        `"use strict";\n${sanitized}${
          declaredFunctionName
            ? `\nif (typeof ${declaredFunctionName} === 'function') { capture.fn = ${declaredFunctionName}; }`
            : ''
        }`,
      );

      const moduleRef: { exports: any } = { exports: {} };
      const capture: { fn: ((arg: any) => any) | null } = { fn: null };
      const exportsRef = moduleRef.exports;
      const result = runner(testCase.input, mockConsole, moduleRef, exportsRef, capture);

      let outputToCheck = result;

      if (outputToCheck === undefined) {
        const exportedValue = moduleRef.exports;

        if (typeof exportedValue === 'function') {
          outputToCheck = exportedValue(testCase.input);
        } else if (exportedValue && typeof exportedValue.default === 'function') {
          outputToCheck = exportedValue.default(testCase.input);
        } else if (capture.fn) {
          outputToCheck = capture.fn(testCase.input);
        } else if (
          exportedValue !== undefined &&
          (typeof exportedValue !== 'object' || Object.keys(exportedValue).length > 0)
        ) {
          outputToCheck = exportedValue;
        } else if (logs.length > 0) {
          outputToCheck = logs[0];
        }
      }

      const passed = isTypeExpectation(testCase.expectedOutput)
        ? typeof outputToCheck === testCase.expectedOutput
        : outputToCheck === testCase.expectedOutput;

      return {
        id: testCase.id,
        passed,
        message: passed
          ? 'Passed'
          : isTypeExpectation(testCase.expectedOutput)
          ? `Expected type ${testCase.expectedOutput}, got ${typeof outputToCheck}`
          : `Expected ${String(testCase.expectedOutput)}, got ${String(outputToCheck)}`,
      };
    } catch (error: any) {
      return {
        id: testCase.id,
        passed: false,
        message: error?.message || 'Error running code',
      };
    }
  });
};

export default function FreeCodeExercise({
  exercise,
  onSuccess,
  initialCode,
  onFeedback,
  showHeader = true,
}: FreeCodeExerciseProps) {
  const [code, setCode] = useState<string>(initialCode ?? (exercise.starterCode || ''));
  const [results, setResults] = useState<TestResult[]>([]);
  const [showHints, setShowHints] = useState(false);
  const [successBadge, setSuccessBadge] = useState(false);

  const handleRun = useCallback(() => {
    if (!exercise.testCases || exercise.testCases.length === 0) {
      Alert.alert('No tests available', 'This exercise has no test cases yet.');
      return;
    }

    const runResults = runUserCode(code, exercise.testCases);
    setResults(runResults);

    const didPass = runResults.every((r) => r.passed);
    setSuccessBadge(didPass);
    if (didPass) {
      onSuccess({ type: 'free_code', code });
    }
  }, [code, exercise.testCases, onSuccess]);

  useEffect(() => {
    if (!results.length && !successBadge) return;
    const t = setTimeout(() => onFeedback?.(), 20);
    return () => clearTimeout(t);
  }, [results, successBadge, onFeedback]);

  useEffect(() => {
    if (initialCode === undefined) return;
    setCode(initialCode ?? '');
  }, [initialCode]);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        {showHeader ? (
          <View style={styles.cardHeader}>
            <Text style={styles.title}>{exercise.title}</Text>
            <Text style={styles.description}>{exercise.description}</Text>
          </View>
        ) : null}

        {exercise.hints && exercise.hints.length > 0 && (
          <View style={styles.hintsSection}>
            <Pressable
              onPress={() => setShowHints((prev) => !prev)}
              style={({ pressed }) => [
                styles.hintsToggle,
                pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
              ]}
            >
              <Text style={styles.hintsToggleText}>
                {showHints ? 'Hide hints' : 'Show hints'}
              </Text>
            </Pressable>
            {showHints && (
              <View style={styles.hintsList}>
                {exercise.hints.map((hint, idx) => (
                  <View key={idx} style={styles.hintRow}>
                    <ByteAvatar mood="thinking" size="sm" showBadge floating={false} />
                    <Text style={styles.hintText}>{hint}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Write your code</Text>
          <TextInput
            value={code}
            onChangeText={setCode}
            multiline
            placeholder="Type here"
            placeholderTextColor="#6B7280"
            style={styles.codeInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleRun}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
          ]}
        >
          <Text style={styles.primaryButtonText}>Run code</Text>
        </Pressable>

        {results.length > 0 && (
          <View style={styles.resultsCard}>
            <Text style={styles.resultsTitle}>Results</Text>
            {results.map((result) => (
              <View
                key={result.id}
                style={[
                  styles.resultRow,
                  result.passed ? styles.passRow : styles.failRow,
                ]}
              >
                <Text style={styles.resultText}>
                  {result.passed ? '✅' : '❌'} {result.message}
                </Text>
              </View>
            ))}
          </View>
        )}

        {successBadge && (
          <View style={styles.successBanner}>
            <Text style={styles.successText}>All tests passed! Great job 🚀</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  card: {
    backgroundColor: '#0B1021',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 16,
  },
  cardHeader: {
    gap: 6,
  },
  title: {
    color: '#E5E7EB',
    fontSize: 20,
    fontWeight: '800',
  },
  description: {
    color: '#9CA3AF',
    fontSize: 14,
    lineHeight: 20,
  },
  hintsSection: {
    gap: 8,
  },
  hintsToggle: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  hintsToggleText: {
    color: '#C4B5FD',
    fontWeight: '700',
  },
  hintsList: {
    backgroundColor: '#0B1120',
    borderRadius: 12,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 6,
  },
  hintText: {
    flex: 1,
    color: '#E5E7EB',
    fontSize: 14,
    lineHeight: 20,
  },
  inputGroup: {
    gap: 8,
  },
  label: {
    color: '#C4B5FD',
    fontWeight: '700',
    fontSize: 14,
  },
  codeInput: {
    minHeight: 140,
    borderRadius: 12,
    backgroundColor: '#0B1120',
    color: '#E5E7EB',
    padding: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    textAlignVertical: 'top',
    fontFamily: 'monospace',
  },
  primaryButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#7C3AED',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  resultsCard: {
    gap: 10,
    backgroundColor: '#0B1120',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  resultsTitle: {
    color: '#E5E7EB',
    fontWeight: '800',
    fontSize: 15,
  },
  resultRow: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  passRow: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#10B981',
  },
  failRow: {
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#F43F5E',
  },
  resultText: {
    color: '#E5E7EB',
    fontSize: 14,
  },
  successBanner: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#10B981',
    alignItems: 'center',
  },
  successText: {
    color: '#34D399',
    fontWeight: '800',
  },
});
