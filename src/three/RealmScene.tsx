import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  Gamepad2,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudioAudio } from '../context/AudioContext';
import { useStudio } from '../context/StudioContext';
import type { ChapterId, GraphicsQuality } from '../types/studio';
import { PLANET_QUALITY_PROFILES } from './planet/planetQuality';
import { SkyPmremProbe } from './SkyPmremSystem';
import {
  CHAPTERS,
  sampleTerrainY,
  type HorseGait,
  type RealmMarker,
} from './chapters/chapterConfigs';
import {
  clampCameraAntiClip,
  generateForestLayout,
  getAreaInfoAtPosition,
  type ObstacleCircle,
} from './forest/forestTerrain';
import { ExploreControlsOverlay } from './forest/ExploreControlsOverlay';
import { RealmEnvironment } from './RealmEnvironment';
import {
  RiggedWhiteHorse,
  type ExploreControlInput,
  type HorseAssetReport,
  type HorseLiveTransform,
} from './RiggedWhiteHorse';
import { useExploreKeyboard } from './useExploreKeyboard';
import { MobileRotateOverlay } from '../components/ui/MobileRotateOverlay';
import {
  tryLockLandscapeOrientation,
  useGameplayScrollAndZoomLock,
  useMobileOrientation,
} from '../hooks/useMobileOrientation';

interface ExploreCameraState {
  yawOffset: number;
  pitch: number;
  distance: number;
  lastDragMs: number;
}

const _uUp = new THREE.Vector3(0, 1, 0);
const _uSunDir = new THREE.Vector3(0.45, 0.56, -0.68).normalize();
const _uZenith = new THREE.Color('#0f2338');
const _uHorizon = new THREE.Color('#1c3344');
const _uSunCol = new THREE.Color('#ffecc8');
const _uGroundCol = new THREE.Color('#1e2c1b');
const _uHorizTint = new THREE.Color('#355670');

const UniverseSkyPmremSync: React.FC<{
  quality: GraphicsQuality;
  activeChapter: ChapterId;
  exploreMode: boolean;
  horseLiveRef: React.MutableRefObject<HorseLiveTransform>;
  paused: boolean;
}> = ({ quality, activeChapter, exploreMode, horseLiveRef, paused }) => {
  const { gl, scene } = useThree();
  const probeRef = useRef<SkyPmremProbe | null>(null);
  const qRef = useRef(PLANET_QUALITY_PROFILES[quality]);
  qRef.current = PLANET_QUALITY_PROFILES[quality];

  useEffect(() => {
    const q = qRef.current;
    const probe = new SkyPmremProbe(gl, {
      eqWidth: q.pmremEqWidth,
      eqHeight: q.pmremEqHeight,
      minUpdateIntervalSec: q.pmremMinIntervalSec,
      intensity: q.environmentIntensity,
    });
    probeRef.current = probe;
    return () => {
      probe.dispose(scene);
      probeRef.current = null;
    };
  }, [gl, scene]);

  useEffect(() => {
    const q = PLANET_QUALITY_PROFILES[quality];
    probeRef.current?.setConfig({
      eqWidth: q.pmremEqWidth,
      eqHeight: q.pmremEqHeight,
      minUpdateIntervalSec: q.pmremMinIntervalSec,
      intensity: q.environmentIntensity,
    });
  }, [quality]);

  useFrame((_, rawDelta) => {
    const probe = probeRef.current;
    if (!probe || paused) return;
    const hp = horseLiveRef.current.position;
    const areaId = exploreMode ? getAreaInfoAtPosition(hp.x, hp.z).chapterId : activeChapter;
    const cfg = CHAPTERS[areaId];
    const q = PLANET_QUALITY_PROFILES[quality];
    scene.environmentIntensity = q.environmentIntensity;

    _uZenith.set(cfg.skyTop);
    _uHorizon.set(cfg.fogColor).lerp(_uHorizTint, 0.34);
    _uSunDir
      .set(areaId === 6 ? 70 : 26, 38, areaId === 6 ? -62 : areaId === 7 ? -128 : -16)
      .normalize();

    probe.update(gl, scene, Math.min(rawDelta, 0.25), {
      upDir: _uUp,
      sunDir: _uSunDir,
      zenithColor: _uZenith,
      horizonColor: _uHorizon,
      sunColor: _uSunCol,
      groundColor: _uGroundCol,
      dayFactor: areaId === 7 ? 0.55 : areaId === 6 ? 0.92 : 0.78,
      twilightFactor: areaId === 4 || areaId === 6 ? 0.24 : 0.14,
      stormFactor: areaId === 7 ? 0.22 : 0.0,
      lightning: 0,
      orbitGlobe: 0,
    });
  });

  return null;
};

