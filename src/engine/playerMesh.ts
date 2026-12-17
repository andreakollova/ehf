import * as THREE from 'three';
import type { KitColors, PlayerProfile } from '../core/types';
import { cloneSportsmanModel, type SportsmanAssetLibrary } from './modelLibrary';
import {
  createContactShadowTexture,
  createJerseyTexture,
  createPlayerIndicatorTexture,
} from './textures';

export interface ArticulatedPlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  proceduralGroup: THREE.Group;
  modelGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftUpperArm: THREE.Group;
  leftForearm: THREE.Group;
  rightUpperArm: THREE.Group;
  rightForearm: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  stickPivot: THREE.Group;
  stickMesh: THREE.Group;
  selectionSpot: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  // GLB skeletal runtime fields
  hasSkeletalModel: boolean;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  activeActionKey: string;
  modelHeadBone: THREE.Object3D | null;
  modelUpperArmR: THREE.Object3D | null;
  modelLowerArmR: THREE.Object3D | null;
  modelHandR: THREE.Object3D | null;
  modelUpperArmL: THREE.Object3D | null;
  modelLowerArmL: THREE.Object3D | null;
  modelHandL: THREE.Object3D | null;
  disposables: Array<{ dispose: () => void }>;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedIndicatorTex: THREE.CanvasTexture | null = null;

function getSharedShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function getSharedIndicatorTexture(): THREE.CanvasTexture {
  if (!sharedIndicatorTex) sharedIndicatorTex = createPlayerIndicatorTexture();
  return sharedIndicatorTex;
}

function createAthleticTorsoGeometry(scale: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.155 * scale, 0.01),
    new THREE.Vector2(0.165 * scale, 0.14),
    new THREE.Vector2(0.195 * scale, 0.28),
    new THREE.Vector2(0.225 * scale, 0.41),
    new THREE.Vector2(0.19 * scale, 0.48),
    new THREE.Vector2(0.08 * scale, 0.51),
    new THREE.Vector2(0.01, 0.51),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.scale(1.06, 1.0, 0.72);
  geo.computeVertexNormals();
  return geo;
}

function createCompositeHockeyStick(
  stickColor: string,
  gripColor: string,
  disposables: Array<{ dispose: () => void }>
): { stickPivot: THREE.Group; stickMesh: THREE.Group } {
  const stickMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(stickColor),
    roughness: 0.24,
    metalness: 0.32,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(gripColor),
    roughness: 0.88,
  });
  const shaftGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.94, 10);
  const gripGeo = new THREE.CylinderGeometry(0.022, 0.02, 0.38, 10);
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.66, 0),
    new THREE.Vector3(0, -0.76, 0.045),
    new THREE.Vector3(-0.04, -0.79, 0.15),
    new THREE.Vector3(-0.115, -0.74, 0.195),
  ]);
  const hookGeo = new THREE.TubeGeometry(hookCurve, 12, 0.021, 8, false);
  disposables.push(stickMat, gripMat, shaftGeo, gripGeo, hookGeo);

  const stickPivot = new THREE.Group();
  const stickMesh = new THREE.Group();

  const shaft = new THREE.Mesh(shaftGeo, stickMat);
  shaft.position.y = -0.2;
  shaft.castShadow = true;

  const grip = new THREE.Mesh(gripGeo, gripMat);
  grip.position.y = 0.08;

  const hook = new THREE.Mesh(hookGeo, stickMat);
  hook.castShadow = true;

  stickMesh.add(shaft, grip, hook);
  stickPivot.add(stickMesh);
  return { stickPivot, stickMesh };
}

