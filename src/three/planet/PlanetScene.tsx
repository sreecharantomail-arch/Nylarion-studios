import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Link } from 'react-router-dom';
import { Compass, Gamepad2, Globe2, Play, Sparkles, Trees } from 'lucide-react';
import { useStudioAudio } from '../../context/AudioContext';
import { useStudio } from '../../context/StudioContext';
import type { HorseGait } from '../chapters/chapterConfigs';
import { ExploreControlsOverlay } from '../forest/ExploreControlsOverlay';
import type { ExploreControlInput, HorseAssetReport, HorseLiveTransform } from '../RiggedWhiteHorse';
import { useExploreKeyboard } from '../useExploreKeyboard';
import {
  generatePlanetWorldLayout,
  PLANET_REGIONS,
  PLANET_SEA_RADIUS,
  type PlanetRegionId,
  samplePlanetSurface,
} from './planetMath';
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

interface CameraRigProps {
  region: PlanetRegionId;
  orbitGlobe: boolean;
  exploreMode: boolean;
  camStateRef: React.MutableRefObject<SphereCameraState>;
  liveStateRef: React.MutableRefObject<SphericalHorseLiveState>;
  paused: boolean;
}

const _camUp = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _dirNorm = new THREE.Vector3();

const PlanetCameraRig: React.FC<CameraRigProps> = ({
  region,
  orbitGlobe,
  exploreMode,
  camStateRef,
  liveStateRef,
  paused,
}) => {
  const { camera } = useThree();
  const initializedRef = useRef(false);
  const currentLookRef = useRef(new THREE.Vector3());

  // Snap camera smoothly when switching distant planetary regions
  useEffect(() => {
    const cfg = PLANET_REGIONS[region];
    if (orbitGlobe) {
      const orbitPos = new THREE.Vector3(...cfg.dir).normalize().multiplyScalar(158);
      camera.position.copy(orbitPos);
      camera.up.set(0, 1, 0);
      currentLookRef.current.set(0, 0, 0);
      camera.lookAt(0, 0, 0);
      return;
    }

    const d = new THREE.Vector3(...cfg.dir).normalize();
    const f = new THREE.Vector3(...cfg.horseForwardHint);
    f.addScaledVector(d, -f.dot(d)).normalize();
    const surf = samplePlanetSurface(d.x, d.y, d.z);
    const horsePos = d.clone().multiplyScalar(surf.radius);
    const dist = cfg.defaultOrbitDistance;
    camStateRef.current.distance = dist;
    camStateRef.current.yawOffset = 0;
    camStateRef.current.pitch = 0.3;

    const camPos = horsePos
      .clone()
      .addScaledVector(f, -dist * 0.92)
      .addScaledVector(d, dist * 0.48);
    const lookPos = horsePos.clone().addScaledVector(d, 1.45).addScaledVector(f, 3.2);

    camera.up.copy(d);
    camera.position.copy(camPos);
    currentLookRef.current.copy(lookPos);
    camera.lookAt(lookPos);
    initializedRef.current = true;
  }, [region, orbitGlobe, camera, camStateRef]);

  useFrame((_, rawDelta) => {
    if (paused) return;
    if (orbitGlobe) {
      camera.up.set(0, 1, 0);
      return;
    }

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

    _desiredPos
      .copy(live.worldPos)
      .addScaledVector(_camFwd, -cosY * horiz)
      .addScaledVector(_camRight, sinY * horiz)
      .addScaledVector(_camUp, Math.max(1.2, vert + 0.85));

    // Keep camera safely above curved planetary terrain & sea surface along entire sightline
    for (const tCheck of [0.35, 0.7, 1.0]) {
      _dirNorm.lerpVectors(live.worldPos, _desiredPos, tCheck).normalize();
      const groundR =
        Math.max(
          PLANET_SEA_RADIUS,
          samplePlanetSurface(_dirNorm.x, _dirNorm.y, _dirNorm.z).radius
        ) + (tCheck > 0.85 ? 1.35 : 0.9);
      const pt = live.worldPos.clone().lerp(_desiredPos, tCheck);
      if (pt.length() < groundR) {
        if (tCheck > 0.85) {
          _desiredPos.copy(_dirNorm).multiplyScalar(groundR);
        } else {
          _desiredPos.addScaledVector(_camUp, groundR - pt.length() + 0.35);
        }
      }
    }

    _desiredLook
      .copy(live.worldPos)
      .addScaledVector(_camUp, 1.35)
      .addScaledVector(_camFwd, exploreMode ? 2.4 : 3.2);

    const smooth = exploreMode ? Math.min(1, dt * 9) : Math.min(1, dt * 6);
    if (!initializedRef.current) {
      camera.position.copy(_desiredPos);
      currentLookRef.current.copy(_desiredLook);
      camera.up.copy(_camUp);
      initializedRef.current = true;
    } else {
      camera.position.lerp(_desiredPos, smooth);
      currentLookRef.current.lerp(_desiredLook, Math.min(1, dt * 10));
      camera.up.lerp(_camUp, Math.min(1, dt * 8)).normalize();
    }
    camera.lookAt(currentLookRef.current);
  });

  if (orbitGlobe) {
    return (
      <OrbitControls
        enablePan={false}
        minDistance={92}
        maxDistance={230}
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

  const planetLayout = useMemo(() => generatePlanetWorldLayout(quality), [quality]);

  const exploreInputRef = useRef<ExploreControlInput>({
    forward: 0,
    turn: 0,
    sprint: false,
    jumpQueued: false,
  });

  const camStateRef = useRef<SphereCameraState>({
    yawOffset: 0,
    pitch: 0.3,
    distance: PLANET_REGIONS['forest-royal'].defaultOrbitDistance,
  });

  const initialDir = useMemo(() => new THREE.Vector3(...PLANET_REGIONS['forest-royal'].dir).normalize(), []);
  const liveStateRef = useRef<SphericalHorseLiveState>({
    dir: initialDir.clone(),
    worldPos: initialDir.clone().multiplyScalar(PLANET_SEA_RADIUS + 3),
    forwardTangent: new THREE.Vector3(...PLANET_REGIONS['forest-royal'].horseForwardHint).normalize(),
    speed: 0,
    airOffset: 0,
    activeGait: 'Trot',
    activeRegion: 'forest-royal',
    jumpableNearby: false,
  });

  // Adapter ref so ExploreControlsOverlay reuses identical UI telemetry seamlessly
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

  // Optional Guided Tour rotating cleanly through all 5 continents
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
    camStateRef.current = { yawOffset: 0, pitch: 0.25, distance: 6.4 };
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
        camStateRef.current.pitch = THREE.MathUtils.clamp(camStateRef.current.pitch + dy * 0.0045, 0.05, 0.85);
      }}
      onPointerUp={(e) => {
        if (dragRef.current?.id === e.pointerId) dragRef.current = null;
      }}
      onWheel={(e) => {
        if (orbitGlobe || !(e.target instanceof HTMLCanvasElement)) return;
        camStateRef.current.distance = THREE.MathUtils.clamp(
          camStateRef.current.distance + e.deltaY * 0.012,
          4.4,
          42.0
        );
      }}
      className="relative w-full min-h-[88vh] overflow-hidden border-b border-cyan-electric/20 bg-obsidian"
    >
      {!reducedMotion && (
        <Canvas
          shadows={quality !== 'low' ? 'percentage' : false}
          dpr={quality === 'high' ? [1, 1.5] : [1, 1]}
          frameloop={paused ? 'never' : 'always'}
          gl={{
            antialias: quality === 'high',
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          camera={{ position: [4, 18, 86], fov: 48, near: 0.25, far: 480 }}
          className="!absolute inset-0 w-full h-full"
        >
          <ambientLight intensity={0.86} color="#edf2fa" />
          <directionalLight
            position={[cfg.sunDir[0] * 1.6, cfg.sunDir[1] * 1.6, cfg.sunDir[2] * 1.6]}
            intensity={2.45}
            color="#fff4de"
          />
          <directionalLight
            position={[-cfg.sunDir[0] * 1.2, cfg.sunDir[1] * 0.4 + 24, -cfg.sunDir[2] * 1.2]}
            intensity={0.58}
            color="#d8e3f2"
          />

          <PlanetAtmosphere quality={quality} skyTopColor={cfg.skyTop} />
          <PlanetTerrainMesh quality={quality} />
          <SphericalOceanMesh quality={quality} paused={paused} sunPosition={cfg.sunDir} />

          <SphericalHorseRig
            region={region}
            exploreMode={exploreMode}
            manualGait={manualGait}
            obstacles={planetLayout.obstacles}
            exploreInputRef={exploreInputRef}
            liveStateRef={liveStateRef}
            paused={paused}
            onHoofStep={(intensity) => playHoofStep(intensity)}
            onAssetReady={setAssetReport}
          />

          <PlanetPropInstances
            layout={planetLayout}
            quality={quality}
            activeRegion={region}
            startLoading={assetReport.source !== 'loading'}
          />

          <PlanetCameraRig
            region={region}
            orbitGlobe={orbitGlobe}
            exploreMode={exploreMode}
            camStateRef={camStateRef}
            liveStateRef={liveStateRef}
            paused={paused}
          />
        </Canvas>
      )}

      {/* Atmospheric edge vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-obsidian/40 via-transparent to-obsidian/85" />

      {/* Reused Player Explore HUD & Mobile Virtual Touch Joystick */}
      <ExploreControlsOverlay
        active={exploreMode}
        liveTransformRef={overlayTransformProxyRef}
        exploreInputRef={exploreInputRef}
        onExit={() => setExploreMode(false)}
        resolveAreaName={() => PLANET_REGIONS[liveStateRef.current.activeRegion].name}
      />

      {/* Top HUD Cards */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-6 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pointer-events-none">
        {!exploreMode ? (
          <div className="pointer-events-auto max-w-xl ny-panel rounded-2xl p-5 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full bg-gold/15 border border-gold/40 font-sub text-[11px] font-bold tracking-[0.22em] uppercase text-gold">
                {orbitGlobe ? 'ORBITAL PLANET VIEW' : cfg.code}
              </span>
              <span className="font-sub text-xs tracking-[0.18em] uppercase text-cyan-mist">
                {cfg.subtitle}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold ny-heading-gradient tracking-wide min-h-[2.25rem]">
              {orbitGlobe ? 'Nylarion Fantasy Planet' : cfg.name}
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed min-h-[4.2rem]">
              {cfg.description}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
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
          className={`pointer-events-auto ny-panel rounded-2xl p-4 w-full lg:w-80 backdrop-blur-md space-y-3 lg:ml-auto ${
            exploreMode ? 'hidden' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-sub text-[11px] font-bold tracking-[0.22em] uppercase text-gold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Spherical Steed Rig
            </span>
            <span className="text-[11px] font-sub text-cyan-mist">
              {assetReport.bonesCount > 0 ? `${assetReport.bonesCount} Bones Active` : 'Loading Rig...'}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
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
      <div className="absolute bottom-4 inset-x-0 z-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto ny-panel rounded-2xl p-2 sm:p-2.5 backdrop-blur-md grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
          {(Object.values(PLANET_REGIONS)).map((r) => {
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
                className={`text-left px-3 py-2 rounded-xl border transition ${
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
