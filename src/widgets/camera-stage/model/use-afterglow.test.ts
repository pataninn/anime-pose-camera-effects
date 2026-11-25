import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PoseTriggerEvent, TriggerPhase } from '@/features/pose-trigger';
import { deriveAuraLayout } from '@/entities/pose';
import { createGroundedPoseFixture } from '@/entities/pose/lib/aura-fixtures.test-utils';
import type { LiveAuraLayout } from '@/shared/lib/aura-layout';
import { DEMO_AURA_LAYOUT, useAfterglow } from './use-afterglow';

const effect = vi.hoisted(() => ({
  startLive: vi.fn(() => true), updateLayout: vi.fn(), release: vi.fn(),
  preview: vi.fn(() => true), clear: vi.fn(), resize: vi.fn(), dispose: vi.fn(),
}));
vi.mock('@/features/afterglow-effect', () => ({ createAfterglowRenderer: () => effect }));
afterEach(() => { document.querySelectorAll('[data-test-stage]').forEach((stage) => stage.remove()); vi.unstubAllGlobals(); });

interface Props { event: PoseTriggerEvent | null; sessionId: number | null; enabled: boolean; phase: TriggerPhase; reducedMotion: boolean }
function setup() {
  const stage = document.createElement('div');
  stage.dataset.testStage = 'true';
  Object.defineProperties(stage, { clientWidth: { value: 800 }, clientHeight: { value: 450 } });
  const canvas = document.createElement('canvas');
  const video = document.createElement('video');
  Object.defineProperties(video, { videoWidth: { value: 1280 }, videoHeight: { value: 720 } });
  stage.append(canvas, video); document.body.append(stage);
  const canvasRef = { current: canvas }; const videoRef = { current: video };
  const layoutRef: { current: LiveAuraLayout | null } = { current: null };
  const onInterrupt = vi.fn();
  const callbacks = new Map<number, FrameRequestCallback>(); let next = 1;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callbacks.set(next, callback); return next++; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id));
  const initialProps: Props = { event: null, sessionId: 1, enabled: true, phase: 'searching', reducedMotion: false };
  const view = renderHook((props: Props) => useAfterglow(canvasRef, videoRef, { ...props, layoutRef, onInterrupt }), { initialProps });
  function detected() {
    const result = deriveAuraLayout(createGroundedPoseFixture(performance.now()));
    if (!result.usable) throw new Error('Invalid fixture');
    layoutRef.current = result.packet;
    return { sessionId: 1, frameId: result.packet.frameId, timestampMs: result.packet.timestampMs, anchor: { x: .4, y: .3 } };
  }
  return { ...view, detected, layoutRef, onInterrupt, callbacks, props: initialProps, tick: () => act(() => { const pending = [...callbacks.values()]; callbacks.clear(); pending.forEach((callback) => callback(performance.now())); }) };
}
describe('grounded stage effect integration', () => {
  it('starts once per event with foot/body geometry and follows without restarting', () => {
    const h = setup(); const event = h.detected();
    h.rerender({ ...h.props, event, phase: 'playing' });
    expect(effect.startLive).toHaveBeenCalledOnce();
    expect(effect.startLive).toHaveBeenCalledWith(h.layoutRef.current, { startedAtMs: event.timestampMs, reducedMotion: false });
    expect(effect.resize).toHaveBeenLastCalledWith(expect.objectContaining({ sourceWidthPx: 1280, displayWidthPx: 800, mirrored: true }), 1);
    h.tick(); expect(effect.updateLayout).toHaveBeenCalledWith(h.layoutRef.current);
    h.rerender({ ...h.props, event, phase: 'playing' }); h.tick();
    expect(effect.startLive).toHaveBeenCalledOnce();
    h.rerender({ ...h.props, event, phase: 'releasing' }); h.tick();
    expect(effect.release).toHaveBeenCalledOnce();
    h.unmount(); expect(effect.dispose).toHaveBeenCalledOnce(); expect(h.callbacks.size).toBe(0);
  });
  it('clears off/stop and never replays retained activation on re-enable', () => {
    const h = setup(); const event = h.detected();
    h.rerender({ ...h.props, event, phase: 'playing' });
    h.rerender({ ...h.props, event, phase: 'playing', enabled: false });
    expect(effect.clear).toHaveBeenCalled(); expect(h.onInterrupt).toHaveBeenCalledOnce();
    h.rerender({ ...h.props, event, phase: 'playing', enabled: true });
    expect(effect.startLive).toHaveBeenCalledOnce();
    h.rerender({ ...h.props, event, phase: 'playing', sessionId: null });
    expect(h.callbacks.size).toBe(0);
  });
  it('requires fresh session-matching layout and releases on lost feet', () => {
    const h = setup(); const event = h.detected(); h.layoutRef.current = null;
    h.rerender({ ...h.props, event, phase: 'playing' });
    expect(effect.startLive).not.toHaveBeenCalled();
    const nextEvent = h.detected();
    h.rerender({ ...h.props, event: nextEvent, phase: 'playing' });
    h.layoutRef.current = null; h.tick();
    expect(effect.release).toHaveBeenCalledOnce();
  });
  it('uses explicit finite artwork preview and interrupts live state on preference change', () => {
    const h = setup();
    h.rerender({ ...h.props, reducedMotion: true });
    expect(h.onInterrupt).toHaveBeenCalledOnce();
    act(() => h.result.current.preview());
    expect(effect.preview).toHaveBeenCalledWith(DEMO_AURA_LAYOUT, { reducedMotion: true });
    expect(effect.startLive).not.toHaveBeenCalled();
    expect(h.onInterrupt).toHaveBeenCalledTimes(2);
  });
});
