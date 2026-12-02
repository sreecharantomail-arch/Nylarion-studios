import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { HorseGait } from '../chapters/chapterConfigs';
import {
  applyHorseMicroMotion,
  loadBestHorseAsset,
  PREVIEW_HORSE_URL,
  switchHorseClip,
} from '../horseLoader';
import type { ExploreControlInput, HorseAssetReport } from '../RiggedWhiteHorse';
import {
  getPlanetRegionAtDir,
  PLANET_MIN_WADE_HEIGHT,
  PLANET_REGIONS,
  type PlanetObstacle,
  type PlanetRegionId,
  samplePlanetNormal,
  samplePlanetSurface,
} from './planetMath';

export interface SphericalHorseLiveState {
  dir: THREE.Vector3;
  worldPos: THREE.Vector3;
  forwardTangent: THREE.Vector3;
  speed: number;
  airOffset: number;
  activeGait: HorseGait;
  activeRegion: PlanetRegionId;
  jumpableNearby: boolean;
}

interface Props {
  region: PlanetRegionId;
  exploreMode: boolean;
  manualGait: HorseGait;
  obstacles: PlanetObstacle[];
  exploreInputRef: React.MutableRefObject<ExploreControlInput>;
  liveStateRef: React.MutableRefObject<SphericalHorseLiveState>;
  paused?: boolean;
  onHoofStep?: (intensity: number) => void;
  onAssetReady?: (report: HorseAssetReport) => void;
}

const _basisX = new THREE.Vector3();
const _basisY = new THREE.Vector3();
const _basisZ = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _slopeNorm = new THREE.Vector3();
const _bankQuat = new THREE.Quaternion();

