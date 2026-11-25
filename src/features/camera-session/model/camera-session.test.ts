import { describe, expect, it, vi } from 'vitest';
import { createCameraSession, getCameraErrorMessage, type CameraState } from './camera-session';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fakeStream() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  // A narrow browser-resource double keeps these lifecycle tests independent of a physical webcam.
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  return { track, stream };
}

function setup(requestMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>, ready = true) {
  const video = document.createElement('video');
  Object.defineProperties(video, {
    readyState: { configurable: true, value: ready ? 4 : 0 },
    videoWidth: { configurable: true, value: ready ? 1280 : 0 },
    videoHeight: { configurable: true, value: ready ? 720 : 0 },
  });
  vi.spyOn(video, 'play').mockResolvedValue();
  vi.spyOn(video, 'pause').mockImplementation(() => undefined);
  const states: CameraState[] = [];
  const controller = createCameraSession({ video, requestMedia, onChange: (state) => states.push(state) });
  return { controller, video, states };
}

describe('camera session ownership', () => {
  it('requests video only, publishes usable playback, and releases it on stop', async () => {
    const { stream, track } = fakeStream();
    const request = vi.fn().mockResolvedValue(stream);
    const { controller, video, states } = setup(request);
    await controller.start();
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
    expect(states.at(-1)).toEqual({ status: 'ready', sessionId: 1 });
    expect(video.srcObject).toBe(stream);
    controller.stop();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
    expect(states.at(-1)).toEqual({ status: 'stopped' });
  });

  it('releases a stream resolving after cancellation without attaching it', async () => {
    const request = deferred<MediaStream>();
    const { stream, track } = fakeStream();
    const { controller, video, states } = setup(() => request.promise);
    const start = controller.start();
    controller.stop();
    request.resolve(stream);
    await start;
    expect(track.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeUndefined();
    expect(states.at(-1)).toEqual({ status: 'stopped' });
  });

  it('does not let an older request replace a new session', async () => {
    const oldRequest = deferred<MediaStream>();
    const old = fakeStream();
    const current = fakeStream();
    const request = vi.fn().mockReturnValueOnce(oldRequest.promise).mockResolvedValueOnce(current.stream);
    const { controller, video } = setup(request);
    const oldStart = controller.start();
    controller.stop();
    await controller.start();
    oldRequest.resolve(old.stream);
    await oldStart;
    expect(video.srcObject).toBe(current.stream);
    expect(old.track.stop).toHaveBeenCalledOnce();
    expect(current.track.stop).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('deduplicates repeated starts while permission is pending', async () => {
    const request = deferred<MediaStream>();
    const acquire = vi.fn(() => request.promise);
    const { controller } = setup(acquire);
    const first = controller.start();
    await controller.start();
    expect(acquire).toHaveBeenCalledOnce();
    controller.stop();
    request.resolve(fakeStream().stream);
    await first;
  });

  it('waits for real dimensions and cancels an unfinished readiness wait', async () => {
    const { stream, track } = fakeStream();
    const { controller, states } = setup(async () => stream, false);
    const start = controller.start();
    await Promise.resolve();
    await Promise.resolve();
    expect(states.some((state) => state.status === 'ready')).toBe(false);
    controller.stop();
    await start;
    expect(track.stop).toHaveBeenCalledOnce();
    expect(states.at(-1)?.status).toBe('stopped');
  });

  it('reports permission errors and supports a later retry', async () => {
    const { stream } = fakeStream();
    const acquire = vi.fn().mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError')).mockResolvedValueOnce(stream);
    const { controller, states } = setup(acquire);
    await controller.start();
    expect(states.at(-1)).toEqual({ status: 'error', message: expect.stringContaining('site settings') });
    await controller.start();
    expect(states.at(-1)?.status).toBe('ready');
    controller.dispose();
  });

  it('publishes ready only once video data and dimensions become available', async () => {
    const { stream } = fakeStream();
    const { controller, video, states } = setup(async () => stream, false);
    const start = controller.start();
    await Promise.resolve();
    await Promise.resolve();
    expect(states.at(-1)?.status).toBe('requesting');
    Object.defineProperties(video, {
      readyState: { configurable: true, value: 4 },
      videoWidth: { configurable: true, value: 1280 },
      videoHeight: { configurable: true, value: 720 },
    });
    video.dispatchEvent(new Event('loadeddata'));
    await start;
    expect(states.at(-1)?.status).toBe('ready');
    controller.dispose();
  });

  it('handles ended tracks and disposes without publishing late state', async () => {
    const { stream, track } = fakeStream();
    const { controller, states, video } = setup(async () => stream);
    await controller.start();
    track.dispatchEvent(new Event('ended'));
    expect(states.at(-1)).toEqual({ status: 'error', message: expect.stringContaining('disconnected') });
    expect(video.srcObject).toBeNull();
    const count = states.length;
    controller.dispose();
    await controller.start();
    expect(states).toHaveLength(count);
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it('disposes an acquired stream if playback fails', async () => {
    const { stream, track } = fakeStream();
    const { controller, video, states } = setup(async () => stream);
    vi.mocked(video.play).mockRejectedValue(new Error('Playback failed'));
    await controller.start();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
    expect(states.at(-1)?.status).toBe('error');
  });
});

describe('camera error copy', () => {
  it.each([
    ['NotFoundError', 'No camera was found'],
    ['NotReadableError', 'Close other camera apps'],
    ['OverconstrainedError', 'settings'],
  ])('provides recovery guidance for %s', (name, message) => {
    expect(getCameraErrorMessage(new DOMException('Camera error', name))).toContain(message);
  });
});
