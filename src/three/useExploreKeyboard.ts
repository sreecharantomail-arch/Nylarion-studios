import { useEffect, useRef, type MutableRefObject } from 'react';
import type { ExploreControlInput } from './RiggedWhiteHorse';

/** Shared keyboard WASD / Arrows / Shift / Space / Escape listener for horse riding modes. */
export function useExploreKeyboard(
  active: boolean,
  blocked: boolean,
  exploreInputRef: MutableRefObject<ExploreControlInput>,
  onExit: () => void
): void {
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  useEffect(() => {
    const resetInput = () => {
      exploreInputRef.current.forward = 0;
      exploreInputRef.current.turn = 0;
      exploreInputRef.current.sprint = false;
      exploreInputRef.current.jumpQueued = false;
    };

    if (!active || blocked) {
      resetInput();
      return;
    }

    const keys = new Set<string>();
    const syncKeys = () => {
      const fwd =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const trn =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      exploreInputRef.current.forward = fwd;
      exploreInputRef.current.turn = trn;
      exploreInputRef.current.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    };

    const isEditable = (el: EventTarget | null) =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement ||
      (el instanceof HTMLElement && el.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      if (e.code === 'Escape') {
        onExitRef.current();
        return;
      }
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      if (e.code === 'Space' && !e.repeat) {
        exploreInputRef.current.jumpQueued = true;
      }
      keys.add(e.code);
      syncKeys();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      syncKeys();
    };

    const onBlur = () => {
      keys.clear();
      resetInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      resetInput();
    };
  }, [active, blocked, exploreInputRef]);
}

