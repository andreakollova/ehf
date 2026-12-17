import * as THREE from 'three';
import type { KitColors, PlayerProfile } from '../core/types';
import { createContactShadowTexture } from './textures';

export interface ArticulatedPlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  stickPivot: THREE.Group;
  stickMesh: THREE.Group;
  selectionRing: THREE.Mesh;
  staminaArc: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

let sharedShadowTexture: THREE.CanvasTexture | null = null;
function getSharedShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTexture) {
    sharedShadowTexture = createContactShadowTexture();
  }
  return sharedShadowTexture;
}

export function buildPlayerRig(
  profile: PlayerProfile,
  kit: KitColors,
  isControlled: boolean
): ArticulatedPlayerRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isGK = profile.position === 'GK';
  const buildScale =
    profile.appearance.build === 'power' ? 1.08 : profile.appearance.build === 'lean' ? 0.94 : 1.0;

  const jerseyColor = isGK ? kit.gkPrimary : kit.primary;
  const shortsColor = isGK ? kit.gkSecondary : kit.secondary;

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jerseyColor),
    roughness: 0.62,
    metalness: 0.05,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shortsColor),
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.skinTone),
    roughness: 0.68,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.hairColor),
    roughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.shoeColor),
    roughness: 0.45,
  });
  const stickMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.stickColor),
    roughness: 0.25,
    metalness: 0.35,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.appearance.gripColor),
    roughness: 0.88,
  });
  disposables.push(jerseyMat, shortsMat, skinMat, hairMat, shoeMat, stickMat, gripMat);

  // Contact shadow disc grounded on turf
  const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSharedShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  disposables.push(shadowGeo, shadowMat);
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Controlled player ring + stamina arc
  const ringGeo = new THREE.RingGeometry(0.48, 0.58, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x3dffb8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isControlled ? 0.9 : 0,
    depthWrite: false,
  });
  const arcGeo = new THREE.RingGeometry(0.62, 0.69, 24, 1, 0, Math.PI * 1.8);
  const arcMat = new THREE.MeshBasicMaterial({
    color: 0x3dffb8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isControlled ? 0.85 : 0,
    depthWrite: false,
  });
  disposables.push(ringGeo, ringMat, arcGeo, arcMat);
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.025;

  const staminaArc = new THREE.Mesh(arcGeo, arcMat);
  staminaArc.rotation.x = -Math.PI / 2;
  staminaArc.position.y = 0.026;
  root.add(selectionRing, staminaArc);

  // 1. Torso (jersey + collar accent)
  const torsoGeo = new THREE.CapsuleGeometry(0.21 * buildScale, 0.42, 4, 10);
  const pelvisGeo = new THREE.CylinderGeometry(0.18 * buildScale, 0.19 * buildScale, 0.22, 10);
  const collarGeo = new THREE.TorusGeometry(0.12, 0.025, 6, 12);
  const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(kit.accent), roughness: 0.4 });
  disposables.push(torsoGeo, pelvisGeo, collarGeo, accentMat);

  const torso = new THREE.Mesh(torsoGeo, jerseyMat);
  torso.position.y = 1.06;
  torso.castShadow = true;

  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.position.y = 0.78;
  pelvis.castShadow = true;

  const collar = new THREE.Mesh(collarGeo, accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.33;

  bodyGroup.add(torso, pelvis, collar);

  // GK chest protector & leg kickers
  if (isGK) {
    const padMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(kit.gkSecondary),
      roughness: 0.38,
      metalness: 0.15,
    });
    const chestPadGeo = new THREE.BoxGeometry(0.46, 0.48, 0.32);
    disposables.push(padMat, chestPadGeo);
    const chestPad = new THREE.Mesh(chestPadGeo, padMat);
    chestPad.position.set(0, 1.06, 0.04);
    chestPad.castShadow = true;
    bodyGroup.add(chestPad);
  }

  // 2. Head + Hair / GK Helmet
  const headGeo = new THREE.SphereGeometry(0.15, 14, 12);
  disposables.push(headGeo);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 1.54;
  head.castShadow = true;

  if (isGK) {
    const helmetGeo = new THREE.SphereGeometry(0.175, 14, 12);
    const helmetMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(profile.appearance.helmetColor),
      roughness: 0.25,
      metalness: 0.4,
    });
    const grilleGeo = new THREE.BoxGeometry(0.18, 0.12, 0.08);
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2, wireframe: true });
    disposables.push(helmetGeo, helmetMat, grilleGeo, grilleMat);
    const helmet = new THREE.Mesh(helmetGeo, helmetMat);
    const grille = new THREE.Mesh(grilleGeo, grilleMat);
    grille.position.set(0, -0.02, 0.14);
    head.add(helmet, grille);
  } else {
    const hairGeo = new THREE.SphereGeometry(0.156, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
    disposables.push(hairGeo);
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.y = 0.02;
    head.add(hair);
  }
  bodyGroup.add(head);

  // 3. Legs (Left & Right)
  const legGeo = new THREE.CapsuleGeometry(0.075 * buildScale, 0.48, 4, 8);
  const shoeGeo = new THREE.BoxGeometry(0.13, 0.09, 0.24);
  disposables.push(legGeo, shoeGeo);

  const makeLeg = (xSign: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xSign * 0.11, 0.72, 0);
    const legMesh = new THREE.Mesh(legGeo, isGK ? shortsMat : skinMat);
    legMesh.position.y = -0.32;
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.66, 0.05);
    legGroup.add(legMesh, shoe);

    if (isGK) {
      const kickerGeo = new THREE.BoxGeometry(0.2, 0.44, 0.22);
      disposables.push(kickerGeo);
      const kicker = new THREE.Mesh(kickerGeo, jerseyMat);
      kicker.position.set(0, -0.46, 0.06);
      legGroup.add(kicker);
    }
    return legGroup;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // 4. Arms + Hands (Stick is parented directly to rightHand so it NEVER detaches)
  const armGeo = new THREE.CapsuleGeometry(0.056 * buildScale, 0.38, 4, 8);
  const handGeo = new THREE.SphereGeometry(0.056 * buildScale, 10, 8);
  disposables.push(armGeo, handGeo);

  const makeArm = (xSign: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xSign * 0.25 * buildScale, 1.24, 0);
    const armMesh = new THREE.Mesh(armGeo, skinMat);
    armMesh.position.y = -0.22;
    armMesh.castShadow = true;
    const handMesh = new THREE.Mesh(handGeo, isGK ? jerseyMat : skinMat);
    handMesh.position.y = -0.47;
    handMesh.castShadow = true;
    armGroup.add(armMesh, handMesh);
    return armGroup;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // 5. Composite Field Hockey Stick — mounted inside Right Hand at (0, -0.47, 0)
  // Local Y=0 is the right-hand lower grip; Y=+0.26 is top grip (for left hand); Y=-0.64 is J-hook head.
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, -0.47, 0);
  const stickMesh = new THREE.Group();

  const shaftGeo = new THREE.CylinderGeometry(0.019, 0.023, 0.9, 8);
  const gripGeo = new THREE.CylinderGeometry(0.025, 0.023, 0.34, 8);
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.64, 0),
    new THREE.Vector3(0, -0.73, 0.04),
    new THREE.Vector3(-0.04, -0.76, 0.14),
    new THREE.Vector3(-0.11, -0.71, 0.18),
  ]);
  const hookGeo = new THREE.TubeGeometry(hookCurve, 10, 0.024, 8, false);
  disposables.push(shaftGeo, gripGeo, hookGeo);

  const shaft = new THREE.Mesh(shaftGeo, stickMat);
  shaft.position.y = -0.19; // spans from -0.64 (head) to +0.26 (butt cap)
  const grip = new THREE.Mesh(gripGeo, gripMat);
  grip.position.y = 0.09; // covers both right hand (0) and left hand (+0.24)
  const hook = new THREE.Mesh(hookGeo, stickMat);
  hook.castShadow = true;
  shaft.castShadow = true;

  stickMesh.add(shaft, grip, hook);
  stickPivot.add(stickMesh);
  rightArm.add(stickPivot);

  return {
    root,
    bodyGroup,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    stickPivot,
    stickMesh,
    selectionRing,
    staminaArc,
    shadowDisc,
    disposables,
  };
}

