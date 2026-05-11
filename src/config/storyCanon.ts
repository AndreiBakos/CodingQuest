export type StoryCanon = {
  universeName: string;
  premise: string[];
  bytePersonality: string[];
  chapters: {
    id: string;
    title: string;
    hook: string;
  }[];
};

export const STORY_CANON: StoryCanon = {
  universeName: 'Signal Galaxy',
  premise: [
    'CodeQuest cadets stabilize fading transmissions across the Signal Galaxy.',
    'Each world is a sector; lessons are missions to clear distortion.',
    'Clean, calm code brings the beacons back online.',
  ],
  bytePersonality: [
    'Speaks in short, calm sentences.',
    'Never shames; names issues without blame.',
    'Calls mistakes "signal instability."',
    'Teaches steadily, avoids hype.',
    'Invites retries as recalibration.',
    'Keeps tone confident and clear.',
    'Celebrates clarity, not speed.',
  ],
  chapters: [
    { id: 'basics', title: 'Boot Sequence', hook: 'Restore basic transmissions with clear logs and names.' },
    { id: 'conditions', title: 'Forked Paths', hook: 'Stabilize branching signals with careful decisions.' },
    { id: 'loops', title: 'Infinite Drift', hook: 'Guide repeating signals so they stay in sync.' },
    { id: 'arrays', title: 'Scattered Data', hook: 'Collect and order drifting data clusters.' },
    { id: 'functions', title: 'Tools of Power', hook: 'Forge reusable modules to keep systems stable.' },
  ],
};
