import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Award,
  Flame,
  Globe,
  Play,
  Settings,
  Shield,
  Sliders,
  Trophy,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { RULE_PRESETS } from './core/tuning';
import type {
  AccessibilitySettings,
  CameraModeId,
  GameModeId,
  MatchConfig,
  MatchHudSnapshot,
  UserProgression,
} from './core/types';
import { loadProgression, loadSettings, saveProgression, saveSettings } from './data/storage';
import { getTeamById } from './data/teams';
import { HockeyViewport } from './engine/HockeyViewport';
import type { InputState, MatchSimulation } from './engine/matchSimulation';
import { MatchHud } from './ui/MatchHud';
import { ModeModals } from './ui/ModeModals';
import { TeamCrest } from './ui/TeamCrest';

const HUB_CONFIG: MatchConfig = {
  mode: 'hub',
  format: '11v11',
  homeTeamId: 'ghl_rotterdam',
  awayTeamId: 'ghl_perth',
  stadiumId: 'neon_arena',
  turf: 'blue',
  weather: 'night',
  ruleSet: RULE_PRESETS.simulation,
  difficulty: 'Pro',
  homeFormation: '4-3-3',
  awayFormation: '3-3-1-3',
};

const EMPTY_HUD: MatchHudSnapshot = {
  phase: 'Live',
  quarter: 1,
  clockSec: 180,
  homeScore: 0,
  awayScore: 0,
  stats: {
    homeGoals: 0,
    awayGoals: 0,
    homeShots: 0,
    awayShots: 0,
    homeCircleEntries: 0,
    awayCircleEntries: 0,
    homePCs: 0,
    awayPCs: 0,
    homePossessionTime: 0,
    awayPossessionTime: 0,
    homeSaves: 0,
    awaySaves: 0,
    homeTackles: 0,
    awayTackles: 0,
  },
  controlledPlayerName: 'T. van Dijk',
  controlledPlayerNumber: 9,
  controlledPlayerStamina: 100,
  controlledInCircle: false,
  shotCharge: 0,
  passCharge: 0,
  ballState: 'Free',
  ballSpeedKmh: 0,
  homeReferrals: 1,
  awayReferrals: 1,
  sinBins: [],
  advantageSide: null,
  lastCallBanner: null,
  referralResult: null,
  commentaryLine: '',
  events: [],
  shootoutRound: 1,
  shootoutHomeMarks: [],
  shootoutAwayMarks: [],
  shootoutTimerSec: 8,
  pcPhaseLabel: '',
};

