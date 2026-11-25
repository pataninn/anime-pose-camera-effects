import type { PoseFrame } from '@/entities/pose';
import { loadPoseModel } from './load-pose-model';
import type { MaskState, PoseModel, TrackedMaskedFrame, TrackingState } from './types';
import { createCapturePool } from './capture-pool';
export const DEPTH_PROCESSING_BUDGET_MS = 100;
export const DEPTH_OVERRUN_LIMIT = 3;
let nextGeneration = 0;

interface TrackerOptions {
  readonly video: HTMLVideoElement;
  readonly sessionId: number;
  readonly onFrame: (frame: PoseFrame | null) => void;
  readonly onState: (state: TrackingState) => void;
  readonly onMaskedFrame?: (frame: TrackedMaskedFrame | null) => void;
  readonly onMaskState?: (state: MaskState) => void;
  readonly maskingRequested?: boolean;
  readonly loadModel?: (signal: AbortSignal) => Promise<PoseModel>;
  readonly now?: () => number;
  readonly requestFrame?: (callback: FrameRequestCallback) => number;
  readonly cancelFrame?: (handle: number) => void;
  readonly framesPerSecond?: number;
  readonly visibilityTarget?: Document;
}

export function createPoseTracker({
  video, sessionId, onFrame, onState, onMaskedFrame, onMaskState, loadModel, maskingRequested = Boolean(onMaskedFrame),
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
  let generation = ++nextGeneration;
  const pool = onMaskedFrame ? createCapturePool(video.ownerDocument) : null;
  let requested = maskingRequested;
  let depthEnabled = requested && Boolean(onMaskedFrame);
  let nativeMaskEnabled = depthEnabled;
  let overruns = 0;
  let configuring = false;
  let retryRequested = false;
  let maskState: MaskState = 'waiting';
  const publishMaskState = (state: MaskState) => { if (state !== maskState) { maskState = state; onMaskState?.(state); } };
  function finishConfiguration() {
    configuring = false;
    if (retryRequested && requested && !stopped) { retryRequested = false; requested = false; controller.setMaskingRequested(true); }
    else retryRequested = false;
    schedule();
  }

  function cancel(): void {
    if (handle === null) return;
    if (handleIsVideo) video.cancelVideoFrameCallback(handle);
    else cancelFrame(handle);
    handle = null;
  }

  function schedule(): void {
    if (stopped || configuring || !model || visibilityTarget.hidden || handle !== null) return;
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
      const mediaTimeMs = video.currentTime * 1000;
      try {
        const lease = depthEnabled ? pool?.acquire(video) : null;
        try {
          const observation = model.detect(lease?.image ?? video, timestampMs, Boolean(lease), lease?.alpha);
          const frame: PoseFrame = {
            landmarks: observation.landmarks, worldLandmarks: observation.worldLandmarks, generation, sessionId, frameId: ++frameId, timestampMs,
            sourceWidthPx: video.videoWidth, sourceHeightPx: video.videoHeight,
          };
          if (!stopped) {
            onFrame(frame);
            if (lease && observation.mask && depthEnabled) {
              const mask = observation.mask; lease.retainAlpha(mask.alpha);
              let disposed = false;
              onMaskedFrame?.({ frame, image: { sessionId, generation, frameId, timestampMs, mediaTimeMs,
                sourceWidthPx: video.videoWidth, sourceHeightPx: video.videoHeight,
                captureWidthPx: lease.image.width, captureHeightPx: lease.image.height,
                maskWidthPx: mask.width, maskHeightPx: mask.height, alpha: mask.alpha, image: lease.image,
                get disposed() { return disposed; }, dispose() { if (disposed) return; disposed = true; lease.dispose(); } } });
              publishMaskState('ready');
            } else { lease?.dispose(); onMaskedFrame?.(null); publishMaskState(depthEnabled ? 'unavailable' : requested ? 'slow' : 'waiting'); }
            const combinedMs = now() - timestampMs;
            overruns = depthEnabled && combinedMs > DEPTH_PROCESSING_BUDGET_MS ? overruns + 1 : 0;
            if (overruns >= DEPTH_OVERRUN_LIMIT) {
              generation = ++nextGeneration;
              depthEnabled = false; onMaskedFrame?.(null); publishMaskState('slow'); configuring = true;
              nativeMaskEnabled = false;
              Promise.resolve().then(() => { if (!stopped) return model?.setMasking?.(false); }).catch(() => undefined).finally(finishConfiguration);
            }
          } else lease?.dispose();
        } catch (error) { lease?.dispose(); throw error; }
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
    onMaskedFrame?.(null);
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
    onMaskedFrame?.(null); pool?.dispose();
  }

  const controller = {
    async start(): Promise<void> {
      if (started || stopped) return;
      started = true;
      onState({ phase: 'loading' });
      try {
        const loaded = await (loadModel ? loadModel(abort.signal) : loadPoseModel(abort.signal, depthEnabled));
        if (stopped) { loaded.close(); return; }
        model = loaded;
        nativeMaskEnabled = loaded.maskingEnabled ?? depthEnabled;
        visibilityTarget.addEventListener('visibilitychange', visibilityChanged);
        onState({ phase: 'ready', delegate: loaded.delegate });
        if (requested && !depthEnabled) { requested = false; controller.setMaskingRequested(true); }
        schedule();
      } catch {
        if (!stopped) onState({ phase: 'error', message: 'Pose tracking could not load. Your camera preview is still available.' });
      }
    },
    stop,
    setMaskingRequested(enabled: boolean) {
      if (stopped || requested === enabled) return;
      requested = enabled; onMaskedFrame?.(null); overruns = 0;
      if (!enabled) { depthEnabled = false; return; }
      if (configuring) { retryRequested = true; return; }
      if (!model) return;
      if (nativeMaskEnabled) { depthEnabled = true; publishMaskState('waiting'); return; }
      configuring = true; cancel(); generation = ++nextGeneration; publishMaskState('waiting');
      Promise.resolve().then(async () => {
        if (stopped || !model?.setMasking) throw new Error('Mask configuration unavailable');
        await model.setMasking(true);
        if (!stopped) { nativeMaskEnabled = true; depthEnabled = requested; onState({ phase:'ready',delegate:model.delegate }); }
      }).catch(() => { if (!stopped) { depthEnabled = false; publishMaskState('unavailable'); } })
        .finally(finishConfiguration);
    },
  };
  return controller;
}
