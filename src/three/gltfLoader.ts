import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Creates a pure CSP-safe GLTFLoader (no runtime WebAssembly instantiation needed).
 */
export function createConfiguredGltfLoader(): GLTFLoader {
  return new GLTFLoader();
}

/**
 * Yields back to the browser event loop / next animation frame so GPU shader
 * compilations and texture uploads spread smoothly across frames without stalls.
 */
export function yieldToNextFrame(extraMs = 0): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      if (extraMs > 0) {
        setTimeout(resolve, extraMs);
      } else {
        resolve();
      }
    };
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => finish());
    } else {
      setTimeout(finish, 16);
    }
  });
}

export interface StaggeredQueueOptions<T, R> {
  items: readonly T[];
  concurrency?: number;
  yieldMs?: number;
  isAlive: () => boolean;
  loadItem: (item: T, index: number) => Promise<R | null>;
  onResult: (result: R, item: T, index: number) => void;
}

/**
 * Processes prioritized asset loads with bounded concurrency and inter-asset
 * animation-frame yields to prevent simultaneous decode/texSubImage2D spikes.
 */
export async function runStaggeredQueue<T, R>({
  items,
  concurrency = 2,
  yieldMs = 12,
  isAlive,
  loadItem,
  onResult,
}: StaggeredQueueOptions<T, R>): Promise<void> {
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));

  const worker = async () => {
    while (isAlive()) {
      const idx = cursor++;
      if (idx >= items.length) return;
      try {
        const res = await loadItem(items[idx], idx);
        if (!isAlive()) return;
        if (res !== null) {
          onResult(res, items[idx], idx);
        }
      } catch {
        // Resilient per-asset skip keeps remaining world props loading cleanly
      }
      if (!isAlive()) return;
      await yieldToNextFrame(yieldMs);
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}
