import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import type {
  AnnouncementItem,
  ChapterId,
  GameProject,
  GraphicsQuality,
  HealthResponse,
  StudioSection,
} from '../types/studio';

export type GaitPanelMode = 'realm' | 'planet';

interface StudioContextValue {
  projects: GameProject[];
  announcements: AnnouncementItem[];
  sections: Record<string, StudioSection>;
  health: HealthResponse | null;
  loading: boolean;
  error: string | null;
  quality: GraphicsQuality;
  setQuality: (q: GraphicsQuality) => void;
  reducedMotion: boolean;
  activeChapter: ChapterId;
  setActiveChapter: (c: ChapterId) => void;
  gaitMixerAvailable: boolean;
  gaitMixerMode: GaitPanelMode;
  gaitMixerOpen: boolean;
  setGaitMixerOpen: (open: boolean) => void;
  toggleGaitMixer: () => void;
  registerGaitMixer: (mode?: GaitPanelMode) => () => void;
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
  guidePromptSeed: string;
  askStudioGuide: (prompt?: string) => void;
  refreshData: () => Promise<void>;
}

const StudioCtx = createContext<StudioContextValue | null>(null);

function detectInitialQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  const saved = window.localStorage.getItem('nylarion_quality');
  if (saved === 'low' || saved === 'medium' || saved === 'high' || saved === 'ultra') return saved;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return 'low';
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const shortestEdge = Math.min(window.innerWidth, window.innerHeight);
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
  if (shortestEdge < 768 || coarsePointer || (typeof mem === 'number' && mem <= 4)) return 'low';
  return 'medium';
}

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<GameProject[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [sections, setSections] = useState<Record<string, StudioSection>>({});
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quality, setQualityState] = useState<GraphicsQuality>(detectInitialQuality);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeChapter, setActiveChapter] = useState<ChapterId>(1);
  const [gaitMixerAvailable, setGaitMixerAvailable] = useState(false);
  const [gaitMixerMode, setGaitMixerMode] = useState<GaitPanelMode>('realm');
  const [gaitMixerOpen, setGaitMixerOpen] = useState(false);
  const gaitMixerMountCountRef = useRef(0);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guidePromptSeed, setGuidePromptSeed] = useState('');

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [projRes, studioRes, healthRes] = await Promise.all([
        api.getProjects(),
        api.getStudio(),
        api.getHealth(),
      ]);
      setProjects(projRes.projects);
      setSections(studioRes.sections);
      setAnnouncements(studioRes.announcements);
      setHealth(healthRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Nylarion studio server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const setQuality = useCallback((q: GraphicsQuality) => {
    setQualityState(q);
    try {
      window.localStorage.setItem('nylarion_quality', q);
    } catch {
      // ignore storage failure
    }
  }, []);

  const registerGaitMixer = useCallback((mode: GaitPanelMode = 'realm') => {
    gaitMixerMountCountRef.current += 1;
    setGaitMixerAvailable(true);
    setGaitMixerMode(mode);
    setGaitMixerOpen(false);
    return () => {
      gaitMixerMountCountRef.current = Math.max(0, gaitMixerMountCountRef.current - 1);
      if (gaitMixerMountCountRef.current === 0) {
        setGaitMixerAvailable(false);
        setGaitMixerOpen(false);
      }
    };
  }, []);

  const toggleGaitMixer = useCallback(() => {
    setGaitMixerOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return next;
    });
  }, []);

  const askStudioGuide = useCallback((prompt = '') => {
    setGuidePromptSeed(prompt);
    setGuideOpen(true);
  }, []);

  return (
    <StudioCtx.Provider
      value={{
        projects,
        announcements,
        sections,
        health,
        loading,
        error,
        quality,
        setQuality,
        reducedMotion,
        activeChapter,
        setActiveChapter,
        gaitMixerAvailable,
        gaitMixerMode,
        gaitMixerOpen,
        setGaitMixerOpen,
        toggleGaitMixer,
        registerGaitMixer,
        guideOpen,
        setGuideOpen,
        guidePromptSeed,
        askStudioGuide,
        refreshData,
      }}
    >
      {children}
    </StudioCtx.Provider>
  );
};

export function useStudio() {
  const ctx = useContext(StudioCtx);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}

