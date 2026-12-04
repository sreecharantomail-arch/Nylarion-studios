import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Camera, Compass, Gamepad2, Heart, LogOut, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import type { HorseGait } from '../chapters/chapterConfigs';
import type { ExploreControlInput, HorseLiveTransform } from '../RiggedWhiteHorse';
import { getAreaInfoAtPosition } from './forestTerrain';

interface Props {
  active: boolean;
  liveTransformRef: React.MutableRefObject<HorseLiveTransform>;
  exploreInputRef: React.MutableRefObject<ExploreControlInput>;
  onExit: () => void;
  resolveAreaName?: () => string;
  resolveSubtitle?: () => string;
  cameraModeLabel?: string;
  onCycleCamera?: () => void;
  // Optional Stage 3D Rider & Companion controls
  mounted?: boolean;
  nearHorse?: boolean;
  horseDistanceM?: number;
  followActive?: boolean;
  bondAffinity?: number;
  companionMessage?: string | null;
  interactPromptText?: string | null;
  worldInteractLabel?: string | null;
  atlasBadgeLabel?: string | null;
  onMountToggle?: () => void;
  onCallHorse?: () => void;
  onFeedHorse?: () => void;
  onGroomHorse?: () => void;
  onWorldInteract?: () => void;
  onToggleAtlas?: () => void;
  fullViewportMobile?: boolean;
  audioMuted?: boolean;
  onToggleAudio?: () => void;
}

interface TelemetrySnapshot {
  speedKmh: number;
  gait: HorseGait;
  areaName: string;
  subtitle: string;
  airborne: boolean;
  jumpableNearby: boolean;
}

