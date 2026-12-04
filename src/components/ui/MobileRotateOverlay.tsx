import React from 'react';
import { RotateCcw } from 'lucide-react';

interface Props {
  visible: boolean;
}

export const MobileRotateOverlay: React.FC<Props> = ({ visible }) => {
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rotate your device to landscape orientation"
      data-testid="mobile-rotate-overlay"
      style={{
        paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
      }}
      className="fixed inset-0 z-[100] w-screen h-[100dvh] bg-[#03050c]/98 backdrop-blur-2xl flex flex-col items-center justify-center text-center ny-game-surface overflow-hidden"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(0,232,255,0.14),rgba(226,184,87,0.06)_38%,transparent_70%)]" />

      <div className="relative max-w-sm w-full flex flex-col items-center gap-6 px-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/brand/nylarion-emblem.png"
            alt="Nylarion Studios"
            className="w-9 h-9 object-contain drop-shadow-[0_0_14px_rgba(0,232,255,0.45)]"
          />
          <span className="font-tech text-xs tracking-[0.28em] uppercase text-gold">
            Nylarion Studios
          </span>
        </div>

        {/* Clear animated rotating-phone illustration */}
        <div className="relative w-32 h-32 flex items-center justify-center">
          <div className="absolute inset-2 rounded-full border border-cyan-electric/25 bg-midnight/60 shadow-[0_0_40px_rgba(0,232,255,0.18)]" />
          <div className="ny-rotate-phone-anim relative w-14 h-24 rounded-2xl border-2 border-cyan-mist bg-gradient-to-b from-midnight to-abyss shadow-[0_0_24px_rgba(0,232,255,0.35)] flex flex-col items-center justify-between p-2">
            <span className="w-5 h-1 rounded-full bg-gold/80" />
            <img
              src="/assets/brand/nylarion-emblem.png"
              alt=""
              className="w-6 h-6 object-contain opacity-90"
            />
            <span className="w-4 h-0.5 rounded-full bg-cyan-mist/65" />
          </div>
          <RotateCcw
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 w-7 h-7 text-gold drop-shadow-[0_0_10px_rgba(226,184,87,0.55)]"
          />
        </div>

        <div className="space-y-3">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[0.08em] uppercase ny-heading-gradient leading-snug">
            ROTATE YOUR DEVICE TO ENTER NYLARION
          </h2>
          <p className="font-sub text-sm sm:text-base text-slate-300 leading-relaxed">
            Turn your phone horizontally to begin your adventure.
          </p>
        </div>

        <div className="px-4 py-1.5 rounded-full border border-cyan-electric/30 bg-midnight/75 font-sub text-[11px] font-semibold tracking-[0.2em] uppercase text-cyan-mist">
          Landscape Mode Required
        </div>
      </div>
    </div>
  );
};

