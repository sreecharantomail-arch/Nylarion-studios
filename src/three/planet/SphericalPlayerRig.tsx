import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createConfiguredGltfLoader } from '../gltfLoader';
import type { ExploreControlInput } from '../RiggedWhiteHorse';
import type { HoofSurfaceType } from '../AudioEngine';
import {
  getPlanetRegionAtDir,
  isSustainedSphericalCliff,
  PLANET_SEA_RADIUS,
  type PlanetObstacle,
  type PlanetRegionId,
  refreshSphericalObstacleCache,
  resolveSphericalObstacles,
  samplePlanetNormal,
  samplePlanetSurface,
} from './planetMath';
import type { CastleInteractable, CompoundLayoutSpec } from './planetCastleData';
import {
  type CompoundBasis,
  type GateOpenStateMap,
  resolveCompoundMovement,
} from './planetCastlePhysics';

export const EXPLORER_CHARACTER_URL = '/models/knight_explorer.glb';
const PLAYER_HUMAN_WADE_MIN_HEIGHT = -0.65;
const PLAYER_CLIFF_MAX_DEG = 52.0;

export type PlayerGaitState = 'Idle' | 'Walk' | 'Run' | 'Jump';

export interface SphericalPlayerLiveState {
  dir: THREE.Vector3;
  worldPos: THREE.Vector3;
  forwardTangent: THREE.Vector3;
  speed: number;
  airOffset: number;
  gait: PlayerGaitState;
  surfaceKind: HoofSurfaceType;
  slopeDeg: number;
  activeRegion: PlanetRegionId;
  roomId: string | null;
  roomName: string | null;
  isInterior: boolean;
  ceilingRelY: number | null;
  compoundBaseRadius: number | null;
  nearbyInteractable: CastleInteractable | null;
}

export interface PlayerSpawnSeed {
  dir: THREE.Vector3;
  forwardTangent: THREE.Vector3;
  stamp: number;
  worldRadius?: number | null;
}

interface Props {
  active: boolean; // true only when exploreMode && !mounted && !orbitGlobe
  orbitGlobe: boolean;
  startLoading: boolean;
  paused?: boolean;
  macroObstacles: PlanetObstacle[];
  compoundsRef?: React.MutableRefObject<Array<{ basis: CompoundBasis; spec: CompoundLayoutSpec }>>;
  gateStatesRef?: React.MutableRefObject<GateOpenStateMap>;
  spawnSeedRef: React.MutableRefObject<PlayerSpawnSeed | null>;
  horseDirRef: React.MutableRefObject<THREE.Vector3>;
  exploreInputRef: React.MutableRefObject<ExploreControlInput>;
  liveStateRef: React.MutableRefObject<SphericalPlayerLiveState>;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  interactSeq?: number;
  onPlayerStep?: (intensity: number, surface: HoofSurfaceType) => void;
  onCharacterReady?: (info: { bonesCount: number; clips: string[] }) => void;
}

const _px = new THREE.Vector3();
const _py = new THREE.Vector3();
const _pz = new THREE.Vector3();
const _pMat = new THREE.Matrix4();
const _pQuat = new THREE.Quaternion();
const _pSlope = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _pMoveDir = new THREE.Vector3();
const _pSlide = new THREE.Vector3();
const _pPush = new THREE.Vector3();
const _pTargetPos64 = new THREE.Vector3();

function classifyPlayerSurface(dir: THREE.Vector3): HoofSurfaceType {
  const s = samplePlanetSurface(dir.x, dir.y, dir.z);
  if (s.height < 0.22) return 'water';
  if (s.biomes.frozen > 0.45) {
    return s.frozenLakeMask > 0.62 && s.height < 95.5 ? 'ice' : 'snow';
  }
  if (s.biomes.desert > 0.45 || s.biomes.beachSand > 0.4) return 'sand';
  if (s.biomes.mountainRock > 0.45) return 'stone';
  return 'grass';
}

