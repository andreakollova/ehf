import * as THREE from 'three';
import { getPitchDims } from '../core/tuning';
import type { MatchFormat, StadiumId, TurfVariant, WeatherMode } from '../core/types';
import {
  createGoalNetTexture,
  createLedBoardTexture,
  createTurfRoughnessTexture,
  createTurfTexture,
} from './textures';

export interface StadiumResources {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseMatrices: THREE.Matrix4[];
  crowdBaseY: number[];
  crowdHeadMesh: THREE.InstancedMesh;
  crowdHeadBaseMatrices: THREE.Matrix4[];
  crowdHeadBaseY: number[];
  ledTexture: THREE.CanvasTexture;
  goalNetMeshes: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

function buildGoalAssembly(
  dims: ReturnType<typeof getPitchDims>,
  side: -1 | 1,
  netTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>
): { group: THREE.Group; netMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const xEdge = (dims.length / 2) * side;
  const gw = dims.goalWidth;
  const gh = dims.goalHeight;
  const gd = dims.goalDepth;
  const bh = dims.backboardHeight;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.45,
  });
  const boardMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.62,
    metalness: 0.12,
  });
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    alphaTest: 0.18,
    side: THREE.DoubleSide,
    roughness: 0.88,
    depthWrite: false,
  });
  disposables.push(postMat, boardMat, netMat);

  const postGeo = new THREE.CylinderGeometry(0.052, 0.052, gh, 14);
  const crossbarGeo = new THREE.CylinderGeometry(0.052, 0.052, gw + 0.11, 14);
  const backFrameGeo = new THREE.CylinderGeometry(0.032, 0.032, gd, 10);
  const backStanchionGeo = new THREE.CylinderGeometry(0.03, 0.03, gh, 10);
  const backBoardGeo = new THREE.BoxGeometry(0.07, bh, gw);
  const sideBoardGeo = new THREE.BoxGeometry(gd, bh, 0.07);
  const netBackGeo = new THREE.PlaneGeometry(gw, gh);
  const netTopGeo = new THREE.PlaneGeometry(gw, gd);
  const netSideGeo = new THREE.PlaneGeometry(gd, gh);
  disposables.push(
    postGeo,
    crossbarGeo,
    backFrameGeo,
    backStanchionGeo,
    backBoardGeo,
    sideBoardGeo,
    netBackGeo,
    netTopGeo,
    netSideGeo
  );

  // Front Posts & Crossbar
  const postL = new THREE.Mesh(postGeo, postMat);
  postL.position.set(xEdge, gh / 2, -gw / 2);
  postL.castShadow = true;

  const postR = new THREE.Mesh(postGeo, postMat);
  postR.position.set(xEdge, gh / 2, gw / 2);
  postR.castShadow = true;

  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(xEdge, gh, 0);
  crossbar.castShadow = true;

  // Rear Support Frame
  const rearL = new THREE.Mesh(backFrameGeo, postMat);
  rearL.rotation.z = Math.PI / 2;
  rearL.position.set(xEdge + side * (gd / 2), gh, -gw / 2);

  const rearR = new THREE.Mesh(backFrameGeo, postMat);
  rearR.rotation.z = Math.PI / 2;
  rearR.position.set(xEdge + side * (gd / 2), gh, gw / 2);

  const stanchionL = new THREE.Mesh(backStanchionGeo, postMat);
  stanchionL.position.set(xEdge + side * gd, gh / 2, -gw / 2);
  const stanchionR = new THREE.Mesh(backStanchionGeo, postMat);
  stanchionR.position.set(xEdge + side * gd, gh / 2, gw / 2);

  // FIH Backboard & Sideboards
  const backBoard = new THREE.Mesh(backBoardGeo, boardMat);
  backBoard.position.set(xEdge + side * gd, bh / 2, 0);
  backBoard.castShadow = true;
  backBoard.receiveShadow = true;

  const sideBoardL = new THREE.Mesh(sideBoardGeo, boardMat);
  sideBoardL.position.set(xEdge + side * (gd / 2), bh / 2, -gw / 2);

  const sideBoardR = new THREE.Mesh(sideBoardGeo, boardMat);
  sideBoardR.position.set(xEdge + side * (gd / 2), bh / 2, gw / 2);

  // Real alpha-mapped woven cord nets (no artificial wireframe triangles)
  const backNet = new THREE.Mesh(netBackGeo, netMat);
  backNet.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  backNet.position.set(xEdge + side * gd, gh / 2, 0);

  const topNet = new THREE.Mesh(netTopGeo, netMat);
  topNet.rotation.x = Math.PI / 2;
  topNet.rotation.z = Math.PI / 2;
  topNet.position.set(xEdge + side * (gd / 2), gh, 0);

  const sideNetL = new THREE.Mesh(netSideGeo, netMat);
  sideNetL.position.set(xEdge + side * (gd / 2), gh / 2, -gw / 2);

  const sideNetR = new THREE.Mesh(netSideGeo, netMat);
  sideNetR.position.set(xEdge + side * (gd / 2), gh / 2, gw / 2);

  group.add(
    postL,
    postR,
    crossbar,
    rearL,
    rearR,
    stanchionL,
    stanchionR,
    backBoard,
    sideBoardL,
    sideBoardR,
    backNet,
    topNet,
    sideNetL,
    sideNetR
  );
  return { group, netMesh: backNet };
}

