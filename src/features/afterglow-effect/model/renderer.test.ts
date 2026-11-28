import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDisplayTransform } from '@/shared/lib/display-transform';
import { deriveAuraLayout } from '@/entities/pose';
import { createGroundedPoseFixture } from '@/entities/pose/lib/aura-fixtures.test-utils';
import { createAfterglowRenderer } from './renderer';
import type { OwnedMaskedFrame } from '@/shared/lib/masked-frame';
import { projectAuraLayout } from '@/shared/lib/aura-layout';

const draw = vi.hoisted(() => vi.fn());
const composite = vi.hoisted(() => ({ prepare:vi.fn(()=>true),base:vi.fn(),outline:vi.fn(),person:vi.fn(),clear:vi.fn(),dispose:vi.fn() }));
vi.mock('@/shared/lib/masked-frame',async (importOriginal) => ({...await importOriginal<typeof import('@/shared/lib/masked-frame')>(),createPersonCompositor:()=>composite}));
vi.mock('../lib/draw-afterglow', () => ({ drawAfterglow: draw, prepareAfterglow: vi.fn() }));
function packet(time: number) {
  const result = deriveAuraLayout(createGroundedPoseFixture(time));
  if (!result.usable) throw new Error('Invalid test body');
  return result.packet;
}
function setup(mirrored = false) {
  let now = 0;
  let nextHandle = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const context = { setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn() };
  const canvas = document.createElement('canvas');
  vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const cancelFrame = vi.fn((handle: number) => { callbacks.delete(handle); });
  const renderer = createAfterglowRenderer(canvas, { now: () => now, requestFrame: (callback) => { callbacks.set(nextHandle, callback); return nextHandle++; }, cancelFrame })!;
  const transform = createDisplayTransform({ sourceWidthPx: 1280, sourceHeightPx: 720, displayWidthPx: 640, displayHeightPx: 360, fit: 'contain', mirrored })!;
  renderer.resize(transform, 3);
  const tick = (time: number, refresh = true) => {
    now = time;
    if (refresh) renderer.updateLayout(packet(time));
    const pending = [...callbacks.values()]; callbacks.clear();
    for (const callback of pending) callback(time - 1);
  };
  return { renderer, context, canvas, transform, callbacks, cancelFrame, tick };
}
afterEach(() => vi.restoreAllMocks());
describe('sustained aura renderer', () => {
  it('fits only preview, refits after resize and leaves live projection unchanged', () => {
    const h = setup();
    h.renderer.preview(packet(0).layout);
    h.tick(100, false);
    const preview = draw.mock.calls.at(-1)![1];
    const liveProjection = projectAuraLayout(packet(0).layout, h.transform)!;
    expect(preview.radius).toBeLessThan(liveProjection.radius);
    h.tick(200, false);
    expect(draw.mock.calls.at(-1)![1]).toEqual(preview);
    const narrow = createDisplayTransform({ ...h.transform, displayWidthPx: 360, displayHeightPx: 640 })!;
    h.renderer.resize(narrow, 0.8); h.tick(300, false);
    expect(draw.mock.calls.at(-1)![1].radius).toBeLessThan(preview.radius);
    expect(draw.mock.calls.at(-1)![2].elapsedMs).toBe(300);
    h.renderer.resize(h.transform, 1);
    h.renderer.startLive(packet(300));
    expect(draw.mock.calls.at(-1)![1]).toEqual(liveProjection);
    h.renderer.dispose();
  });
  it('composes base/rear/person/front from exact same-frame metadata and falls back without restarting', () => {
    const h=setup(); const layout={...packet(0),generation:1};
    const image:OwnedMaskedFrame={sessionId:1,generation:1,frameId:layout.frameId,timestampMs:0,mediaTimeMs:0,sourceWidthPx:1280,sourceHeightPx:720,captureWidthPx:960,captureHeightPx:540,maskWidthPx:2,maskHeightPx:2,alpha:new Uint8ClampedArray([0,255,255,0]),image:document.createElement('canvas'),disposed:false,dispose:vi.fn()};
    h.renderer.startLive(layout);draw.mockClear();h.renderer.setMaskedFrame!({image,layout});h.tick(100,false);
    expect(draw.mock.calls.map(call=>call[4])).toEqual(['rear','front']);
    expect(composite.base.mock.invocationCallOrder.at(-1)).toBeLessThan(draw.mock.invocationCallOrder[0]);
    expect(draw.mock.invocationCallOrder[0]).toBeLessThan(composite.person.mock.invocationCallOrder.at(-1)!);
    expect(composite.outline.mock.invocationCallOrder.at(-1)).toBeLessThan(composite.person.mock.invocationCallOrder.at(-1)!);
    expect(composite.person.mock.invocationCallOrder.at(-1)).toBeLessThan(draw.mock.invocationCallOrder[1]);
    h.renderer.setMaskedFrame!({image:{...image,frameId:999},layout});draw.mockClear();h.tick(150,false);
    expect(draw.mock.calls).toHaveLength(1);expect(draw.mock.calls[0][4]).toBeUndefined();expect(draw.mock.calls[0][2].elapsedMs).toBe(150);
    h.renderer.setMaskedFrame!({image:{...image,generation:2},layout});draw.mockClear();h.tick(180,false);expect(draw.mock.calls[0][4]).toBeUndefined();
    h.renderer.dispose();expect(image.dispose).not.toHaveBeenCalled();
  });
  it('applies a lowered head bound immediately while following the same activation', () => {
    const h = setup(); h.renderer.startLive(packet(0)); h.tick(100, false);
    const next = packet(100);
    h.renderer.updateLayout({ ...next, layout: { ...next.layout, headCrown: { x: .5, y: .18 } } });
    h.tick(150, false);
    const projection = draw.mock.calls.at(-1)![1];
    const bottom = projection.ground.y + projection.radiusY;
    expect(projection.headTop).toBeCloseTo(bottom - (bottom - (.18 * 360 - .2 * 640 * .2)) * 1.5);
    expect(draw.mock.calls.at(-1)![2].elapsedMs).toBe(150);
    h.renderer.dispose();
  });
  it('handles unavailable context and caps DPR', () => {
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(null);
    expect(createAfterglowRenderer(canvas)).toBeNull();
    const h = setup();
    expect([h.canvas.width, h.canvas.height]).toEqual([1280, 720]);
    h.renderer.resize(h.transform, 1);
    expect([h.canvas.width, h.canvas.height]).toEqual([640, 360]);
    h.renderer.dispose();
  });
  it('draws the circle at mapped feet, aura at torso, and sustains at five seconds', () => {
    const h = setup(true);
    expect(h.renderer.startLive(packet(0))).toBe(true);
    for (let time = 100; time <= 5000; time += 100) h.tick(time);
    const [ , layout, sample] = draw.mock.calls.at(-1)!;
    expect(layout.ground.x).toBeCloseTo((1 - 0.53) * 640);
    expect(layout.ground.y).toBeCloseTo(0.78 * 360);
    expect(layout.headTop).toBeLessThan(layout.ground.y - 100);
    expect(sample.opacity).toBeGreaterThan(0.85);
    expect(sample.elapsedMs).toBe(5000);
    expect(h.callbacks.size).toBe(1);
    h.renderer.dispose();
  });
  it('updates a live layout without restarting the intro and permits decorative edge clipping', () => {
    const h = setup();
    h.renderer.startLive(packet(0));
    h.tick(100);
    h.tick(150, false);
    const moved = packet(150);
    const layout = { ...moved.layout, groundCenter: { x: 0.6, y: 0.97 }, leftFoot: { x: 0.35, y: 0.97 }, rightFoot: { x: 0.85, y: 0.97 } };
    h.renderer.updateLayout({ ...moved, layout });
    h.tick(200, false);
    const projected = draw.mock.calls.at(-1)![1];
    expect(projected.ground.y).toBeGreaterThan(0.78 * 360);
    expect(draw.mock.calls.at(-1)![2].elapsedMs).toBe(200);
    expect(h.context.clip).toHaveBeenCalled();
    h.renderer.dispose();
  });
  it('stale layout starts a bounded fade and repeated old packets cannot renew it', () => {
    const h = setup();
    h.renderer.startLive(packet(0));
    h.tick(150, false);
    h.renderer.updateLayout({ ...packet(0), timestampMs: 150 });
    h.tick(250, false);
    const calls = draw.mock.calls.length;
    h.tick(480, false);
    expect(draw.mock.calls.length).toBe(calls);
    expect(h.callbacks.size).toBe(0);
    h.renderer.dispose();
  });
  it('release freezes its valid geometry/particle time and cannot revive through updates', () => {
    const h = setup();
    h.renderer.startLive(packet(0));
    h.tick(100);
    h.renderer.release();
    h.tick(200);
    expect(draw.mock.calls.at(-1)![2].elapsedMs).toBe(100);
    h.tick(330);
    expect(h.callbacks.size).toBe(0);
    h.renderer.dispose();
  });
  it('keeps manual preview finite and independent of tracking freshness', () => {
    const h = setup();
    expect(h.renderer.preview(packet(0).layout, { reducedMotion: true })).toBe(true);
    for (let time = 100; time <= 3300; time += 100) h.tick(time, false);
    expect(h.callbacks.size).toBe(0);
    expect(draw.mock.calls.some((call) => call[2].elapsedMs > 2000 && call[2].reducedMotion)).toBe(true);
    h.renderer.dispose();
  });
  it('clears wrong-session/source work and ignores stale callbacks after disposal', () => {
    const h = setup();
    h.renderer.startLive(packet(0));
    const callback = [...h.callbacks.values()][0];
    h.renderer.updateLayout({ ...packet(100), sessionId: 2 });
    expect(h.callbacks.size).toBe(0);
    h.renderer.dispose();
    draw.mockClear();
    callback(150);
    expect(draw).not.toHaveBeenCalled();
    expect(h.renderer.startLive(packet(0))).toBe(false);
  });
  it('clears hidden tabs and long callback gaps without indefinite glow', () => {
    const h = setup();
    h.renderer.startLive(packet(0));
    h.tick(50);
    h.tick(700, false);
    expect(h.callbacks.size).toBe(0);
    h.renderer.startLive(packet(700));
    const descriptor = Object.getOwnPropertyDescriptor(document, 'hidden');
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(h.callbacks.size).toBe(0);
    if (descriptor) Object.defineProperty(document, 'hidden', descriptor); else Reflect.deleteProperty(document, 'hidden');
    h.renderer.dispose();
  });
});
