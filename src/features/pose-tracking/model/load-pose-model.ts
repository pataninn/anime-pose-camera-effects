import type { PoseLandmarkerResult } from '@mediapipe/tasks-vision';
import type { PoseModel, PoseObservation } from './types';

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

export async function loadPoseModel(signal: AbortSignal): Promise<PoseModel> {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  assertActive(signal);
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  assertActive(signal);
  let delegate: 'GPU' | 'CPU' = 'GPU';
  const create = (selected: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate: selected },
    runningMode: 'VIDEO',
    numPoses: 1,
    outputSegmentationMasks: false,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  const model = await create('GPU').catch(async () => {
    assertActive(signal);
    delegate = 'CPU';
    return create('CPU');
  });
  if (signal.aborted) {
    model.close();
    assertActive(signal);
  }
  let closed = false;
  return {
    delegate,
    detect(video, timestampMs) {
      let observation: PoseObservation = { landmarks: [] };
      // Callback results are borrowed: copy only numeric landmarks before the callback returns.
      model.detectForVideo(video, timestampMs, (result) => { observation = copyObservation(result); });
      return observation;
    },
    close() {
      if (closed) return;
      closed = true;
      model.close();
    },
  };
}
