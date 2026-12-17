import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Film, Pause, Play, RotateCcw, ShieldAlert, Video } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type {
  AccessibilitySettings,
  CameraModeId,
  MatchConfig,
  MatchHudSnapshot,
} from '../core/types';
import { getTeamById } from '../data/teams';
import type { InputState, MatchSimulation } from '../engine/matchSimulation';
import { exportCanvasClip } from '../engine/replaySystem';
import { TeamCrest } from './TeamCrest';

interface MatchHudProps {
  config: MatchConfig;
  settings: AccessibilitySettings;
  snapshot: MatchHudSnapshot;
  paused: boolean;
  simRef: React.MutableRefObject<MatchSimulation | null>;
  inputRef: React.MutableRefObject<InputState>;
  canvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  onTogglePause: () => void;
  onExitMatch: () => void;
  onCycleCamera: () => void;
  onMatchFinishRecord: (snap: MatchHudSnapshot) => void;
}

const CAMERA_LABELS: Record<CameraModeId, string> = {
  broadcast: 'Broadcast',
  end_to_end: 'End-to-End',
  tactical: 'Tactical',
  player_lock: 'Pro Cam',
  set_piece: 'Set Piece',
  shootout: 'Shootout',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const MatchHud: React.FC<MatchHudProps> = ({
  config,
  settings,
  snapshot,
  paused,
  simRef,
  inputRef,
  canvasRef,
  onTogglePause,
  onExitMatch,
  onCycleCamera,
  onMatchFinishRecord,
}) => {
  const homeTeam = getTeamById(config.homeTeamId);
  const awayTeam = getTeamById(config.awayTeamId);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0, active: false });
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [radarDots, setRadarDots] = useState<Array<{ x: number; z: number; side: 'home' | 'away'; controlled: boolean }>>([]);
  const joyCenterRef = useRef<{ x: number; y: number } | null>(null);
  const recordedFullTimeRef = useRef(false);

  // Record full-time progression once
  useEffect(() => {
    if (snapshot.phase === 'FullTime' && !recordedFullTimeRef.current) {
      recordedFullTimeRef.current = true;
      onMatchFinishRecord(snapshot);
    } else if (snapshot.phase !== 'FullTime') {
      recordedFullTimeRef.current = false;
    }
  }, [snapshot, onMatchFinishRecord]);

  // Update mini-radar dots smoothly
  useEffect(() => {
    if (!settings.showMiniRadar || !simRef.current) return;
    setRadarDots(simRef.current.getRadarPositions());
  }, [snapshot.clockSec, snapshot.ballSpeedKmh, settings.showMiniRadar, simRef]);

  // Keyboard controls (1P & Local 2P)
  useEffect(() => {
    const keys = new Set<string>();
    const syncKeys = () => {
      let mx = 0;
      let mz = 0;
      if (keys.has('KeyD') || (!config.localTwoPlayer && keys.has('ArrowRight'))) mx += 1;
      if (keys.has('KeyA') || (!config.localTwoPlayer && keys.has('ArrowLeft'))) mx -= 1;
      if (keys.has('KeyS') || (!config.localTwoPlayer && keys.has('ArrowDown'))) mz += 1;
      if (keys.has('KeyW') || (!config.localTwoPlayer && keys.has('ArrowUp'))) mz -= 1;
      inputRef.current.moveX = mx;
      inputRef.current.moveZ = mz;
      inputRef.current.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

      if (config.localTwoPlayer) {
        let p2x = 0;
        let p2z = 0;
        if (keys.has('ArrowRight')) p2x += 1;
        if (keys.has('ArrowLeft')) p2x -= 1;
        if (keys.has('ArrowDown')) p2z += 1;
        if (keys.has('ArrowUp')) p2z -= 1;
        inputRef.current.p2MoveX = p2x;
        inputRef.current.p2MoveZ = p2z;
        inputRef.current.p2Sprint = keys.has('Slash');
      }
    };

    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      soundEngine.unlock();
      keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        inputRef.current.passHeld = true;
      } else if (e.code === 'KeyE' || e.code === 'KeyJ') {
        inputRef.current.shootHeld = true;
      } else if (e.code === 'KeyF' || e.code === 'KeyK') {
        inputRef.current.tacklePressed = true;
      } else if (e.code === 'KeyQ' || e.code === 'KeyL') {
        inputRef.current.skillPressed = true;
      } else if (e.code === 'KeyR') {
        inputRef.current.aerialPressed = true;
      } else if (e.code === 'Tab') {
        e.preventDefault();
        inputRef.current.switchPressed = true;
      } else if (e.code === 'KeyC') {
        inputRef.current.pressCallHeld = true;
      } else if (e.code === 'Escape') {
        onTogglePause();
      } else if (config.localTwoPlayer && e.code === 'Enter') {
        inputRef.current.p2ShootPressed = true;
      } else if (config.localTwoPlayer && e.code === 'Period') {
        inputRef.current.p2PassPressed = true;
      } else if (config.localTwoPlayer && e.code === 'Comma') {
        inputRef.current.p2TacklePressed = true;
      }
      syncKeys();
    };

    const onUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (e.code === 'Space') inputRef.current.passHeld = false;
      if (e.code === 'KeyE' || e.code === 'KeyJ') inputRef.current.shootHeld = false;
      if (e.code === 'KeyC') inputRef.current.pressCallHeld = false;
      syncKeys();
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [config.localTwoPlayer, inputRef, onTogglePause]);

  // Virtual Joystick Pointer Handlers
  const handleJoyStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    soundEngine.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    setJoyKnob({ x: 0, y: 0, active: true });
  }, []);

  const handleJoyMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!joyCenterRef.current) return;
      const maxR = 44;
      const dx = e.clientX - joyCenterRef.current.x;
      const dy = e.clientY - joyCenterRef.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, dist);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;
      setJoyKnob({ x: kx, y: ky, active: true });

      const normX = kx / maxR;
      const normZ = ky / maxR;
      inputRef.current.moveX = normX;
      inputRef.current.moveZ = normZ;
      inputRef.current.sprint = dist > maxR * 0.78;
    },
    [inputRef]
  );

  const handleJoyEnd = useCallback(() => {
    joyCenterRef.current = null;
    setJoyKnob({ x: 0, y: 0, active: false });
    inputRef.current.moveX = 0;
    inputRef.current.moveZ = 0;
    inputRef.current.sprint = false;
  }, [inputRef]);

  const handleExportClip = async (aspect: '9:16' | '16:9') => {
    if (!canvasRef.current || exportStatus) return;
    setExportStatus(`Recording ${aspect} reel...`);
    const blob = await exportCanvasClip(canvasRef.current, aspect, 3200);
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `STICK_${homeTeam.shortName}_vs_${awayTeam.shortName}_${aspect.replace(':', 'x')}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setExportStatus('Clip saved!');
    } else {
      setExportStatus('Export unsupported on this browser');
    }
    setTimeout(() => setExportStatus(null), 2400);
  };

  const totalPoss = snapshot.stats.homePossessionTime + snapshot.stats.awayPossessionTime;
  const homePossPct = totalPoss > 0 ? Math.round((snapshot.stats.homePossessionTime / totalPoss) * 100) : 50;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* TOP BAR: Controls (Left) + Broadcast Scorebug (Center) + Referral & Camera (Right) */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onTogglePause}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B0D12]/90 border border-white/15 text-white hover:border-[#3DFFB8] transition-colors cursor-pointer"
            title="Pause (Esc)"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button
            onClick={onCycleCamera}
            className="flex h-10 items-center gap-2 rounded-lg bg-[#0B0D12]/90 border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-[#3DFFB8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5 text-[#3DFFB8]" />
            <span>{CAMERA_LABELS[settings.cameraMode]}</span>
          </button>
        </div>

        {/* TV BROADCAST SCOREBUG */}
        <div className="pointer-events-auto flex flex-col items-center">
          <div className="flex items-center overflow-hidden rounded-lg bg-[#0B0D12]/92 border border-white/15 shadow-2xl">
            <div className="flex items-center gap-2 px-3 py-1.5" style={{ borderBottom: `3px solid ${homeTeam.kit.primary}` }}>
              <TeamCrest team={homeTeam} size={24} />
              <span className="font-display text-lg font-bold tracking-wider text-white">{homeTeam.shortName}</span>
            </div>

            <div className="flex items-center gap-2 bg-white/10 px-3.5 py-1.5 font-display text-2xl font-extrabold tabular-nums text-white">
              <span>{snapshot.homeScore}</span>
              <span className="text-slate-400 text-lg">-</span>
              <span>{snapshot.awayScore}</span>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5" style={{ borderBottom: `3px solid ${awayTeam.kit.primary}` }}>
              <span className="font-display text-lg font-bold tracking-wider text-white">{awayTeam.shortName}</span>
              <TeamCrest team={awayTeam} size={24} />
            </div>

            <div className="flex items-center gap-2.5 border-l border-white/15 bg-black/40 px-3.5 py-1.5 font-mono-tabular text-xs font-bold text-[#3DFFB8]">
              {config.mode === 'shootout_arena' ? (
                <span>SO R{snapshot.shootoutRound} · {snapshot.shootoutTimerSec.toFixed(1)}s</span>
              ) : (
                <>
                  <span>Q{snapshot.quarter}</span>
                  <span className="text-white">{formatClock(snapshot.clockSec)}</span>
                </>
              )}
            </div>
          </div>

          {/* Sin-Bin & Referrals subtle text bar (zero pills) */}
          <div className="mt-1 flex items-center gap-3 text-[11px] font-medium text-slate-300 bg-[#0B0D12]/80 px-2.5 py-0.5 rounded">
            <span>{config.format === 'hockey5s' ? 'HOCKEY5s' : '11v11'}</span>
            <span aria-hidden="true">·</span>
            <span>Ref: {snapshot.homeReferrals}/{snapshot.awayReferrals}</span>
            {snapshot.controlledInCircle && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#3DFFB8] font-bold">IN CIRCLE</span>
              </>
            )}
            {snapshot.sinBins.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400 font-mono-tabular">
                  SIN-BIN: {snapshot.sinBins.map((s) => `${s.playerName} (${Math.ceil(s.remainingSec)}s)`).join(', ')}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right Actions: Video Referral & Clip Export */}
        <div className="pointer-events-auto flex items-center gap-2">
          {config.ruleSet.enableVideoReferral && snapshot.homeReferrals > 0 && (
            <button
              onClick={() => simRef.current?.requestVideoReferral('home')}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-[#0B0D12]/90 border border-white/15 px-3 text-xs font-semibold text-amber-300 hover:border-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Request FIH Video Referral"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Referral</span>
            </button>
          )}
          <button
            onClick={() => handleExportClip('9:16')}
            className="flex h-10 items-center gap-1.5 rounded-lg bg-[#0B0D12]/90 border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-[#3DFFB8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Export 9:16 Social Clip"
          >
            <Video className="h-3.5 w-3.5 text-[#3DFFB8]" />
            <span className="hidden sm:inline">{exportStatus ?? 'Clip 9:16'}</span>
          </button>
        </div>
      </div>

      {/* CENTER OVERLAYS: Academy Prompt / Penalty Corner Prompt / Event Callout / Video Referral */}
      <div className="flex flex-col items-center justify-center gap-3 my-auto">
        {snapshot.academyPrompt && (
          <div className="rounded-lg bg-[#0B0D12]/90 border border-[#3DFFB8]/40 px-4 py-2 text-center max-w-lg">
            <div className="text-xs font-bold text-[#3DFFB8]">
              SKILL ACADEMY · SCORE {snapshot.academyScore ?? 0} / {snapshot.academyTarget ?? 3}
            </div>
            <div className="text-sm text-white mt-0.5">{snapshot.academyPrompt}</div>
          </div>
        )}

        {snapshot.pcPhaseLabel && (
          <div className="rounded-lg bg-[#0B0D12]/92 border border-amber-400/50 px-5 py-2 text-center">
            <div className="font-display text-xl font-bold tracking-wide text-amber-300">
              PENALTY CORNER · {snapshot.pcPhaseLabel}
            </div>
          </div>
        )}

        {snapshot.lastCallBanner && (
          <div
            className="rounded-lg bg-[#0B0D12]/92 border px-5 py-2.5 text-center shadow-xl"
            style={{ borderColor: snapshot.lastCallBanner.accent }}
          >
            <div
              className="font-display text-2xl font-extrabold tracking-wide"
              style={{ color: snapshot.lastCallBanner.accent }}
            >
              {snapshot.lastCallBanner.title}
            </div>
            <div className="text-xs text-slate-200 mt-0.5">{snapshot.lastCallBanner.subtitle}</div>
          </div>
        )}

        {snapshot.referralResult && (
          <div className="rounded-xl bg-[#0B0D12]/95 border border-white/20 px-6 py-4 text-center max-w-md shadow-2xl">
            <div className="text-xs font-bold text-slate-400">FIH VIDEO REFERRAL · SLOW-MO REVIEW</div>
            <div
              className={`font-display text-4xl font-extrabold mt-1 ${
                snapshot.referralResult.upheld ? 'text-[#3DFFB8]' : 'text-rose-400'
              }`}
            >
              {snapshot.referralResult.upheld ? 'ADVICE UPHELD' : 'NOT UPHELD'}
            </div>
            <div className="text-xs text-slate-300 mt-1">{snapshot.referralResult.claim}</div>
            <div className="text-xs text-slate-400 mt-1">{snapshot.referralResult.reason}</div>
          </div>
        )}

        {/* PAUSE MODAL */}
        {paused && snapshot.phase !== 'FullTime' && (
          <div className="pointer-events-auto w-full max-w-md rounded-xl bg-[#0B0D12]/95 border border-white/15 p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold text-white">MATCH PAUSED</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-300 border-y border-white/10 py-3">
              <div>Possession: <span className="font-mono-tabular text-white font-bold">{homePossPct}% - {100 - homePossPct}%</span></div>
              <div>Shots: <span className="font-mono-tabular text-white font-bold">{snapshot.stats.homeShots} - {snapshot.stats.awayShots}</span></div>
              <div>Circle Entries: <span className="font-mono-tabular text-white font-bold">{snapshot.stats.homeCircleEntries} - {snapshot.stats.awayCircleEntries}</span></div>
              <div>Penalty Corners: <span className="font-mono-tabular text-white font-bold">{snapshot.stats.homePCs} - {snapshot.stats.awayPCs}</span></div>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                onClick={onTogglePause}
                className="w-full rounded-lg bg-[#3DFFB8] py-2.5 text-sm font-bold text-[#0B0D12] hover:opacity-90 cursor-pointer"
              >
                Resume Match
              </button>
              <button
                onClick={() => simRef.current?.startPenaltyCorner('home')}
                className="w-full rounded-lg bg-white/10 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
              >
                Practice Penalty Corner Now
              </button>
              <button
                onClick={onExitMatch}
                className="w-full rounded-lg bg-rose-500/20 border border-rose-500/40 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 cursor-pointer"
              >
                Quit to Hub
              </button>
            </div>
          </div>
        )}

        {/* FULL TIME BROADCAST SUMMARY & CLIP EXPORT */}
        {snapshot.phase === 'FullTime' && (
          <div className="pointer-events-auto w-full max-w-lg rounded-xl bg-[#0B0D12]/95 border border-white/20 p-6 shadow-2xl">
            <div className="text-xs font-bold text-[#3DFFB8]">FULL TIME BROADCAST SUMMARY</div>
            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <TeamCrest team={homeTeam} size={42} />
                <div>
                  <div className="font-display text-2xl font-bold text-white">{homeTeam.name}</div>
                  <div className="text-xs text-slate-400">Possession {homePossPct}% · {snapshot.stats.homeShots} shots</div>
                </div>
              </div>
              <div className="font-display text-5xl font-extrabold tabular-nums text-white">
                {snapshot.homeScore} - {snapshot.awayScore}
              </div>
              <div className="flex items-center gap-3 text-right">
                <div>
                  <div className="font-display text-2xl font-bold text-white">{awayTeam.name}</div>
                  <div className="text-xs text-slate-400">Possession {100 - homePossPct}% · {snapshot.stats.awayShots} shots</div>
                </div>
                <TeamCrest team={awayTeam} size={42} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-white/5 p-3 text-center text-xs">
              <div>
                <div className="text-slate-400">Circle Entries</div>
                <div className="font-mono-tabular font-bold text-white mt-0.5">{snapshot.stats.homeCircleEntries} - {snapshot.stats.awayCircleEntries}</div>
              </div>
              <div>
                <div className="text-slate-400">Penalty Corners</div>
                <div className="font-mono-tabular font-bold text-white mt-0.5">{snapshot.stats.homePCs} - {snapshot.stats.awayPCs}</div>
              </div>
              <div>
                <div className="text-slate-400">GK Saves</div>
                <div className="font-mono-tabular font-bold text-white mt-0.5">{snapshot.stats.homeSaves} - {snapshot.stats.awaySaves}</div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => handleExportClip('9:16')}
                className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-white/10 py-2.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer whitespace-nowrap"
              >
                <Film className="h-4 w-4 text-[#3DFFB8]" />
                <span>Export 9:16 Reel</span>
              </button>
              <button
                onClick={() => handleExportClip('16:9')}
                className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-white/10 py-2.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer whitespace-nowrap"
              >
                <Video className="h-4 w-4 text-[#3DFFB8]" />
                <span>Export 16:9 Clip</span>
              </button>
              <button
                onClick={() => simRef.current?.resetKickoff('home')}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Rematch</span>
              </button>
              <button
                onClick={onExitMatch}
                className="flex-1 rounded-lg bg-[#3DFFB8] py-2.5 text-sm font-bold text-[#0B0D12] hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM HUD: Virtual Joystick + Mini-Radar / Commentary + Action Cluster */}
      <div
        className={`flex items-end justify-between gap-4 ${
          settings.leftHandedLayout ? 'flex-row-reverse' : 'flex-row'
        }`}
        style={{ opacity: settings.touchOpacity }}
      >
        {/* Left Thumb: Floating Virtual Joystick */}
        <div className="pointer-events-auto flex flex-col items-start gap-2">
          <div
            onPointerDown={handleJoyStart}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            className="relative flex h-28 w-28 items-center justify-center rounded-full border border-white/20 bg-[#0B0D12]/70 touch-none cursor-grab active:cursor-grabbing"
          >
            <div className="h-16 w-16 rounded-full border border-white/10" />
            <div
              className="absolute h-11 w-11 rounded-full bg-[#3DFFB8] shadow-lg transition-transform duration-75"
              style={{
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
              }}
            />
          </div>
          <div className="text-[11px] font-medium text-slate-300 bg-[#0B0D12]/80 px-2.5 py-1 rounded">
            #{snapshot.controlledPlayerNumber} {snapshot.controlledPlayerName} · {snapshot.controlledPlayerStamina}% STM
          </div>
        </div>

        {/* Center: Commentary Subtitle + Optional Mini-Radar */}
        <div className="hidden md:flex flex-col items-center gap-2 max-w-md">
          {settings.subtitles && (
            <div className="rounded-lg bg-[#0B0D12]/85 border border-white/10 px-3.5 py-1.5 text-center text-xs text-slate-200">
              {snapshot.commentaryLine}
            </div>
          )}
          {settings.showMiniRadar && (
            <div className="relative h-20 w-36 rounded border border-white/20 bg-[#0E4DA4]/75 overflow-hidden">
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
              <div className="absolute inset-y-3 left-0 w-4 rounded-r-full border border-white/30" />
              <div className="absolute inset-y-3 right-0 w-4 rounded-l-full border border-white/30" />
              {radarDots.map((dot, idx) => (
                <div
                  key={idx}
                  className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    left: `${50 + dot.x * 46}%`,
                    top: `${50 + dot.z * 44}%`,
                    backgroundColor: dot.controlled
                      ? '#3DFFB8'
                      : dot.side === 'home'
                      ? homeTeam.kit.primary
                      : awayTeam.kit.primary,
                    border: dot.controlled ? '1.5px solid #FFFFFF' : 'none',
                  }}
                />
              ))}
            </div>
          )}
          <div className="text-[10px] text-slate-400">
            WASD Move · Shift Sprint · Space Pass · E Shoot · Q 3D Skill · R Aerial · F Tackle · Tab Switch
          </div>
        </div>

        {/* Right Thumb: Contextual Action Cluster */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          {settings.oneButtonAssist ? (
            <button
              onPointerDown={() => {
                soundEngine.unlock();
                if (snapshot.controlledInCircle) inputRef.current.shootHeld = true;
                else inputRef.current.passHeld = true;
              }}
              onPointerUp={() => {
                inputRef.current.shootHeld = false;
                inputRef.current.passHeld = false;
              }}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-[#3DFFB8] text-[#0B0D12] font-display text-xl font-extrabold shadow-xl cursor-pointer"
            >
              PLAY
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                onPointerDown={() => {
                  soundEngine.unlock();
                  inputRef.current.skillPressed = true;
                }}
                className="flex h-12 w-16 items-center justify-center rounded-xl bg-[#0B0D12]/88 border border-white/20 text-xs font-bold text-sky-300 active:scale-95 cursor-pointer"
              >
                3D SKILL
              </button>
              <button
                onPointerDown={() => {
                  soundEngine.unlock();
                  inputRef.current.aerialPressed = true;
                }}
                className="flex h-12 w-16 items-center justify-center rounded-xl bg-[#0B0D12]/88 border border-white/20 text-xs font-bold text-amber-300 active:scale-95 cursor-pointer"
              >
                AERIAL
              </button>
              <button
                onPointerDown={() => {
                  soundEngine.unlock();
                  inputRef.current.passHeld = true;
                  inputRef.current.switchPressed = true;
                }}
                onPointerUp={() => {
                  inputRef.current.passHeld = false;
                }}
                className="flex h-14 w-16 items-center justify-center rounded-xl bg-[#0B0D12]/90 border border-white/25 text-xs font-extrabold text-white active:scale-95 cursor-pointer"
              >
                PASS / SW
              </button>
              <button
                onPointerDown={() => {
                  soundEngine.unlock();
                  inputRef.current.shootHeld = true;
                  inputRef.current.tacklePressed = true;
                }}
                onPointerUp={() => {
                  inputRef.current.shootHeld = false;
                }}
                className="relative flex h-14 w-16 items-center justify-center rounded-xl bg-[#3DFFB8] text-xs font-extrabold text-[#0B0D12] active:scale-95 cursor-pointer overflow-hidden"
              >
                {snapshot.shotCharge > 0 && (
                  <div
                    className="absolute inset-x-0 bottom-0 bg-amber-400/70"
                    style={{ height: `${Math.round(snapshot.shotCharge * 100)}%` }}
                  />
                )}
                <span className="relative z-10">SHOOT / TK</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
