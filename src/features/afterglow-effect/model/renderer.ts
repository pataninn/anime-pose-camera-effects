import {
  getCanvasBackingSize,
  mapNormalizedPoint,
  type DisplayTransform,
  type NormalizedPoint,
} from '@/shared/lib/display-transform';
import { drawAfterglow } from '../lib/draw-afterglow';
import { MAX_EFFECT_FRAME_GAP_MS, sampleAfterglow } from './animation';

export interface AfterglowStart {
  readonly anchor: NormalizedPoint;
  readonly startedAtMs?: number;
  readonly reducedMotion?: boolean;
}

export interface AfterglowRenderer {
  start(options: AfterglowStart): boolean;
  resize(transform: DisplayTransform, dpr?: number): void;
  clear(): void;
  dispose(): void;
}

export interface AfterglowClock {
  readonly now?: () => number;
  readonly requestFrame?: (callback: FrameRequestCallback) => number;
  readonly cancelFrame?: (handle: number) => void;
}

interface ActiveBurst {
  readonly anchor: NormalizedPoint;
  readonly startedAtMs: number;
  readonly reducedMotion: boolean;
}

export function createAfterglowRenderer(canvas: HTMLCanvasElement, clock: AfterglowClock = {}): AfterglowRenderer | null {
  const availableContext = canvas.getContext('2d');
  if (!availableContext) return null;
  const context = availableContext;
  const now = clock.now ?? (() => performance.now());
  const requestFrame = clock.requestFrame ?? ((callback) => requestAnimationFrame(callback));
  const cancelFrame = clock.cancelFrame ?? ((handle) => cancelAnimationFrame(handle));
  const ownerDocument = canvas.ownerDocument;
  let transform: DisplayTransform | null = null;
  let dpr = 1;
  let active: ActiveBurst | null = null;
  let handle: number | null = null;
  let lastFrameAtMs: number | null = null;
  let generation = 0;
  let disposed = false;

  function erase(): void {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function clear(): void {
    generation += 1;
    if (handle !== null) cancelFrame(handle);
    handle = null;
    active = null;
    lastFrameAtMs = null;
    erase();
  }

  function render(timestampMs: number, expectedGeneration: number): void {
    if (disposed || generation !== expectedGeneration || !active || !transform) return;
    handle = null;
    if (!Number.isFinite(timestampMs) || ownerDocument.hidden ||
        (lastFrameAtMs !== null && (timestampMs < lastFrameAtMs || timestampMs - lastFrameAtMs > MAX_EFFECT_FRAME_GAP_MS))) {
      clear();
      return;
    }
    lastFrameAtMs = timestampMs;
    const frame = sampleAfterglow(timestampMs - active.startedAtMs, active.reducedMotion);
    const anchor = mapNormalizedPoint(active.anchor, transform);
    erase();
    if (!frame || !anchor) {
      active = null;
      return;
    }
    drawAfterglow(context, anchor, Math.min(transform.displayWidthPx, transform.displayHeightPx) * 0.51, frame);
    // Use the same clock as start/trigger events: a RAF timestamp can predate a click within its frame.
    handle = requestFrame(() => render(now(), expectedGeneration));
  }

  function start(options: AfterglowStart): boolean {
    if (disposed || !transform || ownerDocument.hidden) return false;
    const { x, y } = options.anchor;
    const timestampMs = options.startedAtMs ?? now();
    if (![x, y, timestampMs].every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1) return false;
    clear();
    active = { anchor: { x, y }, startedAtMs: timestampMs, reducedMotion: options.reducedMotion ?? false };
    render(now(), generation);
    return active !== null;
  }

  function resize(nextTransform: DisplayTransform, nextDpr = 1): void {
    if (disposed) return;
    const backing = getCanvasBackingSize(nextTransform.displayWidthPx, nextTransform.displayHeightPx, nextDpr);
    if (!backing) {
      clear();
      transform = null;
      return;
    }
    transform = { ...nextTransform };
    dpr = backing.dpr;
    canvas.width = backing.width;
    canvas.height = backing.height;
    canvas.style.width = `${nextTransform.displayWidthPx}px`;
    canvas.style.height = `${nextTransform.displayHeightPx}px`;
    erase();
  }

  function onVisibilityChange(): void {
    if (ownerDocument.hidden) clear();
  }
  ownerDocument.addEventListener('visibilitychange', onVisibilityChange);

  function dispose(): void {
    if (disposed) return;
    clear();
    disposed = true;
    transform = null;
    ownerDocument.removeEventListener('visibilitychange', onVisibilityChange);
  }

  return { start, resize, clear, dispose };
}