export const SphericalPlayerRig: React.FC<Props> = ({
  active,
  orbitGlobe,
  startLoading,
  paused = false,
  macroObstacles,
  compoundsRef,
  gateStatesRef,
  spawnSeedRef,
  horseDirRef,
  exploreInputRef,
  liveStateRef,
  renderOriginRef,
  interactSeq = 0,
  onPlayerStep,
  onCharacterReady,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<{
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
    jump?: THREE.AnimationAction;
    interact?: THREE.AnimationAction;
  }>({});
  const currentClipKeyRef = useRef<string>('');
  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);

  const dirRef = useRef(new THREE.Vector3(0, 0, 1));
  const fwdRef = useRef(new THREE.Vector3(1, 0, 0));
  const speedRef = useRef(0);
  const airOffsetRef = useRef(0);
  const vyRef = useRef(0);
  const interactTimerRef = useRef(0);
  const prevInteractSeqRef = useRef(interactSeq);
  const lastSpawnStampRef = useRef(0);
  const stepTimerRef = useRef(0);
  const compoundFloorRadiusRef = useRef<number | null>(null);
  const obsCacheRef = useRef<{ dir: THREE.Vector3; obs: PlanetObstacle[] }>({
    dir: new THREE.Vector3(),
    obs: [],
  });

  // Load verified CC0 KnightCharacter GLB lazily once assets are unlocked
  useEffect(() => {
    if (!startLoading) return;
    let mountedFlag = true;
    const loader = createConfiguredGltfLoader();
    loader
      .loadAsync(EXPLORER_CHARACTER_URL)
      .then((gltf) => {
        if (!mountedFlag) return;
        let bonesCount = 0;
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat && mat.isMeshStandardMaterial) {
              const cloned = mat.clone();
              const nm = (cloned.name || '').toLowerCase();
              if (cloned.map) {
                // Preserve bespoke Chevalier PBR textures (steel, sapphire quilted velvet, leather, chainmail)
                cloned.envMapIntensity = 1.28;
                cloned.normalScale?.set(1.08, 1.08);
              } else if (nm.includes('armor')) {
                cloned.color.set('#375178'); // Royal explorer metallic cuirass & helm
                cloned.roughness = 0.28;
                cloned.metalness = 0.66;
              } else if (nm.includes('boot')) {
                cloned.color.set('#3b281a');
                cloned.roughness = 0.62;
                cloned.metalness = 0.08;
              }
              cloned.needsUpdate = true;
              mesh.material = cloned;
            }
          }
          if ((obj as THREE.Bone).isBone) bonesCount++;
        });

        const mixer = new THREE.AnimationMixer(gltf.scene);
        const byMatch = (rx: RegExp) => gltf.animations.find((c) => rx.test(c.name));
        const idleClip = byMatch(/\|Idle$/i);
        const walkClip = byMatch(/Walking/i);
        const runClip = byMatch(/\|Run$/i);
        const jumpClip = byMatch(/\|Jump$/i);
        const interClip = byMatch(/Idle_swordRight/i);

        actionsRef.current = {
          idle: idleClip ? mixer.clipAction(idleClip) : undefined,
          walk: walkClip ? mixer.clipAction(walkClip) : undefined,
          run: runClip ? mixer.clipAction(runClip) : undefined,
          jump: jumpClip ? mixer.clipAction(jumpClip) : undefined,
          interact: interClip ? mixer.clipAction(interClip) : undefined,
        };
        if (actionsRef.current.idle) {
          actionsRef.current.idle.reset().play();
          currentClipKeyRef.current = 'idle';
        }
        mixerRef.current = mixer;
        setLoadedScene(gltf.scene);
        onCharacterReady?.({
          bonesCount,
          clips: gltf.animations.map((c) => c.name),
        });
      })
      .catch((err) => {
        console.error('Failed loading CC0 explorer GLB:', err);
      });

    return () => {
      mountedFlag = false;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
    };
  }, [startLoading]);

  useEffect(() => {
    if (interactSeq > prevInteractSeqRef.current) {
      prevInteractSeqRef.current = interactSeq;
      interactTimerRef.current = 1.65;
    }
  }, [interactSeq]);

  const switchClip = (key: 'idle' | 'walk' | 'run' | 'jump' | 'interact', timeScale = 1) => {
    const acts = actionsRef.current;
    const next = acts[key] || acts.idle;
    const prevKey = currentClipKeyRef.current as keyof typeof acts;
    const prev = prevKey ? acts[prevKey] : undefined;
    if (!next) return;
    if (next === prev) {
      next.setEffectiveTimeScale(timeScale);
      return;
    }
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.setEffectiveTimeScale(timeScale);
    if (key === 'jump') {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.play();
    if (prev) prev.crossFadeTo(next, key === 'jump' ? 0.1 : 0.22, false);
    currentClipKeyRef.current = key;
  };

  useFrame((_, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;

    // Sync exact dismount seed once whenever player transitions Mounted -> Dismounted
    const seed = spawnSeedRef.current;
    if (seed && seed.stamp !== lastSpawnStampRef.current) {
      lastSpawnStampRef.current = seed.stamp;
      dirRef.current.copy(seed.dir).normalize();
      fwdRef.current.copy(seed.forwardTangent).normalize();
      fwdRef.current.addScaledVector(dirRef.current, -fwdRef.current.dot(dirRef.current)).normalize();
      speedRef.current = 0;
      airOffsetRef.current = 0;
      vyRef.current = 0;
      interactTimerRef.current = 0;
      compoundFloorRadiusRef.current = seed.worldRadius ?? null;
    }

    if (!active || orbitGlobe) {
      group.visible = false;
      return;
    }
    group.visible = true;
    if (paused) return;

    const frameDt = Math.min(rawDelta, 0.1);
    const dir = dirRef.current;
    const fwd = fwdRef.current;
    fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();

    if (interactTimerRef.current > 0) {
      interactTimerRef.current = Math.max(0, interactTimerRef.current - frameDt);
    }

    const input = exploreInputRef.current;
    const forwardIn = THREE.MathUtils.clamp(input.forward, -1, 1);
    const turnIn = THREE.MathUtils.clamp(input.turn, -1, 1);
    const walkMod = Boolean(input.walk);

    const substeps = Math.max(1, Math.ceil(frameDt / 0.035));
    const subDt = frameDt / substeps;

    for (let s = 0; s < substeps; s++) {
      const surface = classifyPlayerSurface(dir);
      const surfMult = surface === 'water' ? 0.65 : surface === 'sand' ? 0.9 : surface === 'snow' ? 0.92 : 1.0;

      const isReverse = forwardIn < -0.06;
      const baseMax = isReverse ? -1.7 : walkMod || Math.abs(forwardIn) < 0.52 ? 2.4 : input.sprint ? 5.1 : 2.9;
      const targetSpd = Math.abs(forwardIn) > 0.06 ? baseMax * Math.abs(forwardIn) * surfMult : 0;
      const rate = Math.abs(targetSpd) > Math.abs(speedRef.current) ? 9.0 : 12.0;
      speedRef.current = THREE.MathUtils.lerp(speedRef.current, targetSpd, Math.min(1, subDt * rate));
      if (Math.abs(speedRef.current) < 0.04 && Math.abs(targetSpd) < 0.01) speedRef.current = 0;

      // Responsive yaw turning on foot
      const turnRate = Math.abs(speedRef.current) > 3.2 ? 2.45 : 2.95;
      if (Math.abs(turnIn) > 0.04) {
        const revSign = speedRef.current < -0.15 ? -1 : 1;
        fwd.applyAxisAngle(dir, turnIn * revSign * turnRate * subDt).normalize();
      }

      // Independent vertical jump height & velocity (never reset by S^2 projection)
      if (input.jumpQueued) {
        input.jumpQueued = false;
        if (airOffsetRef.current <= 0.02) {
          vyRef.current = 6.2;
          airOffsetRef.current = 0.03;
          interactTimerRef.current = 0;
          onPlayerStep?.(0.7, classifyPlayerSurface(dir));
        }
      }
      if (airOffsetRef.current > 0 || vyRef.current > 0) {
        vyRef.current -= 18.2 * subDt;
        airOffsetRef.current += vyRef.current * subDt;
        if (airOffsetRef.current <= 0) {
          airOffsetRef.current = 0;
          vyRef.current = 0;
          onPlayerStep?.(0.85, classifyPlayerSurface(dir));
        }
      }

      const curSurf = samplePlanetSurface(dir.x, dir.y, dir.z);
      const stepAng = (speedRef.current * subDt) / Math.max(100, curSurf.radius);
      _pNext.copy(dir).addScaledVector(fwd, stepAng).normalize();

      const activeObs = refreshSphericalObstacleCache(dir, macroObstacles, obsCacheRef.current, 125);
      const col = resolveSphericalObstacles(_pNext, activeObs, airOffsetRef.current, 0.35);
      if (col.collided) {
        speedRef.current *= 0.72;
      }

      // Solid capsule push around stationary/following horse body so player never phases inside horse chest
      const hDir = horseDirRef.current;
      const horseRad = 1.15 / PLANET_SEA_RADIUS;
      if (_pNext.distanceTo(hDir) < horseRad) {
        _pPush.copy(_pNext).sub(hDir);
        _pPush.addScaledVector(_pNext, -_pPush.dot(_pNext));
        if (_pPush.lengthSq() > 1e-10) {
          _pPush.normalize();
          _pNext.copy(hDir).addScaledVector(_pPush, horseRad).normalize();
        }
        speedRef.current *= 0.55;
      }

      const nextSurf = samplePlanetSurface(_pNext.x, _pNext.y, _pNext.z);
      samplePlanetNormal(_pNext.x, _pNext.y, _pNext.z, _pSlope);
      _pMoveDir.copy(fwd).multiplyScalar(speedRef.current >= 0 ? 1 : -1);

      const comps = compoundsRef?.current ?? [];
      const curCompRad = compoundFloorRadiusRef.current ?? curSurf.radius;
      const stepCompRes = comps.length > 0
        ? resolveCompoundMovement({
            dir: _pNext,
            currentWorldRadius: curCompRad,
            actorRadiusM: 0.42,
            isHorse: false,
            compounds: comps,
            gateStates: gateStatesRef?.current ?? {},
          })
        : null;

      if (stepCompRes?.collided) {
        speedRef.current *= 0.65;
      }

      if (stepCompRes?.overrideWorldRadius !== null && stepCompRes?.overrideWorldRadius !== undefined) {
        compoundFloorRadiusRef.current = stepCompRes.overrideWorldRadius;
        dir.copy(_pNext);
        fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
      } else {
        compoundFloorRadiusRef.current = null;
        if (nextSurf.height < PLAYER_HUMAN_WADE_MIN_HEIGHT) {
          // Gentle coastal turn slide preventing underwater submergence
          fwd.applyAxisAngle(dir, (turnIn >= 0 ? 1 : -1) * 0.25 * subDt * 12).normalize();
          speedRef.current *= 0.45;
        } else if (
          isSustainedSphericalCliff(dir, _pMoveDir, curSurf.height, _pNext, _pSlope, PLAYER_CLIFF_MAX_DEG, 1.05)
        ) {
          _pSlide.crossVectors(dir, _pSlope);
          if (_pSlide.lengthSq() > 1e-6) {
            _pSlide.normalize();
            if (_pSlide.dot(_pMoveDir) < 0) _pSlide.negate();
            const slideAng = (Math.abs(speedRef.current) * 0.45 * subDt) / Math.max(100, curSurf.radius);
            _pNext.copy(dir).addScaledVector(_pSlide, slideAng).normalize();
            const ss = samplePlanetSurface(_pNext.x, _pNext.y, _pNext.z);
            if (ss.height >= PLAYER_HUMAN_WADE_MIN_HEIGHT) {
              dir.copy(_pNext);
              fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
            }
          }
          speedRef.current *= 0.72;
        } else {
          dir.copy(_pNext);
          fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
        }
      }
    }

    const absSpeed = Math.abs(speedRef.current);
    let gait: PlayerGaitState = 'Idle';
    let clipKey: 'idle' | 'walk' | 'run' | 'jump' | 'interact' = 'idle';
    let clipScale = 1.0;

    if (airOffsetRef.current > 0.05) {
      gait = 'Jump';
      clipKey = 'jump';
    } else if (absSpeed >= 3.6) {
      gait = 'Run';
      clipKey = 'run';
      clipScale = THREE.MathUtils.clamp(absSpeed / 4.6, 0.85, 1.25);
    } else if (absSpeed >= 0.25) {
      gait = 'Walk';
      clipKey = 'walk';
      clipScale = speedRef.current < -0.15 ? -0.85 : THREE.MathUtils.clamp(absSpeed / 2.4, 0.68, 1.2);
    } else if (interactTimerRef.current > 0 && actionsRef.current.interact) {
      gait = 'Idle';
      clipKey = 'interact';
    }

    switchClip(clipKey, clipScale);
    if (mixerRef.current) {
      mixerRef.current.update(frameDt);
    }

    const finalSurf = samplePlanetSurface(dir.x, dir.y, dir.z);
    samplePlanetNormal(dir.x, dir.y, dir.z, _pSlope);

    const compsFinal = compoundsRef?.current ?? [];
    const curCompRadFinal = compoundFloorRadiusRef.current ?? finalSurf.radius;
    const compFinal = compsFinal.length > 0
      ? resolveCompoundMovement({
          dir,
          currentWorldRadius: curCompRadFinal,
          actorRadiusM: 0.42,
          isHorse: false,
          compounds: compsFinal,
          gateStates: gateStatesRef?.current ?? {},
        })
      : null;

    const effectiveRadius = compFinal?.overrideWorldRadius ?? finalSurf.radius;
    compoundFloorRadiusRef.current = compFinal?.overrideWorldRadius ?? null;
    _pTargetPos64.copy(dir).multiplyScalar(effectiveRadius + airOffsetRef.current);

    // Mounted FIRST in Canvas: update global shared Float64 render origin to player's exact feet!
    renderOriginRef.current.copy(_pTargetPos64);
    group.position.set(0, 0, 0);

    // Align upright with spherical radial gravity + slight slope inclination
    _py.copy(dir).lerp(_pSlope, 0.14).normalize();
    _pz.copy(fwd).addScaledVector(_py, -fwd.dot(_py)).normalize();
    _px.crossVectors(_py, _pz).normalize();
    _pz.crossVectors(_px, _py).normalize();
    _pMat.makeBasis(_px, _py, _pz);
    _pQuat.setFromRotationMatrix(_pMat);
    group.quaternion.slerp(_pQuat, Math.min(1, frameDt * 14));

    const surfKind =
      compFinal?.roomId && compFinal.roomId !== 'royal_gardens'
        ? 'stone'
        : classifyPlayerSurface(dir);
    const slopeDeg =
      (Math.acos(THREE.MathUtils.clamp(dir.dot(_pSlope), -1, 1)) * 180) / Math.PI;

    let matchedBaseRadius: number | null = null;
    if (compFinal?.roomId) {
      for (const c of compsFinal) {
        if (dir.distanceTo(c.basis.anchorDir) < 140 / PLANET_SEA_RADIUS) {
          matchedBaseRadius = c.basis.baseRadius;
          break;
        }
      }
    }

    const live = liveStateRef.current;
    live.dir.copy(dir);
    live.worldPos.copy(_pTargetPos64);
    live.forwardTangent.copy(fwd);
    live.speed = absSpeed;
    live.airOffset = airOffsetRef.current;
    live.gait = gait;
    live.surfaceKind = surfKind;
    live.slopeDeg = +slopeDeg.toFixed(1);
    live.activeRegion = getPlanetRegionAtDir(dir);
    live.roomId = compFinal?.roomId ?? null;
    live.roomName = compFinal?.roomName ?? null;
    live.isInterior = compFinal?.isInterior ?? false;
    live.ceilingRelY = compFinal?.ceilingRelY ?? null;
    live.compoundBaseRadius = matchedBaseRadius;
    live.nearbyInteractable = compFinal?.nearbyInteractable ?? null;

    if (onPlayerStep && airOffsetRef.current <= 0.04 && absSpeed > 0.35) {
      const cadence = (gait === 'Run' ? 0.34 : 0.5) / Math.max(0.7, Math.abs(clipScale));
      stepTimerRef.current += frameDt;
      if (stepTimerRef.current >= cadence) {
        stepTimerRef.current = 0;
        onPlayerStep(gait === 'Run' ? 0.45 : 0.28, surfKind);
      }
    }
  });

  // Verified Chromium world scale: 0.315 -> ~1.74 m explorer standing cleanly beside 1.55 m withers stallion
  return (
    <group ref={groupRef} scale={0.315} visible={active && !orbitGlobe}>
      {loadedScene && <primitive object={loadedScene} />}
    </group>
  );
};

