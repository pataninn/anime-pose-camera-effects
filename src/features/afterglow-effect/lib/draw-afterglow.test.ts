import { describe, expect, it, vi } from 'vitest';
import { drawAfterglow } from './draw-afterglow';

describe('artwork head-cap coordinates', () => {
  it.each([0.8, 5 / 6, 1, 2])('retains the full CSS viewport below the head cap at DPR %s', (dpr) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(640 * dpr);
    canvas.height = Math.round(360 * dpr);
    const context = {
      canvas, save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(),
    };
    // The front reduced-motion pass still applies the shared head cap without
    // requiring a mocked rasterizer; actual rear/front pixels are checked in Chrome.
    drawAfterglow(context as unknown as CanvasRenderingContext2D, {
      ground: { x: 320, y: 280 }, radius: 400, radiusY: 104,
      auraWidth: 400, auraHeight: 304, headTop: 80,
    }, { elapsedMs: 500, opacity: 1, radiusFactor: 1, reducedMotion: true }, {
      displayWidthPx: 640, displayHeightPx: 360,
    }, 'front');
    expect(context.rect).toHaveBeenCalledWith(0, 80, 640, 280);
    expect(context.clip).toHaveBeenCalledOnce();
    expect(context.restore).toHaveBeenCalledOnce();
  });
});