export function buildPlayerRig(
  profile: PlayerProfile,
  kit: KitColors,
  isControlled: boolean
): ArticulatedPlayerRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const proceduralGroup = new THREE.Group();
  const modelGroup = new THREE.Group();
  bodyGroup.add(proceduralGroup, modelGroup);
  root.add(bodyGroup);

  const isGK = profile.position === 'GK';
  const buildScale =
    profile.appearance.build === 'power' ? 1.07 : profile.appearance.build === 'lean' ? 0.94 : 1.0;

  const jerseyColor = isGK ? kit.gkPrimary : kit.primary;
  const shortsColor = isGK ? kit.gkSecondary : kit.secondary;

  const jerseyTex = createJerseyTexture(jerseyColor, shortsColor, kit.accent, profile.number);
  disposables.push(jerseyTex);

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    roughness: 0.76,
    metalness: 0.03,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shortsColor),
    roughness: 0.78,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jerseyColor),
    roughness: 0.82,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.skinTone),
    roughness: 0.64,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.hairColor),
    roughness: 0.82,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.shoeColor),
    roughness: 0.42,
    metalness: 0.12,
  });
  disposables.push(jerseyMat, shortsMat, sockMat, skinMat, hairMat, shoeMat);

  const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSharedShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.54,
  });
  disposables.push(shadowGeo, shadowMat);
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const spotGeo = new THREE.PlaneGeometry(1.48, 1.48);
  const spotMat = new THREE.MeshBasicMaterial({
    map: getSharedIndicatorTexture(),
    transparent: true,
    depthWrite: false,
    opacity: isControlled ? 0.95 : 0,
  });
  disposables.push(spotGeo, spotMat);
  const selectionSpot = new THREE.Mesh(spotGeo, spotMat);
  selectionSpot.rotation.x = -Math.PI / 2;
  selectionSpot.position.y = 0.022;
  root.add(selectionSpot);

  // Instant procedural rig fallback while GLB parses
  const pelvisGeo = new THREE.CylinderGeometry(0.165 * buildScale, 0.155 * buildScale, 0.16, 14);
  pelvisGeo.scale(1.04, 1, 0.78);
  const torsoGeo = createAthleticTorsoGeometry(buildScale);
  const neckGeo = new THREE.CylinderGeometry(0.056, 0.066, 0.11, 10);
  disposables.push(pelvisGeo, torsoGeo, neckGeo);

  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.position.y = 0.82;
  pelvis.castShadow = true;
  proceduralGroup.add(pelvis);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.88, 0);
  proceduralGroup.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(torsoGeo, jerseyMat);
  torsoMesh.castShadow = true;
  torsoMesh.rotation.y = Math.PI * 0.5;
  torsoGroup.add(torsoMesh);

  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 0.53, 0.01);
  neck.castShadow = true;
  torsoGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.65, 0.02);
  torsoGroup.add(headGroup);

  const craniumGeo = new THREE.SphereGeometry(0.125, 14, 12);
  craniumGeo.scale(0.92, 1.08, 1.0);
  const jawGeo = new THREE.CylinderGeometry(0.095, 0.068, 0.09, 10);
  const noseGeo = new THREE.BoxGeometry(0.024, 0.044, 0.032);
  disposables.push(craniumGeo, jawGeo, noseGeo);

  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.position.y = 0.02;
  cranium.castShadow = true;
  const jaw = new THREE.Mesh(jawGeo, skinMat);
  jaw.position.set(0, -0.055, 0.018);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 0.005, 0.122);
  headGroup.add(cranium, jaw, nose);

  const shortLegGeo = new THREE.CylinderGeometry(0.09 * buildScale, 0.078 * buildScale, 0.2, 10);
  const thighGeo = new THREE.CapsuleGeometry(0.068 * buildScale, 0.24, 4, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.054 * buildScale, 0.28, 4, 8);
  const shoeUpperGeo = new THREE.BoxGeometry(0.105, 0.07, 0.23);
  disposables.push(shortLegGeo, thighGeo, shinGeo, shoeUpperGeo);

  const makeLeg = (xSign: number) => {
    const thighGroup = new THREE.Group();
    thighGroup.position.set(xSign * 0.1 * buildScale, 0.77, 0);
    const shortSleeve = new THREE.Mesh(shortLegGeo, shortsMat);
    shortSleeve.position.y = -0.09;
    const thighMesh = new THREE.Mesh(thighGeo, isGK ? shortsMat : skinMat);
    thighMesh.position.y = -0.19;
    const shinGroup = new THREE.Group();
    shinGroup.position.set(0, -0.36, 0);
    const shinMesh = new THREE.Mesh(shinGeo, isGK ? shortsMat : sockMat);
    shinMesh.position.y = -0.18;
    const shoe = new THREE.Mesh(shoeUpperGeo, shoeMat);
    shoe.position.set(0, -0.37, 0.04);
    shinGroup.add(shinMesh, shoe);
    thighGroup.add(shortSleeve, thighMesh, shinGroup);
    return { thighGroup, shinGroup };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  proceduralGroup.add(leftLeg.thighGroup, rightLeg.thighGroup);

  const sleeveGeo = new THREE.CylinderGeometry(0.064 * buildScale, 0.056 * buildScale, 0.15, 8);
  const upperArmGeo = new THREE.CapsuleGeometry(0.048 * buildScale, 0.16, 4, 8);
  const forearmGeo = new THREE.CapsuleGeometry(0.042 * buildScale, 0.16, 4, 8);
  const handGeo = new THREE.SphereGeometry(0.045 * buildScale, 8, 6);
  disposables.push(sleeveGeo, upperArmGeo, forearmGeo, handGeo);

  const makeArm = (xSign: number) => {
    const upperGroup = new THREE.Group();
    upperGroup.position.set(xSign * 0.23 * buildScale, 0.43, 0);
    const sleeve = new THREE.Mesh(sleeveGeo, jerseyMat);
    sleeve.position.y = -0.06;
    const upperMesh = new THREE.Mesh(upperArmGeo, skinMat);
    upperMesh.position.y = -0.14;
    const forearmGroup = new THREE.Group();
    forearmGroup.position.set(0, -0.25, 0);
    const forearmMesh = new THREE.Mesh(forearmGeo, skinMat);
    forearmMesh.position.y = -0.11;
    const handMesh = new THREE.Mesh(handGeo, isGK ? jerseyMat : skinMat);
    handMesh.position.y = -0.23;
    forearmGroup.add(forearmMesh, handMesh);
    upperGroup.add(sleeve, upperMesh, forearmGroup);
    return { upperGroup, forearmGroup };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torsoGroup.add(leftArm.upperGroup, rightArm.upperGroup);

  const { stickPivot, stickMesh } = createCompositeHockeyStick(
    profile.appearance.stickColor,
    profile.appearance.gripColor,
    disposables
  );
  stickPivot.position.set(0, -0.23, 0);
  rightArm.forearmGroup.add(stickPivot);

  return {
    root,
    bodyGroup,
    proceduralGroup,
    modelGroup,
    torsoGroup,
    headGroup,
    leftUpperArm: leftArm.upperGroup,
    leftForearm: leftArm.forearmGroup,
    rightUpperArm: rightArm.upperGroup,
    rightForearm: rightArm.forearmGroup,
    leftThigh: leftLeg.thighGroup,
    leftShin: leftLeg.shinGroup,
    rightThigh: rightLeg.thighGroup,
    rightShin: rightLeg.shinGroup,
    stickPivot,
    stickMesh,
    selectionSpot,
    shadowDisc,
    hasSkeletalModel: false,
    mixer: null,
    actions: {},
    activeActionKey: '',
    modelHeadBone: null,
    modelUpperArmR: null,
    modelLowerArmR: null,
    modelHandR: null,
    modelUpperArmL: null,
    modelLowerArmL: null,
    modelHandL: null,
    disposables,
  };
}

export function upgradeRigToSportsmanModel(
  rig: ArticulatedPlayerRig,
  profile: PlayerProfile,
  kit: KitColors,
  lib: SportsmanAssetLibrary
) {
  if (rig.hasSkeletalModel) return;

  const isGK = profile.position === 'GK';
  const jerseyColor = isGK ? kit.gkPrimary : kit.primary;
  const shortsColor = isGK ? kit.gkSecondary : kit.secondary;
  const buildScale =
    profile.appearance.build === 'power' ? 1.04 : profile.appearance.build === 'lean' ? 0.96 : 1.0;

  const clonedModel = cloneSportsmanModel(lib);
  clonedModel.scale.setScalar(buildScale);

  const skinTint = new THREE.Color('#ffffff').lerp(new THREE.Color(profile.appearance.skinTone), 0.52);

  clonedModel.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const replaced = materials.map((rawMat) => {
      if (!rawMat) return rawMat;
      const mat = rawMat.clone() as THREE.MeshStandardMaterial;
      rig.disposables.push(mat);

      switch (mat.name) {
        case 'kit_shirt':
          mat.map = null;
          mat.color = new THREE.Color(jerseyColor);
          mat.roughness = 0.72;
          mat.needsUpdate = true;
          break;
        case 'kit_shorts':
          mat.map = null;
          mat.color = new THREE.Color(shortsColor);
          mat.roughness = 0.78;
          mat.needsUpdate = true;
          break;
        case 'kit_collar':
          mat.color = new THREE.Color(kit.accent);
          mat.needsUpdate = true;
          break;
        case 'socks_solid':
          mat.color = new THREE.Color(jerseyColor);
          mat.needsUpdate = true;
          break;
        case 'kit_boots':
          mat.color = new THREE.Color(profile.appearance.shoeColor);
          mat.roughness = 0.36;
          mat.needsUpdate = true;
          break;
        case 'eyebrow':
          mat.color = new THREE.Color(profile.appearance.hairColor);
          mat.needsUpdate = true;
          break;
        case 'skin':
          mat.color = skinTint;
          mat.roughness = 0.56;
          mat.needsUpdate = true;
          break;
      }
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? replaced : replaced[0];
  });

  rig.proceduralGroup.visible = false;
  rig.modelGroup.add(clonedModel);

  // Cache skeleton bone references
  rig.modelHeadBone = clonedModel.getObjectByName('head') ?? null;
  rig.modelUpperArmR = clonedModel.getObjectByName('upperarm_r') ?? null;
  rig.modelLowerArmR = clonedModel.getObjectByName('lowerarm_r') ?? null;
  rig.modelHandR = clonedModel.getObjectByName('hand_r') ?? null;
  rig.modelUpperArmL = clonedModel.getObjectByName('upperarm_l') ?? null;
  rig.modelLowerArmL = clonedModel.getObjectByName('lowerarm_l') ?? null;
  rig.modelHandL = clonedModel.getObjectByName('hand_l') ?? null;

  // Mount composite hockey stick directly into right hand palm socket
  if (rig.modelHandR) {
    rig.stickPivot.position.set(0, 0.052, 0.015);
    rig.stickPivot.rotation.set(0, 0, 0);
    rig.stickMesh.rotation.set(0, 0, 0);
    rig.modelHandR.add(rig.stickPivot);
  }

  // Attach physical GK helmet + steel face cage + chest guard + kickers to skeleton bones
  if (isGK) {
    if (rig.modelHeadBone) {
      const helmetGeo = new THREE.SphereGeometry(0.142, 16, 12);
      helmetGeo.scale(0.96, 1.06, 1.08);
      const helmetMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(profile.appearance.helmetColor),
        roughness: 0.22,
        metalness: 0.35,
      });
      const barGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.125, 6);
      const cageMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.85,
        roughness: 0.18,
      });
      rig.disposables.push(helmetGeo, helmetMat, barGeo, cageMat);

      const helmet = new THREE.Mesh(helmetGeo, helmetMat);
      helmet.position.set(0, 0.06, -0.005);
      rig.modelHeadBone.add(helmet);

      [-0.036, 0, 0.036].forEach((bx) => {
        const vBar = new THREE.Mesh(barGeo, cageMat);
        vBar.position.set(bx, 0.04, 0.132);
        rig.modelHeadBone!.add(vBar);
      });
      [-0.01, 0.035].forEach((by) => {
        const hBar = new THREE.Mesh(barGeo, cageMat);
        hBar.rotation.z = Math.PI / 2;
        hBar.scale.set(1, 0.82, 1);
        hBar.position.set(0, by, 0.135);
        rig.modelHeadBone!.add(hBar);
      });
    }

    const chestBone = clonedModel.getObjectByName('spine_02');
    if (chestBone) {
      const padGeo = new THREE.BoxGeometry(0.38, 0.36, 0.25);
      const padMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(kit.gkSecondary),
        roughness: 0.45,
        metalness: 0.14,
      });
      rig.disposables.push(padGeo, padMat);
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(0, 0.05, 0.02);
      chestBone.add(pad);
    }

    ['calf_l', 'calf_r'].forEach((bName) => {
      const calfBone = clonedModel.getObjectByName(bName);
      if (calfBone) {
        const kickerGeo = new THREE.BoxGeometry(0.16, 0.36, 0.19);
        const kickerMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(jerseyColor),
          roughness: 0.4,
          metalness: 0.12,
        });
        rig.disposables.push(kickerGeo, kickerMat);
        const kicker = new THREE.Mesh(kickerGeo, kickerMat);
        kicker.position.set(0, 0.18, 0.03);
        calfBone.add(kicker);
      }
    });
  }

  // Setup AnimationMixer & bind Quaternius UAL + Sportsman GLB clips
  const mixer = new THREE.AnimationMixer(clonedModel);
  const actions: Record<string, THREE.AnimationAction> = {};

  for (const [key, clip] of Object.entries(lib.clips)) {
    const action = mixer.clipAction(clip);
    if (
      key === 'ual_swing' ||
      key === 'pass' ||
      key === 'shoot' ||
      key === 'tackle' ||
      key === 'slide' ||
      key === 'diveLeft' ||
      key === 'diveRight'
    ) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    actions[key] = action;
  }

  const startKey = actions.ual_idle ? 'ual_idle' : actions.idle ? 'idle' : Object.keys(actions)[0];
  if (startKey && actions[startKey]) {
    actions[startKey].reset().play();
    rig.activeActionKey = startKey;
  }

  rig.mixer = mixer;
  rig.actions = actions;
  rig.hasSkeletalModel = true;
}