interface CameraRigProps {
  chapter: ChapterId;
  freeExplore: boolean;
  exploreMode: boolean;
  obstacles: ObstacleCircle[];
  exploreCamRef: React.MutableRefObject<ExploreCameraState>;
  focusPoint: [number, number, number] | null;
  horseLiveRef: React.MutableRefObject<HorseLiveTransform>;
  paused: boolean;
}

const CameraRig: React.FC<CameraRigProps> = ({
  chapter,
  freeExplore,
  exploreMode,
  obstacles,
  exploreCamRef,
  focusPoint,
  horseLiveRef,
  paused,
}) => {
  const { camera, scene } = useThree();
  const cfg = CHAPTERS[chapter];
  const targetPos = useRef(new THREE.Vector3());
  const targetLook = useRef(new THREE.Vector3());
  const desiredFogColor = useRef(new THREE.Color(cfg.fogColor));
  const desiredSkyColor = useRef(new THREE.Color(cfg.skyTop));
  const currentLook = useRef(
    new THREE.Vector3(
      cfg.horsePos[0] + cfg.lookOffset[0],
      sampleTerrainY(cfg.horsePos[0], cfg.horsePos[1]) + cfg.lookOffset[1],
      cfg.horsePos[1] + cfg.lookOffset[2]
    )
  );

  useEffect(() => {
    if (!exploreMode) {
      scene.fog = new THREE.FogExp2(cfg.fogColor, Math.max(0.0085, 0.72 / cfg.fogFar));
      scene.background = new THREE.Color(cfg.skyTop);
      if (!freeExplore && !focusPoint) {
        const baseY = sampleTerrainY(cfg.horsePos[0], cfg.horsePos[1]);
        const nextPos = new THREE.Vector3(
          cfg.horsePos[0] + cfg.camOffset[0],
          baseY + cfg.camOffset[1],
          cfg.horsePos[1] + cfg.camOffset[2]
        );
        const nextLook = new THREE.Vector3(
          cfg.horsePos[0] + cfg.lookOffset[0],
          baseY + cfg.lookOffset[1],
          cfg.horsePos[1] + cfg.lookOffset[2]
        );
        if (camera.position.distanceTo(nextPos) > 12) {
          camera.position.copy(nextPos);
          currentLook.current.copy(nextLook);
          camera.lookAt(nextLook);
        }
      }
    }
  }, [cfg, scene, exploreMode, freeExplore, focusPoint, camera]);

  useFrame((_, rawDelta) => {
    if (paused || (freeExplore && !exploreMode)) return;
    const dt = exploreMode ? Math.min(rawDelta, 0.16) : Math.min(rawDelta, 0.05);
    const horseLive = horseLiveRef.current;
    const horsePos = horseLive.position;

    if (exploreMode) {
      const camState = exploreCamRef.current;
      // Gently realign chase camera behind riding direction after mouse/touch orbit inactivity
      if (Date.now() - camState.lastDragMs > 3200 && horseLive.speed > 0.75) {
        let diff = -camState.yawOffset % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        camState.yawOffset += diff * Math.min(1, dt * 1.6);
      }

      const area = getAreaInfoAtPosition(horsePos.x, horsePos.z);
      const areaCfg = CHAPTERS[area.chapterId];
      desiredFogColor.current.set(areaCfg.fogColor);
      desiredSkyColor.current.set(areaCfg.skyTop);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(desiredFogColor.current, Math.min(1, dt * 2.5));
      }
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(desiredSkyColor.current, Math.min(1, dt * 2.5));
      }

      const lookTargetY = horsePos.y + 1.38;
      const aheadX = Math.sin(horseLive.yaw) * 0.85;
      const aheadZ = Math.cos(horseLive.yaw) * 0.85;
      targetLook.current.set(horsePos.x + aheadX, lookTargetY, horsePos.z + aheadZ);

      const orbitAngle = horseLive.yaw + Math.PI + camState.yawOffset;
      const horiz = Math.cos(camState.pitch) * camState.distance;
      const vert = Math.sin(camState.pitch) * camState.distance;
      const rawCamX = horsePos.x + Math.sin(orbitAngle) * horiz;
      const rawCamY = horsePos.y + 1.45 + vert;
      const rawCamZ = horsePos.z + Math.cos(orbitAngle) * horiz;

      const [safeX, safeY, safeZ] = clampCameraAntiClip(
        targetLook.current.x,
        targetLook.current.y,
        targetLook.current.z,
        rawCamX,
        rawCamY,
        rawCamZ,
        obstacles
      );
      targetPos.current.set(safeX, safeY, safeZ);

      const camSmooth = 1 - Math.exp(-9.0 * dt);
      const lookSmooth = 1 - Math.exp(-12.0 * dt);
      camera.position.lerp(targetPos.current, camSmooth);
      currentLook.current.lerp(targetLook.current, lookSmooth);
      camera.lookAt(currentLook.current);
      return;
    }

    if (focusPoint) {
      targetPos.current.set(focusPoint[0] + 4.4, focusPoint[1] + 2.3, focusPoint[2] + 5.8);
      targetLook.current.set(focusPoint[0], focusPoint[1], focusPoint[2]);
    } else {
      targetPos.current.set(
        horsePos.x + cfg.camOffset[0],
        horsePos.y + cfg.camOffset[1],
        horsePos.z + cfg.camOffset[2]
      );
      targetLook.current.set(
        horsePos.x + cfg.lookOffset[0],
        horsePos.y + cfg.lookOffset[1],
        horsePos.z + cfg.lookOffset[2]
      );
    }

    if (camera.position.distanceTo(targetPos.current) > 16) {
      camera.position.copy(targetPos.current);
      currentLook.current.copy(targetLook.current);
    } else {
      camera.position.lerp(targetPos.current, Math.min(1, dt * 2.8));
      currentLook.current.lerp(targetLook.current, Math.min(1, dt * 3.8));
    }
    camera.lookAt(currentLook.current);
  });

  const live = horseLiveRef.current.position;
  return freeExplore && !exploreMode ? (
    <OrbitControls
      enableDamping
      dampingFactor={0.07}
      maxPolarAngle={Math.PI * 0.48}
      minDistance={3.2}
      maxDistance={34}
      target={[live.x, live.y + 1.2, live.z]}
    />
  ) : null;
};

function hasWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

interface RealmSceneProps {
  compactHero?: boolean;
  onEnterStudio?: () => void;
}

export const RealmScene: React.FC<RealmSceneProps> = ({ compactHero = false, onEnterStudio }) => {
  const navigate = useNavigate();
  const {
    quality,
    reducedMotion,
    activeChapter,
    setActiveChapter,
    gaitMixerOpen,
    setGaitMixerOpen,
    registerGaitMixer,
    guideOpen,
  } = useStudio();
  const { playChime, playHoofStep, muted, toggleMute } = useStudioAudio();
  const { isMobileDevice, isPortrait, isLandscape } = useMobileOrientation();

  const [webglReady] = useState(hasWebGLSupport);
  const [introDismissed, setIntroDismissed] = useState(false);
  const [guidedTour, setGuidedTour] = useState(false);
  const [freeExplore, setFreeExplore] = useState(false);
  const [exploreMode, setExploreMode] = useState(false);
  const [manualGait, setManualGait] = useState<HorseGait | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<RealmMarker | null>(null);
  const [assetReport, setAssetReport] = useState<HorseAssetReport>({
    source: 'loading',
    url: '',
    bonesCount: 0,
    clips: [],
  });
  const [inViewport, setInViewport] = useState(true);
  const [tabHidden, setTabHidden] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const exploreInputRef = useRef<ExploreControlInput>({
    forward: 0,
    turn: 0,
    sprint: false,
    jumpQueued: false,
  });
  const exploreCamRef = useRef<ExploreCameraState>({
    yawOffset: 0,
    pitch: 0.24,
    distance: 6.4,
    lastDragMs: 0,
  });
  const dragPointerRef = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => registerGaitMixer(), [registerGaitMixer]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInViewport(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Guided Tour automatic progression through Chapters 1 -> 7 (never overlaps Explore Mode)
  useEffect(() => {
    if (!guidedTour || exploreMode) return;
    const timer = setInterval(() => {
      setActiveChapter(((activeChapter % 7) + 1) as ChapterId);
      playChime(1.1);
    }, 6500);
    return () => clearInterval(timer);
  }, [guidedTour, exploreMode, activeChapter, setActiveChapter, playChime]);

  const chapterConfig = CHAPTERS[activeChapter];
  const forestLayout = useMemo(() => generateForestLayout(quality), [quality]);
  const horseLiveRef = useRef<HorseLiveTransform>({
    position: new THREE.Vector3(
      CHAPTERS[1].horsePos[0],
      sampleTerrainY(CHAPTERS[1].horsePos[0], CHAPTERS[1].horsePos[1]),
      CHAPTERS[1].horsePos[1]
    ),
    yaw: CHAPTERS[1].horseYaw,
    speed: 0,
    airOffset: 0,
    activeGait: 'Idle',
    jumpableNearby: false,
  });

  const blockedByPortrait = isMobileDevice && isPortrait && (!compactHero || exploreMode);
  const mobileFullscreenExplore = isMobileDevice && isLandscape && exploreMode;
  useGameplayScrollAndZoomLock(blockedByPortrait || mobileFullscreenExplore);

  useEffect(() => {
    if (!blockedByPortrait) return;
    dragPointerRef.current = null;
    exploreInputRef.current.forward = 0;
    exploreInputRef.current.turn = 0;
    exploreInputRef.current.sprint = false;
    exploreInputRef.current.walk = false;
    exploreInputRef.current.jumpQueued = false;
  }, [blockedByPortrait]);

  // Keyboard listener for WASD / Arrows / Shift / Space / Escape in Explore Mode
  useExploreKeyboard(exploreMode && !blockedByPortrait, guideOpen, exploreInputRef, () => setExploreMode(false));

  const activeGait = manualGait || chapterConfig.defaultGait;
  const targetHorsePos: [number, number] = selectedMarker
    ? [selectedMarker.position[0] * 0.65, selectedMarker.position[2] + 2.4]
    : chapterConfig.horsePos;

  const paused = !inViewport || tabHidden || reducedMotion || guideOpen || blockedByPortrait;

  const handleEnterExploreMode = () => {
    setIntroDismissed(true);
    setGuidedTour(false);
    setFreeExplore(false);
    setSelectedMarker(null);
    setManualGait(null);
    setGaitMixerOpen(false);
    exploreCamRef.current = { yawOffset: 0, pitch: 0.24, distance: 6.4, lastDragMs: 0 };
    tryLockLandscapeOrientation();
    setExploreMode(true);
    playChime(1.24);
  };

  const handleExitExploreMode = () => {
    setExploreMode(false);
    const area = getAreaInfoAtPosition(horseLiveRef.current.position.x, horseLiveRef.current.position.z);
    setActiveChapter(area.chapterId);
    playChime(0.95);
  };

  const handleSelectChapter = (id: ChapterId) => {
    setExploreMode(false);
    setSelectedMarker(null);
    setManualGait(null);
    setActiveChapter(id);
    playChime(0.95 + id * 0.06);
  };

  const handleSkipIntro = () => {
    setIntroDismissed(true);
    setGuidedTour(false);
    handleSelectChapter(5);
    onEnterStudio?.();
  };

  const heightClass = compactHero
    ? 'min-h-[84vh]'
    : isMobileDevice && isLandscape
      ? 'min-h-[calc(100dvh-4rem)]'
      : 'min-h-[88vh]';

  return (
    <section
      ref={containerRef}
      aria-label="Nylarion 3D Fantasy Realm"
      data-horse-bones={assetReport.bonesCount}
      onPointerDown={(e) => {
        if (blockedByPortrait || !exploreMode || !(e.target instanceof HTMLCanvasElement)) return;
        dragPointerRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (blockedByPortrait || !exploreMode || !dragPointerRef.current || dragPointerRef.current.id !== e.pointerId) return;
        const dx = e.clientX - dragPointerRef.current.x;
        const dy = e.clientY - dragPointerRef.current.y;
        dragPointerRef.current.x = e.clientX;
        dragPointerRef.current.y = e.clientY;
        const cam = exploreCamRef.current;
        cam.yawOffset -= dx * 0.0055;
        cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.0045, 0.04, 0.68);
        cam.lastDragMs = Date.now();
      }}
      onPointerUp={(e) => {
        if (dragPointerRef.current?.id === e.pointerId) {
          dragPointerRef.current = null;
        }
      }}
      onPointerCancel={() => {
        dragPointerRef.current = null;
      }}
      onWheel={(e) => {
        if (blockedByPortrait || !exploreMode || !(e.target instanceof HTMLCanvasElement)) return;
        const cam = exploreCamRef.current;
        cam.distance = THREE.MathUtils.clamp(cam.distance + e.deltaY * 0.005, 4.0, 12.5);
      }}
      className={
        mobileFullscreenExplore
          ? 'fixed inset-0 z-[60] w-screen h-[100dvh] overflow-hidden bg-obsidian ny-game-surface'
          : `relative w-full ${heightClass} overflow-hidden border-b border-cyan-electric/20 bg-obsidian ${exploreMode ? 'cursor-grab active:cursor-grabbing' : ''} ${isMobileDevice ? 'ny-game-surface' : ''}`
      }
    >
      {/* 3D Canvas OR Reduced-Motion / Non-WebGL Concept Showcase */}
      {webglReady && !reducedMotion ? (
        <Canvas
          shadows={quality === 'low' ? false : quality === 'medium' ? 'percentage' : 'soft'}
          dpr={quality === 'ultra' ? [1, 2] : quality === 'high' ? [1, 1.5] : [1, 1]}
          frameloop={paused ? 'never' : 'always'}
          onCreated={({ gl }) => {
            gl.debug.checkShaderErrors = window.location.port === '5173';
          }}
          gl={{
            antialias: quality === 'high' || quality === 'ultra',
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          camera={{ position: [4.8, 3.2, 31.5], fov: 46, near: 0.25, far: 300 }}
          className="!absolute inset-0 w-full h-full"
        >
          <hemisphereLight args={['#9ec3ea', '#1e2c1b', chapterConfig.ambientIntensity * 1.06]} />
          <UniverseSkyPmremSync
            quality={quality}
            activeChapter={activeChapter}
            exploreMode={exploreMode}
            horseLiveRef={horseLiveRef}
            paused={paused}
          />
          <directionalLight
            position={[
              (activeChapter === 6 ? 44 : 0) + 26,
              38,
              (activeChapter === 6 ? -46 : activeChapter === 7 ? -112 : 0) - 16,
            ]}
            intensity={2.95}
            color="#ffecc8"
            castShadow={quality !== 'low'}
            shadow-mapSize={[1024, 1024]}
            shadow-camera-near={1}
            shadow-camera-far={130}
            shadow-camera-left={-42}
            shadow-camera-right={42}
            shadow-camera-top={42}
            shadow-camera-bottom={-42}
            shadow-bias={-0.0004}
            shadow-normalBias={0.045}
          />
          <directionalLight position={[-22, 18, 16]} intensity={0.72} color="#84aee0" />

          <RiggedWhiteHorse
            mode={exploreMode ? 'explore' : 'guided'}
            targetPosition={targetHorsePos}
            targetYaw={chapterConfig.horseYaw}
            gait={activeGait}
            obstacles={forestLayout.obstacles}
            exploreInputRef={exploreInputRef}
            liveTransformRef={horseLiveRef}
            paused={paused}
            onHoofStep={(intensity) => playHoofStep(intensity)}
            onAssetReady={setAssetReport}
          />

          <CameraRig
            chapter={activeChapter}
            freeExplore={freeExplore}
            exploreMode={exploreMode}
            obstacles={forestLayout.obstacles}
            exploreCamRef={exploreCamRef}
            focusPoint={selectedMarker ? selectedMarker.position : null}
            horseLiveRef={horseLiveRef}
            paused={paused}
          />

          <RealmEnvironment
            quality={quality}
            layout={forestLayout}
            activeChapter={activeChapter}
            skyTopColor={chapterConfig.skyTop}
            heroReady={assetReport.source !== 'loading' && !blockedByPortrait}
            paused={paused}
            selectedMarkerId={selectedMarker?.id ?? null}
            onSelectMarker={(m) => {
              setSelectedMarker(m);
              setActiveChapter(m.chapter);
              playChime(1.18);
            }}
          />
        </Canvas>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-midnight via-abyss to-obsidian">
          <img
            src="/assets/concept/legendary-white-horse.png"
            alt="Legendary armored white horse concept art of Nylarion Studios"
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/55 to-obsidian/70" />
        </div>
      )}

      {/* Subtle atmospheric top/bottom vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-obsidian/50 via-transparent to-obsidian/90" />

      {/* Player Riding Explore Controls & Touch Virtual Joystick / Sprint / Jump */}
      <ExploreControlsOverlay
        active={exploreMode && !blockedByPortrait}
        liveTransformRef={horseLiveRef}
        exploreInputRef={exploreInputRef}
        onExit={handleExitExploreMode}
        fullViewportMobile={mobileFullscreenExplore}
        audioMuted={muted}
        onToggleAudio={toggleMute}
      />

      {/* Top Overlay: Chapter Info & Asset Integrity Indicator */}
      <div
        style={
          isMobileDevice
            ? {
                paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
              }
            : undefined
        }
        className={`relative ${gaitMixerOpen && !exploreMode ? 'z-30' : 'z-10'} max-w-7xl mx-auto px-4 sm:px-6 pt-6 [@media(max-height:520px)]:pt-2 flex flex-col md:flex-row [@media(max-height:520px)]:flex-row md:items-start md:justify-between gap-4 [@media(max-height:520px)]:gap-2.5 pointer-events-none`}
      >
        {!exploreMode ? (
          <div className="pointer-events-auto max-w-xl [@media(max-height:520px)]:max-w-md ny-panel rounded-2xl p-5 [@media(max-height:520px)]:p-2.5 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2 mb-2 [@media(max-height:520px)]:mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-gold/15 border border-gold/40 font-sub text-[11px] font-bold tracking-[0.22em] uppercase text-gold">
                Chapter {chapterConfig.roman} / VII
              </span>
              <span className="font-sub text-xs tracking-[0.18em] uppercase text-cyan-mist [@media(max-height:520px)]:hidden">
                {chapterConfig.subtitle}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl [@media(max-height:520px)]:text-lg [@media(max-height:520px)]:min-h-0 font-bold ny-heading-gradient tracking-wide min-h-[2.25rem] sm:min-h-[2.5rem]">
              {activeChapter === 1 && !introDismissed ? 'Nylarion Studios' : chapterConfig.name}
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed min-h-[4.2rem] [@media(max-height:520px)]:hidden">
              {activeChapter === 1 && !introDismissed
                ? 'Play Beyond Reality. Enter an independent fantasy game-development realm crafted around imagination, engineering precision, and living worlds.'
                : chapterConfig.description}
            </p>

            <div className="mt-4 [@media(max-height:520px)]:mt-2 flex flex-wrap gap-2 [@media(max-height:520px)]:gap-1.5">
              {!introDismissed && activeChapter === 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIntroDismissed(true);
                      setExploreMode(false);
                      setGuidedTour(true);
                      handleSelectChapter(2);
                    }}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-gold to-amber-500 text-obsidian font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 shadow-gold hover:brightness-110 transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Enter Studio
                  </button>
                  <button
                    type="button"
                    onClick={handleEnterExploreMode}
                    className="px-4 py-2 rounded-lg border border-gold/60 bg-gold/15 text-gold font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 hover:bg-gold hover:text-obsidian transition"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    Explore Mode
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipIntro}
                    className="px-4 py-2 rounded-lg border border-cyan-electric/40 bg-midnight/80 text-cyan-mist font-sub font-semibold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 hover:bg-cyan-electric/10 transition"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Skip Intro
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleEnterExploreMode}
                    className="px-3.5 py-2 rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border bg-gold/15 text-gold border-gold/60 hover:bg-gold hover:text-obsidian transition"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    Explore Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExploreMode(false);
                      setGuidedTour((t) => !t);
                      if (!guidedTour) setFreeExplore(false);
                    }}
                    className={`px-3.5 py-2 rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border transition ${
                      guidedTour
                        ? 'bg-gold text-obsidian border-gold-bright'
                        : 'bg-midnight/80 text-gold border-gold/40 hover:bg-gold/10'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    {guidedTour ? 'Pause Tour' : 'Guided Realm Tour'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExploreMode(false);
                      setFreeExplore((f) => !f);
                      if (!freeExplore) setGuidedTour(false);
                    }}
                    className={`px-3.5 py-2 rounded-lg font-sub font-bold tracking-[0.14em] uppercase text-xs flex items-center gap-1.5 border transition ${
                      freeExplore
                        ? 'bg-cyan-electric text-obsidian border-cyan-mist'
                        : 'bg-midnight/80 text-cyan-mist border-cyan-electric/40 hover:bg-cyan-electric/10'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    {freeExplore ? 'Lock Cinematic Cam' : 'Free Explore'}
                  </button>
                  {onEnterStudio && (
                    <button
                      type="button"
                      onClick={onEnterStudio}
                      className="px-3.5 py-2 rounded-lg border border-slate-700 bg-midnight/80 text-slate-200 font-sub font-semibold tracking-[0.14em] uppercase text-xs hover:border-white/40 transition"
                    >
                      Standard Sections
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="hidden" aria-hidden="true" />
        )}

        {/* Right HUD: Skeletal Gait Animation State Switcher + Transparent Asset Status */}
        {gaitMixerOpen && !exploreMode && (
          <div
            id="skeletal-gait-mixer-panel"
            className="pointer-events-auto ny-panel bg-obsidian/95 shadow-2xl rounded-2xl p-4 [@media(max-height:520px)]:p-2.5 w-full md:w-72 lg:w-80 backdrop-blur-md space-y-3 [@media(max-height:520px)]:space-y-1.5 md:ml-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-sub text-[11px] font-bold tracking-[0.22em] uppercase text-gold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Skeletal Gait Mixer
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-sub text-cyan-mist">
                  {assetReport.bonesCount > 0 ? `${assetReport.bonesCount} Bones Active` : 'Concept Fallback'}
                </span>
                <button
                  type="button"
                  onClick={() => setGaitMixerOpen(false)}
                  aria-label="Hide gait panel"
                  title="Close Skeletal Gait Mixer"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(['Idle', 'Walk', 'Trot', 'Gallop', 'TurnLeft', 'TurnRight', 'Stop'] as HorseGait[]).map(
                (g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setManualGait(g)}
                    className={`py-1.5 px-1 rounded text-[11px] font-sub font-bold tracking-wider uppercase transition ${
                      activeGait === g
                        ? 'bg-cyan-electric text-obsidian'
                        : 'bg-slate-900/90 text-slate-300 border border-slate-800 hover:border-cyan-electric/45'
                    }`}
                  >
                    {g === 'TurnLeft' ? 'Turn L' : g === 'TurnRight' ? 'Turn R' : g}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setManualGait(null)}
                title="Reset gait to chapter choreography"
                className="py-1.5 px-1 rounded text-[11px] font-sub font-semibold uppercase bg-slate-900/90 text-gold border border-gold/25 hover:border-gold flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Auto
              </button>
            </div>

            {assetReport.source === 'preview' && (
              <p className="text-[11px] text-slate-400 leading-snug flex items-start gap-1.5 border-t border-slate-800/80 pt-2 [@media(max-height:520px)]:hidden">
                <ShieldAlert className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" />
                <span>
                  Using auto-rigged preview GLB (20-bone AnimationMixer from Tripo mesh). Drop artist-rigged Blender GLB at{' '}
                  <code className="text-cyan-mist">/models/nylarion-horse.glb</code> for final textures.
                </span>
              </p>
            )}
          </div>
        )}
      </div>

      {/* Contextual Popup when visitor clicks a Waystone or Kingdom Beacon */}
      {selectedMarker && (
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 mt-4 pointer-events-none">
          <div className="pointer-events-auto max-w-md ny-panel-gold rounded-xl p-4 backdrop-blur-md">
            <div className="flex items-center justify-between mb-1">
              <span className="font-sub text-[10px] tracking-[0.24em] uppercase text-gold">
                {selectedMarker.category}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMarker(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <h2 className="font-display text-lg font-bold text-white">{selectedMarker.label}</h2>
            <p className="text-xs text-slate-300 mt-1 mb-3">{selectedMarker.summary}</p>
            <button
              type="button"
              onClick={() => navigate(selectedMarker.targetRoute)}
              className="px-3.5 py-1.5 rounded-lg bg-gold text-obsidian font-sub font-bold text-xs tracking-wider uppercase hover:brightness-110 transition"
            >
              {selectedMarker.ctaLabel} &rarr;
            </button>
          </div>
        </div>
      )}

      {/* Bottom Chapter Rail */}
      <div
        style={
          isMobileDevice
            ? {
                paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
              }
            : undefined
        }
        className={`absolute bottom-4 [@media(max-height:520px)]:bottom-2 inset-x-0 z-10 px-4 sm:px-6 ${
          exploreMode ? 'hidden lg:block [@media(max-height:500px)]:hidden' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto ny-panel rounded-2xl p-2 [@media(max-height:520px)]:p-1.5 sm:p-2.5 backdrop-blur-md grid grid-cols-2 sm:grid-cols-4 [@media(max-height:520px)]:flex [@media(max-height:520px)]:overflow-x-auto lg:grid lg:grid-cols-7 gap-1.5 sm:gap-2">
          {([1, 2, 3, 4, 5, 6, 7] as ChapterId[]).map((id) => {
            const c = CHAPTERS[id];
            const active = activeChapter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setGuidedTour(false);
                  setIntroDismissed(true);
                  handleSelectChapter(id);
                }}
                className={`text-left shrink-0 [@media(max-height:520px)]:min-w-[132px] lg:min-w-0 px-2.5 py-2 [@media(max-height:520px)]:py-1.5 rounded-xl border transition ${
                  active
                    ? 'bg-gradient-to-r from-sapphire/50 to-cyan-electric/20 border-cyan-electric/60 text-white'
                    : 'bg-midnight/60 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                <span className="block font-sub text-[10px] tracking-[0.2em] uppercase text-gold">
                  Ch. {c.roman}
                </span>
                <span className="block font-sub text-xs sm:text-sm font-semibold truncate">
                  {c.name}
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
