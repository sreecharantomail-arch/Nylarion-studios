import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createConfiguredGltfLoader } from './gltfLoader';
import type { HorseGait } from './chapters/chapterConfigs';

export const PREVIEW_HORSE_URL = '/models/nylarion-horse-preview.glb';

export interface PreparedHorseAsset {
  scene: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  bonesCount: number;
  clips: string[];
  tailTipBone: THREE.Bone | null;
  headBone: THREE.Bone | null;
  neckBone: THREE.Bone | null;
  source: 'artist' | 'preview';
  url: string;
}

/** Verified duration & keyed channel capabilities of the 9 original clips in nylarion-horse-preview.glb. */
export const HORSE_CLIP_DURATIONS_SEC: Record<HorseGait, number> = {
  Idle: 4.2,
  Walk: 1.15,
  Trot: 0.72,
  Gallop: 0.54,
  TurnLeft: 0.95,
  TurnRight: 0.95,
  Stop: 0.75,
  Jump: 0.74,
  Land: 0.44,
};

/** Fetch best verified horse GLB and prepare its PBR coat/armor/cornea materials and 20-bone AnimationMixer. */
export async function loadBestHorseAsset(): Promise<PreparedHorseAsset> {
  const loader = createConfiguredGltfLoader();
  let chosenUrl = PREVIEW_HORSE_URL;
  let source: 'artist' | 'preview' = 'preview';
  try {
    const res = await fetch('/api/horse-asset');
    if (res.ok) {
      const data = await res.json();
      if (data?.url && (data.source === 'artist' || data.source === 'preview')) {
        chosenUrl = data.url;
        source = data.source;
      }
    }
  } catch {
    // fallback cleanly to bundled preview GLB
  }

  const gltf: GLTF = await loader.loadAsync(chosenUrl);
  let bonesCount = 0;
  let tailTipBone: THREE.Bone | null = null;
  let headBone: THREE.Bone | null = null;
  let neckBone: THREE.Bone | null = null;

  gltf.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const oldMat = mesh.material as THREE.MeshStandardMaterial;
      if (source === 'preview' && oldMat) {
        const matName = (oldMat.name || '').toLowerCase();
        const isEye = matName.includes('eye') || (mesh.name || '').toLowerCase().includes('eye');
        if (isEye) {
          mesh.material = new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            roughness: 0.03,
            metalness: 0.08,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            envMapIntensity: 2.1,
          });
        } else if (oldMat.map) {
          const coatMat = new THREE.MeshPhysicalMaterial({
            map: oldMat.map,
            normalMap: oldMat.normalMap,
            normalScale: new THREE.Vector2(1.26, 1.26),
            roughnessMap: oldMat.roughnessMap,
            metalnessMap: oldMat.metalnessMap,
            aoMap: oldMat.aoMap,
            aoMapIntensity: 0.78,
            roughness: 1.0,
            metalness: 1.0,
            sheen: 0.46,
            sheenRoughness: 0.6,
            sheenColor: new THREE.Color('#fff5e2'),
            clearcoat: 0.08,
            clearcoatRoughness: 0.48,
            envMapIntensity: 1.32,
            side: THREE.DoubleSide,
          });
          coatMat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
               float hairGrain = sin(vMapUv.x * 420.0 + sin(vMapUv.y * 190.0) * 1.4) * 0.025;
               roughnessFactor = clamp(roughnessFactor + hairGrain, 0.14, 0.96);`
            );
          };
          coatMat.customProgramCacheKey = () => 'nylarion-horse-coat-grain-v1';
          mesh.material = coatMat;
        } else {
          mesh.material = new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            roughness: 0.34,
            metalness: 0.28,
            clearcoat: 0.14,
            clearcoatRoughness: 0.35,
            envMapIntensity: 1.35,
            side: THREE.DoubleSide,
          });
        }
      }
    }
    if ((obj as THREE.Bone).isBone) {
      bonesCount += 1;
      const bone = obj as THREE.Bone;
      if (bone.name === 'TailTip') tailTipBone = bone;
      if (bone.name === 'Head') headBone = bone;
      if (bone.name === 'Neck') neckBone = bone;
    }
  });

  const mixer = new THREE.AnimationMixer(gltf.scene);
  const actions: Record<string, THREE.AnimationAction> = {};
  const clips: string[] = [];

  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip);
    action.enabled = true;
    actions[clip.name] = action;
    clips.push(clip.name);
  }

  return {
    scene: gltf.scene,
    mixer,
    actions,
    bonesCount,
    clips,
    tailTipBone,
    headBone,
    neckBone,
    source,
    url: chosenUrl,
  };
}

function getTransitionFadeSec(fromGait: string, toGait: HorseGait): number {
  if (toGait === 'Jump') return 0.09;
  if (toGait === 'Land') return 0.14;
  if (toGait === 'Stop') return 0.18;
  if (fromGait === 'Jump') return 0.2;
  if (fromGait === 'Land' || fromGait === 'Stop') return 0.24;
  if ((fromGait === 'Walk' && toGait === 'Trot') || (fromGait === 'Trot' && toGait === 'Walk')) {
    return 0.32;
  }
  if ((fromGait === 'Trot' && toGait === 'Gallop') || (fromGait === 'Gallop' && toGait === 'Trot')) {
    return 0.25;
  }
  if (toGait === 'TurnLeft' || toGait === 'TurnRight') return 0.22;
  return 0.26;
}

function isCyclicGait(gait: string): boolean {
  return gait === 'Walk' || gait === 'Trot' || gait === 'Gallop';
}

/** Phase-aware clip crossfade across the 9 preserved clips without foot-popping or abrupt resets. */
export function switchHorseClip(
  actions: Record<string, THREE.AnimationAction>,
  currentClipRef: { current: string },
  desired: HorseGait,
  timeScale = 1
): void {
  const fallback: HorseGait =
    desired === 'Jump' && !actions['Jump']
      ? 'Gallop'
      : desired === 'Land' && !actions['Land']
      ? 'Stop'
      : desired;
  const nextAction = actions[fallback] || actions['Idle'];
  const prevClipName = currentClipRef.current;
  const prevAction = actions[prevClipName];
  if (!nextAction) return;

  if (nextAction === prevAction) {
    nextAction.setEffectiveTimeScale(timeScale);
    return;
  }

  const isOneShot = fallback === 'Stop' || fallback === 'Jump' || fallback === 'Land';
  nextAction.reset();
  nextAction.enabled = true;
  nextAction.setEffectiveTimeScale(timeScale);
  nextAction.setEffectiveWeight(1);

  if (isOneShot) {
    nextAction.setLoop(THREE.LoopOnce, 1);
    nextAction.clampWhenFinished = true;
  } else {
    nextAction.setLoop(THREE.LoopRepeat, Infinity);
    // Preserve stride phase when transitioning smoothly between Walk <-> Trot <-> Gallop
    if (prevAction && isCyclicGait(prevClipName) && isCyclicGait(fallback)) {
      const prevDur = Math.max(0.05, prevAction.getClip().duration || 1);
      const nextDur = Math.max(0.05, nextAction.getClip().duration || 1);
      const phase = ((prevAction.time % prevDur) + prevDur) % prevDur / prevDur;
      nextAction.time = phase * nextDur;
    }
  }

  nextAction.play();

  if (prevAction) {
    const fadeSec = getTransitionFadeSec(prevClipName, fallback);
    const shouldWarp = isCyclicGait(prevClipName) && isCyclicGait(fallback);
    prevAction.crossFadeTo(nextAction, fadeSec, shouldWarp);
  }
  currentClipRef.current = fallback;
}

export interface HorseMicroMotionOptions {
  turnLean?: number; // -1 right .. +1 left
  neckBone?: THREE.Bone | null;
  headPitchBias?: number;
  headYawBias?: number;
  tailExcitement?: number;
}

const _lastBoneDelta = new WeakMap<THREE.Bone, THREE.Quaternion>();
const _eulerTmp = new THREE.Euler();
const _deltaQTmp = new THREE.Quaternion();
const _invQTmp = new THREE.Quaternion();

function applySafeBoneAdditiveDelta(
  bone: THREE.Bone | null | undefined,
  rx: number,
  ry: number,
  rz: number,
  isClipKeyedForBone: boolean
): void {
  if (!bone) return;
  const prev = _lastBoneDelta.get(bone);
  if (!isClipKeyedForBone && prev) {
    // Undo prior procedural delta on unkeyed clips (e.g., Stop / Land missing Head/TailTip) so bones never drift infinitely
    _invQTmp.copy(prev).invert();
    bone.quaternion.multiply(_invQTmp);
  }
  _eulerTmp.set(rx, ry, rz, 'XYZ');
  _deltaQTmp.setFromEuler(_eulerTmp);
  bone.quaternion.multiply(_deltaQTmp);
  if (prev) prev.copy(_deltaQTmp);
  else _lastBoneDelta.set(bone, _deltaQTmp.clone());
}

/** Smooth non-accumulating organic tail, head, and turn-lead neck motion layered over mixer output. */
export function applyHorseMicroMotion(
  tailTipBone: THREE.Bone | null,
  headBone: THREE.Bone | null,
  effectiveGait: HorseGait,
  speedNorm: number,
  options?: HorseMicroMotionOptions
): void {
  const liveElapsed = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  const excitement = options?.tailExcitement ?? 0;
  const tailKeyed =
    effectiveGait === 'Idle' ||
    effectiveGait === 'Walk' ||
    effectiveGait === 'Trot' ||
    effectiveGait === 'Gallop' ||
    effectiveGait === 'Jump';
  const headKeyed = effectiveGait !== 'Stop';
  const neckKeyed = true; // All 9 clips in nylarion-horse-preview.glb key Neck channels

  const tailAmp = 0.08 + speedNorm * 0.14 + excitement * 0.08;
  applySafeBoneAdditiveDelta(
    tailTipBone,
    tailAmp * Math.sin(liveElapsed * (3.6 + speedNorm * 5.2)),
    0,
    (0.05 + speedNorm * 0.08) * Math.cos(liveElapsed * (2.4 + speedNorm * 3.1)),
    tailKeyed
  );

  const turnLean = options?.turnLean ?? 0;
  const headPitch = options?.headPitchBias ?? 0;
  const headYaw = options?.headYawBias ?? 0;
  const idleHeadWave = effectiveGait === 'Idle' ? 0.022 * Math.sin(liveElapsed * 1.35) : 0;
  applySafeBoneAdditiveDelta(
    headBone,
    headPitch,
    turnLean * 0.12 + headYaw * 0.55,
    idleHeadWave + turnLean * 0.04,
    headKeyed
  );

  if (options?.neckBone) {
    applySafeBoneAdditiveDelta(
      options.neckBone,
      headPitch * 0.65,
      turnLean * 0.09 + headYaw * 0.45,
      turnLean * 0.03,
      neckKeyed
    );
  }
}

