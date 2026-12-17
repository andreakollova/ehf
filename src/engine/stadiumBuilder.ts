import * as THREE from 'three';
import { getPitchDims } from '../core/tuning';
import type { MatchFormat, StadiumId, TurfVariant, WeatherMode } from '../core/types';
import { createLedBoardTexture, createTurfTexture } from './textures';

export interface StadiumResources {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseMatrices: THREE.Matrix4[];
  crowdBaseY: number[];
  ledTexture: THREE.CanvasTexture;
  goalNetMeshes: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

function buildGoalAssembly(
  dims: ReturnType<typeof getPitchDims>,
  side: -1 | 1,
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
    roughness: 0.25,
    metalness: 0.4,
  });
  const boardMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.1,
  });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.85,
    wireframe: true,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(postMat, boardMat, netMat);

  const postGeo = new THREE.CylinderGeometry(0.055, 0.055, gh, 12);
  const crossbarGeo = new THREE.CylinderGeometry(0.055, 0.055, gw + 0.11, 12);
  const backFrameGeo = new THREE.CylinderGeometry(0.035, 0.035, gd, 8);
  const backBoardGeo = new THREE.BoxGeometry(0.06, bh, gw);
  const sideBoardGeo = new THREE.BoxGeometry(gd, bh, 0.06);
  const netBackGeo = new THREE.PlaneGeometry(gw, gh, 14, 8);
  const netTopGeo = new THREE.PlaneGeometry(gw, gd, 14, 5);
  const netSideGeo = new THREE.PlaneGeometry(gd, gh, 5, 8);
  disposables.push(postGeo, crossbarGeo, backFrameGeo, backBoardGeo, sideBoardGeo, netBackGeo, netTopGeo, netSideGeo);

  // Left and Right posts
  const postL = new THREE.Mesh(postGeo, postMat);
  postL.position.set(xEdge, gh / 2, -gw / 2);
  postL.castShadow = true;

  const postR = new THREE.Mesh(postGeo, postMat);
  postR.position.set(xEdge, gh / 2, gw / 2);
  postR.castShadow = true;

  // Crossbar
  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(xEdge, gh, 0);
  crossbar.castShadow = true;

  // Rear frame supports
  const rearL = new THREE.Mesh(backFrameGeo, postMat);
  rearL.rotation.z = Math.PI / 2;
  rearL.position.set(xEdge + side * (gd / 2), gh, -gw / 2);

  const rearR = new THREE.Mesh(backFrameGeo, postMat);
  rearR.rotation.z = Math.PI / 2;
  rearR.position.set(xEdge + side * (gd / 2), gh, gw / 2);

  // FIH Backboard & Sideboards (0.46m high)
  const backBoard = new THREE.Mesh(backBoardGeo, boardMat);
  backBoard.position.set(xEdge + side * gd, bh / 2, 0);
  backBoard.castShadow = true;
  backBoard.receiveShadow = true;

  const sideBoardL = new THREE.Mesh(sideBoardGeo, boardMat);
  sideBoardL.position.set(xEdge + side * (gd / 2), bh / 2, -gw / 2);

  const sideBoardR = new THREE.Mesh(sideBoardGeo, boardMat);
  sideBoardR.position.set(xEdge + side * (gd / 2), bh / 2, gw / 2);

  // Nets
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

  group.add(postL, postR, crossbar, rearL, rearR, backBoard, sideBoardL, sideBoardR, backNet, topNet, sideNetL, sideNetR);
  return { group, netMesh: backNet };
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

  // Pitch plane (with apron margin matching texture ratio)
  const apronLength = dims.length * 1.12;
  const apronWidth = dims.width * 1.16;
  const turfTex = createTurfTexture(opts.format, opts.turf, isWet, opts.maxAnisotropy);
  disposables.push(turfTex);

  const pitchGeo = new THREE.PlaneGeometry(apronLength, apronWidth);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    roughness: isWet ? 0.34 : 0.72,
    metalness: isWet ? 0.08 : 0.02,
  });
  disposables.push(pitchGeo, pitchMat);

  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.receiveShadow = true;
  group.add(pitchMesh);

  // Outer ground expanse (prevents floating box in void)
  const surroundGeo = new THREE.PlaneGeometry(420, 420);
  const surroundMat = new THREE.MeshStandardMaterial({
    color: opts.weather === 'night' ? 0x070a0f : opts.stadiumId === 'rainy_club' ? 0x16241b : 0x111827,
    roughness: 0.95,
  });
  disposables.push(surroundGeo, surroundMat);
  const surround = new THREE.Mesh(surroundGeo, surroundMat);
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.04;
  surround.receiveShadow = true;
  group.add(surround);

  // Hockey5s Perimeter Rebound Boards
  if (opts.format === 'hockey5s') {
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.45,
      metalness: 0.2,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(opts.accentColor),
      emissive: new THREE.Color(opts.accentColor),
      emissiveIntensity: 0.25,
      roughness: 0.4,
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

  // LED Perimeter Ad Boards
  const ledTex = createLedBoardTexture(opts.homeShort, opts.awayShort, opts.accentColor);
  disposables.push(ledTex);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissiveMap: ledTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: opts.weather === 'night' ? 0.9 : 0.45,
    roughness: 0.3,
  });
  const ledSideGeo = new THREE.BoxGeometry(dims.length * 0.96, 0.95, 0.22);
  const ledEndGeo = new THREE.BoxGeometry(0.22, 0.95, dims.width * 0.65);
  disposables.push(ledMat, ledSideGeo, ledEndGeo);

  const ledNorth = new THREE.Mesh(ledSideGeo, ledMat);
  ledNorth.position.set(0, 0.48, -(apronWidth / 2 + 1.8));
  const ledSouth = new THREE.Mesh(ledSideGeo, ledMat);
  ledSouth.position.set(0, 0.48, apronWidth / 2 + 1.8);
  group.add(ledNorth, ledSouth);

  [-1, 1].forEach((sx) => {
    const ledEnd = new THREE.Mesh(ledEndGeo, ledMat);
    ledEnd.position.set(sx * (apronLength / 2 + 2.2), 0.48, 0);
    group.add(ledEnd);
  });

  // Goals
  const goalLeft = buildGoalAssembly(dims, -1, disposables);
  const goalRight = buildGoalAssembly(dims, 1, disposables);
  group.add(goalLeft.group, goalRight.group);

  // Stadium Architecture (Tiered stands & floodlights tailored to stadiumId)
  const tierCount =
    opts.stadiumId === 'rainy_club' ? 1 : opts.stadiumId === 'national_centre' ? 2 : 3;
  const standMat = new THREE.MeshStandardMaterial({
    color: opts.stadiumId === 'rainy_club' ? 0x3f2e26 : 0x1e293b,
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: opts.stadiumId === 'neon_arena' ? 0x0f172a : 0x334155,
    roughness: 0.45,
    metalness: 0.55,
  });
  disposables.push(standMat, roofMat);

  for (let t = 0; t < tierCount; t++) {
    const yBase = 1.1 + t * 2.4;
    const zOffset = apronWidth / 2 + 5.5 + t * 3.4;
    const sideStandGeo = new THREE.BoxGeometry(apronLength + 12, 2.2, 3.2);
    disposables.push(sideStandGeo);

    [-1, 1].forEach((sz) => {
      const stand = new THREE.Mesh(sideStandGeo, standMat);
      stand.position.set(0, yBase, sz * zOffset);
      stand.receiveShadow = true;
      group.add(stand);
    });

    if (opts.stadiumId !== 'rainy_club') {
      const endStandGeo = new THREE.BoxGeometry(3.2, 2.2, apronWidth + t * 5);
      disposables.push(endStandGeo);
      [-1, 1].forEach((sx) => {
        const stand = new THREE.Mesh(endStandGeo, standMat);
        stand.position.set(sx * (apronLength / 2 + 6 + t * 3.4), yBase, 0);
        group.add(stand);
      });
    }
  }

  // Stadium Roof / Cantilever Canopy
  if (opts.stadiumId === 'olympic_final' || opts.stadiumId === 'neon_arena') {
    const canopyGeo = new THREE.BoxGeometry(apronLength + 16, 0.45, 7.5);
    disposables.push(canopyGeo);
    [-1, 1].forEach((sz) => {
      const canopy = new THREE.Mesh(canopyGeo, roofMat);
      canopy.position.set(0, tierCount * 2.5 + 3.2, sz * (apronWidth / 2 + 8.5));
      group.add(canopy);
    });

    // Neon rim trim
    const neonTrimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(opts.accentColor),
      emissive: new THREE.Color(opts.accentColor),
      emissiveIntensity: 1.4,
    });
    const trimGeo = new THREE.BoxGeometry(apronLength + 16, 0.14, 0.2);
    disposables.push(neonTrimMat, trimGeo);
    [-1, 1].forEach((sz) => {
      const trim = new THREE.Mesh(trimGeo, neonTrimMat);
      trim.position.set(0, tierCount * 2.5 + 3.0, sz * (apronWidth / 2 + 4.9));
      group.add(trim);
    });
  }

  // 4 Corner Floodlight Towers
  const towerGeo = new THREE.CylinderGeometry(0.32, 0.55, 22, 8);
  const headGeo = new THREE.BoxGeometry(4.2, 2.2, 0.6);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: opts.weather === 'night' || opts.weather === 'rain' ? 2.2 : 0.4,
  });
  disposables.push(towerGeo, headGeo, bulbMat);

  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const tx = sx * (apronLength / 2 + 7);
      const tz = sz * (apronWidth / 2 + 7);
      const tower = new THREE.Mesh(towerGeo, roofMat);
      tower.position.set(tx, 11, tz);
      const head = new THREE.Mesh(headGeo, bulbMat);
      head.position.set(tx, 22, tz);
      head.lookAt(0, 0, 0);
      group.add(tower, head);
    });
  });

  // Dugouts / Team Benches on North Touchline
  const benchGeo = new THREE.BoxGeometry(6.5, 2.1, 1.8);
  const benchMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.2,
    transparent: true,
    opacity: 0.72,
  });
  disposables.push(benchGeo, benchMat);
  [-1, 1].forEach((sx) => {
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(sx * 10, 1.05, -(apronWidth / 2 + 3.2));
    group.add(bench);
  });

  // GPU-Instanced Animated Crowd
  const crowdPerSide = opts.isLowTier ? 90 : opts.stadiumId === 'rainy_club' ? 110 : 280;
  const totalCrowd = crowdPerSide * 2;
  const spectatorGeo = new THREE.CapsuleGeometry(0.24, 0.55, 4, 6);
  const spectatorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.75,
  });
  disposables.push(spectatorGeo, spectatorMat);

  const crowdMesh = new THREE.InstancedMesh(spectatorGeo, spectatorMat, totalCrowd);
  crowdMesh.frustumCulled = false;

  const crowdBaseMatrices: THREE.Matrix4[] = [];
  const crowdBaseY: number[] = [];
  const dummy = new THREE.Object3D();
  const cHome = new THREE.Color(opts.homeColor);
  const cAway = new THREE.Color(opts.awayColor);
  const cNeutral = new THREE.Color(0x94a3b8);

  for (let i = 0; i < totalCrowd; i++) {
    const side = i < crowdPerSide ? -1 : 1;
    const tier = i % tierCount;
    const x = (Math.random() - 0.5) * (apronLength + 4);
    const z = side * (apronWidth / 2 + 5.2 + tier * 3.4 + (Math.random() - 0.5) * 1.4);
    const y = 2.4 + tier * 2.4;
    const scale = 0.88 + Math.random() * 0.25;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, side > 0 ? Math.PI : 0, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();

    crowdMesh.setMatrixAt(i, dummy.matrix);
    crowdBaseMatrices.push(dummy.matrix.clone());
    crowdBaseY.push(y);

    const r = Math.random();
    const col = r < 0.45 ? cHome : r < 0.82 ? cAway : cNeutral;
    crowdMesh.setColorAt(i, col);
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  return {
    group,
    crowdMesh,
    crowdBaseMatrices,
    crowdBaseY,
    ledTexture: ledTex,
    goalNetMeshes: [goalLeft.netMesh, goalRight.netMesh],
    disposables,
  };
}
