import { useEffect, useRef, type MutableRefObject } from 'react';
import type { ExploreControlInput } from './RiggedWhiteHorse';

export interface ExploreExtraKeyHandlers {
  onCycleCamera?: () => void;
  onMountToggle?: () => void;
  onCallHorse?: () => void;
  onFeedHorse?: () => void;
  onGroomHorse?: () => void;
  onInteract?: () => void;
  onToggleAtlas?: () => void;
}

/** Shared keyboard WASD / Arrows / Shift / Space / Escape listener for horse riding modes. */
export function useExploreKeyboard(
  active: boolean,
  blocked: boolean,
  exploreInputRef: MutableRefObject<ExploreControlInput>,
  onExit: () => void,
  extraHandlers?: ExploreExtraKeyHandlers
): void {
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const extraRef = useRef(extraHandlers);
  extraRef.current = extraHandlers;

  useEffect(() => {
    const resetInput = () => {
      exploreInputRef.current.forward = 0;
      exploreInputRef.current.turn = 0;
      exploreInputRef.current.sprint = false;
      exploreInputRef.current.jumpQueued = false;
      exploreInputRef.current.walk = false;
    };

    if (!active || blocked) {
      resetInput();
      return;
    }

    let walkToggle = false;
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
      exploreInputRef.current.walk = walkToggle || keys.has('AltLeft') || keys.has('AltRight');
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
        e.code === 'ArrowRight' ||
        e.code === 'AltLeft' ||
        e.code === 'AltRight'
      ) {
        e.preventDefault();
      }
      if (e.code === 'KeyQ' && !e.repeat) {
        walkToggle = !walkToggle;
      }
      if (e.code === 'KeyC' && !e.repeat) {
        extraRef.current?.onCycleCamera?.();
      }
      if (e.code === 'KeyE' && !e.repeat) {
        extraRef.current?.onMountToggle?.();
      }
      if (e.code === 'KeyV' && !e.repeat) {
        extraRef.current?.onCallHorse?.();
      }
      if (e.code === 'KeyF' && !e.repeat) {
        extraRef.current?.onFeedHorse?.();
      }
      if (e.code === 'KeyG' && !e.repeat) {
        extraRef.current?.onGroomHorse?.();
      }
      if (e.code === 'KeyR' && !e.repeat) {
        extraRef.current?.onInteract?.();
      }
      if ((e.code === 'KeyJ' || e.code === 'KeyM') && !e.repeat) {
        extraRef.current?.onToggleAtlas?.();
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
      walkToggle = false;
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

