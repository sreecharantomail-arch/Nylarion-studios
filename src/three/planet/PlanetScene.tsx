import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Link } from 'react-router-dom';
import { CloudSun, Compass, Gamepad2, Globe2, Play, Sparkles, Trees, X } from 'lucide-react';
import { useStudioAudio } from '../../context/AudioContext';
import { useStudio } from '../../context/StudioContext';
import type { GraphicsQuality } from '../../types/studio';
import type { HoofSurfaceType } from '../AudioEngine';
import type { HorseGait } from '../chapters/chapterConfigs';
import { ExploreControlsOverlay } from '../forest/ExploreControlsOverlay';
import type { ExploreControlInput, HorseAssetReport, HorseLiveTransform } from '../RiggedWhiteHorse';
import { useExploreKeyboard } from '../useExploreKeyboard';
import {
  createInitialEnvControllerState,
  type PlanetEnvControllerState,
  type PlanetEnvironmentSnapshot,
  stepPlanetEnvironment,
  type TimeOfDayPreset,
  type WeatherKind,
} from './planetEnvironment';
import {
  findSafeDismountDir,
  generatePlanetMacroLayout,
  getPlanetRegionAtDir,
  LANDMARKS_GEO,
  PLANET_REGIONS,
  PLANET_SEA_RADIUS,
  type PlanetObstacle,
  type PlanetRegionId,
  refreshSphericalObstacleCache,
  samplePlanetSurface,
} from './planetMath';
import {
  type CastleInteractable,
  FORGOTTEN_KEEP_SPEC,
  ROYAL_CITADEL_SPEC,
} from './planetCastleData';
import {
  buildActivePlanetCompounds,
  compoundLocalToSphere,
  createInitialGateStates,
  resolveCompoundMovement,
  type GateOpenStateMap,
} from './planetCastlePhysics';
import { useCastlePbrMaterials } from '../castles/CastlePbrMaterials';
import { RoyalCitadelComplex } from './RoyalCitadelComplex';
import { ForgottenKeepComplex } from './ForgottenKeepComplex';
import { api } from '../../services/api';
import {
  getLandmarkChordRadius,
  getOrCreateExplorerProfileId,
  loadLocalDiscoveryIds,
  saveLocalDiscoveryIds,
  WORLD_DISCOVERY_LANDMARKS,
  type WorldDiscoveryLandmark,
} from './planetDiscovery';
import { DiscoveryMonumentsLayer } from './DiscoveryMonumentsLayer';
import { WorldAtlasModal } from './WorldAtlasModal';
import { MobileRotateOverlay } from '../../components/ui/MobileRotateOverlay';
import {
  tryLockLandscapeOrientation,
  useGameplayScrollAndZoomLock,
  useMobileOrientation,
} from '../../hooks/useMobileOrientation';
import { PLANET_QUALITY_PROFILES } from './planetQuality';
import { SkyPmremProbe } from '../SkyPmremSystem';
import { PlanetTerrainMesh } from './PlanetTerrainMesh';
import { SphericalOceanMesh } from './SphericalOceanMesh';
import { PlanetAtmosphere } from './PlanetAtmosphere';
import { PlanetPropInstances } from './PlanetPropInstances';
import {
  type HorseAutonomousHabit,
  SphericalHorseRig,
  type SphericalHorseLiveState,
} from './SphericalHorseRig';
import {
  type PlayerSpawnSeed,
  type SphericalPlayerLiveState,
  SphericalPlayerRig,
} from './SphericalPlayerRig';
import { PlanetWildlifeRig } from './PlanetWildlifeRig';
import type { WildlifeSnapshotSummary } from './planetWildlife';
import { SphericalTracksLayer, type TracksHandle } from './SphericalTracksLayer';

export type SphereCameraMode = 'follow' | 'closeup' | 'cinematic';

interface SphereCameraState {
  yawOffset: number;
  pitch: number;
  distance: number;
  lastDragMs: number;
  lastManualZoomMs: number;
}

const CAMERA_MODE_LABELS: Record<SphereCameraMode, string> = {
  follow: 'Follow',
  closeup: 'Close-Up',
  cinematic: 'Cinematic',
};

const CAMERA_PRESET_POSE: Record<SphereCameraMode, { distance: number; pitch: number; yawOffset: number }> = {
  follow: { distance: 7.4, pitch: 0.25, yawOffset: 0 },
  closeup: { distance: 3.9, pitch: 0.16, yawOffset: 0.44 },
  cinematic: { distance: 8.6, pitch: 0.16, yawOffset: 0.12 },
};

interface CameraSunRigProps {
  region: PlanetRegionId;
  orbitGlobe: boolean;
  exploreMode: boolean;
  mounted: boolean;
  explorerReady: boolean;
  cameraMode: SphereCameraMode;
  macroObstacles: PlanetObstacle[];
  quality: GraphicsQuality;
  timePreset: TimeOfDayPreset;
  weatherMode: WeatherKind;
  camStateRef: React.MutableRefObject<SphereCameraState>;
  liveStateRef: React.MutableRefObject<SphericalHorseLiveState>;
  playerStateRef: React.MutableRefObject<SphericalPlayerLiveState>;
  activeDirRef: React.MutableRefObject<THREE.Vector3>;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  sunDirWorldRef: React.MutableRefObject<THREE.Vector3>;
  keyLightRef: React.MutableRefObject<THREE.DirectionalLight | null>;
  fillLightRef: React.MutableRefObject<THREE.DirectionalLight | null>;
  ambientLightRef: React.MutableRefObject<THREE.AmbientLight | null>;
  hemiLightRef: React.MutableRefObject<THREE.HemisphereLight | null>;
  fogRef: React.MutableRefObject<THREE.FogExp2 | null>;
  envCtrlRef: React.MutableRefObject<PlanetEnvControllerState>;
  envSnapshotRef: React.MutableRefObject<PlanetEnvironmentSnapshot>;
  horseSpeedRef: React.MutableRefObject<number>;
  wildlifeSummaryRef: React.MutableRefObject<WildlifeSnapshotSummary | null>;
  tracksRef: React.MutableRefObject<TracksHandle | null>;
  gateStatesRef?: React.MutableRefObject<GateOpenStateMap>;
  discoveredCountRef?: React.MutableRefObject<{ found: number; ids: string[]; atlasOpen: boolean }>;
  onThunder: (intensity: number) => void;
  onEnvUiSync: (env: PlanetEnvironmentSnapshot, coastalProximity: number) => void;
  paused: boolean;
}

const _camUp = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _desiredPos64 = new THREE.Vector3();
const _desiredLook64 = new THREE.Vector3();
const _curLookRel = new THREE.Vector3();
const _desCamRel = new THREE.Vector3();
const _dirNorm = new THREE.Vector3();
const _lerpPt = new THREE.Vector3();
const _camHorseBase = new THREE.Vector3();
const _obsClosest = new THREE.Vector3();
const _blendActorPos = new THREE.Vector3();
const _blendActorDir = new THREE.Vector3();
const _blendActorFwd = new THREE.Vector3();

