export type CosmeticType = 'badge' | 'border' | 'mascotSkin' | 'consoleTheme' | 'emote';

export type Cosmetic = {
  id: string;
  type: CosmeticType;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'epic';
  preview: { kind: 'emoji' | 'gradient' | 'icon'; value: string };
  metadata?: Record<string, any>;
};

export const COSMETICS: Cosmetic[] = [
  // Badges
  {
    id: 'badge_signal_runner',
    type: 'badge',
    name: 'Signal Runner',
    description: 'Answered distress pings before anyone else.',
    rarity: 'common',
    preview: { kind: 'emoji', value: '📡' },
  },
  {
    id: 'badge_cipher_breaker',
    type: 'badge',
    name: 'Cipher Breaker',
    description: 'Solved a classified signal puzzle.',
    rarity: 'rare',
    preview: { kind: 'emoji', value: '🧩' },
  },
  {
    id: 'badge_ops_initiate',
    type: 'badge',
    name: 'Ops Initiate',
    description: 'Unlocked your first Secret Op.',
    rarity: 'common',
    preview: { kind: 'emoji', value: '🛰️' },
  },
  {
    id: 'badge_star_cartographer',
    type: 'badge',
    name: 'Star Cartographer',
    description: 'Mapped uncharted sectors for the crew.',
    rarity: 'rare',
    preview: { kind: 'emoji', value: '🧭' },
  },
  {
    id: 'badge_overclocked',
    type: 'badge',
    name: 'Overclocked',
    description: 'Completed a mission at breakneck speed.',
    rarity: 'epic',
    preview: { kind: 'emoji', value: '⚡️' },
  },
  {
    id: 'badge_ghost_hunter',
    type: 'badge',
    name: 'Ghost Hunter',
    description: 'Chased down phantom consoles and made them talk.',
    rarity: 'rare',
    preview: { kind: 'emoji', value: '👻' },
  },
  {
    id: 'badge_signal_architect',
    type: 'badge',
    name: 'Signal Architect',
    description: 'Designed flawless relay paths for the fleet.',
    rarity: 'epic',
    preview: { kind: 'emoji', value: '📐' },
  },

  // Borders
  {
    id: 'border_flux_lattice',
    type: 'border',
    name: 'Flux Lattice',
    description: 'Lightweight grid that shimmers at the edges.',
    rarity: 'common',
    preview: { kind: 'gradient', value: 'aurora' },
  },
  {
    id: 'border_nebula_glow',
    type: 'border',
    name: 'Nebula Glow',
    description: 'A shimmering nebula frame.',
    rarity: 'rare',
    preview: { kind: 'gradient', value: 'nebula' },
  },
  {
    id: 'border_ion_braid',
    type: 'border',
    name: 'Ion Braid',
    description: 'Braided filaments threaded with starlight.',
    rarity: 'rare',
    preview: { kind: 'icon', value: 'shield' },
  },
  {
    id: 'border_void_carbon',
    type: 'border',
    name: 'Void Carbon',
    description: 'Dark carbon trim with an ember glow.',
    rarity: 'epic',
    preview: { kind: 'gradient', value: 'midnight' },
  },
  {
    id: 'border_solar_arc',
    type: 'border',
    name: 'Solar Arc',
    description: 'Sunrise bands that flare across the frame.',
    rarity: 'rare',
    preview: { kind: 'gradient', value: 'sunrise' },
  },
  {
    id: 'border_circuit_frame',
    type: 'border',
    name: 'Circuit Frame',
    description: 'Teal traces that pulse like a live circuit.',
    rarity: 'epic',
    preview: { kind: 'gradient', value: 'circuit' },
  },
  {
    id: 'border_shockwave',
    type: 'border',
    name: 'Shockwave Halo',
    description: 'Electric ripples that echo out in pulses.',
    rarity: 'epic',
    preview: { kind: 'gradient', value: 'shockwave' },
  },
  {
    id: 'border_solar_waves',
    type: 'border',
    name: 'Solar Heatwave',
    description: 'Heat ripples rolling off a waking sun.',
    rarity: 'rare',
    preview: { kind: 'gradient', value: 'sun_halo' },
  },
  {
    id: 'border_plasma_veil',
    type: 'border',
    name: 'Plasma Veil',
    description: 'Iridescent plasma sheet that shivers at the edges.',
    rarity: 'epic',
    preview: { kind: 'gradient', value: 'plasma' },
  },
  {
    id: 'border_prismatic_storm',
    type: 'border',
    name: 'Prismatic Storm',
    description: 'Refracted beams orbit in a never-ending color storm.',
    rarity: 'epic',
    preview: { kind: 'gradient', value: 'prismatic' },
  },
  {
    id: 'border_crimson_helix',
    type: 'border',
    name: 'Crimson Helix',
    description: 'Ruby coils spiral around your profile like a steady solar flare.',
    rarity: 'epic',
    preview: { kind: 'gradient', value: 'crimson_storm' },
  },

  // Mascot skins
  {
    id: 'skin_mascot_1',
    type: 'mascotSkin',
    name: 'Byte Idle',
    description: 'Default plating for chill missions.',
    rarity: 'common',
    preview: { kind: 'icon', value: 'rocket' },
  },
  {
    id: 'skin_mascot_2',
    type: 'mascotSkin',
    name: 'Byte Playful',
    description: 'Bright accents for playful sorties.',
    rarity: 'rare',
    preview: { kind: 'icon', value: 'smile-o' },
  },
  {
    id: 'skin_mascot_3',
    type: 'mascotSkin',
    name: 'Byte Action',
    description: 'High-energy plating for fast ops.',
    rarity: 'epic',
    preview: { kind: 'icon', value: 'bolt' },
  },
  {
    id: 'skin_chrome',
    type: 'mascotSkin',
    name: 'Chrome Shell',
    description: 'Polished chrome plating.',
    rarity: 'common',
    preview: { kind: 'emoji', value: '🤖' },
  },
  {
    id: 'skin_glitch',
    type: 'mascotSkin',
    name: 'Glitch Variant',
    description: 'Unstable visual pattern.',
    rarity: 'epic',
    preview: { kind: 'emoji', value: '⚠️' },
  },

  // Console themes
  {
    id: 'console_amber_terminal',
    type: 'consoleTheme',
    name: 'Amber Terminal',
    description: 'Old-school terminal glow tuned for the bay.',
    rarity: 'common',
    preview: { kind: 'icon', value: 'terminal' },
  },
  {
    id: 'console_neon_cyan',
    type: 'consoleTheme',
    name: 'Neon Cyan',
    description: 'High-contrast cyan console glow.',
    rarity: 'common',
    preview: { kind: 'emoji', value: '💠' },
  },
  {
    id: 'console_midnight_grid',
    type: 'consoleTheme',
    name: 'Midnight Grid',
    description: 'Matrixed HUD lines with deep blues.',
    rarity: 'rare',
    preview: { kind: 'icon', value: 'th-large' },
  },
  {
    id: 'console_solar_flare',
    type: 'consoleTheme',
    name: 'Solar Flare',
    description: 'Sunrise gradients that warm the console chrome.',
    rarity: 'epic',
    preview: { kind: 'emoji', value: '☀️' },
  },
  {
    id: 'console_emerald_wave',
    type: 'consoleTheme',
    name: 'Emerald Wave',
    description: 'Cool greens tuned for deep-space diagnostics.',
    rarity: 'rare',
    preview: { kind: 'icon', value: 'tachometer' },
  },
  {
    id: 'console_crimson_mesh',
    type: 'consoleTheme',
    name: 'Crimson Mesh',
    description: 'Red gridlines that keep warnings close.',
    rarity: 'epic',
    preview: { kind: 'icon', value: 'heartbeat' },
  },
];

let cosmeticsCache: Cosmetic[] = [];
let cosmeticsCacheSource: 'remote' | 'seed' | null = null;

export const setCosmeticsCache = (
  items: Cosmetic[],
  source: 'remote' | 'seed',
): void => {
  cosmeticsCache = items;
  cosmeticsCacheSource = source;
};

export const clearCosmeticsCache = (): void => {
  cosmeticsCache = [];
  cosmeticsCacheSource = null;
};

export const getCosmeticsCacheSource = (): 'remote' | 'seed' | null => cosmeticsCacheSource;

export const getCosmetics = (): Cosmetic[] =>
  cosmeticsCacheSource ? cosmeticsCache : COSMETICS;

export const getLocalCosmetic = (id: string): Cosmetic | undefined =>
  COSMETICS.find((item) => item.id === id);

export const getCosmetic = (id: string): Cosmetic | undefined =>
  getCosmetics().find((item) => item.id === id);
