import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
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
  source: 'artist' | 'preview';
  url: string;
}

/** Fetch best verified horse GLB and prepare its PBR coat/armor/cornea materials and 20-bone AnimationMixer. */
export async function loadBestHorseAsset(): Promise<PreparedHorseAsset> {
  const loader = new GLTFLoader();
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
          mesh.material = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.04,
            metalness: 0.12,
            envMapIntensity: 1.9,
          });
        } else if (oldMat.map) {
          mesh.material = new THREE.MeshStandardMaterial({
            map: oldMat.map,
            normalMap: oldMat.normalMap,
            normalScale: new THREE.Vector2(1.18, 1.18),
            roughnessMap: oldMat.roughnessMap,
            metalnessMap: oldMat.metalnessMap,
            aoMap: oldMat.aoMap,
            aoMapIntensity: 0.72,
            roughness: 1.0,
            metalness: 1.0,
            envMapIntensity: 1.25,
            side: THREE.DoubleSide,
          });
        } else {
          mesh.material = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.36,
            metalness: 0.24,
            envMapIntensity: 1.25,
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
    source,
    url: chosenUrl,
  };
}

/** Smoothly crossfade to a target gait clip with graceful fallback and playback timescale. */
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
  const prevAction = actions[currentClipRef.current];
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
  }
  nextAction.play();

  if (prevAction) {
    const fadeSec = fallback === 'Jump' || fallback === 'Land' ? 0.14 : 0.28;
    prevAction.crossFadeTo(nextAction, fadeSec, true);
  }
  currentClipRef.current = fallback;
}

/** Subtle organic tail-tip breeze and idle head poise layered after mixer evaluation. */
export function applyHorseMicroMotion(
  tailTipBone: THREE.Bone | null,
  headBone: THREE.Bone | null,
  effectiveGait: HorseGait,
  speedNorm: number
): void {
  const liveElapsed = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  if (tailTipBone) {
    tailTipBone.rotateX((0.08 + speedNorm * 0.14) * Math.sin(liveElapsed * (3.6 + speedNorm * 5.2)));
    tailTipBone.rotateZ((0.05 + speedNorm * 0.08) * Math.cos(liveElapsed * (2.4 + speedNorm * 3.1)));
  }
  if (headBone && effectiveGait === 'Idle') {
    headBone.rotateZ(0.018 * Math.sin(liveElapsed * 1.4));
  }
}

