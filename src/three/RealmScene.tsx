import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { useStudioAudio } from '../context/AudioContext';
import { useStudio } from '../context/StudioContext';
import type { ChapterId } from '../types/studio';
import {
  CHAPTERS,
  sampleTerrainY,
  type HorseGait,
  type RealmMarker,
} from './chapters/chapterConfigs';
import { generateForestLayout } from './forest/forestTerrain';
import { RealmEnvironment } from './RealmEnvironment';
import {
  RiggedWhiteHorse,
  type HorseAssetReport,
  type HorseLiveTransform,
} from './RiggedWhiteHorse';

interface CameraRigProps {
  chapter: ChapterId;
  freeExplore: boolean;
  focusPoint: [number, number, number] | null;
  horseLiveRef: React.MutableRefObject<HorseLiveTransform>;
  paused: boolean;
}

const CameraRig: React.FC<CameraRigProps> = ({
  chapter,
  freeExplore,
  focusPoint,
  horseLiveRef,
  paused,
}) => {
  const { camera, scene } = useThree();
  const cfg = CHAPTERS[chapter];
  const targetPos = useRef(new THREE.Vector3());
  const targetLook = useRef(new THREE.Vector3());
  const currentLook = useRef(
    new THREE.Vector3(
      cfg.horsePos[0] + cfg.lookOffset[0],
      sampleTerrainY(cfg.horsePos[0], cfg.horsePos[1]) + cfg.lookOffset[1],
      cfg.horsePos[1] + cfg.lookOffset[2]
    )
  );

  useEffect(() => {
    scene.fog = new THREE.FogExp2(cfg.fogColor, Math.max(0.0085, 0.72 / cfg.fogFar));
    scene.background = new THREE.Color(cfg.skyTop);
  }, [cfg, scene]);

  useFrame((_, rawDelta) => {
    if (paused || freeExplore) return;
    const dt = Math.min(rawDelta, 0.05);
    const horsePos = horseLiveRef.current.position;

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
  return freeExplore ? (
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
  const { quality, reducedMotion, activeChapter, setActiveChapter, guideOpen } = useStudio();
  const { playChime, playHoofStep } = useStudioAudio();

  const [webglReady] = useState(hasWebGLSupport);
  const [introDismissed, setIntroDismissed] = useState(false);
  const [guidedTour, setGuidedTour] = useState(false);
  const [freeExplore, setFreeExplore] = useState(false);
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

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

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

  // Guided Tour automatic progression through Chapters 1 -> 5
  useEffect(() => {
    if (!guidedTour) return;
    const timer = setInterval(() => {
      setActiveChapter(((activeChapter % 5) + 1) as ChapterId);
      playChime(1.1);
    }, 6500);
    return () => clearInterval(timer);
  }, [guidedTour, activeChapter, setActiveChapter, playChime]);

  const chapterConfig = CHAPTERS[activeChapter];
  const forestLayout = useMemo(() => generateForestLayout(quality), [quality]);
  const horseLiveRef = useRef<HorseLiveTransform>({
    position: new THREE.Vector3(
      CHAPTERS[1].horsePos[0],
      sampleTerrainY(CHAPTERS[1].horsePos[0], CHAPTERS[1].horsePos[1]),
      CHAPTERS[1].horsePos[1]
    ),
    yaw: CHAPTERS[1].horseYaw,
  });

  const activeGait = manualGait || chapterConfig.defaultGait;
  const targetHorsePos: [number, number] = selectedMarker
    ? [selectedMarker.position[0] * 0.65, selectedMarker.position[2] + 2.4]
    : chapterConfig.horsePos;

  const paused = !inViewport || tabHidden || reducedMotion || guideOpen;

  const handleSelectChapter = (id: ChapterId) => {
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

  const heightClass = compactHero ? 'min-h-[84vh]' : 'min-h-[88vh]';

  return (
    <section
      ref={containerRef}
      aria-label="Nylarion 3D Fantasy Realm"
      className={`relative w-full ${heightClass} overflow-hidden border-b border-cyan-electric/20 bg-obsidian`}
    >
      {/* 3D Canvas OR Reduced-Motion / Non-WebGL Concept Showcase */}
      {webglReady && !reducedMotion ? (
        <Canvas
          shadows={quality !== 'low'}
          dpr={quality === 'high' ? [1, 2] : [1, 1]}
          frameloop={paused ? 'never' : 'always'}
          gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
          camera={{ position: [4.8, 3.2, 31.5], fov: 46, near: 0.25, far: 220 }}
          className="!absolute inset-0 w-full h-full"
        >
          <hemisphereLight args={['#a9d2ff', '#1c2b1e', chapterConfig.ambientIntensity * 1.15]} />
          <directionalLight
            position={[24, 42, 12]}
            intensity={2.65}
            color="#ffe5aa"
            castShadow={quality !== 'low'}
            shadow-mapSize={quality === 'high' ? [2048, 2048] : [1024, 1024]}
            shadow-camera-near={1}
            shadow-camera-far={135}
            shadow-camera-left={-54}
            shadow-camera-right={54}
            shadow-camera-top={54}
            shadow-camera-bottom={-54}
            shadow-bias={-0.0005}
          />
          <directionalLight position={[-22, 14, -30]} intensity={1.15} color="#347cff" />

          <RiggedWhiteHorse
            targetPosition={targetHorsePos}
            targetYaw={chapterConfig.horseYaw}
            gait={activeGait}
            obstacles={forestLayout.obstacles}
            liveTransformRef={horseLiveRef}
            paused={paused}
            onHoofStep={(intensity) => playHoofStep(intensity)}
            onAssetReady={setAssetReport}
          />

          <CameraRig
            chapter={activeChapter}
            freeExplore={freeExplore}
            focusPoint={selectedMarker ? selectedMarker.position : null}
            horseLiveRef={horseLiveRef}
            paused={paused}
          />

          <RealmEnvironment
            quality={quality}
            layout={forestLayout}
            activeChapter={activeChapter}
            skyTopColor={chapterConfig.skyTop}
            heroReady={assetReport.source !== 'loading'}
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

      {/* Top Overlay: Chapter Info & Asset Integrity Indicator */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-6 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pointer-events-none">
        <div className="pointer-events-auto max-w-xl ny-panel rounded-2xl p-5 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full bg-gold/15 border border-gold/40 font-sub text-[11px] font-bold tracking-[0.22em] uppercase text-gold">
              Chapter {chapterConfig.roman} / V
            </span>
            <span className="font-sub text-xs tracking-[0.18em] uppercase text-cyan-mist">
              {chapterConfig.subtitle}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold ny-heading-gradient tracking-wide">
            {activeChapter === 1 && !introDismissed ? 'Nylarion Studios' : chapterConfig.name}
          </h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            {activeChapter === 1 && !introDismissed
              ? 'Play Beyond Reality. Enter an independent fantasy game-development realm crafted around imagination, engineering precision, and living worlds.'
              : chapterConfig.description}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {!introDismissed && activeChapter === 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIntroDismissed(true);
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
                  onClick={() => {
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

        {/* Right HUD: Skeletal Gait Animation State Switcher + Transparent Asset Status */}
        <div className="pointer-events-auto ny-panel rounded-2xl p-4 w-full lg:w-80 backdrop-blur-md space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-sub text-[11px] font-bold tracking-[0.22em] uppercase text-gold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Skeletal Gait Mixer
            </span>
            <span className="text-[11px] font-sub text-cyan-mist">
              {assetReport.bonesCount > 0 ? `${assetReport.bonesCount} Bones Active` : 'Concept Fallback'}
            </span>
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
            <p className="text-[11px] text-slate-400 leading-snug flex items-start gap-1.5 border-t border-slate-800/80 pt-2">
              <ShieldAlert className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" />
              <span>
                Using auto-rigged preview GLB (20-bone AnimationMixer from Tripo mesh). Drop artist-rigged Blender GLB at{' '}
                <code className="text-cyan-mist">/models/nylarion-horse.glb</code> for final textures.
              </span>
            </p>
          )}
        </div>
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
      <div className="absolute bottom-4 inset-x-0 z-10 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto ny-panel rounded-2xl p-2 sm:p-2.5 backdrop-blur-md grid grid-cols-5 gap-1.5 sm:gap-2">
          {([1, 2, 3, 4, 5] as ChapterId[]).map((id) => {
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
                className={`text-left px-2.5 py-2 rounded-xl border transition ${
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
    </section>
  );
};