export const SphericalHorseRig: React.FC<Props> = ({
  region,
  exploreMode,
  manualGait,
  obstacles,
  exploreInputRef,
  liveStateRef,
  paused = false,
  onHoofStep,
  onAssetReady,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<string, THREE.AnimationAction>>({});
  const tailTipRef = useRef<THREE.Bone | null>(null);
  const headRef = useRef<THREE.Bone | null>(null);
  const currentClipRef = useRef<string>('Idle');
  const hoofTimerRef = useRef(0);

  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);

  const dirRef = useRef(new THREE.Vector3(...PLANET_REGIONS[region].dir).normalize());
  const fwdRef = useRef(new THREE.Vector3(...PLANET_REGIONS[region].horseForwardHint).normalize());
  const speedRef = useRef(0);
  const airOffsetRef = useRef(0);
  const vyRef = useRef(0);
  const landTimerRef = useRef(0);
  const stopTimerRef = useRef(0);
  const bankRollRef = useRef(0);
  const prevExploreRef = useRef(exploreMode);

  useEffect(() => {
    let active = true;
    loadBestHorseAsset()
      .then((asset) => {
        if (!active) return;
        mixerRef.current = asset.mixer;
        actionsRef.current = asset.actions;
        tailTipRef.current = asset.tailTipBone;
        headRef.current = asset.headBone;
        const initAction = asset.actions[manualGait] || asset.actions['Idle'] || Object.values(asset.actions)[0];
        if (initAction) {
          initAction.reset().play();
          currentClipRef.current = initAction.getClip().name;
        }
        setLoadedScene(asset.scene);
        onAssetReady?.({
          source: asset.source,
          url: asset.url,
          bonesCount: asset.bonesCount,
          clips: asset.clips,
        });
      })
      .catch((err) => {
        console.error('Failed loading spherical horse GLB:', err);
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

  // Re-anchor horse onto chosen planetary continent cleanly when switching region presets
  useEffect(() => {
    const cfg = PLANET_REGIONS[region];
    const d = new THREE.Vector3(...cfg.dir).normalize();
    const f = new THREE.Vector3(...cfg.horseForwardHint);
    f.addScaledVector(d, -f.dot(d)).normalize();
    dirRef.current.copy(d);
    fwdRef.current.copy(f);
    speedRef.current = 0;
    airOffsetRef.current = 0;
    vyRef.current = 0;
    liveStateRef.current.dir.copy(d);
    liveStateRef.current.forwardTangent.copy(f);
    const surf = samplePlanetSurface(d.x, d.y, d.z);
    liveStateRef.current.worldPos.copy(d).multiplyScalar(surf.radius);
    liveStateRef.current.activeRegion = region;
  }, [region, liveStateRef]);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const frameDt = Math.min(rawDelta, 0.08);
    const group = groupRef.current;
    if (!group) return;

    if (prevExploreRef.current !== exploreMode) {
      prevExploreRef.current = exploreMode;
      speedRef.current = 0;
      vyRef.current = 0;
      airOffsetRef.current = 0;
      landTimerRef.current = 0;
      stopTimerRef.current = 0;
      bankRollRef.current = 0;
    }

    const dir = dirRef.current;
    const fwd = fwdRef.current;
    // Project forward tangent cleanly perpendicular to sphere radius
    fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();

    let effectiveGait: HorseGait = manualGait;
    let clipTimeScale = 1.0;
    let jumpableNearby = false;

    if (exploreMode && exploreInputRef.current) {
      const input = exploreInputRef.current;
      const forwardIn = THREE.MathUtils.clamp(input.forward, -1, 1);
      const turnIn = THREE.MathUtils.clamp(input.turn, -1, 1);
      const isReverse = forwardIn < -0.05;
      const maxSpeed = isReverse ? -3.4 : input.sprint ? 11.4 : 6.2;
      const targetSpeed = Math.abs(forwardIn) > 0.05 ? maxSpeed * Math.abs(forwardIn) : 0;

      const accelRate = targetSpeed !== 0 ? (input.sprint ? 6.0 : 5.0) : 7.8;
      const prevSpeed = speedRef.current;
      speedRef.current = THREE.MathUtils.lerp(prevSpeed, targetSpeed, Math.min(1, frameDt * accelRate));
      if (Math.abs(speedRef.current) < 0.06 && Math.abs(targetSpeed) < 0.01) {
        speedRef.current = 0;
      }

      if (prevSpeed > 3.0 && Math.abs(targetSpeed) < 0.01 && airOffsetRef.current <= 0.02) {
        stopTimerRef.current = 0.34;
      }
      if (stopTimerRef.current > 0) stopTimerRef.current = Math.max(0, stopTimerRef.current - frameDt);

      // Steering around local radial surface normal (Rodrigues tangent rotation)
      const turnRate =
        Math.abs(speedRef.current) > 4.2 ? 1.55 : Math.abs(speedRef.current) > 0.4 ? 2.05 : 2.35;
      if (Math.abs(turnIn) > 0.04) {
        fwd.applyAxisAngle(dir, turnIn * turnRate * frameDt).normalize();
      }
      bankRollRef.current = THREE.MathUtils.lerp(
        bankRollRef.current,
        -turnIn * THREE.MathUtils.clamp(Math.abs(speedRef.current) / 11.4, 0, 1) * 0.16,
        Math.min(1, frameDt * 8)
      );

      // Jump impulse radially outward from planet core
      if (input.jumpQueued) {
        input.jumpQueued = false;
        if (airOffsetRef.current <= 0.02) {
          vyRef.current = 6.9;
          airOffsetRef.current = 0.03;
          stopTimerRef.current = 0;
        }
      }
      if (airOffsetRef.current > 0 || vyRef.current > 0) {
        vyRef.current -= 17.5 * frameDt;
        airOffsetRef.current += vyRef.current * frameDt;
        if (airOffsetRef.current <= 0) {
          airOffsetRef.current = 0;
          vyRef.current = 0;
          landTimerRef.current = 0.25;
        }
      }
      if (landTimerRef.current > 0) landTimerRef.current = Math.max(0, landTimerRef.current - frameDt);

      const currentSurf = samplePlanetSurface(dir.x, dir.y, dir.z);
      const stepAng = (speedRef.current * frameDt) / Math.max(10, currentSurf.radius);
      const nextDir = dir.clone().addScaledVector(fwd, stepAng).normalize();

      // Spherical obstacle resolution + deep ocean shore clamping
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        const chordDist = nextDir.distanceTo(obs.dir);
        if (obs.jumpable && chordDist < obs.arcRadius + 0.05) {
          jumpableNearby = true;
        }
        if (chordDist < obs.arcRadius) {
          if (obs.jumpable && airOffsetRef.current > 0.32) continue;
          const push = nextDir.clone().sub(obs.dir);
          push.addScaledVector(nextDir, -push.dot(nextDir));
          if (push.lengthSq() > 1e-8) {
            push.normalize();
            nextDir.copy(obs.dir).addScaledVector(push, obs.arcRadius).normalize();
          }
          speedRef.current *= 0.65;
        }
      }

      const nextSurf = samplePlanetSurface(nextDir.x, nextDir.y, nextDir.z);
      if (nextSurf.height >= PLANET_MIN_WADE_HEIGHT) {
        dir.copy(nextDir);
        // Parallel-transport forward tangent cleanly across sphere surface
        fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
      } else {
        speedRef.current *= 0.2;
      }

      const absSpeed = Math.abs(speedRef.current);
      if (airOffsetRef.current > 0.04) {
        effectiveGait = 'Jump';
      } else if (landTimerRef.current > 0) {
        effectiveGait = 'Land';
      } else if (stopTimerRef.current > 0 && absSpeed < 2.2) {
        effectiveGait = 'Stop';
      } else if (absSpeed >= 6.8) {
        effectiveGait = 'Gallop';
        clipTimeScale = THREE.MathUtils.clamp(absSpeed / 10.2, 0.85, 1.32);
      } else if (absSpeed >= 2.7) {
        effectiveGait = 'Trot';
        clipTimeScale = THREE.MathUtils.clamp(absSpeed / 5.5, 0.78, 1.25);
      } else if (absSpeed >= 0.22) {
        effectiveGait = 'Walk';
        clipTimeScale = isReverse ? -0.9 : THREE.MathUtils.clamp(absSpeed / 2.2, 0.65, 1.15);
      } else if (turnIn > 0.12) {
        effectiveGait = 'TurnLeft';
      } else if (turnIn < -0.12) {
        effectiveGait = 'TurnRight';
      } else {
        effectiveGait = 'Idle';
      }
    } else {
      effectiveGait = manualGait;
      if (manualGait === 'Walk') clipTimeScale = 0.9;
      else if (manualGait === 'Trot') clipTimeScale = 1.05;
      else if (manualGait === 'Gallop') clipTimeScale = 1.18;
    }

    if (Object.keys(actionsRef.current).length > 0) {
      switchHorseClip(actionsRef.current, currentClipRef, effectiveGait, clipTimeScale);
    }

    // Place horse cleanly on spherical terrain surface & align +Y smoothly toward slope normal
    const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
    samplePlanetNormal(dir.x, dir.y, dir.z, _slopeNorm);
    const targetPos = dir.clone().multiplyScalar(surf.radius + airOffsetRef.current);
    group.position.copy(targetPos);

    _basisY.copy(dir).lerp(_slopeNorm, airOffsetRef.current > 0.04 ? 0.15 : 0.55).normalize();
    _basisZ.copy(fwd).addScaledVector(_basisY, -fwd.dot(_basisY)).normalize();
    _basisX.crossVectors(_basisY, _basisZ).normalize();
    _basisZ.crossVectors(_basisX, _basisY).normalize();
    _mat.makeBasis(_basisX, _basisY, _basisZ);
    _targetQuat.setFromRotationMatrix(_mat);
    if (Math.abs(bankRollRef.current) > 0.002) {
      _bankQuat.setFromAxisAngle(_basisZ, bankRollRef.current);
      _targetQuat.premultiply(_bankQuat);
    }
    group.quaternion.slerp(_targetQuat, Math.min(1, frameDt * 12));

    // Sync shared live state for third-person / orbital spherical camera & HUD
    const live = liveStateRef.current;
    live.dir.copy(dir);
    live.worldPos.copy(targetPos);
    live.forwardTangent.copy(fwd);
    live.speed = exploreMode ? Math.abs(speedRef.current) : 0;
    live.airOffset = airOffsetRef.current;
    live.activeGait = effectiveGait;
    live.activeRegion = getPlanetRegionAtDir(dir);
    live.jumpableNearby = jumpableNearby;

    if (mixerRef.current) {
      mixerRef.current.update(exploreMode ? Math.min(rawDelta, 0.12) : frameDt);
    }
    applyHorseMicroMotion(
      tailTipRef.current,
      headRef.current,
      effectiveGait,
      exploreMode ? Math.min(1, Math.abs(speedRef.current) / 11.4) : 0.25
    );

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
    <group ref={groupRef} scale={0.78}>
      {loadedScene && <primitive object={loadedScene} />}
      <pointLight position={[0, 1.8, 0.8]} color="#ffdf9e" intensity={1.0} distance={5.0} decay={2} />
      <pointLight position={[0, 1.2, -0.6]} color="#6aa8ff" intensity={0.48} distance={4.2} decay={2} />
    </group>
  );
};

