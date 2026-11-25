import type { PoseFrame } from '@/entities/pose';
import { loadPoseModel } from './load-pose-model';
import type { PoseModel, TrackingState } from './types';

interface TrackerOptions {
  readonly video: HTMLVideoElement;
  readonly sessionId: number;
  readonly onFrame: (frame: PoseFrame | null) => void;
  readonly onState: (state: TrackingState) => void;
  readonly loadModel?: (signal: AbortSignal) => Promise<PoseModel>;
  readonly now?: () => number;
  readonly requestFrame?: (callback: FrameRequestCallback) => number;
  readonly cancelFrame?: (handle: number) => void;
  readonly framesPerSecond?: number;
  readonly visibilityTarget?: Document;
}

export function createPoseTracker({
  video, sessionId, onFrame, onState, loadModel = loadPoseModel,
  now = () => performance.now(), requestFrame = requestAnimationFrame,
  cancelFrame = cancelAnimationFrame, framesPerSecond = 25, visibilityTarget = document,
}: TrackerOptions) {
  const abort = new AbortController();
  const intervalMs = 1000 / Math.min(30, Math.max(1, framesPerSecond));
  let model: PoseModel | null = null;
  let stopped = false;
  let started = false;
  let handle: number | null = null;
  let handleIsVideo = false;
  let lastVideoTime = -1;
  let lastInferenceMs = -Infinity;
  let frameId = 0;

  function cancel(): void {
    if (handle === null) return;
    if (handleIsVideo) video.cancelVideoFrameCallback(handle);
    else cancelFrame(handle);
    handle = null;
  }

  function schedule(): void {
    if (stopped || !model || visibilityTarget.hidden || handle !== null) return;
    handleIsVideo = typeof video.requestVideoFrameCallback === 'function';
    handle = handleIsVideo ? video.requestVideoFrameCallback(tick) : requestFrame(tick);
  }

  function tick(): void {
    handle = null;
    if (stopped || !model || visibilityTarget.hidden) return;
    const timestampMs = now();
    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0
      && video.currentTime !== lastVideoTime && timestampMs - lastInferenceMs >= intervalMs) {
      lastVideoTime = video.currentTime;
      lastInferenceMs = timestampMs;
      try {
        const observation = model.detect(video, timestampMs);
        if (!stopped) onFrame({
          ...observation, sessionId, frameId: ++frameId, timestampMs,
          sourceWidthPx: video.videoWidth, sourceHeightPx: video.videoHeight,
        });
      } catch {
        stop();
        onState({ phase: 'error', message: 'Pose tracking stopped unexpectedly. Your camera preview is still available.' });
        return;
      }
    }
    schedule();
  }

  function visibilityChanged(): void {
    cancel();
    lastVideoTime = -1;
    lastInferenceMs = -Infinity;
    onFrame(null);
    schedule();
  }

  function stop(): void {
    if (stopped) return;
    stopped = true;
    abort.abort();
    cancel();
    visibilityTarget.removeEventListener('visibilitychange', visibilityChanged);
    model?.close();
    model = null;
    onFrame(null);
  }

  return {
    async start(): Promise<void> {
      if (started || stopped) return;
      started = true;
      onState({ phase: 'loading' });
      try {
        const loaded = await loadModel(abort.signal);
        if (stopped) { loaded.close(); return; }
        model = loaded;
        visibilityTarget.addEventListener('visibilitychange', visibilityChanged);
        onState({ phase: 'ready', delegate: loaded.delegate });
        schedule();
      } catch {
        if (!stopped) onState({ phase: 'error', message: 'Pose tracking could not load. Your camera preview is still available.' });
      }
    },
    stop,
  };
}
