import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PoseTriggerEvent } from '@/features/pose-trigger';
import { useAfterglow } from './use-afterglow';

const effect = vi.hoisted(() => ({ start: vi.fn(() => true), clear: vi.fn(), resize: vi.fn(), dispose: vi.fn() }));
vi.mock('@/features/afterglow-effect', () => ({ createAfterglowRenderer: () => effect }));

afterEach(() => { document.querySelectorAll('[data-test-stage]').forEach((stage) => stage.remove()); vi.unstubAllGlobals(); });

interface Props { event: PoseTriggerEvent | null; session: number | null; enabled: boolean }

function setup() {
  const stage = document.createElement('div');
  stage.dataset.testStage = 'true';
  Object.defineProperties(stage, { clientWidth: { value: 800 }, clientHeight: { value: 450 } });
  const canvas = document.createElement('canvas');
  const video = document.createElement('video');
  Object.defineProperties(video, { videoWidth: { value: 1280 }, videoHeight: { value: 720 } });
  stage.append(canvas, video);
  document.body.append(stage);
  const canvasRef = { current: canvas };
  const videoRef = { current: video };
  const initialProps: Props = { event: null, session: 1, enabled: true };
  return renderHook(({ event, session, enabled }: Props) => useAfterglow(canvasRef, videoRef, event, session, enabled), {
    initialProps,
  });
}

function event(frameId = 10): PoseTriggerEvent {
  return { sessionId: 1, frameId, timestampMs: performance.now(), anchor: { x: 0.4, y: 0.3 } };
}

describe('stage effect integration', () => {
  it('starts the renderer once for a fresh pose event and shares the video transform', () => {
    const view = setup();
    const detected = event();
    view.rerender({ event: detected, session: 1, enabled: true });
    expect(effect.start).toHaveBeenCalledOnce();
    expect(effect.start).toHaveBeenCalledWith({ anchor: detected.anchor, startedAtMs: detected.timestampMs, reducedMotion: false });
    expect(effect.resize).toHaveBeenLastCalledWith(expect.objectContaining({ sourceWidthPx: 1280, displayWidthPx: 800, fit: 'contain', mirrored: true }), 1);
    view.rerender({ event: detected, session: 1, enabled: true });
    expect(effect.start).toHaveBeenCalledOnce();
    view.unmount();
    expect(effect.dispose).toHaveBeenCalledOnce();
  });

  it('clears disabled effects and does not replay an old detection when enabled again', () => {
    const view = setup();
    const detected = event();
    effect.clear.mockClear();
    view.rerender({ event: detected, session: 1, enabled: false });
    expect(effect.clear).toHaveBeenCalled();
    expect(effect.start).not.toHaveBeenCalled();
    view.rerender({ event: detected, session: 1, enabled: true });
    expect(effect.start).not.toHaveBeenCalled();
    view.rerender({ event: event(11), session: 1, enabled: true });
    expect(effect.start).toHaveBeenCalledOnce();
  });

  it('clears on stop/session changes and rejects stale or wrong-session events', () => {
    const view = setup();
    const detected = event();
    view.rerender({ event: detected, session: 1, enabled: true });
    effect.start.mockClear();
    effect.clear.mockClear();
    view.rerender({ event: detected, session: null, enabled: true });
    expect(effect.clear).toHaveBeenCalled();
    view.rerender({ event: detected, session: 2, enabled: true });
    view.rerender({ event: { ...event(), timestampMs: performance.now() - 500 }, session: 1, enabled: true });
    expect(effect.start).not.toHaveBeenCalled();
  });

  it('uses reduced-motion preference for preview and subsequent real pose events', () => {
    const preference = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', () => preference);
    const view = setup();
    act(() => view.result.current.preview());
    expect(effect.start).toHaveBeenLastCalledWith({ anchor: { x: 0.5, y: 0.48 }, reducedMotion: true });
    preference.matches = false;
    act(() => preference.dispatchEvent(new Event('change')));
    const detected = event();
    view.rerender({ event: detected, session: 1, enabled: true });
    expect(effect.start).toHaveBeenLastCalledWith(expect.objectContaining({ reducedMotion: false, anchor: detected.anchor }));
  });
});