const PlanetCameraAndSunRig: React.FC<CameraSunRigProps> = ({
  region,
  orbitGlobe,
  exploreMode,
  mounted,
  explorerReady,
  cameraMode,
  macroObstacles,
  quality,
  timePreset,
  weatherMode,
  camStateRef,
  liveStateRef,
  playerStateRef,
  activeDirRef,
  renderOriginRef,
  camWorld64Ref,
  sunDirWorldRef,
  keyLightRef,
  fillLightRef,
  ambientLightRef,
  hemiLightRef,
  fogRef,
  envCtrlRef,
  envSnapshotRef,
  horseSpeedRef,
  wildlifeSummaryRef,
  tracksRef,
  gateStatesRef,
  discoveredCountRef,
  onThunder,
  onEnvUiSync,
  paused,
}) => {
  const { camera, gl, scene } = useThree();
  const initializedRef = useRef(false);
  const prevAirRef = useRef(0);
  const prevOrbitRef = useRef<boolean | null>(null);
  const prevRegionRef = useRef<PlanetRegionId | null>(null);
  const prevCameraModeRef = useRef<SphereCameraMode>(cameraMode);
  const prevMountedCamRef = useRef(mounted);
  const actorSwitchBlendRef = useRef(1);
  const actorFromPosRef = useRef(new THREE.Vector3());
  const actorFromDirRef = useRef(new THREE.Vector3(0, 1, 0));
  const actorFromFwdRef = useRef(new THREE.Vector3(0, 0, 1));
  const camTransitionTimerRef = useRef(0);
  const camPresetSetAtRef = useRef(0);
  const envElapsedRef = useRef(0);
  const uiSyncTimerRef = useRef(0.5);
  const pmremProbeRef = useRef<SkyPmremProbe | null>(null);
  const pmremCfgRef = useRef(PLANET_QUALITY_PROFILES[quality]);
  pmremCfgRef.current = PLANET_QUALITY_PROFILES[quality];

  useEffect(() => {
    const q = pmremCfgRef.current;
    const probe = new SkyPmremProbe(gl, {
      eqWidth: q.pmremEqWidth,
      eqHeight: q.pmremEqHeight,
      minUpdateIntervalSec: q.pmremMinIntervalSec,
      intensity: q.environmentIntensity,
    });
    pmremProbeRef.current = probe;
    return () => {
      probe.dispose(scene);
      pmremProbeRef.current = null;
    };
  }, [gl, scene]);

  useEffect(() => {
    const q = PLANET_QUALITY_PROFILES[quality];
    pmremProbeRef.current?.setConfig({
      eqWidth: q.pmremEqWidth,
      eqHeight: q.pmremEqHeight,
      minUpdateIntervalSec: q.pmremMinIntervalSec,
      intensity: q.environmentIntensity,
    });
  }, [quality]);

  useEffect(() => {
    if (prevCameraModeRef.current !== cameraMode) {
      prevCameraModeRef.current = cameraMode;
      camTransitionTimerRef.current = 0.72;
      camPresetSetAtRef.current = Date.now();
    }
  }, [cameraMode]);

  // Maintain dual camera frustums so surface pixels near 0.35m and orbit globe at 25.5km both have clean depth precision
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (prevOrbitRef.current !== orbitGlobe) {
      prevOrbitRef.current = orbitGlobe;
      cam.near = orbitGlobe ? 250 : 0.35;
      cam.far = orbitGlobe ? 95000 : 9500;
      cam.updateProjectionMatrix();
    }

    const cfg = PLANET_REGIONS[region];
    const regionChanged = prevRegionRef.current !== region;
    prevRegionRef.current = region;

    if (orbitGlobe) {
      renderOriginRef.current.set(0, 0, 0);
      const orbitPos = new THREE.Vector3(...cfg.dir).normalize().multiplyScalar(25500);
      camera.position.copy(orbitPos);
      camWorld64Ref.current.copy(orbitPos);
      camera.up.set(0, 1, 0);
      _curLookRel.set(0, 0, 0);
      camera.lookAt(0, 0, 0);
      const sd = new THREE.Vector3(0.55, 0.45, 0.70).normalize();
      sunDirWorldRef.current.copy(sd);
      if (keyLightRef.current) keyLightRef.current.position.copy(sd).multiplyScalar(32000);
      if (fillLightRef.current) fillLightRef.current.position.copy(sd).multiplyScalar(-24000);
      return;
    }

    const d = new THREE.Vector3(...cfg.dir).normalize();
    const f = new THREE.Vector3(...cfg.horseForwardHint);
    f.addScaledVector(d, -f.dot(d)).normalize();
    const surf = samplePlanetSurface(d.x, d.y, d.z);
    const horsePos64 = d.clone().multiplyScalar(surf.radius);
    renderOriginRef.current.copy(horsePos64);

    if (regionChanged || !initializedRef.current) {
      const dist = cfg.defaultOrbitDistance;
      camStateRef.current.distance = dist;
      camStateRef.current.yawOffset = 0;
      camStateRef.current.pitch = 0.28;
    }

    const dist = camStateRef.current.distance;
    const leadScale = THREE.MathUtils.smoothstep(dist, 3.2, 9.5);
    const camPos64 = horsePos64
      .clone()
      .addScaledVector(f, -dist * 0.92)
      .addScaledVector(d, dist * 0.44);
    const lookPos64 = horsePos64
      .clone()
      .addScaledVector(d, 1.35)
      .addScaledVector(f, 2.8 * leadScale);

    camWorld64Ref.current.copy(camPos64);
    camera.up.copy(d);
    camera.position.copy(camPos64).sub(horsePos64);
    _curLookRel.copy(lookPos64).sub(horsePos64);
    camera.lookAt(_curLookRel);
    initializedRef.current = true;
  }, [region, orbitGlobe, camera, camStateRef, renderOriginRef, camWorld64Ref, sunDirWorldRef, keyLightRef, fillLightRef]);

  useEffect(() => {
    uiSyncTimerRef.current = 1.0;
  }, [region, orbitGlobe, timePreset, weatherMode]);

  useEffect(() => {
    const light = keyLightRef.current;
    if (light?.shadow?.map) {
      light.shadow.map.dispose();
      light.shadow.map = null;
    }
  }, [quality, orbitGlobe, keyLightRef]);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const dt = Math.min(rawDelta, 0.08);
    envElapsedRef.current += dt;
    const origin = renderOriginRef.current;
    const live = liveStateRef.current;
    const playerLive = playerStateRef.current;
    const onFoot = exploreMode && !mounted && !orbitGlobe;

    if (prevMountedCamRef.current !== mounted) {
      const wasMounted = prevMountedCamRef.current;
      prevMountedCamRef.current = mounted;
      actorFromPosRef.current.copy(wasMounted ? live.worldPos : playerLive.worldPos);
      actorFromDirRef.current.copy(wasMounted ? live.dir : playerLive.dir);
      actorFromFwdRef.current.copy(wasMounted ? live.forwardTangent : playerLive.forwardTangent);
      actorSwitchBlendRef.current = 0;
    }
    if (actorSwitchBlendRef.current < 1) {
      actorSwitchBlendRef.current = Math.min(1, actorSwitchBlendRef.current + dt / 0.55);
    }

    const focusDir = onFoot ? playerLive.dir : live.dir;
    const focusWorldPos = onFoot ? playerLive.worldPos : live.worldPos;
    const focusFwd = onFoot ? playerLive.forwardTangent : live.forwardTangent;
    const focusSpeed = onFoot ? playerLive.speed : live.speed;
    const focusAir = onFoot ? playerLive.airOffset : live.airOffset;
    const focusRegion = onFoot ? playerLive.activeRegion : live.activeRegion;

    activeDirRef.current.copy(focusDir);
    horseSpeedRef.current = focusSpeed;

    if (!orbitGlobe && mounted && prevAirRef.current > 0.12 && live.airOffset <= 0.02) {
      const surfLand = samplePlanetSurface(live.dir.x, live.dir.y, live.dir.z);
      if (surfLand.height < 0.3) {
        tracksRef.current?.emitWaterSplash(live.dir, live.dir, 7);
      } else {
        const kind =
          surfLand.biomes.frozen > 0.45
            ? 'snow'
            : surfLand.biomes.desert > 0.45 || surfLand.biomes.beachSand > 0.4
              ? 'sand'
              : 'mud';
        const rx = live.forwardTangent.y * live.dir.z - live.forwardTangent.z * live.dir.y;
        const ry = live.forwardTangent.z * live.dir.x - live.forwardTangent.x * live.dir.z;
        const rz = live.forwardTangent.x * live.dir.y - live.forwardTangent.y * live.dir.x;
        const rLen = Math.hypot(rx, ry, rz) || 1;
        const step = 0.22 / PLANET_SEA_RADIUS;
        for (const sgn of [-1, 1]) {
          _dirNorm
            .set(
              live.dir.x + (rx / rLen) * sgn * step,
              live.dir.y + (ry / rLen) * sgn * step,
              live.dir.z + (rz / rLen) * sgn * step
            )
            .normalize();
          tracksRef.current?.emitPrint(_dirNorm, live.forwardTangent, live.dir, kind, 0.44, true);
        }
      }
    }
    prevAirRef.current = mounted ? live.airOffset : 0;

    if (orbitGlobe) {
      camera.up.set(0, 1, 0);
      camWorld64Ref.current.copy(camera.position);
      const persp = camera as THREE.PerspectiveCamera;
      if (Math.abs(persp.fov - 48) > 0.05) {
        persp.fov = THREE.MathUtils.lerp(persp.fov, 48, Math.min(1, dt * 6));
        persp.updateProjectionMatrix();
      }
    } else {
      const camState = camStateRef.current;

      // Smoothly interpolate toward selected camera preset Pose unless player takes manual wheel/drag control
      if (
        camTransitionTimerRef.current > 0 &&
        camState.lastManualZoomMs <= camPresetSetAtRef.current
      ) {
        camTransitionTimerRef.current = Math.max(0, camTransitionTimerRef.current - dt);
        const pose = CAMERA_PRESET_POSE[cameraMode];
        const targetDist =
          onFoot && cameraMode === 'follow' ? 4.9 : pose.distance;
        const tEase = Math.min(1, dt * 7.5);
        camState.distance = THREE.MathUtils.lerp(camState.distance, targetDist, tEase);
        camState.pitch = THREE.MathUtils.lerp(camState.pitch, pose.pitch, tEase);
        if (camState.lastDragMs <= camPresetSetAtRef.current) {
          camState.yawOffset = THREE.MathUtils.lerp(camState.yawOffset, pose.yawOffset, tEase);
        }
      } else {
        camTransitionTimerRef.current = 0;
      }

      // Gently re-align camera behind moving traveler after mouse-drag inactivity (skip close-up profile)
      if (
        exploreMode &&
        cameraMode !== 'closeup' &&
        Math.abs(focusSpeed) > 1.4 &&
        Date.now() - camState.lastDragMs > 2600
      ) {
        const targetYawOff = cameraMode === 'cinematic' ? 0.12 : 0;
        let diff = targetYawOff - camState.yawOffset;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        camState.yawOffset += diff * Math.min(1, dt * 1.45);
      }

      const blendT = THREE.MathUtils.smoothstep(actorSwitchBlendRef.current, 0, 1);
      if (blendT < 0.999) {
        _blendActorPos.lerpVectors(actorFromPosRef.current, focusWorldPos, blendT);
        _blendActorDir.lerpVectors(actorFromDirRef.current, focusDir, blendT).normalize();
        _blendActorFwd.lerpVectors(actorFromFwdRef.current, focusFwd, blendT);
      } else {
        _blendActorPos.copy(focusWorldPos);
        _blendActorDir.copy(focusDir);
        _blendActorFwd.copy(focusFwd);
      }

      _camUp.copy(_blendActorDir).normalize();
      _camFwd.copy(_blendActorFwd).addScaledVector(_camUp, -_blendActorFwd.dot(_camUp)).normalize();
      _camRight.crossVectors(_camFwd, _camUp).normalize();

      const speedNorm = THREE.MathUtils.clamp(Math.abs(focusSpeed) / (onFoot ? 5.2 : 13.6), 0, 1);
      const isCin = cameraMode === 'cinematic' && exploreMode;
      const dynPitch = isCin ? Math.max(0.11, camState.pitch - speedNorm * 0.045) : camState.pitch;
      const activeRoomState = onFoot ? playerLive : live;
      const isRoomInterior = Boolean(activeRoomState.isInterior);
      const roomCeilRelY = activeRoomState.ceilingRelY;
      const rawDist = isCin ? camState.distance + speedNorm * (onFoot ? 0.45 : 0.85) : camState.distance;
      const dynDist = isRoomInterior
        ? Math.min(rawDist, roomCeilRelY !== null && roomCeilRelY < 6.2 ? 3.25 : 4.65)
        : rawDist;

      // Soften vertical tracking during jump arcs so the leap feels dynamic and horizon stays steady
      _camHorseBase
        .copy(_blendActorPos)
        .addScaledVector(_camUp, -focusAir * 0.45);

      const horiz = Math.cos(dynPitch) * dynDist;
      const vert = Math.sin(dynPitch) * dynDist;
      const sinY = Math.sin(camState.yawOffset);
      const cosY = Math.cos(camState.yawOffset);

      _desiredPos64
        .copy(_camHorseBase)
        .addScaledVector(_camFwd, -cosY * horiz)
        .addScaledVector(_camRight, sinY * horiz)
        .addScaledVector(_camUp, Math.max(0.82, vert + (cameraMode === 'closeup' ? 0.58 : onFoot ? 0.62 : 0.72)));

      if (isRoomInterior && roomCeilRelY !== null && activeRoomState.compoundBaseRadius) {
        // Indoor ceiling & floor safety clamp so camera stays cleanly inside chambers/stairwells/crypts
        const floorR = _blendActorPos.length();
        const maxCamR = activeRoomState.compoundBaseRadius + roomCeilRelY - 0.52;
        const curCamR = _desiredPos64.length();
        if (curCamR > maxCamR) {
          _dirNorm.copy(_desiredPos64).divideScalar(curCamR || 1);
          _desiredPos64.copy(_dirNorm).multiplyScalar(maxCamR);
        }
        const minCamR = floorR + 0.55;
        if (_desiredPos64.length() < minCamR) {
          _dirNorm.copy(_desiredPos64).divideScalar(_desiredPos64.length() || 1);
          _desiredPos64.copy(_dirNorm).multiplyScalar(minCamR);
        }
      } else {
        // 6-step terrain anti-clip ray along camera sightline across 10 km sphere
        for (const tCheck of [0.2, 0.36, 0.52, 0.68, 0.84, 1.0]) {
          _lerpPt.lerpVectors(_camHorseBase, _desiredPos64, tCheck);
          const len = _lerpPt.length() || 1;
          _dirNorm.copy(_lerpPt).divideScalar(len);
          const groundR =
            Math.max(
              PLANET_SEA_RADIUS,
              samplePlanetSurface(_dirNorm.x, _dirNorm.y, _dirNorm.z).radius
            ) + (tCheck > 0.82 ? 1.15 : 0.8);
          if (len < groundR) {
            if (tCheck > 0.82) {
              _desiredPos64.copy(_dirNorm).multiplyScalar(groundR);
            } else {
              _desiredPos64.addScaledVector(_camUp, groundR - len + 0.38);
            }
          }
        }
      }

      // Macro obstacle (castles/cliffs/towers) sightline collision lift outside interiors
      if (exploreMode && !isRoomInterior && macroObstacles.length > 0) {
        const obsCut = 28 / PLANET_SEA_RADIUS;
        _lerpPt.copy(_desiredPos64);
        const camLen = _lerpPt.length() || 1;
        _dirNorm.copy(_lerpPt).divideScalar(camLen);
        for (let i = 0; i < macroObstacles.length; i++) {
          const obs = macroObstacles[i];
          if (obs.dir.distanceTo(focusDir) > obsCut) continue;
          const segDx = _dirNorm.x - focusDir.x;
          const segDy = _dirNorm.y - focusDir.y;
          const segDz = _dirNorm.z - focusDir.z;
          const segLenSq = segDx * segDx + segDy * segDy + segDz * segDz || 1e-12;
          const tSeg = THREE.MathUtils.clamp(
            ((obs.dir.x - focusDir.x) * segDx +
              (obs.dir.y - focusDir.y) * segDy +
              (obs.dir.z - focusDir.z) * segDz) /
              segLenSq,
            0.25,
            1.0
          );
          _obsClosest
            .set(focusDir.x + segDx * tSeg, focusDir.y + segDy * tSeg, focusDir.z + segDz * tSeg)
            .normalize();
          if (_obsClosest.distanceTo(obs.dir) < obs.arcRadius * 0.9) {
            _desiredPos64.addScaledVector(_camUp, 2.2);
            _desiredPos64.lerp(_camHorseBase, 0.22);
            break;
          }
        }
      }

      // Close-up framing centers head/chest cleanly; Follow & Cinematic lead smoothly
      const leadScale =
        cameraMode === 'closeup'
          ? 0.08
          : THREE.MathUtils.smoothstep(dynDist, 3.2, 9.5);
      const lookVert = cameraMode === 'closeup' ? 1.28 : onFoot ? 1.18 + 0.14 * leadScale : 1.25 + 0.22 * leadScale;
      const lookFwdLead = exploreMode
        ? (onFoot ? (isCin ? 1.45 : 1.05) : isCin ? 3.1 : 2.3)
        : 2.9;
      _desiredLook64
        .copy(_camHorseBase)
        .addScaledVector(_camUp, lookVert)
        .addScaledVector(_camFwd, lookFwdLead * leadScale);

      _desCamRel.copy(_desiredPos64).sub(origin);
      const desLookRelX = _desiredLook64.x - origin.x;
      const desLookRelY = _desiredLook64.y - origin.y;
      const desLookRelZ = _desiredLook64.z - origin.z;

      const smooth = exploreMode ? Math.min(1, dt * (cameraMode === 'cinematic' ? 8.5 : 10.5)) : Math.min(1, dt * 7);
      camera.position.lerp(_desCamRel, smooth);
      _curLookRel.set(
        THREE.MathUtils.lerp(_curLookRel.x, desLookRelX, Math.min(1, dt * 11.5)),
        THREE.MathUtils.lerp(_curLookRel.y, desLookRelY, Math.min(1, dt * 11.5)),
        THREE.MathUtils.lerp(_curLookRel.z, desLookRelZ, Math.min(1, dt * 11.5))
      );
      camera.up.lerp(_camUp, Math.min(1, dt * 9)).normalize();
      camera.lookAt(_curLookRel);

      const persp = camera as THREE.PerspectiveCamera;
      const targetFov = cameraMode === 'cinematic' && exploreMode ? 48 + speedNorm * 8.0 : cameraMode === 'closeup' && exploreMode ? 43 : 48;
      if (Math.abs(persp.fov - targetFov) > 0.05) {
        persp.fov = THREE.MathUtils.lerp(persp.fov, targetFov, Math.min(1, dt * 5.2));
        persp.updateProjectionMatrix();
      }

      camWorld64Ref.current.copy(camera.position).add(origin);
    }

    // Advance spherical day/night astronomy, regional weather, wind & dynamic atmosphere
    const env = stepPlanetEnvironment(envCtrlRef.current, {
      dt,
      elapsedSec: envElapsedRef.current,
      riderDir: focusDir,
      region: focusRegion,
      orbitGlobe,
      timePreset,
      weatherMode,
    });
    envSnapshotRef.current = env;

    if (env.lightningTriggered) {
      onThunder(0.75 + env.stormIntensity * 0.25);
    }

    if (orbitGlobe) {
      sunDirWorldRef.current.copy(env.planetSunDir);
      if (keyLightRef.current) {
        keyLightRef.current.position.copy(env.planetSunDir).multiplyScalar(32000);
        keyLightRef.current.color.set('#fff4de');
        keyLightRef.current.intensity = 2.55;
      }
      if (fillLightRef.current) {
        fillLightRef.current.position.copy(env.planetSunDir).multiplyScalar(-24000);
        fillLightRef.current.color.set('#5a7ba8');
        fillLightRef.current.intensity = 0.42;
      }
      if (ambientLightRef.current) {
        ambientLightRef.current.color.set('#d2e2f8');
        ambientLightRef.current.intensity = 0.56;
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.intensity = 0.35;
      }
      if (fogRef.current) {
        fogRef.current.density = 0;
      }
    } else {
      const oceanSun = env.localSunElev > 0.05 ? env.planetSunDir : env.surfaceKeyDir;
      sunDirWorldRef.current.copy(oceanSun);

      if (keyLightRef.current) {
        keyLightRef.current.position.copy(env.surfaceKeyDir).multiplyScalar(4500);
        keyLightRef.current.color.copy(env.keyColor);
        keyLightRef.current.intensity = env.keyIntensity;
      }
      if (fillLightRef.current) {
        fillLightRef.current.position
          .copy(env.surfaceKeyDir)
          .multiplyScalar(-2400)
          .addScaledVector(_camUp, 1800);
        fillLightRef.current.color.copy(env.fillColor);
        fillLightRef.current.intensity = env.fillIntensity;
      }
      if (ambientLightRef.current) {
        const roomNow = onFoot ? playerLive : live;
        ambientLightRef.current.color.copy(env.ambientColor);
        ambientLightRef.current.intensity = roomNow.isInterior
          ? Math.max(env.ambientIntensity * 1.38, roomNow.roomId?.includes('crypt') ? 0.58 : 0.98)
          : env.ambientIntensity * 0.9;
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.color.copy(env.hemiSkyColor);
        hemiLightRef.current.groundColor.copy(env.hemiGroundColor);
        hemiLightRef.current.intensity = env.hemiIntensity;
      }
      if (fogRef.current) {
        fogRef.current.color.copy(env.fogColor);
        fogRef.current.density = env.fogDensity;
      }
    }

    const qEnv = PLANET_QUALITY_PROFILES[quality];
    scene.environmentIntensity = orbitGlobe ? qEnv.environmentIntensity * 0.48 : qEnv.environmentIntensity;
    if (pmremProbeRef.current) {
      pmremProbeRef.current.update(gl, scene, Math.min(rawDelta, 0.25), {
        upDir: activeDirRef.current,
        sunDir: sunDirWorldRef.current,
        zenithColor: env.skyZenithColor,
        horizonColor: env.skyHorizonColor,
        sunColor: env.sunDiscColor,
        groundColor: env.hemiGroundColor,
        dayFactor: env.dayFactor,
        twilightFactor: env.twilightFactor,
        stormFactor: env.stormIntensity,
        lightning: env.lightningFlash,
        orbitGlobe: orbitGlobe ? 1 : 0,
      });
    }

    uiSyncTimerRef.current += Math.min(rawDelta, 0.4);
    if (uiSyncTimerRef.current >= 0.35) {
      uiSyncTimerRef.current = 0;
      const activeD = onFoot ? playerLive.dir : live.dir;
      const surf = samplePlanetSurface(activeD.x, activeD.y, activeD.z);
      const coastal = Math.min(1, surf.biomes.beachSand + surf.biomes.coralShoal + (surf.height < 6 ? 0.45 : 0));
      onEnvUiSync(env, coastal);
    }

    // Read-only telemetry handle for automated performance & scale benchmarking (zero per-frame allocations)
    const w = window as unknown as { __NYLARION_PLANET_DEBUG__?: Record<string, unknown> };
    const s = liveStateRef.current;
    const p = playerStateRef.current;
    const activeD = onFoot ? p.dir : s.dir;
    const activeWPos = onFoot ? p.worldPos : s.worldPos;
    const lat = (Math.asin(Math.max(-1, Math.min(1, activeD.y))) * 180) / Math.PI;
    const lon = (Math.atan2(activeD.x, activeD.z) * 180) / Math.PI;
    const pLat = (Math.asin(Math.max(-1, Math.min(1, p.dir.y))) * 180) / Math.PI;
    const pLon = (Math.atan2(p.dir.x, p.dir.z) * 180) / Math.PI;
    let dbg = w.__NYLARION_PLANET_DEBUG__;
    if (!dbg) {
      dbg = {
        seaRadiusM: PLANET_SEA_RADIUS,
        horsePosM: [0, 0, 0],
        playerPosM: [0, 0, 0],
      };
      w.__NYLARION_PLANET_DEBUG__ = dbg;
    }
    const hp = dbg.horsePosM as [number, number, number];
    hp[0] = +s.worldPos.x.toFixed(2);
    hp[1] = +s.worldPos.y.toFixed(2);
    hp[2] = +s.worldPos.z.toFixed(2);
    const pp = dbg.playerPosM as [number, number, number];
    pp[0] = +p.worldPos.x.toFixed(2);
    pp[1] = +p.worldPos.y.toFixed(2);
    pp[2] = +p.worldPos.z.toFixed(2);
    dbg.mounted = s.mounted;
    dbg.latDeg = +lat.toFixed(4);
    dbg.lonDeg = +lon.toFixed(4);
    dbg.elevationM = +(activeWPos.length() - PLANET_SEA_RADIUS).toFixed(2);
    dbg.distanceTraveledM = +s.distanceTraveledM.toFixed(2);
    dbg.activeRegion = onFoot ? p.activeRegion : s.activeRegion;
    dbg.activeGait = s.activeGait;
    dbg.movementState = s.movementState;
    dbg.surfaceKind = s.surfaceKind;
    dbg.slopeDeg = s.slopeDeg;
    dbg.stamina = s.stamina;
    dbg.isBraking = s.isBraking;
    dbg.isReversing = s.isReversing;
    dbg.speedKmh = Math.round((onFoot ? p.speed : s.speed) * 3.6);
    dbg.playerGait = p.gait;
    dbg.playerSpeedKmh = Math.round(p.speed * 3.6);
    dbg.playerAirOffset = +p.airOffset.toFixed(3);
    dbg.playerSurfaceKind = p.surfaceKind;
    dbg.playerSlopeDeg = p.slopeDeg;
    dbg.playerLatDeg = +pLat.toFixed(4);
    dbg.playerLonDeg = +pLon.toFixed(4);
    dbg.horseToPlayerDistM = +s.worldPos.distanceTo(p.worldPos).toFixed(2);
    dbg.horseHabit = s.horseHabit;
    dbg.horseFollowActive = s.horseFollowActive;
    dbg.bondAffinity = s.bondAffinity;
    dbg.treatCount = s.treatCount;
    dbg.groomCount = s.groomCount;
    dbg.explorerReady = explorerReady;
    dbg.cameraMode = cameraMode;
    dbg.camDist = +camStateRef.current.distance.toFixed(2);
    dbg.camFov = +((camera as THREE.PerspectiveCamera).fov || 48).toFixed(1);
    dbg.solarHour = +env.solarHour.toFixed(2);
    dbg.timeLabel = env.timeLabel;
    dbg.localSunElev = +env.localSunElev.toFixed(3);
    dbg.weather = env.weather;
    dbg.weatherLabel = env.weatherLabel;
    dbg.windSpeedMs = env.windSpeedMs;
    dbg.wetness = +env.wetness.toFixed(2);
    dbg.drawCalls = gl.info.render.calls;
    dbg.triangles = gl.info.render.triangles;
    dbg.geometries = gl.info.memory.geometries;
    dbg.textures = gl.info.memory.textures;
    dbg.programs = gl.info.programs?.length ?? null;
    dbg.envProbeUpdates = pmremProbeRef.current?.updatesCount ?? 0;
    dbg.envLastMs = pmremProbeRef.current?.lastBakeMs ?? 0;
    dbg.envIntensity = +scene.environmentIntensity.toFixed(2);
    dbg.quality = quality;
    dbg.sceneChildren = scene.children.length;
    dbg.wildlife = wildlifeSummaryRef.current;
    const activeActor = onFoot ? p : s;
    dbg.roomId = activeActor.roomId;
    dbg.roomName = activeActor.roomName;
    dbg.isInterior = activeActor.isInterior;
    dbg.ceilingRelY = activeActor.ceilingRelY;
    dbg.nearbyInteractableId = activeActor.nearbyInteractable?.id ?? null;
    dbg.gateStates = gateStatesRef ? gateStatesRef.current : {};
    dbg.discoveredCount = discoveredCountRef?.current.found ?? 0;
    dbg.discoveredIds = discoveredCountRef?.current.ids ?? [];
    dbg.totalLandmarks = WORLD_DISCOVERY_LANDMARKS.length;
    dbg.atlasOpen = discoveredCountRef?.current.atlasOpen ?? false;
  });

  if (orbitGlobe) {
    return (
      <OrbitControls
        enablePan={false}
        minDistance={12500}
        maxDistance={42000}
        enableDamping
        dampingFactor={0.07}
        target={[0, 0, 0]}
      />
    );
  }
  return null;
};

