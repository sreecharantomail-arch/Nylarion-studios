import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Link } from 'react-router-dom';
import { Compass, Gamepad2, Globe2, Play, Sparkles, Trees } from 'lucide-react';
import { useStudioAudio } from '../../context/AudioContext';
import { useStudio } from '../../context/StudioContext';
import type { GraphicsQuality } from '../../types/studio';
import type { HorseGait } from '../chapters/chapterConfigs';
import { ExploreControlsOverlay } from '../forest/ExploreControlsOverlay';
import type { ExploreControlInput, HorseAssetReport, HorseLiveTransform } from '../RiggedWhiteHorse';
import { useExploreKeyboard } from '../useExploreKeyboard';
import {
  generatePlanetMacroLayout,
  PLANET_REGIONS,
  PLANET_SEA_RADIUS,
  type PlanetRegionId,
  samplePlanetSurface,
} from './planetMath';
import { PLANET_QUALITY_PROFILES } from './planetQuality';
import { PlanetTerrainMesh } from './PlanetTerrainMesh';
import { SphericalOceanMesh } from './SphericalOceanMesh';
import { PlanetAtmosphere } from './PlanetAtmosphere';
import { PlanetPropInstances } from './PlanetPropInstances';
import { SphericalHorseRig, type SphericalHorseLiveState } from './SphericalHorseRig';

interface SphereCameraState {
  yawOffset: number;
  pitch: number;
  distance: number;
}

