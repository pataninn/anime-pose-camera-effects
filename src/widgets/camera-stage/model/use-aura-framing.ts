import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { deriveAuraLayout, type PoseFrame } from '@/entities/pose';
import { projectAuraLayout, type LiveAuraLayout } from '@/shared/lib/aura-layout';
import { createDisplayTransform } from '@/shared/lib/display-transform';

export function useAuraFraming(stageRef: RefObject<HTMLDivElement | null>, videoRef: RefObject<HTMLVideoElement | null>) {
  const layoutRef = useRef<LiveAuraLayout | null>(null);
  const viewport = useRef({ width: 0, height: 0 });
  const cache = useRef<{ frame: PoseFrame; width: number; height: number; result: { eligible: boolean; reason: string } } | null>(null);
  //resize
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const resize = () => { viewport.current = { width: stage.clientWidth, height: stage.clientHeight }; cache.current = null; };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(stage);
    window.addEventListener('resize', resize);
    resize();
    return () => { observer?.disconnect(); window.removeEventListener('resize', resize); layoutRef.current = null; cache.current = null; };
  }, [stageRef]);
  const resolve = useCallback((frame: PoseFrame | null) => {
    const invalid = (reason = 'Step back until both feet are fully visible.') => {
      layoutRef.current = null;
      cache.current = null;
      return { eligible: false, reason };
    };
    if (!frame) return invalid();
    const { width, height } = viewport.current;
    const video = videoRef.current;
    if (video && (frame.sourceWidthPx !== video.videoWidth || frame.sourceHeightPx !== video.videoHeight)) return invalid();
    if (cache.current?.frame === frame && cache.current.width === width && cache.current.height === height) return cache.current.result;
    const result = deriveAuraLayout(frame);
    if (!result.usable) return invalid(result.reason);
    const transform = createDisplayTransform({ ...frame, displayWidthPx: width, displayHeightPx: height, fit: 'contain', mirrored: true });
    const projection = transform ? projectAuraLayout(result.packet.layout, transform) : null;
    if (!projection) return invalid();
    layoutRef.current = result.packet;
    const eligible = { eligible: true, reason: '' };
    cache.current = { frame, width, height, result: eligible };
    return eligible;
  }, [videoRef]);
  return { layoutRef, resolve };
}