export const ExploreControlsOverlay: React.FC<Props> = ({
  active,
  liveTransformRef,
  exploreInputRef,
  onExit,
  resolveAreaName,
  resolveSubtitle,
  cameraModeLabel,
  onCycleCamera,
  mounted = true,
  nearHorse = false,
  horseDistanceM,
  followActive = false,
  bondAffinity,
  companionMessage,
  interactPromptText,
  worldInteractLabel,
  atlasBadgeLabel,
  onMountToggle,
  onCallHorse,
  onFeedHorse,
  onGroomHorse,
  onWorldInteract,
  onToggleAtlas,
  fullViewportMobile = false,
  audioMuted,
  onToggleAudio,
}) => {
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    speedKmh: 0,
    gait: 'Idle',
    areaName: 'Forest Entrance',
    subtitle: '',
    airborne: false,
    jumpableNearby: false,
  });
  const [touchSprint, setTouchSprint] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      window.innerWidth < 900
    );
  });

  // Virtual joystick visual knob coordinates normalized [-1..1]
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const JOY_RADIUS = 44;

  // Poll horse telemetry at 10 Hz for crisp UI readout with near-zero React overhead
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      const live = liveTransformRef.current;
      const areaName = resolveAreaName ? resolveAreaName() : getAreaInfoAtPosition(live.position.x, live.position.z).name;
      const subtitle = resolveSubtitle ? resolveSubtitle() : '';
      setTelemetry({
        speedKmh: Math.round(live.speed * 3.6),
        gait: live.activeGait,
        areaName,
        subtitle,
        airborne: live.airOffset > 0.08,
        jumpableNearby: live.jumpableNearby,
      });
    }, 100);
    return () => clearInterval(timer);
  }, [active, liveTransformRef, resolveAreaName, resolveSubtitle]);

  // Reset joystick/sprint inputs safely when exiting Explore Mode
  useEffect(() => {
    if (!active) {
      setTouchSprint(false);
      setKnobOffset({ x: 0, y: 0 });
      joyPointerId.current = null;
    }
  }, [active]);

  if (!active) return null;

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_RADIUS, dist);
    const scale = dist > 1e-4 ? clamped / dist : 0;
    const nx = (dx * scale) / JOY_RADIUS; // +right, -left
    const ny = (dy * scale) / JOY_RADIUS; // +down, -up

    setKnobOffset({ x: nx * JOY_RADIUS, y: ny * JOY_RADIUS });
    exploreInputRef.current.forward = -ny;
    exploreInputRef.current.turn = -nx;
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    exploreInputRef.current.forward = 0;
    exploreInputRef.current.turn = 0;
  };

  const handleToggleSprint = () => {
    setTouchSprint((prev) => {
      const next = !prev;
      exploreInputRef.current.sprint = next;
      return next;
    });
  };

  const handleJumpTrigger = () => {
    exploreInputRef.current.jumpQueued = true;
  };

  return (
    <div
      data-testid="explore-overlay"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: fullViewportMobile ? 'max(0.65rem, env(safe-area-inset-bottom))' : undefined,
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
      className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-6 [@media(max-height:500px)]:p-2 ny-game-surface"
    >
      {/* Compact Riding / On-Foot HUD Banner */}
      <div
        className={`flex flex-wrap items-start justify-between gap-2 ${
          fullViewportMobile ? 'pt-0' : 'pt-14 sm:pt-0 [@media(max-height:500px)]:pt-0'
        }`}
      >
        <div className="pointer-events-auto ny-panel rounded-xl px-3 sm:px-4 py-2 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:px-2.5 backdrop-blur-md flex flex-wrap items-center gap-2 sm:gap-3 border border-gold/40">
          <div>
            <span className="block font-sub text-[10px] [@media(max-height:500px)]:text-[9px] tracking-[0.2em] uppercase text-gold">
              {mounted ? 'Player Riding Mode' : 'On-Foot Explorer Mode'} · {telemetry.areaName}
            </span>
            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs [@media(max-height:500px)]:text-[11px] text-slate-200 font-sub font-semibold">
              <span className="text-cyan-mist">{telemetry.gait.toUpperCase()}</span>
              <span className="text-slate-500">•</span>
              <span>{telemetry.speedKmh} km/h</span>
              {telemetry.subtitle && (
                <>
                  <span className="text-slate-500 [@media(max-height:500px)]:hidden">•</span>
                  <span className="text-slate-300 font-normal [@media(max-height:500px)]:hidden">{telemetry.subtitle}</span>
                </>
              )}
              {typeof horseDistanceM === 'number' && !mounted && (
                <>
                  <span className="text-slate-500">•</span>
                  <span className={followActive ? 'text-gold' : 'text-emerald-300'}>
                    Steed {Math.round(horseDistanceM)}m{followActive ? ' (Coming)' : ''}
                  </span>
                </>
              )}
              {typeof bondAffinity === 'number' && (
                <>
                  <span className="text-slate-500">•</span>
                  <span className="text-amber-300">Bond {Math.round(bondAffinity)}%</span>
                </>
              )}
              {telemetry.jumpableNearby && !telemetry.airborne && (
                <>
                  <span className="text-slate-500">•</span>
                  <span className="text-gold animate-pulse">Obstacle ahead — Space to Jump</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {fullViewportMobile && onToggleAudio && (
              <button
                type="button"
                onClick={onToggleAudio}
                aria-label={audioMuted ? 'Unmute game audio' : 'Mute game audio'}
                className="px-2 py-1 rounded-lg text-[10px] font-sub font-semibold uppercase tracking-wider border border-cyan-electric/45 bg-midnight/85 text-cyan-mist flex items-center justify-center transition touch-manipulation"
              >
                {audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            )}
            {onToggleAtlas && (
              <button
                type="button"
                onClick={onToggleAtlas}
                aria-label="Open World Atlas"
                className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-sub font-semibold uppercase tracking-wider border border-emerald-400/50 bg-midnight/85 text-emerald-300 hover:bg-emerald-500/15 flex items-center gap-1 transition"
              >
                <Compass className="w-3.5 h-3.5" />
                {atlasBadgeLabel || 'Atlas'}
              </button>
            )}
            {onCycleCamera && cameraModeLabel && (
              <button
                type="button"
                onClick={onCycleCamera}
                aria-label="Cycle camera mode"
                className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-sub font-semibold uppercase tracking-wider border border-gold/45 bg-midnight/80 text-gold hover:bg-gold/15 flex items-center gap-1 transition"
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraModeLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTouchPad((s) => !s)}
              aria-label="Toggle touch riding controls"
              className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-sub font-semibold uppercase tracking-wider border flex items-center gap-1 transition ${showTouchPad
                  ? 'bg-cyan-electric/20 text-cyan-mist border-cyan-electric/60'
                  : 'bg-midnight/80 text-slate-300 border-slate-700 hover:border-cyan-electric/45'
                }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              Touch Pad
            </button>
            <button
              type="button"
              onClick={onExit}
              aria-label="Exit Explore Mode"
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-gold text-obsidian font-sub font-bold text-[10px] sm:text-[11px] uppercase tracking-wider flex items-center gap-1 hover:brightness-110 transition shadow-gold"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit Explore
            </button>
          </div>
        </div>

        {((!showTouchPad && interactPromptText) || companionMessage) && (
          <div className="pointer-events-none flex flex-col items-end gap-1">
            {!showTouchPad && interactPromptText && (
              <div className="ny-panel rounded-lg px-3 py-1.5 border border-gold/55 bg-midnight/85 backdrop-blur-md text-[11px] font-sub font-semibold text-gold tracking-wide shadow-md">
                {interactPromptText}
              </div>
            )}
            {companionMessage && (
              <div className="ny-panel rounded-lg px-2.5 sm:px-3 py-1 sm:py-1.5 border border-cyan-electric/45 bg-midnight/85 backdrop-blur-md text-[10px] sm:text-[11px] font-sub text-cyan-mist tracking-wide">
                {companionMessage}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls: Virtual Joystick / Sprint / Jump (Mobile & Touch) + Compact Key Guide (Desktop) */}
      <div
        className={`flex items-end justify-between gap-3 ${
          fullViewportMobile ? 'pb-0.5' : 'pb-20 sm:pb-24 [@media(max-height:500px)]:pb-[5.4rem]'
        }`}
      >
        {showTouchPad ? (
          <>
            {/* Virtual Movement Joystick */}
            <div
              role="application"
              aria-label="Virtual movement joystick"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                joyPointerId.current = e.pointerId;
                const rect = e.currentTarget.getBoundingClientRect();
                joyCenter.current = {
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                };
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (joyPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                resetJoystick();
              }}
              onPointerCancel={resetJoystick}
              className="pointer-events-auto relative w-24 h-24 sm:w-28 sm:h-28 [@media(max-height:500px)]:w-20 [@media(max-height:500px)]:h-20 rounded-full border-2 border-cyan-electric/45 bg-midnight/75 backdrop-blur-md flex items-center justify-center touch-none select-none shadow-lg"
            >
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-white/10" />
              <div
                style={{
                  transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                }}
                className="absolute w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-gold to-amber-500 border border-gold-bright shadow-gold pointer-events-none"
              />
            </div>

            {/* Mobile Action Buttons: Contextual Companion Pill Row + Sprint/Run & Jump */}
            <div className="pointer-events-auto flex flex-col items-end gap-1.5 [@media(max-height:500px)]:pr-1">
              {onMountToggle && (
                <div className="flex flex-wrap items-center justify-end gap-1">
                  {!mounted && onCallHorse && (
                    <button
                      type="button"
                      aria-label={followActive ? 'Stop calling steed' : 'Call steed'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCallHorse();
                      }}
                      className={`px-2 py-1 rounded-full font-sub font-semibold text-[10px] uppercase tracking-wider border flex items-center gap-1 transition touch-manipulation ${followActive
                          ? 'bg-gold text-obsidian border-gold-bright shadow-gold'
                          : 'bg-midnight/85 text-cyan-mist border-cyan-electric/50'
                        }`}
                    >
                      <Volume2 className="w-3 h-3" />
                      {followActive ? 'Calling' : 'Call'}
                    </button>
                  )}
                  {!mounted && nearHorse && onFeedHorse && (
                    <button
                      type="button"
                      aria-label="Feed steed"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFeedHorse();
                      }}
                      className="px-2 py-1 rounded-full bg-midnight/85 text-amber-300 border border-amber-400/50 font-sub font-semibold text-[10px] uppercase tracking-wider flex items-center gap-1 touch-manipulation"
                    >
                      <Heart className="w-3 h-3" />
                      Treat
                    </button>
                  )}
                  {!mounted && nearHorse && onGroomHorse && (
                    <button
                      type="button"
                      aria-label="Groom steed"
                      onClick={(e) => {
                        e.stopPropagation();
                        onGroomHorse();
                      }}
                      className="px-2 py-1 rounded-full bg-midnight/85 text-emerald-300 border border-emerald-400/50 font-sub font-semibold text-[10px] uppercase tracking-wider flex items-center gap-1 touch-manipulation"
                    >
                      <Sparkles className="w-3 h-3" />
                      Groom
                    </button>
                  )}
                  {(mounted || nearHorse) && (
                    <button
                      type="button"
                      aria-label={mounted ? 'Dismount steed' : 'Mount steed'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMountToggle();
                      }}
                      className="px-2.5 py-1 rounded-full bg-gold/90 text-obsidian border border-gold-bright font-sub font-bold text-[10px] uppercase tracking-wider shadow-gold touch-manipulation"
                    >
                      {mounted ? 'Dismount' : 'Mount'}
                    </button>
                  )}
                  {worldInteractLabel && onWorldInteract && (
                    <button
                      type="button"
                      aria-label={worldInteractLabel}
                      onClick={(e) => {
                        e.stopPropagation();
                        onWorldInteract();
                      }}
                      className="px-2.5 py-1 rounded-full bg-cyan-electric/90 text-obsidian border border-cyan-mist font-sub font-bold text-[10px] uppercase tracking-wider shadow-md touch-manipulation"
                    >
                      Interact
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  aria-label={mounted ? 'Sprint horse' : 'Run on foot'}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleSprint();
                  }}
                  className={`w-14 h-14 [@media(max-height:500px)]:w-12 [@media(max-height:500px)]:h-12 sm:w-16 sm:h-16 rounded-full font-sub font-bold text-[10px] sm:text-[11px] uppercase tracking-wider border flex flex-col items-center justify-center gap-0.5 transition touch-manipulation ${touchSprint
                      ? 'bg-gold text-obsidian border-gold-bright shadow-gold'
                      : 'bg-midnight/85 text-gold border-gold/45 hover:bg-gold/10'
                    }`}
                >
                  <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  {mounted ? 'Gallop' : 'Run'}
                </button>

                <button
                  type="button"
                  aria-label={mounted ? 'Jump horse' : 'Jump on foot'}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    handleJumpTrigger();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  className="w-14 h-14 [@media(max-height:500px)]:w-12 [@media(max-height:500px)]:h-12 sm:w-16 sm:h-16 rounded-full bg-cyan-electric/20 border-2 border-cyan-electric text-cyan-mist font-sub font-bold text-[10px] sm:text-[11px] uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 hover:bg-cyan-electric hover:text-obsidian transition touch-manipulation"
                >
                  <ArrowUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Jump
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="pointer-events-auto mx-auto ny-panel rounded-xl px-4 py-2 backdrop-blur-md border border-cyan-electric/30 text-[11px] font-sub tracking-wide text-slate-300 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-gold font-bold mr-1">W A S D</kbd>
              {mounted ? 'Ride & Steer' : 'Move & Turn'}
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-gold font-bold mr-1">Shift</kbd>
              {mounted ? 'Sprint / Gallop' : 'Run'}
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-gold font-bold mr-1">Space</kbd>
              Jump
            </span>
            {mounted && (
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-mist font-bold mr-1">Q</kbd>
                Walk
              </span>
            )}
            {onMountToggle && (mounted || nearHorse) && (
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-gold font-bold mr-1">E</kbd>
                {mounted ? 'Dismount' : 'Mount'}
              </span>
            )}
            {!mounted && onCallHorse && (
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-mist font-bold mr-1">V</kbd>
                {followActive ? 'Stop Follow' : 'Call Steed'}
              </span>
            )}
            {!mounted && nearHorse && onFeedHorse && (
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-bold mr-1">F</kbd>
                Treat
              </span>
            )}
            {!mounted && nearHorse && onGroomHorse && (
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-bold mr-1">G</kbd>
                Groom
              </span>
            )}
            {onCycleCamera && (
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-mist font-bold mr-1">C</kbd>
                Camera
              </span>
            )}
            {onToggleAtlas && (
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-bold mr-1">J</kbd>
                Atlas
              </span>
            )}
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-mist font-bold mr-1">Mouse Drag / Wheel</kbd>
              Rotate &amp; Zoom
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

