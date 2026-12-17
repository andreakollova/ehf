import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export interface SportsmanAssetLibrary {
  templateScene: THREE.Object3D;
  clips: Record<string, THREE.AnimationClip>;
}

const SPORTSMAN_TO_UAL_BONES: Record<string, string> = {
  pelvis: 'DEF-hips',
  spine_01: 'DEF-spine001',
  spine_02: 'DEF-spine002',
  spine_03: 'DEF-spine003',
  neck_01: 'DEF-neck',
  head: 'DEF-head',
  clavicle_l: 'DEF-shoulderL',
  upperarm_l: 'DEF-upper_armL',
  lowerarm_l: 'DEF-forearmL',
  hand_l: 'DEF-handL',
  clavicle_r: 'DEF-shoulderR',
  upperarm_r: 'DEF-upper_armR',
  lowerarm_r: 'DEF-forearmR',
  hand_r: 'DEF-handR',
  thigh_l: 'DEF-thighL',
  calf_l: 'DEF-shinL',
  foot_l: 'DEF-footL',
  ball_l: 'DEF-toeL',
  thigh_r: 'DEF-thighR',
  calf_r: 'DEF-shinR',
  foot_r: 'DEF-footR',
  ball_r: 'DEF-toeR',
};

const UAL_CLIP_REMAP: Array<[string, string]> = [
  ['Idle_Loop', 'ual_idle'],
  ['Walk_Loop', 'ual_walk'],
  ['Jog_Fwd_Loop', 'ual_jog'],
  ['Sprint_Loop', 'ual_sprint'],
  ['Crouch_Idle_Loop', 'ual_crouch_idle'],
  ['Crouch_Fwd_Loop', 'ual_crouch_fwd'],
  ['Dance_Loop', 'ual_celebrate'],
  ['Sword_Attack', 'ual_swing'],
  ['Roll', 'ual_roll'],
];

let cachedLibrary: SportsmanAssetLibrary | null = null;
let loadingPromise: Promise<SportsmanAssetLibrary | null> | null = null;

function loadGltf(loader: GLTFLoader, url: string): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

function findPrimarySkinnedMesh(root: THREE.Object3D, preferredName?: string): THREE.SkinnedMesh | null {
  let fallback: THREE.SkinnedMesh | null = null;
  let match: THREE.SkinnedMesh | null = null;
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      if (!fallback) fallback = sm;
      if (preferredName && sm.name === preferredName) {
        match = sm;
      }
    }
  });
  return match ?? fallback;
}

function buildRestPoseOffsets(
  targetMesh: THREE.SkinnedMesh,
  targetRoot: THREE.Object3D,
  sourceMesh: THREE.SkinnedMesh,
  sourceRoot: THREE.Object3D,
  boneMap: Record<string, string>
): Record<string, THREE.Matrix4> {
  targetMesh.skeleton.pose();
  sourceMesh.skeleton.pose();
  targetRoot.updateMatrixWorld(true);
  sourceRoot.updateMatrixWorld(true);

  const offsets: Record<string, THREE.Matrix4> = {};
  const tgtQuat = new THREE.Quaternion();
  const srcQuat = new THREE.Quaternion();
  const deltaQuat = new THREE.Quaternion();

  const srcBonesByName = new Map<string, THREE.Bone>();
  for (const b of sourceMesh.skeleton.bones) {
    srcBonesByName.set(b.name, b);
  }

  for (const tgtBone of targetMesh.skeleton.bones) {
    const srcName = boneMap[tgtBone.name];
    if (!srcName) continue;
    const srcBone = srcBonesByName.get(srcName);
    if (!srcBone) continue;

    tgtBone.getWorldQuaternion(tgtQuat);
    srcBone.getWorldQuaternion(srcQuat);
    deltaQuat.copy(srcQuat).invert().multiply(tgtQuat);
    offsets[tgtBone.name] = new THREE.Matrix4().makeRotationFromQuaternion(deltaQuat);
  }

  return offsets;
}

