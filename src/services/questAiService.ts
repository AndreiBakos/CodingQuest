import { Quest, QuestMilestone } from '../types/models';

export interface QuestMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface QuestAiRequest {
  quest: Quest;
  currentCode: string;
  currentMilestone?: QuestMilestone | null;
  messages: QuestMessage[];
}

export interface QuestAiResponse {
  message: QuestMessage;
  suggestedCodeChange?: string;
  milestoneCompleted?: boolean;
}

export async function askQuestGuide(
  req: QuestAiRequest,
): Promise<QuestAiResponse> {
  const lastUserMessage = [...req.messages].reverse().find((m) => m.role === 'user');
  const userText =
    lastUserMessage?.content?.trim() ??
    "Share what you're thinking and I'll guide you to the next milestone.";

  if (!req.currentMilestone) {
    return {
      message: {
        role: 'assistant',
        content:
          `Great progress on "${req.quest.title}"! Your code looks close—try running the tests when you're ready.`,
      },
      milestoneCompleted: true,
    };
  }

  const { currentMilestone } = req;
  const regexSatisfied = currentMilestone.requiredRegex
    ? new RegExp(currentMilestone.requiredRegex, 'i').test(req.currentCode)
    : true;
  const keywordSatisfied = currentMilestone.requiredKeywords
    ? currentMilestone.requiredKeywords.every((keyword) =>
        req.currentCode.toLowerCase().includes(keyword.toLowerCase()),
      )
    : true;
  const isComplete = regexSatisfied && keywordSatisfied;

  const encouragement = isComplete
    ? 'Nice! That milestone is already satisfied.'
    : 'Focus on one small improvement to hit this milestone.';

  let hint = currentMilestone.description;
  if (!isComplete) {
    if (currentMilestone.requiredKeywords?.length) {
      hint += ` Try to include: ${currentMilestone.requiredKeywords.join(', ')}.`;
    }
    if (currentMilestone.requiredRegex) {
      hint += ' Look for a matching pattern like the milestone hints suggest.';
    }
  } else {
    hint += ' You can start thinking about the next step or run tests soon.';
  }

  const suggestedCodeChange = !isComplete
    ? `// ${currentMilestone.description}\n` + userText
    : undefined;

  return {
    message: {
      role: 'assistant',
      content: `${encouragement} ${hint}`,
    },
    suggestedCodeChange,
    milestoneCompleted: isComplete,
  };
}