export default function App() {
  const [progression, setProgression] = useState<UserProgression>(() => loadProgression());
  const [settings, setSettings] = useState<AccessibilitySettings>(() => loadSettings());
  const [activeConfig, setActiveConfig] = useState<MatchConfig>(HUB_CONFIG);
  const [inMatch, setInMatch] = useState(false);
  const [paused, setPaused] = useState(false);
  const [activeModal, setActiveModal] = useState<Exclude<GameModeId, 'hub'> | 'settings' | 'season_pass' | null>(null);
  const [hudSnapshot, setHudSnapshot] = useState<MatchHudSnapshot>(EMPTY_HUD);

  const simRef = useRef<MatchSimulation | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<InputState>({
    moveX: 0,
    moveZ: 0,
    sprint: false,
    passHeld: false,
    shootHeld: false,
    tacklePressed: false,
    switchPressed: false,
    skillPressed: false,
    aerialPressed: false,
    pressCallHeld: false,
    p2MoveX: 0,
    p2MoveZ: 0,
    p2Sprint: false,
    p2PassPressed: false,
    p2ShootPressed: false,
    p2TacklePressed: false,
  });

  const updateProgression = useCallback((next: UserProgression) => {
    setProgression(next);
    saveProgression(next);
  }, []);

  const updateSettings = useCallback((next: AccessibilitySettings) => {
    setSettings(next);
    saveSettings(next);
    soundEngine.setVolume(next.audioVolume);
    soundEngine.setCommentaryVoice(next.commentaryVoice);
  }, []);

  const launchMatch = useCallback((cfg: MatchConfig) => {
    soundEngine.unlock();
    soundEngine.startCrowdAmbience();
    soundEngine.playUiTick();
    setActiveModal(null);
    setPaused(false);
    setActiveConfig(cfg);
    setInMatch(true);
  }, []);

  const handleExitMatch = useCallback(() => {
    soundEngine.playUiTick();
    setInMatch(false);
    setPaused(false);
    setActiveConfig(HUB_CONFIG);
  }, []);

  const handleCycleCamera = useCallback(() => {
    const order: CameraModeId[] = ['broadcast', 'end_to_end', 'tactical', 'player_lock'];
    const nextIdx = (order.indexOf(settings.cameraMode) + 1) % order.length;
    updateSettings({ ...settings, cameraMode: order[nextIdx] });
    soundEngine.playUiTick();
  }, [settings, updateSettings]);

  const handleMatchFinishRecord = useCallback(
    (snap: MatchHudSnapshot) => {
      const earnedXp = 120 + snap.homeScore * 40 + (snap.homeScore > snap.awayScore ? 100 : 0);
      const newXp = progression.xp + earnedXp;
      const newLevel = Math.floor(newXp / 500) + 1;

      const updatedRise =
        activeConfig.mode === 'rise_career'
          ? {
              ...progression.risePlayer,
              matchesPlayed: progression.risePlayer.matchesPlayed + 1,
              goalsScored: progression.risePlayer.goalsScored + snap.homeScore,
              skillPoints: progression.risePlayer.skillPoints + 1,
              chapterIndex:
                snap.homeScore >= snap.awayScore
                  ? Math.min(3, progression.risePlayer.chapterIndex + 1)
                  : progression.risePlayer.chapterIndex,
            }
          : progression.risePlayer;

      updateProgression({
        ...progression,
        xp: newXp,
        level: newLevel,
        seasonTier: Math.min(10, Math.floor(newXp / 350) + 1),
        risePlayer: updatedRise,
      });
    },
    [activeConfig.mode, progression, updateProgression]
  );

  const featuredClub = useMemo(() => getTeamById(progression.managerSeason.clubId), [progression.managerSeason.clubId]);

  const modeCards: Array<{
    id: Exclude<GameModeId, 'hub'>;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accent?: boolean;
  }> = [
    {
      id: 'quick_match',
      title: 'Quick Match',
      subtitle: '11v11 or Hockey5s · Any stadium',
      icon: <Play className="h-4 w-4" />,
      accent: true,
    },
    {
      id: 'shootout_arena',
      title: 'Shootout Arena',
      subtitle: '60s 1v1 duels vs GK',
      icon: <Zap className="h-4 w-4" />,
    },
    {
      id: 'rise_career',
      title: 'Rise Career',
      subtitle: `Ch.${progression.risePlayer.chapterIndex + 1} · Be a Pro`,
      icon: <Flame className="h-4 w-4" />,
    },
    {
      id: 'club_manager',
      title: 'Club Manager',
      subtitle: `GHL Week ${progression.managerSeason.week}`,
      icon: <Shield className="h-4 w-4" />,
    },
    {
      id: 'international_cup',
      title: 'International Cup',
      subtitle: '24 Nations · World Finals',
      icon: <Globe className="h-4 w-4" />,
    },
    {
      id: 'squad_builder',
      title: 'Squad Builder',
      subtitle: `${progression.collectedPlayerIds.length} Players Earned`,
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: 'skill_academy',
      title: 'Skill Academy',
      subtitle: 'FIH Rules & Drag Flicks',
      icon: <Award className="h-4 w-4" />,
    },
    {
      id: 'online_pvp',
      title: 'Online PvP',
      subtitle: 'Ranked Divisions',
      icon: <Wifi className="h-4 w-4" />,
    },
  ];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0B0D12]">
      {/* LIVE 3D STADIUM VIEWPORT */}
      <HockeyViewport
        config={activeConfig}
        settings={settings}
        isHubMode={!inMatch}
        paused={paused}
        inputRef={inputRef}
        simRef={simRef}
        canvasRef={canvasRef}
        onHudUpdate={setHudSnapshot}
      />

      {/* IN-MATCH BROADCAST HUD */}
      {inMatch && (
        <MatchHud
          config={activeConfig}
          settings={settings}
          snapshot={hudSnapshot}
          paused={paused}
          simRef={simRef}
          inputRef={inputRef}
          canvasRef={canvasRef}
          onTogglePause={() => setPaused((p) => !p)}
          onExitMatch={handleExitMatch}
          onCycleCamera={handleCycleCamera}
          onMatchFinishRecord={handleMatchFinishRecord}
        />
      )}

      {/* HOME HUB OVERLAY (Live 3D Warmup Scene Behind, One-Thumb Bottom Dock) */}
      {!inMatch && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-8 bg-gradient-to-t from-[#0B0D12]/90 via-[#0B0D12]/20 to-[#0B0D12]/70">
          {/* Top Bar: 3-zone clean layout */}
          <header className="pointer-events-auto flex items-center justify-between gap-8">
            <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
              <div className="h-7 w-1.5 bg-[#3DFFB8]" />
              <span className="font-display text-3xl font-extrabold tracking-wider text-white">STICK</span>
            </div>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
              <button
                onClick={() => setActiveModal('challenges')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Challenges
              </button>
              <button
                onClick={() => setActiveModal('season_pass')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Season Pass
              </button>
              <button
                onClick={() => setActiveModal('skill_academy')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Academy
              </button>
              <button
                onClick={() => setActiveModal('settings')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Settings
              </button>
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300">
                <TeamCrest team={featuredClub} size={24} />
                <span>LVL {progression.level}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-[#3DFFB8]">{progression.xp} XP</span>
              </div>
              <button
                onClick={() =>
                  launchMatch({
                    mode: 'quick_match',
                    format: '11v11',
                    homeTeamId: featuredClub.id,
                    awayTeamId: 'ghl_perth',
                    stadiumId: 'olympic_final',
                    turf: 'blue',
                    weather: 'night',
                    ruleSet: RULE_PRESETS.simulation,
                    difficulty: 'Pro',
                    homeFormation: featuredClub.formation,
                    awayFormation: '3-3-1-3',
                  })
                }
                className="rounded-lg bg-[#3DFFB8] px-4 py-2 text-xs font-extrabold text-[#0B0D12] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Instant Kick-Off
              </button>
            </div>
          </header>

          {/* Hero Identity (Left-aligned, leaving center 3D warming-up player unobstructed) */}
          <div className="max-w-lg my-auto pointer-events-none">
            <div className="text-xs font-semibold text-[#3DFFB8] tracking-wide">
              GLOBAL HOCKEY LEAGUE · FIH SIMULATION
            </div>
            <h1 className="font-display text-5xl sm:text-6xl font-extrabold text-white leading-[0.95] mt-2 text-balance">
              THE FASTEST TEAM SPORT ON TURF.
            </h1>
            <p className="text-sm text-slate-300 mt-3 max-w-md">
              Master drag flicks, 3D lifts, and split-second circle deflections across 40 clubs and nations.
            </p>
          </div>

          {/* Bottom Mode Dock (One-thumb landscape reachable) */}
          <div className="pointer-events-auto flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs text-slate-400">
                Select Mode · Touch Joystick + Keyboard (WASD, Space, E, Q, F) + Gamepad Ready
              </div>
              <button
                onClick={() => setActiveModal('settings')}
                className="md:hidden flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {modeCards.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    soundEngine.playUiTick();
                    if (m.id === 'shootout_arena') {
                      launchMatch({
                        mode: 'shootout_arena',
                        format: '11v11',
                        homeTeamId: featuredClub.id,
                        awayTeamId: 'ghl_antwerp',
                        stadiumId: 'neon_arena',
                        turf: 'blue',
                        weather: 'night',
                        ruleSet: RULE_PRESETS.simulation,
                        difficulty: 'Pro',
                        homeFormation: '4-3-3',
                        awayFormation: '4-3-3',
                      });
                    } else {
                      setActiveModal(m.id);
                    }
                  }}
                  className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-transform hover:-translate-y-0.5 cursor-pointer ${
                    m.accent
                      ? 'bg-[#3DFFB8] border-[#3DFFB8] text-[#0B0D12]'
                      : 'bg-[#0B0D12]/90 border-white/15 text-white hover:border-[#3DFFB8]/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={m.accent ? 'text-[#0B0D12]' : 'text-[#3DFFB8]'}>{m.icon}</span>
                    <Trophy className={`h-3 w-3 opacity-0 group-hover:opacity-60 transition-opacity`} />
                  </div>
                  <div className="mt-2">
                    <div className="font-display text-lg font-bold leading-tight whitespace-nowrap truncate">
                      {m.title}
                    </div>
                    <div className={`text-[11px] truncate ${m.accent ? 'text-[#0B0D12]/80 font-medium' : 'text-slate-400'}`}>
                      {m.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODE MODALS */}
      {activeModal && (
        <ModeModals
          activeModal={activeModal}
          progression={progression}
          settings={settings}
          onClose={() => setActiveModal(null)}
          onLaunchMatch={launchMatch}
          onUpdateProgression={updateProgression}
          onUpdateSettings={updateSettings}
        />
      )}
    </div>
  );
}
