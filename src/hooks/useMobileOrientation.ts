import { useEffect, useState } from 'react';

export interface MobileOrientationState {
  isMobileDevice: boolean;
  isPortrait: boolean;
  isLandscape: boolean;
}

function readMobileOrientation(): MobileOrientationState {
  if (typeof window === 'undefined') {
    return { isMobileDevice: false, isPortrait: false, isLandscape: true };
  }

  let width = window.innerWidth || document.documentElement?.clientWidth || 1024;
  let height = window.innerHeight || document.documentElement?.clientHeight || 768;

  try {
    // visualViewport can stay accurate during iPhone Safari toolbar transitions when both are valid
    const vv = window.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0 && Math.abs(vv.width - width) < 40) {
      width = vv.width;
    }
  } catch {
    // ignore visualViewport errors
  }

  let isCoarse = false;
  let isHoverNone = false;
  let portraitByMedia: boolean | null = null;
  try {
    isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    isHoverNone = window.matchMedia?.('(hover: none)').matches ?? false;
    const mqPortrait = window.matchMedia?.('(orientation: portrait)');
    if (mqPortrait && typeof mqPortrait.matches === 'boolean') {
      portraitByMedia = mqPortrait.matches;
    }
  } catch {
    // ignore matchMedia failures
  }

  let hasTouch = false;
  try {
    hasTouch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
  } catch {
    // ignore navigator check errors
  }

  const minDim = Math.min(width, height);
  // Treat handheld touch devices (phones & small portrait tablets <= 768px short edge) as mobile
  // while leaving desktop viewports (even narrow non-touch browser windows) unaffected.
  const isMobileDevice = (isCoarse || (hasTouch && isHoverNone)) && minDim <= 768;

  // Prefer live layout dimensions (works reliably in both Safari rotation and DevTools/Playwright setViewportSize)
  const isPortrait = height !== width ? height > width : Boolean(portraitByMedia);

  return {
    isMobileDevice,
    isPortrait,
    isLandscape: !isPortrait,
  };
}

/**
 * Tracks mobile touch capability and live portrait/landscape orientation reliably
 * on iPhone Safari, Android Chrome, installed PWAs, and Playwright emulation.
 */
export function useMobileOrientation(): MobileOrientationState {
  const [state, setState] = useState<MobileOrientationState>(() => readMobileOrientation());

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let timerA: number | undefined;
    let timerB: number | undefined;

    const sync = () => {
      const next = readMobileOrientation();
      setState((prev) =>
        prev.isMobileDevice === next.isMobileDevice && prev.isPortrait === next.isPortrait ? prev : next
      );
    };

    // iOS Safari sometimes finishes updating innerWidth/innerHeight ~100-250ms after orientationchange
    const syncDelayed = () => {
      sync();
      if (timerA) window.clearTimeout(timerA);
      if (timerB) window.clearTimeout(timerB);
      timerA = window.setTimeout(sync, 120);
      timerB = window.setTimeout(sync, 280);
    };

    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', syncDelayed);
    window.visualViewport?.addEventListener('resize', sync);

    let mqPortrait: MediaQueryList | undefined;
    try {
      mqPortrait = window.matchMedia?.('(orientation: portrait)');
      mqPortrait?.addEventListener?.('change', syncDelayed);
    } catch {
      // ignore legacy Safari addEventListener fallback
    }

    let screenOrient: ScreenOrientation | undefined;
    try {
      screenOrient = window.screen?.orientation;
      screenOrient?.addEventListener?.('change', syncDelayed);
    } catch {
      // ignore unavailable Screen Orientation API
    }

    sync();

    return () => {
      if (timerA) window.clearTimeout(timerA);
      if (timerB) window.clearTimeout(timerB);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', syncDelayed);
      window.visualViewport?.removeEventListener('resize', sync);
      mqPortrait?.removeEventListener?.('change', syncDelayed);
      screenOrient?.removeEventListener?.('change', syncDelayed);
    };
  }, []);

  return state;
}

/** Best-effort optional orientation lock for supported PWA / Android browsers (no-op on iOS Safari). */
export function tryLockLandscapeOrientation(): void {
  if (typeof window === 'undefined') return;
  try {
    const orient = window.screen?.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    if (orient && typeof orient.lock === 'function') {
      void orient.lock('landscape').catch(() => {});
    }
  } catch {
    // gracefully ignore on iOS Safari / desktop browsers
  }
}

/** Prevent Safari rubber-band scrolling and pinch/gesture zoom while mobile gameplay fullscreen/overlay is active. */
export function useGameplayScrollAndZoomLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return undefined;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    const onGesture = (e: Event) => {
      e.preventDefault();
    };

    const onTouchMove = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-allow-touch-scroll="true"]')) return;
      e.preventDefault();
    };

    document.addEventListener('gesturestart', onGesture, { passive: false });
    document.addEventListener('gesturechange', onGesture, { passive: false });
    document.addEventListener('gestureend', onGesture, { passive: false });
    document.addEventListener('touchmove', onTouchMove, { passive: false });

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      document.removeEventListener('gesturestart', onGesture);
      document.removeEventListener('gesturechange', onGesture);
      document.removeEventListener('gestureend', onGesture);
      document.removeEventListener('touchmove', onTouchMove);
    };
  }, [locked]);
}

