import { getCanvasBackingSize, type DisplayTransform } from '@/shared/lib/display-transform';
import { projectAuraLayout, type AuraLayout, type LiveAuraLayout } from '@/shared/lib/aura-layout';
import { drawAfterglow, prepareAfterglow } from '../lib/draw-afterglow';
import { fitPreviewProjection } from '../lib/fit-preview';
import { AFTERGLOW_PREVIEW_DURATION_MS, MAX_EFFECT_FRAME_GAP_MS, sampleAfterglow } from './animation';
import { createPersonCompositor, validMaskedFrame, type OwnedMaskedFrame } from '@/shared/lib/masked-frame';
export interface MaskedAuraFrame { readonly image: OwnedMaskedFrame; readonly layout: LiveAuraLayout }

export interface AfterglowRenderer {
  getMode?(): 'idle' | 'preview' | 'overlay' | 'masked';
  startLive(packet: LiveAuraLayout, options?: { readonly startedAtMs?: number; readonly reducedMotion?: boolean }): boolean;
  updateLayout(packet: LiveAuraLayout): void;
  release(): void;
  preview(layout: AuraLayout, options?: { readonly durationMs?: number; readonly reducedMotion?: boolean }): boolean;
  resize(transform: DisplayTransform, dpr?: number): void;
  clear(): void;
  dispose(): void;
  setMaskedFrame?(frame: MaskedAuraFrame | null): void;
}
export interface AfterglowClock {
  readonly now?: () => number;
  readonly requestFrame?: (callback: FrameRequestCallback) => number;
  readonly cancelFrame?: (handle: number) => void;
}
interface ActiveAura {
  readonly mode: 'live' | 'preview';
  readonly startedAtMs: number;
  readonly reducedMotion: boolean;
  readonly previewDurationMs: number;
  current: AuraLayout;
  target: AuraLayout;
  packet: LiveAuraLayout | null;
  releasedAtMs: number | null;
}
const POINT_KEYS = ['leftFoot', 'rightFoot', 'groundCenter', 'leftShoulder', 'rightShoulder', 'hipCenter', 'headCrown'] as const;
function copyLayout(layout: AuraLayout): AuraLayout {
  return Object.fromEntries(POINT_KEYS.map((key) => [key, { ...layout[key] }])) as unknown as AuraLayout;
}
function smoothLayout(current: AuraLayout, target: AuraLayout, amount: number): AuraLayout {
  return Object.fromEntries(POINT_KEYS.map((key) => [key, key === 'headCrown' ? { ...target[key] } : { x: current[key].x + (target[key].x - current[key].x) * amount, y: current[key].y + (target[key].y - current[key].y) * amount }])) as unknown as AuraLayout;
}
export function createAfterglowRenderer(canvas: HTMLCanvasElement, clock: AfterglowClock = {}): AfterglowRenderer | null {
  const context = canvas.getContext('2d');
  if (!context) return null;
  prepareAfterglow(context);
  const now = clock.now ?? (() => performance.now());
  const requestFrame = clock.requestFrame ?? ((callback) => requestAnimationFrame(callback));
  const cancelFrame = clock.cancelFrame ?? ((handle) => cancelAnimationFrame(handle));
  let transform: DisplayTransform | null = null;
  let dpr = 1;
  let active: ActiveAura | null = null;
  let handle: number | null = null;
  let lastTime: number | null = null;
  let generation = 0;
  let disposed = false;
  let masked: MaskedAuraFrame | null = null;
  let compositor: ReturnType<typeof createPersonCompositor> | null = null;
  let renderMode: 'idle' | 'preview' | 'overlay' | 'masked' = 'idle';
  function erase(): void {
    context!.setTransform(1, 0, 0, 1, 0, 0); context!.clearRect(0, 0, canvas.width, canvas.height); context!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function clear(): void {
    generation += 1;
    if (handle !== null) cancelFrame(handle);
    handle = null; active = null; lastTime = null; masked = null; renderMode = 'idle'; compositor?.clear(); erase();
  }
  function release(): void { if (active && active.releasedAtMs === null) active.releasedAtMs = now(); }
  function fresh(packet: LiveAuraLayout, time: number): boolean {
    return Number.isFinite(packet.timestampMs) && packet.timestampMs <= time && time - packet.timestampMs <= 200;
  }
  function render(expectedGeneration: number): void {
    if (disposed || expectedGeneration !== generation || !active || !transform) return;
    handle = null;
    const time = now();
    if (!Number.isFinite(time) || canvas.ownerDocument.hidden || (lastTime !== null && (time < lastTime || time - lastTime > MAX_EFFECT_FRAME_GAP_MS))) { clear(); return; }
    const dt = lastTime === null ? 0 : time - lastTime;
    lastTime = time;
    if (active.mode === 'live' && active.packet && !fresh(active.packet, time)) release();
    if (active.mode === 'preview' && time - active.startedAtMs >= active.previewDurationMs) release();
    if (active.releasedAtMs === null) {
      const jump = Math.hypot(active.current.groundCenter.x - active.target.groundCenter.x, active.current.groundCenter.y - active.target.groundCenter.y);
      active.current = jump > 0.22 ? copyLayout(active.target) : smoothLayout(active.current, active.target, 1 - Math.exp(-dt / 75));
    }
    const motionTime = (active.releasedAtMs ?? time) - active.startedAtMs;
    const sample = sampleAfterglow(motionTime, active.reducedMotion, active.releasedAtMs === null ? null : time - active.releasedAtMs);
    const pair = active.mode === 'live' && masked && active.packet && validMaskedFrame(masked.image, transform, time)
      && masked.image.sessionId === active.packet.sessionId && masked.image.sessionId === masked.layout.sessionId
      && masked.image.frameId === masked.layout.frameId && masked.image.timestampMs === masked.layout.timestampMs
      && masked.image.generation === masked.layout.generation && masked.image.generation === active.packet.generation
      && masked.image.sourceWidthPx === masked.layout.sourceWidthPx && masked.image.sourceHeightPx === masked.layout.sourceHeightPx
      ? masked : null;
    const sourceProjection = projectAuraLayout(active.releasedAtMs === null && pair ? pair.layout.layout : active.current, transform);
    const projection = sourceProjection && active.mode === 'preview' ? fitPreviewProjection(sourceProjection, transform) : sourceProjection;
    erase();
    if (!sample || !projection) { active = null; masked = null; renderMode = 'idle'; compositor?.clear(); return; }
    renderMode = active.mode === 'preview' ? 'preview' : 'overlay';
    context!.save();
    context!.beginPath();
    context!.rect(transform.offsetX, transform.offsetY, transform.sourceWidthPx * transform.scale, transform.sourceHeightPx * transform.scale);
    context!.clip();
    if (pair) {
      compositor ??= createPersonCompositor(canvas.ownerDocument);
      if (compositor.prepare(pair.image)) {
        renderMode = 'masked';
        compositor.base(context!, pair.image, transform);
        drawAfterglow(context!, projection, sample, transform, 'rear');
        compositor.outline(context!, transform, sample.opacity);
        compositor.person(context!, transform);
        drawAfterglow(context!, projection, sample, transform, 'front');
      } else drawAfterglow(context!, projection, sample, transform);
    } else { compositor?.clear(); drawAfterglow(context!, projection, sample, transform); }
    context!.restore();
    handle = requestFrame(() => render(expectedGeneration));
  }
  function begin(next: ActiveAura): boolean {
    if (disposed || !transform || canvas.ownerDocument.hidden || !projectAuraLayout(next.current, transform)) return false;
    clear(); active = next; render(generation); return active !== null;
  }
  function startLive(packet: LiveAuraLayout, options: { startedAtMs?: number; reducedMotion?: boolean } = {}): boolean {
    const time = now();
    if (!fresh(packet, time) || !transform || packet.sourceWidthPx !== transform.sourceWidthPx || packet.sourceHeightPx !== transform.sourceHeightPx) return false;
    const startedAtMs = options.startedAtMs ?? time;
    if (!Number.isFinite(startedAtMs) || startedAtMs > time || time - startedAtMs > 250) return false;
    return begin({ mode: 'live', startedAtMs, reducedMotion: options.reducedMotion ?? false, previewDurationMs: 0, current: copyLayout(packet.layout), target: copyLayout(packet.layout), packet: { ...packet, layout: copyLayout(packet.layout) }, releasedAtMs: null });
  }
  function updateLayout(packet: LiveAuraLayout): void {
    if (!active || active.mode !== 'live' || active.releasedAtMs !== null || !active.packet || !transform) return;
    if (packet.sessionId !== active.packet.sessionId || packet.sourceWidthPx !== transform.sourceWidthPx || packet.sourceHeightPx !== transform.sourceHeightPx) { clear(); return; }
    if (packet.frameId <= active.packet.frameId || packet.timestampMs <= active.packet.timestampMs) return;
    if (!fresh(packet, now()) || packet.timestampMs - active.packet.timestampMs > 250 || !projectAuraLayout(packet.layout, transform)) { release(); return; }
    active.packet = { ...packet, layout: copyLayout(packet.layout) }; active.target = copyLayout(packet.layout);
  }
  function preview(layout: AuraLayout, options: { durationMs?: number; reducedMotion?: boolean } = {}): boolean {
    const durationMs = options.durationMs ?? AFTERGLOW_PREVIEW_DURATION_MS;
    if (!Number.isFinite(durationMs) || durationMs <= 0 || durationMs > 10000) return false;
    return begin({ mode: 'preview', startedAtMs: now(), reducedMotion: options.reducedMotion ?? false, previewDurationMs: durationMs, current: copyLayout(layout), target: copyLayout(layout), packet: null, releasedAtMs: null });
  }
  function resize(next: DisplayTransform, nextDpr = 1): void {
    if (disposed) return;
    const backing = getCanvasBackingSize(next.displayWidthPx, next.displayHeightPx, nextDpr);
    if (!backing) { clear(); transform = null; return; }
    if (transform && (next.sourceWidthPx !== transform.sourceWidthPx || next.sourceHeightPx !== transform.sourceHeightPx)) clear();
    transform = { ...next }; dpr = backing.dpr; canvas.width = backing.width; canvas.height = backing.height;
    canvas.style.width = `${next.displayWidthPx}px`; canvas.style.height = `${next.displayHeightPx}px`; erase();
  }
  const hidden = () => { if (canvas.ownerDocument.hidden) clear(); };
  canvas.ownerDocument.addEventListener('visibilitychange', hidden);
  return { startLive, updateLayout, release, preview, resize, clear, getMode: () => renderMode, setMaskedFrame(frame) { masked = frame; }, dispose() { if (disposed) return; clear(); compositor?.dispose(); disposed = true; transform = null; canvas.ownerDocument.removeEventListener('visibilitychange', hidden); } };
}