function retargetUalClipWithGrounding(
  targetMesh: THREE.SkinnedMesh,
  targetRoot: THREE.Object3D,
  sourceMesh: THREE.SkinnedMesh,
  sourceRoot: THREE.Object3D,
  rawClip: THREE.AnimationClip,
  boneMap: Record<string, string>,
  localOffsets: Record<string, THREE.Matrix4>,
  aliasName: string
): THREE.AnimationClip {
  targetMesh.skeleton.pose();
  targetRoot.updateMatrixWorld(true);
  const pelvis = targetRoot.getObjectByName('pelvis');
  const pelRestPos = pelvis ? pelvis.position.clone() : new THREE.Vector3(0, -0.0047, 0.8988);
  const armatureScale = pelvis?.parent?.parent?.scale.y || 1.072;
  const ballL = targetRoot.getObjectByName('ball_l');
  const ballR = targetRoot.getObjectByName('ball_r');
  const footL = targetRoot.getObjectByName('foot_l');
  const footR = targetRoot.getObjectByName('foot_r');

  // CRITICAL: Animate sourceRoot (NOT sourceMesh, which is a sibling of `root` in ual_animations.gltf)
  const srcMixer = new THREE.AnimationMixer(sourceRoot);
  const action = srcMixer.clipAction(rawClip);
  action.play();

  const fps = 30;
  const duration = Math.max(0.1, rawClip.duration);
  const numFrames = Math.max(2, Math.round(duration * fps));
  const dt = duration / (numFrames - 1);

  const retargetOpts = {
    hip: 'DEF-hips',
    names: boneMap,
    preserveBoneMatrix: true,
    preserveBonePositions: true,
    useTargetMatrix: true,
    hipInfluence: new THREE.Vector3(0, 0, 0),
    localOffsets,
  } as SkeletonUtils.RetargetClipOptions & {
    localOffsets: Record<string, THREE.Matrix4>;
    preserveBonePositions: boolean;
  };

  const boneQuats = new Map<string, { times: Float32Array; values: Float32Array }>();
  const pelTimes = new Float32Array(numFrames);
  const pelVals = new Float32Array(numFrames * 3);

  const vBL = new THREE.Vector3();
  const vBR = new THREE.Vector3();
  const vFL = new THREE.Vector3();
  const vFR = new THREE.Vector3();

  for (let f = 0; f < numFrames; f++) {
    const t = f * dt;
    srcMixer.setTime(t);
    sourceRoot.updateMatrixWorld(true);

    SkeletonUtils.retarget(targetMesh, sourceMesh, retargetOpts);

    // Strip any temporary parent-scale compensation introduced by SkeletonUtils.retarget
    for (const tb of targetMesh.skeleton.bones) {
      tb.scale.set(1, 1, 1);
    }

    // Measure lowest cleat Y at bind pelvis height and compute exact vertical ground planting
    if (pelvis) {
      pelvis.position.copy(pelRestPos);
      targetRoot.updateMatrixWorld(true);

      let lowestY = 0.01;
      if (ballL && ballR && footL && footR) {
        ballL.getWorldPosition(vBL);
        ballR.getWorldPosition(vBR);
        footL.getWorldPosition(vFL);
        footR.getWorldPosition(vFR);
        lowestY = Math.min(vBL.y, vBR.y, vFL.y - 0.065, vFR.y - 0.065);
      }
      // Root is rotated -90 deg X and sits inside scaled armature, so convert world delta to local Z
      const groundAdj = THREE.MathUtils.clamp(0.01 - lowestY, -0.58, 0.25) / armatureScale;
      pelTimes[f] = t;
      pelVals[f * 3] = pelRestPos.x;
      pelVals[f * 3 + 1] = pelRestPos.y;
      pelVals[f * 3 + 2] = pelRestPos.z + groundAdj;
    }

    for (const tb of targetMesh.skeleton.bones) {
      if (!boneMap[tb.name]) continue;
      let rec = boneQuats.get(tb.name);
      if (!rec) {
        rec = { times: new Float32Array(numFrames), values: new Float32Array(numFrames * 4) };
        boneQuats.set(tb.name, rec);
      }
      rec.times[f] = t;
      tb.quaternion.toArray(rec.values, f * 4);
    }
  }

  srcMixer.stopAllAction();
  targetMesh.skeleton.pose();
  targetRoot.updateMatrixWorld(true);

  const tracks: THREE.KeyframeTrack[] = [];
  if (pelvis) {
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', pelTimes, pelVals));
  }
  for (const [bName, rec] of boneQuats.entries()) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bName}.quaternion`, rec.times, rec.values));
  }

  const out = new THREE.AnimationClip(aliasName, duration, tracks);
  out.optimize();
  return out;
}

export async function preloadSportsmanLibrary(): Promise<SportsmanAssetLibrary | null> {
  if (cachedLibrary) return cachedLibrary;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      THREE.Cache.enabled = true;
      const loader = new GLTFLoader();

      const [sportsmanGltf, ualGltf] = await Promise.all([
        loadGltf(loader, '/src/assets/models/sportsman.glb'),
        loadGltf(loader, '/src/assets/models/ual_animations.gltf').catch(() => null),
      ]);

      const templateScene = sportsmanGltf.scene;
      templateScene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          child.frustumCulled = false;
        }
      });

      const clips: Record<string, THREE.AnimationClip> = {};
      for (const clip of sportsmanGltf.animations) {
        const cloned = clip.clone();
        cloned.optimize();
        clips[clip.name] = cloned;
      }

      if (ualGltf && ualGltf.animations.length > 0) {
        const targetMesh = findPrimarySkinnedMesh(templateScene, 'player-01-body');
        const sourceMesh = findPrimarySkinnedMesh(ualGltf.scene, 'Mannequin');

        if (targetMesh && sourceMesh) {
          const localOffsets = buildRestPoseOffsets(
            targetMesh,
            templateScene,
            sourceMesh,
            ualGltf.scene,
            SPORTSMAN_TO_UAL_BONES
          );

          for (const [ualName, alias] of UAL_CLIP_REMAP) {
            const rawClip = THREE.AnimationClip.findByName(ualGltf.animations, ualName);
            if (!rawClip) continue;
            try {
              clips[alias] = retargetUalClipWithGrounding(
                targetMesh,
                templateScene,
                sourceMesh,
                ualGltf.scene,
                rawClip,
                SPORTSMAN_TO_UAL_BONES,
                localOffsets,
                alias
              );
            } catch {
              // Fall back gracefully to native sportsman.glb clip if a track fails
            }
          }

          // Restore template scene cleanly to bind pose before cloning per player
          targetMesh.skeleton.pose();
          sourceMesh.skeleton.pose();
          templateScene.updateMatrixWorld(true);
        }
      }

      cachedLibrary = { templateScene, clips };
      return cachedLibrary;
    } catch (err) {
      console.warn('Sportsman GLB library fallback to procedural rig:', err);
      return null;
    }
  })();

  return loadingPromise;
}

export function cloneSportsmanModel(lib: SportsmanAssetLibrary): THREE.Object3D {
  return SkeletonUtils.clone(lib.templateScene);
}
