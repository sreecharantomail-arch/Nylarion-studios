import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sampleTerrainY, type HorseGait } from './chapters/chapterConfigs';
import {
  getTrailCenterX,
  sampleTerrainSlope,
  steerForestHorseTarget,
  type ObstacleCircle,
} from './forest/forestTerrain';

export interface HorseAssetReport {
  source: 'artist' | 'preview' | 'loading' | 'error';
  url: string;
  bonesCount: number;
  clips: string[];
}

export interface HorseLiveTransform {
  position: THREE.Vector3;
  yaw: number;
}

interface Props {
  targetPosition: [number, number];
  targetYaw: number;
  gait: HorseGait;
  obstacles?: ObstacleCircle[];
  liveTransformRef?: React.MutableRefObject<HorseLiveTransform>;
  paused?: boolean;
  onHoofStep?: (intensity: number) => void;
  onAssetReady?: (report: HorseAssetReport) => void;
}

const PREVIEW_HORSE_URL = '/models/nylarion-horse-preview.glb';

async function loadBestHorseGltf(): Promise<{ gltf: GLTF; source: 'artist' | 'preview'; url: string }> {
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
  const gltf = await loader.loadAsync(chosenUrl);
  return { gltf, source, url: chosenUrl };
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export const RiggedWhiteHorse: React.FC<Props> = ({
  targetPosition,
  targetYaw,
  gait,
  obstacles = [],
  liveTransformRef,
  paused = false,
  onHoofStep,
  onAssetReady,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<string, THREE.AnimationAction>>({});
  const currentClipRef = useRef<string>('Idle');
  const hoofTimerRef = useRef(0);

  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);

  const currentPosRef = useRef(new THREE.Vector3(targetPosition[0], sampleTerrainY(targetPosition[0], targetPosition[1]), targetPosition[1]));
  const currentYawRef = useRef(targetYaw);
  const currentPitchRef = useRef(0);
  const currentRollRef = useRef(0);

  useEffect(() => {
    let active = true;
    loadBestHorseGltf()
      .then(({ gltf, source, url }) => {
        if (!active) return;

        let bonesCount = 0;
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (source === 'preview') {
              // Enhance preview GLB material for luminous pearlescent coat + metallic gold accents
              mesh.material = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.34,
                metalness: 0.28,
                envMapIntensity: 1.25,
                side: THREE.DoubleSide,
              });
            }
          }
          if ((obj as THREE.Bone).isBone) {
            bonesCount += 1;
          }
        });

        const mixer = new THREE.AnimationMixer(gltf.scene);
        const actionMap: Record<string, THREE.AnimationAction> = {};
        const clipNames: string[] = [];

        for (const clip of gltf.animations) {
          const action = mixer.clipAction(clip);
          action.enabled = true;
          actionMap[clip.name] = action;
          clipNames.push(clip.name);
        }

        const initialAction = actionMap[gait] || actionMap['Idle'] || Object.values(actionMap)[0];
        if (initialAction) {
          initialAction.reset().play();
          currentClipRef.current = initialAction.getClip().name;
        }

        mixerRef.current = mixer;
        actionsRef.current = actionMap;
        setLoadedScene(gltf.scene);

        onAssetReady?.({
          source,
          url,
          bonesCount,
          clips: clipNames,
        });
      })
      .catch((err) => {
        console.error('Failed to load horse GLB:', err);
        onAssetReady?.({
          source: 'error',
          url: PREVIEW_HORSE_URL,
          bonesCount: 0,
          clips: [],
        });
      });

    return () => {
      active = false;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
    };
  }, []);

  // Resolve requested gait (if user moves toward a new target, blend dynamically through Walk/Trot/Gallop/Turn)
  const switchClip = (desired: HorseGait) => {
    const actions = actionsRef.current;
    const nextAction = actions[desired] || actions['Idle'];
    const prevAction = actions[currentClipRef.current];
    if (!nextAction || nextAction === prevAction) return;

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    if (desired === 'Stop') {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
    }
    nextAction.play();

    if (prevAction) {
      prevAction.crossFadeTo(nextAction, 0.35, true);
    }
    currentClipRef.current = desired;
  };

  useEffect(() => {
    if (Object.keys(actionsRef.current).length > 0) {
      switchClip(gait);
    }
  }, [gait]);

  // Magical sapphire/gold aura lights attached gently near horse chest & crest
  const steedScale = useMemo(() => 1.05, []);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const dt = Math.min(rawDelta, 0.05);
    const group = groupRef.current;
    if (!group) return;

    // Smooth trail-following locomotion toward chapter/waypoint target without obstacle clipping
    const cur = currentPosRef.current;
    const rawGoalDist = Math.hypot(targetPosition[0] - cur.x, targetPosition[1] - cur.z);

    // When jumping across distant areas (>12m), reposition to a scenic 3.5m trail approach so horse arrives briskly
    if (rawGoalDist > 12.0) {
      const zSign = targetPosition[1] < cur.z ? 1 : -1;
      const appZ = targetPosition[1] + zSign * 3.5;
      const appX = getTrailCenterX(appZ);
      cur.set(appX, sampleTerrainY(appX, appZ), appZ);
      currentYawRef.current = Math.atan2(targetPosition[0] - appX, targetPosition[1] - appZ);
    }

    const [steerX, steerZ] = steerForestHorseTarget(
      cur.x,
      cur.z,
      targetPosition[0],
      targetPosition[1],
      obstacles
    );
    const goalDist = Math.hypot(targetPosition[0] - cur.x, targetPosition[1] - cur.z);
    const dx = steerX - cur.x;
    const dz = steerZ - cur.z;
    const dist = Math.hypot(dx, dz);

    let effectiveGait: HorseGait = gait;

    if (goalDist > 0.22 && dist > 0.05) {
      const moveAngle = Math.atan2(dx, dz);
      const yawDelta = normalizeAngleDiff(moveAngle, currentYawRef.current);
      currentYawRef.current += yawDelta * Math.min(1, dt * 4.4);

      const speed = goalDist > 12 ? 9.6 : goalDist > 4 ? 5.2 : 2.6;
      const step = Math.min(goalDist, speed * dt);
      cur.x += (dx / dist) * step;
      cur.z += (dz / dist) * step;

      if (Math.abs(yawDelta) > 0.55) {
        effectiveGait = yawDelta > 0 ? 'TurnLeft' : 'TurnRight';
      } else if (goalDist > 10) {
        effectiveGait = 'Gallop';
      } else if (goalDist > 3.5) {
        effectiveGait = 'Trot';
      } else {
        effectiveGait = 'Walk';
      }
    } else {
      const yawDelta = normalizeAngleDiff(targetYaw, currentYawRef.current);
      currentYawRef.current += yawDelta * Math.min(1, dt * 3.2);
      if (Math.abs(yawDelta) > 0.28) {
        effectiveGait = yawDelta > 0 ? 'TurnLeft' : 'TurnRight';
      } else {
        effectiveGait = gait;
      }
    }

    if (Object.keys(actionsRef.current).length > 0 && currentClipRef.current !== effectiveGait) {
      switchClip(effectiveGait);
    }

    // Ground contact + subtle terrain-conformed pitch & roll across slopes
    const groundY = sampleTerrainY(cur.x, cur.z);
    cur.y = THREE.MathUtils.lerp(cur.y, groundY, Math.min(1, dt * 12));
    const { pitch, roll } = sampleTerrainSlope(cur.x, cur.z, currentYawRef.current);
    currentPitchRef.current = THREE.MathUtils.lerp(currentPitchRef.current, pitch, Math.min(1, dt * 8));
    currentRollRef.current = THREE.MathUtils.lerp(currentRollRef.current, roll, Math.min(1, dt * 8));

    group.position.copy(cur);
    group.rotation.order = 'YXZ';
    group.rotation.y = currentYawRef.current;
    group.rotation.x = currentPitchRef.current;
    group.rotation.z = currentRollRef.current;

    if (liveTransformRef) {
      liveTransformRef.current.position.copy(cur);
      liveTransformRef.current.yaw = currentYawRef.current;
    }

    // Advance skeletal AnimationMixer
    if (mixerRef.current) {
      mixerRef.current.update(dt);
    }

    // Sync subtle procedural hoof steps when actively stepping
    if (onHoofStep && (effectiveGait === 'Walk' || effectiveGait === 'Trot' || effectiveGait === 'Gallop')) {
      const cadence = effectiveGait === 'Gallop' ? 0.24 : effectiveGait === 'Trot' ? 0.36 : 0.54;
      hoofTimerRef.current += dt;
      if (hoofTimerRef.current >= cadence) {
        hoofTimerRef.current = 0;
        onHoofStep(effectiveGait === 'Gallop' ? 0.9 : effectiveGait === 'Trot' ? 0.65 : 0.42);
      }
    }
  });

  return (
    <group ref={groupRef} scale={steedScale}>
      {loadedScene && <primitive object={loadedScene} />}
      {/* Subtle sapphire rim glow + golden crest light following the legendary steed */}
      <pointLight position={[0, 1.8, 0.8]} color="#ffd578" intensity={1.8} distance={7} decay={2} />
      <pointLight position={[0, 1.1, -0.6]} color="#2575ff" intensity={1.5} distance={6.5} decay={2} />
    </group>
  );
};