function transitionAction(
  rig: ArticulatedPlayerRig,
  targetKey: string,
  fadeSec: number,
  timeScale = 1
) {
  const next = rig.actions[targetKey];
  if (!next) return;

  next.timeScale = timeScale;
  if (rig.activeActionKey === targetKey) {
    if (!next.isRunning()) next.reset().play();
    return;
  }

  const prev = rig.actions[rig.activeActionKey];
  next.enabled = true;
  next.reset().setEffectiveTimeScale(timeScale).setEffectiveWeight(1).play();
  if (prev && prev !== next) {
    prev.crossFadeTo(next, fadeSec, false);
  }
  rig.activeActionKey = targetKey;
}

// Preallocated math scratch helpers (Zero GC in render loop)
const _posA = new THREE.Vector3();
const _posB = new THREE.Vector3();
const _dirTarget = new THREE.Vector3();
const _dirCur = new THREE.Vector3();
const _qParentWorld = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qBodyWorld = new THREE.Quaternion();
const _stickTipBody = new THREE.Vector3();
const _stickHandWorld = new THREE.Vector3();
const _stickTipWorld = new THREE.Vector3();
const _stickUpWorld = new THREE.Vector3();
const _stickSideWorld = new THREE.Vector3();
const _stickFwdWorld = new THREE.Vector3();
const _stickMat4 = new THREE.Matrix4();
const _stickQWorld = new THREE.Quaternion();
const _handParentQ = new THREE.Quaternion();
const _topGripWorld = new THREE.Vector3();
const _elbowTargetWorld = new THREE.Vector3();
const _wristTargetWorld = new THREE.Vector3();
const _posZeroY = new THREE.Vector3(0, 1, 0);
const _negY = new THREE.Vector3(0, -1, 0);

