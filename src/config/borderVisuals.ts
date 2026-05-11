import { getCosmeticGradient } from './cosmeticGradients';

export type BorderVisual = {
  gradient: string[];
  glowColor: string;
  glowOpacity?: number;
  ringStyle?: 'dashed' | 'double';
  accent?: 'grid' | 'spark' | 'circuit' | 'flare' | 'orbit' | 'meteor' | 'solar';
  accentColor?: string;
  animation?: {
    type: 'spin' | 'breath' | 'ripple' | 'tilt';
    duration?: number;
    amplitude?: number;
  };
  pulse?: {
    color: string;
    duration?: number;
    scaleFrom?: number;
    scaleTo?: number;
    opacityFrom?: number;
    opacityTo?: number;
  };
};

export const BORDER_VISUALS: Record<string, BorderVisual> = {
  border_flux_lattice: {
    gradient: getCosmeticGradient('aurora'),
    glowColor: '#5EEAD4',
    glowOpacity: 0.35,
    ringStyle: 'double',
    accent: 'grid',
    accentColor: '#22D3EE',
    animation: { type: 'spin', duration: 5200 },
    pulse: {
      color: '#8B5CF6',
      duration: 2800,
      scaleFrom: 0.96,
      scaleTo: 1.24,
      opacityFrom: 0.2,
      opacityTo: 0.05,
    },
  },
  border_nebula_glow: {
    gradient: getCosmeticGradient('nebula'),
    glowColor: '#C084FC',
    glowOpacity: 0.34,
    ringStyle: 'double',
    accent: 'orbit',
    accentColor: '#A5B4FC',
    animation: { type: 'tilt', duration: 5200, amplitude: 8 },
    pulse: {
      color: '#7C3AED',
      duration: 3400,
      scaleFrom: 0.94,
      scaleTo: 1.18,
      opacityFrom: 0.24,
      opacityTo: 0.08,
    },
  },
  border_ion_braid: {
    gradient: getCosmeticGradient('ripple'),
    glowColor: '#22D3EE',
    glowOpacity: 0.3,
    ringStyle: 'double',
    accent: 'spark',
    accentColor: '#38BDF8',
    animation: { type: 'ripple', duration: 3600, amplitude: 0.2 },
    pulse: {
      color: '#22D3EE',
      duration: 2600,
      scaleFrom: 0.9,
      scaleTo: 1.2,
      opacityFrom: 0.2,
      opacityTo: 0.06,
    },
  },
  border_void_carbon: {
    gradient: getCosmeticGradient('ember'),
    glowColor: '#F97316',
    glowOpacity: 0.22,
    ringStyle: 'double',
    accent: 'spark',
    accentColor: '#FACC15',
    animation: { type: 'spin', duration: 6000 },
    pulse: {
      color: '#F97316',
      duration: 3000,
      scaleFrom: 0.92,
      scaleTo: 1.15,
      opacityFrom: 0.18,
      opacityTo: 0.05,
    },
  },
  border_solar_arc: {
    gradient: getCosmeticGradient('sun_halo'),
    glowColor: '#FDBA74',
    glowOpacity: 0.32,
    ringStyle: 'double',
    accent: 'flare',
    accentColor: '#FB923C',
    animation: { type: 'breath', duration: 3200, amplitude: 0.18 },
    pulse: {
      color: '#FB923C',
      duration: 2500,
      scaleFrom: 1,
      scaleTo: 1.28,
      opacityFrom: 0.22,
      opacityTo: 0.05,
    },
  },
  border_circuit_frame: {
    gradient: getCosmeticGradient('circuit'),
    glowColor: '#22D3EE',
    glowOpacity: 0.28,
    ringStyle: 'double',
    accent: 'grid',
    accentColor: '#06B6D4',
    animation: { type: 'tilt', duration: 4600, amplitude: 5 },
    pulse: {
      color: '#22D3EE',
      duration: 2800,
      scaleFrom: 0.94,
      scaleTo: 1.18,
      opacityFrom: 0.2,
      opacityTo: 0.06,
    },
  },
  border_shockwave: {
    gradient: getCosmeticGradient('shockwave'),
    glowColor: '#67E8F9',
    glowOpacity: 0.34,
    ringStyle: 'double',
    accent: 'orbit',
    accentColor: '#A855F7',
    animation: { type: 'ripple', duration: 2600, amplitude: 0.26 },
    pulse: {
      color: '#22D3EE',
      duration: 2100,
      scaleFrom: 0.96,
      scaleTo: 1.35,
      opacityFrom: 0.25,
      opacityTo: 0.04,
    },
  },
  border_solar_waves: {
    gradient: getCosmeticGradient('sunrise'),
    glowColor: '#FB923C',
    glowOpacity: 0.3,
    ringStyle: 'dashed',
    accent: 'orbit',
    accentColor: '#F59E0B',
    animation: { type: 'tilt', duration: 4400, amplitude: 9 },
    pulse: {
      color: '#F59E0B',
      duration: 2500,
      scaleFrom: 0.98,
      scaleTo: 1.24,
      opacityFrom: 0.2,
      opacityTo: 0.05,
    },
  },
  border_plasma_veil: {
    gradient: getCosmeticGradient('plasma'),
    glowColor: '#14F1D9',
    glowOpacity: 0.32,
    ringStyle: 'double',
    accent: 'spark',
    accentColor: '#6366F1',
    animation: { type: 'spin', duration: 4200 },
    pulse: {
      color: '#14F1D9',
      duration: 2400,
      scaleFrom: 0.98,
      scaleTo: 1.22,
      opacityFrom: 0.18,
      opacityTo: 0.06,
    },
  },
  border_prismatic_storm: {
    gradient: getCosmeticGradient('prismatic'),
    glowColor: '#A855F7',
    glowOpacity: 0.34,
    ringStyle: 'double',
    accent: 'orbit',
    accentColor: '#F59E0B',
    animation: { type: 'spin', duration: 3800 },
    pulse: {
      color: '#F59E0B',
      duration: 2500,
      scaleFrom: 1,
      scaleTo: 1.32,
      opacityFrom: 0.18,
      opacityTo: 0.05,
    },
  },
  border_crimson_helix: {
    gradient: getCosmeticGradient('crimson_storm'),
    glowColor: '#FF4D6D',
    glowOpacity: 0.34,
    ringStyle: 'double',
    accent: 'solar',
    accentColor: '#FBBF24',
    animation: { type: 'spin', duration: 4200 },
    pulse: {
      color: '#FF4D6D',
      duration: 2300,
      scaleFrom: 0.97,
      scaleTo: 1.14,
      opacityFrom: 0.2,
      opacityTo: 0.07,
    },
  },
};

export const getBorderVisual = (id?: string | null, metadata?: Record<string, any>): BorderVisual | undefined => {
  // Priority 1: Use borderVisual from metadata if available (for dynamically created cosmetics)
  if (metadata?.borderVisual && typeof metadata.borderVisual === 'object') {
    return metadata.borderVisual as BorderVisual;
  }
  // Priority 2: Fall back to hardcoded lookup by ID
  return id ? BORDER_VISUALS[id] : undefined;
};
