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
  isSustainedSphericalCliff,
  PLANET_MIN_WADE_HEIGHT,
  PLANET_REGIONS,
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
import type { SphericalPlayerLiveState } from './SphericalPlayerRig';

export type HorseMovementState =
  | 'Idle'
  | 'Walk'
  | 'Trot'
  | 'Gallop'
  | 'Sprint'
  | 'Brake'
  | 'Reverse'
  | 'TurnLeft'
  | 'TurnRight'
  | 'Jump'
  | 'Land';

export type PlanetSurfaceKind = 'grass' | 'sand' | 'snow' | 'ice' | 'stone' | 'water';

export type HorseAutonomousHabit =
  | 'idle'
  | 'graze'
  | 'drink'
  | 'rest'
  | 'awareness'
  | 'eat_treat'
  | 'groomed';

export interface SphericalHorseLiveState {
  dir: THREE.Vector3;
  worldPos: THREE.Vector3; // Float64 true planetary coordinates (R ≈ 10,000 m + elev)
  forwardTangent: THREE.Vector3;
  speed: number; // Magnitude m/s
  airOffset: number;
  distanceTraveledM: number;
  activeGait: HorseGait;
  movementState: HorseMovementState;
  surfaceKind: PlanetSurfaceKind;
  slopeDeg: number;
  stamina: number; // 0..1 sprint reserve
  sprintExhausted: boolean;
  isBraking: boolean;
  isReversing: boolean;
  isSkidding: boolean;
  mounted: boolean;
  horseHabit: HorseAutonomousHabit;
  horseFollowActive: boolean;
  bondAffinity: number;
  treatCount: number;
  groomCount: number;
  activeRegion: PlanetRegionId;
  jumpableNearby: boolean;
  roomId: string | null;
  roomName: string | null;
  isInterior: boolean;
  ceilingRelY: number | null;
  compoundBaseRadius: number | null;
  nearbyInteractable: CastleInteractable | null;
}

export const HORSE_SPEED_TIERS = {
  WALK: 2.8,
  TROT: 6.4,
  GALLOP: 11.2,
  SPRINT: 13.6,
  REVERSE: 2.5,
} as const;

interface SurfaceTuning {
  kind: PlanetSurfaceKind;
  speedMult: number;
  accelMult: number;
  gripMult: number;
  turnMult: number;
}

export function classifyPlanetSurfaceTuning(dir: THREE.Vector3): SurfaceTuning {
  const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
  if (surf.height < 0.25) {
    return { kind: 'water', speedMult: 0.68, accelMult: 0.72, gripMult: 0.76, turnMult: 0.75 };
  }
  if (surf.biomes.frozen > 0.45) {
    if (surf.frozenLakeMask > 0.62 && surf.height < 95.5) {
      return { kind: 'ice', speedMult: 0.96, accelMult: 0.74, gripMult: 0.56, turnMult: 0.80 };
    }
    return { kind: 'snow', speedMult: 0.91, accelMult: 0.86, gripMult: 0.86, turnMult: 0.90 };
  }
  if (surf.biomes.desert > 0.45 || surf.biomes.beachSand > 0.4) {
    return { kind: 'sand', speedMult: 0.89, accelMult: 0.82, gripMult: 0.82, turnMult: 0.88 };
  }
  if (surf.biomes.mountainRock > 0.45) {
    return { kind: 'stone', speedMult: 0.94, accelMult: 0.95, gripMult: 0.96, turnMult: 0.95 };
  }
  return { kind: 'grass', speedMult: 1.0, accelMult: 1.0, gripMult: 1.0, turnMult: 1.0 };
}

interface Props {
  region: PlanetRegionId;
  exploreMode: boolean;
  mounted?: boolean;
  orbitGlobe: boolean;
  manualGait: HorseGait;
  macroObstacles: PlanetObstacle[];
  compoundsRef?: React.MutableRefObject<Array<{ basis: CompoundBasis; spec: CompoundLayoutSpec }>>;
  gateStatesRef?: React.MutableRefObject<GateOpenStateMap>;
  exploreInputRef: React.MutableRefObject<ExploreControlInput>;
  liveStateRef: React.MutableRefObject<SphericalHorseLiveState>;
  playerStateRef?: React.MutableRefObject<SphericalPlayerLiveState>;
  nearestWildlifeDirRef?: React.MutableRefObject<THREE.Vector3 | null>;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  callSeq?: number;
  careAction?: { kind: 'feed' | 'groom'; seq: number } | null;
  paused?: boolean;
  onHoofStep?: (intensity: number) => void;
  onHorseVoiceCue?: (kind: 'nicker' | 'whinny' | 'snort' | 'drink' | 'groom') => void;
  onCompanionEvent?: (message: string) => void;
  onHorseBlockedNarrow?: () => void;
  onAssetReady?: (report: HorseAssetReport) => void;
}

const _basisX = new THREE.Vector3();
const _basisY = new THREE.Vector3();
const _basisZ = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _slopeNorm = new THREE.Vector3();
const _stepNorm = new THREE.Vector3();
const _bankQuat = new THREE.Quaternion();
const _targetPos64 = new THREE.Vector3();
const _nextDirTmp = new THREE.Vector3();
const _moveDirTmp = new THREE.Vector3();
const _slideTmp = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _lookAheadPos = new THREE.Vector3();
const _avoidRepel = new THREE.Vector3();
const _toWild = new THREE.Vector3();
const _followGoalDir = new THREE.Vector3();
const _playerRightTmp = new THREE.Vector3();

const MAX_CLIMB_SLOPE_DEG = 55.0;

