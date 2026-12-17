export type RegionId = 'Europe' | 'Asia' | 'Oceania' | 'Americas';

export type PlayerPosition = 'GK' | 'CB' | 'FB' | 'DM' | 'CM' | 'AM' | 'Wing' | 'CF';

export type PlayerTrait =
  | 'Corner Specialist'
  | 'Reverse Rocket'
  | 'Silky 3D'
  | 'Wall'
  | 'Engine'
  | 'Poacher';

export interface PlayerAttributes {
  pace: number;
  acceleration: number;
  stamina: number;
  dribbling: number;
  skills3d: number;
  passing: number;
  aerials: number;
  hittingPower: number;
  dragFlick: number;
  deflection: number;
  tackling: number;
  positioning: number;
  vision: number;
  composure: number;
  gkReflexes: number;
  gkPositioning: number;
  gkKicking: number;
}

export interface PlayerAppearance {
  skinTone: string;
  hairColor: string;
  hairStyle: 'short' | 'fade' | 'bun' | 'long' | 'buzz';
  stickColor: string;
  gripColor: string;
  helmetColor: string;
  shoeColor: string;
  build: 'lean' | 'athletic' | 'power';
}

export interface PlayerProfile {
  id: string;
  firstName: string;
  lastName: string;
  nationality: string;
  region: RegionId;
  clubId: string;
  number: number;
  age: number;
  position: PlayerPosition;
  isDragFlicker: boolean;
  traits: PlayerTrait[];
  overall: number;
  attributes: PlayerAttributes;
  appearance: PlayerAppearance;
}

export interface KitColors {
  primary: string;
  secondary: string;
  accent: string;
  gkPrimary: string;
  gkSecondary: string;
}

export type TacticalIdentity =
  | 'High Press'
  | 'Total Counter'
  | 'Possession Web'
  | 'Corner Powerhouse'
  | 'Iron Block';

export interface TeamProfile {
  id: string;
  name: string;
  shortName: string;
  city: string;
  country: string;
  region: RegionId;
  isNational: boolean;
  stadiumId: StadiumId;
  stadiumName: string;
  tacticalIdentity: TacticalIdentity;
  formation: FormationId;
  kit: KitColors;
  awayKit: KitColors;
  rating: number;
  starPlayerId: string;
  crestShape: 'shield' | 'diamond' | 'hexagon' | 'crest';
}

export type StadiumId = 'rainy_club' | 'national_centre' | 'neon_arena' | 'olympic_final';
export type TurfVariant = 'blue' | 'green' | 'pink';
export type WeatherMode = 'day' | 'golden' | 'night' | 'rain';
export type MatchFormat = '11v11' | 'hockey5s';
export type RuleSetId = 'simulation' | 'arcade' | 'custom';
export type DifficultyLevel = 'Rookie' | 'Pro' | 'World Class' | 'Legend';
export type FormationId = '4-3-3' | '3-4-3' | '4-4-2' | '3-3-1-3' | '5-3-2';
export type CameraModeId = 'broadcast' | 'end_to_end' | 'tactical' | 'player_lock' | 'set_piece' | 'shootout';
export type AssistLevel = 'Assisted' | 'Semi' | 'Manual';
export type QualityTier = 'Low' | 'Medium' | 'High' | 'ProMotion120';
export type ColorblindMode = 'None' | 'Protanopia' | 'Deuteranopia' | 'Tritanopia';

export interface RuleSetConfig {
  id: RuleSetId;
  name: string;
  quarterDurationSec: number;
  enforceCircleRule: boolean;
  enforceBackstick: boolean;
  enforceFeet: boolean;
  enforceDangerousBall: boolean;
  enableCards: boolean;
  enableVideoReferral: boolean;
  enableAdvantage: boolean;
}

export type BallState =
  | 'Free'
  | 'Controlled'
  | 'Passed'
  | 'Shot'
  | 'Aerial'
  | 'Deflected'
  | 'Dead';

export type ShotType =
  | 'hit'
  | 'slap'
  | 'push'
  | 'flick'
  | 'drag_flick'
  | 'reverse_hit'
  | 'tomahawk'
  | 'deflection'
  | 'aerial'
  | 'scoop';

export type SkillMoveId =
  | 'indian_dribble'
  | 'v_drag'
  | 'pull_back'
  | 'spin_360'
  | 'lift_3d'
  | 'jink'
  | 'reverse_drag';

export type CardType = 'green' | 'yellow' | 'red';

export type MatchPhase =
  | 'PreMatch'
  | 'Live'
  | 'FreeHit'
  | 'LongCorner'
  | 'Restart23m'
  | 'PenaltyCorner'
  | 'PenaltyStroke'
  | 'Shootout'
  | 'GoalReplay'
  | 'VideoReferral'
  | 'QuarterBreak'
  | 'FullTime';

