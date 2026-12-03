import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Gamepad2, LogOut, Zap } from 'lucide-react';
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
      className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6"
    >
      {/* Compact Riding HUD Banner */}
      <div className="flex flex-wrap items-start justify-between gap-3 pt-16 sm:pt-0">
        <div className="pointer-events-auto ny-panel rounded-xl px-4 py-2.5 backdrop-blur-md flex flex-wrap items-center gap-3 border border-gold/40">
          <div>
            <span className="block font-sub text-[10px] tracking-[0.2em] uppercase text-gold">
              Player Riding Mode · {telemetry.areaName}
            </span>
            <div className="flex items-center gap-2.5 mt-0.5 text-xs text-slate-200 font-sub font-semibold">
              <span className="text-cyan-mist">{telemetry.gait.toUpperCase()}</span>
              <span className="text-slate-500">•</span>
              <span>{telemetry.speedKmh} km/h</span>
              {telemetry.subtitle && (
                <>
                  <span className="text-slate-500">•</span>
                  <span className="text-slate-300 font-normal">{telemetry.subtitle}</span>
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTouchPad((s) => !s)}
              aria-label="Toggle touch riding controls"
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-sub font-semibold uppercase tracking-wider border flex items-center gap-1 transition ${
                showTouchPad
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
              className="px-3 py-1.5 rounded-lg bg-gold text-obsidian font-sub font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 hover:brightness-110 transition shadow-gold"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit Explore
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Controls: Virtual Joystick / Sprint / Jump (Mobile & Touch) + Compact Key Guide (Desktop) */}
      <div className="flex items-end justify-between gap-4 pb-20 sm:pb-24">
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
              className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-cyan-electric/45 bg-midnight/75 backdrop-blur-md flex items-center justify-center touch-none select-none shadow-lg"
            >
              <div className="w-14 h-14 rounded-full border border-white/10" />
              <div
                style={{
                  transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                }}
                className="absolute w-11 h-11 rounded-full bg-gradient-to-br from-gold to-amber-500 border border-gold-bright shadow-gold pointer-events-none"
              />
            </div>

            {/* Mobile Action Buttons: Sprint Toggle & Jump */}
            <div className="pointer-events-auto flex items-center gap-3">
              <button
                type="button"
                aria-label="Sprint horse"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleSprint();
                }}
                className={`w-16 h-16 rounded-full font-sub font-bold text-[11px] uppercase tracking-wider border flex flex-col items-center justify-center gap-0.5 transition touch-manipulation ${
                  touchSprint
                    ? 'bg-gold text-obsidian border-gold-bright shadow-gold'
                    : 'bg-midnight/85 text-gold border-gold/45 hover:bg-gold/10'
                }`}
              >
                <Zap className="w-4 h-4" />
                Gallop
              </button>

              <button
                type="button"
                aria-label="Jump horse"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  handleJumpTrigger();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                }}
                className="w-16 h-16 rounded-full bg-cyan-electric/20 border-2 border-cyan-electric text-cyan-mist font-sub font-bold text-[11px] uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 hover:bg-cyan-electric hover:text-obsidian transition touch-manipulation"
              >
                <ArrowUp className="w-4 h-4" />
                Jump
              </button>
            </div>
          </>
        ) : (
          <div className="pointer-events-auto mx-auto ny-panel rounded-xl px-4 py-2 backdrop-blur-md border border-cyan-electric/30 text-[11px] font-sub tracking-wide text-slate-300 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-gold font-bold mr-1">W A S D</kbd>
              Ride &amp; Steer
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-gold font-bold mr-1">Shift</kbd>
              Sprint / Gallop
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-gold font-bold mr-1">Space</kbd>
              Jump
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-mist font-bold mr-1">Mouse Drag / Wheel</kbd>
              Rotate &amp; Zoom Camera
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

