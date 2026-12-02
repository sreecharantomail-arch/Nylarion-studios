import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sampleTerrainY, type HorseGait } from './chapters/chapterConfigs';
import {
  resolveHorseCollision,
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

export interface ExploreControlInput {
  forward: number;
  turn: number;
  sprint: boolean;
  jumpQueued: boolean;
}

export interface HorseLiveTransform {
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  airOffset: number;
  activeGait: HorseGait;
  jumpableNearby: boolean;
}

interface Props {
  mode?: 'guided' | 'explore';
  targetPosition: [number, number];
  targetYaw: number;
  gait: HorseGait;
  obstacles?: ObstacleCircle[];
  exploreInputRef?: React.MutableRefObject<ExploreControlInput>;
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
  mode = 'guided',
  targetPosition,
  targetYaw,
  gait,
  obstacles = [],
  exploreInputRef,
  liveTransformRef,
  paused = false,
  onHoofStep,
  onAssetReady,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const tailTipBoneRef = useRef<THREE.Bone | null>(null);
  const headBoneRef = useRef<THREE.Bone | null>(null);
  const actionsRef = useRef<Record<string, THREE.AnimationAction>>({});
  const currentClipRef = useRef<string>('Idle');
  const hoofTimerRef = useRef(0);

  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);

  const currentPosRef = useRef(new THREE.Vector3(targetPosition[0], sampleTerrainY(targetPosition[0], targetPosition[1]), targetPosition[1]));
  const currentYawRef = useRef(targetYaw);
  const currentPitchRef = useRef(0);
  const currentRollRef = useRef(0);

  // Explore Mode kinetic physics state
  const prevModeRef = useRef(mode);
  const exploreSpeedRef = useRef(0);
  const airOffsetRef = useRef(0);
  const vyRef = useRef(0);
  const landTimerRef = useRef(0);
  const stopTimerRef = useRef(0);
  const bankRollRef = useRef(0);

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
            if (bone.name === 'TailTip') tailTipBoneRef.current = bone;
            if (bone.name === 'Head') headBoneRef.current = bone;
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

  // Resolve requested gait with clean clip fallback & speed-matched playback cadence
  const switchClip = (desired: HorseGait, timeScale = 1) => {
    const actions = actionsRef.current;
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
  };

  useEffect(() => {
    if (mode === 'guided' && Object.keys(actionsRef.current).length > 0) {
      switchClip(gait);
    }
  }, [gait, mode]);

  // Synchronously pre-align horse position when jumping between distant realm chapters
  useEffect(() => {
    if (mode !== 'guided') return;
    const cur = currentPosRef.current;
    const dist = Math.hypot(targetPosition[0] - cur.x, targetPosition[1] - cur.z);
    if (dist > 12.0) {
      const appX = targetPosition[0] - Math.sin(targetYaw) * 3.5;
      const appZ = targetPosition[1] - Math.cos(targetYaw) * 3.5;
      cur.set(appX, sampleTerrainY(appX, appZ), appZ);
      currentYawRef.current = targetYaw;
      if (groupRef.current) {
        groupRef.current.position.copy(cur);
        groupRef.current.rotation.y = currentYawRef.current;
      }
      if (liveTransformRef) {
        liveTransformRef.current.position.copy(cur);
        liveTransformRef.current.yaw = currentYawRef.current;
      }
    }
  }, [mode, targetPosition, targetYaw, liveTransformRef]);

  // Magical sapphire/gold aura lights attached gently near horse chest & crest
  const steedScale = useMemo(() => 1.05, []);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const dt = Math.min(rawDelta, 0.05);
    const frameDt = mode === 'explore' ? Math.min(rawDelta, 0.22) : dt;
    const group = groupRef.current;
    if (!group) return;

    const cur = currentPosRef.current;
    let effectiveGait: HorseGait = gait;
    let clipTimeScale = 1.0;
    let jumpableNearby = false;

    if (prevModeRef.current !== mode) {
      prevModeRef.current = mode;
      exploreSpeedRef.current = 0;
      airOffsetRef.current = 0;
      vyRef.current = 0;
      landTimerRef.current = 0;
      stopTimerRef.current = 0;
      bankRollRef.current = 0;
    }

    if (mode === 'explore') {
      const input = exploreInputRef?.current ?? {
        forward: 0,
        turn: 0,
        sprint: false,
        jumpQueued: false,
      };
      const substeps = Math.max(1, Math.ceil(frameDt / 0.04));
      const subDt = frameDt / substeps;
      const turnInput = Math.abs(input.turn) > 0.08 ? input.turn : 0;

      for (let step = 0; step < substeps; step++) {
        if (landTimerRef.current > 0) landTimerRef.current = Math.max(0, landTimerRef.current - subDt);
        if (stopTimerRef.current > 0) stopTimerRef.current = Math.max(0, stopTimerRef.current - subDt);

        // Forward/backward target velocity with smooth equine acceleration & braking
        const prevSpeed = exploreSpeedRef.current;
        let targetSpeed = 0;
        if (input.forward > 0.08) {
          if (input.sprint) {
            targetSpeed = 12.6 * Math.min(1, input.forward);
          } else if (input.forward > 0.62) {
            targetSpeed = 6.8 * Math.min(1, input.forward);
          } else {
            targetSpeed = 3.6 * (input.forward / 0.62);
          }
        } else if (input.forward < -0.08) {
          if (prevSpeed > 4.2) {
            targetSpeed = 0;
            if (stopTimerRef.current <= 0) stopTimerRef.current = 0.36;
          } else {
            targetSpeed = 2.4 * Math.max(-1, input.forward);
          }
        }

        const accelRate = Math.abs(targetSpeed) > Math.abs(prevSpeed) ? 9.5 : input.forward < -0.08 ? 16.5 : 10.5;
        exploreSpeedRef.current = THREE.MathUtils.lerp(
          prevSpeed,
          targetSpeed,
          Math.min(1, subDt * accelRate)
        );
        if (Math.abs(exploreSpeedRef.current) < 0.05 && Math.abs(input.forward) < 0.08) {
          exploreSpeedRef.current = 0;
        }

        // Natural turning (responsive pivot in place, smooth curving turn at trot/gallop)
        const absSpdStep = Math.abs(exploreSpeedRef.current);
        const turnRate = absSpdStep < 0.6 ? 2.05 : absSpdStep < 5 ? 1.85 : 1.5;
        currentYawRef.current += turnInput * turnRate * subDt;

        const targetBank = -turnInput * Math.min(1, absSpdStep / 11.0) * 0.14;
        bankRollRef.current = THREE.MathUtils.lerp(bankRollRef.current, targetBank, Math.min(1, subDt * 8));

        // Jump impulse & gravity arc
        if (input.jumpQueued) {
          input.jumpQueued = false;
          if (airOffsetRef.current <= 0.03 && landTimerRef.current <= 0) {
            vyRef.current = 6.5;
            airOffsetRef.current = 0.05;
            stopTimerRef.current = 0;
            if (exploreSpeedRef.current >= -0.2 && exploreSpeedRef.current < 4.8) {
              exploreSpeedRef.current = 5.0;
            }
            onHoofStep?.(0.75);
          }
        }

        if (airOffsetRef.current > 0 || vyRef.current > 0) {
          vyRef.current -= 17.5 * subDt;
          airOffsetRef.current += vyRef.current * subDt;
          if (airOffsetRef.current <= 0) {
            airOffsetRef.current = 0;
            vyRef.current = 0;
            landTimerRef.current = 0.34;
            onHoofStep?.(0.95);
          }
        }

        // Advance world position with solid tree/boulder/cliff collision & jump-over clearance
        const stepDist = exploreSpeedRef.current * subDt;
        const candX = cur.x + Math.sin(currentYawRef.current) * stepDist;
        const candZ = cur.z + Math.cos(currentYawRef.current) * stepDist;
        const res = resolveHorseCollision(candX, candZ, 0.72, airOffsetRef.current, obstacles);
        cur.x = res.x;
        cur.z = res.z;
        jumpableNearby = res.jumpableNearby;
        if (res.collided) {
          exploreSpeedRef.current *= 0.72;
        }
      }

      // Ground elevation + airborne jump height
      const groundY = sampleTerrainY(cur.x, cur.z);
      const targetWorldY = groundY + airOffsetRef.current;
      cur.y = airOffsetRef.current > 0 ? targetWorldY : THREE.MathUtils.lerp(cur.y, targetWorldY, Math.min(1, frameDt * 16));

      const absSpd = Math.abs(exploreSpeedRef.current);

      // Speed & airborne state-dependent gait selection
      if (airOffsetRef.current > 0.08) {
        effectiveGait = 'Jump';
        clipTimeScale = 1.0;
      } else if (landTimerRef.current > 0) {
        effectiveGait = 'Land';
        clipTimeScale = 1.0;
      } else if (stopTimerRef.current > 0 && absSpd > 0.8) {
        effectiveGait = 'Stop';
        clipTimeScale = 1.0;
      } else if (absSpd < 0.35) {
        if (turnInput > 0.2) effectiveGait = 'TurnLeft';
        else if (turnInput < -0.2) effectiveGait = 'TurnRight';
        else effectiveGait = 'Idle';
        clipTimeScale = 1.0;
      } else if (absSpd < 4.35) {
        effectiveGait = 'Walk';
        clipTimeScale = THREE.MathUtils.clamp(absSpd / 2.9, 0.8, 1.35);
      } else if (absSpd < 8.9) {
        effectiveGait = 'Trot';
        clipTimeScale = THREE.MathUtils.clamp(absSpd / 5.6, 0.85, 1.3);
      } else {
        effectiveGait = 'Gallop';
        clipTimeScale = THREE.MathUtils.clamp(absSpd / 10.6, 0.9, 1.32);
      }
    } else {
      // Guided Tour / Chapter Choreography Mode
      bankRollRef.current = THREE.MathUtils.lerp(bankRollRef.current, 0, Math.min(1, dt * 8));
      const rawGoalDist = Math.hypot(targetPosition[0] - cur.x, targetPosition[1] - cur.z);

      if (rawGoalDist > 12.0) {
        const appX = targetPosition[0] - Math.sin(targetYaw) * 3.5;
        const appZ = targetPosition[1] - Math.cos(targetYaw) * 3.5;
        cur.set(appX, sampleTerrainY(appX, appZ), appZ);
        currentYawRef.current = targetYaw;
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

      const groundY = sampleTerrainY(cur.x, cur.z);
      cur.y = THREE.MathUtils.lerp(cur.y, groundY, Math.min(1, dt * 12));
    }

    if (Object.keys(actionsRef.current).length > 0) {
      switchClip(effectiveGait, clipTimeScale);
    }

    // Slope conformance + agile jump pitch + turn lean
    const { pitch, roll } = sampleTerrainSlope(cur.x, cur.z, currentYawRef.current);
    const airPitch = airOffsetRef.current > 0.04 ? THREE.MathUtils.clamp(-vyRef.current * 0.045, -0.28, 0.26) : 0;
    currentPitchRef.current = THREE.MathUtils.lerp(
      currentPitchRef.current,
      airOffsetRef.current > 0.04 ? airPitch : pitch,
      Math.min(1, dt * 9)
    );
    currentRollRef.current = THREE.MathUtils.lerp(
      currentRollRef.current,
      roll + bankRollRef.current,
      Math.min(1, dt * 8)
    );

    group.position.copy(cur);
    group.rotation.order = 'YXZ';
    group.rotation.y = currentYawRef.current;
    group.rotation.x = currentPitchRef.current;
    group.rotation.z = currentRollRef.current;

    if (liveTransformRef) {
      liveTransformRef.current.position.copy(cur);
      liveTransformRef.current.yaw = currentYawRef.current;
      liveTransformRef.current.speed = mode === 'explore' ? Math.abs(exploreSpeedRef.current) : 0;
      liveTransformRef.current.airOffset = airOffsetRef.current;
      liveTransformRef.current.activeGait = effectiveGait;
      liveTransformRef.current.jumpableNearby = jumpableNearby;
    }

    // Advance skeletal AnimationMixer
    if (mixerRef.current) {
      mixerRef.current.update(mode === 'explore' ? Math.min(rawDelta, 0.14) : dt);
    }

    // Subtle secondary breeze wave on TailTip & alert micro-poise on Head without overriding gait
    const liveElapsed = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
    const spdNorm = mode === 'explore' ? Math.min(1, Math.abs(exploreSpeedRef.current) / 11.5) : 0.25;
    if (tailTipBoneRef.current) {
      tailTipBoneRef.current.rotateX((0.08 + spdNorm * 0.14) * Math.sin(liveElapsed * (3.6 + spdNorm * 5.2)));
      tailTipBoneRef.current.rotateZ((0.05 + spdNorm * 0.08) * Math.cos(liveElapsed * (2.4 + spdNorm * 3.1)));
    }
    if (headBoneRef.current && effectiveGait === 'Idle') {
      headBoneRef.current.rotateZ(0.018 * Math.sin(liveElapsed * 1.4));
    }

    // Sync subtle procedural hoof steps when actively stepping on ground
    if (
      onHoofStep &&
      airOffsetRef.current <= 0.04 &&
      (effectiveGait === 'Walk' || effectiveGait === 'Trot' || effectiveGait === 'Gallop')
    ) {
      const cadence = effectiveGait === 'Gallop' ? 0.22 : effectiveGait === 'Trot' ? 0.35 : 0.52;
      hoofTimerRef.current += frameDt;
      if (hoofTimerRef.current >= cadence) {
        hoofTimerRef.current = 0;
        onHoofStep(effectiveGait === 'Gallop' ? 0.9 : effectiveGait === 'Trot' ? 0.65 : 0.42);
      }
    }
  });

  return (
    <group ref={groupRef} scale={steedScale}>
      {loadedScene && <primitive object={loadedScene} />}
      {/* Subtle sunlit crest accent + gentle cool sky rim following the legendary steed */}
      <pointLight position={[0, 1.8, 0.8]} color="#ffdf9e" intensity={0.95} distance={4.2} decay={2} />
      <pointLight position={[0, 1.2, -0.6]} color="#6aa8ff" intensity={0.45} distance={3.5} decay={2} />
    </group>
  );
};