const STAND_STEP_DEPTH = 1.65;
const STAND_STEP_HEIGHT = 0.85;

function createOuterGrassTexture(stadiumId: StadiumId, isNight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const baseColor = isNight
    ? '#0e2418'
    : stadiumId === 'rainy_club'
    ? '#1b3f27'
    : '#183d27';
  const stripeColor = isNight
    ? 'rgba(22, 62, 38, 0.45)'
    : 'rgba(38, 92, 56, 0.42)';

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = stripeColor;
      ctx.fillRect(i * 64, 0, 64, 512);
    }
  }

  for (let i = 0; i < 4500; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(rx, ry, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSlopedStandGeometry(length: number, tiers: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i < tiers; i++) {
    shape.lineTo(i * STAND_STEP_DEPTH, (i + 1) * STAND_STEP_HEIGHT);
    shape.lineTo((i + 1) * STAND_STEP_DEPTH, (i + 1) * STAND_STEP_HEIGHT);
  }
  shape.lineTo(tiers * STAND_STEP_DEPTH + 1.1, tiers * STAND_STEP_HEIGHT);
  shape.lineTo(tiers * STAND_STEP_DEPTH + 1.1, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -length / 2);
  return geo;
}

function createStadiumSeatGeometry(): THREE.BoxGeometry {
  // Compact stadium bucket seat silhouette
  return new THREE.BoxGeometry(0.46, 0.36, 0.34);
}

function createSpectatorTorsoGeometry(): THREE.CylinderGeometry {
  // Broad-shouldered athletic torso silhouette (wider left-right than front-back)
  const geo = new THREE.CylinderGeometry(0.195, 0.14, 0.48, 10);
  geo.scale(1.18, 1.0, 0.66);
  geo.computeVertexNormals();
  return geo;
}

function createSpectatorHeadGeometry(): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(0.115, 9, 8);
  geo.scale(0.92, 1.08, 0.96);
  geo.computeVertexNormals();
  return geo;
}

