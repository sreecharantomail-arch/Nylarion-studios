import React, { useState } from 'react';
import { Activity, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { useStudioAudio } from '../../context/AudioContext';
import { type GaitPanelMode, useStudio } from '../../context/StudioContext';
import type { GraphicsQuality } from '../../types/studio';

const GAIT_BUTTON_META: Record<
  GaitPanelMode,
  {
    shortLabel: string;
    fullLabel: string;
    panelId: string;
    openLabel: string;
    closeLabel: string;
    openTitle: string;
    closeTitle: string;
  }
> = {
  realm: {
    shortLabel: 'Gait',
    fullLabel: 'Gait Mixer',
    panelId: 'skeletal-gait-mixer-panel',
    openLabel: 'Open skeletal gait mixer',
    closeLabel: 'Close skeletal gait mixer',
    openTitle: 'Open Skeletal Gait Mixer',
    closeTitle: 'Close Skeletal Gait Mixer',
  },
  planet: {
    shortLabel: 'Steed',
    fullLabel: 'Steed Rig',
    panelId: 'spherical-steed-rig-panel',
    openLabel: 'Open spherical steed rig',
    closeLabel: 'Close spherical steed rig',
    openTitle: 'Open Spherical Steed Rig',
    closeTitle: 'Close Spherical Steed Rig',
  },
};

export const StudioControls: React.FC = () => {
  const { muted, toggleMute, musicVolume, setMusicVolume, sfxVolume, setSfxVolume } = useStudioAudio();
  const { quality, setQuality, gaitMixerAvailable, gaitMixerMode, gaitMixerOpen, toggleGaitMixer } = useStudio();
  const [open, setOpen] = useState(false);
  const mixerMeta = GAIT_BUTTON_META[gaitMixerMode];

  return (
    <div className="relative flex items-center gap-1.5 sm:gap-2">
      {gaitMixerAvailable && (
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            toggleGaitMixer();
          }}
          aria-label={gaitMixerOpen ? mixerMeta.closeLabel : mixerMeta.openLabel}
          aria-expanded={gaitMixerOpen}
          aria-controls={mixerMeta.panelId}
          title={gaitMixerOpen ? mixerMeta.closeTitle : mixerMeta.openTitle}
          className={`h-9 px-2.5 rounded-lg border text-xs font-sub font-semibold tracking-wider uppercase flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
            gaitMixerOpen
              ? 'border-cyan-electric/60 bg-cyan-electric/15 text-cyan-mist shadow-cyan'
              : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-cyan-electric/50 hover:text-white'
          }`}
        >
          <Activity className="w-4 h-4 shrink-0" />
          <span className="hidden xl:inline 2xl:hidden">{mixerMeta.shortLabel}</span>
          <span className="hidden 2xl:inline">{mixerMeta.fullLabel}</span>
        </button>
      )}

      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? 'Unmute studio audio' : 'Mute studio audio'}
        title={muted ? 'Enable subtle realm audio (muted by default)' : 'Mute realm audio'}
        className={`h-9 px-2.5 rounded-lg border text-xs font-sub font-semibold tracking-wider uppercase flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
          muted
            ? 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-cyan-electric/50 hover:text-white'
            : 'border-cyan-electric/60 bg-cyan-electric/15 text-cyan-mist shadow-cyan'
        }`}
      >
        {muted ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0" />}
        <span className="hidden xl:inline">{muted ? 'Sound Off' : 'Sound On'}</span>
      </button>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Graphics and audio settings"
        aria-expanded={open}
        title="Graphics quality & audio levels"
        className="h-9 px-2.5 rounded-lg border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-gold/60 hover:text-gold text-xs font-sub font-semibold tracking-wider uppercase flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{quality}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Audio and Graphics Settings"
          className="absolute right-0 top-11 w-72 ny-panel rounded-xl p-4 z-50 space-y-4"
        >
          <div>
            <p className="font-sub text-[11px] tracking-[0.22em] uppercase text-gold mb-2">
              3D Graphics Quality
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setQuality(tier)}
                  className={`py-1.5 rounded text-[11px] font-sub font-bold uppercase tracking-wider transition ${
                    quality === tier
                      ? 'bg-cyan-electric text-obsidian'
                      : 'bg-slate-900/90 text-slate-300 border border-slate-700 hover:border-cyan-electric/50'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div className="ny-divider" />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-sub text-[11px] tracking-[0.22em] uppercase text-cyan-mist">
                Realm Audio
              </span>
              <button
                type="button"
                onClick={toggleMute}
                className="text-xs font-sub font-semibold text-gold hover:underline"
              >
                {muted ? 'Unmute' : 'Mute'}
              </button>
            </div>
            <label className="block text-xs text-slate-300">
              <span className="flex justify-between mb-1">
                <span>Ambience & Score</span>
                <span>{Math.round(musicVolume * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                onChange={(e) => setMusicVolume(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="block text-xs text-slate-300">
              <span className="flex justify-between mb-1">
                <span>Hooves & UI Effects</span>
                <span>{Math.round(sfxVolume * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sfxVolume}
                onChange={(e) => setSfxVolume(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};