/**
 * Analytically points a bone's local +Y axis (toward its child joint) to a target world position.
 */
function aimBoneYToWorldPoint(
  bone: THREE.Object3D,
  childPosLocalY: number,
  targetWorld: THREE.Vector3,
  blend = 1.0
) {
  if (!bone.parent) return;
  bone.parent.updateMatrixWorld(true);
  bone.getWorldPosition(_posA);
  _dirTarget.subVectors(targetWorld, _posA);
  if (_dirTarget.lengthSq() < 1e-6) return;
  _dirTarget.normalize();

  // Current world direction of bone's +Y axis
  _posB.set(0, childPosLocalY > 0 ? 1 : -1, 0);
  bone.getWorldQuaternion(_qParentWorld);
  _dirCur.copy(_posB).applyQuaternion(_qParentWorld).normalize();

  _qDelta.setFromUnitVectors(_dirCur, _dirTarget);
  bone.parent.getWorldQuaternion(_qParentWorld);
  // newWorldQuat = qDelta * oldWorldQuat; newLocalQuat = inv(parentWorldQuat) * newWorldQuat
  bone.getWorldQuaternion(_stickQWorld);
  _stickQWorld.premultiply(_qDelta);
  _qParentWorld.invert().multiply(_stickQWorld);

  if (blend >= 0.999) {
    bone.quaternion.copy(_qParentWorld);
  } else {
    bone.quaternion.slerp(_qParentWorld, blend);
  }
  bone.updateMatrixWorld(true);
}

