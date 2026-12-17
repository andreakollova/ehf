import * as THREE from 'three';
import { soundEngine } from '../audio/soundEngine';
import { FORMATIONS, getPitchDims, TUNABLE_FEEL } from '../core/tuning';
import type {
  AccessibilitySettings,
  BallState,
  CardType,
  DifficultyLevel,
  KitColors,
  MatchConfig,
  MatchEventLog,
  MatchHudSnapshot,
  MatchPhase,
  MatchStats,
  PlayerProfile,
  ShotType,
  SinBinEntry,
  SkillMoveId,
} from '../core/types';
import { getPlayerById, getTeamRoster } from '../data/players';
import { getTeamById } from '../data/teams';
import { CameraDirector } from './cameraDirector';
import { preloadSportsmanLibrary } from './modelLibrary';
import {
  animatePlayerRig,
  type ArticulatedPlayerRig,
  buildPlayerRig,
  upgradeRigToSportsmanModel,
} from './playerMesh';
import { ReplayBuffer, type ReplayFrame } from './replaySystem';
import { evaluateFoulConsequence, isInsideShootingCircle } from './rulesEngine';
import { buildStadiumScene, type StadiumResources } from './stadiumBuilder';
import { TurfParticlePool } from './turfParticles';

export interface SimPlayer {
  profile: PlayerProfile;
  teamSide: 'home' | 'away';
  slotIndex: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  rotY: number;
  homeAnchorX: number;
  homeAnchorZ: number;
  stamina: number;
  stealCooldown: number;
  swingTimer: number;
  swingDuration: number;
  gkDive: number;
  skillAnimTimer: number;
  sinBinRemaining: number;
  redCarded: boolean;
  kit: KitColors;
  rig: ArticulatedPlayerRig;
}

export interface InputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  passHeld: boolean;
  shootHeld: boolean;
  tacklePressed: boolean;
  switchPressed: boolean;
  skillPressed: boolean;
  aerialPressed: boolean;
  pressCallHeld: boolean;
  // Local 2P (away team)
  p2MoveX: number;
  p2MoveZ: number;
  p2Sprint: boolean;
  p2PassPressed: boolean;
  p2ShootPressed: boolean;
  p2TacklePressed: boolean;
}

export class MatchSimulation {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public config: MatchConfig;
  public settings: AccessibilitySettings;

  private stadium: StadiumResources;
  private turfSpray: TurfParticlePool;
  private rainPool: TurfParticlePool | null = null;
  private ballMesh: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private ballTrailLine: THREE.Line;
  private trailPositions: Float32Array;
  private cameraDirector = new CameraDirector();
  public replayBuffer = new ReplayBuffer();

  private players: SimPlayer[] = [];
  private controlledHomeIdx = 9;
  private controlledAwayIdx = -1;

  // Ball state
  public ballX = 0;
  public ballY = TUNABLE_FEEL.ballRadius;
  public ballZ = 0;
  public ballVx = 0;
  public ballVy = 0;
  public ballVz = 0;
  public ballSpinZ = 0;
  public ballState: BallState = 'Free';
  public ballOwnerIdx: number | null = null;
  public lastTouchSide: 'home' | 'away' = 'home';
  public lastTouchInsideCircle = false;
  public lastShotType: ShotType = 'hit';

  // Match flow state
  public phase: MatchPhase = 'Live';
  public quarter = 1;
  public clockSec = 180;
  public homeScore = 0;
  public awayScore = 0;
  private phaseTimer = 0;
  private hitstopTimer = 0;
  private simTime = 0;
  private crowdExcitement = 0;
  private celebrationTimer = 0;
  private celebratingSide: 'home' | 'away' | null = null;

  // Charge & input memory
  private passCharge = 0;
  private shootCharge = 0;
  private prevPassHeld = false;
  private prevShootHeld = false;
  private oneTouchWindow = 0;

  // Rules & Set-Pieces
  private homeReferrals = 1;
  private awayReferrals = 1;
  private sinBins: SinBinEntry[] = [];
  private advantageSide: 'home' | 'away' | null = null;
  private advantageTimer = 0;
  private pcStage: 'inject' | 'stop' | 'strike' = 'inject';
  private pcAttackingSide: 'home' | 'away' = 'home';
  private pcStageTimer = 0;

  // Shootout state
  private shootoutRound = 1;
  private shootoutTurn: 'home' | 'away' = 'home';
  private shootoutTimerSec = 8.0;
  private shootoutHomeMarks: boolean[] = [];
  private shootoutAwayMarks: boolean[] = [];

  // Replay playback
  private replayFrames: ReplayFrame[] = [];
  private replayCursor = 0;
  private replayOrbitAngle = 0;
  private referralClaim: {
    requestedBy: 'home' | 'away';
    claim: string;
    upheld: boolean;
    reason: string;
  } | null = null;

  // Adaptive AI & telemetry
  private userSkillFrequency: Record<string, number> = { lift: 0, wingLeft: 0, wingRight: 0, dragFlick: 0 };
  private aiDecisionTimer = 0;
  private academyScore = 0;
  private academyTarget = 3;
  private academyPrompt = '';

  // Stats & commentary
  private stats: MatchStats = {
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
  };
  private events: MatchEventLog[] = [];
  private commentaryLine = 'Push-back underway! Keep your stick low and drive into the shooting circle.';
  private lastCallBanner: MatchHudSnapshot['lastCallBanner'] = null;
  private wasInCircle = false;

  // Reusable math helpers (Zero GC in loop)
  private _dummy = new THREE.Object3D();
  private _mat4 = new THREE.Matrix4();
  private isHubMode: boolean;
  private disposed = false;

  constructor(
    config: MatchConfig,
    settings: AccessibilitySettings,
    maxAnisotropy: number,
    isHubMode = false
  ) {
    this.config = config;
    this.settings = settings;
    this.isHubMode = isHubMode;
    this.clockSec = config.ruleSet.quarterDurationSec;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 420);

    const homeTeam = getTeamById(config.homeTeamId);
    const awayTeam = getTeamById(config.awayTeamId);

    // Atmosphere & Fog
    const skyColors: Record<MatchConfig['weather'], number> = {
      day: 0x87b8e6,
      golden: 0xd97736,
      night: 0x090d16,
      rain: 0x1e293b,
    };
    const skyHex = skyColors[config.weather];
    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.FogExp2(skyHex, config.weather === 'rain' ? 0.0068 : 0.0036);

