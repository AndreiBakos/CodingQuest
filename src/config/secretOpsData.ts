import { SecretOp } from '../types/models';

export const SECRET_OPS_SEED_DATA: SecretOp[] = [
  {
    id: 'secretop_black_signal',
    title: 'Black Signal Intercept',
    description: 'Decode a scrambled transmission from sector 7.',
    costCoins: 180,
    unlockMethod: 'either',
    requiredPuzzleId: 'puzzle_nebula_cipher',
    questId: 'secretop_black_signal_quest',
    order: 1,
    grantsOnUnlock: ['badge_ops_initiate'],
  },
  {
    id: 'secretop_ghost_console',
    title: 'Ghost Console',
    description: 'Access a hidden terminal left by the original crew.',
    costCoins: 250,
    unlockMethod: 'coins',
    questId: 'secretop_ghost_console_quest',
    order: 2,
    grantsOnUnlock: ['console_midnight_grid'],
  },
  {
    id: 'secretop_ai_memory',
    title: 'AI Memory Leak',
    description: "Recover fragments from Byte's corrupted memory banks.",
    costCoins: 120,
    unlockMethod: 'coins',
    questId: 'secretop_ai_memory_quest',
    order: 3,
    grantsOnUnlock: ['badge_signal_runner'],
  },
];