function applyAthleticHockeyStickPose(
  rig: ArticulatedPlayerRig,
  opts: {
    speedNorm: number;
    hasBall: boolean;
    swingProgress: number;
    time: number;
  }
) {
  if (!rig.modelHandR || !rig.modelUpperArmR || !rig.modelLowerArmR) return;

  rig.bodyGroup.updateMatrixWorld(true);
  rig.bodyGroup.getWorldQuaternion(_qBodyWorld);

  const twoHanded = opts.hasBall || opts.swingProgress > 0 || opts.speedNorm < 0.6;
  const weave = opts.hasBall ? Math.sin(opts.time * 9.0) * 0.14 : 0;
  const stridePump = opts.hasBall ? 0 : Math.sin(opts.time * 10.5) * 0.08 * opts.speedNorm;
  const swingArc = opts.swingProgress > 0 ? Math.sin(opts.swingProgress * Math.PI) : 0;
  const swingSweep = opts.swingProgress > 0 ? (opts.swingProgress - 0.5) * 0.42 : 0;

  // 1. Place right arm cleanly into natural hockey grip posture (right-front hip height)
  // Shoulder is at (~ -0.20, 1.38, 0.02) in bodyGroup space
  const rWristX = -0.17 + swingSweep * 0.45 + weave * 0.4;
  const rWristY = opts.hasBall ? 0.96 : 1.0 + stridePump * 0.4 + swingArc * 0.12;
  const rWristZ = 0.25 + swingArc * 0.16;

  // Elbow tucked out-and-back naturally so forearm bends cleanly
  _elbowTargetWorld.set(-0.31, 1.16, 0.07).applyQuaternion(_qBodyWorld).add(rig.bodyGroup.getWorldPosition(_posZeroY));
  _wristTargetWorld.set(rWristX, rWristY, rWristZ).applyQuaternion(_qBodyWorld).add(rig.bodyGroup.getWorldPosition(_posZeroY));

  const rightArmBlend = twoHanded ? 0.88 : 0.68;
  aimBoneYToWorldPoint(rig.modelUpperArmR, 1, _elbowTargetWorld, rightArmBlend);
  aimBoneYToWorldPoint(rig.modelLowerArmR, 1, _wristTargetWorld, rightArmBlend);

  // 2. Orient stickPivot inside hand_r so the stick shaft ALWAYS angles down-and-forward onto the turf
  rig.modelHandR.getWorldPosition(_stickHandWorld);
  _stickTipBody.set(
    -0.2 + weave * 1.1 + swingSweep * 0.85,
    0.06 + swingArc * 0.18,
    0.52 + swingArc * 0.22
  );
  _stickTipWorld.copy(_stickTipBody).applyQuaternion(_qBodyWorld).add(rig.bodyGroup.getWorldPosition(_posZeroY));

  // Local +Y of stickMesh points UP the handle (tip -> hand_r); local -Y points down toward turf
  _stickUpWorld.subVectors(_stickHandWorld, _stickTipWorld).normalize();
  // Local +Z points forward along bodyGroup +Z (so J-hook faces forward toward ball)
  _stickFwdWorld.set(0, 0, 1).applyQuaternion(_qBodyWorld).normalize();
  _stickSideWorld.crossVectors(_stickUpWorld, _stickFwdWorld).normalize();
  _stickFwdWorld.crossVectors(_stickSideWorld, _stickUpWorld).normalize();

  _stickMat4.makeBasis(_stickSideWorld, _stickUpWorld, _stickFwdWorld);
  _stickQWorld.setFromRotationMatrix(_stickMat4);

  if (rig.modelHandR.parent) {
    rig.modelHandR.getWorldQuaternion(_handParentQ);
    rig.stickPivot.quaternion.copy(_handParentQ).invert().multiply(_stickQWorld);
    rig.stickPivot.updateMatrixWorld(true);
  }

  // 3. Two-handed hockey grip: align left arm onto upper stick grip (+0.23m up along shaft)
  if (twoHanded && rig.modelUpperArmL && rig.modelLowerArmL) {
    _topGripWorld.set(0, 0.22, 0);
    rig.stickPivot.localToWorld(_topGripWorld);

    _elbowTargetWorld.set(0.28, 1.24, 0.11).applyQuaternion(_qBodyWorld).add(rig.bodyGroup.getWorldPosition(_posZeroY));
    const leftBlend = opts.hasBall || opts.swingProgress > 0 ? 0.92 : 0.72;
    aimBoneYToWorldPoint(rig.modelUpperArmL, 1, _elbowTargetWorld, leftBlend);
    aimBoneYToWorldPoint(rig.modelLowerArmL, 1, _topGripWorld, leftBlend);
  }
}