interface CameraSunRigProps {
  region: PlanetRegionId;
  orbitGlobe: boolean;
  exploreMode: boolean;
  quality: GraphicsQuality;
  camStateRef: React.MutableRefObject<SphereCameraState>;
  liveStateRef: React.MutableRefObject<SphericalHorseLiveState>;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  sunDirWorldRef: React.MutableRefObject<THREE.Vector3>;
  keyLightRef: React.MutableRefObject<THREE.DirectionalLight | null>;
  fillLightRef: React.MutableRefObject<THREE.DirectionalLight | null>;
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
const _sunCalc = new THREE.Vector3();
const _lerpPt = new THREE.Vector3();

const PlanetCameraAndSunRig: React.FC<CameraSunRigProps> = ({
  region,
  orbitGlobe,
  exploreMode,
  quality,
  camStateRef,
  liveStateRef,
  renderOriginRef,
  camWorld64Ref,
  sunDirWorldRef,
  keyLightRef,
  fillLightRef,
  paused,
}) => {
  const { camera, gl, scene } = useThree();
  const initializedRef = useRef(false);
  const prevOrbitRef = useRef<boolean | null>(null);
  const prevRegionRef = useRef<PlanetRegionId | null>(null);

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
    const light = keyLightRef.current;
    if (light?.shadow?.map) {
      light.shadow.map.dispose();
      light.shadow.map = null;
    }
  }, [quality, orbitGlobe, keyLightRef]);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const origin = renderOriginRef.current;

    if (orbitGlobe) {
      camera.up.set(0, 1, 0);
      camWorld64Ref.current.copy(camera.position);
      const sd = sunDirWorldRef.current.set(0.55, 0.45, 0.70).normalize();
      if (keyLightRef.current) keyLightRef.current.position.copy(sd).multiplyScalar(32000);
      if (fillLightRef.current) fillLightRef.current.position.copy(sd).multiplyScalar(-24000);
    } else {
      const dt = Math.min(rawDelta, 0.08);
      const live = liveStateRef.current;
      const camState = camStateRef.current;

      _camUp.copy(live.dir).normalize();
      _camFwd.copy(live.forwardTangent).addScaledVector(_camUp, -live.forwardTangent.dot(_camUp)).normalize();
      _camRight.crossVectors(_camFwd, _camUp).normalize();

      const horiz = Math.cos(camState.pitch) * camState.distance;
      const vert = Math.sin(camState.pitch) * camState.distance;
      const sinY = Math.sin(camState.yawOffset);
      const cosY = Math.cos(camState.yawOffset);

      _desiredPos64
        .copy(live.worldPos)
        .addScaledVector(_camFwd, -cosY * horiz)
        .addScaledVector(_camRight, sinY * horiz)
        .addScaledVector(_camUp, Math.max(0.85, vert + 0.72));

      // Prevent camera clipping underground along sightline across 10km spherical curvature
      for (const tCheck of [0.35, 0.7, 1.0]) {
        _lerpPt.lerpVectors(live.worldPos, _desiredPos64, tCheck);
        const len = _lerpPt.length() || 1;
        _dirNorm.copy(_lerpPt).divideScalar(len);
        const groundR =
          Math.max(
            PLANET_SEA_RADIUS,
            samplePlanetSurface(_dirNorm.x, _dirNorm.y, _dirNorm.z).radius
          ) + (tCheck > 0.85 ? 1.1 : 0.75);
        if (len < groundR) {
          if (tCheck > 0.85) {
            _desiredPos64.copy(_dirNorm).multiplyScalar(groundR);
          } else {
            _desiredPos64.addScaledVector(_camUp, groundR - len + 0.35);
          }
        }
      }

      // Close-up framing: smoothly drop forward lead below 5m so horse centers cleanly during zoom inspection
      const leadScale = THREE.MathUtils.smoothstep(camState.distance, 3.2, 9.5);
      _desiredLook64
        .copy(live.worldPos)
        .addScaledVector(_camUp, 1.25 + 0.2 * leadScale)
        .addScaledVector(_camFwd, (exploreMode ? 2.4 : 2.9) * leadScale);

      _desCamRel.copy(_desiredPos64).sub(origin);
      const desLookRelX = _desiredLook64.x - origin.x;
      const desLookRelY = _desiredLook64.y - origin.y;
      const desLookRelZ = _desiredLook64.z - origin.z;

      const smooth = exploreMode ? Math.min(1, dt * 10) : Math.min(1, dt * 7);
      camera.position.lerp(_desCamRel, smooth);
      _curLookRel.set(
        THREE.MathUtils.lerp(_curLookRel.x, desLookRelX, Math.min(1, dt * 11)),
        THREE.MathUtils.lerp(_curLookRel.y, desLookRelY, Math.min(1, dt * 11)),
        THREE.MathUtils.lerp(_curLookRel.z, desLookRelZ, Math.min(1, dt * 11))
      );
      camera.up.lerp(_camUp, Math.min(1, dt * 9)).normalize();
      camera.lookAt(_curLookRel);

      camWorld64Ref.current.copy(camera.position).add(origin);

      // Dynamic sun/sky alignment following horse around all hemispheres & poles (no dark back hemisphere)
      _sunCalc
        .copy(_camUp)
        .multiplyScalar(0.68)
        .addScaledVector(_camRight, -0.44)
        .addScaledVector(_camFwd, 0.58)
        .normalize();
      sunDirWorldRef.current.copy(_sunCalc);
      if (keyLightRef.current) {
        keyLightRef.current.position.copy(_sunCalc).multiplyScalar(4500);
      }
      if (fillLightRef.current) {
        fillLightRef.current.position
          .copy(_sunCalc)
          .multiplyScalar(-2400)
          .addScaledVector(_camUp, 1800);
      }
    }

    // Read-only telemetry handle for automated performance & scale benchmarking
    const w = window as unknown as { __NYLARION_PLANET_DEBUG__?: Record<string, unknown> };
    const s = liveStateRef.current;
    const lat = (Math.asin(Math.max(-1, Math.min(1, s.dir.y))) * 180) / Math.PI;
    const lon = (Math.atan2(s.dir.x, s.dir.z) * 180) / Math.PI;
    w.__NYLARION_PLANET_DEBUG__ = {
      seaRadiusM: PLANET_SEA_RADIUS,
      latDeg: +lat.toFixed(4),
      lonDeg: +lon.toFixed(4),
      elevationM: +(s.worldPos.length() - PLANET_SEA_RADIUS).toFixed(2),
      distanceTraveledM: +s.distanceTraveledM.toFixed(2),
      activeRegion: s.activeRegion,
      activeGait: s.activeGait,
      speedKmh: Math.round(s.speed * 3.6),
      camDist: +camStateRef.current.distance.toFixed(2),
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      programs: gl.info.programs?.length ?? null,
      quality,
      sceneChildren: scene.children.length,
    };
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