export const SphericalHorseRig: React.FC<Props> = ({
  region,
  exploreMode,
  mounted = true,
  orbitGlobe,
  manualGait,
  macroObstacles,
  compoundsRef,
  gateStatesRef,
  exploreInputRef,
  liveStateRef,
  playerStateRef,
  nearestWildlifeDirRef,
  renderOriginRef,
  callSeq = 0,
  careAction = null,
  paused = false,
  onHoofStep,
  onHorseVoiceCue,
  onCompanionEvent,
  onHorseBlockedNarrow,
  onAssetReady,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<string, THREE.AnimationAction>>({});
  const tailTipRef = useRef<THREE.Bone | null>(null);
  const headRef = useRef<THREE.Bone | null>(null);
  const neckRef = useRef<THREE.Bone | null>(null);
  const currentClipRef = useRef<string>('Idle');
  const hoofTimerRef = useRef(0);
  const skidTimerRef = useRef(0);

  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);

  const dirRef = useRef(new THREE.Vector3(...PLANET_REGIONS[region].dir).normalize());
  const fwdRef = useRef(new THREE.Vector3(...PLANET_REGIONS[region].horseForwardHint).normalize());
  const speedRef = useRef(0);
  const airOffsetRef = useRef(0);
  const vyRef = useRef(0);
  const landTimerRef = useRef(0);
  const stopTimerRef = useRef(0);
  const bankRollRef = useRef(0);
  const turnSmoothRef = useRef(0);
  const staminaRef = useRef(1.0);
  const sprintBoostRef = useRef(0);
  const sprintExhaustedRef = useRef(false);
  const reverseLockRef = useRef(0);
  const brakingRef = useRef(false);
  const skiddingRef = useRef(false);
  const cyclicGaitRef = useRef<'Walk' | 'Trot' | 'Gallop'>('Walk');
  const distanceTraveledRef = useRef(0);
  const prevExploreRef = useRef(exploreMode);
  const prevMountedRef = useRef(mounted);

  // Stage 3D companion AI, idle habits, whistle follow & bond state
  const habitRef = useRef<HorseAutonomousHabit>('idle');
  const habitTimerRef = useRef(4.0);
  const idleWaitTimerRef = useRef(0);
  const habitPitchSmoothRef = useRef(0);
  const habitYawSmoothRef = useRef(0);
  const careTimerRef = useRef(0);
  const prevCallSeqRef = useRef(callSeq);
  const prevCareSeqRef = useRef(careAction?.seq || 0);
  const bondAffinityRef = useRef(0.25);
  const treatCountRef = useRef(0);
  const groomCountRef = useRef(0);

  const followActiveRef = useRef(false);
  const followElapsedRef = useRef(0);
  const stuckCheckTimerRef = useRef(0);
  const stuckLastDistRef = useRef(0);
  const stuckStrikesRef = useRef(0);
  const detourTimerRef = useRef(0);
  const detourSignRef = useRef(1);
  const compoundFloorRadiusRef = useRef<number | null>(null);
  const lastNarrowNoticeRef = useRef(0);

  // Spatial cell cache (~145 m around horse)
  const localObsCacheRef = useRef<{ dir: THREE.Vector3; obs: PlanetObstacle[] }>({
    dir: new THREE.Vector3(),
    obs: [],
  });

  useEffect(() => {
    let active = true;
    loadBestHorseAsset()
      .then((asset) => {
        if (!active) return;
        mixerRef.current = asset.mixer;
        actionsRef.current = asset.actions;
        tailTipRef.current = asset.tailTipBone;
        headRef.current = asset.headBone;
        neckRef.current = asset.neckBone;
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

  // Re-anchor horse onto chosen planetary continent ONLY on region or orbitGlobe switch (NEVER on mount/dismount!)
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
    landTimerRef.current = 0;
    stopTimerRef.current = 0;
    bankRollRef.current = 0;
    turnSmoothRef.current = 0;
    staminaRef.current = 1.0;
    sprintBoostRef.current = 0;
    sprintExhaustedRef.current = false;
    reverseLockRef.current = 0;
    brakingRef.current = false;
    skiddingRef.current = false;
    followActiveRef.current = false;
    careTimerRef.current = 0;
    compoundFloorRadiusRef.current = null;
    habitRef.current = 'idle';
    liveStateRef.current.dir.copy(d);
    liveStateRef.current.forwardTangent.copy(f);
    const surf = samplePlanetSurface(d.x, d.y, d.z);
    liveStateRef.current.worldPos.copy(d).multiplyScalar(surf.radius);
    liveStateRef.current.activeRegion = getPlanetRegionAtDir(d);
    liveStateRef.current.stamina = 1.0;
    if (!orbitGlobe) {
      renderOriginRef.current.copy(liveStateRef.current.worldPos);
    }
  }, [region, orbitGlobe, liveStateRef, renderOriginRef]);

  // Whistle trigger while dismounted
  useEffect(() => {
    if (callSeq > prevCallSeqRef.current) {
      prevCallSeqRef.current = callSeq;
      if (exploreMode && !mounted && playerStateRef) {
        const dNow = dirRef.current.distanceTo(playerStateRef.current.dir) * PLANET_SEA_RADIUS;
        if (dNow > 3.6) {
          followActiveRef.current = true;
          followElapsedRef.current = 0;
          stuckCheckTimerRef.current = 0;
          stuckLastDistRef.current = dNow;
          stuckStrikesRef.current = 0;
          detourTimerRef.current = 0;
          careTimerRef.current = 0;
          onHorseVoiceCue?.('whinny');
          onCompanionEvent?.('Steed answering your whistle...');
        } else {
          onHorseVoiceCue?.('nicker');
          onCompanionEvent?.('Steed is right beside you');
        }
      }
    }
  }, [callSeq, exploreMode, mounted, playerStateRef, onHorseVoiceCue, onCompanionEvent]);

  // Optional Feed / Groom interaction trigger
  useEffect(() => {
    if (!careAction || careAction.seq <= prevCareSeqRef.current) return;
    prevCareSeqRef.current = careAction.seq;
    followActiveRef.current = false;
    careTimerRef.current = 2.4;
    if (careAction.kind === 'feed') {
      habitRef.current = 'eat_treat';
      staminaRef.current = 1.0;
      sprintExhaustedRef.current = false;
      treatCountRef.current += 1;
      bondAffinityRef.current = Math.min(1, +(bondAffinityRef.current + 0.08).toFixed(2));
      onHorseVoiceCue?.('nicker');
      onCompanionEvent?.('Steed nibbles crisp treat — Stamina restored');
    } else {
      habitRef.current = 'groomed';
      staminaRef.current = Math.min(1, staminaRef.current + 0.35);
      sprintExhaustedRef.current = false;
      groomCountRef.current += 1;
      bondAffinityRef.current = Math.min(1, +(bondAffinityRef.current + 0.06).toFixed(2));
      onHorseVoiceCue?.('groom');
      onCompanionEvent?.('Brushed coat & mane — Calm composure deepened');
    }
  }, [careAction, onHorseVoiceCue, onCompanionEvent]);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const frameDt = Math.min(rawDelta, 0.12);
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
      turnSmoothRef.current = 0;
      sprintBoostRef.current = 0;
      reverseLockRef.current = 0;
      brakingRef.current = false;
      skiddingRef.current = false;
      followActiveRef.current = false;
      idleWaitTimerRef.current = 0;
    }

    if (prevMountedRef.current !== mounted) {
      prevMountedRef.current = mounted;
      // Preserve exact dirRef & fwdRef when mounting or dismounting; smoothly settle speed only
      brakingRef.current = false;
      skiddingRef.current = false;
      reverseLockRef.current = 0;
      if (mounted) {
        followActiveRef.current = false;
        idleWaitTimerRef.current = 0;
        careTimerRef.current = 0;
      } else {
        speedRef.current = 0;
        idleWaitTimerRef.current = 1.2;
      }
    }

    const dir = dirRef.current;
    const fwd = fwdRef.current;
    fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();

    let effectiveGait: HorseGait = manualGait;
    let movementState: HorseMovementState = manualGait === 'Stop' ? 'Brake' : (manualGait as HorseMovementState);
    let clipTimeScale = 1.0;
    let jumpableNearby = false;

    const surfaceTuning = classifyPlanetSurfaceTuning(dir);
    samplePlanetNormal(dir.x, dir.y, dir.z, _slopeNorm);
    const currentSlopeDeg =
      (Math.acos(THREE.MathUtils.clamp(dir.dot(_slopeNorm), -1, 1)) * 180) / Math.PI;

    if (exploreMode && mounted && exploreInputRef.current) {
      // === A. MOUNTED PLAYER RIDING CONTROLS ===
      const input = exploreInputRef.current;
      const forwardIn = THREE.MathUtils.clamp(input.forward, -1, 1);
      const turnIn = THREE.MathUtils.clamp(input.turn, -1, 1);
      const walkModifier = Boolean(input.walk);

      const substeps = Math.max(1, Math.ceil(frameDt / 0.035));
      const subDt = frameDt / substeps;

      for (let step = 0; step < substeps; step++) {
        if (landTimerRef.current > 0) landTimerRef.current = Math.max(0, landTimerRef.current - subDt);
        if (stopTimerRef.current > 0) stopTimerRef.current = Math.max(0, stopTimerRef.current - subDt);

        const stepSurface = step === 0 ? surfaceTuning : classifyPlanetSurfaceTuning(dir);
        samplePlanetNormal(dir.x, dir.y, dir.z, _stepNorm);
        const stepSlopeDeg =
          (Math.acos(THREE.MathUtils.clamp(dir.dot(_stepNorm), -1, 1)) * 180) / Math.PI;

        _moveDirTmp.copy(fwd).multiplyScalar(speedRef.current >= -0.05 ? 1 : -1);
        const climbSin = -_moveDirTmp.dot(_stepNorm);
        let slopeSpeedMult = 1.0;
        if (climbSin > 0.14) {
          slopeSpeedMult = 1.0 - THREE.MathUtils.clamp((climbSin - 0.14) * 0.65, 0, 0.42);
        } else if (climbSin < -0.28) {
          slopeSpeedMult = 1.0 - THREE.MathUtils.clamp((-climbSin - 0.28) * 0.45, 0, 0.22);
        }

        const prevSpeed = speedRef.current;
        const absPrev = Math.abs(prevSpeed);
        let targetSpeed = 0;
        let decelRate = 5.8;
        let accelRate = 5.2;
        let linearDecelMps2 = 0;

        if (forwardIn < -0.06) {
          if (prevSpeed > 0.22) {
            brakingRef.current = true;
            skiddingRef.current = prevSpeed > 3.2 && airOffsetRef.current <= 0.04;
            targetSpeed = 0;
            linearDecelMps2 = 16.5 * stepSurface.gripMult;
            reverseLockRef.current = 0.34;
            sprintBoostRef.current = Math.max(0, sprintBoostRef.current - subDt * 4);
            if (prevSpeed > 2.0 && stopTimerRef.current <= 0) {
              stopTimerRef.current = 0.42;
            }
          } else {
            brakingRef.current = false;
            skiddingRef.current = false;
            if (reverseLockRef.current > 0) {
              reverseLockRef.current = Math.max(0, reverseLockRef.current - subDt);
              targetSpeed = 0;
              speedRef.current = 0;
            } else {
              const mag = Math.min(1, Math.abs(forwardIn));
              targetSpeed = -HORSE_SPEED_TIERS.REVERSE * mag * stepSurface.speedMult;
              accelRate = 5.8 * stepSurface.accelMult;
            }
          }
        } else {
          brakingRef.current = false;
          skiddingRef.current = false;
          if (prevSpeed > 0.22) {
            reverseLockRef.current = 0.28;
          } else {
            reverseLockRef.current = Math.max(0, reverseLockRef.current - subDt * 1.5);
          }

          if (forwardIn > 0.06) {
            const analogWalk = forwardIn < 0.56;
            if (walkModifier || analogWalk) {
              const walkFactor = analogWalk ? THREE.MathUtils.clamp(forwardIn / 0.56, 0.35, 1.0) : forwardIn;
              targetSpeed = HORSE_SPEED_TIERS.WALK * walkFactor * stepSurface.speedMult * slopeSpeedMult;
              accelRate = 6.4 * stepSurface.accelMult;
              sprintBoostRef.current = Math.max(0, sprintBoostRef.current - subDt * 2.5);
            } else if (input.sprint) {
              if (!sprintExhaustedRef.current && absPrev > 7.4 && staminaRef.current > 0.04) {
                sprintBoostRef.current = THREE.MathUtils.lerp(sprintBoostRef.current, 1.0, Math.min(1, subDt * 1.35));
              } else {
                sprintBoostRef.current = Math.max(0, sprintBoostRef.current - subDt * 1.8);
              }
              const maxGallopOrSprint = sprintExhaustedRef.current
                ? 8.2
                : THREE.MathUtils.lerp(HORSE_SPEED_TIERS.GALLOP, HORSE_SPEED_TIERS.SPRINT, sprintBoostRef.current);
              targetSpeed = maxGallopOrSprint * forwardIn * stepSurface.speedMult * slopeSpeedMult;
              accelRate = (sprintBoostRef.current > 0.3 ? 3.1 : 4.3) * stepSurface.accelMult;
            } else {
              sprintBoostRef.current = Math.max(0, sprintBoostRef.current - subDt * 2.2);
              targetSpeed = HORSE_SPEED_TIERS.TROT * forwardIn * stepSurface.speedMult * slopeSpeedMult;
              accelRate = 5.4 * stepSurface.accelMult;
            }
          } else {
            targetSpeed = 0;
            linearDecelMps2 = 8.2 * stepSurface.gripMult;
            decelRate = 5.8 * stepSurface.gripMult;
            sprintBoostRef.current = Math.max(0, sprintBoostRef.current - subDt * 2.5);
            if (prevSpeed > 3.4 && airOffsetRef.current <= 0.04) {
              stopTimerRef.current = 0.28;
            }
          }
        }

        const sprintingActive =
          input.sprint && forwardIn > 0.55 && !walkModifier && !sprintExhaustedRef.current && prevSpeed > 9.0;
        if (sprintingActive) {
          staminaRef.current = Math.max(0, staminaRef.current - subDt * 0.115);
          if (staminaRef.current <= 0.01) sprintExhaustedRef.current = true;
        } else {
          const recRate =
            absPrev < 0.3
              ? 0.34
              : absPrev <= HORSE_SPEED_TIERS.WALK + 0.5
              ? 0.25
              : absPrev <= HORSE_SPEED_TIERS.TROT + 0.8
              ? 0.14
              : 0.045;
          staminaRef.current = Math.min(1, staminaRef.current + subDt * recRate);
          if (sprintExhaustedRef.current && staminaRef.current >= 0.42) sprintExhaustedRef.current = false;
        }

        if (linearDecelMps2 > 0 && prevSpeed > 0.05) {
          speedRef.current = Math.max(0, prevSpeed - linearDecelMps2 * subDt);
        } else {
          const useRate = Math.abs(targetSpeed) > absPrev ? accelRate : decelRate;
          speedRef.current = THREE.MathUtils.lerp(prevSpeed, targetSpeed, Math.min(1, subDt * useRate));
        }
        if (Math.abs(speedRef.current) < 0.05 && Math.abs(targetSpeed) < 0.01) speedRef.current = 0;

        const curAbs = Math.abs(speedRef.current);
        turnSmoothRef.current = THREE.MathUtils.lerp(turnSmoothRef.current, turnIn, Math.min(1, subDt * 9));
        const baseTurnRate =
          curAbs > 10.0 ? 1.28 : curAbs > 6.5 ? 1.52 : curAbs > 2.2 ? 1.88 : curAbs > 0.3 ? 2.15 : 2.25;
        const turnRate = baseTurnRate * stepSurface.turnMult;
        if (Math.abs(turnSmoothRef.current) > 0.03) {
          const reverseSign = speedRef.current < -0.2 ? -1 : 1;
          fwd.applyAxisAngle(dir, turnSmoothRef.current * reverseSign * turnRate * subDt).normalize();
        }
        bankRollRef.current = THREE.MathUtils.lerp(
          bankRollRef.current,
          -turnSmoothRef.current * THREE.MathUtils.clamp(curAbs / HORSE_SPEED_TIERS.SPRINT, 0, 1) * 0.18,
          Math.min(1, subDt * 8.5)
        );

        // Independent jump height & vertical velocity
        if (input.jumpQueued) {
          input.jumpQueued = false;
          if (airOffsetRef.current <= 0.03 && landTimerRef.current <= 0) {
            vyRef.current = 7.2 + Math.min(1.1, curAbs * 0.08);
            airOffsetRef.current = 0.04;
            stopTimerRef.current = 0;
            brakingRef.current = false;
            skiddingRef.current = false;
            if (speedRef.current >= -0.1 && speedRef.current < 3.6) speedRef.current = 4.2;
            onHoofStep?.(0.8);
          }
        }
        if (airOffsetRef.current > 0 || vyRef.current > 0) {
          vyRef.current -= 17.5 * subDt;
          airOffsetRef.current += vyRef.current * subDt;
          if (airOffsetRef.current <= 0) {
            airOffsetRef.current = 0;
            vyRef.current = 0;
            landTimerRef.current = 0.28;
            onHoofStep?.(0.95);
          }
        }

        const currentSurf = samplePlanetSurface(dir.x, dir.y, dir.z);
        const stepAng = (speedRef.current * subDt) / Math.max(100, currentSurf.radius);
        _nextDirTmp.copy(dir).addScaledVector(fwd, stepAng).normalize();

        const activeObs = refreshSphericalObstacleCache(dir, macroObstacles, localObsCacheRef.current, 145);
        const obsRes = resolveSphericalObstacles(_nextDirTmp, activeObs, airOffsetRef.current, 0);
        if (obsRes.jumpableNearby) jumpableNearby = true;
        if (obsRes.collided) speedRef.current *= 0.68;

        const nextSurf = samplePlanetSurface(_nextDirTmp.x, _nextDirTmp.y, _nextDirTmp.z);
        samplePlanetNormal(_nextDirTmp.x, _nextDirTmp.y, _nextDirTmp.z, _slopeNorm);
        _moveDirTmp.copy(fwd).multiplyScalar(speedRef.current >= 0 ? 1 : -1);

        const comps = compoundsRef?.current ?? [];
        const curCompRad = compoundFloorRadiusRef.current ?? currentSurf.radius;
        const stepCompRes = comps.length > 0
          ? resolveCompoundMovement({
              dir: _nextDirTmp,
              currentWorldRadius: curCompRad,
              actorRadiusM: 0.9,
              isHorse: true,
              compounds: comps,
              gateStates: gateStatesRef?.current ?? {},
            })
          : null;

        if (stepCompRes?.horseBlockedByNarrow) {
          speedRef.current *= 0.28;
          const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
          if (nowMs - lastNarrowNoticeRef.current > 2400) {
            lastNarrowNoticeRef.current = nowMs;
            onHorseBlockedNarrow?.();
          }
        } else if (stepCompRes?.collided) {
          speedRef.current *= 0.65;
        }

        if (stepCompRes?.overrideWorldRadius !== null && stepCompRes?.overrideWorldRadius !== undefined) {
          compoundFloorRadiusRef.current = stepCompRes.overrideWorldRadius;
          distanceTraveledRef.current += dir.distanceTo(_nextDirTmp) * currentSurf.radius;
          dir.copy(_nextDirTmp);
          fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
        } else {
          compoundFloorRadiusRef.current = null;
          if (nextSurf.height < PLANET_MIN_WADE_HEIGHT) {
            fwd.applyAxisAngle(dir, (turnIn >= 0 ? 1 : -1) * 0.25 * subDt * 12).normalize();
            speedRef.current *= 0.45;
          } else if (
            isSustainedSphericalCliff(dir, _moveDirTmp, currentSurf.height, _nextDirTmp, _slopeNorm, MAX_CLIMB_SLOPE_DEG, 1.12)
          ) {
            _slideTmp.crossVectors(dir, _slopeNorm);
            if (_slideTmp.lengthSq() > 1e-6) {
              _slideTmp.normalize();
              if (_slideTmp.dot(_moveDirTmp) < 0) _slideTmp.negate();
              const slideAng = (Math.abs(speedRef.current) * 0.45 * subDt) / Math.max(100, currentSurf.radius);
              _nextDirTmp.copy(dir).addScaledVector(_slideTmp, slideAng).normalize();
              const slideSurf = samplePlanetSurface(_nextDirTmp.x, _nextDirTmp.y, _nextDirTmp.z);
              samplePlanetNormal(_nextDirTmp.x, _nextDirTmp.y, _nextDirTmp.z, _stepNorm);
              const slideSlope =
                (Math.acos(THREE.MathUtils.clamp(_nextDirTmp.dot(_stepNorm), -1, 1)) * 180) / Math.PI;
              if (slideSurf.height >= PLANET_MIN_WADE_HEIGHT && slideSlope <= stepSlopeDeg + 1.5) {
                distanceTraveledRef.current += dir.distanceTo(_nextDirTmp) * currentSurf.radius;
                dir.copy(_nextDirTmp);
                fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
              }
            }
            speedRef.current *= 0.72;
          } else {
            distanceTraveledRef.current += dir.distanceTo(_nextDirTmp) * currentSurf.radius;
            dir.copy(_nextDirTmp);
            fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
          }
        }
      }

      // Gait selection
      const signedSpeed = speedRef.current;
      const absSpeed = Math.abs(signedSpeed);
      if (airOffsetRef.current > 0.04) {
        effectiveGait = 'Jump';
        movementState = 'Jump';
      } else if (landTimerRef.current > 0) {
        effectiveGait = 'Land';
        movementState = 'Land';
      } else if (brakingRef.current && signedSpeed > 0.35) {
        effectiveGait = 'Stop';
        movementState = 'Brake';
        clipTimeScale = THREE.MathUtils.clamp(signedSpeed / 5.5, 0.85, 1.35);
      } else if (stopTimerRef.current > 0 && absSpeed < 1.8 && absSpeed > 0.15 && forwardIn >= -0.05) {
        effectiveGait = 'Stop';
        movementState = 'Brake';
        clipTimeScale = 0.95;
      } else if (signedSpeed < -0.22) {
        effectiveGait = 'Walk';
        movementState = 'Reverse';
        clipTimeScale = -THREE.MathUtils.clamp(absSpeed / 2.5, 0.6, 1.0);
      } else if (absSpeed < 0.25) {
        if (turnIn > 0.12) {
          effectiveGait = 'TurnLeft';
          movementState = 'TurnLeft';
        } else if (turnIn < -0.12) {
          effectiveGait = 'TurnRight';
          movementState = 'TurnRight';
        } else {
          effectiveGait = 'Idle';
          movementState = 'Idle';
        }
      } else {
        let targetCyclic = cyclicGaitRef.current;
        if (targetCyclic === 'Gallop') {
          if (absSpeed < 7.4) targetCyclic = absSpeed < 3.5 ? 'Walk' : 'Trot';
        } else if (targetCyclic === 'Trot') {
          if (absSpeed >= 8.3) targetCyclic = 'Gallop';
          else if (absSpeed < 3.5) targetCyclic = 'Walk';
        } else {
          if (absSpeed >= 8.3) targetCyclic = 'Gallop';
          else if (absSpeed >= 4.2) targetCyclic = 'Trot';
        }
        cyclicGaitRef.current = targetCyclic;
        effectiveGait = targetCyclic;
        if (targetCyclic === 'Gallop') {
          movementState = sprintBoostRef.current > 0.45 && absSpeed >= 11.4 ? 'Sprint' : 'Gallop';
          clipTimeScale = THREE.MathUtils.clamp(absSpeed / HORSE_SPEED_TIERS.GALLOP, 0.82, 1.24);
        } else if (targetCyclic === 'Trot') {
          movementState = 'Trot';
          clipTimeScale = THREE.MathUtils.clamp(absSpeed / HORSE_SPEED_TIERS.TROT, 0.72, 1.22);
        } else {
          movementState = 'Walk';
          clipTimeScale = THREE.MathUtils.clamp(absSpeed / HORSE_SPEED_TIERS.WALK, 0.65, 1.26);
        }
      }
    } else if (exploreMode && !mounted && playerStateRef) {
      // === B. DISMOUNTED HORSE COMPANION: WHISTLE FOLLOW + AUTONOMOUS BEHAVIOR ===
      turnSmoothRef.current = 0;
      bankRollRef.current = THREE.MathUtils.lerp(bankRollRef.current, 0, Math.min(1, frameDt * 8));
      staminaRef.current = Math.min(1, staminaRef.current + frameDt * 0.34);
      if (sprintExhaustedRef.current && staminaRef.current >= 0.42) sprintExhaustedRef.current = false;

      if (followActiveRef.current) {
        const pDir = playerStateRef.current.dir;
        const pFwd = playerStateRef.current.forwardTangent;
        _playerRightTmp.crossVectors(pFwd, pDir).normalize();
        // Aim beside the explorer's right shoulder (so arriving horse stands gracefully beside you, never blocking the follow camera behind your back)
        _followGoalDir
          .copy(pDir)
          .addScaledVector(_playerRightTmp, 2.15 / PLANET_SEA_RADIUS)
          .addScaledVector(pFwd, 0.75 / PLANET_SEA_RADIUS)
          .normalize();
        if (samplePlanetSurface(_followGoalDir.x, _followGoalDir.y, _followGoalDir.z).height < PLANET_MIN_WADE_HEIGHT) {
          _followGoalDir
            .copy(pDir)
            .addScaledVector(_playerRightTmp, -2.15 / PLANET_SEA_RADIUS)
            .addScaledVector(pFwd, 0.75 / PLANET_SEA_RADIUS)
            .normalize();
        }
        if (samplePlanetSurface(_followGoalDir.x, _followGoalDir.y, _followGoalDir.z).height < PLANET_MIN_WADE_HEIGHT) {
          _followGoalDir.copy(pDir);
        }

        const dPlayer = dir.distanceTo(pDir) * PLANET_SEA_RADIUS;
        const dGoal = dir.distanceTo(_followGoalDir) * PLANET_SEA_RADIUS;
        followElapsedRef.current += frameDt;
        stuckCheckTimerRef.current += frameDt;
        if (detourTimerRef.current > 0) detourTimerRef.current = Math.max(0, detourTimerRef.current - frameDt);

        if (dGoal <= 1.25 || dPlayer <= 2.35) {
          followActiveRef.current = false;
          speedRef.current = 0;
          onHorseVoiceCue?.('nicker');
          onCompanionEvent?.('Steed arrived beside you');
        } else if (followElapsedRef.current > 24 || stuckStrikesRef.current >= 5) {
          followActiveRef.current = false;
          speedRef.current = 0;
          onCompanionEvent?.('Steed halted cleanly along clear shore/cliff');
        } else {
          const substeps = Math.max(1, Math.ceil(frameDt / 0.035));
          const subDt = frameDt / substeps;
          const activeObs = refreshSphericalObstacleCache(dir, macroObstacles, localObsCacheRef.current, 145);

          if (stuckCheckTimerRef.current >= 0.65) {
            const progress = stuckLastDistRef.current - dGoal;
            stuckLastDistRef.current = dGoal;
            stuckCheckTimerRef.current = 0;
            if (progress < 0.35 && dGoal > 2.2) {
              stuckStrikesRef.current += 1;
              detourSignRef.current *= -1;
              detourTimerRef.current = 1.55;
            } else if (progress > 1.2) {
              stuckStrikesRef.current = 0;
            }
          }

          for (let step = 0; step < substeps; step++) {
            _toTarget.copy(_followGoalDir).sub(dir);
            _toTarget.addScaledVector(dir, -_toTarget.dot(dir));
            if (_toTarget.lengthSq() > 1e-9) _toTarget.normalize();
            else _toTarget.copy(fwd);

            if (detourTimerRef.current > 0) {
              _toTarget.applyAxisAngle(dir, detourSignRef.current * 1.15).normalize();
            }

            // Proactive forward obstacle lookahead repulsion
            _lookAheadPos.copy(dir).addScaledVector(_toTarget, 3.6 / PLANET_SEA_RADIUS).normalize();
            for (let i = 0; i < activeObs.length; i++) {
              const obs = activeObs[i];
              const guardR = obs.arcRadius + 1.4 / PLANET_SEA_RADIUS;
              if (_lookAheadPos.distanceTo(obs.dir) < guardR) {
                _avoidRepel.copy(_lookAheadPos).sub(obs.dir);
                _avoidRepel.addScaledVector(dir, -_avoidRepel.dot(dir));
                if (_avoidRepel.lengthSq() > 1e-9) {
                  _avoidRepel.normalize();
                  _toTarget.lerp(_avoidRepel, 0.72).addScaledVector(dir, -_toTarget.dot(dir)).normalize();
                }
              }
            }

            const yawDiff = Math.atan2(
              _basisX.copy(dir).cross(fwd).dot(_toTarget),
              THREE.MathUtils.clamp(fwd.dot(_toTarget), -1, 1)
            );
            const turnStep = THREE.MathUtils.clamp(yawDiff, -2.5 * subDt, 2.5 * subDt);
            fwd.applyAxisAngle(dir, turnStep).normalize();

            const targetFollowSpeed = dGoal > 7.5 ? 5.9 : dGoal > 3.2 ? 3.2 : 1.9;
            const alignScale = THREE.MathUtils.clamp(Math.cos(yawDiff * 0.7), 0.25, 1.0);
            speedRef.current = THREE.MathUtils.lerp(
              speedRef.current,
              targetFollowSpeed * alignScale * surfaceTuning.speedMult,
              Math.min(1, subDt * 4.8)
            );

            const curSurf = samplePlanetSurface(dir.x, dir.y, dir.z);
            const stepAng = (speedRef.current * subDt) / Math.max(100, curSurf.radius);
            _nextDirTmp.copy(dir).addScaledVector(fwd, stepAng).normalize();

            const obsRes = resolveSphericalObstacles(_nextDirTmp, activeObs, 0, 0.25);
            if (obsRes.collided) {
              speedRef.current *= 0.65;
            }

            const nextSurf = samplePlanetSurface(_nextDirTmp.x, _nextDirTmp.y, _nextDirTmp.z);
            samplePlanetNormal(_nextDirTmp.x, _nextDirTmp.y, _nextDirTmp.z, _slopeNorm);

            const compsF = compoundsRef?.current ?? [];
            const curCompRadF = compoundFloorRadiusRef.current ?? curSurf.radius;
            const followCompRes = compsF.length > 0
              ? resolveCompoundMovement({
                  dir: _nextDirTmp,
                  currentWorldRadius: curCompRadF,
                  actorRadiusM: 0.9,
                  isHorse: true,
                  compounds: compsF,
                  gateStates: gateStatesRef?.current ?? {},
                })
              : null;

            if (followCompRes?.horseBlockedByNarrow) {
              speedRef.current = 0;
              followActiveRef.current = false;
              onCompanionEvent?.('Steed waits safely outside narrow passage');
              break;
            }
            if (followCompRes?.collided) {
              speedRef.current *= 0.5;
              detourTimerRef.current = Math.max(detourTimerRef.current, 0.75);
            }

            if (followCompRes?.overrideWorldRadius !== null && followCompRes?.overrideWorldRadius !== undefined) {
              compoundFloorRadiusRef.current = followCompRes.overrideWorldRadius;
              distanceTraveledRef.current += dir.distanceTo(_nextDirTmp) * curSurf.radius;
              dir.copy(_nextDirTmp);
              fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
            } else {
              compoundFloorRadiusRef.current = null;
              if (nextSurf.height < PLANET_MIN_WADE_HEIGHT) {
                fwd.applyAxisAngle(dir, detourSignRef.current * 0.9 * subDt * 6).normalize();
                speedRef.current *= 0.45;
                detourTimerRef.current = Math.max(detourTimerRef.current, 0.9);
              } else if (
                isSustainedSphericalCliff(dir, fwd, curSurf.height, _nextDirTmp, _slopeNorm, MAX_CLIMB_SLOPE_DEG, 1.12)
              ) {
                _slideTmp.crossVectors(dir, _slopeNorm).normalize();
                if (_slideTmp.dot(fwd) < 0) _slideTmp.negate();
                _nextDirTmp.copy(dir).addScaledVector(_slideTmp, (2.2 * subDt) / Math.max(100, curSurf.radius)).normalize();
                const ss = samplePlanetSurface(_nextDirTmp.x, _nextDirTmp.y, _nextDirTmp.z);
                if (ss.height >= PLANET_MIN_WADE_HEIGHT) {
                  distanceTraveledRef.current += dir.distanceTo(_nextDirTmp) * curSurf.radius;
                  dir.copy(_nextDirTmp);
                  fwd.lerp(_slideTmp, 0.35).addScaledVector(dir, -fwd.dot(dir)).normalize();
                }
                detourTimerRef.current = Math.max(detourTimerRef.current, 0.85);
                speedRef.current *= 0.65;
              } else {
                distanceTraveledRef.current += dir.distanceTo(_nextDirTmp) * curSurf.radius;
                dir.copy(_nextDirTmp);
                fwd.addScaledVector(dir, -fwd.dot(dir)).normalize();
              }
            }
          }

          const fs = Math.abs(speedRef.current);
          if (fs >= 4.0) {
            effectiveGait = 'Trot';
            movementState = 'Trot';
            clipTimeScale = THREE.MathUtils.clamp(fs / HORSE_SPEED_TIERS.TROT, 0.78, 1.18);
          } else if (fs >= 0.3) {
            effectiveGait = 'Walk';
            movementState = 'Walk';
            clipTimeScale = THREE.MathUtils.clamp(fs / HORSE_SPEED_TIERS.WALK, 0.68, 1.15);
          } else {
            effectiveGait = 'Idle';
            movementState = 'Idle';
          }
        }
      } else {
        speedRef.current = THREE.MathUtils.lerp(speedRef.current, 0, Math.min(1, frameDt * 8));
        effectiveGait = 'Idle';
        movementState = 'Idle';
      }
    } else {
      effectiveGait = manualGait;
      movementState = manualGait === 'Stop' ? 'Brake' : (manualGait as HorseMovementState);
      if (manualGait === 'Walk') clipTimeScale = 0.9;
      else if (manualGait === 'Trot') clipTimeScale = 1.05;
      else if (manualGait === 'Gallop') clipTimeScale = 1.15;
    }

    // Autonomous Idle Habit & Care Poses (Graze / Drink / Rest / Wildlife Awareness / Treat / Groom)
    const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
    if (careTimerRef.current > 0) {
      careTimerRef.current = Math.max(0, careTimerRef.current - frameDt);
      if (careTimerRef.current <= 0) {
        habitRef.current = 'idle';
      }
    } else if (exploreMode && effectiveGait === 'Idle' && Math.abs(speedRef.current) < 0.15) {
      idleWaitTimerRef.current += frameDt;
      const idleThreshold = mounted ? 3.8 : 1.0;
      if (idleWaitTimerRef.current >= idleThreshold) {
        habitTimerRef.current -= frameDt;
        if (habitTimerRef.current <= 0) {
          const nearWater = surf.height < 1.25 || surf.frozenLakeMask > 0.45;
          const nearWild = Boolean(nearestWildlifeDirRef?.current);
          if (nearWater && habitRef.current !== 'drink') {
            habitRef.current = 'drink';
            habitTimerRef.current = 5.8;
            onHorseVoiceCue?.('drink');
          } else if (nearWild && habitRef.current === 'idle') {
            habitRef.current = 'awareness';
            habitTimerRef.current = 4.6;
          } else if (habitRef.current === 'idle' && (surf.biomes.forest > 0.25 || surf.oasisBowl > 0.25 || surf.height > 1.0)) {
            habitRef.current = surf.biomes.desert > 0.6 && surf.oasisBowl < 0.2 ? 'rest' : 'graze';
            habitTimerRef.current = 6.5;
          } else if (habitRef.current === 'graze' || habitRef.current === 'drink') {
            habitRef.current = 'rest';
            habitTimerRef.current = 5.0;
          } else {
            habitRef.current = 'idle';
            habitTimerRef.current = 4.2;
          }
        }
      }
    } else {
      idleWaitTimerRef.current = 0;
      habitRef.current = 'idle';
    }

    if (Object.keys(actionsRef.current).length > 0) {
      switchHorseClip(actionsRef.current, currentClipRef, effectiveGait, clipTimeScale);
    }

    // Float64 world position & Global Shared Floating Origin
    samplePlanetNormal(dir.x, dir.y, dir.z, _slopeNorm);
    const compsFinal = compoundsRef?.current ?? [];
    const curCompRadFinal = compoundFloorRadiusRef.current ?? surf.radius;
    const compFinal = compsFinal.length > 0
      ? resolveCompoundMovement({
          dir,
          currentWorldRadius: curCompRadFinal,
          actorRadiusM: 0.9,
          isHorse: true,
          compounds: compsFinal,
          gateStates: gateStatesRef?.current ?? {},
        })
      : null;

    const effectiveRadius = compFinal?.overrideWorldRadius ?? surf.radius;
    compoundFloorRadiusRef.current = compFinal?.overrideWorldRadius ?? null;
    _targetPos64.copy(dir).multiplyScalar(effectiveRadius + airOffsetRef.current);

    if (orbitGlobe) {
      renderOriginRef.current.set(0, 0, 0);
    } else if (!exploreMode || mounted) {
      // Horse drives shared floating origin when mounted or in overview mode
      renderOriginRef.current.copy(_targetPos64);
    }
    const origin = renderOriginRef.current;
    group.position.set(_targetPos64.x - origin.x, _targetPos64.y - origin.y, _targetPos64.z - origin.z);

    // Slope conformance + jump arc pitch + turn lean
    const airPitchFactor = airOffsetRef.current > 0.04 ? 0.14 : 0.68;
    _basisY.copy(dir).lerp(_slopeNorm, airPitchFactor).normalize();
    _basisZ.copy(fwd).addScaledVector(_basisY, -fwd.dot(_basisY)).normalize();
    _basisX.crossVectors(_basisY, _basisZ).normalize();
    _basisZ.crossVectors(_basisX, _basisY).normalize();
    _mat.makeBasis(_basisX, _basisY, _basisZ);
    _targetQuat.setFromRotationMatrix(_mat);

    if (airOffsetRef.current > 0.04) {
      const airPitch = THREE.MathUtils.clamp(-vyRef.current * 0.032, -0.22, 0.2);
      _bankQuat.setFromAxisAngle(_basisX, airPitch);
      _targetQuat.premultiply(_bankQuat);
    }
    if (Math.abs(bankRollRef.current) > 0.002) {
      _bankQuat.setFromAxisAngle(_basisZ, bankRollRef.current);
      _targetQuat.premultiply(_bankQuat);
    }
    group.quaternion.slerp(_targetQuat, Math.min(1, frameDt * 13));

    // Safe procedural Neck / Head / Tail layering (verified downward pitch sign = +1)
    const nowSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
    let desiredPitch = 0;
    let desiredYaw = 0;
    let extraTail = 0;
    const hNow = habitRef.current;
    if (hNow === 'graze' || hNow === 'eat_treat') {
      desiredPitch = 0.56 + 0.07 * Math.sin(nowSec * 3.6);
      extraTail = 0.3;
    } else if (hNow === 'drink') {
      desiredPitch = 0.52 + 0.04 * Math.sin(nowSec * 2.1);
    } else if (hNow === 'rest') {
      desiredPitch = 0.22;
    } else if (hNow === 'groomed') {
      desiredPitch = -0.06;
      desiredYaw = 0.16 * Math.sin(nowSec * 1.9);
      extraTail = 0.55;
    } else if (hNow === 'awareness' && nearestWildlifeDirRef?.current) {
      _toWild.copy(nearestWildlifeDirRef.current).sub(dir);
      _toWild.addScaledVector(dir, -_toWild.dot(dir));
      if (_toWild.lengthSq() > 1e-10) {
        _toWild.normalize();
        desiredPitch = -0.08;
        desiredYaw = THREE.MathUtils.clamp(_basisX.dot(_toWild) * 0.45, -0.34, 0.34);
        extraTail = 0.4;
      }
    } else if (movementState === 'Sprint') {
      desiredPitch = 0.08;
      extraTail = 0.7;
    } else if (brakingRef.current) {
      desiredPitch = -0.07;
      extraTail = 0.7;
    }

    habitPitchSmoothRef.current = THREE.MathUtils.lerp(habitPitchSmoothRef.current, desiredPitch, Math.min(1, frameDt * 3.5));
    habitYawSmoothRef.current = THREE.MathUtils.lerp(habitYawSmoothRef.current, desiredYaw, Math.min(1, frameDt * 4.0));

    if (mixerRef.current) {
      mixerRef.current.update(exploreMode ? Math.min(rawDelta, 0.12) : frameDt);
    }
    applyHorseMicroMotion(
      tailTipRef.current,
      headRef.current,
      effectiveGait,
      exploreMode ? Math.min(1, Math.abs(speedRef.current) / HORSE_SPEED_TIERS.SPRINT) : 0.25,
      {
        turnLean: exploreMode && mounted ? turnSmoothRef.current : 0,
        neckBone: neckRef.current,
        headPitchBias: habitPitchSmoothRef.current,
        headYawBias: habitYawSmoothRef.current,
        tailExcitement: extraTail,
      }
    );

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
    live.worldPos.copy(_targetPos64);
    live.forwardTangent.copy(fwd);
    live.speed = exploreMode ? Math.abs(speedRef.current) : 0;
    live.airOffset = airOffsetRef.current;
    live.distanceTraveledM = distanceTraveledRef.current;
    live.activeGait = effectiveGait;
    live.movementState = movementState;
    live.surfaceKind =
      compFinal?.roomId && compFinal.roomId !== 'royal_gardens'
        ? 'stone'
        : surfaceTuning.kind;
    live.slopeDeg = +currentSlopeDeg.toFixed(1);
    live.stamina = +staminaRef.current.toFixed(2);
    live.sprintExhausted = sprintExhaustedRef.current;
    live.isBraking = brakingRef.current;
    live.isReversing = movementState === 'Reverse';
    live.isSkidding = skiddingRef.current;
    live.mounted = mounted;
    live.horseHabit = habitRef.current;
    live.horseFollowActive = followActiveRef.current;
    live.bondAffinity = +bondAffinityRef.current.toFixed(2);
    live.treatCount = treatCountRef.current;
    live.groomCount = groomCountRef.current;
    live.activeRegion = getPlanetRegionAtDir(dir);
    live.jumpableNearby = jumpableNearby;
    live.roomId = compFinal?.roomId ?? null;
    live.roomName = compFinal?.roomName ?? null;
    live.isInterior = compFinal?.isInterior ?? false;
    live.ceilingRelY = compFinal?.ceilingRelY ?? null;
    live.compoundBaseRadius = matchedBaseRadius;
    live.nearbyInteractable = compFinal?.nearbyInteractable ?? null;

    if (onHoofStep && airOffsetRef.current <= 0.04) {
      if (effectiveGait === 'Walk' || effectiveGait === 'Trot' || effectiveGait === 'Gallop') {
        const baseCadence = effectiveGait === 'Gallop' ? 0.26 : effectiveGait === 'Trot' ? 0.36 : 0.54;
        const cadence = baseCadence / Math.max(0.6, Math.abs(clipTimeScale));
        hoofTimerRef.current += frameDt;
        if (hoofTimerRef.current >= cadence) {
          hoofTimerRef.current = 0;
          const intensity =
            movementState === 'Sprint' ? 1.0 : effectiveGait === 'Gallop' ? 0.88 : effectiveGait === 'Trot' ? 0.65 : 0.42;
          onHoofStep(intensity);
        }
      } else if (skiddingRef.current && Math.abs(speedRef.current) > 2.2) {
        skidTimerRef.current += frameDt;
        if (skidTimerRef.current >= 0.15) {
          skidTimerRef.current = 0;
          onHoofStep(0.95);
        }
      }
    }
  });

  // Restored 1.05 scale matching /universe RiggedWhiteHorse (~1.77m head, ~1.55m withers)
  return (
    <group ref={groupRef} scale={1.05}>
      {loadedScene && <primitive object={loadedScene} />}
    </group>
  );
};
