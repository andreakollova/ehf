import type {
  AccessibilitySettings,
  FormationId,
  MatchFormat,
  RuleSetConfig,
  RuleSetId,
  TurfVariant,
} from './types';

export const PITCH_11V11 = {
  length: 91.4,
  width: 55.0,
  circleRadius: 14.63,
  line23m: 22.9,
  penaltySpotDist: 6.4,
  goalWidth: 3.66,
  goalHeight: 2.14,
  goalDepth: 1.2,
  backboardHeight: 0.46,
};

export const PITCH_HOCKEY5S = {
  length: 55.0,
  width: 41.7,
  circleRadius: 11.0, // visual marker only; no circle restriction in 5s
  line23m: 13.75,
  penaltySpotDist: 6.4,
  goalWidth: 3.66,
  goalHeight: 2.14,
  goalDepth: 1.2,
  backboardHeight: 0.46,
};

export function getPitchDims(format: MatchFormat) {
  return format === 'hockey5s' ? PITCH_HOCKEY5S : PITCH_11V11;
}

/**
 * Tunable game-feel parameters (equivalent to Unity ScriptableObject FeelConfig)
 */
export const TUNABLE_FEEL = {
  ballRadius: 0.0365 * 2.4, // scaled slightly for crisp mobile/desktop camera visibility
  gravity: 22.5,
  dryTurfFriction: 2.6,
  wetTurfFriction: 1.65,
  airDrag: 0.18,
  turfRestitution: 0.44,
  boardRestitution: 0.72,
  postRestitution: 0.78,
  baseRunSpeed: 7.4,
  sprintSpeedBonus: 3.4,
  dribbleSpeedFactor: 0.9,
  staminaDrainPerSec: 12.5,
  staminaRegenPerSec: 9.0,
  passMinSpeed: 13.5,
  passMaxSpeed: 26.0,
  shotMinSpeed: 18.0,
  shotMaxSpeed: 37.5,
  dragFlickMaxSpeed: 41.0,
  hitstopSec: 0.042,
  tackleRange: 2.1,
  stealCooldownSec: 0.65,
  shootoutDurationSec: 8.0,
  greenCardSec: 120, // scaled in-match by clock ratio
  yellowCardSec: 300,
};

export const RULE_PRESETS: Record<RuleSetId, RuleSetConfig> = {
  simulation: {
    id: 'simulation',
    name: 'FIH Simulation',
    quarterDurationSec: 180,
    enforceCircleRule: true,
    enforceBackstick: true,
    enforceFeet: true,
    enforceDangerousBall: true,
    enableCards: true,
    enableVideoReferral: true,
    enableAdvantage: true,
  },
  arcade: {
    id: 'arcade',
    name: 'Arcade Blitz',
    quarterDurationSec: 120,
    enforceCircleRule: false,
    enforceBackstick: false,
    enforceFeet: false,
    enforceDangerousBall: false,
    enableCards: false,
    enableVideoReferral: false,
    enableAdvantage: true,
  },
  custom: {
    id: 'custom',
    name: 'Custom Rules',
    quarterDurationSec: 180,
    enforceCircleRule: true,
    enforceBackstick: true,
    enforceFeet: false,
    enforceDangerousBall: true,
    enableCards: true,
    enableVideoReferral: true,
    enableAdvantage: true,
  },
};

export const TURF_PALETTES: Record<TurfVariant, { turf: string; apron: string; line: string }> = {
  blue: { turf: '#0E4DA4', apron: '#167A52', line: '#F8FAFC' },
  green: { turf: '#136F48', apron: '#0F4F35', line: '#F8FAFC' },
  pink: { turf: '#9D174D', apron: '#1E293B', line: '#F8FAFC' },
};

/**
 * Normalized formation coordinates in [-1, 1] x [-1, 1] where x = +1 attacks +X (away goal)
 */