// Reusable scratch vectors to align left hand onto the upper stick grip with zero GC
const _topGripLocal = new THREE.Vector3();
const _leftShoulder = new THREE.Vector3();
const _dirToGrip = new THREE.Vector3();
const _negY = new THREE.Vector3(0, -1, 0);

function alignLeftArmToStickGrip(rig: ArticulatedPlayerRig) {
  // Compute upper grip (+0.22 along stick local Y) in bodyGroup space
  // stickPivot is mounted at (0, -0.47, 0) inside rightArm
  _topGripLocal.set(0, 0.22, 0);
  _topGripLocal.applyEuler(rig.stickPivot.rotation);
  _topGripLocal.y -= 0.47;
  _topGripLocal.applyEuler(rig.rightArm.rotation);
  _topGripLocal.add(rig.rightArm.position);

  _leftShoulder.copy(rig.leftArm.position);
  _dirToGrip.subVectors(_topGripLocal, _leftShoulder);

  if (_dirToGrip.lengthSq() > 0.0025) {
    _dirToGrip.normalize();
    rig.leftArm.quaternion.setFromUnitVectors(_negY, _dirToGrip);
  }
}

export function animatePlayerRig(
  rig: ArticulatedPlayerRig,
  opts: {
    speed: number;
    maxSpeed: number;
    hasBall: boolean;
    swingProgress: number; // 0 = none, 0..1 = shot/tackle swing
    celebrationPhase: number; // > 0 when celebrating
    gkDive: number; // -1..1
    staminaRatio: number;
    isControlled: boolean;
    time: number;
  }
) {
  const speedNorm = Math.min(1.2, opts.speed / Math.max(0.1, opts.maxSpeed));
  const strideFreq = 7.5 + speedNorm * 6.5;
  const strideAmp = speedNorm * 0.68;

  // Selection ring visibility + stamina arc scale
  (rig.selectionRing.material as THREE.MeshBasicMaterial).opacity = opts.isControlled ? 0.92 : 0;
  (rig.staminaArc.material as THREE.MeshBasicMaterial).opacity = opts.isControlled ? 0.85 : 0;
  if (opts.isControlled) {
    rig.staminaArc.scale.setScalar(0.95 + 0.08 * opts.staminaRatio);
    (rig.staminaArc.material as THREE.MeshBasicMaterial).color.setHex(
      opts.staminaRatio > 0.35 ? 0x3dffb8 : 0xf43f5e
    );
  }

  if (opts.celebrationPhase > 0) {
    // Celebration jump & stick salute (stick stays locked in raised right hand!)
    rig.bodyGroup.position.y = Math.abs(Math.sin(opts.celebrationPhase * 5)) * 0.42;
    rig.bodyGroup.rotation.x = -0.08;
    rig.leftArm.rotation.set(-2.3, 0, -0.25);
    rig.rightArm.rotation.set(-2.45, 0, 0.25 + Math.sin(opts.celebrationPhase * 8) * 0.22);
    rig.stickPivot.rotation.set(-0.25, 0, 0);
    rig.leftLeg.rotation.x = -0.25;
    rig.rightLeg.rotation.x = 0.25;
    return;
  }

  // GK split/dive
  if (Math.abs(opts.gkDive) > 0.05) {
    rig.bodyGroup.rotation.z = opts.gkDive * 0.95;
    rig.bodyGroup.position.y = -Math.abs(opts.gkDive) * 0.35;
    rig.leftLeg.rotation.z = -0.55;
    rig.rightLeg.rotation.z = 0.55;
    rig.leftArm.rotation.set(-0.4, 0, -0.85);
    rig.rightArm.rotation.set(-0.4, 0, 0.85);
    rig.stickPivot.rotation.set(-0.2, 0, 0);
    return;
  }

  // Locomotion crouched hockey stance
  const crouch = opts.hasBall ? 0.24 : 0.14 + speedNorm * 0.12;
  rig.bodyGroup.rotation.z = 0;
  rig.bodyGroup.rotation.x = crouch;
  rig.bodyGroup.position.y = Math.abs(Math.sin(opts.time * strideFreq)) * 0.05 * speedNorm - crouch * 0.2;

  const legPhase = Math.sin(opts.time * strideFreq) * strideAmp;
  rig.leftLeg.rotation.x = legPhase;
  rig.rightLeg.rotation.x = -legPhase;

  // Arms & stick handling (stick is parented to rightArm hand; negative X pitches forward)
  if (opts.swingProgress > 0) {
    const swing = Math.sin(opts.swingProgress * Math.PI);
    rig.rightArm.rotation.set(-0.45 - swing * 0.45, 0, (opts.swingProgress - 0.5) * 0.65);
    rig.stickPivot.rotation.set(-0.35 + swing * 0.55, (opts.swingProgress - 0.5) * 0.8, 0);
    alignLeftArmToStickGrip(rig);
  } else if (opts.hasBall) {
    // Two-handed Indian dribble stick weave
    const weave = Math.sin(opts.time * 9.5) * 0.22;
    rig.rightArm.rotation.set(-0.52, 0, -0.14 + weave * 0.3);
    rig.stickPivot.rotation.set(-0.24, weave, 0.12);
    alignLeftArmToStickGrip(rig);
  } else {
    // Natural athletic stick carry while running
    rig.rightArm.rotation.set(-0.38 - legPhase * 0.22, 0, -0.12);
    rig.stickPivot.rotation.set(-0.22, -legPhase * 0.16, 0.18);
    alignLeftArmToStickGrip(rig);
  }
}
