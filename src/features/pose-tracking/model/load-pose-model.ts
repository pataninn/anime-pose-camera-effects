import type { MPMask, PoseLandmarkerResult } from '@mediapipe/tasks-vision';
import type { OwnedAlpha, PoseModel, PoseObservation } from './types';

const BASE = import.meta.env.BASE_URL;
const WASM_PATH = `${BASE}mediapipe/0.10.32/wasm`;
const MODEL_PATH = `${BASE}models/pose_landmarker_lite-float16-v1.task`;

function assertActive(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException('Tracking session cancelled.', 'AbortError');
}

function copyObservation(result: PoseLandmarkerResult): PoseObservation {
  return {
    landmarks: (result.landmarks[0] ?? []).map(({ x, y, z, visibility }) => ({ x, y, z, visibility })),
    worldLandmarks: (result.worldLandmarks[0] ?? []).map(({ x, y, z, visibility }) => ({ x, y, z, visibility })),
  };
}

export function copyOwnedAlpha(mask: MPMask, reuse?: Uint8ClampedArray): OwnedAlpha | undefined {
  const { width, height } = mask;
  if (![width, height].every(value => Number.isInteger(value) && value > 0 && value <= 1024)) return undefined;
  const values = mask.getAsFloat32Array(); if (values.length !== width * height) return undefined;
  const alpha = reuse?.length === values.length ? reuse : new Uint8ClampedArray(values.length);
  let foreground = false;
  for (let index = 0; index < values.length; index += 1) {
    if (!Number.isFinite(values[index])) return undefined;
    const value = Math.max(0, Math.min(1, values[index])); alpha[index] = value * 255;
    foreground ||= value > 0.1;
  }
  return foreground ? { width, height, alpha } : undefined;
}
export async function loadPoseModel(signal: AbortSignal, masking = false): Promise<PoseModel> {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  assertActive(signal);
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  assertActive(signal);
  // CPU produced valid masks in the pinned native smoke; headless GPU returned an empty mask.
  let delegate: 'GPU' | 'CPU' = masking ? 'CPU' : 'GPU';
  let maskingEnabled = masking;
  const create = (selected: 'GPU' | 'CPU', masks = masking) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate: selected },
    runningMode: 'VIDEO',
    numPoses: 1,
    outputSegmentationMasks: masks,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  const model = await create(delegate).catch(async () => {
    assertActive(signal);
    delegate = 'CPU';
    maskingEnabled = false;
    return create('CPU', false);
  });
  if (signal.aborted) {
    model.close();
    assertActive(signal);
  }
  let closed = false;
  let nativeClosed = false;
  let configuring: Promise<void> | null = null;
  const closeNative = () => { if (!nativeClosed) { nativeClosed = true; model.close(); } };
  return {
    get delegate() { return delegate; },
    get maskingEnabled() { return maskingEnabled; },
    async setMasking(enabled) {
      if (closed) throw new DOMException('Tracking session cancelled.', 'AbortError');
      const operation = model.setOptions(enabled ? { outputSegmentationMasks: true, baseOptions: { delegate: 'CPU' } } : { outputSegmentationMasks: false });
      configuring = operation;
      try {
        await operation;
        if (!closed) { maskingEnabled = enabled; if (enabled) delegate = 'CPU'; }
      } finally { if (configuring === operation) configuring = null; if (closed) closeNative(); }
    },
    detect(image, timestampMs, copyMask = false, reuseAlpha) {
      let observation: PoseObservation = { landmarks: [] };
      // Callback results are borrowed: copy only numeric landmarks before the callback returns.
      model.detectForVideo(image, timestampMs, (result) => {
        try {
          observation = copyObservation(result);
          if (copyMask && result.segmentationMasks?.[0]) {
            try { observation = { ...observation, mask: copyOwnedAlpha(result.segmentationMasks[0], reuseAlpha) }; }
            catch { /* Mask-only conversion failure preserves usable pose output. */ }
          }
        } finally { result.close?.(); }
      });
      return observation;
    },
    close() {
      if (closed) return;
      closed = true;
      // A pending SDK graph rebuild owns the task until it settles; close it once afterwards.
      if (!configuring) closeNative();
    },
  };
}
