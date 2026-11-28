import { useEffect, useRef, useState, type RefObject } from 'react';
import { createAfterglowRenderer, type AfterglowRenderer } from '@/features/afterglow-effect';
import type { PoseTriggerEvent, TriggerPhase } from '@/features/pose-trigger';
import type { MaskState, TrackedMaskedFrame } from '@/features/pose-tracking';
import { deriveAuraLayout } from '@/entities/pose';
import type { AuraLayout, LiveAuraLayout } from '@/shared/lib/aura-layout';
import { createDisplayTransform } from '@/shared/lib/display-transform';

const MOTION_QUERY = '(prefers-reduced-motion: reduce)';
export const DEMO_AURA_LAYOUT: AuraLayout = {
  leftFoot: { x: 0.3, y: 0.79 }, rightFoot: { x: 0.7, y: 0.79 }, groundCenter: { x: 0.5, y: 0.79 },
  leftShoulder: { x: 0.4, y: 0.28 }, rightShoulder: { x: 0.6, y: 0.28 }, hipCenter: { x: 0.5, y: 0.58 },
  headCrown: { x: 0.5, y: 0.15 },
};
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia?.(MOTION_QUERY).matches ?? false);
  useEffect(() => {
    const preference = window.matchMedia?.(MOTION_QUERY);
    if (!preference) return;
    const change = () => setReduced(preference.matches);
    preference.addEventListener('change', change);
    return () => preference.removeEventListener('change', change);
  }, []);
  return reduced;
}
interface Options {
  readonly event: PoseTriggerEvent | null;
  readonly phase: TriggerPhase;
  readonly sessionId: number | null;
  readonly enabled: boolean;
  readonly reducedMotion: boolean;
  readonly layoutRef: RefObject<LiveAuraLayout | null>;
  readonly onInterrupt: () => void;
  readonly maskedFrameRef?: RefObject<TrackedMaskedFrame | null>;
  readonly maskState?: MaskState;
}
export function useAfterglow(canvasRef: RefObject<HTMLCanvasElement | null>, videoRef: RefObject<HTMLVideoElement | null>, options: Options) {
  const renderer = useRef<AfterglowRenderer | null>(null);
  const consumedEvent = useRef<PoseTriggerEvent | null>(null);
  const resizeRenderer = useRef<() => void>(() => undefined);
  const mode = useRef<'live' | 'preview' | 'releasing' | null>(null);
  const current = useRef(options);
  current.current = options;
  const previousSettings = useRef({ enabled: options.enabled, reducedMotion: options.reducedMotion });
  const [available, setAvailable] = useState(true);
  const [depthMode, setDepthMode] = useState<'waiting' | 'ready' | 'overlay'>('waiting');
  const [previewing, setPreviewing] = useState(false);

  // set up
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas) return;
    const effect = createAfterglowRenderer(canvas);
    renderer.current = effect;
    setAvailable(effect !== null);
    if (!effect) return;
    let previousWidth = video?.videoWidth ?? 0;
    let previousHeight = video?.videoHeight ?? 0;
    let disposed = false;
    const resize = () => {
      if (disposed) return;
      const stage = canvas.parentElement;
      if (!stage) return;
      const width = video?.videoWidth || 16;
      const height = video?.videoHeight || 9;
      if (previousWidth > 0 && previousHeight > 0 && (width !== previousWidth || height !== previousHeight)) {
        mode.current = null; effect.clear(); current.current.onInterrupt();
      }
      previousWidth = width; previousHeight = height;
      const transform = createDisplayTransform({
        sourceWidthPx: width, sourceHeightPx: height,
        displayWidthPx: stage.clientWidth, displayHeightPx: stage.clientHeight, fit: 'contain', mirrored: true,
      });
      if (transform) effect.resize(transform, window.devicePixelRatio || 1);
    };
    resizeRenderer.current = resize;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas.parentElement ?? canvas);
    video?.addEventListener('resize', resize);
    window.addEventListener('resize', resize);
    resize();
    return () => {
      disposed = true;
      observer?.disconnect(); video?.removeEventListener('resize', resize); window.removeEventListener('resize', resize);
      effect.dispose(); if (renderer.current === effect) renderer.current = null; mode.current = null;
      resizeRenderer.current = () => undefined;
    };
  }, [canvasRef, videoRef]);

  // settings & session
  useEffect(() => {
    renderer.current?.clear(); mode.current = null;
    setPreviewing(false);
    const changed = previousSettings.current.enabled !== options.enabled || previousSettings.current.reducedMotion !== options.reducedMotion;
    previousSettings.current = { enabled: options.enabled, reducedMotion: options.reducedMotion };
    if (changed) options.onInterrupt();
  }, [options.enabled, options.sessionId, options.reducedMotion, options.onInterrupt]);

  //activate event
  useEffect(() => {
    const event = options.event;
    if (!event || event === consumedEvent.current) return;
    consumedEvent.current = event;
    const packet = options.layoutRef.current;
    const now = performance.now();
    if (!options.enabled || options.phase !== 'playing' || !packet || packet.sessionId !== options.sessionId
      || event.sessionId !== options.sessionId || packet.frameId < event.frameId
      || now < packet.timestampMs || now - packet.timestampMs > 200 || now - event.timestampMs > 250) return;
    resizeRenderer.current();
    if (renderer.current?.startLive(packet, { startedAtMs: event.timestampMs, reducedMotion: options.reducedMotion })) mode.current = 'live';
  }, [options.event, options.enabled, options.sessionId, options.phase, options.reducedMotion, options.layoutRef]);

  //live update
  useEffect(() => {
    if (options.sessionId === null) return;
    let handle = 0;
    let disposed = false;
    let paired: TrackedMaskedFrame | null = null;
    let pairedLayout: ReturnType<typeof deriveAuraLayout> | null = null;
    let lastStatusTime = -Infinity;
    const tick = () => {
      if (disposed || document.hidden) return;
      const latest = current.current;
      const nextPair = latest.maskedFrameRef?.current ?? null;
      if (nextPair !== paired) { paired = nextPair; pairedLayout = nextPair ? deriveAuraLayout(nextPair.frame) : null; }
      renderer.current?.setMaskedFrame?.(latest.enabled && (mode.current === 'live' || mode.current === 'releasing') && paired && pairedLayout?.usable
        ? { image: paired.image, layout: pairedLayout.packet } : null);
      if (performance.now() - lastStatusTime >= 100) {
        const image = paired?.image;
        const freshPair = pairedLayout?.usable && image && !image.disposed && image.sessionId === latest.sessionId
          && image.timestampMs <= performance.now() && performance.now() - image.timestampMs <= 200;
        const actualMode = renderer.current?.getMode?.();
        setDepthMode(freshPair && (mode.current !== 'live' || actualMode === 'masked') ? 'ready'
          : latest.maskState === 'waiting' ? 'waiting' : 'overlay');
        lastStatusTime = performance.now();
      }
      if (mode.current === 'live') {
        const packet = latest.layoutRef.current;
        const now = performance.now();
        if (latest.phase !== 'playing' || !latest.enabled || !packet || packet.sessionId !== latest.sessionId
          || packet.timestampMs > now || now - packet.timestampMs > 200) {
          renderer.current?.release(); mode.current = 'releasing';
        } else renderer.current?.updateLayout(packet);
      }
      handle = requestAnimationFrame(tick);
    };
    const visibility = () => {
      cancelAnimationFrame(handle);
      if (!disposed && !document.hidden) handle = requestAnimationFrame(tick);
    };
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => { disposed = true; cancelAnimationFrame(handle); document.removeEventListener('visibilitychange', visibility); };
  }, [options.sessionId]);
  // hidden document
  useEffect(() => {
    const visibility = () => { if (document.hidden) { renderer.current?.clear(); mode.current = null; setPreviewing(false); } };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);

  // preview complete
  useEffect(() => {
    if (!previewing) return;
    let disposed = false; let handle = 0;
    const tick = () => {
      if (disposed) return;
      if (renderer.current?.getMode?.() === 'idle') { setPreviewing(false); return; }
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => { disposed = true; cancelAnimationFrame(handle); };
  }, [previewing]);

  return {
    available,
    depthMode, previewing,
    preview: () => {
      if (!current.current.enabled) return;
      current.current.onInterrupt();
      resizeRenderer.current();
      if (renderer.current?.preview(DEMO_AURA_LAYOUT, { reducedMotion: current.current.reducedMotion })) { mode.current = 'preview'; setPreviewing(true); }
    },
    clear: () => { mode.current = null; renderer.current?.clear(); setPreviewing(false); },
  };
}