    // Warm Key + Cool Hemisphere Fill + Rim Light
    const hemi = new THREE.HemisphereLight(
      config.weather === 'night' ? 0x3b82f6 : 0xe0f2fe,
      0x1e293b,
      config.weather === 'night' ? 0.72 : 0.92
    );
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      config.weather === 'golden' ? 0xffedd5 : config.weather === 'night' ? 0xe0f2fe : 0xfffbeb,
      config.weather === 'night' ? 2.1 : 1.9
    );
    keyLight.position.set(34, 48, 28);
    keyLight.castShadow = settings.qualityTier !== 'Low';
    keyLight.shadow.mapSize.set(
      settings.qualityTier === 'High' || settings.qualityTier === 'ProMotion120' ? 2048 : 1024,
      settings.qualityTier === 'High' || settings.qualityTier === 'ProMotion120' ? 2048 : 1024
    );
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 140;
    const d = 56;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x3dffb8, 0.45);
    rimLight.position.set(-40, 26, -32);
    this.scene.add(rimLight);

    // Stadium & Pitch
    this.stadium = buildStadiumScene({
      format: config.format,
      stadiumId: config.stadiumId,
      turf: config.turf,
      weather: config.weather,
      homeShort: homeTeam.shortName,
      awayShort: awayTeam.shortName,
      homeColor: homeTeam.kit.primary,
      awayColor: awayTeam.kit.primary,
      accentColor: homeTeam.kit.accent === '#FFFFFF' ? '#3DFFB8' : homeTeam.kit.accent,
      maxAnisotropy,
      isLowTier: settings.qualityTier === 'Low',
    });
    this.scene.add(this.stadium.group);

    // Particles
    this.turfSpray = new TurfParticlePool(140, false);
    this.scene.add(this.turfSpray.mesh);
    if (config.weather === 'rain') {
      this.rainPool = new TurfParticlePool(settings.qualityTier === 'Low' ? 140 : 320, true);
      this.scene.add(this.rainPool.mesh);
    }

    // Ball + Shadow + Motion Trail
    const ballGeo = new THREE.SphereGeometry(TUNABLE_FEEL.ballRadius, 16, 14);
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: config.turf === 'pink' ? 0xfacc15 : 0xffffff,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.85,
      emissive: 0xffffff,
      emissiveIntensity: 0.12,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    const bShadowGeo = new THREE.CircleGeometry(TUNABLE_FEEL.ballRadius * 1.4, 14);
    const bShadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.ballShadow = new THREE.Mesh(bShadowGeo, bShadowMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.014;
    this.scene.add(this.ballShadow);

    this.trailPositions = new Float32Array(24 * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0x3dffb8,
      transparent: true,
      opacity: 0.48,
    });
    this.ballTrailLine = new THREE.Line(trailGeo, trailMat);
    this.ballTrailLine.frustumCulled = false;
    this.scene.add(this.ballTrailLine);

    // Spawn Players (procedural instant rigs -> upgrade to MakeHuman GLB + Quaternius UAL animations)
    this.spawnTeams();
    this.setupInitialModeState();
    void preloadSportsmanLibrary().then((lib) => {
      if (!lib || this.disposed) return;
      for (const p of this.players) {
        upgradeRigToSportsmanModel(p.rig, p.profile, p.kit, lib);
      }
    });

    // Prime camera
    this.cameraDirector.reset(
      new THREE.Vector3(0, 22, 32),
      new THREE.Vector3(0, 0.5, 0),
      this.camera
    );
  }

  private spawnTeams() {
    const homeTeam = getTeamById(this.config.homeTeamId);
    const awayTeam = getTeamById(this.config.awayTeamId);
    const homeRoster = getTeamRoster(homeTeam.id);
    const awayRoster = getTeamRoster(awayTeam.id);

    const dims = getPitchDims(this.config.format);
    const homeForm = FORMATIONS[this.config.homeFormation];
    const awayForm = FORMATIONS[this.config.awayFormation];

    const slotIndices =
      this.config.format === 'hockey5s' ? [0, 2, 6, 9, 10] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    const colorblindAwayKit =
      this.settings.colorblindMode !== 'None'
        ? { ...awayTeam.awayKit, primary: '#FACC15', secondary: '#0F172A', accent: '#FFFFFF' }
        : homeTeam.kit.primary === awayTeam.kit.primary
        ? awayTeam.awayKit
        : awayTeam.kit;

    const addSide = (
      side: 'home' | 'away',
      roster: PlayerProfile[],
      kit: typeof homeTeam.kit,
      formation: typeof homeForm
    ) => {
      slotIndices.forEach((slotIdx, i) => {
        const profile =
          (side === 'home' && this.config.playerLockId && i === slotIndices.length - 1
            ? getPlayerById(this.config.playerLockId)
            : undefined) ??
          roster[slotIdx] ??
          roster[i % roster.length];

        const fNode = formation[slotIdx] ?? formation[0];
        const dir = side === 'home' ? 1 : -1;
        const ax = fNode.x * (dims.length * 0.46) * dir;
        const az = fNode.z * (dims.width * 0.44) * dir;

        const isCtrl = side === 'home' && i === slotIndices.length - 1;
        const rig = buildPlayerRig(profile, kit, isCtrl);
        rig.root.position.set(ax, 0, az);
        rig.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        this.scene.add(rig.root);

        this.players.push({
          profile,
          teamSide: side,
          slotIndex: i,
          x: ax,
          z: az,
          vx: 0,
          vz: 0,
          rotY: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
          homeAnchorX: ax,
          homeAnchorZ: az,
          stamina: 100,
          stealCooldown: 0,
          swingTimer: 0,
          swingDuration: 0.25,
          gkDive: 0,
          skillAnimTimer: 0,
          sinBinRemaining: 0,
          redCarded: false,
          kit,
          rig,
        });
      });
    };

    addSide('home', homeRoster, homeTeam.kit, homeForm);
    addSide('away', awayRoster, colorblindAwayKit, awayForm);

    this.controlledHomeIdx = this.players.findIndex((p) => p.teamSide === 'home' && p.slotIndex === slotIndices.length - 1);
    if (this.controlledHomeIdx < 0) this.controlledHomeIdx = 0;

    if (this.config.localTwoPlayer) {
      this.controlledAwayIdx = this.players.findIndex(
        (p) => p.teamSide === 'away' && p.slotIndex === slotIndices.length - 1
      );
    }
  }

  private setupInitialModeState() {
    if (this.isHubMode) {
      this.phase = 'Live';
      this.ballOwnerIdx = this.controlledHomeIdx;
      this.ballState = 'Controlled';
      return;
    }

    if (this.config.mode === 'shootout_arena') {
      this.setupShootoutAttempt('home');
      return;
    }

    if (this.config.mode === 'skill_academy') {
      this.setupAcademyDrill();
      return;
    }

    this.resetKickoff('home');
  }

  private setupAcademyDrill() {
    const drill = this.config.academyDrillId ?? 'drill_circle_rule';
    if (drill === 'drill_drag_flick') {
      this.academyTarget = 3;
      this.academyPrompt = 'Inject and release SHOOT at the top of the circle for a Drag Flick!';
      this.startPenaltyCorner('home');
    } else if (drill === 'drill_gk_wall') {
      this.academyTarget = 4;
      this.academyPrompt = 'Control your Goalkeeper (#1) — press TACKLE/BLOCK to stop incoming shots!';
      this.controlledHomeIdx = 0;
      this.resetKickoff('away');
      this.ballX = 24;
      this.ballZ = 0;
      const awayAtt = this.players.find((p) => p.teamSide === 'away' && p.profile.position !== 'GK');
      if (awayAtt) {
        awayAtt.x = -22;
        awayAtt.z = 2;
      }
      this.ballX = -22;
      this.ballZ = 2;
      this.ballOwnerIdx = this.players.indexOf(awayAtt!);
      this.ballState = 'Controlled';
    } else if (drill === 'drill_3d_dribble') {
      this.academyTarget = 4;
      this.academyPrompt = 'Use SKILL (Q / Skill button) to 3D-Lift past defenders and score!';
      this.resetKickoff('home');
      this.ballX = 16;
      this.ballZ = 0;
      const ctrl = this.players[this.controlledHomeIdx];
      ctrl.x = 16;
      ctrl.z = 0;
      this.ballOwnerIdx = this.controlledHomeIdx;
      this.ballState = 'Controlled';
    } else {
      this.academyTarget = 3;
      this.academyPrompt = 'Carry the ball inside the 14.63m D-Circle, then hold & release SHOOT!';
      this.resetKickoff('home');
      this.ballX = 18;
      this.ballZ = 0;
      const ctrl = this.players[this.controlledHomeIdx];
      ctrl.x = 18;
      ctrl.z = 0;
      this.ballOwnerIdx = this.controlledHomeIdx;
      this.ballState = 'Controlled';
    }
  }

  public resetKickoff(possessionSide: 'home' | 'away') {
    this.phase = 'Live';
    this.ballX = 0;
    this.ballY = TUNABLE_FEEL.ballRadius;
    this.ballZ = 0;
    this.ballVx = 0;
    this.ballVy = 0;
    this.ballVz = 0;
    this.ballSpinZ = 0;
    this.ballState = 'Free';
    this.ballOwnerIdx = null;

    this.players.forEach((p) => {
      p.x = p.homeAnchorX;
      p.z = p.homeAnchorZ;
      p.vx = 0;
      p.vz = 0;
      p.gkDive = 0;
      p.swingTimer = 0;
      p.rotY = p.teamSide === 'home' ? Math.PI / 2 : -Math.PI / 2;
    });

    // Place push-back taker at center
    const takerIdx = this.players.findIndex(
      (p) => p.teamSide === possessionSide && p.profile.position !== 'GK' && !p.redCarded && p.sinBinRemaining <= 0
    );
    if (takerIdx >= 0) {
      const t = this.players[takerIdx];
      t.x = possessionSide === 'home' ? -0.45 : 0.45;
      t.z = 0;
      this.ballOwnerIdx = takerIdx;
      this.ballState = 'Controlled';
      if (possessionSide === 'home') this.controlledHomeIdx = takerIdx;
    }
  }

  public startPenaltyCorner(attackingSide: 'home' | 'away') {
    const dims = getPitchDims(this.config.format);
    this.phase = 'PenaltyCorner';
    this.pcAttackingSide = attackingSide;
    this.pcStage = 'inject';
    this.pcStageTimer = 1.1;

    if (attackingSide === 'home') this.stats.homePCs++;
    else this.stats.awayPCs++;

    const dir = attackingSide === 'home' ? 1 : -1;
    const goalX = (dims.length / 2) * dir;
    const topCircleX = goalX - dir * (dims.circleRadius + 0.6);

    // Position attackers around top of circle + injector on backline
    const attackers = this.players.filter((p) => p.teamSide === attackingSide && p.profile.position !== 'GK');
    const defenders = this.players.filter((p) => p.teamSide !== attackingSide);

    if (attackers[0]) {
      // Injector at backline 10m mark
      attackers[0].x = goalX - dir * 0.25;
      attackers[0].z = -dims.goalWidth / 2 - 8.5;
      this.ballX = attackers[0].x;
      this.ballZ = attackers[0].z;
      this.ballY = TUNABLE_FEEL.ballRadius;
      this.ballOwnerIdx = this.players.indexOf(attackers[0]);
      this.ballState = 'Controlled';
    }
    if (attackers[1]) {
      // Stopper / Battery at top of circle
      attackers[1].x = topCircleX;
      attackers[1].z = 0;
      if (attackingSide === 'home') this.controlledHomeIdx = this.players.indexOf(attackers[1]);
    }
    // Drag flicker & tip runners
    attackers.slice(2).forEach((att, idx) => {
      att.x = topCircleX - dir * (1.2 + (idx % 2) * 2.5);
      att.z = (idx - 1.5) * 4.5;
    });

    // Defenders inside goal (GK + 4 runners behind backline)
    defenders.forEach((def, idx) => {
      if (def.profile.position === 'GK') {
        def.x = goalX - dir * 0.6;
        def.z = 0;
      } else if (idx <= 4) {
        def.x = goalX - dir * 0.35;
        def.z = (idx - 2.5) * 1.4;
      } else {
        def.x = 0;
        def.z = (idx - 6) * 4;
      }
    });

    this.setBanner(
      'PENALTY CORNER',
      `${attackingSide === 'home' ? 'Home' : 'Away'} battery set! Aim and release SHOOT for the drag flick.`,
      '#FACC15'
    );
    this.setCommentary(`Penalty Corner awarded to ${getTeamById(attackingSide === 'home' ? this.config.homeTeamId : this.config.awayTeamId).shortName}! Battery lining up at the top of the circle.`);
    soundEngine.playWhistle(false);
  }

  public setupShootoutAttempt(turn: 'home' | 'away') {
    const dims = getPitchDims(this.config.format);
    this.phase = 'Shootout';
    this.shootoutTurn = turn;
    this.shootoutTimerSec = TUNABLE_FEEL.shootoutDurationSec;

    const dir = turn === 'home' ? 1 : -1;
    const start23X = (dims.length / 2 - dims.line23m) * dir;
    const goalX = (dims.length / 2) * dir;

    this.players.forEach((p) => {
      p.x = -dir * 40;
      p.z = p.slotIndex * 2 - 10;
      p.vx = 0;
      p.vz = 0;
      p.gkDive = 0;
    });

    const striker = this.players.find((p) => p.teamSide === turn && p.profile.position !== 'GK') ?? this.players[0];
    const gk = this.players.find((p) => p.teamSide !== turn && p.profile.position === 'GK') ?? this.players[1];

    striker.x = start23X;
    striker.z = 0;
    striker.rotY = dir > 0 ? Math.PI / 2 : -Math.PI / 2;

    gk.x = goalX - dir * 1.1;
    gk.z = 0;
    gk.rotY = dir > 0 ? -Math.PI / 2 : Math.PI / 2;

    this.ballX = start23X + dir * 0.45;
    this.ballY = TUNABLE_FEEL.ballRadius;
    this.ballZ = 0;
    this.ballVx = 0;
    this.ballVy = 0;
    this.ballVz = 0;
    this.ballOwnerIdx = this.players.indexOf(striker);
    this.ballState = 'Controlled';
    if (turn === 'home') this.controlledHomeIdx = this.ballOwnerIdx;

    this.setBanner('8s SHOOTOUT', `Round ${this.shootoutRound} · ${striker.profile.lastName} vs GK`, '#3DFFB8');
    soundEngine.playWhistle(false);
  }

  public requestVideoReferral(teamSide: 'home' | 'away') {
    if (!this.config.ruleSet.enableVideoReferral) return;
    if (teamSide === 'home' && this.homeReferrals <= 0) return;
    if (teamSide === 'away' && this.awayReferrals <= 0) return;
    if (this.phase === 'VideoReferral' || this.phase === 'FullTime') return;

    const frames = this.replayBuffer.getRecentFrames(4.5);
    if (frames.length < 10) return;

    // Evaluate factual match state for referral
    const upheld = !this.lastTouchInsideCircle && this.config.ruleSet.enforceCircleRule && this.homeScore + this.awayScore > 0
      ? true
      : Math.random() > 0.55;

    if (!upheld) {
      if (teamSide === 'home') this.homeReferrals--;
      else this.awayReferrals--;
    } else if (this.phase === 'GoalReplay') {
      // Disallow last goal if referral upheld!
      if (this.lastTouchSide === 'home' && this.homeScore > 0) {
        this.homeScore--;
        this.stats.homeGoals--;
      } else if (this.lastTouchSide === 'away' && this.awayScore > 0) {
        this.awayScore--;
        this.stats.awayGoals--;
      }
    }

    this.referralClaim = {
      requestedBy: teamSide,
      claim: this.phase === 'GoalReplay' ? 'Circle Touch / Dangerous Ball Check' : 'Foot / Stick Foul inside 23m',
      upheld,
      reason: upheld
        ? 'Slow-motion angle confirms rule infringement. Referral retained.'
        : 'Ball contact was clean and inside the circle. Referral lost.',
    };

    this.replayFrames = frames;
    this.replayCursor = 0;
    this.phase = 'VideoReferral';
    this.phaseTimer = 4.2;
    soundEngine.playWhistle(true);
    this.addEvent('referral', teamSide, 'Video Umpire', upheld ? 'UPHELD' : 'NOT UPHELD');
  }

  public step(rawDt: number, input: InputState) {
    const dt = Math.min(0.05, rawDt) * this.settings.gameSpeed;
    this.simTime += dt;

    // Hub warmup live demo mode
    if (this.isHubMode) {
      this.updateHubWarmup(dt);
      return;
    }

    // Hitstop freeze frame for crisp heavy shot impact feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Crowd excitement decay & stadium animations
    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.45);
    this.updateStadiumVisuals(dt);
    this.turfSpray.update(dt, false);
    if (this.rainPool) this.rainPool.update(dt, true);

    // Phase-specific state machine
    if (this.phase === 'GoalReplay' || this.phase === 'VideoReferral') {
      this.updateReplayPlayback(dt);
      return;
    }

    if (this.phase === 'QuarterBreak') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.quarter++;
        this.clockSec = this.config.ruleSet.quarterDurationSec;
        this.resetKickoff(this.quarter % 2 === 1 ? 'home' : 'away');
        soundEngine.playWhistle(false);
        this.setCommentary(`Quarter ${this.quarter} underway!`);
      }
      return;
    }

    if (this.phase === 'FullTime') {
      this.replayOrbitAngle += dt * 0.35;
      this.cameraDirector.update(dt, this.camera, {
        mode: 'broadcast',
        ballX: this.ballX,
        ballY: this.ballY,
        ballZ: this.ballZ,
        focusPlayerX: 0,
        focusPlayerZ: 0,
        focusPlayerRotY: 0,
        isReplay: true,
        replayOrbitAngle: this.replayOrbitAngle,
        attackingGoalX: 45,
        ballSpeed: 0,
      });
      return;
    }

    if (this.phase === 'PenaltyCorner') {
      this.updatePenaltyCorner(dt, input);
    } else if (this.phase === 'Shootout') {
      this.updateShootoutClock(dt);
    } else if (this.phase === 'Live') {
      this.updateMatchClock(dt);
    }

    // Update sin-bin cards
    this.updateSinBins(dt);

    // Update players (User + Local 2P + AI)
    this.updatePlayers(dt, input);

    // Update ball physics & goal / boundary detection
    this.updateBallPhysics(dt);

    // Record frame for instant replay & video referral
    this.replayBuffer.record(dt, {
      time: this.simTime,
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      players: this.players.map((p) => ({
        x: p.x,
        z: p.z,
        rotY: p.rotY,
        speed: Math.hypot(p.vx, p.vz),
        hasBall: this.ballOwnerIdx === this.players.indexOf(p),
        swingProgress: p.swingTimer > 0 ? 1 - p.swingTimer / p.swingDuration : 0,
        gkDive: p.gkDive,
      })),
    });

    // Update camera
    const focusP = this.players[this.controlledHomeIdx] ?? this.players[0];
    const dims = getPitchDims(this.config.format);
    const camMode =
      this.config.mode === 'rise_career' && this.config.playerLockId
        ? 'player_lock'
        : this.phase === 'PenaltyCorner'
        ? 'set_piece'
        : this.phase === 'Shootout'
        ? 'shootout'
        : this.settings.cameraMode;

    this.cameraDirector.update(dt, this.camera, {
      mode: camMode,
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      focusPlayerX: focusP.x,
      focusPlayerZ: focusP.z,
      focusPlayerRotY: focusP.rotY,
      isReplay: false,
      replayOrbitAngle: 0,
      attackingGoalX: dims.length / 2,
      ballSpeed: Math.hypot(this.ballVx, this.ballVz),
    });
  }

  private updateHubWarmup(dt: number) {
    this.updateStadiumVisuals(dt);
    this.turfSpray.update(dt, false);
    if (this.rainPool) this.rainPool.update(dt, true);

    const star = this.players[this.controlledHomeIdx] ?? this.players[0];
    const t = this.simTime * 0.75;
    const targetX = 24 + Math.cos(t) * 6.5;
    const targetZ = Math.sin(t * 1.4) * 5.5;
    const dx = targetX - star.x;
    const dz = targetZ - star.z;
    star.vx = dx * 2.2;
    star.vz = dz * 2.2;
    star.x += star.vx * dt;
    star.z += star.vz * dt;
    star.rotY = Math.atan2(star.vx, star.vz);

    this.ballX = star.x + Math.sin(star.rotY) * 0.55;
    this.ballZ = star.z + Math.cos(star.rotY) * 0.55;
    this.ballY = TUNABLE_FEEL.ballRadius + Math.abs(Math.sin(t * 3.5)) * 0.14;
    this.ballMesh.position.set(this.ballX, this.ballY, this.ballZ);
    this.ballShadow.position.set(this.ballX, 0.014, this.ballZ);

    this.players.forEach((p, idx) => {
      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.root.rotation.y = p.rotY;
      animatePlayerRig(p.rig, {
        speed: Math.hypot(p.vx, p.vz),
        maxSpeed: 8,
        hasBall: idx === this.controlledHomeIdx,
        swingProgress: 0,
        celebrationPhase: 0,
        gkDive: 0,
        staminaRatio: 1,
        isControlled: idx === this.controlledHomeIdx,
        time: this.simTime,
        dt,
      });
    });

    this.cameraDirector.update(dt, this.camera, {
      mode: 'player_lock',
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      focusPlayerX: star.x,
      focusPlayerZ: star.z,
      focusPlayerRotY: star.rotY,
      isReplay: false,
      replayOrbitAngle: 0,
      attackingGoalX: 45,
      ballSpeed: 5,
    });
  }

  private updateStadiumVisuals(dt: number) {
    this.stadium.ledTexture.offset.x += dt * 0.08;

    // Animate GPU-instanced crowd bounce (torsos + heads in sync)
    const bounceSpeed = 3.5 + this.crowdExcitement * 7.5;
    const bounceAmp = 0.04 + this.crowdExcitement * 0.28;
    const count = this.stadium.crowdMesh.count;
    for (let i = 0; i < count; i++) {
      const dy = Math.abs(Math.sin(this.simTime * bounceSpeed + i * 0.7)) * bounceAmp;

      this._mat4.copy(this.stadium.crowdBaseMatrices[i]);
      this._mat4.elements[13] = this.stadium.crowdBaseY[i] + dy;
      this.stadium.crowdMesh.setMatrixAt(i, this._mat4);

      this._mat4.copy(this.stadium.crowdHeadBaseMatrices[i]);
      this._mat4.elements[13] = this.stadium.crowdHeadBaseY[i] + dy;
      this.stadium.crowdHeadMesh.setMatrixAt(i, this._mat4);
    }
    this.stadium.crowdMesh.instanceMatrix.needsUpdate = true;
    this.stadium.crowdHeadMesh.instanceMatrix.needsUpdate = true;
  }

  private updateReplayPlayback(dt: number) {
    this.phaseTimer -= dt;
    this.replayOrbitAngle += dt * 0.55;

    if (this.replayFrames.length > 0) {
      this.replayCursor = Math.min(this.replayFrames.length - 1, this.replayCursor + dt * 15); // 0.5x slow-mo
      const f = this.replayFrames[Math.floor(this.replayCursor)];
      if (f) {
        this.ballX = f.ballX;
        this.ballY = f.ballY;
        this.ballZ = f.ballZ;
        this.ballMesh.position.set(f.ballX, f.ballY, f.ballZ);
        this.ballShadow.position.set(f.ballX, 0.014, f.ballZ);

        f.players.forEach((pf, idx) => {
          const p = this.players[idx];
          if (!p) return;
          p.rig.root.position.set(pf.x, 0, pf.z);
          p.rig.root.rotation.y = pf.rotY;
          animatePlayerRig(p.rig, {
            speed: pf.speed,
            maxSpeed: 9,
            hasBall: pf.hasBall,
            swingProgress: pf.swingProgress,
            celebrationPhase: this.phase === 'GoalReplay' && p.teamSide === this.celebratingSide ? this.simTime : 0,
            gkDive: pf.gkDive,
            staminaRatio: p.stamina / 100,
            isControlled: idx === this.controlledHomeIdx,
            time: this.simTime * 0.5,
            dt: dt * 0.5,
          });
        });
      }
    }

    this.cameraDirector.update(dt, this.camera, {
      mode: 'broadcast',
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      focusPlayerX: this.ballX,
      focusPlayerZ: this.ballZ,
      focusPlayerRotY: 0,
      isReplay: true,
      replayOrbitAngle: this.replayOrbitAngle,
      attackingGoalX: 45,
      ballSpeed: 0,
    });

    if (this.phaseTimer <= 0) {
      this.referralClaim = null;
      this.celebratingSide = null;
      if (this.config.mode === 'shootout_arena') {
        this.advanceShootoutTurn();
      } else {
        this.resetKickoff(this.lastTouchSide === 'home' ? 'away' : 'home');
      }
    }
  }

  private updatePenaltyCorner(dt: number, input: InputState) {
    const dims = getPitchDims(this.config.format);
    const dir = this.pcAttackingSide === 'home' ? 1 : -1;
    const goalX = (dims.length / 2) * dir;
    const topCircleX = goalX - dir * (dims.circleRadius + 0.6);

    if (this.pcStage === 'inject') {
      this.pcStageTimer -= dt;
      if (this.pcStageTimer <= 0 || (this.pcAttackingSide === 'home' && (input.passHeld || input.shootHeld))) {
        // Inject to top of circle!
        this.pcStage = 'stop';
        const injector = this.players.find((p) => p.teamSide === this.pcAttackingSide && p.profile.position !== 'GK');
        const stopper = this.players[this.controlledHomeIdx];
        if (injector && stopper) {
          this.ballOwnerIdx = null;
          this.ballState = 'Passed';
          const tx = topCircleX;
          const tz = 0;
          const dx = tx - this.ballX;
          const dz = tz - this.ballZ;
          const dist = Math.max(0.1, Math.hypot(dx, dz));
          const spd = 20;
          this.ballVx = (dx / dist) * spd;
          this.ballVz = (dz / dist) * spd;
          injector.swingTimer = 0.25;
          soundEngine.playStickImpact('push', 0.8, this.config.weather === 'rain');
          this.pcStageTimer = 0.9;
        }
      }
    } else if (this.pcStage === 'stop') {
      this.pcStageTimer -= dt;
      const distTop = Math.hypot(this.ballX - topCircleX, this.ballZ);
      if (distTop < 1.35 || this.pcStageTimer <= 0) {
        this.pcStage = 'strike';
        const flickIdx = this.players.findIndex(
          (p) => p.teamSide === this.pcAttackingSide && p.profile.position !== 'GK' && Math.hypot(p.x - topCircleX, p.z) < 4
        );
        if (flickIdx >= 0) {
          this.ballOwnerIdx = flickIdx;
          this.ballState = 'Controlled';
          if (this.pcAttackingSide === 'home') this.controlledHomeIdx = flickIdx;
          this.ballVx = 0;
          this.ballVz = 0;
        }
        // If AI is attacking, AI fires drag flick after brief beat
        if (this.pcAttackingSide === 'away') {
          this.pcStageTimer = 0.45;
        }
      }
    } else if (this.pcStage === 'strike') {
      if (this.pcAttackingSide === 'away') {
        this.pcStageTimer -= dt;
        if (this.pcStageTimer <= 0 && this.ballOwnerIdx !== null) {
          const flickPlayer = this.players[this.ballOwnerIdx];
          this.executeShot(flickPlayer, 0.92, 'drag_flick', -1, (Math.random() - 0.5) * 2.8);
          this.phase = 'Live';
        }
      } else if (this.ballOwnerIdx === null) {
        // User fired! Transition to Live
        this.phase = 'Live';
      }
    }
  }

  private updateShootoutClock(dt: number) {
    this.shootoutTimerSec -= dt;
    if (this.shootoutTimerSec <= 0) {
      this.setBanner('TIME EXPIRED', '8 seconds elapsed — GK wins the shootout duel!', '#F43F5E');
      soundEngine.playWhistle(true);
      this.recordShootoutResult(false);
    }
  }

  private recordShootoutResult(scored: boolean) {
    if (this.shootoutTurn === 'home') {
      this.shootoutHomeMarks.push(scored);
      if (scored) {
        this.homeScore++;
        this.academyScore++;
      }
      this.setupShootoutAttempt('away');
    } else {
      this.shootoutAwayMarks.push(scored);
      if (scored) this.awayScore++;
      this.shootoutRound++;
      if (this.shootoutRound > 5 && this.homeScore !== this.awayScore) {
        this.phase = 'FullTime';
        soundEngine.playWhistle(true);
      } else {
        this.setupShootoutAttempt('home');
      }
    }
  }

  private advanceShootoutTurn() {
    this.recordShootoutResult(this.celebratingSide !== null);
  }

  private updateMatchClock(dt: number) {
    if (this.config.mode === 'skill_academy') return;

    this.clockSec -= dt;
    if (this.advantageTimer > 0) {
      this.advantageTimer -= dt;
      if (this.advantageTimer <= 0) this.advantageSide = null;
    }

    if (this.ballOwnerIdx !== null) {
      const side = this.players[this.ballOwnerIdx].teamSide;
      if (side === 'home') this.stats.homePossessionTime += dt;
      else this.stats.awayPossessionTime += dt;
    }

    if (this.clockSec <= 0) {
      this.clockSec = 0;
      if (this.quarter < 4) {
        this.phase = 'QuarterBreak';
        this.phaseTimer = 4.0;
        soundEngine.playWhistle(true);
        this.setBanner(`END OF QUARTER ${this.quarter}`, 'Teams hydrating at the benches', '#38BDF8');
      } else {
        this.phase = 'FullTime';
        soundEngine.playWhistle(true);
        this.setBanner('FULL TIME', `Final Score: ${this.homeScore} - ${this.awayScore}`, '#3DFFB8');
      }
    }
  }

  private updateSinBins(dt: number) {
    for (let i = this.sinBins.length - 1; i >= 0; i--) {
      this.sinBins[i].remainingSec -= dt;
      if (this.sinBins[i].remainingSec <= 0) {
        const entry = this.sinBins[i];
        const p = this.players.find((pl) => pl.profile.id === entry.playerId);
        if (p) p.sinBinRemaining = 0;
        this.sinBins.splice(i, 1);
      }
    }
  }

  private updatePlayers(dt: number, input: InputState) {
    const dims = getPitchDims(this.config.format);
    const halfL = dims.length / 2;
    const halfW = dims.width / 2;

    if (this.oneTouchWindow > 0) this.oneTouchWindow -= dt;

    // Player Switch request
    if (input.switchPressed && this.phase === 'Live') {
      this.switchControlledPlayer();
    }

    // Charge Pass / Shoot for controlled home player
    const ctrl = this.players[this.controlledHomeIdx];
    const hasBallHome = this.ballOwnerIdx === this.controlledHomeIdx;

    if (hasBallHome && ctrl) {
      if (input.shootHeld) {
        this.shootCharge = Math.min(1, this.shootCharge + dt * 1.65);
      } else if (this.prevShootHeld && this.shootCharge > 0.04) {
        const goalSide = 1;
        const aimZ = input.moveZ * (dims.goalWidth * 0.48);
        const isReverse = Math.sin(ctrl.rotY) < -0.25;
        const sType: ShotType =
          this.phase === 'PenaltyCorner' || ctrl.profile.isDragFlicker && this.shootCharge > 0.72
            ? 'drag_flick'
            : isReverse
            ? 'reverse_hit'
            : this.shootCharge > 0.65
            ? 'hit'
            : 'slap';
        this.executeShot(ctrl, this.shootCharge, sType, goalSide, aimZ);
        this.shootCharge = 0;
      }

      if (input.passHeld) {
        this.passCharge = Math.min(1, this.passCharge + dt * 2.0);
      } else if (this.prevPassHeld && this.passCharge > 0.02) {
        this.executePass(ctrl, this.passCharge, input.moveX, input.moveZ, false);
        this.passCharge = 0;
      }

      if (input.aerialPressed) {
        this.executePass(ctrl, 0.9, input.moveX || 1, input.moveZ, true);
      }

      if (input.skillPressed && ctrl.skillAnimTimer <= 0) {
        this.triggerSkillMove(ctrl, input);
      }
    } else {
      this.shootCharge = 0;
      this.passCharge = 0;
      // Without ball: Tackle / Block
      if (input.tacklePressed && ctrl) {
        this.attemptTackle(ctrl);
      }
    }

    this.prevPassHeld = input.passHeld;
    this.prevShootHeld = input.shootHeld;

    // AI decision tick
    this.aiDecisionTimer -= dt;
    const runAiThink = this.aiDecisionTimer <= 0;
    if (runAiThink) {
      this.aiDecisionTimer = this.getAiReactionInterval(this.config.difficulty);
    }

    // Move every player
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.redCarded || p.sinBinRemaining > 0) {
        p.rig.root.visible = false;
        continue;
      }
      p.rig.root.visible = true;

      if (p.stealCooldown > 0) p.stealCooldown -= dt;
      if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);
      if (p.skillAnimTimer > 0) p.skillAnimTimer = Math.max(0, p.skillAnimTimer - dt);
      if (Math.abs(p.gkDive) > 0.01) p.gkDive = THREE.MathUtils.damp(p.gkDive, 0, 5.5, dt);

      const isUserHome = i === this.controlledHomeIdx;
      const isUserAway = this.config.localTwoPlayer && i === this.controlledAwayIdx;
      const hasBall = this.ballOwnerIdx === i;

      let moveX = 0;
      let moveZ = 0;
      let sprint = false;

      if (isUserHome) {
        moveX = input.moveX;
        moveZ = input.moveZ;
        sprint = input.sprint;
      } else if (isUserAway) {
        moveX = input.p2MoveX;
        moveZ = input.p2MoveZ;
        sprint = input.p2Sprint;
        if (hasBall && input.p2ShootPressed) {
          this.executeShot(p, 0.85, 'hit', -1, input.p2MoveZ * 1.6);
        } else if (hasBall && input.p2PassPressed) {
          this.executePass(p, 0.55, input.p2MoveX, input.p2MoveZ, false);
        } else if (!hasBall && input.p2TacklePressed) {
          this.attemptTackle(p);
        }
      } else {
        // Team AI steering
        const aiMove = this.computeAiSteering(p, i, runAiThink, input.pressCallHeld);
        moveX = aiMove.mx;
        moveZ = aiMove.mz;
        sprint = aiMove.sprint;
      }

      // Compute velocity
      const mag = Math.hypot(moveX, moveZ);
      const normX = mag > 0.05 ? moveX / Math.max(1, mag) : 0;
      const normZ = mag > 0.05 ? moveZ / Math.max(1, mag) : 0;

      const paceFactor = 0.82 + (p.profile.attributes.pace / 100) * 0.34;
      const canSprint = sprint && p.stamina > 8;
      let maxSpd = TUNABLE_FEEL.baseRunSpeed * paceFactor;
      if (canSprint) {
        maxSpd += TUNABLE_FEEL.sprintSpeedBonus * (p.profile.attributes.acceleration / 100);
        p.stamina = Math.max(0, p.stamina - TUNABLE_FEEL.staminaDrainPerSec * dt);
      } else {
        p.stamina = Math.min(100, p.stamina + TUNABLE_FEEL.staminaRegenPerSec * dt);
      }
      if (hasBall) maxSpd *= TUNABLE_FEEL.dribbleSpeedFactor;

      const targetVx = normX * maxSpd;
      const targetVz = normZ * maxSpd;
      const accelLambda = 11.5;
      p.vx = THREE.MathUtils.damp(p.vx, targetVx, accelLambda, dt);
      p.vz = THREE.MathUtils.damp(p.vz, targetVz, accelLambda, dt);

      p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -halfL - 1.5, halfL + 1.5);
      p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -halfW - 1.5, halfW + 1.5);

      const spd = Math.hypot(p.vx, p.vz);
      let turnBank = 0;
      if (spd > 0.4) {
        const desiredRot = Math.atan2(p.vx, p.vz);
        // Smooth angular turn + banking lean
        let diff = desiredRot - p.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.rotY += diff * Math.min(1, dt * 12);
        turnBank = -diff * 0.18 * Math.min(1, spd / 6);
      }

      let headLookYaw = Math.atan2(this.ballX - p.x, this.ballZ - p.z) - p.rotY;
      while (headLookYaw > Math.PI) headLookYaw -= Math.PI * 2;
      while (headLookYaw < -Math.PI) headLookYaw += Math.PI * 2;

      // Sync 3D mesh + procedural locomotion
      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.root.rotation.y = p.rotY;
      animatePlayerRig(p.rig, {
        speed: spd,
        maxSpeed: TUNABLE_FEEL.baseRunSpeed + TUNABLE_FEEL.sprintSpeedBonus,
        hasBall,
        swingProgress: p.swingTimer > 0 ? 1 - p.swingTimer / p.swingDuration : 0,
        celebrationPhase: this.celebratingSide === p.teamSide ? this.celebrationTimer : 0,
        gkDive: p.gkDive,
        staminaRatio: p.stamina / 100,
        isControlled: isUserHome,
        time: this.simTime + i * 0.37,
        dt,
        turnBank,
        headLookYaw,
      });

      // Check circle entry stat
      if (isUserHome) {
        const inCircleNow = isInsideShootingCircle(p.x, p.z, 1, this.config.format);
        if (inCircleNow && !this.wasInCircle && hasBall) {
          this.stats.homeCircleEntries++;
        }
        this.wasInCircle = inCircleNow;
      }
    }
  }

  private computeAiSteering(
    p: SimPlayer,
    idx: number,
    runThink: boolean,
    pressCall: boolean
  ): { mx: number; mz: number; sprint: boolean } {
    const dims = getPitchDims(this.config.format);
    const dir = p.teamSide === 'home' ? 1 : -1;
    const isGK = p.profile.position === 'GK';
    const hasBall = this.ballOwnerIdx === idx;

    // 1. Goalkeeper AI
    if (isGK) {
      const ownGoalX = -(dims.length / 2) * dir;
      const targetX = ownGoalX + dir * 1.15;
      const clampedBallZ = THREE.MathUtils.clamp(this.ballZ * 0.55, -dims.goalWidth * 0.48, dims.goalWidth * 0.48);

      // Rush out in 1v1 or Shootout
      const distToBall = Math.hypot(this.ballX - p.x, this.ballZ - p.z);
      if (this.phase === 'Shootout' || (Math.abs(this.ballX - ownGoalX) < 12 && distToBall < 8)) {
        const rx = this.ballX - p.x;
        const rz = this.ballZ - p.z;
        const rLen = Math.max(0.1, Math.hypot(rx, rz));
        return { mx: rx / rLen, mz: rz / rLen, sprint: true };
      }

      const dx = targetX - p.x;
      const dz = clampedBallZ - p.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) return { mx: 0, mz: 0, sprint: false };
      return { mx: dx / len, mz: dz / len, sprint: len > 1.5 };
    }

    // 2. Freeze non-active attackers during PC inject
    if (this.phase === 'PenaltyCorner' && this.pcStage !== 'strike') {
      return { mx: 0, mz: 0, sprint: false };
    }

    // 3. AI With Ball
    if (hasBall) {
      const targetGoalX = (dims.length / 2) * dir;
      const distToGoal = Math.hypot(targetGoalX - p.x, -p.z);
      const inCircle = isInsideShootingCircle(p.x, p.z, dir, this.config.format);

      if (runThink) {
        if ((inCircle || this.config.format === 'hockey5s') && distToGoal < 19) {
          const aimZ = (Math.random() - 0.5) * dims.goalWidth * 0.85;
          const acc = this.getDifficultyAccuracy();
          this.executeShot(p, 0.72 + acc * 0.25, Math.random() > 0.7 ? 'reverse_hit' : 'hit', dir, aimZ);
          return { mx: 0, mz: 0, sprint: false };
        }
        // Check nearby pressure -> pass to open teammate
        const nearestOpp = this.findNearestOpponent(p);
        if (nearestOpp && Math.hypot(nearestOpp.x - p.x, nearestOpp.z - p.z) < 4.2 && Math.random() < 0.65) {
          this.executePass(p, 0.55, dir, (Math.random() - 0.5) * 0.8, false);
          return { mx: 0, mz: 0, sprint: false };
        }
      }

      // Dribble toward circle, avoiding adaptive wing bias
      const zBias =
        this.userSkillFrequency.wingRight > this.userSkillFrequency.wingLeft ? -2.5 : 2.5;
      const dx = targetGoalX - dir * 7 - p.x;
      const dz = zBias - p.z;
      const len = Math.max(0.1, Math.hypot(dx, dz));
      return { mx: dx / len, mz: dz / len, sprint: distToGoal > 18 };
    }

    // 4. AI Without Ball: Closest chaser presses the ball
    const ballOwnerSide = this.ballOwnerIdx !== null ? this.players[this.ballOwnerIdx].teamSide : null;
    const isTeamDefending = ballOwnerSide !== p.teamSide;

    const myDistToBall = Math.hypot(this.ballX - p.x, this.ballZ - p.z);
    let closerTeammates = 0;
    for (let j = 0; j < this.players.length; j++) {
      const other = this.players[j];
      if (other === p || other.teamSide !== p.teamSide || other.profile.position === 'GK' || other.redCarded || other.sinBinRemaining > 0) continue;
      if (Math.hypot(this.ballX - other.x, this.ballZ - other.z) < myDistToBall) {
        closerTeammates++;
      }
    }

    const maxPressers = pressCall && p.teamSide === 'home' ? 2 : 1;
    if (isTeamDefending && closerTeammates < maxPressers && myDistToBall < 24) {
      if (runThink && myDistToBall < TUNABLE_FEEL.tackleRange && Math.random() < this.getDifficultyAccuracy()) {
        this.attemptTackle(p);
      }
      const dx = this.ballX - p.x;
      const dz = this.ballZ - p.z;
      const len = Math.max(0.1, Math.hypot(dx, dz));
      return { mx: dx / len, mz: dz / len, sprint: myDistToBall > 5 };
    }

    // Loose ball chase
    if (this.ballOwnerIdx === null && closerTeammates === 0) {
      const dx = this.ballX - p.x;
      const dz = this.ballZ - p.z;
      const len = Math.max(0.1, Math.hypot(dx, dz));
      return { mx: dx / len, mz: dz / len, sprint: true };
    }

    // Tactical formation shift relative to ball position
    const shiftX = THREE.MathUtils.clamp(this.ballX * 0.48, -dims.length * 0.28, dims.length * 0.28);
    const shiftZ = THREE.MathUtils.clamp(this.ballZ * 0.32, -dims.width * 0.22, dims.width * 0.22);
    const supportOffset = ballOwnerSide === p.teamSide ? dir * 8 : -dir * 6;
    const tx = THREE.MathUtils.clamp(p.homeAnchorX + shiftX + supportOffset, -dims.length * 0.46, dims.length * 0.46);
    const tz = THREE.MathUtils.clamp(p.homeAnchorZ + shiftZ, -dims.width * 0.45, dims.width * 0.45);

    const dx = tx - p.x;
    const dz = tz - p.z;
    const dLen = Math.hypot(dx, dz);
    if (dLen < 0.8) return { mx: 0, mz: 0, sprint: false };
    return { mx: dx / dLen, mz: dz / dLen, sprint: dLen > 9 };
  }

  private updateBallPhysics(dt: number) {
    const dims = getPitchDims(this.config.format);
    const isWet = this.config.weather === 'rain' || this.config.stadiumId === 'olympic_final';

    // Controlled dribble soft-attachment to stick head
    if (this.ballOwnerIdx !== null) {
      const owner = this.players[this.ballOwnerIdx];
      const weave = Math.sin(this.simTime * 9.5) * (0.28 - (owner.profile.attributes.dribbling / 100) * 0.16);
      const reach = 0.56;
      const forwardX = Math.sin(owner.rotY);
      const forwardZ = Math.cos(owner.rotY);
      const rightX = Math.cos(owner.rotY);
      const rightZ = -Math.sin(owner.rotY);

      const targetBX = owner.x + forwardX * reach + rightX * (0.14 + weave);
      const targetBZ = owner.z + forwardZ * reach + rightZ * (0.14 + weave);
      this.ballX = THREE.MathUtils.damp(this.ballX, targetBX, 24, dt);
      this.ballZ = THREE.MathUtils.damp(this.ballZ, targetBZ, 24, dt);

      if (owner.skillAnimTimer > 0) {
        // 3D Lift arc while active
        this.ballY = TUNABLE_FEEL.ballRadius + Math.sin((owner.skillAnimTimer / 0.45) * Math.PI) * 0.58;
      } else {
        this.ballY = TUNABLE_FEEL.ballRadius;
      }
      this.ballVx = owner.vx;
      this.ballVz = owner.vz;
      this.ballVy = 0;

      this.lastTouchSide = owner.teamSide;
      const attackDir = owner.teamSide === 'home' ? 1 : -1;
      if (isInsideShootingCircle(this.ballX, this.ballZ, attackDir, this.config.format)) {
        this.lastTouchInsideCircle = true;
      }
    } else {
      // Free / Passed / Shot / Aerial ball kinematics
      const friction = isWet ? TUNABLE_FEEL.wetTurfFriction : TUNABLE_FEEL.dryTurfFriction;
      const onGround = this.ballY <= TUNABLE_FEEL.ballRadius + 0.03;

      if (onGround) {
        const speed = Math.hypot(this.ballVx, this.ballVz);
        if (speed > 0.05) {
          const drop = Math.min(speed, friction * dt);
          const ratio = (speed - drop) / speed;
          this.ballVx *= ratio;
          this.ballVz *= ratio;
        } else {
          this.ballVx = 0;
          this.ballVz = 0;
          if (this.ballState !== 'Dead') this.ballState = 'Free';
        }
      } else {
        // Air drag + curve spin + gravity
        this.ballVx *= 1 - TUNABLE_FEEL.airDrag * dt;
        this.ballVz *= 1 - TUNABLE_FEEL.airDrag * dt;
        this.ballVz += this.ballSpinZ * dt * 3.8;
        this.ballVy -= TUNABLE_FEEL.gravity * dt;
      }

      this.ballX += this.ballVx * dt;
      this.ballY += this.ballVy * dt;
      this.ballZ += this.ballVz * dt;

      if (this.ballY < TUNABLE_FEEL.ballRadius) {
        this.ballY = TUNABLE_FEEL.ballRadius;
        if (Math.abs(this.ballVy) > 1.8) {
          this.ballVy = -this.ballVy * TUNABLE_FEEL.turfRestitution;
          this.turfSpray.emitTurfSpray(this.ballX, 0.05, this.ballZ, 6, 0.6);
        } else {
          this.ballVy = 0;
          if (this.ballState === 'Aerial') this.ballState = 'Free';
        }
      }

      // Check player ball pickup / GK save / deflection
      this.checkBallPlayerInteractions();

      // Check Goal / Backboard / Post / Sideline
      this.checkPitchAndGoalBounds(dims);
    }

    // Update 3D ball & trail
    this.ballMesh.position.set(this.ballX, this.ballY, this.ballZ);
    this.ballMesh.rotation.z -= this.ballVx * dt * 4;
    this.ballMesh.rotation.x += this.ballVz * dt * 4;
    this.ballShadow.position.set(this.ballX, 0.014, this.ballZ);
    const shadowScale = Math.max(0.4, 1 - this.ballY * 0.16);
    this.ballShadow.scale.setScalar(shadowScale);

    // Shift trail
    for (let i = 23; i > 0; i--) {
      this.trailPositions[i * 3] = this.trailPositions[(i - 1) * 3];
      this.trailPositions[i * 3 + 1] = this.trailPositions[(i - 1) * 3 + 1];
      this.trailPositions[i * 3 + 2] = this.trailPositions[(i - 1) * 3 + 2];
    }
    this.trailPositions[0] = this.ballX;
    this.trailPositions[1] = this.ballY;
    this.trailPositions[2] = this.ballZ;
    this.ballTrailLine.geometry.attributes.position.needsUpdate = true;
    (this.ballTrailLine.material as THREE.LineBasicMaterial).opacity =
      Math.hypot(this.ballVx, this.ballVz) > 12 ? 0.55 : 0;
  }

  private checkBallPlayerInteractions() {
    const ballSpeed = Math.hypot(this.ballVx, this.ballVz);
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.redCarded || p.sinBinRemaining > 0 || p.stealCooldown > 0) continue;

      const dist = Math.hypot(p.x - this.ballX, p.z - this.ballZ);
      const isGK = p.profile.position === 'GK';

      // Goalkeeper pad/kicker save
      if (isGK && dist < 1.35 && this.ballY < 1.9 && ballSpeed > 7) {
        p.gkDive = this.ballZ > p.z ? 1 : -1;
        p.stealCooldown = 0.45;
        if (p.teamSide === 'home') this.stats.homeSaves++;
        else this.stats.awaySaves++;

        if (this.config.mode === 'skill_academy' && this.config.academyDrillId === 'drill_gk_wall') {
          this.academyScore++;
        }

        // Deflect ball wide or clear
        const clearDir = p.teamSide === 'home' ? 1 : -1;
        this.ballVx = clearDir * (9 + Math.random() * 6);
        this.ballVz = (this.ballZ >= p.z ? 1 : -1) * (7 + Math.random() * 6);
        this.ballVy = 1.5;
        this.ballState = 'Deflected';
        this.lastTouchSide = p.teamSide;
        this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.65);
        soundEngine.playStickImpact('slap', 0.9, false);
        soundEngine.pulseCrowd(0.65, 1.5);
        this.setCommentary(`Brilliant split save by ${p.profile.lastName}! The crowd gasps!`);
        this.addEvent('save', p.teamSide, p.profile.lastName, 'Kicker Save');
        if (this.phase === 'Shootout') {
          this.recordShootoutResult(false);
        }
        return;
      }

      // Field player trap / intercept (ball must be reachable height < 0.7m unless aerial)
      if (!isGK && dist < 0.92 && this.ballY < 0.68) {
        const isAttackerInCircle = isInsideShootingCircle(
          p.x,
          p.z,
          p.teamSide === 'home' ? 1 : -1,
          this.config.format
        );
        if (isAttackerInCircle) this.lastTouchInsideCircle = true;

        // Feet foul check on fast shot hitting defender's foot accidentally
        if (
          this.config.ruleSet.enforceFeet &&
          ballSpeed > 14 &&
          p.teamSide !== this.lastTouchSide &&
          Math.random() < 0.14 &&
          this.phase === 'Live'
        ) {
          this.handleFoul('feet', p.teamSide, p.x, p.z);
          return;
        }

        // Clean trap!
        this.ballOwnerIdx = i;
        this.ballState = 'Controlled';
        this.lastTouchSide = p.teamSide;
        if (p.teamSide === 'home') this.controlledHomeIdx = i;
        soundEngine.playStickImpact('push', 0.4, false);
        return;
      }
    }
  }

  private checkPitchAndGoalBounds(dims: ReturnType<typeof getPitchDims>) {
    const halfL = dims.length / 2;
    const halfW = dims.width / 2;
    const halfGoal = dims.goalWidth / 2;

    // Goal check (+X is away goal defended by away; -X is home goal defended by home)
    const inGoalZ = Math.abs(this.ballZ) < halfGoal - 0.08;
    const inGoalY = this.ballY <= dims.goalHeight;

    if (inGoalZ && inGoalY && (this.ballX > halfL || this.ballX < -halfL)) {
      const scoringSide: 'home' | 'away' = this.ballX > halfL ? 'home' : 'away';

      // Circle Rule check!
      const validCircle =
        !this.config.ruleSet.enforceCircleRule ||
        this.config.format === 'hockey5s' ||
        this.lastTouchInsideCircle;

      // Backboard thunk SFX if low shot
      if (this.ballY <= dims.backboardHeight + 0.12) {
        soundEngine.playBackboardThunk();
      }

      if (!validCircle) {
        // Shot from outside circle — no goal, 16-yard / 23m restart!
        soundEngine.playWhistle(false);
        this.setBanner(
          'NO GOAL · OUTSIDE CIRCLE',
          'FIH Circle Rule: Ball must be touched by an attacker inside the D!',
          '#F59E0B'
        );
        this.setCommentary('Hit into the backboard, but it came from outside the circle! No goal!');
        this.resetKickoff(scoringSide === 'home' ? 'away' : 'home');
        return;
      }

      // VALID GOAL!
      if (scoringSide === 'home') {
        this.homeScore++;
        this.stats.homeGoals++;
        if (this.config.mode === 'skill_academy') this.academyScore++;
      } else {
        this.awayScore++;
        this.stats.awayGoals++;
      }

      this.crowdExcitement = 1.0;
      soundEngine.playWhistle(true);
      soundEngine.playGoalStinger();
      soundEngine.pulseCrowd(1.0, 3.2);

      const scorer =
        this.players.find((p) => p.teamSide === scoringSide && p.profile.position !== 'GK') ?? this.players[0];
      this.celebratingSide = scoringSide;
      this.celebrationTimer = 3.5;

      const teamName = getTeamById(scoringSide === 'home' ? this.config.homeTeamId : this.config.awayTeamId).shortName;
      this.setBanner(
        `GOAL! ${teamName}`,
        `${scorer.profile.firstName} ${scorer.profile.lastName} · ${this.lastShotType.replace('_', ' ').toUpperCase()}`,
        '#3DFFB8'
      );
      this.setCommentary(`GOAL for ${teamName}! ${scorer.profile.lastName} buries it with a blistering ${this.lastShotType.replace('_', ' ')}!`);
      this.addEvent('goal', scoringSide, scorer.profile.lastName, this.lastShotType);
      this.replayBuffer.saveHighlight(`${teamName} Goal (${scorer.profile.lastName})`, this.quarter, this.clockSec);

      // Slow-mo goal replay
      this.replayFrames = this.replayBuffer.getRecentFrames(4.2);
      this.replayCursor = 0;
      this.phase = 'GoalReplay';
      this.phaseTimer = 3.8;
      return;
    }

    // Goalpost clang check
    if (Math.abs(Math.abs(this.ballX) - halfL) < 0.25 && Math.abs(Math.abs(this.ballZ) - halfGoal) < 0.22 && this.ballY < dims.goalHeight) {
      this.ballVx = -this.ballVx * TUNABLE_FEEL.postRestitution;
      this.ballVz = -this.ballVz * TUNABLE_FEEL.postRestitution;
      soundEngine.playPostClang();
      return;
    }

    // Hockey5s Perimeter Board Rebounds!
    if (this.config.format === 'hockey5s') {
      if (Math.abs(this.ballZ) > halfW) {
        this.ballZ = Math.sign(this.ballZ) * halfW;
        this.ballVz = -this.ballVz * TUNABLE_FEEL.boardRestitution;
        soundEngine.playBackboardThunk();
      }
      if (Math.abs(this.ballX) > halfL && !inGoalZ) {
        this.ballX = Math.sign(this.ballX) * halfL;
        this.ballVx = -this.ballVx * TUNABLE_FEEL.boardRestitution;
        soundEngine.playBackboardThunk();
      }
      return;
    }

    // 11v11 Sidelines & Backlines
    if (Math.abs(this.ballZ) > halfW) {
      // Sideline push-in (self-pass quick restart!)
      const restartSide: 'home' | 'away' = this.lastTouchSide === 'home' ? 'away' : 'home';
      this.ballZ = Math.sign(this.ballZ) * (halfW - 0.6);
      this.ballVx = 0;
      this.ballVz = 0;
      this.giveQuickRestart(restartSide, this.ballX, this.ballZ, 'Sideline Self-Pass');
    } else if (Math.abs(this.ballX) > halfL) {
      const overHomeLine = this.ballX < -halfL;
      const defendingSide: 'home' | 'away' = overHomeLine ? 'home' : 'away';
      if (this.lastTouchSide === defendingSide) {
        // Long corner (attacking 23m restart)
        const attSide: 'home' | 'away' = defendingSide === 'home' ? 'away' : 'home';
        const rx = overHomeLine ? -halfL + dims.line23m : halfL - dims.line23m;
        this.giveQuickRestart(attSide, rx, Math.sign(this.ballZ) * 8, 'Long Corner (23m)');
      } else {
        // 16-yard / 15m hit-out
        const rx = overHomeLine ? -halfL + 14.5 : halfL - 14.5;
        this.giveQuickRestart(defendingSide, rx, this.ballZ * 0.5, '16-Yard Hit-Out');
      }
    }
  }

  private giveQuickRestart(side: 'home' | 'away', x: number, z: number, label: string) {
    const taker =
      this.players.find((p) => p.teamSide === side && p.profile.position !== 'GK' && !p.redCarded && p.sinBinRemaining <= 0) ??
      this.players[0];
    taker.x = x;
    taker.z = z;
    this.ballX = x;
    this.ballZ = z;
    this.ballY = TUNABLE_FEEL.ballRadius;
    this.ballVx = 0;
    this.ballVz = 0;
    this.ballOwnerIdx = this.players.indexOf(taker);
    this.ballState = 'Controlled';
    if (side === 'home') this.controlledHomeIdx = this.ballOwnerIdx;
    this.setCommentary(`${label}: ${taker.profile.lastName} takes the quick self-pass.`);
  }

  private handleFoul(
    foulType: 'backstick' | 'feet' | 'dangerous_ball' | 'tackle_foul' | 'deliberate_circle',
    offendingTeam: 'home' | 'away',
    x: number,
    z: number
  ) {
    const decision = evaluateFoulConsequence(foulType, offendingTeam, x, z, this.config.format, this.config.ruleSet);
    if (!decision) return;

    const restartTeam: 'home' | 'away' = offendingTeam === 'home' ? 'away' : 'home';
    soundEngine.playWhistle(decision.restart !== 'FreeHit');

    if (decision.card) {
      const offender = this.players.find(
        (p) => p.teamSide === offendingTeam && p.profile.position !== 'GK' && !p.redCarded && p.sinBinRemaining <= 0
      );
      if (offender) {
        const dur = decision.card === 'green' ? 30 : decision.card === 'yellow' ? 75 : 9999; // match-scaled sin-bin
        if (decision.card === 'red') {
          offender.redCarded = true;
        } else {
          offender.sinBinRemaining = dur;
          this.sinBins.push({
            playerId: offender.profile.id,
            playerName: offender.profile.lastName,
            teamSide: offendingTeam,
            card: decision.card,
            remainingSec: dur,
          });
        }
        this.addEvent('card', offendingTeam, offender.profile.lastName, `${decision.card.toUpperCase()} CARD`);
      }
    }

    this.addEvent('foul', offendingTeam, decision.label, decision.restart);

    if (decision.restart === 'PenaltyCorner' || decision.restart === 'PenaltyStroke') {
      this.startPenaltyCorner(restartTeam);
    } else {
      this.giveQuickRestart(restartTeam, x, z, decision.label);
    }
  }

  public executePass(
    player: SimPlayer,
    charge: number,
    aimX: number,
    aimZ: number,
    isAerial: boolean
  ) {
    this.ballOwnerIdx = null;
    player.stealCooldown = 0.35;
    player.swingTimer = 0.22;
    player.swingDuration = 0.22;

    const dirX = Math.abs(aimX) + Math.abs(aimZ) > 0.15 ? aimX : Math.sin(player.rotY);
    const dirZ = Math.abs(aimX) + Math.abs(aimZ) > 0.15 ? aimZ : Math.cos(player.rotY);
    const aimLen = Math.max(0.01, Math.hypot(dirX, dirZ));
    let nx = dirX / aimLen;
    let nz = dirZ / aimLen;

    // Assisted / Semi teammate target snapping
    if (this.settings.assistLevel !== 'Manual') {
      let bestMate: SimPlayer | null = null;
      let bestScore = -999;
      for (const mate of this.players) {
        if (mate === player || mate.teamSide !== player.teamSide || mate.redCarded || mate.sinBinRemaining > 0) continue;
        const dx = mate.x - player.x;
        const dz = mate.z - player.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2 || dist > 48) continue;
        const dot = (dx / dist) * nx + (dz / dist) * nz;
        const score = dot * 2.2 - dist * 0.025;
        if (dot > 0.35 && score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
      if (bestMate) {
        const dx = bestMate.x + bestMate.vx * 0.32 - player.x;
        const dz = bestMate.z + bestMate.vz * 0.32 - player.z;
        const d = Math.max(0.1, Math.hypot(dx, dz));
        const blend = this.settings.assistLevel === 'Assisted' ? 0.92 : 0.55;
        nx = THREE.MathUtils.lerp(nx, dx / d, blend);
        nz = THREE.MathUtils.lerp(nz, dz / d, blend);
        const nl = Math.max(0.01, Math.hypot(nx, nz));
        nx /= nl;
        nz /= nl;
      }
    }

    const spd = THREE.MathUtils.lerp(TUNABLE_FEEL.passMinSpeed, TUNABLE_FEEL.passMaxSpeed, charge);
    this.ballVx = nx * spd;
    this.ballVz = nz * spd;
    this.ballVy = isAerial ? 7.8 + charge * 3.2 : 0;
    this.ballSpinZ = 0;
    this.ballState = isAerial ? 'Aerial' : 'Passed';
    this.lastShotType = isAerial ? 'aerial' : 'push';
    this.lastTouchSide = player.teamSide;
    this.lastTouchInsideCircle = isInsideShootingCircle(
      player.x,
      player.z,
      player.teamSide === 'home' ? 1 : -1,
      this.config.format
    );

    this.turfSpray.emitTurfSpray(this.ballX, 0.05, this.ballZ, 7, 0.65);
    soundEngine.playStickImpact(isAerial ? 'aerial' : 'push', 0.5 + charge * 0.4, this.config.weather === 'rain');
  }

  public executeShot(
    player: SimPlayer,
    charge: number,
    shotType: ShotType,
    goalSide: 1 | -1,
    aimOffsetZ: number
  ) {
    const dims = getPitchDims(this.config.format);
    const goalX = (dims.length / 2) * goalSide;

    this.ballOwnerIdx = null;
    player.stealCooldown = 0.45;
    player.swingTimer = 0.3;
    player.swingDuration = 0.3;
    this.hitstopTimer = TUNABLE_FEEL.hitstopSec;

    if (player.teamSide === 'home') this.stats.homeShots++;
    else this.stats.awayShots++;

    const dx = goalX - player.x;
    const dz = THREE.MathUtils.clamp(aimOffsetZ, -dims.goalWidth * 0.55, dims.goalWidth * 0.55) - player.z;
    const dist = Math.max(0.1, Math.hypot(dx, dz));

    const powerBonus = (player.profile.attributes.hittingPower / 100) * 0.16;
    const maxSpd = shotType === 'drag_flick' ? TUNABLE_FEEL.dragFlickMaxSpeed : TUNABLE_FEEL.shotMaxSpeed;
    const spd = THREE.MathUtils.lerp(TUNABLE_FEEL.shotMinSpeed, maxSpd, Math.min(1, charge + powerBonus));

    this.ballVx = (dx / dist) * spd;
    this.ballVz = (dz / dist) * spd;
    this.ballVy =
      shotType === 'drag_flick'
        ? 4.6 + charge * 2.8
        : shotType === 'flick' || shotType === 'tomahawk'
        ? 3.2 + charge * 2.2
        : charge * 1.4;
    this.ballSpinZ = shotType === 'drag_flick' ? (aimOffsetZ >= 0 ? 1.8 : -1.8) : 0;
    this.ballState = 'Shot';
    this.lastShotType = shotType;
    this.lastTouchSide = player.teamSide;

    const inCircle = isInsideShootingCircle(player.x, player.z, goalSide, this.config.format);
    this.lastTouchInsideCircle = inCircle;

    if (shotType === 'drag_flick') {
      this.userSkillFrequency.dragFlick++;
    }

    this.turfSpray.emitTurfSpray(this.ballX, 0.05, this.ballZ, 14, 1.0);
    soundEngine.playStickImpact(shotType, Math.max(0.6, charge), this.config.weather === 'rain');
    if (this.settings.hapticsEnabled && navigator.vibrate) {
      navigator.vibrate(32);
    }
  }

  private triggerSkillMove(player: SimPlayer, input: InputState) {
    player.skillAnimTimer = 0.45;
    player.swingTimer = 0.35;
    player.swingDuration = 0.35;

    const move: SkillMoveId =
      Math.abs(input.moveZ) > 0.5 ? 'v_drag' : input.sprint ? 'lift_3d' : 'indian_dribble';

    if (move === 'lift_3d') {
      this.userSkillFrequency.lift++;
    }

    // Burst forward / lateral jink
    const dir = player.teamSide === 'home' ? 1 : -1;
    player.vx += Math.sin(player.rotY) * 4.2 + dir * 1.5;
    player.vz += (input.moveZ || (Math.random() > 0.5 ? 1 : -1)) * 3.5;

    // Backstick check if low composure & simulation rules
    if (
      this.config.ruleSet.enforceBackstick &&
      player.profile.attributes.skills3d < 62 &&
      Math.random() < 0.1
    ) {
      this.handleFoul('backstick', player.teamSide, player.x, player.z);
      return;
    }

    if (this.config.mode === 'skill_academy' && this.config.academyDrillId === 'drill_3d_dribble') {
      this.academyScore++;
    }
    soundEngine.playStickImpact('push', 0.65, false);
  }

  private attemptTackle(tackler: SimPlayer) {
    tackler.swingTimer = 0.24;
    tackler.swingDuration = 0.24;
    const isGK = tackler.profile.position === 'GK';
    if (isGK) tackler.gkDive = Math.random() > 0.5 ? 0.9 : -0.9;

    const distToBall = Math.hypot(tackler.x - this.ballX, tackler.z - this.ballZ);
    if (distToBall > TUNABLE_FEEL.tackleRange + (isGK ? 0.8 : 0)) return;

    if (this.ballOwnerIdx !== null) {
      const owner = this.players[this.ballOwnerIdx];
      if (owner.teamSide === tackler.teamSide) return;

      // 3D Lift beats low block tackles!
      if (owner.skillAnimTimer > 0.12 && this.ballY > 0.28) {
        return;
      }

      const tackleSkill = tackler.profile.attributes.tackling / 100;
      const dribbleSkill = owner.profile.attributes.dribbling / 100;
      const successProb = THREE.MathUtils.clamp(0.58 + (tackleSkill - dribbleSkill) * 0.4, 0.25, 0.88);

      if (Math.random() < successProb) {
        owner.stealCooldown = TUNABLE_FEEL.stealCooldownSec;
        this.ballOwnerIdx = this.players.indexOf(tackler);
        this.ballState = 'Controlled';
        if (tackler.teamSide === 'home') {
          this.controlledHomeIdx = this.ballOwnerIdx;
          this.stats.homeTackles++;
        } else {
          this.stats.awayTackles++;
        }
        this.turfSpray.emitTurfSpray(this.ballX, 0.05, this.ballZ, 9, 0.75);
        soundEngine.playStickImpact('slap', 0.7, this.config.weather === 'rain');
      } else if (this.phase === 'Live' && Math.random() < 0.24) {
        this.handleFoul('tackle_foul', tackler.teamSide, tackler.x, tackler.z);
      }
    }
  }

  private switchControlledPlayer() {
    let bestIdx = this.controlledHomeIdx;
    let bestDist = Infinity;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.teamSide !== 'home' || i === this.controlledHomeIdx || p.redCarded || p.sinBinRemaining > 0) continue;
      const d = Math.hypot(p.x - this.ballX, p.z - this.ballZ);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    this.controlledHomeIdx = bestIdx;
    soundEngine.playUiTick();
  }

  private findNearestOpponent(p: SimPlayer): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestDist = Infinity;
    for (const o of this.players) {
      if (o.teamSide === p.teamSide || o.redCarded || o.sinBinRemaining > 0) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < bestDist) {
        bestDist = d;
        best = o;
      }
    }
    return best;
  }

  private getAiReactionInterval(diff: DifficultyLevel): number {
    switch (diff) {
      case 'Rookie':
        return 0.42;
      case 'Pro':
        return 0.26;
      case 'World Class':
        return 0.16;
      case 'Legend':
        return 0.09;
    }
  }

  private getDifficultyAccuracy(): number {
    switch (this.config.difficulty) {
      case 'Rookie':
        return 0.35;
      case 'Pro':
        return 0.6;
      case 'World Class':
        return 0.82;
      case 'Legend':
        return 0.94;
    }
  }

  private setBanner(title: string, subtitle: string, accent: string) {
    this.lastCallBanner = {
      title,
      subtitle,
      accent,
      expiresAt: performance.now() + 3400,
    };
  }

  private setCommentary(line: string) {
    this.commentaryLine = line;
    soundEngine.speakCommentary(line);
  }

  private addEvent(
    type: MatchEventLog['type'],
    teamSide: 'home' | 'away',
    playerName: string,
    detail: string
  ) {
    this.events.unshift({
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      quarter: this.quarter,
      clockSec: Math.round(this.clockSec),
      type,
      teamSide,
      playerName,
      detail,
      timestamp: Date.now(),
    });
    if (this.events.length > 20) this.events.pop();
  }

  public getRadarPositions(): Array<{ x: number; z: number; side: 'home' | 'away'; controlled: boolean }> {
    const dims = getPitchDims(this.config.format);
    return this.players
      .filter((p) => !p.redCarded && p.sinBinRemaining <= 0)
      .map((p, idx) => ({
        x: p.x / (dims.length / 2),
        z: p.z / (dims.width / 2),
        side: p.teamSide,
        controlled: idx === this.controlledHomeIdx,
      }));
  }

  public getHudSnapshot(): MatchHudSnapshot {
    const ctrl = this.players[this.controlledHomeIdx] ?? this.players[0];
    const now = performance.now();
    const banner = this.lastCallBanner && this.lastCallBanner.expiresAt > now ? this.lastCallBanner : null;
    const speedKmh = Math.round(Math.hypot(this.ballVx, this.ballVz) * 3.6);

    return {
      phase: this.phase,
      quarter: this.quarter,
      clockSec: Math.max(0, this.clockSec),
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      stats: { ...this.stats },
      controlledPlayerName: `${ctrl.profile.firstName.charAt(0)}. ${ctrl.profile.lastName}`,
      controlledPlayerNumber: ctrl.profile.number,
      controlledPlayerStamina: Math.round(ctrl.stamina),
      controlledInCircle: isInsideShootingCircle(ctrl.x, ctrl.z, 1, this.config.format),
      shotCharge: this.shootCharge,
      passCharge: this.passCharge,
      ballState: this.ballState,
      ballSpeedKmh: speedKmh,
      homeReferrals: this.homeReferrals,
      awayReferrals: this.awayReferrals,
      sinBins: [...this.sinBins],
      advantageSide: this.advantageSide,
      lastCallBanner: banner,
      referralResult: this.phase === 'VideoReferral' ? this.referralClaim : null,
      commentaryLine: this.commentaryLine,
      events: this.events,
      shootoutRound: this.shootoutRound,
      shootoutHomeMarks: this.shootoutHomeMarks,
      shootoutAwayMarks: this.shootoutAwayMarks,
      shootoutTimerSec: Math.max(0, this.shootoutTimerSec),
      pcPhaseLabel:
        this.phase === 'PenaltyCorner'
          ? this.pcStage === 'inject'
            ? 'TAP PASS / AUTO-INJECT'
            : this.pcStage === 'stop'
            ? 'BALL TRAVELING TO TOP BATTERY'
            : 'HOLD & RELEASE SHOOT TO DRAG FLICK!'
          : '',
      academyScore: this.config.mode === 'skill_academy' ? this.academyScore : undefined,
      academyTarget: this.config.mode === 'skill_academy' ? this.academyTarget : undefined,
      academyPrompt: this.config.mode === 'skill_academy' ? this.academyPrompt : undefined,
    };
  }

  public dispose() {
    this.disposed = true;
    this.stadium.disposables.forEach((d) => d.dispose());
    this.players.forEach((p) => {
      p.rig.mixer?.stopAllAction();
      p.rig.disposables.forEach((d) => d.dispose());
    });
    this.turfSpray.dispose();
    this.rainPool?.dispose();
    this.ballMesh.geometry.dispose();
    (this.ballMesh.material as THREE.Material).dispose();
    this.ballShadow.geometry.dispose();
    (this.ballShadow.material as THREE.Material).dispose();
    this.ballTrailLine.geometry.dispose();
    (this.ballTrailLine.material as THREE.Material).dispose();
  }
}