export function buildStadiumScene(opts: {
  format: MatchFormat;
  stadiumId: StadiumId;
  turf: TurfVariant;
  weather: WeatherMode;
  homeShort: string;
  awayShort: string;
  homeColor: string;
  awayColor: string;
  accentColor: string;
  maxAnisotropy: number;
  isLowTier: boolean;
}): StadiumResources {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  const dims = getPitchDims(opts.format);
  const isWet = opts.weather === 'rain' || opts.stadiumId === 'olympic_final';
  const isNight = opts.weather === 'night';

  // Pitch plane with roughness variation
  const apronLength = dims.length * 1.12;
  const apronWidth = dims.width * 1.16;
  const turfTex = createTurfTexture(opts.format, opts.turf, isWet, opts.maxAnisotropy);
  const roughTex = createTurfRoughnessTexture(isWet);
  const netTex = createGoalNetTexture();
  disposables.push(turfTex, roughTex, netTex);

  const pitchGeo = new THREE.PlaneGeometry(apronLength, apronWidth);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    roughnessMap: roughTex,
    roughness: isWet ? 0.42 : 0.78,
    metalness: isWet ? 0.08 : 0.02,
  });
  disposables.push(pitchGeo, pitchMat);

  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.receiveShadow = true;
  group.add(pitchMesh);

  // Open manicured outer grass surround (replaces dark gray enclosure)
  const outerGrassTex = createOuterGrassTexture(opts.stadiumId, isNight);
  const surroundGeo = new THREE.PlaneGeometry(460, 460);
  const surroundMat = new THREE.MeshStandardMaterial({
    map: outerGrassTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  disposables.push(outerGrassTex, surroundGeo, surroundMat);
  const surround = new THREE.Mesh(surroundGeo, surroundMat);
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.025;
  surround.receiveShadow = true;
  group.add(surround);

  // Flush perimeter turf track walkway (ground level, zero walls)
  const walkwayLength = apronLength + 13.5;
  const walkwayWidth = apronWidth + 13.2;
  const walkwayGeo = new THREE.PlaneGeometry(walkwayLength, walkwayWidth);
  const walkwayMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x16241d : 0x1f3a2c,
    roughness: 0.88,
  });
  disposables.push(walkwayGeo, walkwayMat);
  const walkway = new THREE.Mesh(walkwayGeo, walkwayMat);
  walkway.rotation.x = -Math.PI / 2;
  walkway.position.y = -0.012;
  walkway.receiveShadow = true;
  group.add(walkway);

  // Hockey5s Rebound Boards (official low 0.25m boards on Hockey5s only)
  if (opts.format === 'hockey5s') {
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.42,
      metalness: 0.25,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(opts.accentColor),
      emissive: new THREE.Color(opts.accentColor),
      emissiveIntensity: 0.22,
      roughness: 0.35,
    });
    const sideBoardGeo = new THREE.BoxGeometry(dims.length, 0.25, 0.16);
    const endSegmentLen = (dims.width - dims.goalWidth) / 2;
    const endBoardGeo = new THREE.BoxGeometry(0.16, 0.25, endSegmentLen);
    disposables.push(boardMat, trimMat, sideBoardGeo, endBoardGeo);

    [-1, 1].forEach((sz) => {
      const sb = new THREE.Mesh(sideBoardGeo, boardMat);
      sb.position.set(0, 0.125, sz * (dims.width / 2 + 0.08));
      sb.castShadow = true;
      group.add(sb);
    });

    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        const eb = new THREE.Mesh(endBoardGeo, trimMat);
        eb.position.set(
          sx * (dims.length / 2 + 0.08),
          0.125,
          sz * (dims.goalWidth / 2 + endSegmentLen / 2)
        );
        group.add(eb);
      });
    });
  }

  // Sleek low LED sponsor fascia mounted flush against the stand base (far from pitch lines)
  const standStartZ = apronWidth / 2 + 6.8;
  const standStartX = apronLength / 2 + 8.2;

  const ledTex = createLedBoardTexture(opts.homeShort, opts.awayShort, opts.accentColor);
  disposables.push(ledTex);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissiveMap: ledTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: isNight ? 0.65 : 0.28,
    roughness: 0.32,
  });
  const ledRibbonGeo = new THREE.BoxGeometry(apronLength + 6, 0.52, 0.14);
  disposables.push(ledMat, ledRibbonGeo);

  const ledNorth = new THREE.Mesh(ledRibbonGeo, ledMat);
  ledNorth.position.set(0, 0.26, -(standStartZ - 0.12));
  const ledSouth = new THREE.Mesh(ledRibbonGeo, ledMat);
  ledSouth.position.set(0, 0.26, standStartZ - 0.12);
  group.add(ledNorth, ledSouth);

  // Goals
  const goalLeft = buildGoalAssembly(dims, -1, netTex, disposables);
  const goalRight = buildGoalAssembly(dims, 1, netTex, disposables);
  group.add(goalLeft.group, goalRight.group);

  // Sculpted Sloped Stadium Seating Risers (fixed rotation so tiers step OUTWARD away from pitch)
  const stepTiers = opts.stadiumId === 'rainy_club' ? 5 : opts.stadiumId === 'national_centre' ? 7 : 10;
  const standMat = new THREE.MeshStandardMaterial({
    color: opts.stadiumId === 'rainy_club' ? 0x332b26 : 0x222c3c,
    roughness: 0.84,
    metalness: 0.08,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.homeColor).lerp(new THREE.Color(0x0f172a), 0.55),
    roughness: 0.45,
    metalness: 0.32,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.62,
  });
  disposables.push(standMat, fasciaMat, roofMat);

  const sideStandLen = apronLength + 8;
  const sideStandGeo = buildSlopedStandGeometry(sideStandLen, stepTiers);
  const fasciaTrimGeo = new THREE.BoxGeometry(sideStandLen, 0.18, 0.18);
  disposables.push(sideStandGeo, fasciaTrimGeo);

  // North grandstand (at -Z): +Math.PI/2 rotates +X outward toward -Z
  const standNorth = new THREE.Mesh(sideStandGeo, standMat);
  standNorth.rotation.y = Math.PI / 2;
  standNorth.position.set(0, 0, -standStartZ);
  standNorth.receiveShadow = true;

  // South grandstand (at +Z): -Math.PI/2 rotates +X outward toward +Z
  const standSouth = new THREE.Mesh(sideStandGeo, standMat);
  standSouth.rotation.y = -Math.PI / 2;
  standSouth.position.set(0, 0, standStartZ);
  standSouth.receiveShadow = true;

  const fasciaN = new THREE.Mesh(fasciaTrimGeo, fasciaMat);
  fasciaN.position.set(0, STAND_STEP_HEIGHT + 0.04, -standStartZ);
  const fasciaS = new THREE.Mesh(fasciaTrimGeo, fasciaMat);
  fasciaS.position.set(0, STAND_STEP_HEIGHT + 0.04, standStartZ);

  group.add(standNorth, standSouth, fasciaN, fasciaS);

  const hasEndStands = opts.stadiumId !== 'rainy_club';
  const endStandTiers = Math.max(4, stepTiers - 2);
  const endStandLen = apronWidth + 4;
  if (hasEndStands) {
    const endStandGeo = buildSlopedStandGeometry(endStandLen, endStandTiers);
    const endFasciaGeo = new THREE.BoxGeometry(0.18, 0.18, endStandLen);
    disposables.push(endStandGeo, endFasciaGeo);

    const standWest = new THREE.Mesh(endStandGeo, standMat);
    standWest.rotation.y = Math.PI;
    standWest.position.set(-standStartX, 0, 0);
    standWest.receiveShadow = true;

    const standEast = new THREE.Mesh(endStandGeo, standMat);
    standEast.position.set(standStartX, 0, 0);
    standEast.receiveShadow = true;

    const fasciaW = new THREE.Mesh(endFasciaGeo, fasciaMat);
    fasciaW.position.set(-standStartX, STAND_STEP_HEIGHT + 0.04, 0);
    const fasciaE = new THREE.Mesh(endFasciaGeo, fasciaMat);
    fasciaE.position.set(standStartX, STAND_STEP_HEIGHT + 0.04, 0);

    group.add(standWest, standEast, fasciaW, fasciaE);
  }

  // Architectural Roof Canopy & Trusses over North/South Grandstands
  if (opts.stadiumId === 'olympic_final' || opts.stadiumId === 'neon_arena') {
    const roofY = stepTiers * STAND_STEP_HEIGHT + 3.4;
    const canopyDepth = stepTiers * STAND_STEP_DEPTH * 0.88;
    const canopyOffsetZ = standStartZ + canopyDepth * 0.56;
    const canopyGeo = new THREE.BoxGeometry(sideStandLen + 6, 0.35, canopyDepth);
    const trussGeo = new THREE.BoxGeometry(0.45, 0.65, canopyDepth + 0.4);
    disposables.push(canopyGeo, trussGeo);

    [-1, 1].forEach((sz) => {
      const canopy = new THREE.Mesh(canopyGeo, roofMat);
      canopy.position.set(0, roofY, sz * canopyOffsetZ);
      canopy.rotation.x = sz * -0.09;
      group.add(canopy);

      for (let tx = -42; tx <= 42; tx += 14) {
        const truss = new THREE.Mesh(trussGeo, roofMat);
        truss.position.set(tx, roofY - 0.35, sz * canopyOffsetZ);
        group.add(truss);
      }
    });
  }

  // 4 Floodlight Pylons positioned cleanly outside the stadium corners
  const towerGeo = new THREE.CylinderGeometry(0.28, 0.52, 24, 10);
  const frameGeo = new THREE.BoxGeometry(4.6, 2.4, 0.45);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: isNight || opts.weather === 'rain' ? 2.4 : 0.45,
  });
  disposables.push(towerGeo, frameGeo, bulbMat);

  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const tx = sx * (standStartX + 4.5);
      const tz = sz * (standStartZ + 4.5);
      const tower = new THREE.Mesh(towerGeo, roofMat);
      tower.position.set(tx, 12, tz);
      const head = new THREE.Mesh(frameGeo, bulbMat);
      head.position.set(tx, 24, tz);
      head.lookAt(0, 0, 0);
      group.add(tower, head);
    });
  });

  // Low-profile Glass Team Dugouts tucked cleanly in front of North stand
  const benchGeo = new THREE.BoxGeometry(6.4, 1.55, 1.5);
  const benchMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.16,
    transparent: true,
    opacity: 0.48,
  });
  disposables.push(benchGeo, benchMat);
  [-1, 1].forEach((sx) => {
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(sx * 10, 0.78, -(standStartZ - 1.25));
    group.add(bench);
  });

  // Populate Stadium Seats + 2-Part Articulated Spectators (Shoulders/Torso + Head) across all stands
  interface SeatSlot {
    x: number;
    yTop: number;
    z: number;
    yaw: number;
    occupied: boolean;
  }
  const slots: SeatSlot[] = [];

  const sideSeatCols = opts.isLowTier ? 38 : 64;
  const sideSpan = sideStandLen - 4;
  for (const side of [-1, 1] as const) {
    for (let t = 0; t < stepTiers; t++) {
      const rowZ = side * (standStartZ + (t + 0.55) * STAND_STEP_DEPTH);
      const rowY = (t + 1) * STAND_STEP_HEIGHT;
      for (let c = 0; c < sideSeatCols; c++) {
        // Leave stairway aisle gaps every 13 seats
        if (c > 2 && c < sideSeatCols - 3 && c % 13 === 0) continue;
        const frac = c / Math.max(1, sideSeatCols - 1) - 0.5;
        const sx = frac * sideSpan + (t % 2 === 0 ? 0.25 : -0.25);
        const yaw = Math.atan2(-sx * 0.25, -rowZ);
        const occupied = Math.random() < (opts.stadiumId === 'rainy_club' ? 0.74 : 0.86);
        slots.push({ x: sx, yTop: rowY, z: rowZ, yaw, occupied });
      }
    }
  }

  if (hasEndStands) {
    const endSeatCols = opts.isLowTier ? 20 : 34;
    const endSpan = endStandLen - 4;
    for (const side of [-1, 1] as const) {
      for (let t = 0; t < endStandTiers; t++) {
        const rowX = side * (standStartX + (t + 0.55) * STAND_STEP_DEPTH);
        const rowY = (t + 1) * STAND_STEP_HEIGHT;
        for (let c = 0; c < endSeatCols; c++) {
          if (c > 2 && c < endSeatCols - 3 && c % 11 === 0) continue;
          const frac = c / Math.max(1, endSeatCols - 1) - 0.5;
          const sz = frac * endSpan + (t % 2 === 0 ? 0.22 : -0.22);
          const yaw = Math.atan2(-rowX, -sz * 0.25);
          const occupied = Math.random() < 0.82;
          slots.push({ x: rowX, yTop: rowY, z: sz, yaw, occupied });
        }
      }
    }
  }

  // Instanced Stadium Seats
  const seatGeo = createStadiumSeatGeometry();
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.1,
  });
  disposables.push(seatGeo, seatMat);

  const seatMesh = new THREE.InstancedMesh(seatGeo, seatMat, slots.length);
  seatMesh.frustumCulled = false;

  const occupiedSlots = slots.filter((s) => s.occupied);
  const torsoGeo = createSpectatorTorsoGeometry();
  const headGeo = createSpectatorHeadGeometry();
  const crowdMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
  });
  disposables.push(torsoGeo, headGeo, crowdMat, headMat);

  const crowdMesh = new THREE.InstancedMesh(torsoGeo, crowdMat, occupiedSlots.length);
  const crowdHeadMesh = new THREE.InstancedMesh(headGeo, headMat, occupiedSlots.length);
  crowdMesh.frustumCulled = false;
  crowdHeadMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const seatPrimary = new THREE.Color(opts.homeColor).lerp(new THREE.Color(0x1e3a8a), 0.55);
  const seatAlt = new THREE.Color(0x1e293b);

  slots.forEach((slot, idx) => {
    dummy.position.set(slot.x, slot.yTop + 0.18, slot.z);
    dummy.rotation.set(0, slot.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    seatMesh.setMatrixAt(idx, dummy.matrix);
    seatMesh.setColorAt(idx, idx % 7 === 0 ? seatAlt : seatPrimary);
  });
  seatMesh.instanceMatrix.needsUpdate = true;
  if (seatMesh.instanceColor) seatMesh.instanceColor.needsUpdate = true;
  seatMesh.computeBoundingSphere();
  group.add(seatMesh);

  const crowdBaseMatrices: THREE.Matrix4[] = [];
  const crowdBaseY: number[] = [];
  const crowdHeadBaseMatrices: THREE.Matrix4[] = [];
  const crowdHeadBaseY: number[] = [];

  const cHome = new THREE.Color(opts.homeColor);
  const cAway = new THREE.Color(opts.awayColor);
  const cAccent = new THREE.Color(opts.accentColor);
  const jacketPalette = [
    new THREE.Color(0x1e293b),
    new THREE.Color(0x334155),
    new THREE.Color(0xe2e8f0),
    new THREE.Color(0x475569),
    new THREE.Color(0x0f172a),
  ];
  const headPalette = [
    new THREE.Color(0xe5b899),
    new THREE.Color(0xc9926b),
    new THREE.Color(0x8d5524),
    new THREE.Color(0x4a2c18),
    new THREE.Color(0xf1c7a4),
    new THREE.Color(0x271c19),
  ];
  const tempColor = new THREE.Color();

  occupiedSlots.forEach((slot, i) => {
    const scale = 0.88 + Math.random() * 0.24;
    const jitterX = (Math.random() - 0.5) * 0.14;
    const jitterZ = (Math.random() - 0.5) * 0.12;
    const yawJitter = slot.yaw + (Math.random() - 0.5) * 0.24;

    const torsoY = slot.yTop + 0.44 * scale;
    dummy.position.set(slot.x + jitterX, torsoY, slot.z + jitterZ);
    dummy.rotation.set(0, yawJitter, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();

    crowdMesh.setMatrixAt(i, dummy.matrix);
    crowdBaseMatrices.push(dummy.matrix.clone());
    crowdBaseY.push(torsoY);

    const r = Math.random();
    if (r < 0.38) {
      tempColor.copy(cHome);
    } else if (r < 0.64) {
      tempColor.copy(cAway);
    } else if (r < 0.74) {
      tempColor.copy(cAccent);
    } else {
      tempColor.copy(jacketPalette[i % jacketPalette.length]);
    }
    tempColor.offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
    crowdMesh.setColorAt(i, tempColor);

    const headY = torsoY + 0.35 * scale;
    dummy.position.set(slot.x + jitterX, headY, slot.z + jitterZ);
    dummy.rotation.set(0, yawJitter, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();

    crowdHeadMesh.setMatrixAt(i, dummy.matrix);
    crowdHeadBaseMatrices.push(dummy.matrix.clone());
    crowdHeadBaseY.push(headY);

    const headCol =
      Math.random() < 0.16
        ? cHome
        : headPalette[(i + Math.floor(Math.random() * 3)) % headPalette.length];
    crowdHeadMesh.setColorAt(i, headCol);
  });

  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();

  crowdHeadMesh.instanceMatrix.needsUpdate = true;
  if (crowdHeadMesh.instanceColor) crowdHeadMesh.instanceColor.needsUpdate = true;
  crowdHeadMesh.computeBoundingSphere();

  group.add(crowdMesh, crowdHeadMesh);

  return {
    group,
    crowdMesh,
    crowdBaseMatrices,
    crowdBaseY,
    crowdHeadMesh,
    crowdHeadBaseMatrices,
    crowdHeadBaseY,
    ledTexture: ledTex,
    goalNetMeshes: [goalLeft.netMesh, goalRight.netMesh],
    disposables,
  };
}
