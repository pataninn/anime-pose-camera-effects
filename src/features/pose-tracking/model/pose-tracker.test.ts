import { describe, expect, it, vi } from 'vitest';
import { createPoseTracker } from './pose-tracker';
import type { MaskState, PoseModel, TrackedMaskedFrame, TrackingState } from './types';
import type { PoseFrame } from '@/entities/pose';

function harness(loadModel?: (signal: AbortSignal) => Promise<PoseModel>, masking = false) {
  const video = document.createElement('video');
  Object.defineProperties(video, {
    readyState: { value: 4 }, videoWidth: { value: 1280 }, videoHeight: { value: 720 },
    currentTime: { value: 1, writable: true },
  });
  const visibility = Object.assign(new EventTarget(), { hidden: false });
  const model: PoseModel = { delegate: 'CPU', detect: vi.fn(() => ({ landmarks: [] })), close: vi.fn() };
  const frames: (PoseFrame | null)[] = [];
  const states: TrackingState[] = [];
  let pair: TrackedMaskedFrame | null = null;
  const masks: MaskState[] = [];
  let time = 100;
  let nextHandle = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  const tracker = createPoseTracker({
    video, sessionId: 7, onFrame: (frame) => frames.push(frame), onState: (state) => states.push(state),
    loadModel: loadModel ?? (async () => model), now: () => time,
    onMaskedFrame: masking ? (next) => { pair?.image.dispose(); pair = next; } : undefined,
    onMaskState: (state) => masks.push(state),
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
  return { tracker, model, video, visibility, states, frames, callbacks, tick, getPair: () => pair, masks, elapse: (ms: number) => { time += ms; } };
}

describe('pose inference scheduling', () => {
  it('applies a preference changed during pending initialization at the safe model boundary', async () => {
    let finish!:(model:PoseModel)=>void;const pending=new Promise<PoseModel>(resolve=>{finish=resolve;});const h=harness(()=>pending,true);
    Object.defineProperty(h.model,'maskingEnabled',{value:false});h.model.setMasking=vi.fn(async()=>undefined);
    const started=h.tracker.start();h.tracker.setMaskingRequested(false);h.tracker.setMaskingRequested(true);finish(h.model);await started;
    await vi.waitFor(()=>expect(h.model.setMasking).toHaveBeenCalledWith(true));h.tracker.stop();
  });
  it('switches normal mask preference without restarting tracking and skips capture/readback while off', async () => {
    const capture=vi.fn();vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:capture,clearRect:vi.fn()} as unknown as CanvasRenderingContext2D);
    const h=harness(undefined,true);h.model.setMasking=vi.fn(async()=>undefined);
    await h.tracker.start();h.tick(100,1);const generation=h.frames.at(-1)!.generation;
    h.tracker.setMaskingRequested(false);capture.mockClear();h.tick(150,2);
    expect(capture).not.toHaveBeenCalled();expect(h.model.detect).toHaveBeenLastCalledWith(h.video,150,false,undefined);
    h.tracker.setMaskingRequested(true);h.tick(200,3);
    expect(capture).toHaveBeenCalledOnce();expect(h.frames.at(-1)!.generation).toBe(generation);expect(h.model.setMasking).not.toHaveBeenCalled();expect(h.model.close).not.toHaveBeenCalled();h.tracker.stop();vi.restoreAllMocks();
  });
  it('serializes explicit retry configuration and ignores completion after stop', async () => {
    const h=harness(undefined,true);Object.defineProperty(h.model,'maskingEnabled',{value:false});
    let finish!:()=>void;h.model.setMasking=vi.fn(()=>new Promise<void>(resolve=>{finish=resolve;}));
    await h.tracker.start();h.tracker.setMaskingRequested(false);h.tracker.setMaskingRequested(true);
    await vi.waitFor(()=>expect(h.model.setMasking).toHaveBeenCalledWith(true));expect(h.callbacks.size).toBe(0);
    h.tracker.stop();finish();await Promise.resolve();await Promise.resolve();expect(h.callbacks.size).toBe(0);expect(h.model.close).toHaveBeenCalledOnce();
  });
  it('publishes exact capture/pose identity, disposes replacements and clears hidden/stop packets', async () => {
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:vi.fn(),clearRect:vi.fn()} as unknown as CanvasRenderingContext2D);
    const h=harness(undefined,true);
    vi.mocked(h.model.detect).mockImplementation(() => ({landmarks:[],mask:{width:2,height:2,alpha:new Uint8ClampedArray([0,255,255,0])}}));
    await h.tracker.start();h.tick(100,1);const first=h.getPair()!;
    expect(first.image).toMatchObject({sessionId:7,frameId:1,timestampMs:100,mediaTimeMs:1000,sourceWidthPx:1280,sourceHeightPx:720,captureWidthPx:960,captureHeightPx:540,maskWidthPx:2,maskHeightPx:2});
    expect(first.image.generation).toBe(first.frame.generation);expect(h.model.detect).toHaveBeenLastCalledWith(first.image.image,100,true,undefined);
    h.tick(150,2);expect(first.image.disposed).toBe(true);expect(h.getPair()!.image.image).not.toBe(first.image.image);
    const second=h.getPair()!;h.visibility.hidden=true;h.visibility.dispatchEvent(new Event('visibilitychange'));expect(second.image.disposed).toBe(true);expect(h.getPair()).toBeNull();h.tracker.stop();
    vi.restoreAllMocks();
  });
  it('suppresses depth after three combined overruns while continuing pose-only scheduling', async () => {
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:vi.fn(),clearRect:vi.fn()} as unknown as CanvasRenderingContext2D);
    const h=harness(undefined,true);h.model.setMasking=vi.fn(async()=>undefined);
    vi.mocked(h.model.detect).mockImplementation(() => {h.elapse(110);return{landmarks:[]};});
    await h.tracker.start();h.tick(100,1);h.tick(250,2);h.tick(400,3);
    await vi.waitFor(()=>expect(h.model.setMasking).toHaveBeenCalledWith(false));expect(h.masks).toContain('slow');
    h.tick(600,4);expect(h.model.detect).toHaveBeenLastCalledWith(h.video,600,false,undefined);expect(h.states.at(-1)?.phase).toBe('ready');h.tracker.stop();vi.restoreAllMocks();
  });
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