function alignProceduralLeftArmToStickGrip(rig: ArticulatedPlayerRig) {
  rig.torsoGroup.updateMatrixWorld(true);
  _topGripWorld.set(0, 0.22, 0);
  rig.stickPivot.localToWorld(_topGripWorld);

  rig.torsoGroup.worldToLocal(_topGripWorld);
  _dirTarget.subVectors(_topGripWorld, rig.leftUpperArm.position);

  const dist = _dirTarget.length();
  if (dist > 0.05) {
    _dirTarget.normalize();
    _qDelta.setFromUnitVectors(_negY, _dirTarget);
    rig.leftUpperArm.quaternion.copy(_qDelta);
    rig.leftForearm.rotation.set(dist < 0.44 ? -0.45 : -0.15, 0, 0);
  }
}

export function animatePlayerRig(
  rig: ArticulatedPlayerRig,
  opts: {
    speed: number;
    maxSpeed: number;
    hasBall: boolean;
    swingProgress: number;
    celebrationPhase: number;
    gkDive: number;
    staminaRatio: number;
    isControlled: boolean;
    time: number;
    dt?: number;
    turnBank?: number;
    headLookYaw?: number;
  }
) {
  const speedNorm = Math.min(1.2, opts.speed / Math.max(0.1, opts.maxSpeed));
  const dt = Math.min(0.05, opts.dt ?? 0.016);

  const spotMat = rig.selectionSpot.material as THREE.MeshBasicMaterial;
  spotMat.opacity = opts.isControlled ? 0.92 : 0;
  if (opts.isControlled) {
    spotMat.color.setHex(opts.staminaRatio > 0.3 ? 0xffffff : 0xfda4af);
  }

  // Real skeletal GLB + Quaternius Universal Movement Library
  if (rig.hasSkeletalModel && rig.mixer) {
    const bank = THREE.MathUtils.clamp(opts.turnBank ?? 0, -0.22, 0.22);

    if (opts.celebrationPhase > 0) {
      const clipKey = rig.actions.ual_celebrate ? 'ual_celebrate' : 'celebrate';
      transitionAction(rig, clipKey, 0.18, 1.15);
      rig.bodyGroup.rotation.set(0, 0, 0);
      rig.bodyGroup.position.y = Math.abs(Math.sin(opts.celebrationPhase * 5.2)) * 0.22;
      rig.stickPivot.rotation.set(-0.25, 0, 0);
      rig.mixer.update(dt);
      return;
    }

    if (Math.abs(opts.gkDive) > 0.08) {
      const diveKey = opts.gkDive < 0 ? 'diveLeft' : 'diveRight';
      transitionAction(rig, rig.actions[diveKey] ? diveKey : 'tackle', 0.08, 1.2);
      rig.bodyGroup.rotation.set(0.08, 0, opts.gkDive * 0.45);
      rig.bodyGroup.position.y = -Math.abs(opts.gkDive) * 0.12;
      rig.stickPivot.rotation.set(0, 0, 0);
      rig.mixer.update(dt);
      return;
    }

    if (opts.swingProgress > 0) {
      const swingKey = rig.actions.ual_swing ? 'ual_swing' : rig.actions.shoot ? 'shoot' : 'pass';
      transitionAction(rig, swingKey, 0.08, 1.45);
      rig.bodyGroup.rotation.set(0.08, 0, bank);
      rig.bodyGroup.position.y = 0;
    } else if (opts.speed < 0.35) {
      const idleKey = opts.hasBall && rig.actions.ual_crouch_idle ? 'ual_crouch_idle' : 'ual_idle';
      transitionAction(rig, rig.actions[idleKey] ? idleKey : 'idle', 0.18, 1.0);
      rig.bodyGroup.rotation.set(0, 0, bank * 0.4);
      rig.bodyGroup.position.y = 0;
    } else if (speedNorm > 0.62) {
      const sprintKey = rig.actions.ual_sprint ? 'ual_sprint' : 'sprint';
      transitionAction(rig, sprintKey, 0.12, 0.95 + speedNorm * 0.45);
      rig.bodyGroup.rotation.set(opts.hasBall ? 0.1 : 0.05, 0, bank);
      rig.bodyGroup.position.y = 0;
    } else if (speedNorm > 0.22) {
      const jogKey = rig.actions.ual_jog ? 'ual_jog' : 'jog';
      transitionAction(rig, jogKey, 0.14, 0.95 + speedNorm * 0.52);
      rig.bodyGroup.rotation.set(opts.hasBall ? 0.09 : 0.03, 0, bank);
      rig.bodyGroup.position.y = 0;
    } else {
      const walkKey = rig.actions.ual_walk ? 'ual_walk' : 'jog';
      transitionAction(rig, walkKey, 0.16, 1.05);
      rig.bodyGroup.rotation.set(0, 0, bank);
      rig.bodyGroup.position.y = 0;
    }

    rig.mixer.update(dt);

    // Subtle additive head look toward the ball
    if (rig.modelHeadBone) {
      const targetHeadYaw = THREE.MathUtils.clamp(opts.headLookYaw ?? 0, -0.45, 0.45);
      rig.modelHeadBone.rotation.y += targetHeadYaw * 0.4;
    }

    // Athletic two-handed / right-hand hockey stick carry & turf contact alignment
    applyAthleticHockeyStickPose(rig, {
      speedNorm,
      hasBall: opts.hasBall,
      swingProgress: opts.swingProgress,
      time: opts.time,
    });
    return;
  }

  // Fallback procedural animation during initial ~30ms load frame
  const strideFreq = 7.2 + speedNorm * 6.2;
  const strideAmp = speedNorm * 0.65;
  const targetHeadYaw = THREE.MathUtils.clamp(opts.headLookYaw ?? 0, -0.6, 0.6);
  rig.headGroup.rotation.y = THREE.MathUtils.lerp(rig.headGroup.rotation.y, targetHeadYaw, 0.18);

  const crouch = opts.hasBall ? 0.24 : 0.12 + speedNorm * 0.13;
  const bank = THREE.MathUtils.clamp(opts.turnBank ?? 0, -0.22, 0.22);
  rig.bodyGroup.rotation.set(crouch, 0, bank);
  rig.bodyGroup.position.y = Math.abs(Math.sin(opts.time * strideFreq)) * 0.045 * speedNorm - crouch * 0.16;

  const legSin = Math.sin(opts.time * strideFreq);
  const legCos = Math.cos(opts.time * strideFreq);
  rig.leftThigh.rotation.set(legSin * strideAmp - crouch * 0.45, 0, 0);
  rig.leftShin.rotation.set(Math.max(0.12, (0.35 - legCos * 0.55) * speedNorm + crouch * 0.65), 0, 0);
  rig.rightThigh.rotation.set(-legSin * strideAmp - crouch * 0.45, 0, 0);
  rig.rightShin.rotation.set(Math.max(0.12, (0.35 + legCos * 0.55) * speedNorm + crouch * 0.65), 0, 0);

  rig.torsoGroup.rotation.set(0.06, -legSin * 0.12 * speedNorm, 0);
  rig.rightUpperArm.rotation.set(-0.28 - legSin * 0.18 * speedNorm, 0, -0.1);
  rig.rightForearm.rotation.set(-0.38, 0, 0);
  rig.stickPivot.rotation.set(-0.22, -legSin * 0.14 * speedNorm, 0.16);
  alignProceduralLeftArmToStickGrip(rig);
}
