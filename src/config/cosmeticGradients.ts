export const COSMETIC_GRADIENTS: Record<string, string[]> = {
  nebula: ['#5B8CFF', '#9D4EDD', '#0EA5E9'],
  midnight: ['#0f172a', '#111827', '#1f2937'],
  aurora: ['#22d3ee', '#8b5cf6'],
  sunrise: ['#f97316', '#facc15', '#f43f5e'],
  circuit: ['#06b6d4', '#22d3ee', '#0ea5e9'],
  shockwave: ['#7C3AED', '#22D3EE', '#67E8F9'],
  sun_halo: ['#FF7E05', '#FDBA74', '#F59E0B'],
  plasma: ['#14F1D9', '#6366F1', '#F43F5E'],
  prismatic: ['#4CC9F0', '#A855F7', '#F59E0B'],
  crimson_storm: ['#7F1D1D', '#DC2626', '#F97316'],
  ember: ['#111827', '#0F172A', '#F97316'],
  ripple: ['#2563EB', '#6366F1', '#22D3EE'],
};

export const getCosmeticGradient = (value: string): string[] =>
  COSMETIC_GRADIENTS[value] ?? ['#4CC9F0', '#4361EE'];