function PlanetCastlesBundle({
  quality,
  startLoading,
  orbitGlobe,
  renderOriginRef,
  camWorld64Ref,
  gateStatesRef,
}: {
  quality: GraphicsQuality;
  startLoading: boolean;
  orbitGlobe: boolean;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  gateStatesRef: React.MutableRefObject<GateOpenStateMap>;
}) {
  const sharedCastleMats = useCastlePbrMaterials();
  return (
    <>
      <RoyalCitadelComplex
        quality={quality}
        startLoading={startLoading}
        orbitGlobe={orbitGlobe}
        castleMats={sharedCastleMats}
        renderOriginRef={renderOriginRef}
        camWorld64Ref={camWorld64Ref}
        gateStatesRef={gateStatesRef}
      />
      <ForgottenKeepComplex
        quality={quality}
        startLoading={startLoading}
        orbitGlobe={orbitGlobe}
        castleMats={sharedCastleMats}
        renderOriginRef={renderOriginRef}
        camWorld64Ref={camWorld64Ref}
        gateStatesRef={gateStatesRef}
      />
    </>
  );
}

export const PlanetScene: React.FC = () => {
  const { quality, reducedMotion, gaitMixerOpen, setGaitMixerOpen, registerGaitMixer, guideOpen } = useStudio();
  const { playChime, playHoofStep, playHorseVoiceCue, playThunder, playWildlifeCue, setEnvironmentState, muted, toggleMute } =
    useStudioAudio();
  const { isMobileDevice, isPortrait, isLandscape } = useMobileOrientation();
  const blockedByPortrait = isMobileDevice && isPortrait;

  useEffect(() => registerGaitMixer('planet'), [registerGaitMixer]);

  const [region, setRegion] = useState<PlanetRegionId>('forest-royal');
  const [activeBiomeRegion, setActiveBiomeRegion] = useState<PlanetRegionId>('forest-royal');
  const [orbitGlobe, setOrbitGlobe] = useState(false);
  const [exploreMode, setExploreMode] = useState(false);
  const [mounted, setMounted] = useState(true);
  const [guidedTour, setGuidedTour] = useState(false);
  const [cameraMode, setCameraMode] = useState<SphereCameraMode>('follow');
  const [manualGait, setManualGait] = useState<HorseGait>('Trot');
  const [tabHidden, setTabHidden] = useState(false);
  const [timePreset, setTimePreset] = useState<TimeOfDayPreset>('auto');
  const [weatherMode, setWeatherMode] = useState<WeatherKind>('auto');
  const [atmosMenuOpen, setAtmosMenuOpen] = useState(false);
  const [callSeq, setCallSeq] = useState(0);
  const [careAction, setCareAction] = useState<{ kind: 'feed' | 'groom'; seq: number } | null>(null);
  const [interactSeq, setInteractSeq] = useState(0);
  const [companionToast, setCompanionToast] = useState<string | null>(null);
  const [explorerReport, setExplorerReport] = useState<{ bonesCount: number; clips: string[] }>({
    bonesCount: 0,
    clips: [],
  });
  const [companionHud, setCompanionHud] = useState<{
    nearHorse: boolean;
    distanceM: number;
    followActive: boolean;
    bondPct: number;
    habit: HorseAutonomousHabit;
  }>({
    nearHorse: true,
    distanceM: 0,
    followActive: false,
    bondPct: 25,
    habit: 'idle',
  });
  const [hudAtmos, setHudAtmos] = useState({
    timeLabel: 'Morning',
    weatherLabel: 'Clear Sky',
    windKmh: 15,
  });
  const [assetReport, setAssetReport] = useState<HorseAssetReport>({
    source: 'loading',
    url: '/models/nylarion-horse-preview.glb',
    bonesCount: 0,
    clips: [],
  });

  const macroLayout = useMemo(() => generatePlanetMacroLayout(), []);
  const compoundsRef = useRef(
    buildActivePlanetCompounds(LANDMARKS_GEO.royalCitadel, LANDMARKS_GEO.ancientKeep, FORGOTTEN_KEEP_SPEC)
  );
  const gateStatesRef = useRef<GateOpenStateMap>(
    createInitialGateStates([ROYAL_CITADEL_SPEC, FORGOTTEN_KEEP_SPEC])
  );
  const [nearbyInteractable, setNearbyInteractable] = useState<CastleInteractable | null>(null);
  const [gateOpenVersion, setGateOpenVersion] = useState(0);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [discoveredIds, setDiscoveredIds] = useState<string[]>(() => loadLocalDiscoveryIds());
  const [discoveryBanner, setDiscoveryBanner] = useState<WorldDiscoveryLandmark | null>(null);
  const profileIdRef = useRef<string>(getOrCreateExplorerProfileId());
  const discoveredIdsRef = useRef<string[]>(discoveredIds);
  const discoveryDebugRef = useRef<{ found: number; ids: string[]; atlasOpen: boolean }>({
    found: discoveredIds.length,
    ids: discoveredIds,
    atlasOpen: false,
  });
  const discoveryBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  discoveredIdsRef.current = discoveredIds;
  discoveryDebugRef.current = {
    found: discoveredIds.length,
    ids: discoveredIds,
    atlasOpen,
  };

  useEffect(() => {
    let alive = true;
    api
      .getDiscoveries(profileIdRef.current)
      .then((res) => {
        if (!alive || !Array.isArray(res.discoveredIds)) return;
        const merged = Array.from(new Set([...loadLocalDiscoveryIds(), ...res.discoveredIds]));
        discoveredIdsRef.current = merged;
        saveLocalDiscoveryIds(merged);
        setDiscoveredIds(merged);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onGlobalAtlasKey = (e: KeyboardEvent) => {
      if (guideOpen || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyJ' || e.code === 'KeyM') {
        setAtlasOpen((v) => !v);
      } else if (e.code === 'Escape' && atlasOpen) {
        setAtlasOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalAtlasKey);
    return () => window.removeEventListener('keydown', onGlobalAtlasKey);
  }, [guideOpen, atlasOpen]);

  const exploreInputRef = useRef<ExploreControlInput>({
    forward: 0,
    turn: 0,
    sprint: false,
    jumpQueued: false,
  });

  const camStateRef = useRef<SphereCameraState>({
    yawOffset: 0,
    pitch: 0.28,
    distance: PLANET_REGIONS['forest-royal'].defaultOrbitDistance,
    lastDragMs: 0,
    lastManualZoomMs: 0,
  });
  const containerSectionRef = useRef<HTMLElement | null>(null);

  const initialDir = useMemo(() => new THREE.Vector3(...PLANET_REGIONS['forest-royal'].dir).normalize(), []);
  const initialSurf = useMemo(
    () => samplePlanetSurface(initialDir.x, initialDir.y, initialDir.z),
    [initialDir]
  );
  const initialWorldPos = useMemo(
    () => initialDir.clone().multiplyScalar(initialSurf.radius),
    [initialDir, initialSurf]
  );
  const horseDirStableRef = useRef<THREE.Vector3>(initialDir.clone());
  const activeFocusDirRef = useRef<THREE.Vector3>(initialDir.clone());
  const nearestWildlifeDirRef = useRef<THREE.Vector3 | null>(null);
  const playerSpawnSeedRef = useRef<PlayerSpawnSeed | null>(null);
  const spawnStampRef = useRef(0);
  const careSeqRef = useRef(0);
  const dismountObsCacheRef = useRef<{ dir: THREE.Vector3; obs: PlanetObstacle[] }>({
    dir: new THREE.Vector3(),
    obs: [],
  });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  const renderOriginRef = useRef<THREE.Vector3>(initialWorldPos.clone());
  const camWorld64Ref = useRef<THREE.Vector3>(initialWorldPos.clone().add(new THREE.Vector3(0, 4, 8)));
  const sunDirWorldRef = useRef<THREE.Vector3>(new THREE.Vector3(0.45, 0.72, 0.52).normalize());
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const fogRef = useRef<THREE.FogExp2 | null>(null);
  const envCtrlRef = useRef<PlanetEnvControllerState>(createInitialEnvControllerState());
  const envSnapshotRef = useRef<PlanetEnvironmentSnapshot>(envCtrlRef.current.snapshot);
  const lastHudSigRef = useRef('');
  const horseSpeedRef = useRef(0);
  const tracksRef = useRef<TracksHandle | null>(null);
  const hoofDirTmpRef = useRef(new THREE.Vector3());
  const hoofSideRef = useRef(1);
  const playerFootSideRef = useRef(1);
  const wildlifeSummaryRef = useRef<WildlifeSnapshotSummary | null>(null);
  const [wildlifeHudCount, setWildlifeHudCount] = useState(0);
  const [wildlifeSpeciesCount, setWildlifeSpeciesCount] = useState(0);

  const liveStateRef = useRef<SphericalHorseLiveState>({
    dir: horseDirStableRef.current,
    worldPos: initialWorldPos.clone(),
    forwardTangent: new THREE.Vector3(...PLANET_REGIONS['forest-royal'].horseForwardHint).normalize(),
    speed: 0,
    airOffset: 0,
    distanceTraveledM: 0,
    activeGait: 'Trot',
    movementState: 'Trot',
    surfaceKind: 'grass',
    slopeDeg: 0.1,
    stamina: 1,
    sprintExhausted: false,
    isBraking: false,
    isReversing: false,
    isSkidding: false,
    mounted: true,
    horseHabit: 'idle',
    horseFollowActive: false,
    bondAffinity: 0.25,
    treatCount: 0,
    groomCount: 0,
    activeRegion: 'forest-royal',
    jumpableNearby: false,
    roomId: null,
    roomName: null,
    isInterior: false,
    ceilingRelY: null,
    compoundBaseRadius: null,
    nearbyInteractable: null,
  });

  const playerStateRef = useRef<SphericalPlayerLiveState>({
    dir: initialDir.clone(),
    worldPos: initialWorldPos.clone(),
    forwardTangent: new THREE.Vector3(...PLANET_REGIONS['forest-royal'].horseForwardHint).normalize(),
    speed: 0,
    airOffset: 0,
    gait: 'Idle',
    surfaceKind: 'grass',
    slopeDeg: 0.1,
    activeRegion: 'forest-royal',
    roomId: null,
    roomName: null,
    isInterior: false,
    ceilingRelY: null,
    compoundBaseRadius: null,
    nearbyInteractable: null,
  });

  const overlayTransformProxyRef = useRef<HorseLiveTransform>({
    position: new THREE.Vector3(),
    yaw: 0,
    speed: 0,
    airOffset: 0,
    activeGait: 'Trot',
    jumpableNearby: false,
  });

  useEffect(() => {
    const id = setInterval(() => {
      const s = liveStateRef.current;
      const p = playerStateRef.current;
      const isMountedNow = mountedRef.current;
      if (isMountedNow || !exploreMode) {
        overlayTransformProxyRef.current.position.copy(s.worldPos);
        overlayTransformProxyRef.current.speed = s.speed;
        overlayTransformProxyRef.current.airOffset = s.airOffset;
        overlayTransformProxyRef.current.activeGait = s.activeGait;
        overlayTransformProxyRef.current.jumpableNearby = s.jumpableNearby;
      } else {
        overlayTransformProxyRef.current.position.copy(p.worldPos);
        overlayTransformProxyRef.current.speed = p.speed;
        overlayTransformProxyRef.current.airOffset = p.airOffset;
        overlayTransformProxyRef.current.activeGait = p.gait as HorseGait;
        overlayTransformProxyRef.current.jumpableNearby = false;
      }
      const activeInter = (isMountedNow || !exploreMode ? s.nearbyInteractable : p.nearbyInteractable) ?? null;
      setNearbyInteractable((prev) => (prev?.id === activeInter?.id ? prev : activeInter));

      // Stage 6: Proximity Landmark Discovery Scanner (zero-overhead 12.5Hz spherical chord check)
      const travDir = isMountedNow || !exploreMode ? s.dir : p.dir;
      const curRoomId = isMountedNow || !exploreMode ? s.roomId : p.roomId;
      for (let i = 0; i < WORLD_DISCOVERY_LANDMARKS.length; i++) {
        const lm = WORLD_DISCOVERY_LANDMARKS[i];
        if (discoveredIdsRef.current.includes(lm.id)) continue;
        if (lm.requiresRoomId && curRoomId !== lm.requiresRoomId) continue;
        if (travDir.distanceTo(lm.dir) <= getLandmarkChordRadius(lm)) {
          unlockDiscovery(lm);
        }
      }

      const distM = Math.round(s.worldPos.distanceTo(p.worldPos));
      const nearHorse = isMountedNow || distM <= 4.35;
      const bondPct = Math.round(s.bondAffinity * 100);
      setCompanionHud((prev) =>
        prev.nearHorse === nearHorse &&
        prev.distanceM === distM &&
        prev.followActive === s.horseFollowActive &&
        prev.bondPct === bondPct &&
        prev.habit === s.horseHabit
          ? prev
          : {
              nearHorse,
              distanceM: distM,
              followActive: s.horseFollowActive,
              bondPct,
              habit: s.horseHabit,
            }
      );
    }, 80);
    return () => clearInterval(id);
  }, [exploreMode]);

  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (!guidedTour || exploreMode) return;
    const order: PlanetRegionId[] = [
      'forest-royal',
      'desert-dunes',
      'frozen-glacier',
      'sapphire-ocean',
      'mountain-caverns',
    ];
    const timer = setInterval(() => {
      const idx = order.indexOf(region);
      setRegion(order[(idx + 1) % order.length]);
      playChime(1.08);
    }, 6500);
    return () => clearInterval(timer);
  }, [guidedTour, exploreMode, region, playChime]);

  const showCompanionToast = (message: string) => {
    setCompanionToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setCompanionToast(null);
    }, 2800);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (discoveryBannerTimerRef.current) clearTimeout(discoveryBannerTimerRef.current);
    };
  }, []);

  const unlockDiscovery = (lm: WorldDiscoveryLandmark) => {
    if (discoveredIdsRef.current.includes(lm.id)) return;
    const next = [...discoveredIdsRef.current, lm.id];
    discoveredIdsRef.current = next;
    saveLocalDiscoveryIds(next);
    setDiscoveredIds(next);
    api.recordDiscovery(profileIdRef.current, lm.id, lm.region).catch(() => {});
    playChime(lm.isSecret ? 1.42 : 1.24);
    setDiscoveryBanner(lm);
    if (discoveryBannerTimerRef.current) clearTimeout(discoveryBannerTimerRef.current);
    discoveryBannerTimerRef.current = setTimeout(() => {
      setDiscoveryBanner(null);
    }, 4200);
  };

  const cycleCameraMode = () => {
    setCameraMode((prev) =>
      prev === 'follow' ? 'closeup' : prev === 'closeup' ? 'cinematic' : 'follow'
    );
  };

  const handleMountToggle = () => {
    if (!exploreMode || orbitGlobe) return;
    if (mounted) {
      const horse = liveStateRef.current;
      const obsNear = refreshSphericalObstacleCache(
        horse.dir,
        macroLayout.obstacles,
        dismountObsCacheRef.current,
        55
      );
      const safeDir = findSafeDismountDir(horse.dir, horse.forwardTangent, obsNear);
      const surf = samplePlanetSurface(safeDir.x, safeDir.y, safeDir.z);
      const fwd = horse.forwardTangent
        .clone()
        .addScaledVector(safeDir, -horse.forwardTangent.dot(safeDir))
        .normalize();
      const stamp = ++spawnStampRef.current;

      const floorRadius = horse.worldPos.length();
      playerSpawnSeedRef.current = {
        dir: safeDir.clone(),
        forwardTangent: fwd.clone(),
        stamp,
        worldRadius: horse.roomId ? floorRadius : null,
      };
      playerStateRef.current.dir.copy(safeDir);
      playerStateRef.current.worldPos.copy(safeDir).multiplyScalar(horse.roomId ? floorRadius : surf.radius);
      playerStateRef.current.forwardTangent.copy(fwd);
      playerStateRef.current.speed = 0;
      playerStateRef.current.airOffset = 0;
      playerStateRef.current.gait = 'Idle';
      playerStateRef.current.activeRegion = getPlanetRegionAtDir(safeDir);

      if (cameraMode === 'follow' && Math.abs(camStateRef.current.distance - 7.4) < 0.8) {
        camStateRef.current.distance = 4.9;
      }
      setMounted(false);
      playHorseVoiceCue('nicker');
      showCompanionToast('Dismounted — Steed waits beside you');
    } else {
      const dist = playerStateRef.current.worldPos.distanceTo(liveStateRef.current.worldPos);
      if (dist <= 4.35) {
        if (cameraMode === 'follow' && Math.abs(camStateRef.current.distance - 4.9) < 0.8) {
          camStateRef.current.distance = 7.4;
        }
        setMounted(true);
        playHorseVoiceCue('nicker');
        showCompanionToast('Mounted — Ready to ride');
      } else {
        showCompanionToast(`Steed is ${Math.round(dist)}m away — Press [V] to whistle`);
      }
    }
  };

  const handleCallHorse = () => {
    if (!exploreMode || orbitGlobe || mounted) return;
    setCallSeq((s) => s + 1);
  };

  const handleFeedHorse = () => {
    if (!exploreMode || orbitGlobe || mounted) return;
    const dist = playerStateRef.current.worldPos.distanceTo(liveStateRef.current.worldPos);
    if (dist <= 4.5) {
      setCareAction({ kind: 'feed', seq: ++careSeqRef.current });
      setInteractSeq((s) => s + 1);
    }
  };

  const handleGroomHorse = () => {
    if (!exploreMode || orbitGlobe || mounted) return;
    const dist = playerStateRef.current.worldPos.distanceTo(liveStateRef.current.worldPos);
    if (dist <= 4.5) {
      setCareAction({ kind: 'groom', seq: ++careSeqRef.current });
      setInteractSeq((s) => s + 1);
    }
  };

  const handleWorldInteract = () => {
    if (!exploreMode || orbitGlobe) return;
    const active = mounted ? liveStateRef.current.nearbyInteractable : playerStateRef.current.nearbyInteractable;
    if (!active) return;

    setInteractSeq((s) => s + 1);
    if (active.kind === 'gate' || active.kind === 'door') {
      const nextOpen = !gateStatesRef.current[active.id];
      gateStatesRef.current[active.id] = nextOpen;
      setGateOpenVersion((v) => v + 1);
      playChime(nextOpen ? 1.18 : 0.86);
      showCompanionToast(`${active.label}: ${nextOpen ? 'Opened' : 'Closed'}`);
    } else if (active.kind === 'stable') {
      setCareAction({ kind: 'groom', seq: ++careSeqRef.current });
      liveStateRef.current.stamina = 1.0;
      playHorseVoiceCue('drink');
      showCompanionToast(`${active.title || active.label} — Steed refreshed`);
    } else {
      if (active.secretId) {
        const matched = WORLD_DISCOVERY_LANDMARKS.find((l) => l.id === active.secretId);
        if (matched) unlockDiscovery(matched);
      }
      playChime(1.26);
      showCompanionToast(`${active.title || active.label}: ${active.description || ''}`);
    }
  };

  const mobileFullscreenExplore = isMobileDevice && isLandscape && exploreMode && !orbitGlobe;
  useGameplayScrollAndZoomLock(blockedByPortrait || mobileFullscreenExplore);

  useEffect(() => {
    if (!blockedByPortrait) return;
    dragRef.current = null;
    exploreInputRef.current.forward = 0;
    exploreInputRef.current.turn = 0;
    exploreInputRef.current.sprint = false;
    exploreInputRef.current.walk = false;
    exploreInputRef.current.jumpQueued = false;
  }, [blockedByPortrait]);

  useExploreKeyboard(exploreMode && !blockedByPortrait, guideOpen || atlasOpen, exploreInputRef, () => {
    setMounted(true);
    setExploreMode(false);
  }, {
    onCycleCamera: cycleCameraMode,
    onMountToggle: handleMountToggle,
    onCallHorse: handleCallHorse,
    onFeedHorse: handleFeedHorse,
    onGroomHorse: handleGroomHorse,
    onInteract: handleWorldInteract,
  });

  const cfg = PLANET_REGIONS[region];
  const paused = tabHidden || reducedMotion || guideOpen || atlasOpen || blockedByPortrait;

  useEffect(() => {
    const win = window as unknown as {
      __NYLARION_PLANET_ACTIONS__?: Record<string, (...args: unknown[]) => unknown>;
    };
    win.__NYLARION_PLANET_ACTIONS__ = {
      placeOnFootAtCompound: (siteRaw: unknown, lxRaw: unknown, lzRaw: unknown, relYRaw = 0, yawDeg = 0) => {
        const site = String(siteRaw) === 'keep' ? 'keep' : 'royal';
        let lx = Number(lxRaw) || 0;
        let lz = Number(lzRaw) || 0;
        const relY = Number(relYRaw) || 0;
        const entry = compoundsRef.current.find((c) => c.spec.site === site) ?? compoundsRef.current[0];
        if (!entry) return false;
        const d = new THREE.Vector3();
        let wr = compoundLocalToSphere(lx, relY, lz, entry.basis, d);
        const isSafeAt = (candDir: THREE.Vector3, candWr: number) => {
          const step = resolveCompoundMovement({
            dir: candDir.clone(),
            currentWorldRadius: candWr,
            actorRadiusM: 0.55,
            isHorse: false,
            compounds: compoundsRef.current,
            gateStates: gateStatesRef.current,
          });
          if (step.collided) return false;
          for (const obs of macroLayout.obstacles) {
            if (obs.dir.distanceTo(candDir) < obs.arcRadius + 0.75 / PLANET_SEA_RADIUS) return false;
          }
          return true;
        };
        if (!isSafeAt(d, wr)) {
          outer: for (const r of [1.8, 3.4, 5.2, 7.5, 10.0]) {
            for (let a = 0; a < 12; a++) {
              const th = (a / 12) * Math.PI * 2;
              const nlx = lx + Math.cos(th) * r;
              const nlz = lz + Math.sin(th) * r;
              const cd = new THREE.Vector3();
              const cwr = compoundLocalToSphere(nlx, relY, nlz, entry.basis, cd);
              if (isSafeAt(cd, cwr)) {
                lx = nlx;
                lz = nlz;
                d.copy(cd);
                wr = cwr;
                break outer;
              }
            }
          }
        }
        const yaw = (Number(yawDeg) || 0) * (Math.PI / 180);
        const fwd = entry.basis.axisX
          .clone()
          .multiplyScalar(Math.cos(yaw))
          .addScaledVector(entry.basis.axisZ, Math.sin(yaw))
          .normalize();
        const stamp = ++spawnStampRef.current;
        playerSpawnSeedRef.current = { dir: d.clone(), forwardTangent: fwd, stamp, worldRadius: wr };
        playerStateRef.current.dir.copy(d);
        playerStateRef.current.worldPos.copy(d).multiplyScalar(wr);
        playerStateRef.current.forwardTangent.copy(fwd);
        const nextRegion = getPlanetRegionAtDir(d);
        playerStateRef.current.activeRegion = nextRegion;
        setActiveBiomeRegion(nextRegion);
        setExploreMode(true);
        setOrbitGlobe(false);
        setMounted(false);
        return true;
      },
      placeOnFootAtGeo: (
        latDegRaw: unknown,
        lonDegRaw: unknown,
        lookLatDegRaw?: unknown,
        lookLonDegRaw?: unknown
      ) => {
        const lat = ((Number(latDegRaw) || 0) * Math.PI) / 180;
        const lon = ((Number(lonDegRaw) || 0) * Math.PI) / 180;
        const targetDir = new THREE.Vector3(
          Math.cos(lat) * Math.sin(lon),
          Math.sin(lat),
          Math.cos(lat) * Math.cos(lon)
        ).normalize();
        const isSafeGeo = (candDir: THREE.Vector3) => {
          const s = samplePlanetSurface(candDir.x, candDir.y, candDir.z);
          if (s.height < 0.25) return null;
          const step = resolveCompoundMovement({
            dir: candDir.clone(),
            currentWorldRadius: s.radius,
            actorRadiusM: 0.55,
            isHorse: false,
            compounds: compoundsRef.current,
            gateStates: gateStatesRef.current,
          });
          if (step.collided) return null;
          for (const obs of macroLayout.obstacles) {
            if (obs.dir.distanceTo(candDir) < obs.arcRadius + 0.85 / PLANET_SEA_RADIUS) return null;
          }
          return s;
        };
        let d = targetDir.clone();
        let s = isSafeGeo(d);
        if (!s) {
          const ref = Math.abs(targetDir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
          const eVec = new THREE.Vector3().crossVectors(ref, targetDir).normalize();
          const nVec = new THREE.Vector3().crossVectors(targetDir, eVec).normalize();
          geoSearch: for (const r of [2.5, 4.5, 7.0, 10.0, 14.0, 19.0]) {
            for (let a = 0; a < 12; a++) {
              const th = (a / 12) * Math.PI * 2;
              const cand = targetDir
                .clone()
                .multiplyScalar(PLANET_SEA_RADIUS)
                .addScaledVector(eVec, Math.cos(th) * r)
                .addScaledVector(nVec, Math.sin(th) * r)
                .normalize();
              const cs = isSafeGeo(cand);
              if (cs) {
                d = cand;
                s = cs;
                break geoSearch;
              }
            }
          }
        }
        if (!s) s = samplePlanetSurface(d.x, d.y, d.z);
        const ref = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        let fwd = new THREE.Vector3().crossVectors(ref, d).normalize();
        if (lookLatDegRaw !== undefined && lookLonDegRaw !== undefined) {
          const lLat = ((Number(lookLatDegRaw) || 0) * Math.PI) / 180;
          const lLon = ((Number(lookLonDegRaw) || 0) * Math.PI) / 180;
          const lookDir = new THREE.Vector3(
            Math.cos(lLat) * Math.sin(lLon),
            Math.sin(lLat),
            Math.cos(lLat) * Math.cos(lLon)
          ).normalize();
          if (lookDir.distanceTo(d) * PLANET_SEA_RADIUS > 2.0) {
            const toMonument = lookDir.clone().addScaledVector(d, -lookDir.dot(d));
            if (toMonument.lengthSq() > 1e-8) {
              fwd = toMonument.normalize();
            }
          }
        }
        const stamp = ++spawnStampRef.current;
        playerSpawnSeedRef.current = { dir: d.clone(), forwardTangent: fwd, stamp, worldRadius: null };
        playerStateRef.current.dir.copy(d);
        playerStateRef.current.worldPos.copy(d).multiplyScalar(s.radius);
        playerStateRef.current.forwardTangent.copy(fwd);
        const nextRegion = getPlanetRegionAtDir(d);
        playerStateRef.current.activeRegion = nextRegion;
        setActiveBiomeRegion(nextRegion);
        setExploreMode(true);
        setOrbitGlobe(false);
        setMounted(false);
        return true;
      },
    };
    return () => {
      delete win.__NYLARION_PLANET_ACTIONS__;
    };
  }, []);

  const enterExplore = () => {
    setGuidedTour(false);
    setOrbitGlobe(false);
    setMounted(true);
    setCameraMode('follow');
    setGaitMixerOpen(false);
    camStateRef.current = { yawOffset: 0, pitch: 0.25, distance: 7.4, lastDragMs: 0, lastManualZoomMs: 0 };
    tryLockLandscapeOrientation();
    setExploreMode(true);
    playChime(1.22);
  };

  // Prevent browser page scroll while zooming camera with mouse wheel over surface WebGL canvas
  useEffect(() => {
    const el = containerSectionRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      if (orbitGlobe || !(e.target instanceof HTMLCanvasElement)) return;
      e.preventDefault();
      camStateRef.current.distance = THREE.MathUtils.clamp(
        camStateRef.current.distance + e.deltaY * 0.015,
        2.6,
        65.0
      );
      camStateRef.current.lastManualZoomMs = Date.now();
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [orbitGlobe]);

  return (
    <section
      ref={containerSectionRef}
      aria-label="Nylarion Spherical 3D Fantasy Planet"
      data-horse-bones={assetReport.bonesCount}
      onPointerDown={(e) => {
        if (blockedByPortrait || orbitGlobe || !(e.target instanceof HTMLCanvasElement)) return;
        dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (blockedByPortrait || orbitGlobe || !dragRef.current || dragRef.current.id !== e.pointerId) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current.x = e.clientX;
        dragRef.current.y = e.clientY;
        camStateRef.current.yawOffset -= dx * 0.0055;
        camStateRef.current.pitch = THREE.MathUtils.clamp(camStateRef.current.pitch + dy * 0.0045, 0.04, 0.85);
        camStateRef.current.lastDragMs = Date.now();
      }}
      onPointerUp={(e) => {
        if (dragRef.current?.id === e.pointerId) dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      className={
        mobileFullscreenExplore
          ? 'fixed inset-0 z-[60] w-screen h-[100dvh] overflow-hidden bg-obsidian ny-game-surface'
          : `relative w-full ${isMobileDevice && isLandscape ? 'min-h-[calc(100dvh-4rem)]' : 'min-h-[88vh]'} overflow-hidden border-b border-cyan-electric/20 bg-obsidian ${isMobileDevice ? 'ny-game-surface' : ''}`
      }
    >
      {!reducedMotion && (() => {
        const qProf = PLANET_QUALITY_PROFILES[quality];
        const shadowSize = Math.max(512, qProf.shadowMapSize);
        return (
        <Canvas
          shadows={!orbitGlobe ? qProf.shadows : false}
          dpr={qProf.dpr}
          frameloop={paused ? 'never' : 'always'}
          onCreated={({ gl }) => {
            // Skip synchronous ANGLE/D3D11 gl.getProgramInfoLog() pipeline stalls on runtime compiles in production
            gl.debug.checkShaderErrors = window.location.port === '5173';
          }}
          gl={{
            antialias: qProf.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          camera={{ position: [0, 4, 9], fov: 48, near: 0.35, far: 9500 }}
          className="!absolute inset-0 w-full h-full"
        >
          <fogExp2 ref={fogRef} attach="fog" args={['#4f7ea6', 0.00038]} />
          <ambientLight ref={ambientLightRef} intensity={0.86} color="#edf2fa" />
          <hemisphereLight ref={hemiLightRef} args={['#8ec8ff', '#2a3a26', 0.55]} />
          <directionalLight
            ref={keyLightRef}
            position={[2200, 3100, 2600]}
            intensity={2.45}
            color="#fff4de"
            castShadow={Boolean(qProf.shadows) && !orbitGlobe}
            shadow-mapSize-width={shadowSize}
            shadow-mapSize-height={shadowSize}
            shadow-camera-near={3900}
            shadow-camera-far={5200}
            shadow-camera-left={-48}
            shadow-camera-right={48}
            shadow-camera-top={48}
            shadow-camera-bottom={-48}
            shadow-bias={-0.0005}
          />
          <directionalLight
            ref={fillLightRef}
            position={[-1600, 1200, -1800]}
            intensity={0.58}
            color="#d8e3f2"
          />

          {/* Mounted FIRST when on foot so global renderOrigin updates before horse/camera/terrain */}
          <SphericalPlayerRig
            active={exploreMode && !mounted && !orbitGlobe}
            orbitGlobe={orbitGlobe}
            startLoading={assetReport.source !== 'loading' && !blockedByPortrait}
            paused={paused}
            macroObstacles={macroLayout.obstacles}
            compoundsRef={compoundsRef}
            gateStatesRef={gateStatesRef}
            spawnSeedRef={playerSpawnSeedRef}
            horseDirRef={horseDirStableRef}
            exploreInputRef={exploreInputRef}
            liveStateRef={playerStateRef}
            renderOriginRef={renderOriginRef}
            interactSeq={interactSeq}
            onPlayerStep={(intensity, surface) => {
              playHoofStep(intensity * 0.42, surface, false);
              if (!orbitGlobe && tracksRef.current) {
                const p = playerStateRef.current;
                playerFootSideRef.current *= -1;
                if (surface === 'water') {
                  tracksRef.current.emitWaterSplash(p.dir, p.dir, 2);
                } else if (
                  surface === 'snow' ||
                  surface === 'ice' ||
                  surface === 'sand' ||
                  (surface === 'grass' && envSnapshotRef.current.wetness > 0.28)
                ) {
                  const rx = p.forwardTangent.y * p.dir.z - p.forwardTangent.z * p.dir.y;
                  const ry = p.forwardTangent.z * p.dir.x - p.forwardTangent.x * p.dir.z;
                  const rz = p.forwardTangent.x * p.dir.y - p.forwardTangent.y * p.dir.x;
                  const rLen = Math.hypot(rx, ry, rz) || 1;
                  const off = (playerFootSideRef.current * 0.14) / PLANET_SEA_RADIUS;
                  hoofDirTmpRef.current
                    .set(p.dir.x + (rx / rLen) * off, p.dir.y + (ry / rLen) * off, p.dir.z + (rz / rLen) * off)
                    .normalize();
                  const pKind =
                    surface === 'snow' ? 'snow' : surface === 'ice' ? 'ice' : surface === 'sand' ? 'sand' : 'mud';
                  tracksRef.current.emitPrint(hoofDirTmpRef.current, p.forwardTangent, p.dir, pKind, 0.26, false);
                }
              }
            }}
            onCharacterReady={setExplorerReport}
          />

          {/* Mounted SECOND when on foot; drives floating origin whenever mounted or in surface preview */}
          <SphericalHorseRig
            region={region}
            exploreMode={exploreMode}
            mounted={mounted}
            orbitGlobe={orbitGlobe}
            manualGait={manualGait}
            macroObstacles={macroLayout.obstacles}
            compoundsRef={compoundsRef}
            gateStatesRef={gateStatesRef}
            exploreInputRef={exploreInputRef}
            liveStateRef={liveStateRef}
            playerStateRef={playerStateRef}
            nearestWildlifeDirRef={nearestWildlifeDirRef}
            renderOriginRef={renderOriginRef}
            callSeq={callSeq}
            careAction={careAction}
            paused={paused}
            onHoofStep={(intensity) => {
              const live = liveStateRef.current;
              const d = live.dir;
              const surfKind = live.surfaceKind;
              const surfaceType: HoofSurfaceType = surfKind;
              playHoofStep(intensity, surfaceType, live.isSkidding);

              if (!orbitGlobe && tracksRef.current) {
                hoofSideRef.current *= -1;
                if (surfaceType === 'water') {
                  tracksRef.current.emitWaterSplash(d, d, intensity > 0.55 || live.isSkidding ? 6 : 3);
                } else if (
                  surfaceType === 'snow' ||
                  surfaceType === 'ice' ||
                  surfaceType === 'sand' ||
                  live.isSkidding ||
                  (surfaceType === 'grass' && envSnapshotRef.current.wetness > 0.28)
                ) {
                  const rx = live.forwardTangent.y * d.z - live.forwardTangent.z * d.y;
                  const ry = live.forwardTangent.z * d.x - live.forwardTangent.x * d.z;
                  const rz = live.forwardTangent.x * d.y - live.forwardTangent.y * d.x;
                  const rLen = Math.hypot(rx, ry, rz) || 1;
                  const off = (hoofSideRef.current * 0.22) / PLANET_SEA_RADIUS;
                  hoofDirTmpRef.current
                    .set(d.x + (rx / rLen) * off, d.y + (ry / rLen) * off, d.z + (rz / rLen) * off)
                    .normalize();
                  const pKind =
                    surfaceType === 'snow'
                      ? 'snow'
                      : surfaceType === 'ice'
                        ? 'ice'
                        : surfaceType === 'sand'
                          ? 'sand'
                          : 'mud';
                  tracksRef.current.emitPrint(
                    hoofDirTmpRef.current,
                    live.forwardTangent,
                    d,
                    pKind,
                    live.isSkidding ? 0.5 : 0.42,
                    intensity > 0.52 || live.isSkidding,
                    live.isSkidding
                  );
                }
              }
            }}
            onHorseVoiceCue={playHorseVoiceCue}
            onCompanionEvent={showCompanionToast}
            onHorseBlockedNarrow={() => {
              showCompanionToast('Narrow threshold — Dismount [E] to enter on foot');
            }}
            onAssetReady={setAssetReport}
          />

          <PlanetCastlesBundle
            quality={quality}
            startLoading={assetReport.source !== 'loading' && !blockedByPortrait}
            orbitGlobe={orbitGlobe}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            gateStatesRef={gateStatesRef}
          />

          <DiscoveryMonumentsLayer
            quality={quality}
            orbitGlobe={orbitGlobe}
            startLoading={assetReport.source !== 'loading' && !blockedByPortrait}
            discoveredIds={discoveredIds}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
          />

          <PlanetCameraAndSunRig
            region={region}
            orbitGlobe={orbitGlobe}
            exploreMode={exploreMode}
            mounted={mounted}
            explorerReady={explorerReport.bonesCount > 0}
            cameraMode={cameraMode}
            macroObstacles={macroLayout.obstacles}
            quality={quality}
            timePreset={timePreset}
            weatherMode={weatherMode}
            camStateRef={camStateRef}
            liveStateRef={liveStateRef}
            playerStateRef={playerStateRef}
            activeDirRef={activeFocusDirRef}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            sunDirWorldRef={sunDirWorldRef}
            keyLightRef={keyLightRef}
            fillLightRef={fillLightRef}
            ambientLightRef={ambientLightRef}
            gateStatesRef={gateStatesRef}
            discoveredCountRef={discoveryDebugRef}
            hemiLightRef={hemiLightRef}
            fogRef={fogRef}
            envCtrlRef={envCtrlRef}
            envSnapshotRef={envSnapshotRef}
            horseSpeedRef={horseSpeedRef}
            wildlifeSummaryRef={wildlifeSummaryRef}
            tracksRef={tracksRef}
            onThunder={(intensity) => playThunder(intensity)}
            onEnvUiSync={(env, coastalProximity) => {
              setEnvironmentState({
                region: liveStateRef.current.activeRegion,
                dayFactor: env.dayFactor,
                windStrength: env.windStrength01,
                rainIntensity: env.rainIntensity,
                snowIntensity: env.snowIntensity,
                sandstormIntensity: env.sandstormIntensity,
                coastalProximity,
                orbitGlobe,
              });
              const windKmh = Math.round(env.windSpeedMs * 3.6);
              const sig = `${env.timeLabel}|${env.weatherLabel}|${windKmh}`;
              if (sig !== lastHudSigRef.current) {
                lastHudSigRef.current = sig;
                setHudAtmos({
                  timeLabel: env.timeLabel,
                  weatherLabel: env.weatherLabel,
                  windKmh,
                });
              }
            }}
            paused={paused}
          />

          <PlanetTerrainMesh
            quality={quality}
            orbitGlobe={orbitGlobe}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            envSnapshotRef={envSnapshotRef}
          />
          <PlanetPropInstances
            macroLayout={macroLayout}
            quality={quality}
            activeRegion={activeBiomeRegion}
            orbitGlobe={orbitGlobe}
            startLoading={assetReport.source !== 'loading' && !blockedByPortrait}
            paused={paused}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            horseDirRef={activeFocusDirRef}
            horseSpeedRef={horseSpeedRef}
            envSnapshotRef={envSnapshotRef}
          />
          <PlanetAtmosphere
            quality={quality}
            orbitGlobe={orbitGlobe}
            activeRegion={activeBiomeRegion}
            renderOriginRef={renderOriginRef}
            envSnapshotRef={envSnapshotRef}
            paused={paused}
          />
          <SphericalOceanMesh
            quality={quality}
            orbitGlobe={orbitGlobe}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            paused={paused}
            sunDirWorldRef={sunDirWorldRef}
            envSnapshotRef={envSnapshotRef}
          />
          <SphericalTracksLayer
            ref={tracksRef}
            quality={quality}
            orbitGlobe={orbitGlobe}
            renderOriginRef={renderOriginRef}
            envSnapshotRef={envSnapshotRef}
          />
          <PlanetWildlifeRig
            quality={quality}
            activeRegion={activeBiomeRegion}
            orbitGlobe={orbitGlobe}
            startLoading={assetReport.source !== 'loading' && !blockedByPortrait}
            paused={paused}
            macroObstacles={macroLayout.obstacles}
            liveStateRef={liveStateRef}
            playerStateRef={playerStateRef}
            nearestWildlifeDirRef={nearestWildlifeDirRef}
            renderOriginRef={renderOriginRef}
            envSnapshotRef={envSnapshotRef}
            onWildlifeSummary={(summary) => {
              const prev = wildlifeSummaryRef.current;
              wildlifeSummaryRef.current = summary;
              const speciesCount = summary.speciesActive.length;
              if (
                !prev ||
                prev.activeCount !== summary.activeCount ||
                prev.speciesActive.length !== speciesCount
              ) {
                setWildlifeHudCount(summary.activeCount);
                setWildlifeSpeciesCount(speciesCount);
              }
            }}
            onWildlifeAudioCue={playWildlifeCue}
            onAnimalPrint={(dir, fwd, normal, sizeScale) => {
              const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
              if (surf.biomes.frozen > 0.42) {
                tracksRef.current?.emitPrint(dir, fwd, normal, 'snow', sizeScale, false);
              } else if (surf.biomes.desert > 0.4 || surf.biomes.beachSand > 0.38) {
                tracksRef.current?.emitPrint(dir, fwd, normal, 'sand', sizeScale, false);
              }
            }}
          />
        </Canvas>
        );
      })()}

      {/* Atmospheric edge vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-obsidian/35 via-transparent to-obsidian/80" />

      {/* Reused Player Explore HUD & Mobile Virtual Touch Joystick */}
      <ExploreControlsOverlay
        active={exploreMode && !blockedByPortrait}
        fullViewportMobile={mobileFullscreenExplore}
        audioMuted={muted}
        onToggleAudio={toggleMute}
        liveTransformRef={overlayTransformProxyRef}
        exploreInputRef={exploreInputRef}
        onExit={() => {
          setMounted(true);
          setExploreMode(false);
        }}
        cameraModeLabel={CAMERA_MODE_LABELS[cameraMode]}
        onCycleCamera={cycleCameraMode}
        mounted={mounted}
        nearHorse={companionHud.nearHorse}
        horseDistanceM={companionHud.distanceM}
        followActive={companionHud.followActive}
        bondAffinity={companionHud.bondPct}
        companionMessage={companionToast}
        interactPromptText={(() => {
          void gateOpenVersion;
          if (nearbyInteractable) {
            if (nearbyInteractable.kind === 'gate' || nearbyInteractable.kind === 'door') {
              return gateStatesRef.current[nearbyInteractable.id]
                ? nearbyInteractable.closePrompt || `[R] Close ${nearbyInteractable.label}`
                : nearbyInteractable.openPrompt || `[R] Open ${nearbyInteractable.label}`;
            }
            return nearbyInteractable.openPrompt || `[R] ${nearbyInteractable.label}`;
          }
          return mounted
            ? null
            : companionHud.nearHorse
              ? '[E] Mount Steed · [F] Feed Treat · [G] Groom'
              : !companionHud.followActive && companionHud.distanceM > 10
                ? '[V] Whistle to Call Steed'
                : null;
        })()}
        worldInteractLabel={nearbyInteractable ? nearbyInteractable.label : null}
        atlasBadgeLabel={`Atlas ${discoveredIds.length}/${WORLD_DISCOVERY_LANDMARKS.length}`}
        onWorldInteract={handleWorldInteract}
        onToggleAtlas={() => setAtlasOpen((v) => !v)}
        onMountToggle={handleMountToggle}
        onCallHorse={handleCallHorse}
        onFeedHorse={handleFeedHorse}
        onGroomHorse={handleGroomHorse}
        resolveAreaName={() => {
          const active = mounted ? liveStateRef.current : playerStateRef.current;
          return active.roomName || PLANET_REGIONS[active.activeRegion].name;
        }}
        resolveSubtitle={() => {
          const s = liveStateRef.current;
          const p = playerStateRef.current;
          const d = mounted ? s.dir : p.dir;
          const wPos = mounted ? s.worldPos : p.worldPos;
          const lat = (Math.asin(Math.max(-1, Math.min(1, d.y))) * 180) / Math.PI;
          const lon = (Math.atan2(d.x, d.z) * 180) / Math.PI;
          const elev = Math.round(wPos.length() - PLANET_SEA_RADIUS);
          const km = (s.distanceTraveledM / 1000).toFixed(2);
          return `${lat >= 0 ? `${lat.toFixed(1)}°N` : `${(-lat).toFixed(1)}°S`}, ${
            lon >= 0 ? `${lon.toFixed(1)}°E` : `${(-lon).toFixed(1)}°W`
          } · Elev ${elev}m · ${km}km · ${envSnapshotRef.current.timeLabel} (${envSnapshotRef.current.weatherLabel})`;
        }}
      />

      {/* Top HUD Cards */}
      <div
        style={
          isMobileDevice
            ? {
                paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
              }
            : undefined
        }
        className={`relative ${gaitMixerOpen && !exploreMode ? 'z-30' : 'z-10'} max-w-7xl mx-auto px-3 sm:px-6 pt-3 sm:pt-6 [@media(max-height:500px)]:pt-1.5 flex flex-col md:flex-row [@media(max-height:500px)]:flex-row md:items-start md:justify-between gap-2.5 sm:gap-4 pointer-events-none`}
      >
        {!exploreMode ? (
          <div className="pointer-events-auto max-w-md lg:max-w-xl ny-panel rounded-2xl p-3 sm:p-5 [@media(max-height:500px)]:p-2.5 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2 mb-1.5 sm:mb-2 [@media(max-height:500px)]:mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-gold/15 border border-gold/40 font-sub text-[10px] sm:text-[11px] font-bold tracking-[0.22em] uppercase text-gold">
                {orbitGlobe ? 'ORBITAL PLANET VIEW · 20 KM GLOBE' : cfg.code}
              </span>
              <span
                data-testid="planet-atmos-badge"
                className="px-2 py-0.5 rounded-full bg-cyan-electric/10 border border-cyan-electric/35 font-sub text-[10px] font-semibold tracking-[0.14em] uppercase text-cyan-mist [@media(max-height:500px)]:hidden"
              >
                {orbitGlobe
                  ? 'Orbital Cycle'
                  : `${hudAtmos.timeLabel} · ${hudAtmos.weatherLabel} · ${hudAtmos.windKmh} km/h`}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-4xl [@media(max-height:500px)]:text-lg font-bold ny-heading-gradient tracking-wide sm:min-h-[2.25rem]">
              {orbitGlobe ? 'Nylarion Fantasy Planet' : cfg.name}
            </h1>
            <p className="hidden sm:block [@media(max-height:500px)]:hidden mt-2 text-sm text-slate-300 leading-relaxed min-h-[4.2rem]">
              {cfg.description}
            </p>

            <div className="mt-2.5 sm:mt-4 [@media(max-height:500px)]:mt-1.5 flex flex-wrap gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={enterExplore}
                className="px-3.5 py-2 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[10px] rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border bg-gold/15 text-gold border-gold/60 hover:bg-gold hover:text-obsidian transition"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                Ride Planet (WASD)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExploreMode(false);
                  setOrbitGlobe((v) => !v);
                  playChime(1.06);
                }}
                className={`px-3.5 py-2 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[10px] rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border transition ${
                  orbitGlobe
                    ? 'bg-cyan-electric text-obsidian border-cyan-mist'
                    : 'bg-midnight/80 text-cyan-mist border-cyan-electric/40 hover:bg-cyan-electric/10'
                }`}
              >
                <Globe2 className="w-3.5 h-3.5" />
                {orbitGlobe ? 'Surface View' : 'Orbit Globe'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExploreMode(false);
                  setGuidedTour((v) => !v);
                }}
                className={`px-3.5 py-2 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[10px] rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border transition ${
                  guidedTour
                    ? 'bg-gold text-obsidian border-gold-bright'
                    : 'bg-midnight/80 text-gold border-gold/40 hover:bg-gold/10'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                {guidedTour ? 'Pause Planet Tour' : 'Tour Continents'}
              </button>
              <button
                type="button"
                onClick={() => setAtlasOpen(true)}
                aria-label="Open World Atlas"
                className="px-3.5 py-2 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[10px] rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border bg-emerald-500/15 text-emerald-300 border-emerald-400/50 hover:bg-emerald-500/25 transition"
              >
                <Compass className="w-3.5 h-3.5" />
                Atlas ({discoveredIds.length}/{WORLD_DISCOVERY_LANDMARKS.length})
              </button>
              <Link
                to="/universe"
                className="px-3.5 py-2 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[10px] rounded-lg font-sub font-semibold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border border-slate-700 bg-midnight/80 text-slate-200 hover:border-cyan-electric/50 transition"
              >
                <Trees className="w-3.5 h-3.5 text-emerald-400" />
                Forest &amp; Citadels
              </Link>
            </div>
          </div>
        ) : (
          <div className="hidden" aria-hidden="true" />
        )}

        {gaitMixerOpen && !exploreMode && (
          <div
            id="spherical-steed-rig-panel"
            className="pointer-events-auto ny-panel bg-obsidian/95 shadow-2xl rounded-2xl p-2.5 sm:p-4 w-full md:w-72 lg:w-80 backdrop-blur-md space-y-2 sm:space-y-3 md:ml-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-sub text-[10px] sm:text-[11px] font-bold tracking-[0.22em] uppercase text-gold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Spherical Steed Rig
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-sub text-cyan-mist">
                  {assetReport.bonesCount > 0 ? `${assetReport.bonesCount} Bones Active` : 'Loading Rig...'}
                </span>
                <button
                  type="button"
                  onClick={() => setGaitMixerOpen(false)}
                  aria-label="Hide steed rig panel"
                  title="Close Spherical Steed Rig"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
            {(['Idle', 'Walk', 'Trot', 'Gallop', 'TurnLeft', 'TurnRight', 'Stop'] as HorseGait[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setManualGait(g)}
                className={`py-1.5 px-1 rounded text-[11px] font-sub font-bold tracking-wider uppercase transition ${
                  manualGait === g
                    ? 'bg-cyan-electric text-obsidian'
                    : 'bg-midnight/80 text-slate-300 border border-slate-700/80 hover:border-cyan-electric/50'
                }`}
              >
                {g === 'TurnLeft' ? 'Turn L' : g === 'TurnRight' ? 'Turn R' : g}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOrbitGlobe((v) => !v)}
              className="py-1.5 px-1 rounded text-[11px] font-sub font-bold tracking-wider uppercase border bg-gold/15 text-gold border-gold/40"
            >
              <Compass className="w-3 h-3 inline mr-1" />
              {orbitGlobe ? 'Land' : 'Orbit'}
            </button>
          </div>
          <div className="pt-0.5 flex items-center justify-between gap-2 border-t border-slate-800/80 [@media(max-height:500px)]:hidden">
            <button
              type="button"
              onClick={() => setAtmosMenuOpen((v) => !v)}
              aria-expanded={atmosMenuOpen}
              aria-label="Atmosphere and weather controls"
              className={`w-full py-1 px-2 rounded text-[10px] font-sub font-bold tracking-[0.16em] uppercase border flex items-center justify-center gap-1.5 transition ${
                atmosMenuOpen
                  ? 'bg-cyan-electric/20 border-cyan-electric/60 text-cyan-mist'
                  : 'bg-midnight/70 border-slate-700/80 text-slate-300 hover:border-cyan-electric/45 hover:text-cyan-mist'
              }`}
            >
              <CloudSun className="w-3.5 h-3.5 text-gold" />
              Sky &amp; Weather
            </button>
          </div>
          {atmosMenuOpen && (
            <div
              role="region"
              aria-label="Atmosphere and weather presets"
              className="pt-2 border-t border-slate-800/80 space-y-2"
            >
              <div>
                <span className="block font-sub text-[9px] tracking-[0.2em] uppercase text-gold mb-1">
                  Solar Time
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {(['auto', 'dawn', 'day', 'sunset', 'night'] as TimeOfDayPreset[]).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setTimePreset(tp)}
                      className={`py-1 rounded text-[10px] font-sub font-bold uppercase transition ${
                        timePreset === tp
                          ? 'bg-gold text-obsidian'
                          : 'bg-midnight/85 text-slate-300 border border-slate-700/70 hover:border-gold/50'
                      }`}
                    >
                      {tp}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="block font-sub text-[9px] tracking-[0.2em] uppercase text-cyan-mist mb-1">
                  Regional Weather
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {(['auto', 'clear', 'mist', 'rain', 'storm', 'snow', 'sandstorm', 'fog'] as WeatherKind[]).map(
                    (wk) => (
                      <button
                        key={wk}
                        type="button"
                        onClick={() => setWeatherMode(wk)}
                        className={`py-1 rounded text-[9px] font-sub font-bold uppercase transition ${
                          weatherMode === wk
                            ? 'bg-cyan-electric text-obsidian'
                            : 'bg-midnight/85 text-slate-300 border border-slate-700/70 hover:border-cyan-electric/50'
                        }`}
                      >
                        {wk === 'sandstorm' ? 'Dust' : wk}
                      </button>
                    )
                  )}
                </div>
              </div>
              <div className="pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-sub">
                <span className="uppercase tracking-[0.18em] text-emerald-300">Living Ecosystem</span>
                <span className="text-slate-200 font-semibold">
                  {orbitGlobe
                    ? 'Orbital View'
                    : `${wildlifeHudCount} Active · ${wildlifeSpeciesCount} Species`}
                </span>
              </div>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Stage 6: Non-intrusive World Discovery Notification Banner */}
      {discoveryBanner && (
        <div
          role="status"
          data-testid="discovery-toast"
          className="pointer-events-none fixed top-36 sm:top-40 right-4 sm:right-6 z-40 px-4 py-2.5 rounded-2xl ny-panel border border-gold/70 bg-midnight/92 backdrop-blur-md shadow-2xl text-right max-w-xs"
        >
          <span className="block font-sub text-[10px] font-bold tracking-[0.25em] uppercase text-gold">
            {discoveryBanner.isSecret ? 'Hidden Secret Uncovered' : 'Landmark Charted'}
          </span>
          <span className="block font-display text-sm sm:text-base text-white mt-0.5">
            {discoveryBanner.title}
          </span>
          <span className="block text-[11px] font-sub text-cyan-mist">
            {discoveryBanner.subtitle}
          </span>
        </div>
      )}

      {/* Stage 6: Exploration Journal & World Atlas Modal */}
      <WorldAtlasModal
        open={atlasOpen}
        onClose={() => setAtlasOpen(false)}
        discoveredIds={discoveredIds}
        activeRegion={mounted ? liveStateRef.current.activeRegion : playerStateRef.current.activeRegion}
        travelerLatDeg={
          +((Math.asin(Math.max(-1, Math.min(1, (mounted ? liveStateRef.current.dir : playerStateRef.current.dir).y))) * 180) / Math.PI).toFixed(2)
        }
        travelerLonDeg={
          +((Math.atan2((mounted ? liveStateRef.current.dir : playerStateRef.current.dir).x, (mounted ? liveStateRef.current.dir : playerStateRef.current.dir).z) * 180) / Math.PI).toFixed(2)
        }
        onTravelToLandmark={(lm) => {
          const actions = (window as unknown as {
            __NYLARION_PLANET_ACTIONS__?: {
              placeOnFootAtGeo?: (lat: number, lon: number, lookLat?: number, lookLon?: number) => void;
            };
          }).__NYLARION_PLANET_ACTIONS__;
          actions?.placeOnFootAtGeo?.(
            lm.spawnLatDeg ?? lm.latDeg,
            lm.spawnLonDeg ?? lm.lonDeg,
            lm.latDeg,
            lm.lonDeg
          );
        }}
      />

      {/* Bottom 5-Continent Planetary Rail */}
      <div
        style={
          isMobileDevice
            ? {
                paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
              }
            : undefined
        }
        className={`absolute bottom-3 sm:bottom-4 [@media(max-height:500px)]:bottom-2 inset-x-0 z-10 px-3 sm:px-6 ${
          mobileFullscreenExplore ? 'hidden' : exploreMode ? '[@media(max-height:500px)]:hidden' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto ny-panel rounded-2xl p-1.5 sm:p-2.5 backdrop-blur-md flex overflow-x-auto sm:grid sm:grid-cols-5 gap-1.5 sm:gap-2">
          {Object.values(PLANET_REGIONS).map((r) => {
            const active = activeBiomeRegion === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setGuidedTour(false);
                  setMounted(true);
                  setExploreMode(false);
                  setRegion(r.id);
                  setActiveBiomeRegion(r.id);
                  playChime(1.04);
                }}
                className={`text-left shrink-0 min-w-[148px] sm:min-w-0 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border transition ${
                  active
                    ? 'bg-gradient-to-r from-sapphire/50 to-cyan-electric/20 border-cyan-electric/60 text-white'
                    : 'bg-midnight/60 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                <span className="block font-sub text-[10px] tracking-[0.18em] uppercase text-gold truncate">
                  {r.code}
                </span>
                <span className="block font-sub text-xs sm:text-sm font-semibold truncate">
                  {r.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <MobileRotateOverlay visible={blockedByPortrait} />
    </section>
  );
};
