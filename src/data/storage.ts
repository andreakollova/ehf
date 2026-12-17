import { DEFAULT_SETTINGS } from '../core/tuning';
import type { AccessibilitySettings, UserProgression } from '../core/types';
import { INITIAL_CHALLENGES } from './campaigns';
import { ALL_PLAYERS } from './players';
import { GHL_CLUBS } from './teams';

const PROGRESSION_KEY = 'stick_hockey_progression_v1';
const SETTINGS_KEY = 'stick_hockey_settings_v1';

export interface OnlineMatchmakingService {
  findMatch(ranked: boolean): Promise<{ roomId: string; opponentName: string; pingMs: number; division: string }>;
}

export interface CloudSaveService {
  syncUp(data: UserProgression): Promise<boolean>;
  syncDown(): Promise<UserProgression | null>;
}

export const StubOnlineService: OnlineMatchmakingService = {
  async findMatch(ranked: boolean) {
    await new Promise((r) => setTimeout(r, 700));
    return {
      roomId: `ghl_${Math.random().toString(36).slice(2, 8)}`,
      opponentName: ranked ? 'VanDijk_NL99 (Div 2)' : 'KalingaStick_IN (Casual)',
      pingMs: 28,
      division: ranked ? 'Division 2 · Mint' : 'Friendly Lobby',
    };
  },
};

export const StubCloudSave: CloudSaveService = {
  async syncUp() {
    return true;
  },
  async syncDown() {
    return null;
  },
};

export function createDefaultProgression(): UserProgression {
  const starterClub = GHL_CLUBS[0];
  const starterPlayers = ALL_PLAYERS.filter((p) => p.clubId === starterClub.id).map((p) => p.id);
  const standings: UserProgression['managerSeason']['standings'] = {};
  GHL_CLUBS.forEach((c) => {
    standings[c.id] = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 };
  });

  return {
    xp: 450,
    level: 3,
    seasonTier: 2,
    unlockedStickColors: ['#3DFFB8', '#F43F5E', '#38BDF8'],
    unlockedCelebrations: ['Turf Slide', 'Stick Salute', 'Fist Pump'],
    collectedPlayerIds: starterPlayers,
    activeSquadIds: starterPlayers,
    risePlayer: {
      firstName: 'Alex',
      lastName: 'Vance',
      position: 'CF',
      chapterIndex: 0,
      rating: 71,
      skillPoints: 3,
      attributes: {
        pace: 76,
        dribbling: 74,
        skills3d: 72,
        hittingPower: 75,
        dragFlick: 70,
        deflection: 73,
      },
      appearance: {
        skinTone: '#E8B896',
        hairColor: '#18181B',
        hairStyle: 'fade',
        stickColor: '#3DFFB8',
        gripColor: '#0F172A',
        helmetColor: '#3DFFB8',
        shoeColor: '#FFFFFF',
        build: 'athletic',
      },
      matchesPlayed: 0,
      goalsScored: 0,
    },
    managerSeason: {
      clubId: 'ghl_rotterdam',
      week: 1,
      standings,
      trainingFocus: 'Attacking',
    },
    challenges: INITIAL_CHALLENGES,
    highScores: {
      shootout: 0,
      academy: 0,
    },
  };
}

export function loadProgression(): UserProgression {
  try {
    const raw = localStorage.getItem(PROGRESSION_KEY);
    if (!raw) return createDefaultProgression();
    return { ...createDefaultProgression(), ...JSON.parse(raw) };
  } catch {
    return createDefaultProgression();
  }
}

export function saveProgression(prog: UserProgression): void {
  try {
    localStorage.setItem(PROGRESSION_KEY, JSON.stringify(prog));
  } catch {
    // ignore storage quota issues
  }
}

export function loadSettings(): AccessibilitySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AccessibilitySettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