export const FORMATIONS: Record<FormationId, Array<{ role: string; x: number; z: number }>> = {
  '4-3-3': [
    { role: 'GK', x: -0.94, z: 0 },
    { role: 'FB', x: -0.66, z: -0.68 },
    { role: 'CB', x: -0.72, z: -0.24 },
    { role: 'CB', x: -0.72, z: 0.24 },
    { role: 'FB', x: -0.66, z: 0.68 },
    { role: 'DM', x: -0.32, z: 0 },
    { role: 'CM', x: -0.14, z: -0.45 },
    { role: 'CM', x: -0.14, z: 0.45 },
    { role: 'Wing', x: 0.34, z: -0.68 },
    { role: 'CF', x: 0.44, z: 0 },
    { role: 'Wing', x: 0.34, z: 0.68 },
  ],
  '3-4-3': [
    { role: 'GK', x: -0.94, z: 0 },
    { role: 'CB', x: -0.7, z: -0.52 },
    { role: 'CB', x: -0.74, z: 0 },
    { role: 'CB', x: -0.7, z: 0.52 },
    { role: 'FB', x: -0.26, z: -0.72 },
    { role: 'CM', x: -0.24, z: -0.24 },
    { role: 'CM', x: -0.24, z: 0.24 },
    { role: 'FB', x: -0.26, z: 0.72 },
    { role: 'Wing', x: 0.36, z: -0.64 },
    { role: 'CF', x: 0.46, z: 0 },
    { role: 'Wing', x: 0.36, z: 0.64 },
  ],
  '4-4-2': [
    { role: 'GK', x: -0.94, z: 0 },
    { role: 'FB', x: -0.66, z: -0.66 },
    { role: 'CB', x: -0.72, z: -0.22 },
    { role: 'CB', x: -0.72, z: 0.22 },
    { role: 'FB', x: -0.66, z: 0.66 },
    { role: 'Wing', x: -0.1, z: -0.7 },
    { role: 'CM', x: -0.22, z: -0.24 },
    { role: 'CM', x: -0.22, z: 0.24 },
    { role: 'Wing', x: -0.1, z: 0.7 },
    { role: 'CF', x: 0.42, z: -0.28 },
    { role: 'CF', x: 0.42, z: 0.28 },
  ],
  '3-3-1-3': [
    { role: 'GK', x: -0.94, z: 0 },
    { role: 'CB', x: -0.7, z: -0.52 },
    { role: 'CB', x: -0.74, z: 0 },
    { role: 'CB', x: -0.7, z: 0.52 },
    { role: 'DM', x: -0.34, z: -0.42 },
    { role: 'DM', x: -0.38, z: 0 },
    { role: 'DM', x: -0.34, z: 0.42 },
    { role: 'AM', x: 0.08, z: 0 },
    { role: 'Wing', x: 0.4, z: -0.66 },
    { role: 'CF', x: 0.5, z: 0 },
    { role: 'Wing', x: 0.4, z: 0.66 },
  ],
  '5-3-2': [
    { role: 'GK', x: -0.94, z: 0 },
    { role: 'FB', x: -0.6, z: -0.76 },
    { role: 'CB', x: -0.74, z: -0.38 },
    { role: 'CB', x: -0.78, z: 0 },
    { role: 'CB', x: -0.74, z: 0.38 },
    { role: 'FB', x: -0.6, z: 0.76 },
    { role: 'DM', x: -0.28, z: 0 },
    { role: 'CM', x: -0.15, z: -0.42 },
    { role: 'CM', x: -0.15, z: 0.42 },
    { role: 'CF', x: 0.38, z: -0.26 },
    { role: 'CF', x: 0.38, z: 0.26 },
  ],
};

export const DEFAULT_SETTINGS: AccessibilitySettings = {
  colorblindMode: 'None',
  leftHandedLayout: false,
  oneButtonAssist: false,
  assistLevel: 'Assisted',
  subtitles: true,
  reducedMotion: false,
  hapticsEnabled: true,
  uiScale: 1.0,
  touchOpacity: 0.85,
  gameSpeed: 1.0,
  qualityTier: 'High',
  cameraMode: 'broadcast',
  showMiniRadar: true,
  audioVolume: 0.75,
  commentaryVoice: false,
};