export const PlanetScene: React.FC = () => {
  const { quality, reducedMotion, guideOpen } = useStudio();
  const { playChime, playHoofStep } = useStudioAudio();

  const [region, setRegion] = useState<PlanetRegionId>('forest-royal');
  const [orbitGlobe, setOrbitGlobe] = useState(false);
  const [exploreMode, setExploreMode] = useState(false);
  const [guidedTour, setGuidedTour] = useState(false);
  const [manualGait, setManualGait] = useState<HorseGait>('Trot');
  const [tabHidden, setTabHidden] = useState(false);
  const [assetReport, setAssetReport] = useState<HorseAssetReport>({
    source: 'loading',
    url: '/models/nylarion-horse-preview.glb',
    bonesCount: 0,
    clips: [],
  });

  const macroLayout = useMemo(() => generatePlanetMacroLayout(), []);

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
  });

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

  const renderOriginRef = useRef<THREE.Vector3>(initialWorldPos.clone());
  const camWorld64Ref = useRef<THREE.Vector3>(initialWorldPos.clone().add(new THREE.Vector3(0, 4, 8)));
  const sunDirWorldRef = useRef<THREE.Vector3>(new THREE.Vector3(0.45, 0.72, 0.52).normalize());
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);

  const liveStateRef = useRef<SphericalHorseLiveState>({
    dir: horseDirStableRef.current,
    worldPos: initialWorldPos.clone(),
    forwardTangent: new THREE.Vector3(...PLANET_REGIONS['forest-royal'].horseForwardHint).normalize(),
    speed: 0,
    airOffset: 0,
    distanceTraveledM: 0,
    activeGait: 'Trot',
    activeRegion: 'forest-royal',
    jumpableNearby: false,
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
      overlayTransformProxyRef.current.position.copy(s.worldPos);
      overlayTransformProxyRef.current.speed = s.speed;
      overlayTransformProxyRef.current.airOffset = s.airOffset;
      overlayTransformProxyRef.current.activeGait = s.activeGait;
      overlayTransformProxyRef.current.jumpableNearby = s.jumpableNearby;
    }, 80);
    return () => clearInterval(id);
  }, []);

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

  useExploreKeyboard(exploreMode, guideOpen, exploreInputRef, () => setExploreMode(false));

  const cfg = PLANET_REGIONS[region];
  const paused = tabHidden || reducedMotion || guideOpen;

  const enterExplore = () => {
    setGuidedTour(false);
    setOrbitGlobe(false);
    camStateRef.current = { yawOffset: 0, pitch: 0.25, distance: 7.2 };
    setExploreMode(true);
    playChime(1.22);
  };

  return (
    <section
      aria-label="Nylarion Spherical 3D Fantasy Planet"
      onPointerDown={(e) => {
        if (orbitGlobe || !(e.target instanceof HTMLCanvasElement)) return;
        dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (orbitGlobe || !dragRef.current || dragRef.current.id !== e.pointerId) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current.x = e.clientX;
        dragRef.current.y = e.clientY;
        camStateRef.current.yawOffset -= dx * 0.0055;
        camStateRef.current.pitch = THREE.MathUtils.clamp(camStateRef.current.pitch + dy * 0.0045, 0.04, 0.85);
      }}
      onPointerUp={(e) => {
        if (dragRef.current?.id === e.pointerId) dragRef.current = null;
      }}
      onWheel={(e) => {
        if (orbitGlobe || !(e.target instanceof HTMLCanvasElement)) return;
        camStateRef.current.distance = THREE.MathUtils.clamp(
          camStateRef.current.distance + e.deltaY * 0.012,
          2.6,
          65.0
        );
      }}
      className="relative w-full min-h-[88vh] overflow-hidden border-b border-cyan-electric/20 bg-obsidian"
    >
      {!reducedMotion && (() => {
        const qProf = PLANET_QUALITY_PROFILES[quality];
        const shadowSize = Math.max(512, qProf.shadowMapSize);
        return (
        <Canvas
          shadows={!orbitGlobe ? qProf.shadows : false}
          dpr={qProf.dpr}
          frameloop={paused ? 'never' : 'always'}
          gl={{
            antialias: qProf.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          camera={{ position: [0, 4, 9], fov: 48, near: 0.35, far: 9500 }}
          className="!absolute inset-0 w-full h-full"
        >
          <ambientLight intensity={0.86} color="#edf2fa" />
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

          {/* Mounted FIRST so horse physics & floating renderOrigin update before camera/chunks */}
          <SphericalHorseRig
            region={region}
            exploreMode={exploreMode}
            orbitGlobe={orbitGlobe}
            manualGait={manualGait}
            macroObstacles={macroLayout.obstacles}
            exploreInputRef={exploreInputRef}
            liveStateRef={liveStateRef}
            renderOriginRef={renderOriginRef}
            paused={paused}
            onHoofStep={(intensity) => playHoofStep(intensity)}
            onAssetReady={setAssetReport}
          />

          <PlanetCameraAndSunRig
            region={region}
            orbitGlobe={orbitGlobe}
            exploreMode={exploreMode}
            quality={quality}
            camStateRef={camStateRef}
            liveStateRef={liveStateRef}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            sunDirWorldRef={sunDirWorldRef}
            keyLightRef={keyLightRef}
            fillLightRef={fillLightRef}
            paused={paused}
          />

          <PlanetAtmosphere
            quality={quality}
            skyTopColor={cfg.skyTop}
            orbitGlobe={orbitGlobe}
            activeRegion={liveStateRef.current.activeRegion}
            renderOriginRef={renderOriginRef}
          />
          <PlanetTerrainMesh
            quality={quality}
            orbitGlobe={orbitGlobe}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
          />
          <SphericalOceanMesh
            quality={quality}
            orbitGlobe={orbitGlobe}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            paused={paused}
            sunDirWorldRef={sunDirWorldRef}
          />

          <PlanetPropInstances
            macroLayout={macroLayout}
            quality={quality}
            activeRegion={region}
            orbitGlobe={orbitGlobe}
            startLoading={assetReport.source !== 'loading'}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
            horseDirRef={horseDirStableRef}
          />
        </Canvas>
        );
      })()}

      {/* Atmospheric edge vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-obsidian/35 via-transparent to-obsidian/80" />

      {/* Reused Player Explore HUD & Mobile Virtual Touch Joystick */}
      <ExploreControlsOverlay
        active={exploreMode}
        liveTransformRef={overlayTransformProxyRef}
        exploreInputRef={exploreInputRef}
        onExit={() => setExploreMode(false)}
        resolveAreaName={() => PLANET_REGIONS[liveStateRef.current.activeRegion].name}
        resolveSubtitle={() => {
          const s = liveStateRef.current;
          const lat = (Math.asin(Math.max(-1, Math.min(1, s.dir.y))) * 180) / Math.PI;
          const lon = (Math.atan2(s.dir.x, s.dir.z) * 180) / Math.PI;
          const elev = Math.round(s.worldPos.length() - PLANET_SEA_RADIUS);
          const km = (s.distanceTraveledM / 1000).toFixed(2);
          return `${lat >= 0 ? `${lat.toFixed(1)}°N` : `${(-lat).toFixed(1)}°S`}, ${
            lon >= 0 ? `${lon.toFixed(1)}°E` : `${(-lon).toFixed(1)}°W`
          } · Elev ${elev}m · ${km}km`;
        }}
      />

      {/* Top HUD Cards */}
      <div className="relative z-10 max-w-7xl mx-auto px-3 sm:px-6 pt-3 sm:pt-6 [@media(max-height:500px)]:pt-1.5 flex flex-col md:flex-row md:items-start md:justify-between gap-2.5 sm:gap-4 pointer-events-none">
        {!exploreMode ? (
          <div className="pointer-events-auto max-w-md lg:max-w-xl ny-panel rounded-2xl p-3 sm:p-5 [@media(max-height:500px)]:p-2.5 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2 mb-1.5 sm:mb-2 [@media(max-height:500px)]:mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-gold/15 border border-gold/40 font-sub text-[10px] sm:text-[11px] font-bold tracking-[0.22em] uppercase text-gold">
                {orbitGlobe ? 'ORBITAL PLANET VIEW · 20 KM GLOBE' : cfg.code}
              </span>
              <span className="hidden sm:inline [@media(max-height:500px)]:hidden font-sub text-xs tracking-[0.18em] uppercase text-cyan-mist">
                {cfg.subtitle}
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
                className="px-3.5 py-2 rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border bg-gold/15 text-gold border-gold/60 hover:bg-gold hover:text-obsidian transition"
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
                className={`px-3.5 py-2 rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border transition ${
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
                className={`px-3.5 py-2 rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border transition ${
                  guidedTour
                    ? 'bg-gold text-obsidian border-gold-bright'
                    : 'bg-midnight/80 text-gold border-gold/40 hover:bg-gold/10'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                {guidedTour ? 'Pause Planet Tour' : 'Tour Continents'}
              </button>
              <Link
                to="/universe"
                className="px-3.5 py-2 rounded-lg font-sub font-semibold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border border-slate-700 bg-midnight/80 text-slate-200 hover:border-cyan-electric/50 transition"
              >
                <Trees className="w-3.5 h-3.5 text-emerald-400" />
                Forest &amp; Citadels
              </Link>
            </div>
          </div>
        ) : (
          <div className="hidden" aria-hidden="true" />
        )}

        <div
          className={`pointer-events-auto ny-panel rounded-2xl p-2.5 sm:p-4 w-full md:w-72 lg:w-80 backdrop-blur-md space-y-2 sm:space-y-3 md:ml-auto ${
            exploreMode ? 'hidden' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-sub text-[10px] sm:text-[11px] font-bold tracking-[0.22em] uppercase text-gold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Spherical Steed Rig
            </span>
            <span className="text-[11px] font-sub text-cyan-mist">
              {assetReport.bonesCount > 0 ? `${assetReport.bonesCount} Bones Active` : 'Loading Rig...'}
            </span>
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
        </div>
      </div>

      {/* Bottom 5-Continent Planetary Rail */}
      <div className="absolute bottom-3 sm:bottom-4 inset-x-0 z-10 px-3 sm:px-6">
        <div className="max-w-7xl mx-auto ny-panel rounded-2xl p-1.5 sm:p-2.5 backdrop-blur-md flex overflow-x-auto sm:grid sm:grid-cols-5 gap-1.5 sm:gap-2">
          {Object.values(PLANET_REGIONS).map((r) => {
            const active = region === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setGuidedTour(false);
                  setExploreMode(false);
                  setRegion(r.id);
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
    </section>
  );
};
