import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Globe,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { RULE_PRESETS } from '../core/tuning';
import type {
  AccessibilitySettings,
  AssistLevel,
  ColorblindMode,
  DifficultyLevel,
  FormationId,
  GameModeId,
  MatchConfig,
  MatchFormat,
  QualityTier,
  RuleSetId,
  StadiumId,
  TurfVariant,
  UserProgression,
  WeatherMode,
} from '../core/types';
import { ACADEMY_DRILLS, RISE_CHAPTERS } from '../data/campaigns';
import { ALL_PLAYERS, getTeamRoster } from '../data/players';
import { StubOnlineService } from '../data/storage';
import { ALL_TEAMS, GHL_CLUBS, INTERNATIONAL_TEAMS, getTeamById } from '../data/teams';
import { TeamCrest } from './TeamCrest';

interface ModeModalProps {
  activeModal: Exclude<GameModeId, 'hub'> | 'settings' | 'season_pass';
  progression: UserProgression;
  settings: AccessibilitySettings;
  onClose: () => void;
  onLaunchMatch: (cfg: MatchConfig) => void;
  onUpdateProgression: (next: UserProgression) => void;
  onUpdateSettings: (next: AccessibilitySettings) => void;
}

export const ModeModals: React.FC<ModeModalProps> = ({
  activeModal,
  progression,
  settings,
  onClose,
  onLaunchMatch,
  onUpdateProgression,
  onUpdateSettings,
}) => {
  // Quick match state
  const [qmFormat, setQmFormat] = useState<MatchFormat>('11v11');
  const [qmHome, setQmHome] = useState('ghl_rotterdam');
  const [qmAway, setQmAway] = useState('ghl_perth');
  const [qmStadium, setQmStadium] = useState<StadiumId>('olympic_final');
  const [qmTurf, setQmTurf] = useState<TurfVariant>('blue');
  const [qmWeather, setQmWeather] = useState<WeatherMode>('night');
  const [qmRules, setQmRules] = useState<RuleSetId>('simulation');
  const [qmDiff, setQmDiff] = useState<DifficultyLevel>('Pro');
  const [qmLocal2P, setQmLocal2P] = useState(false);

  // International Cup state
  const [cupNation, setCupNation] = useState('nat_ned');
  const [cupOpponent, setCupOpponent] = useState('nat_aus');

  // Online PvP stub state
  const [pvpStatus, setPvpStatus] = useState<string | null>(null);
  const [pvpMatch, setPvpMatch] = useState<{ roomId: string; opponentName: string; pingMs: number; division: string } | null>(null);

  // Squad Builder filter
  const [squadFilterRegion, setSquadFilterRegion] = useState<string>('All');

  const closeWithTick = () => {
    soundEngine.playUiTick();
    onClose();
  };

  const renderQuickMatch = () => {
    const homeTeam = getTeamById(qmHome);
    const awayTeam = getTeamById(qmAway);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-white">QUICK MATCH</h2>
            <p className="text-xs text-slate-400">FIH 11v11 or Boarded Hockey5s · Any club or nation</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1">
            {(['11v11', 'hockey5s'] as MatchFormat[]).map((fmt) => (
              <button
                key={fmt}
                onClick={() => {
                  soundEngine.playUiTick();
                  setQmFormat(fmt);
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  qmFormat === fmt ? 'bg-[#3DFFB8] text-[#0B0D12]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {fmt === '11v11' ? '11v11 Regulation' : 'HOCKEY5s Boarded'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <TeamCrest team={homeTeam} size={42} />
              <div className="flex-1">
                <div className="text-xs text-slate-400">Home Team (Player 1)</div>
                <select
                  value={qmHome}
                  onChange={(e) => setQmHome(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-2 text-sm font-semibold text-white"
                >
                  {ALL_TEAMS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.rating} OVR)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="text-xs text-slate-400">
              {homeTeam.city} · {homeTeam.tacticalIdentity} · {homeTeam.formation}
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <TeamCrest team={awayTeam} size={42} />
              <div className="flex-1">
                <div className="text-xs text-slate-400">Away Team ({qmLocal2P ? 'Player 2' : 'CPU AI'})</div>
                <select
                  value={qmAway}
                  onChange={(e) => setQmAway(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-2 text-sm font-semibold text-white"
                >
                  {ALL_TEAMS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.rating} OVR)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="text-xs text-slate-400">
              {awayTeam.city} · {awayTeam.tacticalIdentity} · {awayTeam.formation}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-xs text-slate-400">Stadium</label>
            <select
              value={qmStadium}
              onChange={(e) => setQmStadium(e.target.value as StadiumId)}
              className="mt-1 w-full rounded-lg bg-[#0B0D12] border border-white/15 px-2.5 py-2 text-xs text-white"
            >
              <option value="olympic_final">Olympic Final Bowl</option>
              <option value="neon_arena">Neon Night Arena</option>
              <option value="national_centre">National Centre</option>
              <option value="rainy_club">Brookside Club Ground</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400">Turf Surface</label>
            <select
              value={qmTurf}
              onChange={(e) => setQmTurf(e.target.value as TurfVariant)}
              className="mt-1 w-full rounded-lg bg-[#0B0D12] border border-white/15 px-2.5 py-2 text-xs text-white"
            >
              <option value="blue">Olympic Blue</option>
              <option value="green">Classic Green</option>
              <option value="pink">Electric Pink</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400">Weather & Light</label>
            <select
              value={qmWeather}
              onChange={(e) => setQmWeather(e.target.value as WeatherMode)}
              className="mt-1 w-full rounded-lg bg-[#0B0D12] border border-white/15 px-2.5 py-2 text-xs text-white"
            >
              <option value="night">Floodlit Night</option>
              <option value="day">Crisp Daylight</option>
              <option value="golden">Golden Hour</option>
              <option value="rain">Rain (Fast Wet Turf)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400">Rules & Difficulty</label>
            <select
              value={`${qmRules}:${qmDiff}`}
              onChange={(e) => {
                const [r, d] = e.target.value.split(':');
                setQmRules(r as RuleSetId);
                setQmDiff(d as DifficultyLevel);
              }}
              className="mt-1 w-full rounded-lg bg-[#0B0D12] border border-white/15 px-2.5 py-2 text-xs text-white"
            >
              <option value="simulation:Rookie">FIH Sim · Rookie</option>
              <option value="simulation:Pro">FIH Sim · Pro</option>
              <option value="simulation:World Class">FIH Sim · World Class</option>
              <option value="simulation:Legend">FIH Sim · Legend</option>
              <option value="arcade:Pro">Arcade Blitz · Pro</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={qmLocal2P}
              onChange={(e) => setQmLocal2P(e.target.checked)}
              className="accent-[#3DFFB8]"
            />
            <span>Local 2-Player Split Keyboard (P2: Arrows + Enter/Period/Comma)</span>
          </label>
          <button
            onClick={() =>
              onLaunchMatch({
                mode: 'quick_match',
                format: qmFormat,
                homeTeamId: qmHome,
                awayTeamId: qmAway,
                stadiumId: qmStadium,
                turf: qmTurf,
                weather: qmWeather,
                ruleSet: RULE_PRESETS[qmRules],
                difficulty: qmDiff,
                homeFormation: homeTeam.formation,
                awayFormation: awayTeam.formation,
                localTwoPlayer: qmLocal2P,
              })
            }
            className="flex items-center gap-2 rounded-lg bg-[#3DFFB8] px-6 py-3 text-sm font-extrabold text-[#0B0D12] hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Push Back Now</span>
          </button>
        </div>
      </div>
    );
  };

  const renderRiseCareer = () => {
    const rp = progression.risePlayer;
    const chapter = RISE_CHAPTERS[Math.min(rp.chapterIndex, RISE_CHAPTERS.length - 1)];
    const upgradeAttr = (key: keyof typeof rp.attributes) => {
      if (rp.skillPoints <= 0) return;
      soundEngine.playUiTick();
      onUpdateProgression({
        ...progression,
        risePlayer: {
          ...rp,
          skillPoints: rp.skillPoints - 1,
          rating: rp.rating + 1,
          attributes: {
            ...rp.attributes,
            [key]: Math.min(99, (rp.attributes[key] ?? 72) + 2),
          },
        },
      });
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-white">RISE · BE A PRO CAREER</h2>
            <p className="text-xs text-slate-400">
              {rp.firstName} {rp.lastName} · #{rp.position} · {rp.rating} OVR · {rp.goalsScored} Career Goals
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-[#3DFFB8] font-bold">Skill Points: {rp.skillPoints}</div>
            <div className="text-xs text-slate-400">Chapter {chapter.id} of {RISE_CHAPTERS.length}</div>
          </div>
        </div>

        {/* Comic Panel Story Beat */}
        <div className="rounded-xl bg-white/5 border border-white/15 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-display text-xl font-bold text-[#3DFFB8]">CHAPTER {chapter.id}: {chapter.title.toUpperCase()}</span>
            <span className="text-xs text-slate-400">{chapter.speaker} · {chapter.role}</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">“{chapter.dialogue}”</p>
          <div className="text-xs font-semibold text-amber-300 pt-1">Objective: {chapter.objective}</div>
        </div>

        {/* Player Customizer + Skill Tree */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-3">
            <div className="text-xs font-bold text-slate-300">PLAYER IDENTITY & STICK</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={rp.firstName}
                onChange={(e) =>
                  onUpdateProgression({ ...progression, risePlayer: { ...rp, firstName: e.target.value } })
                }
                placeholder="First Name"
                className="rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-1.5 text-xs text-white"
              />
              <input
                value={rp.lastName}
                onChange={(e) =>
                  onUpdateProgression({ ...progression, risePlayer: { ...rp, lastName: e.target.value } })
                }
                placeholder="Last Name"
                className="rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Stick Color:</span>
              {progression.unlockedStickColors.map((c) => (
                <button
                  key={c}
                  onClick={() =>
                    onUpdateProgression({
                      ...progression,
                      risePlayer: { ...rp, appearance: { ...rp.appearance, stickColor: c } },
                    })
                  }
                  className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                    rp.appearance.stickColor === c ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-2">
            <div className="text-xs font-bold text-slate-300">SKILL TREE UPGRADES (TAP TO SPEND SP)</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(['pace', 'dribbling', 'skills3d', 'hittingPower', 'dragFlick', 'deflection'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => upgradeAttr(k)}
                  disabled={rp.skillPoints <= 0}
                  className="flex items-center justify-between rounded-lg bg-[#0B0D12] border border-white/10 px-3 py-2 hover:border-[#3DFFB8] disabled:opacity-50 cursor-pointer"
                >
                  <span className="capitalize text-slate-300">{k}</span>
                  <span className="font-mono-tabular font-bold text-[#3DFFB8]">{rp.attributes[k] ?? 72} +</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={() =>
              onLaunchMatch({
                mode: 'rise_career',
                format: chapter.format,
                homeTeamId: chapter.clubId,
                awayTeamId: chapter.opponentId,
                stadiumId: chapter.stadiumId,
                turf: chapter.id === 1 ? 'green' : 'blue',
                weather: chapter.weather,
                ruleSet: RULE_PRESETS.simulation,
                difficulty: chapter.id >= 3 ? 'World Class' : 'Pro',
                homeFormation: getTeamById(chapter.clubId).formation,
                awayFormation: getTeamById(chapter.opponentId).formation,
                playerLockId: `p_${chapter.clubId}_9`,
              })
            }
            className="flex items-center gap-2 rounded-lg bg-[#3DFFB8] px-6 py-3 text-sm font-extrabold text-[#0B0D12] hover:opacity-90 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Play Chapter {chapter.id} (Player-Lock Cam)</span>
          </button>
        </div>
      </div>
    );
  };

  const renderClubManager = () => {
    const ms = progression.managerSeason;
    const myClub = getTeamById(ms.clubId);
    const sorted = [...GHL_CLUBS].sort((a, b) => {
      const sa = ms.standings[a.id];
      const sb = ms.standings[b.id];
      return (sb?.pts ?? 0) - (sa?.pts ?? 0) || (sb?.gf ?? 0) - (sb?.ga ?? 0) - ((sa?.gf ?? 0) - (sa?.ga ?? 0));
    });
    const opponent = GHL_CLUBS[(GHL_CLUBS.findIndex((c) => c.id === ms.clubId) + ms.week) % GHL_CLUBS.length];

    const simMatchday = () => {
      soundEngine.playUiTick();
      const nextStandings = { ...ms.standings };
      for (let i = 0; i < GHL_CLUBS.length; i += 2) {
        const t1 = GHL_CLUBS[i];
        const t2 = GHL_CLUBS[(i + ms.week) % GHL_CLUBS.length];
        if (t1.id === t2.id) continue;
        const g1 = Math.floor(Math.random() * 5);
        const g2 = Math.floor(Math.random() * 4);
        const s1 = { ...nextStandings[t1.id] };
        const s2 = { ...nextStandings[t2.id] };
        s1.played++;
        s2.played++;
        s1.gf += g1;
        s1.ga += g2;
        s2.gf += g2;
        s2.ga += g1;
        if (g1 > g2) {
          s1.won++;
          s1.pts += 3;
          s2.lost++;
        } else if (g2 > g1) {
          s2.won++;
          s2.pts += 3;
          s1.lost++;
        } else {
          s1.drawn++;
          s2.drawn++;
          s1.pts++;
          s2.pts++;
        }
        nextStandings[t1.id] = s1;
        nextStandings[t2.id] = s2;
      }
      onUpdateProgression({
        ...progression,
        managerSeason: { ...ms, week: ms.week + 1, standings: nextStandings },
      });
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <TeamCrest team={myClub} size={38} />
            <div>
              <h2 className="font-display text-3xl font-extrabold text-white">CLUB MANAGER · GHL SEASON</h2>
              <p className="text-xs text-slate-400">Week {ms.week} · Managing {myClub.name}</p>
            </div>
          </div>
          <select
            value={ms.clubId}
            onChange={(e) =>
              onUpdateProgression({ ...progression, managerSeason: { ...ms, clubId: e.target.value } })
            }
            className="rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-2 text-xs text-white"
          >
            {GHL_CLUBS.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 max-h-64 overflow-y-auto stick-scroll rounded-xl border border-white/10 bg-white/5">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0B0D12] text-slate-400">
                <tr>
                  <th className="p-2.5">Club</th>
                  <th className="p-2.5">P</th>
                  <th className="p-2.5">W</th>
                  <th className="p-2.5">GD</th>
                  <th className="p-2.5 text-right">PTS</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((club, idx) => {
                  const st = ms.standings[club.id] ?? { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 };
                  return (
                    <tr
                      key={club.id}
                      className={`border-t border-white/5 ${
                        club.id === ms.clubId ? 'bg-[#3DFFB8]/15 text-white font-semibold' : 'text-slate-300'
                      }`}
                    >
                      <td className="p-2 flex items-center gap-2">
                        <span className="font-mono-tabular text-slate-500 w-4">{idx + 1}</span>
                        <TeamCrest team={club} size={20} />
                        <span>{club.name}</span>
                      </td>
                      <td className="p-2 font-mono-tabular">{st.played}</td>
                      <td className="p-2 font-mono-tabular">{st.won}</td>
                      <td className="p-2 font-mono-tabular">{st.gf - st.ga}</td>
                      <td className="p-2 font-mono-tabular text-right font-bold text-[#3DFFB8]">{st.pts}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="text-xs font-bold text-slate-300">TRAINING FOCUS</div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {(['Attacking', 'Defense', 'Penalty Corners', 'Conditioning'] as const).map((focus) => (
                  <button
                    key={focus}
                    onClick={() =>
                      onUpdateProgression({ ...progression, managerSeason: { ...ms, trainingFocus: focus } })
                    }
                    className={`rounded-lg px-2 py-2 text-[11px] font-semibold cursor-pointer ${
                      ms.trainingFocus === focus ? 'bg-[#3DFFB8] text-[#0B0D12]' : 'bg-[#0B0D12] text-slate-300'
                    }`}
                  >
                    {focus}
                  </button>
                ))}
              </div>
              <div className="mt-4 text-xs text-slate-400">
                Next Fixture: <span className="text-white font-semibold">{myClub.shortName} vs {opponent.shortName}</span>
              </div>
            </div>
            <div className="space-y-2">
              <button
                onClick={simMatchday}
                className="w-full rounded-lg bg-white/10 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
              >
                Simulate Week {ms.week}
              </button>
              <button
                onClick={() =>
                  onLaunchMatch({
                    mode: 'club_manager',
                    format: '11v11',
                    homeTeamId: ms.clubId,
                    awayTeamId: opponent.id,
                    stadiumId: myClub.stadiumId,
                    turf: 'blue',
                    weather: 'night',
                    ruleSet: RULE_PRESETS.simulation,
                    difficulty: 'Pro',
                    homeFormation: myClub.formation,
                    awayFormation: opponent.formation,
                  })
                }
                className="w-full rounded-lg bg-[#3DFFB8] py-2.5 text-xs font-extrabold text-[#0B0D12] hover:opacity-90 cursor-pointer"
              >
                Manage & Play Matchday
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderInternationalCup = () => {
    const nation = getTeamById(cupNation);
    const opp = getTeamById(cupOpponent);
    return (
      <div className="space-y-5">
        <div className="border-b border-white/10 pb-3">
          <h2 className="font-display text-3xl font-extrabold text-white">INTERNATIONAL CUP · 24 NATIONS</h2>
          <p className="text-xs text-slate-400">Group Stage + Knockouts + 8-Second Shootouts</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto stick-scroll">
          {INTERNATIONAL_TEAMS.map((t) => (
            <button
              key={t.id}
              onClick={() => setCupNation(t.id)}
              className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs cursor-pointer ${
                cupNation === t.id
                  ? 'border-[#3DFFB8] bg-[#3DFFB8]/15 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
              }`}
            >
              <TeamCrest team={t} size={24} />
              <div className="truncate">
                <div className="font-semibold truncate">{t.name}</div>
                <div className="text-[10px] text-slate-400">{t.rating} OVR</div>
              </div>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/5 border border-white/10 p-4">
          <div className="flex items-center gap-3">
            <TeamCrest team={nation} size={36} />
            <span className="font-display text-xl font-bold text-white">{nation.name}</span>
            <span className="text-slate-400 text-xs">vs</span>
            <select
              value={cupOpponent}
              onChange={(e) => setCupOpponent(e.target.value)}
              className="rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-1.5 text-xs text-white"
            >
              {INTERNATIONAL_TEAMS.filter((t) => t.id !== cupNation).map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({t.rating})</option>
              ))}
            </select>
          </div>
          <button
            onClick={() =>
              onLaunchMatch({
                mode: 'international_cup',
                format: '11v11',
                homeTeamId: cupNation,
                awayTeamId: cupOpponent,
                stadiumId: 'olympic_final',
                turf: 'blue',
                weather: 'night',
                ruleSet: RULE_PRESETS.simulation,
                difficulty: 'World Class',
                homeFormation: nation.formation,
                awayFormation: opp.formation,
              })
            }
            className="rounded-lg bg-[#3DFFB8] px-5 py-2.5 text-xs font-extrabold text-[#0B0D12] cursor-pointer"
          >
            Kick Off Cup Match
          </button>
        </div>
      </div>
    );
  };

  const renderSquadBuilder = () => {
    const collected = ALL_PLAYERS.filter((p) => progression.collectedPlayerIds.includes(p.id));
    const filtered =
      squadFilterRegion === 'All' ? collected : collected.filter((p) => p.region === squadFilterRegion);

    // Chemistry calculation based on shared region & club links
    const activePlayers = ALL_PLAYERS.filter((p) => progression.activeSquadIds.includes(p.id));
    const regions = new Set(activePlayers.map((p) => p.region));
    const clubs = new Set(activePlayers.map((p) => p.clubId));
    const chemistry = Math.min(100, Math.round(55 + (11 - regions.size) * 6 + (11 - clubs.size) * 3));

    const claimEarnablePack = () => {
      if (progression.xp < 200) return;
      soundEngine.playGoalStinger();
      const unowned = ALL_PLAYERS.filter((p) => !progression.collectedPlayerIds.includes(p.id));
      const picks = unowned.sort(() => Math.random() - 0.5).slice(0, 3).map((p) => p.id);
      onUpdateProgression({
        ...progression,
        xp: progression.xp - 200,
        collectedPlayerIds: [...progression.collectedPlayerIds, ...picks],
      });
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-white">SQUAD BUILDER · NO PAID LOOT BOXES</h2>
            <p className="text-xs text-slate-400">
              Chemistry <span className="text-[#3DFFB8] font-bold">{chemistry}/100</span> · {collected.length} Players Earned · Your XP: {progression.xp}
            </p>
          </div>
          <button
            onClick={claimEarnablePack}
            disabled={progression.xp < 200}
            className="rounded-lg bg-[#3DFFB8] px-4 py-2 text-xs font-extrabold text-[#0B0D12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            Redeem 3-Player Pack (200 Earned XP)
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1 w-fit">
          {['All', 'Europe', 'Asia', 'Oceania', 'Americas'].map((reg) => (
            <button
              key={reg}
              onClick={() => setSquadFilterRegion(reg)}
              className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                squadFilterRegion === reg ? 'bg-[#3DFFB8] text-[#0B0D12]' : 'text-slate-300'
              }`}
            >
              {reg}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto stick-scroll">
          {filtered.slice(0, 24).map((pl) => {
            const inActive = progression.activeSquadIds.includes(pl.id);
            return (
              <div
                key={pl.id}
                className={`rounded-lg border p-3 text-xs ${
                  inActive ? 'border-[#3DFFB8]/60 bg-[#3DFFB8]/10' : 'border-white/10 bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{pl.firstName} {pl.lastName}</span>
                  <span className="font-mono-tabular font-bold text-[#3DFFB8]">{pl.overall}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {pl.position} · {pl.region} · {pl.isDragFlicker ? 'Drag Flicker' : pl.traits[0] ?? 'Squad'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderAcademy = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h2 className="font-display text-3xl font-extrabold text-white">SKILL ACADEMY & FIH RULES</h2>
          <p className="text-xs text-slate-400">Interactive training drills · Game Speed {Math.round(settings.gameSpeed * 100)}%</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span>Speed:</span>
          <input
            type="range"
            min="0.5"
            max="1.2"
            step="0.1"
            value={settings.gameSpeed}
            onChange={(e) => onUpdateSettings({ ...settings, gameSpeed: parseFloat(e.target.value) })}
            className="accent-[#3DFFB8]"
          />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ACADEMY_DRILLS.map((drill) => (
          <div key={drill.id} className="rounded-xl border border-white/10 bg-white/5 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold text-[#3DFFB8]">{drill.category.toUpperCase()}</div>
              <div className="font-display text-xl font-bold text-white mt-0.5">{drill.title}</div>
              <p className="text-xs text-slate-300 mt-1">{drill.summary}</p>
              <p className="text-[11px] text-amber-300 mt-2">{drill.ruleTip}</p>
            </div>
            <button
              onClick={() =>
                onLaunchMatch({
                  mode: 'skill_academy',
                  format: '11v11',
                  homeTeamId: 'ghl_rotterdam',
                  awayTeamId: 'ghl_milltown',
                  stadiumId: 'national_centre',
                  turf: 'blue',
                  weather: 'day',
                  ruleSet: RULE_PRESETS.simulation,
                  difficulty: 'Rookie',
                  homeFormation: '4-3-3',
                  awayFormation: '4-4-2',
                  academyDrillId: drill.id,
                })
              }
              className="w-full rounded-lg bg-[#3DFFB8] py-2 text-xs font-extrabold text-[#0B0D12] cursor-pointer"
            >
              Start Drill (Target {drill.targetScore})
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const renderChallengesAndOnline = () => (
    <div className="space-y-4">
      <div className="border-b border-white/10 pb-3">
        <h2 className="font-display text-3xl font-extrabold text-white">
          {activeModal === 'online_pvp' ? 'ONLINE PvP & RANKED DIVISIONS' : 'DAILY & WEEKLY CHALLENGES'}
        </h2>
      </div>
      {activeModal === 'online_pvp' ? (
        <div className="rounded-xl border border-white/10 bg-white/5 p-5 space-y-4">
          <div className="flex items-center gap-3 text-sm text-slate-200">
            <Wifi className="h-5 w-5 text-[#3DFFB8]" />
            <span>Ranked Matchmaking Interface · Clean Netcode Abstraction</span>
          </div>
          {pvpMatch ? (
            <div className="rounded-lg bg-[#0B0D12] border border-[#3DFFB8]/40 p-4 flex items-center justify-between">
              <div>
                <div className="font-bold text-white">Match Found: {pvpMatch.opponentName}</div>
                <div className="text-xs text-slate-400">{pvpMatch.division} · {pvpMatch.pingMs} ms · Room {pvpMatch.roomId}</div>
              </div>
              <button
                onClick={() =>
                  onLaunchMatch({
                    mode: 'online_pvp',
                    format: '11v11',
                    homeTeamId: 'ghl_rotterdam',
                    awayTeamId: 'ghl_antwerp',
                    stadiumId: 'neon_arena',
                    turf: 'blue',
                    weather: 'night',
                    ruleSet: RULE_PRESETS.simulation,
                    difficulty: 'World Class',
                    homeFormation: '4-3-3',
                    awayFormation: '3-3-1-3',
                  })
                }
                className="rounded-lg bg-[#3DFFB8] px-4 py-2 text-xs font-extrabold text-[#0B0D12] cursor-pointer"
              >
                Enter Lobby Match
              </button>
            </div>
          ) : (
            <button
              onClick={async () => {
                setPvpStatus('Searching regional hockey servers...');
                const res = await StubOnlineService.findMatch(true);
                setPvpMatch(res);
                setPvpStatus(null);
              }}
              className="rounded-lg bg-[#3DFFB8] px-5 py-2.5 text-xs font-extrabold text-[#0B0D12] cursor-pointer"
            >
              {pvpStatus ?? 'Search Ranked Match'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {progression.challenges.map((ch) => (
            <div key={ch.id} className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#3DFFB8]">{ch.cadence}</span>
                <span className="font-mono-tabular text-slate-400">{ch.progress} / {ch.target}</span>
              </div>
              <div className="font-display text-xl font-bold text-white mt-1">{ch.title}</div>
              <p className="text-xs text-slate-300 mt-1">{ch.description}</p>
              <div className="mt-2 flex items-center justify-between text-xs text-amber-300">
                <span>Reward: {ch.rewardLabel} (+{ch.xpReward} XP)</span>
                {ch.completed && <CheckCircle2 className="h-4 w-4 text-[#3DFFB8]" />}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderSettings = () => (
    <div className="space-y-4">
      <div className="border-b border-white/10 pb-3">
        <h2 className="font-display text-3xl font-extrabold text-white">ACCESSIBILITY, CONTROLS & PERFORMANCE</h2>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div className="space-y-3 rounded-xl bg-white/5 border border-white/10 p-4">
          <div>
            <label className="text-slate-400 block mb-1">Graphics Quality Tier</label>
            <select
              value={settings.qualityTier}
              onChange={(e) => onUpdateSettings({ ...settings, qualityTier: e.target.value as QualityTier })}
              className="w-full rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-2 text-white"
            >
              <option value="Low">Low (30 fps Battery Saver)</option>
              <option value="Medium">Medium (60 fps Balanced)</option>
              <option value="High">High (60 fps Full Shadows)</option>
              <option value="ProMotion120">ProMotion 120 Hz</option>
            </select>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Pass & Shot Assist</label>
            <select
              value={settings.assistLevel}
              onChange={(e) => onUpdateSettings({ ...settings, assistLevel: e.target.value as AssistLevel })}
              className="w-full rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-2 text-white"
            >
              <option value="Assisted">Assisted (Recommended)</option>
              <option value="Semi">Semi-Assisted</option>
              <option value="Manual">Full Manual</option>
            </select>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Colorblind Palette</label>
            <select
              value={settings.colorblindMode}
              onChange={(e) => onUpdateSettings({ ...settings, colorblindMode: e.target.value as ColorblindMode })}
              className="w-full rounded-lg bg-[#0B0D12] border border-white/15 px-3 py-2 text-white"
            >
              <option value="None">Standard Broadcast</option>
              <option value="Protanopia">Protanopia High-Contrast</option>
              <option value="Deuteranopia">Deuteranopia High-Contrast</option>
              <option value="Tritanopia">Tritanopia High-Contrast</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 rounded-xl bg-white/5 border border-white/10 p-4">
          {[
            { key: 'leftHandedLayout', label: 'Left-Handed Mirrored Touch Layout' },
            { key: 'oneButtonAssist', label: 'One-Button Assist Mode' },
            { key: 'subtitles', label: 'Commentary Subtitles' },
            { key: 'commentaryVoice', label: 'Spoken Web Speech Commentary' },
            { key: 'showMiniRadar', label: 'Pitch Mini-Radar' },
            { key: 'hapticsEnabled', label: 'Haptic Impact Feedback' },
            { key: 'reducedMotion', label: 'Reduced Motion' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between text-slate-200 cursor-pointer">
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(settings[item.key as keyof AccessibilitySettings])}
                onChange={(e) => onUpdateSettings({ ...settings, [item.key]: e.target.checked })}
                className="accent-[#3DFFB8] h-4 w-4"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );

  const renderSeasonPass = () => (
    <div className="space-y-4">
      <div className="border-b border-white/10 pb-3">
        <h2 className="font-display text-3xl font-extrabold text-white">SEASON 1 · COSMETIC PASS</h2>
        <p className="text-xs text-slate-400">Zero pay-to-win · Cosmetics & celebrations only · Level {progression.level}</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { tier: 1, item: 'Mint Carbon Stick', free: true },
          { tier: 2, item: 'Turf Slide Celebration', free: true },
          { tier: 3, item: 'Crimson Carbon Stick', free: false },
          { tier: 4, item: 'Neon Night Turf Theme', free: true },
        ].map((r) => (
          <div
            key={r.tier}
            className={`rounded-xl border p-3 text-xs ${
              progression.seasonTier >= r.tier
                ? 'border-[#3DFFB8] bg-[#3DFFB8]/15'
                : 'border-white/10 bg-white/5 opacity-70'
            }`}
          >
            <div className="font-bold text-[#3DFFB8]">TIER {r.tier} · {r.free ? 'FREE' : 'PRO TRACK'}</div>
            <div className="font-semibold text-white mt-1">{r.item}</div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="relative w-full max-w-4xl max-h-[88vh] overflow-y-auto stick-scroll rounded-2xl bg-[#0B0D12] border border-white/15 p-6 shadow-2xl">
        <button
          onClick={closeWithTick}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:text-white cursor-pointer"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        {activeModal === 'quick_match' && renderQuickMatch()}
        {activeModal === 'rise_career' && renderRiseCareer()}
        {activeModal === 'club_manager' && renderClubManager()}
        {activeModal === 'international_cup' && renderInternationalCup()}
        {activeModal === 'squad_builder' && renderSquadBuilder()}
        {activeModal === 'skill_academy' && renderAcademy()}
        {(activeModal === 'challenges' || activeModal === 'online_pvp') && renderChallengesAndOnline()}
        {activeModal === 'settings' && renderSettings()}
        {activeModal === 'season_pass' && renderSeasonPass()}
      </div>
    </div>
  );
};