export type GameModeId =
  | 'hub'
  | 'quick_match'
  | 'rise_career'
  | 'club_manager'
  | 'international_cup'
  | 'squad_builder'
  | 'skill_academy'
  | 'shootout_arena'
  | 'online_pvp'
  | 'challenges';

export interface MatchConfig {
  mode: GameModeId;
  format: MatchFormat;
  homeTeamId: string;
  awayTeamId: string;
  stadiumId: StadiumId;
  turf: TurfVariant;
  weather: WeatherMode;
  ruleSet: RuleSetConfig;
  difficulty: DifficultyLevel;
  homeFormation: FormationId;
  awayFormation: FormationId;
  playerLockId?: string;
  localTwoPlayer?: boolean;
  academyDrillId?: string;
}

export interface SinBinEntry {
  playerId: string;
  playerName: string;
  teamSide: 'home' | 'away';
  card: CardType;
  remainingSec: number;
}

export interface MatchEventLog {
  id: string;
  quarter: number;
  clockSec: number;
  type: 'goal' | 'save' | 'pc' | 'card' | 'foul' | 'referral' | 'skill';
  teamSide: 'home' | 'away';
  playerName: string;
  detail: string;
  timestamp: number;
}

export interface MatchStats {
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  homeCircleEntries: number;
  awayCircleEntries: number;
  homePCs: number;
  awayPCs: number;
  homePossessionTime: number;
  awayPossessionTime: number;
  homeSaves: number;
  awaySaves: number;
  homeTackles: number;
  awayTackles: number;
}

export interface MatchHudSnapshot {
  phase: MatchPhase;
  quarter: number;
  clockSec: number;
  homeScore: number;
  awayScore: number;
  stats: MatchStats;
  controlledPlayerName: string;
  controlledPlayerNumber: number;
  controlledPlayerStamina: number;
  controlledInCircle: boolean;
  shotCharge: number;
  passCharge: number;
  ballState: BallState;
  ballSpeedKmh: number;
  homeReferrals: number;
  awayReferrals: number;
  sinBins: SinBinEntry[];
  advantageSide: 'home' | 'away' | null;
  lastCallBanner: { title: string; subtitle: string; accent: string; expiresAt: number } | null;
  referralResult: {
    requestedBy: 'home' | 'away';
    claim: string;
    upheld: boolean;
    reason: string;
  } | null;
  commentaryLine: string;
  events: MatchEventLog[];
  shootoutRound: number;
  shootoutHomeMarks: boolean[];
  shootoutAwayMarks: boolean[];
  shootoutTimerSec: number;
  pcPhaseLabel: string;
  academyScore?: number;
  academyTarget?: number;
  academyPrompt?: string;
}

export interface AccessibilitySettings {
  colorblindMode: ColorblindMode;
  leftHandedLayout: boolean;
  oneButtonAssist: boolean;
  assistLevel: AssistLevel;
  subtitles: boolean;
  reducedMotion: boolean;
  hapticsEnabled: boolean;
  uiScale: number;
  touchOpacity: number;
  gameSpeed: number;
  qualityTier: QualityTier;
  cameraMode: CameraModeId;
  showMiniRadar: boolean;
  audioVolume: number;
  commentaryVoice: boolean;
}

export interface ChallengeItem {
  id: string;
  title: string;
  description: string;
  cadence: 'Daily' | 'Weekly';
  progress: number;
  target: number;
  xpReward: number;
  rewardLabel: string;
  completed: boolean;
}

export interface RiseChapter {
  id: number;
  title: string;
  clubId: string;
  opponentId: string;
  weather: WeatherMode;
  stadiumId: StadiumId;
  format: MatchFormat;
  speaker: string;
  role: string;
  dialogue: string;
  objective: string;
  completed: boolean;
}

export interface UserProgression {
  xp: number;
  level: number;
  seasonTier: number;
  unlockedStickColors: string[];
  unlockedCelebrations: string[];
  collectedPlayerIds: string[];
  activeSquadIds: string[];
  risePlayer: {
    firstName: string;
    lastName: string;
    position: PlayerPosition;
    chapterIndex: number;
    rating: number;
    skillPoints: number;
    attributes: Partial<PlayerAttributes>;
    appearance: PlayerAppearance;
    matchesPlayed: number;
    goalsScored: number;
  };
  managerSeason: {
    clubId: string;
    week: number;
    standings: Record<string, { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; pts: number }>;
    trainingFocus: 'Attacking' | 'Defense' | 'Penalty Corners' | 'Conditioning';
  };
  challenges: ChallengeItem[];
  highScores: Record<string, number>;
}
