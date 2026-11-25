import { useEffect, useRef, type RefObject } from 'react';
import type { PoseFrame } from '@/entities/pose';
import { createDisplayTransform, getCanvasBackingSize, mapNormalizedPoint } from '@/shared/lib/display-transform';

const CONNECTIONS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]] as const;

export function TrackingOverlay({ frameRef, enabled }: { readonly frameRef: RefObject<PoseFrame | null>; readonly enabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    let width = canvas.clientWidth;
    let height = canvas.clientHeight;
    let handle = 0;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) { width = entry.contentRect.width; height = entry.contentRect.height; }
    });
    observer.observe(canvas);
    function draw() {
      if (!canvas || !context) return;
      const backing = getCanvasBackingSize(width, height, window.devicePixelRatio || 1);
      if (backing) {
        if (canvas.width !== backing.width || canvas.height !== backing.height) {
          canvas.width = backing.width;
          canvas.height = backing.height;
        }
        context.setTransform(backing.dpr, 0, 0, backing.dpr, 0, 0);
        context.clearRect(0, 0, width, height);
        const frame = frameRef.current;
        if (frame && performance.now() - frame.timestampMs <= 250) {
          const transform = createDisplayTransform({ ...frame, displayWidthPx: width, displayHeightPx: height, fit: 'contain', mirrored: true });
          if (transform) {
            context.lineWidth = 2;
            context.strokeStyle = '#8fdeff';
            context.fillStyle = '#f0f6ff';
            for (const [start, end] of CONNECTIONS) {
              const a = frame.landmarks[start];
              const b = frame.landmarks[end];
              if (!a || !b || a.visibility < 0.5 || b.visibility < 0.5) continue;
              const from = mapNormalizedPoint(a, transform);
              const to = mapNormalizedPoint(b, transform);
              if (!from || !to) continue;
              context.beginPath(); context.moveTo(from.x, from.y); context.lineTo(to.x, to.y); context.stroke();
              context.beginPath(); context.arc(to.x, to.y, 3, 0, Math.PI * 2); context.fill();
            }
          }
        }
      }
      handle = requestAnimationFrame(draw);
    }
    handle = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(handle);
      observer.disconnect();
      context.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [frameRef, enabled]);
  return enabled ? <canvas ref={canvasRef} className="camera-overlay" aria-hidden="true" /> : null;
}
