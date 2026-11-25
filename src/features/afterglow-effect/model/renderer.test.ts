import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDisplayTransform } from '@/shared/lib/display-transform';
import { createAfterglowRenderer } from './renderer';

function setup(mirrored = false) {
  let now = 0;
  let nextHandle = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const context = {
    setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(),
    beginPath: vi.fn(), ellipse: vi.fn(), stroke: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
  };
  const canvas = document.createElement('canvas');
  vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const cancelFrame = vi.fn((handle: number) => { callbacks.delete(handle); });
  const renderer = createAfterglowRenderer(canvas, {
    now: () => now,
    requestFrame: (callback) => { const handle = nextHandle++; callbacks.set(handle, callback); return handle; },
    cancelFrame,
  })!;
  const transform = createDisplayTransform({
    sourceWidthPx: 1280, sourceHeightPx: 720,
    displayWidthPx: 640, displayHeightPx: 360,
    fit: 'contain', mirrored,
  })!;
  renderer.resize(transform, 3);
  const tick = (timeMs: number) => {
    now = timeMs;
    const pending = [...callbacks.values()];
    callbacks.clear();
    for (const callback of pending) callback(timeMs);
  };
  return { renderer, context, canvas, transform, callbacks, cancelFrame, tick };
}

afterEach(() => vi.restoreAllMocks());

describe('afterglow renderer ownership', () => {
  it('returns no renderer if Canvas 2D is unavailable', () => {
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(null);
    expect(createAfterglowRenderer(canvas)).toBeNull();
  });

  it('caps DPR and resets its backing transform instead of compounding scale', () => {
    const { renderer, canvas, context, transform } = setup();
    expect([canvas.width, canvas.height]).toEqual([1280, 720]);
    renderer.resize(transform, 1);
    expect([canvas.width, canvas.height]).toEqual([640, 360]);
    expect(context.setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0);
    renderer.dispose();
  });

  it('maps and snapshots a mirrored source anchor once', () => {
    const { renderer, context, tick } = setup(true);
    const anchor = { x: 0.25, y: 0.5 };
    renderer.start({ anchor });
    anchor.x = 0.9;
    tick(150);
    const lastEllipse = context.ellipse.mock.calls.at(-1)!;
    expect(lastEllipse[0]).toBe(480);
    expect(lastEllipse[1]).toBeGreaterThan(180);
    renderer.dispose();
  });

  it('has one pending frame and cancels superseded starts', () => {
    const { renderer, callbacks, cancelFrame } = setup();
    renderer.start({ anchor: { x: 0.5, y: 0.5 } });
    const oldCallback = [...callbacks.values()][0];
    renderer.start({ anchor: { x: 0.4, y: 0.6 } });
    expect(callbacks.size).toBe(1);
    expect(cancelFrame).toHaveBeenCalledTimes(1);
    oldCallback(16);
    expect(callbacks.size).toBe(1);
    renderer.dispose();
  });

  it('stops after elapsed lifetime and does not keep scheduling empty frames', () => {
    const { renderer, callbacks, tick } = setup();
    renderer.start({ anchor: { x: 0.5, y: 0.5 } });
    for (const time of [300, 600, 900, 1200, 1400]) tick(time);
    expect(callbacks.size).toBe(0);
    renderer.dispose();
  });

  it('clears instead of jumping through a long suspended-tab frame gap', () => {
    const { renderer, callbacks, context, tick } = setup();
    renderer.start({ anchor: { x: 0.5, y: 0.5 } });
    tick(50);
    context.stroke.mockClear();
    tick(700);
    expect(callbacks.size).toBe(0);
    expect(context.stroke).not.toHaveBeenCalled();
    renderer.dispose();
  });

  it('keeps one monotonic render clock when a RAF timestamp predates the start', () => {
    const { renderer, callbacks } = setup();
    renderer.start({ anchor: { x: 0.5, y: 0.5 } });
    const callback = [...callbacks.values()][0];
    callbacks.clear();
    callback(-1);
    expect(callbacks.size).toBe(1);
    renderer.dispose();
  });

  it('uses fewer drawing operations without moving sparks for reduced motion', () => {
    const normal = setup();
    normal.renderer.start({ anchor: { x: 0.5, y: 0.5 } });
    normal.context.lineTo.mockClear();
    normal.tick(200);
    const normalStrokes = normal.context.lineTo.mock.calls.length;
    normal.renderer.dispose();
    const quiet = setup();
    quiet.renderer.start({ anchor: { x: 0.5, y: 0.5 }, reducedMotion: true });
    quiet.context.lineTo.mockClear();
    quiet.tick(200);
    expect(quiet.context.lineTo.mock.calls.length).toBeLessThan(normalStrokes);
    quiet.renderer.dispose();
  });

  it('clear/dispose remove pending work and prevent disposed restart', () => {
    const { renderer, callbacks, context } = setup();
    renderer.start({ anchor: { x: 0.5, y: 0.5 } });
    const stale = [...callbacks.values()][0];
    renderer.clear();
    expect(callbacks.size).toBe(0);
    renderer.dispose();
    renderer.dispose();
    context.stroke.mockClear();
    stale(200);
    expect(context.stroke).not.toHaveBeenCalled();
    expect(renderer.start({ anchor: { x: 0.5, y: 0.5 } })).toBe(false);
  });

  it('rejects malformed anchors and invalid viewport dimensions', () => {
    const { renderer, transform, callbacks } = setup();
    expect(renderer.start({ anchor: { x: Number.NaN, y: 0.5 } })).toBe(false);
    expect(renderer.start({ anchor: { x: 1.1, y: 0.5 } })).toBe(false);
    renderer.resize({ ...transform, displayWidthPx: 0 });
    expect(renderer.start({ anchor: { x: 0.5, y: 0.5 } })).toBe(false);
    expect(callbacks.size).toBe(0);
    renderer.dispose();
  });
});
