import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  type EnvironmentalAudioState,
  type HoofSurfaceType,
  NylarionAudioEngine,
} from '../three/AudioEngine';

interface AudioContextValue {
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  toggleMute: () => void;
  setMuted: (mute: boolean) => void;
  setMusicVolume: (v: number) => void;
  setSfxVolume: (v: number) => void;
  playChime: (pitch?: number) => void;
  playHoofStep: (intensity?: number, surface?: HoofSurfaceType, isSkid?: boolean) => void;
  playHorseVoiceCue: (kind: 'nicker' | 'whinny' | 'snort' | 'drink' | 'groom') => void;
  playThunder: (intensity?: number) => void;
  playWildlifeCue: (kind: 'bird' | 'eagle' | 'raven' | 'seagull' | 'rustle' | 'wolf' | 'none', isWingFlap?: boolean) => void;
  setEnvironmentState: (state: EnvironmentalAudioState) => void;
}

const AudioCtx = createContext<AudioContextValue | null>(null);

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const engineRef = useRef<NylarionAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new NylarionAudioEngine();
  }

  // Strictly muted by default (Requirement 10: no autoplay with sound)
  const [muted, setMutedState] = useState(true);
  const [musicVolume, setMusicVolumeState] = useState(0.35);
  const [sfxVolume, setSfxVolumeState] = useState(0.55);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) engineRef.current?.suspendForBackground();
      else engineRef.current?.resumeFromBackground();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      engineRef.current?.destroy();
    };
  }, []);

  const value = useMemo<AudioContextValue>(
    () => ({
      muted,
      musicVolume,
      sfxVolume,
      setMuted: (next: boolean) => {
        setMutedState(next);
        engineRef.current?.setMuted(next);
      },
      toggleMute: () => {
        setMutedState((prev) => {
          const next = !prev;
          engineRef.current?.setMuted(next);
          if (!next) {
            setTimeout(() => engineRef.current?.playChime(1.0), 60);
          }
          return next;
        });
      },
      setMusicVolume: (v: number) => {
        setMusicVolumeState(v);
        engineRef.current?.setMusicVolume(v);
      },
      setSfxVolume: (v: number) => {
        setSfxVolumeState(v);
        engineRef.current?.setSfxVolume(v);
      },
      playChime: (pitch = 1) => engineRef.current?.playChime(pitch),
      playHoofStep: (intensity = 0.5, surface?: HoofSurfaceType, isSkid = false) =>
        engineRef.current?.playHoofStep(intensity, surface, isSkid),
      playHorseVoiceCue: (kind) => engineRef.current?.playHorseVoiceCue(kind),
      playThunder: (intensity = 0.8) => engineRef.current?.playThunder(intensity),
      playWildlifeCue: (kind, isWingFlap) => engineRef.current?.playWildlifeCue(kind, isWingFlap),
      setEnvironmentState: (state: EnvironmentalAudioState) =>
        engineRef.current?.setEnvironmentState(state),
    }),
    [muted, musicVolume, sfxVolume]
  );

  return <AudioCtx.Provider value={value}>{children}</AudioCtx.Provider>;
};

export function useStudioAudio() {
  const ctx = useContext(AudioCtx);
  if (!ctx) throw new Error('useStudioAudio must be used inside AudioProvider');
  return ctx;
}
