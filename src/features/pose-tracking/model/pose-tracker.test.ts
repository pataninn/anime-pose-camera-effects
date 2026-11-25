import { describe, expect, it, vi } from 'vitest';
import { createPoseTracker } from './pose-tracker';
import type { PoseModel, TrackingState } from './types';
import type { PoseFrame } from '@/entities/pose';

function harness(loadModel?: (signal: AbortSignal) => Promise<PoseModel>) {
  const video = document.createElement('video');
  Object.defineProperties(video, {
    readyState: { value: 4 }, videoWidth: { value: 1280 }, videoHeight: { value: 720 },
    currentTime: { value: 1, writable: true },
  });
  const visibility = Object.assign(new EventTarget(), { hidden: false });
  const model: PoseModel = { delegate: 'CPU', detect: vi.fn(() => ({ landmarks: [] })), close: vi.fn() };
  const frames: (PoseFrame | null)[] = [];
  const states: TrackingState[] = [];
  let time = 100;
  let nextHandle = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  const tracker = createPoseTracker({
    video, sessionId: 7, onFrame: (frame) => frames.push(frame), onState: (state) => states.push(state),
    loadModel: loadModel ?? (async () => model), now: () => time,
    requestFrame: (callback) => { callbacks.set(++nextHandle, callback); return nextHandle; },
    cancelFrame: (handle) => { callbacks.delete(handle); },
    visibilityTarget: visibility as unknown as Document,
  });
  function tick(nextTime: number, videoTime = video.currentTime) {
    time = nextTime;
    video.currentTime = videoTime;
    const first = callbacks.entries().next().value;
    if (!first) throw new Error('No scheduled frame');
    callbacks.delete(first[0]);
    first[1](time);
  }
  return { tracker, model, video, visibility, states, frames, callbacks, tick };
}

describe('pose inference scheduling', () => {
  it('processes only new decoded frames and throttles without a work queue', async () => {
    const h = harness();
    await h.tracker.start();
    h.tick(100, 1);
    h.tick(150, 1);
    h.tick(155, 2);
    h.tick(170, 3);
    expect(h.model.detect).toHaveBeenCalledTimes(2);
    expect(h.frames.filter(Boolean)).toHaveLength(2);
    expect(h.frames[0]).toMatchObject({ sessionId: 7, frameId: 1, timestampMs: 100, sourceWidthPx: 1280, sourceHeightPx: 720, landmarks: [] });
    expect(h.callbacks.size).toBe(1);
    h.tracker.stop();
    expect(h.callbacks.size).toBe(0);
    expect(h.model.close).toHaveBeenCalledOnce();
  });

  it('closes a model that finishes loading after stop and cannot restart the old owner', async () => {
    let resolve!: (model: PoseModel) => void;
    const loading = new Promise<PoseModel>((done) => { resolve = done; });
    const h = harness(() => loading);
    const started = h.tracker.start();
    h.tracker.stop();
    resolve(h.model);
    await started;
    await h.tracker.start();
    expect(h.model.close).toHaveBeenCalledOnce();
    expect(h.states.some((state) => state.phase === 'ready')).toBe(false);
    expect(h.callbacks.size).toBe(0);
  });

  it('cancels work and invalidates the observation while hidden, then requires a fresh frame', async () => {
    const h = harness();
    await h.tracker.start();
    h.tick(100);
    h.visibility.hidden = true;
    h.visibility.dispatchEvent(new Event('visibilitychange'));
    expect(h.frames.at(-1)).toBeNull();
    expect(h.callbacks.size).toBe(0);
    h.visibility.hidden = false;
    h.visibility.dispatchEvent(new Event('visibilitychange'));
    expect(h.callbacks.size).toBe(1);
    h.tick(500, 2);
    expect(h.frames.at(-1)).toMatchObject({ timestampMs: 500 });
    h.tracker.stop();
  });

  it('reports loader failure without scheduling inference', async () => {
    const h = harness(async () => { throw new Error('Missing model'); });
    await h.tracker.start();
    expect(h.states.at(-1)).toMatchObject({ phase: 'error', message: expect.stringContaining('could not load') });
    expect(h.callbacks.size).toBe(0);
    h.tracker.stop();
  });

  it('disposes the model after an inference exception and clears stale observations', async () => {
    const h = harness();
    vi.mocked(h.model.detect).mockImplementation(() => { throw new Error('Lost context'); });
    await h.tracker.start();
    h.tick(100);
    expect(h.states.at(-1)?.phase).toBe('error');
    expect(h.frames.at(-1)).toBeNull();
    expect(h.model.close).toHaveBeenCalledOnce();
    expect(h.callbacks.size).toBe(0);
  });
});
