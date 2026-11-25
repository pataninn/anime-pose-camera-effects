import { useEffect, useRef, useState, type RefObject } from 'react';
import { createAfterglowRenderer, type AfterglowRenderer } from '@/features/afterglow-effect';
import type { PoseTriggerEvent } from '@/features/pose-trigger';
import { createDisplayTransform } from '@/shared/lib/display-transform';

const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function useAfterglow(canvasRef: RefObject<HTMLCanvasElement | null>, videoRef: RefObject<HTMLVideoElement | null>, event: PoseTriggerEvent | null, sessionId: number | null, enabled: boolean) {
  const renderer = useRef<AfterglowRenderer | null>(null);
  const consumedEvent = useRef<PoseTriggerEvent | null>(null);
  const resizeRenderer = useRef<() => void>(() => undefined);
  const [available, setAvailable] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia?.(MOTION_QUERY).matches ?? false);

  useEffect(() => {
    const preference = window.matchMedia?.(MOTION_QUERY);
    if (!preference) return;
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas) return;
    const effect = createAfterglowRenderer(canvas);
    renderer.current = effect;
    setAvailable(effect !== null);
    if (!effect) return;
    const resize = () => {
      const stage = canvas.parentElement;
      if (!stage) return;
      const transform = createDisplayTransform({
        sourceWidthPx: video?.videoWidth || 16, sourceHeightPx: video?.videoHeight || 9,
        displayWidthPx: stage.clientWidth, displayHeightPx: stage.clientHeight,
        fit: 'contain', mirrored: true,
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
      observer?.disconnect();
      video?.removeEventListener('resize', resize);
      window.removeEventListener('resize', resize);
      effect.dispose();
      if (renderer.current === effect) renderer.current = null;
      resizeRenderer.current = () => undefined;
    };
  }, [canvasRef, videoRef]);

  useEffect(() => { renderer.current?.clear(); }, [enabled, sessionId, reducedMotion]);

  useEffect(() => {
    if (!event || event === consumedEvent.current) return;
    consumedEvent.current = event;
    if (!enabled || event.sessionId !== sessionId || performance.now() - event.timestampMs > 250) return;
    resizeRenderer.current();
    renderer.current?.start({ anchor: event.anchor, startedAtMs: event.timestampMs, reducedMotion });
  }, [event, enabled, sessionId, reducedMotion]);

  return {
    available,
    reducedMotion,
    preview: () => {
      if (!enabled) return;
      resizeRenderer.current();
      renderer.current?.start({ anchor: { x: 0.5, y: 0.48 }, reducedMotion });
    },
    clear: () => renderer.current?.clear(),
  };
}
